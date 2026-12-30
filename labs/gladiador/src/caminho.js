/**
 * Gladiador · traçado, relevo e zonas de cultivo.
 *
 * Eixos: z avança pela estrada (0 → COMPRIMENTO), x cruza o vale, y é altura, tudo em metros.
 *
 *   eixo da estrada    c(z) = 15·sen(0,0105z) + 6·sen(0,026z + 1,3)
 *   perfil da estrada  h(z) = spline suave pelos pontos PERFIL (rampa máxima ~7 %)
 *   relevo             H(x,z) = h(z) + S(d)·[C(x,z) − h(z)·k] − vala(d)
 *                      d = |x − c(z)|, S sobe de 0 (d = 9 m) a 1 (d = 130 m)
 *   colinas            C = soma de senos longos + fBm, como as argilas do Val d'Orcia
 *   ribeirão           uma faixa plana corta o vale em z = RIO; o leito desce 2,6 m
 */
import { clamp, fbm2, lerp, noise2, smoothstep } from '../../shared/gfx/core.js';

export const COMPRIMENTO = 900;
export const RIO = 560;
export const MEIA_PISTA = 2.05;
export const NIVEL_AGUA = -2.35;

const PERFIL = [[-120, 1], [0, 2], [70, 4.5], [140, 7], [240, 9.5], [320, 12], [400, 10], [470, 5.5], [525, 1.2], [560, 0], [595, 1], [660, 7], [740, 13], [820, 19], [880, 22], [930, 22.4], [1100, 24]];
const TANGENTES = PERFIL.map(([z, y], i) => {
    if (i === 0 || i === PERFIL.length - 1) return 0;
    const [za, ya] = PERFIL[i - 1];
    const [zb, yb] = PERFIL[i + 1];
    const a = (y - ya) / (z - za);
    const b = (yb - y) / (zb - z);
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
});

export const eixo = z => 15 * Math.sin(z * 0.0105) + 6 * Math.sin(z * 0.026 + 1.3) - 5.8;
export const rumo = z => Math.atan(0.1575 * Math.cos(z * 0.0105) + 0.156 * Math.cos(z * 0.026 + 1.3));

/** Hermite monótona por partes: sem ondulação entre os pontos do perfil. */
export function perfil(z) {
    let i = 1;
    while (i < PERFIL.length - 1 && PERFIL[i][0] < z) i++;
    const [z0, y0] = PERFIL[i - 1];
    const [z1, y1] = PERFIL[i];
    const l = z1 - z0;
    const t = clamp((z - z0) / l);
    const m0 = TANGENTES[i - 1] * l;
    const m1 = TANGENTES[i] * l;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1;
}

/** Centro do ribeirão em cada x. */
export const leito = x => RIO + 0.16 * x + 9 * Math.sin(x * 0.028) - 9 * Math.sin(eixo(RIO) * 0.028) - 0.16 * eixo(RIO);
/** Tangente da corrente no plano XZ, antes da normalização. */
export const curvaLeito = x => 0.16 + 0.252 * Math.cos(x * 0.028);

function colinas(x, z) {
    const a = 15 * Math.sin(x * 0.0125 + 0.7) * Math.cos(z * 0.0082 + 0.3);
    const b = 10 * Math.sin(x * 0.0061 - z * 0.0104 + 2.1);
    const c = (fbm2(x * 0.0085 + 40, z * 0.0085 + 40, 4, 0, 11) - 0.5) * 22;
    const longe = smoothstep(260, 1500, Math.hypot(x, z - 450));
    return a + b + c + 6 + longe * (55 * fbm2(x * 0.0016 + 9, z * 0.0016 + 9, 4, 0, 5) + 28);
}

export function altura(x, z) {
    const zc = clamp(z, -120, 1100);
    const d = Math.abs(x - eixo(zc));
    const h = perfil(z);
    const s = smoothstep(9, 130, d);
    let y = h;
    if (s > 0) y += s * (colinas(x, z) - h * 0.35);
    // talude: valas rasas nas duas bordas e a terra subindo de leve depois delas
    y -= 0.30 * Math.exp(-(((d - 3.5) / 0.75) ** 2));
    y += (noise2(x * 0.55, z * 0.55, 0, 3) - 0.5) * 0.16 * smoothstep(2.6, 4.5, d);
    // várzea e leito do ribeirão
    const r = Math.abs(z - leito(x));
    const varzea = 1 - smoothstep(16, 95, r);
    y = lerp(y, -0.55 + 0.5 * noise2(x * 0.05, z * 0.05, 0, 8), varzea * smoothstep(5, 26, d));
    const fundo = 1 - smoothstep(3.2, 9.5, r + (noise2(x * 0.22, z * 0.22, 0, 21) - 0.5) * 2.4);
    y = lerp(y, -3.2, fundo);
    return y;
}

