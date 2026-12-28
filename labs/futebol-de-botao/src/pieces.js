/**
 * As peças: botões, bola de feltro, goleiros de caixa de fósforo e a palheta.
 * Cada time é um InstancedMesh; o material (galalite, acrílico...) é conta no fragmento, em milímetro.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BALL, BUTTON, KEEPER } from './physics.js?v=1';
import { badge, faceAtlas, luminance } from './teams.js?v=1';

const MM = 0.001;
const linear = hex => new THREE.Color(hex);

/** Perfil torneado: bainha inclinada, ombro boleado, friso e o rebaixo onde mora o escudo. */
const PROFILE = [
    [0, 0.25], [20.4, 0.25], [22.2, 0.35], [23, 0.9], [23, 1.3], [22.55, 3.1], [22, 5], [21.5, 6.1], [20.9, 6.75], [20, 7],
    [18.2, 7], [17.9, 6.85], [17.65, 6.55], [17.3, 6.55], [17.05, 6.85], [16.75, 7], [15.1, 7], [14.6, 6.8], [14.3, 6.3], [13.9, 6.1], [0, 6.1]
];

function lathe(points, seg) {
    // quinas vivas: duplica o ponto onde o perfil dobra mais de 40°
    const pts = [];
    points.forEach((p, i) => {
        pts.push(new THREE.Vector2(p[0] * MM, p[1] * MM));
        if (!i || i === points.length - 1) return;
        const a = Math.atan2(p[1] - points[i - 1][1], p[0] - points[i - 1][0]), b = Math.atan2(points[i + 1][1] - p[1], points[i + 1][0] - p[0]);
        const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
        if (turn > 0.7) pts.push(new THREE.Vector2(p[0] * MM, p[1] * MM + 1e-7));
    });
    return new THREE.LatheGeometry(pts, seg);
}

const KIND = { galalite: 0, acrilico: 1, madreperola: 2, coco: 3, tampa: 4 };

const SKIN = /* glsl */ `
uniform vec3 uC1, uC2, uC3;
uniform sampler2D tFace;
varying vec3 vLoc;
varying float vCell;
float bH(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(bH(i), bH(i + vec2(1., 0.)), f.x), mix(bH(i + vec2(0., 1.)), bH(i + 1.), f.x), f.y); }
float bF(vec2 p) { return bN(p) * .5 + bN(p * 2.1 + 7.3) * .3 + bN(p * 4.3 + 3.1) * .2; }
float ring(float r, float a, float b, float s) { return smoothstep(a - s, a + s, r) * (1. - smoothstep(b - s, b + s, r)); }
`;

