/**
 * ship — casco, superestrutura, luzes, chaminés, quebra e botes.
 * Referencial do modelo: x = bombordo, y = 0 na linha d'água, z = 134,53 − s (s em metros a partir da proa).
 *
 * ship.glb traz o casco e as ferragens de longe; ship-near.glb traz as ferragens de perto em seis trechos (fit_k_0) e chega depois
 * da abertura. `lod(camera)` escolhe o nível por trecho, por bote e por turco. Material `fit`: cor² no vértice, metal e rugosidade no alfa.
 *
 * O navio inteiro é um só conjunto de malhas. Na quebra, duas cópias (materiais clonados, geometria
 * compartilhada) descartam no fragment shader o que está do outro lado de um plano denteado em s ≈ 141 m.
 * A queda das chaminés 1 e 2 é uma rotação no vertex shader em torno da base de cada uma.
 */
import * as THREE from 'three';
import { loadGLB, loadImage, tex, BICUBIC } from './assets.js';
import { BOATS, STATION, boatStation, T_HIT, breakPose, attitude, T_BREAK, power, keys, at } from './history.js';
import { createGrid, pushTriangles } from './collide.js';

export const MID = 134.53;
export const HINGE = new THREE.Vector3(0, -10.4, MID - 141);
const FUNNEL_Z = [75, 111.4, 148.3, 182.8].map((s) => MID - s);
const RAD = Math.PI / 180;

const LM = new Set(['deck', 'white', 'roof', 'hull_white', 'buff']);
const TABLE = {
    hull_black: { c: 0x101114, r: 1, n: ['shell_n', 9.144, .9], rm: ['shell_r', 9.144] }, hull_red: { c: 0x5a1f1a, r: .7, n: ['shell_n', 9.144, .9] }, hull_white: { c: 0xf0ece2, r: .48, n: ['shell_n', 9.144, .7] },
    gold: { c: 0xd8a33f, r: .32, m: .7 }, white: { c: 0xf1ede3, r: .5, n: ['house_n', 4.4, .7] }, deck: { c: 0xffffff, r: .82, t: ['planks_d', 2.03], n: ['planks_n', 2.03, .8] },
    roof: { c: 0xb9b3a4, r: .85 }, buff: { c: 0xc58b48, r: .52, n: ['shell_n', 9.144, .5] }, soot: { c: 0x0d0d0f, r: .8, n: ['shell_n', 9.144, .5] }, void: { c: 0x020203, r: 1 }, wire: { c: 0x15161a, r: .6, m: .3 }, rail: { c: 0xeae7de, r: .45 }
};
const ZONES = [0, 57, 105, 141, 176, 211, 270];         // trechos das ferragens de perto, em s
const PROTO = /^(boat|cutter|collapsible|davit_base|davit_arm)_(\d)$/;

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
const THIN = { wire: .02, rail: .03 };

