/*
 * Option pricing: Black-Scholes-Merton with a continuous dividend yield, implied volatility,
 * a binomial tree for early exercise and the analysis of option strategies.
 *
 * An option is { type: "call" | "put", S, K, T, r, q, v }:
 *   S price of the underlying, K strike, T years to expiry,
 *   r interest rate, q dividend yield, v volatility (all per year, 0.2 means 20 %)
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OPT = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const DAYS = 365;

  /* ---------- Normal distribution ---------- */
  const normPdf = (x) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);

  /** Cumulative normal distribution in double precision (Hart 1968, as published by West 2005). */
  function normCdf(x) {
    const a = Math.abs(x);
    if (a > 37) return x > 0 ? 1 : 0;
    const e = Math.exp((-a * a) / 2);
    let tail;
    if (a < 7.07106781186547) {
      let n = 3.52624965998911e-2 * a + 0.700383064443688;
      for (const c of [6.37396220353165, 33.912866078383, 112.079291497871, 221.213596169931, 220.206867912376]) n = n * a + c;
      let d = 8.83883476483184e-2 * a + 1.75566716318264;
      for (const c of [16.064177579207, 86.7807322029461, 296.564248779674, 637.333633378831, 793.826512519948, 440.413735824752]) d = d * a + c;
      tail = (e * n) / d;
    } else {
      let b = a + 0.65;
      for (const c of [4, 3, 2, 1]) b = a + c / b;
      tail = e / b / 2.506628274631;
    }
    return x > 0 ? 1 - tail : tail;
  }

  /* ---------- One option ---------- */
  const sign = (o) => (o.type === "call" ? 1 : -1);
  const intrinsic = (o) => Math.max(sign(o) * (o.S - o.K), 0);

  function d1d2(o) {
    const root = o.v * Math.sqrt(o.T);
    const d1 = (Math.log(o.S / o.K) + (o.r - o.q + (o.v * o.v) / 2) * o.T) / root;
    return [d1, d1 - root];
  }

  function price(o) {
    const s = sign(o);
    if (o.T <= 0 || o.S <= 0) return o.S <= 0 && o.T > 0 ? (s < 0 ? o.K * Math.exp(-o.r * o.T) : 0) : intrinsic(o);
    const spot = o.S * Math.exp(-o.q * o.T), strike = o.K * Math.exp(-o.r * o.T);
    if (o.v <= 0) return Math.max(s * (spot - strike), 0);
    const [d1, d2] = d1d2(o);
    return s * (spot * normCdf(s * d1) - strike * normCdf(s * d2));
  }

  /**
   * Sensitivities in the units traders use:
   * delta and gamma per 1 euro, theta per calendar day, vega and rho per percentage point.
   * `itm` is the probability in the model that the option ends in the money.
   */
  function greeks(o) {
    const s = sign(o);
    if (o.T <= 0 || o.v <= 0) {
      const inside = s * (o.S - o.K) > 0;
      return { delta: inside ? s : 0, gamma: 0, theta: 0, vega: 0, rho: 0, itm: inside ? 1 : 0 };
    }
    const [d1, d2] = d1d2(o);
    const rootT = Math.sqrt(o.T), dq = Math.exp(-o.q * o.T), dr = Math.exp(-o.r * o.T), n = normPdf(d1);
    const Nd1 = normCdf(s * d1), Nd2 = normCdf(s * d2);
    return {
      delta: s * dq * Nd1,
      gamma: (dq * n) / (o.S * o.v * rootT),
      theta: ((-o.S * dq * n * o.v) / (2 * rootT) - s * o.r * o.K * dr * Nd2 + s * o.q * o.S * dq * Nd1) / DAYS,
      vega: (o.S * dq * n * rootT) / 100,
      rho: (s * o.K * o.T * dr * Nd2) / 100,
      itm: Nd2,
    };
  }

  /** Lowest and highest price that does not allow a riskless profit. */
  function bounds(o) {
    const spot = o.S * Math.exp(-o.q * o.T), strike = o.K * Math.exp(-o.r * o.T), s = sign(o);
    return { low: Math.max(s * (spot - strike), 0), high: s > 0 ? spot : strike };
  }

  /** Volatility that explains a market price. Returns { v } or { error: "low" | "high", ...bounds }. */
  function impliedVol(o, market) {
    const limits = bounds(o);
    if (!(market > limits.low + 1e-9)) return { error: "low", ...limits };
    if (!(market < limits.high - 1e-9)) return { error: "high", ...limits };
    let low = 1e-6, high = 0.5;
    while (price({ ...o, v: high }) < market && high < 1e4) high *= 2;
    for (let i = 0; i < 200 && high - low > 1e-14; i++) {
      const mid = (low + high) / 2;
      if (price({ ...o, v: mid }) < market) low = mid;
      else high = mid;
    }
    return { v: (low + high) / 2 };
  }

  /** Binomial tree (Cox, Ross, Rubinstein). With `early` the holder may exercise at any time. */
  function tree(o, steps, early) {
    const s = sign(o), dt = o.T / steps, up = Math.exp(o.v * Math.sqrt(dt));
    const p = (Math.exp((o.r - o.q) * dt) - 1 / up) / (up - 1 / up), df = Math.exp(-o.r * dt);
    if (!(p > 0 && p < 1)) throw new RangeError("Use more steps for this volatility");
    const value = new Float64Array(steps + 1);
    for (let i = 0; i <= steps; i++) value[i] = Math.max(s * (o.S * up ** (2 * i - steps) - o.K), 0);
    for (let n = steps - 1; n >= 0; n--) {
      let spot = o.S * up ** -n;
      for (let i = 0; i <= n; i++, spot *= up * up) {
        value[i] = df * (p * value[i + 1] + (1 - p) * value[i]);
        if (early) value[i] = Math.max(value[i], s * (spot - o.K));
      }
    }
    return value[0];
  }

  /**
   * Price with the right to exercise early: Black-Scholes plus the premium for early exercise.
   * The tree only supplies the premium, so its rounding error drops out almost completely.
   */
  function american(o, steps = 300) {
    if (o.T <= 0 || o.v <= 0) return Math.max(price(o), intrinsic(o));
    const premium = (n) => tree(o, n, true) - tree(o, n, false);
    return price(o) + Math.max(0, (premium(steps) + premium(steps + 1)) / 2);
  }

  /** Price range at expiry that the model gives a probability of about 68 % (one standard deviation). */
  function likelyRange(o) {
    const middle = (o.r - o.q - (o.v * o.v) / 2) * o.T, width = o.v * Math.sqrt(o.T);
    return [o.S * Math.exp(middle - width), o.S * Math.exp(middle + width)];
  }

  /** Splits a change in value into the effects of the Greeks and what they leave unexplained. */
  function explain(o, change) {
    const g = greeks(o), dS = change.S || 0, days = change.days || 0, points = change.vol || 0;
    const after = { ...o, S: o.S + dS, T: Math.max(o.T - days / DAYS, 0), v: Math.max(o.v + points / 100, 0) };
    const parts = { delta: g.delta * dS, gamma: (g.gamma * dS * dS) / 2, theta: g.theta * days, vega: g.vega * points };
    const exact = price(after) - price(o);
    return { ...parts, rest: exact - parts.delta - parts.gamma - parts.theta - parts.vega, exact };
  }

  /* ---------- Strategies ----------
   * A leg is { kind: "stock" | "call" | "put", side: 1 | -1, K, qty }. The market is { S, T, r, q, v }.
   * All results are per share; the page multiplies by 100 for a contract.
   */
  const legPrice = (leg, m) => (leg.kind === "stock" ? m.S : price({ ...m, type: leg.kind, K: leg.K }));
  const total = (legs, f) => legs.reduce((sum, leg) => sum + leg.side * (leg.qty || 1) * f(leg), 0);

  /** Positive: the position costs money today. Negative: it brings in a premium. */
  const cost = (legs, m) => total(legs, (leg) => legPrice(leg, m));
  const value = cost;

  function positionGreeks(legs, m) {
    const out = {};
    for (const key of ["delta", "gamma", "theta", "vega"]) {
      out[key] = total(legs, (leg) => (leg.kind === "stock" ? (key === "delta" ? 1 : 0) : greeks({ ...m, type: leg.kind, K: leg.K })[key]));
    }
    return out;
  }

  /** Profit at expiry without interest on the premium. */
  function profitAtExpiry(legs, paid, S) {
    return total(legs, (leg) => (leg.kind === "stock" ? S : intrinsic({ type: leg.kind, S, K: leg.K }))) - paid;
  }

  /** Exact figures: at expiry the profit is a chain of straight lines with corners at the strikes. */
  function analyse(legs, m) {
    const paid = cost(legs, m);
    const corners = [0, ...new Set(legs.filter((l) => l.kind !== "stock").map((l) => l.K))].sort((a, b) => a - b);
    const profits = corners.map((S) => profitAtExpiry(legs, paid, S));
    const last = corners.length - 1;
    const slope = total(legs, (leg) => (leg.kind === "put" ? 0 : 1)); // beyond the highest strike
    const breakEvens = [];
    for (let i = 0; i < last; i++) {
      const a = profits[i], b = profits[i + 1];
      if (a === 0) breakEvens.push(corners[i]);
      else if (a * b < 0) breakEvens.push(corners[i] + ((corners[i + 1] - corners[i]) * a) / (a - b));
    }
    if (profits[last] === 0) breakEvens.push(corners[last]);
    else if (profits[last] * slope < 0) breakEvens.push(corners[last] - profits[last] / slope);
    return {
      cost: paid,
      maxGain: slope > 0 ? Infinity : Math.max(...profits),
      maxLoss: slope < 0 ? -Infinity : Math.min(...profits),
      breakEvens,
      ...positionGreeks(legs, m),
    };
  }

  /** Probability in the model that the position ends with a profit (risk-neutral, no trading costs). */
  function chanceOfProfit(legs, m) {
    const { cost: paid, breakEvens } = analyse(legs, m);
    if (m.T <= 0 || m.v <= 0) return profitAtExpiry(legs, paid, m.S) > 0 ? 1 : 0;
    const below = (x) => (x <= 0 ? 0 : x === Infinity ? 1 : normCdf(-d1d2({ ...m, K: x })[1]));
    const edges = [0, ...breakEvens.filter((x) => x > 0), Infinity];
    let chance = 0;
    for (let i = 0; i < edges.length - 1; i++) {
      const inside = edges[i + 1] === Infinity ? edges[i] * 2 + 1 : (edges[i] + edges[i + 1]) / 2;
      if (profitAtExpiry(legs, paid, inside) > 0) chance += below(edges[i + 1]) - below(edges[i]);
    }
    return chance;
  }

  return { DAYS, normPdf, normCdf, intrinsic, price, greeks, bounds, impliedVol, tree, american, likelyRange, explain,
    cost, value, positionGreeks, profitAtExpiry, analyse, chanceOfProfit };
});
