/** Borracha no asfalto, fumaça dos pneus e faíscas de lataria. Três lotes
 * reutilizáveis. As posições ficam no mundo quando o veículo muda de direção. */
import * as THREE from 'three';
import { LAND_Y } from './config.js';

const ROAD = LAND_Y - .14;
const REAR = [.68, .92, .76, 3.25]; // distância do eixo traseiro ao para-choque, em cars.js
const forward = new THREE.Vector3(0, 0, 1);

// Texturas locais com transparência nas bordas. Os sulcos percorrem a roda,
// portanto aparecem na mesma faixa mesmo entre segmentos de tamanhos diferentes.
function texture(smoke) {
    const size = 32;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const k = (y * size + x) * 4;
        const u = (x + .5) / 16 - 1;
        const v = (y + .5) / 16 - 1;
        const noise = .88 + .12 * Math.sin(13 * x + 27 * y);
        const density = smoke
            ? Math.max(0, 1 - u * u - v * v) ** 2 * (1 + .13 * Math.sin(9 * u - 13 * v))
            : Math.min(1, 6 * (1 - Math.abs(u))) * (x % 8 === 7 ? .4 : noise);
        data[k] = data[k + 1] = data[k + 2] = 255;
        data[k + 3] = Math.min(255, 255 * density);
    }
    const map = new THREE.DataTexture(data, size, size);
    map.magFilter = map.minFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    return map;
}

function batch(scene, name, count, geometry, options) {
    const color = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    color.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('color', color);
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, ...options });
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.name = name;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
}

export class Efeitos {
    constructor(app) {
        this.app = app;
        const plane = new THREE.PlaneGeometry(1, 1);
        this.rubber = batch(app.scene, 'freada', 144, plane.rotateX(-Math.PI / 2), {
            map: texture(false), color: 0x0f1112, polygonOffset: true, polygonOffsetFactor: -1
        });
        this.smoke = batch(app.scene, 'fumaca', 16, new THREE.PlaneGeometry(), { map: texture(true) });
        this.sparks = batch(app.scene, 'faiscas', 18, new THREE.BoxGeometry(), { blending: THREE.AdditiveBlending });
        this.ages = new Float32Array(this.rubber.instanceMatrix.count);
        this.cloud = Array.from({ length: this.smoke.instanceMatrix.count }, () => ({}));
        this.bit = new THREE.Object3D();
        this.velocity = new THREE.Vector3();
        this.reset();
    }

    reset() {
        this.car = null;
        this.grip = false;
        this.mark = this.puff = this.time = this.lock = 0;
        this.ages.fill(0);
        for (const p of this.cloud) p.life = 0;
        for (const mesh of [this.rubber, this.smoke, this.sparks]) {
            mesh.count = 0;
            mesh.visible = false;
        }
    }

    // Unir os contatos dos pneus, sem desenhar um novo par por quadro a baixa
    // velocidade. Uma saída do asfalto, troca de carro ou teleporte quebra a linha.
    brake(c) {
        const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
        const rear = c.len / 2 - REAR[c.kind];
        const x = c.x - rear * s, z = c.z - rear * k;
        const gap = Math.hypot(x - this.x, z - this.z);
        if (this.grip && gap < .55) return;
        if (this.grip && gap < 4) {
            const tracks = this.rubber;
            const width = c.wid * .41;
            for (let side = -1; side <= 1; side += 2) {
                const x0 = this.x + this.k * width * side, z0 = this.z - this.s * width * side;
                const x1 = x + k * width * side, z1 = z - s * width * side;
                const bit = this.bit;
                bit.position.set((x0 + x1) / 2, ROAD + .009, (z0 + z1) / 2);
                bit.rotation.set(0, Math.atan2(x1 - x0, z1 - z0), 0);
                bit.scale.set(c.kind === 3 ? .3 : .2, 1, Math.hypot(x1 - x0, z1 - z0) + .012);
                bit.updateMatrix();
                const i = this.mark++ % this.ages.length;
                tracks.setMatrixAt(i, bit.matrix);
                this.ages[i] = 15;
                tracks.geometry.attributes.color.setXYZW(i, 1, 1, 1, .58);
                tracks.count = Math.min(this.mark, this.ages.length);
                if (Math.abs(c.v) > 11 && this.time <= 0) {
                    const p = this.cloud[this.puff++ % this.cloud.length];
                    p.life = .85;
                    p.x = x1;
                    p.z = z1;
                    p.dx = .06 * c.vx + .32 * k * side;
                    p.dz = .06 * c.vz - .32 * s * side;
                }
            }
            if (this.time <= 0) this.time = .085;
            tracks.instanceMatrix.needsUpdate = true;
            tracks.geometry.attributes.color.needsUpdate = true;
            tracks.visible = true;
        }
        this.x = x;
        this.z = z;
        this.k = k;
        this.s = s;
        this.grip = true;
    }

