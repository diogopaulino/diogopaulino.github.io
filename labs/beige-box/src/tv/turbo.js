/**
 * TURBO NOTURNO — corrida de rua pseudo-3D para o NEXUS 2.
 *
 * PISTA: lista circular de segmentos de 200 u com curva `c` e altura nas bordas.
 * Cada borda i está em z = i·SEG − (câmera mod SEG) e é projetada por
 *   x' = CX + F·(X − camX)/z     y' = HY + F·(camY − Y)/z
 * A curva vem do acúmulo duplo de segmento em segmento: dx += c; X += dx.
 *
 * FÍSICA (por segundo; v = velocidade / VMAX, x em meias-larguras da pista):
 *   aceleração  a·(1 − (v/vmax)²)·0,46      freio −1,1      rolagem −0,16
 *   direção     x += direcional · 2,1 · v · aderência
 *   centrífuga  x −= curva · v² · 0,42      (curva 6 só passa freando ou derrapando)
 *   derrapagem  freio + direcional acima de 50%: aderência ×1,5, −6%/s de velocidade
 *               e nitro +22%/s; acaba ao soltar o direcional ou abaixo de 38%.
 *   nitro       vmax ×1,24 e aceleração ×2,4, gastando 30%/s do tanque.
 *   vácuo       colado atrás de um rival: vmax ×1,06 e nitro +5%/s.
 *   calçada (|x| > 1): vmax cai para 42%. Muro em |x| = 1,3: raspa e perde 45%/s.
 * RIVAIS: velocidade própria com elástico: alvo ×(1 + clamp(Δ/0,3 volta, −0,09, +0,08)).
 * CORRIDA: 3 voltas, 6 carros; pódio (1º a 3º) conta como vitória. Recorde em localStorage.
 */
import { W, H, F, TAU, addGlow, back, clamp, easeOut, ell, fmtTime, glow, hgrad, lerp, makeCanvas, mod, poly, rgrad, rng, rr, smooth, store, text, vgrad } from './draw.js?v=1';
import { CARS, RIVALS, TRAFFIC, carSprites, drawCar } from './cars.js?v=1';
import { buildCity, FOGS, HAZE, TEX } from './city.js?v=1';

const SEG = 200, RW = 2000, WALL = 2950, DD = 170;
const CX = W / 2, HY = 196, FOC = 300, CAMH = 1120, PY = 432;
const PZ = FOC * CAMH / (PY - HY);      // distância câmera → carro que põe a base dele em PY
const VMAX = 11800, LAPS = 3, FLOOR = 520, CEIL = 2700;
const KMH = 236;                        // velocímetro em v = 1

// entrada, meio, saída, curva, desnível, túnel
const LAYOUT = [
    [30, 60, 30, 0, 0], [40, 50, 40, 3, 1300], [30, 30, 30, -4, -700], [20, 40, 20, 0, 2300], [40, 60, 40, 5, -1200],
    [20, 90, 20, 1.5, -900, 1], [30, 20, 30, -3, 1300], [30, 20, 30, 4, -1500], [40, 40, 40, 0, 2100], [50, 50, 50, 6, -1100],
    [40, 40, 40, -5, 1200], [20, 60, 20, 2.5, -1700], [40, 30, 40, 5, 0], [40, 60, 40, 3, -1100], [30, 40, 30, 0, 0]
];

let shared = null; // cidade e carros são pintados uma vez por sessão

function buildTrack() {
    const segs = [], rnd = rng(88);
    let y = 0;
    for (const [e, h, l, c, dy, tun] of LAYOUT) {
        const n = e + h + l, y0 = y;
        for (let i = 0; i < n; i++) {
            const k = i < e ? (i / e) ** 2 : i < e + h ? 1 : 0.5 + 0.5 * Math.cos((i - e - h) / l * Math.PI);
            const t = (i + 1) / n;
            segs.push({ c: c * k, y0: y, y1: y = y0 + dy * (0.5 - 0.5 * Math.cos(t * Math.PI)), tun: !!tun && i > 12 && i < n - 12, items: [] });
        }
    }
    const N = segs.length;
    // Prédios: blocos de 6 a 14 segmentos por lado, com becos entre eles.
    for (const side of [-1, 1]) {
        const key = side < 0 ? 'bl' : 'br';
        let i = 0;
        while (i < N) {
            const n = Math.min(6 + (rnd() * 9 | 0), N - i), b = { type: rnd() * 6 | 0, floors: 5 + (rnd() * 8 | 0), start: i, off: rnd() * 8 | 0, k: rnd() < 0.18 ? 1.7 : 1 };
            if (rnd() < 0.9) for (let j = 0; j < n; j++) segs[i + j][key] = b;
            if (rnd() < 0.62 && !segs[i].tun) segs[(i + 1) % N].items.push({ t: 'sign', s: side, k: rnd() * 12 | 0, y: 700 + rnd() * 900, h: 2100 + rnd() * 900 });
            i += n + (rnd() < 0.3 ? 2 : 0);
        }
    }
    segs.forEach((s, i) => {
        if (s.tun) return;
        if (i % 22 === 4) s.items.push({ t: 'lamp', s: -1 }); if (i % 22 === 15) s.items.push({ t: 'lamp', s: 1 });
        if (i % 22 === 9 && i % 5) s.items.push({ t: 'palm', s: -1 }); if (i % 22 === 20 && i % 3) s.items.push({ t: 'palm', s: 1 });
    });
    segs[Math.ceil(PZ / SEG) + 6].items.push({ t: 'arch' });
    [180, 640, 1010, 1420].forEach((i, k) => segs[i].items.push({ t: 'gantry', k: k % 3 }));
    // Planta para o minimapa: integra o rumo e distribui o erro de fechamento pela volta.
    const total = segs.reduce((a, s) => a + s.c, 0), map = []; let a = 0, mx = 0, my = 0;
    for (const s of segs) { a += s.c / total * TAU; mx += Math.cos(a); my += Math.sin(a); map.push([mx, my]); }
    map.forEach((p, i) => { p[0] -= mx * (i + 1) / N; p[1] -= my * (i + 1) / N; });
    const xs = map.map(p => p[0]), ys = map.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), sc = 84 / Math.max(x1 - x0, y1 - y0);
    map.forEach(p => { p[0] = (p[0] - (x0 + x1) / 2) * sc; p[1] = (p[1] - (y0 + y1) / 2) * sc; });
    return { segs, N, len: N * SEG, map };
}

const mix = (c, k) => `rgb(${c.map((v, i) => Math.round(lerp(v, HAZE[i], k))).join(',')})`;

export class TurboNoturno {
    constructor({ sound, rumble }) {
        this.sound = sound; this.rumble = rumble;
        shared ||= { city: buildCity(), track: buildTrack(), cars: CARS.map(carSprites), rivals: RIVALS.map(carSprites), traffic: TRAFFIC.map(carSprites) };
        Object.assign(this, shared);
        const fog = n => 1 - Math.exp(-((n / DD) ** 1.5) * 3.4);
        this.fogLv = Array.from({ length: DD + 1 }, (_, n) => clamp(Math.round(fog(n) * FOGS - 0.2), 0, FOGS - 1));
        const ramp = c => Array.from({ length: DD + 1 }, (_, n) => mix(c, fog(n)));
        this.col = { road: [ramp([27, 24, 40]), ramp([31, 28, 46])], walk: [ramp([44, 34, 58]), ramp([50, 39, 66])], line: ramp([226, 218, 240]), curb: [ramp([255, 58, 168]), ramp([53, 224, 255])], base: ramp([14, 10, 22]), wall: [ramp([58, 50, 74]), ramp([66, 57, 84])], roof: [ramp([24, 20, 34]), ramp([28, 24, 40])], light: ramp([255, 226, 170]) };
        const E = DD + 2;
        this.X = new Float64Array(E); this.Y = new Float64Array(E); this.S = new Float64Array(E); this.C = new Float64Array(E);
        this.sparks = Array.from({ length: 90 }, () => ({ l: 0 })); this.si = 0;
        this.rain = Array.from({ length: 46 }, (_, i) => ({ a: i * 2.399, r: (i * 73 % 100) / 100, v: 0.7 + (i * 37 % 60) / 100 }));
        this.keys = {}; this.time = 0; this.engT = 0; this.pick = store.get('turbo-car', 0); this.menu = 0;
        this.save = store.get('turbo', {});
        this.blur = makeCanvas(W / 2, H / 2); this.bg = this.blur.getContext('2d');
        this.setup(true); this.state = 'title'; this.st = 0;
    }

