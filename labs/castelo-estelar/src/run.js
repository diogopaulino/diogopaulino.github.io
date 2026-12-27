/**
 * Corrida da Meia-Noite: o que acontece no caminho entre a aldeia e o portão.
 *
 * REGRAS
 *   relógio   começa em T0 = max(11, 24 − 2,5·(noite − 1)) s e só anda depois do primeiro passo
 *             estrela + max(2,2, 4 − 0,4·(noite − 1)) s · sombra desfeita + 1 s · tropeço − 3 s
 *   poeira    faíscas a cada 2,1 m do traçado. Raio de ímã 2,3 m (3,6 m no impulso)
 *   sequência n faíscas com menos de 1,8 s entre elas. Multiplicador = 1 + ⌊n / 12⌋, até ×6
 *             A corrida acelera junto: v = 8,4 + 2,4·min(1, n / 48) m/s
 *   pontos    faísca 10 · sombra 150 · estrela 250 (vezes o multiplicador) · 40 por segundo restante
 *   coroas    chegar ao portão · recolher 80 % da poeira · não tropeçar
 *
 * OBSTÁCULOS (um toque tira 3 s, zera a sequência e empurra para trás; 1,3 s de trégua)
 *   espinheiro  0,75 m de altura, atravessa o caminho: pular ou cortar com o impulso
 *   sombra      vaivém  p = P(s) + lado·A·sin(ω·t + φ)
 *               caçadora: parada até 15 m, depois persegue a 4,6·k m/s
 *               some com o impulso ou com um pulo em cima (que devolve impulso para o alto)
 *   as sombras deixadas para trás se apagam em 0,25 s
 *   k = 1 + 0,14·(noite − 1)
 *
 * Custo: 3 malhas instanciadas (poeira, sombras, espinheiros), sem alocação por quadro.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../../shared/gfx/core.js';

const STEP = 2.1;
const CHAIN = 1.8;
export const KILL_TIME = 1;
const NOTE = { dust: 10, shadow: 150, star: 250, second: 40 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Espinheiros e sombras em fração do traçado. `night`: primeira noite em que aparecem. */
const BRAMBLES = [
    { f: 0.115 }, { f: 0.25, night: 2 }, { f: 0.335 }, { f: 0.475 }, { f: 0.56, night: 2 }, { f: 0.645 }, { f: 0.73, night: 3 }, { f: 0.79 }, { f: 0.93 }
];
const SHADOWS = [
    { f: 0.17, amp: 2.2, w: 1.5 }, { f: 0.285, hunter: true }, { f: 0.42, amp: 1.3, w: 1.9 }, { f: 0.52, amp: 1.4, w: 2.2 },
    { f: 0.605, hunter: true }, { f: 0.69, amp: 1.4, w: 2.5 }, { f: 0.84, amp: 1.3, w: 2.1 },
    { f: 0.07, amp: 2.4, w: 1.8, night: 2 }, { f: 0.37, hunter: true, night: 2 }, { f: 0.765, hunter: true, night: 3 }, { f: 0.895, amp: 2.2, w: 2.6, night: 4 }
];

/** Traçado com comprimento de arco: P(s), tangente e a posição s mais próxima de um ponto. */
export class Track {
    constructor(course) {
        this.xs = course.xs;
        this.zs = course.zs;
        this.n = course.count - 1;
        this.length = course.length;
        this.ds = this.length / this.n;
    }

    at(s, out) {
        const f = clamp(s / this.ds, 0, this.n - 1e-4);
        const i = Math.floor(f);
        const u = f - i;
        const dx = this.xs[i + 1] - this.xs[i];
        const dz = this.zs[i + 1] - this.zs[i];
        const l = Math.hypot(dx, dz) || 1;
        out.x = this.xs[i] + dx * u;
        out.z = this.zs[i] + dz * u;
        out.tx = dx / l;
        out.tz = dz / l;
        return out;
    }

    /** s mais próximo de (x, z), procurado a ±`span` m do último (o traçado passa perto de si mesmo). */
    nearest(x, z, last = null, span = 24) {
        const i0 = last === null ? 0 : Math.max(0, Math.floor((last - span) / this.ds));
        const i1 = last === null ? this.n : Math.min(this.n, Math.ceil((last + span) / this.ds));
        let best = Infinity;
        let bi = i0;
        for (let i = i0; i <= i1; i++) {
            const d = (this.xs[i] - x) ** 2 + (this.zs[i] - z) ** 2;
            if (d < best) {
                best = d;
                bi = i;
            }
        }
        this.off = Math.sqrt(best);
        return bi * this.ds;
    }
}

