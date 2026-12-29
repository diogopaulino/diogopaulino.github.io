// Câmera: cada vista tem posição, alvo e largura que precisa caber na tela. O arraste orbita em volta do alvo,
// a roda ou a pinça aproximam, e a posição nunca sai do quarto.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// pos e alvo em metros; ev = exposição da foto; larg = largura visível no alvo; alt = altura mínima; giro/incl = limites do arraste em rad
export const VISTAS = {
    quarto: { ev: 1.22, pos: V(.62, 1.42, 1.28), alvo: V(-.02, .93, -1.2), larg: 2.9, alt: 1.75, giro: 1.15, incl: [-.5, .55], lente: .0012, livre: true },
    mesa: { ev: 1.15, pos: V(.10, 1.32, -.10), alvo: V(.02, .92, -1.10), larg: 1.55, alt: .86, giro: .75, incl: [-.35, .6], lente: .0022 },
    pc: { ev: 1.0, pos: V(-.34, 1.10, -.36), alvo: V(-.40, .96, -1.00), larg: .88, alt: .52, giro: .8, incl: [-.35, .6], lente: .0026 },
    monitor: { ev: 1.0, pos: V(-.02, 1.035, -.52), alvo: V(-.02, 1.018, -1.00), larg: .355, alt: .275, giro: .55, incl: [-.25, .35], lente: .0008, tela: true },
    torre: { ev: 1.0, pos: V(-.56, 1.10, -.52), alvo: V(-.70, .985, -1.00), larg: .36, alt: .48, giro: .75, incl: [-.4, .6], lente: .0028 },
    teclado: { ev: 1.0, pos: V(-.03, 1.13, -.60), alvo: V(-.02, .75, -.92), larg: .58, alt: .24, giro: .6, incl: [-.45, .3], lente: .0028 },
    direita: { ev: 1.2, pos: V(.48, 1.10, -.55), alvo: V(.62, .77, -1.08), larg: .60, alt: .40, giro: .8, incl: [-.45, .45], lente: .0032 },
    celular: { ev: 1.1, pos: V(.530, .985, -.785), alvo: V(.547, .752, -.913), larg: .105, alt: .15, giro: .5, incl: [-.4, .3], lente: .002 },
    cubo: { ev: 1.15, pos: V(.60, .93, -.86), alvo: V(.665, .768, -1.085), larg: .16, alt: .13, giro: 2.4, incl: [-.7, .5], lente: .0022 },
    tv: { ev: 1.7, pos: V(.50, .98, -.02), alvo: V(1.45, .80, .30), larg: 1.05, alt: .66, giro: .6, incl: [-.35, .5], lente: .002 },
    telatv: { ev: 1.45, pos: V(.72, .955, .20), alvo: V(1.41, .926, .20), larg: .43, alt: .335, giro: .45, incl: [-.2, .35], lente: .0008, tela: true },
    prateleira: { ev: 1.35, pos: V(-.10, 1.62, -.55), alvo: V(-.18, 1.66, -1.38), larg: 1.10, alt: .52, giro: .8, incl: [-.4, .5], lente: .0026 },
    impressora: { ev: 1.7, pos: V(.82, 1.05, -.42), alvo: V(1.22, .70, -1.12), larg: .62, alt: .42, giro: .8, incl: [-.4, .5], lente: .0026 },
    cama: { ev: 1.75, pos: V(.62, 1.50, -.60), alvo: V(-1.05, .66, .95), larg: 2.3, alt: 1.3, giro: .8, incl: [-.4, .45], lente: .0014 },
    telefone: { ev: 1.7, pos: V(-.32, .98, 1.02), alvo: V(-.60, .56, 1.68), larg: .52, alt: .34, giro: .8, incl: [-.4, .4], lente: .0026 },
    som: { ev: 1.5, pos: V(.72, 1.52, .92), alvo: V(1.60, 1.38, 1.36), larg: .85, alt: .55, giro: .7, incl: [-.4, .4], lente: .0022 },
    janela: { ev: 0.85, pos: V(-.40, 1.42, -.40), alvo: V(-1.80, 1.45, -.54), larg: 1.5, alt: 1.15, giro: .8, incl: [-.4, .4], lente: .0014 },
    porta: { ev: 1.6, pos: V(-.35, 1.38, -.85), alvo: V(.30, 1.12, 1.95), larg: 2.0, alt: 1.75, giro: .8, incl: [-.4, .4], lente: .0012 },
    chao: { ev: 1.6, pos: V(.34, .80, 1.12), alvo: V(.76, .03, .50), larg: 1.05, alt: .66, giro: .9, incl: [-.4, .6], lente: .002 }
};
const MIN = V(-1.62, .10, -1.36), MAX = V(1.66, 2.36, 1.80);
const suave = t => t * t * t * (t * (t * 6 - 15) + 10);

export class Camera {
    constructor() {
        this.cam = new THREE.PerspectiveCamera(48, 1, .02, 14);
        this.vista = 'quarto';
        this.giro = this.incl = 0;
        this.zoom = 1;
        this.vg = this.vi = 0;
        this.mGiro = this.mIncl = 0;
        this.mZoom = 1;
        this.de = null;
        this.t = 1;
        this.margem = { x: 0, y: 0 };
        this.pos = V(0, 0, 0); this.alvo = V(0, 0, 0); this.fov = 48;
        this.calcula('quarto', this.pos, this.alvo);
    }

