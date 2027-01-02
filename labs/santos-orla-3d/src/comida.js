/**
 * O que se come e bebe na orla, na mão do jogador, do primeiro ao último pedaço.
 *
 * Cada produto é um modelo em metros com a origem na palma e a boca dele em +y. Comida some de cima
 * para baixo: o shader descarta o que passa de `topo − mordido`, com a borda irregular da dentada.
 * Bebida não some, inclina. Uma mordida ou gole a cada 1,9 s; o braço direito sobe por
 *   s(u) = sen(π·u)^1,5, u ∈ [0, 1] nos primeiros 0,9 s do ciclo
 * e as pernas seguem andando. Vida volta um pouco por mordida, não de uma vez.
 */
import * as THREE from 'three';
import { clamp, lerp } from '../../shared/gfx/core.js';
import { P } from './props.js';
import { limb } from './bike.js';

const CREAM = 0xf3ead2, PAPER = 0xf2ede2, WOOD = 0xd9b98a;
const SOFT = /morango/i, TINTS = [[/mate/i, 0x8a4517], [/^caipirinha$/i, 0xd8e6a4], [/limão|limao/i, 0xd8e6a4], [/morango/i, 0xd8455a], [/coco/i, 0xf6f3ea], [/maracuj/i, 0xeeb234], [/laranja/i, 0xf39a1c], [/abacaxi/i, 0xf0d25a], [/cana/i, 0xb9b45a], [/vitamina/i, 0xe7b7a0], [/chocolate/i, 0x4a2918], [/suco/i, 0xf0a63a]];
const tintOf = (name, fallback) => TINTS.find(([r]) => r.test(name))?.[1] ?? fallback;
const spin = (g, rx, ry, rz) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
/** Revolução de um perfil [raio, y]. */
const lathe = (points, color, seg = 20) => P.geo(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg), color);
const cell = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (v) => v * v * (3 - 2 * v), u = f(x - X), v = f(y - Y), w = f(z - Z);
    const row = (j, k) => lerp(cell(X, Y + j, Z + k), cell(X + 1, Y + j, Z + k), u);
    return lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w);
}
/** Superfície empolada e dourada em manchas, de fritura e massa assada. */
function crust(g, light, dark, lump = 0.0016) {
    const part = P.geo(g, light), { position: p, color: c } = part.attributes, a = new THREE.Color(light), b = new THREE.Color(dark), q = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const blot = noise(x * 34, y * 34, z * 34), fine = noise(x * 150 + 7, y * 150, z * 150), k = clamp(blot * 0.9 + fine * 0.45 - 0.2, 0, 1);
        q.copy(a).lerp(b, k).multiplyScalar(0.92 + 0.16 * fine);
        c.setXYZ(i, q.r, q.g, q.b);
        const l = Math.hypot(p.getX(i), p.getZ(i)) || 1;
        p.setXYZ(i, p.getX(i) + (p.getX(i) / l) * k * lump, p.getY(i), p.getZ(i) + (p.getZ(i) / l) * k * lump);
    }
    part.computeVertexNormals();
    return part;
}
const cup = (color, h = 0.13) => [
    lathe([[0.0001, -h * 0.5], [0.028, -h * 0.5], [0.0378, h * 0.4], [0.0001, h * 0.4]], color, 28), lathe([[0.0379, h * 0.4], [0.039, h * 0.5], [0.041, h * 0.5 + 0.001], [0.041, h * 0.5 - 0.003]], 0xf4f8fa, 28), ...[0.05, 0.25, 0.32].map((k) => P.geo(new THREE.TorusGeometry(lerp(0.028, 0.0388, 0.5 + k), 0.0007, 5, 28).rotateX(Math.PI / 2).translate(0, h * k, 0), 0xf4f8fa))
];
const straw = (y0, y1, x = 0.012, color = 0x2f9e58) => P.cyl(0.0032, 0.0032, y1 - y0, x, (y0 + y1) / 2, 0, color, 7, 0, -0.14);
const fries = (n, r, y) => Array.from({ length: n }, (_, i) => {
    const a = i * 2.4, k = Math.sqrt((i + 0.5) / n) * r;
    return P.box(0.0085, 0.062 + (i % 5) * 0.006, 0.0085, Math.cos(a) * k, y + (i % 4) * 0.007, Math.sin(a) * k, [0xf2c453, 0xe9b23c, 0xf6d271][i % 3], a, 0.25 * Math.sin(a), 0.25 * Math.cos(a));
});
const tray = (w, d) => [P.box(w, 0.004, d, 0, -0.016, 0, PAPER), ...[-1, 1].flatMap((s) => [P.box(w, 0.036, 0.003, 0, 0, s * d / 2, PAPER, 0, s * 0.3), P.box(0.003, 0.036, d, s * w / 2, 0, 0, PAPER, 0, 0, -s * 0.3)])];

