/**
 * people — as 2.208 pessoas do Titanic, uma a uma, da partida ao resgate.
 *
 * Cada pessoa tem classe, corpo, roupa e um destino fixo: lugar em um dos 20 botes (712) ou a bordo até o fim (1.496).
 * O alvo de cada uma é função do tempo histórico T (onde deveria estar); o corpo caminha até lá pela malha de conveses
 * (nav.bin) em velocidade humana. Se T salta, todos aparecem direto no alvo.
 *
 * Regras do naufrágio:
 *  - do choque à meia-noite, uns poucos curiosos vão ver o gelo e voltam para dentro;
 *  - saem ao convés entre 00:10 e 02:12, conforme a classe; cerca de um terço dos que morrem nunca chega ao ar livre;
 *  - parados, conversam em rodas de duas a quatro pessoas, frente a frente; o gesto segue a hora da noite (moods.js);
 *  - embarcam nos 5 a 12 min antes do lançamento de cada bote, na proporção da lotação: gestos e filas em boarding.js;
 *  - quando a água chega a menos de 8–40 m do lugar de alguém, a pessoa corre para a popa;
 *  - criança só anda de mão dada; as famílias que ficaram entram no navio antes de o convés empinar;
 *  - o convés inclinado derruba, arrasta e joga gente ao mar: regras em falls.js;
 *  - na água, a −2 °C, os movimentos cessam entre 5 e 35 min. Nada é mostrado de perto nem depois das 03:20.
 */
import * as THREE from 'three';
import { loadJSON } from './assets.js?v=7';
import { createCrowd, loadPeople, wardrobe, BELT } from './crowd.js?v=7';
import { at, BOATS, T_START, T_BREAK, T_SINK, T_HIT, T_LIGHTS } from './history.js?v=7';
import { MID } from './ship.js?v=7';
import { createFalls, createSlope, readSlope, rnd, temper } from './falls.js?v=7';
import { createBoarding } from './boarding.js?v=7';
import { createNav, loadNav, LOW } from './nav.js?v=7';
import { gesture, closeness, fear } from './moods.js?v=7';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const SURGE = at(15, 2, 12);                          // daí em diante a onda do casco muda a altura da água junto dele
const ABOARD = { 1: [175, 144, 6], 2: [168, 93, 24], 3: [462, 165, 79], crew: [869, 23, 0] };          // homens, mulheres, crianças: 2.208 no total
const SAVED = { 1: [57, 139, 5], 2: [14, 80, 24], 3: [75, 78, 28], crew: [192, 20, 0] };                 // 712, ajustado aos arredondamentos entre fontes
// tripulantes por bote (estimativa pelos depoimentos)
const HANDS = { 7: 3, 5: 7, 3: 15, 8: 4, 1: 7, 6: 2, 16: 16, 14: 12, 12: 2, 9: 13, 11: 19, 13: 26, 15: 35, 2: 4, 10: 5, 4: 8, C: 5, D: 3, A: 9, B: 17 };
const PULL = { 1: [7, 5, 3, 8, 1, 6, 2, 4, 10, 'D', 11, 'A', 'B'], 2: [14, 12, 9, 16, 11, 10, 13, 4, 'B', 15], 3: [16, 13, 15, 'C', 12, 10, 14, 'D', 2, 'A', 'B', 9, 11, 4] };
export const TOTAL = 2208;
export const LOST = 1496;

/** Altura do topo dos bancos sobre a quilha (m): cerca de 30 cm abaixo da borda, como nas fotos de 1912. */
const BENCH = { boat: 1, cutter: .78, col: .42 };

/**
 * Gente do cais 44: despedida na borda, filas da terceira classe, carregadores, quem desce do trem e quem sobe pelas passarelas.
 * Pontos em port-points.json, medidos a partir da face do cais. Quantidades de quem veio se despedir são estimativa.
 */
function createPierCrowd(port, crowd, C, R, k) {
    const TAU = Math.PI * 2; const frac = (x) => x - Math.floor(x);
    const all = [];
    const mk = (kind, role, o) => { const p = { kind, look: wardrobe(kind, role, R), h: [R(), R(), R(), R()], clip: C.idle, phase: R(), prev: C.idle, prevPhase: 0, mix: 0, ...o }; all.push(p); return p; };
    const kindOf = () => { const r = R(); return r < .5 ? 'm' : r < .88 ? 'w' : 'c'; };
    port.zones.forEach((z, zi) => {
        const porters = /Carregadores/.test(z.name); const line = /Fila/.test(z.name); const train = /trem/.test(z.name);
        const spots = [];
        for (let i = 0; i < Math.round(z.n * k); i++) {
            let x; let q; let tries = 0;
            do { x = z.x[0] + (line ? R() : R() ** 1.5) * (z.x[1] - z.x[0]); q = z.z[0] + R() * (z.z[1] - z.z[0]); } while (++tries < 14 && spots.some((s) => Math.hypot(s[0] - x, s[1] - q) < .62));
            spots.push([x, q]);
            mk(porters ? 'm' : kindOf(), porters ? 'dock' : line ? 3 : [1, 3, 'dock', 2][Math.floor(R() * 4)], { x, y: z.y ?? 4.2, z: q, face: z.face, porters, line, train, edge: x < 4.2 && zi < 3 });
        }
    });
    for (const g of port.gangways) {
        const L = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]);
        const n = Math.max(2, Math.round(L / 1.35 * Math.max(.6, k)));
        for (let i = 0; i < n; i++) mk(g.classe ? kindOf() : 'm', g.classe || 'crew', { gang: g, L, at: i / n * L, side: (R() - .5) * Math.max(0, g.w - .9) });
    }
    // quem espera perto de alguém conversa com ele, frente a frente
    const still = all.filter((p) => !p.gang && !p.porters && !p.line);
    const nearest = (p) => { let b = null; let e = 1.9; for (const o of still) { if (o === p || Math.abs(o.y - p.y) > .5) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < e) { e = d; b = o; } } return b; };
    for (const p of still) p.near = nearest(p);
    for (const p of still) { p.pal = p.near && p.near.near === p ? p.near : null; if (p.pal) p.lead = all.indexOf(p) < all.indexOf(p.pal); }
    const tones = [C.idle, C.wait, C.rest, C.lookout, C.idle];
    return (T, t, o) => {
        const come = Math.min(1, .3 + .7 * Math.max(0, (T - T_START) / 5400));          // a borda vai enchendo até a hora da partida
        for (const p of all) {
            let { x, y, z } = p; let yaw; let clip; let pace = 0;
            if (p.gang) {
                if (T > -240) continue;
                const u = (p.at + t * .62) % p.L; const f = u / p.L; const { a, b } = p.gang;
                x = a[0] + (b[0] - a[0]) * f; y = a[1] + (b[1] - a[1]) * f; z = a[2] + p.side; yaw = -Math.PI / 2; clip = C.walk; pace = .62;
            } else if (p.line) {
                if (T > -900) continue;
                yaw = p.face + (p.h[2] - .5) * .9; clip = tones[Math.floor(frac(p.h[0] + Math.floor(t / (13 + p.h[1] * 11) + p.h[3]) * .618) * 5)];
            } else if (p.porters) {
                const L = 14; const u = (t * .9 + p.h[0] * 2 * L) % (2 * L); const back = u > L;
                x += (back ? 2 * L - u : u) - 2; yaw = back ? -Math.PI / 2 : Math.PI / 2; clip = C.walk; pace = .9;
            } else {
                if (p.h[1] > come || (p.train && T > -600)) continue;
                const bye = T > -420 && !p.train;
                const beat = Math.floor(t / (7 + p.h[0] * 8) + p.h[2] * 5);
                const r = Math.abs(Math.sin(beat * 12.9898 + p.h[3] * 78.233) * 43758.5453) % 1;
                const pal = !bye && p.pal && !(p.pal.h[1] > come) ? p.pal : null;
                if (pal) { const a = p.lead ? p : pal; const says = Math.floor(t / (6 + a.h[0] * 5) + a.h[2]) % 2 === (p.lead ? 0 : 1); clip = says ? (a.h[3] < .5 ? C.talk : C.tell) : C.listen; yaw = Math.atan2(pal.x - x, pal.z - z); } else {
                    clip = bye && r < (p.edge ? .85 : .6) ? (r < .24 ? C.cheer : C.wave) : tones[Math.floor(r * 5)];
                    yaw = bye || p.h[2] < .7 ? p.face + (p.h[2] - .5) * .9 : p.h[3] * TAU;
                }
                p.yaw = p.yaw === undefined ? yaw : p.yaw + Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * Math.min(1, Math.max(0, t - (p.tl ?? t)) * 2.2); p.tl = t; yaw = p.yaw;
            }
            if (p.clip !== clip) { p.prev = p.clip; p.prevPhase = p.phase; p.mix = 1; p.clip = clip; p.t0 = t; }
            if (p.mix > 0) p.mix = Math.max(0, 1 - (t - p.t0) / .6);
            p.phase = (t * (pace ? pace / (pace * .9) : 1) / clip.sec + p.h[0]) % 1;
            crowd.add(p.look, o.x + x, o.y + y, o.z + z, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2), p, 0);
        }
    };
}

