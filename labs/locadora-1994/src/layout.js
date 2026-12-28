/**
 * Medidas da loja, compartilhadas entre o render (tests/blender/truco-locadora) e o jogo.
 *
 * Metros, z para cima, com quem joga atrás do balcão olhando para +y. `fov` é vertical. Cada vista
 * é uma imagem maior que a tela, e o CSS recorta: em pé aparece a altura toda e o meio; deitada, a
 * largura toda. Na parede, `passo` e `fileira` são a distância entre caixas e `vao`, entre gêneros.
 */
export const VISTAS = {
    "balcao": {
        "eye": [0, -0.15, 1.62], "target": [0, 3, 1.2], "fov": 63.5, "size": [2560, 2100],
        "tampo": 1.0, "borda": 1.045, "fila": [0, 1.5], "porta": [-0.05, 5.7], "passada": 4.2
    },
    "parede": {
        "eye": [0, -2.0, 1.27], "target": [0, 0, 1.19], "fov": 37.1, "size": [2560, 1600],
        "passo": 0.118, "vao": 0.052, "fileira": 0.226, "base": 0.86, "caixa": [0.105, 0.19, 0.027]
    }
};

/** Fração da imagem [x, y] em que cai um ponto da loja, e a profundidade em metros. */
export function projeta(nome, [x, y, z]) {
    const { eye, target, fov, size } = VISTAS[nome];
    const dy = target[1] - eye[1];
    const dz = target[2] - eye[2];
    const n = Math.hypot(dy, dz);
    const [fy, fz] = [dy / n, dz / n];
    const [py, pz] = [y - eye[1], z - eye[2]];
    const fundo = py * fy + pz * fz;
    const alto = pz * fy - py * fz;
    const k = 1 / (2 * Math.tan(fov * Math.PI / 360) * fundo);
    return [.5 + (x - eye[0]) * k * size[1] / size[0], .5 - alto * k, fundo];
}

/** Centro da caixa `i` na parede: duas colunas por gênero, quatro fileiras. */
export function lugar(i) {
    const { passo, vao, fileira, base } = VISTAS.parede;
    const g = Math.floor(i / 8);
    const k = i % 8;
    return [(g * 2 + k % 2 - 5.5) * passo + (g - 2.5) * vao, -.026, base + (3 - Math.floor(k / 2)) * fileira];
}
