/**
 * Altura do que está em volta do jogador, para subir, pular por cima e ficar em pé nas coisas.
 *
 * O mapa de ocupação (space.js) só diz onde há matéria. Aqui, no instante do pulo, os triângulos
 * a até 3 m viram uma grade de 12,5 cm com a cota mais alta de cada célula:
 *   faces   → amostradas a cada 9 cm        paredes finas → amostradas pelas três arestas
 * O que começa a mais de 3,4 m dos pés (copa, marquise) não conta. A mesma grade vale até o
 * jogador se afastar 1,9 m do centro; carros têm cota própria, que acompanha o carro.
 */
const CELL = 0.125;
const N = 48;
const HALF = (N * CELL) / 2;
const CLEAR = 3.4;
export const TREAD = 0.42;     // m que o pé alcança sem escalar

const inverse = [];

export class Relevo {
    constructor() {
        this.h = new Float32Array(N * N);
        this.x = this.z = NaN;
    }

    /** Refaz a grade em volta de (x, z) com as malhas dos grupos dados. */
    build(groups, x, z, alt) {
        this.x = x;
        this.z = z;
        this.alt = alt;
        this.h.fill(-1e9);
        for (const g of groups) this.visit(g);
        return this;
    }

    visit(o) {
        if (!o.visible) return;
        if (o.isMesh && o.geometry.attributes.position && !o.geometry.isInstancedBufferGeometry && !o.userData.ghost) this.mesh(o);
        for (const c of o.children) this.visit(c);
    }

