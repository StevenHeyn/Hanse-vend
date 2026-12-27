// Local build: node scripts/check-seo.mjs
// Production smoke test: node scripts/check-seo.mjs --live
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const origin = 'https://hanse-vend.de';
const live = process.argv.includes('--live');
const read = path => readFile('dist' + path, 'utf8');

async function request(url, expected = 200) {
  const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  assert.equal(res.status, expected, url + ' returned ' + res.status + ', expected ' + expected);
  assert.doesNotMatch(res.headers.get('x-robots-tag') ?? '', /\b(noindex|none)\b/i, url);
  return res;
}

async function body(path) {
  return live ? (await request(origin + path)).text() : read(path);
}

async function redirect(from, to) {
  const res = await request(from, 308);
  const location = res.headers.get('location');
  assert.ok(location && new URL(location, from).href === to, from + ' redirected to ' + location);
  await res.body?.cancel();
}

const xml = await body('/sitemap.xml');
if (live) assert.equal(xml.trim(), (await readFile('public/sitemap.xml', 'utf8')).trim(), 'Wrong live sitemap');
const urls = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m => m[1]);
assert.ok(urls.length && urls.length === new Set(urls).size, 'Empty or duplicate sitemap');
assert.equal(urls.length, xml.match(/<url>/g)?.length);
assert.ok((await body('/robots.txt')).includes('Sitemap: ' + origin + '/sitemap.xml'));

for (const url of urls) {
  const { pathname } = new URL(url);
  assert.equal(url, origin + pathname);
  const html = await body(!live && pathname.endsWith('/') ? pathname + 'index.html' : pathname);
  const tags = html.match(/<link\b[^>]*\brel=["']canonical["'][^>]*>/gi) ?? [];
  assert.deepEqual(tags.map(t => t.match(/\bhref=["']([^"']+)["']/i)?.[1]), [url], 'Canonical: ' + url);
  for (const meta of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (/\bname=["'](?:robots|googlebot)["']/i.test(meta)) assert.doesNotMatch(meta, /\b(?:noindex|none)\b/i, url);
    assert.doesNotMatch(meta, /http-equiv=["']refresh["']/i, url);
  }
  if (live) {
    await redirect('https://www.hanse-vend.de' + pathname, url);
    if (pathname.endsWith('/')) {
      await redirect(url + 'index.html', url);
      if (pathname !== '/') await redirect(url.slice(0, -1), url);
    } else if (pathname.endsWith('.html')) {
      await redirect(url.slice(0, -5), url);
    }
  }
  console.log('OK', url);
}
if (live) {
  await redirect(origin + '/shop?utm_source=seo-check', origin + '/shop/?utm_source=seo-check');
  const catalog = await (await request(origin + '/api/shop?action=catalog')).json();
  assert.ok(Array.isArray(catalog.products), 'Shop catalog missing');
}
