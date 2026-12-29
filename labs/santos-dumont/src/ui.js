/** ui — instrumentos de latão, avisos, legendas, álbum e pontos do hangar. */
import { CURIOSIDADES, FALAS } from './historia.js';

export const $ = (id) => document.getElementById(id);

const P = (r, a) => { const t = (a - 90) * Math.PI / 180; return [100 + Math.cos(t) * r, 100 + Math.sin(t) * r].map((v) => v.toFixed(1)).join(' '); };

/** Mostrador: marcas de `de` a `ate` graus, com rótulos. */
function mostrador({ id, grande, rotulos, de = -135, ate = 135, marcas = 27, nome, faixa, agulha = 'M97 112 98.6 34 100 26 101.4 34 103 112Z' }) {
    let g = '';
    for (let i = 0; i <= marcas; i++) { const a = de + (ate - de) * i / marcas, f = i % Math.max(1, Math.round(marcas / Math.max(1, rotulos.length - 1))) === 0; g += `<path d="M${P(f ? 70 : 74, a)}L${P(80, a)}" stroke="#2a1e10" stroke-width="${f ? 2.4 : 1.1}"/>`; }
    rotulos.forEach((r, i) => { const [x, y] = P(57, de + (ate - de) * i / Math.max(1, rotulos.length - 1)).split(' '); g += `<text x="${x}" y="${+y + 6}" font-size="16" font-weight="600">${r}</text>`; });
    return `<div class="relogio${grande ? ' grande' : ''}" id="${id}"><svg viewBox="0 0 200 200" role="img" aria-label="${nome}">
        <defs><linearGradient id="lt${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe6ae"/><stop offset=".35" stop-color="#b98a3c"/><stop offset=".6" stop-color="#7a531c"/><stop offset="1" stop-color="#e9c67a"/></linearGradient>
        <radialGradient id="fd${id}" cx=".42" cy=".36" r=".75"><stop offset="0" stop-color="#fdf6e3"/><stop offset=".75" stop-color="#eddfbd"/><stop offset="1" stop-color="#c9b17c"/></radialGradient></defs>
        ${grande ? `<path d="M88 4h24v12H88z" fill="url(#lt${id})"/>` : ''}
        <circle cx="100" cy="100" r="96" fill="url(#lt${id})"/><circle cx="100" cy="100" r="86" fill="#3b2810"/><circle cx="100" cy="100" r="84" fill="url(#fd${id})"/>
        ${faixa ?? ''}${g}<text class="valor" x="100" y="${grande ? 172 : 174}" font-size="${grande ? 21 : 22}" font-weight="700"></text><text x="100" y="72" font-size="13" opacity=".8">${nome}</text>
        <g class="ag"><path d="${agulha}" fill="#1f150a"/><circle cx="100" cy="100" r="6.5" fill="url(#lt${id})"/></g>
        <path d="M40 58A72 72 0 0 1 128 32 96 96 0 0 0 40 58Z" fill="#fff" opacity=".28"/></svg></div>`;
}
const setor = (r, a, b, cor) => `<path d="M${P(r, a)}A${r} ${r} 0 0 1 ${P(r, b)}" stroke="${cor}" stroke-width="7" fill="none"/>`;

export function criaPainel(modo) {
    const el = $('painel');
    if (modo === 'bagatelle') el.innerHTML = mostrador({ id: 'dVel', nome: 'km/h', rotulos: ['0', '20', '40', '60'], marcas: 12, faixa: setor(77, 23, 45, '#7da35a') })
        + mostrador({ id: 'dMetros', grande: true, nome: 'metros', rotulos: ['0', '60', '120', '180', '240'], marcas: 24, faixa: setor(77, 112, 135, '#7da35a') })
        + mostrador({ id: 'dAlt', nome: 'altura', rotulos: ['0', '3', '6', '9'], marcas: 9, faixa: setor(77, 90, 135, '#b3262a') });
    else el.innerHTML = mostrador({ id: 'dAlt', nome: 'altura', rotulos: ['0', '100', '200', '300', '400'], marcas: 20 })
        + mostrador({ id: 'dTempo', grande: true, nome: modo === 'livre' ? 'cartões' : 'minutos', rotulos: modo === 'livre' ? ['0', '3', '6', '9', '12'] : ['0', '10', '20', '30'], ...(modo === 'livre' ? { marcas: 12 } : { de: -135, ate: 135, marcas: 30, faixa: setor(77, 90, 135, '#b3262a') }) })
        + mostrador({ id: 'dVar', nome: 'sobe e desce', rotulos: ['−3', '0', '+3'], de: -110, ate: 110, marcas: 12 });
    return Object.fromEntries([...el.children].map((d) => [d.id, { ag: d.querySelector('.ag'), v: d.querySelector('.valor'), u: '' }]));
}
/** Aponta x (0 a 1) no mostrador e escreve o valor. */
export function aponta(d, x, texto, de = -135, ate = 135) {
    if (!d) return;
    d.ag.style.transform = `rotate(${(de + (ate - de) * Math.max(-0.03, Math.min(1.03, x))).toFixed(1)}deg)`;
    if (texto !== d.u) d.v.textContent = d.u = texto;
}

