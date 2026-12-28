/**
 * Quimera — estúdio: ciclorama, plataforma giratória, luz de três pontos, poeira e faíscas.
 *
 * Palco: `createStage` (gfx/stage.js) sem céu nem HDRI. O ambiente (reflexos e luz difusa) é um
 * estúdio fotográfico montado em código — painéis de luz num quarto escuro, assados num
 * PMREM (`bakeRoom`): nenhum download e o reflexo certo para metal, verniz e vidro.
 * O fundo é um ciclorama modelado (piso que sobe em curva até a parede) com cortina de veludo.
 * O sol do palco fica desligado: a luz é de estúdio, fixa no mundo:
 *   principal  spot quente, 45° à esquerda e acima, com sombra
 *   preenchimento  spot frio e fraco, à direita, na altura do peito
 *   contraluz  dois spots por trás (recorte de ombros e cabelo), na cor do tema
 *   fundo      spot rasante que abre um halo na parede atrás do personagem
 * Tema claro/escuro do site troca a cor do ciclorama, o quarto de luz e os spots.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStage } from '../../shared/gfx/stage.js';
import { pbrSet, tiledTexture } from '../../shared/gfx/assets.js';
import { revolve, loop, mesh, xf } from './sculpt.js';

export const PLINTH_TOP = 0.2;

export const THEMES = {
    dark: {
        room: [0x81788a, 0xffe2c0, 0x9fb4ff], env: 0.62, exposure: 1.0, cyc: 0x3a3144, floor: 0x1d1726, key: 0xffe8cc, keyI: 44, fill: 0xc9d7ff, fillI: 18,
        rim: 0xffa25e, rimI: 84, kick: 0xb58cff, kickI: 32, wash: 0xa87ac0, washI: 140, bloom: 0.05, vignette: 0.4, dust: 0xffd9a6, sky: 0x8a78b8, ground: 0x4a3a5a, ambI: 0.55, halo: 0x7a5a9a, haloI: 0.24, gloss: 0x1c1626
    },
    light: {
        room: [0x8d867c, 0xfff6ea, 0xe6eeff], env: 0.8, exposure: 0.95, cyc: 0xe9e2d6, floor: 0xd9d0c2, key: 0xfff3e2, keyI: 38, fill: 0xdfe8ff, fillI: 14,
        rim: 0xffffff, rimI: 45, kick: 0xffe0c0, kickI: 24, wash: 0xfff6e8, washI: 30, bloom: 0.04, vignette: 0.2, dust: 0xffffff, sky: 0xffffff, ground: 0xd8cfc0, ambI: 0.5, halo: 0xffffff, haloI: 0.12, gloss: 0xd9d0c2
    }
};

/**
 * Quarto de luz: caixa fosca com painel grande no alto à esquerda (principal), faixa vertical à
 * direita (preenchimento frio), faixa atrás (recorte) e rebatedor amplo e fraco de frente, sem o
 * qual armadura e robô refletem só parede escura. Emissão em luz linear, > 1 nos painéis.
 */
export function bakeRoom(renderer, [wall, warm, cool]) {
    const room = new THREE.Scene();
    const box = new THREE.BoxGeometry();
    const panel = (color, gain, p, s) => {
        const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain), side: THREE.DoubleSide }));
        m.position.set(...p);
        m.scale.set(...s);
        room.add(m);
    };
    panel(wall, 1, [0, 0, 0], [12, 8, 12]);
    panel(warm, 9, [-3.6, 3.2, 3], [3.4, 0.1, 3.4]);
    panel(cool, 5, [5.2, 0.6, 1.6], [0.1, 4.6, 1.5]);
    panel(warm, 6, [-4.6, 0.8, -3.6], [1.1, 4.6, 0.1]);
    panel(warm, 1.5, [-0.6, 1.4, 5.8], [6.5, 3.6, 0.1]);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromScene(room, 0.03);
    pmrem.dispose();
    room.traverse((o) => o.material?.dispose());
    box.dispose();
    return target.texture;
}

