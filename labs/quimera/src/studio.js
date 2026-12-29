/**
 * Quimera — estúdio fotográfico: fundo infinito liso, luz de três pontos e sombra suave.
 *
 * O ambiente (reflexos e luz difusa) é um quarto escuro com softboxes, montado em código e
 * assado num PMREM: nenhum download e o reflexo certo para metal, couro e vidro.
 * O sol do palco fica desligado; a luz é fixa no mundo:
 *   principal      spot grande à esquerda e acima, com sombra
 *   preenchimento  spot frio e fraco, à direita
 *   contraluz      dois spots por trás, que recortam ombros e cabelo
 *   fundo          spot que abre um degradê na parede
 */
import * as THREE from 'three';
import { createStage } from '../../shared/gfx/stage.js';

const THEMES = {
    dark: { wall: 0x3a3b3f, room: 0x4a4b50, env: 0.95, exposure: 1.05, main: 70, fill: 34, rim: 85, back: 95, bloom: 0.035, vignette: 0.34 },
    light: { wall: 0xd6d6d4, room: 0x9a9a98, env: 0.95, exposure: 0.95, main: 52, fill: 24, rim: 40, back: 50, bloom: 0.025, vignette: 0.14 }
};

/** Softboxes num quarto fosco. Emissão linear, > 1 nos painéis. */
function bakeRoom(renderer, wall) {
    const room = new THREE.Scene();
    const box = new THREE.BoxGeometry();
    const panel = (color, gain, p, s) => {
        const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain), side: THREE.DoubleSide }));
        m.position.set(...p);
        m.scale.set(...s);
        room.add(m);
    };
    panel(wall, 1, [0, 0, 0], [12, 8, 12]);
    panel(0xfff1e0, 9, [-3.4, 3.2, 3], [3.4, 0.1, 3.4]);
    panel(0xdde8ff, 5, [5.2, 0.6, 1.6], [0.1, 4.6, 1.5]);
    panel(0xffffff, 7, [-4.8, 0.8, -3.2], [0.9, 4.8, 0.1]);
    panel(0xffffff, 5, [4.2, 1, -4.4], [0.8, 4.4, 0.1]);
    panel(0xffffff, 1.3, [0, 1.2, 5.8], [6.5, 3.6, 0.1]);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const { texture } = pmrem.fromScene(room, 0.025);
    pmrem.dispose();
    room.traverse((o) => o.material?.dispose());
    box.dispose();
    return texture;
}

export function createStudio({ canvas, theme = 'dark', tier = 'auto' }) {
    // nitidez acima de tudo: a cena é leve, então a resolução nunca cai abaixo da tela (até 2×);
    // aparelho lento perde primeiro oclusão e brilho
    const stage = createStage({
        canvas, tier, shadows: false, fov: 24, near: 0.1, far: 60, pixelRatio: 2, minPixelRatio: Math.min(window.devicePixelRatio || 1, 2), msaa: 4, smooth: true,
        sky: { scene: null, generateEnvironment: false },
        post: { fogDensity: 0, haze: 0, rays: 0, grain: 0.012, ao: 0.6, aoRadius: 0.35, saturation: 1.02, contrast: 1.04 }
    });
    if (!stage) return null;
    const { scene, renderer } = stage;
    stage.sun.visible = false;
    stage.fill.visible = false;

    // fundo infinito: piso que sobe em curva até a parede, sem quina
    const profile = [new THREE.Vector2(0.001, 0), new THREE.Vector2(5, 0)];
    for (let i = 1; i <= 14; i++) {
        const a = (i / 14) * (Math.PI / 2);
        profile.push(new THREE.Vector2(5 + Math.sin(a) * 4, 4 - Math.cos(a) * 4));
    }
    profile.push(new THREE.Vector2(9, 14), new THREE.Vector2(0.001, 14));
    const wall = new THREE.MeshStandardMaterial({ roughness: 0.94, side: THREE.DoubleSide, envMapIntensity: 0.8 });
    const cove = new THREE.Mesh(new THREE.LatheGeometry(profile, 72), wall);
    cove.receiveShadow = true;
    scene.add(cove);

    const spot = (color, pos, aim, angle, penumbra = 1) => {
        const l = new THREE.SpotLight(color, 1, 0, angle, penumbra, 2);
        l.position.set(...pos);
        l.target.position.set(...aim);
        scene.add(l, l.target);
        return l;
    };
    const main = spot(0xfff0de, [-2.7, 4.1, 4.1], [0, 1.0, 0], 0.5, 1);
    const fill = spot(0xd6e2ff, [4.2, 1.9, 3.4], [0, 1.1, 0], 0.5);
    const rimL = spot(0xffffff, [-2.9, 3.1, -3.3], [0, 1.3, 0], 0.42);
    const rimR = spot(0xffe9d2, [3.1, 2.7, -3.1], [0, 1.2, 0], 0.42);
    const back = spot(0xffffff, [0, 5.2, -2.6], [0, 1.9, -9], 0.95);

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    main.castShadow = true;
    main.shadow.mapSize.setScalar(stage.tier === 'low' ? 1024 : 2048);
    main.shadow.camera.near = 3;
    main.shadow.camera.far = 11;
    main.shadow.bias = -0.0002;
    main.shadow.normalBias = 0.012;
    main.shadow.radius = 5;

    // sombra de contato sob os pés
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(0,0,0,0.6)');
    grd.addColorStop(0.5, 'rgba(0,0,0,0.22)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.003;
    scene.add(contact);

    const rooms = {};
    let current = null;
    function applyPost() {
        const T = THEMES[current];
        Object.assign(stage.pipeline.params, { exposure: T.exposure, bloom: T.bloom, vignette: T.vignette, fogDensity: 0, haze: 0, rays: 0 });
    }
    function setTheme(name) {
        const id = THEMES[name] ? name : 'dark';
        if (id === current) return;
        current = id;
        const T = THEMES[id];
        wall.color.set(T.wall);
        renderer.setClearColor(T.wall, 1);
        main.intensity = T.main;
        fill.intensity = T.fill;
        rimL.intensity = T.rim;
        rimR.intensity = T.rim * 0.8;
        back.intensity = T.back;
        scene.environment = rooms[id] ??= bakeRoom(renderer, T.room);
        scene.environmentIntensity = T.env;
        applyPost();
    }
    // o PMREM mora na GPU: contexto perdido leva a textura junto
    canvas.addEventListener('webglcontextrestored', () => {
        for (const id of Object.keys(rooms)) delete rooms[id];
        const name = current;
        current = null;
        setTheme(name);
    });
    stage.onTier(applyPost);
    setTheme(theme);

    return { stage, scene, setTheme };
}
