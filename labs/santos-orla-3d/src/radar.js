/**
 * Radar do canto e mapa em tela cheia, desenhados com o mapa real (orla-real.js).
 *
 * Radar: ladrilhos de 256 m a 2 px/m, pintados quando fazem falta (os 10 mais recentes ficam em
 *   memória), girados pela câmera em volta do visitante. Alcance: 62 m a pé, 95 m + 2,2·v de carro.
 *   Marcador fora do quadro fica preso na borda, no rumo certo. 20 quadros por segundo.
 * Mapa: a mesma pintura na escala da tela; arrasta, aproxima (roda, pinça, botões) e um toque marca
 *   o destino, com a rota pela malha (malha.js). Escala de 0,08 a 3 px/m.
 *
 * Cores e símbolos próprios, desenhados aqui.
 */
import { S0, N0, WORLD_WEST, WORLD_EAST, BEACHES } from './config.js';
import { REAL } from './orla-real.js';
import { route, routeLength } from './malha.js';
import { SPOTS, CATEGORIES } from './catalogo.js';

const C = {
    sea: '#31566b', deep: '#27475a', land: '#1f2324', block: '#2d3233', first: '#3a4041', sand: '#6d6448', garden: '#33492f',
    major: '#d9d6cc', minor: '#7b807e', foot: '#4a4f4e', bike: '#8a4e3f', canal: '#4a7c93', pier: '#7d7965', route: '#c17bff', you: '#ffffff'
};
export const BLIPS = {
    historia: { color: '#ffd23c', glyph: '★' }, entrega: { color: '#6fe08a', glyph: '▣' }, racha: { color: '#ff8a4a', glyph: '⚑' }, pedal: { color: '#7fd4ff', glyph: 'P' },
    alvo: { color: '#ffd23c', glyph: '' }, inimigo: { color: '#ff4d4d', glyph: '' }, amigo: { color: '#5db4ff', glyph: '' }, policia: { color: '#4d8dff', glyph: '' },
    destino: { color: '#c17bff', glyph: '' }, busca: { color: '#ffd23c', glyph: '' }, quiosque: { color: '#e9e4d4', glyph: 'Q' }, onibus: { color: '#a9b7bf', glyph: 'B' },
    ponto: { color: '#ff5a4d', glyph: '◆' }, dominio: { color: '#6fe08a', glyph: '◆' }, areia: { color: '#ffb84d', glyph: '★' },
    arma: { color: '#e8e8e8', glyph: '⌖' }, achado: { color: '#ffb27a', glyph: '?' }
};

// prédios por faixa de 64 m, para pintar só o que cai no recorte
const B = REAL.buildings;
const shelves = new Map();
for (let o = 0; o < B.length; o += 7) {
    const k = Math.floor(B[o] / 640);
    if (!shelves.has(k)) shelves.set(k, []);
    shelves.get(k).push(o);
}
const lineOf = (road) => (Array.isArray(road[2]) ? road[2] : road);
const boxed = Object.fromEntries(Object.entries(REAL.roads).map(([kind, list]) => [kind, list.map((road) => {
    const line = lineOf(road);
    let s0 = Infinity;
    let s1 = -Infinity;
    for (let i = 0; i < line.length; i += 2) {
        s0 = Math.min(s0, line[i]);
        s1 = Math.max(s1, line[i]);
    }
    return { line, s0, s1, name: Array.isArray(road[2]) ? road[0] : null };
})]));
const coast = Object.fromEntries(REAL.coastlines);

