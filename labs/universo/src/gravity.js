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
 */
export const G = 0.01720209895 ** 2;
export const KMS_PER_AU_DAY = 1731.45683681;
export const SUN_KG = 1.98841e30;
const EPS2 = 1e-8;
const ETA = 0.035;
const MAX_STEP = 1;
const MIN_STEP = 1e-3;

export class Gravity {
    constructor() {
        this.bodies = [];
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
        for (const k of ['vx', 'vy', 'vz']) {
            const drift = this.bodies.reduce((sum, b) => sum + b.m * b[k], 0) / mass;
            for (const b of this.bodies) b[k] -= drift;
        }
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
}
