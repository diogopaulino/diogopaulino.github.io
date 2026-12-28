/**
 * life — gente e bichos do cais (H01, H03, P03, P04): turmas de estivadores levando sacas de 60 kg
 * no ombro, da porta do armazém à pilha, ao vagão e ao porão; quem amarra o navio; fiscais,
 * fregueses e curiosos; varredor; carroças de mula; gaivotas.
 *
 * Turma: os homens de um percurso andam à mesma velocidade, então ninguém atravessa ninguém.
 *   ciclo = L_ida/v_carga + 1,5 s + L_volta/v_livre + 1,5 s   (N03: ~1,1 m/s com a saca, ~1,35 sem)
 * O tempo do clipe é distância / passo do clipe naquela pessoa: o pé não escorrega.
 */
import * as THREE from 'three';
import { seeded, smoothstep } from '../../shared/gfx/core.js';
import { LAYOUT } from './config.js';
import { shipTrack } from './smoke.js';
import { BONE } from './crowd.js';
import { patrol, route } from './walk.js';
import { createTalk, glance, idleOf } from './gaze.js';
import { createCarts } from './mules.js';
import { createGulls } from './gulls.js';
import { sackGeometry, sackMaterial, SACK } from './cargo.js';
import { Batch, bar, P } from './kit.js';
import { merge } from './shapes.js';

const Y = LAYOUT.quayY;
const LOAD = 1.1;
const FREE = 1.35;
const DWELL = 1.5;

/** [porta z, destino [x, z], altura em que a saca pousa]. As portas ficam em zArmazém ± 11,6 e ± 27,1. */
const GANGS = [
    { door: -101.1, to: [13.1, -97], h: 1.35 },   // vagão no desvio
    { door: -85.6, to: [10.7, -76.4], h: 0.8 },   // pilha do guindaste
    { door: 11.6, to: [10.6, 5.6], h: 1.2 },      // diante do Kasato
    { door: 159.6, to: [11, 150.6], h: 1.35 },    // vapor que carrega café
    { door: 62.4, to: [10.9, 58.6], h: 0.3 },
    { door: -136.4, to: [10.8, -137.2], h: 0.8 },
    { door: 101.1, to: [13.1, 111.5], h: 1.35 }
];

function broom(mats) {
    const bt = new Batch(mats);
    bt.add('wood', bar(P(0, 0.35, 0), P(0, -1.15, 0), 0.014, 6), 0xb99a68, 1);
    bt.add('rope', new THREE.ConeGeometry(0.13, 0.36, 9, 1).scale(1, 1, 0.45).translate(0, -1.3, 0), 0xa88a4a);
    return merge(bt.build(null).children.map((m) => m.geometry));
}

