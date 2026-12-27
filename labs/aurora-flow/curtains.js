/**
 * Cortinas da aurora: a parte física da cena, sem GPU nem DOM.
 *
 * Unidades: 1 = 100 km. x = leste, z = norte (profundidade), y = altitude.
 *
 * Cada cortina é uma linha no plano horizontal a 100 km de altura. A placa de
 * vídeo a ergue pelas linhas do campo magnético até ~380 km. Aqui só existem
 * CURTAINS × POINTS pontos, então um quadro custa décimos de milissegundo.
 *
 *   repouso    x = u·L,  z = distância do arco (o oval avança com o Kp)
 *   dobras     soma de ondas trocoidais: x −= a·sen φ,  z += a·cos φ
 *              a·k > 1 faz a linha passar por cima dela mesma e surgem os
 *              cachos vistos nas auroras ativas
 *   arrasto    cada ponto é uma massa ligada às vizinhas (corda amortecida):
 *              a = −K·d + C·∇²d − D·v, em passos fixos de 1/90 s
 *   surto      brilho que corre pela cortina a partir do toque, como na
 *              expansão de uma subtempestade
 */

export const CURTAINS = 6;
export const POINTS = 192;

/** Kp → velocidade do vento solar em km/s. Snyder et al. (1963): V = 8,44·ΣKp + 330,
 *  com ΣKp = soma dos 8 índices do dia (aqui, 8 × Kp). */
export const windSpeed = kp => 330 + 8.44 * 8 * kp;

const STEP = 1 / 90;
const STIFFNESS = 2.4;
const HOLD_STIFFNESS = 0.2;
const TENSION = 420;
const DAMPING = 1.7;
const MAX_PULL = 1.7;
const PULSE_LIFE = 5;

// Arcos em repouso: [distância, inclinação, amplitude e onda do meandro, brilho].
const HORIZON = [
    [3.3, 0.3, 1.15, 1.25, 1],
    [2.4, -0.22, 0.75, 0.95, 0.32],
    [5.4, 0.12, 1.1, 0.8, 0.45],
    [1.75, 0.15, 0.6, 1.5, 0.5],
    [7.2, -0.1, 1.2, 0.6, 0.55],
    [1.15, -0.12, 0.45, 1.8, 0.45]
];
const ZENITH = [
    [0.42, 0.12, 0.45, 1.5, 1],
    [-0.45, -0.1, 0.4, 1.2, 0.8],
    [1.25, 0.16, 0.5, 1, 0.7],
    [-1.2, 0.08, 0.5, 1.3, 0.6],
    [2, -0.1, 0.6, 0.9, 0.6],
    [-0.02, 0.2, 0.3, 2, 0.6]
];

// Dobras: [número de onda, amplitude, velocidade, envelope]
const WAVES = [
    [2.6, 0.5, 0.2, 0.4],
    [5.8, 0.24, 0.42, 0.7],
    [13, 0.07, 0.8, 1.2]
];

const TABLE = new Float32Array(1024);
for (let i = 0, seed = 7; i < TABLE.length; i++) {
    seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0;
    TABLE[i] = ((seed ^ (seed >>> 13)) >>> 0) / 4294967296;
}

