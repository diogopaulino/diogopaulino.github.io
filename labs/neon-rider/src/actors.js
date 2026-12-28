/**
 * Tudo o que se move ou se apoia na rua: moto e piloto, trânsito, mobiliário, pedestres, fitas,
 * sombras de contato e halos. Peças repetidas saem em uma chamada por modelo (instâncias).
 */

import * as THREE from 'three';
import { DISTRICTS, ROAD } from './config.js?v=30';
import { adoptGeometry, objectMaterial, shared } from './glsl.js?v=30';
import { FLEET } from './traffic.js?v=30';
import { mulberry32 } from './utils.js?v=30';

const ID = { centro: 0, tunel: 1, liberdade: 2, ponte: 3 };
const TAU = Math.PI * 2;
/** Ponto da pista reaproveitado em todos os laços (nada de alocação por quadro). */
const at = {};
const linear = hex => new THREE.Color(hex);

/** Nome do nó → geometria pronta para os shaders e posição do pivô. */
export function readKit(gltf) {
    const out = {};
    for (const node of gltf.scene.children) {
        const mesh = node.isMesh ? node : node.children[0];
        out[node.name] = { geometry: adoptGeometry(mesh), pivot: node.position.clone() };
    }
    return out;
}

function quadGeometry(points) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
}

const dynamic = (max, size, fill = 0) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size).fill(fill), size);
    a.setUsage(THREE.DynamicDrawUsage);
    return a;
};

/* ---------------- instâncias ---------------- */

export class Crowd {
    constructor(scene, geometry, material, max) {
        const g = new THREE.InstancedBufferGeometry();
        g.setIndex(geometry.index);
        for (const [k, a] of Object.entries(geometry.attributes)) g.setAttribute(k, a);
        this.max = max;
        this.pos = dynamic(max, 4);
        this.loc = dynamic(max, 4);
        this.paint = dynamic(max, 3, 1);
        this.lit = dynamic(max, 4);
        g.setAttribute('iPos', this.pos);
        g.setAttribute('iLoc', this.loc);
        g.setAttribute('iPaint', this.paint);
        g.setAttribute('iLit', this.lit);
        this.mesh = new THREE.Mesh(g, material);
        this.mesh.frustumCulled = false;
        scene.add(this.mesh);
        this.n = 0;
    }

    begin() { this.n = 0; }

    /** Deixa em `at` o ponto do mundo, para quem quiser pendurar luz ou sombra ali. */
    add(course, s, x, yaw, scale, color, brake = 0, left = 0, right = 0, head = 1) {
        const i = this.n;
        if (i >= this.max) return;
        this.n++;
        course.point(s, x, at);
        this.pos.setXYZW(i, at.x, at.z, at.a, scale);
        this.loc.setXYZW(i, x, s, yaw, ID[course.blockAt(s).district]);
        if (color) this.paint.setXYZ(i, color.r, color.g, color.b);
        this.lit.setXYZW(i, brake, left, right, head);
    }

    end() {
        this.mesh.geometry.instanceCount = this.n;
        this.mesh.visible = this.n > 0;
        this.pos.needsUpdate = this.loc.needsUpdate = this.paint.needsUpdate = this.lit.needsUpdate = true;
    }
}

/**
 * Mesma peça em duas malhas: detalhada até NEAR metros e leve dali em diante.
 * O reflexo da pista usa sempre a leve, por isso as de perto são copiadas para o fim da lista dela.
 */
const NEAR = 70;

class Lod {
    constructor(scene, kit, name, material, max) {
        this.near = new Crowd(scene, kit[name].geometry, material, Math.min(max, 40));
        this.far = new Crowd(scene, (kit[name + '_longe'] ?? kit[name]).geometry, material, max + this.near.max);
    }

    begin() {
        this.near.begin();
        this.far.begin();
    }

    /** `d`: distância à frente da câmera, em metros. */
    add(d, ...item) { (Math.abs(d) < NEAR ? this.near : this.far).add(...item); }

