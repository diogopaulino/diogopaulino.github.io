/**
 * Dico anda sozinho até onde a criança tocou (chão, pessoa, objeto ou marcador do objetivo)
 * e, ao chegar, faz o que se espera dali: conversa, usa ou dá o golpe.
 *
 * O caminho vem do Navigator; a cada quadro o passo vira comando de direção no próprio
 * InputManager, então física, animação e colisão são as mesmas de quem joga no analógico.
 * Direção no mundo (wx, wz) → comando, com a guinada ψ da câmera (inverso do PlayerController):
 *   mx = cos ψ·wx − sin ψ·wz        mz = sin ψ·wx + cos ψ·wz
 * Mexer no direcional cancela. Sem avançar 0,15 m em 0,7 s, refaz o caminho; na segunda vez
 * também pula (quina de caixa, degrau) e na quinta seguida desiste.
 */
import * as THREE from 'three';

const _v = new THREE.Vector3();
const ARRIVE = 0.35;
const RUN_FROM = 9;
/** Estágios grandes, onde ele corre; no castelo correr acorda os guardas. */
const OPEN = new Set(['island', 'escape']);

export class AutoPilot {
    constructor(game) {
        this.game = game;
        this.path = null;
        this.item = null;
        this.guard = null;
    }

    get active() {
        return Boolean(this.path);
    }

    stop() {
        this.path = null;
        this.item = null;
        this.guard = null;
    }

    static cell(stageId) {
        return OPEN.has(stageId) ? 1 : 0.4;
    }

    /** `goal` no referencial do nível. `item`: interação ao chegar. `guard`: golpe ao chegar. */
    goTo(goal, { item = null, guard = null, reach = 0.6 } = {}) {
        const g = this.game;
        const p = g.player;
        if (p.controller.mode !== 'walk' || !p.grounded) return false;
        const found = g.navigator.find(p.position, goal, { cell: AutoPilot.cell(g.stageId), reach });
        this.goal = { x: goal.x, y: goal.y, z: goal.z };
        this.reach = reach;
        this.item = item;
        this.guard = guard;
        this.path = found.points;
        this.length = found.length;
        this.i = 0;
        this.retries = 0;
        this._watch();
        return true;
    }

    /** Vai até um item de interação; se já está ao alcance, usa na hora. */
    use(item) {
        const g = this.game;
        const range = item.interactionDistance ?? 2.4;
        const goal = this.local(item);
        const p = g.player.position;
        if (Math.hypot(goal.x - p.x, goal.z - p.z) <= range * 0.8 && item.enabled !== false) {
            this.stop();
            g.interact.use(item, g.player, g);
            return true;
        }
        return this.goTo(goal, { item, reach: Math.max(0.8, range * 0.68) });
    }

    local(item) {
        item.object.getWorldPosition(_v);
        return this.game.player.root.parent.worldToLocal(_v);
    }

    _watch() {
        this.best = Infinity;
        this.still = 0;
    }

    update(dt) {
        if (!this.path) return;
        const g = this.game;
        const p = g.player;
        const mv = g.input.move;
        if (Math.hypot(mv.x, mv.z) > 0.2 || !g.input.enabled || p.controller.mode !== 'walk' || g.cutscenes.blocking || !p.alive) {
            this.stop();
            return;
        }
        if (this.guard) {
            if (!this.guard.alive) return this.stop();
            const t = this.guard.position;
            if (Math.hypot(t.x - p.position.x, t.z - p.position.z) < 1.9) return this._arrive();
            if (Math.hypot(t.x - this.goal.x, t.z - this.goal.z) > 1.5) this.goTo(t, { guard: this.guard, reach: this.reach });
        }

        if (this.item) {
            /* alvo que anda (Teco): basta chegar perto; se ele se afastou, refaz o caminho */
            const t = this.local(this.item);
            const range = this.item.interactionDistance ?? 2.4;
            const dy = this.item.flat ? 0 : t.y + (this.item.offsetY || 0) - p.position.y;
            if (this.item.enabled !== false && Math.hypot(t.x - p.position.x, dy, t.z - p.position.z) < range * 0.7) return this._arrive();
            if (Math.hypot(t.x - this.goal.x, t.z - this.goal.z) > 1.5) this.goTo(t, { item: this.item, reach: this.reach });
            if (!this.path) return;
        }

        let to = this.path[this.i];
        while (to && Math.hypot(to.x - p.position.x, to.z - p.position.z) < ARRIVE) {
            this.i++;
            this._watch();
            to = this.path[this.i];
        }
        if (!to) return this._arrive();

        const dx = to.x - p.position.x;
        const dz = to.z - p.position.z;
        const d = Math.hypot(dx, dz);
        if (d < this.best - 0.15) {
            this.best = d;
            this.still = 0;
        } else if ((this.still += dt) > 0.7) {
            const { item, guard, reach, goal, retries } = this;
            if (retries >= 4) return this.stop();
            this.goTo(goal, { item, guard, reach });
            if (!this.path) return;
            this.retries = retries + 1;
            if (retries) mv.jump = true;
            if (!this.path.length) return this._arrive();
        }
        const yaw = g.cameraRig.yaw;
        const s = Math.sin(yaw);
        const c = Math.cos(yaw);
        mv.x = (c * dx - s * dz) / d;
        mv.z = (s * dx + c * dz) / d;
        const end = this.path[this.path.length - 1];
        mv.sprint = OPEN.has(g.stageId) && Math.hypot(end.x - p.position.x, end.z - p.position.z) > RUN_FROM;
    }

    _arrive() {
        const g = this.game;
        const { item, guard } = this;
        this.stop();
        const at = guard ? guard.position : item && this.local(item);
        if (!at) return;
        const dx = at.x - g.player.position.x;
        const dz = at.z - g.player.position.z;
        g.player.facing = Math.atan2(dx, dz);
        if (guard) g.input.attack = true;
        else if (item.enabled !== false && Math.hypot(dx, dz) <= (item.interactionDistance ?? 2.4)) g.interact.use(item, g.player, g);
    }
}
