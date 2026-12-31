/**
 * Quiosques da orla no padrão atual da Prefeitura: módulo de concreto com dois quiosques.
 *
 * MEDIDA / FOTO
 *   - Conta oficial: 30 módulos = 60 quiosques; canal 1 = 5, canal 2 = 8, canal 4 = 3, canal 5 = 3.
 *   - Desenho pelas fotos: laje plana de concreto com beiral largo e testeira inclinada, pernas
 *     brancas em "A" nas pontas, balcão de ripas castanhas com filetes de alumínio e tampo de
 *     granito, parede de pastilha, testeira colorida com o nome, mesas dobráveis de madeira.
 *   - Nomes: Overture Maps (places), filtrados na faixa do jardim, na ordem em que aparecem
 *     ao longo da orla. Cada grupo entrega seus nomes aos balcões de oeste a leste.
 *
 * ESTIMATIVA
 *   - Os 11 módulos sem conta por canal (canal 3 = 4, Embaré = 4, canal 6 = 3) seguem a
 *     quantidade de nomes que a base traz em cada trecho.
 *   - O balcão exato de cada nome dentro do grupo, a cor de cada testeira e os quiosques sem
 *     nome na base, que ficam com letreiro genérico.
 */
import * as THREE from 'three';
import { surf, steel, glass, lit, cloth } from './batch.js';

/** Grupos de oeste a leste: canal de referência (ou `s` do mapa), módulos e nomes conhecidos. */
export const KIOSK_GROUPS = [
    { canal: 0, modules: 5, names: ['Edenilson Coco', 'Oásis Lanches', 'Quiosque do Elias', 'Helena Lanches', 'Quiosque Galera', 'Ki Lanches'] },
    { canal: 1, modules: 8, names: ['Milk Shake Mix', 'Diferente Rei das Porções', 'Espetaria da Praia', 'Sandubão', 'Romildo Lanches', 'Quiosque do Marcão', 'Leão do Mar', 'Quiosque Antuérpia', 'Quiosque Apetite', 'Pó-Pi-Di'] },
    { canal: 2, modules: 4, names: ['Coco Itabaiana', 'Chopp Estiva', 'Estiva Club', 'Pakka Lanches', 'Point 3 Lanches', 'Cristina Paladar', 'Yügin', 'Quiosque Itabaiana'] },
    { canal: 3, modules: 3, mapped: [[3740, 39]], pin: 'D’boa', names: ['D’boa', 'Fure Lanches', 'Quiosque do Pastel', 'Ponto dos Shakes', 'Mexicano do Farol', 'Quiosque Burgman'] },
    { s: 3848, modules: 4, mapped: [[3817, 43], [3860, 42]], names: ['Boteco Burgman', 'Paladar Lanches', 'Paullus Lanches', 'Quiosque Berggren', 'Tropeço Lanches', 'Quiosque do Chopp', 'Denis Lanches', 'Wilmar Lanches'] },
    { canal: 4, modules: 3, names: ['Arlindo Lanches', 'Quiosque Burgman', 'Edson Lanches'] },
    { canal: 5, modules: 3, names: ['Zé do Coco', 'Romildo Lanches', 'Romildo Sensação', 'Coco Água da Fonte', 'Coco Gelado'] }
];
const GENERIC = ['Água de Coco', 'Lanches e Porções', 'Pastel e Caldo de Cana', 'Açaí e Sucos'];

/** Cores da testeira: [fundo, letra]. As marcadas saem das fotos; as demais giram pela lista. */
const KNOWN = { Burgman: ['#142a55', '#ffffff'], Tropeço: ['#17130f', '#f2a51d'], Coco: ['#1f7a46', '#fff6d8'], Sandubão: ['#b3221f', '#ffe04a'] };
const PALETTE = [['#7b1f2f', '#fff1d6'], ['#0f5c7a', '#ffffff'], ['#d9781c', '#fffaf0'], ['#5a2468', '#c8e23c'], ['#23622f', '#ffe9a8'], ['#a81e22', '#ffffff'], ['#1d3f8a', '#ffd94a'], ['#e0b11f', '#3a1c10']];

