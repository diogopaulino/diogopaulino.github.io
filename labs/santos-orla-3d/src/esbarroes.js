/**
 * Contatos do jogador fora do carro.
 *   Bike em gente: acima de 2,2 m/s derruba; acima de 6 m/s o ciclista também cai.
 *   Bike em parede, carro ou poste: acima de 6,5 m/s joga por cima do guidão.
 *   Correndo a mais de 5 m/s: tromba e empurra.
 *   Carro em movimento (a partir de 3 m/s) derruba o jogador e o arrasta com parte do embalo.
 * Crianças e personagens de missão não caem: a bike é que freia.
 */
import { approachSpeed, velocity } from './livre.js';
import { covers } from './space.js';

const v = {};

export class Esbarroes {
    constructor(app) {
        this.app = app;
        this.wait = 0;
        this.last = 0;
    }

    people(speed) {
        const { player, world, patrol } = this.app;
        const { life } = world.parts;
        const s = Math.sin(player.riding ? player.yaw : Math.atan2(player.vx, player.vz));
        const c = Math.cos(player.riding ? player.yaw : Math.atan2(player.vx, player.vz));
        const reach = player.riding ? 1.15 : 0.8;
        let hit = null, type = null;
        const check = (o, kind) => {
            if (hit || o.water) return;
            const p = o.h.object.position;
            const dx = p.x - player.x, dz = p.z - player.z;
            const u = dx * s + dz * c, w = dx * c - dz * s;
            if (u < 0 || u > reach || Math.abs(w) > (kind === 'bike' ? 0.75 : 0.5) || Math.abs(p.y - player.y) > 0.9) return;
            hit = o;
            type = kind;
        };
        life.forEachTarget(check);
        for (const o of patrol.state.officers) if (o.ready && !o.fall) check(o, 'officer');
        if (!hit) return false;
        if (type !== 'officer' && life.spared(hit)) {
            player.bv = Math.min(player.bv, 0.5);
            return true;
        }
        const w = (hit.h.object.position.x - player.x) * c - (hit.h.object.position.z - player.z) * s;
        const dx = s + 0.5 * w * c, dz = c - 0.5 * w * s;
        const force = player.riding ? speed * 1.3 : 3;
        const down = type === 'officer' ? patrol.hitOfficer(hit, dx, dz, force) : life.hit(hit, type, dx, dz, force);
        if (!down) return false;
        this.wait = 0.5;
        this.app.audio.bump(player.riding ? speed : 3.5);
        if (type === 'person') this.app.talk?.react('esbarrao', hit);
        if (player.riding) {
            patrol.state.report(player, type === 'officer' ? 'Agente atingido' : type === 'bike' ? 'Colisão com bicicleta' : player.skate.on ? 'Pedestre atingido de skate' : 'Atropelamento de bike',
                type === 'officer' ? 2 : 1, 'Pedestre');
            player.bv *= 0.45;
            player.steer += (Math.random() < 0.5 ? -1 : 1) * 0.35;
            if (speed > 6) this.crash(0.5);
        } else {
            player.vx *= 0.35;
            player.vz *= 0.35;
            if (type === 'officer') patrol.state.report(player, 'Agente empurrado', 1, 'Patrulha');
        }
        return true;
    }

    crash(k = 0.3) {
        const { player } = this.app;
        player.tumble(player.vx * k + Math.sin(player.yaw) * this.last * k, player.vz * k + Math.cos(player.yaw) * this.last * k);
        this.app.syncBikeUi();
    }

    traffic() {
        const { player, driver, audio } = this.app;
        const { traffic } = driver;
        if (player.alt > player.ground + 0.7 || player.relief) return;
        for (const b of traffic.footprints) {
            const o = b.car;
            if (!o || o.off || !covers(b, player.x, player.z, 0.3)) continue;
            velocity(o, v);
            const dx = player.x - o.x, dz = player.z - o.z;
            const vx = v.x + v.w * dz, vz = v.z - v.w * dx;
            const speed = approachSpeed(o, dx * b.s + dz * b.c, dx * b.c - dz * b.s, .3, vx, vz, b.s, b.c);
            if (speed < 3) continue;
            const length = Math.hypot(vx, vz);
            player.tumble(vx / length * speed * 0.75, vz / length * speed * 0.75);
            this.app.brawl.hurt((speed - 3) * 6, vx / length, vz / length);
            audio.bump(speed);
            this.app.syncBikeUi();
            return;
        }
    }

    /** Antes do passo do jogador. */
    before(dt) {
        const { player } = this.app;
        this.wait -= dt;
        if (dt <= 0 || player.vehicle || player.sea?.on || player.down || player.seat || player.climb) return;
        this.traffic();
        if (player.down) return;
        const speed = player.riding ? player.bv : Math.hypot(player.vx, player.vz);
        this.last = speed;
        if (this.wait <= 0 && !player.air && speed > (player.riding ? 2.2 : 5)) this.people(speed);
    }

    /** Depois do passo: a bike parou de repente? */
    after() {
        const { player, audio } = this.app;
        if (!player.riding || player.skate.on || player.sea?.on || this.last < 6.5 || player.bv > this.last * 0.3 || this.wait > 0) return;
        this.wait = 0.5;
        audio.bump(this.last);
        this.app.brawl.hurt((this.last - 5) * 4, 0, 0);
        this.crash(0.32);
    }
}
