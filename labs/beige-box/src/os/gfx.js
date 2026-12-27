/** Primitivas de desenho 2D do Nexus XP: texto, degradês e formas. */

export const W = 1024;
export const H = 768;

export const FONT = 'Tahoma, Verdana, "DejaVu Sans", sans-serif';
export const TITLE = '"Trebuchet MS", Tahoma, Verdana, "DejaVu Sans", sans-serif';
export const MONO = '"Lucida Console", "DejaVu Sans Mono", "Courier New", monospace';
export const SERIF = 'Georgia, "Times New Roman", "DejaVu Serif", serif';
export const COMIC = '"Comic Sans MS", "Chalkboard SE", Verdana, "DejaVu Sans", cursive';

export const font = (size = 12, bold = false, italic = false, fam = FONT) =>
    `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px ${fam}`;

export function makeCanvas(w, h, opts) {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w));
    cv.height = Math.max(1, Math.round(h));
    return [cv, cv.getContext('2d', opts)];
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (list) => list[(Math.random() * list.length) | 0];
export const pad2 = (n) => String(n | 0).padStart(2, '0');
export const mmss = (s) => `${pad2(Math.max(0, s) / 60)}:${pad2(Math.max(0, s) % 60)}`;
export const reais = (v) => `R$ ${v.toFixed(2).replace('.', ',')}`;

/** Gerador determinístico (mulberry32): imagens procedurais iguais a cada visita. */
export function seeded(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Degradê linear. `stops` = cores igualmente espaçadas ou pares [posição, cor]. */
export function grad(c, x0, y0, x1, y1, ...stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / Math.max(1, stops.length - 1), s)));
    return g;
}
export const vgrad = (c, y0, y1, ...stops) => grad(c, 0, y0, 0, y1, ...stops);
export const hgrad = (c, x0, x1, ...stops) => grad(c, x0, 0, x1, 0, ...stops);
export function rgrad(c, x, y, r, ...stops) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / Math.max(1, stops.length - 1), s)));
    return g;
}

export function rrPath(c, x, y, w, h, r) {
    const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
    c.beginPath();
    c.moveTo(x + tl, y);
    c.arcTo(x + w, y, x + w, y + h, tr);
    c.arcTo(x + w, y + h, x, y + h, br);
    c.arcTo(x, y + h, x, y, bl);
    c.arcTo(x, y, x + w, y, tl);
    c.closePath();
}

export function rect(c, x, y, w, h, fill, stroke) {
    if (fill) {
        c.fillStyle = fill;
        c.fillRect(x, y, w, h);
    }
    if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = 1;
        c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
}

export function rrect(c, x, y, w, h, r, fill, stroke, lw = 1) {
    if (fill) {
        rrPath(c, x, y, w, h, r);
        c.fillStyle = fill;
        c.fill();
    }
    if (stroke) {
        rrPath(c, x + 0.5, y + 0.5, w - 1, h - 1, r);
        c.strokeStyle = stroke;
        c.lineWidth = lw;
        c.stroke();
    }
}

export function line(c, x0, y0, x1, y1, color, lw = 1) {
    c.strokeStyle = color;
    c.lineWidth = lw;
    c.beginPath();
    const o = lw % 2 ? 0.5 : 0;
    c.moveTo(x0 + o, y0 + o);
    c.lineTo(x1 + o, y1 + o);
    c.stroke();
}

/** Corta com reticências para caber em `max` px (fonte já aplicada). */
export function fit(c, s, max) {
    if (c.measureText(s).width <= max) return s;
    let lo = 0;
    let hi = s.length;
    while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (c.measureText(`${s.slice(0, m)}…`).width <= max) lo = m;
        else hi = m - 1;
    }
    return `${s.slice(0, lo).trimEnd()}…`;
}

/**
 * Texto. `y` é o topo da linha; com `mid`, o centro vertical.
 * Opções: size, bold, italic, fam, color, align, max, mid, under, shadow.
 */
export function text(c, s, x, y, o = {}) {
    const size = o.size || 12;
    c.font = font(size, o.bold, o.italic, o.fam);
    c.textBaseline = 'alphabetic';
    c.textAlign = o.align || 'left';
    s = String(s);
    if (o.max) s = fit(c, s, o.max);
    const bx = Math.round(x);
    const by = Math.round(o.mid ? y + size * 0.36 : y + size);
    if (o.shadow) {
        c.fillStyle = o.shadow === true ? 'rgba(0,0,0,.6)' : o.shadow;
        c.fillText(s, bx + 1, by + 1);
    }
    c.fillStyle = o.color || '#000';
    c.fillText(s, bx, by);
    const w = c.measureText(s).width;
    if (o.under) {
        const ux = o.align === 'center' ? bx - w / 2 : o.align === 'right' ? bx - w : bx;
        c.fillRect(Math.round(ux), by + 1.5, Math.round(w), 1);
    }
    return w;
}

export function measure(c, s, o = {}) {
    c.font = font(o.size || 12, o.bold, o.italic, o.fam);
    return c.measureText(s).width;
}

const wrapCache = new Map();
/** Quebra em linhas respeitando \n e partindo palavras maiores que a largura. */
export function wrap(c, s, max, o = {}) {
    const f = font(o.size || 12, o.bold, o.italic, o.fam);
    const key = `${f}|${max | 0}|${s}`;
    const hit = wrapCache.get(key);
    if (hit) return hit;
    c.font = f;
    const out = [];
    for (const par of String(s).split('\n')) {
        let cur = '';
        for (let word of par.split(' ')) {
            const t = cur ? `${cur} ${word}` : word;
            if (c.measureText(t).width <= max) {
                cur = t;
                continue;
            }
            if (cur) out.push(cur);
            while (word.length > 1 && c.measureText(word).width > max) {
                let n = word.length - 1;
                while (n > 1 && c.measureText(word.slice(0, n)).width > max) n--;
                out.push(word.slice(0, n));
                word = word.slice(n);
            }
            cur = word;
        }
        out.push(cur);
    }
    if (wrapCache.size > 600) wrapCache.clear();
    wrapCache.set(key, out);
    return out;
}

/** Parágrafo com quebra; devolve o y logo abaixo do texto. */
export function para(c, s, x, y, max, o = {}) {
    const lh = o.lh || Math.round((o.size || 12) * 1.35);
    const ax = o.align === 'center' ? x + max / 2 : o.align === 'right' ? x + max : x;
    for (const l of wrap(c, s, max, o)) {
        if (l) text(c, l, ax, y, o);
        y += lh;
    }
    return y;
}

export function blob(c, x, y, rx, ry, fill, stroke, lw = 1, rot = 0) {
    c.beginPath();
    c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, Math.PI * 2);
    if (fill) {
        c.fillStyle = fill;
        c.fill();
    }
    if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = lw;
        c.stroke();
    }
}

export function path(c, d, fill, stroke, lw = 1) {
    const p = new Path2D(d);
    if (fill) {
        c.fillStyle = fill;
        c.fill(p);
    }
    if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = lw;
        c.stroke(p);
    }
}

/** Preferências e recordes. Navegação privada pode negar o localStorage. */
export const store = {
    get(k, def) {
        try {
            const v = localStorage.getItem(`nexusxp.${k}`);
            return v == null ? def : JSON.parse(v);
        } catch {
            return def;
        }
    },
    set(k, v) {
        try {
            localStorage.setItem(`nexusxp.${k}`, JSON.stringify(v));
        } catch { /* sem persistência, segue o jogo */ }
    }
};