let tAviso = 0;
export function aviso(texto, seg = 2.6) {
    const e = $('aviso');
    e.textContent = texto; e.dataset.on = 'true';
    clearTimeout(tAviso); tAviso = setTimeout(() => { e.dataset.on = 'false'; }, seg * 1000);
}
let tLeg = 0;
export function legenda(id, seg) {
    const e = $('legenda'), f = FALAS[id];
    e.textContent = f.quem === 'santos' ? `“${f.texto}”` : f.texto;
    e.dataset.quem = f.quem; e.dataset.on = 'true';
    clearTimeout(tLeg); tLeg = setTimeout(() => { e.dataset.on = 'false'; }, seg * 1000 + 500);
}
export function apagaLegenda() { $('legenda').dataset.on = 'false'; $('aviso').dataset.on = 'false'; }
export function objetivo(t, x = '') { if ($('objetivoTitulo').textContent !== t) $('objetivoTitulo').textContent = t; if ($('objetivoTexto').textContent !== x) $('objetivoTexto').textContent = x; }

let tCart = 0;
export function cartao(c, lugar, seg = 16) {
    $('cartaoLugar').textContent = lugar; $('cartaoTitulo').textContent = c.titulo; $('cartaoTexto').textContent = c.texto; $('cartaoFonte').textContent = `Fonte: ${c.fonte}`;
    $('cartao').hidden = true; void $('cartao').offsetWidth; $('cartao').hidden = false;
    clearTimeout(tCart); if (seg) tCart = setTimeout(() => { $('cartao').hidden = true; }, seg * 1000);
}

export function montaAlbum() {
    const a = $('album');
    if (a.childElementCount) return;
    for (const c of CURIOSIDADES) {
        const el = document.createElement('article');
        el.className = 'pagina' + (c.mito ? ' mito' : '');
        const x = (t, cls, txt) => { const n = document.createElement(t); if (cls) n.className = cls; n.textContent = txt; return n; };
        const corpo = [x('p', '', c.texto), x('small', '', `Fonte: ${c.fonte}`)];
        el.append(x('p', 'data', c.mito ? 'Mito ou fato?' : String(c.ano)), x('h3', '', c.titulo));
        if (c.mito) { const b = x('button', '', 'Ver a resposta'); b.type = 'button'; b.onclick = () => b.replaceWith(...corpo); el.append(b); } else el.append(...corpo);
        a.append(el);
    }
}

/** Marcador preso a um ponto do mundo; some atrás da câmera e vira seta na borda. */
export function marcador(camera, v, w, h, texto, dist) {
    const p = v.clone().project(camera), fora = p.z > 1 || Math.abs(p.x) > 0.92 || p.y > 0.97 || p.y < -0.5;
    $('alvo').hidden = fora; $('seta').hidden = !fora;
    if (!fora) {
        const x = (p.x + 1) / 2 * w, y = Math.max(h * 0.2, 124, (1 - p.y) / 2 * h); // 124: abaixo do objetivo, também deitado
        $('alvo').style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        if ($('alvoNome').textContent !== texto) $('alvoNome').textContent = texto;
        const d = dist > 950 ? `${(dist / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(dist / 10) * 10} m`;
        if ($('alvoDist').textContent !== d) $('alvoDist').textContent = d;
    } else {
        const k = p.z > 1 ? -1 : 1, a = Math.atan2(p.y * k * h, p.x * k * w), rx = w / 2 - 40, ry = h * 0.27;
        const m = Math.min(rx / Math.abs(Math.cos(a) || 1e-6), ry / Math.abs(Math.sin(a) || 1e-6));
        $('seta').style.transform = `translate(${(w / 2 + Math.cos(a) * m - 22).toFixed(1)}px, ${(h * 0.45 - Math.sin(a) * m - 22).toFixed(1)}px) rotate(${(90 - a * 57.2958).toFixed(1)}deg)`;
    }
}
