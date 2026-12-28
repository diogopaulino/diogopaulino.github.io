/**
 * Cena do Helios: posiciona e desenha os astros.
 *
 * Dois estados, uma cena só:
 * - Efeméride: cada posição sai direto da data (orbits.js).
 * - Livre: depois de um lançamento, as posições passam ao integrador
 *   (gravity.js), partindo do estado real daquele instante.
 *
 * Escala. A física usa sempre UA. Para caber na tela, a distância ao centro
 * passa por f(r) = 13,65·(√(r + 0,1) − √0,1), que preserva direção e ordem, e o
 * raio dos corpos cresce com km^0,45. Com `real` = 1 tudo fica proporcional:
 * 10 unidades por UA, inclusive os raios.
 */
import * as THREE from 'three';
import { PLANETS, SUN } from './data.js';
import { AU_KM, equator, moonOffset, orbitPath, planetPosition, planetVelocity, spinAngle, wrapPi } from './orbits.js';
import { G, Gravity, SUN_KG } from './gravity.js';
import { bandTexture, loadAtlas, loadBinary, loadMap, pixel } from './textures.js';
import {
    AIR_FRAG, DUST_FRAG, DUST_VERT, FLASH_FRAG, GLARE_FRAG, GLARE_VERT, GLOBE_FRAG, GLOBE_VERT, HOLE_FRAG, LINE_FRAG, LINE_VERT,
    RING_FRAG, RING_VERT, SKY_FRAG, SKY_VERT, STARS_FRAG, STARS_VERT, STAR_FRAG
} from './shaders.js';

const KR = 10;
const PATH = 320;
const LAG = Math.PI * 0.55; // rotação máxima mostrada, em rad/s
const PREMULTIPLIED = {
    transparent: true, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
};
const mix = (a, b, t) => a + (b - a) * t;
const xyz = ({ x, y, z }) => ({ x, y, z });
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const geometric = (a, b, t) => a * (b / a) ** t;
/** Eclíptica (z para o norte) → cena (y para o norte). */
const turn = (p, out) => out.set(p.x, p.z, -p.y);

const spheres = [new THREE.SphereGeometry(1, 160, 96), new THREE.SphereGeometry(1, 40, 24)];
const QUAD = new THREE.PlaneGeometry(2, 2);
const scratch = { v: new THREE.Vector3(), w: new THREE.Vector3(), m: new THREE.Matrix4(), x: new THREE.Vector3(), z: new THREE.Vector3() };

function didacticRadius(def, km = def.km) {
    if (def.kind === 'star') return 1.9 * (km / SUN.km) ** 0.45;
    if (def.kind === 'hole') return 0.42;
    return 0.36 * (km / 6371) ** 0.45;
}

class Path {
    constructor(color) {
        this.data = new Float32Array(PATH * 3);
        this.buffer = new THREE.InstancedInterleavedBuffer(this.data, 3, 1).setUsage(THREE.DynamicDrawUsage);
        const geometry = new THREE.InstancedBufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
        geometry.setIndex([0, 1, 2, 0, 2, 3]);
        geometry.setAttribute('aFrom', new THREE.InterleavedBufferAttribute(this.buffer, 3, 0));
        geometry.setAttribute('aTo', new THREE.InterleavedBufferAttribute(this.buffer, 3, 3));
        this.uniforms = {
            uColor: { value: new THREE.Color(color).convertLinearToSRGB() }, uHead: { value: 0 }, uAlpha: { value: 0.5 },
            uFloor: { value: 0.13 }, uDash: { value: 0 }, uCount: { value: PATH - 1 }, uWidth: Path.width, uView: Path.view, uReal: Path.real
        };
        this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
            vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, uniforms: this.uniforms, side: THREE.DoubleSide, ...PREMULTIPLIED
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = -2;
        this.count = PATH;
    }

    set count(n) {
        this.points = n;
        this.mesh.geometry.instanceCount = Math.max(0, n - 1);
        this.uniforms.uCount.value = Math.max(1, n - 1);
    }

    refresh() { this.buffer.needsUpdate = true; }

    /** Rastro: grava um ponto novo quando o astro anda o bastante. */
    trace({ x, y, z }) {
        const d = this.data, last = (this.points - 1) * 3, prev = last - 3;
        const gap = 0.012 * (Math.hypot(x, y, z) + 0.3);
        if (this.points < 2 || Math.hypot(d[prev] - x, d[prev + 1] - y, d[prev + 2] - z) > gap) {
            if (this.points < PATH) this.count = this.points + 1;
            else d.copyWithin(0, 3);
        }
        const k = (this.points - 1) * 3;
        d[k] = x;
        d[k + 1] = y;
        d[k + 2] = z;
        this.refresh();
    }

    startTrace(p) {
        this.count = 1;
        this.data.set([p.x, p.y, p.z]);
        this.uniforms.uHead.value = 1e-4;
        this.uniforms.uFloor.value = 0;
    }

