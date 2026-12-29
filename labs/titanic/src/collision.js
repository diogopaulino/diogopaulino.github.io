/**
 * collision — o encontro com o iceberg, das 23:39:20 às 23:41, como função pura do tempo.
 *
 * Referencial do navio (o mesmo de voyage.js): proa em +z, bombordo em +x, água em y = 0, s = metros desde a roda de proa.
 * Quem se move é o gelo. Antes do choque, a trajetória é a de um ponto parado no mar visto de um navio que avança a v,
 * gira a ω para bombordo e derrapa para fora da curva:
 *     dx/dt = −ω·(z − zp) + v·sen β      dz/dt = −v + ω·x
 * integrada de trás para a frente a partir do contato, de modo que o gelo surge bem à frente e termina a boreste.
 * No contato, o esporão submerso acompanha a meia-boca do casco: a face acima da água quase encosta e não toca, como contou
 * o quartel-mestre Olliver. O bloco percorre o costado e passa rente à ponte de atracação da popa, onde estava Rowe.
 *
 * Lascas no poço de proa: simulação feita uma vez, no carregamento, a 60 passos por segundo (gravidade, atrito do gelo no pinho,
 * quiques, anteparas, escotilhas e empilhamento) e gravada em tabela. Pó, borrifo e estilhaços: balística em forma fechada.
 * Assim, saltar no tempo, voltar ou acelerar dá sempre o mesmo resultado.
 */
import * as THREE from 'three';
import { chipMaterial } from './ice.js?v=8';
import { tex } from './assets.js?v=8';

const MID = 134.53;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const D2R = Math.PI / 180;

/** Meia-boca do casco (m) a s metros da proa: u = 0,44 na linha d'água, 0,875 na borda do convés (mesma lei de tools/hull.py). */
function half(s, u) {
    const e = clamp((s - 1.15 * Math.max(0, 1 - u * 24 / 26)) / (112 - 42 * u ** 1.3));
    return 14.095 * (1 - (1 - e) ** (1.72 + .75 * u * u));
}
const SPUR = { z: 21, x: 27.5 };                                                  // ponta do esporão no iceberg
const START = 34;                                                                // s do centro do iceberg no instante do choque

/** Distância percorrida após o choque (m): 21 nós caindo com as máquinas paradas e depois a ré. */
export const slide = (t) => (t < 0 ? t * 11.4 : t < 180 ? 11 * t - 8 * t * t / 360 : 11 * 180 - 8 * 90 + 3 * (t - 180) * Math.exp(-(t - 180) / 900));

/** Guinada para bombordo (graus) em relação ao rumo de antes: duas quartas (22,5°) segundo Hichens, depois o leme invertido livra a popa. */
export function swing(t) {
    if (t < -30) return 0;
    if (t < 4) return 22.5 * ss(-30, 4, t) ** 1.05;
    return 22.5 * (1 - .55 * ss(12, 70, t)) * (1 - ss(120, 700, t));
}
const omega = (t) => (swing(t + .05) - swing(t - .05)) / .1 * D2R;

// a 4,5 m de fundo o casco é até 1 m mais estreito que na linha d'água: o gelo chega esse tanto mais perto
const contactX = (t) => -(half(Math.max(4, START - SPUR.z + slide(t)), .44) + SPUR.x) + .95 * ss(0, 2.2, t) * (1 - ss(4.5, 8.2, t));
const TAB = (() => {
    const l = []; const dt = .1; let x = contactX(0), z = MID - START;
    for (let t = 0; t >= -60; t -= dt) {
        l.push([x, z]);
        const w = omega(t), drift = 11.4 * Math.sin(5.5 * D2R * clamp(w / .017));
        x -= (-w * (z - 62) + drift) * dt; z -= (-11.4 + w * x) * dt;
    }
    return l;
})();