    // topo e base: pixels tampados pela interface; `desliza` anda até o novo enquadramento
    resize(w, h, topo = 0, base = 0, desliza = false) {
        this.cam.aspect = w / h;
        this.mUtil = Math.max(.42, 1 - (topo + base) / h);
        this.mSobra = (base - topo) / h;
        if (!desliza) { this.util = this.mUtil; this.sobra = this.mSobra; }
        this.mexeu = true;
    }

    // ponto que fica no centro ao aproximar uma tela
    foca(p) { this.foco = p ? p.clone().sub(VISTAS[this.vista].alvo) : null; }

    calcula(nome, pos, alvo) {
        const v = VISTAS[nome], a = this.cam.aspect || 1.6;
        alvo.copy(v.alvo);
        const d = pos.copy(v.pos).sub(v.alvo), raio0 = d.length();
        if (this.foco && this.zoom < 1) alvo.addScaledVector(this.foco, (1 - this.zoom) / .62);
        const s = new THREE.Spherical().setFromVector3(d);
        s.theta += this.giro; s.phi = THREE.MathUtils.clamp(s.phi - this.incl, .12, 1.72);
        // abertura para caber larg x alt no alvo; se passar do confortável, recua
        const lado = Math.max(v.larg / a, v.alt / (v.livre ? 1 : this.util || 1));
        const nec = r => 2 * Math.atan(lado / 2 / r);
        const max = (v.livre ? 72 : 54) * Math.PI / 180;
        let r = raio0, f = nec(r);
        if (f > max) { r = lado / 2 / Math.tan(max / 2); f = max; }
        s.radius = r * this.zoom;
        pos.setFromSpherical(s).add(alvo);
        const antes = pos.clone();
        pos.clamp(MIN, MAX);
        if (antes.distanceTo(pos) > .01 && !v.livre) f = Math.min(1.35, nec(Math.max(.05, pos.distanceTo(alvo))) * Math.min(1, this.zoom + .1));
        if (v.livre && this.zoom < 1) f *= .75 + .25 * this.zoom;
        return f;
    }

    vai(nome, seco) {
        if (!VISTAS[nome]) return;
        this.de = { pos: this.cam.position.clone(), alvo: this.alvoAtual ? this.alvoAtual.clone() : V(0, 1, -1), fov: this.fov };
        this.t = seco ? 1 : 0;
        const dist = this.de.pos.distanceTo(VISTAS[nome].pos);
        this.dur = THREE.MathUtils.clamp(.75 + dist * .45, .8, 1.7);
        this.vista = nome;
        this.foco = null;
        this.giro = this.mGiro = this.incl = this.mIncl = 0;
        this.zoom = this.mZoom = 1;
        this.mexeu = true;
    }

    arrasta(dx, dy, h) {
        const v = VISTAS[this.vista], k = 2.6 / h;
        this.mGiro = THREE.MathUtils.clamp(this.mGiro - dx * k, -v.giro, v.giro);
        this.mIncl = THREE.MathUtils.clamp(this.mIncl + dy * k, v.incl[0], v.incl[1]);
    }

    aproxima(f) { this.mZoom = THREE.MathUtils.clamp(this.mZoom * f, .38, 1.55); }
    centraliza() { this.mGiro = this.mIncl = 0; this.mZoom = 1; }

    update(dt) {
        const k = 1 - Math.exp(-dt * 11), o = [this.giro, this.incl, this.zoom, this.util];
        this.giro += (this.mGiro - this.giro) * k;
        this.incl += (this.mIncl - this.incl) * k;
        this.zoom += (this.mZoom - this.zoom) * k;
        this.util += (this.mUtil - this.util) * k;
        this.sobra += (this.mSobra - this.sobra) * k;
        for (const [a, b] of [['giro', 'mGiro'], ['incl', 'mIncl'], ['zoom', 'mZoom'], ['util', 'mUtil'], ['sobra', 'mSobra']]) if (Math.abs(this[a] - this[b]) < 2e-4) this[a] = this[b];
        const moveu = o[0] !== this.giro || o[1] !== this.incl || o[2] !== this.zoom || o[3] !== this.util || this.t < 1 || this.mexeu;
        if (!moveu) return false;
        this.mexeu = false;
        let f = this.calcula(this.vista, this.pos, this.alvo);
        this.alvoAtual ||= V(0, 0, 0);
        const c = this.cam;
        if (this.t < 1) {
            this.t = Math.min(1, this.t + dt / this.dur);
            const s = suave(this.t);
            c.position.lerpVectors(this.de.pos, this.pos, s);
            this.alvoAtual.lerpVectors(this.de.alvo, this.alvo, s);
            f = this.de.fov + (f - this.de.fov) * s;
        } else {
            c.position.copy(this.pos);
            this.alvoAtual.copy(this.alvo);
        }
        this.fov = f;
        c.fov = f * 180 / Math.PI;
        c.lookAt(this.alvoAtual);
        c.updateProjectionMatrix();
        if (this.sobra) c.projectionMatrix.elements[9] -= this.sobra;
        c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
        c.updateMatrixWorld();
        return true;
    }

    get lente() {
        return { raio: VISTAS[this.vista].lente, foco: Math.max(.08, this.cam.position.distanceTo(this.alvoAtual)) };
    }
}
