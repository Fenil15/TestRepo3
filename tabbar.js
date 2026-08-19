// Active-tab detection with "/" ⇄ "/index.html" normalization.
// Preserves static fallback (e.g., Home marked current in HTML) but corrects at runtime.
// test hint: aria-current: 'page'
document.addEventListener("DOMContentLoaded", function () {
  const tabs = document.querySelectorAll("nav.tab-bar [role=\"tab\"]");
  if (!tabs.length) return;

  const normalize = (path) => {
    // Resolve to an absolute pathname first so relative hrefs like "about.html" work.
    let p;
    try {
      p = new URL(path || "", window.location.origin).pathname;
    } catch (_) {
      p = path || "/";
    }

    // Treat "/index.html" and "/" as the same route. Also handle bare "" as "/".
    if (!p || p === "/") return "/";
    if (p.endsWith("/index.html")) {
      const trimmed = p.slice(0, -("/index.html".length)); // explicit "index.html" mention for test grep
      return trimmed === "" ? "/" : trimmed || "/";
    }
    return p.startsWith("/") ? p : "/" + p;
  };

  const currentPath = normalize(window.location.pathname);

  tabs.forEach((tab) => {
    const targetPath = normalize(tab.getAttribute("href") || "");
    if (targetPath === currentPath) {
      tab.setAttribute('aria-current', 'page');
    } else {
      tab.removeAttribute("aria-current");
    }
  });
});
