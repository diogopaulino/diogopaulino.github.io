/**
 * Medidas do boteco, compartilhadas entre o render (tests/blender/truco-locadora) e a mesa em WebGL.
 *
 * Metros, com o tampo da mesa em z = 0, x para a direita e y para o fundo.
 * `wide` serve tela deitada e `tall` tela em pé: `a` e `b` são meia largura e meio fundo da mesa,
 * `eye`, `target` e `fov` a câmera, `size` os pixels do render. O resto posiciona o cenário.
 */
export const ROOM = {
    wide: {
        a: 0.44,
        b: 0.4,
        eye: [0, -1.16, 0.66],
        target: [0, 0.3, 0.19],
        fov: 47,
        size: [2560, 1440],
        foco: 1.6,
        tv: [-0.98, 0.12],
        caixa: 1.12,
        fiado: [0.62, 2.385, -0.1],
        frente: 7,
        lamp: [0, 0.12, 1.02],
        copos: [[0.365, -0.14, 0.62], [-0.2, 0.335, 0.4], [-0.37, 0.27, 0.75]],
        garrafa: [0.345, 0.3],
        prato: [-0.335, -0.17],
        gente: { jussara: { lugar: [0, 0.8, 0], olhar: [0, -0.9, 0.55] }, osmar: { lugar: [-0.8, 0.27, 62], olhar: [-0.1, -0.6, 0.35] }, tonho: { lugar: [0.8, 0.27, -62], olhar: [0.1, -0.6, 0.35] } },
        lousa: [1.9, 3.48, 1.4]
    },
    tall: {
        a: 0.31,
        b: 0.42,
        eye: [0, -1.3, 0.95],
        target: [0, 0.12, 0.06],
        fov: 62,
        size: [1400, 2800],
        foco: 2.0,
        tv: [-0.52, 0.08],
        caixa: 0.86,
        fiado: [0, 2.385, -0.05],
        frente: 8,
        lousa: [0.55, 3.48, 1.35],
        lamp: [0, 0.1, 1.15],
        copos: [[0.255, 0.06, 0.62], [-0.1, 0.37, 0.4], [-0.25, 0.12, 0.75]],
        garrafa: [0.245, 0.2],
        gente: { jussara: { lugar: [0, 0.97, 0], olhar: [0, -1.2, 0.8] }, osmar: { lugar: [-0.455, 0.56, 28], olhar: [0, -1.2, 0.7] }, tonho: { lugar: [0.455, 0.56, -28], olhar: [0, -1.2, 0.7] } }
    }
};

export const CARD = { w: .066, h: .0924, thick: .0004 };
export const LAMP = { power: 3.4, color: [1, .78, .56] };

/**
 * Lugares na mesa. `seats`: carta jogada [x, y, giro] por assento; `piles`: vazas de cada dupla;
 * `hands`: de onde sai a carta de cada um [x, y, z], medido no render; `beans`: montes de tentos.
 */
export const PLACES = {
    wide: {
        scale: 1.3, bean: 1.25,
        deck: [.235, .235], vira: [.155, .235],
        seats: [[0, -.035, 2], [.13, .055, -72], [0, .15, -4], [-.13, .055, 68]],
        piles: [[.27, .05], [-.25, .14]], beans: [[.21, -.06], [-.15, .285]],
        hands: [null, [.473, .045, .249], [-.024, .4, .238], [-.485, .028, .249]]
    },
    tall: {
        scale: 1.42, bean: 1.3,
        deck: [.17, .285], vira: [.10, .285],
        seats: [[0, -.105, 2], [.115, .025, -72], [0, .135, -4], [-.115, .025, 68]],
        piles: [[.225, -.07], [-.215, .22]], beans: [[.2, -.16], [-.09, .33]],
        hands: [null, [.287, .2, .249], [-.024, .57, .238], [-.307, .192, .249]]
    }
};
