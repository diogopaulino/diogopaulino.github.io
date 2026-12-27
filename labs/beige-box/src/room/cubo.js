// Cubo mágico: 26 peças numa grade de -1 a 1. Girar uma camada é rodar a posição e a orientação das 9 peças dela.
import * as THREE from 'three';

const EIXO = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const sorte = n => Math.random() * n | 0;

export class Cubo {
    constructor(quarto) {
        this.qt = quarto;
        this.core = quarto.no.cube_core;
        this.l = this.core.children.filter(o => /^cubie_/.test(o.name));
        this.passo = Math.max(...this.l.map(o => Math.abs(o.position.x)));
        this.g = this.l.map(o => o.position.clone().divideScalar(this.passo).round());
        this.hist = [];
        for (let i = 0; i < 7; i++) this.gira('xyz'[sorte(3)], sorte(3) - 1, Math.random() < .5 ? 1 : -1, 0);
    }

    gira(eixo, lado, dir, dur = .28, guarda = true) {
        const ax = EIXO[eixo], ang = dir * Math.PI / 2, t = new THREE.Quaternion();
        const sel = this.l.map((o, k) => k).filter(k => Math.round(this.g[k][eixo]) === lado);
        const de = sel.map(k => [this.l[k].position.clone(), this.l[k].quaternion.clone()]);
        const poe = a => {
            t.setFromAxisAngle(ax, ang * a);
            sel.forEach((k, j) => { this.l[k].position.copy(de[j][0]).applyQuaternion(t); this.l[k].quaternion.copy(de[j][1]).premultiply(t); });
        };
        const fim = () => { t.setFromAxisAngle(ax, ang); sel.forEach(k => { this.g[k].applyQuaternion(t).round(); this.l[k].position.copy(this.g[k]).multiplyScalar(this.passo); }); };
        if (guarda) this.hist.push([eixo, lado, dir]);
        if (!dur) { poe(1); fim(); return Promise.resolve(); }
        this.qt.audio.som('cubo');
        return this.qt.mov.t(dur, poe).then(fim);
    }

    // tocar no centro gira a face; tocar numa borda gira a fileira daquela borda
    toca(hit) {
        return this.qt.unico('cube', async () => {
            const inv = this.core.getWorldQuaternion(new THREE.Quaternion()).invert();
            const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).applyQuaternion(inv);
            const eixo = ['x', 'y', 'z'].reduce((a, b) => Math.abs(n[b]) > Math.abs(n[a]) ? b : a);
            const l = this.core.worldToLocal(hit.point.clone()).divideScalar(this.passo).round();
            const borda = ['x', 'y', 'z'].filter(k => k !== eixo && l[k] !== 0), s = Math.sign(n[eixo]);
            if (borda.length === 1) await this.gira(borda[0], l[borda[0]], l[borda[0]]);
            else await this.gira(eixo, s, -s);
            this.confere();
        });
    }

    confere() {
        const q = this.l[0].quaternion;
        if (!this.l.every(o => Math.abs(o.quaternion.dot(q)) > .999)) return;
        this.hist.length = 0;
        this.qt.achou('cubo');
        this.qt.audio.som('win');
        this.qt.avisa('Resolvido! Ninguém precisa saber como.');
    }

    resolve() {
        return this.qt.unico('cube', async () => {
            let h;
            while ((h = this.hist.pop())) await this.gira(h[0], h[1], -h[2], Math.max(.08, .22 - this.hist.length * .005), false);
            this.confere();
        });
    }

    embaralha() {
        return this.qt.unico('cube', async () => { for (let i = 0; i < 14; i++) await this.gira('xyz'[sorte(3)], sorte(3) - 1, Math.random() < .5 ? 1 : -1, .1); });
    }
}
