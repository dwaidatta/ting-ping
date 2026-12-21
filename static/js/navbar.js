/** Shared topbar/sidebar, injected into <header id="app-header"></header> and
 *  <aside id="app-sidebar"></aside> on every page. One copy of the markup
 *  means the tabs can't drift out of sync between pages the way four
 *  hand-copied navs eventually would. */
(function () {
  const tabs = [
    { href: "/", icon: "bi-house", label: "home" },
    { href: "/monitor", icon: "bi-activity", label: "monitors" },
    { href: "/device", icon: "bi-hdd-network", label: "device status" },
    { href: "/discovery", icon: "bi-search", label: "discovery" },
    { href: "/traceroute", icon: "bi-signpost-split", label: "traceroute" },
    { href: "/resolver", icon: "bi-globe2", label: "ip resolver" },
    { href: "/speedtest", icon: "bi-speedometer2", label: "speed test" },
  ];

  const path = location.pathname;
  const navHtml = tabs
    .map((t) => {
      const active = t.href === path ? " active" : "";
      return `<a href="${t.href}" class="nav-tab${active}" title="${t.label}">
        <i class="bi ${t.icon}"></i><span class="nav-label">${t.label}</span>
      </a>`;
    })
    .join("\n      ");

  const sidebar = document.getElementById("app-sidebar");
  const header = document.getElementById("app-header");
  if (!sidebar || !header) return;

  header.innerHTML = `
    <div class="header-left">
      <button id="sidebar-mobile-toggle" class="icon-btn sidebar-mobile-btn" aria-label="Open menu" title="Open menu">
        <i class="bi bi-list"></i>
      </button>
      <a href="/" class="brand"><b>tingping</b>:<span class="brand-path">${path}</span>$<span class="brand-cursor"></span></a>
    </div>

    <div class="header-actions">
      <div id="link-status" class="link-status" title="Live websocket feed shared across pages, pushing check and device-status updates. If it drops, the page reconnects on its own.">
        <span class="link-dot"></span><span class="link-text">connecting</span>
      </div>
      <button id="theme-toggle" type="button" class="icon-btn"></button>
    </div>`;

  const themeBtn = document.getElementById("theme-toggle");
  function labelThemeButton() {
    const light = document.documentElement.dataset.theme === "light";
    themeBtn.innerHTML = `<i class="bi ${light ? "bi-moon" : "bi-sun"}"></i>`;
    themeBtn.title = light ? "Switch to dark mode" : "Switch to light mode";
    themeBtn.setAttribute("aria-label", themeBtn.title);
  }
  themeBtn.addEventListener("click", () => window.tpTheme.toggle());
  window.addEventListener("tp-theme", labelThemeButton);
  labelThemeButton();

  sidebar.innerHTML = `
    <nav class="sidebar-nav">
      ${navHtml}
    </nav>

    <div class="sidebar-footer">
      <button id="sidebar-collapse-toggle" class="icon-btn sidebar-collapse-btn"
              aria-label="Collapse sidebar" title="Collapse sidebar">
        <i class="bi bi-chevron-double-left"></i>
      </button>
    </div>`;

  // ── desktop collapse/expand, persisted across pages ──────────────────
  const STORAGE_KEY = "tp-sidebar-collapsed";
  const collapseBtn = document.getElementById("sidebar-collapse-toggle");

  function setCollapsed(collapsed) {
    sidebar.classList.toggle("collapsed", collapsed);
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
    } catch (e) {
      /* localStorage unavailable (private mode, etc.) — collapsed state just won't persist */
    }
    collapseBtn.querySelector("i").className = collapsed
      ? "bi bi-chevron-double-right"
      : "bi bi-chevron-double-left";
    const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
    collapseBtn.title = label;
    collapseBtn.setAttribute("aria-label", label);
  }

  let storedCollapsed = false;
  try {
    storedCollapsed = localStorage.getItem(STORAGE_KEY) === "1";
  } catch (e) {
    /* localStorage unavailable (private mode, etc.) — default to expanded */
  }
  setCollapsed(storedCollapsed);

  collapseBtn.addEventListener("click", () => {
    setCollapsed(!sidebar.classList.contains("collapsed"));
  });

  // ── mobile off-canvas drawer ──────────────────────────────────────────
  let backdrop = document.getElementById("sidebar-backdrop");
  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.id = "sidebar-backdrop";
    backdrop.className = "sidebar-backdrop";
    document.body.appendChild(backdrop);
  }

  function openMobile() {
    sidebar.classList.add("mobile-open");
    backdrop.classList.add("visible");
  }
  function closeMobile() {
    sidebar.classList.remove("mobile-open");
    backdrop.classList.remove("visible");
  }

  document.getElementById("sidebar-mobile-toggle").addEventListener("click", openMobile);
  backdrop.addEventListener("click", closeMobile);
})();
