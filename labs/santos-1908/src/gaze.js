/**
 * gaze — para onde cada pessoa olha, como função pura do tempo.
 *
 * O olhar pula de alvo em alvo: segura de 2,2 a 6 s e troca em ~0,35 s, como em gente de verdade.
 * Cada trecho sorteia (por semente) ou o alvo pedido ou um desvio pequeno em volta dele.
 */
import { clamp, smoothstep } from '../../shared/gfx/core.js';

const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const TURN = 1.05; // pescoço e cabeça chegam a ~60°
/** Clipes em que a captura já vem com o queixo alto ou baixo. */
const CHIN = { lady: 0.2, ladywalk: 0.05, debruca: -0.28, sombra: 0.12, amurada: 0.06, nape: 0.1 };

function pick(who, i, seed, aim, wander, out) {
    const a = hash(i + seed * 3.3);
    const b = hash(i * 1.7 + seed * 5.1);
    let yaw = (a - 0.5) * wander * 2;
    let nod = (b - 0.5) * wander * 0.36;
    if (aim && hash(i * 2.3 + seed) < aim.p) {
        const dx = aim.x + (a - 0.5) * (aim.spread || 0) - who.x;
        const dz = aim.z + (b - 0.5) * (aim.spread || 0) - who.z;
        const y = Math.atan2(dx, dz) - who.yaw;
        const near = Math.atan2(Math.sin(y), Math.cos(y));
        // alvo às costas: a pessoa não torce o pescoço, fica com o desvio pequeno
        if (Math.abs(near) < 1.9) {
            yaw = near;
            nod = -Math.atan2(aim.y - who.y - 1.5, Math.hypot(dx, dz));
        }
    }
    out[0] = clamp(yaw, -TURN, TURN);
    out[1] = clamp(nod, -0.35, 0.45);
}

const A = [0, 0];
const B = [0, 0];
/** @param aim { x, y, z, spread, p } no mesmo referencial da pessoa; p = chance de o trecho mirar nele */
export function glance(who, t, seed, aim = null, wander = 0.34) {
    const hold = 2.2 + hash(seed) * 3.8;
    const u = (t + seed * 13.7) / hold;
    const i = Math.floor(u);
    pick(who, i - 1, seed, aim, wander, A);
    pick(who, i, seed, aim, wander, B);
    const k = smoothstep(0, 0.35 / hold, u - i);
    const chin = CHIN[who.clip] || 0;
    who.look = A[0] + (B[0] - A[0]) * k;
    who.nod = A[1] + (B[1] - A[1]) * k + chin;
}

/** Pose de espera que combina com a pessoa. */
const WOMEN = new Set(['la1', 've1', 'jf1', 'jf2', 'jg']);
const MEN = ['wait3', 'wait1', 'wait3', 'clasp', 'behind', 'wait2'];
export const idleOf = (type, rnd) => (WOMEN.has(type) ? 'lady' : rnd.pick(MEN));

/**
 * Roda de conversa: um fala e gesticula, os outros olham para quem fala; a vez passa a cada 4 a 7 s.
 * members = [{ who, clip, say }], todos no mesmo referencial, com `clip` e `say` já carregados.
 */
export function createTalk(members, seed) {
    const hold = 4 + hash(seed) * 3;
    const turn = (i) => {
        const pickAt = (j) => Math.floor(hash(j + seed * 7.7) * members.length);
        const a = pickAt(i);
        return a === pickAt(i - 1) ? (a + 1) % members.length : a;
    };
    const aim = { x: 0, y: 0, z: 0, p: 0.86 };
    return (t) => {
        const u = (t + seed * 11) / hold;
        const i = Math.floor(u);
        const now = turn(i);
        const last = turn(i - 1);
        const k = smoothstep(0, 0.6 / hold, u - i);
        members.forEach((m, j) => {
            const { who } = m;
            const target = (s) => members[s === j ? (j + 1 + (i % (members.length - 1 || 1))) % members.length : s].who;
            const A0 = target(last);
            const B0 = target(now);
            aim.x = A0.x + (B0.x - A0.x) * k;
            aim.y = who.y + 1.48;
            aim.z = A0.z + (B0.z - A0.z) * k;
            const w = (j === now ? k : 0) + (j === last && last !== now ? 1 - k : 0);
            who.clip = m.clip;
            who.time = t + seed * 5 + j * 3.1;
            who.clipB = w > 0 ? m.say : null;
            who.timeB = t + j * 1.7;
            who.mix = w;
            glance(who, t, seed + j * 1.31, aim, 0.3);
        });
    };
}
