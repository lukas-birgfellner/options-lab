import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, test } from "node:test";

const require = createRequire(import.meta.url);
const OPT = require("../site/engine.js");
const { EXERCISES, GROUPS, STRATEGIES, buildLegs } = require("../site/content.js");
const market = { S: 100, T: 45 / 365, r: 0.02, q: 0, v: 0.2 };

function generator(seed) {
  let state = seed;
  return () => ((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648);
}

describe("strategies", () => {
  test("every strategy has a group and texts in both languages", () => {
    const groups = new Set(GROUPS.map((g) => g.id));
    for (const s of STRATEGIES) {
      assert.ok(groups.has(s.group), s.id);
      for (const text of [s.de, s.en, ...s.idea, ...s.risk]) assert.ok(text.length > 3, s.id);
    }
  });
  test("strikes follow the price", () => {
    const condor = STRATEGIES.find((s) => s.id === "iron-condor");
    assert.deepEqual(buildLegs(condor, 200).map((l) => l.K), [170, 180, 220, 230]);
  });

  // What the texts promise, checked against the calculation.
  const limits = {
    "long-call": [false, true], "bull-call-spread": [true, true], "short-put": [true, true], "bull-put-spread": [true, true],
    "long-put": [true, true], "bear-put-spread": [true, true], "protective-put": [false, true], "covered-call": [true, true],
    collar: [true, true], "iron-condor": [true, true], "short-straddle": [true, false], "long-straddle": [false, true], "long-strangle": [false, true],
  };
  for (const s of STRATEGIES) {
    test(`${s.id}: limited or unlimited as described`, () => {
      const x = OPT.analyse(buildLegs(s, 100), market), [gain, loss] = limits[s.id];
      assert.equal(Number.isFinite(x.maxGain), gain);
      assert.equal(Number.isFinite(x.maxLoss), loss);
      assert.ok(x.maxGain > 0 && x.maxLoss < 0 && x.breakEvens.length >= 1);
    });
  }
  for (const id of ["bull-put-spread", "iron-condor"]) {
    test(`${id}: the possible loss is much larger than the premium`, () => {
      const legs = buildLegs(STRATEGIES.find((s) => s.id === id), 100);
      for (const m of [market, { ...market, T: 90 / 365, v: 0.25 }]) {
        const x = OPT.analyse(legs, m);
        assert.ok(-x.maxLoss > 2 * x.maxGain && OPT.chanceOfProfit(legs, m) > 0.6);
      }
    });
  }
  test("at fair prices gains and losses cancel out on average", () => {
    const { S, T, r, q, v } = market, step = 0.001;
    for (const s of STRATEGIES) {
      const legs = buildLegs(s, S);
      let payoff = 0;
      for (let z = -9; z <= 9; z += step) {
        payoff += OPT.profitAtExpiry(legs, 0, S * Math.exp((r - q - (v * v) / 2) * T + v * Math.sqrt(T) * z)) * OPT.normPdf(z) * step;
      }
      assert.ok(Math.abs(payoff * Math.exp(-r * T) - OPT.cost(legs, market)) < 1e-4, s.id);
    }
  });
  test("collar: the call pays for a large part of the put", () => {
    const paid = OPT.cost(buildLegs(STRATEGIES.find((s) => s.id === "collar"), 100), market) - 100;
    assert.ok(Math.abs(paid) < 0.5);
  });
});

describe("exercises", () => {
  const f = (x) => `€${x.toFixed(2)}`, n = (x, digits = 0) => x.toFixed(digits);
  for (const e of EXERCISES) {
    test(`${e.id}: 300 random versions are sensible`, () => {
      const random = generator(4711);
      for (let i = 0; i < 300; i++) {
        const a = e.make(random), result = e.answer(a);
        assert.ok(Number.isFinite(result) && result > 0, `${e.id} ${JSON.stringify(a)} ${result}`);
        for (const write of [...e.ask, ...e.solve]) {
          const text = write(a, f, n);
          assert.ok(text.length > 30 && !/NaN|undefined|Infinity/.test(text), text);
        }
      }
    });
  }

  // The same questions answered by the pricing engine instead of the short formula.
  const sample = (id) => { const e = EXERCISES.find((x) => x.id === id), a = e.make(generator(99)); return [a, e.answer(a)]; };
  const fixed = (legs, paid) => (S) => OPT.profitAtExpiry(legs, paid, S);
  test("answers agree with the engine", () => {
    let [a, y] = sample("break-even");
    assert.ok(Math.abs(fixed([{ side: 1, kind: "call", K: a.K }], a.P)(y)) < 1e-9);
    [a, y] = sample("short-put-loss");
    assert.ok(Math.abs(-100 * fixed([{ side: -1, kind: "put", K: a.K }], -a.P)(0) - y) < 1e-9);
    [a, y] = sample("put-spread-loss");
    assert.ok(Math.abs(-100 * fixed([{ side: -1, kind: "put", K: a.K }, { side: 1, kind: "put", K: a.L }], a.P2 - a.P1)(0) - y) < 1e-9);
    [a, y] = sample("covered-call-gain");
    assert.ok(Math.abs(100 * fixed([{ side: 1, kind: "stock" }, { side: -1, kind: "call", K: a.K }], a.S - a.P)(1000) - y) < 1e-9);
    [a, y] = sample("parity");
    const o = { S: a.S, K: a.K, T: 1, r: a.r / 100, q: 0, v: 0.2 };
    const v = OPT.impliedVol({ ...o, type: "call" }, a.C).v;
    assert.ok(Math.abs(OPT.price({ ...o, type: "put", v }) - y) < 1e-8);
  });
});

describe("volatility by strike", () => {
  const { SMILE } = require("../site/content.js");
  test("the example prices give the falling curve that the text describes", () => {
    const vols = SMILE.prices.map(([type, K, price]) => OPT.impliedVol({ ...SMILE.market, type, K }, price).v);
    assert.ok(Math.abs(vols[0] - 0.29) < 0.005 && Math.abs(vols[4] - 0.2) < 0.005 && Math.abs(vols[8] - 0.17) < 0.005);
    for (let i = 1; i < vols.length; i++) assert.ok(vols[i] < vols[i - 1]);
  });
  test("the prices allow no riskless profit", () => {
    const { S, T, r } = SMILE.market;
    const calls = SMILE.prices.map(([type, K, price]) => [K, type === "call" ? price : price + S - K * Math.exp(-r * T)]);
    for (let i = 1; i < calls.length - 1; i++) {
      const [a, b, c] = [calls[i - 1][1], calls[i][1], calls[i + 1][1]];
      assert.ok(a > b && b > c, "calls get cheaper with a higher strike");
      assert.ok(a + c >= 2 * b, "butterfly spreads never have a negative price");
    }
  });
});
