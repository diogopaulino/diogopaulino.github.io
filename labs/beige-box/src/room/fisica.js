// Bola e bolinha de papel: esferas com gravidade, arrasto e quique contra caixas alinhadas (móveis), paredes e lixeira.
//   v += g·dt; v *= e^(-arrasto·dt); no contato, v = v - (1 + restituição)(v·n)n
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const G = 9.81;
const SALA = { min: V(-1.80, 0, -1.50), max: V(1.80, 2.55, 1.95) };
const MOVEIS = [
    [-1.80, 0, .02, -.82, .53, 1.95], [-.85, 0, -1.47, -.80, .74, -.84], [.36, 0, -1.47, .86, .74, -.84], [-.85, .715, -1.495, .85, .7405, -.815],
    [.90, 0, -1.48, 1.55, .617, -.90], [1.30, .56, -.13, 1.75, .597, .80], [1.44, 0, .87, 1.80, 1.43, 1.86], [-.83, 0, 1.51, -.40, .52, 1.95],
    [-1.62, 0, -1.40, -1.05, .35, -.92], [-.94, .40, .06, -.46, .52, .54]
].map(c => new THREE.Box3(V(c[0], c[1], c[2]), V(c[3], c[4], c[5])));
const LIXEIRA = { x: 1.18, z: -.69, boca: .134, fundo: .104, alto: .294 };

export class Fisica {
    constructor(quarto) {
        this.qt = quarto;
        const { football_inflated: f, paper_ball: p } = quarto.no;
        this.bola = this.corpo(f, .111, .72, .12, 'bola');
        this.papel = this.corpo(p, .026, .32, .5, 'papel');
        this.placar = 0;
    }

    corpo(o, r, e, arrasto, som) {
        this.qt.C.root.attach(o);
        return { o, r, e, arrasto, som, v: V(), casa: o.position.clone(), on: false, parado: 0 };
    }

    chuta() {
        const b = this.bola, p = b.o.position, d = p.clone().sub(this.qt.cam.cam.position).setY(0).normalize();
        // encostada na parede, a bola volta para o quarto em vez de insistir nela
        for (const e of ['x', 'z']) { if (p[e] > SALA.max[e] - .3) d[e] = -Math.abs(d[e]); if (p[e] < SALA.min[e] + .3) d[e] = Math.abs(d[e]); }
        b.v.set(d.x * rnd(2.2, 3.4) + rnd(-.8, .8), rnd(1.6, 3), d.z * rnd(2.2, 3.4) + rnd(-.8, .8));
        b.on = true;
        this.qt.audio.som('bola', { v: 1.1 });
        this.qt.achou('gol');
    }

    // puxar para trás define a velocidade, como um estilingue
    puxa(dx, dy, h) {
        const c = this.qt.cam.cam, f = V(0, 0, -1).applyQuaternion(c.quaternion).setY(0).normalize(), l = V(-f.z, 0, f.x), k = 1 / h;
        const forca = THREE.MathUtils.clamp(Math.hypot(dx, dy) * k * 9, 0, 4.6);
        return l.multiplyScalar(-dx * k * 9).addScaledVector(f, dy * k * 6).add(V(0, 1.1 + dy * k * 5.5, 0)).clampLength(0, .9 + forca);
    }

    arremessa(v) {
        const b = this.papel;
        b.v.copy(v);
        b.on = true;
        b.dentro = false;
        this.qt.audio.som('papel', { g: .08 });
    }

