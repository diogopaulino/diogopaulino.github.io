import * as THREE from 'three';
import { Cenario } from './cenario.js';
import { Mar } from './mar.js';
import { Animal } from './animal.js';
import { FICHAS } from './fichas.js';
import { renderer, limita, rumo } from './motor.js';
import { som } from './som.js';
import { Relva } from './relva.js';
import { Sopro, particulas } from './clima.js';
import { CENAS } from './cenario.js';

/** Um animal vivo no seu ambiente: chão fotografado, água ou céu, com locomoção própria. */
export class Mundo {
    constructor(palco) { this.palco = palco; }

    async abre(id, info) {
        const f = this.f = FICHAS[id], { palco } = this, an = this.an = new Animal(id, f); this.info = info; this.meio = f.modo === 'nada' ? 'agua' : f.modo === 'voa' ? 'ar' : 'terra';
        const s = palco.scene; await an.carrega(); if (palco.scene !== s) return null; const L = an.comp; this.L = L;
        if (this.meio === 'agua') { this.mar = await new Mar(s, f.agua ?? 'mar').monta(renderer); an.u.uAgua.value = 1; an.tempoMar = this.mar.u.t; an.g.position.y = f.y ?? 3; this.anda = true; an.velAlvo = an.vel = f.v; palco.orbita.maxPolarAngle = 1.95; palco.piso = .9; som.ambiente('mar'); }
        else {
            const c = this.cen = new Cenario(s); await c.usa(f.cena, { h: f.h || 3, alcance: L * (this.meio === 'ar' ? 1.2 : .75), giro: f.giro || 0, livre: this.meio === 'ar', malha: this.meio === 'terra' ? limita(L * .24, .9, 3.4) : 0 }); if (palco.scene !== s) return null;
            if (this.meio === 'terra') {
                const q = CENAS[f.cena], esc = limita(Math.sqrt(an.alt / 1.6), .55, 1.9); this.relva = await new Relva(c).planta(q.relva, limita(L * 3, 7, 44), esc); if (palco.scene !== s) return null;
                this.ar = particulas(q.ar, limita(L / 7, .35, 2.4)); this.sopro = new Sopro(); this.frio = q.ar === 'frio'; s.add(this.relva.g, this.ar, this.sopro.o); an.suja(c.corChao, f.sujo ?? .55); this.relva.u.raioPe.value = an.membros[0].dedo * 1.5;
            }
            if (this.meio === 'ar') { an.g.position.y = 0; an.velAlvo = an.vel = f.v; this.anda = true; palco.piso = -1e3; palco.orbita.maxPolarAngle = 2.5; som.ambiente('voo'); } else som.ambiente(f.cena === 'deserto' || f.cena === 'charco' ? 'vento' : 'mata');
        }
        s.add(an.g); this.rumo = 0; this.alvoRumo = 0; an.aoPisar = (m) => { som.passo(info.massa); this.levanta(m); }; for (let i = 0; i < 30; i++) an.update(1 / 60);
        this.foco('corpo', 0); this.relogio = 3; palco.quadros.add(this.q = (dt) => this.quadro(dt)); return this;
    }

    /** Poeira e terra que o passo levanta. */
    levanta(m) {
        if (!this.sopro || this.nasce) return; const { an } = this, p = an.raiz.localToWorld(m.pe.clone()), k = m.dedo, seco = this.cen.id === 'deserto' || this.cen.id === 'charco'; p.y = k * .1;
        this.sopro.solta(p, { x: 0, y: k * .25, z: 0 }, { vida: seco ? 1.9 : 1.1, raio: k * (seco ? 1.5 : .9), forca: seco ? .34 : .13, abre: k * 1.3, n: seco ? 8 : 5, cor: this.cen.corChao });
    }

    /** Bafo: aparece no frio a cada expiração e, em qualquer lugar, no rugido. */
    bafo(forte) {
        if (!this.sopro) return; const { an } = this, q = an.raiz.localToWorld(new THREE.Vector3(...an.fim.head)), b = an.ossos.head.getWorldPosition(new THREE.Vector3()), k = b.distanceTo(q), d = q.clone().sub(b).normalize(); q.addScaledVector(d, -k * .06);
        this.sopro.solta(q, d.multiplyScalar(k * (forte ? 1.7 : .7)), { vida: forte ? 1.5 : 1.9, raio: k * (forte ? .55 : .34), forca: (forte ? .3 : .16) * (this.frio ? 1 : .35), abre: k * .3, n: forte ? 4 : 5, cor: new THREE.Color(.8, .84, .86) });
    }

    /** Ponto do corpo em coordenadas do mundo. */
    ponto(q) {
        const { an } = this, v = new THREE.Vector3(); an.g.updateMatrixWorld(true);
        if (q === 'cabeca') { const a = an.ossos.head.getWorldPosition(new THREE.Vector3()), b = an.raiz.localToWorld(new THREE.Vector3(...an.fim.head)); return v.copy(a).lerp(b, .35); }
        if (q === 'pata') { const o = an.ossos.toeL || an.ossos.ftoeL || an.ossos.ffin2L || an.ossos.wing1L; return o.getWorldPosition(v); }
        const d = an.meta.dim, z = an.meta.base[2] + d[2] * (this.meio === 'ar' ? .5 : .555); return v.set(0, this.meio === 'terra' ? d[1] * .5 : (an.repouso.hips.y + an.meta.base[1] + d[1] / 2) / 2, z).applyMatrix4(an.g.matrixWorld);
    }