/** Lugares de um bote (referencial do bote, proa em +z): [x, y do piso do clipe, z, giro, função]. */
function boatSeats(kind) {
    const th = kind === 'cutter' ? [-2.3, -1.38, -.46, .46, 1.38] : [-2.7, -1.6, -.55, .55, 1.6, 2.7];
    const y = BENCH[kind] - .44;                                             // o clipe senta a 0,44 m do piso
    const w = kind === 'cutter' ? .8 : 1;
    const end = kind === 'cutter' ? 3 : 3.7;
    const seats = [[0, y + .12, -end, 0, 'steer']];
    const rows = kind === 'cutter' ? [-1.38, -.46, .46] : [-1.6, -.55, .55, 1.6];
    for (const z of rows) for (const s of [1, -1]) seats.push([s * .5 * w, y, z, Math.PI, 'row', s]);
    const rest = [];
    for (const z of th) for (const x of [-.98, .98]) if (Math.abs(z) < 2.5) rest.push([x * w, y, z, 0]);
    for (const z of [2.7, -2.7]) for (const x of [-.62, 0, .62]) rest.push([x * w, y, z * (end / 3.7), z > 0 ? Math.PI : 0]);
    for (const z of [2.15, 1.08, 0, -1.08, -2.15]) for (const x of [-.92, .92]) rest.push([x * w, y - .06, z, x > 0 ? -1.4 : 1.4]);
    for (const z of [2.1, 1.05, 0, -1.05, -2.1]) for (const x of [-.3, .3]) rest.push([x * w, y - .34, z, x > 0 ? 2.9 : .2]);
    for (const x of [-.32, .32]) rest.push([x * w, y - .1, end - .35, Math.PI]);
    for (const z of [3.1, -3.1]) for (const x of [-.5, 0, .5]) rest.push([x * w, y - .2, z * (end / 3.7), z > 0 ? 3 : .1]);
    for (const z of [1.35, .28, -.82, -1.85, 2.4]) for (const x of [-.7, 0, .7]) rest.push([x * w, y - .2, z, x > 0 ? -2 : 1.8]);
    return { seats, rest };
}

