/** Dark or light. Loaded in <head> so the page never flashes the wrong one.
 *  Follows the OS until the user picks, then remembers the pick. */
(function () {
  const KEY = "tp-theme";
  const system = window.matchMedia("(prefers-color-scheme: light)");

  function stored() {
    try {
      return localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }

  function apply(theme) {
    document.documentElement.dataset.theme = theme;
    window.dispatchEvent(new Event("tp-theme"));
  }

  apply(stored() || (system.matches ? "light" : "dark"));

  system.addEventListener("change", () => {
    if (!stored()) apply(system.matches ? "light" : "dark");
  });

  window.tpTheme = {
    toggle() {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      try {
        localStorage.setItem(KEY, next);
      } catch (e) {
        /* storage unavailable, the choice lasts for this page only */
      }
      apply(next);
    },
  };
})();