    foco(q, dur = 1.6) {
        const { an, palco } = this, d = an.meta.dim.map((x) => x * an.g.scale.x), a = an.g.rotation.y, p = this.ponto(q); this.onde = q;
        const dim = (n) => an.raiz.localToWorld(new THREE.Vector3(...an.fim[n])).distanceTo(an.ossos[n].getWorldPosition(new THREE.Vector3()));
        if (q === 'cabeca') { const r = dim('head') * 1.05; palco.enquadra(p, r, r * .9, a + (this.meio === 'ar' ? .95 : 1.05), .08, dur); }
        else if (q === 'pata') { const r = an.alt * (this.meio === 'terra' ? .34 : .5); p.y = Math.max(p.y, this.meio === 'terra' ? r * .55 : p.y); palco.enquadra(p, r, r * .8, a + 1.1, .16, dur); }
        else if (this.meio === 'ar') palco.enquadra(p, Math.max(d[0] * .36, d[2] * .5) * (this.f.longe || 1), d[0] * .30, a + (this.f.lado || .62), -.10, dur);
        else palco.enquadra(p, d[2] * .485, d[1] * .62, a + (this.meio === 'agua' ? 1.0 : .95), this.meio === 'agua' ? -.04 : limita((1.65 - p.y) / (d[2] * 1.5), -.13, .07), dur);
    }

    set andando(v) { this.anda = v; this.an.velAlvo = v ? this.f.v : 0; }
    get andando() { return this.anda; }

    quadro(dt) {
        const { an, palco, meio } = this, v0 = an.g.position.clone(), R = this.L * (meio === 'terra' ? 1.05 : 3.2);
        let w = 0;
        if (meio === 'terra') { w = an.vel / R; }
        else { this.relogio -= dt; if (this.relogio < 0) { this.relogio = 5 + Math.random() * 6; this.alvoRumo = (Math.random() - .5) * 1.7; } w = (an.vel / R) * this.alvoRumo * (meio === 'ar' ? .8 : .9); }
        an.gira = rumo(an.gira, limita(w * R / Math.max(this.f.v, .1), -1, 1) * (meio === 'terra' ? .75 : 1), 1.2, dt);
        const wr = meio === 'terra' ? w : an.gira * an.vel / R; an.g.rotation.y += wr * dt;
        if (meio === 'ar') { an.g.rotation.y = 0; this.cen.vira(-wr * dt * .7); }
        else { const a = an.g.rotation.y; an.g.position.x += Math.sin(a) * an.vel * dt; an.g.position.z += Math.cos(a) * an.vel * dt; if (meio === 'agua') an.g.position.y = this.f.y + Math.sin(an.t * .35) * .25; }
        const d = an.g.position.clone().sub(v0); if (!this.solta) palco.acompanha(d);
        if (!this.solta && wr && !palco.voo && meio !== 'ar') { const c = palco.cam.position.clone().sub(palco.orbita.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), wr * dt * (meio === 'terra' ? .55 : 1)); palco.cam.position.copy(palco.orbita.target).add(c); }
        this.vigia(dt); an.update(dt);
        if (this.relva) {
            const H = palco.canvas.clientHeight; this.relva.quadro(dt, an.g.position.x, an.g.position.z, an.membros.map((m, i) => { const p = (this.pes ??= an.membros.map(() => new THREE.Vector3()))[i].copy(m.pe); p.y -= m.r[3].y; return an.raiz.localToWorld(p); }));
            this.ar.quadro(dt, palco.cam, palco.orbita.target, H); this.sopro.quadro(dt, palco.cam, H); const ex = Math.sin(an.t * an.ritmoResp); if (this.frio && ex < 0 && this.ex >= 0) this.bafo(); this.ex = ex; if (an.rugido && !an.rugido.fechada && an.boca > .5 && (this.sob = (this.sob ?? 0) - dt) < 0) { this.sob = .12; this.bafo(true); }
        }
        if (!this.solta && this.onde === 'cabeca' && !palco.voo) { const p = this.ponto('cabeca'), t = palco.orbita.target.clone(); palco.acompanha(p.sub(t).multiplyScalar(1 - Math.exp(-3 * dt))); }
        this.mar?.quadro(dt, palco.cam, an.g.position, this.L * .8); this.cen?.segue(an.g.position.x, an.g.position.z, palco.cam);
        this.cen?.foca(palco.cam.position.distanceTo(palco.orbita.target), this.L * .0044);
    }

    /** O animal nota a câmera quando ela chega perto, dentro do que o pescoço alcança. */
    vigia(dt) {
        const { an, palco } = this; this.pisca = (this.pisca ?? 2) - dt; if (this.pisca > 0) return; this.pisca = 2.2 + Math.random() * 4;
        const l = an.g.worldToLocal(palco.cam.position.clone()), h = an.repouso.head, y = Math.atan2(l.x, l.z - h.z), perto = Math.random() < .55;
        an.olharAlvo.set(perto ? limita(y, -.75, .75) * .8 : (Math.random() - .5) * .7, perto ? limita(Math.atan2(l.y - h.y, Math.hypot(l.x, l.z - h.z)), -.3, .3) : (Math.random() - .6) * .3);
    }

    voz(modo) { const { an, info } = this; if (modo === 'cinema') an.ruge(1); else an.murmura(); som.voz(info.massa, modo); }
    morde() { this.an.morde(); setTimeout(() => som.quebra(.5), 430); }
}
