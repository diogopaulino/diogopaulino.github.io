/**
 * Estrelas: a trilha que mostra o caminho e o prêmio por explorar.
 *
 *   trilha  estrelas no chão a cada 2,2 m (ou mais, em trechos longos) até o objetivo;
 *           Dico pega passando a menos de 1,3 m. Vivem no referencial do nível.
 *   raia    estrelas sobre o mar, para quem está no leme seguir com o navio (mundo).
 *   brinde  saltam de barris, baús e guardas nocauteados e voam até Dico.
 *
 * Um InstancedMesh para todas (1 draw call). Estados: 0 parada · 1 voando para o jogador ·
 * 2 sumindo. Voo: p ← p + (alvo − p)·(1 − e^(−λ·dt)), λ cresce de 2 a 14/s em 0,5 s.
 */
import * as THREE from 'three';

const CAP = 80;
const REACH = 1.3;
const FLY = 0.9;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _hide = new THREE.Matrix4().makeScale(0, 0, 0);

/** Contorno de estrela de cinco pontas (raio externo 1). */
export function starShape(inner = 0.5) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        const r = i % 2 ? inner : 1;
        if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    return shape;
}

export class Stars {
    constructor(game) {
        this.game = game;
        const geo = new THREE.ExtrudeGeometry(starShape(), {
            depth: 0.28, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2
        });
        geo.translate(0, 0, -0.14);
        geo.scale(0.2, 0.2, 0.2);
        this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({
            color: 0xffc93a, emissive: 0xffa414, emissiveIntensity: 0.85, metalness: 0.35, roughness: 0.35
        }), CAP);
        this.mesh.frustumCulled = false;
        this.mesh.userData.keep = true;
        this.list = Array.from({ length: CAP }, () => ({ on: false, x: 0, y: 0, z: 0, size: 1, state: 0, t: 0, vx: 0, vy: 0, vz: 0 }));
        this.probe = null;
        this.time = 0;
        this.combo = 0;
        this.comboT = 0;
        this.live = 0;
        for (let i = 0; i < CAP; i++) this.mesh.setMatrixAt(i, _hide);
        game.limbo.add(this.mesh);
    }

    /** Estrelas ainda no caminho (as que já voam não contam). */
    get waiting() {
        let n = 0;
        for (const s of this.list) if (s.on && s.state === 0) n++;
        return n;
    }

    clear() {
        for (const s of this.list) s.on = false;
        this.probe = null;
        this.game.limbo.add(this.mesh);
        this._flush();
    }

    _attach(parent) {
        if (this.mesh.parent !== parent) parent.add(this.mesh);
    }

    _spawn(x, y, z, size = 1) {
        const s = this.list.find((q) => !q.on);
        if (!s) return null;
        Object.assign(s, { on: true, x, y, z, size, state: 0, t: 0 });
        this.live++;
        return s;
    }

    /** Trilha a pé: `points` são os vértices do caminho (Navigator), a partir de `from`. */
    layPath(from, points, length) {
        this.clear();
        const parent = this.game.player.root.parent;
        if (!parent || length < 3) return;
        this._attach(parent);
        const gap = Math.max(2.2, length / 46);
        let need = gap;
        let a = from;
        for (const b of points) {
            const d = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6;
            let at = need;
            for (; at < d; at += gap) {
                const k = at / d;
                const x = a.x + (b.x - a.x) * k;
                const z = a.z + (b.z - a.z) * k;
                const ground = this.game.collision.ground?.(x, z);
                this._spawn(x, (ground ?? a.y + (b.y - a.y) * k) + 0.85, z);
            }
            need = at - d;
            a = b;
        }
        this._flush();
    }

    /** Raia no mar: `at(i)` devolve o ponto i no mundo; `probe(s)` diz se o navio passou por ela. */
    layLane(count, at, probe) {
        this.clear();
        this._attach(this.game.scene);
        for (let i = 0; i < count; i++) {
            const { x, y, z } = at(i);
            this._spawn(x, y, z, 4.2);
        }
        this.probe = probe;
        this._flush();
    }

    /** `n` estrelas saltam de (x, y, z), no referencial do nível, e vão para Dico. */
    pop(x, y, z, n) {
        const parent = this.game.player.root.parent;
        if (!parent) return;
        if (!this.live) this._attach(parent);
        if (this.mesh.parent !== parent) {
            this.game.addStars(n);
            return;
        }
        for (let i = 0; i < n; i++) {
            const s = this._spawn(x, y, z, 0.85);
            if (!s) {
                this.game.addStars(1);
                continue;
            }
            const a = (i / n) * Math.PI * 2 + Math.random();
            s.state = 1;
            s.t = -i * 0.05;
            s.vx = Math.cos(a) * 2.2;
            s.vz = Math.sin(a) * 2.2;
            s.vy = 4.2 + Math.random();
        }
    }

    _take(s) {
        const g = this.game;
        this.combo = this.comboT > 0 ? this.combo + 1 : 0;
        this.comboT = 1.6;
        g.addStars(1);
        g.audio.star(this.combo);
        _p.set(s.x, s.y, s.z);
        this.mesh.parent.localToWorld(_p);
        g.sparkles.burst(_p, 6, { speed: 1.6, size: 0.09 * Math.sqrt(s.size) });
        s.state = 2;
        s.t = 0;
    }

    update(dt) {
        this.time += dt;
        this.comboT = Math.max(0, this.comboT - dt);
        if (!this.live) return;
        const p = this.game.player.position;
        for (const s of this.list) {
            if (!s.on) continue;
            s.t += dt;
            if (s.state === 0) {
                const near = this.probe ? this.probe(s)
                    : Math.hypot(s.x - p.x, s.z - p.z) < REACH && Math.abs(s.y - 0.85 - p.y) < 1.5;
                if (near) this._take(s);
            } else if (s.state === 1) {
                if (s.t < 0) continue;
                const k = 1 - Math.exp(-(2 + 24 * Math.min(0.5, s.t)) * dt * Math.min(1, s.t * 2.4));
                s.vy -= 9.8 * dt;
                s.x += s.vx * dt * (1 - k) + (p.x - s.x) * k;
                s.y += Math.max(s.vy, -2) * dt * (1 - k) + (p.y + 1 - s.y) * k;
                s.z += s.vz * dt * (1 - k) + (p.z - s.z) * k;
                if (s.t > 0.35 && (s.t > FLY || Math.hypot(s.x - p.x, s.y - p.y - 1, s.z - p.z) < 0.5)) this._take(s);
            } else if (s.t > 0.22) {
                s.on = false;
            }
        }
        this._flush();
    }

    _flush() {
        let live = 0;
        for (let i = 0; i < CAP; i++) {
            const s = this.list[i];
            if (!s.on) {
                this.mesh.setMatrixAt(i, _hide);
                continue;
            }
            live++;
            const grow = s.state === 2 ? (1 + s.t * 5) * Math.max(0, 1 - s.t / 0.22) : 1;
            _q.setFromEuler(_e.set(0, this.time * (s.state === 1 ? 9 : 2.4) + i * 0.35, 0));
            const bob = s.state === 0 ? Math.sin(this.time * 2.6 + i * 0.6) * 0.09 * s.size : 0;
            this.mesh.setMatrixAt(i, _m.compose(_p.set(s.x, s.y + bob, s.z), _q, _s.setScalar(grow * s.size)));
        }
        this.live = live;
        this.mesh.visible = live > 0;
        this.mesh.instanceMatrix.needsUpdate = true;
    }
}