/** Altura em que se pisa: tampo das pedras na pista (com o arco da ponte) e terra fora dela. */
export function piso(x, z) {
    const d = Math.abs(x - eixo(z));
    const pista = tabuleiro(z) + abaulamento(d) + 0.052;
    return d < MEIA_PISTA ? pista : lerp(pista, altura(x, z), smoothstep(MEIA_PISTA, MEIA_PISTA + 0.5, d));
}

/** Caimento para a vala e perfil médio dos sulcos nas duas faixas de rodagem. */
export function abaulamento(u) {
    const d = Math.abs(u);
    const sulco = Math.exp(-(((d - 0.72) / 0.20) ** 2));
    return -0.044 * (Math.min(d, MEIA_PISTA) / MEIA_PISTA) ** 2 - 0.016 * sulco;
}

/** A ponte faz um lombo de 0,55 m sobre o ribeirão. */
export const PONTE = { z0: RIO - 13, z1: RIO + 13 };
export function tabuleiro(z) {
    return perfil(z) + 0.55 * Math.exp(-(((z - RIO) / 7.5) ** 2));
}

/**
 * Peso de cada cobertura (0–1) em (z, d), d medido da borda da pista.
 * A ordem das zonas segue a viagem: necrópole, trigal, ciprestes, papoulas, ribeirão, olival, casa.
 */
const faixa = (z, a, b, m = 14) => smoothstep(a - m, a + m, z) * (1 - smoothstep(b - m, b + m, z));
export function cobertura(x, z) {
    const lado = x - eixo(z);
    const d = Math.abs(lado);
    const agua = Math.abs(z - leito(x));
    const seco = smoothstep(7, 13, agua);
    const borda = noise2(x * 0.13, z * 0.13, 0, 41);
    const trigo = Math.max(
        faixa(z, 112, 262, 5) * smoothstep(5.2, 5.9, d + borda),
        faixa(z, 268, 410, 6) * smoothstep(17, 18.5, d + borda),
        faixa(z, 770, 868, 6) * smoothstep(6.0, 6.8, d + borda) * (lado > 0 ? 1 : 0)
    ) * seco;
    const papoula = Math.max(
        faixa(z, 408, 520, 18) * smoothstep(3.6, 5, d) * smoothstep(0.38, 0.62, noise2(x * 0.09, z * 0.09, 0, 61)),
        faixa(z, 60, 270, 10) * (1 - smoothstep(5.4, 7.2, d)) * smoothstep(3.6, 4.2, d) * smoothstep(0.62, 0.75, borda) * 0.7
    ) * seco;
    const giesta = Math.max(
        faixa(z, 425, 540, 14) * smoothstep(5, 8, d) * smoothstep(0.60, 0.72, noise2(x * 0.12 + 9, z * 0.12, 0, 71)),
        faixa(z, 20, 110, 14) * smoothstep(7, 10, d) * smoothstep(0.68, 0.8, noise2(x * 0.12 + 9, z * 0.12, 0, 71))
    ) * seco;
    const olival = faixa(z, 610, 765, 8) * smoothstep(6, 8, d);
    const touceiras = noise2(x * 0.22 + z * 0.08, z * 0.21, 0, 748);
    const talude = smoothstep(MEIA_PISTA + 0.18, 3.35 + 0.25 * borda, d);
    const terreiro = faixa(z, 868, 901, 5) * smoothstep(5.4, 8.1, lado);
    const capim = (1 - trigo) * talude * smoothstep(4.2, 6.5, agua) * (0.43 + 0.55 * smoothstep(0.28, 0.72, touceiras)) * (1 - 0.43 * olival) * (1 - terreiro * 0.96);
    const vale = noise2(x * 0.037 + 15, z * 0.036, 0, 91);
    const verde = Math.max(1 - smoothstep(13, 52, agua), 0.46 * faixa(z, 420, 540, 30), (0.24 + 0.44 * vale) * faixa(z, -200, 105, 30), 0.39 * vale);
    return { trigo, papoula, giesta, capim, olival, verde };
}
