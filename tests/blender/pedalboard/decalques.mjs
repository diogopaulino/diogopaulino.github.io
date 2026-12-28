// Desenha a serigrafia de cada pedal (12 px/mm) e grava o JSON que a cena lê.
//   node decalques.mjs <pasta de saída>      com a raiz do site em http://localhost:8000
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { SKINS } from '../../../labs/pedalboard/ui/skins.js';
import { PEDALS } from '../../../labs/pedalboard/dsp/catalog.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const line = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
let s = 1; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
const wave = (y, a, k, w, ph = 0) => `M${line(60, i => `${i ? 'L' : ''}${(i / 59 * w).toFixed(1)} ${(y + a * Math.sin(i / 59 * k * 6.283 + ph)).toFixed(2)}`)}`;

const ART = {
    portao: ({ w }) => line(9, i => `<rect x="${7 + i * 7}" y="50" width="2.2" height="36" rx="1" fill="#0c0e11" opacity=".55"/>`) + `<rect x="0" y="74" width="${w}" height="2.4" fill="#0c0e11" opacity=".55"/>`,
    aperto: ({ w }) => line(13, i => { const y = 44 + i * 4.6, m = 67 + (y - 67) * .28; return `<path d="M0 ${y}C${w * .3} ${y} ${w * .3} ${m} ${w / 2} ${m}S${w * .7} ${y} ${w} ${y}" fill="none" stroke="#fff" stroke-width=".7" opacity=".28"/>`; }),
    regua: ({ w }) => `<rect x="6" y="6" width="${w - 12}" height="68" rx="3" fill="#17191d"/>` + line(7, i => `<path d="M10 ${19 + i * 7.33}H${w - 10}" stroke="#fff" stroke-width=".25" opacity="${i === 3 ? .7 : .22}"/>`),
    boca: ({ w }) => `<g transform="translate(0 11.5) scale(1 .86)"><path d="M6 68C18 47 28 52 36 56C44 52 54 47 66 68C56 88 16 88 6 68Z" fill="#a3161c"/><path d="M12 68C24 62 48 62 60 68C50 80 22 80 12 68Z" fill="#2a0a08"/><path d="M18 65.6C30 62.6 42 62.6 54 65.6L52 69H20Z" fill="#fff6e2"/></g>`,
    porao: ({ w }) => line(8, i => `<path d="M${i * 9} ${52 + i * 5}H${w}V122H${i * 9}Z" fill="#1b0f09" opacity=".2"/>`),
    empurrao: () => line(4, i => `<path d="M14 ${84 - i * 9}L36 ${68 - i * 9}L58 ${84 - i * 9}" fill="none" stroke="#c9382f" stroke-width="3.4" opacity="${.12 + i * .1}"/>`),
    jade: ({ w }) => `<path d="M0 122V96L16 82L30 90L46 74L60 84L72 76V122Z" fill="#0c4a31" opacity=".6"/><path d="M0 122V108L20 96L38 104L56 92L72 100V122Z" fill="#083523" opacity=".7"/>`,
    ouro: () => line(36, i => `<path d="M36 67L${36 + 70 * Math.cos(i / 36 * 6.283)} ${67 + 70 * Math.sin(i / 36 * 6.283)}" stroke="#3b1d0c" stroke-width=".5" opacity=".3"/>`) + `<circle cx="36" cy="67" r="13" fill="#b98a35"/><circle cx="36" cy="67" r="13" fill="none" stroke="#3b1d0c" stroke-width=".7" opacity=".5"/>`,
    tangerina: () => `<circle cx="36" cy="88" r="44" fill="#f98a2e" opacity=".55"/><circle cx="36" cy="88" r="39" fill="#ffb25a" opacity=".5"/>` + line(10, i => `<path d="M36 88L${36 + 38 * Math.cos(i / 10 * 6.283)} ${88 + 38 * Math.sin(i / 10 * 6.283)}" stroke="#e4601b" stroke-width="1.6" opacity=".6"/>`),
    ratazana: () => `<path d="M-2 98C16 98 18 84 34 84S52 100 74 92" fill="none" stroke="#f2f0ea" stroke-width="1.6"/><path d="M-2 104C20 108 24 92 36 94S58 108 74 100" fill="none" stroke="#f2f0ea" stroke-width=".5" opacity=".5"/>`,
    poeira: ({ w, h }) => line(620, () => { const a = rnd() * 6.283, r = 10 + 60 * Math.sqrt(rnd()); return `<circle cx="${36 + r * Math.cos(a)}" cy="${67 + r * Math.sin(a)}" r="${.2 + rnd() * .55}" fill="#fff" opacity="${.15 + rnd() * .5}"/>`; }),
    muralha: ({ w }) => line(14, r => line(6, c => `<rect x="${c * 15 - (r & 1 ? 7.5 : 0) + .5}" y="${52 + r * 5.2}" width="14" height="4.3" rx=".4" fill="#17181a" opacity="${.1 + rnd() * .14}"/>`)),
    serrote: () => line(9, i => `<path d="M${i * 8} 90L${i * 8 + 8} 90L${i * 8 + 1.5} 80Z" fill="#ff7a1a"/>`) + `<rect y="89.6" width="72" height="1.6" fill="#ff7a1a"/>`,
    trovao: () => `<path d="M46 40L18 78H34L26 108L58 64H41L54 40Z" fill="#f7d23b" opacity=".16"/><path d="M46 40L18 78H34L26 108L58 64H41L54 40Z" fill="none" stroke="#f7d23b" stroke-width=".5" opacity=".6"/>`,
    orbita: () => line(7, i => `<ellipse cx="36" cy="67" rx="${14 + i * 8}" ry="${5 + i * 4.4}" transform="rotate(${-18 + i * 4} 36 67)" fill="none" stroke="#f6e8ff" stroke-width=".45" opacity="${.65 - i * .07}"/><circle cx="${36 + (14 + i * 8) * Math.cos(i * 2.1)}" cy="${67 + (5 + i * 4.4) * Math.sin(i * 2.1)}" r="${1.4 - i * .1}" fill="#ffd36e" opacity=".9"/>`),
    mare: () => line(11, i => `<path d="${wave(54 + i * 6.4, 2.6 + i * .25, 2, 72, i * .8)}L72 124L0 124Z" fill="#7fd3e8" opacity=".075"/><path d="${wave(54 + i * 6.4, 2.6 + i * .25, 2, 72, i * .8)}" fill="none" stroke="#cdeaf2" stroke-width=".4" opacity=".5"/>`),
    coral: () => { const g = (x, y, a, l, d) => d ? `<path d="M${x} ${y}l${(l * Math.cos(a)).toFixed(2)} ${(l * Math.sin(a)).toFixed(2)}" stroke="#fff3ea" stroke-linecap="round" stroke-width="${(d * .42).toFixed(2)}" opacity=".3"/>` + g(x + l * Math.cos(a), y + l * Math.sin(a), a - .35 - rnd() * .3, l * .8, d - 1) + g(x + l * Math.cos(a), y + l * Math.sin(a), a + .35 + rnd() * .3, l * .8, d - 1) : ''; return g(16, 124, -1.5, 15, 7) + g(56, 124, -1.65, 16, 7); },
    jato: () => line(26, i => { const y = 48 + i * 2.6, x = rnd() * 40; return `<rect x="${x}" y="${y}" width="${74 - x}" height="${.3 + rnd() * .8}" fill="#ff9ccb" opacity="${.12 + rnd() * .4}"/>`; }),
    pulso: () => `<path d="M${line(200, i => { const x = i / 199 * 72; return `${i ? 'L' : ''}${x.toFixed(1)} ${(67 + 17 * Math.sin(i / 199 * 150) * Math.pow(Math.sin(i / 199 * 9.42), 2)).toFixed(1)}`; })}" fill="none" stroke="#e6fbf2" stroke-width=".55" opacity=".42"/>`,
    ciranda: () => line(12, i => `<path d="M36 67L${36 + 34 * Math.cos(i / 12 * 6.283)} ${67 + 34 * Math.sin(i / 12 * 6.283)}A34 34 0 0 1 ${36 + 34 * Math.cos((i + .5) / 12 * 6.283)} ${67 + 34 * Math.sin((i + .5) / 12 * 6.283)}Z" fill="#ffe3b3" opacity=".17"/>`) + `<circle cx="36" cy="67" r="34" fill="none" stroke="#ffe3b3" stroke-width=".6" opacity=".5"/>`,
    balde: () => line(7, i => `<circle cx="${-4 + i * 13.5}" cy="${66 + i * 1.5}" r="${15 - i * 1.7}" fill="none" stroke="#fff0f4" stroke-width="1.1" opacity="${.6 - i * .07}"/>`),
    fita: () => [14, 58].map(x => `<circle cx="${x}" cy="67" r="17" fill="#1c2417" opacity=".55"/><circle cx="${x}" cy="67" r="5.4" fill="#f1e8c9" opacity=".75"/>` + line(3, i => `<circle cx="${x + 10.5 * Math.cos(i * 2.094)}" cy="${67 + 10.5 * Math.sin(i * 2.094)}" r="3.4" fill="#f1e8c9" opacity=".25"/>`)).join('') + `<path d="M14 84H58" stroke="#1c2417" stroke-width="1.2" opacity=".8"/>`,
    espelho: () => line(9, i => `<rect x="${32 - i * 4}" y="${54 + i * 1.6}" width="1.6" height="${28 - i * 3.2}" fill="#16313f" opacity="${.55 - i * .055}"/><rect x="${38.4 + i * 4}" y="${54 + i * 1.6}" width="1.6" height="${28 - i * 3.2}" fill="#2c7fa6" opacity="${.5 - i * .05}"/>`),
    mola: () => [56, 67, 78].map((y, r) => `<path d="M${line(260, i => { const t = i / 259; return `${i ? 'L' : ''}${(-2 + 76 * t + 1.7 * Math.cos(t * 200)).toFixed(2)} ${(y + 3.4 * Math.sin(t * 200)).toFixed(2)}`; })}" fill="none" stroke="#3a2414" stroke-width=".5" opacity=".38"/>`).join(''),
    catedral: () => line(3, i => { const x = [36, 14, 58][i], w = i ? 8 : 12, b = 124, t = i ? 72 : 56; return `<path d="M${x - w} ${b}V${t + w}C${x - w} ${t} ${x} ${t - w * .9} ${x} ${t - w * .9}S${x + w} ${t} ${x + w} ${t + w}V${b}Z" fill="#e8c77b" opacity=".08"/><path d="M${x - w} ${b}V${t + w}C${x - w} ${t} ${x} ${t - w * .9} ${x} ${t - w * .9}S${x + w} ${t} ${x + w} ${t + w}V${b}" fill="none" stroke="#e8c77b" stroke-width=".6" opacity=".7"/>`; }),
    aurora: () => `<defs><linearGradient id="au" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dffcf" stop-opacity="0"/><stop offset=".6" stop-color="#5df2b8" stop-opacity=".55"/><stop offset="1" stop-color="#a06bff" stop-opacity=".1"/></linearGradient></defs>` + line(34, i => { const x = i * 2.3 - 3, y = 40 + 9 * Math.sin(i * .34) + 5 * Math.sin(i * .9), h = 34 + 12 * Math.sin(i * .5 + 1); return `<rect x="${x}" y="${y}" width="2.6" height="${h}" fill="url(#au)"/>`; }),
    afinador: () => ''
};
const SIZE = { 'Titan One': 10.5, Audiowide: 9.4, Cinzel: 9.6, Syne: 10, Fraunces: 11.4, Oxanium: 11, Barlow: 12, Outfit: 11.5, 'Space Grotesk': 11.4 };

