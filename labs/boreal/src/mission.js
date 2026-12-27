/**
 * Contrato das missões: start() monta a cena, update(dt) avança as regras.
 *   goal     { text, value, total, time?, bar? } lido pelo HUD
 *   marks    pontos sinalizados na tela { p, label, kind }
 *   targets  alvos do pulso { p, radius, range?, hit() }
 *   brawler  adversário do golpe corpo a corpo { p, radius, strike(n) }
 */
import * as THREE from 'three';
import { AURORA, Ring } from './effects.js';

export class Mission {
    constructor(g) {
        this.g = g;
        this.t = 0;
        this.goal = { text: '', value: 0, total: 0 };
        this.marks = [];
        this.targets = [];
        this.things = [];
        this.rings = [];
        this.stage = 0;
    }

    add(o) {
        this.g.scene.add(o);
        this.things.push(o);
        return o;
    }

    makeRings(points, radius = 13) {
        this.rings = points.map((p, i) => {
            const next = points[i + 1] || p.clone().add(p).sub(points[i - 1] || p);
            const prev = points[i - 1] || this.g.flight.p;
            return new Ring(this.g.scene, p, next.clone().sub(prev), radius);
        });
        this.ring = 0;
    }

    /** Devolve true quando o último anel é cruzado. */
    runRings(dt) {
        const { flight, sparks, shocks, audio } = this.g;
        this.rings.forEach((r, i) => !r.dead && r.update(dt, i === this.ring));
        const r = this.rings[this.ring];
        if (!r) return true;
        this.marks = [{ p: r.group.position, label: `Anel ${this.ring + 1}`, kind: 'aurora' }];
        if (r.crossed(flight.prev, flight.p)) {
            r.hit = true;
            this.ring++;
            flight.energy = Math.min(100, flight.energy + 25);
            audio.play('ring');
            shocks.fire(r.group.position, AURORA.a, r.radius * 1.6, 0.6);
            sparks.burst(flight.p, 30, 24, AURORA.b, { size: 0.7, life: 0.8 });
            this.ringPassed?.();
        }
        return this.ring >= this.rings.length;
    }

    dispose() {
        for (const r of this.rings) if (!r.dead) r.dispose();
        for (const o of this.things) {
            o.removeFromParent();
            o.traverse((m) => {
                if (!m.isMesh) return;
                m.geometry.dispose();
                m.material.dispose();
            });
        }
        this.aru?.dispose();
    }
}
