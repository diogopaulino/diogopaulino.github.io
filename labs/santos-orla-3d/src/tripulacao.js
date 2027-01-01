/**
 * Quem vai dentro dos carros. Os mesmos avatares da calçada, sentados, são fotografados uma
 * vez de 16 ângulos numa textura; o shader da frota (cars.js) corta o raio do vidro com um
 * plano em pé no banco e lê ali a vista do ângulo certo. Custa uma leitura por banco, sem
 * malha nem esqueleto por carro.
 *
 *   coluna = atan(x, z) do olho em relação ao banco · 16 / 2π      (0 = de frente)
 *   linha  = 0 visitante · 1 agente ao volante · 2 agente · 3–7 motoristas · 8–12 passageiros
 *
 * Cada célula cobre 1 × 1 m, com o centro 6 cm acima do ponto de referência do banco. A cor
 * fica pré-multiplicada pela cobertura, para os níveis menores não escurecerem a borda.
 */
import * as THREE from 'three';
import { poseHuman } from '../../shared/gfx/human.js';
import { createAvatarHuman, BONES } from './avatars.js';
import { crewSheet } from './cars.js';
import { fardado } from './farda.js';

export const VIEWS = 16, CAST = 5, ROWS = 3 + CAST * 2;

const DRIVERS = ['h4', 'm2', 'h2', 'm3', 'h3', 'm7', 'h1', 'm1'];
const RIDERS = ['m3', 'h1', 'm7', 'h2', 'm2', 'h4', 'm1', 'h3'];
const at = (name) => BONES.find((b) => b[0] === name);

/**
 * Braço até o volante no plano sagital: dois segmentos e a lei dos cossenos.
 * Mãos a ±18 cm, 13 cm acima e 40 cm à frente da referência do banco (o aro em cars.js).
 */
function grip(h, shoulderY) {
    const b = h.bones, s = h.object.scale.y;
    const L1 = (at('armL')[3] - at('foreL')[3]) * s, L2 = (at('foreL')[3] - at('handL')[3] + 0.06) * s;
    const dz = 0.4, dy = 0.13 - shoulderY;
    const d = Math.min(L1 + L2 - 0.01, Math.hypot(dz, dy));
    const aim = Math.atan2(dz, -dy);
    const lift = aim - Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d));
    const fold = Math.PI - Math.acos((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2));
    for (const [side, k] of [['L', 1], ['R', -1]]) {
        b[`arm${side}`].rotation.set(-lift, 0, k * 0.1);
        b[`fore${side}`].rotation.set(-fold, 0, -k * 0.2);
        b[`hand${side}`].rotation.set(0.55, 0, k * 0.2);
    }
}

/** Senta a pessoa com o topo da cabeça 47 cm acima da referência do banco. */
function sit(h, driving, i) {
    const b = h.bones;
    poseHuman(h, 'sit', 0);
    b.neck.rotation.y = b.head.rotation.y = driving ? 0 : [0.18, -0.1, 0.05, -0.2, 0.12][i % 5];
    b.hips.rotation.x = -0.16;
    h.object.position.set(0, 0, 0);
    h.object.updateMatrixWorld(true);
    const head = new THREE.Vector3().setFromMatrixPosition(b.head.matrixWorld);
    h.object.position.set(-head.x, 0.24 - head.y, 0.02 - head.z);
    h.object.updateMatrixWorld(true);
    if (driving) grip(h, new THREE.Vector3().setFromMatrixPosition(b.armL.matrixWorld).y);
    else for (const [side, k] of [['L', 1], ['R', -1]]) {
        b[`arm${side}`].rotation.set(-0.42, 0, k * 0.12);
        b[`fore${side}`].rotation.set(-0.95, 0, -k * 0.35);
    }
    h.object.updateMatrixWorld(true);
}

const frame = () => new Promise((done) => requestAnimationFrame(done));

/**
 * Fotografa a tripulação, uma pessoa por quadro, para não travar a entrada.
 * @param {Map<string, object>} cast avatares já carregados (life.js)
 */
export async function photographCrew(renderer, cast, hero, cell) {
    const known = (list) => { const l = list.filter((id) => cast.has(id)); return Array.from({ length: CAST }, (_, i) => l[i % l.length]); };
    if (!hero?.lods || !['h1', 'm1'].every((id) => cast.has(id))) return false;
    const civil = (id) => () => createAvatarHuman(cast.get(id), { material: plain(cast.get(id)) });
    const plain = (avatar) => new THREE.MeshLambertMaterial({ map: avatar.map, alphaTest: avatar.meta.alfa ? 0.42 : 0 });
    const rows = [
        [() => createAvatarHuman(hero, { material: plain(hero) }), true],
        [() => fardado(cast.get('h1')), true], [() => fardado(cast.get('m1')), false],
        ...known(DRIVERS).map((id) => [civil(id), true]), ...known(RIDERS).map((id) => [civil(id), false])
    ];
    const target = new THREE.WebGLRenderTarget(VIEWS * cell, ROWS * cell, {
        minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false
    });
    target.scissorTest = true;
    const scene = new THREE.Scene();
    // Luz de cabine: céu pelo para-brisa e um pouco de volta do painel.
    scene.add(new THREE.HemisphereLight(0xf2f6ff, 0x6b6660, 2.1));
    const key = new THREE.DirectionalLight(0xfff4e4, 1.35);
    key.position.set(0.3, 0.8, 1);
    scene.add(key);
    const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 6);
    const clear = new THREE.Color();
    for (let row = 0; row < rows.length; row++) {
        await frame();
        const [make, driving] = rows[row];
        const h = make();
        sit(h, driving, row);
        scene.add(h.object);
        renderer.getClearColor(clear);
        const alpha = renderer.getClearAlpha();
        const before = renderer.getRenderTarget();
        renderer.setClearColor(0x000000, 0);
        for (let i = 0; i < VIEWS; i++) {
            const a = i / VIEWS * Math.PI * 2;
            camera.position.set(Math.sin(a) * 3, 0.06 + 0.3, Math.cos(a) * 3);
            camera.lookAt(0, 0.06, 0);
            target.viewport.set(i * cell, row * cell, cell, cell);
            target.scissor.copy(target.viewport);
            target.texture.generateMipmaps = row === rows.length - 1 && i === VIEWS - 1;
            renderer.setRenderTarget(target);
            renderer.clear();
            renderer.render(scene, camera);
        }
        renderer.setRenderTarget(before);
        renderer.setClearColor(clear, alpha);
        scene.remove(h.object);
        h.object.material.dispose();
        h.object.skeleton.dispose();
    }
    crewSheet.map.value = target.texture;
    crewSheet.cell.value = cell;
    return true;
}
