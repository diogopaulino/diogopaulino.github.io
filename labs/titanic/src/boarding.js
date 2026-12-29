/**
 * boarding — embarque nos botes, gesto por gesto.
 *
 * Cada bote tem duas entradas, a 1,10 m do meio. Em cada uma, uma pessoa por vez: sai da fila, para na marca à beira do convés,
 * dá a mão ao marinheiro que está no bote e ao ajudante do convés, passa a borda (clipe `embark`), anda curvada pelos bancos e senta.
 * A hora de cada um (`p.tb`) é fixa e irregular; o gesto corre em tempo de corpo, nunca mais depressa:
 *  - se o tempo acelera e a entrada não dá conta, quem está no fim da fila já aparece sentado; ninguém corre nem salta;
 *  - lugares do bordo de fora e das pontas enchem primeiro, para que ninguém passe por cima de quem já sentou;
 *  - criança vai de mão dada e é içada por cima da borda, com o adulto dela logo atrás; alguns homens levam a família até a entrada e ficam;
 *  - o último entra 100 s antes do lançamento; os dois marinheiros sentam depois dele, e só então o bote desce.
 * Dentro do bote, quem anda desvia dos joelhos de quem já sentou (até 1,1 m/s de lado), para em pé 32 cm à frente do lugar,
 * vira de costas para o banco e só então senta.
 * O vão e a diferença de altura entre convés e bote vêm da posição real dos dois a cada quadro (adernado a bombordo, chegava a 0,6 m).
 */
import * as THREE from 'three';
import { FALLS } from './ship.js?v=7';
import { fear, gesture } from './moods.js?v=7';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const DECK = 18.36;
/** Medidas por tipo (m, referencial do bote): entrada, linha dos bancos laterais (o desmontável não tem), altura dos bancos e do estrado, travessas. */
const KIND = {
    boat: { z: 1.1, x: 1.17, y: 1, floor: .3, side: 1, bars: [-2.74, -1.645, -.55, .55, 1.645, 2.74] },
    cutter: { z: .92, x: .9, y: .78, floor: .25, side: 1, bars: [-2.3, -1.38, -.46, .46, 1.38, 2.3] },
    col: { z: 1, x: .93, y: .42, floor: .134, side: 0, bars: [-2.51, -1.5, -.5, .5, 1.5, 2.51] }
};
const REACH = .95;                                    // percurso do clipe, da marca ao banco
const LINE = 10;                                     // quantos cabem na fila antes de virar aglomerado

/** Percurso gravado com o clipe: 17 pontos (x à esquerda, y, z à frente). */
function along(root, u, i) { const f = clamp(u) * 16; const k = Math.min(15, Math.floor(f)); return root[k][i] + (root[k + 1][i] - root[k][i]) * (f - k); }