/** Pinta o recorte que começa em (x0, z0), com `k` px/m, em w × h px. */
function paint(g, x0, z0, w, h, k) {
    const a = x0 + S0;
    const b = z0 + N0;
    const s1 = a + w / k;
    const X = (s) => (s - a) * k;
    const Y = (n) => (n - b) * k;
    const trace = (pts, move = true) => {
        for (let i = 0; i < pts.length; i += 2) {
            if (!i && move) g.moveTo(X(pts[0]), Y(pts[1]));
            else g.lineTo(X(pts[i]), Y(pts[i + 1]));
        }
    };
    const fill = (pts, color) => {
        g.beginPath();
        trace(pts);
        g.closePath();
        g.fillStyle = color;
        g.fill();
    };
    g.lineJoin = g.lineCap = 'round';
    g.fillStyle = C.sea;
    g.fillRect(0, 0, w, h);
    const land = coast['Ilha de São Vicente'];
    g.beginPath();
    g.moveTo(X(land[0]) - 9e3 * k, Y(-6e3));
    g.lineTo(X(land[0]) - 9e3 * k, Y(land[1]));
    trace(land, false);
    g.lineTo(X(land.at(-2)), Y(-6e3));
    g.closePath();
    g.fillStyle = C.land;
    g.fill();
    const amaro = coast['Ilha de Santo Amaro'];
    if (amaro) {
        g.beginPath();
        trace(amaro);
        g.lineTo(X(amaro.at(-2)), Y(9e3));
        g.lineTo(X(2e4), Y(9e3));
        g.lineTo(X(2e4), Y(amaro[1]));
        g.closePath();
        g.fillStyle = '#24302a';
        g.fill();
    }
    const P = REAL.profile;
    for (const [from, to, color] of [[4, 5, C.sand], [2, 3, C.garden]]) {
        g.fillStyle = color;
        for (let i = Math.max(0, Math.floor(a / REAL.step) - 1); i * 7 < P.length && i * REAL.step < s1; i++) {
            const n0 = P[i * 7 + from];
            const n1 = P[i * 7 + to];
            if (n0 != null && n1 > n0) g.fillRect(X(i * REAL.step) - 0.3, Y(n0), REAL.step * k + 0.6, (n1 - n0) * k);
        }
    }
    for (const p of REAL.parks) fill(p.ring, C.garden);
    if (k > 0.12) for (let c = Math.floor((a - 60) / 64); c <= (s1 + 60) / 64; c++) for (const o of shelves.get(c) || []) {
        const y = Y(B[o + 1] / 10);
        if (y < -60 * k || y > h + 60 * k) continue;
        g.save();
        g.translate(X(B[o] / 10), y);
        g.rotate(B[o + 4] / 1000);
        const bw = (B[o + 2] / 10) * k;
        const bd = (B[o + 3] / 10) * k;
        g.fillStyle = B[o + 6] & 1 ? C.first : C.block;
        g.fillRect(-bw / 2, -bd / 2, bw, bd);
        g.restore();
    }
    const roads = (kind, color, width, min = 0) => {
        if (k < min) return;
        g.strokeStyle = color;
        g.lineWidth = Math.max(0.8, width * k);
        g.beginPath();
        for (const r of boxed[kind] || []) if (r.s1 > a - 20 && r.s0 < s1 + 20) trace(r.line);
        g.stroke();
    };
    roads('footway', C.foot, 2, 0.7);
    roads('service', C.foot, 4, 0.5);
    roads('residential', C.minor, 8, 0.1);
    roads('pedestrian', C.minor, 6, 0.3);
    roads('cycleway', C.bike, 2.4, 0.5);
    roads('tertiary', C.minor, 9);
    roads('secondary', '#a9aba3', 11);
    for (const c of REAL.canals) {
        g.beginPath();
        trace(c.line);
        g.strokeStyle = C.canal;
        g.lineWidth = Math.max(1.2, 9 * k);
        g.stroke();
    }
    roads('primary', C.major, 11);
    for (const p of REAL.piers) {
        if (p.kind === 'polygon') fill(p.pts, C.pier);
        else {
            g.beginPath();
            trace(p.pts);
            g.strokeStyle = C.pier;
            g.lineWidth = Math.max(1, 5 * k);
            g.stroke();
        }
    }
    for (const isle of REAL.islands) fill(isle.ring, '#2c3b2f');
}

