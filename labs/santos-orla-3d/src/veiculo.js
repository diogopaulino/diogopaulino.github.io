/**
 * Dinâmica dos veículos dirigíveis (sem three.js: roda também nos testes em Node).
 *
 * Eixos como no visitante: rumo ψ, frente f = (sen ψ, cos ψ), esquerda l = (cos ψ, −sen ψ);
 * u = velocidade à frente, w = à esquerda, r = guinada (rad/s, + = esquerda).
 *
 * Modelo de bicicleta com deriva nos dois eixos, integrado a 120 Hz:
 *   αf = −atan(((w + a·r)·cos δ − u·sen δ)/|u|)        αr = −atan((w − b·r)/|u|)
 *   Fy = μ·N·sen(1,45·atan(9·α))        (Pacejka simplificada, pico perto de 7°)
 *   u' = Fx/m + w·r     w' = (Fyf·cos δ + Fyr)/m − u·r     r' = (a·Fyf·cos δ − b·Fyr)/I
 * Elipse de atrito na traseira: o que a tração ou o freio de mão usam sobra a menos de lado,
 *   Fyr·√(1 − (Fx/μN)²). Freio de mão: roda travada, aderência lateral de 42 %.
 * Abaixo de 3 m/s a deriva é mal condicionada: mistura com a cinemática r = u·tan δ / L.
 *
 * Motor: força = potência·η / v, limitada pela tração e pela 1ª marcha; o câmbio automático
 * só define o giro (som, painel) e um corte de 0,16 s na troca. Resistências: arrasto
 * ½ρ·CdA·v², rolamento por piso e freio-motor.
 * Volante: δmáx cai com a velocidade, δ = min(δ0, atan(0,95·μg·L/v²) + 0,07), o bastante para
 * derrapar de propósito e pouco para rodar sem querer.
 *
 * Colisão: a carroceria é uma caixa orientada. Contra o cenário, dez pontos da borda leem o
 * mapa de ocupação; a normal sai da vizinhança livre. O impulso no ponto de contato
 *   j = −(1 + e)·v_n / (1/m + (r×n)²/I)     com atrito de 0,35·j
 * tira velocidade e faz girar. Carro contra carro usa o mesmo impulso com o teorema dos eixos
 * separadores. O dano cresce com (v_n − 3 m/s) e tira até 45 % da potência.
 */
const G = 9.81;
const RHO = 1.2;
const STEP = 1 / 120;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Por carroceria (mesma ordem de CAR_KINDS): massa kg, potência W, CdA m², aderência, volante. */
export const SPECS = [
    { name: 'Hatch', L: 4.02, W: 1.75, H: 1.47, mass: 1060, power: 92e3, cda: 0.68, mu: 1.04, steer: 0.6, base: 2.54, gears: [3.7, 2.1, 1.4, 1.03, 0.82], top: 47 },
    { name: 'Sedã', L: 4.5, W: 1.78, H: 1.45, mass: 1240, power: 122e3, cda: 0.64, mu: 1.07, steer: 0.58, base: 2.74, gears: [3.6, 2.05, 1.38, 1.03, 0.8, 0.66], top: 54 },
    { name: 'SUV', L: 4.36, W: 1.84, H: 1.66, mass: 1480, power: 128e3, cda: 0.86, mu: 0.98, steer: 0.58, base: 2.78, gears: [3.9, 2.2, 1.5, 1.1, 0.85], top: 48 },
    { name: 'Ônibus', L: 12.1, W: 2.52, H: 3.08, mass: 11500, power: 230e3, cda: 5.2, mu: 0.82, steer: 0.72, base: 6.3, gears: [5.2, 3.0, 1.9, 1.3, 1], top: 25 }
];
/** Motor da viatura: mais fôlego que os carros de rua. */
export const PURSUIT = { power: 175e3, mu: 1.14, top: 58 };

