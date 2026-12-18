"""Browser regression checks. Run with Python + playwright installed."""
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

for name in PAGES:
    text = (ROOT / name).read_text(encoding='utf-8')
    doc = Document(text)
    assert len(doc.ids) == len(set(doc.ids)), name + ': duplicate IDs'
    assert len(re.findall(r'<h1\b', text)) == 1, name + ': one h1'
    assert '<html lang="ru">' in text
    for label in doc.labels: assert label in doc.ids, (name, label)
    for link in doc.links:
        url = urlsplit(link)
        if url.scheme: continue
        target = ROOT / unquote(url.path or name)
        assert target.exists(), (name, link)
        if url.fragment: assert f'id="{url.fragment}"' in target.read_text(encoding='utf-8'), (name, link)
print(f'PASS static resources, links, labels and landmarks: {len(PAGES)} pages')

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
            assert page.locator('h1').is_visible(), (width,name,'heading')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width,name,'horizontal overflow', page.evaluate('Array.from(document.querySelectorAll("body *")).filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>[e.tagName,e.className,e.getBoundingClientRect().right])'))
            page.locator('img').evaluate_all('(imgs) => imgs.forEach(i => i.loading = "eager")')
            page.wait_for_function('Array.from(document.images).every(i => i.complete && i.naturalWidth > 0)')
            if width in [1440,390] and name in ['index.html','catalog.html']:
                page.screenshot(path=str(OUT/f'{name[:-5]}-{width}.png'), full_page=True)
        print(f'PASS all pages at {width}px: headings, images, no horizontal overflow')
    page.set_viewport_size({'width':1440,'height':900})
    page.goto(BASE+'catalog.html')
    assert page.locator('#catalog-grid .product-card:visible').count() == 12
    assert page.evaluate('document.documentElement.scrollHeight >= innerHeight * 3'), 'catalog must span three screens'
    page.evaluate('scrollTo(0,800)')
    assert abs(page.locator('.site-header').bounding_box()['y']) < 1
    assert 85 < page.locator('.filters').bounding_box()['y'] < 150
    page.locator('input[value="switches"]').check()
    assert page.locator('#catalog-grid .product-card:visible').count() == 2
    page.locator('#price').fill('2000')
    assert page.locator('#catalog-grid .product-card:visible').count() == 1
    page.locator('#search').fill('несуществующий')
    assert page.locator('#empty-state').is_visible()
    page.locator('#empty-reset').click()
    page.wait_for_function('document.querySelectorAll("#catalog-grid .product-card:not([hidden])").length === 12')
    page.locator('#sort').select_option('price-asc')
    prices=page.locator('#catalog-grid .product-card').evaluate_all('(cards) => cards.map(c => +c.dataset.price)')
    assert prices == sorted(prices)
    page.locator('#sort').select_option('price-desc')
    prices=page.locator('#catalog-grid .product-card').evaluate_all('(cards) => cards.map(c => +c.dataset.price)')
    assert prices == sorted(prices,reverse=True)
    print('PASS catalog: 12 products, three screens, sticky header/filter, category, price, search, empty state, reset, sort')
    for id in ['kit65','kit75','linear','silent','caps','stabs','foam','lube','puller','opener','brush','mat']:
        page.goto(BASE+'product.html?id='+id)
        assert page.locator('#detail-order').get_attribute('href') == 'order.html?product='+id
        page.locator('#detail-order').click()
        assert page.locator('#selected-product').input_value()
        assert page.locator('#request-service').input_value() == 'parts'
    page.goto(BASE+'product.html?id=missing')
    assert page.locator('h1').inner_text() == 'Товар не найден'
    print('PASS all 12 product pages, order prefill and unknown product')
    page.goto(BASE+'order.html?service=tune')
    assert page.locator('#request-service').input_value() == 'tune'
    page.locator('button[type="submit"]').click()
    assert page.locator('#request-form').is_visible()
    page.locator('#customer-name').fill('Тест')
    page.locator('#customer-email').fill('demo@example.org')
    page.locator('#customer-message').fill('Хочу тихую клавиатуру для работы дома.')
    page.locator('[name="demo-consent"]').check()
    page.locator('button[type="submit"]').click()
    assert page.locator('#form-success').is_visible()
    assert page.locator('#form-success').evaluate('(e) => e === document.activeElement')
    page.locator('#new-request').click()
    assert page.locator('#request-form').is_visible()
    assert page.locator('#customer-name').input_value() == ''
    print('PASS form: required fields, service prefill, demo confirmation, focus, reset')
    page.set_viewport_size({'width':390,'height':844})
    page.goto(BASE+'index.html')
    assert not page.locator('#site-nav').is_visible()
    page.locator('.menu-toggle').click()
    assert page.locator('#site-nav').is_visible()
    page.keyboard.press('Escape')
    assert not page.locator('#site-nav').is_visible()
    page.goto(BASE+'catalog.html')
    page.locator('.mobile-filter-toggle').click()
    assert page.locator('#filters-panel').is_visible()
    page.locator('input[value="bases"]').check()
    assert page.locator('#catalog-grid .product-card:visible').count() == 2
    page.goto(BASE+'faq.html')
    page.locator('summary').first.click()
    assert page.locator('details').first.get_attribute('open') is not None
    assert not errors, errors
    print('PASS mobile menu, Escape, mobile filters, FAQ, no browser errors')
    browser.close()
print('ALL CHECKS PASSED')
