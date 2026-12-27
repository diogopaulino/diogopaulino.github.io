// Verificação do conteúdo estático servido pelo GitHub Pages.
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';

const base = 'https://diogopaulino.com.br';
const file = path => new URL('../' + path, import.meta.url);
const read = path => readFile(file(path), 'utf8');
const [gallery, readme, sitemap, home] = await Promise.all(['labs/index.html', 'README.md', 'sitemap.xml', 'index.html'].map(read));
const paths = [];
for (const name of await readdir(file('labs/'))) {
    if (await stat(file('labs/' + name + '/index.html')).catch(() => false)) paths.push('/labs/' + name + '/');
}
const cards = [...gallery.matchAll(/<a href="(\/labs\/[a-z0-9-]+\/)" class="project-card"[\s\S]*?<h3>(.*?)<\/h3>/g)];
assert.deepEqual(cards.map(match => match[1]).sort(), paths.sort());
const graph = JSON.parse(gallery.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
const list = graph.find(entry => entry['@type'] === 'ItemList');
assert.equal(list.numberOfItems, paths.length);
assert.equal(list.itemListElement.length, cards.length);
assert.ok(readme.includes('**' + paths.length + ' experimentos**'), 'contagem no texto do README');
assert.ok(readme.includes('Labs-' + paths.length + '_experimentos'), 'contagem no badge do README');
assert.ok(home.includes('Explorar ' + paths.length + ' labs'), 'contagem na home');
// As seções do README seguem a ordem das seções da galeria.
const sections = (text, heading, link) => text.split(heading).slice(1).map(part => [...part.matchAll(link)].map(match => match[1]).sort());
assert.deepEqual(
    sections(readme, '\n### ', /\]\(https:\/\/diogopaulino\.com\.br\/labs\/([a-z0-9-]+)\/\)\*\*/g),
    sections(gallery, '<h2 class="shelf-title"', /<a href="\/labs\/([a-z0-9-]+)\/" class="project-card"/g),
    'seções do README diferentes da galeria'
);
const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]).sort();
assert.deepEqual(urls, ['/', '/labs/', ...paths].map(path => base + path).sort());
for (const [index, [card, path, title]] of cards.entries()) {
    const slug = path.split('/')[2];
    assert.ok(readme.includes('](' + base + path + ')'), slug + ' no README');
    assert.ok(card.includes('./previews/' + slug + '.webp'), slug);
    assert.ok(gallery.includes('class="lab-mark" src="./marks/' + slug + '.svg"'), slug + ' sem emblema no card');
    const preview = await readFile(file('labs/previews/' + slug + '.webp'));
    assert.equal(preview.toString('ascii', 8, 12), 'WEBP', slug);
    assert.deepEqual(list.itemListElement[index], { '@type': 'ListItem', url: base + path, name: title, position: index + 1 });
}

const errors = [];
for (const path of ['/', '/labs/', ...paths]) {
    const html = await read(path.slice(1) + 'index.html');
    const meta = Object.fromEntries([...html.matchAll(/<meta (?:property|name)="([^"]+)"\s+content="([^"]+)"/g)].map(m => m.slice(1)));
    const title = html.match(/<title>(.+?)<\/title>/)?.[1];
    const check = (pass, label) => { if (!pass) errors.push(path + ' ' + label); };
    check(html.includes('rel="canonical" href="' + base + path + '"'), 'canonical');
    check(meta['og:url'] === base + path, 'og:url');
    check(meta.author === 'Diogo Paulino' && title?.includes('Diogo Paulino'), 'autoria');
    check(meta.viewport?.includes('viewport-fit=cover'), 'viewport');
    if (paths.includes(path)) {
        const slug = path.split('/')[2];
        const image = '/labs/previews/full/' + slug + '.jpg';
        const mark = '/labs/marks/' + slug + '.svg';
        check(html.includes('href="' + mark + '"') && (await stat(file(mark.slice(1)))).size, 'emblema');
        check(meta['og:image'] === base + image && (await stat(file(image.slice(1)))).size, 'imagem social');
        check(meta['og:image:width'] === '1280' && meta['og:image:height'] === '800', 'dimensões');
        check(meta['og:image:alt'] && meta['og:image:alt'] === meta['twitter:image:alt'], 'texto alternativo');
        const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
        check(data['@graph'].some(item => item.image === base + image), 'imagem no JSON-LD');
    }
    for (const name of ['title', 'description', 'image']) {
        const value = meta['og:' + name];
        check(value && value === meta['twitter:' + name], name);
        if (path === '/labs/' && name !== 'image') check(value?.includes(String(paths.length)), 'contagem');
    }
}
assert.deepEqual(errors, []);
console.log('Catálogo, metadados e previews conferidos em ' + cards.length + ' labs.');
// O Safari 17 entra em laço infinito ao animar cor translúcida misturada em
// oklab. Com transparent, srgb dá o mesmo resultado.
for (const path of await readdir(file('labs/'), { recursive: true })) {
    if (!path.endsWith('.css')) continue;
    const css = await read('labs/' + path);
    assert.ok(!/color-mix\(in oklab,(?:[^()]|\([^()]*\))*(?:transparent|var\(--panel)/.test(css), path);
}
