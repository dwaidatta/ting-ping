/** Line graphs drawn on a canvas, in real device pixels so edges stay sharp at
 *  any display scaling. Newest sample on the right. A null value (a failed
 *  check) breaks the line and shades that stretch red. Colours come from the
 *  CSS tokens, so both themes work. */
const charts = (() => {
  const instances = new Map();
  let bufferSize = 60;

  function setBufferSize(size) {
    bufferSize = size;
  }

  /** The next round step (1, 2 or 5 times a power of ten) above the peak, at
   *  least 10, so the scale reads cleanly and small jitter stays small. */
  function niceCeiling(peak) {
    const target = Math.max(10, peak * 1.15);
    const magnitude = 10 ** Math.floor(Math.log10(target));
    const step = [1, 2, 5, 10].find((m) => m * magnitude >= target);
    return step * magnitude;
  }

  function create(canvas, { columns, unit = "ms", onDraw } = {}) {
    let samples = []; // { value: number | null, label: string }
    const count = () => columns || bufferSize;

    function draw() {
      const ratio = window.devicePixelRatio || 1;
      const w = Math.round(canvas.clientWidth * ratio);
      const h = Math.round(canvas.clientHeight * ratio);
      if (!w || !h) return;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");

      const css = getComputedStyle(document.documentElement);
      const color = (name) => css.getPropertyValue(name).trim();
      const line = color("--accent");
      const bad = color("--bad");
      const px = Math.max(1, Math.round(ratio));

      const shown = samples.slice(-count());
      const values = shown.filter((s) => s.value !== null).map((s) => s.value);
      const peak = Math.max(0, ...values);
      const ceiling = niceCeiling(peak);
      const step = w / (count() - 1);
      const x = (i) => w - (shown.length - 1 - i) * step;
      const y = (v) => h - px - (Math.min(v, ceiling) / ceiling) * (h - 2 * px);

      // the baseline is the only guide line
      ctx.fillStyle = color("--line-strong");
      ctx.fillRect(0, h - px, w, px);

      // consecutive failures (or answers) are drawn as one run, so no seams
      for (let i = 0; i < shown.length; ) {
        const failed = shown[i].value === null;
        let end = i;
        while (end + 1 < shown.length && (shown[end + 1].value === null) === failed) end++;

        if (failed) {
          const left = Math.max(0, Math.round(x(i) - step / 2));
          const width = Math.min(w, Math.round(x(end) + step / 2)) - left;
          ctx.fillStyle = bad;
          ctx.globalAlpha = 0.16;
          ctx.fillRect(left, 0, width, h);
          ctx.globalAlpha = 1;
          ctx.fillRect(left, h - 2 * px, width, 2 * px);
        } else {
          const from = end === i ? x(i) - step : x(i); // a lone sample still shows
          ctx.beginPath();
          ctx.moveTo(from, y(shown[i].value));
          for (let j = i; j <= end; j++) ctx.lineTo(x(j), y(shown[j].value));
          ctx.strokeStyle = line;
          ctx.lineWidth = 1.5 * ratio;
          ctx.lineJoin = "round";
          ctx.stroke();
          ctx.lineTo(x(end), h);
          ctx.lineTo(from, h);
          ctx.fillStyle = line;
          ctx.globalAlpha = 0.08;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        i = end + 1;
      }
      if (onDraw) onDraw(values.length ? peak : null, ceiling);
    }

    canvas.classList.add("graph");
    canvas.addEventListener("mousemove", (e) => {
      const shown = samples.slice(-count());
      const fromRight = Math.round((1 - e.offsetX / canvas.clientWidth) * (count() - 1));
      const sample = shown[shown.length - 1 - fromRight];
      if (!sample) {
        canvas.title = "";
        return;
      }
      const value = sample.value === null ? "check failed" : `${Math.round(sample.value)} ${unit}`;
      canvas.title = sample.label ? `${sample.label}  ${value}` : value;
    });

    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    window.addEventListener("tp-theme", draw);

    return {
      set(next) {
        samples = next.slice(-count());
        draw();
      },
      push(sample) {
        samples.push(sample);
        while (samples.length > count()) samples.shift();
        draw();
      },
      destroy() {
        observer.disconnect();
        window.removeEventListener("tp-theme", draw);
      },
    };
  }

  function toSample(result) {
    return {
      value: result.success ? result.latency_ms ?? null : null,
      label: new Date(result.ts * 1000).toLocaleTimeString(),
    };
  }

  function createChartFor(targetId, canvas, initialBuffer = [], onDraw) {
    destroyChart(targetId);
    const graph = create(canvas, { onDraw });
    instances.set(targetId, graph);
    graph.set(initialBuffer.map(toSample));
    return graph;
  }

  function pushResult(targetId, result) {
    instances.get(targetId)?.push(toSample(result));
  }

  function destroyChart(targetId) {
    instances.get(targetId)?.destroy();
    instances.delete(targetId);
  }

  return { setBufferSize, create, createChartFor, pushResult, destroyChart };
})();
