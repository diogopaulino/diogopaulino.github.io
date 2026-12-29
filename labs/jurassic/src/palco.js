import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { criaRenderer, renderer, nivel, limita, solta, rumo } from './motor.js';

/** Palco único: um renderer, uma câmera e a cena da tela aberta. Os painéis descontam da área livre. */
export class Palco {
    constructor(canvas) {
        this.canvas = canvas;
        criaRenderer(canvas);
        this.cam = new THREE.PerspectiveCamera(32, 1, .05, 2000);
        this.orbita = new OrbitControls(this.cam, canvas);
        Object.assign(this.orbita, { enableDamping: true, dampingFactor: .07, enablePan: false, rotateSpeed: .55, zoomSpeed: .7, minPolarAngle: .25, maxPolarAngle: 1.56 });
        this.livre = { x: 0, y: 0, w: 1, h: 1 };
        this.dpr = Math.min(devicePixelRatio || 1, nivel.dpr);
        this.custo = 16;
        this.quadros = new Set();
        this.limpa();
        this.mede = () => this.redimensiona();
        new ResizeObserver(this.mede).observe(canvas);
        this.ultimo = performance.now();
        renderer.setAnimationLoop((t) => this.passo(t));
    }

    limpa() {
        this.quadros.clear();
        if (this.scene) for (const o of [...this.scene.children]) solta(o);
        this.scene = new THREE.Scene();
        this.voo = null;
        this.orbita.enabled = true;
        this.orbita.autoRotate = false;
        this.orbita.minPolarAngle = .25; this.orbita.maxPolarAngle = 1.56;
        this.orbita.minDistance = .05; this.orbita.maxDistance = 1e4;
        this.cam.up.set(0, 1, 0);
        this.cam.fov = 32; this.cam.near = .05; this.cam.far = 2000;
        this.pausado = false;
        this.piso = .15;
    }

    /** Retângulo livre em pixels de CSS; o assunto fica centrado nele. */
    area(x, y, w, h) { this.livre = { x, y, w: Math.max(w, 60), h: Math.max(h, 60) }; this.lente(); }

    lente() {
        const W = this.canvas.clientWidth || 1, H = this.canvas.clientHeight || 1, { x, y, w, h } = this.livre;
        this.cam.aspect = W / H;
        this.cam.setViewOffset(W, H, W / 2 - (x + w / 2), H / 2 - (y + h / 2), W, H);
        this.cam.updateProjectionMatrix();
    }

    redimensiona() {
        const W = this.canvas.clientWidth, H = this.canvas.clientHeight;
        if (!W || !H) return;
        renderer.setPixelRatio(nivel.escala = this.dpr);
        renderer.setSize(W, H, false);
        this.aoMedir?.();
        this.lente();
    }

    /** Distância em que uma caixa de meia-largura rx e meia-altura ry cabe na área livre. */
    distancia(rx, ry) {
        const t = Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)), H = this.canvas.clientHeight || 1;
        return Math.max((rx / t) * (H / this.livre.w), (ry / t) * (H / this.livre.h));
    }

    /** @param az azimute e @param el elevação em radianos. */
    enquadra(alvo, rx, ry, az, el, dur = 0) {
        const D = this.distancia(rx, ry), p = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(D).add(alvo);
        p.y = Math.max(p.y, this.piso);
        this.orbita.minDistance = D * .22; this.orbita.maxDistance = D * 2.4;
        if (!dur) { this.cam.position.copy(p); this.orbita.target.copy(alvo); this.orbita.update(); this.voo = null; return; }
        this.voo = { t: 0, dur, p0: this.cam.position.clone(), a0: this.orbita.target.clone(), p1: p, a1: alvo.clone() };
    }

    /** Desloca câmera e alvo juntos, para acompanhar quem anda. */
    acompanha(d) {
        this.cam.position.add(d); this.orbita.target.add(d);
        if (this.voo) for (const k of ['p0', 'a0', 'p1', 'a1']) this.voo[k].add(d);
    }

    passo(t) {
        const bruto = t - this.ultimo, dt = limita(bruto / 1000, 0, .05);
        this.ultimo = t;
        if (this.pausado || document.hidden) return;
        for (const f of this.quadros) f(dt, t / 1000);
        if (this.voo) {
            const v = this.voo; v.t += dt / v.dur; const k = Math.min(v.t, 1), e = k * k * k * (k * (k * 6 - 15) + 10);
            this.cam.position.lerpVectors(v.p0, v.p1, e); this.orbita.target.lerpVectors(v.a0, v.a1, e); this.cam.lookAt(this.orbita.target);
            if (k >= 1) this.voo = null;
        } else if (this.orbita.enabled) this.orbita.update(dt);
        if (this.cam.position.y < this.piso) this.cam.position.y = this.piso;
        renderer.render(this.scene, this.cam);
        this.adapta(bruto);
    }

    /** Baixa a resolução só quando o aparelho não acompanha, e volta quando sobra folga. */
    adapta(ms) {
        if (ms > 200) return;
        this.custo = rumo(this.custo, ms, .04, 1); this.espera = (this.espera || 0) + 1;
        if (this.espera < 90) return;
        const teto = Math.min(devicePixelRatio || 1, nivel.dpr), piso = Math.min(1, teto);
        if (this.custo > 27 && this.dpr > piso) this.dpr = Math.max(piso, this.dpr - .25);
        else if (this.custo < 14 && this.dpr < teto && !this.cedeu) this.dpr = Math.min(teto, this.dpr + .25);
        else return;
        if (this.custo > 27) this.cedeu = true;
        this.espera = 0; this.redimensiona();
    }
}