const BUILD = {
    coco: () => [crust(new THREE.SphereGeometry(0.078, 22, 16).scale(1, 1.08, 1), 0x5f8f35, 0x4c7a2c, 0.0008), lathe([[0.056, 0.058], [0.041, 0.079], [0.026, 0.08]], CREAM, 16), lathe([[0.027, 0.08], [0.0001, 0.071]], 0xbfb79a, 14), P.cyl(0.0035, 0.0035, 0.15, 0.012, 0.118, 0, 0xe7473c, 7, 0, -0.2)],
    garrafa: (n) => [lathe([[0.0001, -0.1], [0.03, -0.1], [0.032, -0.09], [0.031, -0.02], [0.0325, 0.02], [0.03, 0.062], [0.013, 0.092], [0.0125, 0.105]], /coco/i.test(n) ? 0xe8ece2 : 0xaeddea), P.cyl(0.0148, 0.0148, 0.017, 0, 0.112, 0, /coco/i.test(n) ? 0x2f8f46 : 0x2160b4, 14), lathe([[0.0328, -0.055], [0.0332, 0.012]], /coco/i.test(n) ? 0x54a043 : 0x3c86cf)],
    lata: (n) => [lathe([[0.0001, -0.061], [0.024, -0.061], [0.0328, -0.05], [0.0328, 0.047], [0.027, 0.06], [0.025, 0.0585], [0.0001, 0.0575]], /cerveja/i.test(n) ? 0xd9a72b : 0xc92a2f, 24), lathe([[0.0331, -0.018], [0.0331, 0.024]], 0xf4f2ec, 24), P.box(0.012, 0.002, 0.02, 0, 0.0605, 0.004, 0xc9ced2)],
    lanche: (n) => [crust(new THREE.SphereGeometry(0.053, 24, 12, 0, 6.3, 0, 1.5).scale(1, 0.72, 1).translate(0, 0.014, 0), 0xc9802f, 0xa8611d, 0.0006), ...Array.from({ length: 26 }, (_, i) => { const a = i * 2.4, r = Math.sqrt(i / 26) * 0.043; return P.sphere(0.002, Math.cos(a) * r, 0.014 + 0.038 * Math.sqrt(1 - (r / 0.053) ** 2), Math.sin(a) * r, 0xf4e6c2, 1.5, 0.8, 1, 5, 4); }),
        crust(new THREE.CylinderGeometry(0.056, 0.056, 0.013, 22, 1), 0x5b2f1c, 0x3a1d12, 0.003), P.geo(spin(new THREE.BoxGeometry(0.1, 0.003, 0.1), 0, 0.5, 0).translate(0, 0.008, 0), 0xf3ae23),
        ...(/salada|chicken/i.test(n) ? [lathe([[0.06, 0.012], [0.052, 0.016], [0.0001, 0.015]], 0x6fae3c, 13), P.cyl(0.05, 0.05, 0.005, 0, -0.01, 0, 0xc9342a, 20)] : [P.box(0.115, 0.004, 0.022, 0, 0.012, 0.01, 0x96352a, 0.3)]),
        crust(new THREE.CylinderGeometry(0.053, 0.05, 0.016, 24, 1).translate(0, -0.017, 0), 0xd59a4c, 0xb87a30, 0.0005), lathe([[0.0001, -0.036], [0.046, -0.036], [0.061, -0.008], [0.06, 0.002]], PAPER, 9)],
    porcao: (n) => [...tray(0.15, 0.1), ...(/frita|mini/i.test(n) && !/frango/i.test(n) ? fries(/mini/i.test(n) ? 14 : 34, 0.052, 0.016)
        : [...fries(12, 0.03, 0.01).map((g) => g.translate(-0.042, 0, 0)), ...Array.from({ length: 9 }, (_, i) => crust(spin(new THREE.CapsuleGeometry(0.0105, /camar/i.test(n) ? 0.02 : 0.042, 5, 10), 1.3, i * 1.7, 0.2).translate(0.022 + 0.032 * Math.cos(i * 2.4) * (i % 3) / 2, 0.006 + Math.floor(i / 3) * 0.013, 0.03 * Math.sin(i * 2.4)), 0xd8983a, 0xb06c20, 0.002))]), lathe([[0.0001, 0.022], [0.014, 0.022], [0.016, 0.03]], 0xb9281d, 12).translate(0.058, -0.004, 0.032)],
    chopp: (n) => [lathe([[0.0001, -0.07], [0.0295, -0.07], [0.033, -0.02], [0.0358, 0.052], [0.0001, 0.052]], /vinho/i.test(n) ? 0x7c1730 : 0xe8a01c, 28), lathe([[0.0365, 0.05], [0.0375, 0.072], [0.028, 0.082], [0.0001, 0.084]], 0xfbf6e6), lathe([[0.0001, -0.079], [0.031, -0.079], [0.0312, -0.071]], 0xf3f1ea, 28)],
    copo: (n) => [...cup(tintOf(n, 0xf0a63a)), straw(-0.03, 0.11), ...(/caip|batida/i.test(n) ? [...Array.from({ length: 6 }, (_, i) => P.box(0.014, 0.013, 0.014, 0.019 * Math.cos(i * 2.1), 0.05, 0.019 * Math.sin(i * 2.1), 0xeaf4f6, i)), P.cyl(0.021, 0.021, 0.004, -0.03, 0.068, 0, SOFT.test(n) ? 0xd33a4c : 0x86b83a, 14, Math.PI / 2, 0.3)] : [])],
    tigela: (n) => [lathe([[0.0001, -0.036], [0.034, -0.036], [0.056, 0.012], [0.058, 0.014]], 0xf5f3ee), ...(/aça/i.test(n) ? [crust(new THREE.SphereGeometry(0.052, 20, 8, 0, 6.3, 0, 1.4).scale(1, 0.4, 1).translate(0, 0.004, 0), 0x3d1330, 0x2a0b22, 0.002), ...Array.from({ length: 5 }, (_, i) => P.cyl(0.0125, 0.0125, 0.004, 0.026 * Math.cos(i * 0.8), 0.024, 0.026 * Math.sin(i * 0.8), 0xf3e2a2, 12, 0.35)), ...Array.from({ length: 22 }, (_, i) => P.box(0.004, 0.004, 0.004, -0.02 + 0.014 * Math.cos(i * 2.4), 0.024 + (i % 3) * 0.002, 0.018 * Math.sin(i * 2.4), 0xc08a3e, i))]
        : [lathe([[0.053, 0.005], [0.0001, 0.008]], 0xf1c847), ...Array.from({ length: 30 }, (_, i) => P.sphere(0.0011, 0.04 * Math.sqrt(i / 30) * Math.cos(i * 2.4), 0.0085, 0.04 * Math.sqrt(i / 30) * Math.sin(i * 2.4), 0x8a4a1f, 1, 0.5, 1, 4, 3))]), P.box(0.009, 0.075, 0.003, 0.03, 0.045, 0, 0xffffff, 0, 0, -0.6)],
    espiga: () => {
        // 16 fileiras de grãos que afinam para a ponta
        const parts = [P.cyl(0.004, 0.004, 0.09, 0, -0.075, 0, WOOD, 8), lathe([[0.02, -0.045], [0.0225, 0.0], [0.019, 0.09], [0.006, 0.125]], 0xe5b83a, 16)];
        for (let r = 0; r < 24; r++) for (let k = 0; k < 14; k++) {
            const y = -0.042 + r * 0.0068, w = 0.0235 * (y < 0.05 ? 1 : 1 - ((y - 0.05) / 0.09) ** 2 * 0.75), a = (k + (r & 1) * 0.12) / 14 * 6.283;
            parts.push(P.sphere(0.0052, Math.cos(a) * w, y, Math.sin(a) * w, [0xf6cd45, 0xf2c231, 0xf9d95f][(r * 5 + k * 3) % 3], 1, 0.72, 1, 5, 4));
        }
        return parts;
    },
    prato: () => [lathe([[0.0001, -0.014], [0.05, -0.014], [0.082, 0.004], [0.083, 0.007]], 0xf7f6f2, 26), ...Array.from({ length: 190 }, (_, i) => { const r = Math.sqrt((i + 0.5) / 190) * 0.056; return P.sphere(0.0052, r * Math.cos(i * 2.4), -0.004 + 0.018 * (1 - (r / 0.056) ** 2) + (i % 3) * 0.0015, r * Math.sin(i * 2.4), [0xf6cd45, 0xf0bd2c, 0xfadb68][i % 3], 1, 0.8, 1.1, 5, 4); }), P.box(0.014, 0.004, 0.014, 0.008, 0.021, 0.004, 0xfbeeb4, 0.4), P.box(0.009, 0.003, 0.11, 0.05, 0.016, 0.03, 0xffffff, 0.7, -0.12)],
    pamonha: () => [crust(new THREE.BoxGeometry(0.062, 0.1, 0.036, 6, 8, 4), 0xe9c65a, 0xdab246, 0.0012), ...[-1, 1].map((s) => P.geo(new THREE.SphereGeometry(0.05, 12, 8, 0, 3.1, 0.5, 2.2).scale(0.8, 1.1, 0.5).rotateY(s > 0 ? 0 : Math.PI).translate(0, -0.03, 0), 0xb9bd72))],
    pastel: (n) => {
        // retangular, estufado, com as três bordas prensadas a garfo
        const g = new THREE.BoxGeometry(0.105, 0.17, 0.05, 42, 64, 3), { position: p } = g.attributes;
        for (let i = 0; i < p.count; i++) {
            const u = Math.min(1, Math.min(0.0525 - Math.abs(p.getX(i)), 0.085 - Math.abs(p.getY(i))) / 0.026), puff = Math.sqrt(Math.max(0, 1 - (1 - u) ** 2));
            const bub = (0.011 * noise(p.getX(i) * 75, p.getY(i) * 75, 3) + 0.004 * noise(p.getX(i) * 210, p.getY(i) * 210, 9) - 0.006) * u, ridge = u < 0.42 ? 0.0012 * Math.sign(Math.sin((Math.abs(Math.abs(p.getX(i)) - 0.0525) < 0.012 ? p.getY(i) : p.getX(i)) * 1100)) : 0;
            p.setZ(i, Math.sign(p.getZ(i)) * (0.003 + 0.02 * puff + bub + ridge));
        }
        const fill = /carne/i.test(n) ? 0x5a3018 : /camar/i.test(n) ? 0xe59a72 : /palmito/i.test(n) ? 0xf1e8c4 : 0xfbe9a0;
        return [crust(g, 0xebb95a, 0xb8702a, 0.0002), crust(new THREE.BoxGeometry(0.066, 0.13, 0.024, 8, 14, 3), fill, new THREE.Color(fill).multiplyScalar(0.7), 0.002), P.box(0.112, 0.07, 0.001, 0, -0.056, 0.032, 0xffffff, 0, 0.05), P.box(0.112, 0.07, 0.001, 0, -0.056, -0.032, 0xffffff, 0, -0.05)];
    },
    picole: (n) => [P.geo(new THREE.CapsuleGeometry(0.023, 0.06, 6, 16).scale(1, 1, 0.5).translate(0, 0.045, 0), tintOf(n, 0xd8e6a4)), P.box(0.01, 0.06, 0.003, 0, -0.035, 0, WOOD)],
    casquinha: () => [crust(new THREE.ConeGeometry(0.026, 0.1, 18, 8).rotateX(Math.PI).translate(0, -0.03, 0), 0xd9a55a, 0xb97f36, 0.001), ...[[0.031, 0.026], [0.028, 0.042], [0.022, 0.057], [0.014, 0.07]].map(([r, y], i) => P.geo(new THREE.TorusGeometry(r * 0.62, r * 0.42, 8, 20).rotateX(Math.PI / 2 + 0.09 * (i % 2 ? 1 : -1)).translate(0, y, 0), 0xfbf4e2)), P.geo(new THREE.ConeGeometry(0.008, 0.02, 10).translate(0.002, 0.085, 0), 0xfbf4e2)],
    geladinho: () => [P.geo(new THREE.CapsuleGeometry(0.016, 0.11, 6, 14), 0xd8455a), P.cyl(0.004, 0.012, 0.018, 0, 0.08, 0, 0xf2f6f8, 8)],
    crepe: (name) => {
        const filling = /chocolate/i.test(name) ? 0x4f2918 : /misto/i.test(name) ? 0xdb7970 : 0xffd372;
        const outer = new THREE.CapsuleGeometry(.032, .125, 5, 14).scale(1, 1, .77).translate(0, .044, 0);
        return [crust(outer, 0xe9b858, 0xad5820, .0009),
            P.cyl(.018, .018, .174, 0, .044, 0, filling, 12),
            P.cyl(.0035, .0035, .106, 0, -.089, 0, WOOD, 7)];
    },
    churro: (n) => [...Array.from({ length: 7 }, (_, k) => crust(new THREE.CylinderGeometry(0.0062, 0.0062, 0.18, 7, 14).translate(0.0115 * Math.cos(k * 0.898), 0, 0.0115 * Math.sin(k * 0.898)), 0xc98a3c, 0xa5682a, 0.0008)), P.cyl(0.0095, 0.0095, 0.181, 0, 0, 0, /choc/i.test(n) ? 0x3f2214 : 0x9a5a22, 10), lathe([[0.019, -0.09], [0.024, -0.02]], PAPER, 12)]
};
const DRINK = new Set(['coco', 'garrafa', 'lata', 'chopp', 'copo']);
/** Quantas mordidas ou goles. */
const BITES = { porcao: 9, prato: 8, tigela: 8, lanche: 7, pastel: 7, espiga: 7, coco: 7 };
const CYCLE = 1.9, LIFT = 0.9;
/** Palma da mão: posição e inclinação do produto no osso da mão direita. */
const FLAT = new Set(['porcao', 'prato', 'tigela']);

