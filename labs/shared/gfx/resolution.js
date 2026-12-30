/**
 * Densidade de pixels pela área da tela, não só pelo tier. Um celular 390 × 844
 * a 2× desenha 1,3 M de pixels, menos que um notebook a 1×: não há por que
 * mostrar 1× ampliado em uma tela 3×.
 *
 *   nitidez = min(dpr, 2, √(pixels / área))
 *   piso    = min(teto, max(0,7, min(1,25, √(0,55 M / área))))
 */
const area = (w, h) => Math.max(1, w * h);

export function sharpRatio(w, h, pixels = 1_350_000) {
    return Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(pixels / area(w, h)));
}

/** Menor densidade aceita pela resolução dinâmica: abaixo disso a cena fica serrilhada. */
export function ratioFloor(w, h, max) {
    return Math.min(max, Math.max(0.7, Math.min(1.25, Math.sqrt(550_000 / area(w, h)))));
}