    dispose() {
        this.mesh.removeFromParent();
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}
Path.width = { value: 1.2 };
Path.view = { value: new THREE.Vector2(1, 1) };
Path.real = { value: 0 };

const BLANK = pixel(0, 0, 0);
const FLAT = pixel(128, 128, 128);

export class Body {
    constructor(def, parent = null) {
        this.def = def;
        this.id = def.id;
        this.name = def.name;
        this.parent = parent;
        this.km = def.km;
        this.at = { x: 0, y: 0, z: 0 };   // UA, eclíptica
        this.offset = { x: 0, y: 0, z: 0 }; // km, só para luas
        this.node = new THREE.Group();
        this.size = 1;
        this.dead = false;
        this.gone = false;
        this.lag = 0;
        this.orbitLag = 0;
        this.axes = def.spin ? equator(def.spin) : def.lunar || !parent ? equator([270, 66.5607]) : parent.axes;
        this.pole = turn(this.axes.pole, new THREE.Vector3());
        this.moons = [];
        this.build();
    }

    build() {
        const { def } = this;
        const shape = def.shape ? new THREE.Vector3(...def.shape) : new THREE.Vector3(1, 1 - (def.flat || 0), 1);
        const squash = 1 / shape.y - 1;
        const u = this.uniforms = {
            uBasis: { value: new THREE.Matrix3() }, uShape: { value: shape }, uCam: { value: new THREE.Vector3(0, 0, 5) },
            uSun: { value: new THREE.Vector3(1, 0, 0) }, uLight: { value: 1 }, uAmbient: { value: 0.012 }, uSunSize: { value: 0.0047 },
            uPole: { value: this.pole }, uSquash: { value: squash }
        };
        const mesh = (vertexShader, fragmentShader, uniforms, extra = {}, geometry = spheres[0]) => {
            const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, ...extra }));
            m.frustumCulled = false;
            this.node.add(m);
            return m;
        };
        if (def.kind === 'star') {
            this.map = { uMap: { value: FLAT } };
            this.look = { uTint: { value: new THREE.Color(...(def.light || [1, 1, 1])) }, uTime: { value: 0 }, uBright: { value: 2 } };
            this.globe = mesh(GLOBE_VERT, STAR_FRAG, { ...u, ...this.map, ...this.look });
            this.glare = mesh(GLARE_VERT, GLARE_FRAG, { uTint: this.look.uTint, uSize: { value: 1 }, uPower: { value: 1 }, uCore: { value: 0.1 } }, { ...PREMULTIPLIED, depthTest: false }, QUAD);
            this.glare.renderOrder = 8;
            return;
        }
        if (def.kind === 'hole') {
            this.pole = new THREE.Vector3(0.22, 0.93, 0.28).normalize();
            u.uPole.value = this.pole;
            this.look = { uTime: { value: 0 }, uSize: { value: 13 }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() } };
            this.globe = mesh(GLARE_VERT, HOLE_FRAG, { ...u, ...this.look, uSky: World.sky, uGalaxy: World.galaxy }, PREMULTIPLIED, QUAD);
            this.globe.renderOrder = 1;
            return;
        }
        const defines = def.map ? {} : { PLAIN: 1 };
        this.map = {
            uMap: { value: BLANK }, uTint: { value: new THREE.Color(def.color || '#999999') }, uHasMap: { value: 0 },
            uCaster: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uShade: { value: new THREE.Color(0, 0, 0) }
        };
        if (def.kind === 'gas') {
            defines.GAS = 1;
            Object.assign(this.map, { uLimb: { value: def.limb || 0.9 }, uFlow: { value: 0 }, uShear: { value: def.flow || 0 } });
        }
        if (def.kind === 'earth') {
            defines.EARTH = 1;
            Object.assign(this.map, { uNight: { value: BLANK }, uCloud: { value: BLANK }, uDrift: { value: 0 } });
        }
        if (def.relief) {
            defines.RELIEF = 1;
            Object.assign(this.map, { uRelief: { value: FLAT }, uHeight: { value: def.relief } });
        }
        if (def.lunar) this.map.uShade.value.setRGB(0.2, 0.045, 0.015); // luz do pôr do sol terrestre na Lua eclipsada
        if (def.rings) {
            defines.RINGS = 1;
            this.ringMap = { uRing: { value: def.rings.bands ? bandTexture(def.rings, def.km) : BLANK }, uSpan: { value: new THREE.Vector2(...def.rings.span) } };
            const geometry = new THREE.RingGeometry(...def.rings.span, 180, 1).rotateX(-Math.PI / 2);
            this.rings = mesh(RING_VERT, RING_FRAG, { ...u, ...this.ringMap }, { ...PREMULTIPLIED, side: THREE.DoubleSide }, geometry);
            this.rings.renderOrder = 3;
        }
        this.globe = mesh(GLOBE_VERT, GLOBE_FRAG, { ...u, ...this.map, ...this.ringMap }, { defines });
        if (def.air) {
            const top = 1 + Math.min(0.14, def.air.h * 9);
            this.air = mesh(GLOBE_VERT, AIR_FRAG, {
                ...u, uShape: { value: shape.clone().multiplyScalar(top) }, uBeta: { value: new THREE.Vector3(...def.air.beta).multiplyScalar(0.0167 / def.air.h) },
                uH: { value: def.air.h }, uTop: { value: top }, uG: { value: def.air.g }
            }, PREMULTIPLIED);
            this.air.renderOrder = 2;
        }
    }

    /** Orienta o globo: X no meridiano zero, Y no polo norte. */
    orient(prime) {
        const { x, z, m } = scratch;
        x.copy(prime).addScaledVector(this.pole, -prime.dot(this.pole)).normalize();
        z.crossVectors(x, this.pole);
        m.makeBasis(x, this.pole, z);
        this.uniforms.uBasis.value.setFromMatrix4(m);
        this.node.quaternion.setFromRotationMatrix(m);
    }

    /** Raio desenhado, já com o tamanho mínimo na tela. */
    resize(radius) {
        this.size = radius;
        for (const m of this.node.children) if (m !== this.glare && this.def.kind !== 'hole') m.scale.setScalar(radius);
    }

    dispose() {
        this.path?.dispose();
        this.node.removeFromParent();
        for (const m of this.node.children) {
            if (m !== this.globe && m !== this.air && m.geometry !== QUAD) m.geometry.dispose();
            m.material.dispose();
        }
    }
}

