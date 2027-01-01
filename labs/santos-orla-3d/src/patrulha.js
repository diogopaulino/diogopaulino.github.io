/** Liga a simulação do trânsito, a central de rádio e os reforços à sessão. */
import { Reforcos } from './reforcos.js';
import { transact } from './caderno.js';
import { Ocorrencia } from './ocorrencia.js';
import { BEACHES } from './config.js';
import { beachAt } from './utils.js';
import { SPAWN } from './world.js';

const $ = id => document.getElementById(id);

export class Patrulha {
    constructor(app) {
        this.app = app;
        this.state = new Ocorrencia();
        this.units = new Reforcos(app);
        this.traffic = app.driver.traffic;
        this.traffic.setCrowd(app.world.parts.life, this.units);
        this.state.patrols = this.traffic.patrols;
        this.world = { night: 0, walkers: app.world.parts.life.walkers, cars: this.traffic.cars };
        app.radar.police = app.mapa.police = this.state;
        this.lastCount = 0;
        this.dialog = $('incident');
        this.dialog.addEventListener('keydown', e => { if (this.dialog.open) e.stopPropagation(); });
        this.dialog.addEventListener('cancel', e => { e.preventDefault(); this.resume(false); });
        $('incidentContinue').onclick = () => this.resume(false);
        $('incidentRetry').onclick = () => this.resume(true);
    }

    get active() { return this.state.level > 0; }

    get locked() {
        if (!this.active) return false;
        this.app.ui.toast('Encerre a busca antes de viajar ou começar outra missão.', 2900);
        return true;
    }

    driving(dt, red) {
        const a = this.app;
        this.world.night = a.world.sky.night;
        this.state.driving(dt, a.player, this.world, red);
    }

    hitOfficer(o, dx, dz, speed, how) {
        return this.units.hit(o, 'officer', dx, dz, speed, how);
    }

    shot(hit) {
        const a = this.app;
        a.audio.shot();
        const police = hit?.type === 'officer' || hit?.type === 'police';
        const victim = hit?.type === 'person' || hit?.type === 'bike';
        const source = this.state.witness(a.player, this.world);
        this.state.report(a.player, police ? 'Disparo contra a patrulha' : victim ? 'Pessoa atingida' : 'Disparo na orla',
            police ? 3 : victim ? 2 : 1, police ? 'Patrulha' : source || 'Central');
    }

    punch(hit) {
        if (!hit) return;
        const a = this.app;
        const police = hit.type === 'officer' || hit.type === 'police';
        if (hit.type !== 'person' && hit.type !== 'officer') a.audio.bump(5);
        // Briga entre civis rende denúncia só se alguém viu e ligou (luta.js).
        if (hit.type === 'object' || hit.type === 'person' || hit.entity?.stop?.wanted) return;
        this.state.report(a.player, police ? 'Agressão à patrulha' : hit.type === 'car' ? 'Dano ao veículo' : 'Agressão',
            police ? 2 : 1, police ? 'Patrulha' : 'Denúncia');
    }

    theft(type) {
        const a = this.app;
        if (type === 'bike') return this.state.report(a.player, 'Bicicleta ou elétrico tomado', 1, 'Ciclista');
        if (type === 'police') this.state.report(a.player, 'Viatura tomada', 3, 'Patrulha');
        else if (type === 'driver') this.state.report(a.player, 'Veículo tomado', 2, 'Motorista');
        else this.state.report(a.player, 'Carro com alarme', 1, 'Central');
        a.audio.honk(1);
        a.world.parts.life.honk(a.player.x, a.player.z);
    }

