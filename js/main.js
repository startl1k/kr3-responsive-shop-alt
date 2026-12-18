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
    if (event.target.name === 'name') event.target.setCustomValidity('');
    if (event.target.hasAttribute('aria-invalid')) event.target.setAttribute('aria-invalid', String(!event.target.checkValidity()));
  });
  form.addEventListener('reset', () => {
    form.elements.name.setCustomValidity('');
    form.querySelectorAll('[aria-invalid]').forEach(control => control.removeAttribute('aria-invalid'));
  });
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

// Keep sticky offsets correct when the navigation wraps or text is zoomed.
const header = document.querySelector('.site-header');
if (header) {
  const updateHeaderHeight = () => document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
  updateHeaderHeight();
  new ResizeObserver(updateHeaderHeight).observe(header);
}

// Format digits without inserting sample personal data into the submitted fields.
function formatPhone(value) {
  let digits = value.replace(/\D/g, '');
  if (!digits) return '';
  if (digits[0] === '8') digits = '7' + digits.slice(1);
  if (digits[0] !== '7') digits = '7' + digits;
  digits = digits.slice(0, 11);
  const number = digits.slice(1);
  let formatted = '+7';
  if (number.length) formatted += ' (' + number.slice(0, 3);
  if (number.length >= 3) formatted += ') ';
  if (number.length > 3) formatted += number.slice(3, 6);
  if (number.length > 6) formatted += '-' + number.slice(6, 8);
  if (number.length > 8) formatted += '-' + number.slice(8, 10);
  return formatted;
}
document.querySelectorAll('input[type="tel"]').forEach(input => {
  // When Backspace reaches formatting, delete a digit, not an auto-restored bracket.
  input.addEventListener('beforeinput', event => {
    if (!['deleteContentBackward', 'deleteContentForward'].includes(event.inputType)) return;
    const start = input.selectionStart;
    if (start !== input.selectionEnd) return;
    const backwards = event.inputType === 'deleteContentBackward';
    let index = backwards ? start - 1 : start;
    while (index >= 0 && index < input.value.length && /\D/.test(input.value[index])) index += backwards ? -1 : 1;
    if (index >= 0 && index < input.value.length) input.setSelectionRange(index, index + 1);
  });
  input.addEventListener('input', () => {
    const raw = input.value;
    const cursor = input.selectionStart ?? raw.length;
    let digitCount = (raw.slice(0, cursor).match(/\d/g) || []).length;
    const digits = raw.replace(/\D/g, '');
    if (digits && !/^[78]/.test(digits)) digitCount += 1;
    input.value = formatPhone(raw);
    let position = 0;
    let seen = 0;
    while (position < input.value.length && seen < digitCount) {
      if (/\d/.test(input.value[position])) seen += 1;
      position += 1;
    }
    // Skip automatically inserted punctuation to keep typing natural.
    while (position < input.value.length && /\D/.test(input.value[position])) position += 1;
    input.setSelectionRange(position, position);
    if (input.hasAttribute('aria-invalid')) input.setAttribute('aria-invalid', String(!input.checkValidity()));
  });
});

// Do not let whitespace-only names satisfy the native minlength rule.
document.querySelectorAll('.order-form').forEach(form => {
  form.addEventListener('submit', () => {
    const field = form.elements.name;
    field.value = field.value.trim();
    field.setCustomValidity(field.value.length < 2 ? 'Введите имя: не менее двух символов.' : '');
  }, { capture: true });
});

// One product template, with catalog data shared by detail and request pages.
const catalogProducts = window.SHOP_PRODUCTS || [];
const productId = new URLSearchParams(window.location.search).get('id');
const productName = document.getElementById('product-name');
if (productName) {
  const product = catalogProducts.find(item => item.id === (productId || 'lamp'));
  const crumb = document.getElementById('product-crumb');
  if (!product) {
    productName.textContent = 'Товар не найден';
    crumb.textContent = 'Товар не найден';
    document.title = 'Товар не найден — Рабочее место';
    document.querySelector('meta[name="description"]').content = 'Этого товара нет в каталоге магазина Рабочее место.';
    ['.product-detail', '#product-specifications', '#reviews', '.product-faq'].forEach(selector => {
      document.querySelector(selector).hidden = true;
    });
    const message = document.createElement('p');
    message.textContent = 'Этой позиции нет в каталоге. ';
    const link = document.createElement('a');
    link.href = 'catalog.html';
    link.textContent = 'Вернуться к товарам';
    message.append(link);
    productName.after(message);
  } else {
    productName.textContent = product.name;
    crumb.textContent = product.name;
    document.title = product.name + ' — Рабочее место';
    document.querySelector('meta[name="description"]').content = product.description;
    document.getElementById('detail-title').textContent = product.heading;
    document.getElementById('product-description').textContent = product.description;
    document.querySelector('.product-detail__price').textContent = new Intl.NumberFormat('ru-RU').format(product.price) + ' ₽';
    const image = document.querySelector('.product-detail__image');
    image.src = product.image;
    image.alt = product.name;
    document.querySelector('.product-detail .product-card__button').dataset.product = product.name;
    const requestUrl = 'order.html?product=' + encodeURIComponent(product.id);
    document.getElementById('product-request').href = requestUrl;
    document.getElementById('product-question').href = requestUrl;
    const rows = product.specs.map(([label, value]) => {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = label;
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(heading, cell);
      return row;
    });
    document.querySelector('.spec-table tbody').replaceChildren(...rows);
    if (product.id !== 'lamp') {
      document.getElementById('product-availability').textContent = 'Демонстрационный товар · Комплектацию уточняйте в заявке';
      document.getElementById('reviews-title').textContent = 'Отзывы о товаре';
      const reviews = document.querySelector('#reviews .reviews-grid');
      const message = document.createElement('p');
      message.textContent = 'Отзывов об этом товаре пока нет.';
      reviews.replaceChildren(message);
      document.querySelector('#reviews .order-form__note').textContent = 'Отзывы о других товарах не используются для этой карточки.';
      const faq = document.querySelector('.product-faq');
      faq.querySelectorAll('details').forEach(item => item.remove());
      const questions = [
        ['Где посмотреть характеристики?', 'Основные сведения приведены в таблице выше. Дополнительные параметры и совместимость можно уточнить через форму заявки.'],
        ['Как оформить заявку на этот товар?', 'Нажмите «Заказать в один клик» или «Перейти к заявке». Название выбранного товара подставится автоматически.'],
        ['Выполняется ли реальная доставка?', 'Нет. Это учебный магазин: товары, цены и оформление заявки показаны для демонстрации. Данные не отправляются на сервер.']
      ];
      questions.forEach(([question, answer]) => {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = question;
        const paragraph = document.createElement('p');
        paragraph.textContent = answer;
        details.append(summary, paragraph);
        faq.insertBefore(details, document.getElementById('product-question').parentElement);
      });
    }
  }
}
const requestProduct = document.getElementById('page-order-product');
if (requestProduct) {
  const selectedId = new URLSearchParams(window.location.search).get('product');
  const selected = catalogProducts.find(item => item.id === selectedId);
  if (selected) {
    requestProduct.defaultValue = selected.name;
    requestProduct.value = selected.name;
  }
}
