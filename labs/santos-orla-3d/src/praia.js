/**
 * Linha d'água medida, em [s, n] (metros ao longo da avenida, metros a partir do eixo dela).
 *
 * A costa do mapa (REAL.profile, coluna 5) passa até 130 m mar adentro do canal 3 ao 6 e deixava
 * a areia larga demais. Aqui vale a borda interna do espraiamento lida na imagem Esri World
 * Imagery (WorldView-2, 50 cm, 4/6/2025), retificada pelo eixo da avenida e conferida nas bocas
 * dos 7 canais. Era véspera de quarto crescente, maré de pouca amplitude: serve de maré média,
 * com margem de uns 10 a 15 m, que é o quanto a água anda nesse declive.
 *
 * Largura da areia, da mureta à água: ~230 m no canal 1, ~185 m no 2, ~145 m no 3, ~95 m no 4,
 * ~50 m no 5 e 40 a 60 m entre o 5 e o 6. A leste do fim da lista vale a costa do mapa.
 */
const WATER = [
    0, 255, 50, 215, 95, 205, 150, 222, 200, 250, 250, 290, 290, 325, 571, 330, 675, 285, 750, 285, 875, 290, 1000, 291,
    1180, 297, 1330, 293, 1440, 300, 1600, 300, 1750, 292, 1900, 290, 2016, 293, 2141, 292, 2266, 285, 2391, 275, 2516, 265,
    2600, 253, 2700, 237, 2766, 225, 2850, 216, 2950, 213, 3060, 213, 3141, 208, 3200, 201, 3266, 196, 3391, 196, 3438, 200,
    3562, 182, 3688, 161, 3750, 149, 3830, 137, 3938, 127, 4062, 122, 4188, 115, 4312, 109, 4438, 106, 4530, 116, 4625, 116,
    4735, 120, 4938, 119, 5062, 106, 5188, 101, 5290, 103, 5360, 120, 5400, 146, 5438, 148, 5485, 140, 5532, 125, 5579, 111,
    5626, 88, 5688, 65
];

/** Linha d'água em s, ou null onde vale a costa do mapa. */
export function measuredWater(s) {
    const last = WATER.length - 2;
    if (s < WATER[0] || s > WATER[last]) return null;
    let k = 0;
    while (k < last - 2 && WATER[k + 2] < s) k += 2;
    const t = (s - WATER[k]) / (WATER[k + 2] - WATER[k]);
    return WATER[k + 1] + (WATER[k + 3] - WATER[k + 1]) * t;
}
