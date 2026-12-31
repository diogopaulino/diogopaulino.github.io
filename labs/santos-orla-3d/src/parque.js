/**
 * Crianças no parquinho, cada uma na sua brincadeira. A posição sai só do relógio, então a cena
 * é a mesma para quem chega, sai e volta. São pequenos de 2 a 6 anos na maioria (0,88 a 1,16 m), alguns
 * de até 8; os responsáveis ficam na beirada, olhando, ou atrás do balanço, empurrando.
 *
 *   escorrega  laço de 10,5 s: sobe a escada (3 s), senta no alto (0,9 s), desce acelerando
 *              (1,3 s, x = ½·a·t² com atrito), levanta e volta correndo por trás (4,4 s), espera
 *   gangorra   dupla em contrafase: θ = 10°·suave(sen(ωt)), com empurrão de perna embaixo
 *   pega       três ou quatro correndo em volta de uma elipse, com quem persegue mudando
 *   balde      pequeno sentado, batendo a pá na areia
 */
import * as THREE from 'three';
import { SEESAW, SEESAWS, SLIDE, seesawGeometry } from './parquinho.js';
import { YARD_SPOTS } from './props.js';
import { groundY, warpZ, worldGroundY } from './config.js';
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';

const ID = 64000, SLOTS = 24, LOOP = 10.5;
const hash = (n) => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
const YARDS = YARD_SPOTS.map((g) => ({ x: g.x, z: warpZ(g.x, g.z), y: groundY(g.x, g.z) }));
const spin = new THREE.Vector3();
export const PLAY = ['escorrega', 'gangorra', 'pega'];

export function seesawAngle(yard, k, t) {
    const s = Math.sin(t * (1.5 + 0.35 * hash(yard * 5 + k)) + hash(yard * 9 + k) * 6);
    return SEESAW.tilt * clamp(s * 1.35, -1, 1);
}
/** A gangorra tem dupla? Sem ninguém ela descansa caída para um lado. */
const ridden = (yard, k) => hash(yard * 13 + k * 3) < 0.52;

/** Quem está em cada parquinho: [vaga, brincadeira, quem]. */
export function kidsOf(yard) {
    const out = [];
    const line = 1 + Math.floor(hash(yard + 1) * 3);
    for (let i = 0; i < line; i++) out.push([i, 'escorrega', 'crianca']);
    SEESAWS.forEach((_, k) => { if (ridden(yard, k)) out.push([4 + k * 2, 'gangorra', 'crianca'], [5 + k * 2, 'gangorra', 'crianca']); });
    if (hash(yard + 7) < 0.7) for (let i = 0; i < 3 + (hash(yard + 8) < 0.4 ? 1 : 0); i++) out.push([13 + i, 'pega', i === 3 ? 'pequeno' : 'crianca']);
    return out.map(([slot, mode]) => ({ who: ID + yard * SLOTS + slot, mode }));
}
const split = (who) => { const n = who - ID; return [Math.floor(n / SLOTS), n % SLOTS]; };