/** Posição e giro do iceberg no referencial do navio. t em segundos desde o choque. */
export function track(t, out = {}) {
    if (t < 0) {
        const k = Math.min(-t * 10, TAB.length - 1.001), i = Math.floor(k), f = k - i;
        out.x = lerp(TAB[i][0], TAB[i + 1][0], f); out.z = lerp(TAB[i][1], TAB[i + 1][1], f);
        if (t < -60) { out.z += (-60 - t) * 11.4; }
        out.yaw = (swing(0) - swing(t)) * D2R;
    } else {
        // depois da meia-nau o casco afina, mas a popa gira em direção ao gelo: a distância se mantém até ele passar
        out.x = (t < 8 ? contactX(t) : contactX(8) - .25 * ss(8, 14, t) + 3 * ss(14, 23, t)) - Math.max(0, t - 27) ** 1.25 * .16 * Math.exp(-Math.max(0, t - 200) / 500);
        out.z = MID - START - slide(t);
        out.yaw = -.05 * ss(14, 90, t) - Math.max(0, t - 60) * .0004;
    }
    // 230 mil toneladas quase não sentem o golpe: um balanço de frações de grau
    out.roll = t > 0 ? .0045 * Math.sin(t * .55) * Math.exp(-t / 45) * ss(0, 2, t) : 0;
    return out;
}

/** Contato: s do ponto que raspa e intensidade 0–1. */
export function rub(t) {
    const s = START - SPUR.z + slide(t);
    return { s, x: -half(Math.max(4, s), .44), power: t < 0 || t > 9.2 ? 0 : ss(0, .35, t) * (1 - ss(7.6, 9.2, t)) * (.72 + .28 * Math.sin(t * 9.1) * Math.sin(t * 3.7 + 1)) };
}

// ---------------------------------------------------------------- lascas no poço de proa
const FPS = 60;
const deckY = (x, s) => 10.42 + (49 - s) * .0285 - Math.abs(x) * .0085;
const HATCH = [[4.9, 42.6, 47.7, 11.3], [4.9, 48.7, 52.8, 11.14]];                // meia-largura, s0, s1, topo

/** Simula a queda e o deslize de n lascas. Devolve posições [n × quadros × 3], giros e o instante de parada. */
function simulate(n, rand) {
    const P = []; const total = Math.ceil(13 * FPS);
    for (let i = 0; i < n; i++) {
        const big = i < 15, r = big ? .28 + rand() ** 2 * .42 : .035 + rand() ** 2.6 * .2;   // meia-aresta: as maiores passam de uma tonelada
        const t0 = 1.1 + rand() * 4.3 + (big ? 0 : rand() * 1.2);
        const s = 40 + rand() * 9;
        P.push({ r, t0, s, x: -half(s, .875) - .1 - rand() * .8, y: 12.4 + rand() * 7.5, vx: .7 + rand() ** 1.4 * 4.4, vy: -.5 + rand() * 2.2, vs: 1.6 + rand() * 5.2, wx: (rand() - .5) * 14, wz: (rand() - .5) * 14, a: rand() * 6.28, b: rand() * 6.28, yaw: rand() * 6.28, sq: .62 + rand() * .3 });
    }
    const pos = new Float32Array(n * total * 3), rot = new Float32Array(n * total * 3);
    const dt = 1 / FPS;
    const heavy = P.map((p, i) => i).filter((i) => P[i].r > .09);                // farelo não empurra farelo
    for (let f = 0; f < total; f++) {
        const t = f * dt;
        for (const p of P) {
            if (t < p.t0) continue;
            p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.s += p.vs * dt; p.a += p.wx * dt; p.b += p.wz * dt;
            const over = Math.abs(p.x) < half(p.s, .875) && p.s > 39.9 && p.s < 53.9;
            if (!over) { p.lost = p.y < 10; continue; }
            if (p.lost) continue;
            let floor = deckY(p.x, p.s) + p.r * p.sq * .8;
            for (const [w, s0, s1, top] of HATCH) {
                if (Math.abs(p.x) < w + p.r * .5 && p.s > s0 - p.r * .5 && p.s < s1 + p.r * .5) {
                    if (p.y > top - .12) floor = top + p.r * p.sq * .8;
                    else if (Math.abs(p.x) > w - .25) { p.x = Math.sign(p.x) * (w + p.r * .5); p.vx *= -.25; } else { p.s = p.s < (s0 + s1) / 2 ? s0 - p.r * .5 : s1 + p.r * .5; p.vs *= -.2; }
                }
            }
            if (p.y < floor) {
                p.y = floor;
                const hit = -p.vy;
                p.vy = hit > 1.1 ? hit * .24 : 0;
                const v = Math.hypot(p.vx, p.vs), g = hit > 1.1 ? .82 : Math.max(0, 1 - .17 * 9.81 * dt / Math.max(v, 1e-3));   // atrito cinético gelo–pinho molhado ≈ 0,17
                p.vx *= g; p.vs *= g;
                // deitar sobre a face larga
                const k = 1 - Math.exp(-dt * 9), near = (a) => Math.round(a / Math.PI) * Math.PI;
                p.a = lerp(p.a, near(p.a) + (p.yaw - 3.1) * .05, k); p.b = lerp(p.b, near(p.b) + (p.sq - .77) * .5, k); p.wx *= .86; p.wz *= .86; p.yaw += (p.vx * .2 - p.vs * .1) * dt / (p.r + .2);
            }
            if (p.s > 53.7 - p.r * .8) { p.s = 53.7 - p.r * .8; p.vs *= -.18; }
            if (p.s < 40.1 + p.r) { p.s = 40.1 + p.r; p.vs *= -.2; }
            const lim = half(p.s, .875) - .25 - p.r; if (t > p.t0 + .5 && p.x < -lim && p.y < 11.6) { p.x = -lim; p.vx = Math.abs(p.vx) * .2; }
        }
        // empilhamento: esferas que não se atravessam
        for (let i = 0; i < heavy.length; i++) for (let j = i + 1; j < heavy.length; j++) {
            const p = P[heavy[i]], q = P[heavy[j]];
            if (t < p.t0 || t < q.t0 || p.lost || q.lost || p.y > 13.5 || q.y > 13.5) continue;
            const dx = p.x - q.x, dy = p.y - q.y, dz = p.s - q.s, m = (p.r + q.r) * .82, d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > m * m || d2 < 1e-8) continue;
            const d = Math.sqrt(d2), h = (m - d) / d * .5, a = q.r ** 3 / (p.r ** 3 + q.r ** 3), b = 1 - a;
            p.x += dx * h * 2 * a; p.y += Math.max(0, dy * h * 2 * a); p.s += dz * h * 2 * a; q.x -= dx * h * 2 * b; q.y += Math.max(0, -dy * h * 2 * b); q.s -= dz * h * 2 * b;
            const u = (p.vs - q.vs) * .3; p.vs -= u * a; q.vs += u * b;
        }
        P.forEach((p, i) => { const k = (f * n + i) * 3; pos[k] = p.x; pos[k + 1] = p.lost || t < p.t0 ? -99 : p.y; pos[k + 2] = MID - p.s; rot[k] = p.a; rot[k + 1] = p.yaw; rot[k + 2] = p.b; });
    }
    return { P, pos, rot, total, n };
}

