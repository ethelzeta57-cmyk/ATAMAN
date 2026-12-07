/* ATAMAN — Emerald Energy Signature Reveal (login success → dashboard)
 *
 * One emerald beam traces the ATAMAN symbol, lights the six letters A→T→A→M→A→N in turn,
 * sweeps the finished mark, reveals the tagline, then hands off to the dashboard.
 *
 * The original logo image (assets/ataman-logo-stacked.png, 1024×548, transparent) is never
 * redrawn by hand: every effect is a crop, tracing path or light layer aligned to its geometry.
 *
 * Rendering: a single GPU-accelerated <canvas>. Glow and tinted copies of the logo are prepared
 * once up front, so each frame only does cheap image copies and strokes (smooth on phones).
 *
 * Public API:  window.AtamanPremiumLoginTransition({ destination, roleName }) → { cancel() }
 * Parts:       EmeraldEnergyTrail · AtamanLogoReveal · ElectricLetterReveal · TaglineReveal · DashboardTransition
 */
(function () {
  'use strict';
  // Loaded early by the app-open splash and again at the end of the page: run only once
  if (window.AtamanPremiumLoginTransition) return;

  const LOGO_SRC = '/assets/ataman-logo-stacked.png';
  const IMG_W = 1024, IMG_H = 548;
  const C = { brand: '#14532D', forest: '#064E3B', emerald: '#10B981', electric: '#4ADE80', soft: '#BBF7D0' };

  // Geometry measured from the logo image (pixels)
  const SYMBOL = { x: 300, y: 20, w: 424, h: 348, cx: 512, cy: 200 };
  const WORD = { y: 370, h: 96, mid: 418 };
  const TAGLINE = { y: 463, h: 80 };
  const LETTERS = [[178, 289], [289, 380], [380, 494], [499, 620], [623, 739], [740, 841]]; // A T A M A N

  // Timeline (seconds, before SPEED)
  const T = { awaken: 0, symbol: 0.5, letters: 1.3, letterStep: 0.25, signature: 2.8, handoff: 3.4, end: 3.9, navigate: 3.55 };
  // Playback speed: the whole 3.9 s sequence runs this many times faster (3.9 → 1.0 s in total)
  const SPEED = 3.9;
  // Final "camera push-in" (logo grows by this fraction before the dashboard). 0 = logo stays still.
  const PUSH_IN = 0;

  // ── easing & helpers ────────────────────────────────────────────────
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, f) => a + (b - a) * f;
  const prog = (t, a, b) => clamp((t - a) / (b - a));
  const bezier = (x1, y1, x2, y2) => x => {          // cubic-bezier(x1,y1,x2,y2)
    let lo = 0, hi = 1, s = x;
    for (let i = 0; i < 14; i++) {
      const cx = 3 * x1 * s * (1 - s) ** 2 + 3 * x2 * s * s * (1 - s) + s ** 3;
      if (cx < x) lo = s; else hi = s;
      s = (lo + hi) / 2;
    }
    return 3 * y1 * s * (1 - s) ** 2 + 3 * y2 * s * s * (1 - s) + s ** 3;
  };
  const ease = { glide: bezier(0.65, 0, 0.35, 1), out: bezier(0.16, 1, 0.3, 1), soft: bezier(0.45, 0.05, 0.25, 1) };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  /* Prepared once: silhouette (for light clipped to the logo) and a glowing emerald copy. */
  function prepareAssets(img) {
    const base = canvas(IMG_W, IMG_H);
    base.getContext('2d').drawImage(img, 0, 0, IMG_W, IMG_H);
    const tint = (color) => {
      const c = canvas(IMG_W, IMG_H), x = c.getContext('2d');
      x.drawImage(base, 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = color;
      x.fillRect(0, 0, IMG_W, IMG_H);
      return c;
    };
    const emeraldFlat = tint(C.electric);
    const emerald = canvas(IMG_W, IMG_H), ex = emerald.getContext('2d');
    // Soft halo: the emerald letters drawn a few times around a small ring, then the crisp copy on top
    ex.globalAlpha = 0.16;
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      ex.drawImage(emeraldFlat, Math.cos(a) * 5, Math.sin(a) * 5);
    }
    ex.globalAlpha = 1;
    ex.drawImage(emeraldFlat, 0, 0);
    return { logo: base, silhouette: tint('#ffffff'), emerald };
  }

  /* Assets for another logo file (same layout), prepared once per file. */
  const variantAssets = new Map();
  // Logo version used on the dark forest-photo background of the sign-in reveal
  const DARK_LOGO_SRC = '/assets/ataman-logo-dark.png';
  let darkAssets = null;
  function getAssetsFor(src) {
    if (!src || src.endsWith(LOGO_SRC)) return Promise.resolve(getAssets());
    if (!variantAssets.has(src)) {
      variantAssets.set(src, new Promise(resolve => {
        const im = new Image();
        im.onload = () => { try { resolve(prepareAssets(im)); } catch (_) { resolve(getAssets()); } };
        im.onerror = () => resolve(getAssets());
        im.src = src;
      }));
    }
    return variantAssets.get(src);
  }

  let preparedAssets = null;
  const logoImage = new Image();
  logoImage.src = LOGO_SRC;
  const logoReady = () => Promise.race([
    logoImage.decode ? logoImage.decode().catch(() => {}) : Promise.resolve(),
    new Promise(r => setTimeout(r, 600)),
  ]);
  function getAssets() {
    if (!preparedAssets && logoImage.complete && logoImage.naturalWidth) preparedAssets = prepareAssets(logoImage);
    return preparedAssets;
  }
  // While the person is still typing their password, get everything ready so sign-in starts instantly
  logoReady().then(() => {
    const idle = window.requestIdleCallback || (cb => setTimeout(cb, 300));
    idle(() => { try { getAssets(); getAssetsFor(DARK_LOGO_SRC).then(a => { darkAssets = a; idle(warmUp); }); } catch (_) {} });
  });

  /* Scratch layer used to clip a light band to the logo's own pixels. */
  function makeFx() {
    const c = canvas(IMG_W, IMG_H), x = c.getContext('2d');
    return {
      c, x,
      // Draw `paint` into region (rx,ry,rw,rh), keep only where the logo has pixels, return the canvas
      clipToLogo(silhouette, rx, ry, rw, rh, paint) {
        x.globalCompositeOperation = 'source-over';
        x.clearRect(rx, ry, rw, rh);
        paint(x);
        x.globalCompositeOperation = 'destination-in';
        x.drawImage(silhouette, rx, ry, rw, rh, rx, ry, rw, rh);
        x.globalCompositeOperation = 'source-over';
        return c;
      },
    };
  }

  /* ── EmeraldEnergyTrail: the single beam (head + fading trail) ─────── */
  function EmeraldEnergyTrail(startX) {
    // Route: center-left → A's left leg → apex → down the stem → left swoosh → wordmark → A·T·A·M·A·N
    const route = [
      [0.10, startX, 300], [0.50, 318, 300], [0.80, 512, 34], [1.02, 512, 256], [1.18, 310, 350], [1.30, 178, WORD.mid],
    ];
    LETTERS.forEach(([, b], i) => route.push([T.letters + T.letterStep * (i + 1), b, WORD.mid]));
    route.push([T.signature + 0.15, 900, WORD.mid]);

    function at(t) {
      if (t <= route[0][0]) return { x: route[0][1], y: route[0][2] };
      for (let i = 1; i < route.length; i++) {
        const [t1, x1, y1] = route[i], [t0, x0, y0] = route[i - 1];
        if (t <= t1) {
          const f = (t - t0) / (t1 - t0);
          const inLetters = t0 >= T.letters - 1e-6 && i < route.length - 1;
          const e = inLetters ? f : ease.glide(f);
          // Inside a letter the beam rides its strokes: a gentle up-and-down contour pass
          const wave = inLetters ? -24 * Math.sin(2 * Math.PI * f) : 0;
          return { x: lerp(x0, x1, e), y: lerp(y0, y1, e) + wave };
        }
      }
      const last = route[route.length - 1];
      return { x: last[1], y: last[2] };
    }

    return {
      at,
      draw(ctx, t) {
        const p = at(t);
        if (!(t > 0.08 && t < T.signature + 0.2)) return p;
        const fade = Math.min(prog(t, 0.08, 0.22), 1 - prog(t, T.signature, T.signature + 0.18));
        // Trail: sampled behind the head, thinner and fainter towards the tail (motion-blur feel)
        const pts = [];
        for (let k = 0; k <= 16; k++) pts.push(at(Math.max(0.1, t - k * 0.011)));
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let k = 0; k < pts.length - 1; k++) {
          const f = 1 - k / (pts.length - 1);
          ctx.globalAlpha = fade * f * 0.28;
          ctx.strokeStyle = C.electric;
          ctx.lineWidth = 10 * f + 2;
          ctx.beginPath(); ctx.moveTo(pts[k].x, pts[k].y); ctx.lineTo(pts[k + 1].x, pts[k + 1].y); ctx.stroke();
          ctx.globalAlpha = fade * f;
          ctx.strokeStyle = k < 3 ? '#ffffff' : (k < 7 ? C.soft : C.emerald);
          ctx.lineWidth = 3 * f + 0.6;
          ctx.beginPath(); ctx.moveTo(pts[k].x, pts[k].y); ctx.lineTo(pts[k + 1].x, pts[k + 1].y); ctx.stroke();
        }
        // Soft volumetric halo + bright head
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 22);
        g.addColorStop(0, 'rgba(187,247,208,0.95)');
        g.addColorStop(0.35, 'rgba(74,222,128,0.45)');
        g.addColorStop(1, 'rgba(74,222,128,0)');
        ctx.globalAlpha = fade;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        return p;
      },
    };
  }

  /* ── Sparks: tiny, controlled, short-lived ─────────────────────────── */
  function SparkField() {
    const live = [];
    return {
      burst(x, y, t, n = 4) {
        for (let i = 0; i < n; i++) {
          const a = (Math.PI * 2 * i) / n + Math.random() * 0.8;
          const d = 8 + Math.random() * 10;
          live.push({ x, y, dx: Math.cos(a) * d, dy: Math.sin(a) * d, t0: t, c: i % 2 ? C.soft : C.electric });
        }
      },
      draw(ctx, t) {
        for (let i = live.length - 1; i >= 0; i--) {
          const s = live[i], f = (t - s.t0) / 0.4;
          if (f >= 1) { live.splice(i, 1); continue; }
          if (f < 0) continue;
          const e = ease.out(f);
          ctx.globalAlpha = (1 - f) * 0.95;
          ctx.fillStyle = s.c;
          ctx.beginPath(); ctx.arc(s.x + s.dx * e, s.y + s.dy * e, 1.8 * (1 - f * 0.5), 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      },
      clear() { live.length = 0; },
    };
  }

  /* ── AtamanLogoReveal: symbol built by flowing light ───────────────── */
  function AtamanLogoReveal(assets, fx) {
    const defs = [
      ['M318,300 L497,42 Q512,22 527,42', 0.50, 0.80],          // left leg → apex (beam-led)
      ['M527,42 L706,300', 0.62, 0.96],                         // right leg
      ['M512,256 C511,222 513,192 518,166', 0.80, 1.00],        // stem
      ['M516,176 C494,142 512,102 547,88 C552,126 541,160 516,176Z', 0.84, 1.06], // top leaf
      ['M506,226 C470,215 436,186 432,146 C470,149 500,182 506,226Z', 0.88, 1.10], // left leaf
      ['M520,232 C531,201 566,176 601,172 C591,206 561,229 520,232Z', 0.90, 1.12], // right leaf
      ['M500,258 C430,262 342,300 310,352', 1.02, 1.18],        // left swoosh (beam-led)
      ['M524,258 C594,262 682,300 714,352', 1.00, 1.20],        // right swoosh
    ];
    // Path lengths (measured once with a hidden SVG path) for the light-drawing effect
    const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const paths = defs.map(([d, a, b]) => {
      let len = 600;
      try { probe.setAttribute('d', d); len = probe.getTotalLength() || len; } catch (_) {}
      return { p: new Path2D(d), len, a, b };
    });

    return {
      draw(ctx, t) {
        // 1. Real symbol pixels, revealed from the stem outward with a soft edge
        const r = 340 * ease.out(prog(t, 0.95, 1.38));
        if (r > 0) {
          const cx = SYMBOL.cx, cy = SYMBOL.cy + 40;
          const layer = fx.clipToLogo(assets.silhouette, SYMBOL.x, SYMBOL.y, SYMBOL.w, SYMBOL.h, x => {
            const g = x.createRadialGradient(cx, cy, Math.max(0, r - 60), cx, cy, r);
            g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
            x.fillStyle = g;
            x.fillRect(SYMBOL.x, SYMBOL.y, SYMBOL.w, SYMBOL.h);
            x.globalCompositeOperation = 'source-in';
            x.drawImage(assets.logo, SYMBOL.x, SYMBOL.y, SYMBOL.w, SYMBOL.h, SYMBOL.x, SYMBOL.y, SYMBOL.w, SYMBOL.h);
          });
          ctx.drawImage(layer, SYMBOL.x, SYMBOL.y, SYMBOL.w, SYMBOL.h, SYMBOL.x, SYMBOL.y, SYMBOL.w, SYMBOL.h);
        }

        // 2. Emerald tracing strokes (soft glow underneath, crisp line on top)
        const tracesAlpha = 1 - ease.soft(prog(t, 1.18, 1.45));
        if (tracesAlpha > 0 && t > 0.5) {
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          for (const s of paths) {
            const f = ease.soft(prog(t, s.a, s.b));
            if (f <= 0) continue;
            ctx.setLineDash([s.len * f, s.len]);
            ctx.globalAlpha = tracesAlpha * 0.22; ctx.strokeStyle = C.electric; ctx.lineWidth = 9; ctx.stroke(s.p);
            ctx.globalAlpha = tracesAlpha; ctx.strokeStyle = C.emerald; ctx.lineWidth = 3; ctx.stroke(s.p);
          }
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
        }

        // 3. Polished reflection travelling over the finished symbol
        const s = prog(t, 1.06, 1.4);
        if (s > 0 && s < 1) {
          const bx = lerp(SYMBOL.x - 60, SYMBOL.x + SYMBOL.w + 60, ease.glide(s));
          const layer = fx.clipToLogo(assets.silhouette, SYMBOL.x, SYMBOL.y, SYMBOL.w, SYMBOL.h, x => {
            const g = x.createLinearGradient(bx - 45, SYMBOL.y, bx + 45, SYMBOL.y + 60);
            g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
            x.fillStyle = g;
            x.fillRect(SYMBOL.x, SYMBOL.y, SYMBOL.w, SYMBOL.h);
          });
          ctx.globalAlpha = 0.75 * Math.sin(Math.PI * s);
          ctx.drawImage(layer, SYMBOL.x, SYMBOL.y, SYMBOL.w, SYMBOL.h, SYMBOL.x, SYMBOL.y, SYMBOL.w, SYMBOL.h);
          ctx.globalAlpha = 1;
        }

        // 4. One soft energy pulse when the symbol completes
        const pu = prog(t, 1.28, 1.8);
        if (pu > 0 && pu < 1) {
          ctx.globalAlpha = 0.4 * (1 - pu);
          ctx.strokeStyle = C.electric; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(SYMBOL.cx, SYMBOL.cy, lerp(60, 300, ease.out(pu)), 0, Math.PI * 2); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      },
    };
  }

  /* ── ElectricLetterReveal: A → T → A → M → A → N, energy passed letter to letter ── */
  function ElectricLetterReveal(assets, fx) {
    const sparked = new Set();
    const tan16 = Math.tan(16 * Math.PI / 180);
    return {
      draw(ctx, t, beam, sparks) {
        // Faint silhouette of the wordmark before the beam arrives
        const ghost = 0.045 * ease.soft(prog(t, 0.5, 1.3)) * (1 - prog(t, T.signature - 0.3, T.signature));
        if (ghost > 0) {
          ctx.globalAlpha = ghost;
          ctx.drawImage(assets.logo, 150, WORD.y, 724, WORD.h, 150, WORD.y, 724, WORD.h);
          ctx.globalAlpha = 1;
        }
        // Each letter revealed up to the beam, in its original forest-green finish
        LETTERS.forEach(([a, b], i) => {
          const start = T.letters + T.letterStep * i, end = start + T.letterStep;
          const w = t >= end ? b - a + 4 : t < start ? 0 : clamp(beam.x - a + 8, 0, b - a + 4);
          if (w > 0.5) ctx.drawImage(assets.logo, a - 2, WORD.y, w, WORD.h, a - 2, WORD.y, w, WORD.h);
          if (t >= end && !sparked.has(i)) { sparked.add(i); sparks.burst(b - 4, WORD.mid - 30 + Math.random() * 60, t, 4); }
        });
        if (!(t >= T.letters && t <= T.signature + 0.05)) return;
        // Illuminated contour: glowing emerald copy of the letters, only in a band at the beam
        const bx = beam.x, bw = 70, rx = Math.max(150, bx - bw), rw = Math.min(874, bx + 20) - rx;
        if (rw > 0) {
          const layer = fx.clipToLogo(assets.silhouette, rx, WORD.y - 8, rw, WORD.h + 16, x => {
            const g = x.createLinearGradient(bx - bw, 0, bx + 20, 0);
            g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.8, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
            x.fillStyle = g;
            x.fillRect(rx, WORD.y - 8, rw, WORD.h + 16);
            x.globalCompositeOperation = 'source-in';
            x.drawImage(assets.emerald, rx, WORD.y - 8, rw, WORD.h + 16, rx, WORD.y - 8, rw, WORD.h + 16);
          });
          ctx.drawImage(layer, rx, WORD.y - 8, rw, WORD.h + 16, rx, WORD.y - 8, rw, WORD.h + 16);
          // Metallic glint trailing the beam across the letter's surface
          const mx = bx - 30;
          const glint = fx.clipToLogo(assets.silhouette, rx, WORD.y, rw, WORD.h, x => {
            const g = x.createLinearGradient(mx - 18 - tan16 * 40, 0, mx + 18 + tan16 * 40, 0);
            g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
            x.fillStyle = g;
            x.fillRect(rx, WORD.y, rw, WORD.h);
          });
          ctx.globalAlpha = 0.55;
          ctx.drawImage(glint, rx, WORD.y, rw, WORD.h, rx, WORD.y, rw, WORD.h);
          ctx.globalAlpha = 1;
        }
      },
    };
  }

  /* ── TaglineReveal + final signature sweep ─────────────────────────── */
  function TaglineReveal(assets, fx) {
    return {
      draw(ctx, t) {
        // Restrained green reflection beneath the wordmark
        const r = ease.out(prog(t, T.signature, T.signature + 0.45));
        if (r > 0) {
          const a = 0.45 * r * (1 - 0.6 * prog(t, T.handoff - 0.1, T.handoff + 0.3));
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(509, WORD.y + WORD.h + 3);
          ctx.scale(Math.max(1, 330 * r), 5);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          g.addColorStop(0, 'rgba(16,185,129,0.55)'); g.addColorStop(1, 'rgba(187,247,208,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        // Tagline fades upward
        const tg = ease.out(prog(t, T.signature + 0.15, T.signature + 0.6));
        if (tg > 0) {
          ctx.globalAlpha = tg;
          ctx.drawImage(assets.logo, 150, TAGLINE.y, 724, TAGLINE.h, 150, TAGLINE.y + (1 - tg) * 12, 724, TAGLINE.h);
          ctx.globalAlpha = 1;
        }
        // One elegant light sweep across the whole mark
        const s = prog(t, T.signature + 0.02, T.signature + 0.4);
        if (s > 0 && s < 1) {
          const bx = lerp(120, 940, ease.glide(s));
          const layer = fx.clipToLogo(assets.silhouette, 0, 0, IMG_W, IMG_H, x => {
            const g = x.createLinearGradient(bx - 70, 0, bx + 70, 0);
            g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
            x.fillStyle = g;
            x.fillRect(Math.max(0, bx - 70), 0, 140, IMG_H);
          });
          ctx.globalAlpha = 0.8 * Math.sin(Math.PI * s);
          ctx.drawImage(layer, 0, 0);
          ctx.globalAlpha = 1;
        }
      },
    };
  }

  /* ── DashboardTransition: dim ambient light, optional push-in, hand-off ── */
  function DashboardTransition(destination, opts = {}) {
    let navigated = false;
    return {
      zoom(t) { return 1 + PUSH_IN * ease.soft(prog(t, T.handoff, T.end)); },
      ambient(t) {
        const h = ease.soft(prog(t, T.handoff, T.end));
        return 0.9 * ease.out(prog(t, 0.05, 0.6)) * (1 - 0.75 * ease.soft(prog(t, T.signature, T.handoff))) * (1 - h);
      },
      tick(t) {
        if (t >= T.navigate && !navigated) {
          navigated = true;
          if (typeof opts.onFinish === 'function') opts.onFinish();
          // two frames: the complete logo is painted before the page starts to change
          requestAnimationFrame(() => requestAnimationFrame(() => handOff(destination)));
        }
      },
    };
  }

  const STAY = '#stay';
  function handOff(destination) {
    if (destination === STAY) { leaveStage(); return; }
    // The dashboard page opens on the same settled mark, then crossfades in once it is ready
    try { sessionStorage.setItem('ATAMAN_reveal_arrival', String(Date.now())); } catch (_) {}
    window.location.assign(destination);
  }

  // App-open splash: fade the finished reveal away to show the page already loaded underneath
  function leaveStage() {
    const root = stage && stage.root;
    if (!root) return;
    root.classList.add('is-leaving');
    document.documentElement.classList.add('atm-launch-leave');
    setTimeout(() => {
      root.classList.remove('is-on', 'is-leaving');
      root.setAttribute('aria-hidden', 'true');
      document.documentElement.classList.remove('atm-launch', 'atm-launch-leave');
      document.dispatchEvent(new CustomEvent('ataman:launch-done'));
    }, 420);
  }

  function injectStyles() {
    if (document.getElementById('arvStyles')) return;
    const s = document.createElement('style');
    s.id = 'arvStyles';
    s.textContent = `
      .ataman-reveal{position:fixed;inset:0;z-index:1000000;margin:0;padding:0;border:0;background:linear-gradient(180deg,rgba(5,26,17,.74),rgba(4,22,14,.86)),url('/assets/tree1.jpg') center/cover no-repeat,#0b2a1d;overflow:hidden;opacity:0;visibility:hidden;pointer-events:none;contain:strict;will-change:opacity}
      .ataman-reveal.is-on{visibility:visible;pointer-events:auto;animation:arvIn .18s cubic-bezier(.16,1,.3,1) forwards}
      .ataman-reveal canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
      .ataman-reveal .arv-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
      .ataman-reveal .arv-continue{position:absolute;left:50%;bottom:max(28px,env(safe-area-inset-bottom));transform:translateX(-50%);color:${C.brand};font:700 14px 'Plus Jakarta Sans',system-ui,sans-serif}
      .ataman-reveal.is-on.is-instant{animation:none;opacity:1}
      .ataman-reveal.is-on.is-leaving{animation:none;opacity:0;transition:opacity .4s cubic-bezier(.45,.05,.25,1)}
      @keyframes arvIn{to{opacity:1}}`;
    document.head.appendChild(s);
  }

  /* One renderer draws any moment t of the sequence onto a 2D context already set to logo space. */
  function createRenderer(ctx, assets, startX, destination, opts = {}) {
    const fx = makeFx();
    const beam = EmeraldEnergyTrail(startX);
    const logo = AtamanLogoReveal(assets, fx);
    const letters = ElectricLetterReveal(assets, fx);
    const tagline = TaglineReveal(assets, fx);
    const sparks = SparkField();
    const finale = DashboardTransition(destination, { onFinish: opts.onFinish });
    const fired = new Set();
    const sparkAt = (key, t, x, y, n) => { if (!fired.has(key)) { fired.add(key); sparks.burst(x, y, t, n); } };
    return {
      zoom: t => finale.zoom(t),
      draw(t) {
        // Ambient emerald light behind the mark
        const amb = opts.ambient === false ? 0 : finale.ambient(t);
        if (amb > 0.01) {
          ctx.save();
          ctx.globalAlpha = amb;
          ctx.translate(SYMBOL.cx, 280); ctx.scale(560, 360);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          g.addColorStop(0, 'rgba(187,247,208,0.55)'); g.addColorStop(0.55, 'rgba(187,247,208,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        const p = beam.at(t);
        logo.draw(ctx, t);
        letters.draw(ctx, t, p, sparks);
        tagline.draw(ctx, t);
        if (t >= 0.8) sparkAt('apex', t, 512, 36, 3);
        if (t >= 1.02) sparkAt('stem', t, 512, 256, 4);
        if (t >= 1.3) sparkAt('done', t, 512, 200, 3);
        if (t <= T.signature + 0.5) sparks.draw(ctx, t); else sparks.clear();
        beam.draw(ctx, t);
        if (destination) finale.tick(t);
      },
    };
  }

  /* The full-screen stage (layer + canvas sized to the screen). Built ahead of time so sign-in only
     has to make it visible — creating a big canvas layer at that moment causes a visible stall. */
  let stage = null;
  function getStage() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.round(vw * dpr), H = Math.round(vh * dpr);
    if (!stage || !stage.root.isConnected) {
      const root = document.createElement('div');
      root.className = 'ataman-reveal';
      root.setAttribute('role', 'status');
      root.setAttribute('aria-hidden', 'true');
      root.innerHTML = '<p class="arv-sr" id="arvTitle" tabindex="-1"></p><a class="arv-continue" hidden>Continue to dashboard</a>';
      const view = canvas(W, H);
      view.setAttribute('aria-hidden', 'true');
      root.prepend(view);
      document.body.appendChild(root);
      stage = { root, view, ctx: view.getContext('2d') };
    }
    if (stage.view.width !== W || stage.view.height !== H) { stage.view.width = W; stage.view.height = H; }
    const scale = Math.min((vw * 0.84) / IMG_W, (vh * 0.46) / IMG_H, 1.1);
    Object.assign(stage, { vw, vh, dpr, scale, offX: (vw - IMG_W * scale) / 2, offY: (vh - IMG_H * scale) / 2 });
    return stage;
  }

  /* Warm-up: draw a few moments of the sequence on the (still invisible) stage while the login page is
     idle, so the graphics card has every effect ready and the real animation starts without a stall. */
  let warmedUp = false;
  function warmUp() {
    if (warmedUp || !document.body) return;
    const assets = darkAssets || getAssets();
    if (!assets) return;
    warmedUp = true;
    try {
      const s = getStage();
      const r = createRenderer(s.ctx, assets, -s.offX / s.scale + 10, null);
      for (const t of [0.3, 0.7, 0.95, 1.2, 1.5, 2.2, 2.9, 3.05, 3.3]) {
        s.ctx.setTransform(1, 0, 0, 1, 0, 0);
        s.ctx.clearRect(0, 0, s.view.width, s.view.height);
        s.ctx.setTransform(s.dpr * s.scale, 0, 0, s.dpr * s.scale, s.dpr * s.offX, s.dpr * s.offY);
        r.draw(t);
      }
      s.ctx.setTransform(1, 0, 0, 1, 0, 0);
      s.ctx.clearRect(0, 0, s.view.width, s.view.height);
      s.ctx.getImageData(0, 0, 1, 1); // make the browser actually run the queued drawing now
    } catch (_) {}
  }

  /** Main entry. Returns { cancel() }. */
  function AtamanPremiumLoginTransition({ destination, roleName } = {}) {
    if (!destination) throw new Error('destination required');
    injectStyles();
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const stay = destination === STAY;
    // Warm up the dashboard while the reveal plays
    if (!stay) try {
      const pre = document.createElement('link');
      pre.rel = 'prefetch'; pre.href = destination;
      document.head.appendChild(pre);
    } catch (_) {}

    // Prepared full-screen stage (canvas sized to the screen, device pixels capped at 2×)
    const st = getStage();
    const { view, ctx, dpr, scale, offX, offY } = st;
    const screenLeft = -offX / scale; // the beam starts at the true screen edge
    const dialog = st.root;
    const retry = dialog.querySelector('.arv-continue');
    retry.href = destination;
    const title = dialog.querySelector('#arvTitle');
    title.textContent = stay ? 'Opening ATAMAN.' : `Signed in. Opening your ${roleName ? roleName + ' ' : ''}dashboard.`;
    // Paint the first (white) frame before showing, then fade the stage in
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, view.width, view.height);
    dialog.removeAttribute('aria-hidden');
    if (stay) dialog.classList.add('is-instant');   // app open: no fade-in, it replaces the launch cover exactly
    dialog.classList.add('is-on');
    title.focus({ preventScroll: true });
    if (stay) document.dispatchEvent(new CustomEvent('ataman:launch-shown'));

    let raf = 0, cancelled = false;
    const timers = [];
    const cleanup = () => { cancelled = true; cancelAnimationFrame(raf); timers.forEach(clearTimeout); };
    // Never trap the user: offer a manual link if the dashboard has not opened after a while
    if (!stay) timers.push(setTimeout(() => { retry.hidden = false; }, 7000));
    const controller = { cancel() { cleanup(); dialog.classList.remove('is-on'); dialog.setAttribute('aria-hidden', 'true'); retry.hidden = true; } };

    const img = logoImage;
    const ready = logoReady();

    const toLogoSpace = z => {
      ctx.setTransform(dpr * scale * z, 0, 0, dpr * scale * z, dpr * (offX + (1 - z) * scale * SYMBOL.cx), dpr * (offY + (1 - z) * scale * 274));
    };
    const clear = () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, view.width, view.height); };

    if (reduced) {
      // Reduced motion: the finished mark, a calm fade, then the dashboard
      Promise.all([ready, getAssetsFor(DARK_LOGO_SRC)]).then(([, a]) => { if (cancelled) return; clear(); toLogoSpace(1); ctx.drawImage((a || {}).logo || img, 0, 0, IMG_W, IMG_H); });
      timers.push(setTimeout(() => { if (!cancelled) handOff(destination); }, 400));
      return controller;
    }

    Promise.all([ready, darkAssets || getAssetsFor(DARK_LOGO_SRC)]).then(([, dark]) => {
      if (cancelled) return;
      const assets = dark || getAssets() || prepareAssets(img);
      // When it is time to hand off, show the complete mark (symbol, all six letters, tagline)
      const drawFinal = () => { clear(); toLogoSpace(1); renderer.draw(T.end); };
      const renderer = createRenderer(ctx, assets, screenLeft + 10, destination, { onFinish: () => drawFinal() });

      let t0 = 0;
      const frame = now => {
        if (cancelled) return;
        if (!t0) t0 = now;
        const t = ((now - t0) / 1000) * SPEED;
        clear();
        toLogoSpace(renderer.zoom(t));
        renderer.draw(t);
        if (t < T.end + 0.05) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });

    return controller;
  }

  // Add the reveal's styles now, while the login page loads — adding them at sign-in would make the
  // browser restyle and repaint the whole login page right when the animation starts (a visible stall).
  if (document.head) injectStyles(); else document.addEventListener('DOMContentLoaded', injectStyles, { once: true });

  /* Play the same reveal (beam → symbol → A·T·A·M·A·N → tagline) on top of a logo <img> already on
     the page, e.g. the header logo. A canvas covers the image (same box, padding and badge colour)
     for the length of the animation, then is removed so the real image shows again. */
  function playOn(img, opts = {}) {
    if (!img || !img.isConnected) return Promise.resolve(false);
    // Never run two reveals on the same logo at once (the second would leave the logo hidden)
    if (img.dataset.arvPlaying === '1') return Promise.resolve(false);
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve(false);
    const speed = opts.speed || 2.6; // 3.9 s sequence → about 1.5 s
    return logoReady().then(() => getAssetsFor(img.currentSrc || img.src)).then(assets => new Promise(resolve => {
      if (!assets || !img.isConnected) return resolve(false);
      const cs = getComputedStyle(img);
      const box = img.getBoundingClientRect();
      if (box.width < 10 || box.height < 10) return resolve(false);
      const pad = { l: parseFloat(cs.paddingLeft) || 0, t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0 };
      const innerW = box.width - pad.l - pad.r, innerH = box.height - pad.t - pad.b;
      const scale = Math.min(innerW / IMG_W, innerH / IMG_H);
      const ox = pad.l + (innerW - IMG_W * scale) / 2, oy = pad.t + (innerH - IMG_H * scale) / 2;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const c = canvas(Math.round(box.width * dpr), Math.round(box.height * dpr));
      c.setAttribute('aria-hidden', 'true');
      const host = img.parentElement;
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      const hostBox = host.getBoundingClientRect();
      Object.assign(c.style, {
        position: 'absolute', left: (box.left - hostBox.left) + 'px', top: (box.top - hostBox.top) + 'px',
        width: box.width + 'px', height: box.height + 'px', borderRadius: cs.borderRadius,
        pointerEvents: 'none', zIndex: '5',
      });
      const ctx = c.getContext('2d');
      const bg = cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) ? cs.backgroundColor : null;
      // On a dark header (no badge colour) skip the soft background glow: it would show as a box
      const renderer = createRenderer(ctx, assets, -ox / scale - 20, null, { ambient: !!bg });
      host.appendChild(c);
      // Hide the real image while the reveal draws it, then bring it back underneath and fade the canvas out
      img.dataset.arvPlaying = '1';
      const prevOpacity = img.style.opacity === '0' ? '' : img.style.opacity;
      img.style.opacity = '0';
      let t0 = 0, raf = 0;
      const end = () => {
        cancelAnimationFrame(raf);
        img.style.opacity = prevOpacity;
        delete img.dataset.arvPlaying;
        c.style.transition = 'opacity .25s';
        c.style.opacity = '0';
        setTimeout(() => { c.remove(); resolve(true); }, 260);
      };
      const frame = now => {
        if (!c.isConnected) { img.style.opacity = prevOpacity; delete img.dataset.arvPlaying; return resolve(false); }
        if (!t0) t0 = now;
        const t = ((now - t0) / 1000) * speed;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, c.width, c.height);
        if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
        renderer.draw(t);
        if (t < T.handoff) raf = requestAnimationFrame(frame); else end();
      };
      raf = requestAnimationFrame(frame);
    }));
  }

  window.AtamanPremiumLoginTransition = AtamanPremiumLoginTransition;
  window.AtamanPremiumLoginTransition.playOn = playOn;
  // Same reveal when the installed app is opened: plays over the start page, then fades away
  window.AtamanPremiumLoginTransition.launch = () => AtamanPremiumLoginTransition({ destination: STAY });
  window.AtamanPremiumLoginTransition.parts = { EmeraldEnergyTrail, AtamanLogoReveal, ElectricLetterReveal, TaglineReveal, DashboardTransition };
})();
