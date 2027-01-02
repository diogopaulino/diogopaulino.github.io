/**
 * Entrar, tomar e sair de um carro, com o corpo do jogador em cena.
 *
 * Tempo em segundos a partir da chegada à porta (a caminhada até lá usa a colisão normal):
 *   carro parado     porta abre 0,42 · senta até 1,15 · porta fecha até 1,5
 *   com alarme       cotovelada no vidro 0,5 antes de abrir
 *   com motorista    porta abre 0,4 · puxa o motorista até 1,15 · senta até 1,9 · fecha até 2,25
 *   saída            porta abre 0,3 · fica de pé até 0,95 · fecha até 1,3 (já livre)
 * O carro só passa ao jogador quando ele chega à porta. Se o caminho estiver fechado, desiste.
 * A porta é a esquerda; se ela não abre (parede, outro carro), entra pela direita e passa por dentro.
 * Na moto a perna passa por cima do banco; se há piloto, ele é empurrado antes.
 * Saltar com o carro andando a mais de 5 m/s joga o corpo no chão e o carro segue solto.
 */
import { besideCar } from './livre.js';
import { twoWheels } from './frota.js';
import { doorGlass, sidePane } from './tiros.js';
import { covers } from './space.js';
import { groundY, unwarpZ } from './config.js';
import { clipOf, play } from './motion.js';
import { poseHuman } from '../../shared/gfx/human.js';
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';