function dustMesh(count) {
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    const pos = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aDust', pos);
    geo.instanceCount = count;
    const uTime = { value: 0 };
    const mat = new THREE.ShaderMaterial({
        name: 'poeira',
        uniforms: { uTime },
        vertexShader: /* glsl */ `
            attribute vec4 aDust; // xyz + tamanho
            uniform float uTime;
            varying vec2 vQ;
            varying float vPulse;
            void main() {
                float ph = aDust.x * 1.7 + aDust.z * 0.9;
                vec3 p = aDust.xyz + vec3(0.0, 0.1 * sin(uTime * 3.0 + ph), 0.0);
                vPulse = 0.8 + 0.2 * sin(uTime * 6.0 + ph * 3.0);
                float a = uTime * 1.4 + ph;
                vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
                vec4 mv = viewMatrix * vec4(p, 1.0);
                mv.xy += q * aDust.w;
                vQ = position.xy * 2.0;
                gl_Position = projectionMatrix * mv;
            }`,
        // estrela de quatro pontas: |x|·|y| pequeno perto dos eixos + miolo redondo
        fragmentShader: /* glsl */ `
            varying vec2 vQ;
            varying float vPulse;
            void main() {
                float d = length(vQ);
                float ray = max(0.0, 1.0 - d) * exp(-abs(vQ.x * vQ.y) * 42.0);
                float core = exp(-d * d * 20.0);
                vec3 c = vec3(1.0, 0.76, 0.34) * ray * 1.3 + vec3(1.0, 0.92, 0.7) * core * 1.7;
                gl_FragColor = vec4(c * vPulse, 1.0);
            }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    mesh.name = 'poeira-de-estrela';
    return { mesh, pos, uTime };
}

/** Sombra: chama escura com borda violeta, ponta que balança e barra esfiapada; os olhos saem do próprio shader. */
function shadowMesh(count) {
    const geo = new THREE.SphereGeometry(0.72, 22, 16);
    const uTime = { value: 0 };
    const mat = new THREE.ShaderMaterial({
        name: 'sombras',
        uniforms: { uTime },
        vertexShader: /* glsl */ `
            uniform float uTime;
            varying vec3 vL;
            varying vec3 vN;
            varying vec3 vV;
            void main() {
                vec3 p = position;
                vL = normalize(position);
                float ph = instanceMatrix[3].x + instanceMatrix[3].z;
                float down = max(0.0, -vL.y);
                float top = pow(max(0.0, vL.y), 3.0);
                p.y -= down * (0.42 + 0.13 * sin(uTime * 6.0 + ph + atan(p.x, p.z) * 7.0));
                p.xz *= 1.0 + down * 0.12;
                p.y += top * 0.6;
                p.x += top * 0.3 * sin(uTime * 3.2 + ph);
                p.xz *= 1.0 - top * 0.35;
                p += vL * 0.035 * sin(uTime * 4.0 + vL.y * 7.0 + vL.x * 5.0 + ph);
                vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
                vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
                vV = normalize(-mv.xyz);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: /* glsl */ `
            varying vec3 vL;
            varying vec3 vN;
            varying vec3 vV;
            void main() {
                float rim = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.0);
                vec3 c = mix(vec3(0.012, 0.006, 0.03), vec3(0.5, 0.16, 1.15), rim);
                vec2 e = vec2(abs(vL.x) - 0.3, vL.y - 0.2 - 0.25 * (abs(vL.x) - 0.3));
                float eye = (1.0 - smoothstep(0.09, 0.15, length(e * vec2(1.0, 1.5)))) * step(0.0, vL.z);
                gl_FragColor = vec4(mix(c, vec3(2.0, 1.7, 2.6), eye), 1.0);
            }`
    });
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.name = 'sombras';
    return { mesh, uTime };
}

/** Espinheiro: cinco arcos torcidos com espinhos, 4,4 m de largura (x local) e 0,75 m de altura. */
function brambleMesh(count) {
    const rnd = seeded(77);
    const parts = [];
    const m = new THREE.Matrix4();
    for (let i = 0; i < 6; i++) {
        const R = 0.62 + rnd() * 0.45;
        const x = -1.7 + i * 0.68 + (rnd() - 0.5) * 0.2;
        const squash = (0.62 + rnd() * 0.18) / R;
        const place = new THREE.Matrix4().makeRotationY((rnd() - 0.5) * 1.1);
        place.premultiply(m.makeScale(1, squash, 1)).premultiply(new THREE.Matrix4().makeTranslation(x, -0.04, (rnd() - 0.5) * 0.4));
        parts.push(new THREE.TorusGeometry(R, 0.075 + rnd() * 0.03, 5, 12, Math.PI).applyMatrix4(place));
        for (let k = 1; k < 8; k++) {
            const a = (k / 8) * Math.PI;
            const cone = new THREE.ConeGeometry(0.05, 0.24, 4);
            cone.translate(0, 0.14, 0);
            cone.rotateZ(a - Math.PI / 2 + (rnd() - 0.5) * 0.9);
            cone.rotateX((rnd() - 0.5) * 1.6);
            cone.translate(Math.cos(a) * R, Math.sin(a) * R, 0);
            parts.push(cone.applyMatrix4(place));
        }
    }
    // haste escura, espinho aceso: a cor do vértice pesa a emissão
    for (const g of parts) {
        const glow = g.type === 'ConeGeometry' ? 1 : 0.22;
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(glow), 3));
    }
    const geo = mergeGeometries(parts.map((g) => g.toNonIndexed()));
    geo.computeVertexNormals();
    for (const g of parts) g.dispose();
    const mat = new THREE.MeshStandardMaterial({ color: 0x4a2d63, emissive: 0x9a35ff, emissiveIntensity: 0.9, roughness: 0.75, vertexColors: true });
    mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;');
    };
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.name = 'espinheiros';
    return mesh;
}