/** Resistência ao rolamento e aderência por piso. */
export const SURFACES = {
    road: { crr: 0.013, grip: 1 }, paved: { crr: 0.02, grip: 0.94 }, grass: { crr: 0.07, grip: 0.62 },
    sand: { crr: 0.17, grip: 0.5 }, water: { crr: 0.42, grip: 0.4 }
};

export class Vehicle {
    constructor(kind = 0) {
        this.reset(kind, 0, 0, 0);
    }

    reset(kind, x, z, yaw) {
        this.kind = kind;
        this.spec = SPECS[kind];
        this.mass = this.spec.mass;
        this.inertia = (this.mass * (this.spec.L ** 2 + this.spec.W ** 2)) / 11;
        this.power = this.spec.power;
        this.mu = this.spec.mu;
        this.top = this.spec.top;
        this.x = x;
        this.z = z;
        this.yaw = yaw;
        this.y = null;
        this.pitch = this.roll = 0;
        this.vy = 0;
        this.u = this.w = this.r = 0;
        this.steer = 0;
        this.gear = 1;
        this.rpm = 0;
        this.shift = 0;
        this.dist = 0;       // m rolados (giro das rodas)
        this.slip = 0;       // 0 … 1 derrapagem (som, marca, fumaça)
        this.load = 0;       // carga do motor (som)
        this.brake = 0;
        this.damage = 0;     // 0 inteiro … 1 parado
        this.dentF = this.dentR = 0;
        this.nose = this.bank = 0;
        this.surface = 'road';
        this.reversing = false;
        this.asleep = false;
        return this;
    }

    get speed() { return Math.hypot(this.u, this.w); }
    get vx() { return Math.sin(this.yaw) * this.u + Math.cos(this.yaw) * this.w; }
    get vz() { return Math.cos(this.yaw) * this.u - Math.sin(this.yaw) * this.w; }

    setVelocity(vx, vz) {
        const s = Math.sin(this.yaw);
        const c = Math.cos(this.yaw);
        this.u = vx * s + vz * c;
        this.w = vx * c - vz * s;
    }

    /**
     * @param {{throttle:number, steer:number, handbrake:boolean}} input throttle −1 … 1 (− freia e dá ré), steer + = esquerda
     * @param {{surface:(x:number,z:number)=>string, ground:(x:number,z:number)=>number, solid:(x:number,z:number,r:number)=>boolean}} world
     * @returns {number} maior batida do passo (m/s na normal)
     */
    update(dt, input, world) {
        const idle = !input.throttle && !input.handbrake && Math.abs(this.u) < 0.04 && Math.abs(this.w) < 0.04 && Math.abs(this.r) < 0.02;
        this.asleep = idle && this.y !== null;
        let bump = 0;
        this.contact = null;
        if (this.asleep) {
            this.u = this.w = this.r = this.slip = 0;
            this.rpm += ((this.off ? 0 : 850) - this.rpm) * Math.min(1, dt * 4);
        } else {
            this.surface = world.surface(this.x, this.z);
            const n = Math.max(1, Math.min(8, Math.ceil(dt / STEP)));
            for (let i = 0; i < n; i++) {
                this.integrate(dt / n, input);
                bump = Math.max(bump, this.collide(world));
            }
        }
        this.settle(dt, world);
        return bump;
    }