    end() {
        const { near, far } = this;
        for (const k of ['pos', 'loc', 'paint', 'lit']) {
            const size = near[k].itemSize;
            far[k].array.set(near[k].array.subarray(0, near.n * size), far.n * size);
        }
        near.end();
        far.end();
        this.mirror(false);
    }

    mirror(on) {
        const { near, far } = this, n = far.n + (on ? near.n : 0);
        far.mesh.geometry.instanceCount = n;
        far.mesh.visible = n > 0;
        near.mesh.visible = !on && near.n > 0;
    }
}

/** Marcas no chão: sombra de contato (escurece) e poça de luz (soma), num só desenho. */
export class Decals {
    constructor(scene, max = 90) {
        const g = quadGeometry([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1]);
        this.max = max;
        this.place = dynamic(max, 4);
        this.shape = dynamic(max, 4);
        this.color = dynamic(max, 4);
        g.setAttribute('iPlace', this.place);
        g.setAttribute('iShape', this.shape);
        g.setAttribute('iColor', this.color);
        this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
            uniforms: { ...shared },
            vertexShader: /* glsl */ `
attribute vec4 iPlace; // x, z, rumo, altura
attribute vec4 iShape; // meia-largura, meio-comprimento, tipo
attribute vec4 iColor;
varying vec2 vP; varying vec4 vC; varying vec3 vW; varying vec2 vS;
flat varying int vK;
void main() {
    vP = position.xz; vC = iColor; vS = iShape.xy; vK = int(iShape.z + .5);
    vec2 q = position.xz * iShape.xy;
    float c = cos(iPlace.z), s = sin(iPlace.z);
    vW = vec3(iPlace.x + c * q.x - s * q.y, iPlace.w, iPlace.y + s * q.x + c * q.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`,
            fragmentShader: /* glsl */ `
uniform float uMirror, uFogD; uniform vec3 uCam;
varying vec2 vP; varying vec4 vC; varying vec3 vW; varying vec2 vS;
flat varying int vK;
void main() {
    if (uMirror > .5) discard;
    float fog = exp(-pow(length(vW - uCam) * uFogD, 1.4));
    if (vK == 0) {
        vec2 q = abs(vP) * vS - vS + .42;
        float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
        gl_FragColor = vec4(0., 0., 0., smoothstep(.42, -.30, d) * vC.a * fog);
    } else if (vK == 1) {
        // Facho: nasce estreito e abre para a frente.
        float t = .5 - vP.y * .5, w = .16 + t * .84;
        float k = smoothstep(1., .1, abs(vP.x) / w) * smoothstep(0., .10, t) * pow(1. - t, 1.7);
        gl_FragColor = vec4(vC.rgb * k * fog, 0.);
    } else {
        float k = exp(-dot(vP, vP) * 3.4) * smoothstep(1., .6, length(vP));
        gl_FragColor = vec4(vC.rgb * k * fog, 0.);
    }
}`,
            transparent: true, depthWrite: false,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 4;
        scene.add(this.mesh);
        this.n = 0;
    }

    begin() { this.n = 0; }

    /** kind: 0 sombra, 1 facho, 2 mancha redonda. */
    add(x, z, a, y, w, l, kind, r, g, b, alpha = 0) {
        if (this.n >= this.max) return;
        const i = this.n++;
        this.place.setXYZW(i, x, z, a, y);
        this.shape.setXYZW(i, w, l, kind, 0);
        this.color.setXYZW(i, r, g, b, alpha);
    }

    end() {
        this.mesh.geometry.instanceCount = this.n;
        this.place.needsUpdate = this.shape.needsUpdate = this.color.needsUpdate = true;
    }
}

