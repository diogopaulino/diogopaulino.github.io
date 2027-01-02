/**
 * Marcas e partículas do que o jogador provoca. Lotes reutilizáveis, posições no mundo.
 *   borracha   rastro dos pneus na derrapagem (e sulco claro na areia), some em 15 s
 *   fumaça     pneu, poeira de terra e areia, cano da arma, motor avariado (dano > 55%)
 *   cacos      vidro, cápsulas, reboco e lascas: caem a 9,81 m/s² e quicam até duas vezes
 *   furos      marca de bala em parede e chão, as 40 mais recentes
 *   faíscas    metal contra metal
 *   sangue     gotas que mancham onde caem e poça que se abre em 25 s sob quem não levanta; as 70
 *              manchas mais recentes ficam, escurecem em 40 s e a chuva lava em 20 s
 */
import { ImpactMarks } from './marcas.js';
import * as THREE from 'three';
import { groundY, unwarpZ, worldGroundY } from './config.js';
import { carSpecs } from './cars.js';
import { BUS, twoWheels } from './frota.js';
import { FRONT, REAR } from './tiros.js';
import { velocity } from './livre.js';

const GLASS = [0.62, 0.78, 0.76];
const carry = {};

// Grão temperado com arestas irregulares e faces inclinadas que piscam ao girar.
// Compartilha o limite de 90 fragmentos com estojos, pó e lascas de concreto.
function glassGrain() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
        -.5, 0, -.24, -.08, 0, -.55, .46, 0, -.32, .48, 0, .36, -.29, 0, .47,
        .06, .08, -.12, -.08, -.08, .1
    ], 3));
    const index = [];
    for (let i = 0; i < 5; i++) index.push(5, (i + 1) % 5, i, 6, i, (i + 1) % 5);
    g.setIndex(index);
    const shards = g.toNonIndexed();
    shards.computeVertexNormals();
    return shards;
}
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

/** Mancha de borda irregular, com braços curtos. */
function splat() {
    const size = 64, data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const k = (y * size + x) * 4, u = (x + .5) / 32 - 1, v = (y + .5) / 32 - 1, a = Math.atan2(v, u);
        const edge = .7 + .1 * Math.sin(3 * a + 1) + .07 * Math.sin(7 * a + 4) + .05 * Math.sin(13 * a);
        data[k] = data[k + 1] = data[k + 2] = 255;
        data[k + 3] = 255 * Math.max(0, Math.min(1, (edge - Math.hypot(u, v)) * 9));
    }
    const map = new THREE.DataTexture(data, size, size);
    map.magFilter = map.minFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    return map;
}