    integrate(dt, input) {
        const { spec } = this;
        const S = SURFACES[this.surface];
        const mu = this.mu * S.grip;
        const L = spec.base;
        const a = L * 0.5;
        const b = L * 0.5;
        const N = (this.mass * G) / 2;
        const u = this.u;
        const au = Math.abs(u);

        // volante: rápido para voltar ao centro, mais lento para esterçar em alta
        const lock = Math.min(spec.steer, Math.atan((0.95 * this.mu * G * L) / Math.max(1, u * u)) + 0.07);
        const want = clamp(input.steer, -1, 1) * lock;
        const rate = (Math.abs(want) < Math.abs(this.steer) ? 5.5 : 3.4) * (1 - 0.35 * Math.min(1, au / 40));
        this.steer += clamp(want - this.steer, -rate * dt, rate * dt);

        // pedais: para trás primeiro freia, depois engata a ré
        let drive = 0;
        let brake = 0;
        const t = clamp(input.throttle, -1, 1);
        this.reversing = u < -0.3 || (t < 0 && u < 0.6);
        if (t > 0) {
            if (u < -0.5) brake = t;
            else drive = t;
        } else if (t < 0) {
            if (u > 0.6) brake = -t;
            else drive = t;
        }
        this.brake = Math.max(brake, input.handbrake ? 0.4 : 0);
        const engine = this.off ? 0 : 1 - 0.45 * this.damage;
        this.shift = Math.max(0, this.shift - dt);
        let F = 0;
        if (drive > 0 && !input.handbrake) {
            const fade = clamp((this.top - au) / 5, 0, 1);
            F = drive * engine * fade * Math.min((this.power * 0.86) / Math.max(4, au), this.mass * G * mu * 0.62) * (this.shift > 0 ? 0.25 : 1);
        } else if (drive < 0) {
            F = drive * engine * clamp((8.5 + u) / 2, 0, 1) * this.mass * 3.2;
        }
        this.load = Math.abs(drive) * engine;
        const resist = 0.5 * RHO * spec.cda * au * au + S.crr * this.mass * G + (drive ? 0 : this.mass * 0.28);
        const stop = brake * this.mass * G * mu * 0.95 + (input.handbrake ? this.mass * G * mu * 0.36 : 0);
        const Fx = F - Math.sign(u) * (resist + stop);

        // deriva dos pneus
        const floor = Math.max(au, 1.2);
        const curveOf = (slip) => Math.sin(1.45 * Math.atan(9 * slip));
        const cos = Math.cos(this.steer);
        const sin = Math.sin(this.steer);
        const af = -Math.atan2((this.w + a * this.r) * cos - u * sin, floor);
        const ar = -Math.atan2(this.w - b * this.r, floor);
        const used = clamp((F * 0.5) / (mu * N), -1, 1);
        const rear = (input.handbrake ? 0.42 : 1) * Math.sqrt(Math.max(0.12, 1 - used * used));
        const Fyf = mu * N * curveOf(af);
        const Fyr = mu * N * curveOf(ar) * rear;

        const slow = 1 - clamp((au - 1) / 2.4, 0, 1);
        const before = this.u;
        this.u += ((Fx - Fyf * sin) / this.mass + this.w * this.r) * dt;
        // resistência e freio não invertem o sentido
        if (before * this.u < 0 && Math.sign(drive) !== Math.sign(this.u)) this.u = 0;
        this.w += ((Fyf * cos + Fyr) / this.mass - this.u * this.r) * dt;
        this.r += ((a * Fyf * cos - b * Fyr) / this.inertia) * dt;
        const kin = (this.u * Math.tan(this.steer)) / L;
        const k = slow * (1 - Math.exp(-14 * dt));
        this.r += (kin - this.r) * k;
        this.w += (kin * b * 0.5 - this.w) * k;
        this.r *= 1 - 0.25 * dt;

        this.yaw += this.r * dt;
        this.x += this.vx * dt;
        this.z += this.vz * dt;
        this.dist += (input.handbrake ? 0 : this.u) * dt;

        const slide = Math.max(Math.abs(Math.atan2(this.w - b * this.r, floor)) - 0.1, (Math.abs(af) - 0.16) * 0.6);
        const lockup = input.handbrake || brake > 0.9 ? 0.55 * clamp(au / 8, 0, 1) : 0;
        const spin = drive > 0.9 && au < 5 && this.surface === 'road' ? 0.35 : 0;
        this.slip += (clamp(Math.max(slide * 4 * clamp(au / 5, 0, 1), lockup, spin), 0, 1) - this.slip) * Math.min(1, dt * 12);

        // câmbio: o giro só alimenta som e painel
        const ratio = spec.gears[this.gear - 1];
        const wheel = au / 0.31;
        const target = this.off ? 0 : clamp(850 + (this.reversing ? 3.6 : ratio) * wheel * 34 + this.load * 500 * (1 - clamp(au / 6, 0, 1)), 850, 6700);
        this.rpm += (target - this.rpm) * Math.min(1, dt * 11);
        if (this.shift <= 0 && !this.reversing) {
            if (target > 5700 && this.gear < spec.gears.length) {
                this.gear++;
                this.shift = 0.16;
            } else if (target < 2100 && this.gear > 1) this.gear--;
        }
        if (this.reversing) this.gear = 1;
        // carroceria: mergulha ao frear, empina ao acelerar, deita para fora da curva
        const ax = (this.u - before) / dt;
        this.nose += (clamp(ax * 0.0052, -0.05, 0.045) - this.nose) * Math.min(1, dt * 7);
        this.bank += (clamp(-this.u * this.r * 0.0062, -0.075, 0.075) - this.bank) * Math.min(1, dt * 6);
    }

