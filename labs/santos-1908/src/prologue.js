/**
 * prologue — por que um navio japonês: seis cartões sobre um mapa que se move (story.js).
 *
 * Mapa: Natural Earth 1:110m (domínio público), projeção equirretangular, 5 unidades por grau.
 * O quadro vai de um recorte a outro em 1,6 s; a rota se desenha em 7 s.
 */
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';
import { PLACES, PROLOGUE, ROUTE } from './story.js';

const NS = 'http://www.w3.org/2000/svg';
const K = 5;
const MOVE = 1.6;
const DRAW = 7;
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (name, attrs, parent) => {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent?.append(e);
    return e;
};
/** Curva Catmull-Rom em Bézier cúbica. */
const curve = (pts) => {
    const p = pts.map(([a, b]) => [a * K, -b * K]);
    let d = `M${p[0]}`;
    for (let i = 0; i < p.length - 1; i++) {
        const [a, b, c, e] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
        d += `C${b[0] + (c[0] - a[0]) / 6} ${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6} ${c[1] - (e[1] - b[1]) / 6} ${c}`;
    }
    return d;
};

/** onEnd() ao terminar ou pular. */
export function createPrologue(root, onEnd) {
    const $ = (s) => root.querySelector(s);
    const map = $('.pro-map');
    const svg = el('svg', { 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid slice' }, map);
    el('image', { href: 'mapa.svg', x: -900, y: -420, width: 1800, height: 700 }, svg);
    const italy = el('path', { class: 'pro-cut', d: curve([[8.9, 44.2], [4, 40], [-5.6, 36], [-18, 26], [-28, 6], [-34, -9], [-38.5, -20], [-46.2, -24.2]]) }, svg);
    const wake = el('path', { class: 'pro-route', d: curve(ROUTE) }, svg);
    const length = wake.getTotalLength();
    wake.style.strokeDasharray = length;
    const boat = el('circle', { class: 'pro-boat' }, svg);
    const pins = el('g', {}, svg);
    const dots = $('.pro-dots');
    PROLOGUE.forEach(() => dots.append(document.createElement('i')));

    let at = -1;
    let clock = 0;
    let last = 0;
    let raf = 0;
    let from = null;
    let view = null;

    const target = () => {
        const [x0, x1, y0, y1] = PROLOGUE[at].box;
        const a = map.clientWidth / Math.max(1, map.clientHeight);
        // margem para os nomes dos lugares não encostarem na borda
        const pad = Math.max((x1 - x0) * 0.09, 3);
        let w = (x1 - x0 + pad * 2) * K;
        let h = (y1 - y0 + pad) * K;
        if (w / h < a) w = h * a;
        else h = w / a;
        return [((x0 + x1) / 2) * K - w / 2, (-(y0 + y1) / 2) * K - h / 2, w, h];
    };
    const place = () => {
        const u = view[2] / Math.max(1, map.clientWidth);
        svg.setAttribute('viewBox', view.join(' '));
        svg.style.setProperty('--u', u);
        for (const g of pins.children) g.setAttribute('transform', `translate(${g.dataset.x} ${g.dataset.y}) scale(${u})`);
    };
    const show = (i) => {
        at = clamp(i, 0, PROLOGUE.length - 1);
        clock = 0;
        const c = PROLOGUE[at];
        from = view;
        root.dataset.card = at;
        $('.pro-when').textContent = c.when;
        $('.pro-title').textContent = c.title;
        $('.pro-text').textContent = c.text;
        $('.pro-ship').hidden = !c.ship;
        const body = $('.pro-body');
        body.style.animation = 'none';
        void body.offsetWidth;
        body.style.animation = '';
        $('.pro-back').disabled = at === 0;
        $('.pro-next span').textContent = at === PROLOGUE.length - 1 ? 'Ver o filme' : 'Próximo';
        italy.toggleAttribute('data-on', Boolean(c.cut));
        pins.replaceChildren();
        const right = c.box[0] + (c.box[1] - c.box[0]) * 0.62;
        for (const [key, name, mark = ''] of c.pins) {
            const [lon, lat] = PLACES[key];
            const g = el('g', { class: `pro-pin ${mark}`, 'data-x': lon * K, 'data-y': -lat * K }, pins);
            if (mark === 'no') el('path', { d: 'M-5-5 5 5M-5 5 5-5' }, g);
            else el('circle', { r: 5 }, g);
            const flip = lon > right;
            el('text', { x: flip ? -11 : 11, y: 5, 'text-anchor': flip ? 'end' : 'start' }, g).textContent = name;
        }
        if (!view || STILL) {
            from = null;
            view = target();
        }
        [...dots.children].forEach((d, k) => { d.dataset.on = k < at ? 'past' : k === at ? 'now' : ''; });
    };
    const close = () => {
        cancelAnimationFrame(raf);
        raf = 0;
        root.hidden = true;
    };
    const finish = () => {
        if (!raf) return;
        close();
        onEnd();
    };
    const next = () => (at >= PROLOGUE.length - 1 ? finish() : show(at + 1));
    const frame = (now) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.1, (now - (last || now)) / 1000);
        last = now;
        if (document.hidden) return;
        clock += dt;
        const c = PROLOGUE[at];
        const to = target();
        if (from && clock < MOVE) {
            // zoom em escala logarítmica, para a velocidade parecer constante
            const k = smoothstep(0, 1, clock / MOVE);
            const w = from[2] * (to[2] / from[2]) ** k;
            const s = Math.abs(to[2] - from[2]) > 1 ? (w - from[2]) / (to[2] - from[2]) : k;
            const h = w * (to[3] / to[2]);
            const x = lerp(from[0] + from[2] / 2, to[0] + to[2] / 2, s);
            const y = lerp(from[1] + from[3] / 2, to[1] + to[3] / 2, s);
            view = [x - w / 2, y - h / 2, w, h];
        } else view = to;
        place();
        const sail = c.arrived ? 1 : !c.route ? 0 : STILL ? 1 : smoothstep(0, 1, (clock - 1.2) / DRAW);
        wake.style.strokeDashoffset = length * (1 - sail);
        boat.style.opacity = sail > 0 && sail < 1 ? 1 : 0;
        if (sail > 0) {
            const p = wake.getPointAtLength(length * sail);
            boat.setAttribute('cx', p.x);
            boat.setAttribute('cy', p.y);
        }
        dots.children[at].style.setProperty('--p', clamp(clock / c.time, 0, 1));
        if (clock >= c.time) next();
    };
    $('.pro-next').addEventListener('click', next);
    $('.pro-back').addEventListener('click', () => show(at - 1));
    $('.pro-skip').addEventListener('click', finish);
    window.addEventListener('keydown', (e) => {
        if (!raf || document.querySelector('dialog[open]')) return;
        if (e.code === 'ArrowRight') next();
        else if (e.code === 'ArrowLeft') show(at - 1);
        else if (e.code === 'Escape') finish();
        else return;
        e.preventDefault();
    });
    return {
        close,
        open() {
            root.hidden = false;
            view = from = null;
            last = 0;
            show(0);
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(frame);
            $('.pro-next').focus({ preventScroll: true });
        }
    };
}
