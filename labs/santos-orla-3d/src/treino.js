/**
 * Treino do jogador nas estações da areia.
 *
 * Cada toque faz uma repetição. Tocar de novo na faixa verde, no fim da descida, vale "Perfeita".
 *   força     de 0 a 100; ganho por repetição = (perfeita 1,1 · boa 0,6) · (1 − força / 125)
 *   fôlego    a boa gasta 1/9, a perfeita 1/13; acaba, a série fecha e ele descansa 7 s
 *   efeitos   corpo mais largo, +10% na corrida, soco que joga até 2× mais longe
 */
import { EXERCISES, GYM, exercise, muscle, stroke } from './ginastica.js';
import { canReach } from './space.js';
import { WALK, groundY, unwarpZ, warpZ } from './config.js';
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';

const $ = (id) => document.getElementById(id);
const BLEND = 0.55;
const GREEN = [0.8, 1.16];           // da repetição; passa de 1 porque ele espera embaixo

export const power = (app) => clamp((Number(app.settings.strength) || 0) / 100, 0, 1);

export class Treino {
    constructor(app) {
        this.app = app;
        this.now = null;
        this.breath = 1;
        this.rest = 0;
        this.leaving = 0;
        this.body = null;
        this.from = null;
        this.el = $('train');
        this.meter = $('trainMark');
        this.air = $('trainAir');
        this.refresh();
    }

    get active() { return !!this.now; }

    refresh() {
        const { player } = this.app;
        const k = power(this.app);
        player.power = k;
        if (player.human !== this.body || this.applied !== k) {
            this.body = player.human;
            this.applied = k;
            if (player.human?.object?.isSkinnedMesh) muscle(player.human, k);
        }
    }

    /** Aparelho ao alcance do braço. */
    find() {
        const { player, world } = this.app;
        if (this.now || player.riding || player.seat || player.vehicle || player.air || player.bather && player.wantsSwim) return null;
        let best = null, near = 1.35;
        for (const s of world.sectors.around(player.x, 1)) for (const g of s.props.gyms || []) {
            const z0 = warpZ(g.x, g.z);
            if (Math.hypot(player.x - g.x, player.z - z0) > GYM.w) continue;
            for (const spot of EXERCISES) {
                const x = g.x + spot.x, z = z0 + spot.z;
                const d = Math.hypot(player.x - x, player.z - z);
                if (d < near && canReach(player.space, player.x, player.z, x, z, 0.95)) {
                    near = d;
                    best = { spot, x, z, y: g.y };
                }
            }
        }
        return best;
    }

    start(at) {
        const { player, input } = this.app;
        this.now = { ...at, p: 0, resting: true, wait: 0, reps: 0, gained: 0, t: 0, ask: false, tired: 0 };
        this.snapshot();
        this.back = { x: player.x, z: player.z };
        player.vx = player.vz = player.speed = 0;
        player.workout = this;
        input.touch.jumpAt = -1e9;
        this.held = true;
        if (this.app.actionKit.armed) this.app.actionKit.toggle();
        this.el.hidden = false;
        $('trainName').textContent = at.spot.name;
        this.say('Toque para começar');
        this.app.syncBikeUi();
        this.draw();
    }

    stop(quiet) {
        const w = this.now;
        if (!w) return;
        const { player } = this.app;
        this.snapshot();
        this.now = null;
        player.workout = null;
        this.leaving = BLEND;
        const pos = player.space?.nearest(this.back.x, this.back.z, 0.32, 3);
        this.home = { x: pos?.[0] ?? this.back.x, z: pos?.[1] ?? this.back.z, from: [player.x, player.z] };
        this.el.hidden = true;
        if (w.gained > 0) {
            this.app.saveSettings();
            if (!quiet) this.app.ui.toast(`${w.reps} repetições · força ${Math.round(this.app.settings.strength)}`, 2600);
        }
        this.app.syncBikeUi();
    }

    /** Reinício, prisão ou batida: sai sem animação. */
    abort() {
        if (this.now?.gained) this.app.saveSettings();
        this.now = this.home = this.from = null;
        this.leaving = 0;
        this.app.player.workout = null;
        this.el.hidden = true;
        this.app.syncBikeUi();
    }

    snapshot() {
        const { bones, object } = this.app.player.human;
        this.from = { q: Object.values(bones).map((b) => b.quaternion.clone()), hips: bones.hips.position.clone(), ry: object.rotation.y };
    }

    say(text, tone = '') {
        $('trainNote').textContent = text;
        this.el.dataset.tone = tone;
        this.toneT = 0.7;
    }

    press() {
        const w = this.now;
        if (!w || w.t < BLEND) return;
        if (this.rest > 0) return this.say('Recupere o fôlego', 'bad');
        const at = w.resting ? 1 + w.wait / w.spot.time : w.p;
        if (w.reps + w.p > 0 && at < GREEN[0]) return this.say('Cedo demais', 'bad');
        this.begin(w.reps > 0 && at <= GREEN[1]);
    }

