/**
 * interior — cômodos com iluminação global assada em Cycles.
 *
 * Irradiância E: lightmap (s_), cor de vértice (v_) ou harmônico L1 por instância (p_), em raiz quadrada
 * para ganhar precisão nos escuros: E = (texel)² · escala. A luz difusa vem só daí; o mapa de ambiente,
 * capturado no próprio cômodo, entra apenas no reflexo especular, atenuado pela irradiância local.
 */
import * as THREE from 'three';
import { loadGLB, loadJSON, loadImage, tex, BICUBIC } from './assets.js?v=8';
import { glowTex } from './fx.js?v=8';
import { createGrid, pushTriangles } from './collide.js?v=8';
import { buildLift } from './lift.js?v=8';
import { createFlood, soak, outlook, roomLight, SEA } from './flood.js?v=8';
import { createExtras } from './extras.js?v=8';
import { NIGHTS } from './nights.js?v=8';
import { T_HIT, T_SINK } from './history.js?v=8';

const EYE = 1.64;
/**
 * Passo de jogo em primeira pessoa, em m/s e m/s²: o chão freia por atrito, a aceleração só soma velocidade
 * na direção desejada até o limite dela, e no ar o controle é mínimo. Degrau de até 0,48 m sobe sozinho.
 */
const MOVE = { walk: 3.5, run: 6.6, sneak: 1.7, accel: 9, air: 1.2, friction: 8, stop: 1.6, jump: 3.25, gravity: 9.81, step: .36, radius: .3 };
const CHUNK = THREE.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\( geometryNormal \);/, '');

export const ROOMS = {
    staircase: { name: 'Grande Escadaria', deck: 'Convés A e dos Botes · 1ª classe' },
    reception: { name: 'Sala de Recepção', deck: 'Convés D · 1ª classe' },
    dining: { name: 'Salão de Jantar', deck: 'Convés D · 1ª classe' },
    lounge: { name: 'Lounge', deck: 'Convés A · 1ª classe' },
    smoking: { name: 'Salão de Fumar', deck: 'Convés A · 1ª classe' },
    writing: { name: 'Salão de Leitura', deck: 'Convés A · 1ª classe' },
    restaurant: { name: 'Restaurante à la carte', deck: 'Convés B · 1ª classe' },
    cafe: { name: 'Café Parisien', deck: 'Convés B · 1ª classe' },
    suite: { name: 'Suíte B-52', deck: 'Convés B · 1ª classe' },
    gym: { name: 'Ginásio', deck: 'Convés dos Botes' },
    turkish: { name: 'Banho Turco', deck: 'Convés F' },
    pool: { name: 'Piscina', deck: 'Convés F' },
    third: { name: 'Cabine de 3ª classe', deck: 'Convés F · proa' },
    second: { name: 'Biblioteca', deck: 'Convés C · 2ª classe' },
    general: { name: 'Salão geral', deck: 'Convés C, na popa · 3ª classe' },
    scotland: { name: 'Scotland Road', deck: 'Convés E · tripulação e 3ª classe' },
    marconi: { name: 'Sala Marconi', deck: 'Convés dos Botes' },
    bridge: { name: 'Ponte de comando', deck: 'Convés dos Botes' },
    boiler: { name: 'Sala de Caldeiras 6', deck: 'Porão' },
    engine: { name: 'Praça de Máquinas', deck: 'Porão' },
    mail: { name: 'Sala do Correio', deck: 'Convés G, na proa' },
    elevator: { name: 'Elevador', deck: '1ª classe · Conveses A a E' },
    deck: { name: 'Convés dos Botes', deck: 'Ao ar livre · 1ª e 2ª classe' },
    promenade: { name: 'Passeio do Convés A', deck: 'Ao ar livre · 1ª classe' },
    bow: { name: 'Castelo de proa', deck: 'Ao ar livre · tripulação' },
    well: { name: 'Poço de proa', deck: 'Ao ar livre · 3ª classe' },
    aftwell: { name: 'Poço de ré', deck: 'Ao ar livre · 3ª classe' },
    stern: { name: 'Tombadilho, na popa', deck: 'Ao ar livre · 3ª classe' }
};

/** Passagens que mudam de destino ou nome no passeio. */
const REROUTE = {
    reception: { turkish: { to: 'elevator', level: 'D', label: 'Elevador · Conveses A a E', out: Math.PI }, pool: { label: 'Escada · Piscina e Banho Turco' } },
    staircase: { elevator: { level: 'A' } }
};