const arrow = (g, x, y, a, r, color = C.you) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, -r);
    g.lineTo(r * 0.78, r * 0.85);
    g.lineTo(0, r * 0.42);
    g.lineTo(-r * 0.78, r * 0.85);
    g.closePath();
    g.fillStyle = color;
    g.strokeStyle = '#000c';
    g.lineWidth = 2;
    g.stroke();
    g.fill();
    g.restore();
};
function dot(g, x, y, blip, r, pulse = 1) {
    const { color, glyph } = BLIPS[blip.kind];
    g.beginPath();
    if (blip.kind === 'destino' || blip.kind === 'alvo') {
        g.arc(x, y, r * 0.8 * pulse, 0, 7);
    } else g.arc(x, y, glyph ? r : r * 0.62, 0, 7);
    g.fillStyle = glyph ? '#0d1112' : color;
    g.fill();
    g.lineWidth = glyph ? r * 0.2 : 1.5;
    g.strokeStyle = glyph ? color : '#000b';
    g.stroke();
    if (!glyph) return;
    g.fillStyle = color;
    g.font = `800 ${r * 1.25}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(glyph, x, y + r * 0.06);
}

const TILE = 256;
const PPM = 2;

export class Radar {
    constructor(game) {
        this.game = game;
        this.canvas = document.getElementById('radarView');
        this.g = this.canvas.getContext('2d');
        this.tiles = new Map();
        this.wait = 0;
        this.reach = 62;
        this.path = null;
        this.pathT = 0;
        this.goal = null;
    }

    tile(i, j) {
        const id = `${i}:${j}`;
        let t = this.tiles.get(id);
        if (t) {
            this.tiles.delete(id);
        } else {
            if (this.painted) return null;
            this.painted = true;
            t = document.createElement('canvas');
            t.width = t.height = TILE * PPM;
            paint(t.getContext('2d'), i * TILE, j * TILE, t.width, t.height, PPM);
            if (this.tiles.size >= 10) this.tiles.delete(this.tiles.keys().next().value);
        }
        this.tiles.set(id, t);
        return t;
    }

    /** Rota até o destino do momento, refeita a cada 1,2 s. */
    track(dt) {
        const goal = this.game.goal();
        this.pathT -= dt;
        if (!goal) {
            this.path = null;
            this.goal = null;
            return;
        }
        if (this.pathT > 0 && this.goal?.x === goal.x && this.goal?.z === goal.z) return;
        const { player } = this.game;
        this.pathT = 1.2;
        this.goal = goal;
        this.path = route(player.x, player.z, goal.x, goal.z, !player.car);
        this.length = routeLength(this.path);
    }

    update(dt) {
        this.track(dt);
        this.wait -= dt;
        if (this.wait > 0) return;
        this.wait = 0.05;
        const { canvas, g, game } = this;
        const { player } = game;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = Math.round(canvas.clientWidth * dpr);
        const h = Math.round(canvas.clientHeight * dpr);
        if (!w || !h) return;
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        const want = player.car ? 95 + player.speed * 2.2 : player.riding ? 85 : 62;
        this.reach += (want - this.reach) * 0.08;
        const k = w / 2 / this.reach;
        // norte do radar = para onde a câmera olha: yaw 0 é o mar (+z)
        const turn = player.look - Math.PI;
        const cx = w / 2;
        const cy = h * 0.6;
        this.painted = false;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = C.land;
        g.fillRect(0, 0, w, h);
        g.translate(cx, cy);
        g.rotate(turn);
        g.scale(k, k);
        g.translate(-player.x, -player.z);
        const R = Math.hypot(w, h) / k;
        for (let i = Math.floor((player.x - R * 0.75) / TILE); i <= (player.x + R * 0.75) / TILE; i++) for (let j = Math.floor((player.z - R * 0.75) / TILE); j <= (player.z + R * 0.75) / TILE; j++) {
            const t = this.tile(i, j);
            if (t) g.drawImage(t, i * TILE, j * TILE, TILE, TILE);
        }
        if (this.path) {
            g.beginPath();
            g.moveTo(player.x, player.z);
            for (let i = 1; i < this.path.length; i++) g.lineTo(...this.path[i]);
            g.strokeStyle = this.goal.kind === 'destino' ? C.route : '#ffd23c';
            g.lineWidth = 5.5 * dpr / k * 0.9;
            g.lineJoin = g.lineCap = 'round';
            g.stroke();
        }
        g.setTransform(1, 0, 0, 1, 0, 0);
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const m = 9 * dpr;
        const pulse = 1 + 0.22 * Math.sin(game.time * 6);
        for (const b of game.blips()) {
            const dx = (b.x - player.x) * k;
            const dz = (b.z - player.z) * k;
            let x = cx + dx * c - dz * s;
            let y = cy + dx * s + dz * c;
            if (b.r) {
                g.beginPath();
                g.arc(x, y, b.r * k, 0, 7);
                g.fillStyle = '#ffd23c45';
                g.fill();
                continue;
            }
            const out = x < m || x > w - m || y < m || y > h - m;
            if (out && !b.pin) continue;
            if (out) {
                const f = Math.min(...[(x < cx ? cx - m : w - m - cx) / Math.abs(x - cx || 1), (y < cy ? cy - m : h - m - cy) / Math.abs(y - cy || 1)]);
                x = cx + (x - cx) * f;
                y = cy + (y - cy) * f;
            }
            dot(g, x, y, b, 7 * dpr, pulse);
        }
        // norte
        const nx = cx + Math.sin(turn) * 1e3;
        const ny = cy - Math.cos(turn) * 1e3;
        const f = Math.min((nx < cx ? cx - m : w - m - cx) / Math.abs(nx - cx || 1), (ny < cy ? cy - m : h - m - cy) / Math.abs(ny - cy || 1));
        g.font = `800 ${10 * dpr}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineWidth = 3 * dpr;
        g.strokeStyle = '#000b';
        g.strokeText('N', cx + (nx - cx) * f, cy + (ny - cy) * f);
        g.fillStyle = '#fff';
        g.fillText('N', cx + (nx - cx) * f, cy + (ny - cy) * f);
        arrow(g, cx, cy, Math.PI - player.yaw + turn, 8 * dpr);
    }
}

