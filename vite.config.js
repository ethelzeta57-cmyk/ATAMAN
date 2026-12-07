import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, 'src');

// Pages live in src/pages/<role>/; map bare names to their folder for old-URL redirects
const pageRoles = {};
for (const role of fs.readdirSync(path.join(root, 'pages'))) {
  for (const f of fs.readdirSync(path.join(root, 'pages', role))) {
    if (f.endsWith('.html')) pageRoles[f.slice(0, -5)] = role;
  }
}

// Mirrors the redirects in firebase.json / netlify.toml so local dev behaves like production
function legacyRedirects() {
  return {
    name: 'ataman-legacy-redirects',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const [pathname, query = ''] = req.url.split('?');
        const suffix = query ? `?${query}` : '';
        let target = null;
        const name = pathname.replace(/^\//, '').replace(/\.html$/, '');
        if (pathname.startsWith('/src/')) {
          target = pathname.slice(4);
        } else if (!name.includes('/') && pageRoles[name]) {
          target = `/pages/${pageRoles[name]}/${name}.html`;
        } else {
          const m = pathname.match(/^\/pages\/[^/]+\/(assets|css|js)\/(.+)$/);
          if (m) target = `/${m[1]}/${m[2]}`;
        }
        if (target) {
          res.writeHead(301, { Location: target + suffix });
          return res.end();
        }
        next();
      });
    },
  };
}

// Pages load CSS/JS through plain <link>/<script> tags, which Vite does not track, so editing
// them never refreshed the open tab. Reload every open page when any site file changes.
// (Vite already reloads on .html changes by itself.)
function reloadOnAssetChange() {
  const watched = /\.(css|js|json|jpe?g|png|webp|svg|gif|ico)$/i;
  let timer = null;
  return {
    name: 'ataman-reload-on-asset-change',
    configureServer(server) {
      server.watcher.on('change', (file) => {
        const rel = path.relative(root, file);
        if (rel.startsWith('..') || path.isAbsolute(rel) || !watched.test(file)) return;
        clearTimeout(timer); // Tailwind rebuilds can write several times in a row
        timer = setTimeout(() => {
          server.config.logger.info(`page reload (${rel.replace(/\\/g, '/')})`, { timestamp: true });
          server.ws.send({ type: 'full-reload', path: '*' });
        }, 120);
      });
    },
  };
}

export default defineConfig({
  root,
  publicDir: false,
  appType: 'mpa',
  plugins: [legacyRedirects(), reloadOnAssetChange()],
  server: {
    port: 5174,
    strictPort: true,
    open: false,
    watch: {
      // Temporary screenshot pages (src/__visual_*.html) get locked by Windows while being
      // written/deleted; watching them crashed the dev server with EBUSY.
      ignored: ['**/__visual_*', '**/*.tmp', '**/node_modules/**', '**/.git/**'],
    },
  },
});