/** Trechos GLSL por tipo de luz assada: leitura, declarações do vértice, corpo do vértice e declarações do fragmento. */
const BAKED = {
    s: {
        read: 'vec3 bk = bicubic(uLM, vBk).rgb; bk = bk*bk*uScale;',
        vdecl: 'attribute vec2 uv1; varying vec2 vBk;', vbody: 'vBk = uv1;', fdecl: 'uniform sampler2D uLM; varying vec2 vBk;' + BICUBIC
    },
    v: {
        read: 'vec3 bk = vBk*vBk*uScale;',
        vdecl: 'attribute vec3 color; varying vec3 vBk;', vbody: 'vBk = color.rgb;', fdecl: 'varying vec3 vBk;'
    },
    p: {
        read: 'vec3 bn = inverseTransformDirection(normal, viewMatrix); vec3 bk = max(vec3(0.), vL0*max(.12, 1.+dot(bn, vL1)))*vAo*vAo;',
        vdecl: 'attribute vec3 color, iL0, iL1; varying vec3 vL0, vL1; varying float vAo;', vbody: 'vL0 = iL0; vL1 = iL1; vAo = color.r;', fdecl: 'varying vec3 vL0, vL1; varying float vAo;'
    }
};

export function createInterior(renderer, { tier = 'high', people = null } = {}) {
    let table = null;
    const clock = { value: 0 };
    const camera = new THREE.PerspectiveCamera(68, 1, .06, 160);
    const cache = new Map();
    const pmrem = new THREE.PMREMGenerator(renderer);
    let room = null;
    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3();
    let yaw = 0;
    let pitch = 0;
    let bob = 0;
    let feet = 0;
    let fall = 0;
    let dip = 0;
    let crouch = 0;
    let grounded = true;
    let seat = null;                                                          // assento em uso
    let base = 0;                                                             // altura do último piso firme
    const safe = new THREE.Vector3();

    function material(name, kind, r) {
        const d = table[name] ?? { c: 'cccccc', r: .6 };
        const s = d.s ?? 1;
        const base = { color: new THREE.Color('#' + (d.c ?? 'ffffff')), side: d.ds ? THREE.DoubleSide : THREE.FrontSide };
        if (d.t && r.maps.has(d.t + '_d')) base.map = tex(d.t + '_d', s, true);
        if (d.cut) { base.alphaTest = .45; base.alphaToCoverage = true; }
        if (d.e && !d.r) {
            const glow = new THREE.MeshBasicMaterial(base);
            glow.color.multiplyScalar(d.e);
            const view = name === 'sea_view' || name === 'daylight';
            const hot = name === 'fire' || (name === 'ember' && r.id === 'boiler');              // nas lareiras elétricas a brasa é lâmpada
            glow.onBeforeCompile = view ? outlook : (sh) => soak(sh, hot);
            glow.customProgramCacheKey = () => (view ? 'view' : hot ? 'hot' : 'glow');
            if (!view && !hot) r.glow.push([glow, glow.color.clone()]);
            return glow;
        }
        const m = new THREE.MeshStandardMaterial({ ...base, roughness: d.r ?? .6, metalness: d.arm ? 1 : d.m ?? 0 });
        if (d.t && r.maps.has(d.t + '_n')) {
            m.normalMap = tex(d.t + '_n', s);
            m.normalScale.setScalar(d.n ?? .6);
        }
        if (d.t && r.maps.has(d.t + '_r')) {
            m.roughnessMap = tex(d.t + '_r', s);
            if (d.arm) { m.metalnessMap = m.roughnessMap; m.roughness = 1; } else m.roughness = Math.min(1, (d.r ?? .6) * 1.35);
        }
        if (d.g) { m.transparent = true; m.opacity = d.g; m.depthWrite = false; }
        const glsl = BAKED[kind];
        const glass = m.userData.mirror = name === 'mirror';                                     // espelho devolve a sala inteira, mesmo num canto escuro
        m.onBeforeCompile = (sh) => {
            sh.uniforms.uScale = r.uScale;
            sh.uniforms.uAvg = r.uAvg;
            sh.uniforms.uLM = { value: r.light };
            sh.uniforms.uPower = r.uPower;
            sh.uniforms.uTint = SEA.uTint;
            sh.uniforms.uDark = SEA.uDark;
            sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${glsl.vdecl}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${glsl.vbody}`);
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uScale, uTint; uniform float uAvg, uPower, uDark; ${glsl.fdecl}`)
                .replace('#include <lights_fragment_maps>', `${CHUNK}\n${glsl.read}\nif (uDark > 0.) bk = mix(bk, vec3(uAvg*pow(dot(bk, vec3(.33))/uAvg + 1e-4, .3)), uDark);
bk *= uPower*uTint;\nirradiance += bk*3.14159;\n${glass ? '' : 'radiance *= clamp(dot(bk, vec3(.33))/uAvg, mix(.12, .5, metalnessFactor), 1.4);'}\nradiance *= mix(vec3(1.), uTint*.35, uDark);`)
                .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(.25, .6, .15)))*vec3(.82, 1., 1.16), uDark*.6);\n#include <opaque_fragment>');  // no escuro o olho quase não vê cor
            soak(sh);
        };
        m.customProgramCacheKey = () => 'baked' + kind + glass;
        if (name === 'water') ripple(m);
        return m;
    }

    /** Água da piscina: soma de senoides perturba a normal; o reflexo fica forte só em ângulo rasante (Fresnel). */
    function ripple(m) {
        const base = m.onBeforeCompile;
        m.opacity = .26;
        m.onBeforeCompile = (sh) => {
            base(sh);
            sh.uniforms.uTime = clock;
            sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPool;')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = (modelMatrix*vec4(position, 1.)).xyz;');
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vPool;')
                .replace('#include <normal_fragment_maps>', `vec2 slope = vec2(0.);
for (int i = 0; i < 9; i++) {
    float f = float(i), a = f*2.4, k = 5.+f*3.7;
    vec2 d = vec2(cos(a), sin(a));
    slope += d*cos(dot(vPool.xz, d)*k + uTime*sqrt(9.8*k)*.55 + f*1.7)*.026/(1.+f*.12);
}
normal = normalize((viewMatrix*vec4(-slope.x, 1., -slope.y, 0.)).xyz);`)
                .replace('#include <opaque_fragment>', `diffuseColor.a = mix(diffuseColor.a, 1., pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 4.));
#include <opaque_fragment>`);
        };
        m.customProgramCacheKey = () => 'pool';
    }

    async function build(id) {
        table ??= await loadJSON('mats.json');
        if (id === 'elevator') return elevator();
        const [root, light, meta, maps, doors] = await Promise.all([loadGLB(`rooms/${id}.glb`), loadImage(`rooms/${id}.webp`), loadJSON(`rooms/${id}.json`), loadJSON('tex/index.json'), hinges(id)]);
        for (const p of meta.portals) Object.assign(p, REROUTE[id]?.[p.to]);
        light.anisotropy = 1;
        light.generateMipmaps = false;
        light.minFilter = THREE.LinearFilter;
        const r = shell(id, meta, light, maps);
        const soup = [];
        const get = palette(r);
        root.updateMatrixWorld(true);
        const protos = {};
        root.traverse((node) => {
            if (!node.isMesh) return;
            const n = /^(s_|v_|p_|col)/.test(node.name) ? node.name : node.parent?.name ?? '';
            if (n.startsWith('col')) {
                pushTriangles(soup, node.geometry, node.matrixWorld.elements);
            } else if (n.startsWith('p_')) {
                const [proto, mt] = n.slice(2).split('__');
                (protos[proto] ??= []).push({ geometry: node.geometry, matrix: node.matrixWorld.clone(), mt });
            } else {
                const m = new THREE.Mesh(node.geometry, get(n.slice(2), n[0]));
                m.name = n.slice(2);
                m.applyMatrix4(node.matrixWorld);
                if (m.material.transparent) m.renderOrder = 4;
                r.scene.add(m);
            }
        });
        r.col = createGrid(new Float32Array(soup));
        const mtx = new THREE.Matrix4();
        for (const [proto, list] of Object.entries(meta.inst)) {
            const count = list.m.length / 16;
            const set = r.sets[proto] = { parts: [], rest: Array.from({ length: count }, (_, i) => new THREE.Matrix4().fromArray(list.m, i * 16)) };
            for (const part of protos[proto] ?? []) {
                const g = part.geometry.clone();
                const L0 = new Float32Array(count * 3);
                const L1 = new Float32Array(count * 3);
                for (let i = 0; i < count; i++) {
                    L0.set(list.l.slice(i * 6, i * 6 + 3), i * 3);
                    L1.set(list.l.slice(i * 6 + 3, i * 6 + 6), i * 3);
                }
                g.setAttribute('iL0', new THREE.InstancedBufferAttribute(L0, 3));
                g.setAttribute('iL1', new THREE.InstancedBufferAttribute(L1, 3));
                const im = new THREE.InstancedMesh(g, get(part.mt, 'p'), count);
                for (let i = 0; i < count; i++) im.setMatrixAt(i, mtx.fromArray(list.m, i * 16).multiply(part.matrix));
                if (im.material.transparent) im.renderOrder = 4;
                im.name = proto;
                im.computeBoundingSphere();
                set.parts.push({ im, part: part.matrix });
                r.scene.add(im);
            }
        }
        const bulbs = meta.lamps.filter((l) => l[4] !== 'ff9a4c');              // o clarão das fornalhas não tem lâmpada para brilhar
        if (bulbs.length) {
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(bulbs.flatMap((l) => l.slice(0, 3)), 3));
            r.halo = new THREE.Points(g, new THREE.PointsMaterial({ size: .55, map: glowTex(), color: new THREE.Color(.42, .3, .17), transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending }));
            r.halo.renderOrder = 6;
            r.scene.add(r.halo);
        }
        const ring = new THREE.RingGeometry(.3, .36, 40).rotateX(-Math.PI / 2);
        const dot = new THREE.CircleGeometry(.09, 24).rotateX(-Math.PI / 2);
        for (const portal of meta.portals) {
            const [x, y, z] = portal.p;
            const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.15, .62), transparent: true, opacity: .55, depthWrite: false });
            const group = new THREE.Group();
            group.add(new THREE.Mesh(ring, mat), new THREE.Mesh(dot, mat));
            group.position.set(x, y + .02, z);
            r.scene.add(group);
            r.marks.push({ group, mat, portal, x, y, z });
        }
        for (const o of doors.list) hang(r, get, doors.leaves, o);
        reflect(r);
        return r;
    }

    /** Cômodo vazio: cena, uniformes da luz assada e estado. */
    function shell(id, meta, light, maps) {
        return { id, meta, light, maps: new Set(maps), scene: new THREE.Scene(), uScale: { value: new THREE.Vector3().setScalar(meta.scale) }, uAvg: { value: .35 }, uPower: { value: 1 }, power: 1, glow: [], col: null, marks: [], doors: [], sets: {}, flood: null };
    }
    function palette(r) {
        const mats = new Map();
        return (n, k) => {
            const key = k + n;
            if (!mats.has(key)) mats.set(key, material(n, k, r));
            return mats.get(key);
        };
    }
    async function elevator() {
        const maps = await loadJSON('tex/index.json');
        const r = shell('elevator', { scale: 1 }, null, maps);
        await buildLift(r, (scale) => {
            const lit = { ...r, uScale: { value: new THREE.Vector3().setScalar(scale) } };
            return { get: palette(lit) };
        });
        reflect(r);
        return r;
    }

    /** Folhas de porta (doors.glb), compartilhadas por todos os cômodos, e os vãos deste (doors.json). */
    let leaves = null;
    async function hinges(id) {
        leaves ??= Promise.all([loadGLB('doors.glb'), loadJSON('doors.json')]).then(([root, list]) => {
            const by = {};
            root.updateMatrixWorld(true);
            root.traverse((node) => {
                if (!node.isMesh) return;
                const [name, mt] = (node.name.includes('__') ? node.name : node.parent.name).split('__');
                const box = (node.geometry.boundingBox ?? (node.geometry.computeBoundingBox(), node.geometry.boundingBox)).clone().applyMatrix4(node.matrixWorld);
                const leaf = by[name] ??= { parts: [], w: 0, h: 0 };
                leaf.parts.push({ geometry: node.geometry, matrix: node.matrixWorld.clone(), mt });
                leaf.w = Math.max(leaf.w, box.max.x, -box.min.x);
                leaf.h = Math.max(leaf.h, box.max.y);
            });
            return { by, list };
        }).catch(() => ({ by: {}, list: {} }));
        const l = await leaves;
        return { leaves: l.by, list: l.list[id] ?? [] };
    }
    /** Pendura uma porta: uma ou duas folhas, com a dobradiça na origem de cada uma. */
    function hang(r, get, by, o) {
        const frame = new THREE.Group();
        frame.position.set(...o.p);
        frame.rotation.y = o.yaw;
        r.scene.add(frame);
        const door = { portal: o.portal, k: 0, to: 0, leaves: [] };
        for (const side of o.leaves > 1 ? ['e', 'd'] : ['e']) {
            const leaf = by[`porta_${o.type}_${side}`];
            if (!leaf) return;
            const s = side === 'e' ? 1 : -1;
            const pivot = new THREE.Group();
            pivot.position.x = -s * o.w / 2;
            pivot.scale.set(o.w / o.leaves / leaf.w, o.h / leaf.h, 1);
            for (const part of leaf.parts) {
                const g = new THREE.BufferGeometry();
                g.setIndex(part.geometry.index);
                for (const [k, a] of Object.entries(part.geometry.attributes)) g.setAttribute(k, a);
                const l = o.l ?? [.3, .3, .3, 0, 0, 0];
                g.setAttribute('iL0', new THREE.InstancedBufferAttribute(new Float32Array(l.slice(0, 3)), 3));
                g.setAttribute('iL1', new THREE.InstancedBufferAttribute(new Float32Array(l.slice(3, 6)), 3));
                const m = new THREE.InstancedMesh(g, get(part.mt, 'p'), 1);
                m.setMatrixAt(0, part.matrix);
                m.frustumCulled = false;
                if (m.material.transparent) m.renderOrder = 4;
                pivot.add(m);
            }
            frame.add(pivot);
            door.leaves.push({ pivot, s });
        }
        r.doors.push(door);
    }
    function swing(r, dt) {
        for (const d of r.doors ?? []) {
            if (d.k === d.to) continue;
            d.k = d.to > d.k ? Math.min(d.to, d.k + dt / (d.fast ? .22 : .75)) : Math.max(d.to, d.k - dt / 1.1);
            const a = d.k * d.k * (3 - 2 * d.k) * 1.5;
            for (const { pivot, s } of d.leaves) pivot.rotation.y = s * a;
        }
        for (const d of r.doors ?? []) if (d.set) { d.set = false; for (const { pivot, s } of d.leaves) pivot.rotation.y = s * 1.5; }
    }

    const dim = new THREE.MeshBasicMaterial({ color: 0x32180e });
    /** Sonda de reflexão no ponto de partida. */
    function reflect(r) {
        const [sx, sy, sz] = r.meta.spawn;
        const target = new THREE.WebGLCubeRenderTarget(tier === 'low' ? 128 : 256, { type: THREE.HalfFloatType, generateMipmaps: false });
        const cube = new THREE.CubeCamera(.1, 120, target);
        cube.position.set(sx, sy + 1.9, sz);
        r.probe = () => {
            for (const k of r.marks) k.group.visible = false;
            // espelho de frente para espelho: na primeira volta eles entram como vidro escuro, na segunda já refletem a sala
            const mirrors = [];
            r.scene.traverse((o) => { if (o.isMesh && o.material.userData.mirror) mirrors.push([o, o.material]); });
            for (let bounce = 0; bounce < (mirrors.length ? 2 : 1); bounce++) {
                for (const [o, m] of mirrors) o.material = bounce ? m : dim;
                cube.update(renderer, r.scene);
                const old = r.scene.environment;
                r.scene.environment = pmrem.fromCubemap(target.texture).texture;
                old?.dispose();
            }
            for (const k of r.marks) k.group.visible = true;
            target.dispose();
            r.probe = null;
        };
    }

    function load(id) {
        if (!cache.has(id)) {
            const job = build(id);
            cache.set(id, job);
            job.catch(() => cache.delete(id));
        }
        return cache.get(id);
    }

    const ray = new THREE.Raycaster();
    const from = new THREE.Vector3();
    function floor(x, y, z, col) {
        return col.cast(x, y + .75, z, 0, -1, 0, 3.6)?.y ?? null;
    }
    const best = new THREE.Vector3();
    /** Folga até a parede na direção unitária (dx, dz) e normal horizontal do obstáculo, medidas em até três alturas e cinco ângulos. */
    function probe(dx, dz, len, col, tall) {
        let gap = Infinity;
        for (const h of tall ? [.52, 1.05, 1.6] : [.52, .95]) {
            for (const a of [0, -.5, .5, -1, 1]) {
                const c = Math.cos(a);
                const s = Math.sin(a);
                const rx = dx * c - dz * s;
                const rz = dx * s + dz * c;
                const hit = col.cast(pos.x, feet + h, pos.z, rx, 0, rz, (MOVE.radius + .02) / Math.max(.55, c) + len);
                if (!hit) continue;
                const l = Math.hypot(hit.nx, hit.nz);
                if (l < .2) continue;
                const g = hit.t * -(hit.nx * rx + hit.nz * rz) / l - MOVE.radius;
                if (g < gap) { gap = g; best.set(hit.nx / l, 0, hit.nz / l); }
            }
        }
        return gap;
    }
    /** Anda deslizando pelas paredes: a cada contato, tira da velocidade a parte que entra no obstáculo. */
    function slide(dt, col, tall) {
        let left = dt;
        for (let i = 0; i < 6 && left > 1e-4; i++) {
            const sp = Math.hypot(vel.x, vel.z);
            if (sp < .02) return;
            const t = Math.min(left, .16 / sp);
            const ux = vel.x / sp;
            const uz = vel.z / sp;
            const gap = probe(ux, uz, sp * t, col, tall);
            const into = -(vel.x * best.x + vel.z * best.z);
            if (into > 0 && gap < into * t) {
                const k = into - Math.max(0, gap - .005) / t;
                vel.x += best.x * k;
                vel.z += best.z * k;
                if (gap < 0) { pos.x -= best.x * Math.max(gap, -.05); pos.z -= best.z * Math.max(gap, -.05); }
                if (k > .01 && i < 3) continue;                                    // mede de novo na direção desviada (cantos)
                if (k > .01) { vel.x = vel.z = 0; return; }
            }
            const nx = pos.x + vel.x * t;
            const nz = pos.z + vel.z * t;
            const y = floor(nx, feet, nz, col);
            const drop = 1.15 + feet - base;                                      // ninguém pula por cima da amurada para o vazio
            if (y !== null && y < feet + MOVE.step && y > feet - drop) { pos.x = nx; pos.z = nz; } else {
                // beirada: tenta cada eixo antes de parar
                const yx = floor(nx, feet, pos.z, col);
                const yz = floor(pos.x, feet, nz, col);
                if (yx !== null && Math.abs(yx - feet) < MOVE.step) { pos.x = nx; vel.z = 0; } else if (yz !== null && Math.abs(yz - feet) < MOVE.step) { pos.z = nz; vel.x = 0; } else { vel.x = vel.z = 0; return; }
            }
            left -= t;
        }
    }

    /** Cômodo externo (Convés dos Botes): só colisão e passagens; quem desenha é a cena da viagem. */
    function setOutdoor(r) { cache.set(r.id, Promise.resolve(r)); }

    const ndc = new THREE.Vector2();
    /** Toque na tela: devolve o ponto do chão ou a passagem sob o dedo. */
    function pick(x, y, cam = camera, inverse = null) {
        ray.setFromCamera(ndc.set(x, y), cam);
        if (inverse) { ray.ray.applyMatrix4(inverse); }
        const o = ray.ray.origin;
        const d = ray.ray.direction;
        const hit = room.col.cast(o.x, o.y, o.z, d.x, d.y, d.z, 60);
        if (!hit) return null;
        let near = null;
        for (const mark of room.marks) {
            const q = Math.hypot(mark.x - hit.x, mark.z - hit.z);
            if (Math.abs(mark.y - hit.y) < 2.4 && q < 1 && (!near || q < near.q)) near = { q, mark };
        }
        const p = new THREE.Vector3(hit.x, hit.y, hit.z);
        if (Math.abs(hit.ny) < .5) p.addScaledVector(d, -.5);
        return { point: near ? new THREE.Vector3(near.mark.x, near.mark.y, near.mark.z) : p, portal: near?.mark.portal ?? null };
    }

    /** Chegada pelo elevador: em frente à porta dele, de costas para o poço. */
    function beside(r) {
        const p = r.meta.portals.find((q) => q.to === 'elevator');
        return p && [p.p[0], p.p[1], p.p[2], p.out ?? 0];
    }
    /** spawn: [x, y, z, yaw], 'lift' ou nada (ponto de partida do cômodo). */
    async function enter(id, spawn) {
        const r = await load(id);
        const s = Array.isArray(spawn) ? spawn : (spawn === 'lift' && beside(r)) || r.meta.spawn;
        room = r;
        seat = null;
        flare = 0;
        r.lamp = 1;
        afloat = 0;
        if (r.uPower && r.power !== 1) power(1);
        pos.set(s[0], s[1], s[2]);
        feet = floor(s[0], s[1], s[2], r.col) ?? s[1];
        yaw = s[3] ?? 0;
        pitch = 0;
        vel.set(0, 0, 0);
        fall = dip = crouch = 0;
        grounded = true;
        base = feet;
        safe.set(pos.x, feet, pos.z);
        return r;
    }

    /** Câmera de quem está sentado: desliza até o assento, vira para a frente dele e segue o balanço do aparelho. */
    function seated(input, dt) {
        const k = 1 - Math.pow(1 - Math.min(1, seat.t / .7), 3);
        if (seat.turn) { const d = seat.turn * Math.min(1, dt * 6); yaw += d; seat.turn -= d; if (Math.abs(seat.turn) < .01) seat.turn = 0; }
        const [up, ahead, tilt, hz] = seat.swing ?? [.003, 0, 0, .22];
        const a = seat.t * hz * Math.PI * 2;
        const go = Math.sin(a) * ahead * k;
        const at = from.set(seat.x + Math.sin(seat.yaw) * go, seat.y + Math.sin(a + 1.2) * up * k, seat.z + Math.cos(seat.yaw) * go);
        camera.position.lerpVectors(seat.from, at, k);
        const p = pitch + Math.sin(a + .6) * tilt * k;
        camera.up.set(0, 1, 0);
        camera.lookAt(camera.position.x + Math.sin(yaw) * Math.cos(p), camera.position.y + Math.sin(p), camera.position.z + Math.cos(yaw) * Math.cos(p));
        incline(0);
        for (const mark of room.marks) mark.mat.opacity = .3;
        return { portal: null, note: null, moving: 0, landed: 0, seated: true };
    }

    /** input: {x, z} no plano local (−1…1), {dx, dy} giro em radianos, run, crouch, jump. yaw 0 olha para +z; esquerda = +x. */
    function update(dt, input, t) {
        clock.value += dt;
        if (!room) return null;
        yaw -= input.dx;
        pitch = Math.max(-1.45, Math.min(1.45, pitch - input.dy));
        dt = Math.min(dt, .06);
        room.tick?.(dt);
        swing(room, dt);
        if (flare > 0) { flare = Math.max(0, flare - dt * .8); power(1 + flare * .9); }
        if (seat) {
            seat.t += dt;
            if (seat.t > .5 && (Math.abs(input.x) + Math.abs(input.z) > .3 || input.jump)) seat = null; else return seated(input, dt);
        }
        const s = Math.sin(yaw);
        const c = Math.cos(yaw);
        const low = !!input.crouch;
        const amount = Math.min(1, Math.hypot(input.x, input.z));
        const sunk = flood.depth(from.set(pos.x, feet, pos.z));                    // água até onde, a partir do piso
        const want = (low ? MOVE.sneak : input.run ? MOVE.run : MOVE.walk) * amount * (1 - .62 * Math.min(1, Math.max(0, sunk) / 1.2));
        const sp = Math.hypot(vel.x, vel.z);
        if (grounded && sp > 0) { const k = Math.max(0, sp - Math.max(sp, MOVE.stop) * MOVE.friction * dt) / sp; vel.x *= k; vel.z *= k; }
        if (amount > .01) {
            const wx = (s * input.z - c * input.x) / amount;
            const wz = (c * input.z + s * input.x) / amount;
            const add = want - (vel.x * wx + vel.z * wz);
            if (add > 0) { const k = Math.min(add, (grounded ? MOVE.accel : MOVE.air) * dt * want + (grounded ? MOVE.friction * Math.min(sp, want) * dt : 0)); vel.x += wx * k; vel.z += wz * k; }
        }
        const cur = Math.hypot(vel.x, vel.z);
        const cap = Math.max(want, sp);
        if (grounded && cur > cap) { vel.x *= cap / cur; vel.z *= cap / cur; }           // raspar na parede não acelera
        const steep = Math.hypot(flood.up.x, flood.up.z);
        if (grounded && steep > .14) { const k = Math.min(1, (steep - .14) * 4) * 2.4 * dt; vel.x -= flood.up.x * k / steep; vel.z -= flood.up.z * k / steep; }
        if (input.jump && grounded && dt) { fall = MOVE.jump; grounded = false; }
        slide(dt, room.col, !low);
        const y = floor(pos.x, feet, pos.z, room.col);
        let landed = 0;
        if (grounded) {
            if (y !== null) { if (y < feet - .6) { grounded = false; fall = 0; } else feet += (y - feet) * (1 - Math.exp(-dt * 16)); }
        } else {
            fall -= MOVE.gravity * dt;
            feet += fall * dt;
            if (y !== null && feet <= y && fall <= 0) { landed = -fall; dip = Math.min(.16, landed * .025); feet = y; fall = 0; grounded = true; }
        }
        if (grounded) { base = feet; safe.set(pos.x, feet, pos.z); } else if (feet < base - 4) { pos.copy(safe); feet = safe.y; fall = 0; grounded = true; }
        const moving = grounded ? Math.hypot(vel.x, vel.z) : 0;
        bob += moving * dt * (moving > 4.4 ? 2.2 : 2.9);
        dip *= Math.exp(-dt * 9);
        crouch += ((low ? .72 : 0) - crouch) * (1 - Math.exp(-dt * 12));
        camera.position.set(pos.x, feet + EYE - crouch - dip + Math.sin(bob * 2) * .02 * Math.min(1, moving / 2.5), pos.z);
        const cp = Math.cos(pitch);
        camera.up.set(0, 1, 0);
        camera.lookAt(camera.position.x + s * cp, camera.position.y + Math.sin(pitch), camera.position.z + c * cp);
        // com a água acima do queixo, a pessoa boia até o teto
        const roof = Math.min(room.col.cast(pos.x, feet + 1.7, pos.z, 0, 1, 0, 6)?.y ?? 99, NIGHTS[room.id]?.top ?? 99) - .16;
        const rise = Math.max(0, Math.min(sunk + .14, roof - feet) - (EYE - crouch));
        afloat += ((sunk > 1.35 ? rise : 0) - afloat) * (1 - Math.exp(-dt * 3));
        camera.position.y += afloat + (afloat > .02 ? Math.sin(t * 1.3) * .035 : 0);
        incline(EYE - crouch);
        let near = null;
        for (const mark of room.marks) {
            const q = Math.hypot(mark.x - pos.x, mark.z - pos.z) + Math.abs(mark.y - feet) * 1.5;
            mark.mat.opacity = .4 + .2 * Math.sin(t * 2.4) + (q < 2 ? .25 : 0);
            mark.group.scale.setScalar(1 + .06 * Math.sin(t * 2.4));
            if (q < Math.max(1.25, mark.portal.r + .35) && (!near || q < near.q)) near = { q, ...mark.portal };
        }
        let note = null;
        for (const item of room.meta.notes) {
            const [nx, ny, nz] = item.p;
            const q = Math.hypot(nx - pos.x, nz - pos.z) + Math.max(0, Math.abs(ny - feet) - 1.6) * 2;
            if (q < item.r && (!note || q < note.q)) note = { q, ...item };
        }
        return { portal: near, note, moving, landed };
    }

    let afloat = 0;
    const flood = createFlood(renderer, { tier });
    const extras = people && createExtras(people, { tier, soak });
    let hour = 0;                                                             // hora do último quadro
    const LIT = new THREE.Color(1, 1, 1);
    const look = new THREE.Vector3();
    /** Com o navio inclinado, o horizonte do olhar é o do mundo; a altura fica a meio caminho entre o piso e o horizonte, como quem anda numa ladeira. */
    function incline(h) {
        if (flood.up.y > .99999) return;
        camera.position.x += flood.up.x * h * .5;
        camera.position.z += flood.up.z * h * .5;
        camera.getWorldDirection(look);
        from.copy(look).applyQuaternion(flood.lean).add(look).normalize();
        camera.up.copy(flood.up);
        camera.lookAt(from.add(camera.position));
    }
    /** Põe o cômodo na hora T do naufrágio. Devolve a situação da água (flood.js). */
    function night(T, dt, leap) {
        if (!room || !room.uPower) return null;
        room.lit ??= roomLight(room);
        const s = flood.update(room, T, dt, { leap, eye: camera.position, feet: from.set(pos.x, feet, pos.z) });
        if (NIGHTS[room.id] && !flare && (room.night || s.level > -90 || s.slope)) { power(s.power * (room.lamp ?? 1), s.lamp * (room.lamp ?? 1)); room.night = s.slope > 0 || s.level > -90; }
        hour = T;
        return s;
    }
    /** Gente do cômodo neste quadro, vista por `cam`. `me` = quem visita, se anda. */
    function company(cam, dt, leap, height, me) {
        if (!extras || !room?.uPower) return;
        extras.update(room, hour, dt, { dark: hour >= T_HIT - 60 && hour < T_SINK, leap, camera: cam, height, lean: flood.lean, power: room.power, tint: hour < T_HIT ? LIT : SEA.uTint.value, deep: (x, y, z) => flood.depth(from.set(x, y, z)), me: me ? cam.position : null });
    }

    /** Senta quem anda num ponto do cômodo: { x, y (olhos), z, yaw, swing: [altura, avanço, inclinação, Hz] }. Qualquer passo levanta. */
    function sit(at) {
        seat = { ...at, t: 0, from: camera.position.clone(), turn: Math.atan2(Math.sin(at.yaw - yaw), Math.cos(at.yaw - yaw)) };
        vel.set(0, 0, 0);
        bob = 0;
    }
    /** Luz do cômodo: 1 acesa, .06 apagada; o clarão da fornalha passa de 1 e volta sozinho. */
    function power(k, lamp = k) {
        room.power = k;
        room.uPower.value = k;
        for (const [m, c] of room.glow) m.color.copy(c).multiply(SEA.uTint.value).multiplyScalar(lamp);
        if (room.halo) room.halo.visible = lamp > .5;
        if (room.scene.environment) room.scene.environmentIntensity = k;
    }
    let flare = 0;

    /** Mantém no máximo quatro cômodos na memória. */
    function forget(keep) {
        if (cache.size <= 4) return;
        for (const [id, job] of cache) {
            if (id === keep || id === 'staircase' || id === 'deck') continue;
            cache.delete(id);
            job.then((r) => {
                flood.dispose(r);
                extras?.leave(r);
                r.scene.environment?.dispose?.();
                r.light?.dispose();
                r.scene.traverse((node) => { node.geometry?.dispose?.(); node.dispose?.(); });
            });
            return;
        }
    }

    return {
        camera, enter, update, load, forget, pick, setOutdoor,
        get room() { return room; },
        get pos() { return pos; },
        get yaw() { return yaw; },
        get feet() { return feet; },
        sit,
        /** Apaga ou acende as luzes; devolve se ficaram acesas. */
        dim() { flare = 0; room.lamp = room.lamp === .06 ? 1 : .06; power(room.lamp); return room.lamp > .5; },
        night, flood, company, extras,
        /** Assento livre: ninguém nele e o móvel ainda no lugar. */
        vacant: (x, z) => !extras?.taken(x, z, hour) && !(flood.up.y < .985 || flood.depth(from.set(x, feet, z)) > .05),
        reflect(cam = camera) { if (room?.flood) flood.reflect(room, cam); },
        flash() { flare = 1; },
        /** Abre a porta de uma passagem; devolve quantos segundos leva (0 se o vão é livre). */
        openDoor(to) {
            const i = room.meta.portals.findIndex((p) => p.to === to);
            const l = (room.doors ?? []).filter((d) => d.portal === i);
            for (const d of l) d.to = 1;
            return l.length ? .7 : 0;
        },
        /** A porta por onde a pessoa chegou se fecha atrás dela. */
        closeBehind(origin) { const i = room.meta.portals.findIndex((p) => p.to === origin); for (const d of room.doors ?? []) { d.k = d.portal === i ? 1 : 0; d.to = 0; for (const { pivot, s } of d.leaves) pivot.rotation.y = d.k * s * 1.5; } },
        prepare() { room?.probe?.(); },
        place(x, y, z, yaw_, pitch_ = 0) {
            pos.set(x, y, z);
            feet = floor(x, y, z, room.col) ?? y;
            yaw = yaw_;
            pitch = pitch_;
        }
    };
}
