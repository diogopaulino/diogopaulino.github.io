/** Agentes em cima das motos da patrulha: farda e capacete, posados a cada quadro como o jogador. */
import { uniform } from './reforcos.js';
import { pilot, wearHelmet } from './piloto.js';
import { FROTA } from './frota.js';

export class Batedores {
    constructor(root) {
        this.root = root;
        this.pool = [];
        this.used = 0;
        this.cast = null;
    }

    /** @param {Map<string, object>} cast avatares carregados (life.js) */
    load(cast) {
        this.cast = cast;
    }

    begin() {
        this.used = 0;
    }

    /** `at` e `q`: posição e atitude da moto neste quadro. */
    put(v, at, q) {
        if (!this.cast) return;
        let h = this.pool[this.used];
        if (!h) {
            h = this.pool[this.used] = uniform(this.used % 4, this.cast);
            // O boné da farda fica guardado enquanto o capacete está na cabeça.
            for (const hat of h.bones.head.children) hat.visible = false;
            wearHelmet(h, true, 0xe8eaeb, true);
            this.root.add(h.object);
        }
        this.used++;
        h.object.position.copy(at);
        h.object.quaternion.copy(q);
        const speed = Math.abs(v.v);
        pilot(h, FROTA[v.kind].id, { lean: v.hunt ? v.lean || 0 : 0, foot: Math.max(0, 1 - speed / 1.2), tuck: Math.min(0.5, speed / 50) });
    }

    end() {
        this.pool.forEach((h, i) => { h.object.visible = i < this.used; });
    }
}