export class NightRun {
    /**
     * @param {THREE.Scene} scene
     * @param {{ world, track: Track, magic }} o  world = WalkWorld (altura do chão), magic = fagulhas
     */
    constructor(scene, { world, track, magic }) {
        this.world = world;
        this.track = track;
        this.magic = magic;
        this.group = new THREE.Group();
        this.group.name = 'corrida';
        scene.add(this.group);
        this._p = { x: 0, z: 0, tx: 0, tz: 1 };
        this._m = new THREE.Matrix4();
        this._q = new THREE.Quaternion();
        this._up = new THREE.Vector3(0, 1, 0);
        this._v = new THREE.Vector3();
        this._s = new THREE.Vector3();
        /** Avisos do quadro para som e HUD: preenchidos em update(). */
        this.ev = { dust: 0, kill: 0, hit: false, cut: 0, stomp: false, timeUp: false };

        const L = track.length;
        this.brambles = BRAMBLES.map((b) => {
            const p = track.at(b.f * L, this._p);
            return { s: b.f * L, night: b.night ?? 1, x: p.x, z: p.z, tx: p.tx, tz: p.tz, y: world.ground(p.x, p.z), on: false };
        });
        this.brambleMesh = brambleMesh(this.brambles.length);

        // poeira: serpenteia no caminho e faz um arco por cima de cada espinheiro
        const list = [];
        for (let s = 7; s < L - 5; s += STEP) {
            const p = track.at(s, this._p);
            world.ground(p.x, p.z);
            let side = Math.sin(s * 0.17) * (world.onDeck ? 1.05 : 1.7);
            let lift = 0.95;
            for (const b of this.brambles) {
                const u = Math.abs(s - b.s) / 3.6;
                if (u < 1) {
                    side *= u * u;
                    lift += 1.35 * (1 - u * u);
                }
            }
            const x = p.x - p.tz * side;
            const z = p.z + p.tx * side;
            list.push({ x0: x, y0: world.ground(x, z) + lift, z0: z, x, y: 0, z, on: true, pull: false });
        }
        this.dust = list;
        this.dustGfx = dustMesh(list.length);

        this.shadows = SHADOWS.map((o, i) => ({ ...o, night: o.night ?? 1, s: o.f * L, ph: i * 1.9, x: 0, y: 0, z: 0, on: false, awake: false, fade: 1 }));
        this.shadowGfx = shadowMesh(this.shadows.length);
        this.group.add(this.brambleMesh, this.dustGfx.mesh, this.shadowGfx.mesh);
        this.start(1);
    }

    get total() {
        return this.dust.length;
    }

    get mult() {
        return Math.min(6, 1 + Math.floor(this.chain / 12));
    }

    /** Quanto a sequência acelera a corrida (m/s). */
    get boost() {
        return 2.4 * Math.min(1, this.chain / 48);
    }

    /** Coroas da noite: chegada, poeira e corrida limpa. */
    get crowns() {
        return [true, this.got >= this.total * 0.8, this.hits === 0];
    }