/** Halos que olham para a câmera. Tipos: 0 brilho de lente, 1 cone de luz na garoa, 2 névoa. */
export class Glows {
    constructor(scene, max = 300) {
        const g = quadGeometry([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
        this.max = max;
        this.center = dynamic(max, 4);
        this.color = dynamic(max, 4);
        g.setAttribute('iCenter', this.center);
        g.setAttribute('iColor', this.color);
        this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
            uniforms: { ...shared },
            vertexShader: /* glsl */ `
attribute vec4 iCenter; // centro e raio
attribute vec4 iColor;  // cor e tipo
uniform float uFogD;
varying vec2 vP; varying vec3 vC;
flat varying int vK;
void main() {
    vP = position.xy; vK = int(iColor.w + .5);
    vec4 v = viewMatrix * vec4(iCenter.xyz, 1.);
    float d = length(v.xyz);
    vC = iColor.rgb * exp(-pow(d * uFogD, 1.4));
    if (vK == 1) {
        // O cone desce da lâmpada até o chão e só gira em torno da vertical.
        vec3 up = vec3(viewMatrix * vec4(0., 1., 0., 0.));
        vec3 across = normalize(cross(up, v.xyz));
        float t = .5 - position.y * .5;
        v.xyz += across * position.x * mix(.18, iCenter.w * .42, t) - up * iCenter.y * t;
        vC *= smoothstep(3., 14., d);
    } else {
        v.xyz += vec3(position.xy * iCenter.w, 0.);
        v.xyz *= 1. - min(.35 / d, .5);
    }
    gl_Position = projectionMatrix * v;
}`,
            fragmentShader: /* glsl */ `
varying vec2 vP; varying vec3 vC;
flat varying int vK;
void main() {
    float d = length(vP), k;
    if (vK == 1) { float t = .5 - vP.y * .5; k = pow(1. - t, 1.6) * smoothstep(1., .0, abs(vP.x)) * smoothstep(0., .03, t); }
    else if (vK == 2) k = exp(-d * d * 3.) * smoothstep(1., .5, d);
    else k = (exp(-d * d * 26.) * 1.3 + exp(-d * 5.2) * .42 + exp(-abs(vP.y) * 42.) * exp(-abs(vP.x) * 3.6) * .30) * smoothstep(1., .75, d);
    gl_FragColor = vec4(vC * k, 1.);
}`,
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
        }));
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 8;
        scene.add(this.mesh);
        /** Os primeiros `fixed` são dos postes e só mudam quando o quarteirão muda. */
        this.fixed = 0;
        this.n = 0;
    }

    begin() { this.n = this.fixed; }

    add(x, y, z, size, r, g, b, kind = 0) {
        if (this.n >= this.max) return;
        const i = this.n++;
        this.center.setXYZW(i, x, y, z, size);
        this.color.setXYZW(i, r, g, b, kind);
    }

    end() {
        this.mesh.geometry.instanceCount = this.n;
        this.center.needsUpdate = this.color.needsUpdate = true;
    }
}

/* ---------------- mobiliário e pedestres ---------------- */

export class Street {
    constructor(scene, kit, quality, glows) {
        this.quality = quality;
        this.glows = glows;
        const mat = objectMaterial('INST');
        const make = (name, max) => new Lod(scene, kit, name, mat, max);
        this.sets = {
            poste: make('poste', 72), suzuranto: make('suzuranto', 84), palmeira: make('palmeira', 60), semaforo: make('semaforo', 16),
            orelhao: make('orelhao', 24), banca: make('banca', 12), ponto: make('ponto', 16), lixeira: make('lixeira', 40)
        };
        this.people = [1, 2, 3, 4, 5].map(i => make('pessoa' + i, 30));
        this.all = [...Object.values(this.sets), ...this.people];
        this.tapes = new Crowd(scene, kit.fita.geometry, mat, 8);
        this.at = null;
    }

    mirror(on) { for (const c of this.all) c.mirror(on); }

    setCourse(course) {
        this.course = course;
        this.at = null;
    }

