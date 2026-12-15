const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync(require.resolve('../storefront-lights.js'), 'utf8');

function setup(first = 0, { logoCount = 0, photo = true, orderButton = false } = {}) {
  function element() {
    const attrs = new Set();
    return Object.assign(new EventTarget(), {
      setAttribute: name => attrs.add(name),
      removeAttribute: name => attrs.delete(name),
      toggleAttribute: name => !attrs.delete(name) && !!attrs.add(name),
      hasAttribute: name => attrs.has(name)
    });
  }
  const signs = [element(), element(), element()];
  const overlay = Object.assign(element(), { querySelectorAll: () => signs });
  const logos = Array.from({ length: logoCount }, element);
  const order = orderButton ? element() : null;
  const document = Object.assign(new EventTarget(), {
    querySelector: () => photo ? overlay : null,
    querySelectorAll: selector => order && selector.includes('.order-link') ? [...logos, order] : logos
  });
  const reduced = new EventTarget();
  const observers = new Map();
  class IntersectionObserver {
    constructor(fn) { this.notify = fn; }
    observe(el) { observers.set(el, this.notify); }
  }
  function inView(node, ...ratios) {
    observers.get(node)(ratios.map(r => ({ isIntersecting: r > 0, intersectionRatio: r })));
  }
  const window = Object.assign(new EventTarget(), { IntersectionObserver });
  const pending = new Map();
  let id = 0, now = 0;
  const draws = [first, .1, .2, .9, .6, .7, .8, .5];
  vm.runInNewContext(script, {
    document, window, IntersectionObserver, matchMedia: () => reduced,
    Math: { floor: Math.floor, random: () => draws.shift() ?? .5 },
    setTimeout(fn, delay) { pending.set(++id, { fn, time: now + delay }); return id; },
    clearTimeout: key => pending.delete(key)
  });
  function step() {
    const [key, { fn, time }] = [...pending].sort((a, b) => a[1].time - b[1].time)[0];
    pending.delete(key);
    now = time;
    fn();
    return now;
  }
  return {
    signs, overlay, document, window, reduced, pending, step,
    logos, order, inView,
    view: (...ratios) => inView(overlay, ...ratios),
    lit: () => signs.map(sign => sign.hasAttribute('data-lit'))
  };
}

test('the first sign varies, lights can overlap, and each sign fades independently', () => {
  for (const first of [0, 1, 2]) {
    const t = setup((first + .5) / 3);
    assert.equal(t.pending.size, 0);
    t.view(.2);
    assert.equal(t.pending.size, 3);
    const start = t.step();
    assert.ok(start >= 900 && start <= 1850);
    assert.deepEqual(t.lit(), t.signs.map((_, i) => i === first));
    t.step();
    assert.equal(t.lit().filter(Boolean).length, 2);
    const duration = t.step() - start;
    assert.ok(duration >= 2400 && duration <= 4900);
    assert.equal(t.lit()[first], false);
    assert.equal(t.lit().filter(Boolean).length, 1);
    for (let i = 0; i < 40; i++) {
      t.step();
      assert.equal(t.pending.size, 3);
    }
  }
});

test('manual input takes priority and resuming leaves time for the tap to fade', () => {
  const t = setup();
  t.view(1);
  const start = t.step();
  t.signs[2].dispatchEvent(new Event('pointerenter'));
  assert.equal(t.pending.size, 0);
  assert.equal(t.overlay.hasAttribute('data-ambient'), false);
  assert.equal(t.lit().some(Boolean), false);
  t.view(1);
  assert.equal(t.pending.size, 0);
  for (const event of ['pointercancel','pointerleave']) t.signs[2].dispatchEvent(new Event(event));
  assert.equal(t.pending.size, 3);
  assert.ok(t.step() - start >= 3900);
});

test('offscreen, hidden, and reduced-motion states clear all lights and timers', () => {
  const t = setup();
  t.view(.9, .1);
  assert.equal(t.pending.size, 0);
  t.view(.1, .9);
  for (const [target, key, event] of [[t.document, 'hidden', 'visibilitychange'], [t.reduced, 'matches', 'change']]) {
    t.step();
    target[key] = true;
    target.dispatchEvent(new Event(event));
    t.view(1);
    assert.equal(t.pending.size, 0);
    assert.equal(t.lit().some(Boolean), false);
    target[key] = false;
    target.dispatchEvent(new Event(event));
    assert.equal(t.pending.size, 3);
  }
  t.step();
  t.window.dispatchEvent(new Event('pagehide'));
  assert.equal(t.pending.size, 0);
  t.window.dispatchEvent(new Event('pageshow'));
  assert.equal(t.pending.size, 3);
  t.step();
  t.view(0);
  assert.equal(t.pending.size, 0);
  assert.equal(t.lit().some(Boolean), false);
});

test('header and footer light independently on pages without a storefront photograph', () => {
  const t = setup(0, { logoCount: 2, photo: false });
  const [header, footer] = t.logos;
  t.inView(header, 1);
  t.inView(footer, 1);
  assert.equal(t.pending.size, 2);
  t.step();
  assert.ok(header.hasAttribute('data-lit'));
  assert.ok(!footer.hasAttribute('data-lit'));
  t.inView(header, 0);
  assert.equal(t.pending.size, 1);
  assert.ok(!header.hasAttribute('data-lit'));
  t.step();
  assert.ok(footer.hasAttribute('data-lit'));
  t.step();
  assert.ok(!footer.hasAttribute('data-lit'));
  assert.equal(t.pending.size, 1);
});

test('interacting with a logo leaves the three photo lights alone, and reduced motion stops both', () => {
  const t = setup(0, { logoCount: 1 });
  const [logo] = t.logos;
  t.view(1);
  t.inView(logo, 1);
  t.step();
  assert.equal(t.pending.size, 4);
  logo.dispatchEvent(new Event('pointerenter'));
  assert.ok(!logo.hasAttribute('data-ambient'));
  assert.equal(t.pending.size, 3);
  assert.ok(t.lit().some(Boolean));
  logo.dispatchEvent(new Event('pointerleave'));
  assert.equal(t.pending.size, 4);
  t.reduced.matches = true;
  t.reduced.dispatchEvent(new Event('change'));
  assert.equal(t.pending.size, 0);
  assert.ok(!logo.hasAttribute('data-ambient'));
  assert.ok(!t.lit().some(Boolean));
});

test('Order Online lights independently, pauses on interaction, and returns to gold between cycles', () => {
  const t = setup(0, { photo: false, logoCount: 1, orderButton: true });
  const { order, logos: [logo] } = t;
  t.inView(order, 1);
  t.inView(logo, 1);
  assert.equal(t.pending.size, 2);
  t.step();
  assert.ok(order.hasAttribute('data-lit'));
  assert.ok(!logo.hasAttribute('data-lit'));
  order.dispatchEvent(new Event('pointerenter'));
  assert.equal(t.pending.size, 1);
  assert.ok(!order.hasAttribute('data-lit'));
  t.step();
  assert.ok(logo.hasAttribute('data-lit'));
  t.inView(logo, 0);
  order.dispatchEvent(new Event('pointerleave'));
  const start = t.step();
  assert.ok(order.hasAttribute('data-lit'));
  const duration = t.step() - start;
  assert.ok(duration >= 2400 && duration <= 4900);
  assert.ok(!order.hasAttribute('data-lit'));
  t.reduced.matches = true;
  t.reduced.dispatchEvent(new Event('change'));
  assert.equal(t.pending.size, 0);
});
