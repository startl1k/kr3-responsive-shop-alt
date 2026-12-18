"""Browser regression: serve site on port 4173, run with Python + Playwright + Chrome."""
from pathlib import Path
from urllib.parse import urlsplit, unquote
from html.parser import HTMLParser
import re
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = 'http://127.0.0.1:4173/'
OUT = ROOT / 'tests' / 'screenshots'
OUT.mkdir(exist_ok=True)
PAGES = sorted(p.name for p in ROOT.glob('*.html'))

class Document(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.ids, self.labels, self.links = [], [], []
        self.feed(text)
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs: self.ids.append(attrs['id'])
        if 'for' in attrs: self.labels.append(attrs['for'])
        for key in ['href', 'src']:
            if key in attrs: self.links.append(attrs[key])

titles = set()
for name in PAGES:
    text = (ROOT / name).read_text(encoding='utf-8')
    doc = Document(text)
    assert len(doc.ids) == len(set(doc.ids)), (name, 'duplicate IDs')
    assert len(re.findall(r'<h1\b', text)) == 1, (name, 'one h1')
    assert '<html lang="ru">' in text
    title = re.search(r'<title>(.*?)</title>', text)[1]
    assert title not in titles
    titles.add(title)
    for label in doc.labels: assert label in doc.ids, (name, label)
    for link in doc.links:
        url = urlsplit(link)
        if url.scheme: continue
        target = ROOT / unquote(url.path or name)
        assert target.exists(), (name, link)
        if url.fragment: assert f'id="{url.fragment}"' in target.read_text(encoding='utf-8'), (name, link)
print(f'PASS metadata, IDs, labels, links and resources: {len(PAGES)} pages', flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome')
    page = browser.new_page(viewport={'width':1440,'height':900}, device_scale_factor=1)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append(f'HTTP {r.status}: {r.url}') if r.status >= 400 else None)
    for width in [1440, 1024, 768, 390, 360, 320]:
        page.set_viewport_size({'width':width,'height':900})
        for name in PAGES:
            page.goto(BASE+name)
            assert page.locator('h1').is_visible(), (width,name)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width,name,'overflow')
            page.locator('img').evaluate_all('(imgs) => imgs.forEach(i => i.loading = "eager")')
            page.wait_for_function('Array.from(document.images).every(i => i.complete && i.naturalWidth > 0)')
            page.evaluate('document.documentElement.style.scrollBehavior = "auto"; scrollTo(0, 600)')
            assert abs(page.locator('.site-header').bounding_box()['y']) <= 1, (width,name,'sticky header')
            if width in [1440,390] and name in ['index.html','catalog.html','popular.html','product.html','order.html','about.html']:
                page.evaluate('scrollTo(0, 0)')
                page.screenshot(path=str(OUT/f'{name[:-5]}-{width}.png'), full_page=True)
        print(f'PASS all pages at {width}px: images, sticky header, no overflow', flush=True)

    page.set_viewport_size({'width':1440,'height':900})
    page.goto(BASE+'catalog.html')
    assert page.locator('.catalog-products .product-card').count() == 12
    page.select_option('#filter-category','light')
    page.locator('#filters-form button[type=submit]').click()
    assert page.locator('.catalog-products .product-card:visible').count() == 4
    page.fill('#filter-price','2000')
    page.locator('#filters-form button[type=submit]').click()
    assert page.locator('.catalog-products .product-card:visible').count() == 2
    page.fill('#filter-price','1')
    page.locator('#filters-form button[type=submit]').click()
    assert page.locator('.catalog-products .product-card:visible').count() == 0
    page.locator('#filters-form button[type=reset]').click()
    assert page.locator('.catalog-products .product-card:visible').count() == 12
    page.evaluate('document.documentElement.style.scrollBehavior = "auto"; scrollTo(0, 1100)')
    assert page.locator('.catalog-filters').bounding_box()['y'] >= page.locator('.site-header').bounding_box()['height']
    page.locator('.catalog-products .product-card__button').last.click()
    assert page.locator('#order-dialog').evaluate('(el) => el.open')
    assert page.locator('#selected-product').input_value() == 'Планер на неделю'
    page.keyboard.press('Escape')
    assert not page.locator('#order-dialog').evaluate('(el) => el.open')
    print('PASS catalog: 12 products, filtering, reset, sticky filter, ordering, Escape', flush=True)

    page.goto(BASE+'product.html')
    assert page.locator('#reviews .review-card').count() == 2
    assert page.locator('.product-faq details').count() == 4
    page.locator('.product-faq summary').first.click()
    assert page.locator('.product-faq details').first.get_attribute('open') is not None
    page.goto(BASE+'about.html')
    assert page.locator('.site-nav a[aria-current=page]').inner_text() == 'О нас'
    print('PASS product reviews, expandable answers and about page', flush=True)

    page.goto(BASE+'index.html')
    assert page.locator('#popular').count() == 0
    page.locator('.hero .button').click()
    assert page.url.endswith('/popular.html')
    assert page.locator('.site-nav [aria-current=page]').inner_text() == 'Популярное'
    for collection, expected in [('popular.html',3), ('catalog.html',12)]:
        page.goto(BASE+collection)
        cards = page.locator('.product-card')
        assert cards.count() == expected
        records = cards.evaluate_all('''(cards) => cards.map(card => ({
          name: card.querySelector('.product-card__title').textContent,
          price: card.dataset.price,
          image: card.querySelector('img').getAttribute('src'),
          url: card.querySelector('.product-card__link').getAttribute('href')
        }))''')
        assert len({item['url'] for item in records}) == expected
        for record in records:
            page.goto(BASE+collection)
            page.locator(f'.product-card__link[href="{record["url"]}"]').click()
            assert page.locator('h1').inner_text() == record['name']
            assert record['name'] in page.title()
            assert page.locator('.product-detail__image').get_attribute('src') == record['image']
            assert re.sub(r'\D','',page.locator('.product-detail__price').inner_text()) == record['price']
            assert page.locator('.spec-table tbody tr').count() >= 4
            if 'id=lamp' not in record['url']:
                assert page.locator('#reviews .review-card').count() == 0
            page.locator('.product-detail .product-card__button').click()
            assert page.locator('#selected-product').input_value() == record['name']
            page.keyboard.press('Escape')
            page.locator('#product-request').click()
            assert page.locator('#page-order-product').input_value() == record['name']
            page.locator('#page-order-form button[type=reset]').click()
            assert page.locator('#page-order-product').input_value() == record['name']
    page.goto(BASE+'product.html?id=missing')
    assert page.locator('h1').inner_text() == 'Товар не найден'
    assert not page.locator('.product-detail').is_visible()
    assert not page.locator('#reviews').is_visible()
    print('PASS popular collection, all 15 detail links, 12 products, modal/request selection and unknown ID', flush=True)

    for modal in [False, True]:
        page.goto(BASE+('product.html' if modal else 'order.html'))
        if modal: page.locator('.product-card__button').first.click()
        form = page.locator('#order-form' if modal else '#page-order-form')
        phone = form.locator('[name=phone]')
        for field in ['name','email','comment']: assert form.locator(f'[name={field}]').get_attribute('placeholder')
        form.locator('button[type=submit]').click()
        assert form.locator('[aria-invalid=true]').count() == 5
        for raw in ['9991234567','89991234567','+7 (999) 123-45-67']:
            phone.fill(raw)
            assert phone.input_value() == '+7 (999) 123-45-67', (modal,raw,phone.input_value())
        phone.fill('')
        phone.press_sequentially('9991234567')
        assert phone.input_value() == '+7 (999) 123-45-67'
        phone.press('Backspace')
        assert phone.input_value() == '+7 (999) 123-45-6'
        phone.fill('999')
        phone.press('End')
        phone.press('Backspace')
        assert phone.input_value() == '+7 (99'
        phone.fill('123')
        assert not phone.evaluate('(el) => el.checkValidity()')
        phone.fill('89991234567')
        form.locator('[name=name]').fill('Алексей')
        form.locator('[name=email]').fill('reader@example.com')
        form.locator('[name=topic]').select_option('order')
        form.locator('[name=agreement]').check()
        form.locator('button[type=submit]').click()
        assert page.locator('#success-message').is_visible()
        if modal: assert not page.locator('#order-dialog').evaluate('(el) => el.open')
    assert not errors, errors
    browser.close()
    print('PASS standalone and modal forms: examples, phone typing/paste/deletion, validation, success', flush=True)
    print('ALL CHECKS PASSED', flush=True)
