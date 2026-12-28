// Simulador de circuito por análise nodal modificada (método DK).
//
// Cada pedal analógico é descrito pela própria lista de componentes: resistores,
// capacitores, indutores, amplificadores operacionais e, no máximo, um elemento
// não linear (o par de diodos). Pela regra do trapézio, cada capacitor vira um
// resistor com memória, e a malha é resolvida de uma vez quando um botão gira.
//
// Por amostra, com x = memórias e u = entrada:
//   p  = G·x + Gu·u             tensão que a malha impõe ao diodo sem corrente
//   v  = p − K·i(v)             equação do diodo, já resolvida na tabela p → i
//   x' = A·x + B·u + C·i        memórias
//   y  = D·x + E·u + F·i        saída

const THERMAL = .02585;
const HALF = 1024;          // pontos da tabela para cada polaridade
const KNEE = .05;           // volts: abaixo disso a tabela é praticamente linear
const RANGE = 400;          // volts: teto da tensão imposta pela malha
const SCALE = HALF / Math.asinh(RANGE / KNEE);

// Is (A) e fator de emissão de cada família de diodo.
export const DIODES = {
    silicon: { is: 2.52e-9, n: 1.752 },
    germanium: { is: 2e-6, n: 1.35 },
    led: { is: 2.6e-15, n: 2.2 }
};

export class Circuit {
    // Lista de componentes: [tipo, nó, nó, valor]. O nó 0 é o terra; 'in' e 'out'
    // são a entrada e a saída. O valor pode ser uma função dos botões.
    //   R, C, L   ohm, farad, henry
    //   O         op-amp ideal: ['O', nó+, nó−, nó de saída]
    //   E         fonte controlada: ['E', nó de controle, nó de saída, ganho]
    //   D         diodos: ['D', nó+, nó−, { is, n, up, down }], up/down = em série
    constructor(parts, fs) {
        this.fs = fs;
        const names = new Map([[0, 0], ['in', 1], ['out', 2]]);
        const node = name => {
            if (!names.has(name)) names.set(name, names.size);
            return names.get(name);
        };
        this.list = parts.map(([type, a, b, value]) => type === 'O'
            ? { type, a: node(a), b: node(b), out: node(value) }
            : type === 'E' ? { type, a: node(a), out: node(b), value }
                : { type, a: node(a), b: node(b), value, g: 0 });
        this.nodes = names.size - 1;
        this.memory = this.list.filter(p => p.type === 'C' || p.type === 'L');
        this.sources = this.list.filter(p => p.type === 'O' || p.type === 'E');
        this.diode = this.list.find(p => p.type === 'D');
        const m = this.memory.length;
        for (const name of ['x', 'y', 'B', 'C', 'D', 'G']) this[name] = new Float64Array(m);
        this.A = new Float64Array(m * m);
        this.E = this.F = this.Gu = this.K = 0;
        this.size = this.nodes + 1 + this.sources.length;
        this.matrix = new Float64Array(this.size * this.size);
        this.rhs = new Float64Array(this.size * (m + 2));
        this.table = new Float64Array(2 * HALF + 1);
        this.solvedK = NaN;
    }

    clear() { this.x.fill(0); }

