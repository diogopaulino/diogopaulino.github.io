/**
 * Caminho a pé de um ponto a outro (A* em grade) sobre o mesmo CollisionWorld do jogador:
 * caixas, chão por função (ilha, convés) e contorno do casco. Tudo no referencial do nível.
 *
 * Nó = célula de `cell` m · custo = distância · heurística = distância octil.
 * Uma célula serve se a cápsula (raio `RADIUS`) cabe nela e o degrau desde a vizinha é
 * vencível: caixa até STEP; chão por função até 0,06 + 1,5·passo; descida até 1,3 m.
 * Entre células o chão por função é conferido em passos curtos (1/8 da célula): degrau alto no
 * meio do caminho (lado da escada do navio, barranco) conta como parede, como para o jogador.
 * Destino dentro de um móvel (leme, mesa) é normal: basta chegar a `reach` m dele, e se nem
 * isso der, devolve o caminho até a célula mais próxima.
 * Depois o caminho é esticado: só ficam os pontos onde a linha reta deixa de ser livre.
 */
const RADIUS = [0.42, 0.33];
const STEP = 0.42;
const BODY = 1.7;
const RISE = 1.5;
const DROP = 1.3;
const BUCKET = 4;
const SAMPLES = 8;
const MAX_CELLS = 120000;
const SQ2 = Math.SQRT2;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const _p = { x: 0, z: 0 };
const NONE = [];

export class Navigator {
    constructor(collision) {
        this.col = collision;
        this.buckets = new Map();
    }

    /** @returns {{ points: {x,y,z}[], reached: boolean, length: number }} sem o ponto de partida */
    find(from, to, { cell = 0.4, reach = 0.6, pad = 14 } = {}) {
        this._index();
        let best = null;
        for (const r of RADIUS) {
            const run = this._search(from, to, cell, reach, pad, r);
            if (!best || run.left < best.left - 0.3) best = run;
            if (best.reached) break;
        }
        const points = this._stretch(from, best.cells, cell, best.radius);
        let length = 0;
        let a = from;
        for (const p of points) {
            length += Math.hypot(p.x - a.x, p.z - a.z);
            a = p;
        }
        return { points, reached: best.reached, length };
    }

    /** Caixas por balde de 4 m: cada célula olha só as vizinhas. */
    _index() {
        this.buckets.clear();
        for (const b of this.col.boxes) {
            if (!b.solid) continue;
            const x1 = Math.floor((b.max.x + 0.5) / BUCKET);
            const z1 = Math.floor((b.max.z + 0.5) / BUCKET);
            for (let i = Math.floor((b.min.x - 0.5) / BUCKET); i <= x1; i++) {
                for (let k = Math.floor((b.min.z - 0.5) / BUCKET); k <= z1; k++) {
                    const key = i * 4096 + k;
                    const list = this.buckets.get(key);
                    if (list) list.push(b);
                    else this.buckets.set(key, [b]);
                }
            }
        }
    }

    /** Altura dos pés em (x, z) vindo de `fromY` a `run` m dali, ou NaN se não dá para pisar. */
    _stand(x, z, fromY, run, radius) {
        const { ground, limit } = this.col;
        if (limit) {
            _p.x = x;
            _p.z = z;
            limit(_p);
            if (Math.abs(_p.x - x) + Math.abs(_p.z - z) > 0.01) return NaN;
        }
        let y = -Infinity;
        if (ground) {
            const h = ground(x, z);
            if (h === null || h - fromY > 0.06 + run * RISE) return NaN;
            y = h;
        }
        const list = this.buckets.get(Math.floor(x / BUCKET) * 4096 + Math.floor(z / BUCKET)) || NONE;
        const foot = radius * 0.6;
        for (const b of list) {
            if (b.max.y > fromY + STEP || b.max.y <= y) continue;
            if (x + foot < b.min.x || x - foot > b.max.x || z + foot < b.min.z || z - foot > b.max.z) continue;
            y = b.max.y;
        }
        if (y === -Infinity || fromY - y > DROP) return NaN;
        for (const b of list) {
            if (b.max.y - y <= STEP || b.min.y > y + BODY) continue;
            const dx = x - Math.max(b.min.x, Math.min(b.max.x, x));
            const dz = z - Math.max(b.min.z, Math.min(b.max.z, z));
            if (dx * dx + dz * dz < radius * radius) return NaN;
        }
        return y;
    }

    /** O chão entre duas células vizinhas sobe sem barranco? */
    _slope(x, z, y, dx, dz, run) {
        if (!this.col.ground) return true;
        const n = SAMPLES;
        let last = y;
        for (let i = 1; i <= n; i++) {
            const h = this.col.ground(x + (dx * i) / n, z + (dz * i) / n);
            if (h === null || h - last > 0.06 + (run / n) * RISE) return false;
            last = Math.max(h, y - DROP);
        }
        return true;
    }