function patch(m, u, { lm = false, thin = 0, kind = '' } = {}) {
    m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, u);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}\n${FALL}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                #ifdef USE_INSTANCING
                    vShip = (uLocal*instanceMatrix*vec4(position, 1.)).xyz;
                #else
                    vShip = (uLocal*vec4(position, 1.)).xyz;
                    if (uFall.x > 0.) transformed += (uInv*vec4(fallF(fallF(vShip, ${FUNNEL_Z[0].toFixed(2)}, uFall.x), ${FUNNEL_Z[1].toFixed(2)}, uFall.y) - vShip, 0.)).xyz;
                #endif${kind === 'flag' ? `
                { float d = uv1.x, w = uTime*(5. + uv1.y*.3) - d*3.1 + uv1.y; float k = (uWind.x*.5 + .5)*d*uInv[0].x; transformed.x += (sin(w)*.16 + sin(w*1.7 + position.y*9.)*.05 + uWind.y*.7)*k; transformed.y += (cos(w*.8)*.035 - .5*(1. - uWind.x))*k; transformed.z += .75*(1. - uWind.x)*k; }` : ''}`)
            .replace('#include <project_vertex>', thin ? `
                vec4 tv = modelViewMatrix*vec4(transformed, 1.); float need = -tv.z*uPixel*.65;
                transformed += normalize(objectNormal)*max(0., need - ${thin.toFixed(3)})*length(uInv[0].xyz); vThin = clamp(${thin.toFixed(3)}/max(need, 1e-5), .12, 1.);
                #include <project_vertex>` : '#include <project_vertex>')
            .replace('void main() {', (thin ? 'uniform float uPixel; varying float vThin;\n' : '') + 'uniform mat4 uLocal, uInv; uniform float uTime; uniform vec2 uWind;\n' + (kind === 'flag' ? '#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\n' : '') + 'void main() {');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\nuniform float uPower, uGlow; uniform sampler2D uLight; uniform float uLamp;\n${BICUBIC}`)
            .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
                if (uSide != 0. && brk(vShip)*uSide < 0.) discard;${kind === 'glass' ? `
                // de dentro do passeio envidraçado, a janela de fora deixa ver o mar
                if (abs(cameraPosition.x) < 13.2 && cameraPosition.y < 19. && abs(vShip.x) > 12.6 && vShip.y > 15.4 && vShip.y < 18.3 && abs(vShip.z - 33.7) < 33.6) discard;` : ''}`);
        if (thin) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vThin;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= vThin;');
        if (kind === 'glass') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb*vColor.rgb*16.*uPower*uGlow*vec3(1., mix(.62, 1., uPower), mix(.35, 1., uPower));');
        if (kind === 'fit') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'vec4 vc = clamp(vColor, 0., 1.); diffuseColor.rgb *= vc.rgb*vc.rgb;')          // na borda de triângulos finos a cor interpolada passa de 1
            .replace('#include <roughnessmap_fragment>', 'float metalV = step(.4995, vc.a), roughnessFactor = clamp((vc.a - metalV*.5)*2., .05, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalV;');
        if (lm) {
            s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `
                vec2 lt = mix(texture2D(uLight, vLightMapUv), bicubic(uLight, vLightMapUv), smoothstep(1., .4, length(fwidth(vLightMapUv))*float(textureSize(uLight, 0).x))).rg; lt *= lt;
                { float ax = abs(vShip.x), s = 134.53 - vShip.z;                 // passeio envidraçado do Convés A: a luz entra pelas janelas
                  float enc = step(15.2, vShip.y)*step(vShip.y, 18.34)*step(8.3, ax)*step(ax, 14.3)*step(62., s)*smoothstep(150., 138., s);
                  lt.r = max(lt.r, enc*(.12 + .34*smoothstep(8.6, 14., ax))); }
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
    m.customProgramCacheKey = () => `ship${lm ? 1 : 0}${kind}${thin}`;
    return m;
}

/** Recolhimento pelo Carpathia: 2 às 04:10, 12 por último às 08:30; os demais, estimativa. Os de A e B passam para outros botes. */
export const RESCUE = { x: 330, z: -60 };
const PICKUP = { 2: at(15, 4, 10), 1: at(15, 4, 45), 5: at(15, 5, 0), 7: at(15, 5, 10), 9: at(15, 5, 25), 13: at(15, 5, 35), C: at(15, 5, 45), 15: at(15, 5, 55), 3: at(15, 6, 0), 8: at(15, 6, 10), 11: at(15, 6, 20), 16: at(15, 6, 45), 6: at(15, 7, 0), 14: at(15, 7, 15), D: at(15, 7, 15), 10: at(15, 7, 50), 4: at(15, 8, 0), 12: at(15, 8, 30), A: at(15, 4, 30), B: at(15, 5, 30) };

function lidGeometry(L, W, y) {
    const n = 14; const p = []; const ix = [];
    for (let i = 0; i <= n; i++) { const z = (i / n * 2 - 1) * L; const w = W * Math.sqrt(Math.max(0, 1 - Math.abs(z / L) ** 2.6)); const h = y + (z / L) ** 2 * .3; p.push(-w, h, z, w, h, z); if (i) { const a = i * 2 - 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    return g;
}

/** As quatro bandeiras dividem uma textura 2 × 2: recua as UVs 1% dentro do quadro de cada uma para a vizinha não vazar ao longe. */
function inset(g) {
    const uv = g.attributes.uv;
    const done = new Set();
    for (let t = 0; t < g.index.count; t += 3) {
        const v = [0, 1, 2].map((k) => g.index.getX(t + k));
        const mid = (f) => Math.floor(v.reduce((a, k) => a + uv[f](k), 0) / 3 * 2) / 2 + .25;
        const cx = mid('getX');
        const cy = mid('getY');
        for (const k of v) if (!done.has(k)) { done.add(k); uv.setXY(k, cx + (uv.getX(k) - cx) * .98, cy + (uv.getY(k) - cy) * .98); }
    }
}

export async function createShip() {
    const [root, light, solid] = await Promise.all([loadGLB('ship.glb'), loadImage('ship-light.webp'), loadGLB('ship-walk.glb')]);
    light.channel = 1;
    const parts = [];
    const protos = {};                                // { boat: [perto, longe], … }
    const add = (scene) => {
        scene.updateMatrixWorld(true);
        const fresh = [];
        scene.traverse((o) => {
            if (!o.isMesh) return;
            const p = { geometry: o.geometry, matrix: o.matrixWorld.clone(), name: o.material.name, node: o.name };
            const k = PROTO.exec(o.name);
            if (k) (protos[k[1]] ??= [])[+k[2]] = p;
            else { p.zone = /^fit_(\d)_(\d)$/.exec(o.name)?.slice(1).map(Number) ?? (/^glass_/.test(o.name) ? [-1, +o.name.slice(-1)] : null); parts.push(p); fresh.push(p); }
        });
        return fresh;
    };
    add(root);

    const shared = { uPixel: { value: .001 }, uGlow: { value: 1 }, uPower: { value: 1 }, uLamp: { value: 1 }, uLight: { value: light }, uFall: { value: new THREE.Vector4() }, uTime: { value: 0 }, uWind: { value: new THREE.Vector2(1, 0) } };
    const makeMat = (name, side, local, uv1 = false) => {
        const u = { ...shared, uSide: { value: side }, uLocal: { value: local }, uInv: { value: local.clone().invert() } };
        if (name === 'glass') return patch(new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: .07, vertexColors: true, side: THREE.DoubleSide }), u, { kind: 'glass' });
        if (name === 'fit') return patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), u, { kind: 'fit' });
        if (name === 'flag') return patch(new THREE.MeshLambertMaterial({ map: tex('flags_d', 1, true), side: THREE.DoubleSide }), u, { kind: 'flag' });
        const d = TABLE[name] ?? { c: 0x888888, r: .6 };
        const lm = uv1 && LM.has(name);
        const m = new THREE.MeshStandardMaterial({ color: d.c, roughness: d.r, metalness: d.m ?? 0, side: ['wire', 'rail', 'void'].includes(name) ? THREE.FrontSide : THREE.DoubleSide });
        if (d.t) m.map = tex(d.t[0], d.t[1], true);
        if (d.rm) m.roughnessMap = tex(d.rm[0], d.rm[1]);
        if (d.n) { m.normalMap = tex(d.n[0], d.n[1]); m.normalScale.setScalar(d.n[2]); }
        if (lm) m.lightMap = light;
        const thin = THIN[name] ?? 0;
        if (thin) { m.transparent = true; m.side = THREE.FrontSide; }
        return patch(m, u, { lm, thin });
    };

    const zoned = [];                                 // malhas que trocam de nível: [malha, trecho, nível, lado]
    function place(g, list, side) {
        for (const p of list) {
            const [z, l] = p.zone ?? [];
            if (side && z >= 0 && (side > 0 ? ZONES[z] > 150 : ZONES[z + 1] < 132)) continue;     // trecho inteiro do outro lado da quebra
            if (p.node === 'fract' && !side) continue;
            const m = new THREE.Mesh(p.geometry, makeMat(p.name, side, p.matrix, !!p.geometry.attributes.uv1));
            m.name = p.node;
            m.matrixAutoUpdate = false;
            m.matrix.copy(p.matrix);
            if (p.name === 'flag') inset(m.geometry);
            m.castShadow = !['glass', 'wire', 'rail', 'void', 'flag'].includes(p.name) && p.node !== 'fract';
            m.receiveShadow = p.name !== 'glass';
            m.frustumCulled = z >= 0 && !side;
            if (p.zone) { zoned.push([m, z, l, side]); m.visible = l === 1; }
            g.add(m);
        }
        return g;
    }
    const assemble = (side) => place(new THREE.Group(), parts, side);
    const group = new THREE.Group();                 // atitude do casco intacto
    const whole = assemble(0);
    group.add(whole);
    let bow = null;
    let stern = null;

    // ---- botes e turcos
    const I = new THREE.Matrix4();
    const boatMat = makeMat('fit', 0, I);
    const mk = (proto, parent) => {
        const g = new THREE.Group();
        g.userData.proto = proto;
        dress(g, 1);
        parent?.add(g);
        return g;
    };
    const dress = (g, l) => {
        const p = protos[g.userData.proto]?.[l];
        if (!p || g.userData['l' + l]) return;
        const m = new THREE.Mesh(p.geometry, boatMat);
        m.applyMatrix4(p.matrix);
        m.castShadow = m.receiveShadow = true;
        m.visible = l === 1;
        g.userData['l' + l] = m;
        g.add(m);
    };
    const bySection = (s) => (s < 141 ? 'bow' : 'stern');
    const fittings = [];
    const half = (s) => 14.05 - (s > 190 ? (s - 190) * .02 : 0) - (s < 72 ? (72 - s) * .05 : 0);
    const boats = [];
    const lidMat = new THREE.MeshBasicMaterial({ colorWrite: false });
    const lids = { boat: lidGeometry(4.5, 1.3, .82), cutter: lidGeometry(3.8, 1.02, .7), collapsible: lidGeometry(4.1, 1.12, .5) };
    for (const b of BOATS) {
        const s = boatStation(b.n);
        const col = isNaN(+b.n);
        const cut = b.n === '1' || b.n === '2';
        const g = mk(col ? 'collapsible' : cut ? 'cutter' : 'boat', group);
        g.name = 'boat ' + b.n;
        const roofed = b.n === 'A' || b.n === 'B';
        const home = roofed ? new THREE.Vector3(b.side * 4.75, 21.12, MID - 70) : col ? new THREE.Vector3(b.side * 10.6, 18.6, MID - s) : new THREE.Vector3(b.side * (half(s) - (cut ? -.2 : 1.7)), 18.36 + (cut ? 1.2 : .75), MID - s);
        g.position.copy(home);
        const falls = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)), new THREE.LineBasicMaterial({ color: 0x4a412c }));
        falls.frustumCulled = false;
        falls.visible = false;
        group.add(falls);
        // tampa invisível na altura da borda: grava só profundidade, para o mar não aparecer dentro do bote
        const lid = new THREE.Mesh(lids[cut ? 'cutter' : col ? 'collapsible' : 'boat'], lidMat);
        lid.renderOrder = 4;
        lid.visible = false;
        g.add(lid);
        boats.push({ ...b, g, lid, home, s, col, roofed, cut, falls, pick: PICKUP[b.n], load: 0, half: half(s), arms: null, out: new THREE.Vector3(), heading: 0, rowing: 0, afloat: false });
    }
    // turcos Welin: base e braço instanciados por seção (vante e ré se separam na quebra) e por nível
    const davits = {};
    for (const n of Object.keys(STATION)) for (const side of [1, -1]) for (const dz of [-3.9, 3.9]) {
        const sec = bySection(STATION[n]);
        fittings.push({ side, sec, i: (davits[sec] ??= { n: 0, meshes: [], g: new THREE.Group() }).n++, x: side * (half(STATION[n]) - .75), z: MID - STATION[n] + dz, sw: -1, boat: boats.find((x) => x.n === (side < 0 ? n : String(+n + 1))) });
    }
    const dm = new THREE.Matrix4();
    const dr = new THREE.Matrix4();
    function hang(l) {
        for (const d of Object.values(davits)) for (const k of ['davit_base', 'davit_arm']) {
            const p = protos[k]?.[l];
            if (!p || d.meshes.some((m) => m.userData.k === k && m.userData.l === l)) continue;
            const m = new THREE.InstancedMesh(p.geometry, boatMat, d.n);
            m.userData = { k, l, pre: p.matrix };
            m.castShadow = m.receiveShadow = true;
            m.frustumCulled = false;
            m.visible = l === 1;
            d.meshes.push(m); d.g.add(m);
        }
        for (const f of fittings) f.sw = -1;
    }
    hang(1);
    for (const d of Object.values(davits)) group.add(d.g);
    /** Braço do turco: rola sobre a cremalheira (,55 m por radiano) de recolhido (0) a todo para fora (1,12 rad). */
    function swing(f, sw) {
        if (Math.abs(sw - f.sw) < .002) return;
        f.sw = sw;
        const a = 1.12 * sw;
        for (const m of davits[f.sec].meshes) {
            dm.makeTranslation(f.x, 18.36, f.z).multiply(dr.makeScale(f.side, 1, 1));
            if (m.userData.k === 'davit_arm') dm.multiply(dr.makeTranslation(-.3 + .55 * a, .74, 0)).multiply(dr.makeRotationZ(-a)).multiply(dr.makeTranslation(0, -.74, 0));
            m.setMatrixAt(f.i, dm.multiply(m.userData.pre));
            m.instanceMatrix.needsUpdate = true;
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

    function update(T, dt, st = T) {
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
        shared.uTime.value += dt;
        for (const [sec, d] of Object.entries(davits)) { const parent = broken ? (sec === 'bow' ? bow : stern) : group; if (d.g.parent !== parent) parent.add(d.g); }
        for (const f of fittings) { const sw = Math.min(1, Math.max(0, (T - (f.boat.t - 420)) / 150)); swing(f, sw * sw * (3 - 2 * sw)); }
        updateBoats(T, st, broken);
        for (const b of boats) b.g.updateMatrixWorld(true);                   // quem está sentado neles usa a matriz neste mesmo quadro
    }

    const world = new THREE.Vector3();
    const up = new THREE.Vector3();
    /** Calado do bote: a origem do modelo é a quilha, e cada pessoa a bordo afunda o casco um pouco. */
    const draft = (b) => (b.n === 'A' ? -.42 : b.n === 'B' ? .34 : b.col ? -.2 - .1 * b.load : -.16 - .32 * b.load * b.people / 65);
    /**
     * Botes: turcos para fora (7 min antes), descida em ~5 min, depois remam até se afastar.
     * Ficam à deriva até verem o Carpathia; então remam até as portas de boreste dele, na ordem do resgate (04:10 a 08:30).
     */
    function updateBoats(T, st, broken) {
        for (const [i, b] of boats.entries()) {
            const pre = b.t - 420;
            b.falls.visible = false;
            b.lid.visible = false;
            if (T < pre && !(b.roofed && T > b.t)) {
                if (b.g.parent !== group) group.add(b.g);
                b.g.position.copy(b.home);
                b.g.rotation.set(0, 0, 0);
                b.g.visible = !(b.col && !b.roofed && T < at(15, 1, 50));
                b.afloat = false; b.load = 0; b.rowing = 0;
                continue;
            }
            b.g.visible = T < b.pick + 240;
            const swing = Math.min(1, Math.max(0, (T - pre) / 150));
            const sw = swing * swing * (3 - 2 * swing);
            const down = Math.min(1, Math.max(0, (T - b.t) / 300));
            const xOut = b.side * (b.half + 1.9);
            tmp.set(b.home.x + (xOut - b.home.x) * sw, b.home.y + Math.sin(sw * Math.PI) * .5 - .9 * sw, b.home.z);
            const local = world.copy(tmp).applyMatrix4(group.matrixWorld);
            b.load = b.roofed ? 1 : Math.min(1, Math.max(0, (T - pre - 150) / 250));
            const drop = b.roofed ? 0 : Math.max(0, local.y - draft(b));
            if (down < 1 && !b.roofed) {
                if (b.g.parent !== api.scene) api.scene.add(b.g);
                // os marinheiros soltam as talhas aos trancos, uma ponta de cada vez
                const jerk = down > 0 ? Math.sin(T * 1.9 + i) * .035 : 0;
                b.g.position.set(local.x, local.y - drop * down + Math.abs(jerk) * .5, local.z);
                b.g.rotation.set(Math.sin(st * .7 + i) * .01 + jerk, 0, Math.sin(st * .5 + i) * .012);
                b.falls.visible = sw > .9;
                if (b.falls.parent !== api.scene) api.scene.add(b.falls);
                const pa = b.falls.geometry.attributes.position;
                for (let k = 0; k < 2; k++) {
                    const dz = (k ? 1 : -1) * (b.cut ? 3.2 : 3.9);
                    up.set(xOut, 20.9, b.home.z + dz).applyMatrix4(group.matrixWorld);
                    pa.setXYZ(k * 2, up.x, up.y, up.z);
                    pa.setXYZ(k * 2 + 1, b.g.position.x, b.g.position.y + .9, b.g.position.z + dz);
                }
                pa.needsUpdate = true;
                b.afloat = false; b.rowing = 0;
            } else {
                if (b.g.parent !== api.scene) api.scene.add(b.g);
                b.afloat = true;
                const s = T - b.t - (b.roofed ? 0 : 300);
                const away = b.roofed ? 6 + Math.min(40, s * .05) : 130 + (i * 37) % 170;
                const spread = 1 - Math.exp(-Math.max(0, s) / (b.roofed ? 900 : 700));
                const ang = b.side * (Math.PI / 2 + ((i * 1.7) % 1.4 - .7));
                const x0 = b.side * (b.half + 2.2);
                let x = x0 + Math.sin(ang) * away * spread;
                let z = b.home.z + Math.cos(ang) * away * spread * 1.4;
                b.heading = Math.atan2(Math.sin(ang), Math.cos(ang) * 1.4);
                let turn = Math.min(1, Math.max(0, s / 90));
                let head = b.heading * turn;
                let row = b.roofed ? 0 : turn * (spread < .93 ? 1 : .35 * Math.max(0, Math.sin(T / 47 + i * 2.1)));
                // rumo ao Carpathia
                const lap = 1500; const k = (T - b.pick + lap) / lap;
                if (k > 0 && !b.roofed) {
                    const u = Math.min(1, k); const e2 = u * u * (3 - 2 * u);
                    const tx = RESCUE.x - 13.5; const tz = RESCUE.z + ((i % 4) - 1.5) * 13;
                    const hx = tx - x; const hz = tz - z;
                    x += hx * e2; z += hz * e2;
                    const to = Math.atan2(hx, hz); const w = Math.min(1, k * 12);
                    head += Math.atan2(Math.sin(to - head), Math.cos(to - head)) * w;
                    if (u > .985) head = 0;
                    row = u < .985 ? 1 : 0;
                }
                if (b.roofed && T > b.pick - 600) b.g.visible = T < b.pick;
                b.g.position.set(x, draft(b) + Math.sin(st * .8 + i) * .04, z);
                b.g.rotation.set(Math.sin(st * .9 + i * 2) * .012, head, Math.sin(st * .7 + i) * .02 + (b.n === 'B' ? Math.PI : 0), 'YXZ');
                b.rowing = row;
                b.speed = row * .9;
                b.lid.visible = b.n !== 'B' && b.n !== 'A';
            }
        }
    }

    /** Colisão de quem anda por fora: conveses, paredes, guardas, ferragens e escadas (em rampa), do poço de proa ao tombadilho. */
    function walkMesh() {
        const soup = [];
        solid.updateMatrixWorld(true);
        solid.traverse((o) => { if (o.isMesh) pushTriangles(soup, o.geometry, o.matrixWorld.elements); });
        return createGrid(new Float32Array(soup), 1);
    }

    let near = null;
    /** Ferragens de perto e interior da fratura (5 MB): chamar depois da abertura; a quebra espera por elas. */
    function loadNear() {
        return near ??= loadGLB('ship-near.glb', true).then((r) => {
            const fresh = add(r);
            place(whole, fresh, 0);
            if (bow) { place(bow, fresh, 1); place(stern, fresh, -1); }
            for (const b of boats) dress(b.g, 0);
            hang(0);
            api.near = true;
        });
    }

    const eye = new THREE.Vector3();
    const inv = new THREE.Matrix4();
    /** Nível de detalhe por distância. `reach` = metros até onde vale o detalhe de perto (0 desliga). */
    function lod(camera, reach = 70) {
        const k = reach * Math.min(3, .55 / Math.tan(camera.fov * RAD / 2));                   // teleobjetiva enxerga mais longe
        camera.getWorldPosition(eye);
        const frame = whole.visible ? group : eye.z > 0 && bow?.visible ? bow : stern ?? group;
        up.copy(eye).applyMatrix4(inv.copy(frame.matrixWorld).invert());
        const s = MID - up.z;
        const side = Math.max(0, Math.abs(up.x) - 14, up.y - 34, -up.y - 6);
        const far = (a, b) => Math.hypot(Math.max(0, a - s, s - b), side);
        const on = (a, b) => !!api.near && far(a, b) < k;
        for (const [m, z, l] of zoned) m.visible = (z < 0 ? on(0, 270) : on(ZONES[z], ZONES[z + 1])) === (l === 0);
        for (const [sec, d] of Object.entries(davits)) { const n = on(sec === 'bow' ? 64 : 164, sec === 'bow' ? 105 : 203); for (const m of d.meshes) m.visible = (n && far(sec === 'bow' ? 64 : 164, sec === 'bow' ? 105 : 203) < k * .7) === (m.userData.l === 0); }
        for (const b of boats) { const n = !!api.near && b.g.getWorldPosition(world).distanceTo(eye) < k * .5; b.g.userData.l1.visible = !n; if (b.g.userData.l0) b.g.userData.l0.visible = n; }
    }

    const api = {
        walkMesh, loadNear, lod, near: false, group, boats, parts, protos, shared, scene: null, get bow() { return bow; }, get stern() { return stern; }, whole,
        update,
        attach(scene) { api.scene = scene; scene.add(group); },
        /** Pose atual do casco que ainda tem lâmpadas acesas (para refletir no mar). */
        lightCenter(out) { return out.set(0, 10, 0).applyMatrix4(group.matrixWorld); }
    };
    return api;
}