export async function createPeople({ ship, scene, tier = 'high', max }) {
    const [lib, navData, port] = await Promise.all([loadPeople(), loadNav(), loadJSON('port-points.json')]);
    const nav = createNav(navData);
    const crowd = createCrowd(lib, { tier, max: max ?? (tier === 'low' ? 1500 : 2700) });
    scene.add(crowd.group);
    const C = lib.clips;
    let seed = 1912;
    const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const pick = (l) => l[Math.floor(R() * l.length) % l.length];

    // ---- áreas de cada classe (s em metros a partir da proa)
    const lane = (x) => Math.abs(x) > 8.7;
    const zone = {
        fwd: nav.cells((x, y, s) => y > 18 && y < 19 && lane(x) && s > 64 && s < 112),
        mid: nav.cells((x, y, s) => y > 18 && y < 19 && lane(x) && s > 112 && s < 158),
        aft: nav.cells((x, y, s) => y > 18 && y < 19 && lane(x) && s > 158 && s < 203),
        a: nav.cells((x, y, s) => y > 15.2 && y < 16 && Math.abs(x) > 10 && s > 66 && s < 150),
        wellF: nav.cells((x, y, s) => y > 10 && y < 11 && s > 40 && s < 53),
        fore: nav.cells((x, y, s) => y > 13.2 && y < 15.6 && s > 8 && s < 39),
        bAft: nav.cells((x, y, s) => y > 12.6 && y < 13.1 && s > 199 && s < 219),
        wellA: nav.cells((x, y, s) => y > 10 && y < 11 && s > 219 && s < 237),
        poop: nav.cells((x, y, s) => y > 13 && y < 14.6 && s > 238 && s < 267)
    };
    const rail = Object.fromEntries(Object.entries(zone).map(([k, l]) => [k, l.filter((i) => nav.edge[i])]));
    // campos de caminhada criados sob demanda: um por bote e um por âncora de 10 m
    const fields = new Map();
    const fieldTo = (key, goals) => { let f = fields.get(key); if (!f) { f = nav.field(goals); fields.set(key, f); } return f; };
    const anchorOf = (c) => `${nav.A[c]}:${Math.round(nav.Z[c] / 10)}:${nav.X[c] > 3 ? 1 : nav.X[c] < -3 ? -1 : 0}`;
    const anchors = new Map();
    const toCell = (c) => {
        const k = anchorOf(c);
        if (!anchors.has(k)) anchors.set(k, c);
        return fieldTo(k, [anchors.get(k)]);
    };
    const boatIx = Object.fromEntries(BOATS.map((b, i) => [b.n, i]));
    const station = BOATS.map((b) => { const o = ship.boats.find((q) => q.n === b.n); return nav.close(b.side * (o.roofed ? 6 : 9.6), 18.4, o.home.z + (o.roofed ? 2 : 0), 12); });
    const around = station.map((c, i) => { const o = ship.boats.find((q) => q.n === BOATS[i].n); return shuffle(nav.cells((x, y, s, a, j) => { const dz = Math.abs(nav.Z[j] - o.home.z); return Math.abs(y - nav.Y[c]) < .6 && Math.hypot(x - nav.X[c], nav.Z[j] - nav.Z[c]) < 8 && x * BOATS[i].side > 6 && (Math.abs(x) < 9 || (dz > 2 && dz < 2.9) || dz > 4.4); }), R); });

    // ---- lotação dos botes: primeiro a tripulação, depois as classes na ordem em que aparecem nos relatos
    const pool = {};
    for (const k in SAVED) pool[k] = [...SAVED[k]];
    const crews = BOATS.map((b) => ({ list: [], left: b.people }));
    const seatIn = (n, kind, cls) => { const q = crews[boatIx[n]]; if (q.left <= 0) return false; q.list.push([kind, cls]); q.left--; return true; };
    for (const n in HANDS) for (let i = 0; i < HANDS[n] && pool.crew[0] > 0; i++) if (seatIn(n, 'm', 'crew')) pool.crew[0]--;
    for (const cls of [1, 2, 3]) {
        for (let turn = 0; turn < 90; turn++) for (const n of PULL[cls]) {
            const q = pool[cls]; const men = ['A', 'B', 15, 13, 7, 5, 3, 1].includes(n);
            const g = n === 'B' ? (q[0] > 0 ? 0 : -1) : men && q[0] > 0 && (turn % 2 === 0 || !(q[1] + q[2])) ? 0 : q[1] > 0 ? 1 : q[2] > 0 ? 2 : q[0] > 0 && turn > 20 ? 0 : -1;
            if (g < 0) continue;
            const kind = g === 1 && q[2] > 0 && turn % 3 === 2 ? 2 : g;
            if (seatIn(n, 'mwc'[kind], cls)) q[kind]--;
        }
    }
    const left = [];
    for (const k in pool) pool[k].forEach((n, g) => { for (let i = 0; i < n; i++) left.push(['mwc'[g], k === 'crew' ? k : +k]); });
    for (const q of crews) while (q.left > 0 && left.length) { const at = q === crews[boatIx.B] ? left.findLastIndex(([k]) => k === 'm') : -1; q.list.push(left.splice(at, 1)[0]); q.left--; }

    // ---- as pessoas
    const people = [];
    const boarding = createBoarding({ nav, ship, lib, R, setClip });
    const person = (kind, cls, boat, seat) => {
        const role = cls !== 'crew' ? cls : kind === 'w' ? 'steward' : pick(['crew', 'crew', 'stoker', 'stoker', 'steward', 'steward', 'steward']);
        const look = wardrobe(kind, role, R);
        const p = { id: people.length, kind, cls, role, look, boat, seat, bd: null, with: null, kid: null, free: false, gate: -1, gait: 0, h: [R(), R(), R(), R()], x: 0, y: 0, z: 0, yaw: R() * TAU, cell: -1, mode: '', goal: -1, clip: C.idle, phase: R(), prev: C.idle, prevPhase: 0, mix: 0, v: 0, tb: Infinity, tw: Infinity, tOut: Infinity, water: null, slot: -1, aftSlot: -1, railSlot: -1, act: null, up: 1, vx: 0, vz: 0, held: false };
        people.push(p);
        return p;
    };
    BOATS.forEach((b, bi) => {
        const kindB = b.n === '1' || b.n === '2' ? 'cutter' : isNaN(+b.n) ? 'col' : 'boat';
        const { seats, rest } = boatSeats(kindB);
        const l = crews[bi].list.sort((p, q) => (q[1] === 'crew') - (p[1] === 'crew'));
        const roofed = b.n === 'A' || b.n === 'B';
        const rowers = roofed ? 0 : Math.min(seats.length - 1, kindB === 'cutter' ? 4 : b.people < 30 ? 4 : 8);
        const list = l.map(([kind, cls], i) => person(kind, cls, bi, i));
        if (roofed) list.forEach((p, i) => {
            // no B, virado, os homens passaram a noite de pé em fila dupla sobre o fundo do casco (Gracie, 1913); A e B saem flutuando e são alcançados a nado
            p.place = b.n === 'B' ? [(i % 2 ? .27 : -.27) + (p.h[2] - .5) * .08, .085, ((i >> 1) - (l.length - 1) / 4) * .47, 0, 'stand'] : [((i * 7) % 5 - 2) * .42, -.12, ((i * 3) % 9 - 4) * .62, i * 2.1, 'stand'];
            p.tb = b.t + 40 + i * 24; p.tOut = at(15, 1, 10) + R() * 2400;
        }); else {
            boarding.load(ship.boats.find((q) => q.n === b.n), kindB, list, seats, rest, rowers);
            for (const p of list) p.tOut = Math.max(at(15, 0, 8), Math.min(p.tb - 420, at(15, 0, 12) + R() * (p.cls === 1 ? 1500 : 3000)));
            for (const p of list) if (p.with) p.tOut = p.with.tOut;
        }
    });
    for (const cls of [1, 2, 3, 'crew']) ABOARD[cls].forEach((n, g) => {
        const lost = n - people.filter((p) => p.cls === cls && p.kind === 'mwc'[g]).length;
        for (let i = 0; i < lost; i++) {
            const p = person('mwc'[g], cls, -1, -1);
            const inside = R() < (cls === 1 ? .12 : cls === 2 ? .2 : cls === 3 ? .4 : .42);
            const late = cls === 3 || cls === 'crew';
            p.tOut = inside ? Infinity : late ? at(15, 0, 35) + (R() ** .55) * 5800 : at(15, 0, 12) + R() * 3300;
        }
    });
    while (people.length < TOTAL) person('m', 'crew', -1, -1);
    people.length = TOTAL;

    // ---- serviços: orquestra, talhas, oficiais, vigias
    const lostCrew = people.filter((p) => p.boat < 0 && p.cls === 'crew' && p.kind === 'm');
    const job = (p, role, o) => { p.role = role; p.look = wardrobe('m', role, R); Object.assign(p, o); };
    const bandAt = nav.close(8.9, 18.4, MID - 96, 6);
    for (let i = 0; i < 8; i++) { const p = lostCrew.pop(); job(p, 'band', { tOut: at(15, 0, 15), band: i, slot: nav.close(nav.X[bandAt] + (i % 4) * .8 - .4, 18.4, nav.Z[bandAt] + (i >> 2) * 1.2 - .5, 5) }); }
    // turmas das talhas: sete homens por bote; a mesma turma segue para outro bote do bordo quando fica livre
    const gangs = [];
    for (const [d, bt] of [...boarding.docks.values()].map((o) => [o, o.b]).sort((p, q) => p[1].pre - q[1].pre)) {
        const job1 = { t0: bt.pre - 130, t1: bt.t + 310, b: bt, e: d.entries, gates: [3.5, 3.5, 3.9, -3.5, -3.5, -3.9, .3 * bt.side].map((dz, i) => nav.close(bt.side * (i === 6 ? 10 : i % 3 ? 10.1 : 10.5), 18.4, bt.home.z + dz, 6)) };
        let g = gangs.find((o) => o.side === bt.side && o.jobs.at(-1).t1 + 60 < job1.t0);
        if (!g) { g = { side: bt.side, jobs: [] }; gangs.push(g); for (let k = 0; k < 7; k++) job(lostCrew.pop(), k === 6 ? 'officer' : 'crew', { tOut: at(15, 0, 6), gang: g.jobs, hand: k }); }
        g.jobs.push(job1);
    }
    for (let i = 0; i < 4; i++) { const p = lostCrew.pop(); job(p, 'officer', { tOut: -Infinity, watch: i, slot: nav.close([9.8, -9.8, 10.6, -10.6][i], 18.4, MID - (i < 2 ? 62.5 : 66), 7) }); }

    // homens que levam a família até o bote e ficam; crianças que não embarcaram seguem um adulto da mesma classe
    const stays = people.filter((p) => p.boat < 0 && p.kind === 'm' && p.cls !== 'crew');
    for (const d of boarding.docks.values()) for (let i = 0; i < (d.b.people > 30 ? 4 : 2); i++) for (let n = 0; n < 6; n++) { const p = stays.splice(Math.floor(R() * stays.length), 1)[0]; if (boarding.escort(p, d.b)) { p.tOut = Math.min(p.tOut, p.te - 420); break; } }
    boarding.seal();
    const kin = people.filter((p) => p.boat < 0 && p.kind !== 'c' && p.cls !== 'crew' && !p.bd && isFinite(p.tOut));
    for (const p of people) if (p.boat < 0 && p.kind === 'c') { const i = kin.findIndex((o) => o.cls === p.cls && o.kind === 'w'); const a = kin.splice(i < 0 ? kin.findIndex((o) => o.cls === p.cls) : i, 1)[0]; p.with = a ?? null; if (a) { a.kid = p; a.safe = p.safe = true; p.tOut = a.tOut; a.tIn = p.tIn = at(15, 1, 58) + rnd(a, 21) * 480; } else p.tOut = Infinity; }

    // lugares fixos por pessoa
    const berths = ship.boats.filter((o) => !o.roofed && !o.col);
    const clearOf = (i) => nav.Y[i] < 17 || (Math.abs(nav.X[i]) < 9.3 && Math.hypot(nav.X[i] - nav.X[bandAt], nav.Z[i] - nav.Z[bandAt]) > 2.6) || (!berths.some((o) => o.side * nav.X[i] > 0 && Math.abs(nav.Z[i] - o.home.z) < 4.7) && Math.hypot(nav.X[i] - nav.X[bandAt], nav.Z[i] - nav.Z[bandAt]) > 2.6);          // fila e talhas dos botes ficam livres, e a orquestra tem o canto dela
    const ZONES = { 1: ['fwd', 'fwd', 'mid', 'a'], 2: ['aft', 'aft', 'mid', 'bAft'], 3: ['wellA', 'poop', 'aft', 'wellF'], crew: ['aft', 'mid', 'fwd', 'poop', 'bAft'] };
    const REFUGE = ['poop', 'wellA', 'bAft'];
    const spare = Object.fromEntries(Object.entries(zone).map(([k, l]) => [k, shuffle(l.filter((i) => clearOf(i) && !(REFUGE.includes(k) && nav.grab[i] === nav.grab[i])), R)]));       // a beirada fica para quem se agarra
    const take = (z, wide) => {
        if (!spare[z].length) { const o = REFUGE.includes(z) && REFUGE.find((k) => spare[k].length); if (o) z = o; else spare[z] = shuffle(zone[z].filter(clearOf), R); }
        const c = spare[z].pop() ?? zone.poop[0];
        if (wide) spare[z] = spare[z].filter((i) => Math.hypot(nav.X[i] - nav.X[c], nav.Z[i] - nav.Z[c]) > .8);          // adulto com criança pela mão
        return c;
    };
    const hold = Object.fromEntries(REFUGE.map((k) => [k, shuffle(zone[k].filter((i) => nav.grab[i] === nav.grab[i] && (nav.type[i] !== LOW || Math.floor(nav.X[i] * 2) + Math.floor(nav.Z[i] * 2) & 1)), R)]));
    /**
     * Rodas de conversa: 6 em cada 10 pessoas ficam em duplas, trios ou quartetos, a 75–120 cm umas das outras, todas viradas para o centro.
     * A primeira escolhe o lugar; as seguintes da mesma classe se juntam a ela enquanto houver vaga perto.
     */
    const open = {};
    const join = (p) => {
        const k = open[p.cls]; if (!k || k.l.length >= k.size) return -1;
        const s = spare[k.z]; const c0 = k.l[0].slot; const cx = nav.X[c0]; const cz = nav.Z[c0];
        for (let i = s.length - 1; i >= 0; i--) {
            const c = s[i]; const d = Math.hypot(nav.X[c] - cx, nav.Z[c] - cz); if (d < .75 || d > 1.25 || Math.abs(nav.Y[c] - nav.Y[c0]) > .1) continue;
            if (k.l.some((o) => Math.hypot(nav.X[c] - nav.X[o.slot], nav.Z[c] - nav.Z[o.slot]) < .72)) continue;
            s.splice(i, 1); k.l.push(p); p.knot = k; return c;
        }
        k.size = 0; return -1;
    };
    const seen = [];
    for (const p of people) {
        if (p.slot < 0) {
            const social = p.watch === undefined && p.band === undefined && !p.gang && !p.kid && p.tOut < Infinity;
            if (social) p.slot = join(p);
            if (p.slot < 0) {
                const z = pick(ZONES[p.cls]); p.slot = take(z, !!p.kid); const r = R();
                if (social && spare[z].length > 60 && r < .62) { open[p.cls] = p.knot = { l: [p], size: r < .36 ? 2 : r < .52 ? 3 : 4, z, h: p.h[1], r: R(), x: 0, z0: 0 }; } else if (social) open[p.cls] = null;
            }
        }
        // refúgio na ré: quanto mais perto do fim, mais gente na popa
        const back = p.h[1] < .62 ? 'poop' : p.h[1] < .82 ? 'wellA' : 'bAft';
        p.aftSlot = p.boat >= 0 || p.tOut === Infinity ? p.slot : take(back);
        if (p.boat < 0 && p.tOut < Infinity && rnd(p, 1) < .72) p.railSlot = hold[back].pop() ?? -1;               // alcança a amurada e se agarra
        temper(p);
        p.leapT = p.boat < 0 && !p.safe && rnd(p, 12) < .15 ? at(15, 2, 6) + rnd(p, 13) ** .75 * 780 : Infinity;     // decide pular antes do fim
        p.day = pick(ZONES[p.cls === 'crew' ? 'crew' : p.cls]);
        p.margin = 10 + p.h[2] * 42;
        p.tau = 300 + p.h[0] * 1800;
        const bi = p.boat >= 0 ? p.boat : p.bd ? boatIx[p.bd.e.d.b.n] : -1;
        p.near = bi < 0 ? -1 : around[bi][(p.nearK = (seen[bi] = (seen[bi] ?? -1) + 1)) % around[bi].length] ?? station[bi];
        if (p.boat >= 0) p.aftSlot = p.near;
    }
    for (const p of people) {
        const k = p.knot;
        if (k && k.l[0] === p) {
            if (k.l.length < 2) p.knot = null; else {
                for (const o of k.l) { k.x += nav.X[o.slot] / k.l.length; k.z0 += nav.Z[o.slot] / k.l.length; }
                k.pair = k.l.length === 2 && k.l[0].kind !== 'c' && k.l[1].kind !== 'c' && (k.l[0].kind !== k.l[1].kind || k.r < .3);
                const t = Math.min(...k.l.filter((o) => o.boat < 0).map((o) => o.tOut)); if (isFinite(t)) k.l.forEach((o, i) => { if (o.boat < 0 && !o.safe) o.tOut = t + i * 4; });          // chegam juntos ao convés
            }
        }
        // curiosos: terceira classe no poço de proa, onde caiu o gelo; primeira e segunda no passeio
        if (p.boat < 0 && !p.safe && !p.kid && !p.gang && p.watch === undefined && p.band === undefined && p.cls !== 'crew' && rnd(p, 60) < (p.cls === 3 ? .11 : .07)) {
            const z = p.cls === 3 ? 'wellF' : 'a'; p.peekSlot = zone[z][Math.floor(rnd(p, 61) * zone[z].length)]; p.peek = [T_HIT + 170 + rnd(p, 62) * 500, at(14, 23, 58) + rnd(p, 63) * 480];
        }
    }
    const byOut = people.map((p) => p.tOut).filter(isFinite).sort((a, b) => a - b);

    const share = { low: .28, medium: .6 }[tier] ?? 1;
    const pier = createPierCrowd(port, crowd, C, R, share);
    const origin = new THREE.Vector3();
    let tenders = null;

    // ---- remos
    const oarGeo = oarGeometry();
    const oars = new THREE.InstancedMesh(oarGeo, new THREE.MeshStandardMaterial({ color: 0xb58d5a, roughness: .6 }), 150);
    oars.frustumCulled = false; oars.castShadow = tier !== 'low';
    scene.add(oars);

    // ---- instrumentos da orquestra: violinos e arcos presos ao queixo e às mãos
    const wood = new THREE.MeshStandardMaterial({ color: 0xa24e1e, roughness: .3 }); const bowWood = new THREE.MeshStandardMaterial({ color: 0x5a2c14, roughness: .4 });
    const fiddles = new THREE.InstancedMesh(fiddleGeometry(), wood, 8); const bows = new THREE.InstancedMesh(new THREE.BoxGeometry(.008, .012, .72).translate(0, 0, .3), bowWood, 8);
    for (const o of [fiddles, bows]) { o.frustumCulled = false; o.count = 0; o.castShadow = tier !== 'low'; scene.add(o); }
    const PLAYERS = 5;                                                       // violinos e viola; piano, violoncelos e contrabaixo não têm como tocar de pé no convés

    // ---- estado por quadro
    const m = new THREE.Matrix4(); const m2 = new THREE.Matrix4();
    const v = new THREE.Vector3(); const v2 = new THREE.Vector3(); const v3 = new THREE.Vector3();
    const q = new THREE.Quaternion(); const q2 = new THREE.Quaternion(); const qs = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    let last = null;
    let clockT = 0;
    let waterS = 0; let waterL = 0;                                         // até onde a água cobre: convés dos botes e poços
    let flow = 0; let jumped = false;
    const tail = [];
    const live = { deck: 0, sea: 0, splash: [], thud: 0 };
    const fore = createSlope(); const aft = createSlope();

    /** s da linha d'água numa altura do convés: tudo à frente dela está submerso. */
    function waterline(mat, y) {
        const e = mat.elements; const d = e[9];
        if (Math.abs(d) < 1e-4) return e[13] + e[5] * y > 0 ? -999 : 999;
        const z = -(e[13] + e[5] * y) / d;
        return d < 0 ? MID - z : -999;
    }
    const worldY = (mat, x, y, z) => { const e = mat.elements; return e[1] * x + e[5] * y + e[9] * z + e[13]; };

    /** Modo e alvo históricos da pessoa em T. */
    function wish(p, T) {
        if (T < at(14, 23, 45)) return day(p, T);
        if (p.boat >= 0 && (p.bd ? p.bd.stage : T >= p.tb)) return 'boat';
        if (T >= p.tw) return 'sea';
        if (T < p.tOut) return T < T_HIT + 900 && p.watch !== undefined ? 'slot' : p.peek && T > p.peek[0] && T < p.peek[1] ? 'peek' : 'in';
        if (p.gang) { const g = p.gang.find((o) => T > o.t0 && T < o.t1); if (g) { p.duty = g; return 'gang'; } }
        if (p.bd) { if (p.bd.stay ? T > p.te - 420 && T < p.bd.e.d.b.t + 150 : T > p.tb - 420) return 'near'; } else if (p.boat >= 0 && T > p.tb - 420) return 'near';
        if (p.safe && T > p.tIn) return p.home ? 'in' : 'home';
        if (T > at(15, 0, 45) && (MID - nav.Z[p.slot]) < (nav.Y[p.slot] < 12 ? waterL : waterS) + p.margin && (p.boat >= 0 || p.h[0] > .1)) return 'aft';
        if (T > at(15, 2, 4) && p.h[1] < (T - at(15, 2, 4)) / 700) return 'aft';
        return 'slot';
    }

    /** Vida a bordo antes do choque: quantos ao ar livre em cada hora, e o passeio de cada um. */
    function day(p, T) {
        if (p.watch !== undefined || p.band !== undefined) return p.watch !== undefined ? 'slot' : 'in';
        const h = ((T / 3600 + 12) % 24 + 24) % 24;
        const leaving = T < 0 ? ss(T_START, -900, T) : T < 2400 ? 1 : T < 5400 ? .5 : 0;      // antes das 12h o convés vai enchendo
        const calls = (T > at(10, 18, 20) && T < at(10, 20, 20)) || (T > at(11, 11) && T < at(11, 13, 50)) ? .35 : 0;
        const share = Math.max(leaving * .44, calls, .15 * ss(8.4, 10.5, h) * (1 - ss(17.5, 19.2, h)) * (T > at(14, 9) ? .6 : 1), .008);
        if (p.cls === 'crew' && p.h[0] > .35) return 'in';
        if ((p.knot?.h ?? p.h[1]) > share) return 'in';
        p.wave = T > -900 && T < 1500 && p.h[2] < .6;
        // rodas grandes ficam conversando; metade das duplas passeia lado a lado; dos sozinhos, um terço para no parapeito
        const k = p.knot; p.walks = k ? k.l.length === 2 && k.r < .5 : p.h[3] < .66;
        return 'day';
    }
    const strollCell = (p, T, side = 0) => {
        const per = 42 + p.h[2] * 55; const k = Math.floor(T / per + p.h[3] * 9);
        const l = (p.wave || (k + p.id) % 3 === 0) && rail[p.day].length ? rail[p.day] : zone[p.day];
        const c = l[Math.floor(frac(Math.sin(p.id * 12.9898 + k * 78.233) * 43758.5453) * l.length)];
        if (!side) return c;
        const step = (i) => { const j = nav.nb[i * 8 + (nav.X[c] > 0 ? 1 : 0)]; return j < 0 ? i : j; };                   // quem acompanha vai do lado de dentro
        return step(step(c));
    };
    const frac = (x) => x - Math.floor(x);

    function target(p, T, mode) {
        if (mode === 'day') {
            if (p.wave) return rail[p.day][Math.floor(p.h[3] * rail[p.day].length)] ?? p.slot;
            const a = p.knot?.l[0]; if (p.walks) return a && a !== p ? strollCell(a, T, 1) : strollCell(p, T);
            return p.knot ? p.slot : rail[p.day][Math.floor(p.h[3] * rail[p.day].length)] ?? p.slot;
        }
        if (mode === 'peek') return p.peekSlot;
        if (mode === 'near') return p.near;
        if (T > p.leapT - 40 && p.cell >= 0) return p.leapSlot ??= brink(p);
        if (mode === 'aft') return T > at(15, 2, 11) && p.railSlot >= 0 ? p.railSlot : p.aftSlot;
        if (mode === 'gang') return p.duty.gates[p.hand];
        if (mode === 'home') return p.doorCell ?? (p.doorCell = door(p.cell >= 0 ? p.cell : p.slot));
        return p.slot;
    }
    /** Borda mais próxima, para quem decidiu pular. */
    function brink(p) { let b = p.aftSlot; let e = 1e9; for (const k in rail) for (const c of rail[k]) { if (!nav.lip[c]) continue; const d = Math.hypot(nav.X[c] - p.x, nav.Z[c] - p.z) + Math.abs(nav.Y[c] - p.y) * 4 + rnd(p, c % 97) * 7; if (d < e && !falls.near(c, p.id)) { e = d; b = c; } } return b; }
    /** Porta mais próxima, simplificada: da célula para dentro até encostar na superestrutura. */
    function door(c) { for (let i = 0; i < 40; i++) { const j = nav.nb[c * 8 + (nav.X[c] > 0 ? 1 : 0)]; if (j < 0) break; c = j; } return c; }

    function setClip(p, c, fade = .3) {
        if (p.clip === c) return;
        p.prev = p.clip; p.prevPhase = p.phase; p.mix = fade > 0 ? 1 : 0; p.fade = fade; p.clip = c; p.phase = p.h[1];
    }

    const falls = createFalls({ nav, lib, R, live, setClip, people });

    const from = new Int32Array(nav.N); const stamp = new Int32Array(nav.N); const front = new Int32Array(7000); let turnN = 0;
    /** Caminho célula a célula para quem ficou preso numa quina: até o alvo ou até dez passos adiante no campo f. Do fim para o começo. */
    function route(a, goal, f) {
        let n = 1; front[0] = a; stamp[a] = ++turnN; from[a] = -1;
        const visit = (c, j) => { if (j >= 0 && stamp[j] !== turnN && n < front.length) { stamp[j] = turnN; from[j] = c; front[n++] = j; } };
        for (let i = 0; i < n; i++) {
            const c = front[i]; if (c === goal || f[c] + 10 < f[a]) { const l = []; for (let k = c; k !== a; k = from[k]) l.push(k); return l; }
            for (let k = 0; k < 8; k++) visit(c, nav.nb[c * 8 + k]);
            const l = nav.link.get(c); if (l) for (const j of l) visit(c, j);
        }
        return null;
    }
    /** Quem parou num patamar sem ligação com a malha volta à célula ligada mais próxima. */
    const shore = (p, f) => { let b = -1; let e = 3; for (let x = -2.5; x <= 2.5; x += .5) for (let z = -2.5; z <= 2.5; z += .5) { const j = nav.find(p.x + x, p.z + z, p.y, 1.2); if (j < 0 || f[j] === 65535) continue; const d = Math.hypot(nav.X[j] - p.x, nav.Z[j] - p.z, (nav.Y[j] - p.y) * 1.5); if (d < e) { e = d; b = j; } } return b; };
    const climb = (p, j) => { p.climb = { t: 0, l: Math.max(1, Math.hypot(nav.X[j] - p.x, nav.Y[j] - p.y, nav.Z[j] - p.z)), a: [p.x, p.y, p.z], b: [nav.X[j], nav.Y[j], nav.Z[j]], c: j }; p.yaw = Math.atan2(nav.X[j] - p.x, nav.Z[j] - p.z); };

    /** Anda um passo pela malha na direção do alvo. Devolve a distância que falta (aprox.). */
    function step(p, goal, speed, dt) {
        if (p.cell < 0) { p.cell = goal; p.x = nav.X[goal]; p.z = nav.Z[goal]; p.y = nav.Y[goal]; return 0; }
        const far = Math.hypot(nav.X[goal] - p.x, nav.Z[goal] - p.z) + Math.abs(nav.Y[goal] - p.y) * 3;
        if (p.climb) {                                                       // no meio de uma escada
            p.climb.t += speed * .7 * dt / p.climb.l; const k = Math.min(1, p.climb.t);
            p.x = lerp(p.climb.a[0], p.climb.b[0], k); p.y = lerp(p.climb.a[1], p.climb.b[1], k); p.z = lerp(p.climb.a[2], p.climb.b[2], k);
            if (k >= 1) { p.cell = p.climb.c; p.climb = null; }
            return far;
        }
        if (far < .1) return 0;
        let tx = nav.X[goal]; let tz = nav.Z[goal];
        const f = toCell(goal);
        const same = nav.A[goal] === nav.A[p.cell] && far < 5;
        if (p.path && p.pathTo !== goal) p.path = null;
        if (p.path) {
            let j = p.path.at(-1); if (Math.hypot(nav.X[j] - p.x, nav.Z[j] - p.z) < .16) { p.path.pop(); j = p.path.at(-1); }
            if (j === undefined) p.path = null; else { if (Math.abs(nav.Y[j] - p.y) > .9) { climb(p, j); p.path.pop(); return far; } tx = nav.X[j]; tz = nav.Z[j]; p.next = j; }
        } else if (!same || f[p.cell] > 12) {
            let c = p.cell;
            for (let n = 0; n < 3; n++) {
                let b = f[c]; let bj = -1;
                for (let k = 0; k < 8; k++) { const j = nav.nb[c * 8 + ((k + p.id) & 7)]; if (j >= 0 && f[j] < b) { b = f[j]; bj = j; } }
                const l = nav.link.get(c);
                if (l && n === 0) for (const j of l) if (f[j] < b - 2) { climb(p, j); return far; }
                if (bj < 0) break;
                c = bj;
            }
            tx = nav.X[c]; tz = nav.Z[c]; p.next = c;
            if (c === p.cell) { tx = nav.X[goal]; tz = nav.Z[goal]; }
        }
        let dx = tx - p.x; let dz = tz - p.z; const l = Math.hypot(dx, dz) || 1; const s = Math.min(l, speed * dt);
        dx *= s / l; dz *= s / l;
        const wide = p.h[2] * .5 - .25;                                       // cada um segue uma linha um pouco ao lado
        if (l > 1 && !p.path) { const ox = -dz * wide; dz += dx * wide; dx += ox; }
        const go = (x, z) => { const c = nav.find(x, z, p.y, .8); if (c < 0) return false; p.x = x; p.z = z; p.cell = c; return true; };
        const x0 = p.x; const z0 = p.z;
        if (!go(p.x + dx, p.z + dz) && !go(p.x + dx, p.z)) go(p.x, p.z + dz);
        // sem sair do lugar por mais de um segundo: segue célula a célula
        p.since = (p.since ?? 0) + dt; if (p.since > 1.1) { if (!p.path && speed > .3 && Math.hypot(p.x - p.sx, p.z - p.sz) < .35) { p.path = route(p.cell, goal, f); p.pathTo = goal; if (p.path) p.path.push(p.cell); else { const j = shore(p, f); if (j >= 0) { climb(p, j); p.since = 0; return far; } } } p.since = 0; p.sx = p.x; p.sz = p.z; }
        dx = p.x - x0; dz = p.z - z0; if (dx * dx + dz * dz < 1e-8) return far;
        p.y += (nav.Y[p.cell] - p.y) * Math.min(1, dt * 9);
        const a = Math.atan2(dx, dz); p.yaw += Math.atan2(Math.sin(a - p.yaw), Math.cos(a - p.yaw)) * Math.min(1, dt * 7);
        return far;
    }

    /** A água chegou aos pés, ou o tempo saltou: já boiando. */
    function drop(p, x, z, vx = 0, vz = 0) { p.act = null; p.fly = false; p.held = false; p.climb = null; p.free = false; p.water = { x, y: 0, z, vx, vz, vy: 0, t: 0, stage: 2, bob: -.25, vb: 0, stun: 0, spill: rnd(p, 30) }; }

    /**
     * A mancha de gente depois do naufrágio, em volta de onde a popa sumiu. 70% em 26 grupos (gaussiana de 2 a 9 m), 30% soltos; o raio tem cauda,
     * r = 8 + 34·√(−2·ln(1 − 0,985·h)), e o contorno muda com o rumo. Sorteio fixo por pessoa, ninguém a menos de 90 cm de outro.
     * Quem salta no tempo já aparece no seu lugar; quem estava a bordo é levado até ele pela água que se abre quando a popa desce (1,5 m/s, some em 70 s).
     */
    const HEART = MID - 172;
    {
        const hash = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
        const spot = (a, u) => { const r = (8 + 34 * Math.sqrt(-2 * Math.log(1 - u * .985))) * (.6 + .8 * (.5 + .26 * Math.sin(a * 2 + 1.3) + .15 * Math.sin(a * 3 + 4.1) + .09 * Math.sin(a * 5 + .7))); return [Math.sin(a) * r, Math.cos(a) * r * 1.2]; };
        const foci = Array.from({ length: 26 }, (_, i) => [...spot(hash(i) * TAU, hash(i + 60)), 2 + 7 * hash(i + 120)]);
        const l = [];
        for (const p of people) {
            let [x, z] = spot(p.h[0] * TAU, p.h[1]);
            if (rnd(p, 50) < .7) { const f = foci[Math.floor(rnd(p, 51) * 26)]; const g = Math.sqrt(-2 * Math.log(1 - .97 * rnd(p, 52))) * f[2]; const a = rnd(p, 53) * TAU; x = f[0] + Math.sin(a) * g; z = f[1] + Math.cos(a) * g; }
            p.hx = x; p.hz = z; if (p.tOut !== Infinity) l.push(p);
        }
        for (let n = 0; n < 10; n++) {
            l.sort((a, b) => a.hx - b.hx);
            for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].hx - l[i].hx < .9; j++) {
                const dx = l[j].hx - l[i].hx; const dz = l[j].hz - l[i].hz; const d = Math.hypot(dx, dz) || .01; if (d >= .9) continue;
                const k = (.95 - d) / d / 2; l[i].hx -= dx * k; l[i].hz -= dz * k; l[j].hx += dx * k; l[j].hz += dz * k;
            }
        }
    }
    /** A correnteza espalha a mancha: 1,8 vez mais larga em 40 min. */
    const wide = (T) => 1 + .8 * clamp((T - T_SINK) / 2400);

    /** Lugar na água para quem já estava nela quando o tempo saltou. */
    function floatAt(p, T) {
        const x = p.hx * wide(T);
        drop(p, T < T_SINK && Math.abs(x) < 17 ? x + Math.sign(x) * 17 : x, HEART + p.hz * wide(T));
        p.water.t = Math.max(3, T - p.tw); p.water.bob = 0; p.water.born = true;
    }

    // hora em que cada um entra na água: calculada uma vez, percorrendo a atitude do casco
    {
        for (const p of people) {
            if (p.boat >= 0 && BOATS[p.boat].n !== 'A' && BOATS[p.boat].n !== 'B') continue;
            if (p.tOut === Infinity) { p.tw = Infinity; continue; }
            p.tw = p.boat >= 0 ? at(15, 2, 14, 30) + p.h[1] * 50 : T_SINK + 2 + p.h[2] * 8;
            p.dyn = true;
        }
    }

    /** T, passo visual, tempo do mar (s), câmera. Devolve o censo do momento. */
    function update(T, realDt, st, camera, height, env) {
        const dT = last === null ? Infinity : T - last;
        last = T;
        const rate = realDt > 0 ? Math.abs(dT) / realDt : 0;
        const jump = !isFinite(dT) || dT < -.5 || Math.abs(dT) > Math.max(12, realDt * 700);
        const dt = jump || dT === 0 ? 0 : realDt * (rate < 1.2 ? rate : Math.min(2.2, 1.2 + (rate - 1.2) * .03));      // com o tempo acelerado, o corpo só se apressa um pouco
        clockT += dt || 0; jumped = jump; flow = Math.min(dT * (1.5 * Math.exp(-Math.max(0, T - T_SINK) / 70) + .1), 2.4 * dt);
        const broken = T >= T_BREAK;
        const sunk = T > T_SINK + 3;
        const whole = ship.group.matrixWorld;
        const sternM = broken && ship.stern ? ship.stern.matrixWorld : whole;
        const bowM = broken && ship.bow ? ship.bow.matrixWorld : whole;
        waterS = waterline(broken ? sternM : whole, 18.4); waterL = waterline(broken ? sternM : whole, 10.5);
        readSlope(aft, sternM, broken, jump ? 0 : dt); readSlope(fore, bowM, false, jump ? 0 : dt);
        if (env.surge && T > SURGE) for (const b of ship.boats) if (b.afloat) b.g.updateMatrixWorld(true);          // a onda levantou os botes depois de ship.update: quem está sentado sobe junto
        falls.frame(dt, jump);
        boarding.frame(T, dt, jump, rate);
        tail.length = 0; fiddles.count = bows.count = 0;
        crowd.begin(camera, height);
        live.deck = 0; live.sea = 0; live.splash.length = 0; live.thud = 0;
        const night = env.night;
        const lampOn = env.power * night;
        const belts = T > at(15, 0, 20);
        const cold = T > at(14, 19) && T < at(15, 9);

        for (const p of people) {
            if (jump) p.home = p.safe && T > p.tIn;
            if (boarding.led(p)) { tail.push(p); continue; }
            let mode = wish(p, T);
            if (mode === 'in' && !jump && p.cell >= 0 && (p.mode === 'day' || p.mode === 'peek' || p.mode === 'home')) mode = 'home';          // recolhe-se andando até uma porta
            if (mode === 'home' && p.mode !== 'home') p.doorCell = null;
            if (mode === 'in' || (mode !== 'boat' && sunk && p.tw === Infinity)) { p.mode = 'in'; p.cell = -1; p.climb = null; p.free = false; continue; }
            if (p.boat >= 0 && mode === 'boat') { seat(p, T, st, dt, lampOn, jump); continue; }
            if (jump) { p.free = false; p.water = null; p.fly = false; p.act = null; p.up = 1; p.held = false; p.cell = -1; p.climb = null; }
            // ---- na água
            if (mode === 'sea' || p.water) {
                if (T > at(15, 3, 20)) { p.mode = 'sea'; continue; }
                if (!p.water) { if (jump || p.cell < 0) floatAt(p, T); else { v.set(p.x, p.y, p.z).applyMatrix4(MID - p.z < 141 ? bowM : sternM); if (v.y - (env.surge?.(v.x, v.z) ?? 0) < .6 || T > T_SINK + 20) drop(p, v.x, v.z); else mode = 'aft'; } }
                if (p.water) { if (p.fly && falls.fly(p, dt, p.water.z > MID - 141 ? fore : aft)) p.mode = mode; else { swimmer(p, T, dt, st, env); continue; } }
            }
            // ---- a bordo
            const post = mode === 'near' && p.bd ? boarding.place(p, T) : mode === 'gang' ? boarding.duty(p, T) : null;
            if (post && !jump && rate > 20 && p.cell >= 0 && Math.hypot(post.x - p.x, post.z - p.z) > 30) p.cell = -2;      // a 40× não dá tempo de caminhar entre dois botes
            const entering = p.cell < 0;
            const goal = post ? post.gate : target(p, T, mode);
            if (goal === undefined || goal < 0) continue;
            if (post) p.gate = goal;
            if (entering) {
                const c = !jump && p.cell === -1 ? door(goal) : goal;      // quem sai ao convés sai por uma porta
                p.free = !!post && c === goal; p.climb = null; p.path = null;
                p.cell = c; p.x = p.free ? post.x : nav.X[c] + (p.h[0] - .5) * .2; p.z = p.free ? post.z : nav.Z[c] + (p.h[1] - .5) * .2; p.y = nav.Y[c]; p.arrived = c === goal; p.v = 0; p.goal = goal; p.mode = mode;
                if (mode !== 'day') p.yaw = post ? post.yaw : p.h[2] * TAU;
            }
            if (entering && jump && !p.free && T > T_HIT && falls.settle(p, T, MID - p.z < 141 ? fore : aft, goal === p.railSlot) === 2) { p.cell = -1; floatAt(p, T); swimmer(p, T, dt, st, env); continue; }
            const s = MID - p.z;
            const sec = broken && s < 141 ? bowM : sternM;
            const lv = env.surge && T > SURGE ? env.surge(sec.elements[0] * p.x + sec.elements[4] * p.y + sec.elements[8] * p.z + sec.elements[12], sec.elements[2] * p.x + sec.elements[6] * p.y + sec.elements[10] * p.z + sec.elements[14]) : 0;
            const wy = worldY(sec, p.x, p.y, p.z) - lv;                         // altura sobre a água, com a onda
            if (T > T_HIT && wy < .25) { v.set(p.x, p.y, p.z).applyMatrix4(sec); drop(p, v.x, v.z, Math.sign(v.x) * (.3 + p.h[0] * .8), -.2 - p.h[1] * .6); swimmer(p, T, dt, st, env); continue; }
            const hurry = T > at(15, 1, 30) && T < T_SINK ? ss(at(15, 1, 30), at(15, 2, 12), T) : 0;
            const run = mode === 'aft' && (T > at(15, 2, 8) || waterS > s - 14);
            const pal = mode === 'day' && p.walks && p.knot ? p.knot.l[0] : p;
            const pace = mode === 'day' ? .82 + pal.h[0] * .4 : run ? 2.4 + p.h[0] * 1.1 : 1.1 + p.h[0] * .35 + hurry * .75;
            const sl = broken && s < 141 ? fore : aft;
            const deg = T > T_HIT ? sl.deg : 0;
            if (p.free) { p.up = 1; p.act = null; p.held = false; if (!boarding.stroll(p, post, dt) && post && p.arrived) boarding.stand(p, post, T, dt, st); }
            p.steady = p.boat >= 0 || p.safe || p.duty && mode === 'gang' || mode === 'near' || p.band !== undefined;
            const state = T > T_HIT && !p.free ? falls.act(p, T, dt, sl, wy) : 0;
            if (state === 2) { swimmer(p, T, dt, st, env); continue; }
            if (state === 0 && !p.free) {
                // subindo: devagar, curvado e, no fim, de quatro
                const up = -(Math.sin(p.yaw) * sl.x + Math.cos(p.yaw) * sl.z) / Math.max(.01, sl.sin);
                const steep = deg > 7 && up > .3;
                const crawl = steep && deg > 17 + rnd(p, 14) * 8;
                const want = crawl ? .5 : steep ? Math.min(pace, 1.75) * (1 - deg / 60) : pace * (1 - Math.min(.6, deg / 45));
                const ahead = mode === 'day' || deg > 14 ? 1 : falls.near(p.next ?? -1, p.id) ? .6 : 1;
                const x0 = p.x; const z0 = p.z; const y0 = p.y;
                let left = 1;
                if (p.arrived && mode === p.mode && goal === p.goal) left = 0; else if (dt > 0) {
                    const far = Math.hypot(nav.X[goal] - p.x, nav.Z[goal] - p.z) + Math.abs(nav.Y[goal] - p.y) * 3;
                    const aim = Math.min(want * ahead, .4 + far * 1.3);
                    p.v += clamp(aim - p.v, -3.5 * dt, 1.9 * dt);
                    left = step(p, goal, p.v, dt);
                } else if (entering) left = 0;
                p.arrived = left < .16 && !p.climb;
                if (goal !== p.goal) { p.goal = goal; p.arrived = p.arrived && entering; }
                if (post && left < 1.1 && !p.climb) { p.free = true; p.arrived = false; }
                if (p.arrived) { p.v = 0; if (mode === 'home') { p.home = p.safe && T > p.tIn; p.cell = -1; p.mode = 'in'; continue; } }
                p.held = p.arrived && T > at(15, 1, 50) && nav.grab[p.cell] === nav.grab[p.cell] && (goal === p.railSlot || goal === p.leapSlot || rnd(p, 15) < .5);
                // o ciclo do passo segue o chão percorrido, para o pé não patinar
                const gone = Math.hypot(p.x - x0, p.y - y0, p.z - z0);
                if (dt > 0) p.gait = p.gait + (gone / dt - p.gait) * Math.min(1, dt * 8) || 0;
                if (!p.arrived) { setClip(p, crawl ? C.crawl : steep ? C.climb : run || pace > 2 ? (p.kind === 'w' || p.h[3] < .3 ? C.runhold : C.run) : pace > 1.55 ? C.rush : mode === 'day' ? (pace < 1.04 ? C.stroll : C.walk) : cold && p.h[3] < .55 ? C.walkcold : C.walk, .35); if (crawl) p.up = Math.max(0, p.up - dt * 6); } else stand(p, T, mode, deg, dt, entering);
                const walking = p.clip.speed;
                p.phase = (p.phase + (walking ? Math.abs(p.gait) * dt / (walking * lib.rigs[p.look.rig].hip * p.look.scale) / p.clip.sec : dt * (1 + hurry * .2) / p.clip.sec)) % 1;
            }
            falls.mark(p);
            p.mode = mode;
            deck(p, T, dt, sl, s, belts, lampOn, camera, env);
        }
        // crianças de mão dada: depois dos adultos
        for (const p of tail) {
            const a = p.with;
            if (a.mode === 'in' || a.mode === 'boat' || a.cell < 0 || a.water || T < p.tOut) { p.mode = 'in'; p.cell = -1; p.free = false; continue; }
            if (jump) p.cell = -1;
            boarding.follow(p, a, dt); p.mode = a.mode; p.v = 0;
            const s = MID - p.z; deck(p, T, dt, broken && s < 141 ? fore : aft, s, belts, lampOn, camera, env);
        }
        if (env.quay?.visible) pier(T, clockT, env.quay.position);
        if (tenders && T > at(10, 17, 40) && T < at(10, 20, 5)) tenders.cherbourg(T, clockT, origin);
        if (tenders && T > at(11, 10, 30) && T < at(11, 13, 26)) tenders.queenstown(T, clockT, origin);
        const o = rowOars(T, st);
        oars.count = o;
        oars.instanceMatrix.needsUpdate = true;
        crowd.end();
        return live;
    }

    /** Desenha quem está no convés: de pé, o corpo busca a vertical do mundo; caído, acompanha o convés. */
    function deck(p, T, dt, sl, s, belts, lampOn, camera, env) {
        if (p.mix > 0) p.mix = Math.max(0, p.mix - dt / (p.fade || .3));
        live.deck++;
        falls.hug(p, jumped); falls.attitude(p, sl, q, v);
        p.look.mask = belts && p.role !== 'band' && (p.bd || p.h[3] < ss(at(15, 0, 15), at(15, 1, 0), T) * .93) ? p.look.bare | BELT : p.look.bare;
        if (!p.free || env.near) aside(v, camera.position, env.near ? 1 : 1.7);
        if (p.clip === C.violin && p.mix < .4) play(p);
        crowd.add(p.look, v.x, v.y, v.z, q.x, q.y, q.z, q.w, p, (s > 60 && s < 210 ? .62 : .34) * lampOn);
    }

    const fa = new THREE.Vector3(); const fb = new THREE.Vector3(); const fc = new THREE.Vector3(); const fx = new THREE.Vector3();
    /** Violino do queixo à mão esquerda; arco da mão direita às cordas. */
    function play(p) {
        const rig = lib.rigs[p.look.rig]; const J = rig.joints; const B = lib.bone; const at1 = (o, b, x, y, z) => lib.point(p.clip, p.phase, p.look.rig, B[b], o.set(J[B[b]][0] + x, J[B[b]][1] + y, J[B[b]][2] + z)).multiplyScalar(p.look.scale).applyQuaternion(q).add(v);
        at1(fa, 'chest', .085, .2, .1); at1(fb, 'handL', .0, -.05, .03); at1(fc, 'handR', 0, -.08, .03);
        const n = fiddles.count++; bows.count++;
        fb.sub(fa).normalize(); fx.crossVectors(Y, fb).normalize(); const up = fc.clone(); up.crossVectors(fb, fx);
        m.makeBasis(fx, up, fb).setPosition(fa); fiddles.setMatrixAt(n, m); fiddles.instanceMatrix.needsUpdate = true;
        fx.copy(fa).addScaledVector(fb, .23).addScaledVector(up, .045).sub(fc).normalize(); fb.crossVectors(Y, fx).normalize(); up.crossVectors(fx, fb);
        m.makeBasis(fb, up, fx).setPosition(fc); bows.setMatrixAt(n, m); bows.instanceMatrix.needsUpdate = true;
    }
    /**
     * Parado no lugar. Turno de cada gesto: 13 a 26 s na calma, 6 a 12 s no medo. Em roda, fala um de cada vez, e os outros olham para o centro;
     * casais se aproximam até 38 cm para o abraço.
     */
    function stand(p, T, mode, deg, dt, entering) {
        const snap = jumped || entering; const e = nav.edge[p.cell];
        const span = (13 + p.h[1] * 13) * (1 - .52 * fear(T));
        const u = frac(Math.sin((p.id + 1) * 91.7 + Math.floor(clockT / span + p.h[2] * 5) * 37.31) * 43758.5453);
        if (p.band !== undefined && T > at(15, 0, 15) && T < at(15, 2, 13)) { setClip(p, p.band < PLAYERS ? C.violin : C[gesture(T, u, 'hear')]); face(p, (p.h[2] - .5) * (1.6 + (p.band % 3) * .3), dt, snap); return; }
        if (deg > 9 && p.held) { setClip(p, falls.grip(p), .4); face(p, falls.gripYaw(p), dt, snap, false); return; }
        if (deg > 6 && T > T_HIT && rnd(p, 18) < (deg - 6) / 11) { setClip(p, u < .22 ? C.panic : C.stagger, .4); return; }
        const own = (p.h[2] - .5) * .5;
        if (mode === 'day' && p.wave) { if (face(p, Math.sign(p.x) * Math.PI / 2 + own, dt, snap)) setClip(p, u < .24 ? C.cheer : u < .6 ? C.wave : C.lookout, .5); return; }
        const k = p.knot; const here = (o) => o.arrived && o.cell >= 0 && (o.mode === 'slot' || o.mode === 'day') && !o.act && !o.water && Math.hypot(o.x - k.x, o.z - k.z0) < 2;
        if (k && (mode === 'slot' || (mode === 'day' && !p.walks)) && deg < 9 && Math.hypot(p.x - k.x, p.z - k.z0) < 2) {
            let n = 0; let me = -1; for (const o of k.l) if (o === p || here(o)) { if (o === p) me = n; n++; }
            if (n > 1) {
                const hug = k.pair && n === 2 && frac(k.r * 7 + Math.floor(clockT / (24 + k.r * 16) + k.r) * .618) < closeness(T);
                const dx = nav.X[p.slot] - k.x; const dz = nav.Z[p.slot] - k.z0; const l = Math.hypot(dx, dz) || 1; const r = hug ? .19 / l : 1; const tx = k.x + dx * r; const tz = k.z0 + dz * r;
                const far = Math.hypot(tx - p.x, tz - p.z); const go = snap ? 1 : far > 1e-3 ? Math.min(1, dt * .55 / far) : 0; p.x += (tx - p.x) * go; p.z += (tz - p.z) * go;
                if (!face(p, Math.atan2(k.x - p.x, k.z0 - p.z) + (hug ? 0 : own * .4), dt, snap)) return;
                const turn = Math.floor(clockT / (7 + k.r * 5) * (1 + .5 * fear(T)) + k.r * 9) % n;
                setClip(p, hug ? C.embrace : C[gesture(T, u, turn === me ? 'say' : 'hear', p.kind)], hug ? .8 : .55); return;
            }
        }
        const g = gesture(T, u, '', p.kind);
        const out = e && (g === 'lookout' || mode === 'peek' || mode === 'day'); const near = mode === 'near' || (mode === 'slot' && p.boat >= 0);
        if (out ? !face(p, e * Math.PI / 2 + own, dt, snap) : near && !face(p, Math.sign(p.x) * Math.PI / 2 + own, dt, snap)) return;
        setClip(p, C[g], .55);
    }
    /** Vira para a: até 2,4 rad/s, com passos no lugar se a volta é grande. true quando já dá para gesticular. */
    function face(p, a, dt, snap, steps = true) {
        const d = Math.atan2(Math.sin(a - p.yaw), Math.cos(a - p.yaw));
        if (snap) { p.yaw = a; return true; }
        const go = clamp(d * Math.min(1, dt * 4), -2.4 * dt, 2.4 * dt); p.yaw += go;
        if (!steps || Math.abs(d) < (p.clip === C.walk ? .12 : .6)) return true;
        setClip(p, C.walk, .3); p.gait = dt > 0 ? Math.min(.55, Math.abs(go) / dt * .3) : 0; return false;
    }

    /** No ar, mergulhado ou boiando. */
    function swimmer(p, T, dt, st, env) {
        const w = p.water; p.mode = 'sea'; p.cell = -1; p.climb = null;
        live.sea++;
        const level = env.surge?.(w.x, w.z) ?? 0; let slow = 1;
        if (p.fly && falls.wet(p, level)) p.fly = false;
        if (w.stage === 1 && falls.sink(p, dt, level)) { w.stage = 2; w.t = 0; w.bob = w.y - level - w.hy; w.vb = w.vy; p.yaw = w.yaw; }
        if (w.stage === 2) {
            w.t += dt;
            const e = Math.max(w.t, T - Math.max(p.tw, T_SINK));
            const still = e > p.tau || w.t < w.stun;                             // volta à tona atordoado
            const sw = !still && p.h[3] < .4 && e < p.tau * .5;
            setClip(p, still ? C.drift : sw ? C.swim : C.tread, w.born ? 0 : 1.2); if (w.born) { p.mix = 0; w.born = false; }        // quem já estava na água nasce boiando
            const a = p.h[0] * TAU + Math.sin(st * .05 + p.h[1] * 9) * .6; const k = (sw ? .42 : .03) * dt;
            // a água que passa por cima do convés leva a pessoa para fora do casco
            const out = T < T_SINK && Math.abs(w.x) < 16 ? Math.sign(w.x || 1) * (.5 + (w.spill ?? .5)) : 0;
            w.vx += (out - w.vx) * Math.min(1, dt * .8); w.vz -= w.vz * Math.min(1, dt * .8);
            w.x += Math.sin(a) * k + w.vx * dt; w.z += Math.cos(a) * k + w.vz * dt;
            if (T > T_SINK && dt > 0) { const dx = p.hx * wide(T) - w.x; const dz = HEART + p.hz * wide(T) - w.z; const d = Math.hypot(dx, dz); const go = Math.min(d * .5, flow, d > 90 ? .1 * dt : 1); if (d > .5) { w.x += dx / d * go; w.z += dz / d * go; } }
            if (sw && w.t > w.stun + 1) p.yaw += Math.atan2(Math.sin(a - p.yaw), Math.cos(a - p.yaw)) * Math.min(1, dt * 1.5);
            w.vb += (-w.bob * 11 - w.vb * 2.6) * dt; w.bob += w.vb * dt;
            slow = 1 - .35 * clamp((T - p.tw) / 900);
        }
        p.phase = (p.phase + dt * (p.fly ? w.tempo : slow) / p.clip.sec) % 1;
        if (p.mix > 0) p.mix = Math.max(0, p.mix - dt / (p.fade || .3));
        if (w.stage === 2) { q.setFromAxisAngle(Y, p.yaw); v3.set(0, level + w.bob + p.h[2] * .05 + Math.sin(st * .9 + p.h[0] * 20) * .05 - w.y, 0); } else falls.pose(p, q, v3);
        p.look.mask = p.h[3] < .93 ? p.look.bare & ~(p.kind === 'm' ? 0x3c : 0x118) | BELT : p.look.bare;
        if (w.stage !== 1 || w.y > level - 3) crowd.add(p.look, w.x + v3.x, w.y + v3.y, w.z + v3.z, q.x, q.y, q.z, q.w, p, 0);
    }

    /** Quem está perto da câmera abre caminho: d = 0 vira `gap` metros e, a partir de 1,7 × gap, ninguém se mexe. */
    function aside(at, eye, gap) {
        const dx = at.x - eye.x;
        const dz = at.z - eye.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.7 * gap || Math.abs(at.y - eye.y) > 2.6) return;
        const k = (gap + d * .41) / Math.max(d, .02);
        at.x = eye.x + dx * k;
        at.z = eye.z + dz * k;
    }

    function seat(p, T, st, dt, lampOn, jump) {
        const b = p.ship ??= ship.boats.find((o) => o.n === BOATS[p.boat].n);
        p.mode = 'boat';
        if (!b.g.visible) return;
        if (jump) { p.climb = null; p.water = null; p.fly = false; p.act = null; p.cell = -1; p.mix = 0; }
        const [x, y, z, yaw, role] = p.place;
        const flip = b.n === 'B';
        if (p.bd && boarding.aboard(p, dt, st, v, q)) { if (p.mix > 0) p.mix = Math.max(0, p.mix - dt / (p.fade || .3)); } else {
            p.cell = -1; p.free = false;
            if (role === 'row' && b.afloat && b.rowing > 0) { p.clip = C.row; p.mix = 0; p.phase = frac(st / C.row.sec * (.8 + .25 * b.rowing) + p.boat * .37); } else {
                setClip(p, role === 'steer' ? C.steer : role === 'stand' ? (p.h[0] < .5 ? C.huddle : C.idle) : p.h[0] < .72 ? C.sitcold : C.sit, .4);
                p.phase = (p.phase + dt / p.clip.sec) % 1;
                if (p.mix > 0) p.mix = Math.max(0, p.mix - dt / .4);
            }
            if (!p.bd) {
                v.set(x, y, z).applyMatrix4(b.g.matrixWorld);
                if (flip) { v2.set(x, 0, z).applyMatrix4(b.g.matrixWorld); v.set(v2.x, b.g.position.y + y, v2.z); }
                q.setFromAxisAngle(Y, yaw);
                if (!flip) q.premultiply(qs.setFromRotationMatrix(m.extractRotation(b.g.matrixWorld))); else q.premultiply(q2.setFromAxisAngle(Y, b.g.rotation.y));
            }
        }
        const top = ship.group.matrixWorld.elements[13] + 18;
        const lamp = (b.afloat ? .16 * Math.exp(-Math.abs(Math.abs(v.x) - 16) / 26) : lerp(.2, .5, clamp(v.y / top))) * lampOn * (T < T_LIGHTS ? 1 : 0);
        p.look.mask = p.h[3] < .95 || p.cls === 'crew' ? p.look.bare | BELT : p.look.bare;
        crowd.add(p.look, v.x, v.y, v.z, q.x, q.y, q.z, q.w, p, lamp);
    }

    /** Remada: a mesma curva do clipe "row" (people_anim.py). a = avanço do punho, h = altura. */
    const ease = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
    const HK = [[0, .02], [.06, .09], [.22, .1], [.4, .08], [.48, -.02], [.7, -.05], [.92, -.05], [1, .02]];
    const oarH = (t) => { let i = 1; while (HK[i][0] < t) i++; const [a, x] = HK[i - 1]; const [b, y] = HK[i]; return x + (y - x) * ease(a, b, t); };
    const blades = [];
    function rowOars(T, st) {
        let n = 0; blades.length = 0;
        for (const p of people) {
            if (p.mode !== 'boat' || p.place[4] !== 'row') continue;
            const b = ship.boats.find((o) => o.n === BOATS[p.boat].n);
            if (!b.afloat || !b.g.visible || n >= 150) continue;
            const [x, y, z, , , side] = p.place;
            const t = b.rowing > 0 ? frac(st / C.row.sec * (.8 + .25 * b.rowing) + p.boat * .37) : .7;
            const a = 1 - ease(.02, .42, t) + ease(.5, .98, t);
            v.set(x, y + lib.seat + .48 + oarH(t), z - .16 - .46 * a);
            v2.set(side * (b.cut ? 1.06 : b.col ? 1.2 : 1.36), b.col ? .82 : b.cut ? 1.12 : 1.28, z - .3);
            v3.copy(v2).sub(v).normalize();
            // o eixo do remo é +x do modelo, punho na origem
            m.makeBasis(v3, v.clone().crossVectors(new THREE.Vector3(0, 0, 1), v3).normalize(), new THREE.Vector3().crossVectors(v3, v.clone().crossVectors(new THREE.Vector3(0, 0, 1), v3).normalize()));
            v.set(x, y + lib.seat + .48 + oarH(t), z - .16 - .46 * a);
            m.setPosition(v);
            m2.multiplyMatrices(b.g.matrixWorld, m);
            oars.setMatrixAt(n++, m2);
            // a pá marca a água uma vez ao entrar e outra ao sair
            const wet = b.rowing > 0 && t > .04 && t < .46;
            if (wet !== p.wet) {
                if (p.wet !== undefined && b.rowing > 0) { v.set(3.9, 0, 0).applyMatrix4(m2); blades.push([v.x, v.z, wet ? .8 : .4]); }
                p.wet = wet;
            }
        }
        return n;
    }

    /** Censo pela história (não pelo que está desenhado): a bordo, nos botes, na água, botes lançados. */
    function census(T) {
        let boats = 0; let sea = 0; let down = 0;
        for (const b of BOATS) if (T >= b.t) down++;
        for (const p of people) if (T >= p.tb && p.boat >= 0) boats++;
        if (T > T_SINK) sea = Math.max(0, Math.round((TOTAL - boats) * .72 * (1 - ss(T_SINK + 300, T_SINK + 2400, T))));
        else if (T > at(15, 2, 14)) sea = Math.round(LOST * .3 * ss(at(15, 2, 14), T_SINK, T));
        const aboard = T >= T_SINK ? 0 : TOTAL - boats - sea;
        return { aboard, boats, sea, down, lost: TOTAL - aboard - boats - sea };
    }

    /** Quem está nos barcos auxiliares das duas escalas; pontos em calls-points.json. */
    function visit(points) {
        tenders = {};
        for (const k in points) tenders[k] = createPierCrowd({ zones: points[k], gangways: [] }, crowd, C, R, share);
    }

    /** Corte de câmera: no próximo quadro, cada um aparece onde a hora manda, sem o atraso acumulado no acelerado. */
    const cut = () => { last = null; };
    return { update, cut, visit, census, boarding, crowd, people, blades, live, nav, oars, lib, byOut, dispose() { crowd.dispose(); oarGeo.dispose(); } };
}

