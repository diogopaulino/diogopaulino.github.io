/**
 * Sistema de efeitos: partículas, esteira do barco, ondas de choque,
 * explosões e fogos de artifício.
 *
 * Tudo vive em poucos buffers pré-alocados — nada de criar/destruir objetos
 * durante o jogo, o que manteria o coletor de lixo trabalhando e causaria
 * engasgos na animação.
 */

import * as THREE from 'three';
import { fireLights } from './lights.js?v=60';
import { sparkTexture, smokeTexture, foamTexture } from './textures.js?v=60';
import { gerstnerGLSL } from './water.js?v=60';
import { smoothstep } from './utils.js?v=60';

/* ------------------------------------------------------------------ */
/* Partículas                                                          */
/* ------------------------------------------------------------------ */

class ParticleSystem {
    constructor({ texture, max = 600, blending = THREE.AdditiveBlending, depthWrite = false, density = 0, breeze = 0 }) {
        this.max = max;
        // Fumaça: `density` é a opacidade inicial, que cai com o volume (α = density · t^1,4);
        // `breeze` empurra para o lado, em m/s². Sem density, a partícula só some no fim da vida.
        this.density = density;
        this.breeze = breeze;
        this.cursor = 0;
        this._wasAlive = false;

        this.positions = new Float32Array(max * 3);
        this.colors = new Float32Array(max * 3);
        this.sizes = new Float32Array(max);
        this.alphas = new Float32Array(max);

        this.vel = new Float32Array(max * 3);
        this.life = new Float32Array(max);
        this.maxLife = new Float32Array(max);
        this.gravity = new Float32Array(max);
        this.drag = new Float32Array(max);
        this.grow = new Float32Array(max);
        this.baseSize = new Float32Array(max);

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
        geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
        geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
        geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

        const material = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite,
            blending,
            uniforms: {
                uMap: { value: texture },
                uScale: { value: 520 },
                uGain: { value: 1 }
            },
            vertexShader: /* glsl */ `
                attribute vec3 aColor;
                attribute float aSize;
                attribute float aAlpha;
                varying vec3 vColor;
                varying float vAlpha;
                uniform float uScale;
                void main() {
                    vColor = aColor;
                    vAlpha = aAlpha;
                    vec4 mv = modelViewMatrix * vec4(position, 1.0);
                    gl_PointSize = aSize * uScale / max(0.001, -mv.z);
                    gl_Position = projectionMatrix * mv;
                }
            `,
            fragmentShader: /* glsl */ `
                uniform sampler2D uMap;
                uniform float uGain;
                varying vec3 vColor;
                varying float vAlpha;
                void main() {
                    if (vAlpha <= 0.001) discard;
                    vec4 tex = texture2D(uMap, gl_PointCoord);
                    // borda sempre macia: o sprite some antes de chegar ao limite do quadrado
                    tex.a *= smoothstep(1.0, 0.55, length(gl_PointCoord - 0.5) * 2.0);
                    // saída linear HDR: o pós do palco aplica exposição e ACES
                    gl_FragColor = vec4(vColor * tex.rgb * uGain, tex.a * vAlpha);
                }
            `
        });

        this.points = new THREE.Points(geo, material);
        this.points.frustumCulled = false;
        this.points.renderOrder = 12;
        this.geometry = geo;
    }

    spawn(x, y, z, vx, vy, vz, {
        life = 1,
        size = 1,
        color = new THREE.Color(1, 1, 1),
        gravity = 0,
        drag = 0.6,
        grow = 0
    } = {}) {
        const i = this.cursor;
        this.cursor = (this.cursor + 1) % this.max;

        this.positions[i * 3] = x;
        this.positions[i * 3 + 1] = y;
        this.positions[i * 3 + 2] = z;
        this.vel[i * 3] = vx;
        this.vel[i * 3 + 1] = vy;
        this.vel[i * 3 + 2] = vz;
        this.life[i] = life;
        this.maxLife[i] = life;
        this.gravity[i] = gravity;
        this.drag[i] = drag;
        this.grow[i] = grow;
        this.baseSize[i] = size;
        this.sizes[i] = size;
        this.alphas[i] = 1;
        this.colors[i * 3] = color.r;
        this.colors[i * 3 + 1] = color.g;
        this.colors[i * 3 + 2] = color.b;
    }

    update(dt) {
        const { positions, vel, life, maxLife, alphas, sizes, gravity, drag, grow, baseSize } = this;
        let alive = 0;
        for (let i = 0; i < this.max; i++) {
            if (life[i] <= 0) {
                if (alphas[i] !== 0) alphas[i] = 0;
                continue;
            }
            life[i] -= dt;
            if (life[i] <= 0) {
                alphas[i] = 0;
                continue;
            }
            alive++;
            const d = Math.exp(-drag[i] * dt);
            vel[i * 3] = vel[i * 3] * d + this.breeze * dt;
            vel[i * 3 + 1] = vel[i * 3 + 1] * d - gravity[i] * dt;
            vel[i * 3 + 2] *= d;

            positions[i * 3] += vel[i * 3] * dt;
            positions[i * 3 + 1] += vel[i * 3 + 1] * dt;
            positions[i * 3 + 2] += vel[i * 3 + 2] * dt;

            const t = life[i] / maxLife[i];
            alphas[i] = this.density ? this.density * Math.pow(t, 1.4) : t < 0.25 ? t / 0.25 : 1;
            sizes[i] = baseSize[i] * (1 + grow[i] * (1 - t));
        }

        if (alive > 0 || this._wasAlive) {
            this.geometry.attributes.position.needsUpdate = true;
            this.geometry.attributes.aAlpha.needsUpdate = true;
            this.geometry.attributes.aSize.needsUpdate = true;
            this.geometry.attributes.aColor.needsUpdate = true;
        }
        this._wasAlive = alive > 0;
    }

    reset() {
        this.life.fill(0);
        this.alphas.fill(0);
        this._wasAlive = false;
        this.geometry.attributes.aAlpha.needsUpdate = true;
    }
}

