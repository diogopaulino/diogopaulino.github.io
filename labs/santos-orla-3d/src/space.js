/**
 * Mapa de ocupação: onde há matéria à altura do corpo, em células de 25 cm.
 *
 * Em vez de uma lista de caixas por objeto, cada setor varre a própria geometria assim que fica
 * pronto. Um triângulo ocupa as células que toca entre 0,4 m e 1,75 m do chão (meio-fio, degrau
 * e canteiro raso não contam; mesa, mureta, poste, estátua e parede contam):
 *   inclinado ou vertical → corte por 5 planos horizontais, cada corte vira um segmento na grade
 *   quase horizontal      → amostragem da face projetada
 * Áreas proibidas sem volume (canteiro florido, lâmina d'água, miolo de prédio) entram como
 * círculo, retângulo ou elipse cheios. A camada DAY é a do que se recolhe à noite (guarda-sol,
 * cadeira, carrinho): com `night` ligado ela deixa de barrar. Quem consulta: visitante, pedestres e quem está parado.
 */
import { SECTOR, PLATFORMS, onIsland, sectorOf, worldGroundY } from './config.js';

const CELL = 0.25;
const MARGIN = 6;            // m além das bordas do setor, para o que atravessa a emenda
// Vai até o fundo do bairro levantado. A geometria montada só é varrida até as primeiras
// quadras: dali para dentro valem os contornos dos lotes (city.js).
const Z0 = -440;
const DETAIL = -190;
const LEVELS = [0.45, 0.75, 1.05, 1.35, 1.65];
const LOW = 0.4;
const HIGH = 1.75;
const FIXED = 1;
export const DAY = 2;
const REMOVABLE = 4;
const REMOVABLE_DAY = 8;    // móvel recolhido à noite (guarda-sol, cadeira)
const ANY = FIXED | DAY | REMOVABLE | REMOVABLE_DAY;

/** Alcance curto de uma interação. A folga final permite tocar a própria peça,
 * como a madeira de um banco, sem atravessar o obstáculo diante dela. */
export function canReach(space, x, z, tx, tz, margin = 0) {
    if (!space) return true;
    const dx = tx - x, dz = tz - z;
    const distance = Math.hypot(dx, dz);
    for (let i = .14; i < distance - margin; i += .16) {
        if (space.solid(x + dx * i / distance, z + dz * i / distance, .11)) return false;
    }
    return true;
}

export class SolidMap {
    /** `box` troca o recorte do setor por outro: { width, z0, z1, top } (m; `top` = cota mais alta do chão + corpo). */
    constructor(x0, box = null) {
        this.x0 = x0 - MARGIN;
        this.z0 = box?.z0 ?? Z0;
        this.top = box?.top ?? 5.9;
        const width = box?.width ?? SECTOR;
        this.x1 = x0 + width + MARGIN;
        const deck = PLATFORMS.some((p) => p.x1 > this.x0 && p.x0 < this.x1);
        this.nx = Math.ceil((width + 2 * MARGIN) / CELL);
        this.nz = Math.ceil(((box?.z1 ?? (deck ? 520 : 250)) - this.z0) / CELL);
        this.cells = new Uint8Array(this.nx * this.nz);
        this.layer = FIXED;
        this.furniture = [];
    }

    /** Células de um móvel em separado, sem apagar um poste ou parede na mesma célula. */
    movable(x, z, halfX, halfZ, resistance, smash, day = false) {
        const i0 = Math.max(0, Math.floor((x - halfX - this.x0) / CELL));
        const i1 = Math.min(this.nx - 1, Math.floor((x + halfX - this.x0) / CELL));
        const j0 = Math.max(0, Math.floor((z - halfZ - this.z0) / CELL));
        const j1 = Math.min(this.nz - 1, Math.floor((z + halfZ - this.z0) / CELL));
        const item = { i0, i1, j0, j1, resistance, smash, bit: day ? REMOVABLE_DAY : REMOVABLE };
        this.furniture.push(item);
        this.setBroken(item, false);
        return item;
    }

    setBroken(item, broken) {
        if (item.broken === broken) return;
        item.broken = broken;
        for (let j = item.j0; j <= item.j1; j++) {
            for (let i = item.i0; i <= item.i1; i++) {
                const k = j * this.nx + i;
                if (!broken) this.cells[k] |= item.bit;
                else if (!this.furniture.some(f => !f.broken && f.bit === item.bit && f.i0 <= i && f.i1 >= i && f.j0 <= j && f.j1 >= j)) {
                    this.cells[k] &= ~item.bit;
                }
            }
        }
    }

