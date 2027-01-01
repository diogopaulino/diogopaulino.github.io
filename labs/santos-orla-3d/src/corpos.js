/**
 * Memória da rua: quem morreu continua caído onde ficou, mesmo que o jogador vá embora e volte.
 *
 * A multidão recicla vagas para acompanhar o jogador. Antes de a vaga ser reaproveitada, o corpo
 * vira um registro (quem era, onde caiu e em que pose). Perto do jogador o registro ganha uma vaga
 * própria e é desenhado igual; longe, custa só a memória. Guarda os `KEEP` mais recentes e solta
 * cada um depois de `HOLD` segundos, só fora de vista.
 */
const KEEP = 40, HOLD = 1500;

export class Corpos {
    /** `slots` são vagas da multidão reservadas; `cast(slot, registro)` veste e devolve se deu. */
    constructor(slots, cast) {
        this.slots = slots;
        this.cast = cast;
        this.list = [];
    }

    keep(p) {
        if (!p.fall?.dead || p.relic) return;
        const { at } = p.fall, { position, rotation } = p.h.object, from = at && at.x === position.x && at.z === position.z ? at.from : position;
        this.list.push({ kind: p.kind, who: p.who, place: p.place, x: from.x, z: from.z, yaw: rotation.y, fall: { ...p.fall, at: null }, age: p.fall.age });
        if (this.list.length > KEEP) this.drop(this.list[0]);
    }

    drop(r) {
        if (r.slot) r.slot.relic = r.slot.fall = r.slot.flee = null;
        r.slot = null;
        this.list.splice(this.list.indexOf(r), 1);
    }

    /** Dá vaga aos mais próximos dentro de `reach` e chama `draw(slot)` para cada um. */
    update(dt, x, z, reach, draw) {
        for (const r of [...this.list]) {
            r.age += dt;
            r.d = Math.hypot(r.x - x, r.z - z);
            if (r.age > HOLD && r.d > reach) this.drop(r);
            else if (r.slot && r.d > reach + 15) {
                r.slot.relic = r.slot.fall = r.slot.flee = null;
                r.slot = null;
            }
        }
        for (const r of this.list.filter((q) => !q.slot && q.d < reach).sort((a, b) => a.d - b.d)) {
            let s = this.slots.find((q) => !q.relic);
            if (!s) {
                s = this.slots.reduce((a, b) => (a.relic.d > b.relic.d ? a : b));
                if (s.relic.d < r.d + 5) break;
                s.relic.slot = null;
                s.relic = null;
            }
            if (!this.cast(s, r)) continue;
            s.relic = r;
            r.slot = s;
            s.fall = r.fall;
            r.fall.at = null;
            s.flee = { t: 99, x: r.x, y: s.h.object.position.y, z: r.z, yaw: r.yaw, v: 0, phase: 0, look: 9 };
        }
        for (const s of this.slots) if (s.relic) draw(s);
    }

    clear() { while (this.list.length) this.drop(this.list[0]); }
}