/* ------------------------------------------------------------------ */
/* Esteira (rastro de espuma atrás do barco)                           */
/* ------------------------------------------------------------------ */

// Uma faixa com seis divisões transversais acompanha as ondas de Gerstner
// no shader. A distância acumulada ancora a textura apesar da troca de amostras.
const WAKE_COLS = 7;

class Wake {
    constructor(samples = 46) {
        this.samples = samples;
        this.trail = [];
        this.pool = Array.from({ length: samples }, () => ({}));
        this.positions = new Float32Array(samples * WAKE_COLS * 3);
        this.uvs = new Float32Array(samples * WAKE_COLS * 2);
        this.alphas = new Float32Array(samples * WAKE_COLS);

        const indices = [];
        for (let row = 0; row < samples - 1; row++) {
            for (let col = 0; col < WAKE_COLS - 1; col++) {
                const a = row * WAKE_COLS + col;
                const b = a + WAKE_COLS;
                indices.push(a, a + 1, b, a + 1, b + 1, b);
            }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
        geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
        geo.setIndex(indices);
        geo.setDrawRange(0, 0);
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
        this.geometry = geo;

        const material = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: {
                uMap: { value: foamTexture() },
                uTime: { value: 0 },
                uGain: { value: 1 }
            },
            vertexShader: /* glsl */ `
                attribute float aAlpha;
                varying float vAlpha;
                varying vec2 vUv;
                uniform float uTime;
                ${gerstnerGLSL()}
                void main() {
                    vAlpha = aAlpha;
                    vUv = uv;
                    vec3 disp, normalWave;
                    float phase;
                    rkGerstner(position.xz, uTime, disp, normalWave, phase);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position + disp, 1.0);
                }
            `,
            fragmentShader: /* glsl */ `
                uniform sampler2D uMap;
                uniform float uTime;
                uniform float uGain;
                varying float vAlpha;
                varying vec2 vUv;
                void main() {
                    float side = abs(vUv.x * 2.0 - 1.0);
                    vec2 uv2 = vec2(vUv.y * 0.12 - uTime * 0.16, vUv.x * 1.5);
                    float f = texture2D(uMap, uv2).a;
                    float crest = 1.0 - smoothstep(0.05, 0.33, abs(side - 0.69 + 0.13 * f));
                    float center = 0.32 * (1.0 - smoothstep(0.12, 0.72, side));
                    float a = vAlpha * (crest + center) * (0.1 + f * 1.25);
                    if (a <= 0.005) discard;
                    gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * uGain, a * 0.8);
                }
            `
        });

