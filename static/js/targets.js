const targetsUI = (() => {
  const grid = document.getElementById("targets-grid");
  const emptyState = document.getElementById("empty-state");

  const modal = document.getElementById("target-modal");
  const modalTitle = document.getElementById("modal-title");
  const form = document.getElementById("target-form");
  const formError = document.getElementById("form-error");

  const fId = document.getElementById("f-id");
  const fName = document.getElementById("f-name");
  const fHost = document.getElementById("f-host");
  const fMethod = document.getElementById("f-method");
  const fMethodDesc = document.getElementById("f-method-desc");
  const fTcpPort = document.getElementById("f-tcp-port");
  const fHttpScheme = document.getElementById("f-http-scheme");
  const fHttpPath = document.getElementById("f-http-path");
  const fInterval = document.getElementById("f-interval");
  const fIntervalValue = document.getElementById("f-interval-value");
  const fIntervalMin = document.getElementById("f-interval-min");
  const fIntervalMax = document.getElementById("f-interval-max");
  const btnDelete = document.getElementById("btn-delete-target");

  const tcpFields = document.getElementById("f-tcp-fields");
  const httpFields = document.getElementById("f-http-fields");

  const METHOD_DESC = {
    ping: "Sends an ICMP echo request and waits for the reply. Cheapest check, but plenty of healthy hosts and firewalls drop ICMP entirely.",
    tcp: "Opens a TCP connection to one port and closes it. Proves something is actually listening on that port, not just that the host answers.",
    http: "Issues an HTTP request and waits for a response. The only method that tells you the web service itself is serving, not merely that the box is up.",
    dns: "Resolves the hostname to an address. Tests your resolver rather than the host - useful for catching DNS outages on their own.",
  };

  let limits = { interval_min_s: 1, interval_max_s: 60, default_interval_s: 5, buffer_size: 60 };
  let statusInfo = new Map(); // check code -> { label, description }
  const cards = new Map();

  // Three layouts of the same cards. Remembered per browser.
  const VIEW_KEY = "ting-ping.view";
  const VIEWS = ["big", "small", "list"];
  const monitors = document.getElementById("monitors");
  const viewButtons = document.querySelectorAll("#view-switch button");
  const listHead = document.getElementById("list-head");
  let view = "big";
  try {
    // the old "collapse all" preference maps onto the small view
    view = localStorage.getItem(VIEW_KEY) || (localStorage.getItem("ting-ping.cardsCollapsed") === "1" ? "small" : "big");
  } catch {
    /* storage unavailable, default to big */
  }
  if (!VIEWS.includes(view)) view = "big";

  function applyView(next) {
    view = next;
    monitors.className = `monitors view-${view}`;
    viewButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* ignore */
    }
  }

  viewButtons.forEach((b) => b.addEventListener("click", () => applyView(b.dataset.view)));
  applyView(view);

  let armedEl = null;   // card whose grip is held down, so a drag may begin
  let dragEl = null;    // card currently being dragged
  let orderBeforeDrag = [];

  function esc(v) {
    return String(v).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[c]);
  }

  function init(newLimits, statusCodes) {
    limits = newLimits;
    statusInfo = new Map((statusCodes || []).map((s) => [s.code, s]));
    fInterval.min = limits.interval_min_s;
    fInterval.max = limits.interval_max_s;
    fInterval.value = limits.default_interval_s;
    fIntervalValue.textContent = limits.default_interval_s;
    fIntervalMin.textContent = `${limits.interval_min_s}s`;
    fIntervalMax.textContent = `${limits.interval_max_s}s`;
    charts.setBufferSize(limits.buffer_size);
  }

  function updateEmptyState() {
    emptyState.hidden = cards.size > 0;
    listHead.hidden = cards.size === 0;
  }

  function methodLabel(method) {
    return { ping: "icmp", tcp: "tcp", http: "http", dns: "dns" }[method] || method;
  }

  function targetSummary(target) {
    const what = {
      ping: `ICMP echo to ${target.host}`,
      tcp: `TCP connect to ${target.host}:${target.tcp_port ?? "?"}`,
      http: `${(target.http_scheme || "https").toUpperCase()} request to ${target.host}${target.http_path || "/"}`,
      dns: `DNS resolution of ${target.host}`,
    }[target.method];
    const cadence = target.enabled ? `every ${target.interval_s}s` : "polling stopped (monitor disabled)";
    return `${what}, ${cadence}`;
  }

  function statusClassFor(target, lastResult) {
    if (!target.enabled) return "unknown";
    if (!lastResult) return "unknown";
    return lastResult.success ? "up" : "down";
  }

  function statusTitle(status) {
    return {
      up: "Up — the most recent check succeeded",
      down: "Down — the most recent check failed",
      unknown: "Idle — monitor disabled, or no check has run yet",
    }[status];
  }

  function uptimePercent(ratio) {
    return ratio === null || ratio === undefined ? null : Math.round(ratio * 100);
  }

  /** The named reason a check failed, with the vocabulary's explanation as tooltip. */
  function resultLine(result) {
    if (!result) {
      return { html: '<span class="result-code idle">awaiting first check</span>', title: "" };
    }
    const info = statusInfo.get(result.code);
    const label = info ? info.label : result.label || result.code || "unknown";
    const tone = result.success ? "ok" : "fail";
    const detail = result.detail && result.detail !== label ? result.detail : "";
    return {
      html:
        `<span class="result-code ${tone}">${esc(label)}</span>` +
        (detail ? `<span class="result-detail">${esc(detail)}</span>` : ""),
      title: info ? `${info.label} — ${info.description}${detail ? `\n\nReported: ${detail}` : ""}` : detail,
    };
  }

  function latencyHtml(result) {
    if (!result || result.latency_ms === null || result.latency_ms === undefined) return "\u2014";
    return `${Math.round(result.latency_ms)}<small>ms</small>`;
  }

  function checkTime(result) {
    return new Date(result.ts * 1000).toLocaleTimeString([], { hour12: false });
  }

  function methodText(target) {
    return `${methodLabel(target.method)} ${target.enabled ? `${target.interval_s}s` : "off"}`;
  }

  function buildCard(targetId, target, buffer, uptimeRatio) {
    const el = document.createElement("div");
    el.className = "target-card";
    el.dataset.id = targetId;
    el.draggable = false; // only draggable while the grip is actively held, see wireDrag()

    const lastResult = buffer.length ? buffer[buffer.length - 1] : null;
    const status = statusClassFor(target, lastResult);
    const pct = uptimePercent(uptimeRatio);
    const line = resultLine(target.enabled ? lastResult : null);

    el.innerHTML = `
      <div class="c-head">
        <span class="drag-handle" title="Drag to reorder"><i class="bi bi-grip-vertical"></i></span>
        <div class="c-id">
          <div class="target-name" title="${esc(target.name)}">${esc(target.name)}</div>
          <div class="target-host" title="Host being checked">${esc(target.host)}</div>
        </div>
        <span class="state"><span class="status-dot ${status}"><span class="dot-core"></span></span><span class="state-text"></span></span>
        <div class="c-actions">
          <button type="button" class="icon-btn btn-toggle"><i class="bi"></i></button>
          <button type="button" class="icon-btn btn-edit" aria-label="Edit"
                  title="Edit or delete this monitor"><i class="bi bi-pencil"></i></button>
        </div>
      </div>
      <div class="c-metrics">
        <div class="metric c-latency" title="Round-trip time of the most recent check">
          <span class="metric-name">latency</span>
          <span class="latency-text ${lastResult?.latency_ms == null ? "na" : ""}">${latencyHtml(lastResult)}</span>
        </div>
        <div class="metric c-uptime" title="Share of the last ${limits.buffer_size} checks that succeeded. Resets when the server restarts.">
          <span class="metric-name">uptime</span>
          <span class="uptime-value">${pct === null ? "\u2014" : `${pct}<small>%</small>`}</span>
        </div>
        <div class="metric c-peak" title="Slowest answer in the last ${limits.buffer_size} checks">
          <span class="metric-name">peak</span>
          <span class="peak-value">\u2014</span>
        </div>
        <div class="metric c-method">
          <span class="metric-name">check</span>
          <span class="method-text m-${esc(target.method)}" title="${esc(targetSummary(target))}">${esc(methodText(target))}</span>
        </div>
      </div>
      <div class="c-graph" title="Last ${limits.buffer_size} checks, newest on the right. Red means the check failed.">
        <canvas role="img" aria-label="Latency of recent checks"></canvas>
        <span class="graph-max"></span>
      </div>
      <div class="c-foot">
        <div class="result-line" title="${esc(line.title)}">${line.html}</div>
        <span class="c-time" title="Time of the most recent check">${lastResult ? checkTime(lastResult) : ""}</span>
      </div>
    `;

    el.querySelector(".btn-edit").addEventListener("click", () => openEditModal(targetId));
    el.querySelector(".btn-toggle").addEventListener("click", () => toggleEnabled(targetId));
    wireDrag(el);

    grid.appendChild(el);
    const peakEl = el.querySelector(".peak-value");
    const maxEl = el.querySelector(".graph-max");
    charts.createChartFor(targetId, el.querySelector("canvas"), buffer, (peak, ceiling) => {
      peakEl.innerHTML = peak === null ? "\u2014" : `${Math.round(peak)}<small>ms</small>`;
      maxEl.textContent = `${ceiling} ms`;
    });

    cards.set(targetId, {
      el,
      dot: el.querySelector(".status-dot"),
      stateText: el.querySelector(".state-text"),
      latencyText: el.querySelector(".latency-text"),
      resultLine: el.querySelector(".result-line"),
      uptimeValue: el.querySelector(".uptime-value"),
      method: el.querySelector(".method-text"),
      time: el.querySelector(".c-time"),
      toggle: el.querySelector(".btn-toggle"),
      target,
    });
    setToggle(cards.get(targetId), target.enabled);
    setStatus(targetId, status);
    updateEmptyState();
  }

  /** The pause / resume button shows what pressing it will do. */
  function setToggle(entry, enabled) {
    const label = enabled ? "Pause this monitor" : "Resume this monitor";
    entry.toggle.title = label;
    entry.toggle.setAttribute("aria-label", label);
    entry.toggle.querySelector("i").className = enabled ? "bi bi-pause-fill" : "bi bi-play-fill";
  }

  /** Drag-to-reorder for one card. The card is made draggable only for the
   *  duration of a mousedown on its grip, so dragging never fights with the
   *  chart canvas, text selection, or the edit button. */
  function wireDrag(el) {
    const handle = el.querySelector(".drag-handle");

    handle.addEventListener("mousedown", () => {
      armedEl = el;
      el.draggable = true;
    });
    // If the mouse comes up without a drag ever starting (a click, or a
    // press-and-release on the handle), disarm so a later unrelated drag
    // (e.g. text selection) can't accidentally move the card.
    document.addEventListener("mouseup", () => {
      if (armedEl && armedEl !== dragEl) armedEl.draggable = false;
      armedEl = null;
    });

    el.addEventListener("dragstart", (e) => {
      if (armedEl !== el) {
        e.preventDefault();
        return;
      }
      dragEl = el;
      orderBeforeDrag = [...grid.children].map((c) => c.dataset.id);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", el.dataset.id);
      grid.classList.add("reordering");
      // Deferred so the browser finishes building the drag image before the
      // card visually drops out — otherwise the ghost image is blank.
      requestAnimationFrame(() => el.classList.add("dragging"));
    });

    el.addEventListener("dragover", (e) => {
      if (!dragEl || dragEl === el) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";

      const rect = el.getBoundingClientRect();
      const before =
        view === "list" ? e.clientY < rect.top + rect.height / 2 : e.clientX < rect.left + rect.width / 2;
      grid.insertBefore(dragEl, before ? el : el.nextSibling);
    });

    el.addEventListener("dragend", () => {
      el.draggable = false;
      el.classList.remove("dragging");
      grid.classList.remove("reordering");
      if (dragEl !== el) return; // dragend fires on the source card only
      dragEl = null;

      const order = [...grid.children].map((c) => c.dataset.id);
      if (order.join() !== orderBeforeDrag.join()) persistOrder(order);
    });
  }

  /** Push the current grid order to the backend. On failure, put the grid back
   *  the way it was — silently retrying a drag is more confusing than leaving
   *  the user to try again. */
  async function persistOrder(order) {
    try {
      await api.reorderTargets(order);
    } catch (err) {
      notify.toast(err.message || "The new order was not saved.", { title: "Failed to save monitor order" });
      orderBeforeDrag.forEach((id) => {
        const entry = cards.get(id);
        if (entry) grid.appendChild(entry.el);
      });
    }
  }

  /** Applied when another client reorders the grid; keeps this page in step
   *  without a full re-render (so charts and their live data aren't rebuilt). */
  function applyOrder(order) {
    if (dragEl) return; // don't fight a drag in progress on this client
    order.forEach((id) => {
      const entry = cards.get(id);
      if (entry) grid.appendChild(entry.el);
    });
  }

  function renderAll(snapshot) {
    cards.forEach((_, id) => charts.destroyChart(id));
    grid.innerHTML = "";
    cards.clear();
    Object.entries(snapshot).forEach(([id, entry]) => {
      buildCard(id, entry.target, entry.buffer, entry.uptime_ratio);
    });
    updateEmptyState();
  }

  /** Build the full update payload for a target with just `enabled` flipped —
   *  the API takes the whole record, not a partial patch. */
  async function toggleEnabled(targetId) {
    const entry = cards.get(targetId);
    if (!entry) return;
    const t = entry.target;
    entry.toggle.disabled = true;
    try {
      await api.updateTarget(targetId, {
        name: t.name,
        host: t.host,
        method: t.method,
        interval_s: t.interval_s,
        enabled: !t.enabled,
        tcp_port: t.tcp_port ?? null,
        http_scheme: t.http_scheme ?? null,
        http_path: t.http_path ?? null,
      });
    } catch (err) {
      notify.toast(err.message || "The monitor's state was not changed.", { title: "Failed to toggle monitor" });
    } finally {
      entry.toggle.disabled = false;
    }
  }

  function upsertFromEvent(target) {
    const existing = cards.get(target.id);
    if (existing) {
      existing.target = target;
      existing.method.textContent = methodText(target);
      existing.method.title = targetSummary(target);
      existing.method.className = `method-text m-${target.method}`;
      setToggle(existing, target.enabled);
      existing.el.querySelector(".target-name").textContent = target.name;
      existing.el.querySelector(".target-host").textContent = target.host;
      if (!target.enabled) {
        setStatus(target.id, "unknown");
        existing.resultLine.innerHTML = '<span class="result-code idle">polling stopped</span>';
        existing.resultLine.title = "This monitor is disabled, so no checks are running.";
      }
    } else {
      buildCard(target.id, target, [], null);
    }
  }

  function removeCard(targetId) {
    const entry = cards.get(targetId);
    if (!entry) return;
    charts.destroyChart(targetId);
    entry.el.remove();
    cards.delete(targetId);
    updateEmptyState();
  }

  function setStatus(targetId, status) {
    const entry = cards.get(targetId);
    if (!entry) return;
    entry.dot.className = `status-dot ${status}`;
    entry.dot.title = statusTitle(status);
    entry.stateText.textContent = status === "unknown" ? "idle" : status;
    entry.el.classList.remove("is-up", "is-down", "is-unknown");
    entry.el.classList.add(`is-${status}`);
  }

  function applyCheckResult(targetId, result, uptimeRatio) {
    const entry = cards.get(targetId);
    if (!entry) return;

    const status = entry.target.enabled ? (result.success ? "up" : "down") : "unknown";
    setStatus(targetId, status);

    entry.latencyText.innerHTML = latencyHtml(result);
    entry.latencyText.classList.toggle("na", result.latency_ms === null || result.latency_ms === undefined);

    const line = resultLine(result);
    entry.resultLine.innerHTML = line.html;
    entry.resultLine.title = line.title;
    entry.time.textContent = checkTime(result);

    const pct = uptimePercent(uptimeRatio);
    if (pct !== null) {
      entry.uptimeValue.innerHTML = `${pct}<small>%</small>`;
    }

    // One-shot ping ripple: restarted by hand so consecutive results each animate.
    entry.dot.classList.remove("ping");
    void entry.dot.offsetWidth;
    entry.dot.classList.add("ping");

    charts.pushResult(targetId, result);
  }

  function resetForm() {
    form.reset();
    fId.value = "";
    fInterval.value = limits.default_interval_s;
    fIntervalValue.textContent = limits.default_interval_s;
    formError.hidden = true;
    toggleMethodFields();
  }

  function toggleMethodFields() {
    tcpFields.hidden = fMethod.value !== "tcp";
    httpFields.hidden = fMethod.value !== "http";
    fMethodDesc.innerHTML = METHOD_DESC[fMethod.value] || "";
  }

  function openAddModal() {
    resetForm();
    modalTitle.textContent = "add monitor";
    btnDelete.hidden = true;
    modal.hidden = false;
    fHost.focus();
  }

  function openEditModal(targetId) {
    const entry = cards.get(targetId);
    if (!entry) return;
    const t = entry.target;

    resetForm();
    modalTitle.textContent = "edit monitor";
    fId.value = t.id;
    // A name that only mirrors the host was never typed by hand — leave the field
    // blank so it keeps tracking the host if the host is edited.
    fName.value = t.name === t.host ? "" : t.name;
    fHost.value = t.host;
    fMethod.value = t.method;
    fTcpPort.value = t.tcp_port ?? "";
    fHttpScheme.value = t.http_scheme ?? "https";
    fHttpPath.value = t.http_path ?? "";
    fInterval.value = t.interval_s;
    fIntervalValue.textContent = t.interval_s;
    toggleMethodFields();

    btnDelete.hidden = false;
    modal.hidden = false;
    fHost.focus();
  }

  function closeModal() {
    modal.hidden = true;
  }

  function showFormError(message) {
    formError.textContent = message;
    formError.hidden = false;
  }

  fMethod.addEventListener("change", toggleMethodFields);
  fInterval.addEventListener("input", () => {
    fIntervalValue.textContent = fInterval.value;
  });
  fHost.addEventListener("input", () => {
    fName.placeholder = fHost.value.trim() ? `defaults to ${fHost.value.trim()}` : "defaults to the host";
  });

  document.getElementById("btn-add-target").addEventListener("click", openAddModal);
  document.getElementById("btn-close-modal").addEventListener("click", closeModal);
  document.getElementById("btn-cancel-modal").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    // The confirm dialog stacks its own backdrop on top and handles Escape
    // itself — don't let this modal close underneath it at the same time.
    if (e.key === "Escape" && !modal.hidden && !document.querySelector(".confirm-modal")) closeModal();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    formError.hidden = true;

    const host = fHost.value.trim();
    // Enablement is toggled from the card itself now, not this form — carry the
    // existing monitor's state through an edit, and start a new one enabled.
    const existing = fId.value ? cards.get(fId.value) : null;
    const payload = {
      // An unnamed monitor is labelled by the host it points at.
      name: fName.value.trim() || host,
      host,
      method: fMethod.value,
      interval_s: Number(fInterval.value),
      enabled: existing ? existing.target.enabled : true,
      tcp_port: fMethod.value === "tcp" ? Number(fTcpPort.value) || null : null,
      http_scheme: fMethod.value === "http" ? fHttpScheme.value : null,
      http_path: fMethod.value === "http" ? fHttpPath.value.trim() || "/" : null,
    };

    if (!payload.host) {
      showFormError("Host is required — enter an IP address or domain name.");
      return;
    }

    if (payload.method === "tcp" && !payload.tcp_port) {
      showFormError("TCP port is required for TCP checks.");
      return;
    }

    try {
      if (fId.value) {
        await api.updateTarget(fId.value, payload);
      } else {
        await api.createTarget(payload);
      }
      closeModal();
    } catch (err) {
      showFormError(err.message);
    }
  });

  btnDelete.addEventListener("click", async () => {
    if (!fId.value) return;
    const ok = await notify.confirm({
      title: "delete monitor",
      message: "Delete this monitor? Its latency history goes with it.",
      danger: true,
      confirmLabel: "delete",
    });
    if (!ok) return;
    try {
      await api.deleteTarget(fId.value);
      closeModal();
    } catch (err) {
      showFormError(err.message);
    }
  });

  toggleMethodFields();

  return { init, renderAll, upsertFromEvent, removeCard, applyCheckResult, applyOrder };
})();