    start(night, score = 0) {
        this.night = night;
        this.k = 1 + 0.14 * (night - 1);
        this.time = Math.max(11, 24 - 2.5 * (night - 1));
        this.starTime = Math.max(2.2, 4 - 0.4 * (night - 1));
        this.score = score;
        this.got = 0;
        this.hits = 0;
        this.kills = 0;
        this.chain = 0;
        this.bestChain = 0;
        this.chainT = 0;
        this.safe = 0;
        this.running = false;
        this.over = false;
        this.s = 0;
        for (const d of this.dust) {
            d.x = d.x0;
            d.y = d.y0;
            d.z = d.z0;
            d.on = true;
            d.pull = false;
        }
        for (const b of this.brambles) b.on = night >= b.night;
        for (const h of this.shadows) {
            h.on = night >= h.night;
            h.awake = false;
            h.fade = 1;
            this._patrol(h, 0);
        }
        this._writeBrambles();
        this._writeDust();
    }

    /** Some com tudo o que ainda ameaça (chegada ao portão, passeio livre). */
    clear() {
        this.running = false;
        this.over = true;
        for (const b of this.brambles) b.on = false;
        for (const h of this.shadows) h.on = false;
        this._writeBrambles();
        this._writeShadows(0, 0);
    }

    addStar() {
        this.time += this.starTime;
        this.score += NOTE.star * this.mult;
    }

    /** Fecha a noite: converte o tempo que sobrou em pontos. */
    finish() {
        const left = Math.max(0, this.time);
        this.score += Math.round(left) * NOTE.second;
        const crowns = this.crowns;
        this.clear();
        return { left, crowns };
    }

    _writeBrambles() {
        this.brambles.forEach((b, i) => {
            // x local atravessa o caminho: a tangente vira o +Z local
            this._q.setFromAxisAngle(this._up, Math.atan2(b.tx, b.tz));
            this._m.compose(this._v.set(b.x, b.y, b.z), this._q, this._s.setScalar(b.on ? 1 : 0));
            this.brambleMesh.setMatrixAt(i, this._m);
        });
        this.brambleMesh.instanceMatrix.needsUpdate = true;
    }

    _writeDust() {
        const a = this.dustGfx.pos.array;
        this.dust.forEach((d, i) => {
            a[i * 4] = d.x;
            a[i * 4 + 1] = d.y;
            a[i * 4 + 2] = d.z;
            a[i * 4 + 3] = d.on ? 0.62 : 0;
        });
        this.dustGfx.pos.needsUpdate = true;
    }

    _patrol(h, t) {
        const p = this.track.at(h.s, this._p);
        const side = h.hunter ? 0 : h.amp * Math.sin(h.w * this.k * t + h.ph);
        h.x = p.x - p.tz * side;
        h.z = p.z + p.tx * side;
        h.y = this.world.ground(h.x, h.z);
    }

    _writeShadows(px, pz) {
        this.shadows.forEach((h, i) => {
            this._q.setFromAxisAngle(this._up, Math.atan2(px - h.x, pz - h.z));
            this._m.compose(this._v.set(h.x, h.y + 1.05, h.z), this._q, this._s.setScalar(h.on ? (h.awake ? 1.12 : 1) * h.fade : 0));
            this.shadowGfx.mesh.setMatrixAt(i, this._m);
        });
        this.shadowGfx.mesh.instanceMatrix.needsUpdate = true;
    }

    _spark(x, y, z, n, r, g, b, speed) {
        const rnd = Math.random;
        for (let i = 0; i < n; i++) {
            this.magic.spawn(x, y, z, (rnd() - 0.5) * speed, rnd() * speed * 0.7, (rnd() - 0.5) * speed, 0.35 + rnd() * 0.4, 2.5, 0.35, 0.07 + rnd() * 0.07, r, g, b, 0.4);
        }
    }