        this.mesh = new THREE.Mesh(geo, material);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 3;
        this.mesh.material.depthTest = true;
        this.material = material;
    }

    push(x, z, width, strength) {
        const last = this.trail[this.trail.length - 1];
        const gap = last ? Math.hypot(x - last.x, z - last.z) : 0;
        if (last && gap < 0.9) return;
        const s = this.pool.pop() || this.trail.shift();
        s.x = x;
        s.z = z;
        s.width = width;
        s.strength = strength;
        s.age = 0;
        s.distance = (last?.distance ?? 0) + gap;
        this.trail.push(s);
    }

    update(dt, time) {
        const trail = this.trail;
        for (const s of trail) s.age += dt;
        while (trail.length && trail[0].age > 3.3) this.pool.push(trail.shift());
        this.geometry.setDrawRange(0, Math.max(0, trail.length - 1) * (WAKE_COLS - 1) * 6);
        if (trail.length < 2) return;

        for (let i = 0; i < trail.length; i++) {
            const s = trail[i];
            const prev = trail[i - 1] || s;
            const next = trail[i + 1] || s;
            const dx = next.x - prev.x;
            const dz = next.z - prev.z;
            const len = Math.hypot(dx, dz) || 1;
            const w = Math.min(s.width + 1.95 * s.age, 5.2);
            const fade = (1 - s.age / 3.3) ** 1.45 * s.strength * smoothstep(0, 0.55, s.age);
            for (let j = 0; j < WAKE_COLS; j++) {
                const v = i * WAKE_COLS + j;
                const u = j / (WAKE_COLS - 1);
                const offset = (2 * u - 1) * w / len;
                this.positions[v * 3] = s.x - dz * offset;
                this.positions[v * 3 + 1] = 0.07;
                this.positions[v * 3 + 2] = s.z + dx * offset;
                this.uvs[v * 2] = u;
                this.uvs[v * 2 + 1] = s.distance;
                this.alphas[v] = fade;
            }
        }
        this.material.uniforms.uTime.value = time;
        this.geometry.attributes.position.needsUpdate = true;
        this.geometry.attributes.uv.needsUpdate = true;
        this.geometry.attributes.aAlpha.needsUpdate = true;
    }

    reset() {
        while (this.trail.length) this.pool.push(this.trail.pop());
        this.geometry.setDrawRange(0, 0);
    }
}

/* ------------------------------------------------------------------ */
/* Anéis de impacto na água                                            */
/* ------------------------------------------------------------------ */

class RingPool {
    constructor(count = 10) {
        const geo = new THREE.RingGeometry(0.55, 1, 28);
        geo.rotateX(-Math.PI / 2);
        this.items = [];
        this.group = new THREE.Group();
        for (let i = 0; i < count; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: 0xdfeaf2,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                side: THREE.DoubleSide
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.visible = false;
            mesh.renderOrder = 7;
            this.group.add(mesh);
            this.items.push({ mesh, mat, life: 0, maxLife: 1, scale: 1 });
        }
        this.cursor = 0;
    }

    setGain(g) {
        this.gain = g;
    }

    spawn(x, y, z, scale = 1, life = 0.9, color = 0xdfeaf2) {
        const item = this.items[this.cursor];
        this.cursor = (this.cursor + 1) % this.items.length;
        item.mesh.position.set(x, y, z);
        item.mesh.scale.setScalar(scale * 0.4);
        item.mesh.visible = true;
        item.mat.color.set(color).multiplyScalar(this.gain ?? 1);
        item.life = life;
        item.maxLife = life;
        item.scale = scale;
    }

