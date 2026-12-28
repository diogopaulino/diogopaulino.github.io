/** mundo — junta palco, céu, relevo, cidade, árvores, água e marcos. */
import * as THREE from 'three';
import { createStage } from '../../shared/gfx/stage.js';
import { CENA, SOL } from './config.js';
import { carregaRelevo, carregaUso, criaRelevo, sombraBalao } from './relevo.js';
import { carregaParis, criaCidade } from './cidade.js';
import { criaArvores } from './arvores.js';
import { criaAgua, criaObras } from './agua.js';
import { criaTorre } from './torre.js';
import { criaMarcos } from './marcos.js';
import { criaNuvens } from './ceu.js';

export async function criaMundo({ canvas, tier: pedido, passo }) {
    const stage = createStage({
        canvas, tier: pedido, preset: 'dia-claro', time: SOL.hora, fov: 50, near: 0.4, far: 16000,
        sky: { north: new THREE.Vector3(0, 0, -1), east: new THREE.Vector3(1, 0, 0), declination: SOL.declinacao, turbidity: 4.2, rayleigh: 1.6, mie: 0.006, mieG: 0.82, cloudCover: 0, ground: 0x5b5844 },
        post: { fogDensity: 0.00022, fogFalloff: 0.006, fogBase: 25, haze: 0.00011, fogSunGlow: 0.35, rays: 0.22, bloom: 0.06, saturation: 1.02, contrast: 1.08, vignette: 0.24, ao: 0.75, aoRadius: 1.6, gain: new THREE.Color(1.03, 1, 0.95), lift: new THREE.Color(0.006, 0.004, 0.006) }
    });
    if (!stage) return null;
    const { scene, camera } = stage;
    const ctx = { stage, scene, camera, renderer: stage.renderer, tier: stage.tier, cena: CENA[stage.tier] };
    stage.sky.setClouds(0);

    // o céu do kit escurece com o sol baixo; aqui a exposição e a luz do céu são as de uma tarde clara
    const luz = () => { stage.pipeline.params.exposure = 1.42; scene.environmentIntensity = 1.35; };
    luz();
    stage.onTier(luz);
    stage.shadowRadius = ctx.cena.sombra;
    passo(0.05, 'Desenhando o relevo de Paris');
    const paris = await carregaParis();
    await Promise.all([carregaRelevo(paris), carregaUso()]);
    const relevo = await criaRelevo(ctx);
    passo(0.25, 'Levantando 59 mil prédios');
    const cidade = await criaCidade(ctx, paris);
    passo(0.45, 'Plantando o Bois de Boulogne');
    const arvores = await criaArvores(ctx, paris);
    passo(0.55, 'Enchendo o Sena');
    const agua = criaAgua(ctx, paris);
    criaObras(ctx, paris);
    const torre = criaTorre(ctx);
    passo(0.65, 'Montando a Torre, barra a barra');
    const marcos = await criaMarcos(ctx);
    const nuvens = criaNuvens({ sky: stage.sky, scene, tier: ctx.tier });
    await nuvens.pronto;
    sombraBalao.uSolDir.value.copy(stage.sky.sunDir);
    nuvens.update(0);
    { // luz ambiente e reflexos com as nuvens dentro: o céu puro deixaria tudo azul
        const s = new THREE.Scene();
        s.add(stage.sky.dome, nuvens.mesh);
        const g = new THREE.PMREMGenerator(stage.renderer);
        scene.environment = g.fromScene(s, 0, 0.1, 1000).texture;
        g.dispose();
        scene.add(stage.sky.dome, nuvens.mesh);
    }
    return {
        ...ctx, paris, cidade, torre, marcos,
        /** Prepara a vizinhança da câmera antes de mostrar a cena. */
        prepara(cam) { for (let i = 0; i < 400 && cidade.update(cam, 8) > 8; i++); relevo.update(cam); arvores.update(cam, 0); },
        update(cam, t) {
            relevo.update(cam); cidade.update(cam, 1); arvores.update(cam, t); agua.update(t); torre.update(t, cam); marcos.update(t); nuvens.update(t);
        }
    };
}