// ---------------------------------------------------------------- pó, borrifo e estilhaços
function createBurst(count) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const O = new Float32Array(count * 4), V = new Float32Array(count * 4), K = new Float32Array(count * 4);
    let s = 41; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < count; i++) {
        const u = R(), kind = i % 10 < 3 ? 0 : i % 10 < 7 ? 1 : 2;                    // 0 pó · 1 água · 2 estilhaço
        const tb = .1 + (R() * .75 + R() * .25) * 8.6, c = rub(tb), sp = c.s;
        const wl = half(Math.max(4, sp), .44), top = half(Math.max(4, sp), .875);
        const h = kind === 1 ? 0 : 1 + R() ** 1.2 * (sp < 62 ? 14 : 10), x = -lerp(wl, top, clamp(h / 10)) - .2 - R() * .9;
        O.set([x, h, MID - sp + (R() - .5) * (kind === 1 ? 5 : 12), tb], i * 4);
        const back = -(kind === 2 ? 6 : 4) - R() * 4;                               // o gelo corre para a popa: o que ele solta também
        if (kind === 0) V.set([-.6 - R() * 1.6, .3 + R() * 1.6, back * .8, 2.6 + R() * 3.2], i * 4);
        else if (kind === 1) V.set([-1 - R() * 3.4, 3.2 + R() * R() * 7.5, back * .7, .9 + R() * 1.1], i * 4);
        else V.set([-1.2 + R() * 3.2, 1 + R() * 4, back, 1.6 + R() * 1.2], i * 4);
        K.set([kind, u, kind === 0 ? 1.1 + R() * 2.6 : kind === 1 ? .35 + R() * 1.5 : .03 + R() * R() * .16, R() * 6.28], i * 4);
    }
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(O, 4)); g.setAttribute('aV', new THREE.InstancedBufferAttribute(V, 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(K, 4));
    g.instanceCount = count;
    const u = { uT: { value: -9 }, uTex: { value: tex('foam_d') }, uSky: { value: new THREE.Color() }, uLamp: { value: 0 }, uFar: { value: 1 } };
    const m = new THREE.ShaderMaterial({
        uniforms: u, transparent: true, depthWrite: false,
        vertexShader: /* glsl */ `
            attribute vec4 aO, aV, aK; uniform float uT; varying vec2 vUv; varying vec4 vK; varying float vA, vL;
            void main(){
                float a = uT - aO.w, k = a/aV.w; int kind = int(aK.x + .5);
                if (a < 0. || k > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
                float drag = kind == 0 ? 1.5 : kind == 1 ? .45 : .12, gr = kind == 0 ? .7 : 9.81;
                float e = (1. - exp(-drag*a))/drag;                                  // arrasto linear, com queda até a velocidade terminal
                vec3 p = aO.xyz + aV.xyz*e; p.y -= gr*(a - e)/drag;
                if (kind == 0) p += vec3(sin(a*1.3 + aK.w), cos(a*.9 + aK.w*2.)*.4, sin(a*1.1 + aK.w*3.))*a*.16;
                float sz = kind == 0 ? aK.z*(.35 + 1.5*sqrt(k)) : kind == 1 ? aK.z*(.35 + 1.1*k) : aK.z;
                vec4 mv = viewMatrix*vec4(p, 1.); float r = aK.w + a*(kind == 2 ? 7. : .25), c = cos(r), s = sin(r);
                vec2 q = position.xy; if (kind == 1) q.y *= 1.5;
                mv.xy += mat2(c, s, -s, c)*q*sz; gl_Position = projectionMatrix*mv;
                vUv = position.xy; vK = vec4(aK.x, aK.y, k, aK.w);
                vA = (kind == 0 ? .3 : kind == 1 ? .62 : .95)*smoothstep(0., .07, k)*pow(1. - k, kind == 2 ? .3 : 1.4)*(kind == 2 ? 1. : smoothstep(-.6, .25, p.y));
                vL = exp(-abs(p.y - 12.)*.07)*exp(-abs(p.x + 14.)*.1);
            }`,
        fragmentShader: /* glsl */ `
            uniform sampler2D uTex; uniform vec3 uSky; uniform float uLamp; varying vec2 vUv; varying vec4 vK; varying float vA, vL;
            void main(){
                vec2 o = vec2(vK.y*3.7, vK.w*.61); float r = length(vUv), a;
                if (vK.x > 1.5) { if (abs(vUv.x)*.8 + abs(vUv.y) > .8 + .2*vK.y) discard; a = vA; }
                else { if (r > 1.) discard;
                    float n = texture2D(uTex, vUv*(vK.x < .5 ? .12 : .16) + o).g, f = texture2D(uTex, vUv*(vK.x < .5 ? .34 : .6) + o.yx).b;
                    a = vA*(1. - r*r)*(vK.x < .5 ? smoothstep(.12, .85, 1. - r + (n - .5)*1.2 + (f - .5)*.4) : smoothstep(.35 + .3*vK.z, .8, f*.75 + n*.35 + (1. - r)*.25)); }
                if (a < .004) discard;
                gl_FragColor = vec4(uSky*(.85 + .3*vK.y) + vec3(1., .72, .45)*uLamp*vL, a);
            }`
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false; mesh.renderOrder = 19; mesh.visible = false;
    return { mesh, u };
}

/**
 * ice = resultado de createIce. ship = grupo do casco, para as lascas acompanharem o adernamento.
 * update(T − T_HIT, { night, lamp, sky, ripple }) devolve { ti, shake, rub, near, s, x, z }:
 *   shake 0–1 para a câmera, rub 0–1 para o som do raspão, near 0–1 pela proximidade do gelo.
 */
export function createCollision(scene, ship, ice, { tier = 'high' } = {}) {
    let seed = 1912; const rand = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    const N = tier === 'low' ? 70 : tier === 'medium' ? 130 : 200;
    const sim = simulate(N, rand);
    const mat = chipMaterial();
    const kinds = ice.chips.length;
    const of = Array.from({ length: kinds }, (_, k) => sim.P.map((p, i) => i).filter((i) => i % kinds === k));
    const deck = of.map((l, k) => { const m = new THREE.InstancedMesh(ice.chips[k], mat, l.length); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; scene.add(m); return m; });
    // gelo solto na água, que fica para trás
    const NW = tier === 'low' ? 24 : 56;
    const wet = Array.from({ length: NW }, () => { const t0 = .6 + rand() * 8, c = rub(t0); return { t0, x: c.x - 1.2 - rand() ** 1.5 * 16, s: c.s + (rand() - .5) * 8, r: .12 + rand() ** 3 * 1.1, a: rand() * 6.28, b: rand() * 6.28, d: rand() }; });
    const water = new THREE.InstancedMesh(ice.chips[1], mat, NW);
    water.frustumCulled = false; water.visible = false; scene.add(water);
    const burst = createBurst(tier === 'low' ? 260 : tier === 'medium' ? 520 : 900);
    scene.add(burst.mesh);

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), tr = {};
    const state = { ti: 0, shake: 0, rub: 0, near: 0, s: 0, x: 0, z: 0 };
    let lastRip = -1, settled = -1;

    function update(ti, { night = 1, lamp = 1, sky = null, ripple = null } = {}) {
        state.ti = ti;
        const on = ti > -900 && ti < 5400;
        ice.berg.visible = on;
        if (on) {
            track(ti, tr);
            ice.berg.position.set(tr.x, 0, tr.z); ice.berg.rotation.set(0, tr.yaw, tr.roll);
            state.x = tr.x; state.z = tr.z;
            state.near = clamp(1 - Math.hypot(Math.max(0, Math.abs(tr.z) - 170), tr.x) / 420);
        } else state.near = 0;
        const c = rub(ti);
        state.rub = c.power; state.s = c.s;
        // "como passar sobre mil bolinhas de gude": tremor fino que cresce, corre para a ré e cessa
        state.shake = c.power * .8 + (ti > 9 && ti < 14 ? .1 * (1 - (ti - 9) / 5) : 0);

        const show = ti > 1 && ti < 7600;
        if (show) ship.updateWorldMatrix(true, false);
        for (const m of deck) m.visible = show;
        if (show) {
            const f = Math.min(ti * FPS, sim.total - 1.001), i0 = Math.floor(f), k = f - i0, end = f >= sim.total - 2;
            const key = end ? Math.round(ti * 2) : -2;
            if (!end || key !== settled) {
                settled = key;
                of.forEach((l, d) => { l.forEach((i, j) => {
                    const a = (i0 * N + i) * 3, b = a + N * 3, P = sim.pos, Q = sim.rot;
                    const hid = P[a + 1] < 0 || P[b + 1] < 0;
                    p.set(lerp(P[a], P[b], k), hid ? -99 : lerp(P[a + 1], P[b + 1], k), lerp(P[a + 2], P[b + 2], k)).applyMatrix4(ship.matrixWorld);
                    if (p.y < -.3) p.y = -99;                                        // o poço de proa submerge depois da 1 h
                    const r = sim.P[i].r * 2;
                    q.setFromRotationMatrix(ship.matrixWorld).multiply(q2.setFromEuler(e.set(lerp(Q[a], Q[b], k), lerp(Q[a + 1], Q[b + 1], k), lerp(Q[a + 2], Q[b + 2], k), 'YXZ')));
                    m4.compose(p, q, sc.set(r * 1.1, r * sim.P[i].sq, r)); deck[d].setMatrixAt(j, m4);
                }); deck[d].instanceMatrix.needsUpdate = true; });
            }
        }
        water.visible = ti > .5 && ti < 700;
        if (water.visible) {
            wet.forEach((w, i) => {
                const a = ti - w.t0, back = slide(Math.max(0, ti)) - slide(w.t0);
                p.set(w.x - Math.min(9, Math.max(0, a) * .12) * w.d, a < 0 ? -99 : -w.r * .32 + (a < 1.4 ? 5 * a * Math.exp(-a * 3) : 0) + Math.sin(ti * 1.1 + w.a) * .03, MID - w.s - back);
                m4.compose(p, q.setFromEuler(e.set(w.a + (a < 3 ? a * .8 : 2.4), w.b, Math.sin(ti * .7 + w.b) * .08)), sc.set(w.r * 2.4, w.r * 1.5, w.r * 2)); water.setMatrixAt(i, m4);
            });
            water.instanceMatrix.needsUpdate = true;
        }
        burst.mesh.visible = ti > 0 && ti < 15;
        burst.u.uT.value = ti;
        if (sky) burst.u.uSky.value.copy(sky);
        burst.u.uLamp.value = lamp * night * .085;
        if (ripple && c.power > .1 && Math.abs(ti - lastRip) > .3) { lastRip = ti; ripple(c.x - .6 - (ti * 7.3 % 1) * 2, MID - c.s, .9); }
        return state;
    }
    const q2 = new THREE.Quaternion();
    return { update, state, deck, water, burst };
}
