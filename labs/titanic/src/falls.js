/**
 * falls — equilíbrio e queda de quem está a bordo quando o convés inclina.
 *
 * Física no plano do convés: a = g·(sen θ − μ·cos θ), com μ de 0,20 a 0,40 (sola de couro ou corpo na teca molhada).
 *  - 5–12°: corpo no prumo, braços abertos, subida curvada; de vez em quando alguém tropeça e se levanta;
 *  - acima de 17–32° (varia por pessoa) quem não se segura cai e escorrega; rápido demais, rola;
 *  - quem desce derruba quem está no caminho; paredes seguram, degraus para o convés de baixo viram queda;
 *  - quem alcançou a amurada fica agarrado, depois pendurado (> 48°), e solta entre 52° e 86°; poucos aguentam até o fim;
 *  - no ar vale o referencial do mar: queda livre, choque com os conveses, respingo.
 */
import * as THREE from 'three';
import { MID } from './ship.js';

const G = 9.81;
const D = 180 / Math.PI;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
/** Sorteio fixo por pessoa. */
export const rnd = (p, k) => { const x = Math.sin(p.id * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

export function createSlope() { return { x: 0, z: 0, sin: 0, cos: 1, deg: 0, yaw: 0, mat: null, inv: new THREE.Matrix4(), stern: true }; }
/** Para onde o convés cai, em coordenadas do navio. */
export function readSlope(o, mat, stern) {
    const e = mat.elements;
    o.x = -e[1]; o.z = -e[9]; o.sin = Math.hypot(o.x, o.z); o.cos = e[5]; o.deg = Math.atan2(o.sin, o.cos) * D;
    o.yaw = Math.atan2(o.x, o.z); o.mat = mat; o.stern = stern; o.inv.copy(mat).invert();
    return o;
}

export function createFalls({ nav, clips: C, R, live, setClip, people }) {
    const v = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const qa = new THREE.Quaternion();
    const qb = new THREE.Quaternion();
    const X = new THREE.Vector3(1, 0, 0);
    const Y = new THREE.Vector3(0, 1, 0);
    // quem ocupa cada célula: escrito neste quadro, lido no seguinte
    let now = new Int32Array(nav.N).fill(-1); let past = new Int32Array(nav.N).fill(-1);
    let nowL = []; let pastL = [];
    const frame = () => { for (const c of pastL) past[c] = -1; pastL.length = 0; [now, past] = [past, now]; [nowL, pastL] = [pastL, nowL]; };
    const mark = (p) => { if (p.cell >= 0 && now[p.cell] < 0) { now[p.cell] = p.id; nowL.push(p.cell); } };
    const near = (c, id) => c >= 0 && past[c] >= 0 && past[c] !== id;

    const begin = (p, k, fade = .18) => {
        p.act = k; p.at = 0; p.wait = .3 + R() * 1.8; p.climb = null; p.arrived = false; p.v = 0;
        if (k === 'slide') setClip(p, p.prone ? C.prone : C.slide, .3); else setClip(p, C[k], fade);
        if (p.clip.once) p.phase = 0;
    };

    function knock(q, vx, vz) {
        if (q.act || q.climb || q.water || q.cell < 0 || q.mode === 'boat') return false;
        if (q.held && R() > .3) return false;
        q.vx = vx * .6; q.vz = vz * .6; q.prone = R() < .4;
        begin(q, q.prone ? 'stumble' : 'topple');
        return true;
    }

    /** Sai do convés: passa ao referencial do mar com a velocidade que tinha. */
    function leave(p, sl, clip, ux = 0, uy = 0, uz = 0) {
        v.set(p.x, p.y, p.z).applyMatrix4(sl.mat); v2.set(p.vx + ux, uy, p.vz + uz).transformDirection(sl.mat).multiplyScalar(Math.hypot(p.vx + ux, uy, p.vz + uz));
        if (p.act === 'hang' || p.act === 'slip') { v.y -= 1.9 * p.look.scale; }
        p.water = { x: v.x, y: v.y, z: v.z, vx: v2.x, vy: v2.y, vz: v2.z, t: 0, spin: 0, rate: clip === 'leap' ? 0 : (rnd(p, 5) - .35) * 5, ly: p.y, lx: p.x, lz: p.z, free: 0, yaw: worldYaw(p.yaw, sl) };
        p.fly = true; p.act = null; p.climb = null; p.vx = p.vz = 0;
        setClip(p, C[clip], .25);
        return 2;
    }
    const worldYaw = (yaw, sl) => { v2.set(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(sl.mat); return Math.atan2(v2.x, v2.z); };

    /** Um passo de escorregão. 'ok', 'wall' (parou) ou 'drop' (acabou o convés). */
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
                const along = Math.abs(p.vz) > Math.abs(p.vx);
                if (along && ((sl.stern && MID - nz < 142.2) || nav.below(nx, nz, p.y) >= 0)) { p.x = nx; p.z = nz; return 'drop'; }
                if (along && sl.deg > 28) for (let d = .4; d < 3; d += .4) {       // passa por cima da grade e cai no poço
                    const z = p.z + Math.sign(p.vz) * d; if (nav.find(p.x, z, p.y, .9) >= 0) break;
                    if (nav.below(p.x, z, p.y) >= 0) { p.z = z; p.y += .5; return 'drop'; }
                }
                const hit = n;
                c = nav.find(nx, p.z, p.y, .9);
                if (c >= 0 && Math.abs(p.vx) > .4) { p.vz = 0; p.x = nx; } else {
                    c = nav.find(p.x, nz, p.y, .9);
                    if (c >= 0 && Math.abs(p.vz) > .4) { p.vx *= -.2; p.z = nz; } else { p.vx = p.vz = 0; p.hit = hit; return 'wall'; }
                }
            } else { p.x = nx; p.z = nz; }
            p.cell = c;
            p.y += (nav.Y[c] - p.y) * Math.min(1, h * 16);
            const w = past[c];
            if (w >= 0 && w !== p.id && n > 1.4 && knock(people[w], p.vx, p.vz)) { p.vx *= .6; p.vz *= .6; }
        }
        return 'ok';
    }

    /**
     * Um quadro de quem está no convés. Devolve 0 se a pessoa segue de pé (o chamador anda ou para), 1 se está caída
     * ou pendurada (posição e movimento já resolvidos) e 2 se deixou o navio.
     */
    function act(p, T, dt, sl, height) {
        const deg = sl.deg;
        if (!p.act) {
            p.up = turnUp(p, 1, dt);
            if (dt <= 0 || p.climb) return 0;
            if (T > p.leapT && p.held && nav.edge[p.cell] && deg < 48 && height > 2) { p.vx = p.vz = 0; p.yaw = Math.sign(p.x) * Math.PI / 2; p.x += Math.sign(p.x) * .9; return leave(p, sl, 'leap', Math.sign(p.x) * 1.9, 2.4, 0); }
            if (p.held) {
                if (deg > 48) { begin(p, 'hang', .5); return 1; }
                if (deg < 24 || R() > .016 * ss(24, 48, deg) * dt) return 0;
            } else if (deg < p.slip) {
                const rate = .55 * ss(7, 34, deg) ** 1.5 * (p.arrived ? .7 : 1.7);
                if (R() > rate * dt) return 0;
                p.prone = true; p.vx = sl.x * 1.5; p.vz = sl.z * 1.5; begin(p, 'stumble');
                return 1;
            }
            p.prone = rnd(p, 3) < .45; p.vx = p.vz = 0; begin(p, p.prone ? 'stumble' : 'topple');
        }
        p.at += dt;
        const c = p.clip; const mu = .2 + rnd(p, 2) * .2; const k = p.act;
        if (k === 'stumble' || k === 'topple') {
            p.phase = Math.min(.999, p.at / c.sec); p.up = 1 - ss(.15, .75, p.phase);
            p.yaw = turn(p.yaw, k === 'topple' ? sl.yaw : sl.yaw + Math.PI, Math.min(1, dt * 3) * ss(6, 14, deg));
            if (p.phase > .3 && glide(p, dt, sl, deg > p.slip ? mu : .6) === 'drop') return leave(p, sl, 'fall');
            if (p.at > c.sec) { if (deg > p.slip - 2) begin(p, 'slide'); else if (k === 'topple') begin(p, 'sprawl', .5); else if (p.at > c.sec + p.wait) begin(p, 'getup'); }
        } else if (k === 'getup') {
            p.phase = Math.min(.999, p.at / c.sec); p.up = ss(.3, .9, p.phase);
            if (p.at > c.sec) { p.act = null; p.up = 1; p.goal = -1; } else if (deg > p.slip + 2) begin(p, 'slide');
        } else if (k === 'slide' || k === 'tumble') {
            const n = Math.hypot(p.vx, p.vz);
            p.up = Math.max(0, p.up - dt * 5);
            const way = n > .5 ? Math.atan2(p.vx, p.vz) : sl.yaw;
            p.yaw = turn(p.yaw, k === 'slide' && p.prone ? way + Math.PI : way, Math.min(1, dt * 5));
            p.phase = (p.phase + dt * (k === 'tumble' ? clamp(n / 2.9, .25, 2.2) : clamp(.5 + n / 7, .5, 1.5) / c.sec)) % 1;
            const r = glide(p, dt, sl, k === 'tumble' ? mu * .7 : mu);
            if (r === 'drop') return leave(p, sl, 'fall');
            if (r === 'wall') { if (p.hit > 3) live.thud = Math.max(live.thud, Math.min(1, p.hit / 10)); begin(p, 'sprawl', .25); } else if (k === 'slide' && n > 4.6 && rnd(p, 4) < .55) begin(p, 'tumble', .25);
            else if (n < .15 && p.at > .8) begin(p, 'sprawl', .4);
            else if (k === 'tumble' && n < 1.4 && p.at > .6) begin(p, 'slide', .3);
        } else if (k === 'sprawl') {
            if (deg > 34 && Math.abs(p.x) > 6 && R() < .05 * dt) { p.x += Math.sign(p.x) * .8; return leave(p, sl, 'fall', Math.sign(p.x) * 2, 1, 0); }       // passa por cima da borda
            p.up = turnUp(p, deg > 55 ? .8 : 0, dt); p.phase = (p.phase + dt / c.sec) % 1; p.vx = p.vz = 0;
            if (deg < p.slip - 1 && p.at > 1 + p.wait) { begin(p, 'getup', .45); p.prone = true; } else if (deg > 30 && R() < (deg - 25) / 50 * dt) { p.vz = Math.sign(sl.z) * 2; begin(p, 'slide'); } else if (deg > 20 && deg < 58 && R() < .7 * dt) {
                // procura a passagem ao lado do obstáculo
                const m = (R() < .5 ? -1 : 1) * (2 + R() * 2.4) / Math.max(.2, sl.sin); p.vx = sl.z * m; p.vz = -sl.x * m; p.prone = R() < .5; begin(p, 'slide');
            }
        } else if (k === 'crawl') {
            p.act = null; return 0;
        } else {
            p.up = 1; p.phase = (p.phase + dt / c.sec) % 1; p.vx = p.vz = 0;
            if (k === 'hang') { if (deg > p.grip) { begin(p, 'slip', .3); p.wait = .7 + R() * 2.2; } else if (deg < 40) p.act = null; } else if (p.at > p.wait) return leave(p, sl, 'fall');
        }
        return 1;
    }
    const turnUp = (p, to, dt) => p.up + clamp(to - p.up, -dt * 2.5, dt * 2.5);

    /** Queda livre no referencial do mar, com choque contra os conveses. true = voltou a tocar o navio. */
    function fly(p, dt, sl) {
        const w = p.water;
        w.t += dt; w.free += dt;
        w.vy -= G * dt; const drag = Math.max(0, 1 - .012 * Math.hypot(w.vx, w.vy, w.vz) * dt); w.vx *= drag; w.vy *= drag; w.vz *= drag;
        w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt; w.spin += w.rate * dt;
        if (w.ly === undefined || !sl.mat) return false;
        v.set(w.x, w.y, w.z).applyMatrix4(sl.inv);
        const floor = nav.floor(v.x, v.z, w.ly + .3);
        const roof = nav.roof(v.x, v.z, v.y + .4, v.y + 3) >= 0 && nav.roof(w.lx, w.lz, w.ly + .4, w.ly + 3) < 0;
        if (w.free > .12 && ((floor >= 0 && v.y < nav.Y[floor]) || roof)) {
            const c = roof ? nav.floor(w.lx, w.lz, w.ly + .5) : floor;
            if (c >= 0) {
                v2.set(w.vx, w.vy, w.vz).transformDirection(sl.inv).multiplyScalar(Math.hypot(w.vx, w.vy, w.vz));
                p.x = roof ? w.lx : v.x; p.z = roof ? w.lz : v.z; p.y = nav.Y[c]; p.cell = c; p.vx = v2.x * .6; p.vz = roof ? 0 : v2.z * .7;
                p.yaw = Math.atan2(sl.x, sl.z); p.water = null; p.fly = false; p.up = 0;
                live.thud = Math.max(live.thud, Math.min(1, v2.length() / 12));
                begin(p, Math.hypot(p.vx, p.vz) > 2.4 ? 'tumble' : 'sprawl', .2);
                return true;
            }
        }
        w.ly = v.y; w.lx = v.x; w.lz = v.z;
        return false;
    }
    /** Giro do corpo no ar em torno do centro de massa (0,95 m): devolve o deslocamento da origem nos pés. */
    function pose(p, q, off) {
        const w = p.water; const c = .95 * p.look.scale;
        q.copy(qa.setFromAxisAngle(Y, w.yaw ?? p.yaw)).multiply(qb.setFromAxisAngle(X, w.spin || 0));
        off.set(0, -c, 0).applyQuaternion(q); off.y += c;
    }

    /** Tempo saltou para o meio da inclinação: cada um já aparece na situação em que estaria. 2 = já na água. */
    function settle(p, sl, held) {
        p.act = null; p.up = 1; p.vx = p.vz = 0; p.held = held;
        if (sl.deg < 17) return 0;
        if (held) { if (sl.deg > p.grip) return 2; if (sl.deg > 48) { begin(p, 'hang', 0); p.phase = rnd(p, 7); return 1; } return 0; }
        if (sl.deg < p.slip) return 0;
        if (rnd(p, 6) < clamp((sl.deg - 24) / 40)) return 2;
        // desceu até onde o convés deixou
        p.vz = Math.sign(sl.z) * 2; p.prone = rnd(p, 3) < .45;
        for (let i = 0; i < 260 * rnd(p, 8); i++) { const c = nav.find(p.x, p.z + Math.sign(sl.z) * .3, p.y, .9); if (c < 0) break; p.z += Math.sign(sl.z) * .3; p.cell = c; p.y = nav.Y[c]; }
        p.yaw = sl.yaw + (p.prone ? Math.PI : 0) + (rnd(p, 9) - .5) * .8; p.up = 0;
        begin(p, rnd(p, 10) < .4 ? 'slide' : 'sprawl', 0); p.phase = rnd(p, 7);
        return 1;
    }
    return { frame, mark, near, act, fly, pose, settle, worldYaw };
}