    /** Remonta a cada 20 m, para as peças trocarem de malha conforme se aproximam. */
    update(s) {
        const { course, sets, quality, glows, all } = this;
        const step = Math.floor(s / 20);
        if (step === this.at) return;
        this.at = step;
        const i = course.blockAt(s).i, here = step * 20 + 10;
        for (const c of all) c.begin();
        glows.fixed = 0;
        glows.begin();
        const last = Math.min(course.blocks.length - 1, i + quality.view);
        for (let j = Math.max(0, i - 1); j <= last; j++) {
            const b = course.blocks[j], r = mulberry32(b.i * 7919 + 5), d = DISTRICTS[b.district];
            const put = (set, u, x, yaw = 0, scale = 1) => set.add(b.s0 + u - here, course, b.s0 + u, x, x < 0 ? yaw + Math.PI : yaw, scale);
            if (b.district === 'tunel') continue;
            const lanterns = b.district === 'liberdade';
            const poleX = lanterns ? 8.4 : b.district === 'ponte' ? 9.25 : 8.2;
            const lamp = linear(d.lamp);
            for (let u = d.pitch / 2; u < ROAD.block; u += d.pitch) for (const side of [1, -1]) {
                put(lanterns ? sets.suzuranto : sets.poste, u, side * poleX);
                course.point(b.s0 + u, side * (lanterns ? poleX : poleX - 2.6), at);
                if (lanterns) glows.add(at.x, 5.1, at.z, 2.1, lamp.r * 0.55, lamp.g * 0.5, lamp.b * 0.45);
                else {
                    glows.add(at.x, 8.95, at.z, 2.6, lamp.r * 1.7, lamp.g * 1.6, lamp.b * 1.5);
                    if (quality.detail > 0.5 && j <= i + 2) glows.add(at.x, 8.9, at.z, 9, lamp.r * 0.055, lamp.g * 0.055, lamp.b * 0.055, 1);
                }
            }
            if (b.district === 'ponte') continue;
            put(sets.semaforo, 112, 8.3);
            put(sets.semaforo, 8, -8.3);
            if (!lanterns) for (const u of [30, 60, 90]) for (const side of [1, -1]) if (r() < 0.72) put(sets.palmeira, u + r() * 2, side * 8.7, r() * TAU, 0.92 + r() * 0.3);
            for (const side of [1, -1]) {
                for (const u of [20, 27, 37, 52, 67, 82, 99]) {
                    const k = r();
                    if (k < 0.20) put(sets.lixeira, u, side * 8.3);
                    else if (k < 0.36) put(sets.orelhao, u, side * 8.6);
                    else if (k < 0.48) put(sets.ponto, u, side * 9.4);
                    else if (k < 0.58 && !lanterns) put(sets.banca, u, side * 9.9);
                }
                const n = Math.round((lanterns ? 11 : 7) * quality.detail);
                for (let q = 0; q < n; q++) put(this.people[Math.floor(r() * 5)], 9 + r() * 102, side * (9.3 + r() * 2.5), (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.9, 0.96 + r() * 0.12);
            }
        }
        for (const c of all) c.end();
        glows.fixed = glows.n;
    }

    /** Fitas VHS: giram e flutuam sobre a faixa. */
    drawTapes(tapes, s, time) {
        this.tapes.begin();
        const c = shared.uAccent.value;
        for (const t of tapes) {
            const d = t.s - s;
            if (t.taken || d < -8 || d > 260) continue;
            this.tapes.add(this.course, t.s, t.x, time * 1.9 + t.s, 1, null);
            this.glows.add(at.x, 1.0, at.z, 1.5, c.r * 0.55, c.g * 0.55, c.b * 0.55, 0);
            this.glows.add(at.x, 2.4, at.z, 2.6, c.r * 0.10, c.g * 0.10, c.b * 0.10, 1);
        }
        this.tapes.end();
    }
}

/* ---------------- trânsito ---------------- */

/** Afastamento lateral dos faróis, altura do farol e altura da lanterna (m). */
const LAMP = {
    seda: [0.62, 0.66, 0.78], taxi: [0.62, 0.66, 0.78], hatch: [0.56, 0.62, 0.74], perua: [0.60, 0.68, 0.80],
    esportivo: [0.66, 0.56, 0.72], onibus: [0.95, 0.72, 1.05], caminhao: [0.82, 0.78, 0.92]
};

export class Cars {
    constructor(scene, kit, glows, decals) {
        const mat = objectMaterial('INST');
        this.sets = {};
        for (const kind of Object.keys(FLEET)) this.sets[kind] = new Lod(scene, kit, kind, mat, 26);
        this.glows = glows;
        this.decals = decals;
        this.colors = new Map();
    }

