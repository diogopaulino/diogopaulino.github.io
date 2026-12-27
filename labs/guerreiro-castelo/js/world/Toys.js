/**
 * Barris, caixotes e baús que respondem à espada: amassam, pulam e soltam estrelas uma vez.
 * Balanço amortecido: k = sen(26·t)·e^(−7·t); achata em Y e alarga em XZ na mesma medida.
 */
const REACH = 1.9;
const SHAKE = 0.7;

export class Toys {
    constructor(game) {
        this.game = game;
        this.list = [];
    }

    clear() {
        this.list.length = 0;
    }

    add(mesh, x, y, z, { height = 1, stars = 3 } = {}) {
        this.list.push({ mesh, x, y, z, height, stars, t: SHAKE });
    }

    /** O mais próximo ao alcance da espada que ainda tem estrelas. */
    near(p) {
        let best = null;
        let d = REACH;
        for (const t of this.list) {
            if (!t.stars || Math.abs(t.y - p.y) > 1.2) continue;
            const q = Math.hypot(t.x - p.x, t.z - p.z);
            if (q < d) {
                d = q;
                best = t;
            }
        }
        return best;
    }

    /** Golpe de Dico: devolve true se acertou algum. */
    strike(player) {
        let hit = false;
        for (const t of this.list) {
            const dx = t.x - player.position.x;
            const dz = t.z - player.position.z;
            const d = Math.hypot(dx, dz);
            if (d > REACH || Math.abs(t.y - player.position.y) > 1.2) continue;
            const off = Math.atan2(dx, dz) - player.facing;
            if (Math.cos(off) < 0.2) continue;
            hit = true;
            t.t = 0;
            if (t.stars) this.game.stars.pop(t.x, t.y + t.height, t.z, t.stars);
            t.stars = 0;
        }
        if (hit) this.game.audio.play('barrel');
        return hit;
    }

    update(dt) {
        for (const t of this.list) {
            if (t.t >= SHAKE) continue;
            t.t += dt;
            const k = t.t >= SHAKE ? 0 : Math.sin(t.t * 26) * Math.exp(-7 * t.t);
            t.mesh.scale.set(1 + k * 0.22, 1 - k * 0.3, 1 + k * 0.22);
            t.mesh.position.y = t.y + Math.max(0, k) * 0.12;
        }
    }
}
