/**
 * Prisão, sem ficha nem corte seco. Três tempos, e o jogador reage em todos:
 *
 *   voz de prisão  o agente chega perto e manda parar. Correr, bater ou arrancar com o carro
 *                  interrompe (a contagem é de ocorrencia.js). De carro, ele abre a porta e puxa.
 *   algema         segura por trás. Soltar-se usa a mesma força da briga (luta.js) contra o relógio
 *                  da algema: 3,6 s com uma estrela, 0,3 s a menos por estrela e 12% a menos a cada
 *                  fuga na mesma busca. Quem se solta derruba ou empurra o agente, ganha 2,4 s sem
 *                  ser agarrado e sobe a procura.
 *   detido         câmera lenta, a vista gira em volta, a multa aparece e a tela escurece. O jogador
 *                  volta a pé, na orla do mesmo bairro. Missão interrompida pode ser retomada.
 */
import { BEACHES, ZONES, warpZ } from './config.js';
import { beachAt } from './utils.js';
import { postoSpots } from './props.js';
import { transact } from './caderno.js';
import { letreiro } from './letreiro.js';
import { grab, render } from './golpes.js';
import { smoothstep } from '../../shared/gfx/core.js';

const CUFF = 3.9, PER_STAR = 0.3, AGAIN = 0.88;
const FREE = 2.4;
const SCENE = 3.8;
const SKIP = 1.1;
export const cuffTime = (level, escapes = 0) => (CUFF - PER_STAR * level) * AGAIN ** escapes;

export class Prisao {
    constructor(app, patrol) {
        this.app = app;
        this.patrol = patrol;
        this.scene = null;
        this.free = this.escapes = 0;
        this.pulled = false;
        this.shell = app.canvas.closest('.game-shell');
        const skip = (e) => {
            if (!this.scene || this.scene.t < SKIP || e.repeat) return;
            if (e.type === 'keydown' && !['Space', 'Enter', 'KeyE'].includes(e.code)) return;
            this.scene.t = Math.max(this.scene.t, SCENE);
        };
        letreiro.mount(this.shell);
        window.addEventListener('pointerdown', skip);
        window.addEventListener('keydown', skip);
    }

    get active() { return !!this.scene; }

    /** Ritmo do mundo: 1 normal, 0,32 na câmera lenta. */
    get pace() { return this.scene ? 1 - 0.68 * smoothstep(0, 0.25, this.scene.t) : 1; }

    reset() {
        this.free = this.escapes = 0;
        this.pulled = false;
        if (this.holder) this.holder.holding = false;
        this.holder = this.scene = null;
        this.shell.classList.remove('is-busted');
        letreiro.hide();
    }

