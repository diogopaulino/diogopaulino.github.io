/**
 * extras — gente dentro dos cômodos, com o comportamento da hora.
 *
 * CALM: a viagem, até 23:39 de 14 de abril. NIGHT: do iceberg em diante, cada um com hora de entrar em cena e de ir embora.
 * Papéis:
 *   ['sit', móvel, quantos, classes, movimento]                       sentados nas cadeiras do próprio cômodo
 *   ['talk', x, z, 'mw', classe, desde, até, saída]                   roda de conversa; o gesto segue a hora (moods.js)
 *   ['post', x, z, giro, movimento, 'm', classe, desde, até, saída]   parado no posto; '?' escolhe o gesto pela hora
 *   ['walk', [[x, z]…], quantos, m/s, classes, desde, até]            fluxo de gente entre duas passagens
 * Nas caldeiras, a conversa para no instante da batida: todos se viram para o jato, encolhem e correm para a porta estanque.
 * Quem tem hora de sair anda até a passagem e some por ela. Ninguém aparece dentro d'água nem depois que a sala é abandonada.
 * Lugares e quantidades são estimativa, salvo os citados em fontes.md.
 */
import * as THREE from 'three';
import { createCrowd, wardrobe, indoors, BELT } from './crowd.js?v=8';
import { gesture, fear } from './moods.js?v=8';
import { at, T_HIT, T_LIGHTS } from './history.js?v=8';

