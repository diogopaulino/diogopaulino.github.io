/**
 * hull — casco lofteado por balizas, borda falsa, convés com abaulamento e marcas do costado.
 *
 * Coordenadas locais: +Z proa, +X bombordo, y = 0 na linha d'água.
 *   s = (z + L/2) / L ∈ [0 popa, 1 proa]
 *   meia-boca no convés  b(s) = B/2 · fProa(s) · fPopa(s)
 *     fProa = 1 − ((s − 0,72)/0,28)^2,2      (entrada fina, roda de proa a prumo — K03)
 *     fPopa = √(1 − (1 − s/0,12)²)            (popa elíptica de contra-almeida)
 *   baliza: x(u) = b · sin(min(1, u/uc)·π/2)^e,  y(u) = yQuilha + (yBorda − yQuilha)·u
 *     a meio-navio uc = 0,42, e = 0,5 (fundo chato, bojo redondo);
 *     nas extremidades uc → 1, e → 1,25 (seções em V, que abrem para o convés: o alargamento da proa)
 *   tosamento: y += tosaProa·((s−0,5)/0,5)² + tosaPopa·((0,5−s)/0,5)²
 *   abaulamento do convés: y += 0,02·b·(1 − (x/b)²)
 *   a quilha sobe sob a contra-almeida (s < 0,13) e arredonda no pé de roda (s > 0,96).
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep, seeded, paint } from '../../shared/gfx/core.js';

const HULL_TILE = [7.2, 4.8]; // m por ladrilho de mats.hull / mats.steel
const DECK_TILE = [2.08, 4.16];

function grid(nu, nv, at, flip = false) {
    const pos = [];
    const uv = [];
    const col = [];
    const idx = [];
    for (let i = 0; i <= nu; i++) {
        for (let j = 0; j <= nv; j++) {
            const p = at(i / nu, j / nv);
            pos.push(p[0], p[1], p[2]);
            uv.push(p[3] ?? i / nu, p[4] ?? j / nv);
            if (p[5]) col.push(p[5].r, p[5].g, p[5].b);
            if (i < nu && j < nv) {
                const a = i * (nv + 1) + j;
                const b = a + nv + 1;
                if (flip) idx.push(a, b, a + 1, a + 1, b, b + 1);
                else idx.push(a, a + 1, b, a + 1, b + 1, b);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

export { grid };

export function makeHull({
    L, B, draft, freeboard, bulwark = 1.1, sheerFwd = 1.5, sheerAft = 0.9,
    fcsle = null, poop = null, stations = 56, pts = 9,
    bottom = 0x5e2620, side = 0x17171a, strake = null, bootTop = 0.5, line = null,
    inner = 0xcdc3ad, plank = false, camber = 0.02
}) {
    const fc = fcsle ? fcsle.from : 2;
    const pp = poop ? poop.to : -1;
    const sheer = (s) => sheerFwd * Math.pow(clamp((s - 0.5) / 0.5, 0, 1), 2) + sheerAft * Math.pow(clamp((0.5 - s) / 0.5, 0, 1), 2);
    const deckY = (s) => freeboard + sheer(s) + (s >= fc ? fcsle.h : 0) + (s <= pp ? poop.h : 0);
    const topY = (s) => deckY(s) + (s >= fc || s <= pp ? 0.14 : bulwark);
    const halfB = (s) => {
        const fb = 1 - Math.pow(clamp((s - 0.72) / 0.28, 0, 1), 2.2);
        const fa = Math.sqrt(Math.max(0, 1 - Math.pow(1 - clamp(s / 0.12, 0, 1), 2)));
        return (B / 2) * fb * fa;
    };
    const keelY = (s) => {
        const counter = Math.pow(smoothstep(0.13, 0, s), 1.4);
        const fore = smoothstep(0.955, 1, s);
        const stern = Math.min(1.5, freeboard * 0.55);
        return lerp(lerp(-draft, stern, counter), -draft * 0.55, fore);
    };
    const fine = (s) => Math.max(smoothstep(0.7, 1, s), smoothstep(0.22, 0, s));
    const xAt = (s, u) => {
        const f = fine(s);
        const uc = lerp(0.42, 1, f);
        const e = lerp(0.5, 1.25, f);
        return halfB(s) * Math.pow(Math.sin((clamp(u / uc, 0, 1) * Math.PI) / 2), e);
    };
    const xOfY = (s, y) => {
        const yk = keelY(s);
        return xAt(s, clamp((y - yk) / (topY(s) - yk), 0, 1));
    };

    // balizas: mais juntas na proa e na popa, e um degrau no castelo e no tombadilho
    const ss = [];
    for (let i = 0; i <= stations; i++) {
        const v = i / stations;
        ss.push(v - Math.sin(v * Math.PI * 2) * 0.055);
    }
    for (const b of [fc, pp]) if (b > 0 && b < 1) ss.push(b - 0.0008, b + 0.0008);
    ss.sort((a, b) => a - b);

    const cB = new THREE.Color(bottom);
    const cS = new THREE.Color(side);
    const cK = new THREE.Color(strake ?? side);
    const cL = new THREE.Color(line ?? side);
    const cW = new THREE.Color(0x2c2f22);
    const rows = pts + 6;
    const ring = rows * 2 + 1;
    const pos = [];
    const uv = [];
    const col = [];
    const c = new THREE.Color();
    for (const s of ss) {
        const z = (s - 0.5) * L;
        const yk = keelY(s);
        const yt = topY(s);
        const edge = clamp(bootTop, yk + 0.2, yt - 0.5);
        const strakeY = Math.max(edge + 0.2, yt - (strake === null ? 0.4 : Math.min(0.55, (yt - edge) * 0.4)));
        // fileiras fixas dos dois lados de cada mudança de tinta: a linha pintada sai nítida
        const ys = [];
        const below = Math.ceil(pts * 0.5);
        const above = rows - below - 6;
        for (let i = 0; i <= below; i++) ys.push(lerp(yk, edge - 0.25, i / below));
        ys.push(edge - 0.012, edge + 0.012);
        ys.push(edge + 0.09, edge + 0.11);
        for (let i = 1; i <= above; i++) ys.push(lerp(edge + 0.11, strakeY - 0.01, i / above));
        ys.push(strakeY + 0.01, yt);
        // circunferência medida da borda para baixo: as fiadas de chapa acompanham o tosamento
        const xs = ys.map((y) => xAt(s, clamp((y - yk) / (yt - yk), 0, 1)));
        const girth = new Array(ys.length).fill(0);
        for (let i = ys.length - 2; i >= 0; i--) girth[i] = girth[i + 1] + Math.hypot(xs[i] - xs[i + 1], ys[i] - ys[i + 1]);
        for (let j = 0; j < ring; j++) {
            const sign = j <= rows ? 1 : -1;
            const k = Math.abs(rows - j);
            const y = ys[k];
            pos.push(xs[k] * sign, y, z);
            uv.push(z / HULL_TILE[0] + (sign > 0 ? 0 : 0.37), 1 - girth[k] / HULL_TILE[1]);
            if (y < edge) c.copy(cB);
            else if (y < edge + 0.1) c.copy(cL);
            else if (y > strakeY) c.copy(cK);
            else c.copy(cS);
            // limo e umidade na faixa que a onda lava
            const damp = smoothstep(edge + 0.7, edge - 0.3, y);
            c.lerp(cW, damp * 0.42);
            if (plank) { const v = 0.93 + 0.07 * Math.sin(k * 2.4); c.multiplyScalar(v); }
            col.push(c.r, c.g, c.b);
        }
    }
    const idx = [];
    for (let i = 0; i < ss.length - 1; i++) {
        for (let j = 0; j < ring - 1; j++) {
            const a = i * ring + j;
            const b = a + ring;
            idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
    }
    const hull = new THREE.BufferGeometry();
    hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hull.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    hull.setIndex(idx);
    hull.computeVertexNormals();

    // trechos contínuos de convés (popa, corpo, proa)
    const cuts = [0.0006, ...(pp > 0 ? [pp] : []), ...(fc < 1 ? [fc] : []), 0.9994];
    const spans = cuts.slice(1).map((b, i) => [cuts[i] + 0.0009, b - 0.0009]);
    const inHalf = (s, y) => Math.max(0, xOfY(s, y) - 0.05);
    const deckParts = [];
    const gutterParts = [];
    const wallParts = [];
    const cap = [];
    for (const [a, b] of spans) {
        const n = Math.max(4, Math.round((b - a) * stations * 0.8));
        const mid = (a + b) / 2;
        const high = mid > fc || mid < pp;
        const gut = high ? 0.12 : Math.min(0.32, B * 0.03);
        const at = (u) => lerp(a, b, u);
        deckParts.push(grid(n, 6, (u, v) => {
            const s = at(u);
            const h = Math.max(0, inHalf(s, deckY(s)) - gut);
            const x = lerp(-h, h, v);
            const y = deckY(s) + camber * h * (1 - (2 * v - 1) ** 2);
            const z = (s - 0.5) * L;
            return [x, y, z, x / DECK_TILE[0], z / DECK_TILE[1]];
        }, true));
        for (const side of [1, -1]) {
            gutterParts.push(grid(n, 1, (u, v) => {
                const s = at(u);
                const h = inHalf(s, deckY(s));
                const x = side * Math.max(0, h - gut * (1 - v));
                const z = (s - 0.5) * L;
                return [x, deckY(s) + (v < 0.5 ? 0.004 : 0.0), z, x / 7.2, z / 7.2];
            }, side > 0));
            if (high || bulwark < 0.2) continue;
            wallParts.push(grid(n, 2, (u, v) => {
                const s = at(u);
                const y = lerp(deckY(s), topY(s), v);
                const z = (s - 0.5) * L;
                return [side * inHalf(s, y), y, z, z / HULL_TILE[0], (y - deckY(s)) / HULL_TILE[1] + 0.02];
            }, side > 0));
        }
        if (!high) cap.push([a, b]);
    }

    const sOf = (z) => clamp(z / L + 0.5, 0, 1);
    return {
        hull,
        decks: deckParts,
        gutters: gutterParts,
        walls: wallParts,
        wallColor: inner,
        L,
        B,
        draft,
        bootTop,
        freeboard,
        bulwark,
        fcZ: (fc - 0.5) * L,
        poopZ: (pp - 0.5) * L,
        deckYAt: (z) => deckY(sOf(z)),
        topYAt: (z) => topY(sOf(z)),
        keelYAt: (z) => keelY(sOf(z)),
        /** meia-boca do costado na altura y */
        halfBAt: (z, y) => xOfY(sOf(z), y),
        wells: cap.map(([a, b]) => [(a - 0.5) * L, (b - 0.5) * L])
    };
}