    /** Apoia as quatro rodas no piso: cota, arfagem e rolagem; se o chão some, cai. */
    settle(dt, world) {
        if (this.asleep && this.still) return;
        const s = Math.sin(this.yaw);
        const c = Math.cos(this.yaw);
        const l = this.spec.base / 2;
        const t = this.spec.W * 0.42;
        const at = (f, k) => world.ground(this.x + s * f + c * k, this.z + c * f - s * k);
        const fl = at(l, t);
        const fr = at(l, -t);
        const rl = at(-l, t);
        const rr = at(-l, -t);
        const y = (fl + fr + rl + rr) / 4;
        const pitch = Math.atan2((fl + fr - rl - rr) / 2, l * 2);
        const roll = Math.atan2((fl + rl - fr - rr) / 2, t * 2);
        if (this.y === null) {
            this.y = y;
            this.pitch = pitch;
            this.roll = roll;
        }
        if (y < this.y - 0.32 || this.vy) {
            this.vy -= G * dt;
            this.y += this.vy * dt;
            if (this.y <= y) {
                this.landed = -this.vy;
                this.y = y;
                this.vy = 0;
            }
        } else this.y += (y - this.y) * (1 - Math.exp(-16 * dt));
        const k = 1 - Math.exp(-13 * dt);
        this.pitch += (pitch - this.pitch) * k;
        this.roll += (roll - this.roll) * k;
        this.still = this.asleep && Math.abs(y - this.y) < 0.003 && Math.abs(pitch - this.pitch) < 0.002;
    }

    /** Borda da carroceria: um ponto a cada 0,3 m em (frente, esquerda), para nem um poste fino passar entre dois. */
    outline() {
        if (this._outlineKind !== this.kind) {
            const h = this.spec.L / 2 - 0.12;
            const w = this.spec.W / 2 - 0.12;
            this._outlineKind = this.kind;
            const out = this._outline = [];
            const nw = Math.ceil((w * 2) / 0.3);
            const nl = Math.ceil((h * 2) / 0.3);
            for (let i = 0; i <= nw; i++) out.push([h, (i / nw) * w * 2 - w], [-h, (i / nw) * w * 2 - w]);
            for (let i = 1; i < nl; i++) out.push([(i / nl) * h * 2 - h, w], [(i / nl) * h * 2 - h, -w]);
        }
        return this._outline;
    }