    update(dt) {
        for (const item of this.items) {
            if (item.life <= 0) continue;
            item.life -= dt;
            const t = Math.max(0, item.life / item.maxLife);
            item.mesh.scale.setScalar(item.scale * (0.4 + (1 - t) * 2.6));
            item.mat.opacity = t * 0.75;
            if (item.life <= 0) item.mesh.visible = false;
        }
    }

    reset() {
        for (const item of this.items) {
            item.life = 0;
            item.mesh.visible = false;
        }
    }
}

/* ------------------------------------------------------------------ */
/* Fachada                                                             */
/* ------------------------------------------------------------------ */

const tmpColor = new THREE.Color();

export class Effects {
    constructor(scene, quality) {
        this.scene = scene;
        const scale = quality.id === 'low' ? 0.5 : 1;

        this.spray = new ParticleSystem({
            texture: smokeTexture(),
            max: Math.round(420 * scale),
            blending: THREE.NormalBlending
        });
        this.embers = new ParticleSystem({
            texture: sparkTexture(),
            max: Math.round(620 * scale),
            blending: THREE.AdditiveBlending
        });
        this.smoke = new ParticleSystem({
            texture: smokeTexture(),
            max: Math.round(320 * scale),
            blending: THREE.NormalBlending,
            density: 0.5,
            breeze: 2.2
        });

        this.wake = new Wake(quality.id === 'low' ? 30 : 46);
        this.rings = new RingPool(quality.id === 'low' ? 6 : 12);

        scene.add(this.spray.points, this.embers.points, this.smoke.points, this.wake.mesh, this.rings.group);

        // Clarões de explosão: sem PointLight própria (ligar/desligar luz recompila
        // todos os shaders) — cada clarão vivo pede luz ao pool de `lights.js`.
        this.flashes = [];
        const flashCount = quality.id === 'low' ? 1 : 3;
        for (let i = 0; i < flashCount; i++) {
            this.flashes.push({ x: 0, y: 0, z: 0, color: 0xff8a3c, life: 0, power: 0 });
        }
        this.flashCursor = 0;
        this.setLight(0.5);
    }

    /**
     * Ajusta o brilho das partículas à luz da cena. As partículas não são
     * iluminadas; `level` (0–1,5) é a claridade ambiente estimada pelo jogo:
     *   água/espuma/fumaça ×= level      brasas/fagulhas (emissivas) = 2,2 fixo
     */
    setLight(level) {
        this.spray.points.material.uniforms.uGain.value = level * 0.5;
        this.smoke.points.material.uniforms.uGain.value = level;
        this.embers.points.material.uniforms.uGain.value = 2.2;
        if (this.wake.material.uniforms.uGain) this.wake.material.uniforms.uGain.value = level * 0.45;
        this.rings.setGain(level * 0.7);
    }

    /** Respingo branco de água. */
    splash(x, y, z, amount = 12, power = 1) {
        for (let i = 0; i < amount; i++) {
            const a = Math.random() * Math.PI * 2;
            const s = (0.6 + Math.random() * 1.6) * power;
            this.spray.spawn(
                x + Math.cos(a) * 0.4,
                y + 0.1,
                z + Math.sin(a) * 0.4,
                Math.cos(a) * s * 2.2,
                2.4 + Math.random() * 3.4 * power,
                Math.sin(a) * s * 2.2,
                {
                    life: 0.45 + Math.random() * 0.5,
                    size: 0.2 + Math.random() * 0.38,
                    color: tmpColor.setRGB(0.9, 0.95, 0.98),
                    gravity: 11,
                    drag: 0.9,
                    grow: 1.5
                }
            );
        }
    }

