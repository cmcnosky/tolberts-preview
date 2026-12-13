const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'menu.js'), 'utf8');
const menuMarkup = fs.readFileSync(path.join(__dirname, '..', 'menu.html'), 'utf8');

test('ordering disclosure follows the site mobile breakpoint and handles repeat deep-link clicks', () => {
  assert.match(source, /matchMedia\?\.\('\(max-width: 760px\)'\)/);
  assert.match(source, /target\.search === location\.search && target\.hash === '#order-options'/);
  assert.match(source, /orderOptions\.open = true/);
});

test('all branded ordering services remain visible without JavaScript', () => {
  const disclosure = menuMarkup.match(/<details\b[^>]*\bid="order-options"[^>]*\bopen\b[^>]*>([\s\S]*?)<\/details>/);
  assert.ok(disclosure, 'ordering services use an open-by-default details element');
  assert.equal((disclosure[1].match(/<li><a\b/g) || []).length, 6);
  for (const service of ['Order direct', 'DoorDash', 'Uber Eats', 'Favor', 'Postmates', 'Caviar']) {
    assert.match(disclosure[1], new RegExp(service));
  }
});

function element(properties = {}) {
  const listeners = new Map();
  const classes = new Set();
  return {
    value: '', textContent: '', hidden: false, dataset: {}, options: [], attributes: {},
    scrollCalls: [],
    ...properties,
    addEventListener(type, listener) { const list = listeners.get(type) || []; list.push(listener); listeners.set(type, list); },
    dispatch(type, init = {}) {
      const event = {target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...init};
      for (const listener of listeners.get(type) || []) listener(event);
      return event;
    },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    removeAttribute(name) { delete this.attributes[name]; },
    classList: {add(value) { classes.add(value); }, remove(value) { classes.delete(value); }, contains(value) { return classes.has(value); }},
    scrollIntoView(options) { this.scrollCalls.push(options); }, focus() {}
  };
}

function menuHarness(url, {relatedMatch = false} = {}) {
  let currentUrl = new URL(url);
  let releaseReady;
  const ready = new Promise(resolve => { releaseReady = resolve; });
  const windowListeners = {};
  const search = element();
  const category = element({value: 'All dishes', options: [{value: 'All dishes'}, {value: 'Chili'}, {value: 'Starters'}]});
  const form = element();
  const menuCount = element();
  const dietary = element();
  const empty = element({hidden: true});
  const clear = element({hidden: true});
  const reset = element();
  const dishes = [
    element({dataset: {category: 'Chili'}, name: 'Bowl of Red', description: 'Family chili', price: '11.99'}),
    element({dataset: {category: 'Starters'}, name: 'Donkey Tails', description: 'Beef franks and cheese', price: '11.99'})
  ];
  if (relatedMatch) dishes.push(element({dataset: {category: 'Starters'}, name: 'Sampler Platter', description: 'Includes Donkey Tails', price: '22.99'}));
  const groups = [element({dishes: [dishes[0]]}), element({dishes: dishes.slice(1)})];
  const sidebar = element();
  const links = ['All dishes', 'Chili', 'Starters'].map(value => element({dataset: {category: value}}));
  const globals = new Map([
    ['#dish-search', search], ['#category-select', category], ['.menu-search-form', form],
    ['#dietary-guidance', dietary], ['#menu-count', menuCount], ['#empty-menu', empty],
    ['#clear-menu', clear], ['#reset-menu', reset], ['.menu-sidebar', sidebar]
  ]);
  const $ = (selector, root) => {
    if (root?.name) {
      if (selector === 'h3') return element({textContent: root.name});
      if (selector === 'p') return element({textContent: root.description});
      if (selector === '.item-price') return element({textContent: root.price});
    }
    return globals.get(selector) || null;
  };
  const $$ = (selector, root) => {
    if (selector === '.menu-item' && root?.dishes) return root.dishes;
    if (selector === '.menu-item') return dishes;
    if (selector === '.menu-group') return groups;
    if (selector === '.menu-sidebar [data-category]' || selector === '[data-category]') return links;
    return [];
  };
  const location = {
    get href() { return currentUrl.href; },
    get search() { return currentUrl.search; },
    get hash() { return currentUrl.hash; }
  };
  const history = {
    pushState(_state, _title, next) { currentUrl = new URL(String(next)); },
    replaceState(_state, _title, next) { currentUrl = new URL(String(next)); }
  };
  const context = {
    window: {OwnerPreview: {ready}, addEventListener(type, listener) { windowListeners[type] = listener; }},
    document: {addEventListener() {}}, location, history, URL, URLSearchParams, Promise, Object, Set, Map,
    MenuSearch: {
      normalize: value => String(value || '').trim().toLowerCase(),
      textFor: item => Object.values(item).join(' ').toLowerCase(),
      formatPrice: value => String(value || '')
    },
    $, $$
  };
  const execution = vm.runInNewContext(source, context, {filename: 'menu.js'});
  return {search, category, form, dishes, menuCount, location, windowListeners, releaseReady, execution, setUrl(next) { currentUrl = new URL(next); }};
}