    /**
     * Avança a corrida. `W` = Walker (x, y, z, vy, dashT, grounded e os métodos knock/bounce).
     * Devolve `ev`, reaproveitado a cada quadro.
     */
    update(dt, t, W) {
        const ev = this.ev;
        ev.dust = ev.kill = ev.cut = 0;
        ev.hit = ev.stomp = ev.timeUp = false;
        this.dustGfx.uTime.value = t;
        this.shadowGfx.uTime.value = t;
        this.s = this.track.nearest(W.x, W.z, this.track.off > 30 ? null : this.s);
        if (this.over) return ev;
        if (!this.running && W.speed > 0.5) this.running = true;
        this.safe = Math.max(0, this.safe - dt);
        const dash = W.dashT > 0;

        // ---- poeira: ímã e coleta ----
        const reach = dash ? 3.6 : 2.3;
        const cy = W.y + 0.95;
        let dirty = false;
        for (const d of this.dust) {
            if (!d.on) continue;
            const dx = W.x - d.x;
            const dy = cy - d.y;
            const dz = W.z - d.z;
            const q = Math.hypot(dx, dy, dz);
            if (!d.pull && q < reach) d.pull = true;
            if (!d.pull) continue;
            dirty = true;
            const step = (W.speed + 13) * dt;
            if (q < 0.75 || step >= q) {
                d.on = false;
                ev.dust++;
                this._spark(d.x, d.y, d.z, 3, 2.2, 1.5, 0.6, 5);
            } else {
                d.x += (dx / q) * step;
                d.y += (dy / q) * step;
                d.z += (dz / q) * step;
            }
        }
        if (dirty) this._writeDust();
        if (ev.dust) {
            this.got += ev.dust;
            this.chain += ev.dust;
            this.chainT = CHAIN;
            this.bestChain = Math.max(this.bestChain, this.chain);
            this.score += ev.dust * NOTE.dust * this.mult;
        } else if (this.chain && this.running) {
            this.chainT -= dt;
            if (this.chainT <= 0) this.chain = 0;
        }

        // ---- espinheiros ----
        for (const b of this.brambles) {
            if (!b.on || Math.abs(b.s - this.s) > 6) continue;
            const dx = W.x - b.x;
            const dz = W.z - b.z;
            const along = dx * b.tx + dz * b.tz;
            const across = -dx * b.tz + dz * b.tx;
            if (Math.abs(along) > (dash ? 1.3 : 0.5) || Math.abs(across) > 2.35 || W.y - b.y > 0.6) continue;
            if (!dash && this.safe > 0) continue;
            b.on = false;
            this._writeBrambles();
            this._spark(b.x, b.y + 0.5, b.z, 16, 1.0, 0.35, 2.0, 8);
            if (dash) {
                ev.cut++;
                this.score += 50 * this.mult;
            } else this._hit(ev, W, b.x - b.tx, b.z - b.tz);
        }

        // ---- sombras ----
        for (const h of this.shadows) {
            if (!h.on) continue;
            const dx = W.x - h.x;
            const dz = W.z - h.z;
            const d = Math.hypot(dx, dz);
            if (h.hunter) {
                if (d < 15 && this.running) h.awake = true;
                if (h.awake && d > 0.3) {
                    const v = 4.6 * this.k * dt;
                    h.x += (dx / d) * v;
                    h.z += (dz / d) * v;
                    h.y = this.world.ground(h.x, h.z);
                }
            } else this._patrol(h, t);
            if (h.s < this.s - 3) {
                h.fade -= dt * 4;
                if (h.fade <= 0) h.on = false;
                continue;
            }
            const up = W.y - h.y;
            if (d > (dash ? 1.9 : 1.05) || up > 2.1) continue;
            const stomp = !W.grounded && W.vy < 0 && up > 0.75;
            if (dash || stomp) {
                h.on = false;
                ev.kill++;
                this.kills++;
                this.time += KILL_TIME;
                this.score += NOTE.shadow * this.mult;
                this._spark(h.x, h.y + 1, h.z, 26, 1.3, 0.6, 2.4, 11);
                if (stomp) {
                    W.bounce();
                    ev.stomp = true;
                }
            } else if (this.safe <= 0 && up < 1.5) this._hit(ev, W, h.x, h.z);
        }
        this._writeShadows(W.x, W.z);

        if (this.running) {
            this.time -= dt;
            if (this.time <= 0) {
                this.time = 0;
                this.over = true;
                ev.timeUp = true;
            }
        }
        return ev;
    }

    _hit(ev, W, fromX, fromZ) {
        ev.hit = true;
        this.hits++;
        this.chain = 0;
        this.safe = 1.3;
        this.time = Math.max(0.01, this.time - 3);
        W.knock(fromX, fromZ);
    }

    /** Para onde a fada e a bússola apontam: 9 m adiante no traçado (ou atrás, se a estrela ficou para trás). */
    steer(star, out) {
        const back = star && star.s < this.s - 4;
        const p = this.track.at(back ? Math.max(star.s, this.s - 9) : Math.min(star ? star.s : Infinity, this.s + 9), this._p);
        out.x = p.x;
        out.z = p.z;
        return out;
    }
}