/** Põe a pessoa no lugar do instante e devolve o que a pose precisa. */
export function travel(p, t) {
    const [yard, slot] = split(p.who), g = YARDS[yard], act = p.act ||= {};
    if (p.mode === 'gangorra') {
        const k = (slot - 4) >> 1, e = slot % 2 ? 1 : -1, a = seesawAngle(yard, k, t), [sx, sz] = SEESAWS[k];
        // o corpo gira com o tronco; o pé do personagem fica no chão embaixo do assento
        act.up = SEESAW.h + Math.sin(a) * e * SEESAW.seat + Math.cos(a) * 0.14;
        act.a = a * e;
        p.x = g.x + sx;
        p.z = g.z + sz + Math.cos(a) * e * SEESAW.seat;
        p.ry = e > 0 ? Math.PI : 0;
        p.y = worldGroundY(p.x, p.z);
        return;
    }
    if (p.mode === 'pega') {
        const i = slot - 13, pace = 2.1 + 0.5 * hash(yard + 20), rx = 5.4, rz = 0.85;
        const along = t * pace / 4.1 + yard, a = along + i * 0.72 + 0.28 * Math.sin(t * 0.7 + i * 2);
        const at = (u) => spin.set(g.x + Math.cos(u) * rx, 0, g.z + 4.75 + Math.sin(u) * rz + 0.25 * Math.sin(u * 3 + i));
        at(a + 0.03);
        const nx = spin.x, nz = spin.z;
        at(a);
        p.x = spin.x;
        p.z = spin.z;
        p.ry = Math.atan2(nx - p.x, nz - p.z);
        p.y = worldGroundY(p.x, p.z);
        act.speed = pace;
        act.phase = t * 1.9 + i * 0.31;
        return;
    }
    const n = 1 + Math.floor(hash(yard + 1) * 3), u = (t + slot * LOOP / n) % LOOP;
    const S = SLIDE;
    act.stage = u < 3 ? 'sobe' : u < 3.9 ? 'senta' : u < 5.2 ? 'desce' : 'volta';
    p.z = g.z + S.z;
    p.ry = Math.PI / 2;
    if (act.stage === 'sobe') {
        const k = u / 3;
        p.x = g.x + lerp(S.foot, S.top - 0.12, k);
        act.up = lerp(0, S.h - 0.05, k);
        act.k = k * 6;
    } else if (act.stage === 'senta') {
        act.k = (u - 3) / 0.9;
        p.x = g.x + S.top + 0.02 + 0.16 * act.k;
        act.up = S.h;
    } else if (act.stage === 'desce') {
        const k = ((u - 3.9) / 1.3) ** 1.7;
        p.x = g.x + lerp(S.top + 0.18, S.end, k);
        act.up = lerp(S.h - 0.05, S.low, k);
        act.k = k;
    } else {
        // sai pela ponta e volta correndo por trás da escada
        const k = (u - 5.2) / (LOOP - 5.2), run = smoothstep(0.08, 0.94, k), a = run * Math.PI;
        const cx = g.x + (S.end + 0.45 + S.foot - 0.35) / 2, rx = (S.end + 0.8 - S.foot) / 2;
        p.x = cx + Math.cos(a) * rx;
        p.z = g.z + S.z - Math.sin(a) * 1.0;
        p.ry = k < 0.08 ? Math.PI / 2 : k > 0.95 ? Math.PI / 2 : Math.atan2(-Math.sin(a) * rx, -Math.cos(a));
        act.up = 0;
        act.speed = k < 0.08 || k > 0.94 ? 0 : 1.9 * Math.sin(k * Math.PI) + 0.4;
        act.phase = run * 6.4;
    }
    p.y = worldGroundY(p.x, p.z);
}

/** Troncos das gangorras: os dos parquinhos por perto, com ou sem dupla. */
export class Seesaws {
    constructor() {
        this.mesh = new THREE.InstancedMesh(seesawGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), 12);
        this.mesh.name = 'gangorras';
        this.mesh.frustumCulled = false;
        this.mesh.castShadow = this.mesh.receiveShadow = true;
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.m = new THREE.Matrix4();
        this.r = new THREE.Matrix4();
    }

    draw(x, t, day) {
        let n = 0;
        YARDS.forEach((g, yard) => {
            if (Math.abs(g.x - x) > 130) return;
            SEESAWS.forEach(([sx, sz], k) => {
                if (n >= 12) return;
                const a = day && ridden(yard, k) ? seesawAngle(yard, k, t) : SEESAW.tilt * (k % 2 ? 1 : -1);
                this.mesh.setMatrixAt(n++, this.m.makeTranslation(g.x + sx, g.y + SEESAW.h, g.z + sz).multiply(this.r.makeRotationX(-a)));
            });
        });
        this.mesh.count = n;
        this.mesh.visible = n > 0;
        this.mesh.instanceMatrix.needsUpdate = n > 0;
    }
}
export { YARDS };