/** Letreiros dos módulos de um grupo: dois por módulo, de oeste a leste. */
export function kioskNames(group) {
    const slots = group.modules * 2;
    return Array.from({ length: slots }, (_, k) => group.names[k] || GENERIC[(k + group.modules) % GENERIC.length]);
}

const colorsOf = (name) => {
    for (const key in KNOWN) if (name.includes(key)) return KNOWN[key];
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return PALETTE[h % PALETTE.length];
};

/** Testeira com o nome, em 3,9 × 0,6 m. */
export function kioskSign(batch, name) {
    const [bg, fg] = colorsOf(name);
    return batch.sign(312, 48, 3.9, 0.6, (g, w, h) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        g.fillStyle = fg;
        g.fillRect(0, h - 4, w, 2);
        let size = 34;
        do g.font = `italic 700 ${size}px Georgia, 'Times New Roman', serif`; while (g.measureText(name).width > w - 26 && --size > 14);
        g.fillText(name, w / 2, h / 2);
    }, { glow: 3, key: `quiosque:${name}` });
}
export const kioskTint = (name) => new THREE.Color(colorsOf(name)[0]).getHex();

/** Centro das mesas dobráveis (4 cadeiras cada), no referencial do módulo. */
export const KIOSK_TABLES = [[-3.5, 4.5], [0, 4.9], [3.5, 4.5], [6.2, 1.5]];
/** Meio balcão: distância do centro do módulo ao centro de cada quiosque. */
export const KIOSK_BAY = 2.3;

/**
 * Peças de um módulo (sem letreiro e sem a cor da testeira), com a frente em +z.
 * Vão: laje de 10,4 × 6,2 m a 3 m do piso; cada quiosque ocupa 4,1 × 3 m (12 m²).
 */