export class World {
    constructor(renderer, { limit, dust }) {
        this.renderer = renderer;
        this.limit = limit;
        this.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        this.scene = new THREE.Scene();
        this.real = 0;
        this.days = 0;
        this.gravity = null;
        this.time = 0;
        this.flashes = [];
        this.families = [];
        this.onEvent = null;

        this.sun = new Body(SUN);
        this.planets = PLANETS.map((def) => {
            const body = new Body(def);
            body.moons = (def.moons || []).map((moon) => new Body({ kind: 'rock', ...moon }, body));
            body.path = new Path(def.color);
            this.scene.add(body.path.mesh, body.node, ...body.moons.map((m) => m.node));
            return body;
        });
        this.scene.add(this.sun.node);
        this.launched = [];
        this.guide = new Path('#ffffff');
        this.guide.uniforms.uFloor.value = 1;
        this.guide.uniforms.uDash.value = 70;
        this.guide.uniforms.uAlpha.value = 1;
        this.guide.uniforms.uWidth = this.guide.mesh.material.uniforms.uWidth = { value: 2 };
        this.guide.mesh.visible = false;
        this.scene.add(this.guide.mesh);
        this.buildSky();
        this.buildDust(dust);
    }

    get roots() { return [this.sun, ...this.planets, ...this.launched]; }
    find(id) { return this.roots.flatMap((b) => [b, ...b.moons]).find((b) => b.id === id); }

    async load() {
        const names = PLANETS.map((p) => p.map);
        const [atlas, stars] = await Promise.all([loadAtlas('atlas.webp', names), loadBinary('stars.bin')]);
        this.atlas = atlas;
        for (const body of this.planets) this.dress(body, atlas.get(body.def.map));
        this.fillStars(new DataView(stars));
        loadMap('sun.webp', { anisotropy: this.anisotropy }).then((map) => { this.sunMap = map; this.sun.map.uMap.value = map; this.touched = true; }, () => {});
        loadMap('milkyway.webp', { color: false, mipmaps: false }).then((map) => { World.sky.value = map; this.sky.visible = this.touched = true; }, () => {});
        loadMap('saturn-rings.png').then((map) => {
            map.wrapS = THREE.ClampToEdgeWrapping;
            this.find('saturno').ringMap.uRing.value = map;
            this.touched = true;
        }, () => {});
    }

    dress(body, map) {
        body.map.uMap.value = map;
        body.map.uHasMap.value = 1;
    }

    /** Mapas grandes só do planeta visitado (e suas luas); guarda os três últimos. */
    detail(body) {
        const root = body.parent || body;
        if (!root.map || root.def.kind === 'star') return;
        this.families = [root, ...this.families.filter((b) => b !== root)];
        for (const old of this.families.splice(3)) this.release(old);
        for (const b of [body, root, ...root.moons]) this.sharpen(b);
    }

    async sharpen(body) {
        const { def, map } = body;
        if (body.sharp || !def.map) return;
        body.sharp = true;
        const get = (name, options) => loadMap(name + '.webp', { limit: this.limit, anisotropy: this.anisotropy, ...options });
        const set = (key, texture) => {
            if (!body.sharp) return texture.dispose();
            this.renderer.initTexture(texture);
            (body.owned ||= []).push([key, texture]);
            if (key === 'uMap') this.dress(body, texture);
            else map[key].value = texture;
            this.touched = true;
        };
        try {
            const jobs = [get(def.map).then((t) => set('uMap', t))];
            if (def.relief) jobs.push(get(def.map + '-r', { gray: true }).then((t) => set('uRelief', t)));
            if (def.kind === 'earth') jobs.push(get('clouds', { gray: true }).then((t) => set('uCloud', t)), get('earth-night').then((t) => set('uNight', t)));
            await Promise.all(jobs);
        } catch {
            body.sharp = false; // segue com a miniatura e tenta de novo na próxima visita
        }
    }

    release(root) {
        for (const body of [root, ...root.moons]) {
            for (const [key, texture] of body.owned || []) {
                body.map[key].value = key === 'uRelief' ? FLAT : BLANK;
                texture.dispose();
            }
            body.owned = null;
            body.sharp = false;
            if (body.map) this.dress(body, this.atlas.get(body.def.map) || BLANK);
            if (body.map && !this.atlas.has(body.def.map)) body.map.uHasMap.value = 0;
        }
    }

