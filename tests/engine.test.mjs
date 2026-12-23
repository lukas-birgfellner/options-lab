import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, test } from "node:test";

const OPT = createRequire(import.meta.url)("../site/engine.js");
const close = (a, b, tolerance, note = "") => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not close to ${b} ${note}`);

/** 400 varied options, always the same ones. */
function samples(count = 400) {
  let seed = 20261223;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const between = (a, b) => a + (b - a) * random();
  return Array.from({ length: count }, () => ({
    type: random() < 0.5 ? "call" : "put", S: between(40, 160), K: between(60, 140), T: between(0.03, 2),
    r: between(-0.01, 0.08), q: between(0, 0.05), v: between(0.08, 0.8),
  }));
}

describe("normal distribution", () => {
  test("known values", () => {
    close(OPT.normCdf(0), 0.5, 1e-15);
    close(OPT.normCdf(1.96), 0.9750021048517795, 1e-14);
    close(OPT.normCdf(-1), 0.15865525393145707, 1e-14);
    close(OPT.normCdf(-5) / 2.866515718791939e-7, 1, 1e-10);
    close(OPT.normCdf(-10) / 7.61985302416047e-24, 1, 1e-6);
  });
  test("both tails add up to one", () => {
    for (let x = -8; x <= 8; x += 0.37) close(OPT.normCdf(x) + OPT.normCdf(-x), 1, 1e-15);
  });
});

describe("textbook examples (Hull, Options, Futures and Other Derivatives)", () => {
  test("European call and put", () => {
    const o = { S: 42, K: 40, T: 0.5, r: 0.1, q: 0, v: 0.2 };
    close(OPT.price({ ...o, type: "call" }), 4.76, 0.005);
    close(OPT.price({ ...o, type: "put" }), 0.81, 0.005);
  });
  test("American put: the tree gives Hull's values for 5, 30, 50, 100 and 500 steps", () => {
    const o = { type: "put", S: 50, K: 50, T: 5 / 12, r: 0.1, q: 0, v: 0.4 };
    close(OPT.tree(o, 5, true), 4.49, 0.005);
    for (const [steps, value] of [[30, 4.263], [50, 4.272], [100, 4.278], [500, 4.283]]) close(OPT.tree(o, steps, true), value, 0.0005);
    close(OPT.american(o), 4.2842, 0.002); // value of a tree with 8,000 steps
  });
  test("Greeks of a call with 20 weeks to expiry", () => {
    const g = OPT.greeks({ type: "call", S: 49, K: 50, T: 0.3846, r: 0.05, q: 0, v: 0.2 });
    close(g.delta, 0.522, 0.0005);
    close(g.gamma, 0.066, 0.0005);
    close(g.theta * 365, -4.31, 0.005);
    close(g.vega * 100, 12.1, 0.05);
    close(g.rho * 100, 8.91, 0.005);
  });
});

describe("one option", () => {
  test("put-call parity holds", () => {
    for (const o of samples()) {
      const left = OPT.price({ ...o, type: "call" }) - OPT.price({ ...o, type: "put" });
      close(left, o.S * Math.exp(-o.q * o.T) - o.K * Math.exp(-o.r * o.T), 1e-10);
    }
  });
  test("Greeks agree with small changes of the price", () => {
    for (const o of samples()) {
      const g = OPT.greeks(o), f = (change) => OPT.price({ ...o, ...change });
      const h = 1e-3 * o.S;
      close(g.delta, (f({ S: o.S + h }) - f({ S: o.S - h })) / (2 * h), 1e-4, "delta");
      close(g.gamma, (f({ S: o.S + h }) - 2 * f({}) + f({ S: o.S - h })) / (h * h), 1e-3, "gamma");
      close(g.vega, (f({ v: o.v + 1e-5 }) - f({ v: o.v - 1e-5 })) / 2e-5 / 100, 1e-6, "vega");
      close(g.rho, (f({ r: o.r + 1e-5 }) - f({ r: o.r - 1e-5 })) / 2e-5 / 100, 1e-6, "rho");
      close(g.theta, -(f({ T: o.T + 1e-6 }) - f({ T: o.T - 1e-6 })) / 2e-6 / 365, 1e-6, "theta");
    }
  });
  test("prices stay inside the no-arbitrage bounds", () => {
    for (const o of samples()) {
      const { low, high } = OPT.bounds(o), p = OPT.price(o);
      assert.ok(p >= low - 1e-12 && p <= high + 1e-12);
    }
  });
  test("at expiry only the intrinsic value is left", () => {
    assert.equal(OPT.price({ type: "call", S: 110, K: 100, T: 0, r: 0.05, q: 0, v: 0.3 }), 10);
    assert.equal(OPT.price({ type: "put", S: 110, K: 100, T: 0, r: 0.05, q: 0, v: 0.3 }), 0);
    assert.deepEqual(OPT.greeks({ type: "put", S: 90, K: 100, T: 0, r: 0, q: 0, v: 0.3 }), { delta: -1, gamma: 0, theta: 0, vega: 0, rho: 0, itm: 1 });
  });
  test("without volatility the price is the discounted certain payoff", () => {
    const o = { type: "call", S: 100, K: 90, T: 1, r: 0.03, q: 0.01, v: 0 };
    close(OPT.price(o), 100 * Math.exp(-0.01) - 90 * Math.exp(-0.03), 1e-12);
    close(OPT.price({ ...o, v: 1e-4 }), OPT.price(o), 1e-9);
  });
  test("the likely range has a probability of 68.3 %", () => {
    for (const o of samples(40)) {
      const [from, to] = OPT.likelyRange(o), above = (K) => OPT.greeks({ ...o, type: "call", K }).itm;
      close(above(from) - above(to), 0.682689492137086, 1e-12);
    }
  });
  test("a worthless underlying", () => {
    close(OPT.price({ type: "put", S: 0, K: 100, T: 1, r: 0.05, q: 0, v: 0.3 }), 100 * Math.exp(-0.05), 1e-12);
    assert.equal(OPT.price({ type: "call", S: 0, K: 100, T: 1, r: 0.05, q: 0, v: 0.3 }), 0);
  });
});

describe("implied volatility", () => {
  test("finds the volatility that was used for the price", () => {
    for (const o of samples()) {
      if (OPT.greeks(o).vega < 1e-4) continue; // the price hardly depends on volatility there
      close(OPT.impliedVol(o, OPT.price(o)).v, o.v, 1e-6);
    }
  });
  test("very high volatility", () => {
    const o = { type: "call", S: 100, K: 100, T: 0.05, r: 0, q: 0, v: 6 };
    close(OPT.impliedVol(o, OPT.price(o)).v, 6, 1e-8);
  });
  test("impossible prices are refused with the reason", () => {
    const o = { type: "call", S: 120, K: 100, T: 0.5, r: 0.02, q: 0, v: 0.2 };
    assert.equal(OPT.impliedVol(o, 15).error, "low");
    assert.equal(OPT.impliedVol(o, 121).error, "high");
    assert.equal(OPT.impliedVol(o, NaN).error, "low");
  });
});

describe("early exercise", () => {
  test("the tree converges to Black-Scholes when early exercise is excluded", () => {
    for (const o of samples(40)) {
      const estimate = (OPT.tree(o, 400, false) + OPT.tree(o, 401, false)) / 2;
      close(estimate, OPT.price(o), 0.02);
    }
  });
  test("the right to exercise early never lowers the value, and never below the intrinsic value", () => {
    for (const o of samples(40)) assert.ok(OPT.american(o) >= OPT.price(o) && OPT.american(o) >= OPT.intrinsic(o) - 0.005);
  });
  test("a call without dividends is never exercised early", () => {
    for (const o of samples(40)) {
      const call = { ...o, type: "call", q: 0, r: Math.abs(o.r) };
      close(OPT.american(call), OPT.price(call), 1e-9);
    }
  });
});

describe("explaining profit and loss", () => {
  const o = { type: "call", S: 100, K: 100, T: 0.25, r: 0.02, q: 0, v: 0.2 };
  test("effects and rest add up to the exact change", () => {
    const x = OPT.explain(o, { S: 3, days: 5, vol: 2 });
    close(x.delta + x.gamma + x.theta + x.vega + x.rest, x.exact, 1e-12);
  });
  test("small moves are explained almost completely, large ones are not", () => {
    const small = OPT.explain(o, { S: 1, days: 1, vol: 0.5 }), large = OPT.explain(o, { S: 20, days: 60, vol: 15 });
    assert.ok(Math.abs(small.rest) < 0.02);
    assert.ok(Math.abs(large.rest) > 0.5);
  });
  test("time cannot run past expiry", () => {
    close(OPT.explain(o, { days: 1000 }).exact, -OPT.price(o), 1e-12);
  });
});

describe("strategies", () => {
  const m = { S: 100, T: 45 / 365, r: 0.02, q: 0, v: 0.2 };
  const p = (kind, K) => OPT.price({ ...m, type: kind, K });
  const leg = (side, kind, K) => ({ side, kind, K });

  test("long call", () => {
    const x = OPT.analyse([leg(1, "call", 100)], m);
    close(x.maxLoss, -p("call", 100), 1e-12);
    assert.equal(x.maxGain, Infinity);
    close(x.breakEvens[0], 100 + p("call", 100), 1e-10);
  });
  test("short put loses almost the strike if the share becomes worthless", () => {
    const x = OPT.analyse([leg(-1, "put", 95)], m);
    close(x.maxGain, p("put", 95), 1e-12);
    close(x.maxLoss, -(95 - p("put", 95)), 1e-12);
    close(x.breakEvens[0], 95 - p("put", 95), 1e-10);
    assert.ok(x.cost < 0 && x.theta > 0 && x.vega < 0);
  });
  test("covered call", () => {
    const x = OPT.analyse([leg(1, "stock"), leg(-1, "call", 105)], m);
    close(x.maxGain, 5 + p("call", 105), 1e-12);
    close(x.breakEvens[0], 100 - p("call", 105), 1e-10);
    assert.equal(x.breakEvens.length, 1);
  });
  test("covered call and short put with the same strike have the same shape", () => {
    const covered = [leg(1, "stock"), leg(-1, "call", 105)], put = [leg(-1, "put", 105)];
    const gap = (S) => OPT.profitAtExpiry(covered, OPT.cost(covered, m), S) - OPT.profitAtExpiry(put, OPT.cost(put, m), S);
    for (const S of [0, 60, 105, 160]) close(gap(S), gap(100), 1e-10);
  });
  test("iron condor: limited on both sides, two break-evens", () => {
    const x = OPT.analyse([leg(1, "put", 90), leg(-1, "put", 95), leg(-1, "call", 105), leg(1, "call", 110)], m);
    const premium = p("put", 95) - p("put", 90) + p("call", 105) - p("call", 110);
    close(x.maxGain, premium, 1e-12);
    close(x.maxLoss, premium - 5, 1e-12);
    close(x.breakEvens[0], 95 - premium, 1e-10);
    close(x.breakEvens[1], 105 + premium, 1e-10);
  });
  test("short straddle: unlimited loss", () => {
    const x = OPT.analyse([leg(-1, "call", 100), leg(-1, "put", 100)], m);
    assert.equal(x.maxLoss, -Infinity);
    assert.equal(x.breakEvens.length, 2);
  });
  test("long straddle: figures at zero price of the share count as well", () => {
    const x = OPT.analyse([leg(1, "call", 100), leg(1, "put", 100)], m);
    close(x.maxLoss, -(p("call", 100) + p("put", 100)), 1e-12);
    assert.equal(x.maxGain, Infinity);
  });
  test("break-evens really are zeros of the profit", () => {
    const legs = [leg(1, "stock"), leg(1, "put", 95), leg(-1, "call", 105)], x = OPT.analyse(legs, m);
    for (const S of x.breakEvens) close(OPT.profitAtExpiry(legs, x.cost, S), 0, 1e-10);
  });
  test("chance of profit", () => {
    const call = [leg(1, "call", 100)], be = 100 + p("call", 100);
    close(OPT.chanceOfProfit(call, m), OPT.greeks({ ...m, type: "call", K: be }).itm, 1e-12);
    close(OPT.chanceOfProfit([leg(-1, "call", 100)], m), 1 - OPT.chanceOfProfit(call, m), 1e-12);
    const condor = [leg(1, "put", 90), leg(-1, "put", 95), leg(-1, "call", 105), leg(1, "call", 110)];
    const [a, b] = OPT.analyse(condor, m).breakEvens, above = (K) => OPT.greeks({ ...m, type: "call", K }).itm;
    close(OPT.chanceOfProfit(condor, m), above(a) - above(b), 1e-12);
  });
  test("position Greeks are the sum of the legs", () => {
    const g = OPT.positionGreeks([leg(1, "stock"), leg(-1, "call", 105)], m);
    close(g.delta, 1 - OPT.greeks({ ...m, type: "call", K: 105 }).delta, 1e-12);
  });
});