    _search(from, to, cell, reach, pad, radius) {
        const spanX = Math.abs(from.x - to.x) + pad * 2;
        const spanZ = Math.abs(from.z - to.z) + pad * 2;
        while ((spanX / cell) * (spanZ / cell) > MAX_CELLS) cell *= 1.5;
        /* a grade nasce no jogador: o nó de partida cai exatamente nele */
        const ox = Math.ceil((from.x - Math.min(from.x, to.x) + pad) / cell);
        const oz = Math.ceil((from.z - Math.min(from.z, to.z) + pad) / cell);
        const w = Math.ceil(spanX / cell) + 2;
        const h = Math.ceil(spanZ / cell) + 2;
        const n = w * h;
        const cost = new Float32Array(n).fill(Infinity);
        const floor = new Float32Array(n);
        const came = new Int32Array(n).fill(-1);
        const done = new Uint8Array(n);
        const heap = new Heap();
        const px = (i) => from.x + ((i % w) - ox) * cell;
        const pz = (i) => from.z + (Math.floor(i / w) - oz) * cell;
        const left = (i) => Math.hypot(px(i) - to.x, pz(i) - to.z);

        const start = oz * w + ox;
        cost[start] = 0;
        floor[start] = from.y;
        heap.push(start, left(start));
        let best = start;
        let bestLeft = left(start);
        let reached = bestLeft <= reach;

        while (heap.size && !reached) {
            const at = heap.pop();
            if (done[at]) continue;
            done[at] = 1;
            const d = left(at);
            if (d < bestLeft) {
                bestLeft = d;
                best = at;
                if (d <= reach) {
                    reached = true;
                    break;
                }
            }
            const cx = at % w;
            const cz = Math.floor(at / w);
            const y = floor[at];
            const x = px(at);
            const z = pz(at);
            for (const [sx, sz] of DIRS) {
                const nx = cx + sx;
                const nz = cz + sz;
                if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
                const next = nz * w + nx;
                if (done[next]) continue;
                const diagonal = sx && sz;
                const run = diagonal ? cell * SQ2 : cell;
                const c = cost[at] + run;
                if (c >= cost[next]) continue;
                const ny = this._stand(x + sx * cell, z + sz * cell, y, run, radius);
                if (Number.isNaN(ny) || !this._slope(x, z, y, sx * cell, sz * cell, run)) continue;
                /* diagonal não corta quina de parede */
                if (diagonal && (Number.isNaN(this._stand(x + sx * cell, z, y, cell, radius)) ||
                    Number.isNaN(this._stand(x, z + sz * cell, y, cell, radius)))) continue;
                cost[next] = c;
                floor[next] = ny;
                came[next] = at;
                heap.push(next, c + left(next));
            }
        }

        const cells = [];
        for (let i = best; i !== start && i >= 0; i = came[i]) cells.push({ x: px(i), y: floor[i], z: pz(i) });
        cells.reverse();
        return { cells, reached, left: bestLeft, radius };
    }

    _clear(a, b, cell, radius) {
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        const steps = Math.max(1, Math.ceil(d / (cell * 0.5)));
        let y = a.y;
        for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            y = this._stand(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, y, d / steps, radius);
            if (Number.isNaN(y)) return false;
        }
        return Math.abs(y - b.y) < 0.6;
    }

    _stretch(from, cells, cell, radius) {
        const out = [];
        let anchor = from;
        for (let i = 0; i < cells.length; i++) {
            const next = cells[i + 1];
            if (next && this._clear(anchor, next, cell, radius)) continue;
            out.push(cells[i]);
            anchor = cells[i];
        }
        return out;
    }
}

/** Fila de prioridade mínima (heap binário) sobre vetores simples. */
class Heap {
    constructor() {
        this.ids = [];
        this.keys = [];
    }

    get size() {
        return this.ids.length;
    }

    push(id, key) {
        const { ids, keys } = this;
        let i = ids.length;
        while (i > 0) {
            const up = (i - 1) >> 1;
            if (keys[up] <= key) break;
            ids[i] = ids[up];
            keys[i] = keys[up];
            i = up;
        }
        ids[i] = id;
        keys[i] = key;
    }

    pop() {
        const { ids, keys } = this;
        const top = ids[0];
        const id = ids.pop();
        const key = keys.pop();
        const n = ids.length;
        if (!n) return top;
        let i = 0;
        for (;;) {
            let c = i * 2 + 1;
            if (c >= n) break;
            if (c + 1 < n && keys[c + 1] < keys[c]) c++;
            if (keys[c] >= key) break;
            ids[i] = ids[c];
            keys[i] = keys[c];
            i = c;
        }
        ids[i] = id;
        keys[i] = key;
        return top;
    }
}