test('a submitted search made while shared content loads searches the whole menu', async () => {
  const page = menuHarness('https://example.test/menu.html?q=chili');
  assert.equal(page.search.value, 'chili', 'the URL query is available before shared content finishes');
  assert.equal(page.category.value, 'All dishes', 'a URL search visibly ignores a stale category while shared content loads');
  page.category.value = 'Chili';
  page.category.dispatch('change');
  assert.equal(page.search.value, '', 'choosing a category visibly clears the pending search');
  page.search.value = 'Donkey';
  page.search.dispatch('input');
  assert.equal(page.category.value, 'All dishes', 'typing a fresh search visibly resets the pending category');
  assert.equal(page.form.dispatch('submit').defaultPrevented, true, 'the unbound search form cannot navigate during readiness');
  page.releaseReady();
  await page.execution;
  assert.equal(page.search.value, 'Donkey');
  assert.equal(page.category.value, 'All dishes');
  assert.deepEqual(page.dishes.map(dish => dish.hidden), [true, false]);
  assert.equal(page.menuCount.textContent, '1 entry');
  assert.equal(new URL(page.location.href).searchParams.get('q'), 'Donkey');
  assert.equal(new URL(page.location.href).searchParams.get('category'), null);
});

test('URL searches and popstate searches ignore stale category parameters', async () => {
  const page = menuHarness('https://example.test/menu.html?q=Bowl&category=Chili');
  page.releaseReady();
  await page.execution;
  assert.equal(page.search.value, 'Bowl');
  assert.equal(page.category.value, 'All dishes');
  assert.deepEqual(page.dishes.map(dish => dish.hidden), [false, true]);
  assert.equal(new URL(page.location.href).searchParams.get('category'), null);
  page.setUrl('https://example.test/menu.html?q=Donkey&category=Starters');
  page.windowListeners.popstate();
  assert.equal(page.search.value, 'Donkey');
  assert.equal(page.category.value, 'All dishes');
  assert.deepEqual(page.dishes.map(dish => dish.hidden), [true, false]);
  assert.equal(new URL(page.location.href).searchParams.get('category'), null);
});

test('typing a search clears the active category and category navigation clears the search', async () => {
  const page = menuHarness('https://example.test/menu.html?category=Chili');
  page.releaseReady();
  await page.execution;
  assert.equal(page.category.value, 'Chili');
  page.search.value = 'Donkey';
  page.search.dispatch('input');
  assert.equal(page.category.value, 'All dishes');
  assert.deepEqual(page.dishes.map(dish => dish.hidden), [true, false]);
  assert.equal(new URL(page.location.href).searchParams.get('q'), 'Donkey');
  assert.equal(new URL(page.location.href).searchParams.get('category'), null);
  page.category.value = 'Chili';
  page.category.dispatch('change');
  assert.equal(page.search.value, '');
  assert.equal(page.category.value, 'Chili');
  assert.deepEqual(page.dishes.map(dish => dish.hidden), [false, true]);
  assert.equal(new URL(page.location.href).searchParams.get('q'), null);
  assert.equal(new URL(page.location.href).searchParams.get('category'), 'Chili');
});

test('an incoming dish link reveals the exact item even when a related dish also matches', async () => {
  const page = menuHarness('https://example.test/menu.html?q=Donkey%20Tails', {relatedMatch: true});
  page.releaseReady();
  await page.execution;
  assert.deepEqual(page.dishes.map(dish => dish.hidden), [true, false, false], 'the related sampler remains a valid search result');
  assert.equal(page.dishes[1].classList.contains('is-requested-dish'), true);
  assert.equal(page.dishes[1].scrollCalls.length, 1);
  assert.equal(page.dishes[1].scrollCalls[0].block, 'center');
  assert.equal(page.dishes[1].scrollCalls[0].behavior, 'auto');
  assert.equal(page.dishes[0].classList.contains('is-requested-dish'), false);
  assert.equal(page.dishes[2].classList.contains('is-requested-dish'), false, 'the exact dish name wins over a description-only match');
});

test('opening ordering options keeps the anchor in view with an active dish search', async () => {
  const page = menuHarness('https://example.test/menu.html?q=Donkey%20Tails#order-options');
  page.releaseReady();
  await page.execution;
  assert.equal(page.search.value, 'Donkey Tails');
  assert.equal(page.dishes[1].scrollCalls.length, 0);
  page.windowListeners.popstate();
  assert.equal(page.dishes[1].scrollCalls.length, 0);
});

test('the mobile category control carries the guest to the changed results', async () => {
  const page = menuHarness('https://example.test/menu.html');
  page.releaseReady();
  await page.execution;
  page.category.value = 'Starters';
  page.category.dispatch('change');
  assert.equal(page.menuCount.scrollCalls.length, 1);
  assert.equal(page.menuCount.scrollCalls[0].block, 'center');
  assert.equal(page.menuCount.scrollCalls[0].behavior, 'auto');
  assert.equal(new URL(page.location.href).searchParams.get('category'), 'Starters');
});
