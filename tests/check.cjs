// Run: node tests/check.cjs (Node.js 18+; no dependencies).
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const pages = fs.readdirSync(root).filter(name => name.endsWith('.html'));
const titles = new Set();
for (const name of pages) {
  const html = fs.readFileSync(path.join(root, name), 'utf8');
  assert.match(html, /<html lang="ru">/, `${name}: language`);
  assert.match(html, /name="viewport"/, `${name}: viewport`);
  assert.match(html, /name="description" content="[^"]+"/, `${name}: description`);
  const title = html.match(/<title>(.*?)<\/title>/)?.[1];
  assert.ok(title && !titles.has(title), `${name}: unique title`);
  titles.add(title);
  assert.equal((html.match(/<h1\b/g) || []).length, 1, `${name}: one h1`);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, `${name}: duplicate IDs`);
  for (const [, target] of html.matchAll(/\bfor="([^"]+)"/g)) {
    assert.ok(ids.includes(target), `${name}: label target ${target}`);
  }
  for (const [, url] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    if (/^(?:https?:|mailto:|tel:|data:)/.test(url)) continue;
    const [pathname, fragment] = url.split('#');
    const file = pathname.split('?')[0];
    const target = path.resolve(root, file || name);
    assert.ok(fs.existsSync(target), `${name}: missing resource ${url}`);
    if (fragment) {
      const content = fs.readFileSync(target, 'utf8');
      assert.ok(content.includes(`id="${fragment}"`), `${name}: missing anchor ${url}`);
    }
  }
  console.log(`PASS ${name}: metadata, IDs, labels, links, resources`);
}
for (const name of fs.readdirSync(path.join(root, 'js')).filter(name => name.endsWith('.js'))) {
  new vm.Script(fs.readFileSync(path.join(root, 'js', name), 'utf8'), { filename: name });
  console.log(`PASS js/${name}: syntax`);
}
assert.ok(pages.length >= 5);
console.log(`PASS ${pages.length} pages checked`);
