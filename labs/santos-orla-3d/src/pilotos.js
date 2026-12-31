/**
 * Pilotos: quem dirige os carros soltos que não são do visitante (rivais, viaturas, perseguidos e
 * motoristas que saíram do trilho depois de uma batida).
 *
 * Mira no ponto da rota que está 7 + 0,75·v m à frente (perseguição pura) e entrega o rumo a
 * `chase` (veiculo.js). A velocidade cai com a curva dos próximos 40 m: v = √(a·L / θ), a = 7 m/s².
 * Carro no caminho: se há um a menos de 7 + 0,9·v m, dentro de 1,9 m da linha, o alvo sai 3,1 m
 *   para o lado mais livre; sem lado livre, freia atrás dele. Parado à força, dá ré e contorna a 4,2 m.
 */
import { chase } from './veiculo.js';
import { route, offLimits } from './malha.js';

export class Pilot {
    /** `f`: solto de traffic.js; `speed` em m/s; `polite` freia em vez de desviar por cima do canteiro. */
    constructor(f, { speed = 14, polite = false } = {}) {
        Object.assign(this, { f, speed, polite, path: [], i: 0, done: true, left: 0, side: 0 });
    }

    /** Segue [[x, z], …]. */
    follow(path) {
        this.path = path;
        this.i = 1;
        this.done = path.length < 2;
    }

    to(x, z, free = false) {
        this.follow(route(this.f.v.x, this.f.v.z, x, z, free));
    }

    /** Alvo direto, sem rota. */
    aim(x, z) {
        this.follow([[this.f.v.x, this.f.v.z], [x, z]]);
    }

    /** `traffic`: para desviar; `limit` (m/s) corta a velocidade do momento. */
    update(dt, traffic, limit = Infinity) {
        const { f, path } = this;
        const { v, input } = f;
        if (this.done) {
            input.throttle = v.u > 0.6 ? -0.7 : 0;
            input.steer = 0;
            input.handbrake = v.speed < 0.6;
            return;
        }
        while (this.i < path.length - 1) {
            const [x, z] = path[this.i];
            const [px, pz] = path[this.i - 1];
            const past = (v.x - x) * (x - px) + (v.z - z) * (z - pz) > 0;
            if (!past && Math.hypot(x - v.x, z - v.z) > 5 + v.speed * 0.25) break;
            this.i++;
        }
        const last = path.at(-1);
        this.left = Math.hypot(path[this.i][0] - v.x, path[this.i][1] - v.z);
        for (let k = this.i + 1; k < path.length; k++) this.left += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
        if (this.left < 5) {
            this.done = true;
            return;
        }
        // ponto à frente sobre a rota
        let ahead = 7 + v.speed * 0.75;
        let [tx, tz] = path[this.i];
        let fx = v.x;
        let fz = v.z;
        let bend = 0;
        let heading = Math.atan2(tx - fx, tz - fz);
        for (let k = this.i, sum = 0; k < path.length && sum < 40; k++) {
            const [x, z] = path[k];
            const d = Math.hypot(x - fx, z - fz);
            const h = d > 0.5 ? Math.atan2(x - fx, z - fz) : heading;
            bend += Math.abs(Math.atan2(Math.sin(h - heading), Math.cos(h - heading)));
            heading = h;
            if (ahead > 0) {
                const s = Math.min(1, ahead / (d || 1));
                tx = fx + (x - fx) * s;
                tz = fz + (z - fz) * s;
                ahead -= d;
            }
            sum += d;
            fx = x;
            fz = z;
        }
        let want = Math.min(this.speed, limit, Math.sqrt((7 * 34) / Math.max(0.12, bend)));
        if (path.at(-1) === last && this.left < 40 && !this.through) want = Math.min(want, 3 + this.left * 0.45);

        const s = Math.sin(v.yaw);
        const c = Math.cos(v.yaw);
        const look = 7 + v.speed * 0.9;
        let block = null;
        let leftFree = !offLimits(v.x + s * look * 0.7 + c * 3.1, v.z + c * look * 0.7 - s * 3.1, 1);
        let rightFree = !offLimits(v.x + s * look * 0.7 - c * 3.1, v.z + c * look * 0.7 + s * 3.1, 1);
        const see = (o, speed) => {
            const dx = o.x - v.x;
            const dz = o.z - v.z;
            const along = dx * s + dz * c;
            const side = dx * c - dz * s;
            if (along < 1 || along > look + 5 || Math.abs(side) > 5.2) return;
            // ao passar rente, no máximo 8 m/s a mais que o vizinho, com folga pela distância
            if (Math.abs(side) < 3.4) want = Math.min(want, speed + 8 + along * 0.45);
            if (Math.abs(side) < 1.9) {
                if (!block || along < block.along) block = { along, side, speed };
            } else if (side > 0) leftFree = false;
            else rightFree = false;
        };
        for (const o of traffic.cars) if (!o.off) see(o, o.v);
        for (const o of traffic.free) if (o.on && o !== f && o !== this.prey) see(o, o.v.speed);
        // travou: dá ré e sai por um lado; travou de novo logo depois, tenta o outro
        this.free = Math.max(0, (this.free || 0) - dt);
        if (v.back > 0 && !this.backing) this.out = this.free > 0 ? -this.out : block && block.side > 0 ? -1 : 1;
        this.backing = v.back > 0;
        if (this.backing) this.free = 3.2;
        this.side += ((this.free ? this.out * 4.2 : block ? (leftFree && (block.side <= 0 || !rightFree) ? 3.1 : rightFree ? -3.1 : 0) : 0) - this.side) * Math.min(1, dt * 4);
        if (this.free) want = Math.min(want, 9);
        else if (block && !leftFree && !rightFree) want = Math.min(want, block.speed + Math.max(0, block.along - 7) * 0.5);
        else if (block && this.polite) want = Math.min(want, block.speed + Math.max(0, block.along - 8) * 0.6);
        chase(v, tx + c * this.side, tz - s * this.side, want, dt, input);
    }
}

/** Rubberband das corridas: quem está atrás ganha até 12 %, quem está na frente perde até 10 %. */
export const rubber = (gap) => 1 + Math.max(-0.1, Math.min(0.12, gap / 500));