const DOOR = 0.3;            // m à frente do centro do carro
const SEAT = { u: 0.166, w: 0.355 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const span = (t, a, b) => smoothstep(a, b, t);

export class Embarque {
    constructor(app) {
        this.app = app;
        this.stage = null;
    }

    get active() { return !!this.stage; }

    get traffic() { return this.app.driver.traffic; }

    reset() {
        this.stage = null;
        this.traffic.door.car = null;
    }

    /** Empurra o ciclista e assume a bike dele, em 0,75 s. */
    bike(cyclist) {
        const { player, world, patrol, audio } = this.app;
        const { position, rotation } = cyclist.h.object;
        const from = { x: player.x, z: player.z };
        const to = { x: position.x, z: position.z, yaw: rotation.y };
        if (!world.parts.life.takeBike(cyclist)) return false;
        const { ev } = cyclist;
        if (ev) {
            const car = this.traffic.enterCar(this.traffic.adopt({ kind: ev, ...to, tint: cyclist.color }));
            if (!car) return false;
            this.straddle({ side: 1, driven: true }, car);
            const { shove } = this.stage;
            this.stage.shove = () => shove(cyclist);
            return true;
        }
        player.dropBike(false, to.x, to.z, to.yaw);
        const dx = to.x - from.x, dz = to.z - from.z;
        const d = Math.hypot(dx, dz) || 1;
        this.stage = { name: 'bike', t: 0, from, to, face: Math.atan2(dx, dz), shove: () => {
            // Cai para o lado oposto ao do empurrão e um pouco para trás da bike.
            world.parts.life.hit(cyclist, 'person', dx / d - 0.4 * Math.sin(to.yaw), dz / d - 0.4 * Math.cos(to.yaw), 4);
            patrol.theft('bike');
            audio.bump(4);
        } };
        return true;
    }

    /** Monta na bike que ficou parada. */
    mount() {
        const { player } = this.app;
        const to = player.parked;
        this.stage = { name: 'bike', t: 0.34, from: { x: player.x, z: player.z }, to, face: Math.atan2(to.x - player.x, to.z - player.z) };
        return true;
    }

    ride(dt) {
        const s = this.stage;
        const { player } = this.app;
        s.t += dt;
        const k = s.off ? 1 - span(s.t, 0, 0.5) : span(s.t, 0.3, 0.75);
        if (s.car) s.to = { x: s.car.x, z: s.car.z, yaw: s.car.yaw };
        player.x = lerp(s.from.x, s.to.x, k);
        player.z = lerp(s.from.z, s.to.z, k);
        player.cz = unwarpZ(player.x, player.z);
        player.vx = player.vz = player.speed = 0;
        player.sync(dt);
        player.mesh.rotation.y = wrap(s.face + wrap(s.to.yaw - s.face) * k - player.yaw);
        const push = s.off ? 0 : Math.sin(Math.PI * clamp(s.t / 0.5, 0, 1));
        const b = player.human.bones;
        for (const [arm, fore, w] of [[b.armL, b.foreL, 1], [b.armR, b.foreR, -1]]) {
            arm.rotation.x += (-1.45 - arm.rotation.x) * push;
            arm.rotation.z += (w * 0.1 - arm.rotation.z) * push;
            fore.rotation.x += (-1.1 + 0.95 * push - fore.rotation.x) * push;
        }
        b.spine.rotation.x += 0.3 * push;
        if (s.shove && s.t > 0.2) {
            s.shove();
            s.shove = null;
        }
        if (s.t > 0.38 || s.off) b.thighR.rotation.x -= 1.1 * Math.sin(Math.PI * k);
        if (s.t < 0.75) return;
        this.stage = null;
        if (s.off) {
            player.yaw = player.look;
            player.mesh.rotation.y = wrap(s.to.yaw - player.yaw);
            return;
        }
        if (s.car) {
            s.car.crewless = false;
            return this.app.driver.enter(s.car);
        }
        player.yaw = s.to.yaw;
        player.mesh.rotation.y = 0;
        const hint = player.toggleBike();
        this.app.ui.setHint(hint, 2400);
        this.app.syncBikeUi();
    }

    /** Ponto (u à frente, w à esquerda) do carro em coordenadas do mundo. */
    at(car, u, w) {
        const s = Math.sin(car.yaw), c = Math.cos(car.yaw);
        return { x: car.x + s * u + c * w, z: car.z + c * u - s * w };
    }

    /** O jogador pediu para entrar em `car`. `alarm` é o tipo de furto, para a patrulha. */
    enter(car, alarm) {
        const { player } = this.app;
        // A moto da patrulha em perseguição fora da faixa também tem alguém em cima.
        const driven = (!!car.movingTarget || twoWheels(car) && !!car.hunt && !car.deployed || !!(car.dead & 1)) && car.kind !== 3;
        const bus = car.kind === 3;
        const door = bus ? 4.95 : DOOR;
        const reach = car.wid / 2 + (twoWheels(car) ? 0.3 : 0.44);
        const free = (side) => {
            const p = this.at(car, door, side * reach);
            return !player.space?.solid(p.x, p.z, 0.26) &&
                !this.traffic.footprints.some((b) => b !== car.rect && covers(b, p.x, p.z, 0.2));
        };
        let side = bus ? -1 : 1;
        if (!bus && !free(side)) side = -1;
        if (!free(side)) return false;
        player.riding = false;
        this.stage = { name: 'approach', car, side, door, reach, driven, bus, alarm, t: 0, stuck: 0, left: Infinity };
        this.app.input.clear();
        return true;
    }

    /** Contorna o carro pela ponta mais próxima até ficar do lado da porta. */
    heading(s) {
        const { car, side } = s;
        const p = this.app.player;
        const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw);
        const dx = p.x - car.x, dz = p.z - car.z;
        const u = dx * sn + dz * cs, w = dx * cs - dz * sn;
        if (w * side > car.wid / 2 + 0.24) return this.at(car, s.door, side * s.reach);
        const end = (u >= 0 ? 1 : -1) * (car.len / 2 + 0.62);
        return Math.abs(u) < car.len / 2 + 0.42 ? this.at(car, end, w) : this.at(car, end, side * (car.wid / 2 + 0.62));
    }

    approach(dt) {
        const s = this.stage;
        const { player, ui } = this.app;
        if (s.car.movingTarget) this.traffic.hold(s.car);
        const goal = this.at(s.car, s.door, s.side * s.reach);
        const left = Math.hypot(goal.x - player.x, goal.z - player.z);
        s.t += dt;
        const aim = this.heading(s);
        const dx = aim.x - player.x, dz = aim.z - player.z;
        const d = Math.hypot(dx, dz) || 1;
        const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
        const pace = left < 0.7 ? 0.5 : 1;
        player.update(dt, {
            forward: pace * (dx * fx + dz * fz) / d, strafe: pace * (dz * fx - dx * fz) / d, turn: 0, lookY: 0, run: left > 2.4
        });
        s.stuck = player.speed < 0.3 ? s.stuck + dt : 0;
        if (left > 0.34 && s.stuck < 0.7 && s.t < 4.5) return;
        if (left > 1.3) {
            this.stage = null;
            ui.toast('A porta está bloqueada', 1500);
            return;
        }
        this.open();
    }

    /** Na porta: o carro passa ao jogador e a cena começa. */
    open() {
        const s = this.stage;
        const { player, patrol, world, audio } = this.app;
        const source = s.car;
        const officer = source.police && s.driven;
        s.body = !!(source.dead & 1);
        const car = this.traffic.enterCar(source);
        if (!car) {
            this.stage = null;
            return;
        }
        car.crewless = !s.driven;
        Object.assign(s, { name: 'enter', car, t: 0, from: { x: player.x, z: player.z, yaw: player.yaw + player.mesh.rotation.y }, seated: false, out: false });
        if (twoWheels(car)) return this.straddle(s, car, officer);
        s.smash = s.alarm === 'alarm' && doorGlass(car, s.side) ? 0.5 : 0;
        s.pull = s.driven ? 0.75 : 0;
        s.officer = officer ? source : null;
        player.look = wrap(player.look);
        this.traffic.door.car = s.bus ? null : car;
        this.traffic.door.side = s.side;
        this.traffic.door.open = 0;
        if (s.alarm && !s.driven) patrol.theft(s.alarm);
        if (s.alarm === 'alarm') audio.alarm?.();
        else world.parts.life.startle(player.x, player.z);
    }

    /** Moto: empurra quem está em cima, se houver, e passa a perna. */
    straddle(s, car, officer) {
        const { player, patrol, world, audio } = this.app;
        car.crewless = true;
        car.v = 0;
        const out = { x: -s.side * Math.cos(car.yaw), z: s.side * Math.sin(car.yaw) };
        this.stage = {
            name: 'bike', car, t: s.driven ? 0 : 0.3, from: { x: player.x, z: player.z }, to: car, face: Math.atan2(car.x - player.x, car.z - player.z),
            shove: s.driven ? (owner) => {
                const p = this.at(car, 0, -s.side * 0.55);
                if (owner) world.parts.life.hit(owner, 'person', (car.x - player.x) || out.x, (car.z - player.z) || out.z, 4);
                else if (officer) patrol.units.eject(car, p.x, p.z, out.x, out.z, 4);
                else world.parts.life.eject(car.plateId, p.x, p.z, car.yaw, out.x, out.z, 4);
                patrol.theft(owner ? 'bike' : officer ? 'police' : 'driver');
                audio.bump(4);
            } : null
        };
        if (s.alarm && !s.driven) patrol.theft(s.alarm);
        if (s.alarm === 'alarm') audio.alarm?.();
    }

    eject() {
        const s = this.stage;
        const { car } = s;
        const p = this.at(car, DOOR - 0.25, car.wid / 2 + 0.62);
        const out = { x: Math.cos(car.yaw), z: -Math.sin(car.yaw) };
        car.crewless = true;
        if (s.body) {
            // Sem vida: o corpo só escorrega para o asfalto.
            const to = s.officer ? this.app.patrol.units : this.app.world.parts.life;
            if (s.officer) to.eject(s.officer, p.x, p.z, out.x, out.z, 1, 'shot');
            else to.eject(car.plateId, p.x, p.z, car.yaw, out.x, out.z, 1, 'shot');
            this.app.audio.bump(3);
            return;
        }
        if (s.officer) this.app.patrol.units.eject(s.officer, p.x, p.z, out.x, out.z);
        else this.app.world.parts.life.eject(car.plateId, p.x, p.z, car.yaw, out.x - 0.5 * Math.sin(car.yaw), out.z - 0.5 * Math.cos(car.yaw));
        this.app.patrol.theft(s.alarm || 'driver');
        this.app.audio.bump(4);
    }

    /** Corpo entre o chão (k = 0) e o banco (k = 1). */
    body(from, k, reach, dt) {
        const s = this.stage;
        const { player } = this.app;
        const { car, side } = s;
        const seat = s.bus ? this.at(car, s.door, side * 0.5) : this.at(car, SEAT.u, side * SEAT.w);
        const x = lerp(from.x, seat.x, k), z = lerp(from.z, seat.z, k);
        const foot = groundY(from.x, unwarpZ(from.x, from.z));
        const high = car.y + (s.bus ? 0.36 : car.kind === 2 ? 0.14 : 0);
        player.x = x;
        player.z = z;
        player.cz = unwarpZ(x, z);
        player.alt = lerp(foot, high, k);
        player.vx = player.vz = player.speed = 0;
        // De frente para a porta, depois de costas para o banco, no rumo do carro.
        const inward = Math.atan2(-side * Math.cos(car.yaw), side * Math.sin(car.yaw));
        const face = from.yaw + wrap(inward - from.yaw) * span(s.t, 0, 0.28);
        const yaw = s.out ? from.yaw + wrap(car.yaw - from.yaw) * k : face + wrap(car.yaw - face) * span(k, 0.05, 0.8);
        player.root.visible = k < 0.985;
        player.root.position.set(x, player.alt, z);
        player.root.rotation.y = yaw;
        player.yaw = player.look;
        const { human, mesh } = player;
        mesh.rotation.set(0, 0, 0);
        s.clock = (s.clock || 0) + dt;
        const rest = clipOf('m', 'idle1'), sit = clipOf('m', 'sit1');
        if (rest && sit) {
            play(human, rest, s.clock / rest.dur);
            play(human, sit, s.clock / sit.dur, s.bus ? 0 : span(k, 0.1, 0.75));
        } else poseHuman(human, k > 0.5 ? 'sit' : 'idle', s.clock);
        const b = human.bones;
        // Abaixa a cabeça para passar sob o teto.
        const duck = Math.sin(Math.PI * clamp(k, 0, 1));
        b.spine.rotation.x += 0.5 * duck;
        b.head.rotation.x += 0.3 * duck;
        if (reach > 0) {
            b.armL.rotation.x += (-1.15 - b.armL.rotation.x) * reach;
            b.foreL.rotation.x += (-0.55 - b.foreL.rotation.x) * reach;
            b.spine.rotation.x += 0.16 * reach;
        }
        if (s.tug > 0) {
            // As duas mãos agarram e o tronco joga o peso para trás.
            for (const [arm, fore, w] of [[b.armL, b.foreL, 1], [b.armR, b.foreR, -1]]) {
                arm.rotation.x += (-1.3 + 0.5 * s.haul - arm.rotation.x) * s.tug;
                arm.rotation.z += (w * 0.12 - arm.rotation.z) * s.tug;
                fore.rotation.x += (-0.35 - 1.1 * s.haul - fore.rotation.x) * s.tug;
            }
            b.spine.rotation.x += (0.42 - 0.75 * s.haul) * s.tug;
            b.chest.rotation.y += 0.5 * s.haul * s.tug;
            b.thighR.rotation.x -= 0.35 * s.haul * s.tug;
            b.shinR.rotation.x += 0.3 * s.tug;
        }
        if (s.jab > 0) {
            b.chest.rotation.y -= 0.7 * s.jab;
            b.armR.rotation.x += (-1.5 - b.armR.rotation.x) * s.jab;
            b.foreR.rotation.x += (-2.1 - b.foreR.rotation.x) * s.jab;
        }
    }

    update(dt) {
        const s = this.stage;
        if (!s || dt <= 0) return;
        if (s.name === 'approach') return this.approach(dt);
        if (s.name === 'bike') return this.ride(dt);
        const door = this.traffic.door;
        s.t += dt;
        if (s.name === 'exit') return this.leave(dt);
        const t = s.t - s.smash;
        const a = 0.4 + s.pull, b = a + 0.75, c = b + 0.35;
        s.jab = s.smash ? Math.sin(Math.PI * clamp(s.t / s.smash, 0, 1)) : 0;
        if (s.smash && !s.broken && s.t > s.smash * 0.5) {
            s.broken = true;
            s.car.panes |= sidePane(s.side, s.door, s.car.kind);
            const p = this.at(s.car, s.door, s.side * s.car.wid / 2);
            const height = s.bus ? 2.05 : 1.12;
            this.app.effects.glass(p.x, s.car.y + height, p.z, 26, 0, 0, s.car);
            this.app.audio.glass?.('estoura', height);
        }
        if (s.driven) {
            s.tug = span(t, 0.36, 0.55) * (1 - span(t, a - 0.05, a + 0.2));
            s.haul = span(t, 0.6, 0.95);
            if (!s.ejected && t > 0.72) {
                s.ejected = true;
                this.eject();
            }
        }
        const k = span(t, a, b);
        if (k > 0.72 && !s.seated) {
            s.seated = true;
            s.car.crewless = false;
        }
        door.open = span(t, 0.08, 0.4) * (1 - span(t, b + 0.02, c - 0.04));
        if (!s.slam && t > c - 0.08) {
            s.slam = true;
            if (!s.bus) this.app.audio.door?.();
        }
        this.body(s.from, k, span(t, 0, 0.14) * (1 - span(t, 0.36, 0.5)) * (s.bus ? 0 : 1), dt);
        if (t < c) return;
        this.stage = null;
        door.car = null;
        this.app.driver.enter(s.car);
    }

    /** Desce onde o carro parou. Devolve falso se não há espaço em volta. */
    exit() {
        const { player } = this.app;
        const car = this.app.driver.car;
        const spot = this.traffic.exitCar();
        if (!spot) return false;
        const look = player.look;
        if (twoWheels(car)) {
            player.reset(spot.x, spot.z, look);
            this.stage = { name: 'bike', off: true, t: 0, from: { x: spot.x, z: spot.z }, car: spot.car, to: spot.car, face: car.yaw };
            return true;
        }
        player.reset(spot.x, spot.z, spot.yaw);
        player.look = player.yaw = look;
        this.stage = {
            name: 'exit', car: spot.car, side: spot.side || 1, door: car.kind === 3 ? 4.95 : DOOR, bus: car.kind === 3, t: 0, out: true,
            from: { x: spot.x, z: spot.z, yaw: car.yaw + (spot.side || 1) * Math.PI / 2 * 0.8 }
        };
        this.traffic.door.car = car.kind === 3 || !spot.side ? null : spot.car;
        this.traffic.door.side = spot.side || 1;
        this.traffic.door.open = 0;
        return true;
    }

    leave(dt) {
        const s = this.stage;
        const door = this.traffic.door;
        const k = 1 - span(s.t, 0.2, 0.92);
        door.open = span(s.t, 0, 0.3) * (1 - span(s.t, 0.92, 1.24));
        this.body(s.from, k, span(s.t, 0.8, 0.95), dt);
        const { forward, strafe } = this.app.input.poll(false, false);
        const move = Math.hypot(forward, strafe) > 0.3;
        if (s.t < (move ? 0.96 : 1.26)) return;
        if (!s.bus) this.app.audio.door?.();
        door.car = null;
        this.stage = null;
        const { player } = this.app;
        player.yaw = player.look;
        player.mesh.rotation.y = wrap(player.root.rotation.y - player.yaw);
        player.sync(0);
    }

    /** Salta com o carro em movimento; (kx, kz) é o embalo de quem foi arremessado da moto. */
    bail(kx, kz) {
        const { player } = this.app;
        const car = this.app.driver.car;
        const thrown = kx !== undefined;
        const vx = thrown ? kx : car.vx, vz = thrown ? kz : car.vz;
        const spot = this.traffic.exitCar(true);
        if (!spot) return false;
        const look = player.look;
        player.reset(spot.x, spot.z, look);
        const side = spot.side || 1;
        const aside = thrown ? 0.6 : 2.4;
        player.tumble(vx * 0.7 + Math.cos(car.yaw) * side * aside, vz * 0.7 - Math.sin(car.yaw) * side * aside);
        this.app.audio.bump(6);
        return true;
    }
}
