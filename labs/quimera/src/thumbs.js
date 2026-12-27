/**
 * Quimera — gera as miniaturas do painel (assets/pecas-*.webp). A página não carrega este módulo.
 * Mudou uma peça? Abra /labs/quimera/?debug=1 e rode no console:
 *   (await import('/labs/quimera/src/thumbs.js')).save()
 * Depois mova os quatro arquivos para assets/ e suba o ?v= de `sheet` em main.js.
 *
 * Cada arquivo é uma linha de 14 quadros de 192 px com fundo transparente, na ordem de KITS:
 *   kit        personagem completo, da cintura para cima
 *   head       rosto e chapéu
 *   body       do pescoço ao joelho
 *   accessory  só o objeto, enquadrado pela própria caixa
 */
import * as THREE from 'three';
import { KITS } from './config.js?v=5';
import { THEMES, bakeRoom } from './studio.js?v=83';

const CELL = 192;
const SCALE = 2;    // desenha no dobro e reduz: contorno liso
const YAW = 0.42;

export async function renderSheets(lab = window.__lab) {
    const { character, studio, stage } = lab;
    stage.stop();
    const { scene, turntable } = studio;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(CELL * SCALE, CELL * SCALE, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    scene.environment = bakeRoom(renderer, THEMES.dark.room);
    scene.environmentIntensity = 1.1;
    // camada 1: só as luzes e as malhas da peça entram na foto
    const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
    camera.layers.set(1);
    scene.traverse((o) => { if (o.isLight) o.layers.enable(1); });

    const shoot = async (mode, id) => {
        character.setMix(mode === 'kit' ? { head: id, body: id, accessory: id }
            : { head: 'ninja', body: 'scientist', accessory: 'pirate', [mode]: id }, { instant: true });
        character.gesture = null;
        character.nextGesture = Infinity;
        await new Promise((r) => { setTimeout(r, 400); });
        const back = mode === 'accessory' && character.fig.view === 'back';
        turntable.rotation.y = back ? Math.PI - YAW : mode === 'accessory' ? (id === 'samurai' ? -1.3 : -0.1) : -YAW;
        for (let i = 0; i < 12; i++) {
            character.lookAt(new THREE.Vector3(0, 1.6, 5));
            character.update(0.05, 1 + i * 0.05);
        }
        scene.updateMatrixWorld(true);
        const box = new THREE.Box3();
        character.root.traverse((o) => {
            if (!o.isMesh) return;
            const slot = character.slotOf({ object: o, point: new THREE.Vector3() });
            const show = mode === 'kit' || (mode === 'accessory' ? slot === 'accessory' : slot !== 'accessory');
            o.layers[show ? 'enable' : 'disable'](1);
            if (show && mode === 'accessory' && o.visible) box.expandByObject(o, true);
        });
        const { height: H, eyeHeight: eye } = character;
        const center = new THREE.Vector3();
        let span;
        let roll = 0;
        if (mode === 'accessory') {
            const size = box.getSize(new THREE.Vector3());
            box.getCenter(center);
            span = Math.max(size.x, size.y) * 1.12 + size.z * 0.1;
            // cajado, varinha e espada: na diagonal ocupam o quadro inteiro
            if (id !== 'pirate' && size.x < size.y * 0.35) {
                roll = Math.PI / 4;
                span *= 0.78;
            }
        } else {
            const [lo, hi] = mode === 'head' ? [eye - 0.24, eye + 0.36] : mode === 'body' ? [H * 0.22, eye - 0.1] : [H * 0.38, H + 0.18];
            center.y = lab.plinth + (lo + hi) / 2;
            span = hi - lo;
        }
        const dist = span / 2 / Math.tan((camera.fov * Math.PI) / 360);
        camera.position.set(center.x, center.y + dist * 0.06, center.z + dist);
        camera.lookAt(center);
        camera.rotateZ(roll);
        renderer.render(scene, camera);
        return renderer.domElement;
    };

    const sheets = {};
    for (const mode of ['kit', 'head', 'body', 'accessory']) {
        const strip = document.createElement('canvas');
        strip.width = CELL * KITS.length;
        strip.height = CELL;
        const g = strip.getContext('2d');
        g.imageSmoothingQuality = 'high';
        for (const [i, { id }] of KITS.entries()) g.drawImage(await shoot(mode, id), i * CELL, 0, CELL, CELL);
        sheets[mode] = strip;
    }
    renderer.dispose();
    return sheets;
}

export async function save() {
    for (const [mode, strip] of Object.entries(await renderSheets())) {
        const a = document.createElement('a');
        a.href = strip.toDataURL('image/webp', 0.82);
        a.download = `pecas-${mode}.webp`;
        a.click();
    }
}
