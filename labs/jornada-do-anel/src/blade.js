/** Luz do aço, fagulhas e rastro da esquiva. Um único lote transparente
 * em coordenadas do mundo. Nenhum objeto de cena é criado durante a luta. */
import * as THREE from 'three';

const SEGMENTS = 44;
const SPARKS = 64;
const TRACK = 14;
const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const gold = new THREE.Color(0xffbd5a);
const ice = new THREE.Color(0x7cdbff);
const white = new THREE.Color(0xfff6dd);

export class BladeFX {
    constructor(world) {
        // Quatro faixas no arco, dois filetes na esquiva, duas faces por
        // fagulha. Todos os triângulos reutilizam os mesmos buffers na GPU.
        const capacity = 3 * (SEGMENTS * 8 + TRACK * 4 + SPARKS * 2);
        const geo = new THREE.BufferGeometry();
        this.pos = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
        this.rgba = new THREE.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('position', this.pos);
        geo.setAttribute('color', this.rgba);
        const material = new THREE.MeshBasicMaterial({
            vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false,
            blending: THREE.AdditiveBlending, toneMapped: false, fog: false, forceSinglePass: true
        });
        this.mesh = new THREE.Mesh(geo, material);
        this.mesh.name = 'rastro-da-lamina';
        this.mesh.renderOrder = 7;
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        world.group.add(this.mesh);
        world.disposers.push(() => { geo.dispose(); material.dispose(); });

        this.origin = new THREE.Vector3();
        this.arc = Array.from({ length: 10 }, () => new THREE.Vector3());
        this.sparks = Array.from({ length: SPARKS }, () => ({ life: 0 }));
        this.track = Array.from({ length: TRACK }, () => ({ point: new THREE.Vector3(), age: 0 }));
        this.next = this.samples = this.life = 0;
        this.bright = !world.low;
    }

    swing(p, step) {
        this.origin.set(p.x, p.y + (p.guard ? 1.09 : .68), p.z);
        this.height = p.guard ? 1.35 : 1;
        this.yaw = p.yaw;
        this.step = step;
        this.duration = this.life = step >= 3 ? .31 : .22;
        this.tint = p.guard || step === 4 ? gold : ice;
    }

    hit(enemy) {
        const point = enemy.group.position;
        const y = point.y + (enemy.hero?.height || 1.3) * .55;
        const count = (this.bright ? 12 : 7) + (this.step === 4 ? 5 : 0);
        for (let j = 0; j < count; j++) {
            const s = this.sparks[this.next];
            this.next = (this.next + 1) % SPARKS;
            const a = TAU * (j + Math.random()) / count;
            const speed = 1.4 + Math.random() * 2.8;
            s.x = point.x + .19 * Math.sin(a);
            s.z = point.z + .19 * Math.cos(a);
            s.y = y + Math.random() * .18;
            s.dx = Math.sin(a) * speed;
            s.dy = Math.random() * 5.2 - 1.15;
            s.dz = Math.cos(a) * speed;
            s.duration = s.life = .16 + Math.random() * .21;
        }
    }

    dash(p) {
        this.samples = 1;
        this.track[0].point.set(p.x, p.y, p.z);
        this.track[0].age = 0;
        this.trailColor = p.guard ? gold : ice;
        this.trailHeight = p.guard ? .76 : .48;
    }

    vertex(x, y, z, color, intensity) {
        this.pos.setXYZ(this.count, x, y, z);
        this.rgba.setXYZW(this.count++, color.r, color.g, color.b, intensity);
    }

    // Transição de luz entre duas amostras. Os seis vértices formam um
    // quadrilátero com opacidade diferente no núcleo e nas bordas.
    band(a, b, c, d, color) {
        this.vertex(a.x, a.y, a.z, color, a.alpha);
        this.vertex(b.x, b.y, b.z, color, b.alpha);
        this.vertex(c.x, c.y, c.z, color, c.alpha);
        this.vertex(c.x, c.y, c.z, color, c.alpha);
        this.vertex(b.x, b.y, b.z, color, b.alpha);
        this.vertex(d.x, d.y, d.z, color, d.alpha);
    }

