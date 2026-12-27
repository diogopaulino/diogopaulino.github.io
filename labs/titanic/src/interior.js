/**
 * interior — cômodos com iluminação global assada em Cycles.
 *
 * Irradiância E: lightmap (s_), cor de vértice (v_) ou harmônico L1 por instância (p_), em raiz quadrada
 * para ganhar precisão nos escuros: E = (texel)² · escala. A luz difusa vem só daí; o mapa de ambiente,
 * capturado no próprio cômodo, entra apenas no reflexo especular, atenuado pela irradiância local.
 */
import * as THREE from 'three';
import { loadGLB, loadJSON, loadImage, tex, BICUBIC } from './assets.js';
import { glowTex } from './fx.js';

const EYE = 1.64;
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
    marconi: { name: 'Sala Marconi', deck: 'Convés dos Botes' },
    bridge: { name: 'Ponte de comando', deck: 'Convés dos Botes' },
    boiler: { name: 'Sala de Caldeiras 6', deck: 'Porão' },
    deck: { name: 'Convés dos Botes', deck: 'Ao ar livre' }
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

export function createInterior(renderer, { tier = 'high' } = {}) {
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

    function material(name, kind, r) {
        const d = table[name] ?? { c: 'cccccc', r: .6 };
        const s = d.s ?? 1;
        const base = { color: new THREE.Color('#' + (d.c ?? 'ffffff')), side: d.ds ? THREE.DoubleSide : THREE.FrontSide };
        if (d.t && r.maps.has(d.t + '_d')) base.map = tex(d.t + '_d', s, true);
        if (d.cut) base.alphaTest = .45;
        if (d.e && !d.r) {
            const glow = new THREE.MeshBasicMaterial(base);
            glow.color.multiplyScalar(d.e);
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
        m.onBeforeCompile = (sh) => {
            sh.uniforms.uScale = r.uScale;
            sh.uniforms.uAvg = r.uAvg;
            sh.uniforms.uLM = { value: r.light };
            sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${glsl.vdecl}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${glsl.vbody}`);
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uScale; uniform float uAvg; ${glsl.fdecl}`)
                .replace('#include <lights_fragment_maps>', `${CHUNK}\n${glsl.read}\nirradiance += bk*3.14159;\nradiance *= clamp(dot(bk, vec3(.33))/uAvg, .12, 1.4);`);
        };
        m.customProgramCacheKey = () => 'baked' + kind;
        if (name === 'water') ripple(m);
        return m;
    }

    /** Água da piscina: soma de senoides perturba a normal; o reflexo fica forte só em ângulo rasante (Fresnel). */
    function ripple(m) {
        const base = m.onBeforeCompile;
        m.opacity = .42;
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
        const [root, light, meta, maps] = await Promise.all([loadGLB(`rooms/${id}.glb`), loadImage(`rooms/${id}.webp`), loadJSON(`rooms/${id}.json`), loadJSON('tex/index.json')]);
        light.anisotropy = 1;
        light.generateMipmaps = false;
        light.minFilter = THREE.LinearFilter;
        const r = { id, meta, light, maps: new Set(maps), scene: new THREE.Scene(), uScale: { value: new THREE.Vector3().setScalar(meta.scale) }, uAvg: { value: .35 }, col: [], marks: [] };
        const mats = new Map();
        const get = (n, k) => {
            const key = k + n;
            if (!mats.has(key)) mats.set(key, material(n, k, r));
            return mats.get(key);
        };
        root.updateMatrixWorld(true);
        const protos = {};
        root.traverse((node) => {
            if (!node.isMesh) return;
            const n = /^(s_|v_|p_|col)/.test(node.name) ? node.name : node.parent?.name ?? '';
            if (n.startsWith('col')) {
                const m = new THREE.Mesh(node.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
                m.applyMatrix4(node.matrixWorld);
                m.updateMatrixWorld();
                r.col.push(m);
            } else if (n.startsWith('p_')) {
                const [proto, mt] = n.slice(2).split('__');
                (protos[proto] ??= []).push({ geometry: node.geometry, matrix: node.matrixWorld.clone(), mt });
            } else {
                const m = new THREE.Mesh(node.geometry, get(n.slice(2), n[0]));
                m.applyMatrix4(node.matrixWorld);
                if (m.material.transparent) m.renderOrder = 4;
                r.scene.add(m);
            }
        });
        const mtx = new THREE.Matrix4();
        for (const [proto, list] of Object.entries(meta.inst)) {
            const count = list.m.length / 16;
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
                im.computeBoundingSphere();
                r.scene.add(im);
            }
        }
        if (meta.lamps.length) {
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(meta.lamps.flatMap((l) => l.slice(0, 3)), 3));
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
        // sonda de reflexão no ponto de partida
        const [sx, sy, sz] = meta.spawn;
        const target = new THREE.WebGLCubeRenderTarget(tier === 'low' ? 128 : 256, { type: THREE.HalfFloatType, generateMipmaps: false });
        const cube = new THREE.CubeCamera(.1, 120, target);
        cube.position.set(sx, sy + 1.9, sz);
        r.probe = () => {
            for (const k of r.marks) k.group.visible = false;
            cube.update(renderer, r.scene);
            for (const k of r.marks) k.group.visible = true;
            r.scene.environment = pmrem.fromCubemap(target.texture).texture;
            target.dispose();
            r.probe = null;
        };
        return r;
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
    const down = new THREE.Vector3(0, -1, 0);
    const from = new THREE.Vector3();
    const dir = new THREE.Vector3();
    function floor(x, y, z, col) {
        ray.set(from.set(x, y + .75, z), down);
        ray.near = 0;
        ray.far = 3.6;
        const hit = ray.intersectObjects(col, false);
        return hit.length ? hit[0].point.y : null;
    }
    function blocked(dx, dz, col) {
        const l = Math.hypot(dx, dz);
        for (const h of [.55, 1.2]) {
            for (const a of [-.45, 0, .45]) {
                const c = Math.cos(a);
                const s = Math.sin(a);
                ray.set(from.set(pos.x, feet + h, pos.z), dir.set((dx * c - dz * s) / l, 0, (dx * s + dz * c) / l));
                ray.near = 0;
                ray.far = .3 + l;
                if (ray.intersectObjects(col, false).length) return true;
            }
        }
        return false;
    }

    /** Cômodo externo (Convés dos Botes): só colisão e passagens; quem desenha é a cena da viagem. */
    function setOutdoor(r) { cache.set(r.id, Promise.resolve(r)); }

    const ndc = new THREE.Vector2();
    /** Toque na tela: devolve o ponto do chão ou a passagem sob o dedo. */
    function pick(x, y, cam = camera, inverse = null) {
        ray.setFromCamera(ndc.set(x, y), cam);
        if (inverse) { ray.ray.applyMatrix4(inverse); }
        ray.near = 0;
        ray.far = 60;
        const hit = ray.intersectObjects(room.col, false)[0];
        if (!hit) return null;
        let best = null;
        for (const mark of room.marks) {
            const q = Math.hypot(mark.x - hit.point.x, mark.z - hit.point.z);
            if (Math.abs(mark.y - hit.point.y) < 2.4 && q < 1 && (!best || q < best.q)) best = { q, mark };
        }
        const wall = hit.face && Math.abs(hit.face.normal.y) < .5;
        const p = hit.point.clone();
        if (wall) p.addScaledVector(ray.ray.direction, -.5);
        return { point: best ? new THREE.Vector3(best.mark.x, best.mark.y, best.mark.z) : p, portal: best?.mark.portal ?? null };
    }

    async function enter(id, spawn) {
        const r = await load(id);
        const s = spawn ?? r.meta.spawn;
        room = r;
        pos.set(s[0], s[1], s[2]);
        feet = floor(s[0], s[1], s[2], r.col) ?? s[1];
        yaw = s[3] ?? 0;
        pitch = 0;
        vel.set(0, 0, 0);
        return r;
    }

    /** input: {x, z} no plano local (−1…1), {dx, dy} giro em radianos, run. yaw 0 olha para +z; esquerda = +x. */
    function update(dt, input, t) {
        clock.value += dt;
        if (!room) return null;
        yaw -= input.dx;
        pitch = Math.max(-1.35, Math.min(1.35, pitch - input.dy));
        const speed = input.run ? 3.6 : 1.9;
        const s = Math.sin(yaw);
        const c = Math.cos(yaw);
        const k = 1 - Math.exp(-dt * 11);
        vel.x += ((s * input.z - c * input.x) * speed - vel.x) * k;
        vel.z += ((c * input.z + s * input.x) * speed - vel.z) * k;
        for (const [dx, dz] of [[vel.x * dt, 0], [0, vel.z * dt]]) {
            if (Math.abs(dx) + Math.abs(dz) < 1e-5 || blocked(dx, dz, room.col)) continue;
            const y = floor(pos.x + dx, feet, pos.z + dz, room.col);
            if (y === null || y > feet + .48 || y < feet - 1.1) continue;
            pos.x += dx;
            pos.z += dz;
        }
        const y = floor(pos.x, feet, pos.z, room.col);
        if (y !== null) feet += (y - feet) * (1 - Math.exp(-dt * 13));
        const moving = Math.hypot(vel.x, vel.z);
        bob += moving * dt * 4.1;
        camera.position.set(pos.x, feet + EYE + Math.sin(bob) * .022 * Math.min(1, moving), pos.z);
        const cp = Math.cos(pitch);
        camera.lookAt(camera.position.x + s * cp, camera.position.y + Math.sin(pitch), camera.position.z + c * cp);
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
        return { portal: near, note, moving };
    }

    /** Mantém no máximo quatro cômodos na memória. */
    function forget(keep) {
        if (cache.size <= 4) return;
        for (const [id, job] of cache) {
            if (id === keep || id === 'staircase' || id === 'deck') continue;
            cache.delete(id);
            job.then((r) => {
                r.scene.environment?.dispose?.();
                r.light.dispose();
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
        prepare() { room?.probe?.(); },
        place(x, y, z, yaw_, pitch_ = 0) {
            pos.set(x, y, z);
            feet = floor(x, y, z, room.col) ?? y;
            yaw = yaw_;
            pitch = pitch_;
        }
    };
}