    mirror(on) { for (const k in this.sets) this.sets[k].mirror(on); }

    draw(traffic, course, alpha, bikeS) {
        const { glows, decals } = this;
        for (const k in this.sets) this.sets[k].begin();
        for (const car of traffic.cars) {
            if (!car.live) continue;
            const s = car.ps + (car.s - car.ps) * alpha, x = car.px + (car.x - car.px) * alpha;
            const far = s - bikeS;
            if (far > 460) continue;
            if (!this.colors.has(car.paint)) this.colors.set(car.paint, linear(car.paint));
            const oncoming = car.dir < 0, yaw = (oncoming ? Math.PI : 0) + traffic.yaw(car) * car.dir;
            const turn = car.turn && (car.signalT > 0 || car.shiftT >= 0) ? car.turn : 0;
            const brake = car.brakeT > 0 ? 1 : 0;
            this.sets[car.kind].add(far * 1.6, course, s, x, yaw, 1, this.colors.get(car.paint), brake, turn < 0 ? 1 : 0, turn > 0 ? 1 : 0, 1);
            const [lx, hy, ty] = LAMP[car.kind];
            const a = at.a + yaw, fx = Math.sin(a), fz = -Math.cos(a), rx = Math.cos(a), rz = Math.sin(a);
            const cx = at.x, cz = at.z, h = car.l / 2 + 0.02;
            decals.add(cx, cz, a, 0.022, car.w / 2 + 0.32, car.l / 2 + 0.32, 0, 0, 0, 0, 0.86);
            if (far < 200) decals.add(cx + fx * (h + 6), cz + fz * (h + 6), a, 0.03, 2.6, 6.2, 1, 0.56, 0.51, 0.38);
            if (far < 160) decals.add(cx - fx * (h + 0.9), cz - fz * (h + 0.9), a, 0.026, 1.5, 1.4, 2, 0.34 + brake * 0.9, 0.01, 0.01);
            for (const q of [-lx, lx]) {
                // Farol de frente ofusca; lanterna cresce na freada.
                if (oncoming) glows.add(cx + fx * h + rx * q, hy, cz + fz * h + rz * q, 1.5, 1.9, 1.7, 1.35);
                else glows.add(cx - fx * h + rx * q, ty, cz - fz * h + rz * q, 0.75 + brake * 0.45, 1.0 + brake * 1.6, 0.05, 0.035);
            }
        }
        for (const k in this.sets) this.sets[k].end();
    }
}

/* ---------------- moto e piloto ---------------- */

/** Eixo da direção, inclinado 24° para trás. */
const RAKE = new THREE.Vector3(0, Math.cos(0.42), Math.sin(0.42));
const turnQ = new THREE.Quaternion();

export class Rider {
    constructor(scene, kit) {
        this.uniforms = {
            uLoc: { value: new THREE.Vector4() }, uRoot: { value: new THREE.Vector2() },
            uLit: { value: new THREE.Vector4(0, 0, 0, 1) }, uGhost: { value: 0 }
        };
        const mat = objectMaterial('MOTO', this.uniforms);
        const part = name => {
            const m = new THREE.Mesh(kit[name].geometry, mat);
            m.frustumCulled = false;
            m.position.copy(kit[name].pivot);
            this.parts.push([m, kit[name].geometry, kit[name + '_longe'].geometry]);
            return m;
        };
        this.parts = [];
        this.root = new THREE.Group();
        this.lean = new THREE.Group();
        this.body = new THREE.Group();
        this.moto = part('moto');
        this.fork = part('direcao');
        this.front = part('rodaF');
        this.rear = part('rodaT');
        this.torso = part('piloto');
        this.head = part('cabeca');
        this.torsoBase = this.torso.position.clone();
        this.head.position.sub(this.torsoBase);
        this.torso.add(this.head);
        this.body.add(this.moto, this.fork, this.torso);
        this.lean.add(this.body, this.rear, this.front);
        this.root.add(this.lean);
        scene.add(this.root);
        this.spin = 0;
        this.tuck = 0;
        this.shift = 0;
        this.tail = new THREE.Vector3();
        this.foot = new THREE.Vector3();
    }