    build(knobs) {
        const { size, matrix: a, rhs, memory, sources, nodes, diode } = this, m = memory.length, cols = m + 2;
        const value = p => typeof p.value === 'function' ? p.value(knobs) : p.value;
        a.fill(0); rhs.fill(0);
        for (const p of this.list) {
            if (p.type === 'R') p.g = 1 / Math.max(value(p), .1);
            else if (p.type === 'C') p.g = 2 * value(p) * this.fs;
            else if (p.type === 'L') p.g = 1 / (2 * value(p) * this.fs);
            else continue;
            const i = p.a - 1, j = p.b - 1;
            if (p.a) a[i * size + i] += p.g;
            if (p.b) a[j * size + j] += p.g;
            if (p.a && p.b) { a[i * size + j] -= p.g; a[j * size + i] -= p.g; }
        }
        // A entrada e as fontes controladas ocupam linhas extras do sistema.
        a[nodes] = 1; a[nodes * size] = 1; rhs[nodes * cols + m] = 1;
        sources.forEach((p, i) => {
            const r = nodes + 1 + i;
            a[(p.out - 1) * size + r] = 1;
            if (p.type === 'O') {
                if (p.a) a[r * size + p.a - 1] += 1;
                if (p.b) a[r * size + p.b - 1] -= 1;
            } else {
                a[r * size + p.out - 1] += 1;
                a[r * size + p.a - 1] -= value(p);
            }
        });
        const inject = (p, c, sign) => {
            if (p.a) rhs[(p.a - 1) * cols + c] += sign;
            if (p.b) rhs[(p.b - 1) * cols + c] -= sign;
        };
        memory.forEach((p, i) => inject(p, i, 1));
        if (diode) inject(diode, m + 1, -1);
        this.solve(a, rhs, size, cols);

        const volt = (p, c) => (p.a ? rhs[(p.a - 1) * cols + c] : 0) - (p.b ? rhs[(p.b - 1) * cols + c] : 0);
        // Capacitor: s' = 2g·v − s. Indutor: s' = s − 2g·v.
        memory.forEach((p, i) => {
            const k = p.type === 'C' ? 2 * p.g : -2 * p.g, keep = p.type === 'C' ? -1 : 1;
            for (let j = 0; j < m; j++) this.A[i * m + j] = k * volt(p, j) + (i === j ? keep : 0);
            this.B[i] = k * volt(p, m);
            this.C[i] = k * volt(p, m + 1);
        });
        const out = { a: 2, b: 0 };
        for (let j = 0; j < m; j++) this.D[j] = volt(out, j);
        this.E = volt(out, m); this.F = volt(out, m + 1);
        if (diode) {
            for (let j = 0; j < m; j++) this.G[j] = volt(diode, j);
            this.Gu = volt(diode, m);
            this.K = -volt(diode, m + 1);
            if (this.K !== this.solvedK) this.tabulate(value(diode));
        }
        return this;
    }

    // Gauss-Jordan com pivô parcial, com todas as colunas de uma vez.
    solve(a, b, n, cols) {
        const swap = (t, w, r, s) => { for (let k = 0; k < w; k++) { const v = t[r * w + k]; t[r * w + k] = t[s * w + k]; t[s * w + k] = v; } };
        for (let c = 0; c < n; c++) {
            let best = c;
            for (let r = c + 1; r < n; r++) if (Math.abs(a[r * n + c]) > Math.abs(a[best * n + c])) best = r;
            if (best !== c) { swap(a, n, c, best); swap(b, cols, c, best); }
            const d = 1 / a[c * n + c];
            for (let k = c; k < n; k++) a[c * n + k] *= d;
            for (let k = 0; k < cols; k++) b[c * cols + k] *= d;
            for (let r = 0; r < n; r++) {
                const f = r === c ? 0 : a[r * n + c];
                if (!f) continue;
                for (let k = c; k < n; k++) a[r * n + k] -= f * a[c * n + k];
                for (let k = 0; k < cols; k++) b[r * cols + k] -= f * b[c * cols + k];
            }
        }
    }

    // Resolve v + K·i(v) = p por Newton, partindo do ponto vizinho. A escala em
    // asinh concentra pontos no joelho do diodo.
    tabulate({ is, n, up = 1, down = 1 }) {
        const { K, table } = this, vu = n * THERMAL * up, vd = n * THERMAL * down;
        this.solvedK = K;
        for (const dir of [1, -1]) {
            const vt = dir > 0 ? vu : vd, vo = dir > 0 ? vd : vu;
            let v = 0;
            for (let k = 0; k <= HALF; k++) {
                const p = KNEE * Math.sinh(k / SCALE);
                for (let it = 0; it < 60; it++) {
                    const e = Math.exp(v / vt), r = Math.exp(-v / vo);
                    const f = v + K * is * (e - r) - p, step = f / (1 + K * is * (e / vt + r / vo));
                    v -= Math.max(step, -2 * vt);
                    if (Math.abs(step) < 1e-9) break;
                }
                table[HALF + dir * k] = dir * (p - v) / K;
            }
        }
    }

    tick(u) {
        const { x, y, A, B, C, D, G, table } = this, m = x.length;
        let i = 0;
        if (this.diode) {
            let p = this.Gu * u;
            for (let j = 0; j < m; j++) p += G[j] * x[j];
            let t = HALF + SCALE * Math.asinh(p / KNEE);
            t = t < 0 ? 0 : t > 2 * HALF - .001 ? 2 * HALF - .001 : t;
            const k = t | 0;
            i = table[k] + (t - k) * (table[k + 1] - table[k]);
        }
        let out = this.E * u + this.F * i;
        for (let j = 0; j < m; j++) out += D[j] * x[j];
        for (let r = 0, o = 0; r < m; r++) {
            let s = B[r] * u + C[r] * i;
            for (let c = 0; c < m; c++, o++) s += A[o] * x[c];
            y[r] = s;
        }
        for (let r = 0; r < m; r++) x[r] = y[r];
        return out;
    }
}