const PI = Math.PI;
const CALM = {
    staircase: [['talk', -1.9, -1.2, 'mw', 1], ['talk', 3.6, -3.2, 'wwm', 1], ['walk', [[5.2, -4.3], [1.9, -3.4], [1.3, -.6], [1.2, 4.2], [-1.2, 4.2], [-1.3, -.6], [-1.9, -3.4], [-5.2, -4.3]], 3, .85, [1]], ['post', -4.9, -3, 1.2, 'idle', 'm', 'steward'], ['sit', 'arm_blue', 3, [1], 'sit'], ['walk', [[5.2, -4.3], [2.4, -3.9], [-2.4, -3.9], [-5.2, -4.3]], 2, 1, [1]]],
    reception: [['sit', 'wchair', 13, [1], 'sit'], ['sit', 'bergere', 2, [1], 'sit'], ['talk', .6, -1.6, 'mw', 1], ['talk', 8.6, .8, 'mmw', 1], ['post', -3.2, -4.6, 0, 'idle', 'm', 'steward'], ['walk', [[-11, -5.4], [-3, -5.3], [0, -5.6]], 1, 1, ['steward']]],
    dining: [['sit', 'chair', 62, [1], 'dine'], ['post', -1.2, 2, 1.6, 'idle', 'm', 'steward'], ['walk', [[0, 10], [0, 0], [0, -9]], 2, 1, ['steward', 1]]],
    third: [['post', .1, 1, PI, 'rest', 'm', 3]],
    gym: [['talk', 1.2, -1.2, 'mw', 1], ['post', .2, 4.2, 2.6, 'idle', 'm', 1]],
    lounge: [['sit', 'bergere', 4, [1], 'sit'], ['sit', 'faut', 6, [1], 'sit'], ['talk', .4, 3.6, 'mm', 1], ['post', 4.4, -7, 5.4, 'idle', 'm', 'steward']],
    writing: [['sit', 'chair', 3, [1], 'dine'], ['sit', 'tub', 1, [1], 'sit']],
    smoking: [['sit', 'tub', 17, [1], 'sit'], ['talk', 0, 3.4, 'mm', 1], ['post', -4, -6.4, .6, 'idle', 'm', 'steward']],
    cafe: [['sit', 'wchair', 11, [1], 'sit'], ['post', 1.4, 4, 3.4, 'idle', 'm', 'steward']],
    restaurant: [['sit', 'chair', 20, [1], 'dine'], ['post', 0, 5, PI, 'idle', 'm', 'steward'], ['walk', [[0, 7.2], [0, 0], [0, -7]], 1, .9, ['steward']]],
    second: [['sit', 'tub', 3, [2], 'sit'], ['sit', 'bergere', 3, [2], 'sit'], ['sit', 'chair', 2, [2], 'dine']],
    general: [['sit', 'cadeira', 4, [3], 'sit'], ['sit', 'banco', 5, [3], 'sit'], ['talk', -.6, -4.5, 'mwm', 3], ['talk', .4, 3.4, 'mm', 3]],
    scotland: [['walk', [[.25, 11.4], [.25, -11.2]], 3, 1.15, [3, 'crew', 'steward']], ['walk', [[-.35, -11.2], [-.35, 11.4]], 2, 1.05, ['steward', 'stoker', 3]], ['talk', -.1, 2.2, 'mm', 'crew']],
    boiler: [['post', -5.6, -2.3, PI, 'shovel', 'm', 'stoker'], ['post', .3, -2.3, PI, 'shovel', 'm', 'stoker'], ['post', 6, -2.3, PI, 'shovel', 'm', 'stoker'], ['post', -2.6, 1.6, .4, 'rest', 'm', 'stoker'], ['post', 2.6, .6, 4.4, 'idle', 'm', 'officer']],
    engine: [['post', 1.15, -6.3, 1.57, 'crank', 'm', 'stoker'], ['post', -.6, -5, .5, 'idle', 'm', 'officer'], ['post', -1, 6.6, 2.4, 'rest', 'm', 'crew']],
    mail: [['talk', -.4, -2.2, 'mm', 'steward'], ['post', 2.6, 3, 2.8, 'stoop', 'm', 'steward'], ['post', 2.1, -2, 2.2, 'rest', 'm', 'steward']],
    bridge: [['post', -1, -1.2, 0, 'lookout?', 'm', 'officer'], ['post', 3.2, -1, .3, 'idle', 'm', 'officer']],
    marconi: [['sit', 'chair', 1, ['officer'], 'dine'], ['post', -.7, -.4, .6, 'rest', 'm', 'officer']]
};
const h = (H, M, S = 0) => at(H > 12 ? 14 : 15, H, M, S);
const FLED = h(1, 14);
const NIGHT = {
    boiler: [['post', -5.6, -2.3, PI, 'shovel', 'm', 'stoker', 0, T_HIT + 3, [[-3, .4], [0, 3], [0, 6.6]], 2.9], ['post', .3, -2.3, PI, 'shovel', 'm', 'stoker', 0, T_HIT + 2, [[0, 1], [0, 6.6]], 3], ['post', 4.4, -2.3, PI, 'shovel', 'm', 'stoker', 0, T_HIT + 1, [[2, .6], [0, 3], [0, 6.6]], 3.1],
        ['post', 1.7, 1.6, 3.9, 'talk', 'm', 'stoker', 0, T_HIT + 4.6, [[.6, 3], [0, 6.6]], 3], ['post', .9, .9, .85, 'listen', 'm', 'officer', 0, T_HIT + 3.4, [[0, 3], [0, 6.6]], 3]],
    mail: [['post', 2.6, 3, 2.8, 'stoop', 'm', 'steward', 0, h(0, 15), [[2.4, 0], [1, -2.6], [-2.9, -4.4]], 1.2], ['talk', -.4, -2.2, 'mm', 'steward', 0, h(0, 9), [[-2.9, -4.4]], 1.4], ['walk', [[1.9, -1.8], [.6, -2.8], [-2.9, -4.4]], 2, 1.1, ['steward'], h(0, 3), h(0, 16)]],
    third: [['post', .1, 1, PI, 'belt', 'm', 3, 0, h(0, 11), [[0, 0], [0, -1.6]], 1.3]],
    scotland: [['walk', [[.12, 10.2], [.12, 0], [.12, -11.2]], 8, 1.5, [3, 3, 'steward'], 0, FLED], ['walk', [[-.5, 8.4], [-.5, 0], [-.5, -11.2]], 5, 1.75, [3], 0, FLED - 30], ['post', -.7, -8, .5, 'point', 'm', 'steward', 0, FLED, [[0, -11.2]], 2]],
    turkish: [['post', 1.6, .3, 1.8, 'idle', 'm', 'steward', 0, h(1, 4), [[4.4, 0]], 1.6]],
    bridge: [['post', -.9, -1.1, .1, 'wait', 'm', 'officer', 0, h(2, 11), [[2.4, -1.2], [4.6, 0]], 1.1]],
    marconi: [['sit', 'chair', 1, ['officer'], 'dine', 0, h(2, 16, 10), [[1.1, -1.3]], 1.8], ['post', -.7, -.4, .9, '?', 'm', 'officer', 0, h(2, 16, 5), [[-1.4, -1.1]], 1.8]],
    staircase: [['walk', [[5.2, -4.3], [2.4, -3.9], [-2.4, -3.9], [-5.2, -4.3]], 7, 2.2, [1, 2, 'steward'], 0, h(2, 15, 40)], ['post', 3.7, -2.7, 4.2, 'embrace', 'm', 1, 0, h(2, 14, 30), [[2.4, -3.9], [-5.2, -4.3]], 1.6], ['post', 3.35, -2.88, 1.06, 'embrace', 'w', 1, 0, h(2, 14, 30), [[2, -3.7], [-5.2, -4.3]], 1.6], ['post', -1.6, -2.1, .2, 'despair', 'm', 1, 0, h(2, 13, 20), [[-5.2, -4.3]], 2]],
    engine: [['post', 1.15, -6.3, 1.57, 'crank', 'm', 'stoker', 0, T_LIGHTS - 4, [[0, -9.6], [0, -10.4]], 2.4], ['post', -.6, -5, .5, 'shout', 'm', 'officer', 0, T_LIGHTS - 5, [[0, -9.6], [0, -10.4]], 2.4], ['post', -1, 5.4, 2.4, 'brace', 'm', 'crew', 0, h(2, 16, 30), [[0, 0], [0, -10.4]], 2.4]],
    smoking: [['post', 0, -6.3, PI, 'rest', 'm', 1, 0, h(2, 12), [[-2, -6.4], [-5.6, -6.9]], 1]],
    general: [['talk', -.6, -4.5, 'mwm', 3, 0, h(2, 9), [[1.6, -1], [2.7, 5]], 1.7], ['talk', .4, 3.4, 'mw', 3, 0, h(2, 7), [[1.6, 4.4], [2.7, 5]], 1.7], ['post', 2.8, -2.8, 4.2, 'pray', 'w', 3, 0, h(2, 13), [[2.4, 2], [2.7, 5]], 1.8], ['post', 2.1, -3.2, .9, 'pray', 'm', 3, 0, h(2, 13), [[2.4, 2], [2.7, 5]], 1.8]]
};

