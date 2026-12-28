/** marcos — monumentos de 1901 em seus lugares reais, com nível de detalhe por distância. */
import * as THREE from 'three';
import { carregaPeca } from './pecas.js';
import { chao } from './relevo.js';
import { AERO } from './config.js';

// [x, z, giro em radianos]: o eixo do Champ de Mars corre de noroeste a sudeste, a 40,7° do paralelo
const EIXO = Math.atan2(840, 830);
const LUGAR = {
    trocadero: [-455, -430, Math.PI / 2 + EIXO], arco: [45, -1712, 1.13], roda: [395, 905, -EIXO], galeria: [905, 830, Math.PI / 2 - EIXO],
    hangar: [AERO.x, AERO.z, -Math.PI / 2 - 0.12], invalidos: [1325, 372, -0.02], coracao: [3553, -3155, Math.PI]
};

export async function criaMarcos({ scene, tier }) {
    const out = {};
    await Promise.all(Object.entries(LUGAR).map(async ([n, [x, z, giro]]) => {
        if (tier === 'low' && n === 'coracao') return;
        const { grupo, nos } = await carregaPeca(n, { mundo: true });
        let y = Infinity;
        for (const [a, b] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]) y = Math.min(y, chao(x + a, z + b));
        if (n === 'trocadero') y = chao(x - 20, z - 20);
        grupo.position.set(x, y - (n === 'hangar' ? 0 : 0.3), z);
        grupo.rotation.y = giro;
        scene.add(grupo);
        out[n] = { grupo, nos };
    }));
    const r = out.roda;
    if (r) {
        const cab = r.nos.cabine, N = 40;
        const im = new THREE.InstancedMesh(cab.geometry, cab.material, N);
        im.castShadow = true;
        im.frustumCulled = false;
        r.grupo.remove(cab);
        r.grupo.add(im);
        r.cabines = im;
    }
    const M = new THREE.Matrix4();
    return {
        ...out,
        update(t) {
            if (!r) return;
            const g = t * 0.0052; // uma volta em 20 minutos
            r.nos.aro.rotation.x = g;
            for (let k = 0; k < 40; k++) { const a = g + k * Math.PI / 20; r.cabines.setMatrixAt(k, M.makeTranslation(0, 52 - Math.sin(a) * 43.9 + 2.6, Math.cos(a) * 43.9)); }
            r.cabines.instanceMatrix.needsUpdate = true;
        }
    };
}
