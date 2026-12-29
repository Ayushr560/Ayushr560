const assert = require('assert');
const { forwardRate, normal, callPrice, costs } = require('./hedge.js');
const near = (a, b, gap = 0.01) => assert.ok(Math.abs(a - b) < gap, `${a} is not near ${b}`);

// by hand: 90 x (1 + 0.06/2) / (1 + 0.04/2) = 92.7 / 1.02 = 90.882
near(forwardRate(90, 0.06, 0.04, 6), 90.882);
// same interest rates, so the forward is today's rate
near(forwardRate(90, 0.05, 0.05, 6), 90);

near(normal(0), 0.5);
near(normal(1.96), 0.975, 0.0005);

// textbook case: spot 100, strike 100, 5% and 0%, one year, 20% gives 10.45
near(callPrice(100, 100, 0.05, 0, 12, 0.2), 10.45);

const input = { spot: 90, rupee: 0.06, dollar: 0.04, months: 6, volatility: 0.05, share: 0.5 };
const up = costs(input, 100), down = costs(input, 80);
near(up.forward, down.forward);           // a forward does not care where the rate ends
near(up.part, (up.forward + 100) / 2);    // half and half
assert.ok(up.option < 100);               // the option helps when the dollar rises
assert.ok(down.option < down.forward);    // and still lets you gain when it falls
console.log('all good');
