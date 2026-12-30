import * as THREE from 'three';
import { smoothstep } from '../../shared/gfx/core.js';

/** Fecha as pálpebras da malha MakeHuman de Aulo. As coordenadas são as da cabeça em repouso. */
export function preparaPalpebras(geometria, inversa = null) {
    const p = geometria.attributes.aRepouso;
    const pontos = new Float32Array(p.count * 3);
    const local = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
        const x = Math.abs(p.getX(i));
        const y = p.getY(i);
        const z = p.getZ(i);
        const meio = 1.7486 + (x - 0.0308) * 0.040;
        const d = y - meio;
        if (Math.abs(d) > 0.021 || z < 0.139 || x < 0.011 || x > 0.052) continue;
        const largura = 1 - smoothstep(0.003, 0.019, Math.abs(x - 0.0308));
        const altura = d > 0 ? 1 - smoothstep(0.006, 0.019, d) : 1 - smoothstep(0.004, 0.014, -d);
        const pele = largura * altura * smoothstep(0.139, 0.148, z);
        // A superior percorre a maior parte da abertura. Ambas seguem a curvatura da córnea.
        local.set(0, pele * (d > 0 ? -0.0064 : 0.00235), pele * 0.0015);
        if (inversa) local.applyMatrix3(inversa);
        local.toArray(pontos, i * 3);
    }
    geometria.morphTargetsRelative = true;
    geometria.morphAttributes.position = [new THREE.BufferAttribute(pontos, 3)];
}

/** Pequenas rotações dos globos em torno dos centros medidos na malha em repouso. */
export function preparaOlhos(geometria, inversa) {
    const p = geometria.attributes.aRepouso;
    const lateral = new Float32Array(p.count * 3);
    const vertical = new Float32Array(p.count * 3);
    const local = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) - Math.sign(p.getX(i)) * 0.0308;
        const y = p.getY(i) - 1.7518;
        const z = p.getZ(i) - 0.139;
        // Aproximação de primeira ordem de uma rotação de até 0,14 rad.
        local.set(0.14 * z, 0, -0.14 * x).applyMatrix3(inversa).toArray(lateral, i * 3);
        local.set(0, -0.14 * z, 0.14 * y).applyMatrix3(inversa).toArray(vertical, i * 3);
    }
    geometria.morphTargetsRelative = true;
    geometria.morphAttributes.position = [new THREE.BufferAttribute(lateral, 3), new THREE.BufferAttribute(vertical, 3)];
}

/** Fechamento rápido e retorno mais lento, com intervalos independentes por personagem. */
export function criaPiscada(malhas, fase = 0) {
    let t = 0;
    let n = 0;
    let proxima = 1.3 + fase * 0.19;
    return dt => {
        t += dt;
        const d = t - proxima;
        if (d < 0) return;
        const peso = smoothstep(0, 0.061, d) * (1 - smoothstep(0.073, 0.172, d));
        for (const m of malhas) m.morphTargetInfluences[0] = peso;
        if (d >= 0.172) {
            n++;
            const intervalo = n % 9 === 4 ? 0.28 : 3.9 + 1.5 * Math.sin(n * 2.39 + fase * 1.13);
            proxima = t + intervalo;
        }
    };
}