    begin(perfect) {
        const w = this.now;
        const { settings, audio } = this.app;
        if (!w.resting) this.count();
        w.p = 0;
        w.resting = false;
        w.good = perfect;
        const s = Number(settings.strength) || 0;
        const gain = (perfect ? 1.1 : 0.6) * (1 - s / 125) * (settings.fed > 0 ? 1.4 : 1);
        settings.strength = Math.min(100, s + gain);
        w.gained += gain;
        this.breath = Math.max(0, this.breath - (perfect ? 1 / 13 : 1 / 9));
        this.say(perfect ? 'Perfeita' : 'Boa', perfect ? 'good' : '');
        audio.effort(1 - this.breath);
        this.refresh();
    }

    count() { this.now.reps++; }

    /** O jogador inteiro neste quadro: chamado no lugar do passo. */
    update(dt, input) {
        const w = this.now;
        const { player } = this.app;
        w.t += dt;
        const k = smoothstep(0, BLEND, w.t);
        player.x = lerp(this.back.x, w.x, k);
        player.z = lerp(this.back.z, w.z, k);
        player.cz = unwarpZ(player.x, player.z);
        player.alt = lerp(groundY(this.back.x, unwarpZ(this.back.x, this.back.z)), w.y, k);
        player.speed = 0;
        player.turnLook(input.turn * WALK.turnSpeed * dt);
        this.breathe(dt);
        // quem comeu bem treina com mais energia por alguns minutos
        if (this.app.settings.fed > 0) this.app.settings.fed = Math.max(0, this.app.settings.fed - dt / 60);
        const jump = input.jump && !this.held;
        this.held = !!input.jump;
        if (jump) this.press();
        if (Math.abs(input.forward) > 0.6 && w.t > 1 && w.resting) return this.stop();
        const slow = 1 + 0.55 * (1 - this.breath) - 0.18 * power(this.app);
        if (w.resting) w.wait += dt / slow;
        else {
            w.p += dt / w.spot.time / slow;
            if (w.p >= 1) {
                w.p = 0;
                w.resting = true;
                w.wait = 0;
                this.count();
                if (this.breath <= 0) {
                    this.rest = 7;
                    this.say(`Série de ${w.reps} · força ${Math.round(this.app.settings.strength)}`, 'good');
                    this.toneT = 3;
                    this.app.saveSettings();
                    this.app.audio.chime(true);
                }
            }
        }
        this.draw();
        player.sync(dt);
    }

    breathe(dt) {
        if (this.rest > 0) {
            this.rest -= dt;
            this.breath = clamp(1 - this.rest / 7);
            if (this.rest <= 0 && this.now) {
                this.now.reps = 0;
                this.say('Pronto para outra série');
            }
        } else if (!this.now) this.breath = Math.min(1, this.breath + dt / 20);
    }

    /** Fora do aparelho: volta ao chão e à pose normal. */
    idle(dt) {
        this.breathe(dt);
        if (this.app.player.human !== this.body) this.refresh();
    }

    pose(dt) {
        const w = this.now;
        const { player } = this.app;
        const h = player.human;
        h.object.rotation.set(0, 0, 0);
        player.root.position.set(player.x, player.alt, player.z);
        player.yaw += Math.atan2(Math.sin(w.spot.ry - player.yaw), Math.cos(w.spot.ry - player.yaw)) * (1 - Math.exp(-9 * dt));
        player.root.rotation.y = player.yaw;
        exercise(h, w.spot.id, w.resting ? 0 : stroke(w.p), { t: w.t, tired: 1 - this.breath });
        this.blend(smoothstep(0.05, BLEND, w.t));
    }

    blend(k) {
        if (k >= 1 || !this.from) return;
        const { bones } = this.app.player.human;
        Object.values(bones).forEach((b, i) => b.quaternion.copy(this.from.q[i].clone().slerp(b.quaternion, k)));
        bones.hips.position.lerpVectors(this.from.hips, bones.hips.position.clone(), k);
    }

    /** Depois da pose normal: desfaz o exercício em meio segundo. */
    settle(dt) {
        if (this.leaving <= 0) return;
        this.leaving -= dt;
        const k = 1 - clamp(this.leaving / BLEND);
        this.blend(smoothstep(0, 1, k));
        const { player } = this.app;
        if (this.home) {
            player.x = lerp(this.home.from[0], this.home.x, k);
            player.z = lerp(this.home.from[1], this.home.z, k);
            player.cz = unwarpZ(player.x, player.z);
            player.alt = player.ground;
            if (k >= 1) this.home = null;
        }
    }

    draw() {
        const w = this.now;
        const at = w.resting ? (w.reps ? 1 + w.wait / w.spot.time : 0) : w.p;
        this.meter.style.left = clamp(at / 1.3) * 100 + '%';
        this.air.style.scale = `${this.breath.toFixed(3)} 1`;
        $('trainReps').textContent = w.reps;
        $('trainPower').textContent = Math.round(this.app.settings.strength || 0);
    }
}
