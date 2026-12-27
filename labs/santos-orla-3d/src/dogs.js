/**
 * Cães da orla: beagle e pastor-alemão da Microsoft Rocketbox Avatar Library (MIT) e oito raças
 * esculpidas sobre eles (racas.py: caramelo, labrador, salsicha, pug, husky…), convertidos
 * por assets/gente/conversor/cao.py para o mesmo formato GNT1 da gente (avatars.js), com o
 * esqueleto reduzido a 17 ossos — quadril, peito, pescoço, cabeça, cauda e 4 pernas × 3
 * segmentos. Dezessete é de propósito: o cão ocupa uma linha da textura de ossos da multidão
 * (crowd.js) e sai no mesmo desenho instanciado, com três níveis de detalhe.
 *
 * Marcha procedural (não há animação gravada). Com H = altura do quadril e v = velocidade:
 *   Froude         Fr = v / √(g·H)
 *   passada        S = H · (1,2 + 0,9·Fr)          → cadência f = v / S
 *   andadura       trote (pares diagonais, apoio 50 %) se v > 2,2·H; senão passo (4 tempos:
 *                  traseira E, dianteira E, traseira D, dianteira D; apoio 62 %)
 *   amplitude      A = asen(min(0,62; apoio·S / 2H))
 *   perna no apoio θ vai de −A (à frente) a +A (atrás), linear: a pata fica parada no chão
 *   perna no ar    θ volta de +A a −A em cosseno e dobra: cotovelo/joelho e punho/jarrete
 *                  fecham com sen(π·s)
 * Sentado: o tronco empina 0,62 rad sobre o quadril, que desce d·sen(0,62) (d = distância
 * quadril–ombro) para as patas da frente continuarem no chão; as de trás dobram sob o corpo.
 */
import * as THREE from 'three';

const G = 9.81;
// [braço/coxa, antebraço/perna, mão/pé, fase no passo, fase no trote, é dianteira]
const LEGS = [
    ['coxaE', 'pernaE', 'peE', 0, 0, false],
    ['bracoE', 'antebracoE', 'maoE', 0.25, 0.5, true],
    ['coxaD', 'pernaD', 'peD', 0.5, 0.5, false],
    ['bracoD', 'antebracoD', 'maoD', 0.75, 0, true]
];

/** Esqueleto do cão a partir de `meta.ossos` ([nome, pai, x, y, z] em repouso). */
export function dogRig(meta) {
    const joints = meta.ossos.map(([name, parent, x, y, z], i) => {
        const bone = new THREE.Object3D();
        bone.name = name;
        const p = parent < 0 ? [0, 0, 0, 0, 0] : meta.ossos[parent];
        bone.position.set(x - p[2], y - p[3], z - p[4]);
        return { bone, parent, rest: meta.ossos[i], world: new THREE.Matrix4() };
    });
    const bones = Object.fromEntries(joints.map((j) => [j.bone.name, j.bone]));
    const at = (name) => meta.ossos.find((o) => o[0] === name);
    const hip = at('coxaE')[3];
    return {
        joints, bones, hip,
        rootY: at('quadril')[3],
        reach: at('bracoE')[4] - at('quadril')[4],
        neck: meta.ossos.findIndex((o) => o[0] === 'pescoco'),
        legs: LEGS.map(([a, b, c, walk, trot, front]) => ({ a: bones[a], b: bones[b], c: bones[c], walk, trot, front }))
    };
}

/** Comprimento da passada (m) de um cão de quadril a `hip` metros (já com a escala) a `speed` m/s. */
export function dogStride(hip, speed) {
    return hip * (1.2 + 0.9 * speed / Math.sqrt(G * hip));
}

/**
 * Põe o esqueleto na pose do instante.
 * @param {number} phase ciclos de passada acumulados (∫ v/S dt)
 * @param {number} speed m/s divididos pela escala do cão (o esqueleto está no tamanho original)
 * @param {number} t tempo, para cauda e cabeça
 * @param {number} sit 0 = de pé, 1 = sentado
 */
export function poseDog(rig, phase, speed, t, sit = 0) {
    const b = rig.bones;
    const H = rig.hip;
    const trot = speed > 2.2 * H;
    const duty = trot ? 0.5 : 0.62;
    const k = Math.min(1, Math.max(0, (speed - 0.05) / 0.35)) * (1 - sit);
    const A = Math.asin(Math.min(0.62, (duty * dogStride(H, speed)) / (2 * H)));
    const swing = Math.sin(phase * Math.PI * 2);
    const lift = 0.62 * sit;
    b.quadril.position.y = rig.rootY - 0.35 * H * (1 - Math.cos(A)) * k + 0.006 * Math.sin(phase * Math.PI * 4) * k - rig.reach * Math.sin(lift);
    b.quadril.rotation.set(-lift, 0.05 * swing * k, 0);
    b.peito.rotation.set(0, -0.07 * swing * k, 0);
    b.pescoco.rotation.set(0.04 * Math.sin(phase * Math.PI * 4) * k + 0.36 * sit, 0, 0);
    b.cabeca.rotation.set(0.24 * sit + 0.05 * Math.sin(t * 0.9), 0.28 * Math.sin(t * 0.6) * (1 - 0.6 * k), 0);
    b.cauda.rotation.set(-0.1 + 0.7 * sit, 0, 0.42 * Math.sin(t * (6.5 + 3 * k)));
    for (const leg of rig.legs) {
        const u = phase + (trot ? leg.trot : leg.walk);
        const f = u - Math.floor(u);
        let angle;
        let fold = 0;
        if (f < duty) angle = -A + (2 * A * f) / duty;
        else {
            const s = (f - duty) / (1 - duty);
            angle = A * Math.cos(Math.PI * s);
            fold = Math.sin(Math.PI * s);
        }
        if (leg.front) {
            // as dianteiras ficam a prumo quando o tronco empina
            leg.a.rotation.x = angle * 0.85 * k + lift;
            leg.b.rotation.x = -fold * 0.55 * k;
            leg.c.rotation.x = fold * 1.0 * k;
        } else {
            leg.a.rotation.x = angle * k - 1.05 * sit;
            leg.b.rotation.x = fold * 0.7 * k + 1.75 * sit;
            leg.c.rotation.x = -fold * 0.75 * k - 0.08 * sit;
        }
    }
}
