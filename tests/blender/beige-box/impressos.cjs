// Rasteriza impressos.html e devolve um PNG por item (o empacotamento fica em atlas.py).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const work = process.env.BEIGE_WORK, out = path.join(work, 'itens');
fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((q, s) => {
    const f = q.url === '/' ? path.join(__dirname, 'impressos.html') : path.join(work, decodeURIComponent(q.url));
    fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': f.endsWith('html') ? 'text/html' : f.endsWith('json') ? 'application/json' : f.endsWith('ttf') ? 'font/ttf' : 'image/png' }); s.end(d); });
}).listen(0, async () => {
    const b = await chromium.launch();
    const p = await b.newPage({ viewport: { width: 2300, height: 1500 } });
    await p.goto('http://localhost:' + srv.address().port + '/');
    await p.waitForFunction(() => document.body.dataset.ok);
    await p.evaluate(() => Promise.all([document.fonts.load('700 40px Caveat'), document.fonts.load('700 40px "Archivo Narrow"')]));
    for (const e of await p.$$('[data-n]')) {
        const [k, n] = await e.evaluate(x => [x.dataset.k, x.dataset.n]);
        await e.screenshot({ path: path.join(out, `${k}_${n}.png`), omitBackground: true });
    }
    await b.close();
    srv.close();
});
