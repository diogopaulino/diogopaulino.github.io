/**
 * ship — casco, superestrutura, luzes, chaminés, quebra e botes.
 * Referencial do modelo: x = bombordo, y = 0 na linha d'água, z = 134,53 − s (s em metros a partir da proa).
 *
 * O navio inteiro é um só conjunto de malhas. Na quebra, duas cópias (materiais clonados, geometria
 * compartilhada) descartam no fragment shader o que está do outro lado de um plano denteado em s ≈ 141 m.
 * A queda das chaminés 1 e 2 é uma rotação no vertex shader em torno da base de cada uma.
 */
import * as THREE from 'three';
import { loadGLB, loadImage, tex, BICUBIC } from './assets.js';
import { BOATS, STATION, boatStation, T_HIT, breakPose, attitude, T_BREAK, power, keys, at } from './history.js';

export const MID = 134.53;
export const HINGE = new THREE.Vector3(0, -10.4, MID - 141);
const FUNNEL_Z = [75, 111.4, 148.3, 182.8].map((s) => MID - s);
const RAD = Math.PI / 180;

const LM = new Set(['deck', 'white', 'roof', 'hull_white', 'buff']);
const TABLE = {
    hull_black: { c: 0x101114, r: .46, n: ['plates_n', 5, .55], rm: 'plates_r' }, hull_red: { c: 0x5a1f1a, r: .7, n: ['plates_n', 5, .55] }, hull_white: { c: 0xf0ece2, r: .48, n: ['plates_n', 5, .3] },
    gold: { c: 0xd8a33f, r: .32, m: .7 }, gold_letter: { c: 0xe6bb5a, r: .35, m: .5 }, white: { c: 0xf1ede3, r: .5 }, white_s: { c: 0xefebe1, r: .5 }, deck: { c: 0xffffff, r: .82, t: ['planks_d', 2.03], n: ['planks_n', 2.03, .8] },
    roof: { c: 0xb9b3a4, r: .85 }, buff: { c: 0xc58b48, r: .52, n: ['plates_n', 5, .35] }, soot: { c: 0x0d0d0f, r: .8 }, void: { c: 0x020203, r: 1 }, mast: { c: 0xffffff, r: .5, t: ['oak_d', 1.2] }, wire: { c: 0x15161a, r: .6, m: .3 },
    rail: { c: 0xeae7de, r: .45 }, teak: { c: 0xd2a678, r: .55, t: ['oak_d', 1.2] }, iron: { c: 0x222427, r: .5, m: .7 }, bronze: { c: 0x8a6634, r: .5, m: .75 }, brass: { c: 0xc79a4b, r: .25, m: 1 }, tarp: { c: 0x8f876f, r: .95, n: ['linen_n', .8, .6] },
    boat: { c: 0xf2eee4, r: .5 }, boat_in: { c: 0xd9b48a, r: .6, t: ['oak_d', 1.2] }, canvas: { c: 0xd9d3c2, r: .95 }, steel: { c: 0x74787c, r: .42, m: .8 }, door: { c: 0xb98f64, r: .45, t: ['oak_d', 1] }, port_rim: { c: 0x8c7a50, r: .4, m: .8 },
    cowl_in: { c: 0x8b2119, r: .6 }, inner: { c: 0x8a8478, r: .8 }, inner_floor: { c: 0x8a7355, r: .85 }, rope: { c: 0xc4b083, r: 1 }
};
const GLOW = { win_lit: [0xffc27a, 2.6], win_prom: [0xffd09a, 2.0], port_lit: [0xffc070, 3.0], lamp_white: [0xfff0d0, 14], lamp_deck: [0xffdca8, 12], lamp_red: [0xff2410, 12], lamp_green: [0x20ff60, 12], dome: [0xffdfa6, 1.3] };