    /** A voz de prisão durou o bastante: sai do carro à força ou é agarrado. */
    catch() {
        const { player, driver, boarding, race, training } = this.app;
        const s = this.patrol.state;
        s.hold = 0;
        if (player.vehicle) {
            if (player.vehicle.boat || !driver.car) return this.bust(false);
            if (boarding.active) return;
            driver.exit();
            if (driver.car) return this.bust(false);
            this.pulled = true;
            this.app.audio.door?.();
            return;
        }
        if (player.riding) {
            player.toggleBike();
            this.app.syncBikeUi();
        }
        if (player.down || race.active || training.active) return this.bust(false);
        const o = s.officers.filter((u) => u.ready && Math.hypot(u.x - player.x, u.z - player.z) < 3.4)
            .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];
        if (!o) return;
        this.holder = o;
        this.app.brawl.arrest(o);
    }

    /** Soltou-se à força: o agente cambaleia ou cai, e a central fica sabendo. */
    escaped(o, dx, dz) {
        const { player } = this.app;
        this.holder = null;
        o.holding = false;
        this.escapes++;
        this.free = FREE;
        if (Math.random() < 0.45) this.patrol.hitOfficer(o, dx, dz, 4, 'punch');
        else o.stagger = { t: 0, dur: 1.1, zone: 'gut', side: 1, dx, dz, amp: 1.1 };
        this.patrol.state.report(player, 'Resistência à prisão', 2, 'Patrulha');
    }

    /** Largou sem luta: caiu, apagou ou a cena acabou. */
    drop(o) {
        o.holding = false;
        if (this.holder === o) this.holder = null;
    }

    update(dt) {
        const { patrol } = this;
        const { player, brawl, boarding } = this.app;
        const s = patrol.state;
        if (this.scene) return this.play(dt);
        this.free = Math.max(0, this.free - dt);
        if (!s.level) { this.escapes = 0; this.pulled = false; return; }
        if (this.pulled && !boarding.active) {
            this.pulled = false;
            if (!player.vehicle && !player.down) this.catch();
        }
        const held = brawl.held;
        if (held?.police) {
            s.hold = 0;
            s.status = 'Algema';
            s.progress = held.cuff = Math.min(1, held.cuff + dt / cuffTime(s.level, this.escapes));
            if (held.cuff >= 1) this.bust(false);
        } else if (this.free > 0 || brawl.blow || boarding.active) s.hold = 0;
    }

    /** `voluntary`: apresentou-se pelo menu, com metade da multa. */
    bust(voluntary) {
        if (this.scene || !this.patrol.active) return;
        const { app, patrol } = this;
        const s = patrol.state;
        const o = this.holder;
        const fine = s.fine(app.driver.cash, voluntary);
        app.brawl.cuffed();
        app.input.clear();
        app.actionKit.reset();
        this.scene = {
            t: 0, fine, reason: s.reason, officer: o, zoom: app.rig.zoom,
            retry: app.missions.checkpoint(), fare: !!app.driver.fare
        };
        if (o) o.holding = true;
        if (app.driver.car) app.driver.car.v = app.driver.car.vx = app.driver.car.vz = 0;
        app.settings.stops = (app.settings.stops || 0) + 1;
        app.ui.setHint('');
        app.ui.els.toast.hidden = true;
        this.shell.classList.add('is-busted');
        letreiro.show(voluntary ? 'Você se entregou' : 'Detido', s.reason + (fine ? ' · multa de R$ ' + fine : ''), voluntary ? 'calm' : 'bust');
        app.audio.cuffs?.();
    }

    play(dt) {
        const c = this.scene, { rig, player } = this.app;
        // `dt` já vem em câmera lenta; a cena usa o relógio de verdade.
        c.t += dt / this.pace;
        if (!rig.reducedMotion) {
            player.turnLook(0.3 * dt / this.pace);
            rig.zoom += (0.66 - rig.zoom) * (1 - Math.exp(-2.4 * dt / this.pace));
        }
        if (c.t < SCENE || c.leaving) return;
        c.leaving = true;
        this.app.cut(() => this.release());
    }

    release() {
        const c = this.scene;
        if (!c) return;
        const { app, patrol } = this;
        const { player, rig } = app;
        const x = player.x, name = beachAt(x, BEACHES).name;
        // O ponto de soltura é o posto mais próximo a mais de 40 m de onde a cena acabou.
        const at = postoSpots().filter((p) => Math.abs(p.x - x) > 40).reduce((a, b) => (Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b));
        this.reset();
        rig.zoom = c.zoom;
        app.cancelTask();
        patrol.clear();
        patrol.units.reset();
        if (player.riding) player.toggleBike();
        app.goTo(at.x + 9, warpZ(at.x + 9, (ZONES.promenade[0] + ZONES.promenade[1]) / 2), at.x > x ? -Math.PI / 2 : Math.PI / 2);
        const [px, pz] = player.space.nearest(player.x, player.z, 1.1, 8) || [player.x, player.z];
        player.reset(px, pz, player.yaw);
        rig.snap(player);
        app.syncBikeUi();
        if (c.fine) transact(app, 'Multa · ' + c.reason, -c.fine);
        else app.saveSettings();
        if (c.retry) app.missions.failed(c.retry, 'A polícia te pegou. Se agarrarem você, dá para se soltar e correr.');
        else app.ui.toast(`Solto perto do Posto ${at.id}, ${name}.` + (c.fine ? ` Multa paga: R$ ${c.fine}.` : ' Sem dinheiro, sem multa.') + (c.fare ? ' O passageiro desistiu.' : ''), 4600);
    }

    /** Depois da pose do dia a dia: mãos para trás e cabeça baixa. */
    pose(human) {
        if (this.scene) render(human, smoothstep(0, 0.5, this.scene.t), this.app.time);
    }

    /** O agente cola atrás do preso. Chamado por reforcos.js depois da pose. */
    escort(o, dt) {
        const { player, brawl } = this.app;
        const back = player.yaw + player.mesh.rotation.y, k = 1 - Math.exp(-14 * dt);
        o.x += (player.x - Math.sin(back) * 0.42 - o.x) * k;
        o.z += (player.z - Math.cos(back) * 0.42 - o.z) * k;
        o.yaw += Math.atan2(Math.sin(back - o.yaw), Math.cos(back - o.yaw)) * k;
        o.grip = Math.min(1, (o.grip || 0) + 5 * dt);
        grab(o.h, o.grip, brawl.held?.jerk || 0);
    }
}