    strike(c, rear) {
        const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
        const side = c.scrapeT > .3 ? Math.sign(c.steer) * c.wid * .5 : 0;
        const end = side ? .45 : (rear || this.speed < 0 ? -.5 : .5) * c.len;
        this.sx = c.x + end * s + side * k;
        this.sz = c.z + end * k - side * s;
        this.sy = c.y + .48;
        this.power = Math.min(1, c.impact / 14);
        this.sparks.count = 5 + Math.floor(13 * this.power);
        this.sparks.visible = true;
        this.lock = .46;
    }

    update(dt) {
        if (dt <= 0 || this.app.paused) return;
        const c = this.app.driver.car;
        const same = c && this.car === c;
        this.lock = Math.max(0, this.lock - dt);
        this.time -= dt;
        if (same && !c.onPath && !c.bounce && !c.victimImpact && c.brake > .52 &&
            Math.abs(c.v) > 4 && (Math.abs(this.speed) - Math.abs(c.v)) / dt > 6) this.brake(c);
        else this.grip = false;
        if (c) {
            // Só uma colisão registrada entre veículos gera faíscas. O indicador
            // genérico de impacto também cobre pedestres, ciclistas e mobiliário.
            const rear = same && c.rearDent > this.rearDent;
            if (!this.lock && !c.victimImpact && c.impact > 2.5 && (c.faultImpact > 2.5 || rear)) this.strike(c, rear);
            this.speed = c.v;
            this.rearDent = c.rearDent;
        }
        this.car = c;
        if (this.rubber.visible) {
            let alive = false;
            let changed = false;
            const colors = this.rubber.geometry.attributes.color;
            for (let i = 0; i < this.rubber.count; i++) {
                if (this.ages[i] <= 0) continue;
                const left = this.ages[i] -= dt;
                if (left > 0) alive = true;
                if (left < 4) {
                    colors.setW(i, .58 * Math.max(0, left / 4));
                    changed = true;
                }
            }
            if (changed) colors.needsUpdate = true;
            this.rubber.visible = alive;
        }
        if (this.puff) this.updateSmoke(dt);
        if (this.sparks.visible) this.updateSparks();
    }

    updateSmoke(dt) {
        const mesh = this.smoke;
        let n = 0;
        for (const p of this.cloud) {
            if (p.life <= 0) continue;
            p.life = Math.max(0, p.life - dt);
            const t = .85 - p.life;
            this.bit.position.set(p.x + t * p.dx, ROAD + .12 + .7 * t, p.z + t * p.dz);
            this.bit.quaternion.copy(this.app.camera.quaternion);
            this.bit.scale.setScalar(.48 + t * 1.25);
            this.bit.updateMatrix();
            mesh.setMatrixAt(n, this.bit.matrix);
            mesh.geometry.attributes.color.setXYZW(n++, .68, .7, .72, .33 * p.life);
        }
        mesh.count = n;
        mesh.visible = n > 0;
        if (!n) { this.puff = 0; return; }
        mesh.geometry.attributes.color.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
    }

    updateSparks() {
        if (!this.lock) { this.sparks.visible = false; return; }
        const t = .46 - this.lock;
        for (let i = 0; i < this.sparks.count; i++) {
            const speed = (2 + i % 4) * (.45 + this.power);
            const dx = Math.sin(i * 2.4) * speed, dz = Math.cos(i * 2.4) * speed;
            const rise = ((i * 7) % 11) * .32;
            this.bit.position.set(this.sx + t * dx, this.sy + rise * t - 4.905 * t * t, this.sz + t * dz);
            this.bit.quaternion.setFromUnitVectors(forward, this.velocity.set(dx, rise - 9.81 * t, dz).normalize());
            this.bit.scale.set(.018, .018, .026 * speed);
            this.bit.updateMatrix();
            this.sparks.setMatrixAt(i, this.bit.matrix);
            this.sparks.geometry.attributes.color.setXYZW(i, 1, .67, .2, this.lock * 2);
        }
        this.sparks.geometry.attributes.color.needsUpdate = this.sparks.instanceMatrix.needsUpdate = true;
    }
}