function decal(id, k) {
    const p = PEDALS[id]; s = 991 + id.length * 77;
    const label = c => {
        const q = p.params.find(x => x.id === c.id);
        if (c.type === 'treadle') return '';
        const light = id === 'regua' ? '#fff' : k.ink, up = c.type === 'slide' ? c.y - c.travel / 2 - 5 : c.y + 12.8;
        let t = `<text x="${c.x}" y="${up}" class="l" fill="${light}">${q.label.toUpperCase()}</text>`;
        if (c.type === 'knob') t += line(11, i => { const a = (-135 + i * 27 - 90) * Math.PI / 180; return `<path d="M${c.x + 8.6 * Math.cos(a)} ${c.y + 8.6 * Math.sin(a)}L${c.x + 9.7 * Math.cos(a)} ${c.y + 9.7 * Math.sin(a)}" stroke="${k.ink}" stroke-width=".42" opacity=".75"/>`; });
        return t;
    };
    let size = SIZE[k.font] || 11; const name = p.name.toUpperCase(), room = (k.wide ? 90 : 62) / (name.length * .7);
    size = Math.min(size, room * 1.6);
    const title = k.name ? `<text class="n" x="${k.name.x}" y="${k.name.y + size * .35}" data-w="${k.wide ? 90 : 60}" font-family="'${k.font}'" font-size="${size}" font-weight="800" text-anchor="middle" fill="${k.ink}" stroke="${k.paint}" stroke-width="1.6" paint-order="stroke" stroke-linejoin="round">${name}</text><text x="${k.name.x}" y="${k.name.y + size * .35 + 4.6}" class="l" fill="${k.ink}" opacity=".85" stroke="${k.paint}" stroke-width=".9" paint-order="stroke">${p.kind.toUpperCase()}</text>` : `<text class="n" data-w="${k.controls.at(-1).y - k.controls.at(-1).h / 2 - 8}" transform="translate(14 ${k.controls.at(-1).y - k.controls.at(-1).h / 2 - 3}) rotate(-90)" font-family="'${k.font}'" font-size="8.5" font-weight="800" fill="${k.ink}">${name}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${k.w} ${k.h}" width="${k.w * 12}" height="${k.h * 12}"><rect width="${k.w}" height="${k.h}" fill="${k.paint}"/>${(ART[id] || (() => ''))(k)}${k.controls.map(label).join('')}${title}</svg>`;
}