const trunk = new THREE.Matrix4(), goal = new THREE.Vector3(), pole = new THREE.Vector3(), spot = new THREE.Vector3();

export class Comida {
    constructor(app) {
        this.app = app;
        this.eaten = { value: 9 };
        this.mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5, side: THREE.DoubleSide });
        this.mat.onBeforeCompile = (sh) => {
            sh.uniforms.uEaten = this.eaten;
            sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBite;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBite = position;');
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBite;\nuniform float uEaten;')
                .replace('void main() {', 'void main() {\n    if (vBite.y > uEaten - 0.009 * abs(sin(vBite.x * 95.0 + 0.6)) - 0.004 * sin(vBite.z * 160.0)) discard;');
        };
        this.models = new Map();
        this.item = null;
        this.high = 0;
    }

    model(use, name) {
        const id = use + ':' + name;
        let m = this.models.get(id);
        if (!m) {
            m = new THREE.Mesh(P.merge(BUILD[use](name)), this.mat);
            m.geometry.computeBoundingBox();
            m.frustumCulled = false;
            m.castShadow = true;
            this.models.set(id, m);
        }
        return m;
    }

    /** Recebe o produto do balcão: { name, use, energy, power, drunk }. */
    start(item) {
        this.stop();
        this.item = item;
        this.t = -0.5;
        this.bite = 0;
        this.bites = BITES[item.use] || 6;
        this.mesh = this.model(item.use, item.name);
        this.app.scene.add(this.mesh);
        const { min, max } = this.mesh.geometry.boundingBox;
        this.span = [min.y, max.y];
        this.eaten.value = 9;
    }

    stop() {
        this.mesh?.removeFromParent();
        this.mesh = this.item = null;
    }

    /** Sacar a arma, brigar, dirigir, pedalar, cair ou nadar faz largar o que está na mão. */
    get busy() {
        const { player, actionKit, brawl, training } = this.app;
        return actionKit.armed || player.vehicle || player.riding || player.down || player.climb || player.workout || player.bather && player.cz > 9e3 || brawl.out || brawl.foes?.size || training?.active;
    }

    effect() {
        const { brawl, settings } = this.app, { energy = 0, power = 0, drunk = 0 } = this.item;
        brawl.heal(Math.max(1, (energy * 70) / this.bites));
        this.high = Math.min(1.2, this.high + drunk / this.bites);
        if (power && this.bite === this.bites) settings.fed = Math.min(15, (settings.fed || 0) + power);
    }

    update(dt) {
        const { app } = this;
        // a bebida sobe na hora e baixa em uns quatro minutos: balança a vista e o passo
        if (this.high > 0) {
            this.high = Math.max(0, this.high - dt / 240);
            this.sway = (this.sway || 0) + dt;
            if (app.rig.phase === 'walk') {
                const k = Math.max(0, this.high - 0.15);
                app.player.turnLook(Math.sin(this.sway * 0.9) * k * 0.09 * dt);
                app.camera.rotateZ(Math.sin(this.sway * 0.73) * k * 0.045);
                app.camera.updateMatrixWorld();
            }
        }
        if (!this.item) return;
        if (this.busy) return this.stop();
        this.t += dt;
        const { use } = this.item, drink = DRINK.has(use), n = Math.floor(this.t / CYCLE), phase = this.t < 0 ? 1 : this.t - n * CYCLE, u = phase / LIFT;
        const up = u < 1 ? Math.sin(Math.PI * u) ** 1.5 : 0;
        if (this.t > 0 && this.bite < n + 1 && phase > LIFT * 0.5) {
            this.bite = n + 1;
            app.audio.munch?.(drink);
            if (!drink) this.eaten.value = this.span[1] - (this.span[1] - this.span[0]) * (FLAT.has(use) ? 0.62 : 0.84) * (this.bite / this.bites);
            this.effect();
        }
        if (this.t > this.bites * CYCLE) {
            app.ui.toast(drink ? 'Matou a sede' : 'Comeu tudo', 1500);
            return this.stop();
        }
        this.hold(up, drink, use);
    }

    hold(up, drink, use) {
        const { player, rig, camera } = this.app, h = player.human, b = h.bones, { mesh } = this;
        if (rig.inside) {
            spot.set(0.16 - 0.11 * up, -0.2 + 0.1 * up, -0.42 + 0.14 * up).applyMatrix4(camera.matrixWorld);
            mesh.position.copy(spot);
            mesh.quaternion.copy(camera.quaternion);
            mesh.rotateX((drink ? 0.9 : FLAT.has(use) ? 0.35 : 0.3) * up);
            return;
        }
        for (const n of [b.hips, b.spine, b.chest]) n.updateMatrix();
        trunk.copy(b.hips.matrix).multiply(b.spine.matrix).multiply(b.chest.matrix);
        // em pé: pulso à frente do peito; na mordida, a 11 cm da boca
        goal.set(-0.18 + 0.1 * up, 1.06 + 0.34 * up, 0.3 - 0.075 * up);
        limb(trunk, b.armR, b.foreR, b.handR, goal, pole.set(-0.8, -0.8, -0.35));
        b.head.rotation.x += 0.1 * up * (drink ? -1.6 : 1);
        player.mesh.updateMatrixWorld(true);
        b.handR.getWorldPosition(spot);
        const a = player.mesh.matrixWorld;
        mesh.quaternion.setFromRotationMatrix(a);
        spot.y += 0.035;
        spot.x += Math.sin(player.look) * 0.045;
        spot.z += Math.cos(player.look) * 0.045;
        mesh.position.copy(spot);
        mesh.rotateX(drink ? -0.55 * up : FLAT.has(use) ? 0 : -0.35 * up);
    }
}