/** Cor, rugosidade e verniz de cada material. mm = posição local; r = raio; seed muda por botão. */
const SKIN_MAP = /* glsl */ `
vec3 mm = vLoc * 1000.;
float r = length(mm.xz), seed = vCell * 13.7;
float aa = max(fwidth(r), .02);
vec2 face = mm.xz / 28.6;
bool inside = r < 14.25 && mm.y > 5.;
vec3 skin = uC1;
float skinRough = .2, skinMetal = 0.;
#if KIND == 0
    // galalite: veios dobrados sobre si mesmos, como massa mexida
    vec2 m = mm.xz * .085 + mm.y * vec2(.05, -.03) + seed;
    vec2 warp = vec2(bF(m * 1.3), bF(m * 1.3 + 5.2));
    float v = bF(m * 1.1 + warp * 2.6), vein = 1. - smoothstep(.0, .07, abs(v - .5));
    skin = mix(uC1 * .62, uC1 * 1.25 + .02, smoothstep(.28, .72, v));
    skin = mix(skin, mix(uC1, vec3(1., .96, .86), .62), vein * .62);
    skin = mix(skin, uC2, ring(r, 17., 18., aa) * .9 * step(6., mm.y));
    skinRough = .16 + bN(mm.xz * 3.) * .05;
#elif KIND == 1
    // acrílico: folhas coladas; a lateral mostra as camadas, o tampo mostra os anéis
    float lay = mm.y;
    skin = uC1;
    if (r > 20.6) skin = lay < 2.3 ? uC1 : lay < 3.4 ? uC2 : lay < 4.6 ? uC3 : uC1;
    skin = mix(skin, uC2, ring(r, 18.6, 20.1, aa) * step(6., lay));
    skin = mix(skin, uC3, ring(r, 14.2, 15.2, aa) * step(5., lay));
    skin *= .92 + .16 * bN(mm.xz * .22 + seed);
    skinRough = .09;
#elif KIND == 2
    // madrepérola: placas onduladas
    vec2 m = mm.xz * .12 + seed;
    float w = bF(m + bF(m * 1.7) * 1.8), fl = sin(w * 34. + mm.x * .25);
    vec3 pearl = mix(vec3(.74, .72, .68), vec3(.93, .92, .90), w);
    skin = pearl + fl * .035;
    skin = mix(skin, uC1, max(ring(r, 14.2, 17.3, aa) * step(5., mm.y), 1. - smoothstep(1.4, 1.7, mm.y)));
    // aba tingida: a cor entra na concha sem esconder as placas
    skin = mix(skin, uC1 * (.55 + w * 1.1) + fl * .03 + .015, smoothstep(17.9 - aa, 17.9 + aa, r));
    skinRough = .13 + w * .08;
#elif KIND == 3
    // casca de coco lixada: fibra num sentido, poros e um friso pintado
    float an = seed * 2.;
    vec2 f = mat2(cos(an), -sin(an), sin(an), cos(an)) * mm.xz;
    float fib = bF(f * vec2(.16, 1.7)), pore = smoothstep(.70, .84, bN(f * vec2(.5, 3.1) + 9.));
    skin = mix(vec3(.060, .026, .012), vec3(.22, .105, .045), fib);
    skin = mix(skin, vec3(.42, .27, .14), pore * .55);
    skin = mix(skin, uC1, ring(r, 14.2, 16.9, aa) * step(5., mm.y) * (.86 + .14 * fib));
    skinRough = .34 + pore * .25 - fib * .08;
#else
    // tampa de relógio: metal escovado em volta, disco pintado embaixo do vidro
    float brushed = bN(vec2(atan(mm.z, mm.x) * 90., r * .4));
    skin = mix(vec3(.62, .60, .56), vec3(.80, .78, .73), brushed);
    skinMetal = 1.;
    skinRough = .24 + brushed * .12;
    if (ring(r, 14.2, 17.2, aa) > .5 && mm.y > 5.) { skin = uC2; skinMetal = 0.; skinRough = .3; }
#endif
if (inside) {
    vec2 cell = vec2(mod(vCell, 4.), floor(vCell / 4.));
    vec2 q = (cell + clamp(face + .5, .01, .99)) / vec2(4., 3.);
    skin = texture2D(tFace, vec2(q.x, 1. - q.y)).rgb;
    skinRough = .42;
    skinMetal = 0.;
}
// riscos finos de anos de mesa
float scr = smoothstep(.94, 1., bN(vec2(mm.x * .1 + mm.z * 2.4, mm.z * .08 + seed))) + smoothstep(.95, 1., bN(vec2(mm.z * .1 - mm.x * 2.7, mm.x * .08 + seed)));
skinRough += scr * .14 * step(6., mm.y);
diffuseColor.rgb = skin;
`;

