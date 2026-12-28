/**
 * Traçado da avenida. Módulo puro: roda igual no navegador e no Node.
 *
 * A posição na pista é (s, x): s = metros percorridos pelo eixo, x = deslocamento lateral
 * (direita +). O eixo é uma sequência de clotoides: em cada quarteirão de L = 120 m a
 * curvatura varia linearmente de k0 a k1, então o volante nunca dá um salto.
 *
 *   θ(s) = θ0 + k0·s + (k1 − k0)·s² / 2L          (θ > 0 vira à direita)
 *   P(s) = P0 + ∫ (sen θ, −cos θ) ds              (quadratura de Gauss com 4 pontos)
 *   ponto(s, x) = P(s) + x · (cos θ, sen θ)
 *
 * O mesmo cálculo existe em GLSL (glsl.js#BEND): os quarteirões são modelados retos e
 * dobrados na placa de vídeo, por isso CPU e GPU precisam concordar na fórmula.
 */

import { ROAD, DISTRICTS } from './config.js?v=30';

const L = ROAD.block;
const GX = [-0.8611363116, -0.3399810436, 0.3399810436, 0.8611363116];
const GW = [0.3478548451, 0.6521451549, 0.6521451549, 0.3478548451];

/** Quarteirões antes da largada (cenário atrás da moto) e depois da chegada. */
export const PRE = 2;
export const POST = 6;

/** Curvatura nos nós entre quarteirões, em 1/1000 m⁻¹. Positivo = direita. */
const SHAPES = {
    centro: [0, 0, 0.6, 1.6, 0.4, -1.4, -2.2, -0.6, 0.8, 2.4, 1.2, -0.8, -2.6, -1.4, 0, 1.2, 0.2],
    tunel: [-1.2, -2.4, -2.0, -0.6],
    liberdade: [0.6, 2.2, 3.0, 0.8, -1.8, -3.2, -1.6, 1.4, 3.2, 1.6, -1.2, -2.8, -0.6, 1.8, 0.8],
    ponte: [0, -0.7, -1.5, -1.5, -0.7, 0, 0.7, 1.5, 1.5, 0.6, 0, -0.6, -1.0, -0.4, 0]
};

export class Course {
    constructor(diff) {
        this.blocks = [];
        this.sectors = [];
        const plan = [];
        const ids = ['centro', 'tunel', 'liberdade', 'ponte'];
        ids.forEach((id, i) => { for (let j = 0; j < diff.blocks[i]; j++) plan.push([id, j]); });
        const goal = plan.length * L;
        const list = [];
        for (let i = 0; i < PRE; i++) list.push(['centro', 0, 0]);
        for (const [id, j] of plan) list.push([id, SHAPES[id][j % SHAPES[id].length] * diff.bend / 1000]);
        for (let i = 0; i < POST; i++) list.push(['ponte', 0]);
        // A avenida gira para os dois lados: um ajuste mínimo evita que ela se feche sobre si mesma.
        const drift = list.reduce((sum, [, k]) => sum + k, 0) / list.length;
        let x = 0, z = PRE * L, a = 0;
        for (let i = 0; i < list.length; i++) {
            const k0 = i <= PRE ? 0 : list[i][1] - drift;
            const k1 = i + 1 >= list.length || i < PRE ? 0 : list[i + 1][1] - drift;
            const block = { i, s0: (i - PRE) * L, x, z, a, k0, k1, district: list[i][0], seed: (i * 0.61803398875) % 1 };
            this.blocks.push(block);
            const end = this.local(block, L);
            x = end.x;
            z = end.z;
            a = end.a;
        }
        this.goal = goal;
        // Três setores: Centro com o túnel, Lanternas e Ponte.
        const [c, t, l, p] = diff.blocks;
        let s = 0;
        for (const [name, n] of [['Centro', c + t], ['Lanternas', l], ['Ponte', p]]) {
            this.sectors.push({ name, start: s, end: s + n * L, limit: n * L / diff.pace });
            s += n * L;
        }
    }

    local(b, u, out = {}) {
        const dk = (b.k1 - b.k0) / (2 * L);
        let sx = 0, sz = 0;
        for (let i = 0; i < 4; i++) {
            const t = u * (GX[i] + 1) / 2;
            const a = b.a + b.k0 * t + dk * t * t;
            sx += GW[i] * Math.sin(a);
            sz -= GW[i] * Math.cos(a);
        }
        out.x = b.x + sx * u / 2;
        out.z = b.z + sz * u / 2;
        out.a = b.a + b.k0 * u + dk * u * u;
        return out;
    }

    blockAt(s) {
        const i = Math.floor(s / L) + PRE;
        return this.blocks[i < 0 ? 0 : i >= this.blocks.length ? this.blocks.length - 1 : i];
    }

    curvature(s) {
        const b = this.blockAt(s);
        return b.k0 + (b.k1 - b.k0) * Math.min(1, Math.max(0, (s - b.s0) / L));
    }

    /** Ponto do mundo em (s, x), com o rumo da pista em `a`. */
    point(s, x, out = {}) {
        const b = this.blockAt(s);
        this.local(b, s - b.s0, out);
        out.x += Math.cos(out.a) * x;
        out.z += Math.sin(out.a) * x;
        return out;
    }

    /** Peso do bairro seguinte na transição: 40 m antes e depois da divisa. */
    blend(s, out = {}) {
        const b = this.blockAt(s);
        const u = s - b.s0;
        const next = this.blocks[b.i + 1] || b;
        const prev = this.blocks[b.i - 1] || b;
        out.a = out.b = DISTRICTS[b.district];
        out.t = 0;
        if (u > L - 40 && next.district !== b.district) {
            out.b = DISTRICTS[next.district];
            out.t = (u - L + 40) / 80;
        } else if (u < 40 && prev.district !== b.district) {
            out.a = DISTRICTS[prev.district];
            out.t = 0.5 + u / 80;
        }
        return out;
    }

    /**
     * Próxima curva que pede cuidado: menor velocidade segura (m/s) nos próximos `ahead` metros,
     * v = √(aLat / |κ|), com o sentido dela.
     */
    warning(s, ahead, latMax) {
        let kMax = 0, at = 0;
        for (let d = 10; d <= ahead; d += 10) {
            const k = this.curvature(s + d);
            if (Math.abs(k) > Math.abs(kMax) + 1e-5) {
                kMax = k;
                at = d;
            }
        }
        return { dir: Math.sign(kMax), speed: Math.sqrt(latMax / Math.max(Math.abs(kMax), 1e-6)), distance: at };
    }
}
