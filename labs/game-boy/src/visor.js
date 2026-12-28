// O visor: 160 × 144 pontos em 4 tons (0 = fundo claro, 3 = preto), como no aparelho de 1989.
export const LARG = 160;
export const ALT = 144;

// Letras 8 × 7 desenhadas a partir da Press Start 2P (Cody Boisclair, licença OFL): 7 bytes por letra, bit alto à esquerda.
const LETRAS = " !\"%'()*+,-./0123456789:<=>?ABCDEFGHIJKLMNOPQRSTUVWXYZ×";
const FORMAS = '00000000000000383838303000306c6c6c0000000062a4c810264a8c303030000000000c18303030180c60301818183060006c38fe386c000018187e181800000000000030300000007e0000000000000000303002040810204080384cc6c6c664381838181818187e7cc60e3c78e0fe7e0c183c06c67c1c3c6cccfe0c0cfcc0fc0606c67c3c60c0fcc6c67cfec60c1830303078c4e4789e867c7cc6c67e060c78003030003030000c18306030180c0000fe00fe00006030180c1830607cfec60c380038386cc6c6fec6c6fcc6c6fcc6c6fc3c66c0c0c0663cf8ccc6c6c6ccf8fec0c0fcc0c0fefec0c0fcc0c0c03e60c0cec6663ec6c6c6fec6c6c67e18181818187e0606060606c67cc6ccd8f0f8dcce6060606060607ec6eefed6d6c6c6c6e6f6decec6c67cc6c6c6c6c67cfcc6c6c6fcc0c07cc6c6c6decc7afcc6c6cef8dcce7cc6c07c06c67c7e181818181818c6c6c6c6c6c67cc6c6c6ee7c3810d6d6d6d6feee44c6c66c386cc6c66666663c181818fe0e1c3870e0fe00442810284400';
const GLIFOS = {};
[...LETRAS].forEach((c, i) => { GLIFOS[c] = Array.from({ length: 7 }, (_, y) => parseInt(FORMAS.substr((i * 7 + y) * 2, 2), 16)); });

// Acentos em duas linhas, com uma de respiro acima da letra. A cedilha desce.
const SINAIS = { a: [0x18, 0x30], c: [0x18, 0x24], t: [0x34, 0x58] };
const ACENTOS = { Á: 'Aa', Â: 'Ac', Ã: 'At', É: 'Ea', Ê: 'Ec', Í: 'Ia', Ó: 'Oa', Ô: 'Oc', Õ: 'Ot', Ú: 'Ua' };

/** Desenho em texto: linhas separadas por espaço ou quebra; '.' é transparente e 0 a 3 são os tons. */
export function figura(texto) {
    const linhas = texto.trim().split(/\s+/);
    const w = Math.max(...linhas.map(l => l.length)), h = linhas.length;
    const d = new Int8Array(w * h).fill(-1);
    linhas.forEach((l, y) => [...l].forEach((c, x) => { if (c !== '.') d[y * w + x] = +c; }));
    return { w, h, d };
}

export class Visor {
    constructor() {
        this.px = new Uint8Array(LARG * ALT);
        this.corte(0, 0, LARG, ALT);
    }

    corte(x, y, w, h) { this.x0 = x; this.y0 = y; this.x1 = x + w; this.y1 = y + h; }
    inteiro() { this.corte(0, 0, LARG, ALT); }
    limpa(c = 0) { this.px.fill(c); }

    ponto(x, y, c) {
        x |= 0; y |= 0;
        if (x >= this.x0 && x < this.x1 && y >= this.y0 && y < this.y1) this.px[y * LARG + x] = c;
    }

    rect(x, y, w, h, c) {
        x = Math.round(x); y = Math.round(y);
        const a = Math.max(x, this.x0), b = Math.min(x + w, this.x1);
        if (b <= a) return;
        for (let j = Math.max(y, this.y0), f = Math.min(y + h, this.y1); j < f; j++) this.px.fill(c, j * LARG + a, j * LARG + b);
    }

    moldura(x, y, w, h, c) {
        this.rect(x, y, w, 1, c); this.rect(x, y + h - 1, w, 1, c);
        this.rect(x, y, 1, h, c); this.rect(x + w - 1, y, 1, h, c);
    }

