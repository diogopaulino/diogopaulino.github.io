/**
 * Toque (ou clique) na cena: descobre o que está sob o dedo e responde.
 * Ordem: marcador do objetivo → guarda → pessoa ou objeto → Teco → chão.
 * Dedo de criança é impreciso: cada alvo aceita erro de até SLACK px ao redor da projeção.
 */
import * as THREE from 'three';

const SLACK = 58;
const RANGE = 45;
const _w = new THREE.Vector3();
const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _inv = new THREE.Matrix4();

export class TapPicker {
    constructor(game) {
        this.game = game;
    }

    /** Distância na tela (px) entre o toque e o ponto do mundo `_w`; Infinity atrás da câmera. */
    _off(x, y) {
        const box = this.game.canvas.getBoundingClientRect();
        _w.project(this.game.camera);
        if (_w.z > 1) return Infinity;
        return Math.hypot((_w.x * 0.5 + 0.5) * box.width + box.left - x, (0.5 - _w.y * 0.5) * box.height + box.top - y);
    }

    tap(x, y) {
        const g = this.game;
        const p = g.player;
        if (p.controller.mode !== 'walk' || g.cutscenes.blocking) return;

        if (g.marker.visible) {
            const b = g.marker.el.getBoundingClientRect();
            if (Math.hypot(b.left - x, b.top - y) < SLACK && g.guide.go()) return;
        }

        let best = null;
        let near = SLACK;
        for (const guard of g.combat.guards) {
            if (!guard.alive || guard.ai.state === 'SLEEP') continue;
            guard.root.getWorldPosition(_w).y += 1.1;
            const off = this._off(x, y);
            if (off < near) {
                near = off;
                best = { guard };
            }
        }
        for (const item of g.interact.items) {
            if (item.enabled === false || !item.object?.parent || item.object === g.teco.root) continue;
            item.object.getWorldPosition(_w).y += item.offsetY || 0;
            const off = this._off(x, y);
            if (off < near) {
                near = off;
                best = { item };
            }
        }
        if (best?.guard) {
            g.pilot.goTo(best.guard.position, { guard: best.guard, reach: 1.5 });
            return;
        }
        if (best?.item && g.pilot.use(best.item)) return;

        if (g.teco.visible) {
            g.teco.root.getWorldPosition(_w).y += 0.3;
            if (this._off(x, y) < SLACK) {
                const wanted = g.interact.items.find((i) => i.object === g.teco.root && i.enabled !== false);
                if (wanted) g.interact.use(wanted, p, g);
                else g.teco.trick(g);
                return;
            }
        }
        this._ground(x, y);
    }

    /** Raio da câmera até o cenário, no referencial do nível; anda até o ponto pisável mais próximo. */
    _ground(x, y) {
        const g = this.game;
        const parent = g.player.root.parent;
        const box = g.canvas.getBoundingClientRect();
        _w.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2, 0.5).unproject(g.camera);
        _inv.copy(parent.matrixWorld).invert();
        _o.copy(g.camera.position).applyMatrix4(_inv);
        _d.copy(_w).applyMatrix4(_inv).sub(_o).normalize();
        const t = g.collision.rayHit(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, RANGE);
        if (t >= RANGE) return;
        _hit.copy(_o).addScaledVector(_d, t);
        if (!g.pilot.goTo(_hit, { reach: 0.5 })) return;
        const end = g.pilot.path?.at(-1);
        if (end) g.ripple.show(parent, end.x, end.y, end.z);
    }
}
