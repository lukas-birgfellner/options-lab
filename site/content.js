/*
 * Strategies and exercises in German and English.
 * Strikes are given as offsets from the current price in percent, so they follow the price slider.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CONTENT = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const buy = (kind, offset) => ({ side: 1, kind, offset }), sell = (kind, offset) => ({ side: -1, kind, offset });

  const GROUPS = [
    { id: "up", de: "Kurs steigt", en: "Price rises" },
    { id: "down", de: "Kurs fällt", en: "Price falls" },
    { id: "share", de: "Aktie im Bestand", en: "Share already owned" },
    { id: "calm", de: "Ruhiger Markt", en: "Calm market" },
    { id: "move", de: "Große Bewegung", en: "Large move" },
  ];

  const STRATEGIES = [
    { id: "long-call", group: "up", de: "Call kaufen", en: "Long call", legs: [buy("call", 0)],
      idea: ["Gewinnt, wenn der Kurs deutlich steigt. Mehr als die Prämie kann nicht verloren gehen.", "Gains when the price rises clearly. You cannot lose more than the premium."],
      risk: ["Die Zeit arbeitet dagegen. Bewegt sich der Kurs nicht, ist die Prämie am Ende weg.", "Time works against it. If the price does not move, the premium is gone at the end."] },
    { id: "bull-call-spread", group: "up", de: "Bull-Call-Spread", en: "Bull call spread", legs: [buy("call", 0), sell("call", 10)],
      idea: ["Ein gekaufter Call, verbilligt durch den Verkauf eines höheren Calls.", "A long call made cheaper by selling a call with a higher strike."],
      risk: ["Steigt der Kurs über den höheren Ausübungspreis, verdient die Position nicht mehr mit.", "Above the higher strike the position no longer gains."] },
    { id: "short-put", group: "up", de: "Put verkaufen", en: "Short put", legs: [sell("put", -5)],
      idea: ["Bringt sofort eine Prämie. Dafür verpflichtet man sich, die Aktie zum Ausübungspreis zu kaufen.", "Brings in a premium at once. In return you must buy the share at the strike."],
      risk: ["Fällt der Kurs stark, ist der Verlust fast so groß wie mit der Aktie selbst.", "If the price falls sharply, the loss is almost as large as with the share itself."] },
    { id: "bull-put-spread", group: "up", de: "Bull-Put-Spread", en: "Bull put spread", legs: [sell("put", -5), buy("put", -10)],
      idea: ["Put-Verkauf mit eingebauter Versicherung: Der tiefere Put begrenzt den Verlust.", "A short put with built-in insurance: the lower put limits the loss."],
      risk: ["Der mögliche Verlust ist meist deutlich größer als die Prämie.", "The possible loss is usually much larger than the premium."] },
    { id: "long-put", group: "down", de: "Put kaufen", en: "Long put", legs: [buy("put", 0)],
      idea: ["Gewinnt, wenn der Kurs fällt. Mehr als die Prämie kann nicht verloren gehen.", "Gains when the price falls. You cannot lose more than the premium."],
      risk: ["Der Kurs muss schnell und deutlich fallen, sonst frisst der Zeitverlust die Prämie auf.", "The price has to fall quickly and clearly, or time decay eats up the premium."] },
    { id: "bear-put-spread", group: "down", de: "Bear-Put-Spread", en: "Bear put spread", legs: [buy("put", 0), sell("put", -10)],
      idea: ["Ein gekaufter Put, verbilligt durch den Verkauf eines tieferen Puts.", "A long put made cheaper by selling a put with a lower strike."],
      risk: ["Unter dem tieferen Ausübungspreis verdient die Position nicht mehr mit.", "Below the lower strike the position no longer gains."] },
    { id: "protective-put", group: "share", de: "Aktie mit Put absichern", en: "Protective put", legs: [buy("stock"), buy("put", -5)],
      idea: ["Eine Versicherung für die Aktie: Am Laufzeitende verliert die Position unter dem Ausübungspreis nichts mehr.", "Insurance for the share: at expiry the position loses nothing more below the strike."],
      risk: ["Die Versicherung kostet jedes Mal Prämie, auch wenn nichts passiert.", "The insurance costs a premium every time, even if nothing happens."] },
    { id: "covered-call", group: "share", de: "Gedeckter Call", en: "Covered call", legs: [buy("stock"), sell("call", 5)],
      idea: ["Man besitzt die Aktie und verkauft einen Call darauf. Die Prämie ist der Lohn dafür, dass der Gewinn nach oben begrenzt ist.", "You own the share and sell a call on it. The premium is the reward for a capped gain."],
      risk: ["Nach unten schützt nur die Prämie. Das Profil ist dasselbe wie beim Verkauf eines Puts mit gleichem Ausübungspreis.", "Only the premium protects against a fall. The profile is the same as for a short put with the same strike."] },
    { id: "collar", group: "share", de: "Collar", en: "Collar", legs: [buy("stock"), buy("put", -5), sell("call", 5)],
      idea: ["Der gekaufte Put schützt nach unten, der verkaufte Call bezahlt ihn ganz oder teilweise.", "The long put protects against a fall, the short call pays for all or part of it."],
      risk: ["Gewinne über dem Ausübungspreis des Calls gehen an dessen Käufer.", "Gains above the strike of the call go to its buyer."] },
    { id: "iron-condor", group: "calm", de: "Iron Condor", en: "Iron condor", legs: [buy("put", -15), sell("put", -10), sell("call", 10), buy("call", 15)],
      idea: ["Verdient, wenn der Kurs in einer Spanne bleibt. Zwei verkaufte Optionen bringen Prämie, zwei gekaufte begrenzen den Verlust.", "Earns if the price stays within a range. Two short options bring in premium, two long options limit the loss."],
      risk: ["Typisch sind viele kleine Gewinne und seltenere, größere Verluste. Eine lange Gewinnserie beweist deshalb wenig.", "Typical are many small gains and rarer, larger losses. A long winning streak therefore proves little."] },
    { id: "short-straddle", group: "calm", de: "Straddle verkaufen", en: "Short straddle", legs: [sell("call", 0), sell("put", 0)],
      idea: ["Nimmt zwei Prämien ein und lebt davon, dass wenig passiert.", "Collects two premiums and lives on little happening."],
      risk: ["Nach oben ist der Verlust unbegrenzt. Das Modell unterschätzt außerdem große Sprünge.", "The loss is unlimited if the price rises. The model also underestimates large jumps."] },
    { id: "long-straddle", group: "move", de: "Straddle kaufen", en: "Long straddle", legs: [buy("call", 0), buy("put", 0)],
      idea: ["Gewinnt bei einer großen Bewegung, egal in welche Richtung.", "Gains from a large move in either direction."],
      risk: ["Bleibt der Kurs ruhig, gehen beide Prämien verloren.", "If the price stays calm, both premiums are lost."] },
    { id: "long-strangle", group: "move", de: "Strangle kaufen", en: "Long strangle", legs: [buy("put", -5), buy("call", 5)],
      idea: ["Wie der Straddle, aber billiger. Dafür muss sich der Kurs stärker bewegen.", "Like the straddle, but cheaper. In return the price has to move further."],
      risk: ["Häufig verfallen beide Optionen wertlos.", "Often both options expire worthless."] },
  ];

  /** Strikes in euro for a given price, rounded to whole euros. */
  function buildLegs(strategy, S) {
    return strategy.legs.map((l) => (l.kind === "stock" ? { side: l.side, kind: "stock", K: null } : { side: l.side, kind: l.kind, K: Math.max(1, Math.round(S * (1 + l.offset / 100))) }));
  }

  /* ---------- Exercises ----------
   * make(random) returns the figures. `unit` is "eur", "pct" or "shares".
   * f formats euro amounts, n plain numbers; both are passed in by the page.
   */
  const pick = (random, from, to, step = 1) => from + step * Math.floor(random() * (Math.round((to - from) / step) + 1));
  const round = (x, digits = 2) => Math.round((x + Number.EPSILON) * 10 ** digits) / 10 ** digits;

  const EXERCISES = [
    { id: "break-even", unit: "eur", tolerance: 0.005,
      title: ["Gewinnschwelle", "Break-even"],
      make: (x) => ({ K: pick(x, 40, 160, 5), P: round(pick(x, 1.2, 9.8, 0.1), 1) }),
      answer: (a) => a.K + a.P,
      ask: [(a, f) => `Ein Call mit Ausübungspreis ${f(a.K)} kostet ${f(a.P)}. Ab welchem Kurs am Laufzeitende macht der Käufer Gewinn?`,
        (a, f) => `A call with a strike of ${f(a.K)} costs ${f(a.P)}. Above which price at expiry does the buyer make a profit?`],
      solve: [(a, f) => `Der Kurs muss den Ausübungspreis und die Prämie übersteigen: ${f(a.K)} + ${f(a.P)} = ${f(a.K + a.P)}.`,
        (a, f) => `The price has to exceed the strike plus the premium: ${f(a.K)} + ${f(a.P)} = ${f(a.K + a.P)}.`] },
    { id: "time-value", unit: "eur", tolerance: 0.005,
      title: ["Zeitwert", "Time value"],
      make: (x) => { const K = pick(x, 50, 150, 5), D = pick(x, 1, 12); return { K, S: K + D, P: round(D + pick(x, 0.5, 6, 0.1), 1) }; },
      answer: (a) => a.P - (a.S - a.K),
      ask: [(a, f) => `Die Aktie steht bei ${f(a.S)}. Ein Call mit Ausübungspreis ${f(a.K)} kostet ${f(a.P)}. Wie hoch ist sein Zeitwert?`,
        (a, f) => `The share trades at ${f(a.S)}. A call with a strike of ${f(a.K)} costs ${f(a.P)}. What is its time value?`],
      solve: [(a, f) => `Innerer Wert: ${f(a.S)} − ${f(a.K)} = ${f(a.S - a.K)}. Der Rest des Preises ist Zeitwert: ${f(a.P)} − ${f(a.S - a.K)} = ${f(a.P - a.S + a.K)}.`,
        (a, f) => `Intrinsic value: ${f(a.S)} − ${f(a.K)} = ${f(a.S - a.K)}. The rest of the price is time value: ${f(a.P)} − ${f(a.S - a.K)} = ${f(a.P - a.S + a.K)}.`] },
    { id: "short-put-loss", unit: "eur", tolerance: 0.5,
      title: ["Größter Verlust beim Put-Verkauf", "Largest loss of a short put"],
      make: (x) => ({ K: pick(x, 30, 200, 5), P: round(pick(x, 0.8, 6, 0.1), 1) }),
      answer: (a) => (a.K - a.P) * 100,
      ask: [(a, f) => `Du verkaufst einen Put-Kontrakt über 100 Aktien, Ausübungspreis ${f(a.K)}, Prämie ${f(a.P)} je Aktie. Wie viel kannst du höchstens verlieren?`,
        (a, f) => `You sell one put contract on 100 shares, strike ${f(a.K)}, premium ${f(a.P)} per share. What is the most you can lose?`],
      solve: [(a, f) => `Im schlimmsten Fall ist die Aktie wertlos und du musst sie trotzdem für ${f(a.K)} kaufen. Die Prämie bleibt dir: (${f(a.K)} − ${f(a.P)}) × 100 = ${f((a.K - a.P) * 100)}.`,
        (a, f) => `In the worst case the share is worthless and you still have to buy it for ${f(a.K)}. You keep the premium: (${f(a.K)} − ${f(a.P)}) × 100 = ${f((a.K - a.P) * 100)}.`] },
    { id: "parity", unit: "eur", tolerance: 0.05,
      title: ["Put-Call-Parität", "Put-call parity"],
      make: (x) => { const S = pick(x, 60, 140, 5), r = pick(x, 1, 5); return { S, K: S, r, C: round(S * (0.06 + 0.06 * x()) + S * r / 100 / 2, 2) }; },
      answer: (a) => a.C - a.S + a.K * Math.exp(-a.r / 100),
      ask: [(a, f, n) => `Aktie ${f(a.S)}, Ausübungspreis ${f(a.K)}, ein Jahr Laufzeit, Zins ${n(a.r)} % (stetig), keine Dividende. Der europäische Call kostet ${f(a.C)}. Was muss der Put mit gleichen Daten kosten?`,
        (a, f, n) => `Share ${f(a.S)}, strike ${f(a.K)}, one year to expiry, interest rate ${n(a.r)}% (continuous), no dividend. The European call costs ${f(a.C)}. What must the put with the same data cost?`],
      solve: [(a, f) => `Put = Call − Aktie + abgezinster Ausübungspreis: ${f(a.C)} − ${f(a.S)} + ${f(a.K * Math.exp(-a.r / 100))} = ${f(a.C - a.S + a.K * Math.exp(-a.r / 100))}. Bei jedem anderen Preis wäre ein Gewinn ohne Risiko möglich.`,
        (a, f) => `Put = call − share + discounted strike: ${f(a.C)} − ${f(a.S)} + ${f(a.K * Math.exp(-a.r / 100))} = ${f(a.C - a.S + a.K * Math.exp(-a.r / 100))}. Any other price would allow a profit without risk.`] },
    { id: "delta-hedge", unit: "shares", tolerance: 0.5,
      title: ["Delta absichern", "Delta hedge"],
      make: (x) => ({ N: pick(x, 2, 40), D: round(pick(x, 0.2, 0.8, 0.01), 2) }),
      answer: (a) => a.N * 100 * a.D,
      ask: [(a, f, n) => `Eine Bank hat ${n(a.N)} Call-Kontrakte über je 100 Aktien verkauft. Das Delta eines Calls beträgt ${n(a.D, 2)}. Wie viele Aktien muss sie kaufen, damit kleine Kursbewegungen sie nicht treffen?`,
        (a, f, n) => `A bank has sold ${n(a.N)} call contracts on 100 shares each. The delta of one call is ${n(a.D, 2)}. How many shares does it have to buy so that small price moves do not affect it?`],
      solve: [(a, f, n) => `${n(a.N)} × 100 × ${n(a.D, 2)} = ${n(a.N * 100 * a.D)} Aktien. Steigt der Kurs, steigt auch das Delta, und die Bank muss nachkaufen. Das ist das Gamma-Risiko.`,
        (a, f, n) => `${n(a.N)} × 100 × ${n(a.D, 2)} = ${n(a.N * 100 * a.D)} shares. If the price rises, delta rises too and the bank has to buy more. That is gamma risk.`] },
    { id: "delta-gamma", unit: "eur", tolerance: 0.02,
      title: ["Delta und Gamma", "Delta and gamma"],
      make: (x) => ({ D: round(pick(x, 0.3, 0.7, 0.05), 2), G: round(pick(x, 0.02, 0.08, 0.01), 2), M: pick(x, 2, 6) }),
      answer: (a) => a.D * a.M + (a.G * a.M * a.M) / 2,
      ask: [(a, f, n) => `Ein Call hat Delta ${n(a.D, 2)} und Gamma ${n(a.G, 2)}. Die Aktie steigt um ${f(a.M)}. Um wie viel steigt der Call ungefähr?`,
        (a, f, n) => `A call has a delta of ${n(a.D, 2)} and a gamma of ${n(a.G, 2)}. The share rises by ${f(a.M)}. By roughly how much does the call rise?`],
      solve: [(a, f, n) => `Delta-Effekt ${n(a.D, 2)} × ${n(a.M)} = ${f(a.D * a.M)}. Gamma-Effekt ½ × ${n(a.G, 2)} × ${n(a.M)}² = ${f((a.G * a.M * a.M) / 2)}. Zusammen ${f(a.D * a.M + (a.G * a.M * a.M) / 2)}.`,
        (a, f, n) => `Delta effect ${n(a.D, 2)} × ${n(a.M)} = ${f(a.D * a.M)}. Gamma effect ½ × ${n(a.G, 2)} × ${n(a.M)}² = ${f((a.G * a.M * a.M) / 2)}. Together ${f(a.D * a.M + (a.G * a.M * a.M) / 2)}.`] },
    { id: "theta", unit: "eur", tolerance: 0.5,
      title: ["Zeitverlust über das Wochenende", "Time decay over the weekend"],
      make: (x) => ({ T: round(pick(x, 0.02, 0.09, 0.01), 2), N: pick(x, 2, 20) }),
      answer: (a) => a.T * a.N * 100 * 3,
      ask: [(a, f, n) => `Du besitzt ${n(a.N)} Call-Kontrakte über je 100 Aktien. Theta beträgt −${f(a.T)} je Aktie und Kalendertag. Wie viel Zeitwert verlierst du rechnerisch von Freitag bis Montag?`,
        (a, f, n) => `You own ${n(a.N)} call contracts on 100 shares each. Theta is −${f(a.T)} per share and calendar day. How much time value do you lose, by calculation, from Friday to Monday?`],
      solve: [(a, f, n) => `Drei Kalendertage: ${f(a.T)} × ${n(a.N)} × 100 × 3 = ${f(a.T * a.N * 300)}. In der Praxis preist der Markt das Wochenende oft schon am Freitag ein.`,
        (a, f, n) => `Three calendar days: ${f(a.T)} × ${n(a.N)} × 100 × 3 = ${f(a.T * a.N * 300)}. In practice the market often prices in the weekend on Friday.`] },
    { id: "daily-move", unit: "pct", tolerance: 0.05,
      title: ["Was die Volatilität über einen Tag sagt", "What volatility says about one day"],
      make: (x) => ({ V: pick(x, 12, 60) }),
      answer: (a) => a.V / Math.sqrt(252),
      ask: [(a, f, n) => `Die implizite Volatilität beträgt ${n(a.V)} % pro Jahr. Welche Tagesbewegung entspricht einer Standardabweichung? Rechne mit 252 Handelstagen.`,
        (a, f, n) => `Implied volatility is ${n(a.V)}% per year. Which daily move equals one standard deviation? Use 252 trading days.`],
      solve: [(a, f, n) => `Volatilität wächst mit der Wurzel der Zeit: ${n(a.V)} % ÷ √252 = ${n(a.V / Math.sqrt(252), 2)} %. An etwa zwei von drei Tagen bleibt die Bewegung darunter, wenn das Modell stimmt.`,
        (a, f, n) => `Volatility grows with the square root of time: ${n(a.V)}% ÷ √252 = ${n(a.V / Math.sqrt(252), 2)}%. On about two days out of three the move stays below that, if the model is right.`] },
    { id: "put-spread-loss", unit: "eur", tolerance: 0.5,
      title: ["Risiko eines Spreads", "Risk of a spread"],
      make: (x) => { const K = pick(x, 60, 180, 5), P2 = round(pick(x, 0.4, 2, 0.1), 1); return { K, L: K - 5, P1: round(P2 + pick(x, 0.6, 1.9, 0.1), 1), P2 }; },
      answer: (a) => (a.K - a.L - (a.P1 - a.P2)) * 100,
      ask: [(a, f) => `Bull-Put-Spread über 100 Aktien: Put mit Ausübungspreis ${f(a.K)} für ${f(a.P1)} verkauft, Put mit Ausübungspreis ${f(a.L)} für ${f(a.P2)} gekauft. Wie hoch ist der größte Verlust?`,
        (a, f) => `Bull put spread on 100 shares: put with a strike of ${f(a.K)} sold for ${f(a.P1)}, put with a strike of ${f(a.L)} bought for ${f(a.P2)}. What is the largest loss?`],
      solve: [(a, f) => `Abstand der Ausübungspreise ${f(a.K - a.L)}, eingenommene Prämie ${f(a.P1 - a.P2)}. Größter Verlust: (${f(a.K - a.L)} − ${f(a.P1 - a.P2)}) × 100 = ${f((a.K - a.L - a.P1 + a.P2) * 100)}.`,
        (a, f) => `Distance between the strikes ${f(a.K - a.L)}, premium received ${f(a.P1 - a.P2)}. Largest loss: (${f(a.K - a.L)} − ${f(a.P1 - a.P2)}) × 100 = ${f((a.K - a.L - a.P1 + a.P2) * 100)}.`] },
    { id: "covered-call-gain", unit: "eur", tolerance: 0.5,
      title: ["Größter Gewinn beim gedeckten Call", "Largest gain of a covered call"],
      make: (x) => { const S = pick(x, 40, 180, 5); return { S, K: S + pick(x, 5, 15, 5), P: round(pick(x, 0.5, 4, 0.1), 1) }; },
      answer: (a) => (a.K - a.S + a.P) * 100,
      ask: [(a, f) => `Du kaufst 100 Aktien zu ${f(a.S)} und verkaufst einen Call mit Ausübungspreis ${f(a.K)} für ${f(a.P)} je Aktie. Wie viel kannst du höchstens gewinnen?`,
        (a, f) => `You buy 100 shares at ${f(a.S)} and sell a call with a strike of ${f(a.K)} for ${f(a.P)} per share. What is the most you can gain?`],
      solve: [(a, f) => `Kursgewinn bis zum Ausübungspreis plus Prämie: (${f(a.K)} − ${f(a.S)} + ${f(a.P)}) × 100 = ${f((a.K - a.S + a.P) * 100)}. Alles darüber gehört dem Käufer des Calls.`,
        (a, f) => `Price gain up to the strike plus the premium: (${f(a.K)} − ${f(a.S)} + ${f(a.P)}) × 100 = ${f((a.K - a.S + a.P) * 100)}. Everything above that belongs to the buyer of the call.`] },
  ];

  /** Invented prices with the shape that is typical of equity markets: share at 100, 90 days, interest rate 2 %. */
  const SMILE = {
    market: { S: 100, T: 90 / 365, r: 0.02, q: 0 },
    prices: [["put", 80, 0.31], ["put", 85, 0.58], ["put", 90, 1.08], ["put", 95, 2.03], ["call", 100, 4.2], ["call", 105, 1.92], ["call", 110, 0.69], ["call", 115, 0.2], ["call", 120, 0.05]],
  };

  return { GROUPS, STRATEGIES, EXERCISES, SMILE, buildLegs };
});
