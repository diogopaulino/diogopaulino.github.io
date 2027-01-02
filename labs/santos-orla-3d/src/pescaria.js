/** Pesque e solte no Deck. Cada peixe devolvido é um ponto de retomada.
 * A janela de fisgada se estreita e o tempo de espera varia por lance. */
import { DECK_BAR } from './config.js';
import { createFishing } from './pesca.js';

export const PESCA = {
    id: 'pesca', name: 'Linha no Estuário', x: DECK_BAR.x0 + 23, z: DECK_BAR.z1 - .83,
    description: 'Pesque e solte três tainhas no Deck do Pescador. Acerte sem perder a isca para ganhar o bônus. Até R$ 120.'
};
const windows = [2.1, 1.75, 1.45];

export class Pescaria {
    constructor(mission) {
        this.m = mission;
        this.app = mission.app;
        this.lure = { id: 1, out: 1 };
        this.cast = {};
    }

    start() {
        const a = this.app;
        if (!this.gear) {
            this.gear = createFishing(1);
            a.scene.add(this.gear.root);
        }
        this.stop();
        this.misses = 0;
        a.goTo(PESCA.x, PESCA.z, -.38, .24);
    }

    stop() {
        this.gear.root.visible = false;
        this.set('ready');
    }

    set(state) {
        this.state = state;
        this.elapsed = 0;
        this.app.actionT = 0;
        if (state === 'bite') this.m.panel.dataset.bite = 'yes';
        else delete this.m.panel.dataset.bite;
    }

    get nearby() {
        const p = this.app.player;
        return Math.abs(p.x - PESCA.x) < 1.3 && Math.abs(p.z - PESCA.z) < .65 &&
            !p.air && !p.down && !p.riding && !p.climb && p.speed < .45;
    }

    get target() { return this.nearby ? null : PESCA; }

    get action() {
        if (!this.nearby) return '';
        return { ready: 'Lançar', wait: 'Recolher', bite: 'Fisgar' }[this.state] || '';
    }

    act() {
        if (!this.nearby) return;
        if (this.state === 'ready') {
            this.delay = 1.8 + 2.6 * Math.random();
            this.set('throw');
        } else if (this.state === 'bite') this.set('catch');
        else if (this.state === 'wait') this.miss('Cedo demais');
    }

    miss(reason) {
        this.misses++;
        this.reason = reason;
        this.set('miss');
    }

    advance(dt) {
        this.elapsed += dt;
        const t = this.elapsed, m = this.m, wait = windows[m.stage];
        if (this.state === 'throw' && t >= 2.42) this.set('wait');
        else if (this.state === 'wait' && t >= this.delay) {
            this.set('bite');
            this.app.audio.chime(false);
        } else if (this.state === 'bite' && t >= wait) this.miss('Escapou');
        else if (this.state === 'miss' && t >= 1.7) this.set('ready');
        else if (this.state === 'catch' && t >= 7.1) {
            this.set('ready');
            if (m.stage === 2) {
                const settings = this.app.settings, reward = Math.max(75, 120 - this.misses * 15);
                settings.fishingBest = Math.max(settings.fishingBest || 0, reward);
                m.finish(reward);
                return true;
            }
            m.stage++;
        }
        return false;
    }

    update(dt) {
        const m = this.m, step = 'Deck do Pescador · ' + m.stage + '/3';
        if (!this.nearby) {
            if (this.state === 'bite' || this.state === 'wait') this.misses++;
            if (this.state !== 'ready' || this.gear.root.visible) this.stop();
            m.display(step, 'Pare junto à grade', '');
            return;
        }
        if (this.advance(dt)) return;
        const t = this.elapsed, wait = windows[m.stage];
        const cast = this.cast;
        cast.caught = this.state === 'catch';
        let text, clock = '';
        switch (this.state) {
            case 'throw': cast.phase = 10.7 + t; text = 'Lançando a linha'; break;
            case 'wait': cast.phase = 14 + t; text = 'Espere a boia afundar'; break;
            case 'bite':
                cast.phase = .55 + 1.1 * t / wait;
                text = 'Fisgue agora!';
                clock = (wait - t).toFixed(1).replace('.', ',') + ' s';
                break;
            case 'catch':
                cast.phase = 1.82 + t * 1.3;
                text = t < 3.1 ? 'Recolhendo a linha' : t < 5.6 ? 'Tainha na linha!' : 'Soltando no mar';
                break;
            case 'miss': cast.phase = 2.1 + t * 3; text = this.reason; break;
            default:
                cast.phase = 10.64;
                text = 'Lance a linha';
                clock = 'R$ ' + Math.max(75, 120 - this.misses * 15);
        }
        m.display(step, text, clock);
        const { player, world, time } = this.app;
        const { gear, lure } = this;
        lure.x = player.x;
        lure.z = player.z;
        // Câmera livre, mas mantenha o tronco voltado para o canal.
        player.mesh.rotation.y = -player.root.rotation.y;
        gear.begin();
        gear.pose(player.human, lure, time, world.climate.rain, cast);
        const { handL, handR } = player.human.bones;
        handL.updateWorldMatrix(true, false);
        handR.updateWorldMatrix(true, false);
        gear.hold(lure, handR.matrixWorld, handL.matrixWorld, time, world.ocean, 0, dt * 1.3, world.parts.life?.onFishing);
        gear.end();
    }
}
