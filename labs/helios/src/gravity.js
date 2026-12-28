/**
 * Gravidade de N corpos em 3D. Sem DOM nem Three, então roda no Node.
 *
 * Unidades: UA, dia e massa solar. Nelas G = k², com k = 0,01720209895
 * (constante de Gauss).
 *
 *   Aceleração   aᵢ = Σⱼ G·mⱼ·(rⱼ − rᵢ) / (|rⱼ − rᵢ|² + ε²)^{3/2}
 *   Integrador   leapfrog KDK (simplético): v½ = v + a·h/2, r' = r + v½·h,
 *                v' = v½ + a'·h/2
 *   Passo        h = η·min √(r³ / G(mᵢ+mⱼ)) entre todos os pares, no máximo 1
 *                dia. Encurta sozinho em encontros próximos.
 *   Fusão        m = m₁+m₂, com momento linear conservado
 *   Energia      E = Σ ½mv² − Σ G·mᵢ·mⱼ / √(r² + ε²)
 *
 * As partículas (cinturões e destroços) sentem os corpos, mas não os puxam.
 */
export const G = 0.01720209895 ** 2;
export const KMS_PER_AU_DAY = 1731.45683681;
export const SUN_KG = 1.98841e30;
const EPS2 = 1e-8;
const ETA = 0.035;
const MAX_STEP = 1;
const MIN_STEP = 1e-3;
const DUST_STEP = 6;

/** Aceleração em (x, y, z) causada pelos corpos, exceto o de índice `skip`. */
function pull(bodies, x, y, z, skip, out) {
    let ax = 0, ay = 0, az = 0;
    for (let j = 0; j < bodies.length; j++) {
        if (j === skip) continue;
        const b = bodies[j];
        const dx = b.x - x, dy = b.y - y, dz = b.z - z;
        const r2 = dx * dx + dy * dy + dz * dz + EPS2;
        const f = G * b.m / (r2 * Math.sqrt(r2));
        ax += dx * f;
        ay += dy * f;
        az += dz * f;
    }
    out.ax = ax;
    out.ay = ay;
    out.az = az;
}

export class Gravity {
    constructor() {
        this.bodies = [];
        this.dust = null;
        this.dustDebt = 0;
        this.step = MAX_STEP;
        this.fresh = false;
        this.onMerge = null;
    }

    /** body: { x, y, z, vx, vy, vz, m, reach } (reach = raio de colisão em UA). */
    add(body) {
        this.bodies.push(Object.assign(body, { ax: 0, ay: 0, az: 0 }));
        this.fresh = false;
        return body;
    }

    remove(body) {
        const i = this.bodies.indexOf(body);
        if (i >= 0) this.bodies.splice(i, 1);
        this.fresh = false;
    }

    /** Zera o momento total: o centro de massa fica parado e o sistema não deriva. */
    settle() {
        const mass = this.bodies.reduce((sum, b) => sum + b.m, 0);
        ['vx', 'vy', 'vz'].forEach((k, axis) => {
            const drift = this.bodies.reduce((sum, b) => sum + b.m * b[k], 0) / mass;
            for (const b of this.bodies) b[k] -= drift;
            if (this.dust) for (let i = axis; i < this.dust.n * 3; i += 3) this.dust.v[i] -= drift;
        });
    }

    /** Acelerações por pares (3ª lei) e passo recomendado. */
    forces() {
        const list = this.bodies;
        for (const b of list) b.ax = b.ay = b.az = 0;
        let shortest = Infinity;
        for (let i = 0; i < list.length; i++) {
            const a = list[i];
            for (let j = i + 1; j < list.length; j++) {
                const b = list[j];
                const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
                const r2 = dx * dx + dy * dy + dz * dz + EPS2;
                const r3 = r2 * Math.sqrt(r2);
                const f = G / r3;
                a.ax += dx * f * b.m;
                a.ay += dy * f * b.m;
                a.az += dz * f * b.m;
                b.ax -= dx * f * a.m;
                b.ay -= dy * f * a.m;
                b.az -= dz * f * a.m;
                const pace = r3 / (G * (a.m + b.m));
                if (pace < shortest) shortest = pace;
            }
        }
        this.step = Math.min(MAX_STEP, Math.max(MIN_STEP, ETA * Math.sqrt(shortest)));
        this.fresh = true;
    }

    kick(h) {
        for (const b of this.bodies) {
            b.vx += b.ax * h;
            b.vy += b.ay * h;
            b.vz += b.az * h;
        }
    }

