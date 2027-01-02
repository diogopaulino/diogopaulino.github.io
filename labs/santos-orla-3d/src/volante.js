/** Liga o carro da avenida ao visitante, à sinalização e às corridas de táxi.
 * O trânsito é o único dono da posição e da malha do carro. */
import { transact } from './caderno.js';
import { JUNCTIONS, carLight } from './signals.js';
import { Fare, requestFare, STOP_RADIUS } from './taxi.js';
import { metric } from './rotas.js';
import { BEACHES, ZONES } from './config.js';
import { beachAt } from './utils.js';
import { carriesFare, twoWheels } from './frota.js';

const $ = (id) => document.getElementById(id);
const set = (el, value) => {
    if (el.textContent !== value) el.textContent = value;
};
const LIGHTS = JUNCTIONS.filter((j) => j.signal);
const TURNS = { right: 'Direita', left: 'Esquerda', uturn: 'Meia-volta' };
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
        this.cash = Number.isSafeInteger(app.settings.cash) ? Math.max(0, app.settings.cash) : 100;
        $('driveButton').addEventListener('click', () => this.start());
        $('exitCar').addEventListener('click', () => this.exit());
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

    /** Hatch, sedã e SUV levam passageiro: o táxi pelo ponto, qualquer outro pelo aplicativo. */
    fareable(car = this.car) { return !!car && !car.police && carriesFare(car.kind); }
    service(car = this.car) { return this.traffic.isTaxi(car) ? 'Táxi' : 'Uber'; }

    start(destination) {
        const a = this.app;
        if (a.patrol.locked) return;
        if (destination) a.follow(destination);
        else {
            if (a.state === 'menu') a.start({ skipIntro: true });
            a.applyMode('tourist');
            a.pinned = a.target = null;
        }
        a.boarding.reset();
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
        this.app.actionKit.reset(this.app.actionKit.rounds);
        $('taxiButton').hidden = !this.fareable(car);
        set($('taxiLabel'), this.service(car));
        input.clear();
        aim.clear();
        player.riding = false;
        player.reset(car.x, car.z, car.yaw);
        player.drive(car, 0);
        rig.pitch = 0.2;
        rig.zoom = 1;
        rig.glide(player);
        this.stopping = 0;
        this.app.syncBikeUi();
        ui.els.hud.classList.add('driving');
        ui.setAction('');
        ui.setHint(touch() ? 'Setas viram · pedais aceleram e freiam · dá para ir a qualquer lugar' :
            'W acelera · S freia e dá ré · A/D viram · Espaço puxa o freio de mão · E sai');
        this.refresh();
    }

    /**
     * O carro fica onde parou, em qualquer lugar. Devagar, freia e desce; a mais de 20 km/h,
     * salta com o carro andando. `force` (guia, missão, menu) encerra sem animação.
     */
    exit(force = false) {
        const { player, ui, boarding } = this.app;
        if (force) boarding.reset();
        if (!this.car) return;
        if (!force) {
            const speed = Math.abs(this.car.v);
            if (speed > 0.9 && (speed < 5.6 || !boarding.bail())) {
                this.stopping = 3;
                return;
            }
            if (this.car && !boarding.exit()) {
                ui.toast('Sem espaço para abrir a porta', 1800);
                return;
            }
        }
        this.left(force);
    }

    /** Fora do carro: solta comandos, encerra a corrida e devolve a tela de quem anda. */
    left(force = false) {
        const { player, ui, rig, input, aim } = this.app;
        const point = player.spawn;
        this.stopping = 0;
        this.cancelFare();
        if (force || !this.app.missions.allowDriving) this.app.missions.stop();
        if (force) this.traffic.leaveCar();
        input.clear();
        aim.clear();
        if (force) player.reset(point.x, point.z, point.yaw);
        this.app.syncBikeUi();
        ui.els.hud.classList.remove('driving');
        ui.setHint('');
        this.app.actionT = 0;
        if (!force) rig.glide(player);
    }

    honk() {
        if (!this.car || this.app.time - this.lastHonk < 0.36) return;
        this.lastHonk = this.app.time;
        this.app.audio.honk(0);
        this.app.world.parts.life.honk(this.car.x, this.car.z);
        this.traffic.honk();
        if (Math.random() < 0.4) this.app.talk.comment('buzina', this.car.x, this.car.z);
    }

    restoreFare({ pickup, drop, passenger, bonus }) {
        this.fare = new Fare(pickup, drop);
        this.fare.bonus = bonus ? 4 : 0;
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
        if (this.car) this.car.passenger = false;
        $('taxiButton').setAttribute('aria-pressed', 'false');
        if (this.car) set($('taxiLabel'), this.service());
    }

    taxi() {
        if (!this.fareable() || this.app.missions.id) return;
        const { player, ui } = this.app;
        if (this.fare) {
            this.cancelFare();
            ui.toast('Corrida cancelada', 1400);
        } else {
            this.fare = requestFare(this.car, this.rides, player.space);
            if (!this.fare) {
                ui.toast('Sem chamadas à frente. Dê meia-volta para buscar passageiros.');
                return;
            }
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
        const road = this.car.onRoad;
        if (this.stopping > 0) {
            this.stopping -= dt;
            if (input.forward > 0.5) this.stopping = 0;
            else if (Math.abs(this.car.v) < 0.9) return this.exit();
            else input = { ...input, forward: 0, jump: true };
        }
        const { vx, vz } = this.car;
        const car = this.traffic.drive(dt, input);
        player.drive(car, dt);
        if (car.impact > 1.5) audio.bump(car.impact);
        if (car.impact > 4 && (car.hitX !== undefined || car.rearImpact > 4 || car.victimImpact))
            this.app.world.parts.life?.impact?.(car.hitX ?? car.x, car.hitZ ?? car.z, car.impact);
        const { truce } = this.app.missions;
        if (truce) car.faultImpact = 0;
        if (car.impact > 9 && !truce) this.app.brawl.hurt((car.impact - 9) * 3.2, 0, 0);
        // Batida forte de moto joga o piloto por cima do guidão.
        if (twoWheels(car) && car.impact > 5.5 && this.app.boarding.bail(vx, vz)) return this.left();
        // Mesma leitura para o taxímetro e a câmera de trânsito, sem contar o retorno.
        const red = !truce && road && car.onRoad && !car.street && LIGHTS.some((j) => (j.x - before) * car.dir > 0 && (car.x - j.x) * car.dir >= 0 && carLight(j, time) === 2);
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
                transact(this.app, this.service() + ' · ' + this.fare.drop.name, value);
                this.app.missions.list.find(m => m.id === 'taxi').done = true;
                ui.toast(`+ R$ ${value}${this.fare.bonus ? ' com bônus' : ''} · Total R$ ${this.cash}`, 3800);
                audio.chime(true);
                this.cancelFare();
            } else if (event) {
                ui.toast((event === 'red' ? 'Sinal vermelho' : 'Batida') + ' · perdeu o bônus de R$ 4', 2200);
            }
            if (event) {
                this.clock = 0;
                this.app.talk.ride(car, this.service(car), event, this.rides);
            }
        }
        this.clock -= dt;
        if (this.clock <= 0) this.refresh();
    }

    /** O radar conhece o comprimento do arco até a curva. A primeira leitura
     * do painel usa a distância à boca até a rota correspondente ficar pronta. */
    syncTurn(turn) {
        if (!this.steered || !TURNS[turn?.kind] || turn.at > 160 || this.lastTurn === turn) return;
        this.lastTurn = turn;
        set($('driveTask'), TURNS[turn.kind] + ' · ' + (turn.at < 6 ? 'Agora' : metric(turn.at)));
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
        const beach = beachAt(car.x, BEACHES).name;
        set($('drivePlace'), beach);
        let title = car.dir === 1 ? 'Ponta da Praia' : 'José Menino';
        let detail = 'Sentido';
        if (fare) {
            const d = (fare.target.x - car.x) * car.dir;
            const step = car.passenger ? 'Desembarque' : 'Embarque';
            const instruction = car.dir !== fare.target.dir ? 'Dê meia-volta'
                : Math.abs(d) <= STOP_RADIUS ? (fare.wait ? 'Aguarde…' : 'Pare aqui')
                : d < 0 ? `Dê ré por ${Math.round(-d)} m` : `${Math.round(d)} m`;
            detail = `${step} · ${instruction}`;
            title = fare.drop.name;
        } else if (this.app.missions.id === 'expresso') {
            const m = this.app.missions;
            const zone = m.ferryZone(car);
            title = m.target.name;
            detail = zone === 'ahead' ? 'Parada · ' + Math.round(m.target.x - car.x) + ' m' : m.ferryInstruction(car, zone);
        } else if (this.app.missions.id === 'placa' && !this.app.missions.target) {
            detail = 'Placa fria';
            title = this.app.patrol.active ? 'Despiste a patrulha' : 'Saia da Concha';
        } else if (goal) {
            const d = this.app.radar?.path?.length || Math.hypot(goal.x - car.x, goal.z - car.z);
            title = goal.short || goal.name;
            detail = d < 28 ? 'Pare e desça' : `Destino · ${metric(d)}`;
        } else if (car.street) {
            title = car.street.name;
            detail = 'Rua';
        } else if (car.surface && !car.onRoad) {
            title = car.cz > ZONES.wall ? 'Areia da praia' : car.cz > ZONES.bike[0] && car.cz < ZONES.bike[1] ? 'Ciclovia' : car.cz > ZONES.garden[0] ? 'Jardim da orla' : 'Fora da pista';
            detail = 'Terreno livre';
        }
        set($('driveGoal'), title);
        this.lastTurn = null;
        this.steered = !!goal && !fare;
        this.syncTurn(this.app.radar?.path?.turn);
        if (!this.lastTurn) set($('driveTask'), detail);
        set($('meterCash'), fare ? `R$ ${fare.fare}${fare.bonus ? ' + 4' : ''}` : `R$ ${this.cash}`);
        if (car.street || !car.onRoad) { $('driveLight').hidden = true; return; }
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
