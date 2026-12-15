const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync(require.resolve('../storefront-lights.js'), 'utf8');

function setup(first = 0, { logoCount = 0, photo = true, orderButton = false, observer = true, legacyMedia = false } = {}) {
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
  if (legacyMedia) {
    reduced.addListener = fn => EventTarget.prototype.addEventListener.call(reduced, 'change', fn);
    reduced.addEventListener = undefined;
  }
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
    document, window, IntersectionObserver: observer ? IntersectionObserver : undefined, matchMedia: () => reduced,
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
    logos, order, observers, inView,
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
    assert.ok(start >= 500 && start <= 1250);
    assert.deepEqual(t.lit(), t.signs.map((_, i) => i === first));
    t.step();
    assert.equal(t.lit().filter(Boolean).length, 2);
    const duration = t.step() - start;
    assert.ok(duration >= 2200 && duration <= 3900);
    assert.equal(t.lit()[first], false);
    assert.equal(t.lit().filter(Boolean).length, 1);
    for (let i = 0; i < 40; i++) {
      t.step();
      assert.equal(t.pending.size, 3);
    }
  }
});

test('a stationary cursor never suspends any sign, including the hovered sign', () => {
  const t = setup();
  t.view(1);
  t.step();
  const selected = t.signs[2];
  const scheduled = [...t.pending.keys()];
  selected.dispatchEvent(new Event('pointerenter'));
  assert.ok(scheduled.every(id => t.pending.has(id)));
  assert.equal(t.overlay.hasAttribute('data-ambient'), true);
  assert.ok(t.lit().some(Boolean));
  const changes = [0, 0, 0];
  for (let i = 0; i < 28; i++) {
    const before = t.lit();
    t.step();
    t.lit().forEach((lit, index) => { if (lit !== before[index]) changes[index]++; });
  }
  assert.ok(changes.every(count => count >= 4));
  assert.ok(selected.hasAttribute('data-resting'));
  for (const event of ['pointercancel', 'pointerleave']) selected.dispatchEvent(new Event(event));
  assert.ok(!selected.hasAttribute('data-resting'));
  assert.equal(t.pending.size, 3);
});

test('automatic lighting stays within the shorter intervals without input', () => {
  const t = setup(0, { photo: false, logoCount: 1 });
  const [logo] = t.logos;
  t.inView(logo, 1);
  let now = t.step();
  for (let i = 0; i < 20; i++) {
    const lit = logo.hasAttribute('data-lit');
    const previous = now;
    now = t.step();
    const [min, max] = lit ? [2200, 3900] : [2100, 5700];
    assert.ok(now - previous >= min && now - previous <= max);
  }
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
  assert.ok(logo.hasAttribute('data-ambient'));
  assert.equal(t.pending.size, 5);
  assert.ok(t.lit().some(Boolean));
  logo.dispatchEvent(new Event('pointerleave'));
  assert.equal(t.pending.size, 4);
  t.reduced.matches = true;
  t.reduced.dispatchEvent(new Event('change'));
  assert.equal(t.pending.size, 0);
  assert.ok(!logo.hasAttribute('data-ambient'));
  assert.ok(!t.lit().some(Boolean));
});

test('Order Online uses a permanent three-second pulse outside the random sign timers', () => {
  const t = setup(0, { logoCount: 1, orderButton: true });
  assert.ok(t.observers.has(t.logos[0]));
  assert.ok(!t.observers.has(t.order));
  const css = fs.readFileSync(require.resolve('../green-actions.css'), 'utf8');
  const orderStyle = css.slice(css.indexOf('.header a.order-link {'), css.indexOf('@keyframes order-pulse'));
  assert.doesNotMatch(orderStyle, /data-lit|data-ambient/);
  assert.match(orderStyle, /prefers-reduced-motion: no-preference/);
  assert.match(orderStyle, /animation: order-pulse 3s ease-in-out infinite/);
  assert.match(orderStyle, /animation: order-letters 3s ease-in-out infinite/);
  assert.match(orderStyle, /0%, 5%, 95%, 100% \{ color: var\(--order-peak\); text-shadow: var\(--order-glow\)/);
  assert.match(orderStyle, /45%, 55% \{ color: #ef852f/);
});

test('the CSS cycle remains available until the first visibility report, including without an observer', () => {
  for (const observer of [false, true]) {
    const t = setup(0, {logoCount: 1, observer});
    const [logo] = t.logos;
    assert.equal(t.pending.size, 0);
    assert.ok(!logo.hasAttribute('data-neon-managed'));
    assert.ok(!t.overlay.hasAttribute('data-neon-managed'));
    if (!observer) continue;
    t.view(1);
    t.inView(logo, 1);
    t.step();
    for (const el of [logo, t.overlay]) assert.ok(el.hasAttribute('data-neon-managed'));
    t.window.dispatchEvent(new Event('pagehide'));
    assert.equal(t.pending.size, 0);
    for (const el of [logo, t.overlay]) {
      assert.ok(el.hasAttribute('data-neon-managed'), 'hidden pages should not start the CSS cycle');
      assert.ok(!el.hasAttribute('data-ambient'));
    }
    t.window.dispatchEvent(new Event('pageshow'));
    assert.equal(t.pending.size, 4);
  }
});

test('webviews with legacy motion preference listeners still pause and resume without touch', () => {
  const t = setup(0, {logoCount: 1, legacyMedia: true});
  const [logo] = t.logos;
  t.inView(logo, 1);
  t.step();
  assert.ok(logo.hasAttribute('data-lit'));
  t.reduced.matches = true;
  t.reduced.dispatchEvent(new Event('change'));
  assert.equal(t.pending.size, 0);
  assert.ok(!logo.hasAttribute('data-lit'));
  t.reduced.matches = false;
  t.reduced.dispatchEvent(new Event('change'));
  t.step();
  assert.ok(logo.hasAttribute('data-lit'));
});