function batch(scene, name, count, geometry, options, Material = THREE.MeshBasicMaterial) {
    const color = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    color.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('color', color);
    const material = new Material({ vertexColors: true, transparent: true, depthWrite: false, ...options });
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
        this.smoke = batch(app.scene, 'fumaca', 72, new THREE.PlaneGeometry(), { map: texture(true) });
        this.sparks = batch(app.scene, 'faiscas', 18, new THREE.BoxGeometry(), { blending: THREE.AdditiveBlending });
        this.chips = batch(app.scene, 'cacos', 90, new THREE.BoxGeometry(), {}, THREE.MeshLambertMaterial);
        this.grains = batch(app.scene, 'vidro', 90, glassGrain(), {
            specular: 0xefffff, shininess: 65
        }, THREE.MeshPhongMaterial);
        this.marks = new ImpactMarks(app.scene);
        this.stains = batch(app.scene, 'manchas', 70, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), {
            map: splat(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        this.spots = [];
        this.shards = Array.from({ length: 90 }, () => ({ life: 0 }));
        this.shard = this.leak = 0;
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
        for (const p of this.shards) p.life = 0;
        this.shard = 0;
        this.marks.reset();
        this.spots.length = 0;
        for (const mesh of [this.rubber, this.smoke, this.sparks, this.chips, this.grains, this.stains]) {
            mesh.count = 0;
            mesh.visible = false;
        }
    }

    /** Nuvem: vida em s, tamanho inicial e final em m, cor e opacidade. */
    puffAt(x, y, z, { vx = 0, vy = 0.5, vz = 0, life = 0.85, size = 0.48, grow = 1.25, tone = [0.68, 0.7, 0.72], alpha = 0.3 } = {}) {
        const p = this.cloud[this.puff++ % this.cloud.length];
        Object.assign(p, { x, y, z, dx: vx, dy: vy, dz: vz, life, max: life, size, grow, tone, alpha });
    }

    chip(x, y, z, vx, vy, vz, size, tone, alpha = 1, life = 1.6, long = 1) {
        const p = this.shards[this.shard++ % this.shards.length];
        Object.assign(p, { x, y, z, vx, vy, vz, size, tone, alpha, life, long, wet: false, spin: Math.random() * 6, hops: 0 });
    }

    /** Vidro lateral ou para-brisa estourado. */
    glass(x, y, z, n = 26, dx = 0, dz = 0, car = null) {
        if (car) {
            // O vidro já viaja com a carroceria. Soma a rotação da janela em torno do centro.
            velocity(car, carry);
            dx += carry.x + carry.w * (z - car.z);
            dz += carry.z - carry.w * (x - car.x);
        }
        const laminated = n <= 9;
        for (let i = 0; i < n; i++) {
            const a = Math.random() * 6.28, v = 0.5 + Math.random() * (laminated ? .65 : 2.2);
            this.chip(x, y + (Math.random() - 0.5) * (laminated ? .05 : .31), z, Math.cos(a) * v + dx, 0.12 + Math.random() * 1.5, Math.sin(a) * v + dz,
                (laminated ? .008 : .015) + Math.random() * (laminated ? .009 : .024), GLASS, 0.72, 2.4 + Math.random(), 0.75 + Math.random());
        }
    }

    /** O laminado segura quase todos os cacos. O temperado espalha para fora da janela. */
    windowBurst(c) {
        const pane = c.burst & -c.burst;
        c.burst &= ~pane;
        const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
        const body = carSpecs(c.kind), bus = c.kind === BUS;
        const side = pane > REAR ? pane < (bus ? 1024 : 16) ? 1 : -1 : 0;
        const end = side ? 0 : pane === FRONT ? 1 : -1;
        const bay = bus && side ? (Math.log2(pane) - 2) % 8 : 0;
        const u = bus ? side ? -5.07 + bay * 1.44 : end * c.len * .5 :
            side ? (pane & 20 ? .3 : -.7) : end > 0 ? c.len * .16 : c.len * (body.cab?.[0] ?? (c.kind === 1 ? -.55 : -.9)) * .5;
        const w = side * c.wid * .46 + (pane === FRONT ? (((c.holes >> 1) & 15) / 15 - .5) * c.wid : 0);
        const x = c.x + u * sn + w * cs, z = c.z + u * cs - w * sn;
        if ((x - this.app.camera.position.x) ** 2 + (z - this.app.camera.position.z) ** 2 > 3600) return;
        const height = pane === FRONT ? body.belt + ((c.holes >>> 5) & 7) / 7 * (bus ? 1.3 : .6) :
            bus ? (side ? 2.05 : 2.34) : body.belt + .23;
        this.glass(x, (c.y ?? worldGroundY(c.x, c.z)) + height, z, pane === FRONT ? 7 : 34,
            end * sn + side * cs, end * cs - side * sn, c);
        this.app.audio?.glass?.(pane === FRONT ? 'trinca' : 'estoura', height);
    }

    /** Respingo na direção do golpe. `amount` de 0,3 (soco) a 1,3 (tiro). */
    blood(x, y, z, dx, dz, amount) {
        const n = Math.round(4 + 9 * amount);
        for (let i = 0; i < n; i++) {
            const go = (0.6 + Math.random() * 2.2) * (0.6 + 0.5 * amount), side = (Math.random() - 0.5) * 1.5;
            this.chip(x, y, z, dx * go - dz * side, 0.5 + Math.random() * 1.6, dz * go + dx * side, 0.006 + Math.random() * 0.011, [0.17, 0.008, 0.009], 1, 1.4, 1.3);
            this.shards[(this.shard - 1) % this.shards.length].wet = i % 2 === 0;
        }
        this.puffAt(x, y, z, { vx: dx * 0.7, vy: 0.1, vz: dz * 0.7, life: 0.22 + 0.1 * amount, size: 0.05, grow: 0.7, tone: [0.34, 0.03, 0.03], alpha: 0.34 * Math.min(1, amount) });
    }

    stain(x, z, size, from = size, time = 0.01) {
        this.spots.push({ x, z, size, from, time, age: 0, turn: Math.random() * 6.28, long: 0.75 + Math.random() * 0.5 });
        if (this.spots.length > this.stains.instanceMatrix.count) this.spots.shift();
    }

    pool(x, z, size) { this.stain(x, z, size * (1.6 + Math.random() * 0.5), 0.08, 25); }

    updateStains(dt) {
        const mesh = this.stains, rain = this.app.world?.climate?.rain || 0;
        let n = 0;
        for (const p of this.spots) {
            p.age += dt;
            p.wash = (p.wash || 0) + rain * dt / 20;
            if (p.wash >= 1) continue;
            const s = p.from + (p.size - p.from) * (1 - (1 - Math.min(1, p.age / p.time)) ** 2);
            this.spots[n] = p;
            this.bit.position.set(p.x, groundY(p.x, unwarpZ(p.x, p.z)) + 0.014 + (n % 8) * 0.0006, p.z);
            this.bit.rotation.set(0, p.turn, 0);
            this.bit.scale.set(s, 1, s * p.long);
            this.bit.updateMatrix();
            mesh.setMatrixAt(n, this.bit.matrix);
            const dry = Math.min(1, p.age / 40);
            mesh.geometry.attributes.color.setXYZW(n++, 0.12 - 0.07 * dry, 0.005 + 0.01 * dry, 0.006 + 0.005 * dry, 0.9 * (1 - p.wash));
        }
        this.spots.length = n;
        mesh.count = n;
        mesh.visible = n > 0;
        if (n) mesh.geometry.attributes.color.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
    }

    /** Cápsula ejetada pela direita da arma. */
    casing(x, y, z, vx, vz) {
        this.chip(x, y, z, vx, 1.9 + Math.random() * 0.5, vz, 0.011, [0.85, 0.62, 0.2], 1, 5, 2.4);
    }

    muzzle(x, y, z, dx, dy, dz) {
        this.puffAt(x + dx * 0.12, y + dy * 0.12, z + dz * 0.12, {
            vx: dx * 0.9, vy: dy * 0.9 + 0.35, vz: dz * 0.9, life: 0.55, size: 0.07, grow: 0.75, tone: [0.78, 0.77, 0.74], alpha: 0.3
        });
    }

    /**
     * Onde a bala pegou. `n` é a normal da superfície. Metal solta faísca (acao.js); parede e
     * calçada soltam reboco, pó e ficam furadas; areia e grama só levantam terra.
     */
    bullet(kind, x, y, z, n, surface, dislodged = false) {
        if (kind === 'water') {
            this.puffAt(x, y, z, { vy: 1.8, size: .12, grow: .32, tone: [.78,.92,.99], life: .26 });
            this.app.audio?.water?.('stroke');
            return;
        }
        const soft = kind === 'sand' || kind === 'earth';
        const mark = !soft && !dislodged && this.marks.hit(kind, x, y, z, n, surface);
        if (mark === 'open') return;
        if (mark === 'break' || mark === 'crack') {
            this.glass(x, y, z, mark === 'crack' ? 5 : kind === 'lamp' ? 13 : 37, n.x * .42, n.z * .42);
            this.app.audio?.glass?.(mark === 'crack' ? 'trinca' : 'estoura', y - worldGroundY(x,z));
            return;
        }
        if (kind === 'metal') {
            this.app.audio?.clank?.();
            for (let i = 0; i < 4; i++) this.chip(x,y,z,n.x + Math.random() - .5, n.y + Math.random(),
                n.z + Math.random() - .5, .006, [.58,.57,.55], 1, .36, 1.7);
            return;
        }
        if (kind === 'cloth') return;
        const tone = kind === 'wood' ? [.48,.27,.115] : kind === 'sand' ? [0.76, 0.66, 0.48] : kind === 'earth' ? [0.36, 0.28, 0.18] : [0.66, 0.63, 0.58];
        for (let i = 0; i < (kind === 'wood' ? 1 : 3); i++) this.puffAt(x + n.x * 0.05, y + n.y * 0.05, z + n.z * 0.05, {
            vx: n.x * (0.5 + i * 0.5) + (Math.random() - 0.5) * 0.4, vy: n.y * (0.8 + i * 0.5) + 0.25, vz: n.z * (0.5 + i * 0.5) + (Math.random() - 0.5) * 0.4,
            life: 0.5 + i * 0.22, size: 0.08 + 0.05 * i, grow: 0.8, tone, alpha: 0.42
        });
        for (let i = 0; i < 7; i++) this.chip(x, y, z, n.x * 2 + (Math.random() - 0.5) * 2.4, n.y * 2.4 + Math.random() * 2, n.z * 2 + (Math.random() - 0.5) * 2.4,
            kind === 'wood' ? .005 : .008 + Math.random() * .016, tone, 1, 1.2 + Math.random() * .6, kind === 'wood' ? 4.4 : 1);
    }

    // Unir os contatos dos pneus, sem desenhar um novo par por quadro a baixa
    // velocidade. Uma saída do asfalto, troca de carro ou teleporte quebra a linha.
    brake(c) {
        const s = Math.sin(c.yaw), k = Math.cos(c.yaw);
        const body = carSpecs(c.kind), bike = twoWheels(c);
        const rear = bike ? -body.back : c.len / 2 - body.rear;
        const x = c.x - rear * s, z = c.z - rear * k;
        const gap = Math.hypot(x - this.x, z - this.z);
        if (this.grip && gap < .55) return;
        if (this.grip && gap < 4) {
            const tracks = this.rubber;
            const width = c.wid * .41;
            for (let side = bike ? 0 : -1; side <= 1; side += 2) {
                const x0 = this.x + this.k * width * side, z0 = this.z - this.s * width * side;
                const x1 = x + k * width * side, z1 = z - s * width * side;
                const bit = this.bit;
                const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
                const loose = c.surface && c.surface.mu < .8;
                bit.position.set(mx, groundY(mx, unwarpZ(mx, mz)) + .012, mz);
                bit.rotation.set(0, Math.atan2(x1 - x0, z1 - z0), 0);
                bit.scale.set(bike ? body.tyre * 2 : c.kind === BUS ? .3 : .2, 1, Math.hypot(x1 - x0, z1 - z0) + .012);
                bit.updateMatrix();
                const i = this.mark++ % this.ages.length;
                tracks.setMatrixAt(i, bit.matrix);
                this.ages[i] = 15;
                tracks.geometry.attributes.color.setXYZW(i, 1, 1, 1, loose ? .3 : .58);
                tracks.count = Math.min(this.mark, this.ages.length);
                if (Math.abs(c.v) > (loose ? 4 : 11) && this.time <= 0) {
                    this.puffAt(x1, bit.position.y + .12, z1, {
                        vx: .06 * c.vx + .32 * k * side, vz: .06 * c.vz - .32 * s * side, vy: .7, size: loose ? .6 : .48, grow: loose ? 1.9 : 1.25,
                        life: loose ? 1.15 : .85, alpha: loose ? .34 : .28, tone: loose ? [.76, .67, .5] : [.68, .7, .72]
                    });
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
        if (c.hitX !== undefined && c.surface) {
            // Dirigindo livre, a física informa o ponto exato do contato.
            this.sx = c.hitX;
            this.sz = c.hitZ;
            this.sy = c.y + .52;
            this.power = Math.min(1, c.impact / 14);
            this.sparks.count = 5 + Math.floor(13 * this.power);
            this.sparks.visible = true;
            this.lock = .46;
            this.puffAt(this.sx, this.sy, this.sz, { size: .3, grow: 1.6, alpha: .22 * this.power, vy: .5 });
            if (c.impact > 8) this.app.talk?.comment('batida', c.hitX, c.hitZ);
            return;
        }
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
        this.marks.update();
        const c = this.app.driver.car;
        const same = c && this.car === c;
        this.lock = Math.max(0, this.lock - dt);
        this.time -= dt;
        const locked = !c?.onPath && c?.brake > .52 && Math.abs(c.v) > 4 && (Math.abs(this.speed) - Math.abs(c.v)) / dt > 6;
        const skid = c?.surface && (c.skid > .25 || (c.surface.mu < .8 && Math.abs(c.v) > 2));
        if (same && !c.bounce && !c.victimImpact && (skid || locked)) this.brake(c);
        else this.grip = false;
        if (c) {
            while (c.burst) this.windowBurst(c);
            // Só uma colisão registrada entre veículos gera faíscas. O indicador
            // genérico de impacto também cobre pedestres, ciclistas e mobiliário.
            const rear = same && c.rearDent > this.rearDent;
            if (!this.lock && !c.victimImpact && c.impact > 2.5 && (c.surface ? c.hitX !== undefined || rear : c.faultImpact > 2.5 || rear)) this.strike(c, rear);
            this.speed = c.v;
            this.rearDent = c.rearDent;
        }
        const wrecks = this.app.driver.traffic?.wrecks;
        if (wrecks) for (const w of wrecks) if (w.active) while (w.burst) this.windowBurst(w);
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
        this.engines(dt);
        if (this.shard) this.updateChips(dt);
        if (this.spots.length || this.stains.visible) this.updateStains(dt);
        if (this.puff) this.updateSmoke(dt);
        if (this.sparks.visible) this.updateSparks();
    }

    /** Motor avariado fumega; quanto maior o dano, mais escuro. */
    engines(dt) {
        this.leak -= dt;
        if (this.leak > 0) return;
        this.leak = .11;
        const { driver, camera } = this.app;
        const leak = c => {
            if (!c || !(c.damage > .55) || (c.x - camera.position.x) ** 2 + (c.z - camera.position.z) ** 2 > 3600) return;
            const front = (c.frontDent || 0) >= (c.rearDent || 0) ? 1 : -1;
            const u = front * (c.len / 2 - .6), dark = Math.min(1, (c.damage - .55) / .45);
            this.puffAt(c.x + Math.sin(c.yaw) * u, (c.y ?? 0) + .95, c.z + Math.cos(c.yaw) * u, {
                vx: (Math.random() - .5) * .3 + .25, vz: (Math.random() - .5) * .3, vy: 1.1, life: 1.5, size: .25, grow: .9,
                tone: [.75 - .62 * dark, .75 - .62 * dark, .77 - .62 * dark], alpha: .22 + .22 * dark
            });
        };
        leak(driver.car);
        for (const w of driver.traffic?.wrecks ?? []) if (w.active) leak(w);
    }

    updateChips(dt) {
        this.chips.count = this.grains.count = 0;
        for (const p of this.shards) {
            if (p.life <= 0) continue;
            p.life -= dt;
            const thin = p.tone === GLASS;
            if (p.hops < 3) {
                if (thin) {
                    // Resistência quadrática do ar sobre lascas leves: dv/dt = −0,05 |v|v.
                    const drag = 1 / (1 + .05 * Math.hypot(p.vx, p.vz) * dt);
                    p.vx *= drag;
                    p.vz *= drag;
                }
                p.x += p.vx * dt;
                p.y += (p.vy - 4.905 * dt) * dt;
                p.z += p.vz * dt;
                p.vy -= 9.81 * dt;
                const floor = worldGroundY(p.x, p.z) + (thin ? .006 : p.size * .5);
                if (p.y < floor) {
                    p.y = floor;
                    if (p.wet) {
                        this.stain(p.x, p.z, 0.05 + Math.random() * 0.09);
                        p.life = 0;
                        continue;
                    }
                    const go = p.hops++ < 2 ? .35 : 0;
                    p.vy = -p.vy * go;
                    p.vx *= go;
                    p.vz *= go;
                } else {
                    p.spin += dt * (thin ? 10 + 360 * p.size : 14);
                }
            }
            this.bit.position.set(p.x, p.y, p.z);
            this.bit.rotation.set(thin && p.hops >= 3 ? 0 : p.spin, p.spin * .7, 0);
            this.bit.scale.set(p.size, p.size, p.size * p.long);
            this.bit.updateMatrix();
            const mesh = thin ? this.grains : this.chips;
            mesh.setMatrixAt(mesh.count, this.bit.matrix);
            mesh.geometry.attributes.color.setXYZW(mesh.count++, ...p.tone, p.alpha * Math.min(1, Math.max(0, p.life) * 3));
        }
        for (const mesh of [this.chips, this.grains]) {
            mesh.visible = mesh.count > 0;
            if (mesh.visible) mesh.geometry.attributes.color.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
        }
        if (!this.chips.count && !this.grains.count) this.shard = 0;
    }

    updateSmoke(dt) {
        const mesh = this.smoke;
        let n = 0;
        for (const p of this.cloud) {
            if (p.life <= 0) continue;
            p.life = Math.max(0, p.life - dt);
            const t = p.max - p.life;
            this.bit.position.set(p.x + t * p.dx, p.y + p.dy * t, p.z + t * p.dz);
            this.bit.quaternion.copy(this.app.camera.quaternion);
            this.bit.scale.setScalar(p.size + t * p.grow);
            this.bit.updateMatrix();
            mesh.setMatrixAt(n, this.bit.matrix);
            mesh.geometry.attributes.color.setXYZW(n++, ...p.tone, p.alpha * p.life / p.max);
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