const _t = new THREE.Vector3();
const _u = new THREE.Vector3();

/** Ponto e normal do costado em (z, y). side: +1 bombordo, −1 boreste. */
export function hullPoint(h, z, y, side, off = 0) {
    const e = 0.35;
    const x = h.halfBAt(z, y);
    _t.set((h.halfBAt(z + e, y) - h.halfBAt(z - e, y)) / (2 * e), 0, 1);
    _u.set((h.halfBAt(z, y + e) - h.halfBAt(z, y - e)) / (2 * e), 1, 0);
    const n = new THREE.Vector3().crossVectors(_u, _t).normalize();
    if (n.x < 0) n.negate();
    const p = new THREE.Vector3(x + n.x * off, y + n.y * off, z + n.z * off);
    if (side < 0) { p.x = -p.x; n.x = -n.x; }
    return { p, n, yaw: Math.atan2(n.x, n.z) };
}

/** Retalho que acompanha o costado, com UV no retângulo [u0, v0, u1, v1] do atlas. */
export function hullPatch(h, z0, z1, y0, y1, side, cell, { nz = 6, ny = 3, off = 0.02, color = 0xffffff } = {}) {
    const g = grid(nz, ny, (u, v) => {
        // lido de fora, o texto corre da esquerda para a direita nos dois bordos
        const z = side > 0 ? lerp(z1, z0, u) : lerp(z0, z1, u);
        const y = lerp(y0, y1, v);
        const { p } = hullPoint(h, z, y, side, off);
        return [p.x, p.y, p.z, lerp(cell[0], cell[2], u), lerp(cell[1], cell[3], v)];
    }, true);
    return paint(g, color);
}

