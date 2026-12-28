/**
 * Retorno visual das ações, em coordenadas de mundo:
 *   Sparkles  confete de estrelinhas (acerto, prêmio, objetivo cumprido). Partículas na CPU:
 *             v.y ← v.y − 7·dt, v ← v·e^(−1,6·dt); somem encolhendo. 1 draw call.
 *   Emotes    balões sobre os personagens (sono, susto, dúvida, coração, tontura): dizem sem
 *             texto o que cada um está sentindo. Um balão por personagem.
 *   Ripple    anel no chão onde a criança tocou.
 */
import * as THREE from 'three';
import { starShape } from './Stars.js?v=60';

const CAP = 140;
const GOLD = [0xffd45a, 0xfff0b0, 0xffb02e];
const PARTY = [0xffd45a, 0xff7a6b, 0x7ad0ff, 0x9be58a, 0xffffff];
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _z = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const FORWARD = new THREE.Vector3(0, 0, 1);

export class Sparkles {
    constructor(scene, camera) {
        this.camera = camera;
        this.n = 0;
        this.items = Array.from({ length: CAP }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, size: 0.1, spin: 0 }));
        this.mesh = new THREE.InstancedMesh(
            new THREE.ShapeGeometry(starShape(0.45)),
            new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), CAP);
        this.mesh.setColorAt(0, _c.set(0xffffff));
        this.mesh.frustumCulled = false;
        this.mesh.count = 0;
        scene.add(this.mesh);
    }

    /** `party` usa várias cores e sobe mais alto (objetivo cumprido). */
    burst(pos, count, { speed = 2.4, size = 0.1, party = false } = {}) {
        const colors = party ? PARTY : GOLD;
        for (let i = 0; i < count && this.n < CAP; i++) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * speed;
            Object.assign(this.items[this.n], {
                x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * r, vz: Math.sin(a) * r,
                vy: speed * (party ? 1.1 : 0.6) + Math.random() * speed,
                t: 0, life: 0.55 + Math.random() * (party ? 0.9 : 0.4), size: size * (0.7 + Math.random() * 0.7), spin: (Math.random() - 0.5) * 12
            });
            this.mesh.setColorAt(this.n, _c.set(colors[(Math.random() * colors.length) | 0]));
            this.n++;
        }
        this.mesh.instanceColor.needsUpdate = true;
    }

    update(dt) {
        if (!this.n && !this.mesh.count) return;
        const drag = Math.exp(-1.6 * dt);
        for (let i = this.n - 1; i >= 0; i--) {
            const s = this.items[i];
            s.t += dt;
            if (s.t < s.life) {
                s.vy -= 7 * dt;
                s.vx *= drag;
                s.vz *= drag;
                s.x += s.vx * dt;
                s.y += s.vy * dt;
                s.z += s.vz * dt;
                continue;
            }
            const last = --this.n;
            this.items[i] = this.items[last];
            this.items[last] = s;
            this.mesh.getColorAt(last, _c);
            this.mesh.setColorAt(i, _c);
            this.mesh.instanceColor.needsUpdate = true;
        }
        for (let i = 0; i < this.n; i++) {
            const s = this.items[i];
            const k = 1 - s.t / s.life;
            _q.copy(this.camera.quaternion).multiply(_z.setFromAxisAngle(FORWARD, s.spin * s.t));
            this.mesh.setMatrixAt(i, _m.compose(_p.set(s.x, s.y, s.z), _q, _s.setScalar(s.size * Math.min(1, k * 2))));
        }
        this.mesh.count = this.n;
        this.mesh.instanceMatrix.needsUpdate = true;
    }
}

