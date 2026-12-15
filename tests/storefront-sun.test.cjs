const test = require('node:test');
const assert = require('node:assert/strict');
const { sunHeight, lighting } = require('../storefront-sun.js');

// USNO one-day tables at 32.93691 N, 97.07823 W, rounded to the minute.
// https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-14&coords=32.93691,-97.07823&tz=-6
// https://aa.usno.navy.mil/api/rstt/oneday?date=2026-06-21&coords=32.93691,-97.07823&tz=-6&dst=true
test('the Grapevine sun crosses the horizon and twilight thresholds in winter and summer', () => {
  const reference = [
    ['2026-12-14T12:56Z', -6], ['2026-12-14T13:23Z', -.833],
    ['2026-12-14T23:23Z', -.833], ['2026-12-14T23:50Z', -6],
    ['2026-06-21T10:52Z', -6], ['2026-06-21T11:20Z', -.833],
    ['2026-06-22T01:40Z', -.833], ['2026-06-22T02:09Z', -6]
  ];
  for (const [time, angle] of reference) {
    const t = Date.parse(time);
    assert.ok((sunHeight(t - 60000) - angle) * (sunHeight(t + 60000) - angle) < 0, time);
  }
});

test('the same local clock time shows different lighting as the season changes', () => {
  const day = { twilight: 0, night: 0 };
  const night = { twilight: 0, night: 1 };
  assert.deepEqual(lighting(Date.parse('2026-06-21T19:00-05:00')), day);
  assert.deepEqual(lighting(Date.parse('2026-12-14T19:00-06:00')), night);
  assert.deepEqual(lighting(Date.parse('2028-02-29T12:00-06:00')), day);
  assert.deepEqual(lighting(Date.parse('2028-02-29T00:00-06:00')), night);
});

test('daylight, twilight, and night blend continuously across the DST transition', () => {
  let previous;
  for (let t = Date.parse('2026-03-08T00:00Z'); t < Date.parse('2026-03-10T00:00Z'); t += 30000) {
    const { twilight, night } = lighting(t);
    const weights = [(1 - twilight) * (1 - night), twilight * (1 - night), night];
    assert.ok(weights.every(x => x >= 0 && x <= 1));
    if (previous) assert.ok(weights.every((x, i) => Math.abs(x - previous[i]) < .03));
    previous = weights;
  }
});