export function createStudio({ canvas, theme = 'dark', tier = 'auto', loadingManager = null }) {
    const stage = createStage({
        canvas, tier, shadows: false, fov: 30, near: 0.1, far: 60, loadingManager, pixelRatio: 2,
        sky: { scene: null, generateEnvironment: false },
        post: { fogDensity: 0, haze: 0, rays: 0, grain: 0.01, ao: 0.75, aoRadius: 0.55, saturation: 1.05, contrast: 1.04 }
    });
    if (!stage) return null;
    const { scene, renderer } = stage;
    const low = stage.tier === 'low';
    stage.sun.visible = false;
    stage.fill.visible = false;

    // ---- ciclorama: piso (r 7 m) → curva de 2,5 m → parede → teto fechado ----
    const plaster = pbrSet('plastered_wall_04');
    const cycMat = new THREE.MeshStandardMaterial({ color: THEMES[theme].cyc, roughness: 0.95, metalness: 0, side: THREE.BackSide, normalMap: tiledTexture(plaster.normalMap, 0.6) });
    cycMat.normalScale.set(0.35, 0.35);
    const cyc = mesh(revolve([
        [0, 0], [7, 0], [8.2, 0.18], [9.1, 0.9], [9.5, 2.5], [9.5, 7], [8.5, 9.5], [5, 11], [0, 11.2]
    ], { segs: 72, sub: 6 }), cycMat);
    cyc.castShadow = false;
    scene.add(cyc);

    // ---- plataforma: base de pedra fixa + tampo de madeira que gira ----
    const slate = pbrSet('slate_floor_02');
    const stone = new THREE.MeshStandardMaterial({ color: 0xbdb6b0, roughness: 0.85, map: tiledTexture(slate.map, 1.2), normalMap: tiledTexture(slate.normalMap, 1.2), roughnessMap: tiledTexture(slate.roughnessMap, 1.2) });
    const base = mesh(revolve([
        [0, 0], [1.2, 0], [1.22, 0.012], [1.21, 0.05], [1.14, 0.062], [1.1, 0.07, 1], [1.1, 0.1], [1.08, 0.112], [0, 0.112]
    ], { segs: 96, sub: 4 }), stone);
    const K = 0.76;   // raio final do tampo ≈ 78 cm: o personagem domina o quadro
    base.scale.set(K, 1, K);
    scene.add(base);
    const oak = pbrSet('oak_wood_planks');
    const wood = new THREE.MeshPhysicalMaterial({
        color: 0xa88560, roughness: 0.6, clearcoat: 0.35, clearcoatRoughness: 0.25, map: tiledTexture(oak.map, 0.9), normalMap: tiledTexture(oak.normalMap, 0.9),
        roughnessMap: tiledTexture(oak.roughnessMap, 0.9)
    });
    const turntable = new THREE.Group();
    scene.add(turntable);
    const topG = revolve([
        [0, 0.112], [1.0, 0.112], [1.02, 0.12], [1.03, 0.15], [1.02, 0.185], [1.0, 0.198], [0.96, PLINTH_TOP], [0, PLINTH_TOP]
    ], { segs: 96, sub: 4 });
    // UV planar em metros para as tábuas correrem retas no tampo
    const tp = topG.attributes.position;
    const tuv = topG.attributes.uv;
    for (let i = 0; i < tp.count; i++) tuv.setXY(i, tp.getX(i), tp.getZ(i) + tp.getY(i));
    const deck = new THREE.Group();
    deck.scale.set(K, 1, K);
    turntable.add(deck);
    deck.add(mesh(topG, wood));
    const brass = new THREE.MeshStandardMaterial({ color: 0xd4a850, metalness: 1, roughness: 0.3 });
    deck.add(mesh(xf(loop((a) => [Math.sin(a) * 0.82, 0, Math.cos(a) * 0.82], 0.007, 96, { sx: 0.5, sz: 2 }), { p: [0, PLINTH_TOP, 0] }), brass));
    deck.add(mesh(xf(loop((a) => [Math.sin(a) * 1.032, 0, Math.cos(a) * 1.032], 0.006, 96), { p: [0, 0.15, 0] }), brass));
    const led = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffb45a, emissiveIntensity: 2.2 });
    const ledRing = mesh(xf(loop((a) => [Math.sin(a) * 1.105, 0, Math.cos(a) * 1.105], 0.005, 96), { p: [0, 0.086, 0] }), led, { shadow: false });
    ledRing.scale.set(K, 1, K);
    scene.add(ledRing);

    // sombra de contato: disco com degradê radial sob os pés
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g2 = cv.getContext('2d');
    const grd = g2.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(0,0,0,0.62)');
    grd.addColorStop(0.45, 'rgba(0,0,0,0.3)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g2.fillStyle = grd;
    g2.fillRect(0, 0, 128, 128);
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.85), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = PLINTH_TOP + 0.003;
    turntable.add(contact);

    // degradê radial (canvas) usado no halo de fundo e no esmaecimento do piso polido
    const radial = (stops) => {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
        for (const [k, v] of stops) gr.addColorStop(k, `rgba(255,255,255,${v})`);
        g.fillStyle = gr;
        g.fillRect(0, 0, 256, 256);
        return new THREE.CanvasTexture(c);
    };
    // halo: disco aditivo sempre atrás do personagem em relação à câmera (ver update) —
    // separa a silhueta do ciclorama sem depender do ângulo de órbita
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({
        map: radial([[0, 1], [0.35, 0.5], [0.7, 0.12], [1, 0]]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
    }));
    scene.add(halo);
    // piso polido em volta da plataforma: reflete o quarto de luz e os spots e some em degradê até o piso fosco
    const glossMat = new THREE.MeshPhysicalMaterial({
        color: 0x2a2036, roughness: 0.3, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.3,
        alphaMap: radial([[0, 1], [0.45, 0.85], [0.8, 0.3], [1, 0]]), transparent: true, depthWrite: false
    });
    const gloss = new THREE.Mesh(new THREE.CircleGeometry(4.2, 64), glossMat);
    gloss.rotation.x = -Math.PI / 2;
    gloss.position.y = 0.004;
    gloss.receiveShadow = true;
    scene.add(gloss);

    // Astrolábio de latão e opalas, modelado no Blender (tests/blender/astrolabio.py).
    // A alidade avança um setor por combinação. O eixo segue a órbita da câmera,
    // mantendo o ornamento no fundo, atrás da plataforma, mesmo no close.
    const dial = new THREE.Group();
    scene.add(dial);
    let arm, opal;
    let targetAngle = 0;
    let angle = 0;
    let lastMix = '';
    const tint = new THREE.Color(0xffbe7d);
    let dialIn = 0;
    /** Enfeite de fundo: baixado depois que o personagem já está na tela, entra crescendo. */
    const loadDial = () => new GLTFLoader()
        .loadAsync(new URL('../assets/astrolabio.glb', import.meta.url).href)
        .then(({ scene: model }) => {
            arm = model.getObjectByName('Alidade');
            const metals = new Set();
            model.traverse(node => {
                if (!node.material) return;
                if (node.material.name === 'Opala') opal = node.material;
                else metals.add(node.material);
            });
            // bronze apagado: moldura do personagem, não concorrente dele
            for (const mat of metals) {
                mat.color.multiplyScalar(0.14);
                mat.emissive.multiplyScalar(0.08);
            }
            if (opal) opal.color.multiplyScalar(0.2);
            dial.add(model);
        })
        .catch(() => { dial.visible = false; });

    // Cortinas de veludo sob a luz difusa. As dobras largas e o fio vertical
    // são gravados uma vez, incluindo a queda de luz nas laterais do palco.
    const velvet = document.createElement('canvas');
    velvet.width = 1024;
    velvet.height = 256;
    const gc = velvet.getContext('2d');
    for (let i = 0; i < velvet.width; i++) {
        const u = i / velvet.width;
        const edge = Math.pow(Math.abs(u * 2 - 1), 0.65);
        const phase = 195 * u + Math.sin(u * 54) * 2 + Math.sin(u * 15);
        const fold = 0.48 + Math.sin(phase) * 0.27 + Math.sin(2 * phase - 1) * 0.15;
        const shade = 255 * (1 - edge * (0.38 + fold * 0.58) - Math.random() * 0.048);
        const grad = gc.createLinearGradient(0, 0, 0, 256);
        const color = 'rgb(' + shade + ',' + shade + ',' + shade + ')';
        grad.addColorStop(0, color);
        grad.addColorStop(0.87, color);
        grad.addColorStop(1, 'transparent');
        gc.fillStyle = grad;
        gc.fillRect(i, 0, 1, 256);
    }
    const drape = new THREE.Mesh(new THREE.PlaneGeometry(17, 8),
        new THREE.MeshBasicMaterial({
            map: new THREE.CanvasTexture(velvet), transparent: true, depthWrite: false, fog: false
        }));
    scene.add(drape);
    drape.renderOrder = -2;

    // ---- luzes ----
    const spot = (x, y, z, tx, ty, tz, angle, pen) => {
        const l = new THREE.SpotLight(0xffffff, 1, 30, angle, pen, 2);
        l.position.set(x, y, z);
        l.target.position.set(tx, ty, tz);
        scene.add(l, l.target);
        return l;
    };
    const key = spot(-2.9, 4.3, 3.7, 0, 1.15, 0, 0.36, 0.75);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(low ? 1024 : 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 12;
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.012;
    key.shadow.radius = 3;
    const fill = spot(2.2, 1.45, 3.5, 0, 1.62, 0, 0.58, 0.85);
    const rim = spot(1.9, 3.6, -3.7, 0, 1.3, 0, 0.42, 0.8);
    const kick = spot(-2.6, 2.3, -3.0, 0, 1.2, 0, 0.45, 0.9);
    const wash = spot(0, 0.5, -3.2, 0, 3.4, -9.5, 0.75, 1);
    // luz de ambiente do estúdio: levanta o piso e a parede do ciclorama fora dos spots
    const amb = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
    scene.add(amb);

    // ---- poeira na luz principal: só brilha dentro do cone do spot ----
    const N = low ? 90 : 260;
    const dGeo = new THREE.BufferGeometry();
    const dp = new Float32Array(N * 3);
    const ds = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
        dp[i * 3] = (Math.random() - 0.5) * 4.4;
        dp[i * 3 + 1] = 0.3 + Math.random() * 3.2;
        dp[i * 3 + 2] = (Math.random() - 0.5) * 4.4;
        ds[i * 2] = Math.random() * 6.283;
        ds[i * 2 + 1] = 0.5 + Math.random();
    }
    dGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    dGeo.setAttribute('aSeed', new THREE.BufferAttribute(ds, 2));
    dGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 8);
    const dustU = {
        uTime: { value: 0 }, uKey: { value: key.position.clone() }, uDir: { value: new THREE.Vector3().subVectors(key.target.position, key.position).normalize() },
        uCos: { value: Math.cos(0.2) }, uColor: { value: new THREE.Color(THEMES[theme].dust) }, uScale: { value: 1 }
    };
    const dust = new THREE.Points(dGeo, new THREE.ShaderMaterial({
        uniforms: dustU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
            attribute vec2 aSeed; uniform float uTime; uniform vec3 uKey; uniform vec3 uDir; uniform float uCos; uniform float uScale; varying float vA;
            void main() {
                // deriva lenta: seno em cada eixo com fase própria (≈ 6 cm/s)
                vec3 p = position + vec3(sin(uTime * 0.11 + aSeed.x), sin(uTime * 0.07 + aSeed.x * 1.7) * 0.6, cos(uTime * 0.09 + aSeed.x * 2.3)) * 0.35;
                float c = dot(normalize(p - uKey), uDir);
                vA = smoothstep(uCos - 0.01, uCos + 0.035, c) * (0.45 + 0.55 * sin(uTime * aSeed.y + aSeed.x * 9.0));
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                gl_Position = projectionMatrix * mv;
                gl_PointSize = uScale * aSeed.y * 9.0 / -mv.z;
            }`,
        fragmentShader: /* glsl */ `
            uniform vec3 uColor; varying float vA;
            void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uColor * 1.6, smoothstep(0.5, 0.05, d) * vA * 0.5); }`
    }));
    scene.add(dust);

    // ---- faíscas da troca de peça (poço fixo de 140, atualizado em CPU só enquanto vivas) ----
    const SN = 140;
    const sp = new Float32Array(SN * 3);
    const sl = new Float32Array(SN);
    const sv = new Float32Array(SN * 3);
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sGeo.setAttribute('aLife', new THREE.BufferAttribute(sl, 1));
    sGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 6);
    const sparkU = { uColor: { value: new THREE.Color(1.0, 0.72, 0.36) }, uScale: { value: 1 } };
    const sparks = new THREE.Points(sGeo, new THREE.ShaderMaterial({
        uniforms: sparkU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
            attribute float aLife; uniform float uScale; varying float vL;
            void main() { vL = aLife; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uScale * (6.0 + 22.0 * aLife) / -mv.z; }`,
        fragmentShader: /* glsl */ `
            uniform vec3 uColor; varying float vL;
            void main() { if (vL <= 0.0) discard; float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uColor * 4.0, smoothstep(0.5, 0.0, d) * vL); }`
    }));
    sparks.frustumCulled = false;
    scene.add(sparks);
    let sparkNext = 0;
    let sparkLive = 0;
    /** Solta `count` faíscas num anel de raio r à altura y (m, mundo). */
    function burst(x, y, z, r = 0.3, count = 10) {
        for (let i = 0; i < count; i++) {
            const k = sparkNext;
            sparkNext = (sparkNext + 1) % SN;
            const a = Math.random() * 6.283;
            sp[k * 3] = x + Math.cos(a) * r;
            sp[k * 3 + 1] = y + (Math.random() - 0.5) * 0.05;
            sp[k * 3 + 2] = z + Math.sin(a) * r;
            sv[k * 3] = Math.cos(a) * (0.2 + Math.random() * 0.5);
            sv[k * 3 + 1] = 0.3 + Math.random() * 0.8;
            sv[k * 3 + 2] = Math.sin(a) * (0.2 + Math.random() * 0.5);
            sl[k] = 1;
        }
        sparkLive = 1.2;
    }

    const rooms = {};
    // o PMREM mora na GPU: contexto perdido leva a textura junto
    canvas.addEventListener('webglcontextrestored', () => {
        for (const k of Object.keys(rooms)) delete rooms[k];
        const name = current;
        current = null;
        setTheme(name);
    });
    let current = null;
    function setTheme(name) {
        const T = THEMES[name] || THEMES.dark;
        if (current === name) return;
        current = name;
        cycMat.color.set(T.cyc);
        drape.material.color.set(name === 'light' ? 0xe7cfaa : 0x2b1d38);
        drape.material.opacity = name === 'light' ? 0.6 : 0.92;
        renderer.setClearColor(T.cyc, 1);
        key.color.set(T.key);
        key.intensity = T.keyI;
        fill.color.set(T.fill);
        fill.intensity = T.fillI;
        rim.color.set(T.rim);
        rim.intensity = T.rimI;
        kick.color.set(T.kick);
        kick.intensity = T.kickI;
        wash.color.set(T.wash);
        wash.intensity = T.washI;
        amb.color.set(T.sky);
        amb.groundColor.set(T.ground);
        amb.intensity = T.ambI;
        halo.material.color.set(T.halo).multiplyScalar(T.haloI);
        glossMat.color.set(T.gloss);
        dustU.uColor.value.set(T.dust);
        dust.material.blending = name === 'light' ? THREE.NormalBlending : THREE.AdditiveBlending;
        led.emissiveIntensity = name === 'light' ? 1.2 : 2.2;
        scene.environment = rooms[name] ??= bakeRoom(renderer, T.room);
        scene.environmentIntensity = T.env;
        applyPost();
    }
    function applyPost() {
        const T = THEMES[current];
        const p = stage.pipeline.params;
        p.exposure = T.exposure;
        p.bloom = T.bloom;
        p.vignette = T.vignette;
        p.fogDensity = 0;
        p.haze = 0;
        p.rays = 0;
    }
    stage.onTier(applyPost);
    setTheme(theme);

    return {
        stage, scene, turntable, key, burst, setTheme, loadDial,
        setMixColor(mix, accent) {
            if (mix === lastMix) return;
            if (lastMix) targetAngle += Math.PI / 6;
            lastMix = mix;
            tint.set(accent).lerp(new THREE.Color(0xffb450), 0.35);
            led.emissive.copy(tint);
            sparkU.uColor.value.copy(tint);
        },
        /** Foco do desfoque de fundo: nítido até ~1,3 m além do personagem; o ciclorama derrete. */
        setFocus(dist) {
            const p = stage.pipeline.params;
            p.dofFocus = dist;
            p.dofRange = 3.6;
            p.dofMax = 0.4;
        },
        update(dt, t, animateDial) {
            const cam = stage.camera.position;
            const hl = Math.hypot(cam.x, cam.z) || 1;
            halo.position.set((-cam.x / hl) * 4.5, 1.5, (-cam.z / hl) * 4.5);
            halo.lookAt(cam.x, 1.5, cam.z);
            dustU.uTime.value = t;
            drape.position.set((-cam.x / hl) * 6, 3.96, (-cam.z / hl) * 6);
            drape.lookAt(cam.x, drape.position.y, cam.z);
            dial.position.set((-cam.x / hl) * 1.65, 1.14, (-cam.z / hl) * 1.65);
            dial.lookAt(cam.x, dial.position.y, cam.z);
            if (arm) {
                dialIn += (1 - dialIn) * (animateDial ? 1 - Math.exp(-4 * dt) : 1);
                dial.scale.setScalar(0.99 * dialIn);
                if (animateDial) targetAngle += dt * 0.047;
                angle += (targetAngle - angle) * (animateDial ? 1 - Math.exp(-4 * dt) : 1);
                arm.rotation.z = angle;
            }
            if (opal) opal.emissive.copy(tint).multiplyScalar(0.18);
            const h = renderer.domElement.height;
            dustU.uScale.value = h / 720;
            sparkU.uScale.value = h / 720;
            if (sparkLive > 0) {
                sparkLive -= dt;
                for (let k = 0; k < SN; k++) {
                    if (sl[k] <= 0) continue;
                    sl[k] = Math.max(0, sl[k] - dt * 1.3);
                    sv[k * 3 + 1] -= dt * 0.9;
                    sp[k * 3] += sv[k * 3] * dt;
                    sp[k * 3 + 1] += sv[k * 3 + 1] * dt;
                    sp[k * 3 + 2] += sv[k * 3 + 2] * dt;
                }
                sGeo.attributes.position.needsUpdate = true;
                sGeo.attributes.aLife.needsUpdate = true;
            }
        }
    };
}
