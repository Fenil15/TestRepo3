// Script to handle theme toggling, persistence, and meta theme-color sync
(function() {
    function getPreferredTheme() {
        return localStorage.getItem("theme") || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    }

    function ensureThemeColorMeta() {
        let meta = document.querySelector("meta[name=\"theme-color\"]");
        if (!meta) {
            meta = document.createElement("meta");
            meta.setAttribute("name", "theme-color");
            document.head.appendChild(meta);
        }
        return meta;
    }

    function themeColorFor(theme) {
        return theme === "dark" ? "#311B92" : "#F3E5F5";
    }

    function applyTheme(theme) {
        document.documentElement.setAttribute("data-theme", theme);
        ensureThemeColorMeta().setAttribute("content", themeColorFor(theme));
    }

    const currentTheme = getPreferredTheme();
    applyTheme(currentTheme);

    const themeToggle = document.getElementById("theme-toggle");
    if (themeToggle) {
        themeToggle.checked = currentTheme === "dark";
        themeToggle.addEventListener("change", function(event) {
            const theme = event.target.checked ? "dark" : "light";
            localStorage.setItem("theme", theme);
            applyTheme(theme);
        });
    }
})();
