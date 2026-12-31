/** Calha dos canais dentro da cidade: recorte do piso, paredes, água, guarda-corpos e pontes. */
import * as THREE from 'three';
import { CANALS, LAND_Y } from './config.js';
import { smooth, frontOf, endOf, openSpans, stations } from './canais.js';
import { GroundBatch, S } from './ground.js';
import { canalWaterMesh } from './water.js';
import { applyWorldUV } from '../../shared/gfx/core.js';

const WALL = 0.42;
const FLOOR = -0.1;

/**
 * Tira o vão dos canais de uma geometria plana em coordenadas reais: cada triângulo perde os
 * quadriláteros convexos da calha, aresta por aresta. Posição e uv são interpolados.
 */
export function cutCanals(g, margin) {
    g.computeBoundingBox();
    const quads = [];
    for (const c of CANALS) {
        for (const [z0, z1] of openSpans(c)) {
            const list = stations(c, z0, z1);
            for (let i = 0; i + 1 < list.length; i++) {
                const a = list[i], b = list[i + 1];
                const ring = [[a, -1], [a, 1], [b, 1], [b, -1]].map(([p, s]) => [p.x + p.nx * (p.h + margin) * s, p.z + p.nz * (p.h + margin) * s]);
                const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
                const q = { ring, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
                const box = g.boundingBox;
                if (q.x1 > box.min.x && q.x0 < box.max.x && q.z1 > box.min.z && q.z0 < box.max.z) quads.push(q);
            }
        }
    }
    if (!quads.length) return g;
    const P = g.attributes.position, U = g.attributes.uv, index = g.index;
    const pos = [], uv = [];
    const emit = (poly) => {
        for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) {
            pos.push(v[0], v[1], v[2]);
            uv.push(v[3], v[4]);
        }
    };
    const clip = (poly, a, b, sign) => {
        const out = [];
        const dist = (v) => sign * ((b[0] - a[0]) * (v[2] - a[1]) - (b[1] - a[1]) * (v[0] - a[0]));
        for (let i = 0; i < poly.length; i++) {
            const p = poly[i], q = poly[(i + 1) % poly.length];
            const dp = dist(p), dq = dist(q);
            if (dp >= 0) out.push(p);
            if (dp * dq < 0) out.push(p.map((v, k) => v + (q[k] - v) * dp / (dp - dq)));
        }
        return out.length > 2 ? out : null;
    };
    const vertex = (i) => [P.getX(i), P.getY(i), P.getZ(i), U.getX(i), U.getY(i)];
    const count = index ? index.count : P.count;
    for (let t = 0; t < count; t += 3) {
        const tri = [0, 1, 2].map((k) => vertex(index ? index.getX(t + k) : t + k));
        const x0 = Math.min(tri[0][0], tri[1][0], tri[2][0]), x1 = Math.max(tri[0][0], tri[1][0], tri[2][0]);
        const z0 = Math.min(tri[0][2], tri[1][2], tri[2][2]), z1 = Math.max(tri[0][2], tri[1][2], tri[2][2]);
        let polys = [tri];
        for (const q of quads) {
            if (q.x1 <= x0 || q.x0 >= x1 || q.z1 <= z0 || q.z0 >= z1) continue;
            const next = [];
            for (const poly of polys) {
                const pieces = [];
                let rest = poly;
                for (let e = 0; e < 4 && rest; e++) {
                    const a = q.ring[e], b = q.ring[(e + 1) % 4];
                    const out = clip(rest, a, b, -1);
                    if (out) pieces.push(out);
                    rest = clip(rest, a, b, 1);
                }
                if (rest) next.push(...pieces);
                else next.push(poly);
            }
            polys = next;
        }
        polys.forEach(emit);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    out.computeVertexNormals();
    out.userData = g.userData;
    g.dispose();
    return out;
}

/** Perfil [[afastamento da borda da água, y], …] levado ao longo das seções; `side` = −1 espelha para oeste. */
function sweep(list, profile, side, scale) {
    const pos = [], idx = [];
    for (let e = 0; e + 1 < profile.length; e++) {
        for (const p of list) for (const [o, y] of [profile[e], profile[e + 1]]) pos.push(p.x + p.nx * (p.h + o) * side, y, p.z + p.nz * (p.h + o) * side);
        const base = pos.length / 3 - list.length * 2;
        for (let i = 0; i + 1 < list.length; i++) {
            const a = base + i * 2;
            if (side > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
            else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
    }
    return finish(pos, idx, scale);
}

function finish(pos, idx, scale) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    applyWorldUV(g, scale);
    g.userData.real = true;
    return g;
}

/** Caixa na seção `p`: `o` para leste, `along` para o mar, meia largura `w` e meio comprimento `d`. */
function block(p, o, along, w, d, y0, y1, scale = 1.6) {
    const g = new THREE.BoxGeometry(w * 2, y1 - y0, d * 2);
    g.rotateY(Math.atan2(-p.nz, p.nx));
    g.translate(p.x + p.nx * o - p.nz * along, (y0 + y1) / 2, p.z + p.nz * o + p.nx * along);
    applyWorldUV(g, scale);
    g.userData.real = true;
    return g;
}

/** Paredes, água, guarda-corpos e pontes: um grupo por canal, para o descarte por visão. */
export function createCanals(surface) {
    const root = new THREE.Group();
    root.name = 'canaisCidade';
    for (const c of CANALS) {
        const G = { canal: [], wall: [], curb: [], rail: [], dark: [] };
        const whole = stations(c, endOf(c), frontOf(c) + 0.3);
        const Y = LAND_Y;
        for (const side of [-1, 1]) G.canal.push(sweep(whole, [[0, FLOOR], [0, Y - 0.12]], side, 2.4));
        for (const [z0, z1] of openSpans(c)) {
            const list = stations(c, z0, z1);
            for (const side of [-1, 1]) {
                const m = WALL / 2;
                G.canal.push(sweep(list, [[0, Y - 0.12], [0, Y + 0.02], [WALL, Y + 0.02], [WALL, Y - 0.2]], side, 2.4));
                G.wall.push(sweep(list, [[m - 0.2, Y], [m - 0.2, Y + 0.52], [m + 0.2, Y + 0.52], [m + 0.2, Y]], side, 1.6));
                G.curb.push(sweep(list, [[m - 0.24, Y + 0.52], [m - 0.24, Y + 0.58], [m + 0.24, Y + 0.58], [m + 0.24, Y + 0.52]], side, 1.2));
                G.rail.push(sweep(list, [[m - 0.034, Y + 0.94], [m, Y + 0.975], [m + 0.034, Y + 0.94], [m, Y + 0.905], [m - 0.034, Y + 0.94]], side, 1));
                const posts = Math.floor((z1 - z0) / 2.2);
                for (let k = 1; k < posts; k++) {
                    const z = z0 + (z1 - z0) * k / posts;
                    const [p] = stations(c, z, z + 0.01);
                    G.rail.push(block(p, (p.h + m) * side, 0, 0.026, 0.026, Y + 0.56, Y + 0.94, 1));
                }
            }
            for (const [p, inward] of [[list[0], 1], [list[list.length - 1], -1]]) {
                if (inward < 0 && z1 === frontOf(c)) continue; // a balaustrada da avenida fecha esta ponta
                const h = p.h;
                G.canal.push(block(p, 0, -inward * 0.2, h, 0.2, Y - 0.62, Y + 0.02, 2.4));
                G.dark.push(block(p, 0, -inward * 1.4, h, 0.05, FLOOR, Y - 0.2));
                G.wall.push(block(p, 0, -inward * 0.2, h + WALL, 0.17, Y, Y + 0.8));
                G.curb.push(block(p, 0, -inward * 0.2, h + WALL, 0.22, Y + 0.8, Y + 0.9, 1.2));
                for (const s of [-1, 1]) {
                    G.wall.push(block(p, s * (h + WALL / 2), -inward * 0.2, 0.25, 0.24, Y, Y + 1.02));
                    G.curb.push(block(p, s * (h + WALL / 2), -inward * 0.2, 0.29, 0.28, Y + 1.02, Y + 1.08, 1.2));
                }
            }
        }
        const batch = new GroundBatch();
        batch.add(G.canal, S.canal, 0xc9c7ba, true);
        batch.add(G.dark, S.canal, 0x14171a);
        batch.add(G.wall, S.plaster, 0xf2efe6, true);
        batch.add(G.curb, S.concrete, 0xf4f2ec, true);
        batch.add(G.rail, S.metal, 0x6f7780, true);
        root.add(...batch.build(surface, c.x - 400, c.x + 400, 1));
        // desce 0,35 m até o nível do canal sob a avenida
        const pos = [], idx = [];
        whole.forEach((p, i) => {
            const y = 0.92 + 0.43 * smooth((frontOf(c) - p.z) / 60);
            for (const s of [-1, 1]) pos.push(p.x + p.nx * p.h * s, y, p.z + p.nz * p.h * s);
            if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
        });
        root.add(canalWaterMesh(finish(pos, idx, 4)));
    }
    return root;
}