const SUPPER = new Set(['dining', 'restaurant', 'smoking', 'marconi', 'writing']);

const frac = (v) => v - Math.floor(v);
const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function createExtras(lib, { tier = 'high', soak } = {}) {
    const crowd = createCrowd(lib, { max: 90, tier, wrap: soak });
    const C = lib.clips;
    // sombra de contato: uma mancha macia sob os pés
    const blot = document.createElement('canvas');
    blot.width = blot.height = 64;
    const g2 = blot.getContext('2d');
    const rad = g2.createRadialGradient(32, 32, 2, 32, 32, 32);
    rad.addColorStop(0, 'rgba(0,0,0,.62)');
    rad.addColorStop(.45, 'rgba(0,0,0,.3)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    g2.fillStyle = rad;
    g2.fillRect(0, 0, 64, 64);
    const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blot), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, color: 0 }), 90);
    shade.frustumCulled = false;
    shade.renderOrder = 2;
    // pá do foguista: cabo e lâmina, da mão direita à esquerda e adiante
    const spade = new THREE.InstancedMesh(spadeGeometry(), new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: .6, metalness: .3 }), 6);
    spade.frustumCulled = false;
    crowd.group.add(shade, spade);
    let room = null;
    let people = [];
    let night = null;
    let clock = 0;
    const taken = [];
    const q = new THREE.Quaternion();
    const qy = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const s = new THREE.Vector3();

    function make(kind, cls, R, o) {
        const p = { kind, look: indoors(wardrobe(kind, cls, R), kind, cls, R, SUPPER.has(room.id)), cls, r: [R(), R(), R(), R()], prev: C.idle, prevPhase: 0, mix: 0, phase: R(), clip: C.idle, k: 0, pace: 0, y: null, gone: false, ...o };
        p.bare = p.look.mask;
        people.push(p);
        return p;
    }
    /** Monta o elenco do cômodo para a calma ou para a noite. */
    function cast(r, dark) {
        room = r;
        night = dark;
        people = [];
        taken.length = 0;
        const list = (dark ? NIGHT : CALM)[r.id] ?? [];
        const R = seeded([...r.id].reduce((n, k) => n * 31 + k.charCodeAt(0) | 0, dark ? 5 : 9));
        const floor = (x, z, y = r.meta.spawn[1]) => r.col.cast(x, y + .9, z, 0, -1, 0, 6)?.y ?? y;
        for (const e of list) {
            if (e[0] === 'sit') {
                const [, proto, n, classes, clip, from = -1e9, to = 1e9, way = null, v = 1.2] = e;
                const seats = (r.sets[proto]?.rest ?? []).filter((t) => Math.hypot(t.elements[12] - r.meta.spawn[0], t.elements[14] - r.meta.spawn[2]) > 1.7);
                // em pares vizinhos: quem janta ou conversa não fica espalhado ao acaso
                const picked = [];
                while (picked.length < n && seats.length) {
                    const i = Math.floor(R() * seats.length);
                    const one = seats.splice(i, 1)[0];
                    picked.push(one);
                    if (picked.length < n && R() < .75) { let k = -1; let d = 1.7; seats.forEach((t, j) => { const l = Math.hypot(t.elements[12] - one.elements[12], t.elements[14] - one.elements[14]); if (l < d) { d = l; k = j; } }); if (k >= 0) picked.push(seats.splice(k, 1)[0]); }
                }
                picked.forEach((t, i) => {
                    const k = t.elements;
                    const yaw = Math.atan2(k[8], k[10]);
                    const cls = classes[Math.floor(R() * classes.length)];
                    const kind = typeof cls === 'string' ? 'm' : r.id === 'smoking' ? 'm' : i % 2 ? 'w' : 'm';
                    make(kind, cls, R, { x: k[12] + Math.sin(yaw) * .04, z: k[14] + Math.cos(yaw) * .04, yaw, y0: k[13], seat: true, act: clip, from, to, way, v });
                    taken.push([k[12], k[14], from, to]);
                });
            } else if (e[0] === 'talk') {
                const [, x, z, kinds, cls, from = -1e9, to = 1e9, way = null, v = 1.4] = e;
                const n = kinds.length;
                const turn = R() * 6.28;
                [...kinds].forEach((k, i) => { const w = turn + i / n * 6.283; const d = n > 2 ? .56 : .42; const px = x + Math.sin(w) * d; const pz = z + Math.cos(w) * d; make(k, cls, R, { x: px, z: pz, yaw: Math.atan2(x - px, z - pz), y0: floor(px, pz), ring: [i, n, R()], from, to: to + i * 3, way, v }); });
            } else if (e[0] === 'post') {
                const [, x, z, yaw, act, kind, cls, from = -1e9, to = 1e9, way = null, v = 1.4] = e;
                make(kind, cls, R, { x, z, yaw, y0: floor(x, z), act: act.replace('lookout?', 'idle'), from, to, way, v });
            } else {
                const [, path, n, v, classes, from = -1e9, to = 1e9] = e;
                const L = path.slice(1).reduce((t, k, i) => t + Math.hypot(k[0] - path[i][0], k[1] - path[i][1]), 0);
                const lap = Math.max(L + 2, n * 1.15);
                for (let i = 0; i < n; i++) {
                    const cls = classes[Math.floor(R() * classes.length)];
                    make(typeof cls === 'string' || R() < .6 ? 'm' : 'w', cls, R, { path, L, lap, s: (i + R() * .5) / n * lap, v: v * (.9 + R() * .2), side: (R() - .5) * .3, from, to, y0: r.meta.spawn[1], x: path[0][0], z: path[0][1], yaw: 0 });
                }
            }
        }
    }
    const along = (path, d, o) => {
        for (let i = 1; i < path.length; i++) {
            const dx = path[i][0] - path[i - 1][0]; const dz = path[i][1] - path[i - 1][1]; const l = Math.hypot(dx, dz);
            if (d <= l || i === path.length - 1) { const f = Math.min(1, d / l); o.x = path[i - 1][0] + dx * f; o.z = path[i - 1][1] + dz * f; o.yaw = Math.atan2(dx, dz); return d <= l; }
            d -= l;
        }
        return false;
    };
    const o = { x: 0, z: 0, yaw: 0 };
    const jolt = (p, T) => night && room.id === 'boiler' && T > T_HIT + .35 && T < p.to + .1;
    function clipFor(p, T, dark) {
        if (p.pace > .1) return p.pace > 2.3 ? (p.kind === 'w' ? C.runhold : C.run) : p.pace > 1.55 ? C.rush : p.pace < 1.04 ? C.stroll : C.walk;
        if (p.ring) {
            const [i, n, shift] = p.ring;
            const span = dark ? 6 : 9;
            const turn = Math.floor(clock / span + shift * 7);
            return C[gesture(T, frac(Math.sin((i + 1) * 91.7 + turn * 37.31 + shift * 9) * 43758.5453), turn % n === i ? 'say' : 'hear', p.kind)];
        }
        if (jolt(p, T)) return p.r[1] < .5 ? C.brace : C.shout;
        if (p.act === '?') return C[gesture(T, frac(Math.sin(Math.floor(clock / 8 + p.r[2] * 5) * 37.31 + p.r[0] * 50) * 43758.5453), '', p.kind)];
        // o garçom e o oficial trocam de postura de vez em quando
        if (p.act === 'idle') return [C.idle, C.wait, C.rest][Math.floor(frac(p.r[0] + Math.floor(clock / (14 + p.r[1] * 9)) * .618) * 3)];
        return C[p.act] ?? C.idle;
    }

    return {
        group: crowd.group, stats: crowd.stats,
        /** Pessoas presentes, para o teste automático. */
        get people() { return people; },
        /** O lugar está ocupado? */
        taken: (x, z, T) => taken.some((t) => T >= t[2] && T < t[3] && Math.hypot(t[0] - x, t[1] - z) < .3),
        /**
         * Um quadro. `leap`: a hora saltou, quem já teria saído não aparece. `deep(x, y, z)`: água sobre um ponto.
         * `me`: quem visita; os outros desviam.
         */
        update(r, T, dt, { dark, leap, camera, height, lean, power, tint, deep, me }) {
            if (r !== room || dark !== night) { cast(r, dark); leap = true; }
            clock += dt;
            if (crowd.group.parent !== r.scene) { crowd.group.removeFromParent(); r.scene.add(crowd.group); }
            crowd.uniforms.uLamp.value.copy(r.lit).multiply(tint).multiplyScalar(3.3 * power);
            crowd.begin(camera, height);
            let shadows = 0;
            let spades = 0;
            const belts = dark && T > at(15, 0, 15);
            for (const p of people) {
                if (leap) { p.k = 0; p.gone = T >= p.to; p.x0 ??= p.x; p.z0 ??= p.z; p.yaw0 ??= p.yaw; p.x = p.x0; p.z = p.z0; p.yaw = p.yaw0; p.y = null; p.pace = 0; p.mix = 0; }
                if (p.gone || T < p.from) continue;
                let yaw = p.yaw0;
                if (p.path) {
                    if (dt) p.s += p.v * dt;
                    if (p.s > p.lap) { if (T >= p.to) { p.gone = true; continue; } p.s -= p.lap; p.y = null; }
                    if (p.s > p.L) continue;
                    along(p.path, p.s, o);
                    p.x = o.x + Math.cos(o.yaw) * p.side; p.z = o.z - Math.sin(o.yaw) * p.side; yaw = o.yaw; p.pace = p.v;
                } else if (T >= p.to) {
                    if (!p.way) { p.gone = true; continue; }
                    if (p.k === 0) p.trail = [[p.x, p.z], ...p.way];
                    p.k += p.v * dt;
                    p.pace = p.v;
                    if (!along(p.trail, p.k, o)) { p.gone = true; continue; }
                    p.x = o.x; p.z = o.z; yaw = o.yaw;
                } else { p.pace = 0; if (jolt(p, T)) yaw = Math.atan2(7.4 - p.x, -1.6 - p.z); }
                // quem caminha percebe quem visita a 2,4 m, escolhe o lado com espaço até a parede e contorna a 85 cm
                let x = p.x; let z = p.z;
                if (me && !p.seat && p.pace) {
                    const cx = Math.cos(yaw); const cz = -Math.sin(yaw);
                    const dx = x - me.x; const dz = z - me.z;
                    const ahead = Math.min(1, Math.max(0, (2.4 - Math.abs(dz * cx - dx * cz)) / 1.7));
                    const near = ahead * ahead * (3 - 2 * ahead);
                    const off = dx * cx + dz * cz;
                    if (near <= 0 || Math.abs(off) > 1.6) p.turn = 0;
                    else if (!p.turn) {
                        const room = (k) => (r.col.cast(me.x, (p.y ?? p.y0) + 1.1, me.z, cx * k, 0, cz * k, 1.4)?.t ?? 1.4);
                        const k = off < 0 ? -1 : 1;
                        p.turn = room(k) >= 1.1 || room(k) >= room(-k) ? k : -k;
                    }
                    const want = p.turn ? p.turn * Math.max(0, .85 * near - off * p.turn) : 0;
                    p.shift = leap || !dt || p.y === null ? want : (p.shift ?? 0) + (want - (p.shift ?? 0)) * Math.min(1, dt * 5);
                    x += cx * p.shift; z += cz * p.shift;
                }
                const sitting = p.seat && !p.pace;
                const y = sitting ? p.y0 : r.col.cast(x, (p.y ?? p.y0) + .75, z, 0, -1, 0, 3)?.y ?? p.y0;
                p.y = p.y === null ? y : p.y + (y - p.y) * Math.min(1, dt * 10);
                if (deep(x, p.y, z) > 1.05 && !sitting) { p.gone = p.path ? p.gone : true; continue; }
                p.yaw += Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) * (leap || !dt ? 1 : Math.min(1, dt * 6));
                const clip = clipFor(p, T, dark);
                if (clip !== p.clip) { p.prev = p.clip; p.prevPhase = p.phase; p.mix = leap ? 0 : 1; p.clip = clip; if (clip.once) p.phase = 0; }
                p.mix = Math.max(0, p.mix - dt / .45);
                const hip = lib.rigs[p.look.rig].hip * p.look.scale;
                p.phase = frac(p.phase + (clip.speed && p.pace ? p.pace * dt / (clip.speed * hip) / clip.sec : dt * (dark ? 1 + fear(T) * .25 : .92 + p.r[3] * .16) / clip.sec));
                p.look.mask = belts && typeof p.cls === 'number' && p.r[3] < .9 ? p.bare | BELT : p.bare;
                q.copy(lean).slerp(qy.identity(), sitting ? 1 : .15).multiply(qy.setFromAxisAngle(Y, p.yaw));
                if (crowd.add(p.look, x, p.y, z, q.x, q.y, q.z, q.w, p, 1) < 0) continue;
                if (!sitting) shade.setMatrixAt(shadows++, m.compose(a.set(x, p.y + .012, z), qy.setFromAxisAngle(Y, p.yaw), s.set(.78, 1, .62)));
                if (clip === C.shovel && spades < 6) {
                    const J = lib.rigs[p.look.rig].joints; const hand = (n, v) => { const i = lib.bone[n]; return lib.point(clip, p.phase, p.look.rig, i, v.set(J[i][0], J[i][1] - .07, J[i][2])).multiplyScalar(p.look.scale).applyQuaternion(q).add(c.set(x, p.y, z)); };
                    hand('handR', a); hand('handL', b);
                    spade.setMatrixAt(spades++, m.compose(a, qy.setFromUnitVectors(s.set(0, 0, 1), b.sub(a).normalize()), s.set(1, 1, 1)));
                }
            }
            shade.count = shadows;
            shade.instanceMatrix.needsUpdate = true;
            spade.count = spades;
            spade.instanceMatrix.needsUpdate = true;
            crowd.end();
        },
        leave(r) { if (room === r) { crowd.group.removeFromParent(); room = null; people = []; } }
    };
}
/** Pá: punho em z = 0, cabo de 1,05 m e lâmina côncava. */
function spadeGeometry() {
    const shaft = new THREE.CylinderGeometry(.016, .018, 1.15, 8).rotateX(PI / 2).translate(0, 0, .42).toNonIndexed();
    const grip = new THREE.CylinderGeometry(.016, .016, .14, 8).rotateZ(PI / 2).translate(0, 0, -.15).toNonIndexed();
    const blade = new THREE.BoxGeometry(.25, .012, .32, 4, 1, 3);
    const p = blade.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.abs(p.getX(i)) ** 1.6 * .5);
    blade.computeVertexNormals();
    const l = [shaft, grip, blade.translate(0, -.01, 1.12).toNonIndexed()];
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.Float32BufferAttribute(l.flatMap((e) => [...e.attributes[k].array]), 3));
    return g;
}
