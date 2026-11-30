// Runs before the page is first drawn: puts back this device's theme, as
// src/lib/theme.ts saved it, so another theme never flashes first.
(function () {
  try {
    var boot = JSON.parse(localStorage.getItem("regroup.theme.boot") || "null");
    if (!boot) return;
    var root = document.documentElement;
    root.classList.toggle("dark", boot.dark === true);
    root.classList.toggle("gradient", boot.gradient === true);
    // Android's status and navigation bar icons, from the first frame.
    if (window.RegroupWindow) window.RegroupWindow.setDark(boot.dark === true);
    var vars = boot.vars || {};
    for (var name in vars) {
      if (/^--[a-z0-9-]+$/.test(name) && typeof vars[name] === "string") root.style.setProperty(name, vars[name]);
    }
  } catch (e) {
    // Nothing saved, or unreadable: the page starts dark, as before.
  }
})();
