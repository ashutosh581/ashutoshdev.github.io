/* Interactive research explorables. Every number comes from the papers:
   - HKH: preferred DML model (β₁ = 0.083, β₃ = −0.00097 per CSI point), Table 5, Table 3
   - Geothermal: Table 2 (six DWSIM-verified optima)
   - Electrolysers: Table 5, Sections 3.5–3.6
   Static tables in the HTML carry the same values for screen readers / no-JS. */

(() => {
  const NS = "http://www.w3.org/2000/svg";
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const C = { s1: css("--series-1") || "#1F6AA5", s2: css("--series-2") || "#C0435E", grid: css("--grid") || "#E6EDF2", ink: css("--ink") || "#1C2A35", wash: "#EDF2F6" };
  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function el(tag, attrs = {}, parent) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  }
  function text(parent, x, y, str, attrs = {}) { const t = el("text", { x, y, ...attrs }, parent); t.textContent = str; return t; }
  const lin = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

  /* Chart shell: re-renders at the container's real width so text stays legible. */
  function chart(container, height, draw) {
    if (!container) return { update() {} };
    const tip = document.createElement("div");
    tip.className = "chart-tip";
    container.appendChild(tip);
    let state = {};
    const tipApi = {
      show(x, y, value, label) {
        tip.replaceChildren();
        const b = document.createElement("b"); b.textContent = value;
        const s = document.createElement("span"); s.textContent = label;
        tip.append(b, s);
        tip.style.left = x + "px"; tip.style.top = y + "px";
        tip.classList.add("show");
      },
      hide() { tip.classList.remove("show"); },
    };
    const render = () => {
      const w = Math.max(280, container.clientWidth || 600);
      const old = container.querySelector("svg");
      const svg = el("svg", { viewBox: `0 0 ${w} ${height}`, width: w, height });
      if (old) old.replaceWith(svg); else container.insertBefore(svg, tip);
      draw(svg, w, height, state, tipApi); // drawn while attached, so labels can be measured
    };
    if ("ResizeObserver" in window) {
      let lastW = 0;
      new ResizeObserver(() => { const w = container.clientWidth; if (w && Math.abs(w - lastW) > 2) { lastW = w; render(); } }).observe(container);
    }
    render();
    return { update(next) { state = { ...state, ...next }; render(); } };
  }

  function yGrid(svg, ticks, y, x0, x1, fmt) {
    const g = el("g", { class: "grid" }, svg);
    ticks.forEach((t) => {
      el("line", { x1: x0, x2: x1, y1: y(t), y2: y(t) }, g);
      text(svg, x0 - 8, y(t) + 4, fmt(t), { "text-anchor": "end" });
    });
  }

  function segmented(root, attr, onChange) {
    const btns = Array.from(root.querySelectorAll(`[data-${attr}]`));
    btns.forEach((b) => b.addEventListener("click", () => {
      btns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      onChange(b.dataset[attr]);
    }));
  }

  function fillRange(input) {
    const p = ((input.value - input.min) / (input.max - input.min)) * 100;
    input.style.setProperty("--fill", p + "%");
  }

  /* ═══════════ CASE A · HKH ═══════════ */
  function initHkh() {
    const root = document.getElementById("exHkh");
    if (!root) return;
    const B1 = 0.083, B3 = -0.00097, MEAN = 30.6, CI_ZERO = 47;
    const gap = (csi) => Math.exp(4 * (B1 + B3 * csi)) - 1;
    const pct = (v) => (v >= 0 ? "+" : "") + Math.round(v * 100) + "%";

    const slider = document.getElementById("hkhCsi");
    const out = document.getElementById("hkhCsiOut");
    const big = document.getElementById("hkhBig");
    const cap = document.getElementById("hkhCaption");

    const line = chart(document.getElementById("hkhLine"), 230, (svg, w, h, st, tip) => {
      const m = { l: 44, r: 18, t: 22, b: 40 };
      const x = lin(0, 50, m.l, w - m.r), y = lin(0, 0.45, h - m.b, m.t);
      el("rect", { x: x(CI_ZERO), y: m.t, width: x(50) - x(CI_ZERO), height: h - m.b - m.t, fill: C.wash }, svg);
      yGrid(svg, [0, 0.1, 0.2, 0.3, 0.4], y, m.l, w - m.r, (t) => Math.round(t * 100) + "%");
      [0, 10, 20, 30, 40, 50].forEach((t) => text(svg, x(t), h - m.b + 18, String(t), { "text-anchor": "middle" }));
      text(svg, w - m.r, h - 6, "Climate Shock Index →", { "text-anchor": "end", class: "axis-label" });
      el("line", { x1: x(MEAN), x2: x(MEAN), y1: m.t, y2: h - m.b, stroke: "#C9C3B6", "stroke-width": 1 }, svg);
      text(svg, x(MEAN) + 4, m.t + 10, "sample mean", { class: "note" });

      const pts = []; for (let c = 0; c <= 50; c += 1) pts.push([x(c), y(gap(c))]);
      el("path", { d: `M${x(0)} ${y(0)}L` + pts.map((p) => p.join(" ")).join("L") + `L${x(50)} ${y(0)}Z`, fill: C.s1, "fill-opacity": 0.1 }, svg);
      el("path", { d: "M" + pts.map((p) => p.join(" ")).join("L"), fill: "none", stroke: C.s1, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      el("line", { x1: m.l, x2: w - m.r, y1: y(0), y2: y(0), class: "baseline" }, svg);

      const c = st.csi ?? 31;
      el("circle", { cx: x(c), cy: y(gap(c)), r: 6, fill: C.s1, stroke: "#fff", "stroke-width": 2 }, svg);
      text(svg, x(c) + (x(c) > w - 90 ? -10 : 10), y(gap(c)) - 10, pct(gap(c)), { class: "val", "text-anchor": x(c) > w - 90 ? "end" : "start" });

      const hit = el("rect", { x: m.l, y: m.t, width: w - m.l - m.r, height: h - m.t - m.b, class: "hit" }, svg);
      const pick = (ev) => {
        const r = svg.getBoundingClientRect();
        const cx = Math.max(0, Math.min(50, Math.round(((ev.clientX - r.left) * (w / r.width) - m.l) / (w - m.l - m.r) * 50)));
        return cx;
      };
      hit.addEventListener("pointermove", (ev) => {
        const cx = pick(ev);
        tip.show(x(cx), y(gap(cx)), pct(gap(cx)), `CSI ${cx}${cx >= CI_ZERO ? " · CI includes zero" : ""}`);
      });
      hit.addEventListener("pointerleave", () => tip.hide());
      hit.addEventListener("click", (ev) => { slider.value = pick(ev); slider.dispatchEvent(new Event("input")); });
    });

    const update = () => {
      const c = Number(slider.value);
      out.textContent = c;
      fillRange(slider);
      big.textContent = pct(gap(c));
      let s = `model-implied advantage of Tier 5 over Tier 1 households, within districts, at a Climate Shock Index of ${c}`;
      if (Math.abs(c - MEAN) < 1) s += " (the sample mean)";
      s += ".";
      if (c >= CI_ZERO) s += " At this intensity the 95% confidence interval includes zero — the advantage is no longer statistically detectable.";
      cap.textContent = s;
      slider.setAttribute("aria-valuetext", `Shock index ${c}: advantage ${pct(gap(c))}`);
      line.update({ csi: c });
    };
    slider.addEventListener("input", update);
    update();

    const bars = [
      { g: "0–15", v: 1.01, lo: 0.80, hi: 1.25, n: "2,120" },
      { g: "15–30", v: 1.09, lo: 0.94, hi: 1.25, n: "2,815" },
      { g: "30–40", v: 0.78, lo: 0.59, hi: 1.00, n: "1,409" },
      { g: "> 40", v: 0.38, lo: 0.24, hi: 0.55, n: "1,739" },
    ];
    let barChart;
    const drawBars = () => chart(document.getElementById("hkhBars"), 240, (svg, w, h, st, tip) => {
      const m = { l: 44, r: 12, t: 26, b: 42 };
      const y = lin(0, 1.4, h - m.b, m.t);
      yGrid(svg, [0, 0.5, 1.0], y, m.l, w - m.r, (t) => Math.round(t * 100) + "%");
      const band = (w - m.l - m.r) / bars.length;
      bars.forEach((d, i) => {
        const cx = m.l + band * (i + 0.5), bw = 24;
        const top = y(d.v), base = y(0);
        el("path", { d: `M${cx - bw / 2} ${base}V${top + 4}a4 4 0 0 1 4-4h${bw - 8}a4 4 0 0 1 4 4V${base}Z`, fill: C.s1 }, svg);
        el("line", { x1: cx, x2: cx, y1: y(d.lo), y2: y(d.hi), stroke: C.ink, "stroke-width": 1.5 }, svg);
        [d.lo, d.hi].forEach((v) => el("line", { x1: cx - 6, x2: cx + 6, y1: y(v), y2: y(v), stroke: C.ink, "stroke-width": 1.5 }, svg));
        text(svg, cx, y(d.hi) - 8, Math.round(d.v * 100) + "%", { class: "val", "text-anchor": "middle" });
        text(svg, cx, h - m.b + 18, d.g, { "text-anchor": "middle" });
        const hit = el("rect", { x: cx - band / 2 + 4, y: m.t, width: band - 8, height: h - m.t - m.b, class: "hit", tabindex: 0 }, svg);
        const show = () => tip.show(cx, y(d.hi), `${Math.round(d.v * 100)}% gap`, `CSI ${d.g} · CI ${Math.round(d.lo * 100)}–${Math.round(d.hi * 100)}% · ${d.n} households`);
        hit.addEventListener("pointerenter", show); hit.addEventListener("focus", show);
        hit.addEventListener("pointerleave", tip.hide); hit.addEventListener("blur", tip.hide);
      });
      el("line", { x1: m.l, x2: w - m.r, y1: y(0), y2: y(0), class: "baseline" }, svg);
      text(svg, w - m.r, h - 6, "Climate Shock Index group →", { "text-anchor": "end", class: "axis-label" });
    });

    segmented(root, "view", (v) => {
      root.querySelector('[data-panel="model"]').hidden = v !== "model";
      root.querySelector('[data-panel="raw"]').hidden = v !== "raw";
      if (v === "raw" && !barChart) barChart = drawBars();
    });

    initHkhMap();
  }

  /* Real map: basins at their geographic locations, bubble = chosen measure (Table 3). */
  function initHkhMap() {
    const map = document.getElementById("hkhMap");
    if (!map) return;
    // On phones the map pans sideways; open it centred on Nepal (Koshi)
    const wrap = map.closest(".map-wrap");
    const centre = () => {
      if (wrap.scrollWidth > wrap.clientWidth + 4) wrap.scrollLeft = wrap.scrollWidth * (560 / 960) - wrap.clientWidth / 2;
    };
    window.addEventListener("artifact:shown", (e) => { if (e.detail === "art-hkh") requestAnimationFrame(centre); });
    centre();
    const BASINS = {
      indus: { name: "Upper Indus, Pakistan", n: 1139, eti: 2.39, csi: 18.4, cook: 98.2, shock: 85.3 },
      koshi: { name: "Koshi, Nepal", n: 2310, eti: 2.70, csi: 39.1, cook: 93.0, shock: 99.5 },
      brahmaputra: { name: "Eastern Brahmaputra, India", n: 2647, eti: 2.27, csi: 35.4, cook: 81.4, shock: 97.0 },
      salween: { name: "Salween–Mekong, China", n: 1987, eti: 4.46, csi: 21.3, cook: 51.5, shock: 91.0 },
    };
    const FMT = {
      n: (v) => v.toLocaleString("en-US") + " households",
      csi: (v) => "shock index " + v.toFixed(1),
      eti: (v) => "energy tier " + v.toFixed(2),
      cook: (v) => v.toFixed(1) + "% cooking-deprived",
    };
    const RANGE = {}; // per-measure max, so the biggest basin gets the biggest bubble
    Object.keys(FMT).forEach((k) => (RANGE[k] = Math.max(...Object.values(BASINS).map((b) => b[k]))));
    const pins = Array.from(map.querySelectorAll(".basin"));
    const card = document.getElementById("basinCard");
    let metric = "n";

    const draw = () => {
      pins.forEach((g) => {
        const b = BASINS[g.dataset.basin];
        const r = 8 + 28 * Math.sqrt(b[metric] / RANGE[metric]);   // area ∝ value
        g.querySelectorAll("circle").forEach((c) => c.setAttribute("r", r.toFixed(1)));
        g.querySelector("text.val").textContent = FMT[metric](b[metric]);
      });
    };
    const choose = (g) => {
      pins.forEach((p) => p.classList.toggle("active", p === g));
      const b = BASINS[g.dataset.basin];
      card.querySelector("h4").textContent = b.name;
      const stats = card.querySelector(".basin-stats");
      stats.replaceChildren();
      [[b.n.toLocaleString("en-US"), "households"], [b.csi.toFixed(1), "mean shock index"], [b.eti.toFixed(2), "mean energy tier index"],
       [b.cook.toFixed(1) + "%", "cooking-deprived"], [b.shock.toFixed(1) + "%", "reported a shock"]]
        .forEach(([v, l]) => { const d = document.createElement("div"); const s = document.createElement("b"); s.textContent = v; d.append(s, l); stats.appendChild(d); });
    };
    pins.forEach((g) => {
      g.addEventListener("click", () => choose(g));
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(g); } });
    });
    segmented(document.getElementById("hkhMetric"), "metric", (m) => { metric = m; draw(); });
    draw();
  }

  /* ═══════════ CASE B · GEOTHERMAL ═══════════ */
  function initGeo() {
    const slider = document.getElementById("geoCo2");
    if (!slider) return;
    const T = [
      { co2: 0.5, sr: 0.671, mp: 317, mb: 268, w: 27612, eta: 20.3 },
      { co2: 1.0, sr: 0.681, mp: 315, mb: 270, w: 27098, eta: 20.2 },
      { co2: 1.5, sr: 0.689, mp: 313, mb: 272, w: 26310, eta: 20.1 },
      { co2: 2.0, sr: 0.698, mp: 311, mb: 274, w: 25540, eta: 19.9 },
      { co2: 2.5, sr: 0.704, mp: 309, mb: 276, w: 24745, eta: 19.8 },
      { co2: 3.0, sr: 0.710, mp: 307, mb: 278, w: 23921, eta: 19.7 },
    ];
    const $ = (id) => document.getElementById(id);
    const setVal = (id, v, unit) => { const e = $(id); e.replaceChildren(document.createTextNode(v)); const s = document.createElement("small"); s.textContent = unit; e.appendChild(s); };
    const bubbles = $("geoBubbles");
    const BUBBLE_POS = [[252, 10], [262, 24], [248, 30], [258, 6], [244, 18], [266, 14], [254, 34], [240, 8], [262, 32], [246, 26], [236, 22], [256, 18]];

    const small = (id, key, fmt, domain, ticks) => chart($(id), 170, (svg, w, h, st, tip) => {
      const m = { l: 52, r: 14, t: 16, b: 30 };
      const x = lin(0.5, 3.0, m.l + 6, w - m.r - 6), y = lin(domain[0], domain[1], h - m.b, m.t);
      yGrid(svg, ticks, y, m.l, w - m.r, fmt);
      T.forEach((d) => text(svg, x(d.co2), h - m.b + 16, d.co2.toFixed(1) + "%", { "text-anchor": "middle" }));
      el("path", { d: "M" + T.map((d) => `${x(d.co2)} ${y(d[key])}`).join("L"), fill: "none", stroke: C.s1, "stroke-width": 2, "stroke-linejoin": "round" }, svg);
      const sel = st.i ?? 0;
      T.forEach((d, i) => {
        const on = i === sel;
        el("circle", { cx: x(d.co2), cy: y(d[key]), r: on ? 6 : 4, fill: on ? C.s2 : C.s1, stroke: "#fff", "stroke-width": 2 }, svg);
        const hit = el("circle", { cx: x(d.co2), cy: y(d[key]), r: 14, class: "hit" }, svg);
        hit.addEventListener("pointerenter", () => tip.show(x(d.co2), y(d[key]), fmt(d[key], true), `CO₂ ${d.co2.toFixed(1)}%`));
        hit.addEventListener("pointerleave", tip.hide);
        hit.addEventListener("click", () => { slider.value = i; slider.dispatchEvent(new Event("input")); });
      });
      const d = T[sel], prev = T[sel - 1] || T[sel + 1];
      const right = x(d.co2) > w - 70;
      const below = prev && y(prev[key]) < y(d[key]);  // line arrives from above: label underneath
      text(svg, x(d.co2) + (right ? -10 : 10), y(d[key]) + (below ? 20 : -10), fmt(d[key], true), { class: "val", "text-anchor": right ? "end" : "start" });
    });
    const pChart = small("geoPowerChart", "w", (v, full) => full ? (v / 1000).toFixed(1) + " MW" : (v / 1000).toFixed(0) + " MW", [23000, 28500], [24000, 26000, 28000]);
    const sChart = small("geoSrChart", "sr", (v) => v.toFixed(3).replace(/0$/, ""), [0.66, 0.72], [0.67, 0.69, 0.71]);

    const update = () => {
      const i = Number(slider.value), d = T[i];
      fillRange(slider);
      $("geoCo2Out").textContent = d.co2.toFixed(1) + "%";
      slider.setAttribute("aria-valuetext", `${d.co2.toFixed(1)} percent CO2: split ratio ${d.sr}, net power ${d.w} kilowatts`);
      $("geoSR").textContent = "SR* " + d.sr.toFixed(3);
      $("geoSRcap").textContent = d.co2 < 1.8
        ? `optimal split ratio at ${d.co2.toFixed(1)}% CO₂ — about ${Math.round(d.sr * 100)}% of the pentane goes to the steam heater.`
        : `at ${d.co2.toFixed(1)}% CO₂ the optimum shifts up toward 0.71 as the gas reshapes the steam-side pinch — ${Math.round(d.sr * 100)}% to the steam heater.`;
      setVal("geoTileP", String(d.mp), "kg/s");
      setVal("geoTileB", String(d.mb), "kg/s");
      setVal("geoTileW", d.w.toLocaleString("en-US"), "kW");
      setVal("geoTileE", d.eta.toFixed(1), "%");
      const TOTAL = 64;
      $("geoTop").setAttribute("stroke-width", (TOTAL * d.sr).toFixed(1));
      $("geoBot").setAttribute("stroke-width", (TOTAL * (1 - d.sr)).toFixed(1));
      $("geoE1Share").textContent = (d.sr * 100).toFixed(1) + "% of pentane";
      $("geoE2Share").textContent = ((1 - d.sr) * 100).toFixed(1) + "% of pentane";
      $("geoPentane").textContent = d.mp + " kg/s";
      $("geoPower").textContent = (d.w / 1000).toFixed(1) + " MW";
      $("geoRotor").style.animationDuration = (1.6 * 27612 / d.w).toFixed(2) + "s"; // spins slower as power falls
      bubbles.replaceChildren();
      BUBBLE_POS.slice(0, Math.round(d.co2 * 4)).forEach(([cx, cy]) => el("circle", { cx, cy, r: 3 }, bubbles));
      pChart.update({ i }); sChart.update({ i });
    };
    slider.addEventListener("input", update);
    update();
  }

  /* ═══════════ CASE C · ELECTROLYSERS ═══════════ */
  function initH2() {
    const root = document.getElementById("exH2");
    if (!root) return;
    const D = {
      2023: [{ gw: 1, c: 1.85, lo: 1.27, hi: 4.31 }, { gw: 2, c: 3.46, lo: 2.36, hi: 7.17 }, { gw: 4, c: 5.73, lo: 3.92, hi: 10.38, ib: 7.13 }],
      2024: [{ gw: 1, c: 2.38, lo: 1.10, hi: 6.41 }, { gw: 2, c: 4.38, lo: 2.04, hi: 10.81 }, { gw: 4, c: 8.41, lo: 4.13, hi: 18.16, ib: 11.18 }],
      2025: [{ gw: 1, c: 1.58, lo: 0.86, hi: 3.92 }, { gw: 2, c: 2.88, lo: 1.58, hi: 6.49 }, { gw: 4, c: 5.16, lo: 2.86, hi: 10.80, ib: 6.62 }],
    };
    let year = 2024, gw = 4;
    const big = document.getElementById("h2Big"), cap = document.getElementById("h2Cap");

    const range = chart(document.getElementById("h2Range"), 210, (svg, w, h, st, tip) => {
      const m = { l: 56, r: 22, t: 10, b: 36 };
      const x = lin(0, 20, m.l, w - m.r);
      const rows = D[st.year ?? 2024], rh = (h - m.t - m.b) / rows.length;
      const g = el("g", { class: "grid" }, svg);
      [0, 5, 10, 15, 20].forEach((t) => {
        el("line", { x1: x(t), x2: x(t), y1: m.t, y2: h - m.b }, g);
        text(svg, x(t), h - m.b + 18, String(t), { "text-anchor": "middle" });
      });
      text(svg, w - m.r, h - 4, "€/MWh above a price-taking plan →", { "text-anchor": "end", class: "axis-label" });
      rows.forEach((d, i) => {
        const cy = m.t + rh * (i + 0.5), on = d.gw === (st.gw ?? 4);
        if (on) el("rect", { x: m.l - 52, y: cy - rh / 2 + 3, width: w - m.r - m.l + 52, height: rh - 6, rx: 6, fill: C.wash }, svg);
        text(svg, m.l - 12, cy + 4, `${d.gw} GW`, { "text-anchor": "end", "font-weight": on ? 600 : 400, fill: on ? C.ink : undefined });
        el("line", { x1: x(d.lo), x2: x(d.hi), y1: cy, y2: cy, stroke: C.s1, "stroke-width": 2, "stroke-linecap": "round" }, svg);
        [d.lo, d.hi].forEach((v) => el("line", { x1: x(v), x2: x(v), y1: cy - 6, y2: cy + 6, stroke: C.s1, "stroke-width": 2, "stroke-linecap": "round" }, svg));
        if (d.ib) el("rect", { x: x(d.ib) - 5, y: cy - 5, width: 10, height: 10, transform: `rotate(45 ${x(d.ib)} ${cy})`, fill: C.s2, stroke: "#fff", "stroke-width": 2 }, svg);
        el("circle", { cx: x(d.c), cy, r: on ? 7 : 5.5, fill: C.s1, stroke: "#fff", "stroke-width": 2 }, svg);
        text(svg, x(d.c), cy - 12, d.c.toFixed(2), { class: "val", "text-anchor": "middle" });
        const hit = el("rect", { x: m.l - 52, y: cy - rh / 2, width: w - m.r - m.l + 52, height: rh, class: "hit", tabindex: 0, role: "button", "aria-label": `${d.gw} gigawatt fleet` }, svg);
        const show = () => tip.show(x(d.c), cy - 8, `+${d.c.toFixed(2)} €/MWh`, `${d.gw} GW · range ${d.lo}–${d.hi}${d.ib ? ` · Iberian-corrected ${d.ib}` : ""}`);
        hit.addEventListener("pointerenter", show); hit.addEventListener("focus", show);
        hit.addEventListener("pointerleave", tip.hide); hit.addEventListener("blur", tip.hide);
        const pick = () => { gw = d.gw; refresh(); };
        hit.addEventListener("click", pick);
        hit.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      });
    });

    const refresh = () => {
      const d = D[year].find((r) => r.gw === gw);
      big.textContent = `+${d.c.toFixed(2)} €/MWh`;
      cap.textContent = `for a ${gw} GW fleet in ${year} — central estimate; range ${d.lo.toFixed(2)}–${d.hi.toFixed(2)} €/MWh.` +
        (d.ib ? ` Correcting the price response with the Iberian auction test gives ${d.ib.toFixed(2)}.` : "");
      range.update({ year, gw });
    };
    segmented(root, "year", (y) => { year = Number(y); refresh(); });
    refresh();

    // Rules: diverging bar, windiest hours
    const WIND = [
      { k: "existing", label: "Existing wind", v: 8.0, note: "With existing wind, the whole fleet runs in windy, cheap hours and lifts the price there most: +8.0 €/MWh above 90% wind capacity factor." },
      { k: "new", label: "New wind (additionality)", v: -9.7, note: "When the fleet must add its own new wind, that supply arrives in exactly the hours it consumes — turning the effect to −9.7 €/MWh. Overall, additionality cuts self-cannibalisation by 57–84%." },
    ];
    let wind = "existing";
    const windChart = chart(document.getElementById("h2Wind"), 130, (svg, w, h, st) => {
      const m = { l: 12, r: 12, t: 8, b: 24 };
      const x = lin(-12, 12, m.l, w - m.r), rh = (h - m.t - m.b) / 2;
      el("line", { x1: x(0), x2: x(0), y1: m.t, y2: h - m.b, stroke: "#C9C3B6", "stroke-width": 1 }, svg);
      [-10, 0, 10].forEach((t) => text(svg, x(t), h - 6, (t > 0 ? "+" : "") + t, { "text-anchor": "middle" }));
      WIND.forEach((d, i) => {
        const cy = m.t + rh * (i + 0.5), on = d.k === (st.wind ?? "existing");
        const x0 = Math.min(x(0), x(d.v)), bw = Math.abs(x(d.v) - x(0));
        el("rect", { x: x0, y: cy - 11, width: bw, height: 22, rx: 4, fill: d.v > 0 ? C.s1 : C.s2, "fill-opacity": on ? 1 : 0.22 }, svg);
        const lx = d.v > 0 ? x(d.v) + 8 : x(d.v) - 8;
        text(svg, lx, cy + 4, (d.v > 0 ? "+" : "−") + Math.abs(d.v).toFixed(1), { class: "val", "text-anchor": d.v > 0 ? "start" : "end", opacity: on ? 1 : 0.5 });
        text(svg, d.v > 0 ? x(0) - 8 : x(0) + 8, cy + 4, d.label, { "text-anchor": d.v > 0 ? "end" : "start", opacity: on ? 1 : 0.55, "font-weight": on ? 600 : 400, fill: on ? C.ink : undefined });
      });
    });
    segmented(root, "wind", (k) => {
      wind = k;
      document.getElementById("h2WindNote").textContent = WIND.find((d) => d.k === k).note;
      windChart.update({ wind });
    });

    // Who pays: floating range bars (€ million per year)
    chart(document.getElementById("h2Who"), 130, (svg, w, h, st, tip) => {
      const m = { l: 12, r: 16, t: 8, b: 24 };
      const x = lin(0, 800, m.l, w - m.r);
      const rows = [{ l: "Other consumers", lo: 387, hi: 707, c: C.s1 }, { l: "The fleet itself", lo: 99, hi: 171, c: C.s2 }];
      const rh = (h - m.t - m.b) / 2;
      const g = el("g", { class: "grid" }, svg);
      [0, 200, 400, 600, 800].forEach((t) => { el("line", { x1: x(t), x2: x(t), y1: m.t, y2: h - m.b }, g); text(svg, x(t), h - 6, t === 0 ? "€0" : `€${t}m`, { "text-anchor": "middle" }); });
      rows.forEach((d, i) => {
        const cy = m.t + rh * (i + 0.5);
        el("rect", { x: x(d.lo), y: cy - 8, width: x(d.hi) - x(d.lo), height: 16, rx: 4, fill: d.c }, svg);
        const labelLeft = x(d.lo) > 150;
        const lab = text(svg, labelLeft ? x(d.lo) - 8 : x(d.hi) + 8, cy + 4, `${d.l}: €${d.lo}–${d.hi}m`, { "text-anchor": labelLeft ? "end" : "start", fill: C.ink });
        // narrow screens: if the label can't sit beside the bar, put it above, kept inside the plot
        let len = 0; try { len = lab.getComputedTextLength(); } catch (e) { /* hidden */ }
        const fits = labelLeft ? x(d.lo) - 8 - len >= m.l : x(d.hi) + 8 + len <= w - m.r;
        if (len && !fits) {
          lab.setAttribute("text-anchor", "start"); lab.setAttribute("y", cy - 13);
          lab.setAttribute("x", Math.max(m.l, Math.min(x(d.lo), w - m.r - len)));
        }
        const hit = el("rect", { x: m.l, y: cy - rh / 2, width: w - m.l - m.r, height: rh, class: "hit" }, svg);
        hit.addEventListener("pointerenter", () => tip.show(x((d.lo + d.hi) / 2), cy - 8, `€${d.lo}–${d.hi}m / yr`, d.l));
        hit.addEventListener("pointerleave", tip.hide);
      });
    });
  }

  /* ═══════════ C · ELECTROLYSERS — animated day-ahead price ═══════════ */
  function initH2Day() {
    const root = document.getElementById("exH2Day");
    if (!root) return;
    // Schematic summer-day price shape (€/MWh by hour). Only the midday values
    // (11 → 27 with a 4 GW fleet) come from the paper's graphical abstract.
    const BASE = [72, 68, 65, 63, 64, 70, 82, 90, 84, 58, 34, 18, 11, 13, 22, 40, 62, 90, 112, 118, 104, 92, 84, 78, 74];
    const LIFT = { 8: 2, 9: 6, 10: 10, 11: 14, 12: 16, 13: 15, 14: 12, 15: 8, 16: 4 };
    const FLEET = BASE.map((p, h) => p + (LIFT[h] || 0));
    const x = (h) => 60 + h * (560 / 24), y = (p) => 220 - p * (180 / 130);
    const pathOf = (arr) => "M" + arr.map((p, h) => `${x(h).toFixed(1)} ${y(p).toFixed(1)}`).join("L");
    const curve = document.getElementById("h2Curve"), ghost = document.getElementById("h2Ghost");
    const dot = document.getElementById("h2Dot"), lab = document.getElementById("h2DotLabel");
    const run = document.getElementById("h2Run"), runLab = document.getElementById("h2RunLabel"), plant = document.getElementById("h2Plant");
    run.setAttribute("x", x(9)); run.setAttribute("width", x(16) - x(9)); runLab.setAttribute("x", (x(9) + x(16)) / 2);
    ghost.setAttribute("d", pathOf(BASE));
    let t = 0, raf;
    const paint = (k) => {
      const arr = BASE.map((p, h) => p + (FLEET[h] - p) * k);
      curve.setAttribute("d", pathOf(arr));
      dot.setAttribute("cx", x(12)); dot.setAttribute("cy", y(arr[12]));
      lab.setAttribute("x", x(12)); lab.setAttribute("y", y(arr[12]) - 22);
      lab.textContent = Math.round(arr[12]) + " €/MWh";
    };
    const animateTo = (target) => {
      cancelAnimationFrame(raf);
      const from = t, t0 = performance.now(), dur = REDUCED ? 1 : 900;
      const step = (now) => {
        const p = Math.min((now - t0) / dur, 1), e = 1 - Math.pow(1 - p, 3);
        t = from + (target - from) * e; paint(t);
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      const on = target === 1;
      [run, runLab, plant].forEach((n) => n.setAttribute("opacity", on ? 1 : n === plant ? 0.35 : 0));
      ghost.setAttribute("opacity", on ? 1 : 0);
    };
    segmented(root, "fleet", (v) => animateTo(v === "on" ? 1 : 0));
    paint(0);
  }

  /* ═══════════ D · E-MOBILITY ═══════════ */
  function initMobility() {
    const scene = document.getElementById("mobScene");
    if (!scene) return;
    const loop = document.getElementById("mobLoop");
    const readout = document.getElementById("mobReadout");
    let path = "bau", season = "wet";
    const T = {
      two: { bau: ["hot", "<b>Two-wheelers stall.</b> Price-constrained mass-market two-wheelers — the dominant fleet segment — stay stagnant."],
             integrated: ["good", "<b>Two-wheelers take off.</b> Targeted incentives supported by climate finance sustain mass adoption."] },
      four: { bau: ["", "<b>Four-wheelers electrify</b> through policy-driven, tax-responsive incentives."],
              integrated: ["", "<b>Four-wheelers keep electrifying</b> through policy-driven incentives."] },
      fiscal: { bau: ["hot", "<b>Fiscal gap of up to 40%:</b> eroding fuel-import revenue raises the risk of policy tightening and reversal."],
                integrated: ["good", "<b>A planned fiscal transition:</b> less exposure to fossil-fuel imports keeps policy credible."] },
    };
    const grid = () => season === "wet"
      ? ["", "<b>Wet season:</b> run-of-river hydropower output is high.", "Grid: high run-of-river output"]
      : path === "bau"
        ? ["hot", "<b>Dry season:</b> unmanaged charging amplifies adequacy stress and lowers perceived reliability.", "Dry season: adequacy stress"]
        : ["good", "<b>Dry season:</b> managed charging, battery-exchange centres and retired EV batteries as storage improve reliability.", "Dry season: managed & stored"];
    const LOOP = {
      bau: ["Fuel-import revenue erodes", "Fiscal gap up to 40%", "Policy-tightening risk", "Two-wheeler adoption suppressed", "reinforcing loop"],
      integrated: ["Climate-finance incentives", "Two-wheelers electrify", "Less fuel-import exposure", "Credible fiscal transition", "virtuous loop"],
    };
    const setLi = (k, [cls, html]) => {
      const li = readout.querySelector(`[data-k="${k}"]`);
      li.className = cls; li.querySelector("span").innerHTML = html;
    };
    const render = () => {
      scene.dataset.path = path; scene.dataset.season = season;
      ["two", "four", "fiscal"].forEach((k) => setLi(k, T[k][path]));
      const g = grid(); setLi("grid", g);
      const gt = scene.querySelector(".grid-text"), pill = scene.querySelector(".grid-pill");
      gt.textContent = g[2];
      // size the pill to its label (measured when visible, estimated when the panel is hidden)
      let tw = 0; try { tw = gt.getComputedTextLength(); } catch (e) { /* not rendered */ }
      const w = Math.ceil(Math.max(tw, g[2].length * 7.6)) + 32;
      pill.setAttribute("width", w); pill.setAttribute("x", -w / 2);
      const L = LOOP[path];
      ["ln1", "ln2", "ln3", "ln4"].forEach((c, i) => (loop.querySelector("." + c).textContent = L[i]));
      loop.querySelector(".loop-centre").textContent = L[4];
      loop.classList.toggle("good", path === "integrated");
    };
    segmented(document.getElementById("mobPath"), "path", (v) => { path = v; render(); });
    segmented(document.getElementById("mobSeason"), "season", (v) => { season = v; render(); });
    render();
  }

  /* ═══════════ E · EV BATTERIES (concept) ═══════════ */
  function initBatteries() {
    const scene = document.getElementById("batScene");
    if (!scene) return;
    const LABEL = { store: "Surplus hydro-energy charges the packs", supply: "The packs supply homes and the grid" };
    segmented(document.getElementById("batMode"), "mode", (m) => {
      scene.dataset.mode = m;
      document.getElementById("batLabel").textContent = LABEL[m];
    });
  }

  /* ═══════════ F · SOLAR COOKING ═══════════ */
  function initSolar() {
    const scene = document.getElementById("solScene");
    if (!scene) return;
    const status = document.getElementById("solStatus"), temp = document.getElementById("solTemp");
    const seg = document.getElementById("solPhaseSeg");
    const S = {
      idle: ["Morning: the block starts at ambient temperature.", ""],
      charge: ["Charging: the panels power the heater through a 5.5-hour session…", "heating…"],
      peak: ["Charged: the aluminium block peaks at 235 °C.", "235 °C"],
      cook: ["After sunset: the stored heat boils water and cooks — the block still holds up to 160 °C after the water-boiling test.", "160 °C"],
    };
    let timers = [];
    const set = (ph) => {
      scene.dataset.phase = ph;
      status.textContent = S[ph][0];
      temp.textContent = S[ph][1];
      seg.querySelectorAll("[data-phase]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.phase === ph || (ph === "charge" && b.dataset.phase === "peak"))));
    };
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    segmented(seg, "phase", (ph) => { clear(); set(ph); });
    document.getElementById("solPlay").addEventListener("click", () => {
      clear(); set("idle");
      timers.push(setTimeout(() => set("charge"), 350));
      timers.push(setTimeout(() => set("peak"), REDUCED ? 400 : 3700));
      timers.push(setTimeout(() => set("cook"), REDUCED ? 800 : 5800));
    });
    set("idle");
  }

  /* ═══════════ G · PV-THERMAL ═══════════ */
  function initPvt() {
    const scene = document.getElementById("pvtScene");
    if (!scene) return;
    const readout = document.getElementById("pvtReadout");
    let sun = "700", flow = "0.002";
    const put = (k, html) => (readout.querySelector(`[data-k="${k}"] span`).innerHTML = html);
    const render = () => {
      scene.dataset.sun = sun; scene.dataset.flow = flow;
      scene.classList.toggle("warm", sun === "1000");
      scene.querySelector(".temp-text").textContent = sun === "1000" ? "hotter cells" : "cooler cells";
      put("elec", sun === "700"
        ? "<b>Electrical efficiency is higher at 700 W/m²</b> — less heating keeps the silicon cells cooler."
        : "<b>Electrical efficiency is lower at 1,000 W/m²</b> than at 700 W/m², because the cells run hotter.");
      put("therm", "<b>Thermal efficiency is consistent</b> between the two sunlight levels.");
      put("flow", flow === "0.002"
        ? "<b>Higher flow (0.002 kg/s):</b> thermal and electrical efficiency both rise with water flow rate."
        : "<b>Lower flow (0.001 kg/s):</b> both efficiencies fall back — the study also simulates this cut from 0.002 to 0.001 kg/s as a transient.");
      readout.querySelector('[data-k="elec"]').className = sun === "700" ? "good" : "hot";
      readout.querySelector('[data-k="flow"]').className = flow === "0.002" ? "good" : "";
    };
    segmented(document.getElementById("pvtSun"), "sun", (v) => { sun = v; render(); });
    segmented(document.getElementById("pvtFlow"), "flow", (v) => { flow = v; render(); });
    render();
  }

  /* ═══════════ H · SNG BURNER ═══════════ */
  function initSng() {
    const scene = document.getElementById("sngScene");
    if (!scene) return;
    const readout = document.getElementById("sngReadout");
    const R = {
      std: { a: ["hot", "<b>Unmodified LPG burner:</b> traditional LPG equipment may not be compatible with SNG — optimisation is needed for good cooking conditions."],
             b: ["", "<b>Inlet pressure</b> has to be re-optimised for each nozzle size (Engineering Equation Solver)."],
             c: ["", "Switch to the optimised nozzle to see the study's result."],
             pill: "needs optimisation", noz: "standard LPG orifice", gauge: "inlet pressure" },
      opt: { a: ["good", "<b>1.15 mm nozzle:</b> more uniform flame temperature and complete combustion."],
             b: ["good", "<b>≈1,700 K</b> average flame temperature at <b>2.75 kPa</b> inlet pressure."],
             c: ["good", "<b>Conversion rule:</b> enlarge the LPG nozzle orifice by 40–50% — potentially faster cooking than LPG."],
             pill: "≈1,700 K average", noz: "1.15 mm orifice (+40–50%)", gauge: "2.75 kPa" },
    };
    const render = (n) => {
      scene.dataset.nozzle = n;
      const r = R[n];
      ["a", "b", "c"].forEach((k) => { const li = readout.querySelector(`[data-k="${k}"]`); li.className = r[k][0]; li.querySelector("span").innerHTML = r[k][1]; });
      scene.querySelector(".temp-text").textContent = r.pill;
      scene.querySelector(".nozzle-text").textContent = r.noz;
      scene.querySelector(".gauge-text").textContent = r.gauge;
    };
    segmented(document.getElementById("sngNozzle"), "nozzle", render);
    render("std");
  }

  document.addEventListener("DOMContentLoaded", () => {
    initHkh();
    initGeo();
    initH2();
    initH2Day();
    initMobility();
    initBatteries();
    initSolar();
    initPvt();
    initSng();
  });
})();