    /** (dx, dz) é o rumo de quem bate, em metros reais; a peça cai para esse lado. */
    breakAt(x, z, r, speed, dx, dz = 0, night = false, vehicle) {
        const magnitude = Math.hypot(dx, dz);
        if (!(magnitude > 0) || !Number.isFinite(magnitude + speed)) return 0;
        dx /= magnitude;
        dz /= magnitude;
        const mask = night ? REMOVABLE : REMOVABLE | REMOVABLE_DAY;
        if (!this.hit(x, z, r, mask)) return 0;
        for (const f of this.furniture) {
            if (f.broken || speed < f.resistance || !(f.bit & mask)) continue;
            const gx = Math.max(0, this.x0 + f.i0 * CELL - x, x - this.x0 - (f.i1 + 1) * CELL);
            const gz = Math.max(0, this.z0 + f.j0 * CELL - z, z - this.z0 - (f.j1 + 1) * CELL);
            if (gx * gx + gz * gz >= r * r) continue;
            // Na borda importa a velocidade que entra na face. Um raspão
            // ao longo da grade não arranca a peça, mesmo em alta velocidade.
            const d = Math.hypot(gx, gz);
            const incoming = d > .001 ? (gx * dx * Math.sign(this.x0 + (f.i0 + f.i1 + 1) * CELL / 2 - x) +
                gz * dz * Math.sign(this.z0 + (f.j0 + f.j1 + 1) * CELL / 2 - z)) / d : 1;
            const normalSpeed = speed * Math.max(0, incoming);
            if (normalSpeed < f.resistance) continue;
            this.setBroken(f, true);
            f.smash(normalSpeed, dx, dz, x, z, vehicle);
            return f.resistance;
        }
        return 0;
    }

    // A caixa pode cruzar a divisa dentro da margem do setor. Além dela
    // perderia a colisão porque sua grade de origem não cobre o destino.
    hard(x, z, r) {
        return x - r < this.x0 || x + r > this.x1 || this.hit(x, z, r, FIXED);
    }

    mark(x, z) {
        const i = Math.floor((x - this.x0) / CELL);
        const j = Math.floor((z - this.z0) / CELL);
        if (i >= 0 && j >= 0 && i < this.nx && j < this.nz) this.cells[j * this.nx + i] |= this.layer;
    }

    /** Preenche um lote [x0, z0, x1, z1, …] por linhas. O teste de paridade
     * preserva recuos e pátios de plantas côncavas. As arestas fecham quinas finas. */
    polygon(ring) {
        let low = Infinity, high = -Infinity;
        for (let k = 0, j = ring.length - 2; k < ring.length; j = k, k += 2) {
            low = Math.min(low, ring[k + 1]);
            high = Math.max(high, ring[k + 1]);
            this.line(ring[j], ring[j + 1], ring[k], ring[k + 1]);
        }
        const from = Math.max(0, Math.floor((low - this.z0) / CELL));
        const to = Math.min(this.nz - 1, Math.floor((high - this.z0) / CELL));
        const xs = [];
        for (let j = from; j <= to; j++) {
            const z = this.z0 + CELL * (j + 0.5);
            xs.length = 0;
            for (let k = 0, i = ring.length - 2; k < ring.length; i = k, k += 2) {
                const a = ring[i + 1], b = ring[k + 1];
                if ((a > z) !== (b > z)) xs.push(ring[i] + (ring[k] - ring[i]) * (z - a) / (b - a));
            }
            xs.sort((a, b) => a - b);
            for (let k = 0; k + 1 < xs.length; k += 2) {
                const left = Math.max(0, Math.floor((xs[k] - this.x0) / CELL));
                const right = Math.min(this.nx - 1, Math.floor((xs[k + 1] - this.x0) / CELL));
                for (let i = left; i <= right; i++) this.cells[j * this.nx + i] |= this.layer;
            }
        }
    }

