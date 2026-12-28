// ramp-check configuration. Docs: https://github.com/Mayor-s-Office-of-Innovation/ramp-check#readme
//
// Accessibility checks for the built site: everything axe checks, plus
// motion, keyboard, reflow, text spacing, reading level and cross-page
// consistency. Run `npm run build`, then `npm run serve` in one shell and
// `npm run a11y` in another.
export default {
  baseURL: "http://127.0.0.1:8080",

  // A page per template: home, the guidance list, a topic, an audit, a guidance page, search, site index and 404.
  pages: [
    "/",
    "/guidance/",
    "/accessibility/",
    "/color-contrast/",
    "/wcag/",
    "/search/",
    "/site-index/",
    "/404.html",
  ],

  // The site has a light and a dark theme, so both are checked. The
  // "reduce" cell runs the motion audit. Mobile catches reflow.
  matrix: {
    colorScheme: ["light", "dark"],
    reducedMotion: ["reduce"],
    viewport: ["mobile", "desktop"],
  },

  // WCAG 2.2 A and AA block; AAA findings warn. Switch to "wcag-aaa" once the
  // AAA findings are fixed (components docs/plans/wcag-aaa.md).
  policy: "wcag22-aa",

  // Primary navigation, for the cross-page consistency check.
  consistency: { nav: "nav.navbar" },

  // Exceptions: every entry has a rule, target, reason, and expiry date.
  allowlist: "./a11y-allowlist.json",

  // Analytics would count every test visit as a real page view, so block it.
  setup: async (page) => {
    await page.route(/google-analytics\.com|googletagmanager\.com/, (route) => route.abort());
  },

  out: "ramp-check-report",
};