    mirror(on) { for (const [m, full, light] of this.parts) m.geometry = on ? light : full; }

    /** pose: { s, x, v, vy, lean, pitch, nitro, brake, down (0..1 de queda), side (−1 ou 1) } */
    draw(pose, dt, course) {
        const { s, x, v, down, side } = pose;
        course.point(s, x, at);
        const yaw = Math.atan2(pose.vy, Math.max(v, 4)) * 0.8 + down * side * 1.1;
        this.root.position.set(at.x, 0, at.z);
        this.root.rotation.y = -at.a - yaw;
        const lean = pose.lean * (1 - down) + down * side * 1.28;
        this.lean.rotation.z = -lean;
        // Deitada, a moto apoia no ombro do pneu e não no centro da banda.
        this.lean.position.set(Math.sin(lean) * -0.05, (1 - Math.cos(lean)) * 0.07 + down * 0.12, 0);
        this.body.rotation.x = -pose.pitch * 0.8;
        this.body.position.y = -Math.abs(pose.pitch) * 0.10 + Math.sin(s * 1.7) * Math.min(v / 60, 1) * 0.0035;
        this.spin = (this.spin - v * dt / 0.32) % TAU;
        this.rear.rotation.x = this.spin;
        const steer = THREE.MathUtils.clamp(-pose.lean * 0.16 * (1 - Math.min(v / 90, 0.7)), -0.3, 0.3);
        turnQ.setFromAxisAngle(RAKE, steer);
        this.fork.quaternion.copy(turnQ);
        this.front.rotation.set(this.spin, 0, 0);
        this.front.quaternion.premultiply(turnQ);
        const k = 1 - Math.exp(-dt * 7);
        this.tuck += (Math.min(1, v / 62) * 0.9 + (pose.nitro ? 0.5 : 0) - pose.brake * 0.9 - this.tuck) * k;
        this.shift += (pose.lean - this.shift) * k;
        // O piloto pendura o corpo para dentro e mantém o olhar no horizonte.
        this.torso.position.copy(this.torsoBase);
        this.torso.position.x += this.shift * 0.085 + side * down * 0.35;
        this.torso.position.z += down;
        this.torso.rotation.set(-this.tuck * 0.06, 0, -this.shift * 0.11 + side * down * 0.4);
        this.head.rotation.set(this.tuck * 0.05, -this.shift * 0.32, this.shift * 0.34);
        this.uniforms.uLoc.value.set(x, s, at.a, ID[course.blockAt(s).district]);
        this.uniforms.uRoot.value.set(at.x, at.z);
        this.uniforms.uLit.value.set(pose.brake > 0.05 ? 1 : 0, 0, 0, 1);
        this.root.updateMatrixWorld(true);
        this.tail.set(0, 0.93, 1.02).applyMatrix4(this.body.matrixWorld);
        this.foot.set(0, 0.1, 0.95).applyMatrix4(this.root.matrixWorld);
        shared.uBike.value.set(x, s, 0.82, yaw);
    }
}