    /** Área cheia: { x, z, r }, { x0, x1, z0, z1 } ou { x, z, rx, rz, rot }. */
    fill(b) {
        if (b.x0 > 1e8) return;
        if (b.r !== undefined) {
            // Postes e lixeiras têm raio de 14 cm. Uma grade de amostras a cada 25 cm
            // pode cair toda fora do disco. Testa o ponto mais próximo de cada célula.
            const { x, z, r } = b;
            const i0 = Math.max(0, Math.floor((x - r - this.x0) / CELL));
            const i1 = Math.min(this.nx - 1, Math.floor((x + r - this.x0) / CELL));
            const j0 = Math.max(0, Math.floor((z - r - this.z0) / CELL));
            const j1 = Math.min(this.nz - 1, Math.floor((z + r - this.z0) / CELL));
            for (let j = j0; j <= j1; j++) {
                const cz = this.z0 + j * CELL;
                const dz = Math.max(0, cz - z, z - cz - CELL);
                for (let i = i0; i <= i1; i++) {
                    const cx = this.x0 + i * CELL;
                    const dx = Math.max(0, cx - x, x - cx - CELL);
                    if (dx * dx + dz * dz <= r * r) this.cells[j * this.nx + i] |= this.layer;
                }
            }
            return;
        }
        const R = Math.max(b.rx, b.rz);
        const [x0, x1, z0, z1] = b.x0 !== undefined ? [b.x0, b.x1, b.z0, b.z1] : [b.x - R, b.x + R, b.z - R, b.z + R];
        const c = Math.cos(b.rot || 0);
        const s = Math.sin(b.rot || 0);
        for (let x = x0; x <= x1 + CELL; x += CELL) {
            for (let z = z0; z <= z1 + CELL; z += CELL) {
                const px = Math.min(x, x1);
                const pz = Math.min(z, z1);
                if (b.rx) {
                    const dx = px - b.x;
                    const dz = pz - b.z;
                    if (((dx * c + dz * s) / b.rx) ** 2 + ((dz * c - dx * s) / b.rz) ** 2 > 1) continue;
                }
                this.mark(px, pz);
            }
        }
    }

    line(ax, az, bx, bz) {
        const n = Math.min(4000, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(bz - az)) / (CELL * 0.6)));
        for (let k = 0; k <= n; k++) this.mark(ax + ((bx - ax) * k) / (n || 1), az + ((bz - az) * k) / (n || 1));
    }

    /** Escreve na camada `layer` o que `fn` marcar. */
    on(layer, fn) {
        this.layer = layer;
        fn(this);
        this.layer = FIXED;
    }

    /** Varre uma malha; devolve o controle a cada 60 mil triângulos. */
    *scan(mesh) {
        const pos = mesh.geometry.attributes.position?.array;
        if (!pos || mesh.geometry.isInstancedBufferGeometry) return;
        const index = mesh.geometry.index?.array;
        const total = index ? index.length : pos.length / 3;
        const removable = mesh.geometry.userData?.removable;
        const count = mesh.isInstancedMesh ? mesh.count : 1;
        const v = new Float64Array(9);
        let work = 0;
        for (let k = 0; k < count; k++) {
            const e = mesh.matrixWorld.elements;
            let m = e;
            if (mesh.isInstancedMesh) {
                m = new Float64Array(16);
                const a = mesh.instanceMatrix.array;
                for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
                    let s = 0;
                    for (let q = 0; q < 4; q++) s += e[q * 4 + r] * a[k * 16 + c * 4 + q];
                    m[c * 4 + r] = s;
                }
            }
            let skip = 0;
            for (let t = 0; t < total; t += 3) {
                if (removable && t === removable[skip]?.start) {
                    t = removable[skip++].end - 3;
                    continue;
                }
                for (let c = 0; c < 3; c++) {
                    const i = (index ? index[t + c] : t + c) * 3;
                    const x = pos[i];
                    const y = pos[i + 1];
                    const z = pos[i + 2];
                    v[c * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
                    v[c * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
                    v[c * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
                }
                this.triangle(v);
                if (++work % 9000 === 0) yield;
            }
        }
    }

    triangle(v) {
        const lo = Math.min(v[1], v[4], v[7]);
        const hi = Math.max(v[1], v[4], v[7]);
        // o chão vai de −1,5 m (raso) a 4,1 m (alto das passarelas)
        if (hi < -1 || lo > this.top) return;
        const cx = (v[0] + v[3] + v[6]) / 3;
        const cz = (v[2] + v[5] + v[8]) / 3;
        if (cx < this.x0 - 30 || cx > this.x1 + 30 || cz < Math.max(this.z0, DETAIL) - 30) return;
        const g = worldGroundY(cx, cz);
        if (hi < g + LOW || lo > g + HIGH) return;
        if (hi - lo < 0.3) {
            const edge = Math.max(Math.hypot(v[3] - v[0], v[5] - v[2]), Math.hypot(v[6] - v[0], v[8] - v[2]), Math.hypot(v[6] - v[3], v[8] - v[5]));
            const n = Math.min(160, Math.max(1, Math.ceil(edge / 0.2)));
            for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
                const a = i / n;
                const b = j / n;
                const c = 1 - a - b;
                this.mark(v[0] * c + v[3] * a + v[6] * b, v[2] * c + v[5] * a + v[8] * b);
            }
            return;
        }
        for (const level of LEVELS) {
            const h = g + level;
            if (h < lo || h > hi) continue;
            let n = 0;
            let ax = 0;
            let az = 0;
            for (let i = 0; i < 3; i++) {
                const p = i * 3;
                const q = ((i + 1) % 3) * 3;
                const d0 = v[p + 1] - h;
                const d1 = v[q + 1] - h;
                if (d0 * d1 > 0 || d0 === d1) continue;
                const s = d0 / (d0 - d1);
                const x = v[p] + (v[q] - v[p]) * s;
                const z = v[p + 2] + (v[q + 2] - v[p + 2]) * s;
                if (n++) this.line(ax, az, x, z);
                ax = x;
                az = z;
            }
        }
    }

    hit(x, z, r, mask = ANY) {
        if (x + r < this.x0 || x - r > this.x1) return false;
        const i0 = Math.max(0, Math.floor((x - r - this.x0) / CELL));
        const i1 = Math.min(this.nx - 1, Math.floor((x + r - this.x0) / CELL));
        const j0 = Math.max(0, Math.floor((z - r - this.z0) / CELL));
        const j1 = Math.min(this.nz - 1, Math.floor((z + r - this.z0) / CELL));
        const r2 = r * r;
        for (let j = j0; j <= j1; j++) {
            const row = j * this.nx;
            for (let i = i0; i <= i1; i++) {
                if (!(this.cells[row + i] & mask)) continue;
                // distância até o ponto mais próximo da célula
                const cx = this.x0 + i * CELL;
                const cz = this.z0 + j * CELL;
                const dx = x < cx ? cx - x : x > cx + CELL ? x - cx - CELL : 0;
                const dz = z < cz ? cz - z : z > cz + CELL ? z - cz - CELL : 0;
                if (dx * dx + dz * dz < r2) return true;
            }
        }
        return false;
    }
}