    // trajetória prevista enquanto se puxa a bolinha
    mira(v) {
        if (!this.pontos) {
            this.pontos = new THREE.InstancedMesh(new THREE.SphereGeometry(.0048, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a0 }), 22);
            this.pontos.frustumCulled = false;
            this.qt.C.root.add(this.pontos);
        }
        this.pontos.visible = !!v;
        if (!v) return;
        const m = new THREE.Matrix4(), p = this.papel.o.position;
        for (let i = 0; i < 22; i++) {
            const t = (i + 1) * .032, s = 1 - i / 30;
            this.pontos.setMatrixAt(i, m.makeScale(s, s, s).setPosition(p.x + v.x * t, Math.max(.01, p.y + v.y * t - G / 2 * t * t), p.z + v.z * t));
        }
        this.pontos.instanceMatrix.needsUpdate = true;
    }

    bate(b, n, forca) {
        const p = b.o.position, vn = b.v.dot(n);
        if (vn >= 0) return;
        b.v.addScaledVector(n, -vn * (1 + b.e)).multiplyScalar(.985);
        if (vn < -.4) this.qt.audio.som(b.som, { v: -vn / 4 * (forca || 1), g: -.04 * vn, pan: THREE.MathUtils.clamp(p.x / 1.8, -1, 1) });
    }

    passo(b, h) {
        const p = b.o.position, n = V(), c = V();
        b.v.y -= G * h;
        b.v.multiplyScalar(Math.exp(-h * b.arrasto));
        p.addScaledVector(b.v, h);
        if (b === this.papel && this.naLixeira(b, h)) return;
        for (const e of ['x', 'y', 'z']) {
            if (p[e] < SALA.min[e] + b.r) { p[e] = SALA.min[e] + b.r; this.bate(b, n.set(0, 0, 0).setComponent('xyz'.indexOf(e), 1)); }
            if (p[e] > SALA.max[e] - b.r) { p[e] = SALA.max[e] - b.r; this.bate(b, n.set(0, 0, 0).setComponent('xyz'.indexOf(e), -1)); }
        }
        let chao = p.y < b.r + .002;
        for (const x of MOVEIS) {
            const d = x.clampPoint(p, c).distanceTo(p);
            if (d >= b.r) continue;
            if (d < 1e-5) { p.y = x.max.y + b.r; b.v.y = Math.abs(b.v.y) * b.e; continue; }
            n.subVectors(p, c).divideScalar(d);
            p.addScaledVector(n, b.r - d);
            this.bate(b, n);
            chao ||= n.y > .7;
        }
        if (chao) { const a = Math.exp(-h * 1.1); b.v.x *= a; b.v.z *= a; if (Math.abs(b.v.y) < .25) b.v.y = 0; }
    }

    naLixeira(b, h) {
        const p = b.o.position, dx = p.x - LIXEIRA.x, dz = p.z - LIXEIRA.z, d = Math.hypot(dx, dz) || 1e-5;
        if (!b.dentro && d < LIXEIRA.boca - b.r * .5 && p.y < LIXEIRA.alto && p.y > LIXEIRA.alto - .08 && b.v.y < 0) b.dentro = true;
        if (b.dentro) {
            const lim = LIXEIRA.fundo - b.r;
            if (d > lim) { p.x = LIXEIRA.x + dx / d * lim; p.z = LIXEIRA.z + dz / d * lim; b.v.x *= -.3; b.v.z *= -.3; }
            if (p.y < .15) { p.y = .15; b.on = b.dentro = false; this.cesta(); }
            return true;
        }
        if (d < LIXEIRA.boca + b.r && p.y < LIXEIRA.alto + b.r * .6) {
            p.x = LIXEIRA.x + dx / d * (LIXEIRA.boca + b.r); p.z = LIXEIRA.z + dz / d * (LIXEIRA.boca + b.r);
            this.bate(b, V(dx / d, 0, dz / d));
        }
        void h;
        return false;
    }

    async cesta() {
        const q = this.qt;
        this.placar++;
        q.audio.som('lixo');
        q.achou('cesta');
        q.avisa(this.placar === 1 ? 'Cesta!' : `Cesta! ${this.placar} seguidas.`);
        await q.mov.espera(.7);
        this.volta();
    }

    async errou() {
        const q = this.qt;
        q.avisa(this.placar ? `Fora. A série parou em ${this.placar}.` : 'Fora. Mude a força e tente de novo.');
        this.placar = 0;
        await q.mov.espera(.9);
        this.volta();
    }

    volta() { const b = this.papel; if (!b.on) this.qt.voa(b.o, b.casa, b.o.quaternion.clone(), .35, .8); }

    update(dt) {
        let on = false;
        const eixo = V(), q = new THREE.Quaternion();
        for (const b of [this.bola, this.papel]) {
            if (!b.on) continue;
            on = true;
            for (let k = 0; k < 5 && b.on; k++) this.passo(b, dt / 5);
            eixo.set(b.v.z, 0, -b.v.x);
            const w = eixo.length();
            if (w > .01) b.o.quaternion.premultiply(q.setFromAxisAngle(eixo.divideScalar(w), w / b.r * dt));
            b.parado = b.v.length() < .07 ? b.parado + dt : 0;
            if (b.on && b.parado > .35) { b.on = false; b.parado = 0; if (b === this.papel) this.errou(); }
        }
        return on;
    }
}