    buildSky() {
        this.fade = { value: 1 };
        // Esfera em coordenadas galácticas (u = ½ − l/2π): o mapa sai pronto do vértice.
        const dome = new THREE.PlaneGeometry(1, 1, 64, 32), { position, uv } = dome.attributes, v = new THREE.Vector3();
        for (let i = 0; i < uv.count; i++) {
            const l = (0.5 - uv.getX(i)) * Math.PI * 2, b = (uv.getY(i) - 0.5) * Math.PI;
            v.set(Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)).applyMatrix3(World.galaxy.value);
            position.setXYZ(i, v.x, v.y, v.z);
        }
        this.sky = new THREE.Mesh(dome, new THREE.ShaderMaterial({
            vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.DoubleSide, depthWrite: false, uniforms: { uSky: World.sky, uFade: this.fade }
        }));
        this.sky.renderOrder = 9;
        this.sky.visible = false;
        this.starPoints = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
            vertexShader: STARS_VERT, fragmentShader: STARS_FRAG, ...PREMULTIPLIED, uniforms: { uDpr: World.dpr, uFade: this.fade }
        }));
        this.starPoints.renderOrder = -9;
        for (const m of [this.sky, this.starPoints]) {
            m.frustumCulled = false;
            this.scene.add(m);
        }
    }

    /** 5.044 estrelas visíveis a olho nu, na direção, no brilho e na cor reais. */
    fillStars(view) {
        const n = view.byteLength / 8, dir = new Float32Array(n * 3), star = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) {
            for (let k = 0; k < 3; k++) dir[i * 3 + k] = view.getInt16(i * 8 + k * 2, true) / 32767;
            star[i * 2] = view.getUint8(i * 8 + 6) / 25 - 2;
            star[i * 2 + 1] = view.getUint8(i * 8 + 7) / 90 - 0.5;
        }
        this.starPoints.geometry.setAttribute('position', new THREE.BufferAttribute(dir, 3));
        this.starPoints.geometry.setAttribute('aStar', new THREE.BufferAttribute(star, 2));
    }

    /**
     * Cinturão principal (com as lacunas de Kirkwood em 2,50, 2,82, 2,96 e
     * 3,28 UA), troianos de Júpiter e Cinturão de Kuiper. Distribuição real,
     * objetos ilustrativos. O fim do buffer fica reservado para destroços.
     */
    buildDust(count) {
        let seed = 7;
        const random = () => {
            seed = (seed + 0x6d2b79f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        const spare = 360, n = count + spare;
        const orbits = this.dustOrbits = new Float64Array(count * 10);
        const jupiter = PLANETS[4].el[3] * Math.PI / 180;
        for (let i = 0; i < count; i++) {
            const kind = i / count;
            let a, L = random() * Math.PI * 2;
            if (kind < 0.6) {
                do a = 2.1 + 1.25 * random(); while ([2.5, 2.82, 2.96, 3.28].some((gap) => Math.abs(a - gap) < 0.028));
            } else if (kind < 0.7) {
                a = 5.2 + (random() - 0.5) * 0.24;
                L = jupiter + (random() < 0.5 ? 1 : -1) * Math.PI / 3 + (random() + random() - 1) * 0.42;
            } else a = 39.4 + 8.5 * random() ** 0.8;
            const e = (kind < 0.7 ? 0.17 : 0.1) * random(), inc = (random() + random() * random()) * (kind < 0.7 ? 0.13 : 0.09);
            const node = random() * Math.PI * 2, w = random() * Math.PI * 2;
            const cw = Math.cos(w), sw = Math.sin(w), cn = Math.cos(node), sn = Math.sin(node), ci = Math.cos(inc), si = Math.sin(inc);
            const b = a * Math.sqrt(1 - e * e);
            orbits.set([L - w - node, Math.sqrt(G / a ** 3), e, 0,
                a * (cw * cn - sw * sn * ci), a * (cw * sn + sw * cn * ci), a * sw * si,
                b * (-sw * cn - cw * sn * ci), b * (-sw * sn + cw * cn * ci), b * cw * si], i * 10);
        }
        this.dust = { n, live: count, next: 0, p: new Float32Array(n * 3).fill(1e4), v: new Float32Array(n * 3) };
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(this.dust.p, 3).setUsage(THREE.DynamicDrawUsage));
        geometry.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n).map(random), 1));
        this.dustFade = { value: 1 };
        this.dustPoints = new THREE.Points(geometry, new THREE.ShaderMaterial({
            vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, ...PREMULTIPLIED, uniforms: { uDpr: World.dpr, uReal: Path.real, uFade: this.dustFade }
        }));
        this.dustPoints.frustumCulled = false;
        this.dustPoints.renderOrder = -3;
        this.scene.add(this.dustPoints);
    }

    placeDust(d, target = this.dust.p) {
        const o = this.dustOrbits;
        for (let i = 0, k = 0; i < o.length; i += 10, k += 3) {
            const M = o[i] + o[i + 1] * d, e = o[i + 2];
            const E = M + e * Math.sin(M) * (1 + e * Math.cos(M)); // Kepler em 2ª ordem, basta para e < 0,2
            const c = Math.cos(E) - e, s = Math.sin(E);
            target[k] = o[i + 4] * c + o[i + 7] * s;
            target[k + 1] = o[i + 5] * c + o[i + 8] * s;
            target[k + 2] = o[i + 6] * c + o[i + 9] * s;
        }
    }

    /** Fator cena/UA a uma distância r do centro. Igual a toScene() no GLSL. */
    stretch(r) {
        const s = r < 1e-5 ? 13.65 / (2 * Math.sqrt(0.1)) : 13.65 * (Math.sqrt(r + 0.1) - Math.sqrt(0.1)) / r;
        return mix(s, KR, this.real);
    }

    toScene(p, out) {
        return turn(p, out).multiplyScalar(this.stretch(Math.hypot(p.x, p.y, p.z)));
    }

    /** Ponto do plano da eclíptica na cena → UA. */
    fromScene(point) {
        const R = Math.hypot(point.x, point.z);
        let lo = 0, hi = 400;
        for (let k = 0; k < 48; k++) {
            const m = (lo + hi) / 2;
            if (m * this.stretch(m) < R) lo = m; else hi = m;
        }
        const f = R > 1e-9 ? lo / R : 0;
        return { x: point.x * f, y: -point.z * f, z: 0 };
    }

    radius(body) {
        const { def, parent } = body;
        const real = body.km / AU_KM * KR;
        const shown = parent ? didacticRadius(parent.def) * (def.km / parent.def.km) ** 0.8 : didacticRadius(def, body.km);
        return geometric(shown, real, this.real);
    }

    /* ---------- gravidade livre ---------- */

    /** Estado real do instante atual, pronto para integrar. */
    snapshot() {
        if (this.gravity) return this.gravity;
        const g = new Gravity();
        for (const body of [this.sun, ...this.planets]) {
            const v = body === this.sun ? { x: 0, y: 0, z: 0 } : planetVelocity(body.def, this.days, {});
            g.add({ body, ...xyz(body.at), vx: v.x, vy: v.y, vz: v.z, m: body.def.mass / SUN_KG, reach: this.reach(body) });
        }
        g.settle();
        return g;
    }

    /** Solta o sistema: do instante atual em diante manda a gravidade. */
    free() {
        if (this.gravity) return;
        const g = this.gravity = this.snapshot();
        this.since = this.days;
        for (const s of g.bodies) s.body.state = s;
        for (const body of this.planets) {
            body.home = Math.hypot(body.at.x, body.at.y, body.at.z);
            // O rastro começa com a última volta real, para não sumir de repente.
            const n = PATH - 40, head = body.path.uniforms.uHead.value, ring = body.path.data.slice();
            for (let k = 0; k < n; k++) {
                const t = (((head + (k + 1) / n) % 1) + 1) % 1, i = Math.min(PATH - 2, Math.floor(t * (PATH - 1))), f = t * (PATH - 1) - i;
                for (let c = 0; c < 3; c++) body.path.data[k * 3 + c] = mix(ring[i * 3 + c], ring[i * 3 + 3 + c], f);
            }
            body.path.count = n;
            body.path.uniforms.uHead.value = 1e-4;
            body.path.uniforms.uFloor.value = 0;
        }
        const { p, v } = this.dust, h = 0.5, a = new Float32Array(p.length), b = new Float32Array(p.length);
        this.placeDust(this.days - h, a);
        this.placeDust(this.days + h, b);
        for (let i = 0; i < this.dust.live * 3; i++) v[i] = (b[i] - a[i]) / (2 * h);
        g.dust = this.dust;
        g.onMerge = (big, small) => this.merge(big.body, small.body);
    }

    /** Desfaz tudo e volta às posições reais da data. */
    restore() {
        if (!this.gravity) return;
        this.gravity = null;
        for (const body of this.launched) this.discard(body);
        this.launched = [];
        for (const body of [this.sun, ...this.planets]) {
            body.dead = body.gone = false;
            body.state = null;
            body.km = body.def.km;
            if (body.path) {
                body.path.count = PATH;
                body.path.uniforms.uFloor.value = 0.13;
                body.pathDay = null;
            }
        }
        this.sun.at = { x: 0, y: 0, z: 0 };
        this.days = this.since;
        this.dust.p.fill(1e4);
        this.dust.next = 0;
        this.dustDay = null;
    }

    /** Corpo pronto para lançar: massa solar, posição em UA e velocidade em UA/dia. */
    launch(def, at, v) {
        this.free();
        const base = def.like ? { ...this.planets.find((b) => b.id === def.like).def, moons: null } : {};
        const body = new Body({ ...base, ...def, id: 'novo-' + (++World.serial) });
        body.at = { ...at };
        body.home = Math.max(0.3, Math.hypot(at.x, at.y, at.z));
        body.path = new Path(def.color);
        body.path.uniforms.uAlpha.value = 0.9;
        body.path.startTrace(at);
        body.state = this.gravity.add({ body, ...at, ...v, m: def.mass / SUN_KG, reach: this.reach(body) });
        if (body.state.m > 0.05) this.gravity.settle();
        this.launched.push(body);
        this.scene.add(body.path.mesh, body.node);
        if (def.kind === 'star') body.map.uMap.value = this.sunMap || FLAT;
        else if (def.like) this.dress(body, this.atlas.get(base.map));
        return body;
    }

    /** Raio de colisão em UA: o que se vê encostar na tela é o que colide. */
    reach(body) {
        const r = Math.hypot(body.at.x, body.at.y, body.at.z);
        return this.radius(body) * (body.def.kind === 'hole' ? 1.6 : 0.72) / this.stretch(r);
    }

    discard(body) {
        this.families = this.families.filter((b) => b !== body);
        for (const [, texture] of body.owned || []) texture.dispose();
        body.sharp = false;
        body.dispose();
    }

    vanish(body, power = 1.6) {
        if (body.dead) return;
        this.free();
        if (power) this.flash(body, power);
        this.gravity.remove(body.state);
        body.dead = true;
    }

    merge(big, small) {
        small.dead = true;
        big.km = big.def.kind === 'hole' ? big.km : Math.cbrt(big.km ** 3 + small.km ** 3);
        big.at = { x: big.state.x, y: big.state.y, z: big.state.z };
        const swallowed = big.def.kind === 'star' || big.def.kind === 'hole';
        this.flash({ ...small, at: small.state, def: small.def, km: small.km }, swallowed ? 1 : 2.4);
        if (!swallowed || small.def.kind === 'gas') this.shatter(small.state, swallowed ? 26 : 90);
        this.onEvent?.('merge', big, small);
    }

    shatter(s, count) {
        const { p, v, live, n } = this.dust;
        for (let i = 0; i < count; i++) {
            const k = (live + this.dust.next++ % (n - live)) * 3;
            const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
            const speed = 0.0015 + 0.009 * Math.random() ** 2, dir = [r * Math.cos(a), r * Math.sin(a), z * 0.5];
            for (let c = 0; c < 3; c++) {
                p[k + c] = s['xyz'[c]] + dir[c] * 0.02;
                v[k + c] = s['v' + 'xyz'[c]] + dir[c] * speed;
            }
        }
    }

    flash(body, power) {
        const uniforms = { uAge: { value: 0 }, uTint: { value: new THREE.Color(body.def.color || '#ffc98a') }, uSize: { value: 1 } };
        const mesh = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ vertexShader: GLARE_VERT, fragmentShader: FLASH_FRAG, uniforms, ...PREMULTIPLIED, depthTest: false }));
        mesh.frustumCulled = false;
        mesh.renderOrder = 7;
        this.scene.add(mesh);
        this.flashes.push({ mesh, uniforms, at: { x: body.at.x, y: body.at.y, z: body.at.z }, size: (2.2 + 3 * didacticRadius(body.def)) * power });
    }

    /* ---------- quadro ---------- */

    /** Avança `days` (pode ser 0) e devolve quanto andou de fato. */
    step(days) {
        if (this.gravity) {
            for (const s of this.gravity.bodies) s.reach = this.reach(s.body);
            days = days > 0 ? this.gravity.advance(days) : 0;
            for (const s of this.gravity.bodies) {
                Object.assign(s.body.at, { x: s.x, y: s.y, z: s.z });
                if (days) this.watch(s);
            }
            for (const b of this.roots) if (days && !b.dead && b.path) b.path.trace(b.at);
            for (const b of this.launched) if (b.dead) this.discard(b);
            this.launched = this.launched.filter((b) => !b.dead);
            if (days) this.dustPoints.geometry.attributes.position.needsUpdate = true;
        }
        this.days += days;
        if (!this.gravity) {
            for (const body of this.planets) {
                planetPosition(body.def, this.days, body.at);
                body.path.uniforms.uHead.value = body.at.E / (Math.PI * 2);
                if (body.pathDay == null || Math.abs(body.pathDay - this.days) > 3652) {
                    orbitPath(body.def, this.days, PATH, body.path.data);
                    body.path.refresh();
                    body.pathDay = this.days;
                }
            }
            if (this.dustFade.value > 0 && this.dustDay !== this.days) {
                this.placeDust(this.days);
                this.dustDay = this.days;
                this.dustPoints.geometry.attributes.position.needsUpdate = true;
            }
        }
        return days;
    }

    /** Avisa quando um corpo se solta do sistema de vez. */
    watch(s) {
        const { body } = s;
        const r = Math.hypot(s.x, s.y, s.z);
        if (r > 400) {
            this.gravity.remove(s);
            body.dead = true;
        }
        if (r < 60 || body.gone || body.parent) return;
        let e = 0.5 * (s.vx ** 2 + s.vy ** 2 + s.vz ** 2);
        for (const o of this.gravity.bodies) if (o !== s) e -= G * o.m / Math.hypot(o.x - s.x, o.y - s.y, o.z - s.z);
        if (e < 0) return;
        body.gone = true;
        this.onEvent?.('escape', body);
    }

    /**
     * Quantos dos oito planetas seguem presos: energia específica
     * ½|v − vₕ|² − G·mₕ/r negativa em relação a alguma estrela ou buraco
     * negro, ou ao conjunto deles (órbita em volta de um par).
     */
    planetsLeft() {
        const hosts = this.gravity.bodies.filter((s) => s.m > 0.05);
        if (!hosts.length) return 0;
        const m = hosts.reduce((sum, s) => sum + s.m, 0), pair = { m };
        for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) pair[k] = hosts.reduce((sum, s) => sum + s.m * s[k], 0) / m;
        const bound = (p, h) => 0.5 * ((p.vx - h.vx) ** 2 + (p.vy - h.vy) ** 2 + (p.vz - h.vz) ** 2) < G * h.m / Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z);
        return this.planets.slice(0, 8).filter((b) => !b.dead && [...hosts, pair].some((h) => bound(b.state, h))).length;
    }

    /**
     * Limita a rotação mostrada: acima de ~100°/s o globo viraria um borrão.
     * O atraso acumulado se desfaz sozinho quando o tempo desacelera.
     */
    slip(lag, advance, dt) {
        const cap = LAG * dt;
        if (Math.abs(advance) > cap) return wrapPi(lag + Math.sign(advance) * cap - advance);
        return lag * Math.exp(-3 * dt);
    }

    /** Posições na cena, inclusive das luas do astro visitado. */
    arrange(focus, days, dt) {
        const roots = this.roots, family = focus ? focus.parent || focus : null;
        for (const b of roots) this.toScene(b.at, b.node.position);
        for (const planet of this.planets) {
            const near = planet === family && !planet.dead;
            for (const moon of planet.moons) {
                moon.node.visible = near;
                if (!near) continue;
                moon.orbitLag = this.slip(moon.orbitLag, 2 * Math.PI * days / moon.def.period, dt);
                moonOffset(moon.def, planet.axes, this.days + moon.orbitLag / (2 * Math.PI) * moon.def.period, moon.offset);
                const km = Math.hypot(moon.offset.x, moon.offset.y, moon.offset.z), R = didacticRadius(planet.def);
                const far = geometric(R * (2.2 + 0.9 * Math.log(km / planet.def.km)), km / AU_KM * KR, this.real);
                turn(moon.offset, moon.node.position).multiplyScalar(far / km).add(planet.node.position);
                Object.assign(moon.at, planet.at);
            }
        }
    }

    /** Tamanho, orientação, luz e uniformes para a câmera atual. */
    shade(camera, focus, days, dt, view) {
        const { v, w } = scratch;
        this.time += dt;
        const roots = this.roots, family = focus ? focus.parent || focus : null;
        const lamps = roots.filter((b) => b.def.light && !b.dead);
        const pixels = view.height / (2 * Math.tan(camera.fov * Math.PI / 360));
        // Perto de um astro o olho se adapta à luz (estrelas recuam) e os vizinhos
        // encolhem até o tamanho aparente verdadeiro, 1,6× ampliado: pontos no céu.
        const close = focus ? smooth(40, 6, camera.position.distanceTo(focus.node.position) / this.radius(focus)) : 0;
        const all = this.visible = roots.flatMap((b) => [b, ...b.moons.filter((m) => m.node.visible)]);
        for (const body of all) {
            const { def, uniforms: u, node } = body;
            node.visible = !body.dead;
            if (body.path) body.path.mesh.visible = view.paths && !body.dead;
            if (body.dead) continue;
            const dist = body.dist = node.position.distanceTo(camera.position);
            let natural = this.radius(body);
            if (close && body !== family && body.parent !== family) {
                const far = Math.hypot(body.at.x - family.at.x, body.at.y - family.at.y, body.at.z - family.at.z);
                natural = geometric(natural, Math.min(natural, 1.6 * dist * body.km / AU_KM / far), close);
            }
            const least = (body.parent ? 1.3 : def.kind === 'star' ? 4 : def.mass < 1e21 ? 1.8 : 2.8) * dist / pixels;
            body.resize(Math.max(natural, least));
            body.pixels = body.size / dist * pixels;
            u.uCam.value.copy(camera.position).sub(node.position).divideScalar(body.size);
            if (body.globe.geometry !== QUAD) {
                const geometry = spheres[body.pixels > 30 ? 0 : 1];
                body.globe.geometry = geometry;
                if (body.air) {
                    body.air.geometry = geometry;
                    body.air.visible = body.pixels > 5;
                }
            }
            if (def.kind === 'star') this.placeStar(body, camera, dist, pixels, all);
            else if (def.kind === 'hole') {
                body.look.uTime.value = this.time;
                body.globe.material.uniforms.uSize.value = 13;
                body.globe.scale.setScalar(body.size);
                node.quaternion.identity();
                body.look.uRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
                body.look.uUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
            } else this.lightBody(body, lamps, close, v);

            // Orientação: rotação própria ou, nas luas, a face travada no planeta.
            if (body.parent) this.lockFace(body, w);
            else if (def.kind !== 'hole') {
                const rate = (def.spin ? def.spin[3] : 200) * Math.PI / 180;
                body.lag = this.slip(body.lag, rate * days, dt);
                const angle = (def.spin ? spinAngle(def.spin, this.days) : rate * this.days) + body.lag;
                turn(body.axes.node, v).multiplyScalar(Math.cos(angle)).addScaledVector(turn(body.axes.side, w), Math.sin(angle));
                body.orient(v);
                if (body.map.uFlow) body.map.uFlow.value += Math.min(Math.abs(days) * 0.4, dt * 0.05);
                if (body.map.uDrift) body.map.uDrift.value = (this.days * 0.013) % 1;
            }
        }
        for (const f of [...this.flashes]) {
            f.uniforms.uAge.value += dt / 1.5;
            this.toScene(f.at, f.mesh.position);
            f.uniforms.uSize.value = Math.max(f.size * mix(1, 0.05, this.real), 40 * f.mesh.position.distanceTo(camera.position) / pixels);
            if (f.uniforms.uAge.value < 1) continue;
            f.mesh.removeFromParent();
            f.mesh.material.dispose();
            this.flashes.splice(this.flashes.indexOf(f), 1);
        }
        this.fade.value = mix(1, 0.62, close);
        this.dustFade.value = focus && focus !== this.sun ? 1 - smooth(120, 30, camera.position.distanceTo(focus.node.position) / focus.size) : 1;
        this.dustPoints.visible = this.dustFade.value > 0.01;
        for (const b of roots) if (b.path) b.path.uniforms.uAlpha.value = (b.state && this.launched.includes(b) ? 0.9 : 0.55) * (family === b ? 1 - close : mix(1, 0.4, close));
    }

    /** Luz vinda de todas as estrelas vivas, normalizada pela distância habitual do astro. */
    lightBody(body, lamps, close, v) {
        const { uniforms: u, map, def, parent } = body;
        const host = parent || body;
        const sum = u.uSun.value.set(0, 0, 0);
        let power = 0, nearest = Infinity;
        for (const lamp of lamps) {
            const d2 = (lamp.at.x - host.at.x) ** 2 + (lamp.at.y - host.at.y) ** 2 + (lamp.at.z - host.at.z) ** 2 + 1e-4;
            const p = (lamp === this.sun ? 1 : 0.35) / d2;
            sum.addScaledVector(v.copy(lamp.node.position).sub(host.node.position).normalize(), p);
            power += p;
            nearest = Math.min(nearest, Math.sqrt(d2));
        }
        if (power === 0) sum.set(0, 1, 0);
        sum.normalize();
        const usual = this.gravity ? (host.home || 1) ** 2 : 1 / Math.max(power, 1e-9);
        u.uLight.value = Math.min(1.7, (power * usual) ** 0.4);
        u.uAmbient.value = mix(0.075, 0.011, clamp(u.uLight.value, 0, 1)) + 0.075 * (1 - close);
        u.uSunSize.value = SUN.km / AU_KM / nearest;
        // Sombras com a geometria verdadeira (em raios do próprio astro), não a da tela.
        const casters = parent ? [[parent, -1]] : body.moons.map((m) => [m, 1]);
        for (let i = 0; i < 4; i++) {
            const slot = map.uCaster.value[i], [other, sign] = casters[i] || [];
            if (!other || (!parent && !other.node.visible)) { slot.w = 0; continue; }
            turn(sign < 0 ? body.offset : other.offset, v).multiplyScalar(sign / def.km);
            slot.set(v.x, v.y, v.z, other.def.km / def.km);
        }
    }

    lockFace(moon, w) {
        w.copy(moon.parent.node.position).sub(moon.node.position).normalize();
        moon.orient(w);
    }

    placeStar(star, camera, dist, pixels, all) {
        const { v, w } = scratch;
        const { size, node, look, glare } = star;
        look.uTime.value = this.time;
        const ratio = dist / size;
        look.uBright.value = mix(0.95, 4.2, smooth(6, 60, ratio));
        const span = Math.max(size * 13, 90 * dist / pixels);
        glare.material.uniforms.uSize.value = span;
        glare.material.uniforms.uCore.value = Math.max(size / span, 0.045);
        // Planeta na frente apaga o brilho aos poucos, como num eclipse.
        let seen = 1;
        v.copy(node.position).sub(camera.position).normalize();
        for (const body of all) {
            if (body === star || body.dead || body.def.kind === 'star' || body.def.kind === 'hole') continue;
            w.copy(body.node.position).sub(camera.position);
            const d = w.length();
            if (d >= dist || body.pixels < 6) continue;
            const apart = Math.acos(clamp(w.dot(v) / d, -1, 1)), own = Math.min(0.5, size / dist);
            seen *= smooth(-own, own, apart - Math.asin(Math.min(1, body.size / d)));
        }
        glare.material.uniforms.uPower.value = seen * mix(0.09, 1, smooth(5, 45, ratio));
    }

    setView(width, height, dpr) {
        World.dpr.value = dpr;
        Path.view.value.set(width * dpr / 2, height * dpr / 2);
        Path.width.value = 1.05 * dpr;
        this.guide.uniforms.uWidth.value = 2 * dpr;
    }

    setReal(value) {
        this.real = value;
        Path.real.value = value;
    }
}
World.serial = 0;
World.dpr = { value: 1 };
World.sky = { value: BLANK };
/** Eixos galácticos na cena: centro em RA 266,405° Dec −28,936°, polo em 192,859° +27,128°. */
World.galaxy = (() => {
    const axis = (ra, dec) => turn(equator([ra, dec]).pole, new THREE.Vector3());
    const x = axis(266.405, -28.936), z = axis(192.859, 27.128), y = new THREE.Vector3().crossVectors(z, x);
    return { value: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeBasis(x, y, z)) };
})();
