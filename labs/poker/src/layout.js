/**
 * Medidas da mesa, compartilhadas pelo render (tools/room.py lê o bloco ROOM)
 * e pela cena WebGL. Unidade: metro em escala de jogo. Eixos do Blender:
 * x para a direita, y para longe do jogador, z para cima.
 */

export const ROOM = {
    "wide": {
        "a": 0.64, "b": 0.45, "n": 2.5, "line": 0.055, "board": 0.0,
        "eye": [0, -1.22, 0.99], "target": [0, -0.02, 0], "fov": 39,
        "size": [2560, 1520], "glass": [0.505, -0.262]
    },
    "tall": {
        "a": 0.325, "b": 0.5, "n": 2.6, "line": 0.016, "board": 0.03,
        "eye": [0, -0.83, 1.13], "target": [0, -0.03, 0], "fov": 50,
        "size": [1500, 2600], "glass": [0.262, -0.33]
    }
};

export const CARD = { w: .1, h: .14, gap: .011, thick: .0007 };
export const CHIP = { r: .0305, h: .0058 };

/** Pendente sobre o feltro: a luz com sombra da cena. */
export const LAMP = { at: [-.08, .12, 1.16], size: [.62, .42], watts: 19, color: [1, .915, .80] };

/**
 * Lugares de cada composição. `rivals` depende de quantos rivais há: a ordem é
 * a de jogo (horária a partir do jogador, que está embaixo).
 * Tudo em [x, y]: cartas, pilha, aposta, botão do dealer, placa de nome no HUD
 * (`plate`) e cartas abertas no showdown (`show`).
 */
const W = {
    left: { cards: [-.395, .225], yaw: 14, stack: [-.50, .115], bet: [-.335, .105], button: [-.245, .165], plate: [-.42, .335], show: [-.375, .212] },
    top: { cards: [0, .325], yaw: 0, stack: [.15, .335], bet: [0, .205], button: [-.14, .315], plate: [0, .44], show: [0, .30] },
    right: { cards: [.395, .225], yaw: -14, stack: [.50, .115], bet: [.335, .105], button: [.245, .165], plate: [.42, .335], show: [.375, .212] }
};
const T = {
    left: { cards: [-.19, .265], yaw: 7, stack: [-.215, .168], bet: [-.112, .158], button: [-.108, .25], plate: [-.262, .325], show: [-.193, .25] },
    top: { cards: [0, .365], yaw: 0, stack: [.092, .36], bet: [0, .28], button: [-.103, .345], plate: [0, .43], show: [0, .345] },
    right: { cards: [.19, .265], yaw: -7, stack: [.215, .168], bet: [.112, .158], button: [.108, .25], plate: [.262, .325], show: [.193, .25] }
};

/** chip e rivalChip: tamanho das fichas do jogador e do pote × o dos rivais. */
export const PLACES = {
    wide: {
        hero: { cards: [0, -.39], yaw: 0, stack: [-.25, -.335], bet: [-.235, -.16], button: [.20, -.27], plate: [-.25, -.45], scale: 1.26, tilt: 26 },
        rivals: { 1: [W.top], 2: [W.left, W.right], 3: [W.left, W.top, W.right] },
        rivalScale: .78, showScale: .88, chip: .92, rivalChip: .84, pot: [-.045, -.142], label: [.085, -.142], deck: [-.50, -.07]
    },
    tall: {
        hero: { cards: [0, -.325], yaw: 0, stack: [-.205, -.30], bet: [-.205, -.125], button: [.205, -.205], plate: [-.205, -.372], scale: 1.36, tilt: 22 },
        rivals: { 1: [T.top], 2: [T.left, T.right], 3: [T.left, T.top, T.right] },
        rivalScale: .62, showScale: .74, chip: .8, rivalChip: .58, pot: [-.045, -.108], label: [.07, -.108], deck: [-.56, .20]
    }
};

/**
 * Projeta um ponto da mesa em pixels da tela, com a câmera do render. `plate` e
 * `stage` são os retângulos da imagem e da área visível. Serve ao HUD, que assim
 * não depende do WebGL.
 */
export function projector(name, plate, stage) {
    const { eye, target, fov } = ROOM[name];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const unit = (a) => a.map((v) => v / Math.hypot(...a));
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const ahead = unit(target.map((v, i) => v - eye[i]));
    const right = unit(cross(ahead, [0, 0, 1]));
    const up = cross(right, ahead);
    const focal = plate.height / 2 / Math.tan(fov * Math.PI / 360);
    return ([x, y], z = 0) => {
        const ray = [x - eye[0], y - eye[1], z - eye[2]];
        const depth = dot(ray, ahead);
        return {
            x: plate.left - stage.left + plate.width / 2 + dot(ray, right) / depth * focal,
            y: plate.top - stage.top + plate.height / 2 - dot(ray, up) / depth * focal
        };
    };
}
