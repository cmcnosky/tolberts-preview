(async () => {
'use strict';
const earlySearch = $('#dish-search'), earlyCategory = $('#category-select'), earlyForm = $('.menu-search-form');
const initialParams = new URLSearchParams(location.search);
const pendingChoice = {
  query: initialParams.get('q') || earlySearch.value || '',
  category: initialParams.get('category') || earlyCategory.value || 'All dishes',
  mode: initialParams.get('q') ? 'search' : initialParams.get('category') ? 'category' : 'all',
  queryTouched: false,
  categoryTouched: false,
  ready: false
};
earlySearch.value = pendingChoice.query;
function reflectEarlyCategory(nextCategory) {
  if ([...earlyCategory.options].some(option => option.value === nextCategory)) earlyCategory.value = nextCategory;
  $$('.menu-sidebar [data-category]').forEach(link => {
    if (link.dataset.category === nextCategory) link.setAttribute('aria-current','true');
    else link.removeAttribute('aria-current');
  });
}
reflectEarlyCategory(pendingChoice.mode === 'search' ? 'All dishes' : pendingChoice.category);
earlySearch.addEventListener('input', () => {
  if (pendingChoice.ready) return;
  pendingChoice.query = earlySearch.value;
  pendingChoice.queryTouched = true;
  pendingChoice.mode = pendingChoice.query.trim() ? 'search' : 'all';
  if (pendingChoice.mode === 'search') reflectEarlyCategory('All dishes');
});
earlyCategory.addEventListener('change', () => {
  if (pendingChoice.ready) return;
  earlySearch.value = '';
  pendingChoice.query = '';
  pendingChoice.queryTouched = true;
  pendingChoice.category = earlyCategory.value;
  pendingChoice.categoryTouched = true;
  pendingChoice.mode = pendingChoice.category === 'All dishes' ? 'all' : 'category';
  reflectEarlyCategory(pendingChoice.category);
});
earlyForm.addEventListener('submit', event => {
  if (pendingChoice.ready) return;
  event.preventDefault();
  pendingChoice.query = earlySearch.value;
  pendingChoice.queryTouched = true;
  pendingChoice.mode = pendingChoice.query.trim() ? 'search' : 'all';
  if (pendingChoice.mode === 'search') reflectEarlyCategory('All dishes');
});
document.addEventListener('click', event => {
  if (pendingChoice.ready) return;
  const link = event.target.closest?.('.menu-sidebar [data-category]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  earlySearch.value = '';
  pendingChoice.query = '';
  pendingChoice.queryTouched = true;
  pendingChoice.category = link.dataset.category;
  pendingChoice.categoryTouched = true;
  pendingChoice.mode = pendingChoice.category === 'All dishes' ? 'all' : 'category';
  reflectEarlyCategory(pendingChoice.category);
});
const orderOptions = $('#order-options');
const mobileOrdering = window.matchMedia?.('(max-width: 760px)');
if (orderOptions?.matches?.('details') && mobileOrdering) {
  const orderSummary = orderOptions.querySelector('summary');
  const syncOrderingDisclosure = () => {
    if (mobileOrdering.matches) {
      orderOptions.open = location.hash === '#order-options';
      orderSummary?.setAttribute('tabindex','0');
    } else {
      orderOptions.open = true;
      orderSummary?.setAttribute('tabindex','-1');
    }
  };
  syncOrderingDisclosure();
  mobileOrdering.addEventListener?.('change', syncOrderingDisclosure);
  window.addEventListener('hashchange', () => {
    if (location.hash === '#order-options') {
      orderOptions.open = true;
      orderOptions.focus({preventScroll:true});
    }
  });
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    const target = new URL(link.href, location.href);
    if (target.origin === location.origin && target.pathname === location.pathname && target.search === location.search && target.hash === '#order-options') {
      orderOptions.open = true;
    }
  });
  orderSummary?.addEventListener('click', event => {
    if (!mobileOrdering.matches) event.preventDefault();
  });
}
await (window.OwnerPreview?.ready || Promise.resolve());
const printMenu = $('#print-menu');
if (printMenu) {
  printMenu.addEventListener('click', () => window.print());
  printMenu.hidden = false;
}
const search = $('#dish-search'), categorySelect = $('#category-select');
const dishes = $$('.menu-item'), groups = $$('.menu-group');
const categories = new Set(['All dishes', ...dishes.map(dish => dish.dataset.category)]);
const normalize = MenuSearch.normalize;
const dishNames = new Map(dishes.map(dish => [dish, normalize($('h3',dish).textContent)]));
const searchable = new Map(dishes.map(dish => [dish, MenuSearch.textFor({
  name:$('h3',dish).textContent,
  description:$('p',dish)?.textContent || '',
  price:$('.item-price',dish).textContent,
  category:dish.dataset.category
})]));
let category = 'All dishes';
function readLocation() {
  const params = new URLSearchParams(location.search);
  search.value = params.get('q') || '';
  category = search.value ? 'All dishes' : categories.has(params.get('category')) ? params.get('category') : 'All dishes';
  renderMenu(Boolean(search.value && params.has('category')));
  revealRequestedDish();
}
function updateLocation(push = false) {
  const url = new URL(location.href);
  const query = search.value.trim();
  query ? url.searchParams.set('q',query) : url.searchParams.delete('q');
  query || category === 'All dishes' ? url.searchParams.delete('category') : url.searchParams.set('category',category);
  if (url.href !== location.href) history[push ? 'pushState' : 'replaceState']({}, '', url);
}
function renderMenu(update = true, push = false) {
  const query = normalize(search.value), terms = query.split(/\s+/).filter(Boolean); let count = 0;
  dishes.forEach(dish => {dish.classList.remove('is-requested-dish'); const match = (category === 'All dishes' || dish.dataset.category === category) && terms.every(term => searchable.get(dish).includes(term)); dish.hidden = !match; if (match) count++;});
  $('#dietary-guidance').hidden = !/gluten|allerg|vegetarian|vegan|dairy|nut.?free/.test(query);
  groups.forEach(group => group.hidden = $$('.menu-item',group).every(dish => dish.hidden));
  $('#menu-count').textContent = `${count} ${count === 1 ? 'entry' : 'entries'}${category === 'All dishes' ? '' : ' · ' + category}`;
  $('#empty-menu').hidden = count > 0;
  $('#clear-menu').hidden = !query && category === 'All dishes';
  categorySelect.value = category;
  $$('[data-category]', $('.menu-sidebar')).forEach(link => {if (link.dataset.category === category) link.setAttribute('aria-current','true'); else link.removeAttribute('aria-current');});
  if (update) updateLocation(push);
}
function revealRequestedDish() {
  if (location.hash === '#order-options') return;
  const query = normalize(search.value);
  if (!query) return;
  const visible = dishes.filter(dish => !dish.hidden);
  const exactTitleMatches = visible.filter(dish => dishNames.get(dish) === query);
  const target = exactTitleMatches.length === 1 ? exactTitleMatches[0] : visible.length === 1 ? visible[0] : null;
  if (!target) return;
  target.classList.add('is-requested-dish');
  target.scrollIntoView({block:'center',behavior:'auto'});
}
function searchAllDishes(push = false) {
  if (search.value.trim()) category = 'All dishes';
  renderMenu(true,push);
}
function selectCategory(nextCategory) {
  search.value = '';
  category = nextCategory;
  renderMenu(true,true);
  $('#menu-count').scrollIntoView({block:'center',behavior:'auto'});
}
search.addEventListener('input', () => searchAllDishes());
$('.menu-search-form').addEventListener('submit', event => {event.preventDefault(); searchAllDishes(true); $('#menu-count').scrollIntoView({block:'center',behavior:'auto'});});
categorySelect.addEventListener('change', () => selectCategory(categorySelect.value));
$$('.menu-sidebar [data-category]').forEach(link => link.addEventListener('click', event => {if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); selectCategory(link.dataset.category);}));
function resetMenu() {search.value = ''; category = 'All dishes'; renderMenu(true,true); search.focus();}
$('#clear-menu').addEventListener('click',resetMenu); $('#reset-menu').addEventListener('click',resetMenu);
window.addEventListener('popstate',readLocation);
const interactedBeforeReady = pendingChoice.queryTouched || pendingChoice.categoryTouched;
search.value = pendingChoice.queryTouched ? pendingChoice.query : (initialParams.get('q') || '');
const initialCategory = pendingChoice.categoryTouched ? pendingChoice.category : initialParams.get('category');
if (pendingChoice.mode === 'category') search.value = '';
category = pendingChoice.mode === 'search' ? 'All dishes' : categories.has(initialCategory) ? initialCategory : 'All dishes';
pendingChoice.ready = true;
renderMenu(interactedBeforeReady || Boolean(search.value && initialParams.has('category')));
if (!interactedBeforeReady && initialParams.get('q')) revealRequestedDish();
})();