    // ───────────────────────── corrida ─────────────────────────
    setup(demo) {
        const rnd = this.rnd = rng(demo ? 7 : (Math.random() * 1e9) | 0);
        this.demo = demo;
        this.me = { me: true, z: PZ, x: demo ? 0 : 0.5, v: demo ? 0.8 : 0, lap: 0, dist: 0, yaw: 0, spec: CARS[demo ? 0 : this.pick], sp: this.cars[demo ? 0 : this.pick], nitro: 0.4, drift: 0, driftPts: 0, name: 'VOCÊ', kick: 0 };
        this.riv = RIVALS.map((r, i) => ({ z: PZ + (i + 1) * 420, x: i % 2 ? 0.5 : -0.5, tx: i % 2 ? 0.5 : -0.5, v: demo ? 0.75 : 0, sp: this.rivals[i], spec: r, name: r.name, base: 0.82 + i * 0.019, yaw: 0, think: rnd(), dist: 0, fin: 0 }));
        this.trf = Array.from({ length: 26 }, (_, i) => ({ z: PZ + 9000 + i * (this.track.len - 14000) / 26 + rnd() * 2600, x: [-0.75, -0.25, 0.25, 0.75][rnd() * 4 | 0], v: 0.24 + rnd() * 0.14, sp: this.traffic[[0, 1, 2, 3, 4, 0, 2][rnd() * 7 | 0]], yaw: 0 }));
        for (const c of [this.me, ...this.riv]) c.dist = c.z - PZ;
        this.race = { t: 0, lapT: 0, best: null, count: 3.99, done: 0, laps: [] };
        this.msg = null; this.shake = 0; this.skyX = 0; this.place = 6; this.offT = 0; this.crashT = 0; this.skidT = 0; this.skyD = 0;
    }
    say(t, color = '#fff', s = 1.6) { this.msg = { t, color, s, a: 0 }; }
    segAt(z) { return this.track.segs[Math.floor(mod(z, this.track.len) / SEG)]; }
    heightAt(z) { z = mod(z, this.track.len); const s = this.track.segs[Math.floor(z / SEG)]; return lerp(s.y0, s.y1, (z % SEG) / SEG); }
    spark(x, y, n, kind) {
        for (let i = 0; i < n; i++) { const p = this.sparks[this.si = (this.si + 1) % 90]; p.x = x + (Math.random() - 0.5) * 14; p.y = y; p.kind = kind; p.l = p.L = kind ? 0.7 : 0.45; p.vx = kind ? (x < CX ? -1 : 1) * (20 + Math.random() * 110) : (Math.random() - 0.5) * 420; p.vy = kind ? -30 - Math.random() * 40 : -80 - Math.random() * 240; p.r = kind ? 9 + Math.random() * 8 : 2; }
    }

    drivePlayer(dt) {
        const m = this.me, r = this.race, k = this.keys, seg = this.segAt(m.z), running = r.count <= 0;
        let steer, gas, brake, nitro;
        if (this.demo || r.done) { // piloto automático: antecipa a curva e mira a faixa livre
            const look = this.segAt(m.z + 2600);
            if (!m.tx || (this.time * 3 | 0) !== m.tk) { m.tk = this.time * 3 | 0; m.tx = clamp(-look.c * 0.07 + this.dodge(m, 4200), -0.8, 0.8); }
            const want = clamp((m.tx - m.x) * 3 + seg.c * m.v * 0.2, -1, 1); steer = want; gas = !(Math.abs(seg.c) > 4.4 && m.v > 0.84); brake = false; nitro = false;
        } else { steer = (k.right ? 1 : 0) - (k.left ? 1 : 0); gas = k.a; brake = k.b; nitro = k.up || k.x || k.r; }
        if (!running) { gas = 0; brake = 0; steer = 0; nitro = 0; }
        const off = Math.abs(m.x) > 1, spec = m.spec;
        // vácuo
        m.draft = 0; for (const c of this.riv) { const d = mod(c.z - m.z + this.track.len / 2, this.track.len) - this.track.len / 2; if (d > 300 && d < 2600 && Math.abs(c.x - m.x) < 0.28) m.draft = 1; }
        // derrapagem
        if (!m.drift && brake && steer && m.v > 0.5 && !off) { m.drift = steer; m.driftT = 0; m.driftPts = 0; }
        if (m.drift) { m.driftT += dt; m.driftPts += dt * 220 * m.v; if (steer !== m.drift) m.hold = (m.hold || 0) + dt; else m.hold = 0; if (m.hold > 0.14 || m.v < 0.38 || off) { if (m.driftPts > 120) this.say(`DERRAPAGEM +${Math.round(m.driftPts)}`, '#6dff7a', 1); m.drift = 0; m.hold = 0; } }
        const boosting = nitro && m.nitro > 0.01 && gas;
        if (boosting && !m.boost) { this.sound('boost'); this.rumble(120); }
        m.boost = boosting; m.nitro = clamp(m.nitro + dt * (boosting ? -0.3 : (m.drift ? 0.22 : 0) + (m.draft ? 0.05 : 0) + 0.008));
        const top = (off ? 0.42 : spec.top) * (boosting ? 1.24 : 1) * (m.draft ? 1.06 : 1);
        if (gas && m.v < top) m.v += dt * 0.46 * spec.acc * (boosting ? 2.4 : 1) * Math.max(0.04, 1 - (m.v / top) ** 2);
        else if (m.v > top) m.v -= dt * (off ? 0.9 : 0.25);
        if (!gas) m.v -= dt * 0.16; if (brake && !m.drift) m.v -= dt * 1.1; if (m.drift) m.v -= dt * 0.06;
        m.v = Math.max(0, m.v);
        const grip = spec.grip * (m.drift ? 1.5 : 1);
        m.steer = lerp(m.steer || 0, steer, 1 - Math.exp(-dt * 11));
        m.x += dt * (m.steer * 2.1 * Math.min(m.v, 1) * grip - seg.c * m.v * m.v * 0.42 + m.kick); m.kick *= Math.exp(-dt * 5);
        m.yaw = lerp(m.yaw, clamp(m.steer * 0.42 + (m.drift ? m.drift * 0.6 : 0) + seg.c * 0.02, -1, 1), 1 - Math.exp(-dt * 8));
        // limites da rua
        if (off && m.v > 0.1) { this.shake = Math.max(this.shake, 1.6); this.offT += dt; if (this.offT > 0.22) { this.offT = 0; this.rumble(25); } }
        if (Math.abs(m.x) > 1.3) { const s = Math.sign(m.x); m.x = s * 1.3; m.v *= Math.exp(-dt * 0.6 * 1.0); m.kick = -s * 0.5; this.spark(CX + s * 74, PY - 20, 3, 0); if (!this.wall && m.v > 0.25) { this.sound('crash', { gain: 0.6 }); this.rumble(110); this.shake = 7; m.v *= 0.8; } else if (this.skidT <= 0 && m.v > 0.15) { this.sound('skid', { gain: 0.4 }); this.rumble(30); this.shake = 2.5; this.skidT = 0.3; } this.wall = true; } else if (Math.abs(m.x) < 1.15) this.wall = false;
        // guincho de pneu
        this.skidT -= dt; if ((m.drift || (brake && m.v > 0.35) || (Math.abs(seg.c) > 4 && m.v > 0.92 && Math.abs(steer))) && this.skidT <= 0) { this.sound('skid', { gain: m.drift ? 1 : 0.5 }); this.skidT = 0.28; }
        if (m.drift) this.spark(CX + (Math.random() < 0.5 ? -56 : 56) - m.yaw * 10, PY - 4, 1, 1);
        this.advance(m, dt);
        this.skyX += seg.c * m.v * dt * 26;
        this.hit(m);
    }

