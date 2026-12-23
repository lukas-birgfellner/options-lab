# Options lab

[![Tests and page](https://github.com/lukas-birgfellner/options-lab/actions/workflows/tests-and-page.yml/badge.svg)](https://github.com/lukas-birgfellner/options-lab/actions/workflows/tests-and-page.yml)

**What does an option cost, what moves its price, and what can go wrong?** An interactive page in English and German. Every figure reacts to the sliders, and every sentence explains the figure next to it.

### [Open the options lab](https://lukas-birgfellner.github.io/options-lab/)

[![Screenshot of the strategies chapter](docs/screenshot.png)](https://lukas-birgfellner.github.io/options-lab/#/strategies)

## Four chapters

| Chapter | What you learn |
|---|---|
| 1 · One option | Price, intrinsic value and time value. What delta, gamma, theta, vega and rho mean in euro. How well the Greeks explain a profit or loss. |
| 2 · Volatility | Which volatility a market price implies, and why a put with a low strike is more expensive than the model says |
| 3 · Strategies | 13 strategies with largest gain, largest loss, break-even and a table for changes in price, volatility and time |
| 4 · Exercises | Ten exercises with random figures and worked solutions |

## Three things to try

1. **When do the Greeks stop working?** In chapter 1, move the price by €1 and then by €20. The Greeks explain the small move almost completely, but are clearly off for the large one. The position then has to be fully revalued.
2. **What does a high chance of profit prove?** Compare the short straddle and the iron condor with the long call. At fair prices the average result is zero for every one of them. A test in this project checks this for all 13 strategies.
3. **What does a single volatility hide?** In chapter 2, the put with a strike of €80 costs €0.31. Valued with the volatility of the €100 option it would be worth only €0.03.

## How the figures are checked

| Check | Compared with |
|---|---|
| Prices, Greeks, early exercise | Examples from Hull, *Options, Futures, and Other Derivatives* |
| Put-call parity | 400 varied options |
| Greeks | Small changes of the price, for the same 400 options |
| Implied volatility | Recovers the volatility that was used to calculate the price |
| Impossible prices | Rejected, with the reason |
| Strategies | Cost equals the discounted average payoff |
| Exercises | 300 random versions of each, the main answers also with the pricing engine |

## Run it yourself

Download the project and open `site/index.html` in a browser. There is nothing to install and no server is needed. For the tests you need [Node.js](https://nodejs.org/) 22:

```
npm test
```

| File | Task |
|---|---|
| `site/engine.js` | Prices, Greeks, implied volatility, binomial tree, strategies |
| `site/content.js` | Strategies and exercises in both languages |
| `site/chart.js` | Line chart with tooltip, keyboard control and table |
| `site/app.js` | Connects sliders, engine and charts |

## Limits of the model

- Black-Scholes-Merton assumes constant volatility, no price jumps and trading without costs. Real markets offer none of that.
- Probabilities are risk-neutral. They contain no view on whether the price will rise or fall.
- All prices are invented examples. This is teaching material, not investment advice.

The code is available under the [MIT licence](LICENSE). Built with AI support (Claude Code).

---

## Auf Deutsch

**Was kostet eine Option, was bewegt ihren Preis und was kann schiefgehen?** Eine interaktive Seite auf Deutsch und Englisch. Jede Zahl reagiert auf die Regler, und jeder Satz erklärt die Zahl daneben.

- **Eine Option:** Preis, innerer Wert, Zeitwert und die Griechen in Euro
- **Volatilität:** was der Marktpreis über die erwartete Schwankung sagt und wo das Modell danebenliegt
- **Strategien:** 13 Strategien mit größtem Gewinn, größtem Verlust und Gewinnschwelle
- **Übungen:** zehn Aufgaben mit zufälligen Zahlen und Lösungsweg

[Zur Optionen-Werkstatt](https://lukas-birgfellner.github.io/options-lab/?lang=de)
