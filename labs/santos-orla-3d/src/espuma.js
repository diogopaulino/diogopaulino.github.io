/**
 * Borrifo em volta de quem está no mar: remada, curva, batida e a crista que quebra.
 *
 * Crista: onde a onda está quebrando (surf.js: `broken` de 0,02 a 0,7) a borda solta gotas que
 *   saem na velocidade dela, 3,9 m/s, e caem à frente. Até 26 m do jogador, 90 gotas por segundo.
 * As gotas caem em queda livre e são reaproveitadas em anel.
 */
import * as THREE from 'three';
import { crestDepth, nextCrest, waveAt, zAt } from './surf.js';
import { seaDepth, warpZ } from './config.js';
import { smoothstep } from '../../shared/gfx/core.js';

const DROPS = 420, REACH = 26, TRIES = 260;

function soft() {
    const n = 32, px = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
        const d = Math.hypot((i % n) - 15.5, Math.floor(i / n) - 15.5) / 15.5;
        px.set([255, 255, 255, 255 * (1 - smoothstep(0.2, 1, d))], i * 4);
    }
    const t = new THREE.DataTexture(px, n, n);
    t.needsUpdate = true;
    return t;
}

export class Espuma {
    constructor(scene, water) {
        this.water = water;
        this.drops = Array.from({ length: DROPS }, () => ({ t: 0, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0 }));
        this.next = 0;
        this.debt = 0;
        this.face = {};
        const points = this.points = new THREE.BufferGeometry();
        points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3).fill(-50), 3).setUsage(THREE.DynamicDrawUsage));
        this.spray = new THREE.Points(points, new THREE.PointsMaterial({ map: soft(), color: 0xe9f2f1, size: 0.15, transparent: true, opacity: 0.7, depthWrite: false }));
        this.spray.name = 'borrifo';
        this.spray.frustumCulled = false;
        this.spray.visible = false;
        scene.add(this.spray);
    }

    drop(x, y, z, vx, vy, vz, t) {
        Object.assign(this.drops[this.next = (this.next + 1) % DROPS], { t, x, y, z, vx, vy, vz });
        this.spray.visible = true;
    }

    splash({ x, y, z, n = 10, up = 2, vx = 0, vz = 0 }) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, r = Math.random() * 0.5 * up;
            this.drop(x + Math.sin(a) * 0.25, y, z + Math.cos(a) * 0.25, vx + Math.sin(a) * r, up * (0.45 + Math.random() * 0.75), vz + Math.cos(a) * r, 0.5 + Math.random() * 0.6);
        }
    }

    hide() {
        this.spray.visible = false;
        for (const d of this.drops) d.t = 0;
    }

    update(dt, player) {
        this.fall(dt);
        const t = this.water.time();
        const first = nextCrest(player.x, seaDepth(player.cz, player.x), t);
        this.debt = Math.min(20, this.debt + TRIES * dt);
        for (; this.debt > 1; this.debt--) {
            const x = player.x + (Math.random() * 2 - 1) * REACH;
            const crest = crestDepth(x, first - (Math.random() < 0.5), t);
            if (crest === null || crest < 0.4) continue;
            const q = waveAt(x, crest - 0.004, t, this.face);
            if (q.size < 0.45 || q.broken < 0.02 || q.broken > 0.7) continue;
            const z = warpZ(x, zAt(x, crest)) - Math.min(q.size * 1.17, 0.9) - Math.random() * 0.5;
            this.drop(x, this.water.faceAt(x, z, t) + 0.05, z, (Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 1.3 * q.size, -3.6 - Math.random() * 1.8, 0.35 + Math.random() * 0.4);
        }
    }

    fall(dt) {
        if (!this.spray.visible) return;
        const P = this.points.attributes.position;
        let live = false;
        this.drops.forEach((d, i) => {
            if (d.t > 0) {
                d.t -= dt;
                d.vy -= 9.8 * dt;
                d.x += d.vx * dt;
                d.y += d.vy * dt;
                d.z += d.vz * dt;
                live = true;
            } else d.y = -50;
            P.setXYZ(i, d.x, d.y, d.z);
        });
        P.needsUpdate = true;
        this.spray.visible = live;
    }
}