    /**
     * Coluna d'água de um tiro de canhão: jato vertical estreito + coroa.
     * Velocidade inicial vertical 9–17 m/s·power sob g = 11 m/s² → sobe 4–13 m.
     */
    column(x, z, power = 1) {
        const n = Math.round(26 * power);
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * 0.5;
            const up = (9 + Math.random() * 8) * power;
            this.spray.spawn(x + Math.cos(a) * r, 0.1 + Math.random() * 0.6, z + Math.sin(a) * r,
                Math.cos(a) * r * 2.2, up, Math.sin(a) * r * 2.2, {
                    life: 0.9 + Math.random() * 0.8,
                    size: 0.45 + Math.random() * 0.6,
                    color: tmpColor.setRGB(0.86, 0.92, 0.96),
                    gravity: 11,
                    drag: 0.35,
                    grow: 1.9
                });
        }
        this.splash(x, 0.1, z, Math.round(14 * power), 1.3 * power);
        this.rings.spawn(x, 0.12, z, 2.6 * power, 1.3, 0xdfeaf2);
    }

    /** Boca de canhão: jato de fumaça clara na direção do tiro + fagulhas. */
    muzzle(x, y, z, dirX, dirZ) {
        for (let i = 0; i < 9; i++) {
            const s = 3 + Math.random() * 9;
            this.smoke.spawn(x + dirX * 0.3, y, z + dirZ * 0.3,
                dirX * s + (Math.random() - 0.5) * 2, 0.6 + Math.random() * 1.6, dirZ * s + (Math.random() - 0.5) * 2, {
                    life: 1.3 + Math.random() * 1.4,
                    size: 0.45 + Math.random() * 0.5,
                    color: tmpColor.setRGB(0.42, 0.41, 0.39),
                    gravity: -0.5,
                    drag: 2.2,
                    grow: 3.2
                });
        }
        for (let i = 0; i < 10; i++) {
            const s = 10 + Math.random() * 16;
            this.embers.spawn(x, y, z, dirX * s + (Math.random() - 0.5) * 5, (Math.random() - 0.3) * 5, dirZ * s + (Math.random() - 0.5) * 5, {
                life: 0.12 + Math.random() * 0.25,
                size: 0.14 + Math.random() * 0.2,
                color: tmpColor.setHSL(0.09, 1, 0.65),
                gravity: 3,
                drag: 2
            });
        }
    }

    /** Rastro de projétil: um fio de fumaça que fica para trás. */
    trail(x, y, z) {
        this.smoke.spawn(x, y, z, 0, 0.2, 0, {
            life: 0.55,
            size: 0.3,
            color: tmpColor.setRGB(0.5, 0.48, 0.46),
            gravity: -0.3,
            drag: 1,
            grow: 1.4
        });
    }

    /** Fagulhas de fogo (chama contínua, tochas, destroços em chamas). */
    fire(x, y, z, amount = 2, power = 1) {
        for (let i = 0; i < amount; i++) {
            this.embers.spawn(
                x + (Math.random() - 0.5) * 0.5 * power,
                y + Math.random() * 0.4,
                z + (Math.random() - 0.5) * 0.5 * power,
                (Math.random() - 0.5) * 1.4,
                1.6 + Math.random() * 2.6 * power,
                (Math.random() - 0.5) * 1.4,
                {
                    life: 0.45 + Math.random() * 0.7,
                    size: (0.16 + Math.random() * 0.26) * power,
                    color: tmpColor.setHSL(0.07 + Math.random() * 0.05, 1, 0.6),
                    gravity: -1.6,
                    drag: 1.1,
                    grow: 0.8
                }
            );
        }
    }

    smokePuff(x, y, z, amount = 3, power = 1) {
        for (let i = 0; i < amount; i++) {
            this.smoke.spawn(
                x + (Math.random() - 0.5) * power,
                y + Math.random() * 0.6,
                z + (Math.random() - 0.5) * power,
                (Math.random() - 0.5) * 1.6,
                1.2 + Math.random() * 1.8,
                (Math.random() - 0.5) * 1.6,
                {
                    life: 1.5 + Math.random() * 1.5,
                    size: (0.8 + Math.random() * 0.9) * power,
                    color: tmpColor.setRGB(0.34, 0.32, 0.3),
                    gravity: -0.9,
                    drag: 1.4,
                    grow: 2.6
                }
            );
        }
    }

    /** Explosão completa: clarão, fogo, fumaça, estilhaços e onda na água. */
    explosion(x, y, z, power = 1, colorHue = 0.07) {
        const embers = Math.round(34 * power);
        for (let i = 0; i < embers; i++) {
            const a = Math.random() * Math.PI * 2;
            const p = Math.random() * Math.PI - Math.PI / 2;
            const s = (4 + Math.random() * 12) * power;
            this.embers.spawn(
                x, y, z,
                Math.cos(a) * Math.cos(p) * s,
                Math.abs(Math.sin(p)) * s * 0.9 + 2,
                Math.sin(a) * Math.cos(p) * s,
                {
                    life: 0.55 + Math.random() * 0.8,
                    size: (0.22 + Math.random() * 0.4) * power,
                    color: tmpColor.setHSL(colorHue + Math.random() * 0.06, 1, 0.55 + Math.random() * 0.3),
                    gravity: 6,
                    drag: 0.75,
                    grow: 0.6
                }
            );
        }
        this.smokePuff(x, y + 0.5, z, Math.round(8 * power), power * 1.4);
        this.splash(x, 0.1, z, Math.round(16 * power), power);
        this.rings.spawn(x, 0.12, z, 2.2 * power, 1.1, 0xffd9a8);

        const flash = this.flashes[this.flashCursor];
        if (flash) {
            this.flashCursor = (this.flashCursor + 1) % this.flashes.length;
            flash.x = x;
            flash.y = y + 1.2;
            flash.z = z;
            flash.color = tmpColor.setHSL(colorHue, 1, 0.55).getHex();
            flash.life = 0.42;
            flash.power = 420 * power;
        }
    }

    /** Impacto seco (flecha na madeira, machado no casco). */
    impact(x, y, z, color = 0xffc987) {
        for (let i = 0; i < 12; i++) {
            const a = Math.random() * Math.PI * 2;
            this.embers.spawn(
                x, y, z,
                Math.cos(a) * (2 + Math.random() * 5),
                1 + Math.random() * 4,
                Math.sin(a) * (2 + Math.random() * 5),
                {
                    life: 0.28 + Math.random() * 0.35,
                    size: 0.13 + Math.random() * 0.17,
                    color: tmpColor.set(color),
                    gravity: 9,
                    drag: 1.2
                }
            );
        }
    }

    /** Fogos de artifício da vitória. */
    firework(x, y, z, hue = Math.random()) {
        const count = 60;
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const p = Math.acos(2 * Math.random() - 1);
            const s = 8 + Math.random() * 10;
            this.embers.spawn(
                x, y, z,
                Math.sin(p) * Math.cos(a) * s,
                Math.cos(p) * s,
                Math.sin(p) * Math.sin(a) * s,
                {
                    life: 1.1 + Math.random() * 1.0,
                    size: 0.28 + Math.random() * 0.3,
                    color: tmpColor.setHSL((hue + Math.random() * 0.12) % 1, 0.95, 0.62),
                    gravity: 5.5,
                    drag: 0.55,
                    grow: -0.3
                }
            );
        }
    }

    update(dt, time) {
        this.spray.update(dt);
        this.embers.update(dt);
        this.smoke.update(dt);
        this.wake.update(dt, time);
        this.rings.update(dt);

        for (const flash of this.flashes) {
            if (flash.life <= 0) continue;
            flash.life -= dt;
            const t = Math.max(0, flash.life / 0.42);
            fireLights.request(flash.x, flash.y, flash.z, flash.color, flash.power * t * t, 34);
        }
    }

    reset() {
        this.spray.reset();
        this.embers.reset();
        this.smoke.reset();
        this.wake.reset();
        this.rings.reset();
        for (const flash of this.flashes) flash.life = 0;
    }
}
