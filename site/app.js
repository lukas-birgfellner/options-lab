/* Connects sliders, engine and charts. No framework, no external requests. */
(function () {
  "use strict";
  const { el: h, line } = CHART, $ = (id) => document.getElementById(id), en = I18N.lang === "en";
  const say = (pair) => (en ? pair[1] : pair[0]);
  const CONTRACT = 100;

  const fill = (box, ...nodes) => box.replaceChildren(...nodes.flat().filter((n) => n != null));

  /* ---------- Numbers ---------- */
  const number = (v, digits = 0) => {
    const factor = 10 ** digits, clean = Math.round(Math.abs(v) * factor) === 0 ? 0 : v;
    return new Intl.NumberFormat(I18N.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(clean).replace("-", "−");
  };
  const euro = (v, digits = 2) => {
    const text = number(v, digits), minus = text.startsWith("−") ? "−" : "";
    return en ? `${minus}€${text.replace("−", "")}` : `${text} €`;
  };
  const amount = (v) => euro(v, Math.abs(v * 100 - Math.round(v) * 100) < 0.5 ? 0 : 2); // 100 €, but 3,40 €
  const signed = (v, format) => { const text = format(v); return v > 0 && /[1-9]/.test(text) ? `+${text}` : text; };
  const percent = (v, digits = 0) => `${number(v, digits)}${en ? "%" : " %"}`;
  const days = (n) => `${number(n)} ${n === 1 ? t("Tag", "day") : t("Tage", "days")}`;
  /** Reads "4,50", "4.50", "1.250,5" and "1,250.5" in the notation of the page language. */
  function parse(text) {
    let s = text.replace(/[\s€%−]/g, (c) => (c === "−" ? "-" : ""));
    s = en ? s.replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".") : s.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
    return s === "" ? NaN : Number(s);
  }

  /* ---------- State ---------- */
  const state = { type: "call", S: 100, K: 100, days: 90, vol: 25, rate: 2, div: 0, market: null, change: { S: 5, days: 7, vol: 2 },
    strategy: "bull-put-spread", legs: [], edited: false, matrix: "vol" };
  const market = () => ({ S: state.S, T: state.days / OPT.DAYS, r: state.rate / 100, q: state.div / 100, v: state.vol / 100 });
  const option = () => ({ ...market(), type: state.type, K: state.K });
  const typeName = () => (state.type === "call" ? "Call" : "Put");

  /* ---------- Controls ---------- */
  const syncs = [];
  function slider(target, c) {
    const input = h("input", { type: "range", class: "bar", min: c.min, max: c.max, step: c.step, "aria-label": c.label }), out = h("output", {});
    input.addEventListener("input", () => { c.write(Number(input.value)); update(); });
    target.append(h("label", { class: "slider" }, h("span", {}, c.label), input, out));
    syncs.push(() => {
      const lo = typeof c.min === "function" ? c.min() : c.min, hi = typeof c.max === "function" ? c.max() : c.max, v = c.read();
      input.min = lo; input.max = hi; input.value = v;
      const at = (x) => Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
      const text = Number.isFinite(v) ? c.show(v) : "–";
      input.style.cssText = `--z:${lo < 0 ? at(0) : -1};--v:${at(v) || 0}${lo < 0 ? "" : ";--tick:0px"}`; // mark zero only where the bar can go both ways
      out.textContent = text;
      input.setAttribute("aria-valuetext", text);
    });
  }
  function segment(target, options, read, write) {
    const buttons = options.map(([value, text]) => h("button", { type: "button", onclick: () => { write(value); update(); } }, text));
    target.append(...buttons);
    syncs.push(() => buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(options[i][0] === read()))));
  }
  const plain = (key, label, min, max, step, show) => ({ label, min, max, step, show, read: () => state[key], write: (v) => { state[key] = v; } });
  const PRICE = plain("S", t("Kurs der Aktie", "Share price"), 50, 150, 1, (v) => euro(v, 0));
  const VOL = plain("vol", t("Volatilität", "Volatility"), 5, 100, 1, (v) => percent(v));
  const TIME = plain("days", t("Laufzeit", "Time to expiry"), 1, 730, 1, days);
  const RATE = plain("rate", t("Zinssatz", "Interest rate"), -1, 8, 0.25, (v) => percent(v, 2));
  const DIVIDEND = plain("div", t("Dividendenrendite", "Dividend yield"), 0, 8, 0.25, (v) => percent(v, 2));

  /* ---------- 1 One option ---------- */
  segment($("type"), [["call", "Call"], ["put", "Put"]], () => state.type, (v) => { state.type = v; state.market = null; });
  const optionSliders = [PRICE, plain("K", t("Ausübungspreis", "Strike"), 50, 150, 1, (v) => euro(v, 0)), TIME, VOL, RATE, DIVIDEND];
  for (const c of optionSliders) slider($("option-sliders"), { ...c, write: (v) => { c.write(v); state.market = null; } });

  const PRESETS = [[t("Am Geld", "At the money"), () => [100, 90]], [t("Im Geld", "In the money"), () => [state.type === "call" ? 80 : 120, 90]],
    [t("Aus dem Geld", "Out of the money"), () => [state.type === "call" ? 120 : 80, 90]], [t("Letzte Woche vor Ablauf", "Last week before expiry"), () => [100, 7]]];
  $("presets").append(...PRESETS.map(([text, values]) => h("button", { type: "button", class: "btn small", onclick: () => {
    state.S = 100; [state.K, state.days] = values(); state.market = null; update();
  } }, text)));

  const range = (from, to, count, extra = []) => {
    const xs = Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
    return [...new Set([...xs, ...extra.filter((x) => x > from && x < to)])].sort((a, b) => a - b);
  };

  function renderPrice() {
    const o = option(), p = OPT.price(o), inner = OPT.intrinsic(o), time = p - inner, g = OPT.greeks(o), early = OPT.american(o);
    const gap = euro(Math.abs(state.S - state.K), 0), up = state.type === "call";
    $("moneyness").textContent = state.S === state.K ? t("Am Geld: Kurs und Ausübungspreis sind gleich.", "At the money: price and strike are equal.")
      : inner > 0 ? t(`Im Geld: Sofort ausgeübt, brächte die Option ${gap} je Aktie.`, `In the money: exercised right now, the option would bring in ${gap} per share.`)
        : t(`Aus dem Geld: Der Kurs muss um mehr als ${gap} ${up ? "steigen" : "fallen"}, bevor sich die Ausübung lohnt.`, `Out of the money: the price has to ${up ? "rise" : "fall"} by more than ${gap} before exercising pays off.`);
    const fact = (label, value, color) => h("div", {}, h("dt", {}, color ? h("i", { style: `background:${color}` }) : null, label), h("dd", {}, value));
    fill($("price"),
      h("div", { class: "big" }, euro(p), h("small", {}, t(`je Aktie, ${euro(p * CONTRACT, 0)} für 100 Aktien`, `per share, ${euro(p * CONTRACT, 0)} for 100 shares`))),
      time >= 0 ? h("div", { class: "split", "aria-hidden": "true" }, h("i", { style: `flex:${inner};background:var(--navy)` }), h("i", { style: `flex:${time};background:var(--q4)` })) : h("div", { style: "height:14px" }),
      h("dl", { class: "facts" },
        fact(t("Innerer Wert", "Intrinsic value"), euro(inner), "var(--navy)"), fact(t("Zeitwert", "Time value"), euro(time), "var(--q4)"),
        fact(t("Endet im Geld (laut Modell)", "Ends in the money (model)"), percent(g.itm * 100)),
        fact(t("Mit vorzeitiger Ausübung", "With early exercise"), euro(early))),
      time < -0.005 ? h("p", { class: "hint" }, t("Der Zeitwert ist negativ: Diese Option lässt sich nicht vorzeitig ausüben, also muss man auf das Geld warten.",
        "The time value is negative: this option cannot be exercised early, so you have to wait for the money.")) : null);

    const x = range(Math.min(state.S, state.K) * 0.7, Math.max(state.S, state.K) * 1.3, 100, [state.S, state.K]);
    line($("value-chart"), {
      x, height: 270, xName: t("Aktie", "Share"), xCell: euro, xFormat: (v) => euro(v, 0), yFormat: (v) => euro(v), yTick: (v, d) => euro(v, d < 1 ? 1 : 0),
      tipTitle: (v) => t(`Aktie bei ${euro(v)}`, `Share at ${euro(v)}`),
      series: [
        { name: t("Wert heute", "Value today"), color: "var(--series-1)", values: x.map((S) => OPT.price({ ...o, S })) },
        { name: t("Wert am Laufzeitende", "Value at expiry"), color: "var(--series-2)", values: x.map((S) => OPT.intrinsic({ ...o, S })) }],
      marks: state.S === state.K ? [{ x: state.S, label: t("Kurs heute = Ausübungspreis", "Price today = strike") }]
        : [{ x: state.S, label: t("Kurs heute", "Price today") }, { x: state.K, label: t("Ausübungspreis", "Strike") }],
      label: t(`Wert des ${typeName()}s bei verschiedenen Aktienkursen, heute und am Laufzeitende`, `Value of the ${state.type} at different share prices, today and at expiry`),
    });
  }

  function renderGreeks() {
    const g = OPT.greeks(option()), verb = (v) => (v >= 0 ? t("gewinnt", "gains") : t("verliert", "loses")), e = (v) => euro(Math.abs(v), Math.abs(v) < 0.1 ? 3 : 2);
    const card = (name, value, text) => h("div", { class: "greek" }, h("b", {}, name), h("div", { class: "v" }, value), h("p", {}, text));
    $("greeks").replaceChildren(
      card("Delta", number(g.delta, 2), t(`Steigt die Aktie um 1 €, ${verb(g.delta)} die Option rund ${e(g.delta)}.`, `If the share rises by €1, the option ${verb(g.delta)} about ${e(g.delta)}.`)),
      card("Gamma", number(g.gamma, 3), t(`Dabei steigt das Delta selbst um ${number(g.gamma, 3)}. Knapp vor dem Laufzeitende und nahe am Ausübungspreis ist dieser Effekt am größten.`, `Delta itself then rises by ${number(g.gamma, 3)}. The effect is largest just before expiry and close to the strike.`)),
      card(t("Theta pro Tag", "Theta per day"), number(g.theta, 3), t(`Vergeht ein Tag und sonst ändert sich nichts, ${verb(g.theta)} die Option ${e(g.theta)}.`, `If a day passes and nothing else changes, the option ${verb(g.theta)} ${e(g.theta)}.`)),
      card("Vega", number(g.vega, 3), t(`Steigt die Volatilität um 1 Prozentpunkt, gewinnt die Option ${e(g.vega)}.`, `If volatility rises by 1 percentage point, the option gains ${e(g.vega)}.`)),
      card("Rho", number(g.rho, 3), t(`Steigt der Zins um 1 Prozentpunkt, ${verb(g.rho)} die Option ${e(g.rho)}.`, `If the interest rate rises by 1 percentage point, the option ${verb(g.rho)} ${e(g.rho)}.`)));
  }

  slider($("change-sliders"), { label: t("Kurs ändert sich um", "Price changes by"), min: -30, max: 30, step: 1, read: () => state.change.S, write: (v) => { state.change.S = v; }, show: (v) => signed(v, (x) => euro(x, 0)) });
  slider($("change-sliders"), { label: t("Es vergehen", "Time that passes"), min: 0, max: () => state.days, step: 1, read: () => Math.min(state.change.days, state.days), write: (v) => { state.change.days = v; }, show: days });
  slider($("change-sliders"), { label: t("Volatilität ändert sich um", "Volatility changes by"), min: () => -Math.min(15, state.vol - 1), max: 30, step: 1, read: () => Math.max(state.change.vol, -Math.min(15, state.vol - 1)), write: (v) => { state.change.vol = v; }, show: (v) => signed(v, (x) => `${number(x)} ${t("Punkte", "points")}`) });

  function renderExplain() {
    const c = { S: state.change.S, days: Math.min(state.change.days, state.days), vol: Math.max(state.change.vol, -Math.min(15, state.vol - 1)) };
    const x = OPT.explain(option(), c), rows = [
      [t("Kurs (Delta)", "Price (delta)"), x.delta], [t("Krümmung (Gamma)", "Curvature (gamma)"), x.gamma], [t("Zeit (Theta)", "Time (theta)"), x.theta],
      [t("Volatilität (Vega)", "Volatility (vega)"), x.vega], [t("Nicht erklärt", "Not explained"), x.rest, true]];
    const top = Math.max(...rows.map((r) => Math.abs(r[1])), Math.abs(x.exact), 0.01);
    const bar = (v, quiet) => h("span", { class: "bar", "aria-hidden": "true" }, h("i", { class: quiet ? "neutral" : v < 0 ? "loss" : "gain", style: `left:${v < 0 ? 50 - (Math.abs(v) / top) * 50 : 50}%;width:${(Math.abs(v) / top) * 50}%` }));
    const good = Math.abs(x.rest) <= Math.max(0.05 * Math.abs(x.exact), 0.02);
    $("explain").replaceChildren(
      ...rows.map(([name, v, quiet]) => h("div", { class: "effect" }, h("span", {}, name), bar(v, quiet), h("span", { class: "val" }, signed(v, euro)))),
      h("div", { class: "effect sum" }, h("span", {}, t("Neuer Preis minus alter Preis", "New price minus old price")), bar(x.exact), h("span", { class: "val" }, signed(x.exact, euro))),
      h("p", { class: "note-box", style: "margin:14px 0 0" }, good
        ? t("Die Griechen erklären die Veränderung fast vollständig.", "The Greeks explain almost the whole change.")
        : t(`Von ${euro(Math.abs(x.exact))} Veränderung bleiben ${euro(Math.abs(x.rest))} unerklärt. Für so große Bewegungen reicht die Näherung nicht, die Position muss voll neu bewertet werden.`,
          `Of a change of ${euro(Math.abs(x.exact))}, ${euro(Math.abs(x.rest))} remain unexplained. The approximation is not good enough for moves this large, the position has to be fully revalued.`)));
  }

  /* ---------- 2 Implied volatility ---------- */
  const priceInput = h("input", { type: "text", inputmode: "decimal", id: "iv-price", style: "width:120px;text-align:right" });
  $("iv-sliders").before(h("p", { class: "row" }, h("label", { for: "iv-price", style: "font-weight:600" }, t("Marktpreis je Aktie in €", "Market price per share in €")), priceInput));
  priceInput.addEventListener("input", () => { state.market = parse(priceInput.value); update(priceInput); });
  const ivTop = () => OPT.price({ ...option(), v: 1 });
  slider($("iv-sliders"), { label: t("Preis verschieben", "Move the price"), min: () => OPT.bounds(option()).low, max: ivTop, step: 0.01, read: () => state.market, write: (v) => { state.market = v; }, show: (v) => euro(v) });

  function renderImplied() {
    const o = option(), found = OPT.impliedVol(o, state.market);
    $("iv-option").replaceChildren(h("b", {}, t(`${typeName()} aus Kapitel 1: `, `${typeName()} from chapter 1: `)),
      t(`Kurs ${amount(state.S)}, Ausübungspreis ${amount(state.K)}, noch ${days(state.days)}, Zins ${percent(state.rate, 2)}${state.div ? `, Dividende ${percent(state.div, 2)}` : ""}.`,
        `price ${amount(state.S)}, strike ${amount(state.K)}, ${days(state.days)} left, interest rate ${percent(state.rate, 2)}${state.div ? `, dividend ${percent(state.div, 2)}` : ""}.`));
    const box = $("iv-result");
    if (found.error) {
      box.replaceChildren(h("p", { class: "warn-box" }, !Number.isFinite(state.market) ? t("Bitte einen Preis eingeben, zum Beispiel 5,20.", "Please enter a price, for example 5.20.")
        : found.error === "low" && found.low < 0.005 ? t("Der Preis muss über null liegen.", "The price has to be above zero.") : found.error === "low" ? t(`So billig kann die Option nicht sein. Unter ${euro(found.low)} könnte man sie kaufen, die Aktie ${state.type === "call" ? "leer verkaufen" : "dazukaufen"} und ohne Risiko verdienen.`,
          `The option cannot be this cheap. Below ${euro(found.low)} you could buy it, ${state.type === "call" ? "sell the share short" : "buy the share as well"} and earn a profit without risk.`)
          : t(`So teuer kann die Option nicht sein. Mehr als ${euro(found.high)} ist sie in keinem Fall wert.`, `The option cannot be this expensive. It is never worth more than ${euro(found.high)}.`)));
    } else {
      const v = found.v * 100, [from, to] = OPT.likelyRange({ ...o, v: found.v }), gap = v - state.vol;
      box.replaceChildren(h("div", { class: "big" }, percent(v, 1), h("small", {}, t("implizite Volatilität pro Jahr", "implied volatility per year"))),
        h("p", {}, v > 200 ? t("So hohe Werte kommen in der Praxis kaum vor. Meist ist dann der Preis veraltet oder falsch erfasst.", "Values this high hardly ever occur in practice. Usually the price is out of date or was entered wrongly.")
          : t(`Am Laufzeitende liegt der Kurs laut Modell in etwa zwei von drei Fällen zwischen ${euro(from)} und ${euro(to)}.`,
            `According to the model, the price at expiry lies between ${euro(from)} and ${euro(to)} in about two out of three cases.`)),
        h("p", {}, Math.abs(gap) < 0.5 ? t(`Das entspricht den ${percent(state.vol)} aus Kapitel 1.`, `That matches the ${percent(state.vol)} from chapter 1.`)
          : t(`Das sind ${number(Math.abs(gap), 1)} Punkte ${gap > 0 ? "mehr" : "weniger"} als die ${percent(state.vol)} aus Kapitel 1. Wer nur ${percent(state.vol)} erwartet, findet diese Option ${gap > 0 ? "teuer" : "billig"}.`,
            `That is ${number(Math.abs(gap), 1)} points ${gap > 0 ? "more" : "less"} than the ${percent(state.vol)} from chapter 1. If you expect ${percent(state.vol)}, this option looks ${gap > 0 ? "expensive" : "cheap"}.`)));
    }
    const x = range(1, 100, 99), values = x.map((v) => OPT.price({ ...o, v: v / 100 }));
    line($("iv-chart"), {
      x, height: 250, zero: false, xName: t("Volatilität", "Volatility"), xFormat: (v) => percent(v), yFormat: (v) => euro(v), yTick: (v, d) => euro(v, d < 1 ? 1 : 0),
      tipTitle: (v) => t(`Volatilität ${percent(v)}`, `Volatility ${percent(v)}`),
      series: [{ name: t("Preis der Option", "Price of the option"), color: "var(--series-1)", values }],
      level: Number.isFinite(state.market) && state.market <= values[values.length - 1] * 1.05 && state.market >= values[0] * 0.95 ? { y: state.market, label: t("Marktpreis", "Market price") } : null,
      marks: found.error || found.v > 1 ? [] : [{ x: found.v * 100, label: percent(found.v * 100, 1) }],
      label: t("Preis der Option bei verschiedenen Volatilitäten", "Price of the option at different volatilities"),
    });
  }

  function renderSmile() {
    const { market: m, prices } = CONTENT.SMILE, vols = prices.map(([type, K, price]) => OPT.impliedVol({ ...m, type, K }, price).v * 100);
    $("smile-table").replaceChildren(
      h("thead", {}, h("tr", {}, [t("Ausübungspreis", "Strike"), t("Preis", "Price"), t("Volatilität", "Volatility")].map((text) => h("th", { class: "num" }, text)))),
      h("tbody", {}, prices.map(([type, K, price], i) => h("tr", {}, h("td", { class: "num" }, `${type === "call" ? "Call" : "Put"} ${euro(K, 0)}`), h("td", { class: "num" }, euro(price)), h("td", { class: "num" }, percent(vols[i], 1))))));
    line($("smile-chart"), {
      x: prices.map((p) => p[1]), height: 260, zero: false, xName: t("Ausübungspreis", "Strike"), xFormat: (v) => euro(v, 0), yFormat: (v) => percent(v, 1), yTick: (v, d) => percent(v, d % 1 ? 1 : 0), table: false,
      tipTitle: (v) => t(`Ausübungspreis ${euro(v, 0)}`, `Strike ${euro(v, 0)}`),
      series: [{ name: t("Implizite Volatilität", "Implied volatility"), color: "var(--series-1)", values: vols, dots: true }],
      marks: [{ x: m.S, label: t("Kurs heute", "Price today") }],
      label: t("Implizite Volatilität je Ausübungspreis. Sie fällt von 29 % bei 80 € auf 17 % bei 120 €.", "Implied volatility by strike. It falls from 29% at €80 to 17% at €120."),
    });
    const [type, K, price] = prices[0], flat = vols[prices.findIndex((p) => p[1] === m.S)];
    $("smile-note").textContent = t(`Wer alle Optionen mit derselben Volatilität von ${percent(flat)} bewertet, setzt den Put bei ${euro(K, 0)} mit ${euro(OPT.price({ ...m, type, K, v: flat / 100 }))} an. Am Markt kostet er ${euro(price)}. Das Risiko eines Absturzes fehlt dann in der Bewertung.`,
      `If you value all options with the same volatility of ${percent(flat)}, the put at ${euro(K, 0)} comes out at ${euro(OPT.price({ ...m, type, K, v: flat / 100 }))}. In the market it costs ${euro(price)}. The risk of a crash is then missing from the valuation.`);
  }

  /* ---------- 3 Strategies ---------- */
  const strategy = () => CONTENT.STRATEGIES.find((s) => s.id === state.strategy);
  const resetLegs = () => { state.legs = CONTENT.buildLegs(strategy(), state.S); state.edited = false; };
  function choose(id) { state.strategy = id; resetLegs(); update(); remember("strategies"); }
  $("picker").append(...CONTENT.GROUPS.map((g) => h("div", {}, h("h3", {}, name(g)), CONTENT.STRATEGIES.filter((s) => s.group === g.id).map((s) => {
    const button = h("button", { type: "button", class: "btn small", onclick: () => choose(s.id) }, name(s));
    syncs.push(() => button.setAttribute("aria-pressed", String(s.id === state.strategy)));
    return button;
  }))));
  function name(item) { return en ? item.en : item.de; }
  slider($("strategy-sliders"), { ...PRICE, write: (v) => { state.S = v; state.market = null; if (!state.edited) resetLegs(); } });
  slider($("strategy-sliders"), VOL);
  slider($("strategy-sliders"), TIME);
  segment($("matrix-mode"), [["vol", t("Kurs und Volatilität", "Price and volatility")], ["time", t("Kurs und Zeit", "Price and time")]], () => state.matrix, (v) => { state.matrix = v; });

  function renderStrategy(active) {
    const s = strategy(), m = market(), legs = state.legs, x = OPT.analyse(legs, m);
    $("strategy-name").textContent = name(s);
    $("strategy-idea").textContent = say(s.idea);
    $("strategy-risk").replaceChildren(h("b", {}, t("Risiko: ", "Risk: ")), say(s.risk));

    if (!(active && active.closest && active.closest("#legs"))) {
      const kinds = { stock: t("Aktie", "Share"), call: "Call", put: "Put" };
      $("legs").replaceChildren(h("thead", {}, h("tr", {}, h("th", {}, t("Richtung", "Side")), h("th", {}, t("Was", "What")), h("th", { class: "num" }, t("Ausübungspreis", "Strike")), h("th", { class: "num" }, t("Preis je Aktie", "Price per share")))),
        h("tbody", {}, legs.map((leg, i) => {
          const label = `${t("Ausübungspreis", "Strike")} ${kinds[leg.kind]} ${i + 1}`;
          const input = leg.kind === "stock" ? "–" : h("input", { type: "number", min: 1, step: 1, value: leg.K, "aria-label": label, oninput: (e) => {
            const K = Number(e.target.value);
            if (K > 0) { legs[i].K = K; state.edited = true; update(e.target); }
          } });
          return h("tr", {}, h("td", {}, leg.side > 0 ? t("Kauf", "Buy") : t("Verkauf", "Sell")), h("td", {}, kinds[leg.kind]), h("td", { class: "num" }, input), h("td", { class: "num", "data-leg": i }));
        })));
    }
    legs.forEach((leg, i) => { document.querySelector(`[data-leg="${i}"]`).textContent = euro(leg.kind === "stock" ? m.S : OPT.price({ ...m, type: leg.kind, K: leg.K })); });

    const limit = (v) => (Number.isFinite(v) ? euro(v * CONTRACT, 0) : t("unbegrenzt", "unlimited"));
    const figure = (label, value) => h("div", {}, h("span", {}, label), h("strong", {}, value));
    $("figures").replaceChildren(
      figure(x.cost < 0 ? t("Einnahme heute", "Received today") : t("Einsatz heute", "Paid today"), euro(Math.abs(x.cost) * CONTRACT, 0)),
      figure(t("Größter Gewinn", "Largest gain"), limit(x.maxGain)), figure(t("Größter Verlust", "Largest loss"), limit(x.maxLoss)),
      figure(t("Gewinnschwelle", "Break-even"), x.breakEvens.length ? x.breakEvens.map((v) => euro(v)).join(t(" und ", " and ")) : t("keine", "none")),
      figure(t("Chance auf Gewinn (Modell)", "Chance of profit (model)"), percent(OPT.chanceOfProfit(legs, m) * 100)),
      figure(t("Delta, in Aktien", "Delta, in shares"), number(x.delta * CONTRACT)),
      figure(t("Wirkung eines Tages", "Effect of one day"), signed(x.theta * CONTRACT, euro)),
      figure(t("Volatilität +1 Punkt", "Volatility +1 point"), signed(x.vega * CONTRACT, euro)));

    const strikes = legs.filter((l) => l.K).map((l) => l.K), from = Math.max(0, Math.min(state.S, ...strikes) * 0.8), to = Math.max(state.S, ...strikes) * 1.2;
    const xs = range(from, to, 120, [...strikes, ...x.breakEvens]);
    line($("strategy-chart"), {
      x: xs, height: 320, shade: 1, xName: t("Aktie", "Share"), xCell: euro, xFormat: (v) => euro(v, 0), yFormat: (v) => signed(v, (z) => euro(z, 0)), yTick: (v) => euro(v, 0),
      tipTitle: (v) => t(`Aktie bei ${euro(v)}`, `Share at ${euro(v)}`),
      series: [
        { name: t("Heute", "Today"), color: "var(--series-1)", values: xs.map((S) => (OPT.value(legs, { ...m, S }) - x.cost) * CONTRACT) },
        { name: t("Am Laufzeitende", "At expiry"), color: "var(--series-2)", values: xs.map((S) => OPT.profitAtExpiry(legs, x.cost, S) * CONTRACT) }],
      marks: [{ x: state.S, label: t("Kurs heute", "Price today") }, ...x.breakEvens.map((v) => ({ x: v, label: euro(v) }))],
      label: t(`Gewinn und Verlust der Strategie ${name(s)} bei verschiedenen Aktienkursen`, `Profit and loss of the ${name(s)} at different share prices`),
    });
    renderMatrix(legs, m, x.cost);
  }

  function renderMatrix(legs, m, paid) {
    const moves = [-20, -15, -10, -5, 0, 5, 10, 15, 20];
    const rows = state.matrix === "vol"
      ? [-10, -5, 0, 5, 10, 20].filter((d) => state.vol + d >= 1).map((d) => ({ now: d === 0, head: percent(state.vol + d), sub: d === 0 ? t("Volatilität heute", "volatility today") : `${signed(d, number)} ${t("Punkte", "points")}`, m: { ...m, v: (state.vol + d) / 100 } }))
      : [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(state.days * f)))].map((d) => ({ now: d === 0, head: d === 0 ? t("heute", "today") : d === state.days ? t("Laufzeitende", "expiry") : t(`in ${number(d)} ${d === 1 ? "Tag" : "Tagen"}`, `in ${days(d)}`), sub: "", m: { ...m, T: (state.days - d) / OPT.DAYS } }));
    const cells = rows.map((r) => moves.map((p) => (OPT.value(legs, { ...r.m, S: m.S * (1 + p / 100) }) - paid) * CONTRACT));
    const top = Math.max(1, ...cells.flat().map(Math.abs));
    const tint = (v) => {
      const share = Math.min(1, Math.abs(v) / top) ** 0.75, end = v < 0 ? [200, 50, 43] : [40, 112, 237], mid = [241, 244, 249];
      const rgb = mid.map((c, i) => Math.round(c + (end[i] - c) * share));
      return `background:rgb(${rgb});color:${share > 0.62 ? "#fff" : "var(--text)"}`;
    };
    $("matrix").replaceChildren(
      h("thead", {}, h("tr", {}, h("th", {}, ""), moves.map((p) => h("th", { scope: "col" }, euro(m.S * (1 + p / 100), 0), h("small", {}, p === 0 ? t("Kurs heute", "price today") : signed(p, percent)))))),
      h("tbody", {}, rows.map((r, i) => h("tr", {}, h("th", { scope: "row" }, r.head, r.sub ? h("small", {}, r.sub) : null),
        cells[i].map((v, k) => h("td", { style: tint(v), class: r.now && moves[k] === 0 ? "now" : null }, signed(v, (z) => number(z))))))));
  }

  /* ---------- 4 Exercises ---------- */
  const solved = new Set();
  let current = 0;
  const units = { eur: "€", pct: "%", shares: t("Aktien", "shares") };
  const chips = CONTENT.EXERCISES.map((e, i) => {
    const button = h("button", { type: "button", class: "btn small", onclick: () => { current = i; drawExercise(); } }, `${i + 1} · ${say(e.title)}`);
    syncs.push(() => button.setAttribute("aria-pressed", String(i === current)));
    return button;
  });
  $("exercise-list").append(...chips);
  function drawExercise() {
    const e = CONTENT.EXERCISES[current], a = e.make(Math.random), box = $("exercise");
    const input = h("input", { type: "text", inputmode: "decimal", id: "answer", autocomplete: "off" }), feedback = h("div", { "aria-live": "polite" });
    const reveal = (kind, title) => feedback.replaceChildren(h("p", { class: `note-box feedback ${kind}` }, h("b", {}, title), kind === "bad" ? "" : ` ${say(e.solve)(a, amount, number)}`));
    const check = (event) => {
      event.preventDefault();
      const given = parse(input.value);
      if (!Number.isFinite(given)) return reveal("bad", t("Bitte eine Zahl eingeben.", "Please enter a number."));
      if (Math.abs(given - e.answer(a)) > e.tolerance + 1e-9) return reveal("bad", t("Noch nicht richtig. Versuch es noch einmal oder sieh dir den Lösungsweg an.", "Not right yet. Try again or look at the worked solution."));
      solved.add(current);
      chips[current].replaceChildren(h("span", { class: "done", "aria-label": t("gelöst", "solved") }, "✓"), ` ${say(e.title)}`);
      reveal("good", t("Richtig!", "Correct!"));
    };
    box.replaceChildren(h("h3", {}, say(e.title)), h("p", { class: "q" }, say(e.ask)(a, amount, number)),
      h("form", { class: "answer", onsubmit: check },
        h("span", { class: "field" }, h("label", { for: "answer" }, t("Antwort:", "Answer:")), input, h("span", {}, units[e.unit])),
        h("button", { class: "btn small primary" }, t("Prüfen", "Check")),
        h("button", { type: "button", class: "btn small", onclick: () => reveal("", t("Lösungsweg:", "Worked solution:")) }, t("Lösungsweg zeigen", "Show solution")),
        h("button", { type: "button", class: "btn small", onclick: drawExercise }, t("Neue Zahlen", "New figures")),
        h("button", { type: "button", class: "btn small", onclick: () => { current = (current + 1) % CONTENT.EXERCISES.length; drawExercise(); } }, t("Nächste Übung", "Next exercise"))),
      feedback);
    chips.forEach((b, i) => b.setAttribute("aria-pressed", String(i === current)));
  }

  /* ---------- Chapters ---------- */
  const tabs = [...document.querySelectorAll('[role="tab"]')], chapters = tabs.map((b) => b.getAttribute("aria-controls"));
  const remember = (id) => history.replaceState(null, "", `#/${id}${id === "strategies" ? `/${state.strategy}` : ""}`);
  function open(id, focus) {
    CHART.hideTip();
    tabs.forEach((b, i) => {
      const on = chapters[i] === id;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
      $(chapters[i]).hidden = !on;
    });
    CHART.redraw();
  }
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => { open(chapters[i]); remember(chapters[i]); });
    b.addEventListener("keydown", (e) => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!move) return;
      const next = chapters[(i + move + tabs.length) % tabs.length];
      open(next, true); remember(next);
    });
  });
  function fromAddress() {
    const [, id, detail] = location.hash.split("/"); // #/strategies/iron-condor
    if (id === "strategies" && CONTENT.STRATEGIES.some((s) => s.id === detail) && detail !== state.strategy) { state.strategy = detail; resetLegs(); update(); }
    open(chapters.includes(id) ? id : "option");
  }
  addEventListener("hashchange", fromAddress);

  /* ---------- Everything together ---------- */
  function update(active) {
    if (state.market == null) state.market = Math.round(OPT.price({ ...option(), v: Math.min(1, (state.vol + 8) / 100) }) * 100) / 100;
    syncs.forEach((sync) => sync());
    if (active !== priceInput) priceInput.value = Number.isFinite(state.market) ? number(state.market, 2) : "";
    renderPrice(); renderGreeks(); renderExplain(); renderImplied(); renderStrategy(active);
  }
  resetLegs();
  drawExercise();
  renderSmile();
  update();
  fromAddress();
})();