function matchLabel(team, aniso) {
    const W = 1024, H = 448, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = W;
    c.height = H;
    const dark = luminance(team.c1) < 0.25, paper = '#f3e6c4', ink = dark ? team.c1 : luminance(team.c3) < 0.2 ? team.c3 : '#231a14';
    g.fillStyle = team.c1;
    g.fillRect(0, 0, W, H);
    g.fillStyle = paper;
    g.fillRect(22, 22, W - 44, H - 44);
    g.strokeStyle = ink;
    g.lineWidth = 7;
    g.strokeRect(38, 38, W - 76, H - 76);
    // raios de sol saindo do escudo, como nos rótulos antigos
    g.save();
    g.beginPath();
    g.rect(42, 42, W - 84, H - 84);
    g.clip();
    g.translate(230, 224);
    g.fillStyle = team.c1;
    g.globalAlpha = 0.17;
    for (let i = 0; i < 24; i++) {
        g.rotate(Math.PI / 12);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(900, -58);
        g.lineTo(900, 58);
        g.fill();
    }
    g.restore();
    badge(g, team, 230, 220, 140);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '92px "Titan One", sans-serif';
    g.fillText('FAGULHA', 660, 140);
    g.font = '700 32px Barlow, sans-serif';
    g.letterSpacing = '3px';
    g.fillText('FÓSFOROS DE SEGURANÇA', 660, 210);
    g.fillStyle = team.c1;
    g.fillRect(440, 244, 440, 74);
    g.fillStyle = luminance(team.c1) > 0.3 ? '#17161a' : '#fff8ea';
    g.font = '40px "Titan One", sans-serif';
    g.letterSpacing = '1px';
    g.fillText('GOLEIRO  Nº 1', 660, 283);
    g.fillStyle = ink;
    g.font = '600 25px Barlow, sans-serif';
    g.fillText('CONTÉM 40 PALITOS · 1986', 660, 362);
    // papel gasto: vincos claros e pó
    for (let i = 0; i < 260; i++) {
        g.fillStyle = `rgb(255 248 228 / ${0.05 + Math.random() * 0.16})`;
        g.fillRect(Math.random() * W, Math.random() < 0.5 ? Math.random() * 12 : H - Math.random() * 12, 6 + Math.random() * 30, 3 + Math.random() * 6);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
}

function strikerTexture(aniso) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 512;
    c.height = 96;
    g.fillStyle = '#c9b384';
    g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#4a2418';
    g.fillRect(8, 14, 496, 68);
    g.fillStyle = '#2d140d';
    for (let j = 0; j < 9; j++) for (let i = 0; i < 64; i++) g.fillRect(10 + i * 7.7 + (j & 1 ? 3.8 : 0), 17 + j * 7.2, 4, 4);
    g.strokeStyle = 'rgb(222 196 160 / .5)';
    for (let i = 0; i < 9; i++) {
        g.lineWidth = 1 + Math.random() * 1.6;
        g.beginPath();
        const x = 40 + Math.random() * 420;
        g.moveTo(x, 22 + Math.random() * 50);
        g.lineTo(x + 30 + Math.random() * 60, 22 + Math.random() * 50);
        g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
}

export class Pieces {
    constructor(room, quality) {
        this.room = room;
        this.quality = quality;
        this.group = new THREE.Group();
        const low = quality.id === 'low', seg = quality.id === 'high' ? 96 : low ? 40 : 64;
        this.body = lathe(PROFILE, seg);
        const lens = [];
        for (let i = 8; i >= 0; i--) {
            const t = i / 8;
            lens.push([14.3 * t, 6.25 + 1.15 * Math.sqrt(1 - t * t * 0.92)]);
        }
        this.lens = lathe(lens, low ? 32 : 56);
        // só o reflexo do vidro soma na imagem; o corpo dele quase não tapa nada
        this.glass = room.sunlit(new THREE.MeshPhysicalMaterial({
            color: '#000000', roughness: 0.03, transparent: true, opacity: 0.04, envMapIntensity: 1.1, depthWrite: false,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
        }));
        this.fixed = [this.body, this.lens, this.glass];
        this.teams = [null, null];
        this.dummy = new THREE.Object3D();
        this.shadows();
        this.makeBall();
        this.makePick();
    }

    setTeams(list) {
        list.forEach((team, i) => {
            const mark = JSON.stringify(team);
            if (this.teams[i]?.mark === mark) return;
            this.drop(i);
            this.teams[i] = { mark, ...this.makeTeam(team, i) };
        });
    }

    drop(i) {
        const t = this.teams[i];
        if (!t) return;
        this.group.remove(t.mesh, t.lens, t.keeper);
        for (const o of t.owned) o.dispose();
        this.teams[i] = null;
    }

    makeTeam(team, side) {
        const { room, quality } = this, cell = quality.id === 'low' ? 160 : 288;
        const atlas = new THREE.CanvasTexture(faceAtlas(team, cell));
        atlas.colorSpace = THREE.SRGBColorSpace;
        atlas.anisotropy = quality.aniso;
        const kind = KIND[team.material];
        const m = new THREE.MeshPhysicalMaterial({
            color: '#ffffff', roughness: 0.2, metalness: 0, clearcoat: kind === 3 ? 0.35 : 1, clearcoatRoughness: kind === 3 ? 0.35 : 0.06,
            iridescence: kind === 2 ? 1 : 0, iridescenceIOR: 1.55, iridescenceThicknessRange: [180, 520]
        });
        m.defines.KIND = kind;
        m.customProgramCacheKey = () => `botao${kind}`;
        room.sunlit(m, shader => {
            Object.assign(shader.uniforms, { uC1: { value: linear(team.c1) }, uC2: { value: linear(team.c2) }, uC3: { value: linear(team.c3) }, tFace: { value: atlas } });
            shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;\nvarying vec3 vLoc;\nvarying float vCell;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;\nvCell = aCell;');
            shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${SKIN}`)
                .replace('#include <map_fragment>', SKIN_MAP)
                .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skinRough;')
                .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = skinMetal;');
        });
        const g = this.body.clone();
        g.setAttribute('aCell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: 10 }, (_, i) => i), 1));
        const mesh = new THREE.InstancedMesh(g, m, 10);
        mesh.castShadow = mesh.receiveShadow = true;
        const lens = new THREE.InstancedMesh(this.lens, this.glass, 10);
        lens.renderOrder = 2;
        for (const o of [mesh, lens]) {
            o.frustumCulled = false;
            o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        }
        const keeper = this.makeKeeper(team, side);
        this.group.add(mesh, lens, keeper.group);
        // camada 1: aparece no reflexo do tampo
        for (const o of [mesh, lens, keeper.group]) o.traverse(q => q.layers.enable(1));
        return { mesh, lens, keeper: keeper.group, owned: [atlas, m, g, mesh, lens, ...keeper.owned] };
    }

    /** Caixa de fósforo: luva com rótulo, lixa nas laterais e a gavetinha aparecendo na ponta. */
    makeKeeper(team, side) {
        const { room, quality } = this, label = matchLabel(team, quality.aniso), strike = strikerTexture(quality.aniso);
        const L = KEEPER.hy * 2 * MM, T = KEEPER.hx * 2 * MM, tall = KEEPER.h * MM, owned = [label, strike];
        const std = o => {
            const m = room.sunlit(new THREE.MeshStandardMaterial({ roughness: 0.72, ...o }));
            owned.push(m);
            return m;
        };
        const paper = std({ map: label }), sand = std({ map: strike, roughness: 0.95 }), card = std({ color: '#b99b69', roughness: 0.9 });
        const tray = std({ color: '#d9c59a', roughness: 0.9 }), tip = std({ color: linear(team.c1).lerp(new THREE.Color('#ffffff'), 0.1), roughness: 0.8 });
        const box = new RoundedBoxGeometry(L - 0.0008, tall, T, quality.id === 'low' ? 1 : 3, 0.0009), inner = new RoundedBoxGeometry(L, tall - 0.0024, T - 0.0022, 1, 0.0004);
        owned.push(box, inner);
        const sleeve = new THREE.Mesh(box, [card, card, sand, sand, paper, paper]), drawer = new THREE.Mesh(inner, [tray, tip, tray, tray, tray, tray]);
        const group = new THREE.Group(), hold = new THREE.Group();
        drawer.position.x = 0.0006;
        for (const m of [sleeve, drawer]) {
            m.castShadow = m.receiveShadow = true;
            m.position.y = tall / 2;
            hold.add(m);
        }
        // o rótulo olha para a bola: comprimento da caixa ao longo de z
        hold.rotation.y = side === 0 ? Math.PI / 2 : -Math.PI / 2;
        group.add(hold);
        return { group, owned };
    }

    /** Bola de feltro: miolo e cascas de pelo com recorte por ruído. */
    makeBall() {
        const { room, quality } = this, low = quality.id === 'low', shells = low ? 5 : 12;
        const g = new THREE.IcosahedronGeometry(BALL.r * MM * 0.9, low ? 4 : 6);
        const m = room.sunlit(new THREE.MeshStandardMaterial({ color: '#f4efe2', roughness: 1 }), shader => {
            shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aShell;\nvarying float vShell;\nvarying vec3 vDir;')
                .replace('#include <begin_vertex>', 'vec3 transformed = position * (1. + aShell * .15);\nvShell = aShell;\nvDir = normalize(position);');
            shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying float vShell;
varying vec3 vDir;
float fH(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(fH(i), fH(i + vec3(1., 0., 0.)), f.x), mix(fH(i + vec3(0., 1., 0.)), fH(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(fH(i + vec3(0., 0., 1.)), fH(i + vec3(1., 0., 1.)), f.x), mix(fH(i + vec3(0., 1., 1.)), fH(i + 1.), f.x), f.y), f.z); }`)
                .replace('#include <map_fragment>', `
float fz = fN(vDir * 34. + fN(vDir * 9.) * 5.) * .62 + fN(vDir * 71.) * .38;
if (vShell > 0. && fz < .34 + vShell * .36) discard;
diffuseColor.rgb *= .60 + .28 * vShell + .30 * fz;`);
        });
        g.setAttribute('aShell', new THREE.InstancedBufferAttribute(Float32Array.from({ length: shells }, (_, i) => i / (shells - 1)), 1));
        const ball = this.ball = new THREE.InstancedMesh(g, m, shells);
        for (let i = 0; i < shells; i++) ball.setMatrixAt(i, new THREE.Matrix4());
        ball.castShadow = ball.receiveShadow = true;
        ball.frustumCulled = false;
        this.group.add(ball);
        this.fixed.push(g, m, ball);
    }

    /** Palheta de acrílico: placa oval que tomba sobre a borda do botão. */
    makePick() {
        const s = new THREE.Shape(), w = 19, h = 21;
        s.moveTo(-w * 0.55, -h);
        s.quadraticCurveTo(0, -h * 1.12, w * 0.55, -h);
        s.bezierCurveTo(w, -h * 0.9, w * 1.12, h * 0.5, w * 0.8, h);
        s.quadraticCurveTo(0, h * 1.22, -w * 0.8, h);
        s.bezierCurveTo(-w * 1.12, h * 0.5, -w, -h * 0.9, -w * 0.55, -h);
        const g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: 0.7, bevelThickness: 0.5, bevelSegments: 3, curveSegments: 18 });
        g.scale(MM, MM, MM);
        g.translate(0, h * MM * 1.04, 0);
        const m = this.room.sunlit(new THREE.MeshPhysicalMaterial({ color: '#b9651a', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.82, side: THREE.DoubleSide }));
        const mesh = new THREE.Mesh(g, m);
        mesh.castShadow = true;
        this.pick = new THREE.Group();
        this.pick.rotation.order = 'YXZ';
        this.pick.add(mesh);
        this.pick.visible = false;
        this.group.add(this.pick);
        this.fixed.push(g, m);
    }

    /**
     * Encosta a palheta na borda de trás do botão. (ux, uy) é o sentido do tiro; `press` de 0 a 1 é a
     * força acumulada: quanto maior, mais a placa deita.
     */
    setPick(d, ux, uy, press, slide = 0) {
        const p = this.pick;
        p.visible = Boolean(d);
        if (!d) return;
        const back = BUTTON.r - 5 - slide * 9;
        p.position.set((d.x - ux * back) * MM, BUTTON.h * MM + 0.0003, -(d.y - uy * back) * MM);
        // a placa fica de frente para o sentido do tiro e tomba para trás
        p.rotation.set(-(0.42 + press * 0.62), Math.atan2(-ux, uy), 0);
    }

    /** Oclusão de contato: mancha escura e macia sob cada peça. */
    shadows() {
        const g = new THREE.PlaneGeometry(1, 1);
        g.rotateX(-Math.PI / 2);
        const m = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
            // aShape: meia largura da mancha (x, z) e da peça (x, z), em metro
            vertexShader: 'attribute vec4 aShape; varying vec2 vP; varying vec4 vS; void main() { vP = position.xz * aShape.xy * 2.; vS = aShape; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
            fragmentShader: `
varying vec2 vP;
varying vec4 vS;
void main() {
    vec2 q = abs(vP) - vS.zw;
    float d = vS.z == vS.w ? length(vP) - vS.z : length(max(q, 0.)) + min(max(q.x, q.y), 0.);
    float k = vS.x - vS.z, edge = 1. - smoothstep(.55, 1., d / k);
    float a = d < 0. ? .80 : .74 * exp(-d / (k * .085)) * edge;
    // a claridade vem da janela, em −x: a penumbra do céu cai para o outro lado
    float s = length(vP - vec2(.0065, -.0022)) - vS.z;
    float b = .46 * (1. - smoothstep(-.003, k * .72, s)) * edge;
    gl_FragColor = vec4(0., .004, .002, 1. - (1. - a) * (1. - b));
}`
        });
        const n = 23, mesh = this.blob = new THREE.InstancedMesh(g, m, n);
        this.shape = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
        this.shape.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aShape', this.shape);
        mesh.frustumCulled = false;
        mesh.renderOrder = 1;
        this.group.add(mesh);
        this.fixed.push(g, m, mesh);
    }

    stain(i, x, z, yaw, hx, hz, spread) {
        const { dummy } = this;
        dummy.position.set(x, 0.0002, z);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set((hx + spread) * 2, 1, (hz + spread) * 2);
        dummy.updateMatrix();
        this.blob.setMatrixAt(i, dummy.matrix);
        this.shape.setXYZW(i, hx + spread, hz + spread, hx, hz);
    }

    /**
     * Copia uma pose para a cena, em milímetro: { d: [{x, y, a, z?}], b: {x, y, z, q?}, k: [{x, y, a, z?}] }.
     * `grow` aumenta só o desenho da bola quando ela fica pequena demais na tela; `turn` gira os
     * números para quem está olhando.
     */
    place(pose, grow = 1, turn = 0) {
        const { dummy } = this;
        for (let t = 0; t < 2; t++) {
            const team = this.teams[t];
            if (!team) continue;
            for (let i = 0; i < 10; i++) {
                const d = pose.d[t * 10 + i], lift = d.z ?? 0;
                dummy.position.set(d.x * MM, lift * MM, -d.y * MM);
                dummy.rotation.set(0, d.a + turn - (t ? Math.PI : 0), 0);
                dummy.scale.setScalar(1);
                dummy.updateMatrix();
                team.mesh.setMatrixAt(i, dummy.matrix);
                team.lens.setMatrixAt(i, dummy.matrix);
                this.stain(t * 10 + i, d.x * MM, -d.y * MM, 0, BUTTON.r * MM, BUTTON.r * MM, (20 + lift * 0.6) * MM);
            }
            team.mesh.instanceMatrix.needsUpdate = team.lens.instanceMatrix.needsUpdate = true;
            const k = pose.k[t];
            team.keeper.position.set(k.x * MM, (k.z ?? 0) * MM, -k.y * MM);
            team.keeper.rotation.set(0, k.a, 0);
            this.stain(20 + t, k.x * MM, -k.y * MM, k.a, KEEPER.hx * MM, KEEPER.hy * MM, 22 * MM);
        }
        const { b } = pose;
        this.ball.position.set(b.x * MM, (b.z - BALL.r + BALL.r * grow) * MM, -b.y * MM);
        this.ball.scale.setScalar(grow);
        if (b.q) this.ball.quaternion.copy(b.q);
        const high = Math.max(0, b.z - BALL.r), rb = BALL.r * grow * 0.62;
        this.stain(22, b.x * MM, -b.y * MM, 0, rb * MM, rb * MM, (9 * grow + high * 0.5) * MM);
        this.blob.instanceMatrix.needsUpdate = true;
        this.shape.needsUpdate = true;
    }

    dispose() {
        this.drop(0);
        this.drop(1);
        for (const o of this.fixed) o.dispose();
    }
}