    /** Avança `days`. Para em `budget` passos e devolve os dias simulados. */
    advance(days, budget = 1500) {
        let done = 0;
        if (!this.fresh) this.forces();
        while (done < days && budget-- > 0) {
            const h = Math.min(this.step, days - done);
            this.kick(h / 2);
            for (const b of this.bodies) {
                b.x += b.vx * h;
                b.y += b.vy * h;
                b.z += b.vz * h;
            }
            this.collide();
            this.forces();
            this.kick(h / 2);
            done += h;
        }
        if (this.dust) this.advanceDust(done);
        return done;
    }

    collide() {
        const list = this.bodies;
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const a = list[i], b = list[j];
                const reach = (a.reach || 0) + (b.reach || 0);
                if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 > reach * reach) continue;
                const [big, small] = a.m >= b.m ? [a, b] : [b, a];
                const m = big.m + small.m;
                for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) big[k] = (big[k] * big.m + small[k] * small.m) / m;
                big.m = m;
                list.splice(list.indexOf(small), 1);
                this.onMerge?.(big, small);
                i = -1;
                break;
            }
        }
    }

    /** dust: { n, p: Float32Array(3n), v: Float32Array(3n) }, em UA e UA/dia. */
    advanceDust(days) {
        this.dustDebt += days;
        const { p, v, n } = this.dust;
        const pulls = this.bodies.filter((b) => b.m > 1e-7);
        const a = { ax: 0, ay: 0, az: 0 };
        const steps = Math.min(12, Math.ceil(this.dustDebt / DUST_STEP));
        const h = Math.min(DUST_STEP * 2, this.dustDebt / steps);
        this.dustDebt = 0;
        for (let s = 0; s < steps; s++) {
            for (let i = 0; i < n * 3; i += 3) {
                pull(pulls, p[i], p[i + 1], p[i + 2], -1, a);
                v[i] += a.ax * h;
                v[i + 1] += a.ay * h;
                v[i + 2] += a.az * h;
                p[i] += v[i] * h;
                p[i + 1] += v[i + 1] * h;
                p[i + 2] += v[i + 2] * h;
            }
        }
    }

    energy() {
        const list = this.bodies;
        let e = 0;
        for (let i = 0; i < list.length; i++) {
            const a = list[i];
            e += 0.5 * a.m * (a.vx ** 2 + a.vy ** 2 + a.vz ** 2);
            for (let j = i + 1; j < list.length; j++) {
                const b = list[j];
                e -= G * a.m * b.m / Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 + EPS2);
            }
        }
        return e;
    }

    /** Corpo que mais puxa um ponto: a referência para "órbita circular". */
    anchor(x, y, z) {
        let best = null, force = 0;
        for (const b of this.bodies) {
            const f = b.m / ((b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2 + EPS2);
            if (f > force) [best, force] = [b, f];
        }
        return best;
    }

    /**
     * Trajetória prevista de um corpo novo. Os corpos pesados também se movem.
     * Escreve até `n` pontos em `path` e diz como a história termina:
     * { points, end: 'fall' | 'escape' | 'orbit', into, days }.
     */
    predict(body, n, path) {
        const heavy = this.bodies.filter((b) => b.m > 1e-7);
        const sim = new Gravity();
        for (const b of heavy) sim.add({ ...b, source: b });
        const probe = sim.add({ ...body });
        const host = this.anchor(body.x, body.y, body.z);
        let into = null, span = 4000, bound = false, days = 0, points = 0;
        sim.onMerge = (big, small) => {
            if (big === probe) into = small.source;
            else if (small === probe) into = big.source;
        };
        if (host) {
            const r = Math.hypot(body.x - host.x, body.y - host.y, body.z - host.z);
            const v2 = (body.vx - host.vx) ** 2 + (body.vy - host.vy) ** 2 + (body.vz - host.vz) ** 2;
            const mu = G * (host.m + body.m);
            const a = 1 / (2 / r - v2 / mu);
            bound = a > 0 && a < 200;
            span = bound ? Math.min(60000, 1.02 * 2 * Math.PI * Math.sqrt(a ** 3 / mu)) : 9 * r / Math.sqrt(v2 + 2 * mu / r);
        }
        for (; points < n; points++) {
            path[points * 3] = probe.x;
            path[points * 3 + 1] = probe.y;
            path[points * 3 + 2] = probe.z;
            if (into) { points++; break; }
            days += sim.advance(span / n, 60);
        }
        return { points, into, days, end: into ? 'fall' : bound ? 'orbit' : 'escape' };
    }
}