function shuffle(l, R) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }

/** Violino de 59 cm: queixeira em z = 0, voluta no fim. */
function fiddleGeometry() {
    const s = new THREE.Shape(); const w = [[0, .02], [.02, .07], [.08, .083], [.14, .06], [.18, .055], [.22, .058], [.28, .1], [.33, .085], [.355, .03]];
    const half = new THREE.CatmullRomCurve3(w.map(([z, x]) => new THREE.Vector3(x, .355 - z, 0))).getPoints(26);
    s.moveTo(half[0].x, half[0].y); for (const q of half) s.lineTo(q.x, q.y); for (const q of half.reverse()) s.lineTo(-q.x, q.y);
    const body = new THREE.ExtrudeGeometry(s, { depth: .034, bevelEnabled: true, bevelSize: .004, bevelThickness: .005, bevelSegments: 1, steps: 1 }).rotateX(Math.PI / 2).translate(0, .017, 0).toNonIndexed();
    const neck = new THREE.BoxGeometry(.026, .02, .24).translate(0, .022, .46).toNonIndexed(); const board = new THREE.BoxGeometry(.03, .008, .3).translate(0, .038, .37).toNonIndexed(); const scroll = new THREE.CylinderGeometry(.018, .018, .03, 9).rotateZ(Math.PI / 2).translate(0, .015, .585).toNonIndexed();
    const g = new THREE.BufferGeometry(); const l = [body, neck, board, scroll];
    for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.Float32BufferAttribute(l.flatMap((o) => [...o.attributes[k].array]), 3));
    return g;
}

/** Remo de freixo de 4,3 m: punho em x = 0, pá no fim. */
function oarGeometry() {
    const loom = new THREE.CylinderGeometry(.024, .034, 3.5, 7).rotateZ(-Math.PI / 2).translate(1.65, 0, 0);
    const blade = new THREE.BoxGeometry(.95, .02, .15, 3, 1, 1).translate(3.8, 0, 0);
    const g = new THREE.BufferGeometry();
    const P = []; const N = []; const I = []; let o = 0;
    for (const s of [loom, blade]) { P.push(...s.attributes.position.array); N.push(...s.attributes.normal.array); I.push(...[...s.index.array].map((i) => i + o)); o += s.attributes.position.count; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    return g;
}