export function createLife(ctx) {
    const { scene, mats, quality, crowd, tier } = ctx;
    const low = tier === 'low';
    const rnd = seeded(5724);
    const steps = [];
    const tone = (lo, hi) => { const k = lo + rnd() * (hi - lo); return new THREE.Color(k * (0.94 + rnd() * 0.12), k, k * (0.88 + rnd() * 0.18)); };
    const dye = () => [tone(0.8, 1.2), tone(0.75, 1.2), tone(0.85, 1.15)];
    const DOCKERS = ['ba1', 'ba2', 'ba3', 'ba4', 'ba5', 'ba1', 'ba4'];

    // ---------- turmas ----------
    const sacks = [];
    const gangs = GANGS.slice(0, low ? 4 : GANGS.length);
    const per = Math.round(quality.workers * 0.72 / gangs.length);
    for (const g of gangs) {
        const [tx, tz] = g.to;
        const side = Math.sign(tz - g.door) || 1;
        // ida e volta em faixas separadas por 1,3 m
        const go = route([[27.5, Y, g.door - side * 0.5], [23.2, Y, g.door - side * 0.4], [17, Y, (g.door + tz) / 2 - side * 0.3], [tx, Y, tz]], { ease: 1.4 });
        const back = route([[tx, Y, tz], [tx + 1.6, Y, tz + side * 1.2], [17, Y, (g.door + tz) / 2 + side * 1.3], [23.2, Y, g.door + side * 0.9], [27.5, Y, g.door + side * 0.7]], { ease: 1.2 });
        const t1 = go.total / LOAD;
        const t2 = back.total / FREE;
        const cycle = t1 + t2 + 2 * DWELL;
        const n = Math.min(per, Math.floor(cycle / 2.4));
        for (let i = 0; i < n; i++) {
            const nape = rnd() < 0.3;
            const who = crowd.add(rnd.pick(DOCKERS), [nape ? 'nape' : 'carry', 'walk2', 'wait1'], { scale: 0.96 + rnd() * 0.08, tint: dye() });
            const clip = who.clip;
            const pace = [crowd.pace(who, clip), crowd.pace(who, 'walk2')];
            const off = ((i + (rnd() - 0.5) * 0.35) / n) * cycle;
            const sack = { who, nape, shown: 0, drop: 0, to: [tx - 1.1, Y + g.h, tz + (rnd() - 0.5) * 0.9], yaw: rnd() * 0.4 };
            sacks.push(sack);
            const out = {};
            steps.push((t) => {
                const k = (((t + off) % cycle) + cycle) % cycle;
                who.clipB = null;
                who.mix = 0;
                sack.shown = 0;
                sack.drop = 0;
                if (k < t1) {
                    go.at(k * LOAD, out);
                    who.clip = clip;
                    who.time = (k * LOAD) / pace[0];
                    sack.shown = 1;
                } else if (k < t1 + DWELL) {
                    const u = k - t1;
                    go.at(go.total, out);
                    out.yaw = Math.atan2(tx - 17, tz - (g.door + tz) / 2) + smoothstep(0.55, 1.45, u) * 2.6 * side;
                    who.clip = clip;
                    who.time = t1 * LOAD / pace[0];
                    who.clipB = 'wait1';
                    who.timeB = t + off;
                    who.mix = smoothstep(0.1, 0.6, u);
                    sack.shown = u < 0.62 ? 1 : 0;
                    sack.drop = smoothstep(0, 0.6, u);
                } else if (k < t1 + DWELL + t2) {
                    const d = (k - t1 - DWELL) * FREE;
                    back.at(d, out);
                    who.clip = 'walk2';
                    who.time = d / pace[1];
                } else {
                    // dentro do armazém, na penumbra: recebe outra saca
                    const u = k - t1 - t2 - DWELL;
                    back.at(back.total, out);
                    out.yaw += smoothstep(0.1, 1.1, u) * Math.PI * side;
                    who.clip = 'wait1';
                    who.time = t + off;
                    sack.shown = u > 0.9 ? 1 : 0;
                }
                who.x = out.x;
                who.y = Y;
                who.z = out.z;
                who.yaw = out.yaw;
            });
        }
    }
    const carried = new THREE.InstancedMesh(sackGeometry(low ? 5 : 8, low ? 4 : 6, { bend: 0.5, seed: 4 }), sackMaterial(), sacks.length);
    carried.frustumCulled = false;
    carried.castShadow = carried.receiveShadow = true;
    carried.name = 'sacas-no-ombro';
    scene.add(carried);

    // ---------- gente parada ----------
    const still = [];
    const put = (type, clip, x, z, yaw, o = {}) => {
        const who = crowd.add(type, [clip, ...(o.also || [])], { scale: 0.97 + rnd() * 0.06, tint: o.plain ? undefined : dye() });
        Object.assign(who, { x, y: o.y ?? Y, z, yaw });
        const q = { who, clip, ph: rnd() * 40 };
        still.push(q);
        return q;
    };
    const talks = [];
    const group = (list, x, z, r = 0.6) => {
        const a0 = rnd() * 6.28;
        const members = list.map((type, i) => {
            const a = a0 + (i / list.length) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
            const clip = idleOf(type, rnd);
            const say = rnd.pick(['talk1', 'talk2']);
            const who = crowd.add(type, [clip, say], { scale: 0.97 + rnd() * 0.06, tint: type === 'cu1' ? undefined : dye() });
            Object.assign(who, { x: x + Math.sin(a) * r, y: Y, z: z + Math.cos(a) * r, yaw: a + Math.PI + (rnd() - 0.5) * 0.5 });
            return { who, clip, say };
        });
        talks.push(createTalk(members, rnd() * 50));
    };
    // autoridades ao pé da prancha (D07: a visita de bordo vem antes do desembarque)
    put('cu1', 'behind', 4.0, -46.6, -0.9, { plain: true });
    put('cu1', 'clasp', 1.7, -46.9, -1.3, { plain: true });
    group(['ge1', 'ge2', 'cu1'], 6.6, -43.2, 0.62);
    group(['ge1', 'ge2'], 16.6, -3.4, 0.55);
    put('ge1', 'sombra', 14.4, 9.8, -1.4);
    group(['ba3', 'ba5', 'ba1'], 15.8, -33.4, 0.65);
    group(['ba2', 'ba4'], 18.4, -57.2, 0.55);
    put('ge2', 'behind', 17.4, -88.4, -2.0);
    put('ba5', 'lift', 14.2, -88.4, 1.2);
    put('ba4', 'lift', 19.6, 27.2, -1.8);
    put('ba1', 'coil', 2.7, -34.6, -1.9);
    put('ba3', 'coil', 5.6, 71.4, -1.2);
    put('ve1', 'lady', 19.2, -44.6, -1.5);
    put('la1', 'lady', 13.6, -13.9, -1.35);
    put('ge1', 'wait3', 13.2, -13.1, -1.6);
    put('bo1', 'point', 12.5, -14.3, -1.4);
    if (!low) {
        put('bo1', 'sombra', 3.4, -18.4, -1.5);
        put('bo1', 'wait3', 3.1, -16.9, -1.4);
        group(['ge1', 'ge2', 'la1'], 9.2, 20.4, 0.7);
        group(['ba1', 'ba4', 'ba2'], 14.8, 73.4, 0.65);
        put('ge2', 'behind', 6.2, 31, -1.5);
        put('ba5', 'wait1', 13.9, 118.4, -1.6);
        put('ba3', 'lift', 13.7, 121.6, -1.4);
        put('cu1', 'behind', 21.4, -120.2, -1.6, { plain: true });
    }
    const sweepers = [put('ba3', 'sweep', 15.6, -52.4, 2.4), ...(low ? [] : [put('ba5', 'sweep', 19.6, 6.2, -2.2)])];
    const broomGeo = broom(mats);
    const brooms = new THREE.InstancedMesh(broomGeo, mats.wood, sweepers.length);
    brooms.frustumCulled = false;
    brooms.castShadow = true;
    brooms.name = 'vassouras';
    scene.add(brooms);

    // quem pega os cabos do Kasato e os passa nos cabeços (D05)
    const line = [];
    for (const [x, z, type] of [[2.4, 76.9, 'ba4'], [3.9, 76.2, 'ba1'], [2.2, 58.8, 'ba5'], [2.1, -80.9, 'ba2'], [3.6, -80.2, 'ba3'], [2.2, -62.6, 'ba4']]) {
        line.push(put(type, 'wait1', x, z, -Math.PI / 2 - Math.sign(z) * 0.5, { also: ['haul'] }));
    }

    // ---------- passantes ----------
    const WALK = [['ge1', 'walk'], ['ge2', 'stroll'], ['ba3', 'walk3'], ['la1', 'ladywalk'], ['ba5', 'walk'], ['ge1', 'walk3'], ['ba4', 'walk2'], ['ve1', 'ladywalk'], ['bo1', 'walk2'], ['ge2', 'walk3']];
    const n = Math.round(quality.walkers * 0.4);
    for (let i = 0; i < n; i++) {
        const [type, clip] = WALK[i % WALK.length];
        const idle = idleOf(type, rnd);
        const who = crowd.add(type, [clip, idle], { scale: 0.96 + rnd() * 0.08, tint: dye() });
        // faixas livres entre os trilhos e as pilhas, longe do trilho da câmera (x 12–13)
        const x = [14.9, 15.5, 18.6, 19][i % 4] + (rnd() - 0.5) * 0.3;
        const z = -190 + ((i + rnd() * 0.6) / n) * 390;
        const span = 34 + rnd() * 50;
        const up = i % 2 ? 1 : -1;
        steps.push(patrol(crowd, who, [x, Y, z - up * span / 2], [x + (rnd() - 0.5) * 0.6, Y, z + up * span / 2], { clip, idle, rest: 3 + rnd() * 5, off: rnd() * 90 }));
    }

    // ---------- carroças e gaivotas ----------
    const loop = route([[17.2, Y, -176], [17.2, Y, 180], [21, Y, 185], [55, Y, 185], [59.5, Y, 179], [59.5, Y, -179], [55, Y, -185], [21, Y, -185]], { closed: true, ease: 3 });
    const V = 1.15;
    const carts = createCarts(ctx, quality.carts, (i, t, out) => {
        const s = t * V + ((i + 0.35) / quality.carts) * loop.total + i * 13;
        loop.at(s, out);
        out.s = s;
        return out;
    });
    const gulls = createGulls(ctx);

    const m = new THREE.Matrix4();
    const b = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const qb = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const s = new THREE.Vector3();
    const DOWN = new THREE.Vector3(0, -1, 0);
    /** Quem só espera acompanha o navio com o olhar; quem trabalha olha para o serviço. */
    const CALM = new Set(['wait1', 'wait2', 'wait3', 'lady', 'clasp', 'behind', 'sombra']);
    const track = {};
    const ship = { x: 0, y: 8, z: 0, spread: 26, p: 0.6 };
    const hand = (who, bone, out) => { crowd.bone(who, bone, b); return out.fromArray(who.type.joints[bone]).applyMatrix4(b); };
    return {
        update(t, dt, camera) {
            for (const f of steps) f(t);
            shipTrack(t, t, track);
            ship.x = track.x;
            ship.z = track.z;
            sacks.forEach((k, i) => {
                if (!k.shown) { carried.setMatrixAt(i, m.makeScale(0, 0, 0)); return; }
                crowd.pose(k.who);
                const J = k.who.type.joints;
                crowd.bone(k.who, BONE.Spine1, b);
                // ombro esquerdo (saca ao comprido) ou nuca (saca atravessada)
                const a = J[BONE.LeftArm];
                if (k.nape) v.set(0, a[1] + SACK.h * 0.62, a[2] - 0.1).applyMatrix4(b);
                else v.set(a[0] * 0.72, a[1] + SACK.h * 0.72, a[2] + 0.02).applyMatrix4(b);
                q.setFromEuler(e.set(0.16, k.who.yaw + (k.nape ? k.yaw - 0.2 : Math.PI / 2 + k.yaw - 0.2), k.nape ? 0.04 : 0.06, 'YXZ'));
                if (k.drop) {
                    v2.fromArray(k.to);
                    v.lerp(v2, k.drop);
                    v.y += Math.sin(k.drop * Math.PI) * 0.18;
                    q.slerp(qb.setFromEuler(e.set(0, k.yaw, 0)), k.drop);
                }
                carried.setMatrixAt(i, m.compose(v, q, s.setScalar(1)));
            });
            carried.instanceMatrix.needsUpdate = true;

            for (const p of still) {
                p.who.time = t + p.ph;
                if (CALM.has(p.clip)) glance(p.who, t, p.ph, ship, 0.45);
            }
            for (const f of talks) f(t);
            const pull = smoothstep(104.6, 105.4, t) * (1 - smoothstep(112, 113.5, t));
            for (const p of line) {
                p.who.clip = pull >= 1 ? 'haul' : 'wait1';
                p.who.clipB = pull > 0 && pull < 1 ? 'haul' : null;
                p.who.timeB = t + p.ph;
                p.who.mix = pull;
                p.who.look *= 1 - pull;
                p.who.nod *= 1 - pull;
            }
            sweepers.forEach((p, i) => {
                crowd.pose(p.who);
                hand(p.who, BONE.RightHand, v);
                hand(p.who, BONE.LeftHand, v2);
                if (v2.y > v.y) s.copy(v), v.copy(v2), v2.copy(s);
                q.setFromUnitVectors(DOWN, s.subVectors(v2, v).normalize());
                brooms.setMatrixAt(i, m.compose(v, q, s.setScalar(1)));
            });
            brooms.instanceMatrix.needsUpdate = true;

            carts.update(t, dt, camera);
            gulls.update(t);
        }
    };
}