/** Desenho de cada balão numa tela de 128 px (centro em 64, 54; o bico fica embaixo). */
const FACES = {
    sleep(c) {
        c.fillStyle = '#4a6ea8';
        c.font = '800 44px Outfit, sans-serif';
        c.fillText('z', 44, 66);
        c.font = '800 58px Outfit, sans-serif';
        c.fillText('Z', 78, 50);
    },
    alert(c) {
        c.fillStyle = '#e2402a';
        c.font = '900 84px Outfit, sans-serif';
        c.fillText('!', 64, 57);
    },
    doubt(c) {
        c.fillStyle = '#d98a12';
        c.font = '900 78px Outfit, sans-serif';
        c.fillText('?', 64, 57);
    },
    heart(c) {
        c.fillStyle = '#e5484d';
        c.beginPath();
        c.moveTo(64, 84);
        c.bezierCurveTo(14, 50, 34, 20, 64, 40);
        c.bezierCurveTo(94, 20, 114, 50, 64, 84);
        c.fill();
    },
    dizzy(c) {
        for (const [x, y, r] of [[42, 58, 14], [66, 40, 18], [88, 62, 13]]) {
            c.fillStyle = '#f2a91c';
            c.beginPath();
            for (let i = 0; i < 10; i++) {
                const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
                const q = i % 2 ? r * 0.48 : r;
                c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
            }
            c.fill();
        }
    }
};
const HEIGHT = 0.62;

function face(kind) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const c = canvas.getContext('2d');
    c.fillStyle = '#fffaf0';
    c.strokeStyle = '#2a1c14';
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(64, 54, 54, 46, 0, Math.PI * 0.62, Math.PI * 2.38);
    c.lineTo(64, 122);
    c.closePath();
    c.fill();
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    FACES[kind](c);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false });
}

export class Emotes {
    constructor(limbo) {
        this.limbo = limbo;
        this.materials = Object.fromEntries(Object.keys(FACES).map((k) => [k, face(k)]));
        this.active = new Map();
        this.free = Object.values(this.materials).map((m) => {
            const s = new THREE.Sprite(m);
            s.center.set(0.5, 0);
            s.renderOrder = 6;
            limbo.add(s);
            return s;
        });
    }

    /** Mostra `kind` sobre `root` por `ttl` s; `null` tira o balão. Repetir só renova o prazo. */
    show(root, kind, height = 2, ttl = 0.4) {
        let e = this.active.get(root);
        if (!kind) {
            if (e) this._drop(root, e);
            return;
        }
        if (!e) {
            const sprite = this.free.pop();
            if (!sprite) return;
            e = { sprite, kind: '', t: 0, ttl, height };
            this.active.set(root, e);
            root.add(sprite);
        }
        if (e.kind !== kind) {
            e.kind = kind;
            e.t = 0;
            e.sprite.material = this.materials[kind];
        }
        e.height = height;
        e.ttl = ttl;
    }

    _drop(root, e) {
        this.active.delete(root);
        this.limbo.add(e.sprite);
        this.free.push(e.sprite);
    }

    clear() {
        for (const [root, e] of [...this.active]) this._drop(root, e);
    }

    update(dt) {
        for (const [root, e] of this.active) {
            e.t += dt;
            e.ttl -= dt;
            if (e.ttl <= 0) {
                this._drop(root, e);
                continue;
            }
            /* entra estufando (passa de 1 e volta) e balança de leve */
            const u = Math.min(1, e.t / 0.28);
            const pop = 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2;
            const k = HEIGHT * Math.max(0.01, pop) * Math.min(1, e.ttl / 0.12);
            e.sprite.scale.set(k, k, k);
            e.sprite.position.set(0, e.height + Math.sin(e.t * 3) * 0.04, 0);
        }
    }
}

export class Ripple {
    constructor(limbo) {
        this.limbo = limbo;
        this.mesh = new THREE.Mesh(
            new THREE.RingGeometry(0.3, 0.42, 36).rotateX(-Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xffd45a, transparent: true, depthWrite: false, toneMapped: false }));
        this.mesh.renderOrder = 4;
        this.t = 1;
        this.clear();
    }

    clear() {
        this.mesh.visible = false;
        this.limbo.add(this.mesh);
    }

    show(parent, x, y, z) {
        parent.add(this.mesh);
        this.mesh.position.set(x, y + 0.07, z);
        this.mesh.visible = true;
        this.t = 0;
    }

    update(dt) {
        if (!this.mesh.visible) return;
        this.t += dt / 0.7;
        if (this.t >= 1) {
            this.clear();
            return;
        }
        this.mesh.scale.setScalar(0.6 + this.t * 1.5);
        this.mesh.material.opacity = 1 - this.t;
    }
}
