/**
 * passengers — os emigrantes no convés (H02, H04, D02).
 *
 * 781 pessoas no navio real; aqui uma amostra por tier, quase toda a bombordo, que é o lado do cais.
 *   1ª fila   mãos, antebraços ou uma mão no corrimão (GESTURES em crowd.js encostam a mão de verdade)
 *   2ª fila   de pé nos vãos da primeira, olhando por cima
 *   rodas     conversa de 2 ou 3 nos poços
 * Roupa europeia, luvas brancas e crianças raras (17 em 781) seguem o relato de Amândio Sobral, de 1908,
 * assim como as bandeirinhas de seda do Japão e do Brasil em haste de bambu.
 * Do apito (96 s) em diante parte deles acena.
 */
import * as THREE from 'three';
import { seeded, smoothstep } from '../../shared/gfx/core.js';
import { BONE, GESTURES, RAIL } from './crowd.js';
import { glance } from './gaze.js';
import { paintFlag } from './flag.js';

const PORT = Math.PI / 2;
/** Tecidos de 1908 sobre os mapas escuros dos ternos e saias (multiplicador linear, até 2). */
const SUITS = [[1.1, 1.1, 1.1], [1.8, 1.55, 1.2], [1.2, 1.35, 1.7], [2, 2, 1.95], [0.85, 0.85, 0.9], [1.75, 1.3, 0.9], [1.6, 1.65, 1.45], [2, 1.85, 1.5], [2, 2, 2]];
const BLOUSES = [[1, 1, 1], [1.06, 1, 0.86], [0.84, 0.92, 1.06], [0.96, 0.8, 0.76], [0.78, 0.8, 0.82], [0.9, 0.98, 0.84]];

/** Lugares no convés: [x da amurada, y, z, lado]. */
function places(ship) {
    const { hull: h, sideX, boatDeckY } = ship;
    const inner = (z) => h.halfBAt(z, h.topYAt(z)) - 0.09;
    const list = { rail: [], under: [], aft: [], fore: [], ends: [], off: [] };
    for (let z = -25.2; z < 5.4; z += 0.3) {
        list.rail.push([sideX - 0.06, boatDeckY, z, 1]);
        list.off.push([sideX - 0.06, boatDeckY, z, -1]);
        if (z < 4.6) list.under.push([inner(z), h.deckYAt(z), z, 1]);
    }
    for (let z = -45.6; z < -27; z += 0.3) {
        list.aft.push([inner(z), h.deckYAt(z), z, 1]);
        list.off.push([inner(z), h.deckYAt(z), z, -1]);
    }
    for (let z = 19; z < 42; z += 0.3) list.fore.push([inner(z), h.deckYAt(z), z, 1]);
    for (let z = 10.6; z < 14; z += 0.35) list.ends.push([sideX - 0.06, boatDeckY, z, 1]);
    return list;
}

/** Bandeirinha de seda em haste de bambu, uma malha instanciada por país. */
function handFlags(kind, max, time) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 200;
    const g = c.getContext('2d');
    paintFlag(kind, g);
    g.fillStyle = '#c9a765';
    g.fillRect(0, 180, 256, 20);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const cloth = new THREE.PlaneGeometry(0.3, 0.21, 6, 2).translate(0.155, 0.36, 0);
    const uv = cloth.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 0.1 + uv.getY(i) * 0.9);
    const stick = new THREE.CylinderGeometry(0.0045, 0.006, 0.56, 5, 1, true).translate(0, 0.2, 0).toNonIndexed();
    stick.attributes.uv.array.forEach((_, i, a) => { a[i] = i % 2 ? 0.05 : 0.5; });
    const flat = cloth.toNonIndexed();
    const geo = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) {
        const n = flat.attributes[k].itemSize;
        const joined = new Float32Array(flat.attributes[k].array.length + stick.attributes[k].array.length);
        joined.set(flat.attributes[k].array);
        joined.set(stick.attributes[k].array, flat.attributes[k].array.length);
        geo.setAttribute(k, new THREE.BufferAttribute(joined, n));
    }
    const mat = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.55 });
    mat.onBeforeCompile = (s) => {
        s.uniforms.uTime = time;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
            .replace('#include <begin_vertex>', `vec3 transformed = position;
                float reach = max(0.0, position.x - 0.01) / 0.3;
                float ph = instanceMatrix[3].z * 3.7;
                transformed.z += reach * 0.05 * sin(position.x * 26.0 - uTime * 11.0 + ph);
                transformed.y -= reach * reach * 0.045;`);
    };
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.name = `gente-bandeirinhas-${kind}`;
    return mesh;
}