    /** Impulso no ponto (px, pz) relativo ao centro, normal (nx, nz) apontando para fora do obstáculo. */
    impulse(px, pz, nx, nz, e, other = null, slide = 0.35) {
        const vx = this.vx + pz * this.r - (other ? other.vx + (pz + this.z - other.z) * other.r : 0);
        const vz = this.vz - px * this.r - (other ? other.vz - (px + this.x - other.x) * other.r : 0);
        const vn = vx * nx + vz * nz;
        if (vn >= 0) return 0;
        const arm = pz * nx - px * nz;
        let k = 1 / this.mass + (arm * arm) / this.inertia;
        let oArm = 0;
        if (other) {
            oArm = (pz + this.z - other.z) * nx - (px + this.x - other.x) * nz;
            k += 1 / other.mass + (oArm * oArm) / other.inertia;
        }
        const j = (-(1 + e) * vn) / k;
        const tx = -nz;
        const tz = nx;
        const f = clamp(-((vx * tx + vz * tz) / k) * 0.5, -slide * j, slide * j);
        const jx = nx * j + tx * f;
        const jz = nz * j + tz * f;
        const wx = this.vx + jx / this.mass;
        const wz = this.vz + jz / this.mass;
        this.r = clamp(this.r + (pz * jx - px * jz) / this.inertia, -5, 5);
        this.setVelocity(wx, wz);
        if (other) {
            const qx = px + this.x - other.x;
            const qz = pz + this.z - other.z;
            const ox = other.vx - jx / other.mass;
            const oz = other.vz - jz / other.mass;
            other.r = clamp(other.r - (qz * jx - qx * jz) / other.inertia, -5, 5);
            other.setVelocity(ox, oz);
        }
        return -vn;
    }

    hurt(v, front) {
        if (v < 3) return;
        const k = (v - 3) * (this.kind === 3 ? 0.35 : 1) * (this.tough ?? 1);
        this.damage = Math.min(1, this.damage + k * 0.016);
        if (front) this.dentF = Math.min(1, this.dentF + k * 0.06);
        else this.dentR = Math.min(1, this.dentR + k * 0.06);
    }

    collide(world) {
        let worst = 0;
        for (let pass = 0; pass < 3; pass++) {
            const s = Math.sin(this.yaw);
            const c = Math.cos(this.yaw);
            let nx = 0;
            let nz = 0;
            let cx = 0;
            let cz = 0;
            let n = 0;
            let front = 0;
            for (const [f, l] of this.outline()) {
                const px = s * f + c * l;
                const pz = c * f - s * l;
                if (!world.solid(this.x + px, this.z + pz, 0.12)) continue;
                n++;
                cx += px;
                cz += pz;
                front += f;
                for (let k = 0; k < 8; k++) {
                    const dx = Math.cos((k * Math.PI) / 4);
                    const dz = Math.sin((k * Math.PI) / 4);
                    if (world.solid(this.x + px + dx * 0.42, this.z + pz + dz * 0.42, 0.12)) continue;
                    nx += dx;
                    nz += dz;
                }
            }
            if (!n) break;
            cx /= n;
            cz /= n;
            let len = Math.hypot(nx, nz);
            if (len < 0.6) {
                nx = -cx;
                nz = -cz;
                len = Math.hypot(nx, nz) || 1;
            }
            nx /= len;
            nz /= len;
            const hit = this.impulse(cx, cz, nx, nz, 0.16);
            if (hit > worst) {
                worst = hit;
                this.contact = [this.x + cx, this.z + cz, nx, nz];
            }
            this.hurt(hit, front > 0);
            this.x += nx * 0.07;
            this.z += nz * 0.07;
        }
        return worst;
    }
}

const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
/**
 * Sobreposição de duas caixas orientadas { x, z, yaw, hl, hw }: null ou
 * { depth, nx, nz, px, pz }, com a normal de b para a e o contato em coordenadas do mundo.
 */