/** Consulta sobre os setores montados: `solid(x, z, r)` em coordenadas reais. */
export function createSpace(loaded) {
    return {
        night: false,
        /** Mapa da ilha, fora dos setores da orla (palmas.js). */
        island: null,
        solid(x, z, r) {
            if (onIsland(z)) return !!this.island?.hit(x, z, r);
            const c = sectorOf(x);
            const mask = this.night ? FIXED | REMOVABLE : ANY;
            for (let i = c - 1; i <= c + 1; i++) {
                const map = loaded.get(i)?.space;
                if (map && map.hit(x, z, r, mask)) return true;
            }
            return false;
        },
        breakAt(x, z, r, speed, dx, dz = 0, vehicle) {
            const c = sectorOf(x);
            for (let i = c - 1; i <= c + 1; i++) {
                const cost = loaded.get(i)?.space?.breakAt(x, z, r, speed, dx, dz, this.night, vehicle);
                if (cost) return cost;
            }
            return 0;
        },
        /** Ponto livre mais próximo a até `reach` m, ou null. */
        nearest(x, z, r, reach = 2.5) {
            if (!this.solid(x, z, r)) return [x, z];
            for (let d = 0.4; d <= reach; d += 0.4) {
                for (let k = 0; k < 10; k++) {
                    const a = k * 0.6283 + d;
                    const px = x + Math.cos(a) * d;
                    const pz = z + Math.sin(a) * d;
                    if (!this.solid(px, pz, r)) return [px, pz];
                }
            }
            return null;
        }
    };
}

/** Planta de um carro em qualquer rumo: retângulo alinhado que o contém e a caixa orientada. */
export function outline(b, c) {
    b.car = c.kind === undefined ? null : c;
    b.x = c.x;
    b.z = c.z;
    b.s = Math.sin(c.yaw);
    b.c = Math.cos(c.yaw);
    b.hl = c.len / 2;
    b.hw = c.wid / 2;
    const hx = Math.abs(b.s) * b.hl + Math.abs(b.c) * b.hw;
    const hz = Math.abs(b.c) * b.hl + Math.abs(b.s) * b.hw;
    b.x0 = c.x - hx;
    b.x1 = c.x + hx;
    b.z0 = c.z - hz;
    b.z1 = c.z + hz;
}

/** O disco (x, z, r) encosta no obstáculo: círculo, retângulo ou caixa orientada. */
export function covers(b, x, z, r) {
    if (b.r) return (x - b.x) ** 2 + (z - b.z) ** 2 < (b.r + r) ** 2;
    if (x <= b.x0 - r || x >= b.x1 + r || z <= b.z0 - r || z >= b.z1 + r) return false;
    if (!b.hl) return true;
    const dx = x - b.x, dz = z - b.z;
    const u = Math.max(0, Math.abs(dx * b.s + dz * b.c) - b.hl);
    const w = Math.max(0, Math.abs(dx * b.c - dz * b.s) - b.hw);
    return u * u + w * w < r * r;
}