    update(dt) {
        if (dt <= 0) return;
        const a = this.app;
        const s = this.state;
        const result = s.update(dt, a.player, a.world.sky.night);
        if (s.ticket) this.charge(s.ticket);
        if (result === 'caught') this.settle(false);
        else if (result === 'escaped') {
            a.settings.escapes = (a.settings.escapes || 0) + 1;
            a.saveSettings();
            this.clear();
            a.ui.toast('Buscas encerradas · você saiu do radar', 2400);
        } else if (s.reports !== this.lastCount) {
            this.lastCount = s.reports;
            a.ui.setHint('');
            a.ui.toast(s.source + ' · ' + s.reason, 2200);
        }
        this.traffic.setPursuit(s);
        s.patrols = this.traffic.patrols;
        this.units.update(dt, s);
        s.officers = this.units.officers;
        s.heli = this.units.heli;
    }

    /** Multa de câmera: desconta na hora, até o que houver na carteira, sem busca. */
    charge({ reason, value }) {
        const a = this.app;
        this.state.ticket = null;
        const paid = Math.min(a.driver.cash, value);
        if (paid) transact(a, 'Multa · ' + reason, -paid);
        a.ui.toast(reason + ' · a câmera registrou' + (paid ? ' · − R$ ' + paid : ''), 2400);
    }

    clear() {
        this.state.clear();
        this.lastCount = 0;
        this.traffic.setPursuit(this.state);
    }

    // Quando a busca acaba, o histórico fica no navegador junto com o saldo.
    // Dinheiro nunca fica negativo. A abordagem interrompe uma única atividade.
    settle(voluntary) {
        if (!this.active) return;
        const a = this.app;
        const s = this.state;
        const fine = s.fine(a.driver.cash, voluntary);
        this.retry = a.missions.checkpoint() || (a.driver.fare ? { id: 'taxi' } : null);
        $('incidentTitle').textContent = voluntary ? 'Você se apresentou' : 'Abordagem concluída';
        $('incidentStars').textContent = '★'.repeat(s.level);
        $('incidentReason').textContent = s.reason;
        $('incidentDistrict').textContent = beachAt(a.player.x, BEACHES).name;
        $('incidentDuration').textContent = Math.floor(s.duration / 60) + ':' + String(Math.floor(s.duration) % 60).padStart(2, '0');
        $('incidentFee').textContent = fine ? '− R$ ' + fine : 'Sem cobrança';
        $('incidentRetry').hidden = !this.retry;
        $('incidentNote').textContent = this.retry ? 'Atividade interrompida. Você pode tentar de novo ou voltar ao Gonzaga.' :
            'O registro foi encerrado. Você pode continuar a pé no Gonzaga.';
        a.settings.stops = (a.settings.stops || 0) + 1;
        if (fine) transact(a, 'Multa · ' + s.reason, -fine);
        else a.saveSettings();
        $('incidentBalance').textContent = 'R$ ' + a.driver.cash;
        a.cancelTask();
        this.clear();
        a.setPaused(true);
        this.dialog.showModal();
    }

    resume(retry) {
        const a = this.app;
        this.dialog.close();
        this.units.reset();
        a.setPaused(false);
        a.canvas.focus({ preventScroll: true });
        if (retry && this.retry) a.missions.start(this.retry.id, null, this.retry.step);
        else {
            if (a.player.riding) a.player.toggleBike();
            a.goTo(SPAWN.x, SPAWN.z, SPAWN.yaw);
            a.syncBikeUi();
        }
    }

    pauseOptions() {
        const s = this.state;
        const a = this.app;
        $(this.active ? 'surrenderSlot' : 'respawnSlot').append($('respawnButton'));
        $('respawnButton').textContent = this.active ?
            'Apresentar-se · R$ ' + s.fine(a.driver.cash, true) : 'Voltar ao Gonzaga';
        $('pauseMenuButton').disabled = $('raceRetry').disabled = this.active;
        if (this.active) $('pauseProgress').textContent = 'Busca em andamento. Apresente-se por metade da multa ou saia do campo de visão das patrulhas.';
        $('policeHistory').textContent = 'R$ ' + a.driver.cash + ' · Fugas ' + (a.settings.escapes || 0) + ' · Abordagens ' + (a.settings.stops || 0);
    }
}