    /** Desvio lateral sugerido se houver carro mais lento adiante. */
    dodge(c, range) {
        const L = this.track.len; let best = c.x, near = range;
        const all = this.all;
        for (const o of all) { if (o === c || o.v > c.v + 0.02) continue; const d = mod(o.z - c.z, L); if (d < near && Math.abs(o.x - best) < 0.42) { near = d; best = o.x > 0 ? o.x - 0.55 : o.x + 0.55; } }
        return best;
    }

    advance(c, dt) { const d = c.v * VMAX * dt; c.z += d; c.dist += d; }

    driveRival(c, dt) {
        const L = this.track.len, seg = this.segAt(c.z), run = this.race.count <= 0;
        c.think -= dt; if (c.think <= 0) { c.think = 0.22 + this.rnd() * 0.2; c.tx = clamp(this.dodge(c, 6200) - this.segAt(c.z + 2000).c * 0.02, -0.82, 0.82); }
        const rubber = 1 + clamp((this.me.dist - c.dist) / (L * 0.3), -0.09, 0.08);
        const target = run ? c.base * rubber * (1 - Math.abs(seg.c) * 0.012) * (c.fin ? 0.75 : 1) : 0;
        c.v += clamp(target - c.v, -0.7 * dt, 0.36 * dt * (1.15 - c.v * 0.6));
        const dx = clamp(c.tx - c.x, -0.95 * dt * Math.min(1, c.v * 2), 0.95 * dt * Math.min(1, c.v * 2)); c.x += dx;
        c.yaw = lerp(c.yaw, clamp(dx / dt * 0.55 + seg.c * 0.07, -1, 1), 1 - Math.exp(-dt * 6));
        for (const o of this.trf) { const d = mod(o.z - c.z, L); if (d < 420 && Math.abs(o.x - c.x) < 0.3 && c.v > o.v) { c.v = Math.max(o.v, c.v - dt * 1.5); c.x += (c.x >= o.x ? 1 : -1) * dt * 1.8; } }
        this.advance(c, dt);
        if (!c.fin && c.dist >= L * LAPS) c.fin = this.race.t;
    }

    hit(m) {
        const L = this.track.len;
        for (const o of this.all) {
            if (o === m) continue;
            const d = mod(o.z - m.z + L / 2, L) - L / 2, dx = o.x - m.x, wide = o.sp.spec.kind === 'bus' ? 0.36 : 0.33;
            if (Math.abs(d) > 430 || Math.abs(dx) > wide) continue;
            if (d > 120 && m.v > o.v) { // batida por trás: troca de quantidade de movimento, com perda
                const force = m.v - o.v; m.v = Math.max(0, o.v - force * 0.25); if (!o.sp.spec.kind) o.v = Math.min(1.1, o.v + force * 0.4);
                m.kick = -Math.sign(dx || 1) * 1.3 * Math.min(1, force * 2); this.bang(force, CX + dx * 300, PY - 40);
            } else if (Math.abs(d) <= 330) { const s = Math.sign(dx || 1); m.kick -= s * 1.5; o.x = clamp(o.x + s * 0.06, -0.95, 0.95); m.v *= 0.985; if (this.crashT <= 0) this.bang(0.14, CX + s * 78, PY - 34); }
        }
        this.crashT -= 1 / 60;
    }
    bang(force, x, y) { if (this.demo || this.crashT > 0) return; this.sound('crash', { gain: clamp(0.35 + force) }); this.rumble(60 + force * 200); this.shake = 4 + force * 14; this.spark(x, y, 10 + force * 20 | 0, 0); this.crashT = 0.35; if (this.me.drift) this.me.drift = 0; }

    step(dt) {
        const r = this.race, L = this.track.len, m = this.me;
        this.all = this.all && this.allOf === m ? this.all : (this.allOf = m, [m, ...this.riv, ...this.trf]);
        if (r.count > 0) {
            const a = Math.ceil(r.count); r.count -= dt; const b = Math.ceil(r.count);
            if (!this.demo) { if (b < a && b > 0) { this.sound('count', { n: b }); this.say(String(b), '#ffd23a', 0.95); } if (r.count <= 0) { this.sound('go'); this.say('VAI!', '#6dff7a', 1.1); this.rumble(80); } }
            else r.count = 0;
        } else { r.t += dt; r.lapT += dt; }
        this.drivePlayer(dt);
        for (const c of this.riv) this.driveRival(c, dt);
        for (const c of this.trf) if (r.count <= 0) { c.z += c.v * VMAX * dt; }
        this.place = 1 + this.riv.filter(c => c.dist > m.dist).length;
        const lap = Math.floor(m.dist / L);
        if (lap > m.lap && !this.demo && !r.done) {
            m.lap = lap; r.laps.push(r.lapT); r.best = Math.min(r.best ?? 1e9, r.lapT); r.lapT = 0; this.sound('checkpoint');
            if (lap >= LAPS) this.finish(); else this.say(lap === LAPS - 1 ? 'ÚLTIMA VOLTA!' : `VOLTA ${lap + 1}`, '#35e0ff', 1.8);
        }
        if (r.done) { r.done += dt; if (r.done > 3.4 && this.state === 'race') { this.state = 'result'; this.st = 0; this.engineOff(); } }
        this.shake = Math.max(0, this.shake - dt * 14);
        for (const p of this.sparks) if (p.l > 0) { p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (!p.kind) p.vy += 760 * dt; }
        if (this.msg && (this.msg.a += dt) > this.msg.s) this.msg = null;
    }

    finish() {
        const r = this.race, m = this.me, L = this.track.len * LAPS;
        r.done = 0.001; r.place = this.place; r.total = r.t;
        // Quem ainda está na pista recebe tempo estimado pela distância que falta.
        r.table = [{ name: 'VOCÊ', t: r.t, me: true }, ...this.riv.map(c => ({ name: c.name, t: c.fin || r.t + (L - c.dist) / (Math.max(0.5, c.base) * VMAX) }))].sort((a, b) => a.t - b.t);
        const s = this.save; r.record = !s.best || r.t < s.best; r.lapRecord = !s.lap || r.best < s.lap;
        if (r.record) s.best = r.t; if (r.lapRecord) s.lap = r.best; if (!s.place || r.place < s.place) s.place = r.place; s.races = (s.races || 0) + 1; if (r.place === 1) s.wins = (s.wins || 0) + 1;
        store.set('turbo', s);
        this.say(r.place === 1 ? 'VITÓRIA!' : `CHEGADA: ${r.place}º`, r.place <= 3 ? '#ffd23a' : '#ff8a8a', 3.4);
        this.sound(r.place <= 3 ? 'powerup' : 'gameOver'); m.drift = 0; m.boost = false;
    }