const fonts = [...new Set(Object.values(SKINS).map(k => k.font)), 'Barlow'];
const links = fonts.map(f => `<link rel="stylesheet" href="/assets/fonts/${f.toLowerCase().replaceAll(' ', '-')}/font.css">`).join('');
const browser = await chromium.launch(), page = await browser.newPage();
for (const [id, k] of Object.entries(SKINS)) {
    await page.setViewportSize({ width: k.w * 12, height: Math.ceil(k.h * 12) });
    await page.goto('http://localhost:8000/404-decalque', { waitUntil: 'commit' });
    await page.setContent(`${links}<style>*{margin:0}svg{display:block}.l{font:700 2.75px 'Barlow';letter-spacing:.12px;text-anchor:middle}</style>${fonts.map(f => `<i style="font-family:'${f}';position:absolute;opacity:0">a</i>`).join('')}${decal(id, k)}`);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => { const n = document.querySelector('.n'); if (n) { const w = n.getBBox().width, f = Math.min(1, n.dataset.w / w); n.setAttribute('font-size', n.getAttribute('font-size') * f); } });
    await page.screenshot({ path: `${out}/${id}.png` });
}
await browser.close();
fs.writeFileSync(`${out}/skins.json`, JSON.stringify(Object.fromEntries(Object.entries(SKINS).map(([id, k]) => [id, { ...k, led: k.lamp }]))));