export function kioskParts(P) {
    const CONC = 0xe9e4d8;
    const RIB = 0x74301f;
    const ALU = 0xc3c7c8;
    const GRANITE = 0x2b2a2c;
    const TEAK = 0xa9672f;
    const parts = [
        // piso de concreto com junta de pedra portuguesa escura
        P.cyl(7.6, 7.6, 0.07, 0, 0.04, 0, 0xc9c4b8, 14),
        P.box(11.5, 0.012, 0.3, 0, 0.082, 3.15, 0x8c877c),
        // laje, testeira inclinada e caixas de exaustão
        P.box(10.4, 0.2, 6.2, 0, 3.16, 0, CONC),
        P.box(10.6, 0.46, 0.1, 0, 3.2, 3.16, CONC, 0, 0.32), P.box(10.6, 0.46, 0.1, 0, 3.2, -3.16, CONC, 0, -0.32),
        P.box(0.1, 0.46, 6.4, 5.26, 3.2, 0, CONC, 0, 0, 0.32), P.box(0.1, 0.46, 6.4, -5.26, 3.2, 0, CONC, 0, 0, -0.32),
        P.box(0.95, 0.75, 0.8, -1.9, 3.62, -0.5, 0xf1ede3), P.box(1.15, 0.1, 1.0, -1.9, 4.05, -0.5, CONC),
        P.box(0.8, 0.6, 0.7, 2.1, 3.55, -0.7, 0xf1ede3), P.box(1.0, 0.1, 0.9, 2.1, 3.9, -0.7, CONC),
        // caixa de serviço entre os dois balcões
        P.box(0.5, 3.0, 3.0, 0, 1.56, -0.1, 0xefebe1),
        P.box(9.2, 3.0, 0.14, 0, 1.56, -1.65, 0xefebe1),
        lit(P.box(8.8, 0.05, 1.7, 0, 3.03, 0.4, 0xfff2d8), 7),
        lit(P.box(9.4, 0.04, 0.12, 0, 3.02, 2.6, 0xfff2d8), 8)
    ];
    // mãos-francesas do beiral
    for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) parts.push(P.box(0.09, 0.2, 1.5, k * 1.2, 2.98, s * 2.25, 0xdcd6c8, 0, s * 0.1));
    // pernas brancas em A nas duas pontas
    for (const x of [-5.0, 5.0]) for (const s of [-1, 1]) {
        const len = Math.hypot(3.1, 2.25);
        parts.push(P.box(0.34, len, 0.6, x, 1.55, s * 1.55, 0xf4f1e9, 0, -s * Math.atan2(2.25, 3.1)));
    }
    for (const u of [-1, 1]) {
        const cx = u * KIOSK_BAY;
        const W = 4.1;
        const F = 1.45;      // plano do balcão da frente
        const side = cx + u * W / 2;
        // balcão em L: frente e lado de fora, de ripas com filete de alumínio
        parts.push(P.box(W, 1.02, 0.16, cx, 0.58, F, RIB), P.box(0.16, 1.02, 2.0, side, 0.58, F - 0.95, RIB));
        for (let k = 0; k < 5; k++) {
            const y = 0.2 + k * 0.2;
            parts.push(steel(P.box(W + 0.02, 0.05, 0.03, cx, y, F + 0.085, ALU), 0.45), steel(P.box(0.03, 0.05, 2.02, side + u * 0.085, y, F - 0.95, ALU), 0.45));
        }
        parts.push(surf(P.box(W + 0.3, 0.06, 0.52, cx, 1.12, F + 0.04, GRANITE), 0.18), surf(P.box(0.5, 0.06, 2.1, side, 1.12, F - 0.9, GRANITE), 0.18));
        // pastilha no fundo, prateleiras com garrafas, geladeira acesa e cardápio
        parts.push(surf(P.box(W, 1.75, 0.05, cx, 2.05, -1.55, u < 0 ? 0x3c78ae : 0x3f8a63), 0.25));
        for (const y of [1.7, 2.2]) {
            parts.push(P.box(1.9, 0.05, 0.3, cx - u * 0.8, y, -1.38, 0xd8d4c9));
            for (let k = 0; k < 9; k++) parts.push(surf(P.cyl(0.04, 0.045, 0.26, cx - u * 0.8 - 0.8 + k * 0.2, y + 0.15, -1.38, [0x2c6a3a, 0xc23a24, 0xe2a12c, 0x3b2317, 0xdfe6e4][(k + (u > 0 ? 2 : 0)) % 5], 6), 0.12));
        }
        parts.push(lit(P.box(0.72, 1.75, 0.55, cx + u * 1.1, 1.0, -1.25, 0xdfeef6), 3, 0.12), P.box(0.76, 0.3, 0.57, cx + u * 1.1, 2.0, -1.25, 0xc5261f));
        for (let k = 0; k < 3; k++) parts.push(P.box(0.62, 0.24, 0.03, cx + u * 1.1, 0.55 + k * 0.45, -0.96, [0xc9281f, 0xe89b20, 0x2d8b4c][k]));
        parts.push(lit(P.box(1.5, 0.42, 0.05, cx - u * 0.6, 2.72, -1.5, 0xf2b832), 2.4));
        // montantes e bandeira dos vidros de correr
        for (const x of [-W / 2, -W / 6, W / 6, W / 2]) parts.push(steel(P.box(0.04, 1.35, 0.04, cx + x, 1.82, F, 0xe6e8e8), 0.4));
        parts.push(steel(P.box(W, 0.05, 0.05, cx, 2.48, F, 0xe6e8e8), 0.4));
        for (const x of [-W / 3, W / 3]) parts.push(glass(P.box(W / 3 - 0.06, 0.02, 0.02, cx + x, 1.17, F, 0xa9c6cc)));
        // mercadoria no balcão: cocos verdes, máquina de suco, porta-canudo
        for (let k = 0; k < 4; k++) parts.push(P.sphere(0.13, cx - u * 1.5 + u * k * 0.27, 1.28, F + 0.05, 0x5f8f3b, 1, 1.12, 1, 7, 5));
        parts.push(P.box(0.3, 0.42, 0.28, cx + u * 0.6, 1.36, F - 0.1, 0xe7e4dc), surf(P.box(0.24, 0.24, 0.2, cx + u * 0.6, 1.62, F - 0.1, 0xe88a1c), 0.1));
        // bancos altos de madeira
        for (const x of [-1.2, 0, 1.2]) {
            parts.push(P.cyl(0.18, 0.18, 0.05, cx + x, 0.76, F + 0.62, TEAK, 8));
            for (const [dx, dz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) parts.push(P.box(0.035, 0.72, 0.035, cx + x + dx, 0.4, F + 0.62 + dz, 0x6b3d1e));
        }
        // fundos: porta e exaustor
        parts.push(P.box(0.85, 2.1, 0.05, cx + u * 1.1, 1.12, -1.74, 0x9fb0b6), P.box(1.3, 0.5, 0.05, cx - u * 0.7, 2.1, -1.74, 0x5b6d74));
    }
    // mesas dobráveis de ripa e quatro cadeiras
    KIOSK_TABLES.forEach(([tx, tz], i) => {
        const accent = [0x2aa39a, 0xe3b52a, 0x2aa39a, 0xc8432c][i];
        parts.push(P.box(0.74, 0.035, 0.74, tx, 0.75, tz, TEAK), P.box(0.78, 0.04, 0.12, tx, 0.752, tz - 0.34, accent), P.box(0.78, 0.04, 0.12, tx, 0.752, tz + 0.34, accent));
        for (const s of [-1, 1]) for (const r of [-0.6, 0.6]) parts.push(P.box(0.04, 0.95, 0.05, tx + s * 0.3, 0.38, tz, 0x7a4420, 0, r));
        parts.push(surf(P.cyl(0.035, 0.035, 0.24, tx + 0.14, 0.89, tz + 0.08, 0x5b3213, 6), 0.1), P.sphere(0.1, tx - 0.16, 0.86, tz - 0.1, 0x5f8f3b, 1, 1.1, 1, 7, 5));
        for (let c = 0; c < 4; c++) {
            const a = (c / 4) * Math.PI * 2 + 0.6;
            const px = tx + Math.cos(a) * 0.82;
            const pz = tz + Math.sin(a) * 0.82;
            parts.push(P.box(0.4, 0.035, 0.38, px, 0.44, pz, TEAK, -a));
            for (const y of [0.62, 0.8]) parts.push(P.box(0.4, 0.1, 0.025, px + Math.cos(a) * 0.2, y, pz + Math.sin(a) * 0.2, y > 0.7 ? accent : TEAK, -a + Math.PI / 2));
            for (const s of [-0.17, 0.17]) {
                const lx = px - Math.sin(a) * s;
                const lz = pz + Math.cos(a) * s;
                parts.push(P.box(0.035, 0.88, 0.035, lx + Math.cos(a) * 0.15, 0.44, lz + Math.sin(a) * 0.15, 0x6b3d1e), P.box(0.035, 0.44, 0.035, lx - Math.cos(a) * 0.15, 0.22, lz - Math.sin(a) * 0.15, 0x6b3d1e));
            }
        }
    });
    // lona clara esticada da ponta leste sobre a mesa de lado
    parts.push(cloth(P.box(2.6, 0.03, 3.2, 6.6, 2.82, 1.5, 0xf0ede4, 0, 0, -0.12)));
    for (const z of [0.05, 2.95]) parts.push(steel(P.cyl(0.025, 0.025, 2.6, 7.75, 1.35, z, 0xb9bec1, 5)));
    // mesa fixa de granito com dois bancos, do lado oeste
    parts.push(surf(P.box(1.5, 0.08, 0.75, -6.3, 0.76, 1.4, 0x8f9194), 0.3), P.box(0.3, 0.72, 0.5, -6.3, 0.38, 1.4, 0xa9a69e));
    for (const dz of [-0.72, 0.72]) parts.push(surf(P.box(1.4, 0.07, 0.32, -6.3, 0.46, 1.4 + dz, 0x8f9194), 0.3), P.box(0.25, 0.42, 0.24, -6.3, 0.22, 1.4 + dz, 0xa9a69e));
    return parts;
}
