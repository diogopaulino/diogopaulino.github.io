/**
 * Movimento capturado de pessoas (biblioteca Rocketbox, MIT) sobre o esqueleto de 17 ossos.
 * O arquivo sai de assets/gente/conversor/movimento.py:
 *
 *   'MOV1' · uint32 tamanho do JSON · JSON { "m:walk1": { q, em, dur, ciclo } } · int16
 *   por quadro: quadril (mm: x, y, z) + 17 quatérnios (x, y, z, w × 32767)
 *
 * Entre dois quadros a pose é a interpolação linear normalizada dos quatérnios (os quadros são
 * próximos: o erro para a esférica fica abaixo de 0,1°).
 *
 * Andar e correr formam uma régua de velocidades naturais v_i = ciclo_i / dur_i. Para uma
 * velocidade v (já dividida pela escala da pessoa) misturam-se os dois vizinhos:
 *   k = (v − v_i)/(v_{i+1} − v_i)      ciclo = mix(ciclo_i, ciclo_{i+1}, k)
 *   fase ← fase + distância / (ciclo · escala)
 * Todas as andaduras começam com a perna esquerda mais à frente, então a mistura fica em
 * sincronia e o pé de apoio acompanha o chão. Abaixo da mais lenta entra a pose parada.
 */
import * as THREE from 'three';
import { BONES } from './avatars.js';

const NAMES = BONES.map(([name]) => name);
const FRAME = 3 + NAMES.length * 4;
const LADDER = ['walk7', 'walk2', 'walk1', 'jog', 'run', 'sprint'];
const clips = new Map();
let pending = null;

export function loadMotion(url = new URL('../assets/gente/movimento.bin', import.meta.url).href) {
    pending ||= fetch(url).then((r) => {
        if (!r.ok) throw new Error(`Movimento: ${url} respondeu ${r.status}`);
        return r.arrayBuffer();
    }).then((buffer) => {
        const size = new DataView(buffer).getUint32(4, true);
        const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size)));
        const data = new Int16Array(buffer, 8 + size);
        for (const [name, c] of Object.entries(meta)) {
            clips.set(name, { ...c, speed: c.ciclo / c.dur, data: data.subarray(c.em, c.em + c.q * FRAME) });
        }
    }).catch((error) => {
        pending = null;
        console.warn('Movimento capturado indisponível.', error);
    });
    return pending;
}

export const motionReady = () => clips.size > 0;
export const clipOf = (sex, name) => clips.get(`${sex}:${name}`);

const q = new THREE.Quaternion();
/**
 * Escreve a pose do clipe no instante `u` (em laços; só a parte fracionária conta).
 * Com `weight` < 1 mistura com a pose que já está nos ossos.
 */
export function play(h, clip, u, weight = 1) {
    const f = (u - Math.floor(u)) * clip.q;
    const i = Math.min(clip.q - 1, Math.floor(f));
    const k = f - i;
    const { data } = clip;
    const a = i * FRAME;
    const b = ((i + 1) % clip.q) * FRAME;
    const hips = h.bones.hips.position;
    const at = (n) => (data[a + n] + (data[b + n] - data[a + n]) * k) / 1000;
    hips.x += (at(0) - hips.x) * weight;
    hips.y += (at(1) - hips.y) * weight;
    hips.z += (at(2) - hips.z) * weight;
    for (let n = 0; n < NAMES.length; n++) {
        const p = a + 3 + n * 4;
        const r = b + 3 + n * 4;
        const dot = data[p] * data[r] + data[p + 1] * data[r + 1] + data[p + 2] * data[r + 2] + data[p + 3] * data[r + 3];
        const s = dot < 0 ? -k : k;
        q.set(data[p] * (1 - k) + data[r] * s, data[p + 1] * (1 - k) + data[r + 1] * s,
            data[p + 2] * (1 - k) + data[r + 2] * s, data[p + 3] * (1 - k) + data[r + 3] * s).normalize();
        const bone = h.bones[NAMES[n]];
        if (weight >= 1) bone.quaternion.copy(q);
        else bone.quaternion.slerp(q, weight);
    }
}

/** Metros por laço na velocidade `v` (m/s ÷ escala) da régua de andaduras. */
export function strideLength(sex, v) {
    const low = clipOf(sex, LADDER[0]);
    if (v <= low.speed) return low.ciclo * (0.55 + 0.45 * v / low.speed);
    for (let i = 1; i < LADDER.length; i++) {
        const a = clipOf(sex, LADDER[i - 1]);
        const b = clipOf(sex, LADDER[i]);
        if (v <= b.speed) return a.ciclo + (b.ciclo - a.ciclo) * (v - a.speed) / (b.speed - a.speed);
    }
    const top = clipOf(sex, LADDER.at(-1));
    return top.ciclo * Math.min(1.12, v / top.speed);
}

/** Pose de quem anda ou corre a `v` na fase `u`; `rest` = { clip, u } é a pose parada de base. */
export function locomotion(h, sex, u, v, rest) {
    const low = clipOf(sex, LADDER[0]);
    if (v < low.speed) {
        play(h, rest.clip, rest.u);
        play(h, low, u, Math.min(1, v / low.speed) ** 0.7);
        return;
    }
    let i = 1;
    while (i < LADDER.length - 1 && v > clipOf(sex, LADDER[i]).speed) i++;
    const a = clipOf(sex, LADDER[i - 1]);
    const b = clipOf(sex, LADDER[i]);
    const k = Math.min(1, (v - a.speed) / (b.speed - a.speed));
    play(h, a, u);
    if (k > 0.01) play(h, b, u, k * k * (3 - 2 * k));
}