const HEAD = /* glsl */ `
uniform float uSide; uniform vec4 uFall; varying vec3 vShip;
float tri(float x){ return abs(fract(x) - .5)*2.; }
// chapa rasgada: cada convés (2,7 m) cede num ponto, com dentes nas fileiras de rebites
float brk(vec3 p){ float d = floor((p.y + 20.)/2.7), h = fract(sin(d*127.1)*43758.5);
    return p.z - (${HINGE.z.toFixed(2)}) + (h - .5)*3.4 + 1.7*tri(p.y*.19 + p.x*.031) + 1.1*tri(p.y*.83 + p.x*.17) + .5*tri(p.x*.47 - p.y*.6) + .22*tri(p.y*3.1 + p.x*2.7) - 1.6; }
`;
const FALL = /* glsl */ `
vec3 fallF(vec3 p, float fz, float a){
    if (a <= 0. || p.y < 19.4 || abs(p.x) > 5.2 || abs(p.z-fz+(p.y-19.4)*.12) > 6.4) return p;
    vec3 o = vec3(0., 19.6, fz); vec3 q = p - o; float c = cos(a), s = sin(a);
    vec3 d = normalize(vec3(-.55, 0., .83));                    // tomba para vante e boreste
    float u = dot(q, d); vec3 l = q - d*u;
    return o + l + d*(u*c + q.y*s) + vec3(0., -q.y + q.y*c - u*s, 0.) - vec3(0., max(0., a-1.2)*46., 0.);
}
`;

/** Cabos e corrimãos nunca ficam mais finos que ~1,3 px: a malha engorda ao longo da normal e a opacidade compensa. */
const THIN = { wire: .02, rail: .03, rope: .02 };