export function createPassengers(ctx, ship) {
    const { quality, crowd, tier, scene } = ctx;
    const low = tier === 'low';
    const rnd = seeded(781);
    const frame = ship.group.matrixWorld;
    const people = [];
    const col = (c, j = 0.08) => { const k = 1 - j + rnd() * j * 2; return new THREE.Color(Math.min(2, c[0] * k), Math.min(2, c[1] * k), Math.min(2, c[2] * k)); };
    const dress = (type) => {
        if (type[1] === 'f' || type === 'jg') return [col(rnd.pick(BLOUSES)), col(rnd.pick(SUITS)), col([1, 1, 1], 0.15)];
        const s = rnd.pick(SUITS);
        return [col(s), col(rnd() < 0.7 ? s : rnd.pick(SUITS)), col(rnd.pick(SUITS))];
    };
    const put = (type, clip, x, y, z, yaw, { wave = null, scale = 0.985 + rnd() * 0.03, mate = null } = {}) => {
        const who = crowd.add(type, wave ? [clip, wave] : [clip], { scale, tint: dress(type) });
        Object.assign(who, { x, y, z, yaw: yaw + (GESTURES[clip]?.turn ?? 0) * (Math.sign(x) || 1), parent: frame });
        const q = { who, clip, base: who.yaw, front: yaw, wave, mate, seed: rnd() * 97, ph: rnd() * 40, rate: 0.88 + rnd() * 0.24, kind: rnd() < 0.55 ? 0 : 1 };
        people.push(q);
        return q;
    };
    const MEN = ['jm1', 'jm3', 'jm2', 'jm1', 'jm3', 'jm4', 'jm3'];
    const adult = () => (rnd() < 0.27 ? rnd.pick(['jf1', 'jf2']) : rnd.pick(MEN));
    const front = (type, open) => {
        const r = rnd();
        // na borda fechada só cabe o corpo de frente, e a saia pede mais espaço
        if (!open) return type[1] === 'f' ? (r < 0.75 ? 'lady' : 'sombra') : (type === 'jm1' || type === 'jm3') && r < 0.4 ? 'debruca' : r < 0.82 ? 'amurada' : r < 0.9 ? 'sombra' : 'wait3';
        if (type === 'jm1' || type === 'jm3') return r < 0.26 ? 'debruca' : r < 0.5 ? 'amurada' : r < 0.72 ? 'uma-mao' : r < 0.9 ? 'outra-mao' : 'sombra';
        return r < 0.38 ? 'amurada' : r < 0.64 ? 'uma-mao' : r < 0.86 ? 'outra-mao' : r < 0.94 ? 'sombra' : 'lady';
    };
    const behind = (type) => (type[1] === 'f' ? (rnd() < 0.75 ? 'lady' : 'sombra') : rnd.pick(['wait3', 'wait1', 'wait3', 'behind', 'clasp', 'sombra']));
    const greet = (p) => (rnd() < p ? (rnd() < 0.6 ? 'bandeira' : rnd() < 0.5 ? 'wave' : 'wave2') : null);

    const spots = places(ship);
    let kids = low ? 2 : 5;
    for (const [key, part, rows] of [['rail', 0.36, 2], ['aft', 0.2, 2], ['fore', 0.17, 2], ['under', 0.13, 1], ['ends', 0.03, 1], ['off', 0.05, 1]]) {
        const at = spots[key];
        const n = Math.round(quality.passengers * part);
        const first = rows === 1 ? n : Math.round(n * 0.62);
        const z0 = at[0][2];
        const len = at.length;
        // primeira fila em cachos de 2 a 5, com respiros: ninguém se alinha como soldado
        const slots = [];
        let c = 0;
        while (slots.length < first) {
            const bunch = Math.min(first - slots.length, 2 + Math.floor(rnd() * 4));
            for (let i = 0; i < bunch; i++) slots.push(c += 0.5 + rnd() * 0.14);
            c += 0.25 + rnd() * 0.75;
        }
        const fit = len / (c + 0.4);
        const taken = [];
        slots.forEach((u) => {
            const s = at[Math.min(len - 1, Math.max(0, Math.floor(u * fit)))];
            const side = s[3];
            const z = z0 + u * fit * (at[1][2] - z0);
            const child = key === 'rail' && kids > 0 && rnd() < 0.12;
            if (child) {
                kids--;
                put(rnd.pick(['jg', 'jb']), 'wait1', side * (s[0] - 0.24), s[1], s[2], side * PORT + (rnd() - 0.5) * 0.5, { wave: greet(0.6) });
                return;
            }
            const type = adult();
            const open = s[1] === ship.boatDeckY;
            const clip = side > 0 ? front(type, open) : (type[1] === 'f' ? 'lady' : rnd.pick(['amurada', 'wait3']));
            const own = GESTURES[clip] && clip !== 'sombra' ? RAIL.D : (open ? 0.36 : 0.48) + rnd() * 0.2;
            const loose = GESTURES[clip] && clip !== 'sombra' ? 0.05 : 0.5;
            put(type, clip, side * (s[0] - own), s[1], key === 'off' ? s[2] : z, side * PORT + (rnd() - 0.5) * loose, { wave: side > 0 ? greet(0.42) : null, scale: 1 });
            taken.push(z);
        });
        for (let i = first; i < n; i++) {
            // segunda fila: nos vãos entre dois da frente
            const j = Math.floor(((i - first + rnd() * 0.8) / (n - first)) * (taken.length - 1));
            const z = (taken[j] + taken[j + 1]) / 2 + (rnd() - 0.5) * 0.12;
            const s = at[Math.min(len - 1, Math.max(0, Math.round((z - z0) / 0.3)))];
            if (!s || !Number.isFinite(z)) continue;
            const type = adult();
            put(type, behind(type), s[0] - RAIL.D - 0.5 - rnd() * 0.3, s[1], z, PORT + (rnd() - 0.5) * 0.7, { wave: greet(0.3), scale: 0.98 + rnd() * 0.05 });
        }
    }
    // rodas de conversa nos poços, longe das escotilhas e da câmera do plano de 125 s
    const RINGS = [[-4.6, -37.4], [4.7, 24.2], [-4.9, 24.8], [3.6, 32.4], [-3.4, 40], [-4.4, -26.9], [4.9, -28.2]];
    for (const [x, z] of low ? RINGS.slice(0, 2) : RINGS) {
        const y = ship.hull.deckYAt(z);
        const a = rnd() * 6.28;
        const n = 2 + Math.floor(rnd() * 2);
        for (let i = 0; i < n; i++) {
            const b = a + (i * 6.283) / n;
            const type = adult();
            put(type, i === 0 ? rnd.pick(['talk1', 'talk2']) : behind(type), x + Math.sin(b) * 0.52, y, z + Math.cos(b) * 0.52, b + Math.PI + (rnd() - 0.5) * 0.3, { mate: { x, y: y + 1.45, z, spread: 0.3, p: 0.75 } });
        }
    }

    const time = { value: 0 };
    const bearers = people.filter((q) => q.wave === 'bandeira');
    const flags = ['japao', 'brasil'].map((kind, i) => handFlags(kind, Math.max(1, bearers.filter((q) => q.kind === i).length), time));
    flags.forEach((f) => scene.add(f));

    const m = new THREE.Matrix4();
    const b = new THREE.Matrix4();
    const hand = new THREE.Vector3();
    const elbow = new THREE.Vector3();
    const up = new THREE.Vector3();
    const fly = new THREE.Vector3();
    const nor = new THREE.Vector3();
    const shore = { x: 0, y: 0, z: 0, spread: 34, p: 0.72 };
    return {
        update(t) {
            time.value = t;
            const hail = smoothstep(96.5, 99, t) * (1 - smoothstep(158, 162, t));
            // antes de encostar, olham a costa que vem pela proa; depois, o movimento do cais
            const near = smoothstep(84, 100, t);
            for (const q of people) {
                const { who } = q;
                who.clip = q.clip;
                who.time = t * q.rate + q.ph;
                who.clipB = null;
                who.mix = 0;
                if (q.mate) glance(who, t, q.seed, q.mate, 0.3);
                else {
                    shore.x = who.x + Math.sign(who.x) * 26;
                    shore.y = who.y - 1.5 * near;
                    shore.z = who.z + (1 - near) * 30;
                    glance(who, t, q.seed, shore, 0.4);
                }
                if (!q.wave) continue;
                const k = hail * smoothstep(-0.1, 0.12, Math.sin(t * 0.4 + q.seed));
                if (k > 0) { who.clipB = q.wave; who.timeB = t * q.rate + q.ph; who.mix = k; }
                who.yaw = q.base + (q.front - q.base) * k;
            }
            const n = [0, 0];
            if (hail > 0) for (const q of bearers) {
                const { who } = q;
                if (who.mix < 0.6) continue;
                crowd.pose(who);
                crowd.bone(who, BONE.RightHand, b);
                hand.fromArray(who.type.joints[BONE.RightHand]).applyMatrix4(b);
                crowd.bone(who, BONE.RightForeArm, b);
                elbow.fromArray(who.type.joints[BONE.RightForeArm]).applyMatrix4(b);
                up.subVectors(hand, elbow).normalize();
                hand.addScaledVector(up, 0.075);
                up.y += 0.5;
                up.normalize();
                // o pano corre com a brisa, para a popa e para terra
                fly.set(0.55, 0, -0.85).addScaledVector(up, -fly.dot(up)).normalize();
                nor.crossVectors(fly, up).normalize();
                fly.crossVectors(up, nor);
                m.makeBasis(fly, up, nor).scale(nor.setScalar(smoothstep(0.6, 0.95, who.mix))).setPosition(hand);
                flags[q.kind].setMatrixAt(n[q.kind]++, m);
            }
            flags.forEach((f, i) => { f.count = n[i]; f.visible = n[i] > 0; f.instanceMatrix.needsUpdate = true; });
        }
    };
}
