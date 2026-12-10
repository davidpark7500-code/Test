// Runs the engine <script id="engine"> straight out of index.html and checks it
// against hand-worked examples. Run: node tests/simulation.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const sandbox = { module: { exports: {} } };
vm.runInNewContext(src, sandbox);
const { simulate, interestWarnings } = sandbox.module.exports;

let fails = 0;
function check(label, got, want, tol = 0.001) {
  const ok = typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) <= tol : JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
}

// Example 1: one debt, $1,000 at 12% APR (1%/mo), $100 minimum, $0 extra.
// After 10 payments: 1000*1.01^10 - 100*(1.01^10-1)/0.01 = 58.4006; month 11 adds 1% -> 58.9846 final payment.
// Total interest = 58.9846. Snowball = avalanche (one debt).
const ex1 = [{ name: 'Card', balance: 1000, apr: 12, minimum: 100 }];
for (const m of ['snowball', 'avalanche']) {
  const r = simulate(ex1, 0, m);
  check(`Ex1 ${m} months`, r.months, 11);
  check(`Ex1 ${m} interest`, r.totalInterest, 10 * 100 + (1000 * 1.01 ** 10 - 100 * (1.01 ** 10 - 1) / 0.01) * 1.01 - 1000, 0.0001);
  check(`Ex1 ${m} interest ~ $58.98`, Math.round(r.totalInterest * 100) / 100, 58.98);
}

// Example 2: two debts, budget $200/mo ($50 + $50 minimums + $100 extra).
//   X: $100 @ 12% (1%/mo), min $50      Y: $300 @ 24% (2%/mo), min $50
// Snowball (X first):
//   M1: X 101, Y 306 -> mins -> X 51, Y 256 -> $100 extra to X: X 0 (paid), $49 to Y -> 207
//   M2: Y 207*1.02 = 211.14 -> pay 200 -> 11.14
//   M3: Y 11.14*1.02 = 11.3628 -> paid.  Interest = 1 + 6 + 4.14 + 0.2228 = 11.3628
// Avalanche (Y first):
//   M1: X 101, Y 306 -> mins -> X 51, Y 256 -> $100 to Y -> 156
//   M2: X 51.51, Y 159.12 -> mins -> X 1.51, Y 109.12 -> $100 to Y -> 9.12
//   M3: X 1.5251, Y 9.3024 -> both paid.  Interest = 7 + 3.63 + 0.1975 = 10.8275
const ex2 = [
  { name: 'X', balance: 100, apr: 12, minimum: 50 },
  { name: 'Y', balance: 300, apr: 24, minimum: 50 },
];
const s = simulate(ex2, 100, 'snowball');
check('Ex2 snowball months', s.months, 3);
check('Ex2 snowball interest', s.totalInterest, 11.3628);
check('Ex2 snowball order', s.paidOrder, [0, 1]);
check('Ex2 snowball first win month', s.firstWinMonth, 1);
const a = simulate(ex2, 100, 'avalanche');
check('Ex2 avalanche months', a.months, 3);
check('Ex2 avalanche interest', a.totalInterest, 10.8275);
check('Ex2 avalanche order', a.paidOrder, [1, 0]);
check('Ex2 avalanche first win month', a.firstWinMonth, 3);
check('Ex2 avalanche saves', s.totalInterest - a.totalInterest, 0.5353);

// Edge: $10,000 @ 24% with a $150 minimum: interest $200/mo > payment. Never paid off; warning fires.
const ex3 = [{ name: 'Loan', balance: 10000, apr: 24, minimum: 150 }];
const n = simulate(ex3, 0, 'avalanche');
check('Edge never paid off', n.paidOff, false);
check('Edge stops at 600 months', n.months, null);
check('Edge warning count', interestWarnings(ex3).length, 1);
check('Edge paid off once extra $100 added', simulate(ex3, 100, 'avalanche').paidOff, true);

console.log(fails ? `\n${fails} FAILED` : '\nAll checks passed');
process.exit(fails ? 1 : 0);