    // ───────────────────────── controle ─────────────────────────
    pad(b, down) {
        this.keys[b] = down; if (!down) return;
        const mv = () => this.sound('uiMove'), ok = () => this.sound('uiOk');
        if (this.state === 'title') { if (b === 'start' || b === 'a') { ok(); this.state = 'select'; this.st = 0; } }
        else if (this.state === 'select') {
            if (b === 'left' || b === 'right') { this.pick = mod(this.pick + (b === 'left' ? -1 : 1), CARS.length); this.st = 0.2; mv(); }
            if (b === 'b' || b === 'select') { this.state = 'title'; this.st = 0; ok(); }
            if ((b === 'a' || b === 'start') && this.st > 0.15) { ok(); store.set('turbo-car', this.pick); this.setup(false); this.state = 'race'; this.st = 0; this.keys = {}; }
        } else if (this.state === 'race') {
            if (b === 'start' && !this.race.done) { this.state = 'pause'; this.menu = 0; ok(); this.engineOff(); } else if (b === 'select') this.quit();
        } else if (this.state === 'pause') {
            if (b === 'start') { this.state = 'race'; ok(); } if (b === 'select') this.quit();
            if (b === 'up' || b === 'down') { this.menu = mod(this.menu + (b === 'up' ? -1 : 1), 3); mv(); }
            if (b === 'a') { ok(); this.keys = {}; if (this.menu === 0) this.state = 'race'; else if (this.menu === 1) { this.setup(false); this.state = 'race'; } else this.quit(); }
        } else if (this.state === 'result' && this.st > 0.8 && (b === 'a' || b === 'start' || b === 'select' || b === 'b')) { ok(); if (b === 'a' || b === 'start') { this.state = 'select'; this.setup(true); this.st = 0; } else this.quit(); }
    }
    quit() { this.engineOff(); this.sound('uiOk'); this.setup(true); this.state = 'title'; this.st = 0; }
    engineOff() { if (this.engOn) { this.engOn = false; this.sound('engine', { rpm: 0, on: false }); } }
    suspend() { this.keys = {}; if (this.state === 'race' && !this.race.done) { this.state = 'pause'; this.menu = 0; } this.engineOff(); }
    dispose() { this.engineOff(); }

    /** Cinco marchas: o giro sobe dentro de cada faixa de velocidade e cai na troca. */
    gear() { const v = this.me.v, lim = [0, 0.2, 0.38, 0.57, 0.77, 1.3]; let g = 1; while (g < 5 && v > lim[g]) g++; const r = clamp((v - lim[g - 1]) / ((g === 5 ? 1.02 : lim[g]) - lim[g - 1])); return { g: v < 0.01 ? 'N' : g, rpm: g === 1 ? 0.16 + r * 0.8 : 0.42 + r * 0.55 }; }

    update(dt) {
        this.time += dt; this.st += dt;
        if (this.state === 'race') {
            for (let left = dt; left > 1e-5; left -= 1 / 60) this.step(Math.min(left, 1 / 60));
            this.engT -= dt; if (this.engT <= 0 && this.state === 'race') { this.engT = 0.05; this.engOn = true; const idle = this.race.count > 0 && this.keys.a ? 0.5 + 0.25 * Math.sin(this.time * 9) : 0; this.sound('engine', { rpm: clamp(Math.max(this.gear().rpm, idle) + (this.me.boost ? 0.08 : 0)), on: true }); }
        } else if (this.state === 'title' || this.state === 'result') this.step(Math.min(dt, 1 / 30));
    }

    // ───────────────────────── desenho ─────────────────────────
    draw(g) {
        if (this.state === 'select') return this.drawSelect(g);
        this.drawWorld(g);
        if (this.state === 'title') this.drawTitle(g);
        else if (this.state === 'result') this.drawResult(g);
        else { this.drawHud(g); if (this.state === 'pause') this.drawPause(g); }
    }

    drawWorld(g) {
        const { segs, N, len } = this.track, city = this.city, col = this.col, X = this.X, Y = this.Y, S = this.S, C = this.C, m = this.me;
        const camZ = mod(m.z - PZ, len), base = Math.floor(camZ / SEG), frac = (camZ % SEG) / SEG;
        const foc = FOC * (1 - (this.fov = lerp(this.fov || 0, m.boost ? 0.12 : 0, 0.1)));
        const camX = m.x * RW, camY = this.heightAt(m.z) + CAMH;
        g.save();
        if (this.shake > 0.05) g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);

        // céu e silhuetas, em velocidades diferentes
        g.drawImage(city.sky, 0, 0);
        const wrap = (im, off, y) => { const o = mod(off, city.SKYW); g.drawImage(im, -o, y); if (o > city.SKYW - W) g.drawImage(im, city.SKYW - o, y); };
        wrap(city.clouds, this.skyX * 0.4 + this.time * 3, 8); wrap(city.skyline[0], this.skyX * 0.7, HY - 158); wrap(city.skyline[1], this.skyX, HY - 156);
        g.fillStyle = vgrad(g, HY - 60, HY + 16, 'rgba(255,90,150,0)', 'rgba(255,110,160,.55)'); g.fillRect(-10, HY - 60, W + 20, 76);
        g.fillStyle = col.road[0][DD]; g.fillRect(-10, HY + 12, W + 20, H);

        // projeção das bordas, da câmera para o fundo; C guarda a linha de corte das lombadas
        let x = 0, dx = -segs[base].c * frac, clip = H + 20;
        for (let i = 0; i <= DD; i++) {
            const s = segs[(base + i) % N]; let z = (i - frac) * SEG, wy = s.y0;
            if (z < 70) { const k = (70 - z) / SEG; z = 70; wy = lerp(s.y0, s.y1, clamp(k)); }
            const sc = foc / z; S[i] = sc; X[i] = CX + (x - camX) * sc; Y[i] = HY + (camY - wy) * sc; C[i] = clip; if (Y[i] < clip) clip = Y[i];
            x += dx; dx += s.c;
        }
        const quad = (a, b, c, d, e, f) => { g.beginPath(); g.moveTo(a, e); g.lineTo(b, e); g.lineTo(d, f); g.lineTo(c, f); g.closePath(); g.fill(); };

        // passo 1: chão, da distância para perto
        for (let i = DD - 1; i >= 0; i--) {
            const y1 = Y[i], y2 = Y[i + 1]; if (y2 >= y1 || y2 >= C[i + 1] + 0.5 && i > 0 && y2 > C[i]) continue;
            const idx = (base + i) % N, x1 = X[i], x2 = X[i + 1], r1 = RW * S[i], r2 = RW * S[i + 1], alt = (idx >> 2) & 1, yb = y1 + 1;
            g.fillStyle = col.walk[alt][i]; g.fillRect(-10, y2, W + 20, y1 - y2 + 1);
            g.fillStyle = col.road[alt][i]; quad(x1 - r1, x1 + r1, x2 - r2, x2 + r2, yb, y2);
            g.fillStyle = col.curb[(idx >> 3) & 1][i]; const e1 = r1 * 1.045, e2 = r2 * 1.045; quad(x1 - e1, x1 - r1, x2 - e2, x2 - r2, yb, y2); quad(x1 + r1, x1 + e1, x2 + r2, x2 + e2, yb, y2);
            if (i < 120) {
                g.fillStyle = col.line[i];
                const l1 = r1 * 0.012, l2 = r2 * 0.012;
                for (const k of [-0.96, 0.96]) quad(x1 + k * r1 - l1, x1 + k * r1 + l1, x2 + k * r2 - l2, x2 + k * r2 + l2, yb, y2);
                if (idx % 6 < 3) for (const k of [-0.5, 0, 0.5]) quad(x1 + k * r1 - l1, x1 + k * r1 + l1, x2 + k * r2 - l2, x2 + k * r2 + l2, yb, y2);
                if (idx === Math.ceil(PZ / SEG) + 6) for (let k = 0; k < 16; k++) { g.fillStyle = k % 2 ? '#f0f0f4' : '#101014'; const a = -1 + k / 8; quad(x1 + a * r1, x1 + (a + 0.125) * r1, x2 + a * r2, x2 + (a + 0.125) * r2, yb, y2); }
            }
        }
        // brilho do céu no asfalto molhado
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = vgrad(g, HY, HY + 170, 'rgba(255,90,150,.30)', 'rgba(120,50,160,.10)', 'rgba(0,0,0,0)'); g.fillRect(-10, HY, W + 20, 190);

