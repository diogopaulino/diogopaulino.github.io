/**
 * Alguém fugindo a pé pelo jardim e pelo calçadão. Quem corre é o contato das
 * missões (`player.pickup`), então a mira, o carro e a câmera já o conhecem.
 *
 * Fôlego: larga a 7,6 m/s e perde 0,11 m/s a cada segundo, até 5,2 m/s. O
 *   visitante corre a 6,35 m/s e dispara a 9,6 m/s: alcança disparando em uns
 *   10 s ou, no passo normal, quando o fôlego do outro acaba.
 * Desvio: a cada passo testa o rumo desejado e aberturas de até 140° na malha
 *   de ocupação e entre as pessoas e toma a primeira livre. Troca de faixa a cada 2 a 4 s.
 * Fim: `pego` a 1,35 m ou já derrubado e a 2,6 m, sempre a pé. `sumiu` a 85 m.
 */
import { CANALS, WALK_EAST, WALK_WEST, hasSand, unwarpZ, warpZ, worldGroundY } from './config.js';

const LANES = [31, 36, 42, 44];
const TURNS = [0, 0.45, 0.9, 1.6, -0.45, -0.9, -1.6, 2.45, -2.45];
const RUN = 260;

/** Sentido com pista livre: sem canal nem fim do calçadão nos próximos 260 m. */
export function openRun(x, prefer = 1) {
    return [prefer, -prefer].find(dir => {
        const end = x + dir * RUN;
        return end > WALK_WEST && end < WALK_EAST && hasSand(x) && hasSand(end) &&
            !CANALS.some(c => (c.x - x) * dir > -12 && (c.x - x) * dir < RUN);
    }) ?? 0;
}

export class Fuga {
    /** `ahead`: metros à frente do visitante no sentido `dir`. */
    constructor(app, info, dir, ahead = 13) {
        this.app = app;
        this.dir = dir;
        this.age = 0;
        this.lane = LANES[1];
        this.turn = 1.5;
        this.crowd = [];
        this.side = 1;
        this.dodge = 0;
        const { player } = app;
        const x = player.x + dir * ahead;
        const z = warpZ(x, Math.min(44, Math.max(30, unwarpZ(player.x, player.z))));
        const [px, pz] = player.space.nearest(x, z, 0.45, 8) || [x, z];
        this.actor = { ...info, x: px, z: pz, y: worldGroundY(px, pz), ry: dir * Math.PI / 2, speed: 7.6, waving: false, wanted: true };
        player.pickup = this.actor;
    }

    get active() { return this.app.player.pickup === this.actor; }

    free(x, z) {
        const cz = unwarpZ(x, z);
        return cz > 24 && cz < 45.2 && !this.app.player.space.solid(x, z, 0.32) &&
            !this.crowd.some(q => (q.x - x) ** 2 + (q.z - z) ** 2 < 0.36);
    }

    update(dt) {
        const { player: p, world } = this.app;
        const o = this.actor;
        if (!this.active) return 'sumiu';
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        if (o.body?.fall) this.down = true;
        if (this.down) o.speed = 0;
        const foot = !p.vehicle && !p.riding;
        if (foot && d < (this.down ? 2.6 : 1.35)) {
            if (!this.down) world.parts.life.hit(o.body, 'person', o.x - p.x, o.z - p.z, 6);
            o.speed = 0;
            o.wanted = false;
            return 'pego';
        }
        if (d > 85) return 'sumiu';
        if (this.down) return;
        this.age += dt;
        o.speed = Math.max(5.2, 7.6 - 0.11 * this.age);
        this.advance(dt);
    }

    /** Um passo desviando de gente e de obstáculos, na velocidade atual. */
    advance(dt) {
        const { world } = this.app;
        const o = this.actor;
        if ((this.turn -= dt) <= 0) {
            this.turn = 2 + 2 * Math.random();
            this.lane = LANES[Math.floor(Math.random() * LANES.length)];
        }
        // Quem está no caminho é contornado como um banco ou um poste.
        this.crowd.length = 0;
        world.parts.life.forEachTarget(q => {
            const pos = q.h.object.position;
            if (q !== o.body && Math.abs(pos.x - o.x) < 2.4 && Math.abs(pos.z - o.z) < 2.4) this.crowd.push(pos);
        });
        // Durante um desvio a faixa não puxa de volta contra o obstáculo.
        this.dodge -= dt;
        const pull = this.dodge > 0 ? 0 : Math.max(-0.7, Math.min(0.7, (this.lane - unwarpZ(o.x, o.z)) * 0.16));
        const want = Math.atan2(this.dir, pull);
        for (const k of TURNS) {
            const a = want + k * this.side;
            const s = Math.sin(a), c = Math.cos(a);
            // Amostras a menos de um corpo entre si, para não cortar a quina de um muro.
            if (![o.speed * dt, 0.35, 0.7, 1.1, 1.5].every(r => this.free(o.x + s * r, o.z + c * r))) continue;
            // Mantém o lado do desvio até a pista abrir, para contornar em vez de hesitar.
            if (k) this.dodge = 0.7;
            if (k < 0) this.side *= -1;
            o.ry += Math.atan2(Math.sin(a - o.ry), Math.cos(a - o.ry)) * (1 - Math.exp(-9 * dt));
            o.x += s * o.speed * dt;
            o.z += c * o.speed * dt;
            o.y = worldGroundY(o.x, o.z);
            return;
        }
        // Encurralado: recupera a faixa livre mais próxima na próxima passada.
        this.lane = LANES[Math.floor(Math.random() * LANES.length)];
        o.speed = 0;
    }
}
