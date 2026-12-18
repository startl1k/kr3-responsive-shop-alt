'use strict';

// Mobile navigation keeps native button semantics and supports Escape.
const menuToggle = document.querySelector('.menu-toggle');
const navigation = document.getElementById('site-nav');
function closeMenu(restoreFocus = false) {
  navigation?.classList.remove('is-open');
  menuToggle?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) menuToggle?.focus();
}
menuToggle?.addEventListener('click', () => {
  const open = menuToggle.getAttribute('aria-expanded') !== 'true';
  menuToggle.setAttribute('aria-expanded', String(open));
  navigation.classList.toggle('is-open', open);
});
navigation?.addEventListener('click', event => {
  if (event.target.closest('a')) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle?.getAttribute('aria-expanded') === 'true') closeMenu(true);
});
window.matchMedia('(min-width: 901px)').addEventListener('change', () => closeMenu());

const filterToggle = document.querySelector('.mobile-filter-toggle');
filterToggle?.addEventListener('click', () => {
  const open = filterToggle.getAttribute('aria-expanded') !== 'true';
  filterToggle.setAttribute('aria-expanded', String(open));
  document.getElementById('filters-panel').classList.toggle('is-open', open);
});

// Catalog content remains available in the initial HTML without JavaScript.
const filters = document.getElementById('filters-form');
const grid = document.getElementById('catalog-grid');
const sorting = document.getElementById('sort');
const cards = grid ? Array.from(grid.querySelectorAll('.product-card')) : [];
function applyFilters() {
  if (!filters || !filters.checkValidity()) return;
  const category = filters.elements.category.value;
  const query = filters.elements.search.value.trim().toLocaleLowerCase('ru');
  const maxPrice = filters.elements.price.value === '' ? Infinity : Number(filters.elements.price.value);
  let count = 0;
  cards.forEach(card => {
    const matches = (category === 'all' || card.dataset.category === category)
      && Number(card.dataset.price) <= maxPrice
      && card.dataset.name.includes(query);
    card.hidden = !matches;
    if (matches) count += 1;
  });
  document.getElementById('filter-count').textContent = 'Найдено товаров: ' + count;
  document.getElementById('empty-state').hidden = count !== 0;
}
filters?.addEventListener('submit', event => { event.preventDefault(); applyFilters(); });
filters?.addEventListener('input', applyFilters);
filters?.addEventListener('change', applyFilters);
filters?.addEventListener('reset', () => {
  sorting.value = 'default';
  cards.forEach(card => grid.append(card));
  // Native reset restores values after the event handler returns.
  setTimeout(applyFilters, 0);
});
document.getElementById('empty-reset')?.addEventListener('click', () => filters.reset());
sorting?.addEventListener('change', () => {
  const ordered = [...cards];
  if (sorting.value === 'price-asc') ordered.sort((a, b) => Number(a.dataset.price) - Number(b.dataset.price));
  if (sorting.value === 'price-desc') ordered.sort((a, b) => Number(b.dataset.price) - Number(a.dataset.price));
  if (sorting.value === 'name') ordered.sort((a, b) => a.dataset.name.localeCompare(b.dataset.name, 'ru'));
  ordered.forEach(card => grid.append(card));
});

const products = window.KEYFORM_PRODUCTS || [];
const params = new URLSearchParams(window.location.search);
const rubles = price => new Intl.NumberFormat('ru-RU').format(price) + ' ₽';
const detailName = document.getElementById('detail-name');
if (detailName) {
  const requestedId = params.get('id');
  const product = products.find(item => item.id === requestedId) || (!requestedId ? products[0] : null);
  if (product) {
    detailName.textContent = product.name;
    document.getElementById('product-crumb').textContent = product.name;
    document.getElementById('detail-category').textContent = product.category;
    document.getElementById('detail-description').textContent = product.description;
    document.getElementById('detail-price').textContent = rubles(product.price);
    document.getElementById('detail-spec').textContent = product.spec;
    const image = document.getElementById('detail-image');
    image.src = 'images/' + product.image;
    image.alt = product.name;
    document.getElementById('detail-order').href = 'order.html?product=' + encodeURIComponent(product.id);
    document.title = product.name + ' — KEYFORM';
  } else {
    detailName.textContent = 'Товар не найден';
    document.getElementById('product-crumb').textContent = 'Товар не найден';
    document.getElementById('detail-description').textContent = 'Этой позиции нет в каталоге. Вернитесь к списку и выберите подходящие комплектующие.';
    document.getElementById('detail-price').hidden = true;
    document.querySelector('.spec-list').hidden = true;
    document.querySelector('.detail-art').hidden = true;
    const link = document.getElementById('detail-order');
    link.href = 'catalog.html';
    link.textContent = 'Вернуться в каталог ↗';
    document.title = 'Товар не найден — KEYFORM';
  }
}

const requestForm = document.getElementById('request-form');
function prefillRequest() {
  if (!requestForm) return;
  const service = params.get('service');
  if (['build', 'tune', 'care', 'parts'].includes(service)) requestForm.elements.service.value = service;
  const product = products.find(item => item.id === params.get('product'));
  if (product) {
    requestForm.elements.service.value = 'parts';
    document.getElementById('selected-product-field').hidden = false;
    document.getElementById('selected-product').value = product.name + ' — ' + rubles(product.price);
  }
}
prefillRequest();
requestForm?.addEventListener('submit', event => {
  event.preventDefault();
  ['name', 'message'].forEach(name => {
    const field = requestForm.elements[name];
    field.value = field.value.trim();
    field.setCustomValidity(field.value.length < field.minLength ? 'Пожалуйста, добавьте больше информации.' : '');
  });
  if (!requestForm.reportValidity()) return;
  requestForm.hidden = true;
  requestForm.reset();
  prefillRequest();
  const success = document.getElementById('form-success');
  success.hidden = false;
  success.focus();
});
requestForm?.addEventListener('input', event => event.target.setCustomValidity?.(''));
document.getElementById('new-request')?.addEventListener('click', () => {
  document.getElementById('form-success').hidden = true;
  requestForm.hidden = false;
  requestForm.elements.name.focus();
});
