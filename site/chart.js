/* A small line chart with crosshair, tooltip and keyboard control. Text always goes in as text, never as HTML. */
window.CHART = (function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  let ids = 0;

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "style") node.style.cssText = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) node.setAttribute(k, v === true ? "" : v);
    }
    node.append(...children.flat().filter((c) => c != null));
    return node;
  }
  function svg(tag, attrs, text) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text != null) node.textContent = text;
    return node;
  }

  const tip = document.getElementById("tip");
  function showTip(x, y, title, rows) {
    tip.replaceChildren(el("b", {}, title), ...rows.map(([label, value, color]) =>
      el("div", { class: "r" }, el("em", {}, color ? el("i", { style: `background:${color}` }) : null, label), el("strong", {}, value))));
    tip.style.display = "block";
    const box = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(x + 14, innerWidth - box.width - 8))}px`;
    tip.style.top = `${y - box.height - 14 < 8 ? y + 18 : y - box.height - 14}px`;
  }
  const hideTip = () => { tip.style.display = "none"; };
  addEventListener("scroll", hideTip, { passive: true });

  function step(range, count) {
    const raw = range / count, power = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 2.5, 5, 10].map((x) => x * power).find((x) => x >= raw * 0.999);
  }

  const charts = new Map();

  /**
   * opts: x, xName, xTicks, xFormat, xCell, yFormat, yTick, tipTitle, height, label (text for screen readers),
   *       series [{ name, values, color, width, dots, tip }]: null in values leaves a gap, tip holds other values for tooltip and table,
   *       context [values]: thin grey lines in the background, marks [{ x, label }], level { y, label },
   *       shade: index of the series whose gain and loss area is tinted, table: false for no table below, zero: false for an axis without zero
   */
  function line(box, opts) {
    charts.set(box, opts);
    draw(box);
    if (opts.table === false) return;
    let more = box.nextElementSibling;
    if (!more || !more.matches("details.table")) {
      more = el("details", { class: "table" }, el("summary", {}, t("Werte als Tabelle", "Values as a table")), el("div", { class: "tablewrap" }));
      more.addEventListener("toggle", () => values(box, more));
      box.after(more);
    }
    values(box, more);
  }

  /** The same figures as a table, about a dozen evenly spaced rows. */
  function values(box, more) {
    if (!more.open) return;
    const o = charts.get(box), n = o.x.length - 1, rows = Math.min(n, 12);
    const picks = [...new Set(Array.from({ length: rows + 1 }, (_, i) => Math.round((i * n) / rows)))];
    more.lastChild.replaceChildren(el("table", {},
      el("thead", {}, el("tr", {}, [o.xName, ...o.series.map((s) => s.name)].map((name) => el("th", { class: "num", scope: "col" }, name)))),
      el("tbody", {}, picks.map((i) => el("tr", {}, el("td", { class: "num" }, (o.xCell || o.xFormat)(o.x[i])), o.series.map((s) => el("td", { class: "num" }, s.values[i] == null ? "–" : o.yFormat((s.tip || s.values)[i]))))))));
  }

  function draw(box) {
    const o = charts.get(box), W = box.clientWidth;
    if (!W) return; // the chapter is hidden, drawn again when it opens
    const HT = o.height || 300, m = { l: 62, r: 16, t: 26, b: 28 };
    let min = o.level ? o.level.y : Infinity, max = o.level ? o.level.y : -Infinity;
    for (const values of [...o.series.map((s) => s.values), ...(o.context || [])]) {
      for (const v of values) if (v != null) { min = Math.min(min, v); max = Math.max(max, v); }
    }
    if (o.zero !== false) { min = Math.min(min, 0); max = Math.max(max, 0); }
    if (max - min < 1e-9) max = min + 1;
    const dy = step(max - min, 5), y0 = Math.floor(min / dy + 1e-9) * dy, y1 = Math.ceil(max / dy - 1e-9) * dy;
    const xa = o.x[0], xb = o.x[o.x.length - 1];
    const px = (v) => m.l + ((v - xa) / (xb - xa)) * (W - m.l - m.r), py = (v) => m.t + ((y1 - v) / (y1 - y0)) * (HT - m.t - m.b);
    const root = svg("svg", { viewBox: `0 0 ${W} ${HT}`, height: HT, "aria-hidden": "true" });

    for (let v = y0; v <= y1 + dy / 2; v += dy) {
      const zero = Math.abs(v) < dy / 2;
      root.append(svg("line", { x1: m.l, x2: W - m.r, y1: py(v), y2: py(v), class: zero ? "axis" : "grid" }),
        svg("text", { x: m.l - 10, y: py(v) + 4, "text-anchor": "end" }, o.yTick(zero ? 0 : v, dy)));
    }
    const dx = step(xb - xa, W < 520 ? 4 : 8), ticks = o.xTicks || [];
    if (!o.xTicks) for (let v = Math.ceil(xa / dx) * dx; v <= xb + 1e-9; v += dx) ticks.push(v);
    for (const v of ticks) {
      root.append(svg("line", { x1: px(v), x2: px(v), y1: HT - m.b, y2: HT - m.b + 5, class: "axis" }),
        svg("text", { x: Math.min(px(v), W - o.xFormat(v).length * 3.2), y: HT - 7, "text-anchor": "middle" }, o.xFormat(v)));
    }

    const path = (values) => values.map((v, i) => (v == null ? "" : `${i && values[i - 1] != null ? "L" : "M"}${px(o.x[i]).toFixed(1)} ${py(v).toFixed(1)}`)).join("");
    for (const values of o.context || []) root.append(svg("path", { d: path(values), stroke: "var(--quiet)", "stroke-width": 1, opacity: 0.45, fill: "none" }));
    if (o.shade != null) {
      const id = `clip${++ids}`, zero = py(0), area = `${path(o.series[o.shade].values)}L${px(xb).toFixed(1)} ${zero}L${px(xa).toFixed(1)} ${zero}Z`;
      const defs = svg("defs", {});
      for (const [key, top, height] of [["gain", m.t, zero - m.t], ["loss", zero, HT - m.b - zero]]) {
        const clip = svg("clipPath", { id: `${id}${key}` });
        clip.append(svg("rect", { x: m.l, y: top, width: W - m.l - m.r, height: Math.max(0, height) }));
        defs.append(clip);
      }
      root.append(defs, svg("path", { d: area, fill: "var(--gain)", opacity: 0.1, "clip-path": `url(#${id}gain)` }),
        svg("path", { d: area, fill: "var(--loss)", opacity: 0.1, "clip-path": `url(#${id}loss)` }));
    }
    if (o.level) {
      root.append(svg("line", { x1: m.l, x2: W - m.r, y1: py(o.level.y), y2: py(o.level.y), stroke: "var(--line-strong)", "stroke-width": 1.5, "stroke-dasharray": "5 4" }),
        svg("text", { x: m.l + 6, y: py(o.level.y) - 6, class: "strong" }, o.level.label));
    }
    // Labels above the plot; a label that would collide with its neighbour moves one line down.
    let edge = -Infinity;
    for (const mark of (o.marks || []).filter((k) => k.x >= xa && k.x <= xb).sort((a, b) => a.x - b.x)) {
      const width = mark.label.length * 6.6, x = Math.max(m.l + width / 2, Math.min(W - m.r - width / 2, px(mark.x)));
      const low = x - width / 2 < edge + 8;
      edge = low ? edge : x + width / 2;
      root.append(svg("line", { x1: px(mark.x), x2: px(mark.x), y1: m.t, y2: HT - m.b, stroke: "var(--line-strong)", "stroke-width": 1.5, "stroke-dasharray": "5 4" }),
        svg("text", { x, y: low ? m.t + 12 : m.t - 9, "text-anchor": "middle", class: "strong", ...(low ? { stroke: "var(--surface)", "stroke-width": 4, "paint-order": "stroke" } : {}) }, mark.label));
    }
    for (const s of o.series) root.append(svg("path", { d: path(s.values), stroke: s.color, "stroke-width": s.width || 2, fill: "none", "stroke-linejoin": "round" }));

    for (const s of o.series.filter((k) => k.dots)) {
      s.values.forEach((v, i) => root.append(svg("circle", { cx: px(o.x[i]), cy: py(v), r: 4, fill: s.color, stroke: "var(--surface)", "stroke-width": 2 })));
    }

    const hair = svg("line", { y1: m.t, y2: HT - m.b, class: "axis", visibility: "hidden" });
    const dots = o.series.map((s) => svg("circle", { r: 4.5, fill: s.color, stroke: "var(--surface)", "stroke-width": 2, visibility: "hidden" }));
    root.append(hair, ...dots);
    box.replaceChildren(root);
    box.setAttribute("aria-label", o.label);

    let cursor = null;
    const show = (i, cx, cy) => {
      cursor = i;
      for (const a of ["x1", "x2"]) hair.setAttribute(a, px(o.x[i]));
      hair.setAttribute("visibility", "visible");
      dots.forEach((d, k) => {
        const v = o.series[k].values[i];
        if (v != null) { d.setAttribute("cx", px(o.x[i])); d.setAttribute("cy", py(v)); }
        d.setAttribute("visibility", v == null ? "hidden" : "visible");
      });
      showTip(cx, cy, o.tipTitle(o.x[i]), o.series.filter((s) => s.values[i] != null).map((s) => [s.name, o.yFormat((s.tip || s.values)[i]), s.color]));
    };
    const hide = () => { [hair, ...dots].forEach((n) => n.setAttribute("visibility", "hidden")); hideTip(); };
    box.onpointermove = (e) => {
      const b = box.getBoundingClientRect(), share = (e.clientX - b.left - m.l) / (W - m.l - m.r);
      if (share < 0 || share > 1) return hide();
      const at = xa + share * (xb - xa);
      let i = o.x.findIndex((v) => v >= at);
      if (i > 0 && at - o.x[i - 1] < o.x[i] - at) i--;
      show(Math.max(i, 0), e.clientX, e.clientY);
    };
    box.onpointerleave = box.onblur = hide;
    box.onkeydown = (e) => {
      const move = { ArrowLeft: -1, ArrowRight: 1, PageUp: -10, PageDown: 10 }[e.key];
      if (!move) return;
      e.preventDefault();
      const i = Math.max(0, Math.min(o.x.length - 1, (cursor ?? Math.floor(o.x.length / 2)) + move)), b = box.getBoundingClientRect();
      show(i, b.left + px(o.x[i]), b.top + py((o.series.find((s) => s.values[i] != null) || { values: { [i]: 0 } }).values[i]));
    };
  }

  let frame;
  const redraw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => charts.forEach((_, box) => draw(box))); };
  addEventListener("resize", redraw);
  return { line, el, redraw, hideTip };
})();