/** Retalho na popa elíptica: x corre no espelho, z sai por bissecção. */
export function sternPatch(h, width, y0, y1, cell, off = 0.05) {
    const g = grid(28, 3, (u, v) => {
        const x = lerp(width / 2, -width / 2, u);
        const y = lerp(y0, y1, v);
        let lo = -h.L / 2;
        let hi = lo + 0.12 * h.L;
        for (let i = 0; i < 14; i++) {
            const m = (lo + hi) / 2;
            if (h.halfBAt(m, y) < Math.abs(x)) lo = m; else hi = m;
        }
        return [x, y, lo - off, lerp(cell[0], cell[2], u), lerp(cell[1], cell[3], v)];
    }, true);
    return paint(g, 0xffffff);
}

/**
 * Atlas das marcas do costado: nome, calado em pés, escorridos de ferrugem e de sal.
 * CELL devolve [u0, v0, u1, v1] com v para cima.
 */
const AW = 2048;
const AH = 1024;
const box = (x, y, w, h) => [x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH];
export const CELL = {
    name: box(0, 4, 1020, 150),
    stern: box(1028, 4, 1016, 150),
    draft: box(4, 168, 96, 848),
    streak: Array.from({ length: 7 }, (_, i) => box(116 + i * 216, 170, 204, 600)),
    wash: box(1632, 170, 410, 600),
    scrape: box(116, 784, 1500, 230)
};

