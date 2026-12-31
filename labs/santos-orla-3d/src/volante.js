/** Liga o carro da avenida ao visitante, à sinalização e às corridas de táxi.
 * O trânsito é o único dono da posição e da malha do carro. */
import { transact } from './caderno.js';
import { JUNCTIONS, carLight } from './signals.js';
import { Fare, requestFare, STOP_RADIUS } from './taxi.js';
import { TURN_LANE, TURN_SPEED, nextStreet, project, streetAt } from './travessas.js';
import { metric } from './rotas.js';
import { BEACHES } from './config.js';
import { beachAt } from './utils.js';

const $ = (id) => document.getElementById(id);
const set = (el, value) => {
    if (el.textContent !== value) el.textContent = value;
};
const LIGHTS = JUNCTIONS.filter((j) => j.signal);
const SIGNS = ['Verde', 'Atenção', 'Pare'];
const touch = () => matchMedia('(pointer: coarse)').matches;

export class Driver {
    constructor(app) {
        this.app = app;
        this.traffic = app.world.parts.traffic;
        this.fare = null;
        this.clock = 0;
        this.lastHonk = -1;
        this.rides = Math.max(0, app.settings.rides | 0);
        this.cash = Math.max(0, app.settings.cash | 0);
        $('driveButton').addEventListener('click', () => this.start());
        $('exitCar').addEventListener('click', () => this.exit());
        $('turnCar').addEventListener('click', () => this.turn());
        $('taxiButton').addEventListener('click', () => this.taxi());
        $('hornButton').addEventListener('click', () => this.honk());
        const brake = $('brakeButton');
        brake.addEventListener('pointerdown', (e) => {
            brake.setPointerCapture(e.pointerId);
            app.input.braking = true;
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            brake.addEventListener(type, () => { app.input.braking = false; });
        }
    }

    get car() { return this.traffic.vehicle; }

    start(destination) {
        const a = this.app;
        if (a.patrol.locked) return;
        if (destination) a.follow(destination);
        else {
            if (a.state === 'menu') a.start({ skipIntro: true });
            a.applyMode('tourist');
            a.pinned = a.target = null;
        }
        // Pelo guia, sair do quarteirão atual já no sentido do destino.
        // Se o destino for uma ilha, follow() aponta para o embarque do barco.
        const x = destination ? a.player.x : a.player.spawn.x;
        const dir = a.pinned && a.pinned.x < x ? -1 : 1;
        a.world.arrive(x);
        a.rig.phase = 'walk';
        a._landedOnce = true;
        this.enter(this.traffic.startCar(x, dir));
    }

    enter(car) {
        const { player, ui, rig, input, aim } = this.app;
        if (!car) {
            ui.toast('Nenhum carro livre aqui');
            return;
        }
        this.app.actionKit.reset();
        this.app.dismissCoach();
        $('taxiButton').hidden = car.kind === 3 || !!car.police;
        input.clear();
        aim.clear();
        player.riding = false;
        player.reset(car.x, car.z, car.yaw);
        player.drive(car, 0);
        rig.pitch = 0.2;
        rig.zoom = 1;
        rig.snap(player);
        this.app.syncBikeUi();
        ui.els.hud.classList.add('driving');
        ui.setAction('');
        ui.setHint(touch() ? 'Vire no analógico esquerdo. Segure os pedais para acelerar, frear ou dar ré.' :
            'W acelera · S freia e dá ré · A/D mudam de faixa · Espaço freia');
        this.refresh();
    }

    /** Saída normal guarda o carro na rua. Saltos pelo guia encerram a direção. */
    exit(force = false) {
        if (!this.car) return;
        const { player, ui, rig, input, aim } = this.app;
        const point = force ? player.spawn : this.traffic.exitCar();
        if (!point) {
            ui.toast(this.car.street ? 'Pare mais adiante, com espaço ao lado da porta' : this.car.onPath ? 'Volte à pista e pare antes de sair' : 'Pare junto a um trecho livre da calçada para sair', 2400);
            return;
        }
        this.cancelFare();
        if (force || !this.app.missions.allowDriving) this.app.missions.stop();
        if (force) this.traffic.leaveCar();
        input.clear();
        aim.clear();
        player.reset(point.x, point.z, point.yaw);
        this.app.syncBikeUi();
        ui.els.hud.classList.remove('driving');
        ui.setHint('');
        this.app.actionT = 0;
        if (!force) rig.snap(player);
    }

    turn() {
        if (!this.traffic.turnAround()) {
            this.app.ui.toast(this.car?.street ? 'Avance até a rua e pare para inverter o sentido' : this.car?.onPath ? 'Volte à pista antes de fazer o retorno' : 'Pare e aguarde uma brecha na outra pista', 2200);
            return;
        }
        this.app.player.drive(this.car, 0);
        this.app.rig.snap(this.app.player);
        this.refresh();
    }

    honk() {
        if (!this.car || this.app.time - this.lastHonk < 0.36) return;
        this.lastHonk = this.app.time;
        this.app.audio.honk(0);
        this.app.world.parts.life.honk(this.car.x, this.car.z);
        this.traffic.honk();
    }

    restoreFare({ pickup, drop, passenger, bonus }) {
        this.fare = new Fare(pickup, drop);
        this.fare.bonus = bonus ? 4 : 0;
        this.car.taxi = true;
        this.car.passenger = passenger;
        this.app.player.pickup = passenger ? null : pickup;
        this.fare.target = passenger ? drop : pickup;
        $('taxiButton').setAttribute('aria-pressed', 'true');
        set($('taxiLabel'), 'Cancelar');
        this.refresh();
    }

    cancelFare() {
        if (!this.fare) return;
        this.fare = null;
        this.app.player.pickup = null;
        if (this.car) this.car.taxi = this.car.passenger = false;
        $('taxiButton').setAttribute('aria-pressed', 'false');
        set($('taxiLabel'), 'Táxi');
    }

    taxi() {
        if (!this.car || this.app.missions.id || this.car.kind === 3 || this.car.police) return;
        const { player, ui } = this.app;
        if (this.fare) {
            this.cancelFare();
            ui.toast('Corrida cancelada', 1400);
        } else {
            this.fare = requestFare(this.car, this.rides, player.space);
            if (!this.fare) {
                ui.toast('Sem chamadas à frente. Faça o retorno para buscar passageiros.');
                return;
            }
            this.car.taxi = true;
            player.pickup = this.fare.pickup;
            $('taxiButton').setAttribute('aria-pressed', 'true');
            set($('taxiLabel'), 'Cancelar');
            ui.toast('Pare no círculo dourado para embarcar', 2500);
        }
        this.refresh();
    }

    update(dt, input) {
        const { player, ui, time, audio, settings } = this.app;
        const before = this.car.x;
        const street = this.car.street;
        const car = this.traffic.drive(dt, input);
        player.drive(car, dt);
        if (car.impact > 1.5) audio.bump(car.impact);
        // Mesma leitura para o taxímetro e a câmera de trânsito, sem contar o retorno.
        const red = !street && !car.street && LIGHTS.some((j) => (j.x - before) * car.dir > 0 && (car.x - j.x) * car.dir >= 0 && carLight(j, time) === 2);
        this.app.patrol.driving(dt, red);
        if (this.fare) {
            // Uma transversal pode passar pela mesma coordenada x da corrida.
            // Só embarcar e cobrar quando estiver de volta à avenida.
            let event;
            if (!car.street) event = this.fare.update(car, dt, red);
            else {
                this.fare.wait = 0;
                if (this.fare.bonus && car.impact > 1.5) {
                    this.fare.bonus = 0;
                    event = 'impact';
                }
            }
            if (event === 'pickup') {
                player.pickup = null;
                ui.toast('A bordo · ' + this.fare.target.name, 2200);
                audio.chime();
            } else if (event === 'paid') {
                const value = this.fare.fare + this.fare.bonus;
                settings.rides = ++this.rides;
                transact(this.app, 'Táxi · ' + this.fare.drop.name, value);
                this.app.missions.list.find(m => m.id === 'taxi').done = true;
                ui.toast(`+ R$ ${value}${this.fare.bonus ? ' com bônus' : ''} · Total R$ ${this.cash}`, 3800);
                audio.chime(true);
                this.cancelFare();
            } else if (event) {
                ui.toast((event === 'red' ? 'Sinal vermelho' : 'Batida') + ' · perdeu o bônus de R$ 4', 2200);
            }
            if (event) this.clock = 0;
        }
        this.clock -= dt;
        if (this.clock <= 0) this.refresh();
    }

    /** O radar conhece o comprimento do arco até a curva. A primeira leitura
     * do painel usa a distância à boca até a rota correspondente ficar pronta. */
    syncTurn(turn) {
        if (!this.turnName || turn?.kind !== 'right' || turn.label !== this.turnName || this.lastTurn === turn) return;
        this.lastTurn = turn;
        set($('driveTask'), 'Direita · ' + (turn.at < 4 ? 'Agora' : metric(turn.at)));
    }

    /** Instrumentos a 10 Hz. O sinal é o mesmo que orienta os motoristas da simulação. */
    refresh() {
        this.clock = 0.1;
        const car = this.car;
        const speed = Math.round(Math.abs(car.v) * 3.6);
        set($('kmh'), String(speed));
        set($('gear'), car.v < -0.05 ? 'R' : 'D');
        $('speedBar').style.transform = `scaleX(${Math.min(1, speed / 100)})`;
        const fare = this.fare;
        const goal = !fare && (this.app.missions.target || this.app.pinned);
        const street = goal && car.kind !== 3 && streetAt(goal.x, goal.z);
        const beach = beachAt(car.x, BEACHES).name;
        set($('drivePlace'), beach);
        let title = car.dir === 1 ? 'Ponta da Praia' : 'José Menino';
        let detail = 'Sentido';
        if (fare) {
            const d = (fare.target.x - car.x) * car.dir;
            const step = car.passenger ? 'Desembarque' : 'Embarque';
            const instruction = car.dir !== fare.target.dir ? 'Faça o retorno'
                : Math.abs(d) <= STOP_RADIUS ? (fare.wait ? 'Aguarde…' : 'Pare aqui')
                : d < 0 ? `Dê ré por ${Math.round(-d)} m` : `${Math.round(d)} m`;
            detail = `${step} · ${instruction}`;
            title = fare.drop.name;
        } else if (this.app.missions.id === 'expresso') {
            const goal = this.app.missions.target;
            const d = goal.x - car.x;
            title = goal.name;
            detail = car.dir < 0 ? 'Faça o retorno' : Math.abs(d) <= 12 ? 'Pare aqui' :
                d < 0 ? `Dê ré por ${Math.round(-d)} m` : `Parada · ${Math.round(d)} m`;
        } else if (this.app.missions.id === 'placa' && !this.app.missions.target) {
            detail = 'Placa fria';
            title = this.app.patrol.active ? 'Despiste a patrulha' : 'Saia da Concha';
        } else if (street) {
            title = street.name;
            const gap = car.x - street.x;
            if (car.dir > 0) detail = gap >= 10 ? 'Faça o retorno' : 'Retorno em ' + Math.round(14 - gap) + ' m';
            else if (gap < 2) detail = gap < -28 ? 'Faça o retorno' : 'Dê ré por ' + Math.ceil(9 - gap) + ' m';
            else detail = 'Direita · ' + Math.round(gap) + ' m';
        } else if (goal) {
            const d = (goal.x - car.x) * car.dir;
            title = goal.short || goal.name;
            detail = Math.abs(d) < 28 ? 'Estacione e siga a pé'
                : d < 0 ? 'Faça o retorno' : `Destino · ${Math.round(d)} m`;
        }
        const turn = nextStreet(car);
        if (car.street) {
            title = car.street.name;
            const left = Math.max(0, Math.round(car.street.length - 4 - car.depth));
            detail = car.depth < 0 ? 'Curva · reduza' : car.outbound ? 'Orla · ' + Math.round(car.depth) + ' m'
                : left ? 'Retorno em ' + left + ' m' : 'Pare e faça o retorno';
            set($('drivePlace'), car.outbound ? 'Volta à avenida' : touch() ? 'Pare e toque em Retorno' : 'Pare e use Q para voltar');
            if (street === car.street && car.depth >= 0) {
                const d = project(goal, street).d - car.depth;
                detail = Math.abs(d) < 6 ? 'Estacione e siga a pé' : (d < 0) !== car.outbound
                    ? 'Faça o retorno' : 'Destino · ' + Math.round(Math.abs(d)) + ' m';
            }
        } else if (turn && (turn === street || (!fare && !this.app.missions.id && !this.app.pinned))) {
            title = turn.name;
            detail = 'Direita · ' + Math.round(car.x - turn.x) + ' m';
            set($('drivePlace'), Math.abs(car.v) > TURN_SPEED ? 'Reduza a 36 km/h'
                : car.cz >= TURN_LANE || car.x - turn.x > 13 ? 'Use a faixa da direita'
                : touch() ? 'Segure à direita' : 'Segure D para entrar');
        }
        set($('driveGoal'), title);
        this.turnName = street && title === street.name && !car.street && !car.end &&
            car.dir < 0 && car.x - street.x >= 2 ? title : null;
        this.lastTurn = null;
        this.syncTurn(this.app.radar?.path?.turn);
        if (!this.lastTurn) set($('driveTask'), car.end && !car.street ? 'Fim da pista · Retorno' : detail);
        set($('meterCash'), fare ? `R$ ${fare.fare}${fare.bonus ? ' + 4' : ''}` : `R$ ${this.cash}`);
        if (car.street) { $('driveLight').hidden = true; return; }
        let next = null;
        let dist = 125;
        for (const j of LIGHTS) {
            const d = (j.x - car.x) * car.dir;
            if (d > 0 && d < dist) { next = j; dist = d; }
        }
        const light = $('driveLight');
        light.hidden = !next;
        if (next) {
            const state = carLight(next, this.app.time);
            light.dataset.light = state;
            set(light, `${SIGNS[state]} · ${Math.ceil(dist)} m`);
        }
    }
}