    sweep() {
        const p = this.origin;
        const f = this.life / this.duration;
        // O corte já percorreu metade do arco ao registrar o acerto.
        // A ponta avança primeiro, o rastro se estreita até desaparecer.
        const end = 1 - .48 * Math.max(0, 2 * f - 1) ** 2;
        const start = (1 - f) ** 2;
        const circle = this.step === 3;
        const heavy = this.step === 4;
        const span = circle ? TAU : heavy ? 2.04 : 2.65;
        const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
        const edge = (circle ? 1.87 : heavy ? 1.81 : 1.49) + .45 * (this.height - 1);
        for (let i = 0; i <= SEGMENTS; i++) {
            const u = i / SEGMENTS;
            const a = (start + u * (end - start) - .5) * span;
            const width = Math.sin(u * Math.PI) ** .65;
            const x = Math.sin(a) * (heavy ? .32 : this.step === 2 ? -1 : 1);
            const z = Math.cos(a);
            const y = (circle ? .075 * Math.sin(a * 2) : (heavy ? .34 : 0) - (heavy ? .96 : .37) * Math.sin(a)) * this.height;
            const base = (i % 2) * 5;
            const prev = 5 - base;
            for (let j = 0; j < 5; j++) {
                const v = this.arc[base + j];
                const r = edge + width * (j === 0 ? -.64 : j === 1 ? -.12 : j === 2 ? -.036 : j === 3 ? 0 : .07);
                v.set(p.x + (x * cs + z * sn) * r, p.y + y * r / edge, p.z + (z * cs - x * sn) * r);
                v.alpha = width * f * (j === 1 ? .23 : j === 2 ? .48 : j === 3 ? .94 : 0);
                if (i && j) this.band(this.arc[prev + j - 1], this.arc[prev + j], this.arc[base + j - 1], v, j === 3 ? white : this.tint);
            }
        }
    }

    trail(dt, p) {
        const path = this.track;
        for (let i = 0; i < this.samples; i++) path[i].age += dt;
        while (this.samples && path[this.samples - 1].age > .16) this.samples--;
        if (p.dodgeT > 0 && path[0].age >= .012) {
            this.samples = Math.min(TRACK, this.samples + 1);
            const item = path[this.samples - 1];
            for (let i = this.samples - 1; i > 0; i--) path[i] = path[i - 1];
            path[0] = item;
            item.point.set(p.x, p.y, p.z);
            item.age = 0;
        }
        if (this.samples < 2) return;
        const a = path[0].point, b = path[this.samples - 1].point;
        const len = Math.hypot(a.x - b.x, a.z - b.z);
        if (len < .04) return;
        const dx = .21 * (a.z - b.z) / len;
        const dz = .21 * (b.x - a.x) / len;
        for (let side = -1; side <= 1; side += 2) {
            for (let i = 0; i < this.samples; i++) {
                const { point, age } = path[i];
                const k = 1 - age / .16;
                const j = 2 * (i % 2);
                const upper = this.arc[j], lower = this.arc[j + 1];
                upper.set(point.x + dx * side, point.y + this.trailHeight * k, point.z + dz * side);
                lower.copy(upper);
                lower.y -= .14 * k;
                upper.alpha = k * .55;
                lower.alpha = 0;
                if (i) this.band(this.arc[2 - j], this.arc[3 - j], upper, lower, this.trailColor);
            }
        }
    }

    tick(dt, player) {
        this.count = 0;
        if (this.life > 0) {
            this.sweep();
            this.life = Math.max(0, this.life - dt);
        }
        if (this.samples) this.trail(dt, player);
        for (const s of this.sparks) {
            if (s.life <= 0) continue;
            const k = s.life / s.duration;
            // Gravidade de 12 m/s². A cauda corresponde aos últimos 45 ms.
            s.x += s.dx * dt;
            s.z += s.dz * dt;
            s.y += (s.dy - 6 * dt) * dt;
            s.dy -= 12 * dt;
            const r = .022 * k;
            const x = s.x - s.dx * k * .045, z = s.z - s.dz * k * .045;
            const y = s.y - s.dy * k * .045;
            this.vertex(x, y, z, gold, 0);
            this.vertex(s.x + r, s.y, s.z, white, k);
            this.vertex(s.x - r, s.y, s.z, gold, k);
            this.vertex(x, y, z, gold, 0);
            this.vertex(s.x, s.y + r, s.z - r, white, k);
            this.vertex(s.x, s.y - r, s.z + r, gold, k);
            s.life -= dt;
        }
        this.mesh.visible = this.count > 0;
        if (!this.mesh.visible) return;
        this.mesh.geometry.setDrawRange(0, this.count);
        this.pos.needsUpdate = this.rgba.needsUpdate = true;
    }
}
