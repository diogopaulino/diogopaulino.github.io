/**
 * collide — colisão de quem anda: triângulos soltos numa grade horizontal.
 *
 * Cada célula guarda os triângulos que a tocam; o raio percorre só as células do caminho (DDA) e testa poucos deles.
 * Raio × triângulo por Möller–Trumbore. Anteparos móveis (portas) entram à parte, como segmentos verticais.
 */
export function createGrid(soup, cell = .8) {
    const n = soup.length / 9;
    let x0 = Infinity;
    let z0 = Infinity;
    let x1 = -Infinity;
    let z1 = -Infinity;
    for (let i = 0; i < soup.length; i += 3) {
        x0 = Math.min(x0, soup[i]); x1 = Math.max(x1, soup[i]);
        z0 = Math.min(z0, soup[i + 2]); z1 = Math.max(z1, soup[i + 2]);
    }
    const W = Math.max(1, Math.ceil((x1 - x0) / cell + .01));
    const H = Math.max(1, Math.ceil((z1 - z0) / cell + .01));
    const col = (x) => Math.min(W - 1, Math.max(0, Math.floor((x - x0) / cell)));
    const row = (z) => Math.min(H - 1, Math.max(0, Math.floor((z - z0) / cell)));

    /** A célula fica inteira de fora de alguma aresta do triângulo (visto de cima)? */
    function misses(o, i, j) {
        const ax = soup[o]; const az = soup[o + 2]; const bx = soup[o + 3]; const bz = soup[o + 5]; const cx = soup[o + 6]; const cz = soup[o + 8];
        const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(area) < 1e-9) return false;
        const s = Math.sign(area);
        const l = x0 + i * cell; const t = z0 + j * cell;
        const out = (px, pz, qx, qz) => {
            const ex = (qx - px) * s; const ez = (qz - pz) * s;
            // canto da célula mais para dentro da aresta
            const x = ez > 0 ? l : l + cell; const z = ex > 0 ? t + cell : t;
            return ex * (z - pz) - ez * (x - px) < -1e-6;
        };
        return out(ax, az, bx, bz) || out(bx, bz, cx, cz) || out(cx, cz, ax, az);
    }
    const start = new Uint32Array(W * H + 1);
    const each = (f) => {
        for (let k = 0; k < n; k++) {
            const o = k * 9;
            const i0 = col(Math.min(soup[o], soup[o + 3], soup[o + 6])); const i1 = col(Math.max(soup[o], soup[o + 3], soup[o + 6]));
            const j0 = row(Math.min(soup[o + 2], soup[o + 5], soup[o + 8])); const j1 = row(Math.max(soup[o + 2], soup[o + 5], soup[o + 8]));
            const wide = i1 > i0 && j1 > j0;
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!wide || !misses(o, i, j)) f(j * W + i, k);
        }
    };
    each((c) => { start[c + 1]++; });
    for (let c = 0; c < W * H; c++) start[c + 1] += start[c];
    const list = new Uint32Array(start[W * H]);
    const fill = start.slice(0, W * H);
    each((c, k) => { list[fill[c]++] = k; });

    const grid = { cast, soup, off: null, pass: 2, gates: null, triangles: n, cells: list.length };
    const hit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
    /** Anteparos móveis: { on, x0, z0, x1, z1, y0, y1 }. */
    const gates = [];

    /**
     * Primeiro obstáculo na direção unitária (dx, dy, dz) até `far`, ou null. O objeto devolvido é reaproveitado.
     * `off` classifica os triângulos (0 fixo, 1 móvel no lugar, 2 móvel que já saiu dele); o raio ignora os de classe >= `pass`.
     */
    function cast(ox, oy, oz, dx, dy, dz, far) {
        const { off, pass } = grid;
        let best = far;
        let bk = -1;
        let i = Math.floor((ox - x0) / cell);
        let j = Math.floor((oz - z0) / cell);
        const si = dx > 0 ? 1 : -1;
        const sj = dz > 0 ? 1 : -1;
        const di = dx ? Math.abs(cell / dx) : Infinity;
        const dj = dz ? Math.abs(cell / dz) : Infinity;
        let ti = dx ? (x0 + (i + (dx > 0 ? 1 : 0)) * cell - ox) / dx : Infinity;
        let tj = dz ? (z0 + (j + (dz > 0 ? 1 : 0)) * cell - oz) / dz : Infinity;
        let enter = 0;
        while (enter <= best) {
            if (i >= 0 && j >= 0 && i < W && j < H) {
                const c = j * W + i;
                for (let q = start[c], e = start[c + 1]; q < e; q++) {
                    if (off !== null && off[list[q]] >= pass) continue;
                    const o = list[q] * 9;
                    const ax = soup[o]; const ay = soup[o + 1]; const az = soup[o + 2];
                    const e1x = soup[o + 3] - ax; const e1y = soup[o + 4] - ay; const e1z = soup[o + 5] - az;
                    const e2x = soup[o + 6] - ax; const e2y = soup[o + 7] - ay; const e2z = soup[o + 8] - az;
                    const px = dy * e2z - dz * e2y; const py = dz * e2x - dx * e2z; const pz = dx * e2y - dy * e2x;
                    const det = e1x * px + e1y * py + e1z * pz;
                    if (det > -1e-10 && det < 1e-10) continue;
                    const inv = 1 / det;
                    const tx = ox - ax; const ty = oy - ay; const tz = oz - az;
                    const u = (tx * px + ty * py + tz * pz) * inv;
                    if (u < -1e-5 || u > 1.00001) continue;
                    const qx = ty * e1z - tz * e1y; const qy = tz * e1x - tx * e1z; const qz = tx * e1y - ty * e1x;
                    const v = (dx * qx + dy * qy + dz * qz) * inv;
                    if (v < -1e-5 || u + v > 1.00001) continue;
                    const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
                    if (t >= 0 && t < best) { best = t; bk = o; }
                }
            } else if ((i < 0 && si < 0) || (i >= W && si > 0) || (j < 0 && sj < 0) || (j >= H && sj > 0)) break;
            if (ti < tj) { enter = ti; ti += di; i += si; } else { enter = tj; tj += dj; j += sj; }
            if (enter === Infinity) break;
        }
        let gate = null;
        for (const g of gates) {
            if (!g.on) continue;
            const ex = g.x1 - g.x0; const ez = g.z1 - g.z0;
            const den = dx * ez - dz * ex;
            if (Math.abs(den) < 1e-9) continue;
            const t = ((g.x0 - ox) * ez - (g.z0 - oz) * ex) / den;
            const u = ((g.x0 - ox) * dz - (g.z0 - oz) * dx) / den;
            const y = oy + dy * t;
            if (t >= 0 && t < best && u >= 0 && u <= 1 && y >= g.y0 && y <= g.y1) { best = t; gate = g; }
        }
        if (bk < 0 && !gate) return null;
        let nx; let ny; let nz;
        if (gate) { nx = gate.z1 - gate.z0; ny = 0; nz = gate.x0 - gate.x1; } else {
            const e1x = soup[bk + 3] - soup[bk]; const e1y = soup[bk + 4] - soup[bk + 1]; const e1z = soup[bk + 5] - soup[bk + 2];
            const e2x = soup[bk + 6] - soup[bk]; const e2y = soup[bk + 7] - soup[bk + 1]; const e2z = soup[bk + 8] - soup[bk + 2];
            nx = e1y * e2z - e1z * e2y; ny = e1z * e2x - e1x * e2z; nz = e1x * e2y - e1y * e2x;
        }
        const l = (nx * dx + ny * dy + nz * dz > 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1);
        hit.t = best; hit.x = ox + dx * best; hit.y = oy + dy * best; hit.z = oz + dz * best; hit.nx = nx * l; hit.ny = ny * l; hit.nz = nz * l;
        return hit;
    }
    grid.gates = gates;
    return grid;
}

/** Triângulos de uma malha indexada, já com a matriz aplicada, empurrados em `out`. */
export function pushTriangles(out, geometry, e, keep) {
    const p = geometry.attributes.position;
    const idx = geometry.index;
    const m = idx ? idx.count : p.count;
    const t = new Array(9);
    for (let i = 0; i < m; i += 3) {
        for (let k = 0; k < 3; k++) {
            const v = idx ? idx.getX(i + k) : i + k;
            const x = p.getX(v); const y = p.getY(v); const z = p.getZ(v);
            t[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
            t[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
            t[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        if (!keep || keep(t)) for (let k = 0; k < 9; k++) out.push(t[k]);
    }
}
