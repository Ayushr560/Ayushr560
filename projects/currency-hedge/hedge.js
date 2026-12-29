// All rates are rupees for one dollar. Interest rates are yearly, as fractions.

// fair forward rate: today's rate moved by the gap between the two interest rates
function forwardRate(spot, rupee, dollar, months) {
  const t = months / 12;
  return spot * (1 + rupee * t) / (1 + dollar * t);
}

// area under the bell curve, Abramowitz and Stegun 26.2.17
function normal(x) {
  const k = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  const p = d * k * (0.31938153 + k * (-0.356563782 + k * (1.781477937 + k * (-1.821255978 + k * 1.330274429))));
  return x > 0 ? 1 - p : p;
}

// price today of the right to buy one dollar at the strike (Garman-Kohlhagen)
function callPrice(spot, strike, rupee, dollar, months, volatility) {
  const t = months / 12, s = volatility * Math.sqrt(t);
  const d1 = (Math.log(spot / strike) + (rupee - dollar + volatility ** 2 / 2) * t) / s;
  return spot * Math.exp(-dollar * t) * normal(d1) - strike * Math.exp(-rupee * t) * normal(d1 - s);
}

// rupees paid for each dollar if the rate ends at `end`
function costs(input, end) {
  const f = forwardRate(input.spot, input.rupee, input.dollar, input.months);
  const premium = callPrice(input.spot, f, input.rupee, input.dollar, input.months, input.volatility) * (1 + input.rupee * input.months / 12);
  return {
    none: end,
    part: input.share * f + (1 - input.share) * end,
    forward: f,
    option: Math.min(end, f) + premium,
  };
}

if (typeof module !== 'undefined') module.exports = { forwardRate, normal, callPrice, costs };