export function createBoarding({ nav, ship, lib, R, setClip }) {
    const C = lib.clips;
    const v = new THREE.Vector3();
    const qa = new THREE.Quaternion();
    const qb = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const inv = new THREE.Matrix4();
    const docks = new Map();
    let clock = 0;
    let rate = 1;

    const bar = (k, z) => k.bars.reduce((a, t) => (Math.abs(t - z) < Math.abs(a - z) ? t : a));
    /** Altura do que há debaixo dos pés dentro do bote: banco lateral, travessa ou estrado. */
    const level = (k, x, z) => ((k.side && Math.abs(x) > k.x - .19) || Math.abs(z - bar(k, z)) < .2 || Math.abs(z) > 2.9 ? k.y : k.floor);

    /**
     * Distribui lugares e horas num bote. `list` traz a tripulação primeiro; `seats` = leme e remos, `rest` = os outros lugares.
     * O leme e os dois que recebem os passageiros são sempre marinheiros.
     */
    function load(b, kind, list, seats, rest, rowers) {
        const k = KIND[kind]; const side = b.side;
        const d = { b, k, side, entries: [], spots: 0, lit: false };
        for (const e of [1, -1]) {
            const cell = nav.close(side * 10.4, 18.4, b.home.z + e * k.z, 4);
            d.entries.push({ d, z: e * k.z, list: [], i: 0, cur: null, hand: null, helper: null, called: false, x: 0, y: 0, sz: 0, m: .3, dx: 0, dy: 0, gate: cell });
        }
        const [A, B] = d.entries;
        const crew = list.filter((p) => p.cls === 'crew'); const others = list.filter((p) => p.cls !== 'crew');
        const steer = crew.shift() ?? others.shift(); steer.place = seats[0];
        const hand = crew.shift() ?? others.shift(); hand.place = seats[1];
        const mate = crew.length ? crew.shift() : steer;
        if (mate !== steer) mate.place = seats[2];
        A.hand = hand; B.hand = mate;
        const places = seats.slice(mate === steer ? 2 : 3, rowers + 1).concat(rest).slice(0, list.length - (mate === steer ? 2 : 3));
        // remos para marinheiros; onde faltaram, remou quem estava ali (no 6 e no 8, mulheres)
        const men = others.filter((p) => p.kind === 'm');
        for (const s of places) if (s[4] === 'row') { const p = crew.shift() ?? men.shift() ?? others.find((o) => o.kind === 'w'); if (!p) break; p.place = s; s.who = p; const i = others.indexOf(p); if (i >= 0) others.splice(i, 1); }
        // criança e adulto juntos; depois, mulheres antes dos homens, sem regra rígida
        const kids = others.filter((p) => p.kind === 'c'); const women = others.filter((p) => p.kind === 'w'); const rem = others.filter((p) => p.kind === 'm');
        const units = [];
        for (const c of kids) { const a = women.pop() ?? rem.pop(); if (a) { c.with = a; units.push([R() * .7, c, a]); } else units.push([R() * .7, c]); }
        for (const p of women) units.push([R() * .8, p]);
        for (const p of [...rem, ...crew]) units.push([.2 + R() * .8, p]);
        units.sort((p, q) => p[0] - q[0]);
        const want = (s, e) => (s[0] * side > .2 ? 0 : Math.abs(s[0]) <= .6 ? 100 : 200) - Math.abs(s[2] - e.z) * 10;
        let na = 0; let nb = 0; const pa = []; const pb = [];
        for (const s of [...places].sort((p, q) => Math.abs(q[2]) - Math.abs(p[2]))) if (s[2] > .3 || (s[2] > -.3 && na <= nb)) { pa.push(s); na++; } else { pb.push(s); nb++; }
        pa.sort((p, q) => want(p, A) - want(q, A)); pb.sort((p, q) => want(p, B) - want(q, B));
        A.list.push(hand); B.list.push(mate); if (mate !== steer) B.list.push(steer);
        let turnA = true;
        const give = (e, l, p) => { while (l.length && l[0].who) e.list.push(l.shift().who); p.place = l.shift(); e.list.push(p); };
        for (const u of units) {
            const room = (l, n) => l.reduce((o, s) => o + !s.who, 0) >= n;
            const n = u.length - 1; let e = turnA ? A : B; let l = turnA ? pa : pb;
            if (!room(l, n)) { e = turnA ? B : A; l = turnA ? pb : pa; }
            if (room(l, n)) for (const p of u.slice(1)) give(e, l, p);
            else for (const p of u.slice(1)) { if (room(pa, 1)) give(A, pa, p); else give(B, pb, p); p.with = null; }
            turnA = !turnA;
        }
        for (const s of pa) A.list.push(s.who); for (const s of pb) B.list.push(s.who);
        for (const s of places) delete s.who;
        for (const e of d.entries) {
            const pass = e.list.filter((p) => p !== hand && p !== mate && p !== steer);
            const w = pass.map((p, i) => (i && pass[i - 1].with === p ? .5 : .5 + R() + (R() < .12 ? 1.3 : 0)));
            const total = w.reduce((a, x) => a + x, 0) || 1; let sum = 0;
            const from = b.open + (e === A ? 22 : 30); const to = b.t - 100;
            pass.forEach((p, i) => { sum += w[i] * (.75 + R() * .5) ; p.tb = from + (to - from) * Math.min(1, sum / total); if (i && p.tb < pass[i - 1].tb + 4) p.tb = pass[i - 1].tb + 4; });
            e.list[0].tb = b.open + 3; if (e === B && mate !== steer) steer.tb = b.open + 11;
            e.list.forEach((p) => { p.bd = { e, k: 0, stage: 0, u: 0, x: 0, y: 0, z: 0, y0: 0, leg: 0, yaw: 0, lean: 0, leanTo: 0, back: 0, ox: 0, oz: 0 }; p.shy = p.kind === 'w' && !p.with && R() < .14; });
            e.list[0].bd.hand = true;
            for (const p of pass) if (p.kind === 'c' && p.with) p.with.kid = p;
        }
        docks.set(b, d);
        return d;
    }

    /** Homem que leva alguém até a entrada e fica: ocupa lugar na fila, depois um canto junto à borda. */
    function escort(p, b) {
        const d = docks.get(b); const e = d.entries[d.spots % 2]; if (d.spots >= 4) return false;
        const l = e.list; const at = l.findIndex((o, i) => i > 1 + d.spots * 2 && o.kind === 'w' && o.cls === p.cls && !o.kid && !(l[i + 1]?.bd.stay));
        if (at < 0) return false;
        p.bd = { e, k: 0, stage: 0, stay: true, after: l[at], spot: [[2.45, .85], [-2.1, .85], [2.6, 1.6], [-2.3, 1.65]][d.spots++] };
        p.te = l[at].tb; l.splice(at + 1, 0, p);
        return true;
    }
    function seal() { for (const d of docks.values()) for (const e of d.entries) e.list.forEach((p, i) => { p.bd.k = i; }); }

    /** Onde está cada entrada agora, no referencial do navio: distância da marca à beira, sobra do vão e diferença de altura. */
    function measure(e) {
        const { b, k, side } = e.d;
        v.set(-side * k.x, level(k, k.x, e.z), e.z).applyMatrix4(b.g.matrixWorld).applyMatrix4(inv);
        const out = side * v.x - b.half;                                        // da beira do convés ao ponto onde se pisa
        e.sz = v.z; e.m = clamp(REACH - out, .2, .62); e.dx = out + e.m - REACH; e.dy = v.y - DECK - .2; e.x = side * (b.half - e.m); e.y = v.y;
    }

    const due = (p, T) => T >= p.tb;
    const done = (p) => p.bd.stage === 4 || p.bd.stage === 5;
    const start = (p, T) => { const { b } = p.bd.e.d; p.bd.stage = !due(p, T) ? 0 : p.bd.hand && T < b.t - 45 ? 5 : 4; p.bd.u = 0; p.bd.lean = 0; p.bd.back = 0; p.bd.ox = p.bd.oz = 0; p.bd.met = p.bd.stage === 5; };

    /** Um passo de todas as entradas. Depois de um salto no tempo, cada um já está onde a hora manda. */
    function frame(T, dt, jump, r) {
        clock += dt; rate = Math.max(1, r);
        inv.copy(ship.group.matrixWorld).invert();
        for (const d of docks.values()) {
            const { b } = d; b.g.updateWorldMatrix(false, false);
            if (jump) for (const e of d.entries) { e.cur = null; e.i = 0; for (const p of e.list) { if (!p.bd.stay) start(p, T); if (T >= (p.bd.stay ? p.te + 5 : p.tb)) e.i = p.bd.k + 1; } }
            d.lit = T > b.pre - 60 && T < b.t + 330;
            if (!d.lit) continue;
            let left = 0;
            for (const e of d.entries) {
                measure(e);
                if (jump) continue;
                const l = e.list;
                if (T > b.t - Math.max(3, 11 * rate)) { for (const p of l) if (!p.bd.stay && p.bd.stage < 1) { p.bd.stage = 4; p.free = false; } e.i = l.length; }
                while (e.i < l.length && (l[e.i].bd.stage > 0 || (l[e.i].bd.stay && T > l[e.i].te + 2 && (done1(l[e.i].bd.after) || l[e.i].bd.after.bd.k > e.i)))) e.i++;
                // tempo acelerado: a entrada tem fila vencida; quem ainda está atrás já aparece no lugar
                let late = 0; for (let i = e.i; i < l.length; i++) { const p = l[i]; if (p.bd.stay || p.bd.stage || p.tb > T) continue; if (++late > 2 && !(p.with && p.with.bd.k - p.bd.k === 1 && late < 4)) { p.bd.stage = p.bd.hand ? 5 : 4; p.free = false; p.mix = 0; } }
                pass(e, T);
                const p = l[e.i]; e.called = !!p && T > b.open - 12 && T >= (p.bd.stay ? p.te : p.tb) - 3.5 * rate;
                const cur = e.cur; const clear = !cur || cur.bd.stage > 2 || (cur.bd.stage === 2 && Math.hypot(cur.bd.x + d.side * d.k.x, cur.bd.z - e.z) > .72);
                const helped = e.hand.bd.stage === 5 || p === e.hand || p?.bd.k < 3;
                if (p && e.called && !p.bd.stay && due(p, T) && clear && helped && p.free && !p.bd.back && Math.abs(p.x - e.x) < .1 && Math.abs(p.z - e.sz) < .12) {
                    if (p.shy && rate < 3) { p.shy = false; p.bd.back = 2.4; } else {
                        p.bd.stage = 1; p.bd.u = 0; p.free = false; p.v = 0; e.cur = p; e.i++;
                        setClip(p, p.kind === 'c' ? C.lifted : C.embark, .25); p.phase = 0;
                    }
                }
                if (p?.bd.back > 0) p.bd.back = Math.max(0, p.bd.back - dt);
                for (const o of l) if (!o.bd.stay && !done(o) && o !== e.hand) left++;
            }
            // todos sentados: os dois que recebiam procuram o próprio lugar
            if (!jump && (left === 0 || T > b.t - Math.max(20, 11 * rate))) for (const e of d.entries) if (e.hand.bd.stage === 5) { const s = e.hand.bd; s.stage = 2; s.x = post(d, e, 0); s.z = post(d, e, 1); s.y = level(d.k, s.x, s.z); s.leg = 0; }
        }
    }
    /** Quem é chamado e não chega dá a vez ao primeiro da fila que já está à beira. Famílias não trocam. */
    function pass(e, T) {
        const l = e.list; const p = l[e.i]; const s = p?.bd; if (!p || s.stay || s.hand || p.with || p.kid || p.free || T < p.tb + 3 * rate) return;
        for (let i = e.i + 1; i < Math.min(l.length, e.i + 9); i++) {
            const o = l[i]; const t = o.bd; if (t.stay || t.stage || t.hand || o.with || o.kid || !o.free || Math.hypot(o.x - e.x, o.z - e.sz) > 2.4) continue;
            l[e.i] = o; l[i] = p; s.k = i; t.k = e.i; const tb = p.tb; p.tb = Math.max(o.tb, T + 6 * rate); o.tb = tb; if (!p.place[4] && !o.place[4]) { const q = p.place; p.place = o.place; o.place = q; } return;
        }
    }
    const done1 = (p) => p.bd.stage >= 2;
    /** Lugar de quem recebe, no bote: um passo para dentro e para o lado da mão esquerda de quem vem. */
    /** Leva o desvio de quem anda no bote até (x, z) a no máximo 1,1 m/s: dobrar a esquina ou sentar não o desfaz de uma vez. */
    const drift = (s, x, z, dt) => { const dx = x - s.ox; const dz = z - s.oz; const d = Math.hypot(dx, dz); const g = d > 0 ? Math.min(1, dt * 1.1 / d) : 0; s.ox += dx * g; s.oz += dz * g; };
    const lat = new Float32Array(24);
    /** Desvio lateral (m) de quem anda no bote cheio: o menor que passa a 44 cm de cada corpo à frente. n = (uz, −ux) é a direção do desvio. */
    function skirt(p, k, ux, uz) {
        const s = p.bd; let n = 0;
        for (const e of s.e.d.entries) for (const o of e.list) {
            const t = o.bd; if (o === p || t.stay || t.stage < 2 || o.with === p || p.with === o) continue;
            const x = (t.stage === 4 ? o.place[0] : t.x) - s.x; const z = (t.stage === 4 ? o.place[2] : t.z) - s.z; const a = x * ux + z * uz;
            if (a > -.3 && a < .62 && n < 24) { const l = x * uz - z * ux; if (Math.abs(l) < 1) lat[n++] = l; }
        }
        const cost = (v) => { let c = Math.abs(v); if (Math.abs(s.x + v * uz) > k.x + .06) c += 9; for (let i = 0; i < n; i++) c += Math.max(0, .43 - Math.abs(v - lat[i])) * 12; return c; };
        let best = 0; let e = cost(0);
        for (let i = 0; i < n; i++) for (let j = -1; j < 2; j += 2) { const v = lat[i] + .44 * j; const c = Math.abs(v) > .75 ? 99 : cost(v); if (c < e) { e = c; best = v; } }
        return best;
    }
    const post = (d, e, i) => (i ? e.z - d.side * .6 : -d.side * (d.k.x - .47));

    /** Lugar no convés fora da malha de caminhada: fila, marca, talhas, borda. null = ainda não é hora. */
    const spot = { x: 0, z: 0, yaw: 0, gate: -1, kind: '' };
    function place(p, T) {
        const s = p.bd; const e = s.e; const { b, side } = e.d;
        if (T < b.open - 45 || !e.d.lit) return null;
        spot.gate = e.gate; spot.yaw = side * Math.PI / 2; spot.kind = 'line';
        if (s.stay && s.k < e.i) { spot.x = side * (b.half - s.spot[1]); spot.z = b.home.z + side * s.spot[0]; spot.kind = 'stay'; return spot; }
        let n = 0; for (let i = e.i; i < s.k; i++) { const o = e.list[i]; if (!o.bd.stage && !(o.kind === 'c' && o.with)) n++; }
        if (e.called && s.k === e.i && !s.stay) { spot.x = e.x - side * (s.back > 0 ? .75 : 0); spot.z = e.sz; spot.kind = s.back > 0 ? 'back' : 'mark'; return spot; }
        if (e.called && !e.list[e.i]?.bd.stay && !(e.list[e.i].kind === 'c' && e.list[e.i].with)) n--;
        if (n >= LINE) return null;
        const r = n >> 1; const c = n & 1 ? 1 : -1;
        spot.x = side * (b.half - e.m - .85 - r * .7 - p.h[0] * .16); spot.z = e.sz + c * (.31 + p.h[1] * .1); spot.yaw += (p.h[2] - .5) * .7;
        return spot;
    }

    /** Turma das talhas: dois em cada cabo, dois ajudantes nas entradas, um oficial. */
    function duty(p, T) {
        const { b, e } = p.duty; const side = b.side; const end = p.hand < 3 ? 1 : -1; const n = p.hand % 3;
        if (T < b.pre - 130) return null;
        spot.yaw = side * Math.PI / 2; spot.kind = 'rope'; spot.gate = p.duty.gates[p.hand];
        if (p.hand === 6) { spot.x = side * (b.half - (T < b.open - 20 ? 4.1 : 1.75)); spot.z = b.home.z + side * .3; spot.yaw += side * Math.sin(clock * .13 + b.half) * .5; spot.kind = 'officer'; return spot; }
        if (n === 2) {
            const en = e[end > 0 ? 0 : 1];
            if (T > b.open - 20 && T < b.t - 2) { spot.x = en.x + side * .02; spot.z = en.sz + side * .62; spot.yaw = side * Math.PI / 2 + 1.082; spot.kind = 'help'; return spot; }
            if (T >= b.t - 2) { spot.x = side * (b.half - .55); spot.z = b.home.z + en.z + side * .75; spot.kind = 'watch'; return spot; }
            spot.x = side * (b.half - FALLS.x[2]); spot.z = b.home.z + end * FALLS.z; spot.kind = 'wait'; return spot;
        }
        if (n === 0 && T < b.pre + 152) { spot.x = side * (b.half - 2.47); spot.z = b.home.z + end * 3.9; spot.kind = T < b.pre ? 'wait' : 'crank'; return spot; }
        spot.x = side * (b.half - FALLS.x[n]); spot.z = b.home.z + end * FALLS.z; if (T < b.pre + 5) spot.kind = 'wait';
        return spot;
    }

    /** Anda em linha reta no trecho de convés que a malha não cobre. Devolve true ao voltar à malha. */
    function stroll(p, s, dt) {
        const tx = s ? s.x : nav.X[p.gate]; const tz = s ? s.z : nav.Z[p.gate];
        const dx = tx - p.x; const dz = tz - p.z; const far = Math.hypot(dx, dz);
        const back = s?.kind === 'back' || (p.gait < 0 && far > .06);
        const aim = Math.min(back ? .55 : 1.05 + p.h[0] * .3, .25 + far * 1.6);
        p.v += clamp(aim - p.v, -4 * dt, 2 * dt);
        const go = Math.min(far, p.v * dt);
        if (far > 1e-4) { p.x += dx / far * go; p.z += dz / far * go; }
        p.y += (DECK + (nav.Y[p.gate] - DECK) * clamp((14.05 - Math.abs(p.x)) / 3.6) - p.y) * Math.min(1, dt * 9);
        const still = far < .05;
        if (still) p.v = 0;
        const way = far < .3 && s ? s.yaw : back ? s.yaw : Math.atan2(dx, dz);
        p.yaw = turn(p.yaw, way, Math.min(1, dt * (still ? 4 : 7)));
        p.gait = still || !dt ? 0 : go / dt * (back ? -1 : 1);
        p.arrived = still;
        if (!still || !s) {
            const c = p.kind === 'c' && p.with && !p.bd?.stage ? C.led : C.walk;
            if (Math.abs(p.gait) > .12) { setClip(p, c, .25); p.phase = (p.phase + go * (back ? -1 : 1) / (c.speed * lib.rigs[p.look.rig].hip * p.look.scale) / c.sec + 1) % 1; }
        }
        if (!s && far < .3) { p.free = false; p.cell = p.gate; return true; }
        return false;
    }

    /** O que cada um faz quando está parado no lugar. */
    function stand(p, s, T, dt, st) {
        const b = (p.duty ?? p.bd.e.d).b; const f = (Math.sin(p.id * 7.13 + Math.floor(clock / (6 + p.h[1] * 8) + p.h[2] * 5) * 2.39) * 43758.5) % 1; const g = Math.abs(f);
        let c = C.idle; let k = 1;
        if (s.kind === 'mark' || s.kind === 'back') c = C.idle;
        else if (s.kind === 'line') c = C[gesture(T, g, p.id % 3 ? 'hear' : '', p.kind)];
        else if (s.kind === 'stay') c = T > b.t - 30 && g < .5 ? C.wave : T > b.t && g < .5 + .4 * fear(T) ? C.despair : g < .8 ? C.lookout : C.worry;
        else if (s.kind === 'watch') c = g < .75 ? C.lookout : C.idle;
        else if (s.kind === 'officer') c = T > b.t && g < .55 ? C.lookout : g < .55 ? C.point : g < .55 + .4 * fear(T) ? C.shout : C.tell;
        else if (s.kind === 'crank') c = C.crank;
        else if (s.kind === 'rope') {
            // segura o cabo esticado; na descida, solta mão após mão, aos trancos e em compasso com o bote
            setClip(p, C.haul, .3); const end = p.hand < 3 ? 1 : -1; const i = ship.boats.indexOf(b);
            const pay = b.lower || (T > b.pre + 145 && T < b.pre + 192) ? Math.max(.1, .62 + .6 * Math.sin(st * 1.9 + i) * end) : 0;
            if (pay) p.phase = (p.phase - dt * pay / 2.1 + 1) % 1; else { const rest = p.hand % 3 ? .68 : .18; p.phase += (rest + Math.sin(st * .8 + p.id) * .015 - p.phase) * Math.min(1, dt * 3); }
            return;
        } else if (s.kind === 'help') {
            const cur = p.duty.e[p.hand < 3 ? 0 : 1].cur;
            if (cur?.bd.stage === 1) { setClip(p, cur.kind === 'c' ? C.lift : C.assist, .22); p.phase = cur.bd.u; return; }
            c = g < .6 ? C.wait : g < .8 ? C.lookout : C.tell;
        }
        setClip(p, c, .4); p.phase = (p.phase + dt * k / p.clip.sec) % 1;
    }

    /** Criança de mão dada no convés: anda colada à mão direita do adulto. */
    function follow(p, a, dt) {
        const x = a.x - Math.cos(a.yaw) * .4; const z = a.z + Math.sin(a.yaw) * .4; const far = Math.hypot(x - p.x, z - p.z);
        const k = p.cell < 0 || far > 3 ? 1 : Math.min(1, dt * 9); const go = far * k;
        p.x += (x - p.x) * k; p.z += (z - p.z) * k; p.y = a.y; p.yaw = turn(p.yaw, a.yaw, k); p.cell = a.cell; p.gate = a.gate; p.free = a.free; p.climb = null; p.up = 1; p.act = null;
        const walks = dt > 0 && go / dt > .15;
        setClip(p, walks ? C.led : C.ledstand, .25);
        p.phase = (p.phase + (walks ? go / (C.led.speed * lib.rigs[p.look.rig].hip * p.look.scale) / C.led.sec : dt / C.ledstand.sec)) % 1;
    }

    const seatYaw = (p) => p.place[3] + (p.place[4] ? 0 : (p.h[1] - .5) * .5);
    /** Assento: o clipe foi gravado para a altura padrão; quem é menor senta na mesma tábua. */
    const lift = (p) => lib.seat * (1 - p.look.scale);

    /**
     * Quem já saiu do convés: passando a borda, andando no bote, sentando, recebendo ou sentado.
     * Escreve posição e giro no mundo em (pos, q). false = sentado, com o clipe a cargo de quem chama.
     */
    function aboard(p, dt, st, pos, q) {
        const s = p.bd; const e = s.e; const { b, side, k } = e.d; const mat = b.g.matrixWorld;
        qb.setFromRotationMatrix(mat);
        const phase = (c) => { p.phase = (p.phase + dt / c.sec) % 1; };
        if (s.stage === 1) {
            const kid = p.kind === 'c'; const c = kid ? C.lifted : C.embark; const u0 = s.u;
            s.u = Math.min(1, s.u + dt / (c.sec * (.94 + p.h[3] * .18))); p.phase = s.u; const u = s.u;
            if (u0 < .42 && u >= .42) b.kick += kid ? .2 : .45;
            const f = along(c.root, u, 2) + e.dx * ease(.3, .5, u); const drop = e.dy < 0 ? ease(.5, .78, u) : ease(.34, .62, u);
            pos.set(side * (b.half - e.m + f), DECK + along(c.root, u, 1) + e.dy * drop, e.sz - side * along(c.root, u, 0)).applyMatrix4(ship.group.matrixWorld);
            q.setFromAxisAngle(Y, side * Math.PI / 2).slerp(qa.setFromAxisAngle(Y, side * Math.PI / 2).premultiply(qb), ease(.6, 1, u));
            if (u >= 1) { s.stage = 2; s.x = -side * k.x; s.z = e.z; s.y = level(k, s.x, s.z); s.yaw = side * Math.PI / 2; s.leg = 0; }
            return true;
        }
        if (s.stage === 2) {
            // ao longo do banco lateral até a travessa mais próxima do lugar, por cima dela, e dali ao assento
            // fica de pé 32 cm à frente do assento, onde há piso, e recua ao sentar: junto ao costado, que se afina para baixo, as pernas sairiam do bote
            const help = s.hand && !s.met; const sy = seatYaw(p); const tx = help ? post(e.d, e, 0) : p.place[0] + Math.sin(sy) * .32; const tz = help ? post(e.d, e, 1) : p.place[2] + Math.cos(sy) * .32;
            const near = !k.side || tx * side < -.7; const zt = near ? tz : bar(k, help ? tz : p.place[2]);
            const gx = s.leg ? tx : -side * k.x; const gz = s.leg > 1 ? tz : zt; const dx = gx - s.x; const dz = gz - s.z; const far = Math.hypot(dx, dz);
            const go = Math.min(far, dt * (.72 + p.h[2] * .22)); if (far > 1e-4) { s.x += dx / far * go; s.z += dz / far * go; }
            const by = far > .02 ? skirt(p, k, dx / far, dz / far) * (s.leg > 1 ? ease(.1, .5, far) : 1) : 0; drift(s, far > .02 ? by * dz / far : 0, far > .02 ? -by * dx / far : 0, dt);
            // no lugar, dá as costas para o assento antes de baixar o quadril: sentar virado para fora levaria a saia para além da borda
            const here = far < .16 && s.leg > 1 && !help; const face = here ? sy : Math.atan2(dx, dz); s.yaw = turn(s.yaw, face, Math.min(1, dt * (here ? 4.5 : 6))); setClip(p, C.stoop, .3);
            p.phase = (p.phase + go / (C.stoop.speed * lib.rigs[p.look.rig].hip * p.look.scale) / C.stoop.sec) % 1;
            if (far < .06 && (!here || Math.cos(s.yaw - face) > .85)) { if (s.leg < 2) s.leg++; else if (s.hand && !s.met) { s.met = true; s.stage = 5; } else { s.stage = 3; s.u = 0; s.x0 = s.x; s.y0 = s.y; s.z0 = s.z; setClip(p, C.sitdown, .25); p.phase = 0; } }
            s.y += (level(k, s.x + s.ox, s.z + s.oz) - s.y) * Math.min(1, dt * 6);
            pos.set(s.x + s.ox, s.y, s.z + s.oz).applyMatrix4(mat); q.setFromAxisAngle(Y, s.yaw).premultiply(qb);
            return true;
        } else if (s.stage === 3) {
            s.u = Math.min(1, s.u + dt / (C.sitdown.sec * (.9 + p.h[0] * .35))); p.phase = s.u; const u = ease(0, .5, s.u);
            s.yaw = turn(s.yaw, seatYaw(p), Math.min(1, dt * 5)); s.y = s.y0 + (p.place[1] + lift(p) - s.y0) * u; s.x = s.x0 + (p.place[0] - s.x0) * u; s.z = s.z0 + (p.place[2] - s.z0) * u;
            if (s.u >= 1) { s.stage = 4; b.kick += (p.place[0] * side > 0 ? -.12 : .12); }
        } else if (s.stage === 5) {
            s.met = true; s.x = post(e.d, e, 0); s.z = post(e.d, e, 1); s.y = level(k, s.x, s.z);
            const to = side * Math.PI / 2 - 152 * Math.PI / 180; s.yaw = dt ? turn(s.yaw, to, Math.min(1, dt * 4)) : to; const cur = e.cur;
            setClip(p, C.receive, .3); if (cur?.bd.stage === 1) p.phase = cur.bd.u; else p.phase += (.02 + .018 * Math.sin(st * .9 + p.id) - p.phase) * Math.min(1, dt * 4);
        } else {
            // sentado; quem está perto de alguém passando se inclina para dar lugar
            let to = 0;
            if (b.load > 0 && b.load < 1) for (const o of e.d.entries) { const c = o.cur; if (c && c !== p && c.bd.stage === 2) { const dx = p.place[0] - c.bd.x; const dz = p.place[2] - c.bd.z; const r = Math.hypot(dx, dz); if (r < .95) { to = Math.max(to, 1 - r / .95); s.leanX = dx / (r || 1); s.leanZ = dz / (r || 1); } } }
            s.lean += (to - s.lean) * Math.min(1, dt * 3.5);
            pos.set(p.place[0], p.place[1] + lift(p), p.place[2]).applyMatrix4(mat);
            q.setFromAxisAngle(Y, seatYaw(p)).premultiply(qb);
            if (s.lean > .01) q.premultiply(qa.setFromAxisAngle(v.set(s.leanZ, 0, -s.leanX), .3 * s.lean));
            return false;
        }
        drift(s, 0, 0, dt); pos.set(s.x + s.ox, s.y, s.z + s.oz).applyMatrix4(mat); q.setFromAxisAngle(Y, s.yaw).premultiply(qb);
        return true;
    }

    /** Criança que ainda espera de mão dada (até a vez dela na marca). */
    const led = (p) => !!p.with && !(p.bd && (p.bd.stage || (p.bd.e.called && p.bd.k === p.bd.e.i)));

    return { load, escort, seal, frame, place, duty, stroll, stand, follow, led, aboard, docks, seatYaw, lift };
}
