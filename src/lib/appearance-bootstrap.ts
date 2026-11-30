/**
 * Inline <head> script. Runs before first paint so the page never flashes
 * the wrong theme. Kept as a plain string so nothing is bundled into it.
 *
 * 1. Start from the system color scheme.
 * 2. A saved choice in localStorage.themeData wins if it is under 7 days old.
 * 3. Apply it as html[data-theme] plus the `dark` class.
 * 4. Mark the signature intro as pending; drop the mark after 7.5 s as a safety net.
 */
export const THEME_STORAGE_KEY = "themeData";
export const THEME_MAX_AGE_MS = 604_800_000; // 7 days

export const appearanceBootstrap = `(function () {
  try {
    var d = document.documentElement;
    var theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    try {
      var saved = JSON.parse(localStorage.getItem("${THEME_STORAGE_KEY}") || "null");
      if (
        saved &&
        (saved.theme === "dark" || saved.theme === "light") &&
        typeof saved.timestamp === "number" &&
        Date.now() - saved.timestamp < ${THEME_MAX_AGE_MS}
      ) {
        theme = saved.theme;
      }
    } catch (e) {}
    d.setAttribute("data-theme", theme);
    d.classList.toggle("dark", theme === "dark");
    d.setAttribute("data-signature-intro", "pending");
    setTimeout(function () {
      d.removeAttribute("data-signature-intro");
    }, 7500);
  } catch (e) {}
})();`;