function noise(x) {
    const i = Math.floor(x);
    const f = x - i;
    const a = TABLE[i & 1023];
    return a + (TABLE[(i + 1) & 1023] - a) * f * f * (3 - 2 * f);
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (lo, hi, v) => {
    const t = clamp((v - lo) / (hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
};

// Direção de visão → deslocamento horizontal por unidade de altitude.
const slope = ([x, y, z]) => [x / Math.max(y, 0.08), z / Math.max(y, 0.08)];

export function createCurtains() {
    // x, z, brilho, energia: o formato que vai direto para a textura da GPU.
    const points = new Float32Array(CURTAINS * POINTS * 4);
    const pull = new Float32Array(CURTAINS * POINTS * 2);
    const velocity = new Float32Array(CURTAINS * POINTS * 2);
    const lengths = new Float32Array(CURTAINS);
    const pulses = [];
    let clock = 40;
    let debt = 0;
    let moving = false;
    let active = CURTAINS;

    function relax(dt, held) {
        const k = held ? HOLD_STIFFNESS : STIFFNESS;
        const row = POINTS * 2;
        let energy = 0;
        debt = Math.min(debt + dt, 0.1);
        for (; debt >= STEP; debt -= STEP) {
            energy = 0;
            for (let c = 0; c < CURTAINS; c++) {
                const start = c * row;
                for (let n = start; n < start + row; n++) {
                    const before = n - 2 < start ? pull[n] : pull[n - 2];
                    const after = n + 2 >= start + row ? pull[n] : pull[n + 2];
                    const force = TENSION * (before + after - 2 * pull[n]) - k * pull[n] - DAMPING * velocity[n];
                    velocity[n] += force * STEP;
                }
                for (let n = start; n < start + row; n++) {
                    pull[n] += velocity[n] * STEP;
                    energy += pull[n] * pull[n] + velocity[n] * velocity[n];
                }
            }
            if (energy < 1e-6) {
                pull.fill(0);
                velocity.fill(0);
                moving = false;
                debt = 0;
                return;
            }
        }
    }

    function pulseAt(c, u) {
        let sum = 0;
        for (const pulse of pulses) {
            if (pulse.curtain !== c) continue;
            const front = (Math.abs(u - pulse.u) - 0.3 * pulse.age) / 0.055;
            const core = (u - pulse.u) / 0.09;
            sum += Math.exp(-front * front - pulse.age * 0.9) + 1.3 * Math.exp(-core * core - pulse.age * 2.4);
        }
        return sum;
    }

    /**
     * dt em segundos; kp 0–9; zenith 0 (horizonte) – 1 (coroa);
     * spread = tangente do meio campo de visão horizontal.
     */
    function update(dt, { kp, zenith, spread, held = false, pace = 1 }) {
        clock += dt * pace * (0.45 + kp * 0.13);
        for (let i = pulses.length - 1; i >= 0; i--) {
            pulses[i].age += dt;
            if (pulses[i].age > PULSE_LIFE) pulses.splice(i, 1);
        }
        if (moving) relax(dt, held);

        const folding = 0.22 + 0.95 * smooth(0.5, 8, kp);
        const patchy = smooth(1.5, 5.5, kp);
        const reach = 1.22 - 0.05 * kp;
        active = 0;
        for (let c = 0; c < CURTAINS; c++) {
            const [far, lean, sway, turns, shine] = HORIZON[c].map((v, i) => v + (ZENITH[c][i] - v) * zenith);
            const gain = shine * (c === 0 ? 1 : smooth(c * 1.35 - 0.6, c * 1.35 + 0.9, kp));
            if (gain > 0.01) active = c + 1;
            const seed = c * 61.7;
            const rest = far * (reach + (1 - reach) * zenith);
            const meander = sway * (0.12 + folding);
            const length = Math.max(3.4, Math.abs(rest) * spread * 1.3 + 1.5);
            lengths[c] = length;
            for (let j = 0, n = c * POINTS; j < POINTS; j++, n++) {
                const u = j / (POINTS - 1) * 2 - 1;
                const s = u * length;
                let x = s;
                let z = rest + lean * s * folding + meander * Math.sin(turns * s + 2.4 * noise(s * 0.31 + seed + clock * 0.025) + clock * 0.035 + seed);
                const bend = s + 0.55 * noise(s * 0.9 + seed * 1.3 - clock * 0.05);
                for (let w = 0; w < WAVES.length; w++) {
                    const [k, amplitude, speed, envelope] = WAVES[w];
                    const patch = noise(s * envelope + seed * (w + 2) + clock * speed * 0.35);
                    const a = amplitude * folding * patch * patch * 1.9;
                    const phase = k * bend - clock * speed * 1.6 + seed * w;
                    x -= a * Math.sin(phase);
                    z += a * Math.cos(phase);
                }
                const lit = smooth(0.24, 0.72, noise(s * 0.42 + seed * 2.1 - clock * 0.09));
                const pulse = pulses.length ? pulseAt(c, u) : 0;
                const o = n * 4;
                points[o] = x + pull[n * 2];
                points[o + 1] = z + pull[n * 2 + 1];
                points[o + 2] = gain * smooth(1, 0.86, Math.abs(u)) * (1 - patchy + patchy * lit + pulse * 1.5);
                points[o + 3] = Math.min(1.5, pulse);
            }
        }
    }

    /* Distância angular de um raio de visão ao ponto n. O raio cruza a altitude y
       em (x/y, z/y)·y: vale a altitude da cortina que passa mais perto. */
    let altitude = 1;
    function distanceTo(n, hx, hz) {
        const px = points[n * 4];
        const pz = points[n * 4 + 1];
        altitude = clamp((px * hx + pz * hz) / (hx * hx + hz * hz + 1e-4), 1, 2.6);
        return Math.hypot(hx * altitude - px, hz * altitude - pz) / (altitude * Math.sqrt(1 + hx * hx + hz * hz));
    }

    function tug(i, amount) {
        const before = pull[i];
        pull[i] = clamp(before + amount, -MAX_PULL, MAX_PULL);
        velocity[i] += (pull[i] - before) * 2;
    }

    /** Arrasta as cortinas de uma direção de visão para outra. */
    function drag(from, to) {
        const [fx, fz] = slope(from);
        const [tx, tz] = slope(to);
        for (let n = 0; n < active * POINTS; n++) {
            const weight = Math.exp(-((distanceTo(n, fx, fz) / 0.17) ** 2));
            if (weight < 0.01) continue;
            tug(n * 2, weight * altitude * (tx - fx));
            tug(n * 2 + 1, weight * altitude * (tz - fz));
        }
        moving = true;
    }

    /** Acende um surto no ponto da cortina mais próximo da direção tocada. */
    function pulse(direction) {
        const [hx, hz] = slope(direction);
        let best = Infinity;
        let index = 0;
        for (let n = 0; n < active * POINTS; n++) {
            const distance = distanceTo(n, hx, hz);
            if (distance < best) {
                best = distance;
                index = n;
            }
        }
        pulses.push({ curtain: Math.floor(index / POINTS), u: index % POINTS / (POINTS - 1) * 2 - 1, age: 0 });
        if (pulses.length > 6) pulses.shift();
    }

    return {
        points,
        lengths,
        pull,
        update,
        drag,
        pulse,
        get active() { return active; },
        get clock() { return clock; }
    };
}