export function overlap(a, b) {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    const reach = a.hl + a.hw + b.hl + b.hw;
    if (dx * dx + dz * dz > reach * reach) return null;
    let best = Infinity;
    let nx = 0;
    let nz = 0;
    for (const box of [a, b]) for (const turn of [0, Math.PI / 2]) {
        const ax = Math.sin(box.yaw + turn);
        const az = Math.cos(box.yaw + turn);
        const span = (o) => o.hl * Math.abs(ax * Math.sin(o.yaw) + az * Math.cos(o.yaw)) + o.hw * Math.abs(ax * Math.cos(o.yaw) - az * Math.sin(o.yaw));
        const d = dx * ax + dz * az;
        const depth = span(a) + span(b) - Math.abs(d);
        if (depth <= 0) return null;
        if (depth < best) {
            best = depth;
            nx = d < 0 ? -ax : ax;
            nz = d < 0 ? -az : az;
        }
    }
    // contato: média dos cantos de cada caixa que caem dentro da outra
    let px = 0;
    let pz = 0;
    let n = 0;
    for (const [p, q] of [[a, b], [b, a]]) {
        const s = Math.sin(p.yaw);
        const c = Math.cos(p.yaw);
        const qs = Math.sin(q.yaw);
        const qc = Math.cos(q.yaw);
        for (const [i, k] of CORNERS) {
            const x = p.x + s * p.hl * i + c * p.hw * k;
            const z = p.z + c * p.hl * i - s * p.hw * k;
            const f = (x - q.x) * qs + (z - q.z) * qc;
            const l = (x - q.x) * qc - (z - q.z) * qs;
            if (Math.abs(f) > q.hl + 0.02 || Math.abs(l) > q.hw + 0.02) continue;
            px += x;
            pz += z;
            n++;
        }
    }
    if (!n) {
        px = (a.x + b.x) / 2;
        pz = (a.z + b.z) / 2;
        n = 1;
    }
    return { depth: best, nx, nz, px: px / n, pz: pz / n };
}

/** Resolve a batida entre dois veículos dinâmicos; devolve a velocidade na normal (m/s). */
export function crash(a, b) {
    const box = (v) => ({ x: v.x, z: v.z, yaw: v.yaw, hl: v.spec.L / 2, hw: v.spec.W / 2 });
    const o = overlap(box(a), box(b));
    if (!o) return 0;
    const hit = a.impulse(o.px - a.x, o.pz - a.z, o.nx, o.nz, 0.18, b);
    const k = b.mass / (a.mass + b.mass);
    a.x += o.nx * o.depth * k;
    a.z += o.nz * o.depth * k;
    b.x -= o.nx * o.depth * (1 - k);
    b.z -= o.nz * o.depth * (1 - k);
    b.asleep = b.still = false;
    const ahead = (v) => (o.px - v.x) * Math.sin(v.yaw) + (o.pz - v.z) * Math.cos(v.yaw) > 0;
    a.hurt(hit, ahead(a));
    b.hurt(hit, ahead(b));
    if (hit > 0) a.contact = [o.px, o.pz, o.nx, o.nz];
    return hit;
}

/**
 * Motorista automático: mira um ponto e controla a velocidade.
 *   δ = 1,9·erro de rumo − 0,18·r;   v_alvo cai com o erro: v·(1 − 0,72·|erro|/1,2)
 * Preso (< 0,7 m/s com o pé embaixo) por 1,1 s, dá ré por 1,3 s com o volante ao contrário.
 */
export function chase(v, tx, tz, speed, dt, out) {
    const err = wrap(Math.atan2(tx - v.x, tz - v.z) - v.yaw);
    v.back = Math.max(0, (v.back || 0) - dt);
    if (v.back > 0) {
        out.throttle = -1;
        out.steer = -Math.sign(err || 1);
        out.handbrake = false;
        return err;
    }
    const want = speed * (1 - 0.72 * Math.min(1, Math.abs(err) / 1.2));
    out.throttle = clamp((want - v.u) * 0.45, -1, 1);
    out.steer = clamp((1.9 * err - 0.18 * v.r) / 0.45, -1, 1);
    out.handbrake = Math.abs(err) > 1.1 && v.u > 9;
    v.jam = v.speed < 0.7 && want > 2 ? (v.jam || 0) + dt : 0;
    if (v.jam > 1.1) {
        v.jam = 0;
        v.back = 1.3;
    }
    return err;
}
