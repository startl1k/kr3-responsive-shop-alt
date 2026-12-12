'use strict';
const orderDialog = document.getElementById('order-dialog');
const selectedProductInput = document.getElementById('selected-product');
const successMessage = document.getElementById('success-message');
document.querySelectorAll('.product-card__button').forEach(button => {
  button.addEventListener('click', () => {
    selectedProductInput.value = button.dataset.product;
    successMessage.hidden = true;
    orderDialog.showModal();
  });
});
document.getElementById('close-order-dialog')?.addEventListener('click', () => orderDialog.close());
document.querySelectorAll('.order-form').forEach(form => {
  form.addEventListener('submit', event => {
    event.preventDefault();
    const controls = Array.from(form.elements).filter(control => control.willValidate);
    controls.forEach(control => control.toggleAttribute('data-checked', true));
    controls.forEach(control => control.setAttribute('aria-invalid', String(!control.checkValidity())));
    if (!form.checkValidity()) { form.reportValidity(); return; }
    form.reset();
    controls.forEach(control => control.removeAttribute('aria-invalid'));
    if (orderDialog.open) orderDialog.close();
    successMessage.hidden = false;
    successMessage.scrollIntoView({ block: 'nearest' });
  });
  form.addEventListener('input', event => {
    if (event.target.hasAttribute('aria-invalid')) event.target.setAttribute('aria-invalid', String(!event.target.checkValidity()));
  });
  form.addEventListener('reset', () => form.querySelectorAll('[aria-invalid]').forEach(control => control.removeAttribute('aria-invalid')));
});
const filtersForm = document.getElementById('filters-form');
function applyFilters(reset = false) {
  const category = reset ? 'all' : filtersForm.elements.category.value;
  const max = reset || filtersForm.elements.price.value === '' ? Infinity : Number(filtersForm.elements.price.value);
  let count = 0;
  document.querySelectorAll('.catalog-products .product-card').forEach(card => {
    card.hidden = !((category === 'all' || card.dataset.category === category) && Number(card.dataset.price) <= max);
    if (!card.hidden) count += 1;
  });
  document.getElementById('filter-count').textContent = 'Найдено товаров: ' + count;
}
filtersForm?.addEventListener('submit', event => { event.preventDefault(); applyFilters(); });
filtersForm?.addEventListener('reset', () => applyFilters(true));