    mesh(o) {
        const g = o.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        const { center, radius } = g.boundingSphere;
        if (!(radius > 0)) return;
        const e = o.matrixWorld.elements;
        const near = (m) => {
            const cx = m[0] * center.x + m[4] * center.y + m[8] * center.z + m[12];
            const cz = m[2] * center.x + m[6] * center.y + m[10] * center.z + m[14];
            const s = Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[8], m[9], m[10]));
            return Math.max(Math.abs(cx - this.x), Math.abs(cz - this.z)) < radius * s + HALF;
        };
        if (!o.isInstancedMesh) {
            if (near(e)) this.triangles(g, e);
            return;
        }
        const a = o.instanceMatrix.array;
        for (let k = 0; k < o.count; k++) {
            for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
                inverse[c * 4 + r] = e[r] * a[k * 16 + c * 4] + e[4 + r] * a[k * 16 + c * 4 + 1] + e[8 + r] * a[k * 16 + c * 4 + 2] + e[12 + r] * a[k * 16 + c * 4 + 3];
            }
            if (near(inverse)) this.triangles(g, inverse);
        }
    }

    triangles(g, m) {
        const p = g.attributes.position.array;
        const stride = g.attributes.position.isInterleavedBufferAttribute ? g.attributes.position.data.stride : 3;
        const index = g.index?.array;
        const n = index ? index.length : p.length / stride;
        const x0 = this.x - HALF, x1 = this.x + HALF, z0 = this.z - HALF, z1 = this.z + HALF;
        const top = this.alt + CLEAR;
        const low = this.alt - 1.5;
        for (let t = 0; t + 2 < n; t += 3) {
            const a = (index ? index[t] : t) * stride, b = (index ? index[t + 1] : t + 1) * stride, c = (index ? index[t + 2] : t + 2) * stride;
            const ax = m[0] * p[a] + m[4] * p[a + 1] + m[8] * p[a + 2] + m[12];
            const bx = m[0] * p[b] + m[4] * p[b + 1] + m[8] * p[b + 2] + m[12];
            const cx = m[0] * p[c] + m[4] * p[c + 1] + m[8] * p[c + 2] + m[12];
            if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1)) continue;
            const az = m[2] * p[a] + m[6] * p[a + 1] + m[10] * p[a + 2] + m[14];
            const bz = m[2] * p[b] + m[6] * p[b + 1] + m[10] * p[b + 2] + m[14];
            const cz = m[2] * p[c] + m[6] * p[c + 1] + m[10] * p[c + 2] + m[14];
            if ((az < z0 && bz < z0 && cz < z0) || (az > z1 && bz > z1 && cz > z1)) continue;
            const ay = m[1] * p[a] + m[5] * p[a + 1] + m[9] * p[a + 2] + m[13];
            const by = m[1] * p[b] + m[5] * p[b + 1] + m[9] * p[b + 2] + m[13];
            const cy = m[1] * p[c] + m[5] * p[c + 1] + m[9] * p[c + 2] + m[13];
            if (Math.min(ay, by, cy) > top || Math.max(ay, by, cy) < low) continue;
            this.edge(ax, ay, az, bx, by, bz);
            this.edge(bx, by, bz, cx, cy, cz);
            this.edge(cx, cy, cz, ax, ay, az);
            const area = Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az));
            if (area > 0.004) this.face(ax, ay, az, bx, by, bz, cx, cy, cz);
        }
    }

    put(x, y, z) {
        const i = Math.floor((x - this.x + HALF) / CELL), j = Math.floor((z - this.z + HALF) / CELL);
        if (i < 0 || j < 0 || i >= N || j >= N) return;
        if (y > this.h[j * N + i]) this.h[j * N + i] = y;
    }

    edge(ax, ay, az, bx, by, bz) {
        // Recorta a aresta à janela antes de amostrar: um muro de 60 m não gera 600 pontos.
        let t0 = 0, t1 = 1;
        for (const [a, b, o] of [[ax, bx, this.x], [az, bz, this.z]]) {
            const d = b - a;
            if (Math.abs(d) < 1e-6) {
                if (Math.abs(a - o) > HALF) return;
                continue;
            }
            const u = (o - HALF - a) / d, v = (o + HALF - a) / d;
            t0 = Math.max(t0, Math.min(u, v));
            t1 = Math.min(t1, Math.max(u, v));
        }
        if (t0 > t1) return;
        const n = Math.ceil((Math.hypot(bx - ax, bz - az) * (t1 - t0)) / 0.09);
        for (let i = 0; i <= n; i++) {
            const t = t0 + ((t1 - t0) * i) / (n || 1);
            this.put(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t);
        }
    }

    face(ax, ay, az, bx, by, bz, cx, cy, cz) {
        const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        const clampI = (v, o) => Math.max(0, Math.min(N - 1, Math.floor((v - o + HALF) / CELL)));
        const i0 = clampI(Math.min(ax, bx, cx), this.x), i1 = clampI(Math.max(ax, bx, cx), this.x);
        const j0 = clampI(Math.min(az, bz, cz), this.z), j1 = clampI(Math.max(az, bz, cz), this.z);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const x = this.x - HALF + (i + 0.5) * CELL, z = this.z - HALF + (j + 0.5) * CELL;
            const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den;
            const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den;
            if (u < 0 || v < 0 || u + v > 1) continue;
            const y = u * ay + v * by + (1 - u - v) * cy;
            if (y > this.h[j * N + i]) this.h[j * N + i] = y;
        }
    }

    covers(x, z) { return Math.max(Math.abs(x - this.x), Math.abs(z - this.z)) < 1.9; }

    /** Maior cota a até `r` m de (x, z) que não passe de `limit`; −1e9 se não houver. */
    top(x, z, r, limit = Infinity) {
        let best = -1e9;
        const i0 = Math.floor((x - r - this.x + HALF) / CELL), i1 = Math.floor((x + r - this.x + HALF) / CELL);
        const j0 = Math.floor((z - r - this.z + HALF) / CELL), j1 = Math.floor((z + r - this.z + HALF) / CELL);
        for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
            const y = this.h[j * N + i];
            if (y <= best || y > limit) continue;
            const dx = Math.max(0, Math.abs(this.x - HALF + (i + 0.5) * CELL - x) - CELL / 2);
            const dz = Math.max(0, Math.abs(this.z - HALF + (j + 0.5) * CELL - z) - CELL / 2);
            if (dx * dx + dz * dz <= r * r) best = y;
        }
        return best;
    }
}