export class BigMap {
    constructor(game) {
        this.game = game;
        this.sheet = document.getElementById('mapSheet');
        this.canvas = document.getElementById('mapView');
        this.g = this.canvas.getContext('2d');
        this.info = document.getElementById('mapInfo');
        this.hands = new Map();
        this.x = this.z = 0;
        this.k = 0.5;
        this.picked = null;
        const $ = (id) => document.getElementById(id);
        $('mapClose').addEventListener('click', () => this.close());
        $('mapIn').addEventListener('click', () => this.zoom(1.6));
        $('mapOut').addEventListener('click', () => this.zoom(1 / 1.6));
        $('mapMe').addEventListener('click', () => this.centre());
        $('mapClear').addEventListener('click', () => {
            this.game.waypoint = null;
            this.pick(null);
        });
        $('mapStory').addEventListener('click', () => {
            const { spot } = this.picked;
            this.close();
            this.game.app.city.showSpot(spot.id);
        });
        $('mapReplay').addEventListener('click', () => {
            const { replay } = this.picked;
            this.close();
            this.game.replay(replay);
        });
        this.sheet.addEventListener('close', () => this.game.app.setPaused(false, true));
        const { canvas } = this;
        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.zoom(Math.exp(-e.deltaY * 0.0014), e.offsetX, e.offsetY);
        }, { passive: false });
        canvas.addEventListener('pointerdown', (e) => {
            canvas.setPointerCapture(e.pointerId);
            this.hands.set(e.pointerId, { x: e.offsetX, y: e.offsetY, moved: 0 });
        });
        canvas.addEventListener('pointermove', (e) => {
            const h = this.hands.get(e.pointerId);
            if (!h) return;
            const [a, b] = [...this.hands.values()];
            const before = b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
            const dx = e.offsetX - h.x;
            const dy = e.offsetY - h.y;
            h.x = e.offsetX;
            h.y = e.offsetY;
            h.moved += Math.hypot(dx, dy);
            const n = this.hands.size;
            this.x -= dx / this.k / n;
            this.z -= dy / this.k / n;
            if (b && before > 8) this.zoom(Math.hypot(a.x - b.x, a.y - b.y) / before, (a.x + b.x) / 2, (a.y + b.y) / 2);
            this.ask();
        });
        for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => {
            const h = this.hands.get(e.pointerId);
            this.hands.delete(e.pointerId);
            if (type === 'pointerup' && h && h.moved < 8 && !this.hands.size) this.tap(h.x, h.y);
        });
        window.addEventListener('resize', () => { if (this.open) this.ask(); });
    }

    get open() { return this.sheet.open; }

    show() {
        this.game.app.setPaused(true, true);
        this.sheet.showModal();
        this.k = Math.max(0.35, Math.min(0.7, innerWidth / 1500));
        this.pick(null);
        this.centre();
    }

    close() { if (this.open) this.sheet.close(); }
    toggle() { this.open ? this.close() : this.show(); }

    centre() {
        this.x = this.game.player.x;
        this.z = this.game.player.z - 40;
        this.ask();
    }

    zoom(f, px = this.canvas.clientWidth / 2, py = this.canvas.clientHeight / 2) {
        const k = Math.max(0.08, Math.min(3, this.k * f));
        const dx = px - this.canvas.clientWidth / 2;
        const dy = py - this.canvas.clientHeight / 2;
        this.x += dx / this.k - dx / k;
        this.z += dy / this.k - dy / k;
        this.k = k;
        this.ask();
    }

    ask() {
        this.x = Math.max(WORLD_WEST, Math.min(WORLD_EAST, this.x));
        this.z = Math.max(-900, Math.min(1300, this.z));
        this.frame ||= requestAnimationFrame(() => {
            this.frame = 0;
            this.draw();
        });
    }

    at(x, z) { return [(x - this.x) * this.k + this.canvas.clientWidth / 2, (z - this.z) * this.k + this.canvas.clientHeight / 2]; }

    tap(px, py) {
        let best = null;
        let bestD = 22;
        const offer = (item, x, z) => {
            const [a, b] = this.at(x, z);
            const d = Math.hypot(a - px, b - py);
            if (d < bestD) {
                bestD = d;
                best = item;
            }
        };
        for (const spot of SPOTS) offer({ spot, name: spot.name, note: spot.blurb, x: spot.x, z: spot.z }, spot.x, spot.z);
        for (const b of this.game.blips(true)) if (b.name) offer({ name: b.name, note: b.note, x: b.x, z: b.z, replay: b.replay }, b.x, b.z);
        const x = this.x + (px - this.canvas.clientWidth / 2) / this.k;
        const z = this.z + (py - this.canvas.clientHeight / 2) / this.k;
        this.pick(best || this.game.reachable(x, z));
    }

    pick(item) {
        this.picked = item;
        const $ = (id) => document.getElementById(id);
        if (item) {
            this.game.waypoint = { x: item.x, z: item.z, name: item.name };
            this.game.radar.pathT = 0;
            this.game.radar.track(0);
        }
        const way = this.game.waypoint;
        $('mapName').textContent = way?.name || 'Toque no mapa para marcar o destino';
        const d = way && this.game.radar.length;
        $('mapNote').textContent = way ? `${item?.note ? `${item.note} · ` : ''}${d > 950 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d / 10) * 10} m`} de caminho` : 'Arraste para andar pela orla. Roda ou pinça aproximam.';
        $('mapStory').hidden = !item?.spot;
        $('mapReplay').hidden = !item?.replay;
        $('mapClear').hidden = !way;
        this.ask();
    }

    draw() {
        const { canvas, g, k, game } = this;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const cw = canvas.clientWidth;
        const ch = canvas.clientHeight;
        if (!cw) return;
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        paint(g, this.x - cw / 2 / k, this.z - ch / 2 / k, cw, ch, k);
        g.lineJoin = g.lineCap = 'round';
        const { path } = game.radar;
        if (path) {
            g.beginPath();
            path.forEach((p, i) => (i ? g.lineTo(...this.at(...p)) : g.moveTo(...this.at(...p))));
            for (const [color, width] of [['#0009', 9], [game.radar.goal.kind === 'destino' ? C.route : '#ffd23c', 5]]) {
                g.strokeStyle = color;
                g.lineWidth = width;
                g.stroke();
            }
        }
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const write = (text, x, y, font, color) => {
            g.font = font;
            g.lineWidth = 3.5;
            g.strokeStyle = '#0b0f10d0';
            g.strokeText(text, x, y);
            g.fillStyle = color;
            g.fillText(text, x, y);
        };
        for (const b of BEACHES) {
            const [x, y] = this.at((b.x0 + b.x1) / 2, -170);
            if (x > -90 && x < cw + 90) write(b.name.toUpperCase(), x, y, `700 ${Math.max(11, Math.min(22, 26 * Math.sqrt(k)))}px "DM Sans", system-ui`, '#f2efe6');
        }
        if (k > 0.75) {
            for (const kind of ['primary', 'secondary', 'tertiary', 'residential']) for (const r of boxed[kind] || []) {
                if (!r.name || r.line.length < 4) continue;
                const n = Math.floor(r.line.length / 4) * 2;
                const [x, y] = this.at(r.line[n] - S0, r.line[n + 1] - N0);
                if (x < 0 || x > cw || y < 0 || y > ch) continue;
                const j = n ? n - 2 : 2;
                let a = Math.atan2(r.line[n + 1] - r.line[j + 1], r.line[n] - r.line[j]);
                if (Math.abs(a) > Math.PI / 2) a += Math.PI;
                g.save();
                g.translate(x, y);
                g.rotate(a);
                write(r.name, 0, 0, '600 10px "DM Sans", system-ui', '#c9ccc6');
                g.restore();
            }
        }
        for (const spot of SPOTS) {
            const [x, y] = this.at(spot.x, spot.z);
            if (x < -20 || x > cw + 20 || y < -20 || y > ch + 20) continue;
            g.beginPath();
            g.arc(x, y, spot.step ? 5.5 : 4, 0, 7);
            g.fillStyle = game.app.visited.has(spot.id) ? CATEGORIES[spot.cat].color : '#ffffff70';
            g.strokeStyle = '#000b';
            g.lineWidth = 2;
            g.stroke();
            g.fill();
            if (k > 1 || (k > 0.45 && spot.step)) write(spot.short || spot.name, x, y - 13, '600 11px "DM Sans", system-ui', '#fff');
        }
        for (const b of game.blips(true)) {
            const [x, y] = this.at(b.x, b.z);
            if (b.r) {
                g.beginPath();
                g.arc(x, y, b.r * k, 0, 7);
                g.fillStyle = '#ffd23c45';
                g.fill();
            } else dot(g, x, y, b, 11);
        }
        const { player } = game;
        arrow(g, ...this.at(player.x, player.z), Math.PI - player.yaw, 11);
    }
}
