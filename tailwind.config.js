/**
 * Tailwind for ATAMAN — added alongside the existing hand-written CSS.
 *
 * Safety settings so existing pages are not affected:
 *  - prefix 'tw-'      : only classes like `tw-flex` / `tw-p-4` are generated, so existing
 *                        class names (container, hidden, text-center, …) are never restyled.
 *  - preflight: false  : Tailwind's CSS reset is off, so default element styles stay as they are.
 *
 * Output: src/css/tailwind.css (built file, served as-is by Firebase/Netlify).
 * Rebuild with `npm run tw:build`, or `npm run dev` (watches while you work).
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  prefix: 'tw-',
  content: ['./src/**/*.html', './src/js/**/*.js', '!./src/**/__*'],
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        // ATAMAN brand greens (from the existing --color-primary variables)
        ataman: {
          DEFAULT: '#166534',
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#092e18',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
