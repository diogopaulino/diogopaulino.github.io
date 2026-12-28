/**
 * Guia do objetivo: mantém a trilha de estrelas até ele, leva Dico sozinho quando pedem e
 * lembra o que fazer quando a criança para.
 *
 * A trilha é refeita quando o objetivo muda ou quando Dico se afasta mais de 12 m da estrela
 * mais próxima. Parado IDLE s sem falas na tela: o marcador pula e a voz repete o objetivo.
 */
import * as THREE from 'three';
import { AutoPilot } from './AutoPilot.js?v=60';

const IDLE = 14;
const LOST = 12;
const _goal = new THREE.Vector3();

export class Guide {
    constructor(game) {
        this.game = game;
        this.reset();
    }

    /** Fase nova, interação feita ou objetivo trocado: a trilha antiga não vale mais. */
    reset() {
        this.dirty = true;
        this.quest = '';
        this.checkT = 0;
        this.idle = 0;
        this.x = 0;
        this.z = 0;
    }

    /** Alvo do objetivo no referencial do nível: { goal, item, reach } ou null. */
    target() {
        const g = this.game;
        const parent = g.player.root.parent;
        const at = g.marker.target();
        if (!at || !parent) return null;
        const item = g.marker.item;
        return { goal: parent.worldToLocal(_goal.copy(at)), item, reach: item ? Math.max(0.8, (item.interactionDistance ?? 2.4) * 0.68) : 1 };
    }

    /** "Me leva": anda até o objetivo e usa o que houver lá. */
    go() {
        const g = this.game;
        const t = this.target();
        this.idle = 0;
        if (!t) return false;
        if (t.item) return g.pilot.use(t.item);
        return g.pilot.goTo(t.goal, { reach: t.reach });
    }

    _lay() {
        const g = this.game;
        const t = this.target();
        if (!t) {
            g.stars.clear();
            return;
        }
        const from = g.player.position;
        const { points, length } = g.navigator.find(from, t.goal, { cell: AutoPilot.cell(g.stageId), reach: t.reach });
        g.stars.layPath(from, points, length);
    }

    _strayed() {
        const p = this.game.player.position;
        let near = Infinity;
        for (const s of this.game.stars.list) if (s.on && s.state === 0) near = Math.min(near, Math.hypot(s.x - p.x, s.z - p.z));
        if (near < Infinity) return near > LOST;
        const t = this.target();
        return Boolean(t) && Math.hypot(t.goal.x - p.x, t.goal.z - p.z) > LOST;
    }

    update(dt) {
        const g = this.game;
        const p = g.player;
        if (g.cutscenes.blocking || g.dialogue.blocking || p.controller.mode !== 'walk' || !p.grounded) return;
        if (g.quests.current.id !== this.quest) {
            this.quest = g.quests.current.id;
            this.dirty = true;
        }
        this.checkT -= dt;
        if (this.dirty || this.checkT <= 0) {
            if (this.dirty || this._strayed()) this._lay();
            this.dirty = false;
            this.checkT = 1.2;
        }

        const moved = Math.hypot(p.position.x - this.x, p.position.z - this.z) > 0.6;
        if (moved || g.pilot.active || g.dialogue.active) {
            this.idle = 0;
            this.x = p.position.x;
            this.z = p.position.z;
        } else if (g.mode.easy && (this.idle += dt) > IDLE) {
            this.idle = 0;
            g.hud.nudge();
        }
    }
}
