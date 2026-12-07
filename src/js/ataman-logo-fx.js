/* ATAMAN header logo — emerald energy effect (same language as the sign-in reveal).
 * On load: an emerald line traces around the logo badge, a light beam sweeps across the logo
 * (lighting only the logo's own pixels), and a small spark finishes it. Then a gentle sweep
 * repeats every few seconds. CSS-only animation (GPU-friendly); reduced motion → one soft glow. */
(function () {
  'use strict';
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const css = `
    .atm-logofx { position: relative; display: inline-block; line-height: 0; border-radius: 12px; isolation: isolate; }
    .atm-logofx > img { position: relative; z-index: 1; }
    .atm-logofx-sweep {
      position: absolute; inset: 0; z-index: 2; pointer-events: none; box-sizing: border-box;
      background: linear-gradient(105deg, rgba(74,222,128,0) 38%, rgba(74,222,128,.85) 46%, #ffffff 50%, rgba(187,247,208,.9) 54%, rgba(74,222,128,0) 62%);
      background-size: 320% 100%; background-position: 110% 0; background-repeat: no-repeat;
      -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
      -webkit-mask-position: center; mask-position: center;
      -webkit-mask-size: contain; mask-size: contain;
      -webkit-mask-origin: content-box; mask-origin: content-box;
      -webkit-mask-clip: content-box; mask-clip: content-box;
      opacity: 0;
    }
    .atm-logofx-trace { position: absolute; inset: -2px; z-index: 3; width: calc(100% + 4px); height: calc(100% + 4px); overflow: visible; pointer-events: none; }
    .atm-logofx-trace rect { fill: none; stroke: #10B981; stroke-width: 2; stroke-linecap: round; stroke-dasharray: .22 1; stroke-dashoffset: 1.22; opacity: 0; filter: drop-shadow(0 0 3px #4ADE80); }
    .atm-logofx-spark { position: absolute; z-index: 4; right: 6px; top: 50%; width: 6px; height: 6px; margin-top: -3px; border-radius: 50%;
      background: #fff; box-shadow: 0 0 6px 2px #4ADE80, 0 0 14px 4px rgba(74,222,128,.55); opacity: 0; transform: scale(.3); pointer-events: none; }

    .atm-logofx.is-intro .atm-logofx-trace rect { animation: atmTrace .9s cubic-bezier(.65,0,.35,1) .1s 1 both; }
    .atm-logofx.is-intro .atm-logofx-sweep { animation: atmSweep .75s cubic-bezier(.45,.05,.25,1) .55s 1 both; }
    .atm-logofx.is-intro .atm-logofx-spark { animation: atmSpark .45s cubic-bezier(.16,1,.3,1) 1.2s 1 both; }
    .atm-logofx.is-intro { animation: atmBadgeGlow 1.6s ease-out .2s 1 both; }
    .atm-logofx.is-pulse .atm-logofx-sweep { animation: atmSweep .9s cubic-bezier(.45,.05,.25,1) 1 both; }

    @keyframes atmTrace { 0% { opacity: 0; stroke-dashoffset: 1.22; } 12% { opacity: 1; } 85% { opacity: 1; } 100% { opacity: 0; stroke-dashoffset: 0; } }
    @keyframes atmSweep { 0% { opacity: 0; background-position: 110% 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { opacity: 0; background-position: -10% 0; } }
    @keyframes atmSpark { 0% { opacity: 0; transform: scale(.3); } 35% { opacity: 1; transform: scale(1.15); } 100% { opacity: 0; transform: scale(.6); } }
    @keyframes atmBadgeGlow { 0% { box-shadow: 0 0 0 0 rgba(74,222,128,0); } 45% { box-shadow: 0 0 0 3px rgba(74,222,128,.35), 0 0 18px 2px rgba(16,185,129,.35); } 100% { box-shadow: 0 0 0 0 rgba(74,222,128,0); } }
    @keyframes atmSoftGlow { 0%,100% { box-shadow: none; } 50% { box-shadow: 0 0 0 3px rgba(74,222,128,.3); } }
    .atm-logofx.is-soft { animation: atmSoftGlow 1.2s ease-in-out 1; }
    .atm-logofx.is-glow { animation: atmBadgeGlow 1.6s ease-out 1 both; }`;

  function setup() {
    const img = document.querySelector('.portal-nav .brand-logo-img');
    if (!img || img.closest('.atm-logofx')) return;

    const style = document.createElement('style');
    style.id = 'atmLogoFxStyles';
    style.textContent = css;
    document.head.appendChild(style);

    const wrap = document.createElement('span');
    wrap.className = 'atm-logofx';
    wrap.setAttribute('aria-hidden', 'false');
    img.replaceWith(wrap);
    wrap.appendChild(img);

    if (reduced) {
      wrap.classList.add('is-soft');
      return;
    }

    // Light layer matches the logo's padding so the mask lines up with the logo pixels exactly
    const sweep = document.createElement('span');
    sweep.className = 'atm-logofx-sweep';
    sweep.setAttribute('aria-hidden', 'true');
    const applyGeometry = () => {
      const cs = getComputedStyle(img);
      sweep.style.padding = cs.padding;
      sweep.style.borderRadius = cs.borderRadius;
      wrap.style.borderRadius = cs.borderRadius;
      const src = `url("${img.currentSrc || img.src}")`;
      sweep.style.webkitMaskImage = src;
      sweep.style.maskImage = src;
      // The traced border only makes sense when the logo sits on a badge (phones)
      const hasBadge = cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor);
      trace.style.display = hasBadge ? '' : 'none';
      const r = parseFloat(cs.borderTopLeftRadius) || 0;
      rect.setAttribute('rx', String(r + 2));
    };

    const NS = 'http://www.w3.org/2000/svg';
    const trace = document.createElementNS(NS, 'svg');
    trace.setAttribute('class', 'atm-logofx-trace');
    trace.setAttribute('aria-hidden', 'true');
    const rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('x', '1'); rect.setAttribute('y', '1');
    rect.setAttribute('width', 'calc(100% - 2px)'); rect.setAttribute('height', 'calc(100% - 2px)');
    rect.setAttribute('pathLength', '1');
    trace.appendChild(rect);
    const sizeRect = () => {
      const b = wrap.getBoundingClientRect();
      rect.setAttribute('width', String(Math.max(0, b.width + 2)));
      rect.setAttribute('height', String(Math.max(0, b.height + 2)));
    };

    const spark = document.createElement('span');
    spark.className = 'atm-logofx-spark';
    spark.setAttribute('aria-hidden', 'true');

    wrap.append(sweep, trace, spark);

    const play = cls => {
      wrap.classList.remove('is-intro', 'is-pulse');
      void wrap.offsetWidth; // restart the CSS animation
      wrap.classList.add(cls);
    };
    // Preferred: the same reveal as the sign-in animation, played inside the logo itself —
    // beam traces the leaf symbol, lights A·T·A·M·A·N one by one, then the tagline appears.
    const reveal = window.AtamanPremiumLoginTransition && window.AtamanPremiumLoginTransition.playOn;
    // Loop: reveal → hold the finished logo ~2 s → reveal again (paused while the page is hidden)
    let loopTimer = 0;
    const HOLD_MS = 2000;
    const playReveal = () => {
      clearTimeout(loopTimer);
      if (document.hidden) return; // resumes on visibilitychange

      reveal(img, { speed: 2.6 }).finally(() => {

        loopTimer = setTimeout(playReveal, HOLD_MS);
      });
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) playReveal(); });
    const start = () => {
      applyGeometry();
      sizeRect();
      if (reveal) {
        trace.style.display = 'none';
        playReveal();
        return;
      }
      // Fallback (reveal script not on this page): edge trace + light sweep
      play('is-intro');
      setInterval(() => { if (!document.hidden) play('is-pulse'); }, 7000);
    };
    window.addEventListener('resize', () => { applyGeometry(); sizeRect(); });
    if (img.complete && img.naturalWidth) requestAnimationFrame(start);
    else img.addEventListener('load', () => requestAnimationFrame(start), { once: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, { once: true });
  else setup();
})();