function patch(m, u, { lm = false, glow = false, thin = 0 } = {}) {
    m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, u);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}\n${FALL}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vShip = (instanceShip(position));
                transformed = fallF(fallF(transformed, ${FUNNEL_Z[0].toFixed(2)}, uFall.x), ${FUNNEL_Z[1].toFixed(2)}, uFall.y);`)
            .replace('#include <project_vertex>', thin ? `
                vec4 tv = modelViewMatrix*vec4(transformed, 1.); float need = -tv.z*uPixel*.65;
                transformed += normalize(objectNormal)*max(0., need - ${thin.toFixed(3)}); vThin = clamp(${thin.toFixed(3)}/max(need, 1e-5), .12, 1.);
                #include <project_vertex>` : '#include <project_vertex>')
            .replace('void main() {', (thin ? 'uniform float uPixel; varying float vThin;\n' : '') + 'uniform mat4 uLocal; vec3 instanceShip(vec3 p){ return (uLocal*vec4(p,1.)).xyz; }\nvoid main() {');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\nuniform float uPower, uGlow; uniform sampler2D uLight; uniform float uLamp;\n${BICUBIC}`)
            .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
                if (uSide != 0. && brk(vShip)*uSide < 0.) discard;`);
        if (thin) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThin;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= vThin;');
        if (glow) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= uPower * uGlow * vec3(1., mix(.62,1.,uPower), mix(.35,1.,uPower)); diffuseColor.rgb += vec3(.02,.026,.034)*(1.-uGlow) + vec3(.004,.005,.007);');
        if (lm) {
            s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `
                vec2 lt = mix(texture2D(uLight, vLightMapUv), bicubic(uLight, vLightMapUv), smoothstep(1., .4, length(fwidth(vLightMapUv))*float(textureSize(uLight, 0).x))).rg; lt *= lt;
                #if defined( USE_ENVMAP ) && defined( STANDARD )
                    iblIrradiance += getIBLIrradiance( geometryNormal );
                #endif
                iblIrradiance *= lt.r;
                irradiance += lt.g*4.*3.1416*uLamp*uPower*vec3(1.,.72,.42);`);
        } else {
            s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
                irradiance += uLamp*uPower*vec3(1.,.72,.42)*.10*smoothstep(3.,12.,vShip.y)*smoothstep(30.,20.,vShip.y);`);
        }
    };
    m.customProgramCacheKey = () => `ship${lm ? 1 : 0}${glow ? 1 : 0}${thin}`;
    return m;
}

export async function createShip() {
    const [root, light] = await Promise.all([loadGLB('ship.glb'), loadImage('ship-light.webp')]);
    light.channel = 1;
    const parts = [];
    const protos = {};
    root.updateMatrixWorld(true);
    root.traverse((o) => {
        if (!o.isMesh) return;
        let owner = o;
        while (owner && !/^(boat|cutter|collapsible|davit_base|davit_arm)$/.test(owner.name)) owner = owner.parent;
        const name = o.material.name;
        if (owner) {
            (protos[owner.name] ??= []).push({ geometry: o.geometry, matrix: o.matrixWorld.clone(), name });
        } else parts.push({ geometry: o.geometry, matrix: o.matrixWorld.clone(), name });
    });

    const shared = { uPixel: { value: .001 }, uGlow: { value: 1 }, uPower: { value: 1 }, uLamp: { value: 1 }, uLight: { value: light }, uFall: { value: new THREE.Vector4() } };
    const makeMat = (name, side, local, uv1 = false) => {
        const u = { ...shared, uSide: { value: side }, uLocal: { value: local } };
        if (GLOW[name]) {
            const [c, e] = GLOW[name];
            const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(e), toneMapped: false });
            return patch(m, u, { glow: true });
        }
        if (name === 'win_dim' || name === 'port_dark') return patch(new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: .08, metalness: 0 }), u);
        const d = TABLE[name] ?? { c: 0x888888, r: .6 };
        const lm = uv1 && LM.has(name);
        const m = new THREE.MeshStandardMaterial({ color: d.c, roughness: d.r, metalness: d.m ?? 0, side: ['white', 'deck', 'roof', 'boat', 'boat_in', 'inner', 'inner_floor', 'canvas', 'gold_letter', 'hull_black', 'hull_red', 'hull_white', 'buff', 'soot', 'gold'].includes(name) ? THREE.DoubleSide : THREE.FrontSide });
        if (d.t) m.map = tex(d.t[0], d.t[1], true);
        if (d.n) { m.normalMap = tex(d.n[0], d.n[1]); m.normalScale.setScalar(d.n[2]); }
        if (lm) m.lightMap = light;
        const thin = THIN[name] ?? 0;
        if (thin) { m.transparent = true; m.side = THREE.FrontSide; }
        return patch(m, u, { lm, thin });
    };

    function assemble(side) {
        const g = new THREE.Group();
        for (const p of parts) {
            const m = new THREE.Mesh(p.geometry, makeMat(p.name, side, p.matrix, !!p.geometry.attributes.uv1));
            m.matrixAutoUpdate = false;
            m.matrix.copy(p.matrix);
            m.castShadow = !GLOW[p.name] && !['wire', 'rail', 'void', 'inner', 'inner_floor'].includes(p.name);
            m.receiveShadow = !GLOW[p.name];
            m.frustumCulled = false;
            g.add(m);
        }
        return g;
    }
    const group = new THREE.Group();                 // atitude do casco intacto
    const whole = assemble(0);
    group.add(whole);
    let bow = null;
    let stern = null;

    // ---- botes e turcos
    const I = new THREE.Matrix4();
    const mk = (proto, parent) => {
        const g = new THREE.Group();
        for (const p of protos[proto]) {
            const m = new THREE.Mesh(p.geometry, boatMats[p.name] ??= makeMat(p.name, 0, I));
            m.applyMatrix4(p.matrix);
            m.castShadow = m.receiveShadow = true;
            g.add(m);
        }
        parent?.add(g);
        return g;
    };
    const boatMats = {};
    const bySection = (s) => (s < 141 ? 'bow' : 'stern');
    const fittings = [];
    const half = (s) => 14.05 - (s > 190 ? (s - 190) * .02 : 0) - (s < 72 ? (72 - s) * .05 : 0);
    const boats = [];
    for (const b of BOATS) {
        const s = boatStation(b.n);
        const col = isNaN(+b.n);
        const cut = b.n === '1' || b.n === '2';
        const g = mk(col ? 'collapsible' : cut ? 'cutter' : 'boat', group);
        g.name = 'boat ' + b.n;
        const roofed = b.n === 'A' || b.n === 'B';
        const home = roofed ? new THREE.Vector3(b.side * 3.6, 21.3, MID - 62) : col ? new THREE.Vector3(b.side * 10.6, 18.6, MID - s) : new THREE.Vector3(b.side * (half(s) - (cut ? -.2 : 1.7)), 18.36 + (cut ? 1.2 : .75), MID - s);
        g.position.copy(home);
        const falls = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)), new THREE.LineBasicMaterial({ color: 0xb8a67c }));
        falls.frustumCulled = false;
        falls.visible = false;
        group.add(falls);
        boats.push({ ...b, g, home, s, col, roofed, cut, falls, half: half(s), arms: null, out: new THREE.Vector3(), heading: 0, rowing: 0, afloat: false });
    }
    for (const n of Object.keys(STATION)) {
        for (const side of [1, -1]) {
            for (const dz of [-3.9, 3.9]) {
                const base = mk('davit_base', group);
                const arm = mk('davit_arm', group);
                for (const q of [base, arm]) {
                    q.position.set(side * (half(STATION[n]) - .75), 18.36, MID - STATION[n] + dz);
                    q.scale.x = side;
                }
                fittings.push({ base, arm, side, n: side < 0 ? n : String(+n + 1), sec: bySection(STATION[n]) });
            }
        }
    }

    const tmp = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();

    /** Aplica trim/adernamento em torno do centro e devolve a matriz. */
    function poseWhole(T) {
        const a = attitude(T);
        group.rotation.set(a.trim * RAD, 0, -a.list * RAD, 'XZY');
        group.position.set(0, a.heave, 0);
        group.updateMatrixWorld(true);
        return a;
    }

    function setSection(g, trim, list, yaw, hinge) {
        e.set(trim * RAD, yaw * RAD, -list * RAD, 'YXZ');
        q.setFromEuler(e);
        g.quaternion.copy(q);
        tmp.copy(HINGE).applyQuaternion(q);
        g.position.copy(hinge).sub(tmp);
        g.updateMatrixWorld(true);
    }
    const hinge0 = new THREE.Vector3();
    const hb = new THREE.Vector3();

    function update(T, dt) {
        const broken = T >= T_BREAK;
        shared.uPower.value = power(T);
        const f = shared.uFall.value;
        f.x = keys([[at(15, 2, 15, 20), 0], [at(15, 2, 15, 26), .5], [at(15, 2, 15, 30), 1.35], [at(15, 2, 15, 38), 2.4]], T);
        f.y = keys([[at(15, 2, 17, 5), 0], [at(15, 2, 17, 10), .5], [at(15, 2, 17, 14), 1.35], [at(15, 2, 17, 22), 2.4]], T);
        if (!broken) {
            whole.visible = true;
            if (bow) bow.visible = stern.visible = false;
            poseWhole(T);
        } else {
            poseWhole(T_BREAK);
            hinge0.copy(HINGE).applyMatrix4(group.matrixWorld);
            if (!bow) {
                bow = assemble(1);
                stern = assemble(-1);
                api.scene.add(bow, stern);
            }
            whole.visible = false;
            const p = breakPose(T - T_BREAK);
            const a = attitude(T_BREAK);
            setSection(bow, p.bow.trim, a.list, 0, hb.copy(hinge0).setY(hinge0.y - p.bow.drop).setZ(hinge0.z + p.bow.drop * .25));
            setSection(stern, p.stern.trim, p.stern.list, p.stern.yaw, hb.copy(hinge0).setY(hinge0.y - p.stern.drop));
            bow.visible = T - T_BREAK < 50;
            stern.visible = T - T_BREAK < 124;
        }
        for (const d of fittings) {
            const parent = broken ? (d.sec === 'bow' ? bow : stern) : group;
            if (d.base.parent !== parent) parent.add(d.base, d.arm);
            const b = boats.find((x) => x.n === d.n);
            const t = T - (b.t - 420);
            const sw = Math.min(1, Math.max(0, t / 150));
            d.arm.rotation.z = -d.side * .62 * sw * sw * (3 - 2 * sw);
        }
        updateBoats(T, dt, broken);
    }

    const world = new THREE.Vector3();
    const up = new THREE.Vector3();
    /** Botes: turcos para fora (7 min antes), descida em ~5 min, depois remam até se afastar. */
    function updateBoats(T, dt, broken) {
        for (const [i, b] of boats.entries()) {
            const pre = b.t - 420;
            b.falls.visible = false;
            if (T < pre && !(b.roofed && T > b.t)) {
                if (b.g.parent !== group) group.add(b.g);
                b.g.position.copy(b.home);
                b.g.rotation.set(0, 0, 0);
                b.g.visible = !(b.col && !b.roofed && T < at(15, 1, 50));
                b.afloat = false; b.load = 0;
                continue;
            }
            b.g.visible = true;
            const swing = Math.min(1, Math.max(0, (T - pre) / 150));
            const sw = swing * swing * (3 - 2 * swing);
            const down = Math.min(1, Math.max(0, (T - b.t) / 300));
            const xOut = b.side * (b.half + 1.9);
            tmp.set(b.home.x + (xOut - b.home.x) * sw, b.home.y + Math.sin(sw * Math.PI) * .5 - .9 * sw, b.home.z);
            const local = world.copy(tmp).applyMatrix4(group.matrixWorld);
            const drop = b.roofed ? 0 : Math.max(0, local.y - .35);
            b.load = Math.min(1, Math.max(0, (T - pre - 150) / 250));
            if (down < 1 && !b.roofed) {
                if (b.g.parent !== api.scene) api.scene.add(b.g);
                b.g.position.set(local.x + b.side * 0, local.y - drop * down, local.z);
                b.g.rotation.set(Math.sin(T * .7 + i) * .01, 0, Math.sin(T * .5 + i) * .012);
                b.falls.visible = sw > .9;
                if (b.falls.parent !== api.scene) api.scene.add(b.falls);
                const pa = b.falls.geometry.attributes.position;
                for (let k = 0; k < 2; k++) {
                    const dz = (k ? 1 : -1) * (b.cut ? 3.2 : 3.9);
                    up.set(xOut * 1.0 - b.side * .15, b.home.y + 2.6, b.home.z + dz).applyMatrix4(group.matrixWorld);
                    pa.setXYZ(k * 2, up.x, up.y, up.z);
                    pa.setXYZ(k * 2 + 1, b.g.position.x, b.g.position.y + .9, b.g.position.z + dz);
                }
                pa.needsUpdate = true;
                b.start = b.g.position.clone();
                b.afloat = false;
            } else {
                if (b.g.parent !== api.scene) api.scene.add(b.g);
                b.afloat = true;
                const s = T - b.t - (b.roofed ? 0 : 300);
                const away = b.roofed ? 6 + Math.min(40, s * .05) : 130 + (i * 37) % 170;
                const spread = 1 - Math.exp(-Math.max(0, s) / (b.roofed ? 900 : 700));
                const ang = b.side * (Math.PI / 2 + ((i * 1.7) % 1.4 - .7));
                const x0 = b.side * (b.half + 2.2);
                const x = x0 + Math.sin(ang) * away * spread;
                const z = b.home.z + Math.cos(ang) * away * spread * 1.4;
                const vx = Math.sin(ang);
                const vz = Math.cos(ang) * 1.4;
                b.heading = Math.atan2(vx, vz);
                const turn = Math.min(1, Math.max(0, s / 90));
                b.g.position.set(x, .22 + Math.sin(T * .8 + i) * .04, z);
                b.g.rotation.set(Math.sin(T * .9 + i * 2) * .012, b.heading * turn, Math.sin(T * .7 + i) * .02 + (b.n === 'B' ? Math.PI : 0));
                b.rowing = b.roofed ? 0 : turn * (spread < .93 ? 1 : .25);
            }
        }
    }

    /** Superfícies do Convés dos Botes em faixas de 12 m, para caminhar com raycast barato. */
    function walkMesh() {
        const bins = new Map();
        const a = new THREE.Vector3();
        const b = new THREE.Vector3();
        const c = new THREE.Vector3();
        for (const p of parts) {
            if (!['deck', 'white', 'roof', 'teak', 'door', 'buff', 'win_lit', 'win_dim', 'rail'].includes(p.name)) continue;
            const v = p.geometry.attributes.position;
            const idx = p.geometry.index;
            for (let i = 0; i < idx.count; i += 3) {
                a.fromBufferAttribute(v, idx.getX(i)).applyMatrix4(p.matrix);
                b.fromBufferAttribute(v, idx.getX(i + 1)).applyMatrix4(p.matrix);
                c.fromBufferAttribute(v, idx.getX(i + 2)).applyMatrix4(p.matrix);
                if (Math.min(a.y, b.y, c.y) > 21.2 || Math.max(a.y, b.y, c.y) < 18.1) continue;
                for (let k = Math.floor(Math.min(a.z, b.z, c.z) / 12); k <= Math.floor(Math.max(a.z, b.z, c.z) / 12); k++) {
                    if (!bins.has(k)) bins.set(k, []);
                    bins.get(k).push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
                }
            }
        }
        return [...bins.values()].map((l) => {
            const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(l, 3)), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
            m.geometry.computeBoundingSphere();
            return m;
        });
    }

    const api = {
        walkMesh, group, boats, parts, protos, shared, scene: null, get bow() { return bow; }, get stern() { return stern; }, whole,
        update,
        attach(scene) { api.scene = scene; scene.add(group); },
        /** Pose atual do casco que ainda tem lâmpadas acesas (para refletir no mar). */
        lightCenter(out) { return out.set(0, 10, 0).applyMatrix4(group.matrixWorld); }
    };
    return api;
}