export function markMaterial(name, tier) {
    const c = document.createElement('canvas');
    c.width = AW;
    c.height = AH;
    const g = c.getContext('2d');
    const rnd = seeded(1908);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (name) {
        g.fillStyle = 'rgba(232,226,208,.94)';
        g.font = 'bold 118px Georgia, "Times New Roman", serif';
        const spaced = name.split('').join('\u200a');
        g.fillText(spaced, 510, 84, 990);
        g.fillText(spaced, 1536, 84, 990);
        // tinta gasta nas letras
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 900; i++) {
            g.fillStyle = `rgba(0,0,0,${rnd() * 0.5})`;
            g.fillRect(rnd() * AW, rnd() * 156, 1 + rnd() * 3, 1 + rnd() * 10);
        }
        g.globalCompositeOperation = 'source-over';
    }
    g.fillStyle = 'rgba(226,220,204,.9)';
    g.font = 'bold 34px Arial, sans-serif';
    for (let i = 0; i < 14; i++) g.fillText(String(30 - i), 52, 200 + i * 60.6);
    const streaks = (x0, y0, w, h, tone, n, a) => {
        for (let i = 0; i < n; i++) {
            const k = (rnd() + rnd() + rnd()) / 3;
            const x = x0 + 6 + k * (w - 12);
            const len = h * (0.25 + 0.75 * rnd()) * (1 - Math.abs(k - 0.5) * 1.1);
            const wd = 0.8 + rnd() * rnd() * 9;
            const gr = g.createLinearGradient(0, y0, 0, y0 + len);
            const al = a * (0.3 + rnd() * 0.7);
            const [r, gg, b] = tone(rnd);
            gr.addColorStop(0, `rgba(${r},${gg},${b},${al})`);
            gr.addColorStop(0.25, `rgba(${r},${gg},${b},${al * 0.7})`);
            gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
            g.fillStyle = gr;
            g.fillRect(x - wd / 2, y0, wd, len);
        }
    };
    const rust = (q) => [96 + q() * 46, 50 + q() * 26, 24 + q() * 16];
    for (let i = 0; i < 7; i++) streaks(116 + i * 216, 170, 204, 600, rust, 46 + i * 8, 0.42);
    streaks(1632, 170, 410, 600, (q) => { const v = 150 + q() * 50; return [v, v * 0.98, v * 0.92]; }, 150, 0.2);
    // arranhões de defensa e cabo
    for (let i = 0; i < 420; i++) {
        g.strokeStyle = rnd() < 0.6 ? `rgba(120,70,40,${rnd() * 0.5})` : `rgba(150,146,136,${rnd() * 0.35})`;
        g.lineWidth = 0.6 + rnd() * 3;
        const x = 130 + rnd() * 1380;
        const y = 800 + rnd() * 200;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 20 + rnd() * 90, y + (rnd() - 0.5) * 14);
        g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = tier === 'low' ? 2 : 8;
    return new THREE.MeshStandardMaterial({
        map: t, transparent: true, depthWrite: false, roughness: 0.85, vertexColors: true,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
}