    /** Xadrez de dois tons: o meio-tom do aparelho. */
    trama(x, y, w, h, a, b) {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.ponto(x + i, y + j, (x + i + y + j) & 1 ? a : b);
    }

    linha(x0, y0, x1, y1, c) {
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
        for (let i = 0; i <= n; i++) this.ponto(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c);
    }

    disco(x, y, r, c) {
        for (let j = -r; j <= r; j++) { const m = Math.round(Math.sqrt(r * r + r * .6 - j * j)); this.rect(x - m, y + j, m * 2 + 1, 1, c); }
    }

    /** `inverte` espelha na horizontal, `vira` na vertical; `cor` pinta a figura toda de um tom só. */
    figura(f, x, y, { inverte = false, vira = false, cor = -1 } = {}) {
        x = Math.round(x); y = Math.round(y);
        for (let j = 0; j < f.h; j++) {
            const ly = y + j;
            if (ly < this.y0 || ly >= this.y1) continue;
            for (let i = 0; i < f.w; i++) {
                const lx = x + i;
                if (lx < this.x0 || lx >= this.x1) continue;
                const c = f.d[(vira ? f.h - 1 - j : j) * f.w + (inverte ? f.w - 1 - i : i)];
                if (c >= 0) this.px[ly * LARG + lx] = cor < 0 ? c : cor;
            }
        }
    }

    /** Desenha a figura em w × h pontos: é assim que o carro à frente cresce ao chegar perto. */
    escala(f, x, y, w, h, cor = -1) {
        x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
            const c = f.d[Math.floor((j + .5) * f.h / h) * f.w + Math.floor((i + .5) * f.w / w)];
            if (c >= 0) this.ponto(x + i, y + j, cor < 0 ? c : cor);
        }
    }

    texto(t, x, y, c = 3) {
        x = Math.round(x); y = Math.round(y);
        for (const letra of String(t).toUpperCase()) {
            const acento = ACENTOS[letra], g = GLIFOS[acento ? acento[0] : letra === 'Ç' ? 'C' : letra];
            if (g) for (let j = 0; j < 7; j++) for (let i = 0; i < 8; i++) if (g[j] >> (7 - i) & 1) this.ponto(x + i, y + j, c);
            if (acento) SINAIS[acento[1]].forEach((b, j) => { for (let i = 0; i < 8; i++) if (b >> (7 - i) & 1) this.ponto(x + i, y - 3 + j, c); });
            if (letra === 'Ç') { this.rect(x + 3, y + 7, 2, 1, c); this.rect(x + 2, y + 8, 2, 1, c); }
            x += 8;
        }
        return x;
    }

    centro(t, y, c = 3, x = LARG / 2) { this.texto(t, x - String(t).length * 4 + 1, y, c); }
    direita(t, x, y, c = 3) { this.texto(t, x - String(t).length * 8 + 1, y, c); }

    /** Letra dobrada com sombra, para os títulos. */
    letreiro(t, y, c = 3, sombra = 1, escala = 2) {
        const aux = this.aux ||= new Visor();
        aux.limpa(0);
        aux.texto(t, 0, 4, 1);
        const w = String(t).length * 8, x = Math.round((LARG - w * escala) / 2) + 1;
        for (const [d, cor] of [[escala > 1 ? 2 : 1, sombra], [0, c]]) {
            if (cor < 0) continue;
            for (let j = 0; j < 14; j++) for (let i = 0; i < w; i++) if (aux.px[j * LARG + i]) this.rect(x + i * escala + d, y + (j - 4) * escala + d, escala, escala, cor);
        }
    }

    /** Janela de texto com a borda dupla dos cartuchos da época. */
    janela(x, y, w, h) {
        this.rect(x, y, w, h, 3);
        this.rect(x + 1, y + 1, w - 2, h - 2, 0);
        this.moldura(x + 3, y + 3, w - 6, h - 6, 2);
        for (const [i, j] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) this.ponto(x + i, y + j, 0);
    }
}

/** Número com zeros à esquerda, do jeito dos placares antigos. */
export const zeros = (n, casas) => String(Math.max(0, Math.floor(n))).padStart(casas, '0');
