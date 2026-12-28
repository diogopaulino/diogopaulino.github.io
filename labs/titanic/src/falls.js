/**
 * falls — equilíbrio e queda de quem está a bordo quando o convés inclina, e a entrada de cada um na água.
 *
 * No convés: a = g·(sen θ − μ·cos θ), com μ de 0,30 a 0,55 (corpo ou sola de couro na teca molhada).
 *  - de 9° em diante, de vez em quando alguém perde o pé e se levanta; de 15–25° quem não tem apoio senta e trava os calcanhares;
 *  - cada pessoa escorrega num ângulo próprio (24–40°), sorteado, e numa hora própria: acima dele a chance cresce, não é um gatilho;
 *  - quem desce procura apoio com as mãos: pode se agarrar no caminho, bater e parar, ou derrubar outro;
 *  - quem alcançou a amurada cansa: a carga nos braços (sen θ) se acumula contra um fôlego de 8 a 150 s; depois segura por uma mão e solta;
 *  - alguns decidem pular antes, pelas laterais, de uma altura que ainda parece possível.
 * Saídas: um intervalo irregular, em média de 14 s às 02:05 e perto de meio segundo no fim, separa uma queda da seguinte,
 * e ninguém larga ao lado de quem acabou de cair, a não ser derrubado. Quem não pode cair ainda acha onde se segurar.
 *
 * No ar (referencial do mar): queda livre com arrasto e momento angular L conservado. A velocidade de giro é L / I(pose): encolhido
 * (I = 0,42) gira mais que o dobro de esticado (I = 1). L nasce do que tirou o apoio: a borda, um empurrão, a mão que solta, o salto.
 * A pose segue o vento visto do corpo: pés para baixo, de bruços, de costas, de lado; alguns se encolhem.
 * Quem raspa no costado perde 0,4 da velocidade que o casco anulou (Coulomb): deslizar ao longo da chapa quase não atrasa a queda.
 * Dois registros guardam o que acabou de acontecer (escorregões e saídas), para vizinhos não repetirem a pose no mesmo instante.
 *
 * Ao saltar no tempo, a fração que já caiu cresce com o quadrado do ângulo acima de 24°, e quem fica a bordo procura uma célula vaga por perto.
 *
 * Na água: a = −k·v·|v| + empuxo. De pé k ≈ 0,55/m (corta fino, 4 a 6 m de fundo); de chapa k ≈ 1,9/m (freia em pouco mais de 1 m).
 * O colete traz de volta em alguns segundos; a pessoa boia atordoada antes de nadar.
 */
import * as THREE from 'three';
import { LOW, RAIL, WALL } from './nav.js?v=7';
import { MID } from './ship.js?v=7';