        // passo 2: poças de luz e reflexos alongados
        const smear = (c, sx, sy, w, h, a) => { g.globalAlpha = a; g.drawImage(city.smears[c], sx - w / 2, sy, w, h); };
        for (let i = DD - 50; i >= 2; i--) {
            const idx = (base + i) % N, s = segs[idx]; if (Y[i] > C[i] + 2) continue;
            const sc = S[i], fade = 1 - i / DD, y = Y[i], shim = 0.8 + 0.2 * Math.sin(idx * 7 + this.time * 9);
            for (const it of s.items) {
                if (it.t === 'lamp') { const lx = X[i] + it.s * (RW + 260 - 1100) * sc; g.globalAlpha = fade * 0.8; g.drawImage(city.pool, lx - 1700 * sc, y - 330 * sc * 0.6, 3400 * sc, 660 * sc * 0.7); smear(6, lx, y, 420 * sc, 1500 * sc, fade * 0.75 * shim); }
                else if (it.t === 'sign') { const lx = X[i] + it.s * (WALL - 420) * sc; smear(city.signs[it.k].c, lx, y, 900 * sc, 2000 * sc, fade * 0.75 * shim); smear(city.signs[it.k].c, X[i] + it.s * RW * 0.72 * sc, y, 700 * sc, 1500 * sc, fade * 0.4 * shim); }
            }
            if (!s.tun && idx % 3 === 0) { const b1 = s.bl, b2 = s.br; if (b1) smear(b1.type, X[i] - WALL * 0.9 * sc, y, 620 * sc, 1300 * sc, fade * 0.45); if (b2) smear(b2.type, X[i] + WALL * 0.9 * sc, y, 620 * sc, 1300 * sc, fade * 0.45); }
            if (s.tun && idx % 6 === 0) { smear(6, X[i], y, 900 * sc, 1500 * sc, fade * 0.6); }
        }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

        // carros por segmento
        const lists = this.byseg ||= Array.from({ length: DD + 1 }, () => []); for (const l of lists) l.length = 0;
        for (const c of this.all || [m, ...this.riv, ...this.trf]) { if (c === m) continue; const rel = mod(c.z - camZ, len); if (rel > 90 && rel < (DD - 2) * SEG) { c.rel = rel; lists[Math.floor(rel / SEG + frac)].push(c); } }
        const pseg = Math.floor(PZ / SEG + frac); let meDrawn = false;

        // passo 3: prédios, placas e carros, do fundo para perto
        for (let i = DD - 2; i >= 0; i--) {
            const idx = (base + i) % N, s = segs[idx], sc = S[i], sc2 = S[i + 1], cl = C[i + 1];
            const hidden = Y[i + 1] > cl + 0.5 && i > 2;
            if (hidden) { g.save(); g.beginPath(); g.rect(-20, -20, W + 40, cl + 20); g.clip(); }
            if (s.tun) this.drawTunnel(g, i, idx, s); else { if (s.bl) this.facade(g, i, idx, s.bl, -1); if (s.br) this.facade(g, i, idx, s.br, 1); }
            const it0 = s.items;
            for (let q = 0; q < it0.length; q++) this.drawItem(g, it0[q], i, sc);
            const L = lists[i]; if (L.length > 1) L.sort((a, b) => b.rel - a.rel);
            for (const c of L) { if (i === pseg && !meDrawn && c.rel < PZ) { this.drawMe(g); meDrawn = true; } const k = clamp((c.rel - (i - frac) * SEG) / SEG), cs = foc / c.rel, cx = lerp(X[i], X[i + 1], (cs - sc) / (sc2 - sc || 1)) + c.x * RW * cs, cy = lerp(Y[i], Y[i + 1], (cs - sc) / (sc2 - sc || 1)); this.drawOther(g, c, cx, cy, cs, i, k); }
            if (hidden) g.restore();
            if (i === pseg && !meDrawn) { this.drawMe(g); meDrawn = true; }
        }

        // chuva fina que foge do ponto de fuga
        g.strokeStyle = `rgba(190,205,255,${0.13 + m.v * 0.12})`; g.lineWidth = 1.2; g.beginPath();
        if (!segs[(base + 8) % N].tun) for (const r of this.rain) { const k = mod(r.r + this.time * r.v * (0.5 + m.v), 1), d0 = 30 + k * k * 480, d1 = d0 + 6 + 34 * k * m.v, ca = Math.cos(r.a), sa = Math.sin(r.a) * 0.8; g.moveTo(CX + ca * d0, HY + sa * d0); g.lineTo(CX + ca * d1, HY + sa * d1); }
        g.stroke();
        for (const p of this.sparks) if (p.l > 0) { const k = p.l / p.L; if (!p.kind) { g.strokeStyle = `rgba(255,${150 + k * 100 | 0},${k * 160 | 0},${k})`; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); g.stroke(); } }
        g.restore();
        // Nitro: soma do quadro anterior ampliado a partir do ponto de fuga (desfoque radial).
        if (m.boost || this.fov > 0.02) {
            g.globalAlpha = 0.4 * clamp(this.fov / 0.1) * smooth(0.3, 0.7, m.v); const z = 1.05; g.drawImage(this.blur, CX - CX * z, HY - HY * z, W * z, H * z); g.globalAlpha = 1;
            this.bg.drawImage(g.canvas, 0, 0, W / 2, H / 2);
            this.drawMe(g, true);
        } else this.bg.drawImage(g.canvas, 0, 0, W / 2, H / 2);
        const vg = this.vig ||= rgrad(g, CX, H * 0.5, 240, 430, 'rgba(0,0,0,0)', 'rgba(4,0,14,.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }

    /** Fachada em fatias verticais: cada uma é estreita o bastante para o degrau não passar de ~2 px. */
    facade(g, i, idx, b, side) {
        // Longe, 2 a 4 segmentos cabem em um pixel: desenha um a cada `jump`.
        const jump = i > 96 ? 4 : i > 54 ? 2 : 1, start = idx === b.start && i > 0; if (i % jump && !start) return;
        const j = Math.min(DD, i + (i % jump ? 1 : jump)), S = this.S, sc = S[i], sc2 = S[j]; const x1 = this.X[i] + side * WALL * sc, x2 = this.X[j] + side * WALL * sc2;
        if (side < 0 ? x2 < -4 : x2 > W + 4) return;
        const y1 = this.Y[i], y2 = this.Y[j], hu = b.floors * FLOOR * b.k, h1 = hu * sc, h2 = hu * sc2;
        const tex = this.city.facades[b.type][this.fogLv[i]], cell = TEX.cell, sh = b.floors * cell, sy = TEX.rows * cell - sh, u0 = ((idx - b.start + b.off) % TEX.cols) * cell;
        const vis = Math.min(h1, 340) / h1, wide = Math.abs(x2 - x1), n = clamp(Math.ceil(Math.min(Math.max(Math.abs(h1 - h2) * vis / 1.6, wide / 12), wide / 2.4)), 1, 26);
        for (let k = 0; k < n; k++) {
            const a = k / n, c = (k + 1) / n, xa = lerp(x1, x2, a), xb = lerp(x1, x2, c); if (Math.max(xa, xb) < 0 || Math.min(xa, xb) > W) continue;
            const mid = (a + c) / 2, y = lerp(y1, y2, mid), h = lerp(h1, h2, mid), L = Math.min(xa, xb) - 0.4;
            const ua = side < 0 ? a : 1 - c; // o lado direito lê a textura espelhada
            g.drawImage(tex, u0 + ua * cell, sy, cell / n, sh, L, y - h, Math.abs(xb - xa) + 0.9, h + 1.5);
        }
        if (start) { // face voltada para a câmera, no começo do bloco
            const w = 2600 * sc, fx = side < 0 ? x1 - w : x1; if (side < 0 ? x1 > 0 : x1 < W) g.drawImage(this.city.fronts[b.type][this.fogLv[i]], 0, sy, TEX.cols * cell, sh, fx, y1 - h1, w, h1 + 1);
        }
    }

    drawTunnel(g, i, idx, s) {
        const { S, X, Y, col } = this, a = S[i], b = S[i + 1], w = RW + 420, alt = (idx >> 1) & 1;
        const xl1 = X[i] - w * a, xl2 = X[i + 1] - w * b, xr1 = X[i] + w * a, xr2 = X[i + 1] + w * b, y1 = Y[i] + 1, y2 = Y[i + 1], t1 = Y[i] - CEIL * a, t2 = Y[i + 1] - CEIL * b;
        const q = (...p) => { poly(g, p); g.fill(); };
        g.fillStyle = col.wall[alt][i]; q(-20, y1, xl1, y1, xl2 + 0.5, y2, xl2 + 0.5, t2, xl1, t1, -20, t1); q(W + 20, y1, xr1, y1, xr2 - 0.5, y2, xr2 - 0.5, t2, xr1, t1, W + 20, t1);
        g.fillStyle = col.roof[alt][i]; q(xl1, t1 - 1, xr1, t1 - 1, xr2, t2 + 1, xl2, t2 + 1);
        // frisos: azulejo claro e faixa de neon nas paredes
        const band = (h0, h1, c) => { g.fillStyle = c; q(xl1, Y[i] - h0 * a, xl2, Y[i + 1] - h0 * b, xl2, Y[i + 1] - h1 * b, xl1, Y[i] - h1 * a); q(xr1, Y[i] - h0 * a, xr2, Y[i + 1] - h0 * b, xr2, Y[i + 1] - h1 * b, xr1, Y[i] - h1 * a); };
        band(620, 700, col.curb[1][i]); band(1900, 1960, col.curb[0][i]);
        if (idx % 6 < 3) { g.fillStyle = col.light[i]; for (const k of [-0.5, 0.5]) { const c1 = X[i] + k * RW * a, c2 = X[i + 1] + k * RW * b; q(c1 - 170 * a, t1 + 1, c1 + 170 * a, t1 + 1, c2 + 170 * b, t2 + 1, c2 - 170 * b, t2 + 1); } }
        const prev = this.track.segs[mod(idx - 1, this.track.N)];
        if (!prev.tun && i > 0) { // boca do túnel
            const top = Y[i] - 5200 * a; g.fillStyle = col.roof[1][i]; g.beginPath(); g.rect(-20, top, W + 40, y1 - top); g.moveTo(xl1, y1); g.lineTo(xl1, t1); g.lineTo(xr1, t1); g.lineTo(xr1, y1); g.closePath(); g.fill('evenodd');
            g.strokeStyle = col.curb[0][i]; g.lineWidth = Math.max(1, 90 * a); g.beginPath(); g.moveTo(xl1, y1); g.lineTo(xl1, t1); g.lineTo(xr1, t1); g.lineTo(xr1, y1); g.stroke();
            text(g, 'TÚNEL DA SERRA', X[i], Y[i] - 3300 * a, { size: Math.max(1, 620 * a), font: F.heavy, weight: 'normal', align: 'center', fill: col.light[i] });
        }
    }

    drawItem(g, it, i, sc) {
        // Some ao cruzar o carro, para o objeto não tapar a câmera.
        const x = this.X[i], y = this.Y[i], city = this.city, fade = clamp(1.25 - i / DD * 1.2) * smooth(700, 1500, FOC / sc); if (fade < 0.01) return;
        if (it.t === 'sign') { const s = city.signs[it.k], h = it.h * sc * (s.im.height / 260), w = h * s.im.width / s.im.height, sx = x + it.s * (WALL - 430) * sc, sy = y - it.y * sc - h; if (sx + w < -20 || sx - w > W + 20) return; g.globalAlpha = fade; g.fillStyle = '#0c0914'; g.fillRect(it.s > 0 ? sx + w / 2 : sx - w / 2 - 200 * sc, sy + h * 0.2, 200 * sc, 40 * sc); g.drawImage(s.im, sx - w / 2, sy, w, h); g.globalCompositeOperation = 'lighter'; addGlow(g, city.NEONS[s.c], sx, sy + h / 2, h * 0.75, fade * 0.42); g.globalCompositeOperation = 'source-over'; }
        else if (it.t === 'lamp') { const h = 2900 * sc, w = h * 150 / 256, px = x + it.s * (RW + 330) * sc; g.save(); g.globalAlpha = Math.min(1, fade * 1.6); g.translate(px, y - h); g.scale(-it.s, 1); g.drawImage(city.lamp, -w * 0.12, 0, w, h); g.restore(); g.globalCompositeOperation = 'lighter'; addGlow(g, '#ffd9a0', px - it.s * w * 0.6, y - h * 0.9, 520 * sc, fade); g.globalCompositeOperation = 'source-over'; }
        else if (it.t === 'palm') { const h = 2700 * sc, w = h * 2 / 3, px = x + it.s * (RW + 480) * sc; g.globalAlpha = fade; g.drawImage(city.palm, px - w / 2, y - h, w, h); g.globalAlpha = 1; }
        else { const im = it.t === 'arch' ? city.arch : city.gantries[it.k], w = (RW * 2 + 1100) * sc, h = w * im.height / im.width * 1.25; if (h > H * 2.4) return; g.globalAlpha = clamp(fade * 1.2); g.drawImage(im, x - w / 2, y - h, w, h); g.globalAlpha = 1; }
        g.globalAlpha = 1;
    }

    drawOther(g, c, x, y, sc, i, k) {
        const spec = c.sp.spec, w = 1290 * sc, u = w / 300; if (x + w < 0 || x - w > W) return;
        if (spec.neon) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.7; g.drawImage(glow(spec.neon), x - w * 0.55, y - w * 0.1, w * 1.1, w * 0.24); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
        // Guinada aparente = guinada própria + ângulo pelo desvio em relação ao centro da tela.
        drawCar(g, c.sp, x, y, w, clamp(c.yaw - (x - CX) / 900, -1, 1), i < 40 ? 0.22 : 0);
        g.globalCompositeOperation = 'lighter';
        for (const [lx, ly] of c.sp.lamps) addGlow(g, '#ff2b2b', x + lx * u, y - ly * u, 24 * u + 2, 0.75);
        if (i < 90) { g.globalAlpha = 0.5; g.drawImage(this.city.smears[7], x - w * 0.34, y, w * 0.2, w * 0.6); g.drawImage(this.city.smears[7], x + w * 0.14, y, w * 0.2, w * 0.6); g.globalAlpha = 1; }
        g.globalCompositeOperation = 'source-over';
        if (!spec.kind && !this.demo && i > 5 && i < 60) text(g, c.name, x, y - w * 0.46, { size: clamp(w * 0.13, 9, 17), align: 'center', font: F.cond, fill: spec.neon });
    }

    /** Fumaça dos pneus: sprites macios que crescem e somem atrás do carro. */
    drawSmoke(g) {
        for (const p of this.sparks) if (p.kind && p.l > 0) { const k = p.l / p.L, r = p.r * (4.2 - k * 2.6); g.globalAlpha = k * 0.75; g.drawImage(this.city.puff, p.x - r, p.y - r * 0.8, r * 2, r * 1.6); }
        g.globalAlpha = 1;
    }

    drawMe(g, again) {
        const m = this.me, w = 270, u = w / 300, bob = Math.sin(this.time * 41) * 0.7 * m.v, y = PY + bob, x = CX - m.yaw * 6, roll = -m.yaw * 0.028 - (m.drift ? m.drift * 0.03 : 0), brake = !this.demo && (this.keys.b || m.drift) && this.state === 'race';
        if (!again) this.drawSmoke(g);
        g.save(); g.translate(x, y); g.rotate(roll); g.translate(-x, -y);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = again ? 0.3 : 0.95; g.drawImage(glow(m.spec.neon), x - 180, y - 34, 360, 74); g.globalAlpha = 0.4; g.drawImage(this.city.smears[7], x - 82, y, 46, 48); g.drawImage(this.city.smears[7], x + 36, y, 46, 48); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        drawCar(g, m.sp, x, y, w, m.yaw, 0.26);
        g.globalCompositeOperation = 'lighter';
        for (const [lx, ly] of m.sp.lamps) addGlow(g, '#ff2b2b', x + lx * u, y - ly * u, brake ? 34 : 17, brake ? 1 : 0.6);
        if (m.boost) for (const ex of [-68, 68]) { const fl = 0.8 + Math.random() * 0.5; addGlow(g, '#4fb8ff', x + ex * u, y - 14 * u, 30 * fl, 1); addGlow(g, '#ffb04a', x + ex * u, y - 12 * u, 17 * fl, 1); }
        g.globalCompositeOperation = 'source-over'; g.restore();
    }

    // ───────────────────────── telas ─────────────────────────
    drawHud(g) {
        const m = this.me, r = this.race, pl = r.done ? r.place : this.place;
        // posição
        g.fillStyle = this.hudBg ||= vgrad(g, 0, 124, 'rgba(8,2,20,.66)', 'rgba(8,2,20,.42)', 'rgba(8,2,20,0)'); g.fillRect(0, 0, W, 124);
        text(g, String(pl), 38, 92, { size: 74, font: F.heavy, weight: 'normal', italic: true, fill: pl === 1 ? '#ffd23a' : '#fff', stroke: 'rgba(8,2,20,.85)', lw: 9 }); text(g, 'º', 84, 56, { size: 30, font: F.heavy, weight: 'normal', italic: true, stroke: 'rgba(8,2,20,.85)', lw: 6 }); text(g, '/6', 86, 90, { size: 26, font: F.heavy, weight: 'normal', italic: true, fill: '#d9cfee', stroke: 'rgba(8,2,20,.85)', lw: 6 });
        // tempo e volta
        const lap = Math.min(LAPS, m.lap + 1); text(g, `VOLTA ${lap}/${LAPS}`, 604, 48, { size: 25, font: F.heavy, weight: 'normal', italic: true, align: 'right', stroke: 'rgba(8,2,20,.85)', lw: 6 }); text(g, fmtTime(r.done ? r.total : r.t), 604, 76, { size: 24, font: F.mono, align: 'right', fill: '#ffe9a8', stroke: 'rgba(8,2,20,.85)', lw: 5 }); if (r.best) text(g, `melhor ${fmtTime(r.best)}`, 604, 97, { size: 14, font: F.mono, align: 'right', fill: '#bfeaff', stroke: 'rgba(8,2,20,.85)', lw: 4 });
        // minimapa
        const mx = 88, my = 386, mp = this.track.map, N = this.track.N; g.lineJoin = 'round';
        for (const [lw, c] of [[7, 'rgba(8,2,20,.75)'], [3.4, 'rgba(235,228,255,.9)']]) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); for (let i = 0; i < N; i += 8) g.lineTo(mx + mp[i][0], my + mp[i][1]); g.closePath(); g.stroke(); }
        const dot = (c, col, rad) => { const p = mp[Math.floor(mod(c.z, this.track.len) / SEG)]; g.fillStyle = '#080214'; ell(g, mx + p[0], my + p[1], rad + 1.6); g.fill(); g.fillStyle = col; ell(g, mx + p[0], my + p[1], rad); g.fill(); };
        for (const c of this.riv) dot(c, c.spec.neon, 3.2); dot(m, '#fff', 4.6);
        // conta-giros: 0 a 9 mil em arco de 240°
        const gx = 548, gy = 384, ge = this.gear(), rpm = clamp(ge.rpm + (ge.rpm > 0.9 ? Math.random() * 0.03 : 0)), a0 = Math.PI * 0.75, a1 = a0 + Math.PI * 1.34;
        g.fillStyle = 'rgba(8,2,20,.62)'; ell(g, gx, gy, 66); g.fill(); g.lineCap = 'butt'; g.lineWidth = 9; g.strokeStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.arc(gx, gy, 56, a0, a1); g.stroke();
        g.strokeStyle = 'rgba(255,60,60,.6)'; g.beginPath(); g.arc(gx, gy, 56, lerp(a0, a1, 0.86), a1); g.stroke(); g.strokeStyle = rpm > 0.86 ? '#ff4a4a' : '#35e0ff'; g.beginPath(); g.arc(gx, gy, 56, a0, lerp(a0, a1, rpm)); g.stroke();
        g.strokeStyle = '#fff'; g.lineWidth = 1.6; for (let i = 0; i <= 9; i++) { const a = lerp(a0, a1, i / 9); g.beginPath(); g.moveTo(gx + Math.cos(a) * 50, gy + Math.sin(a) * 50); g.lineTo(gx + Math.cos(a) * 61, gy + Math.sin(a) * 61); g.stroke(); }
        text(g, String(Math.round(m.v * KMH)), gx + 8, gy + 12, { size: 40, font: F.heavy, weight: 'normal', italic: true, align: 'center' }); text(g, 'km/h', gx + 8, gy + 30, { size: 12, align: 'center', fill: '#cfc4e8' }); text(g, String(ge.g), gx + 38, gy + 52, { size: 26, font: F.heavy, weight: 'normal', align: 'center', fill: '#ffd23a' });
        // nitro
        g.save(); g.translate(470, 448); g.transform(1, 0, -0.35, 1, 0, 0); g.fillStyle = 'rgba(8,2,20,.7)'; g.fillRect(-3, -11, 140, 16); for (let i = 0; i < 12; i++) { g.fillStyle = m.nitro > i / 12 ? (m.boost ? '#fff' : `hsl(${200 - i * 2},100%,${50 + i * 1.6}%)`) : 'rgba(255,255,255,.12)'; g.fillRect(i * 11.3, -8, 9, 10); } g.restore(); text(g, 'NITRO', 456, 452, { size: 15, font: F.heavy, weight: 'normal', italic: true, align: 'right', fill: m.nitro > 0.25 ? '#8fe6ff' : '#8a80a0', stroke: 'rgba(8,2,20,.8)', lw: 4 });
        if (m.draft && m.v > 0.4) text(g, 'VÁCUO', CX, 334, { size: 16, font: F.heavy, weight: 'normal', italic: true, align: 'center', fill: '#8fe6ff', stroke: 'rgba(8,2,20,.8)', lw: 4 });
        if (this.msg) { const { t, color, s, a } = this.msg, k = back(a * 4), big = t.length < 4; g.save(); g.globalAlpha = clamp((s - a) * 4); g.translate(CX, big ? 176 : 150); g.scale(k, k); text(g, t, 0, 0, { size: big ? 104 : 42, font: F.heavy, weight: 'normal', italic: true, align: 'center', fill: color, stroke: 'rgba(8,2,20,.9)', lw: big ? 14 : 9, max: 580 }); g.restore(); }
        if (r.count > 0 && !this.demo && r.count > 3) { rr(g, 130, 288, 380, 30, 15); g.fillStyle = 'rgba(8,2,20,.8)'; g.fill(); text(g, 'A acelera · B freia e derrapa · ▲ nitro', CX, 309, { size: 18, align: 'center', max: 360 }); }
    }

    neon(g, str, x, y, size, color, max, on = 1) {
        g.save(); g.shadowColor = color; g.shadowBlur = 22 * on; text(g, str, x, y, { size, font: F.heavy, weight: 'normal', italic: true, align: 'center', fill: color, max }); g.shadowBlur = 0; g.globalAlpha = 0.4 + 0.6 * on; text(g, str, x, y, { size, font: F.heavy, weight: 'normal', italic: true, align: 'center', fill: '#fff4fb', stroke: color, lw: 3.4, max }); g.restore();
    }

    drawTitle(g) {
        g.fillStyle = vgrad(g, 0, H, 'rgba(6,0,18,.72)', 'rgba(6,0,18,.12)', 'rgba(6,0,18,.66)'); g.fillRect(0, 0, W, H);
        const f = Math.sin(this.time * 23) * Math.sin(this.time * 7.3) > 0.82 ? 0.25 : 1;
        this.neon(g, 'TURBO', CX - 34, 124, 96, '#ff3aa8', 420, 1); this.neon(g, 'NOTURNO', CX + 24, 206, 84, '#35e0ff', 440, f);
        if (mod(this.time, 1) < 0.66) text(g, 'APERTE START', CX, 374, { size: 27, font: F.heavy, weight: 'normal', align: 'center', fill: '#ffe45a', stroke: 'rgba(8,2,20,.9)', lw: 7 });
        const s = this.save; text(g, s.best ? `RECORDE ${fmtTime(s.best)}   VITÓRIAS ${s.wins || 0}` : 'AINDA SEM RECORDE', CX, 410, { size: 16, align: 'center', stroke: 'rgba(8,2,20,.9)', lw: 5 }); text(g, '© 2004 ESTÚDIO GARAGEM', CX, 444, { size: 13, weight: 'normal', align: 'center', fill: '#cfc4e8' });
    }

    drawSelect(g) {
        const c = CARS[this.pick], t = this.time;
        g.fillStyle = vgrad(g, 0, H, '#0b0416', '#2a0f45', '#12061f'); g.fillRect(0, 0, W, H);
        // garagem: luminárias, parede de tijolos e plataforma giratória
        g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1.5; for (let y = 90; y < 290; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); for (let x = (y / 20 % 2) * 24; x < W; x += 48) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 20); g.stroke(); } }
        g.globalCompositeOperation = 'lighter'; for (const x of [150, 320, 490]) { g.fillStyle = vgrad(g, 88, 330, 'rgba(255,240,220,.20)', 'rgba(255,240,220,0)'); poly(g, [x - 46, 92, x + 46, 92, x + 130, 330, x - 130, 330]); g.fill(); g.fillStyle = '#fff6e4'; g.fillRect(x - 46, 88, 92, 5); }
        g.drawImage(glow(c.neon), 60, 250, 520, 130); g.globalCompositeOperation = 'source-over';
        g.fillStyle = '#0d0716'; ell(g, CX, 322, 214, 42); g.fill(); g.lineWidth = 4; g.strokeStyle = c.neon; ell(g, CX, 318, 206, 37); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.4; g.stroke(); g.fillStyle = 'rgba(255,255,255,.08)'; ell(g, CX, 318, 196, 33); g.fill();
        for (let i = 0; i < 12; i++) { const a = t * 0.5 + i * TAU / 12; g.fillStyle = 'rgba(255,255,255,.35)'; ell(g, CX + Math.cos(a) * 200, 318 + Math.sin(a) * 35, 2.4, 1.6); g.fill(); }
        const slide = 1 - easeOut(this.st / 0.35); drawCar(g, this.cars[this.pick], CX + slide * 60, 322, 390, Math.sin(t * 0.9) * 0.95, 0.2);
        g.globalCompositeOperation = 'lighter'; for (const [lx, ly] of this.cars[this.pick].lamps) addGlow(g, '#ff2b2b', CX + slide * 60 + lx * 1.3, 322 - ly * 1.3, 24, 0.6); g.globalCompositeOperation = 'source-over';
        text(g, 'ESCOLHA O CARRO', CX, 62, { size: 34, font: F.heavy, weight: 'normal', italic: true, align: 'center' });
        text(g, '◄', 58, 250, { size: 40, align: 'center', fill: c.neon }); text(g, '►', 582, 250, { size: 40, align: 'center', fill: c.neon });
        text(g, c.name, 60, 392, { size: 31, font: F.heavy, weight: 'normal', italic: true, fill: c.paint[0], max: 230 }); text(g, `${this.pick + 1} de ${CARS.length}`, 60, 416, { size: 15, weight: 'normal', fill: '#cfc4e8' });
        [['VELOCIDADE', (c.top - 0.8) / 0.2], ['ACELERAÇÃO', (c.acc - 0.78) / 0.2], ['ADERÊNCIA', (c.grip - 0.78) / 0.22]].forEach(([l, v], i) => { const y = 382 + i * 23; text(g, l, 408, y, { size: 14, align: 'right', font: F.cond }); for (let k = 0; k < 10; k++) { g.fillStyle = k < Math.round(v * 10) ? c.neon : 'rgba(255,255,255,.14)'; g.fillRect(418 + k * 16, y - 11, 13, 12); } });
        text(g, 'A correr     B voltar', 580, 456, { size: 14, align: 'right', fill: '#cfc4e8' });
    }

    drawPause(g) {
        g.fillStyle = 'rgba(6,0,18,.68)'; g.fillRect(0, 0, W, H); this.neon(g, 'PAUSA', CX, 170, 64, '#ff3aa8', 400);
        ['Continuar', 'Recomeçar corrida', 'Sair para o menu'].forEach((l, i) => text(g, (i === this.menu ? '► ' : '') + l, CX, 236 + i * 42, { size: 26, align: 'center', fill: i === this.menu ? '#ffe45a' : '#cfc4e8', stroke: 'rgba(8,2,20,.9)', lw: 5 }));
    }

    drawResult(g) {
        const r = this.race; g.fillStyle = 'rgba(6,0,18,.74)'; g.fillRect(0, 0, W, H);
        const win = r.place <= 3; this.neon(g, r.place === 1 ? 'VITÓRIA!' : win ? 'PÓDIO!' : 'NÃO FOI DESSA VEZ', CX, 92, 58, win ? '#ffb12e' : '#ff5040', 540);
        r.table.forEach((p, i) => { const a = easeOut((this.st - 0.15 - i * 0.12) / 0.3); if (a <= 0) return; const y = 136 + i * 38; g.save(); g.globalAlpha = a; g.translate((1 - a) * 120, 0); g.fillStyle = p.me ? 'rgba(255,58,168,.55)' : 'rgba(255,255,255,.09)'; g.save(); g.transform(1, 0, -0.2, 1, y * 0.2 + 0, 0); g.fillRect(96, y - 4, 440, 31); g.restore(); text(g, `${i + 1}º`, 118, y + 20, { size: 23, font: F.heavy, weight: 'normal', italic: true, fill: ['#ffd23a', '#dfe6f2', '#e0964a'][i] || '#a99fc0' }); text(g, p.name, 176, y + 20, { size: 22, font: F.heavy, weight: 'normal' }); text(g, fmtTime(p.t), 516, y + 19, { size: 21, font: F.mono, align: 'right' }); g.restore(); });
        text(g, `Melhor volta ${fmtTime(r.best)}${r.lapRecord ? '  RECORDE!' : ''}`, CX, 388, { size: 18, align: 'center', fill: r.lapRecord ? '#6dff7a' : '#fff' }); if (r.record) text(g, 'NOVO RECORDE DE CORRIDA!', CX, 414, { size: 20, font: F.heavy, weight: 'normal', align: 'center', fill: mod(this.time, 0.5) < 0.25 ? '#ffe45a' : '#ff3aa8' });
        text(g, 'A nova corrida     SELECT menu', CX, 446, { size: 15, align: 'center', fill: '#cfc4e8' });
    }
}