const G = 9.81;
const D = 180 / Math.PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
/** Sorteio fixo por pessoa. */
export const rnd = (p, k) => { const x = Math.sin(p.id * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

export function createSlope() { return { x: 0, z: 0, sin: 0, cos: 1, deg: 0, rate: 0, yaw: 0, mat: null, inv: new THREE.Matrix4(), stern: true }; }
/** Para onde o convés cai, em coordenadas do navio, e a que velocidade se inclina (graus/s; dt = 0 se o tempo saltou). */
export function readSlope(o, mat, stern, dt = 0) {
    const e = mat.elements; const was = o.deg;
    o.x = -e[1]; o.z = -e[9]; o.sin = Math.hypot(o.x, o.z); o.cos = e[5]; o.deg = Math.atan2(o.sin, o.cos) * D; o.rate = dt > 0 ? (o.deg - was) / dt : 0;
    o.yaw = Math.atan2(o.x, o.z); o.mat = mat; o.stern = stern; o.inv.copy(mat).invert();
    return o;
}

/** Preparo de cada um: ângulo em que senta, em que escorrega, fôlego para se segurar. */
export function temper(p) {
    p.brace = 15 + rnd(p, 20) * 10;
    p.slip = 24 + p.h[3] * 9 + rnd(p, 22) * 7;
    p.cap = 8 + -Math.log(1 - rnd(p, 11) * .985) * 34;                       // segundos de carga cheia: metade larga antes de 32 s, poucos passam de 100
    p.tired = 0;
}

export function createFalls({ nav, lib, R, live, setClip, people }) {
    const C = lib.clips;
    const v = new THREE.Vector3(); const v2 = new THREE.Vector3(); const v3 = new THREE.Vector3();
    const qa = new THREE.Quaternion(); const qb = new THREE.Quaternion(); const qc = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const LYING = new Set(['slide', 'prone', 'side', 'roll', 'sprawl', 'stumble', 'topple']);
    const AIR = [C.airstand, C.airback, C.airbelly, C.airside, C.airball, C.leap];
    const DROPPED = [C.airstand, C.airside, C.airback];
    const FLUNG = { slide: [C.airback, C.airside, C.airback], topple: [C.airback, C.airside], prone: [C.airbelly, C.airside, C.airbelly], stumble: [C.airbelly, C.airside], roll: [C.airball, C.airside, C.airbelly], side: [C.airside, C.airback, C.airbelly] };
    const INERTIA = new Map([[C.airstand, 1], [C.airback, 1.1], [C.airbelly, 1.3], [C.airside, 1.12], [C.airball, .42], [C.leap, 1]]);
    // quem ocupa cada célula: escrito neste quadro, lido no seguinte
    let now = new Int32Array(nav.N).fill(-1); let past = new Int32Array(nav.N).fill(-1);
    let nowL = []; let pastL = [];
    let clock = 0; let step = 0;
    // últimas poses de quem saiu do navio e de quem escorregou: evitam dois vizinhos iguais
    const log = (n) => Object.assign(Array.from({ length: n }, () => ({ t: -99, x: 0, z: 0, c: null })), { i: 0 }); const outs = log(40); const downs = log(120);
    let nextOut = 0; let nextSlip = 0;
    const frame = (dt = 0, jump = false) => {
        clock += dt; step = dt; if (jump) { nextOut = clock + .4; nextSlip = clock; for (const o of outs) o.t = -99; for (const o of downs) o.t = -99; }
        for (const c of pastL) past[c] = -1; pastL.length = 0; [now, past] = [past, now]; [nowL, pastL] = [pastL, nowL];
    };
    /** Aproxima-se do apoio ou se afasta dele aos poucos; o corpo desenhado, não a célula. */
    const hug = (p, jump) => { const on = p.held && p.cell >= 0 && nav.grab[p.cell] === nav.grab[p.cell]; p.hug = jump ? (on ? 1 : 0) : on ? Math.min(1, (p.hug || 0) + step * 1.6) : Math.max(0, (p.hug || 0) - step * 2.5); if (!on && nav.grab[p.cell] !== nav.grab[p.cell]) p.hug = 0; };
    const claim = (c, id) => { if (c >= 0 && now[c] < 0) { now[c] = id; nowL.push(c); } };
    /** Ocupa a célula em que está e reserva o apoio para onde vai. */
    const mark = (p) => { claim(p.cell, p.id); if (p.hold !== null && p.hold !== undefined) claim(p.hold, p.id); };
    const near = (c, id) => c >= 0 && ((past[c] >= 0 && past[c] !== id) || (now[c] >= 0 && now[c] !== id));
    const note = (p, c, out) => { const l = out ? outs : downs; const o = l[l.i++ % l.length]; o.t = clock; o.x = p.x; o.z = p.z; o.c = c; };
    /** Alguém a menos de r metros tomou a pose c (null = saiu do navio, em qualquer pose) há menos de dt segundos? */
    const twin = (p, c, dt, r) => { for (const o of c === null || AIR.includes(c) ? outs : downs) if (clock - o.t < dt && (o.c === c || c === null) && Math.abs(o.x - p.x) < r && Math.abs(o.z - p.z) < r) return true; return false; };
    /** Primeira pose da lista (ou, em último caso, de `any`) que nenhum vizinho acabou de tomar. */
    const fresh = (p, l, any = l, first = null) => {
        if (first && !twin(p, first, 1.6, 8)) return first;
        for (const o of [l, any]) for (let i = 0, k = Math.floor(R() * o.length); i < o.length; i++) { const c = o[(k + i) % o.length]; if (!twin(p, c, 1.4, 8)) return c; }
        return l[0];
    };

    /** Libera uma saída do navio agora? Intervalo irregular, mais curto quanto mais íngreme; nunca ao lado de quem acabou de cair. */
    function allow(p, deg, T) {
        if (clock < nextOut || twin(p, null, 1.1, 7)) return false;
        const mean = deg < 26 ? 14 - 9 * ss(8300, 9400, T) : 3.4 - 2.9 * ss(26, 66, deg);
        nextOut = clock + mean * (.12 + 1.76 * R() ** 1.5 + (R() < .12 ? 1.1 : 0));
        return true;
    }
    /** Idem para começar a escorregar. */
    function slipNow(deg) { if (clock < nextSlip) return false; nextSlip = clock + (1.3 - 1.1 * ss(22, 56, deg)) * (.1 + 1.8 * R()); return true; }

    const CLIP = { stumble: C.stumble, topple: C.topple, getup: C.getup, slide: C.slide, prone: C.prone, side: C.sideslide, roll: C.roll, sprawl: C.sprawl, brace: C.brace, crawl: C.crawl, cling: C.cling, hang: C.hang, slip: C.slip, mount: C.climb };
    const begin = (p, k, fade = .18) => {
        p.act = k; p.at = 0; if (k !== 'crawl') p.hold = null; p.wait = .3 + R() * 1.8; p.climb = null; p.arrived = false; p.v = 0; p.held = k === 'cling' || k === 'hang' || k === 'slip';
        setClip(p, k === 'perch' ? [C.brace, C.huddle, C.sprawl][p.id % 3] : k === 'cling' ? grip(p) : CLIP[k], fade);
        if (p.clip.once) p.phase = 0; else if (k === 'slide' || k === 'side' || k === 'prone') p.phase = R();
    };
    const slideAs = (p, l, fade = .3) => { const c = fresh(p, l.map((k) => CLIP[k])); note(p, c, false); begin(p, l.find((k) => CLIP[k] === c), fade); };
    /** Perde o pé. Quem olha ladeira acima vai de mãos ao chão; quem olha para baixo senta e cai de costas. */
    function lose(p, sl, push = 0) {
        const down = Math.cos(p.yaw - sl.yaw); p.prone = down < -.1 || (down < .3 && R() < .5);
        if (push) { p.vx = sl.x * push; p.vz = sl.z * push; }
        begin(p, p.prone ? 'stumble' : 'topple');
    }

    function knock(q, vx, vz, sl) {
        if (q.act === 'stumble' || q.act === 'topple' || LYING.has(q.act) || q.steady || q.free || q.climb || q.water || q.cell < 0 || q.mode === 'boat') return false;
        if (q.held && R() > .22) { q.tired += 3; return false; }
        q.vx = vx * .55; q.vz = vz * .55; q.struck = clock; q.prone = Math.cos(q.yaw - Math.atan2(vx, vz)) > 0;
        if (sl) begin(q, q.prone ? 'stumble' : 'topple', .12);
        return true;
    }

    /**
     * Sai do convés: passa ao referencial do mar com a velocidade e a posição do tronco que tinha.
     * tip = quanto a borda faz o corpo tombar para o lado em que saiu (rad/s esticado); free = giro sem direção certa.
     */
    function leave(p, sl, ux, uy, uz, tip, free, first = null) {
        const w = p.water = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, free: 0, lx: p.x, ly: p.y, lz: p.z, q: new THREE.Quaternion(), L: new THREE.Vector3(), I: 1, since: 0, tempo: .8 + rnd(p, 24) * .5, ball: rnd(p, 25), stage: 0, yaw: 0, bump: -9, side: ux !== 0 && Math.abs(p.x) > nav.beam(p.z) - 1.6 };
        const speed = Math.hypot(p.vx + ux, uy, p.vz + uz); v2.set(p.vx + ux, uy, p.vz + uz).transformDirection(sl.mat).multiplyScalar(speed); w.vx = v2.x; w.vy = v2.y; w.vz = v2.z;
        // giro e centro do corpo como estavam desenhados
        attitude(p, sl, qa, v); lib.trunk(p.clip, p.phase, p.look.rig, qb, v3); v.add(v3.multiplyScalar(p.look.scale).applyQuaternion(qa)); qa.multiply(qb);
        const lying = LYING.has(p.act); const c = fresh(p, lying ? FLUNG[p.act] ?? FLUNG.side : DROPPED, AIR, first);
        if (lying) { p.clip = c; p.mix = 0; p.phase = R(); } else { setClip(p, c, .3); p.phase = R(); }
        lib.trunk(c, p.phase, p.look.rig, qb, v3); w.q.copy(qa).multiply(qb.invert());
        w.x = v.x; w.y = v.y; w.z = v.z; w.vh = Math.hypot(w.vx, w.vz);
        // tombar para a frente da saída: o eixo é vertical × direção
        const h = Math.max(.01, w.vh); w.L.set(w.vz / h, 0, -w.vx / h).multiplyScalar(tip * (.7 + .6 * R()));
        const a = R() * Math.PI * 2; w.L.x += Math.sin(a) * free; w.L.z += Math.cos(a) * free; w.L.y += (R() - .5) * free * 1.6;
        w.I = INERTIA.get(c); note(p, c, true); p.lastAct = p.act;
        p.fly = true; p.act = null; p.climb = null; p.held = false; p.vx = p.vz = 0; p.out = clock;
        return 2;
    }
    /** Como cada um se segura: ajoelhado numa braçola, de braço passado na guarda, de mãos na parede. Vizinhos variam. */
    function grip(p) {
        const t = nav.type[p.cell]; const k = rnd(p, 40);
        return t === LOW ? (k < .5 ? C.kneelhold : k < .75 ? C.cling : C.brace) : t === WALL ? (k < .6 ? C.cling : C.huddle) : k < .45 ? C.cling : k < .75 ? C.hook : C.kneelhold;
    }
    const back = (p) => p.clip === C.huddle || p.clip === C.brace;
    /** Rumo de quem se segura: para o apoio, com um desvio próprio; encolhido ou sentado, de costas para ele. */
    const gripYaw = (p) => nav.grab[p.cell] + (back(p) ? Math.PI : 0) + (rnd(p, 41) - .5) * .5;
    const worldYaw = (yaw, sl) => { v2.set(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(sl.mat); return Math.atan2(v2.x, v2.z); };
    const hung = (p) => p.act === 'hang' || p.act === 'slip';
    /** Posição e giro da origem do corpo no mundo: de pé busca a vertical; caído, acompanha o convés; pendurado, a prumo da mão. */
    function attitude(p, sl, q, pos) {
        const h = hung(p); const e = sl.mat.elements; let x = p.x; let z = p.z; let up = p.up * (h ? 1 : .92);
        if (p.hug > 0 && nav.grab[p.cell] === nav.grab[p.cell] && p.cell >= 0) {
            // as mãos alcançam o apoio: quem está longe chega mais perto. Ladeira abaixo, o quadril se encosta e o corpo segue o convés
            const g = nav.grab[p.cell]; const sx = Math.sin(g); const sz = Math.cos(g); const down = Math.max(0, (sx * sl.x + sz * sl.z) / Math.max(.05, sl.sin));
            // no poço a amurada é chapa cheia: as palmas param nela
            const d = clamp(nav.gap[p.cell] - (p.x - nav.X[p.cell]) * sx - (p.z - nav.Z[p.cell]) * sz - (h ? .1 : back(p) ? .3 : nav.Y[p.cell] < 11.5 && nav.lip[p.cell] ? .6 : .45), -.5, 1.2) * p.hug; x += sx * d; z += sz * d; if (!h) {
                up *= 1 - .65 * down * p.hug * Math.min(1, sl.sin * 2.4);
                // a prumo, o corpo pende para o lado alto do convés e as mãos andariam altura × sen(inclinação): os pés compensam
                const lean = clamp((back(p) ? .5 : p.clip === C.kneelhold ? .65 : 1.1) * (sx * sl.x + sz * sl.z) * up, -.4, .4) * p.hug; x += sx * lean; z += sz * lean;
            }
        }
        pos.set(x, p.y + (h ? .25 + rnd(p, 16) * .8 : 0), z).applyMatrix4(sl.mat);
        qb.setFromAxisAngle(Y, h ? Math.atan2(-e[4], -e[6]) + (rnd(p, 17) - .5) * .9 : worldYaw(p.yaw, sl));
        q.setFromAxisAngle(Y, p.yaw).premultiply(qc.setFromRotationMatrix(sl.mat)).slerp(qb, up);
    }

    /** Um passo de escorregão. 'ok', 'wall' (parou num obstáculo), 'side' (parou na borda) ou 'drop' (acabou o convés). */
    function glide(p, dt, sl, mu) {
        p.vx += G * sl.x * dt; p.vz += G * sl.z * dt;
        let n = Math.hypot(p.vx, p.vz);
        const k = n > 0 ? Math.max(0, 1 - G * mu * Math.max(0, sl.cos) * dt / n) * (n > 15 ? 15 / n : 1) : 0;
        p.vx *= k; p.vz *= k; n *= k;
        const parts = Math.max(1, Math.ceil(n * dt / .35)); const h = dt / parts;
        for (let i = 0; i < parts; i++) {
            const nx = p.x + p.vx * h; const nz = p.z + p.vz * h;
            let c = nav.find(nx, nz, p.y, .9);
            if (c < 0) {
                const long = Math.abs(p.vz) > Math.abs(p.vx) && !(nav.type[p.cell] === RAIL && n < 3.2 && sl.deg < 58);       // devagar, a guarda segura
                if (long && ((sl.stern && MID - nz < 142.2) || nav.below(nx, nz, p.y) >= 0)) { p.over = 0; return 'drop'; }
                if (long && sl.deg > 28) for (let d = .4; d < 3; d += .4) {       // passa por cima da grade e cai no poço
                    const z = p.z + Math.sign(p.vz) * d; if (nav.find(p.x, z, p.y, .9) >= 0) break;
                    if (nav.below(p.x, z, p.y) >= 0) { p.over = d; return 'drop'; }
                }
                const hit = n;
                c = nav.find(nx, p.z, p.y, .9);
                if (c >= 0 && Math.abs(p.vx) > .4) { p.vz *= -.12; p.x = nx; } else {
                    c = nav.find(p.x, nz, p.y, .9);
                    if (c >= 0 && Math.abs(p.vz) > .4) { p.hit = Math.abs(p.vx); p.vx *= -.2; p.z = nz; if (p.hit > 1.6 && nav.lip[c]) { p.cell = c; return 'side'; } } else { p.vx = p.vz = 0; p.hit = hit; return 'wall'; }
                }
            } else { p.x = nx; p.z = nz; }
            p.cell = c;
            p.y += (nav.Y[c] - p.y) * Math.min(1, h * 16);
            const w = past[c];
            if (w >= 0 && w !== p.id && n > 1.4 && knock(people[w], p.vx, p.vz, sl)) { p.vx *= .55; p.vz *= .55; }
        }
        return 'ok';
    }

    /** Ocupado para quem quer se segurar. Com o convés quase a prumo, numa guarda que corre ladeira abaixo, um fica abaixo do outro: pede 1 m. */
    const tight = (c, id, sl) => near(c, id) || (sl.deg > 44 && Math.abs(Math.cos(nav.grab[c])) < .5 && (near(nav.nb[c * 8 + 2], id) || near(nav.nb[c * 8 + 3], id))) || (near(nav.nb[c * 8], id) && near(nav.nb[c * 8 + 1], id));
    /** Apoio livre mais perto (até `most` células visitadas), de preferência ladeira acima. −1 = nenhum. */
    const ring = new Int32Array(80); const seen = new Int32Array(nav.N); let sweep = 0;
    function reach(p, sl, most = 60) {
        let best = -1; let e = 1e9; let n = 1; ring[0] = p.cell; seen[p.cell] = ++sweep;
        for (let i = 0; i < n; i++) {
            const c = ring[i];
            if (nav.grab[c] === nav.grab[c] && !tight(c, p.id, sl)) { const dx = nav.X[c] - p.x; const dz = nav.Z[c] - p.z; const d = Math.hypot(dx, dz) + (dx * sl.x + dz * sl.z) * 1.2; if (d < e) { e = d; best = c; } }
            for (let k = 0; k < 4 && n < most; k++) { const j = nav.nb[c * 8 + k]; if (j >= 0 && seen[j] !== sweep) { seen[j] = sweep; ring[n++] = j; } }
        }
        return best;
    }
    /** Célula vaga mais perto, em qualquer ponto do convés (até 80 visitadas). */
    function vacant(p) {
        let n = 1; ring[0] = p.cell; seen[p.cell] = ++sweep;
        for (let i = 0; i < n; i++) { const c = ring[i]; if (!near(c, p.id)) return c; for (let k = 0; k < 4 && n < 80; k++) { const j = nav.nb[c * 8 + k]; if (j >= 0 && seen[j] !== sweep) { seen[j] = sweep; ring[n++] = j; } } }
        return p.cell;
    }
    /** Quem se segura no lugar de outro vai de mão em mão até um vão livre. false = não há vão. */
    function shift(p, dt, sl) {
        if (p.hold === null || p.hold === undefined || p.hold < 0) { if (!tight(p.cell, p.id, sl)) return true; p.hold = reach(p, sl, 70); if (p.hold < 0) { p.hold = null; return false; } claim(p.hold, p.id); }
        const dx = nav.X[p.hold] - p.x; const dz = nav.Z[p.hold] - p.z; const far = Math.hypot(dx, dz); const go = Math.min(far, .55 * dt);
        if (far < .03) { p.hold = null; return true; }
        const x = p.x + dx / far * go; const z = p.z + dz / far * go; const c = nav.find(x, z, p.y, .9);
        if (c >= 0) { p.x = x; p.z = z; p.cell = c; p.y += (nav.Y[c] - p.y) * Math.min(1, dt * 8); } else p.hold = null;
        return true;
    }

    /** Dois corpos parados no mesmo ponto: um deles se arrasta para um vão ao lado. */
    function part(p, dt) {
        if (p.hold === null || p.hold === undefined) { if (!near(p.cell, p.id)) return; for (let k = 0; k < 8; k++) { const j = nav.nb[p.cell * 8 + ((k + p.id) & 7)]; if (j >= 0 && !near(j, p.id)) { p.hold = j; break; } } if (p.hold === null || p.hold === undefined) { const j = vacant(p); if (j === p.cell) return; p.hold = j; } claim(p.hold, p.id); }
        const dx = nav.X[p.hold] - p.x; const dz = nav.Z[p.hold] - p.z; const far = Math.hypot(dx, dz); const go = Math.min(far, .45 * dt);
        if (far < .03) { p.cell = p.hold; p.hold = null; return; }
        p.x += dx / far * go; p.z += dz / far * go; p.y += (nav.Y[p.hold] - p.y) * Math.min(1, dt * 6);
    }

    /** Braços cansam conforme o peso que sobra para eles; em pé, na amurada, cansam pouco. true = passou do limite. */
    const tire = (p, dt, sl) => { p.tired += dt * Math.max(0, (sl.sin - .3) * 1.5) * (p.act === 'slip' ? 1.8 : 1); if (sl.deg < 12) p.tired = Math.max(0, p.tired - dt * .5); return p.tired > p.cap; };
    const holdYaw = (p, dt, k = 5) => { const g = gripYaw(p); if (g === g) p.yaw = turn(p.yaw, g, Math.min(1, dt * k)); };
    const turnUp = (p, to, dt, k = 2.5) => p.up + clamp(to - p.up, -dt * k, dt * k);

    /**
     * Um quadro de quem está no convés. Devolve 0 se a pessoa segue de pé (o chamador anda ou para), 1 se está caída, sentada,
     * agarrada ou pendurada (posição e movimento já resolvidos) e 2 se deixou o navio.
     */
    function act(p, T, dt, sl, height) {
        const deg = sl.deg; const e = nav.lip[p.cell];
        if (!p.act) {
            p.up = turnUp(p, 1, dt);
            if (dt <= 0 || p.climb || p.steady) return 0;
            if (T > p.leapT && e && p.arrived && deg < 52 && height > 1.5 && height < 34) {
                p.yaw = turn(p.yaw, e * Math.PI / 2, Math.min(1, dt * 4));
                if (allow(p, deg, T)) { p.mx = p.x; begin(p, 'mount', .25); return 1; }
            }
            if (p.held) { if (deg > 25) { begin(p, 'cling', .4); return 1; } if (tire(p, dt, sl)) { begin(p, 'slip', .3); return 1; } return 0; }
            if (deg > p.slip && R() < .55 * ss(p.slip, p.slip + 16, deg) * dt * 4 && slipNow(deg)) { lose(p, sl); return 1; }
            if (deg > p.brace + 6 || (deg > p.brace && R() < .5 * dt)) { begin(p, 'brace', .5); return 1; }
            if (sl.rate < -.8 && R() < .05 * Math.min(2, -sl.rate) * dt) { lose(p, sl, 1); return 1; }        // a popa cai de volta: o tranco derruba gente
            if (R() < .025 * ss(8, 28, deg) ** 2 * (p.arrived ? .6 : 1.7) * dt && (deg < 22 || slipNow(deg))) { lose(p, sl, 1.5); return 1; }
            return 0;
        }
        p.at += dt;
        const c = p.clip; const mu = .3 + rnd(p, 2) * .25; const k = p.act;
        if (k === 'stumble' || k === 'topple') {
            p.phase = Math.min(1, p.at / c.sec); p.up = Math.min(p.up, 1 - ss(.15, .75, p.phase));
            p.yaw = turn(p.yaw, k === 'topple' ? sl.yaw : sl.yaw + Math.PI, Math.min(1, dt * 2.4) * ss(8, 20, deg));
            const r = p.phase > .3 ? glide(p, dt, sl, deg > p.slip ? mu : .6) : 'ok';
            if (r !== 'ok') return ends(p, T, sl, r, height);
            if (p.at > c.sec) {
                if (deg > p.slip) slideAs(p, k === 'topple' ? ['slide', 'slide', 'side'] : ['prone', 'prone', 'side']);
                else if (p.at > c.sec + p.wait) { if (k === 'topple') begin(p, 'brace', .6); else begin(p, deg > p.brace ? 'crawl' : 'getup', .3); }
            }
        } else if (k === 'mount') {
            // sobe na barra da guarda, passa as pernas e se solta; alguns param um instante lá em cima
            const u = ss(0, 1.25, p.at); p.up = turnUp(p, 1, dt); p.phase = Math.min(.96, p.at / 1.3 * .5) % 1; p.yaw = turn(p.yaw, e * Math.PI / 2, Math.min(1, dt * 6)); p.vx = p.vz = 0;
            const s = Math.sign(p.mx); p.x = p.mx + s * u * (nav.gap[p.cell] || .4); p.y = nav.Y[p.cell] + .72 * u;
            if (p.at > 1.3 + p.wait * .7) return leave(p, sl, s * (1.3 + R() * 1.3), .7 + R() * 1.1, (R() - .5) * 1, .04 + R() ** 2 * .5, .08, C.leap);
        } else if (k === 'getup') {
            p.phase = Math.min(1, p.at / c.sec); p.up = Math.max(p.up, ss(.3, .9, p.phase));
            if (deg > p.slip + 3 && slipNow(deg)) lose(p, sl); else if (p.at > c.sec) { p.act = null; p.up = 1; p.goal = -1; }
        } else if (k === 'slide' || k === 'prone' || k === 'side' || k === 'roll') {
            const n = Math.hypot(p.vx, p.vz);
            p.up = Math.max(0, p.up - dt * 5);
            const way = n > .5 ? Math.atan2(p.vx, p.vz) : sl.yaw;
            p.yaw = turn(p.yaw, (k === 'prone' ? way + Math.PI : way) + Math.sin(p.at * 1.7 + p.id) * .22, Math.min(1, dt * 4));
            p.phase = (p.phase + (k === 'roll' ? n * dt / 1.5 : dt * clamp(.6 + n / 8, .6, 1.4) / c.sec)) % 1;
            // de lado ou de bruços as mãos e o corpo freiam mais que de costas
            const r = glide(p, dt, sl, mu * (k === 'roll' ? .75 : k === 'slide' ? 1 : 1.12));
            if (r !== 'ok') return ends(p, T, sl, r, height);
            const g = nav.grab[p.cell];
            if (g === g && p.at > .35 && n < 6.5 && R() < 1.5 * (1 - n / 7.5) * (p.tired > p.cap ? .15 : 1) * dt) { p.vx *= .2; p.vz *= .2; catches(p, deg); }       // a mão acha onde segurar
            else if (k !== 'roll' && n > 4.4 && R() < .5 * dt && !twin(p, C.roll, 2, 6)) { note(p, C.roll, false); begin(p, 'roll', .3); p.phase = 0; } else if (k === 'roll' && n < 1.6 && p.at > .6) slideAs(p, ['side', 'prone']);
            else if (n < .15 && p.at > .8) begin(p, deg > p.brace ? 'brace' : 'sprawl', .5);
        } else if (k === 'sprawl') {
            p.up = turnUp(p, 0, dt); p.phase = (p.phase + dt / c.sec) % 1; p.vx = p.vz = 0; part(p, dt);
            if (deg > 50 && p.at > .7) { begin(p, 'perch', .6); } else if (p.at > 1.2 + p.wait * 1.6) { if (deg < p.slip) begin(p, 'getup', .45); else if (deg < 50) { const h = reach(p, sl); if (h >= 0) { p.hold = h; begin(p, 'crawl', .45); } else p.at = .8; } }
        } else if (k === 'perch') {
            // o convés virou parede e a parede virou piso
            p.up = turnUp(p, 1, dt, 1.2); p.phase = (p.phase + dt / c.sec) % 1; p.vx = p.vz = 0; part(p, dt); p.yaw = turn(p.yaw, sl.yaw + Math.PI + (rnd(p, 26) - .5) * 1.8, Math.min(1, dt * 2));
            if (deg < 44) begin(p, 'sprawl', .5); else if (Math.abs(p.x) > 6 && p.at > 2 && R() < .03 * dt && allow(p, deg, T)) return leave(p, sl, Math.sign(p.x) * (.8 + R()), .6, 0, .8, .4);
        } else if (k === 'brace') {
            p.up = turnUp(p, .45, dt); p.phase = (p.phase + dt * (.7 + .6 * p.h[0]) / c.sec) % 1; p.yaw = turn(p.yaw, sl.yaw + (rnd(p, 27) - .5) * .7, Math.min(1, dt * 2)); p.vx = p.vz = 0; part(p, dt);
            if (deg < p.brace - 5 && p.at > 1) begin(p, 'getup', .5);
            else if (deg > p.slip + 5 && R() < .6 * ss(p.slip + 5, p.slip + 22, deg) * dt * 4 && (slipNow(deg) || (deg > 44 && R() < .1))) slideAs(p, ['slide', 'slide', 'side'], .35);
            else if (p.at > 1.2 + p.wait) { p.at = 0; p.wait = 1 + R() * 3; const h = reach(p, sl); if (h >= 0) { p.hold = h; begin(p, 'crawl', .5); } }
        } else if (k === 'crawl') {
            // de quatro até o apoio
            p.up = turnUp(p, .15, dt); const h = p.hold ?? reach(p, sl); p.hold = h;
            if (h < 0) begin(p, 'brace', .5); else {
                const dx = nav.X[h] - p.x; const dz = nav.Z[h] - p.z; const far = Math.hypot(dx, dz); const go = Math.min(far, .5 * dt);
                if (far > .02) { const nx = p.x + dx / far * go; const nz = p.z + dz / far * go; const q = nav.find(nx, nz, p.y, .9); if (q >= 0) { p.x = nx; p.z = nz; p.cell = q; p.y += (nav.Y[q] - p.y) * Math.min(1, dt * 8); } else p.at += dt * 6; p.yaw = turn(p.yaw, Math.atan2(dx, dz), Math.min(1, dt * 4)); }
                p.phase = (p.phase + go / (C.crawl.speed * lib.rigs[p.look.rig].hip * p.look.scale) / c.sec) % 1;
                if (far < .12 || p.at > 9) { p.hold = null; catches(p, deg); } else if (deg > p.slip + 6 && R() < .5 * dt && slipNow(deg)) { p.hold = null; slideAs(p, ['prone', 'side']); }
            }
        } else if (k === 'cling') {
            p.up = turnUp(p, 1, dt); p.phase = (p.phase + dt / c.sec) % 1; p.vx = p.vz = 0; holdYaw(p, dt);
            const room = shift(p, dt, sl);
            if (!room && p.at > .8) begin(p, deg > p.brace ? 'brace' : 'getup', .4);        // não cabe mais ninguém aqui
            else if (deg > 47) begin(p, 'hang', .5); else if (tire(p, dt, sl)) begin(p, 'slip', .3); else if (deg > 26 && p.at > 2 && R() < .035 * ss(26, 50, deg) * dt && slipNow(deg)) slideAs(p, ['prone', 'side', 'slide'], .3);       // os pés fogem e a mão escapa
            else if (deg < 11 && p.at > 3 + p.wait * 3) { p.act = null; p.held = false; p.goal = -1; }
        } else {
            // pendurado; antes de soltar, segura por uma mão
            p.up = turnUp(p, 1, dt); p.phase = (p.phase + dt * (.75 + .5 * p.h[1]) / c.sec) % 1; p.vx = p.vz = 0; holdYaw(p, dt, 2);
            const room = shift(p, dt, sl);
            if (k === 'hang') { if (tire(p, dt, sl) || (!room && p.at > .6 + p.wait * .5)) { begin(p, 'slip', .35); p.wait = .8 + R() * 2.4; } else if (deg < 42) begin(p, 'cling', .5); } else if (p.at > p.wait) {
                if (deg < 42 && !e) { if (slipNow(deg)) slideAs(p, ['slide', 'side', 'prone']); } else if (allow(p, deg, T)) return leave(p, sl, e * (.35 + R() * .9), 0, 0, .08 + R() * .3, .2);
                else if (p.at > p.wait + 3) { p.tired = p.cap * (.75 + R() * .2); begin(p, 'hang', .4); }        // recupera a pegada
            }
        }
        return 1;
    }
    const catches = (p, deg) => { p.hold = null; p.tired = Math.max(p.tired * .7, p.cap * rnd(p, 28) * .4); begin(p, deg > 47 ? 'hang' : 'cling', .3); p.climb = null; };
    /** Fim do escorregão: parede, borda lateral ou degrau para o convés de baixo. */
    function ends(p, T, sl, r, height) {
        const deg = sl.deg; const n = Math.hypot(p.vx, p.vz);
        if (r === 'drop') { if (allow(p, deg, T) || (p.struck > clock - 1.5 && !twin(p, null, .6, 5)) || (n > 5.5 && !twin(p, null, .5, 4)) || (clock > nextOut - .6 && near(p.cell, p.id) && !twin(p, null, .5, 5) && reach(p, sl, 26) < 0)) { nextOut = Math.max(nextOut, clock + .25); const s = Math.sign(p.vz || sl.z); if (!p.over) p.z += s * .45; return leave(p, sl, 0, p.over ? 2.3 : .3, s * Math.max(0, (p.over ? 1.6 + p.over * 1.4 : 1) - Math.abs(p.vz)), .45 + Math.min(1.6, n * .2), .3); } p.vx = p.vz = 0; catches(p, Math.max(deg, 48)); return 1; }
        if (r === 'side') { if (p.hit > 3.4 && height > .8 && ((p.struck > clock - 2 && !twin(p, null, .6, 5)) || allow(p, deg, T))) { const s = Math.sign(p.x); p.x += s * .5; return leave(p, sl, s * p.hit * .7, 1, 0, 1.1, .5); } p.vx = p.vz = 0; if (R() < .6) catches(p, deg); else begin(p, 'sprawl', .25); return 1; }
        if (p.hit > 2.5) live.thud = Math.max(live.thud, Math.min(1, p.hit / 10));
        if (nav.grab[p.cell] === nav.grab[p.cell] && deg < 50 && R() < .4) catches(p, deg); else begin(p, 'sprawl', .22);
        return 1;
    }

    /** Pose que o vento pede: m = direção da queda vista do corpo. Troca com atraso, uma de cada vez. */
    function posture(p, w, speed) {
        qa.copy(w.q).invert(); v3.set(w.vx, w.vy, w.vz).multiplyScalar(1 / Math.max(1, speed)).applyQuaternion(qa);
        if (w.ball < .2 && w.y > 5 && w.t < 1.5 + w.ball * 5) return C.airball;
        if (v3.y < -.72) return C.airstand;
        if (v3.y > .78) return w.ball < .5 ? C.airball : C.airside;
        if (Math.abs(v3.x) > .62) return C.airside;
        return v3.z > 0 ? C.airbelly : C.airback;
    }

    /** Volta ao convés na célula c com a velocidade que sobrou do choque. */
    function land(p, sl, c, x, z, vx, vz, hit) {
        p.x = x; p.z = z; p.y = nav.Y[c]; p.cell = c; p.vx = vx; p.vz = vz; p.yaw = Math.atan2(sl.x, sl.z); p.water = null; p.fly = false; p.up = 0;
        live.thud = Math.max(live.thud, Math.min(1, hit / 12));
        const n = Math.hypot(vx, vz); if (n > 3) { note(p, C.roll, false); begin(p, 'roll', .12); } else if (n > 1) slideAs(p, ['side', 'slide', 'prone'], .12); else begin(p, 'sprawl', .12);
    }

    /** Queda livre no referencial do mar, com choque contra os conveses. true = voltou a tocar o navio. */
    function fly(p, dt, sl) {
        const w = p.water;
        w.t += dt; w.free += dt; w.since += dt;
        const speed = Math.hypot(w.vx, w.vy, w.vz);
        w.vy -= G * dt; const drag = Math.max(0, 1 - .0045 * speed * dt * (1 + INERTIA.get(p.clip) * .4)); w.vx *= drag; w.vy *= drag; w.vz *= drag;
        w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt;
        // momento angular conservado, a menos do arrasto do ar; encolher acelera, abrir freia
        w.I += ((INERTIA.get(p.clip) ?? 1) - w.I) * Math.min(1, dt * 5); w.L.multiplyScalar(Math.max(0, 1 - .1 * dt));
        const l = w.L.length(); if (l > 1e-3) w.q.premultiply(qa.setFromAxisAngle(v2.copy(w.L).divideScalar(l), l / w.I * dt));
        // quem saltou estende o quadril: o tronco volta e as pernas descem até o corpo ficar quase a prumo, sem giro líquido
        if (p.lastAct === 'mount' && w.t < .8) { v2.set(0, 1, 0).applyQuaternion(w.q); v3.crossVectors(v2, Y); const n = v3.length(); if (n > .01 && v2.y > 0) w.q.premultiply(qa.setFromAxisAngle(v3.divideScalar(n), Math.asin(Math.min(1, n)) * Math.min(1, dt * 1.6))); }
        if (w.since > .75 && p.mix <= 0 && w.t > .35) { const c = posture(p, w, speed); if (c !== p.clip) { setClip(p, c, .38 + rnd(p, 29) * .25); p.phase = R(); w.since = 0; } }
        if (w.ly === undefined || !sl.mat) return false;
        v.set(w.x, w.y - .35, w.z).applyMatrix4(sl.inv);
        // caiu por fora: o casco é mais largo adiante, e o corpo raspa no costado em vez de atravessá-lo
        const wide = nav.beam(v.z) + .28; const cut = sl.stern && MID - v.z < 142.2;
        if (!cut && w.side && Math.abs(v.x) < wide && v.y < nav.top(v.z) + 1.1 && v.y > -9) {
            const s = Math.sign(v.x); v2.set(w.vx, w.vy, w.vz).transformDirection(sl.inv).multiplyScalar(Math.hypot(w.vx, w.vy, w.vz));
            // atrito de Coulomb: só freia na proporção (0,4) da velocidade que o casco anulou; deslizar ao longo da chapa quase não atrasa a queda
            const into = Math.max(0, -v2.x * s); const m = Math.hypot(v2.y, v2.z); const f = m > 0 ? Math.max(0, 1 - .4 * into / m) : 0; v2.x = s * Math.max(.12, into * .25); v2.y *= f; v2.z *= f;
            const n = v2.length(); v2.transformDirection(sl.mat).multiplyScalar(n); w.vx = v2.x; w.vy = v2.y; w.vz = v2.z;
            v.x += (s * wide - v.x) * Math.min(1, dt * 14); v3.set(v.x, v.y + .35, v.z).applyMatrix4(sl.mat); w.x = v3.x; w.y = v3.y; w.z = v3.z;
            if (into > .4) { const j = Math.min(3, into); w.L.x += (R() - .5) * j * .3; w.L.z -= s * j * .4; if (clock - w.bump > .5) live.thud = Math.max(live.thud, Math.min(.6, into / 10)); w.bump = clock; }
        } else if (!cut && !w.side && Math.abs(v.x) < wide - .4 && v.y < nav.base(v.z) && v.y > -9) {
            // caiu para dentro do navio: rola por cima de escotilha e guincho, ou para na antepara do convés seguinte
            const deep = nav.base(v.z) - v.y; const wall = deep > .9 && w.ly > nav.base(w.lz) - .3; v2.set(w.vx, w.vy, w.vz).transformDirection(sl.inv).multiplyScalar(speed);
            if (wall) {
                const c = nav.close(w.lx, w.ly, w.lz);
                if (c >= 0 && Math.hypot(nav.X[c] - w.lx, nav.Z[c] - w.lz) < 1.1 && Math.abs(nav.Y[c] - w.ly) < 1.6) { land(p, sl, c, nav.X[c], nav.Z[c], v2.x * .2, 0, speed); return true; }
                v.z = w.lz; v2.z *= -.12; v2.x *= .6;
            } else { v.y += deep * Math.min(1, dt * 16); v2.y = Math.max(v2.y, -.12 * v2.y); const m = Math.hypot(v2.x, v2.z); const f = m > 0 ? Math.max(0, 1 - 4 * dt / m) : 0; v2.x *= f; v2.z *= f; }
            const n = v2.length(); v2.transformDirection(sl.mat).multiplyScalar(n); w.vx = v2.x; w.vy = v2.y; w.vz = v2.z; v3.set(v.x, v.y + .35, v.z).applyMatrix4(sl.mat); w.x = v3.x; w.y = v3.y; w.z = v3.z;
            if (clock - w.bump > .5) { w.bump = clock; w.L.x += (R() - .5) * 1.6; w.L.multiplyScalar(.6); live.thud = Math.max(live.thud, Math.min(.8, n / 12)); }
        }
        const floor = nav.floor(v.x, v.z, w.ly + .3);
        const roof = nav.roof(v.x, v.z, v.y + .4, v.y + 3) >= 0 && nav.roof(w.lx, w.lz, w.ly + .4, w.ly + 3) < 0;
        if (w.free > .2 && ((floor >= 0 && v.y < nav.Y[floor]) || roof)) {
            const c = roof ? nav.floor(w.lx, w.lz, w.ly + .5) : floor;
            if (c >= 0) {
                v2.set(w.vx, w.vy, w.vz).transformDirection(sl.inv).multiplyScalar(speed);
                land(p, sl, c, roof ? w.lx : v.x, roof ? w.lz : v.z, v2.x * .5, roof ? 0 : v2.z * .55, v2.length());
                return true;
            }
        }
        w.ly = v.y; w.lx = v.x; w.lz = v.z;
        return false;
    }
    const hip = (p) => lib.rigs[p.look.rig].hip * p.look.scale;
    const wetHip = lib.rigs.map((_, i) => { const o = new THREE.Vector3(); lib.trunk(C.drift, 0, i, qa, o); return o; });          // boiando, a origem do clipe é a linha d'água
    /** Deslocamento da origem do clipe em relação ao centro do corpo. */
    function pose(p, q, off) { q.copy(p.water.q); if (AIR.includes(p.clip)) off.set(0, -hip(p), 0); else off.copy(wetHip[p.look.rig]).multiplyScalar(-p.look.scale); off.applyQuaternion(q); }

    /** Tocou a água? A parte mais baixa do corpo depende de como ele chega. */
    function wet(p, level) {
        const w = p.water; v2.set(0, 1, 0).applyQuaternion(w.q); const a = Math.abs(v2.y);
        if (w.y - level > .18 + a * hip(p) * .85 || w.vy > 0) return false;
        const speed = Math.hypot(w.vx, w.vy, w.vz); const flat = 1 - a ** 1.5;
        w.k = .55 + 1.35 * flat; w.stage = 1; w.t = 0; w.head = v2.y < 0; w.stun = 1.2 + speed * (.12 + .22 * flat) + p.h[2] * 3; w.sank = 0; w.hy = wetHip[p.look.rig].y * p.look.scale;
        if (live.splash.length < 12) live.splash.push([w.x, w.z, clamp(speed / 24 * (.45 + .55 * flat), .1, 1), clamp(flat)]);
        w.L.multiplyScalar(.35);
        return true;
    }
    /** Debaixo d'água: freia, perde o giro, o colete puxa para cima e endireita. true = voltou à tona. */
    function sink(p, dt, level) {
        const w = p.water; const eq = level + w.hy; w.t += dt;
        for (let n = Math.max(1, Math.ceil(dt / .02)), i = 0, h = dt / n; i < n; i++) {
            const s = Math.hypot(w.vx, w.vy, w.vz); const k = Math.max(0, 1 - w.k * s * h); w.vx *= k; w.vz *= k; w.vy *= k;
            w.vy += (w.y < eq - .1 ? 2.1 : 0) * h; w.x += w.vx * h; w.y += w.vy * h; w.z += w.vz * h;
        }
        w.sank = Math.min(w.sank, w.y - level); w.I = 1;
        const l = w.L.length(); if (l > 1e-3) w.q.premultiply(qa.setFromAxisAngle(v2.copy(w.L).divideScalar(l), l * dt)); w.L.multiplyScalar(Math.max(0, 1 - 2.2 * dt));
        v2.set(0, 0, 1).applyQuaternion(w.q); if (w.t < .5) w.yaw = Math.atan2(v2.x, v2.z);
        w.q.slerp(qa.setFromAxisAngle(Y, w.yaw), Math.min(1, dt * .5 * ss(.3, 2.2, w.t) * 3));
        if (w.t > .25) setClip(p, C.drift, .6);
        return w.t > .5 && w.y > eq - .08 && w.vy >= 0;
    }

    /** Tempo saltou para o meio da inclinação: cada um já aparece na situação em que estaria. 2 = já na água. */
    function settle(p, T, sl, held) {
        const deg = sl.deg; p.act = null; p.up = 1; p.vx = p.vz = 0; p.held = held; p.tired = p.cap * rnd(p, 8) * ss(20, 60, deg) * .9;
        if (T > p.leapT + 40) return 2;
        if (deg < p.brace) return 0;
        if (deg > 24 && rnd(p, 6) < .1 * ((deg - 24) / 47) ** 2) return 2;        // a fração que já caiu quando a cena toca: 0,5% a 28°, 3% a 49°, 10% a 71°
        if (held) { if (deg > 47) { begin(p, 'hang', 0); p.phase = rnd(p, 7); return 1; } return 0; }
        const h = reach(p, sl);
        if (h >= 0 && rnd(p, 10) < .75) { p.cell = h; p.x = nav.X[h]; p.z = nav.Z[h]; p.y = nav.Y[h]; begin(p, deg > 47 ? 'hang' : 'cling', 0); p.yaw = gripYaw(p); p.phase = rnd(p, 7); claim(h, p.id); return 1; }
        if (deg < p.slip + 5) { p.yaw = sl.yaw; p.up = .45; begin(p, 'brace', 0); p.phase = rnd(p, 7); return 1; }
        // desceu até onde o convés deixou
        for (let i = 0; i < 260 * rnd(p, 9); i++) { const c = nav.find(p.x, p.z + Math.sign(sl.z) * .3, p.y, .9); if (c < 0) break; p.z += Math.sign(sl.z) * .3; p.cell = c; p.y = nav.Y[c]; }
        const c = vacant(p); if (c !== p.cell) { p.cell = c; p.x = nav.X[c]; p.z = nav.Z[c]; p.y = nav.Y[c]; } claim(c, p.id);
        p.yaw = sl.yaw + (rnd(p, 9) - .5) * .8; p.up = deg > 50 ? 1 : 0; begin(p, deg > 50 ? 'perch' : rnd(p, 13) < .45 ? 'brace' : 'sprawl', 0); if (p.act === 'brace') p.up = .45; p.phase = rnd(p, 7);
        return 1;
    }
    return { frame, mark, near, hug, grip, gripYaw, act, fly, pose, wet, sink, settle, worldYaw, attitude, AIR };
}
