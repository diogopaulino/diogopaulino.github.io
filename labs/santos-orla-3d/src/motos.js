/**
 * Duas rodas: medidas e malha de motos, scooter, motoneta, elétrica e patinete, no material da
 * frota (cars.js). Desenhos genéricos, sem marca. A da patrulha segue as fotos das trail de 600 a
 * 800 cm³ do patrulhamento com motos da PM paulista; a pintura dela está em cars.js.
 *
 * `aCar` = (z do eixo dianteiro, z do traseiro, raio do pneu + 0,055, peça). As peças:
 *   2 preto fosco · 3 pintura · 4 pneu · 5 roda do atlas · 6 cromado · 7 farol · 8 lanterna
 *   9 borracha e couro · 10 placa · 12 a 19 = as mesmas, presas ao garfo, que vira com o guidão
 *   21 acrílico do para-brisa, também no garfo · 22 descanso retrátil
 *
 * O garfo gira em volta do eixo da coluna, atrás da roda da frente (`column`).
 */
import * as THREE from 'three';

/** `top` é o perfil de quem sobe ou bate por cima; `seat`, `peg` e `grip` posicionam o piloto. */
export const MOTOS = {
    moto: {
        L: 2.06, W: 0.78, ground: 0.2, belt: 0.8, roof: 1.02, r: 0.3, front: 0.68, back: -0.63, plate: 0.6, tail: -0.94, tyre: 0.047,
        top: [[-1, 0.62], [-0.8, 0.84], [-0.1, 0.8], [0.1, 0.9], [0.3, 0.98], [0.5, 0.8], [0.72, 0.62], [1, 0.4]],
        seat: [0.815, -0.2], peg: [0.19, 0.36, -0.04], grip: [0.335, 1.0, 0.27], lean: 0.24, step: 0.3
    },
    scooter: {
        L: 1.84, W: 0.72, ground: 0.16, belt: 0.76, roof: 1.05, r: 0.24, front: 0.63, back: -0.58, plate: 0.52, tail: -0.87, tyre: 0.046,
        top: [[-1, 0.6], [-0.85, 0.78], [-0.1, 0.76], [-0.05, 0.3], [0.3, 0.3], [0.38, 0.95], [0.5, 1.0], [0.62, 0.7], [1, 0.4]],
        seat: [0.775, -0.3], peg: [0.15, 0.3, 0.16], grip: [0.32, 1.0, 0.24], lean: 0.1, step: 0.27
    },
    // a de roda grande e pedal de marcha, câmbio sem embreagem, comum em qualquer rua daqui
    motoneta: {
        L: 1.88, W: 0.7, ground: 0.14, belt: 0.74, roof: 1.03, r: 0.28, front: 0.63, back: -0.6, plate: 0.6, tail: -0.88, tyre: 0.036,
        top: [[-1, 0.6], [-0.85, 0.79], [-0.1, 0.76], [0.02, 0.5], [0.3, 0.55], [0.4, 0.95], [0.5, 0.98], [0.62, 0.62], [1, 0.4]],
        seat: [0.79, -0.24], peg: [0.17, 0.3, 0.06], grip: [0.31, 1.0, 0.25], lean: 0.1, step: 0.27
    },
    superbike: {
        L: 2.1, W: 0.74, ground: 0.14, belt: 0.82, roof: 1.1, r: 0.3, front: 0.71, back: -0.68, plate: 0.6, tail: -0.92, tyre: 0.05, wide: 1.55,
        top: [[-1, 0.72], [-0.8, 0.98], [-0.35, 0.86], [-0.1, 0.84], [0.1, 0.96], [0.3, 1.0], [0.5, 1.1], [0.75, 0.8], [1, 0.4]],
        seat: [0.84, -0.26], peg: [0.2, 0.4, -0.28], grip: [0.29, 0.9, 0.34], lean: 0.62, step: 0.3
    },
    bigtrail: {
        L: 2.24, W: 0.94, ground: 0.24, belt: 0.88, roof: 1.36, r: 0.3, front: 0.76, back: -0.72, plate: 0.6, tail: -1.0, tyre: 0.054, wide: 1.4,
        top: [[-1, 0.8], [-0.7, 0.96], [-0.1, 0.89], [0.1, 0.98], [0.3, 1.06], [0.45, 1.36], [0.7, 0.95], [1, 0.5]],
        seat: [0.885, -0.2], peg: [0.22, 0.38, -0.02], grip: [0.41, 1.12, 0.26], lean: 0.1, step: 0.33
    },
    // aro 21 na frente e 17 atrás: `rim` traz o raio de cada roda e liga os raios de arame
    rocam: {
        L: 2.3, W: 0.88, ground: 0.26, belt: 0.88, roof: 1.3, r: 0.3, rim: [0.345, 0.322], front: 0.75, back: -0.73, plate: 0.6, tail: -1.06, tyre: 0.05, wide: 1.35,
        top: [[-1, 1.0], [-0.95, 1.3], [-0.6, 1.3], [-0.55, 0.96], [-0.1, 0.9], [0.1, 0.97], [0.3, 1.06], [0.45, 1.34], [0.6, 0.9], [1, 0.72]],
        seat: [0.885, -0.16], peg: [0.2, 0.38, -0.05], grip: [0.4, 1.12, 0.25], lean: 0.1, step: 0.33
    },
    // autopropelidos: rodam na ciclovia, sem placa
    eletrica: {
        L: 1.7, W: 0.66, ground: 0.16, belt: 0.7, roof: 1.02, r: 0.225, front: 0.6, back: -0.56, tyre: 0.075, wide: 1.25,
        top: [[-1, 0.5], [-0.8, 0.74], [-0.15, 0.74], [-0.1, 0.27], [0.36, 0.27], [0.46, 0.98], [0.6, 0.98], [0.72, 0.5], [1, 0.35]],
        seat: [0.75, -0.34], peg: [0.12, 0.27, 0.14], grip: [0.3, 1.0, 0.27], lean: 0.05, step: 0.26, bare: true
    },
    patinete: {
        L: 1.14, W: 0.5, ground: 0.09, belt: 0.17, roof: 1.12, r: 0.115, front: 0.45, back: -0.45, tyre: 0.026,
        top: [[-1, 0.2], [0.4, 0.18], [0.6, 1.1], [0.8, 1.1], [1, 0.22]],
        stand: 0.165, seat: [0.93, -0.09], grip: [0.215, 1.1, 0.33], lean: 0.04, step: 0.22, bare: true
    }
};
/** Distância do eixo da coluna de direção ao da roda da frente (a mesma conta do shader). */
export const column = (m) => m.front - (m.r + 0.055) * 0.7;

const v3 = (p) => new THREE.Vector3(...p);

const lamp = (add, r, sx, sy, y, z, part = 17) => add(new THREE.SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, 1.25).rotateX(Math.PI / 2).scale(sx, sy, 0.5).translate(0, y, z), part);
const SHAPES = {
    moto(s, { box, tube, cyl, blob, both, add }) {
        // garfo, para-lama, farol, painel, guidão, manetes e retrovisores
        both((k) => {
            tube([[k * 0.085, 0.95, 0.4], [k * 0.085, 0.62, 0.55], [k * 0.085, s.r, s.front]], 0.018, 16);
            tube([[k * 0.085, 0.58, 0.565], [k * 0.085, s.r, s.front]], 0.026, 19);
            tube([[0, 1.0, 0.4], [k * 0.12, 1.01, 0.4], [k * 0.22, 1.04, 0.33], [k * 0.36, 1.0, 0.25]], 0.011, 19);
            tube([[k * 0.26, 1.025, 0.302], [k * 0.385, 0.993, 0.236]], 0.018, 19);
            tube([[k * 0.24, 1.02, 0.36], [k * 0.38, 0.99, 0.29]], 0.005, 16, 5);
            tube([[k * 0.21, 1.03, 0.35], [k * 0.26, 1.13, 0.36], [k * 0.31, 1.18, 0.35]], 0.006, 19, 5);
            blob(0.062, 0.042, 0.014, k * 0.33, 1.2, 0.35, 19, { n: 0.7 });
            blob(0.02, 0.016, 0.03, k * 0.2, 0.82, 0.5, 18);
        });
        add(new THREE.TorusGeometry(s.r + 0.03, 0.055, 6, 16, 1.7).scale(1, 1, 0.55).rotateZ(0.55).rotateY(-Math.PI / 2).translate(0, s.r, s.front), 13);
        blob(0.1, 0.105, 0.085, 0, 0.86, 0.51, 19, { n: 0.75 });
        add(new THREE.SphereGeometry(0.086, 18, 8, 0, Math.PI * 2, 0, 1.25).rotateX(Math.PI / 2).scale(1, 1, 0.5).translate(0, 0.86, 0.575), 17);
        blob(0.085, 0.045, 0.05, 0, 1.02, 0.44, 19, { n: 0.7, tilt: 0.5 });
        // tanque, abas laterais, banco em dois níveis e rabeta
        blob(0.15, 0.115, 0.27, 0, 0.84, 0.13, 3, { n: 0.72, taper: 0.42, tilt: 0.1 });
        cyl(0.03, 0.012, 0, 0.957, 0.17, 6, 14);
        both((k) => blob(0.045, 0.1, 0.17, k * 0.15, 0.74, 0.3, 3, { taper: 0.3, tilt: 0.35 }));
        blob(0.125, 0.05, 0.27, 0, 0.785, -0.24, 9, { n: 0.6, taper: -0.12, tilt: 0.02 });
        blob(0.1, 0.05, 0.19, 0, 0.84, -0.6, 9, { n: 0.6, taper: 0.2, tilt: 0.1 });
        both((k) => blob(0.035, 0.07, 0.26, k * 0.1, 0.74, -0.56, 3, { taper: 0.4, tilt: 0.16 }));
        both((k) => tube([[k * 0.1, 0.85, -0.5], [k * 0.105, 0.91, -0.68], [0, 0.92, -0.8]], 0.01, 6, 6));
        blob(0.07, 0.03, 0.03, 0, 0.8, -0.8, 8, { n: 0.6 });
        tube([[0, 0.76, -0.78], [0, 0.68, -0.86], [0, 0.58, -0.92]], 0.028, 2);
        both((k) => { tube([[0, 0.71, -0.83], [k * 0.17, 0.71, -0.83]], 0.006, 2, 5); blob(0.018, 0.018, 0.03, k * 0.18, 0.71, -0.83, 8); });
        // quadro, motor com aletas, tampas e descarga
        tube([[0, 0.86, 0.36], [0, 0.6, 0.3], [0, 0.32, 0.24]], 0.024, 2);
        tube([[0, 0.8, 0.3], [0, 0.72, -0.1], [0, 0.36, -0.2]], 0.024, 2);
        both((k) => tube([[k * 0.07, 0.42, -0.14], [k * 0.095, 0.36, -0.36], [k * 0.095, s.r, s.back]], 0.021, 9));
        both((k) => {
            tube([[k * 0.105, 0.74, -0.42], [k * 0.11, 0.54, -0.52], [k * 0.11, 0.36, -0.57]], 0.013, 6);
            tube([[k * 0.105, 0.68, -0.45], [k * 0.11, 0.46, -0.555]], 0.03, 9);
            tube([[k * 0.08, 0.36, -0.04], [k * 0.23, 0.35, -0.04]], 0.013, 9);
            tube([[k * 0.09, 0.4, -0.34], [k * 0.21, 0.42, -0.38]], 0.01, 9);
        });
        blob(0.13, 0.13, 0.19, 0, 0.4, 0.02, 2, { n: 0.55 });
        both((k) => cyl(0.082, 0.03, k * 0.13, 0.4, 0.03 - (k > 0 ? 0.03 : 0), 6, 20));
        for (let i = 0; i < 6; i++) box(0.17, 0.011, 0.15, 0, 0.53 + i * 0.026, 0.13 + i * 0.008, i % 2 ? 9 : 6, -0.25);
        tube([[-0.06, 0.62, 0.24], [-0.09, 0.45, 0.34], [-0.11, 0.27, 0.22], [-0.13, 0.27, -0.1], [-0.17, 0.34, -0.34]], 0.02, 6);
        add(new THREE.CylinderGeometry(0.05, 0.042, 0.42, 16).rotateX(Math.PI / 2 + 0.16).translate(-0.175, 0.39, -0.55), 6);
        tube([[0.11, 0.42, -0.12], [0.11, 0.38, -0.62]], 0.008, 9, 5);
        tube([[0.11, 0.33, -0.12], [0.11, 0.24, -0.62]], 0.008, 9, 5);
    },

    scooter(s, { tube, cyl, blob, both, add }) {
        // escudo, piso, corpo sob o banco e cockpit que vira com o guidão
        blob(0.215, 0.35, 0.05, 0, 0.62, 0.4, 3, { n: 0.62, tilt: -0.24 });
        blob(0.19, 0.3, 0.035, 0, 0.6, 0.345, 9, { n: 0.62, tilt: -0.24 });
        blob(0.17, 0.042, 0.26, 0, 0.265, 0.1, 9, { n: 0.5 });
        blob(0.18, 0.06, 0.25, 0, 0.225, 0.1, 3, { n: 0.5 });
        blob(0.17, 0.2, 0.4, 0, 0.55, -0.43, 3, { n: 0.66, taper: 0.35, tilt: 0.1 });
        blob(0.145, 0.19, 0.06, 0, 0.5, -0.06, 9, { n: 0.6 });
        blob(0.135, 0.055, 0.36, 0, 0.76, -0.36, 9, { n: 0.6, taper: 0.15, tilt: 0.05 });
        both((k) => tube([[k * 0.1, 0.76, -0.66], [k * 0.12, 0.83, -0.78], [0, 0.84, -0.87]], 0.012, 6, 6));
        blob(0.11, 0.045, 0.04, 0, 0.66, -0.82, 8, { n: 0.6 });
        both((k) => blob(0.03, 0.028, 0.03, k * 0.14, 0.64, -0.77, 8));
        tube([[0, 0.55, -0.78], [0, 0.45, -0.84]], 0.05, 9);
        both((k) => {
            tube([[k * 0.075, 0.5, 0.52], [k * 0.075, s.r, s.front]], 0.022, 16);
            tube([[0, 0.98, 0.36], [k * 0.15, 1.02, 0.34], [k * 0.33, 1.0, 0.23]], 0.013, 19);
            tube([[k * 0.24, 1.012, 0.285], [k * 0.36, 0.995, 0.212]], 0.019, 19);
            tube([[k * 0.22, 1.01, 0.33], [k * 0.35, 0.99, 0.265]], 0.005, 16, 5);
            tube([[k * 0.17, 1.03, 0.33], [k * 0.22, 1.15, 0.33], [k * 0.27, 1.2, 0.32]], 0.006, 19, 5);
            blob(0.058, 0.044, 0.014, k * 0.29, 1.225, 0.32, 19, { n: 0.75 });
            blob(0.035, 0.022, 0.03, k * 0.16, 0.76, 0.455, 8);
        });
        blob(0.13, 0.085, 0.1, 0, 0.98, 0.39, 13, { n: 0.7, tilt: -0.2 });
        add(new THREE.SphereGeometry(0.075, 18, 8, 0, Math.PI * 2, 0, 1.25).rotateX(Math.PI / 2).scale(1.15, 0.85, 0.5).translate(0, 0.97, 0.478), 17);
        blob(0.085, 0.13, 0.2, 0, 0.42, 0.6, 13, { n: 0.8, taper: 0.2 });
        // motor, balança e escapamento ao lado da roda
        blob(0.05, 0.08, 0.23, 0.12, 0.28, -0.42, 9, { n: 0.6 });
        cyl(0.055, 0.012, 0.172, 0.28, -0.32, 6, 18);
        add(new THREE.CylinderGeometry(0.05, 0.045, 0.36, 16).rotateX(Math.PI / 2 + 0.12).translate(-0.14, 0.33, -0.58), 9);
        add(new THREE.CylinderGeometry(0.03, 0.03, 0.37, 12).rotateX(Math.PI / 2 + 0.12).translate(-0.16, 0.34, -0.58), 6);
        tube([[0.11, 0.6, -0.5], [0.115, 0.32, -0.56]], 0.022, 6);
    },

    motoneta(s, { tube, cyl, blob, both, add }) {
        // cabeça do guidão com farol, painel e retrovisores; garfo e para-lama comprido
        both((k) => {
            tube([[k * 0.07, 0.6, 0.5], [k * 0.07, s.r, s.front]], 0.021, 16);
            tube([[0, 0.98, 0.37], [k * 0.15, 1.02, 0.35], [k * 0.32, 1.0, 0.24]], 0.012, 19);
            tube([[k * 0.23, 1.012, 0.295], [k * 0.35, 0.995, 0.222]], 0.018, 19);
            tube([[k * 0.17, 1.03, 0.33], [k * 0.23, 1.14, 0.33], [k * 0.28, 1.19, 0.32]], 0.006, 19, 5);
            blob(0.056, 0.042, 0.014, k * 0.3, 1.21, 0.32, 19, { n: 0.75 });
            blob(0.032, 0.024, 0.03, k * 0.14, 0.92, 0.44, 18);
        });
        blob(0.125, 0.085, 0.105, 0, 0.97, 0.38, 13, { n: 0.7, tilt: -0.15 });
        lamp(add, 0.078, 1.1, 0.9, 0.96, 0.458);
        blob(0.07, 0.115, 0.19, 0, 0.47, 0.6, 13, { n: 0.8, taper: 0.15 });
        // abas de proteção das pernas, túnel, capa do quadro
        both((k) => blob(0.05, 0.25, 0.12, k * 0.17, 0.56, 0.3, 3, { n: 0.7, taper: 0.4, tilt: -0.3 }));
        blob(0.14, 0.22, 0.06, 0, 0.68, 0.36, 3, { n: 0.7, tilt: -0.28 });
        blob(0.09, 0.1, 0.27, 0, 0.5, 0.12, 9, { n: 0.65, tilt: -0.25 });
        blob(0.13, 0.13, 0.36, 0, 0.63, -0.38, 3, { n: 0.62, taper: 0.3, tilt: 0.14 });
        blob(0.13, 0.05, 0.36, 0, 0.775, -0.3, 9, { n: 0.6, taper: 0.12, tilt: 0.04 });
        both((k) => tube([[k * 0.1, 0.76, -0.55], [k * 0.12, 0.83, -0.72], [k * 0.1, 0.83, -0.86], [0, 0.83, -0.88]], 0.011, 6, 6));
        blob(0.075, 0.045, 0.035, 0, 0.73, -0.8, 8, { n: 0.6 });
        both((k) => blob(0.024, 0.022, 0.028, k * 0.14, 0.71, -0.76, 8));
        tube([[0, 0.7, -0.72], [0, 0.62, -0.84], [0, 0.54, -0.9]], 0.034, 9);
        // motor deitado, pedaleiras, balança, corrente coberta, amortecedores e escapamento
        blob(0.11, 0.1, 0.17, 0, 0.32, 0.0, 6, { n: 0.6 });
        cyl(0.075, 0.24, 0, 0.32, -0.04, 2, 18);
        cyl(0.055, 0.18, 0, 0.35, 0.2, 9, 14);
        both((k) => {
            tube([[k * 0.09, 0.28, 0.06], [k * 0.24, 0.275, 0.06]], 0.016, 9);
            tube([[k * 0.09, 0.36, -0.12], [k * 0.095, s.r, s.back]], 0.02, 9);
            tube([[k * 0.105, 0.64, -0.48], [k * 0.105, 0.34, -0.55]], 0.024, 6);
        });
        blob(0.012, 0.05, 0.27, 0.115, 0.32, -0.36, 9, { n: 0.6 });
        tube([[-0.06, 0.3, 0.12], [-0.12, 0.2, 0.0], [-0.14, 0.24, -0.25]], 0.017, 6);
        add(new THREE.CylinderGeometry(0.043, 0.035, 0.42, 16).rotateX(Math.PI / 2 + 0.1).translate(-0.145, 0.29, -0.5), 6);
    },

    superbike(s, { box, tube, cyl, blob, both, add }) {
        // bico com dois faróis, bolha escura e retrovisores: parte do chassi, não vira
        blob(0.17, 0.15, 0.24, 0, 0.86, 0.53, 3, { n: 0.66, taper: -0.35, tilt: 0.24 });
        both((k) => add(new THREE.SphereGeometry(0.062, 16, 8, 0, Math.PI * 2, 0, 1.25).rotateX(Math.PI / 2).scale(1.35, 0.55, 0.5).rotateZ(k * 0.24).translate(k * 0.078, 0.84, 0.725), 7));
        blob(0.13, 0.12, 0.16, 0, 1.02, 0.47, 2, { n: 0.7, taper: -0.2, tilt: 0.62 });
        both((k) => {
            tube([[k * 0.12, 0.95, 0.58], [k * 0.24, 1.04, 0.55], [k * 0.29, 1.07, 0.5]], 0.011, 9, 6);
            blob(0.068, 0.034, 0.022, k * 0.31, 1.08, 0.49, 9, { n: 0.7 });
            // carenagem lateral em duas lâminas, com o vão do radiador
            blob(0.03, 0.2, 0.25, k * 0.175, 0.62, 0.3, 3, { n: 0.7, taper: 0.25, tilt: 0.3 });
            blob(0.028, 0.11, 0.27, k * 0.15, 0.36, 0.1, 3, { n: 0.66, taper: 0.45, tilt: 0.14 });
            blob(0.012, 0.05, 0.13, k * 0.207, 0.6, 0.3, 9, { n: 0.7, tilt: 0.4 });
            // garfo invertido, semi-guidão e manetes
            tube([[k * 0.095, 0.88, 0.45], [k * 0.095, 0.55, 0.59]], 0.03, 19);
            tube([[k * 0.095, 0.57, 0.58], [k * 0.095, s.r, s.front]], 0.021, 16);
            blob(0.024, 0.055, 0.035, k * 0.075, s.r + 0.03, s.front - 0.12, 16);
            tube([[k * 0.09, 0.9, 0.44], [k * 0.2, 0.9, 0.39], [k * 0.33, 0.885, 0.31]], 0.017, 19);
            tube([[k * 0.17, 0.9, 0.46], [k * 0.31, 0.88, 0.37]], 0.005, 16, 5);
        });
        box(0.28, 0.22, 0.03, 0, 0.5, 0.36, 9, -0.2);
        add(new THREE.TorusGeometry(s.r + 0.03, 0.06, 6, 16, 1.6).scale(1, 1, 0.8).rotateZ(0.7).rotateY(-Math.PI / 2).translate(0, s.r, s.front), 13);
        // tanque alto, banco do piloto e rabeta fina que sobe
        blob(0.165, 0.13, 0.25, 0, 0.87, 0.1, 3, { n: 0.68, taper: 0.4, tilt: 0.16 });
        cyl(0.034, 0.012, 0, 1.0, 0.14, 6, 14);
        blob(0.125, 0.04, 0.17, 0, 0.815, -0.25, 9, { n: 0.6 });
        blob(0.115, 0.085, 0.27, 0, 0.88, -0.6, 3, { n: 0.72, taper: 0.6, tilt: 0.28 });
        blob(0.07, 0.03, 0.12, 0, 0.965, -0.55, 9, { n: 0.6, tilt: 0.25 });
        blob(0.055, 0.02, 0.03, 0, 0.95, -0.86, 8, { n: 0.6 });
        tube([[0, 0.86, -0.8], [0, 0.72, -0.89], [0, 0.62, -0.9]], 0.02, 9);
        // quadro de alumínio, motor e balança larga
        both((k) => {
            tube([[k * 0.08, 0.84, 0.36], [k * 0.15, 0.7, 0.08], [k * 0.13, 0.46, -0.24]], 0.032, 6);
            tube([[k * 0.1, 0.44, -0.24], [k * 0.12, 0.38, -0.45], [k * 0.115, s.r, s.back]], 0.032, 6);
            tube([[k * 0.11, 0.42, -0.28], [k * 0.23, 0.41, -0.3]], 0.012, 6);
            cyl(0.085, 0.03, k * 0.155, 0.42, -0.06, 2, 20);
        });
        blob(0.14, 0.17, 0.24, 0, 0.45, 0.02, 2, { n: 0.55 });
        tube([[0, 0.72, -0.3], [0, 0.44, -0.4]], 0.035, 6);
        tube([[-0.05, 0.3, 0.2], [-0.1, 0.22, -0.1], [-0.16, 0.3, -0.36]], 0.027, 6);
        add(new THREE.CylinderGeometry(0.055, 0.046, 0.36, 16).scale(1, 1, 1.25).rotateX(Math.PI / 2 + 0.42).translate(-0.18, 0.44, -0.55), 6);
        tube([[0.12, 0.45, -0.24], [0.12, s.r + 0.08, s.back]], 0.008, 9, 5);
        tube([[0.12, 0.36, -0.24], [0.12, s.r - 0.08, s.back]], 0.008, 9, 5);
    },

    bigtrail(s, { box, tube, cyl, blob, both, add }) {
        // bico, farol duplo, para-brisa alto e protetores de mão
        blob(0.1, 0.028, 0.2, 0, 0.83, 0.74, 3, { n: 0.62, taper: -0.3, tilt: 0.12 });
        blob(0.13, 0.12, 0.09, 0, 0.96, 0.53, 9, { n: 0.66 });
        both((k) => add(new THREE.SphereGeometry(0.06, 16, 8, 0, Math.PI * 2, 0, 1.25).rotateX(Math.PI / 2).scale(1, 1, 0.5).translate(k * 0.066, 0.96, 0.6), 7));
        blob(0.15, 0.19, 0.018, 0, 1.2, 0.46, 2, { n: 0.62, tilt: -0.42 });
        both((k) => {
            tube([[k * 0.1, 1.0, 0.4], [k * 0.1, 0.62, 0.56]], 0.029, 19);
            tube([[k * 0.1, 0.63, 0.56], [k * 0.1, s.r, s.front]], 0.021, 16);
            tube([[0, 1.07, 0.38], [k * 0.13, 1.09, 0.38], [k * 0.24, 1.14, 0.32], [k * 0.44, 1.115, 0.23]], 0.013, 19);
            tube([[k * 0.31, 1.135, 0.285], [k * 0.45, 1.113, 0.225]], 0.019, 19);
            blob(0.085, 0.055, 0.022, k * 0.37, 1.13, 0.335, 19, { n: 0.6 });
            tube([[k * 0.24, 1.14, 0.33], [k * 0.29, 1.27, 0.33], [k * 0.34, 1.33, 0.32]], 0.007, 19, 5);
            blob(0.064, 0.046, 0.015, k * 0.36, 1.36, 0.32, 19, { n: 0.75 });
            // tanque largo, protetor de motor tubular e baús laterais
            blob(0.07, 0.14, 0.22, k * 0.14, 0.86, 0.22, 3, { n: 0.66, taper: 0.3, tilt: 0.24 });
            tube([[k * 0.1, 0.72, 0.34], [k * 0.25, 0.6, 0.28], [k * 0.26, 0.42, 0.18], [k * 0.12, 0.3, 0.06]], 0.013, 6);
            blob(0.1, 0.17, 0.24, k * 0.31, 0.66, -0.7, 6, { n: 0.4 });
            box(0.012, 0.3, 0.02, k * 0.415, 0.66, -0.6, 9);
            tube([[k * 0.1, 0.44, -0.2], [k * 0.115, 0.4, -0.45], [k * 0.12, s.r, s.back]], 0.03, 9);
            tube([[k * 0.1, 0.38, -0.02], [k * 0.26, 0.37, -0.02]], 0.014, 9);
            cyl(0.1, 0.06, k * 0.17, 0.5, 0.13, 6, 18);
            tube([[k * 0.1, 0.86, -0.4], [k * 0.12, 0.88, -0.7], [k * 0.1, 0.95, -0.94]], 0.013, 9, 6);
        });
        add(new THREE.TorusGeometry(s.r + 0.035, 0.06, 6, 16, 1.6).scale(1, 1, 0.75).rotateZ(0.55).rotateY(-Math.PI / 2).translate(0, s.r, s.front), 13);
        blob(0.16, 0.11, 0.26, 0, 0.91, 0.12, 3, { n: 0.66, taper: 0.3, tilt: 0.14 });
        blob(0.14, 0.05, 0.24, 0, 0.865, -0.22, 9, { n: 0.6, taper: -0.1 });
        blob(0.13, 0.05, 0.22, 0, 0.93, -0.58, 9, { n: 0.6, taper: 0.1 });
        box(0.3, 0.02, 0.26, 0, 0.955, -0.88, 9);
        blob(0.075, 0.03, 0.03, 0, 0.88, -0.98, 8, { n: 0.6 });
        both((k) => blob(0.02, 0.02, 0.03, k * 0.17, 0.86, -0.97, 8));
        tube([[0, 0.86, -0.9], [0, 0.7, -0.97], [0, 0.56, -0.97]], 0.026, 9);
        blob(0.14, 0.2, 0.25, 0, 0.5, 0.05, 2, { n: 0.55 });
        blob(0.15, 0.03, 0.2, 0, 0.28, 0.1, 6, { n: 0.5, tilt: -0.12 });
        tube([[0, 0.76, -0.24], [0, 0.46, -0.42]], 0.035, 6);
        tube([[-0.08, 0.42, 0.24], [-0.15, 0.3, 0.1], [-0.17, 0.32, -0.3]], 0.024, 6);
        add(new THREE.CylinderGeometry(0.06, 0.05, 0.38, 16).rotateX(Math.PI / 2 + 0.3).translate(-0.2, 0.42, -0.48), 6);
    },

    rocam(s, { box, tube, cyl, blob, both, add, panel, strip }) {
        const [rf] = s.rim;
        // para-lama alto em bico, farol oval na máscara, para-brisa transparente com aro
        strip([[0.36, 0.86, 0.05], [0.5, 0.835, 0.085], [0.68, 0.84, 0.095], [0.86, 0.8, 0.085], [1.0, 0.74, 0.055], [1.07, 0.7, 0.02]], 0.035, 13);
        blob(0.118, 0.14, 0.07, 0, 1.0, 0.45, 19, { n: 0.72, tilt: -0.3 });
        add(new THREE.SphereGeometry(0.11, 24, 8, 0, Math.PI * 2, 0, 1.25).rotateX(Math.PI / 2).scale(1.1, 0.78, 0.5).translate(0, 0.945, 0.5), 17);
        strip([[0.545, 1.03, 0.1], [0.51, 1.1, 0.115], [0.475, 1.165, 0.118]], 0.05, 13);
        strip([[0.48, 1.155, 0.117], [0.43, 1.25, 0.115], [0.395, 1.33, 0.09], [0.38, 1.38, 0.045]], 0.012, 21);
        tube([[-0.118, 1.16, 0.45], [-0.115, 1.27, 0.385], [-0.07, 1.36, 0.35], [0, 1.385, 0.35], [0.07, 1.36, 0.35], [0.115, 1.27, 0.385], [0.118, 1.16, 0.45]], 0.0045, 16, 5);
        both((k) => {
            tube([[k * 0.1, 1.0, 0.395], [k * 0.1, 0.62, 0.56]], 0.03, 19);
            tube([[k * 0.1, 0.64, 0.555], [k * 0.1, rf, s.front]], 0.022, 19);
            blob(0.022, 0.19, 0.035, k * 0.118, 0.5, 0.635, 19, { n: 0.6, tilt: -0.44 });
            // guidão largo, protetor de mão, manete e retrovisor
            tube([[0, 1.06, 0.37], [k * 0.13, 1.08, 0.37], [k * 0.24, 1.13, 0.31], [k * 0.43, 1.11, 0.22]], 0.013, 19);
            tube([[k * 0.3, 1.128, 0.277], [k * 0.44, 1.108, 0.215]], 0.019, 19);
            tube([[k * 0.24, 1.125, 0.35], [k * 0.4, 1.1, 0.29]], 0.005, 16, 5);
            blob(0.1, 0.05, 0.02, k * 0.36, 1.13, 0.335, 19, { n: 0.55, tilt: 0.1 });
            tube([[k * 0.44, 1.11, 0.215], [k * 0.465, 1.12, 0.28], [k * 0.43, 1.13, 0.33]], 0.008, 19, 5);
            tube([[k * 0.22, 1.13, 0.33], [k * 0.27, 1.26, 0.33], [k * 0.33, 1.33, 0.32]], 0.007, 19, 5);
            blob(0.066, 0.045, 0.016, k * 0.36, 1.355, 0.32, 19, { n: 0.75 });
            blob(0.035, 0.017, 0.022, k * 0.19, 0.9, 0.44, 18);
            // abas do tanque, lateral que desce em faixa e rabeta
            panel([[0.43, 0.88], [0.34, 0.985], [0.12, 0.99], [-0.06, 0.915], [-0.04, 0.83], [0.1, 0.77], [0.3, 0.585], [0.4, 0.56], [0.47, 0.72]], k * 0.172, k * 0.03, 0.5, 3);
            panel([[-0.02, 0.9], [-0.3, 0.905], [-0.62, 0.945], [-0.84, 0.985], [-0.9, 0.955], [-0.72, 0.885], [-0.44, 0.79], [-0.3, 0.69], [-0.24, 0.57], [-0.17, 0.58], [-0.1, 0.74]], k * 0.128, k * 0.022, 0.18, 3);
            // mata-cachorro, balança, pedaleira, escape sob o banco e bagageiro
            tube([[k * 0.09, 0.72, 0.38], [k * 0.27, 0.66, 0.3], [k * 0.29, 0.48, 0.2], [k * 0.25, 0.36, 0.1], [k * 0.1, 0.3, 0.04]], 0.0145, 9);
            tube([[k * 0.1, 0.46, -0.16], [k * 0.12, 0.42, -0.42], [k * 0.12, s.rim[1], s.back]], 0.028, 9);
            tube([[k * 0.1, 0.38, -0.05], [k * 0.25, 0.37, -0.05]], 0.013, 6);
            box(0.06, 0.012, 0.05, k * 0.22, 0.385, -0.05, 9);
            tube([[k * 0.1, 0.38, -0.3], [k * 0.22, 0.48, -0.36]], 0.011, 6);
            add(new THREE.CylinderGeometry(0.064, 0.052, 0.5, 18).scale(0.85, 1, 1.15).rotateX(Math.PI / 2 + 0.3).translate(k * 0.17, 0.775, -0.69), 9);
            add(new THREE.CylinderGeometry(0.046, 0.046, 0.51, 14).rotateX(Math.PI / 2 + 0.3).translate(k * 0.17, 0.776, -0.692), 6);
            tube([[k * 0.1, 0.9, -0.5], [k * 0.15, 0.95, -0.72], [k * 0.15, 0.965, -1.0], [0, 0.965, -1.04]], 0.012, 9, 6);
            blob(0.032, 0.016, 0.02, k * 0.15, 0.84, -1.02, 8);
            tube([[k * 0.06, 0.84, -0.96], [k * 0.13, 0.84, -1.02]], 0.007, 9, 5);
            cyl(0.095, 0.03, k * 0.16, 0.46, 0.0 - k * 0.02, 6, 22);
        });
        // tanque e banco comprido
        blob(0.135, 0.09, 0.26, 0, 0.945, 0.17, 3, { n: 0.66, taper: 0.25, tilt: 0.16 });
        cyl(0.035, 0.014, 0, 1.03, 0.22, 2, 16);
        blob(0.135, 0.055, 0.46, 0, 0.905, -0.33, 9, { n: 0.55, taper: 0.1, tilt: 0.06 });
        // baú preto com faixa, placa de apoio, lanterna e para-lama traseiro
        blob(0.215, 0.165, 0.2, 0, 1.15, -0.86, 9, { n: 0.36 });
        blob(0.2185, 0.03, 0.2035, 0, 1.12, -0.86, 3, { n: 0.36 });
        box(0.4, 0.008, 0.008, 0, 1.165, -0.86, 2);
        box(0.3, 0.02, 0.3, 0, 0.98, -0.86, 9);
        blob(0.06, 0.028, 0.025, 0, 0.9, -1.03, 8, { n: 0.6 });
        strip([[-0.82, 0.9, 0.06], [-0.98, 0.84, 0.075], [-1.04, 0.72, 0.08], [-1.045, 0.56, 0.07]], 0.01, 9);
        // motor de um cilindro com aletas, radiador, protetor de cárter e curva do escape
        blob(0.13, 0.15, 0.2, 0, 0.47, 0.0, 2, { n: 0.52 });
        for (let i = 0; i < 7; i++) box(0.18, 0.01, 0.17, 0, 0.6 + i * 0.024, 0.1 + i * 0.006, i % 2 ? 9 : 6, -0.18);
        box(0.25, 0.19, 0.03, 0, 0.72, 0.33, 9, -0.2);
        blob(0.13, 0.025, 0.21, 0, 0.28, 0.09, 6, { n: 0.45, tilt: -0.16 });
        tube([[0, 0.92, 0.36], [0, 0.6, 0.32], [0, 0.32, 0.22]], 0.024, 9);
        tube([[0, 0.8, -0.2], [0, 0.5, -0.38]], 0.034, 6);
        tube([[-0.05, 0.64, 0.22], [-0.1, 0.5, 0.33], [-0.13, 0.32, 0.2], [-0.16, 0.36, -0.1], [-0.16, 0.62, -0.42]], 0.02, 6);
        tube([[0.125, 0.5, -0.1], [0.125, s.rim[1] + 0.085, s.back]], 0.008, 9, 5);
        tube([[0.125, 0.4, -0.1], [0.125, s.rim[1] - 0.085, s.back]], 0.008, 9, 5);
    },

    eletrica(s, { box, tube, cyl, blob, both, add }) {
        // roda larga com motor no cubo, prancha com a bateria, coluna fina e banco em caixa
        cyl(0.1, 0.1, 0, s.r, s.back, 6, 22);
        blob(0.15, 0.055, 0.33, 0, 0.205, 0.08, 3, { n: 0.45 });
        blob(0.135, 0.012, 0.3, 0, 0.262, 0.08, 9, { n: 0.45 });
        tube([[0, 0.24, 0.36], [0, 0.44, 0.45], [0, 0.98, 0.4]], 0.034, 3);
        blob(0.13, 0.22, 0.22, 0, 0.48, -0.34, 3, { n: 0.5, taper: 0.1 });
        blob(0.135, 0.05, 0.27, 0, 0.73, -0.38, 9, { n: 0.6, taper: 0.1 });
        blob(0.12, 0.12, 0.035, 0, 0.94, -0.68, 9, { n: 0.65, tilt: -0.12 });
        tube([[0, 0.72, -0.62], [0, 0.86, -0.67]], 0.022, 6);
        both((k) => {
            tube([[k * 0.1, 0.6, 0.47], [k * 0.105, s.r, s.front]], 0.021, 16);
            tube([[k * 0.1, 0.26, -0.24], [k * 0.12, s.r, s.back]], 0.022, 9);
            tube([[k * 0.115, 0.52, -0.42], [k * 0.12, 0.26, -0.54]], 0.024, 6);
            tube([[0, 0.98, 0.4], [k * 0.14, 1.03, 0.38], [k * 0.31, 1.0, 0.26]], 0.012, 19);
            tube([[k * 0.22, 1.02, 0.325], [k * 0.34, 0.995, 0.24]], 0.019, 19);
            tube([[k * 0.17, 1.03, 0.36], [k * 0.21, 1.13, 0.36], [k * 0.25, 1.18, 0.35]], 0.005, 16, 5);
            add(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 18).rotateX(Math.PI / 2).translate(k * 0.27, 1.2, 0.35), 19);
        });
        tube([[-0.1, 0.62, 0.47], [0, 0.64, 0.465], [0.1, 0.62, 0.47]], 0.022, 19);
        blob(0.065, 0.055, 0.05, 0, 0.86, 0.46, 19, { n: 0.8 });
        lamp(add, 0.06, 1, 1, 0.86, 0.497);
        blob(0.06, 0.03, 0.045, 0, 1.03, 0.39, 19, { n: 0.7 });
        for (const [z, part, tilt] of [[s.front, 13, 0.9], [s.back, 9, 0.9]])
            add(new THREE.TorusGeometry(s.r + 0.03, 0.075, 6, 16, 1.5).scale(1, 1, 0.9).rotateZ(tilt).rotateY(-Math.PI / 2).translate(0, s.r, z), part);
        blob(0.05, 0.025, 0.02, 0, 0.52, -0.8, 8, { n: 0.6 });
        tube([[0, 0.5, -0.56], [0, 0.52, -0.79]], 0.012, 9);
    },

    patinete(s, { box, tube, cyl, blob, both, add }) {
        // prancha com a bateria, coluna dobrável, guidão, motor no cubo da frente
        blob(0.085, 0.034, 0.36, 0, 0.125, -0.06, 9, { n: 0.4 });
        blob(0.076, 0.006, 0.29, 0, 0.16, -0.06, 2, { n: 0.4 });
        tube([[0, 0.13, 0.25], [0, 0.17, 0.33], [0, 0.24, 0.39]], 0.032, 9);
        cyl(0.055, 0.045, 0, s.r, s.front, 16, 18);
        both((k) => {
            tube([[k * 0.042, 0.25, 0.4], [k * 0.05, s.r, s.front]], 0.015, 19);
            tube([[k * 0.05, 0.12, -0.36], [k * 0.05, s.r, s.back]], 0.013, 9);
            tube([[0, 1.1, 0.325], [k * 0.24, 1.1, 0.31]], 0.012, 19);
            tube([[k * 0.13, 1.1, 0.317], [k * 0.245, 1.1, 0.31]], 0.018, 19);
        });
        tube([[0, 0.24, 0.4], [0, 0.6, 0.37], [0, 1.1, 0.325]], 0.024, 13);
        blob(0.03, 0.05, 0.03, 0, 0.29, 0.4, 19, { n: 0.7 });
        blob(0.045, 0.014, 0.035, 0, 1.115, 0.32, 19, { n: 0.6 });
        tube([[-0.11, 1.085, 0.33], [-0.17, 1.075, 0.35]], 0.005, 16, 5);
        lamp(add, 0.024, 1, 1, 1.02, 0.355);
        for (const [z, part, tilt] of [[s.front, 19, 0.75], [s.back, 9, 0.75]])
            add(new THREE.TorusGeometry(s.r + 0.016, 0.034, 6, 14, 1.7).scale(1, 1, 0.9).rotateZ(tilt).rotateY(-Math.PI / 2).translate(0, s.r, z), part);
        blob(0.022, 0.014, 0.012, 0, 0.215, -0.55, 8, { n: 0.6 });
        tube([[0.06, 0.1, 0.1], [0.1, 0.02, 0.14]], 0.006, 6, 5);
    }
};

/**
 * Monta a malha.
 * @param {'moto'|'scooter'} kind
 * @param {{ wheel: number[], plate: number[], size: number[] }} atlas roda (centro e raio em px), uv da placa e tamanho do atlas
 */
export function motoGeometry(kind, { wheel, plate, size }) {
    const s = MOTOS[kind];
    const pos = [], nor = [], uv = [], car = [], idx = [];
    // Roda fora da medida comum: o raio vai somado de 1 (o shader só o usa para girar).
    let hub = s.r;
    const add = (g, part, map = null) => {
        const base = pos.length / 3;
        const { position, normal } = g.attributes;
        for (let i = 0; i < position.count; i++) {
            const p = [position.getX(i), position.getY(i), position.getZ(i)];
            pos.push(...p);
            nor.push(normal.getX(i), normal.getY(i), normal.getZ(i));
            uv.push(...(map ? map(p) : [0, 0]));
            car.push(s.front, s.back, hub + 0.055, part);
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
        else for (let i = 0; i < position.count; i++) idx.push(base + i);
        g.dispose();
    };
    const box = (w, h, d, x, y, z, part, rx = 0) => add(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), part);
    const tube = (pts, r, part, n = 8) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v3)), Math.max(4, pts.length * 5), r, n), part);
    const cyl = (r, len, x, y, z, part, n = 18) => add(new THREE.CylinderGeometry(r, r, len, n).rotateZ(Math.PI / 2).translate(x, y, z), part);
    /** Volume liso: elipsoide com cantos (n < 1 deixa mais quadrado) e ponta afinada para trás. */
    const blob = (rx, ry, rz, x, y, z, part, { n = 0.8, taper = 0, tilt = 0 } = {}) => {
        const g = new THREE.SphereGeometry(1, 18, 12);
        const a = g.attributes.position;
        for (let i = 0; i < a.count; i++) {
            const p = [a.getX(i), a.getY(i), a.getZ(i)].map((k) => Math.sign(k) * Math.abs(k) ** n);
            const slim = 1 - taper * (0.5 - p[2] / 2);
            a.setXYZ(i, p[0] * rx * slim, p[1] * ry * (1 - taper * 0.4 * (0.5 - p[2] / 2)), p[2] * rz);
        }
        g.rotateX(tilt).translate(x, y, z);
        g.computeVertexNormals();
        add(g, part);
    };
    const both = (fn) => { fn(1); fn(-1); };
    /** Chapa lateral: contorno em (z, y), a `x` m do eixo, com `thick` de espessura e curvatura `bend` (1/m). */
    const panel = (outline, x, thick, bend, part) => {
        const shape = new THREE.Shape(new THREE.SplineCurve([...outline, outline[0]].map(([z, y]) => new THREE.Vector2(z, y))).getPoints(54));
        const g = new THREE.ExtrudeGeometry(shape, { depth: Math.abs(thick), bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 2, steps: 1 });
        const a = g.attributes.position, zc = outline.reduce((n, [z]) => n + z, 0) / outline.length, yc = outline.reduce((n, [, y]) => n + y, 0) / outline.length;
        const k = Math.sign(x);
        for (let i = 0; i < a.count; i++) {
            const z = a.getX(i), y = a.getY(i), out = Math.abs(x) + a.getZ(i) - Math.abs(thick) - bend * ((z - zc) ** 2 + 0.7 * (y - yc) ** 2);
            a.setXYZ(i, k * out, y, z);
        }
        // (z, y, x) troca a mão dos triângulos; do outro lado, o espelho destroca.
        if (k > 0) for (let i = 0; i < a.count; i += 3) {
            const t = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)];
            a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
            a.setXYZ(i + 2, ...t);
        }
        g.computeVertexNormals();
        add(g, part);
    };
    /** Folha abaulada ao longo de (z, y, meia largura); `crown` m mais baixa nas bordas. Visível dos dois lados. */
    const strip = (line, crown, part) => {
        const n = 8, at = [], tri = [];
        for (const [z, y, w] of line) for (let i = 0; i <= n; i++) {
            const u = i / n * 2 - 1;
            at.push(u * w, y - crown * u * u, z);
        }
        for (let j = 0; j < line.length - 1; j++) for (let i = 0; i < n; i++) {
            const a = j * (n + 1) + i, b = a + n + 1;
            tri.push(a, b, a + 1, a + 1, b, b + 1);
        }
        for (const flip of [false, true]) {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
            g.setIndex(flip ? tri.map((_, i) => tri[i - i % 3 + [0, 2, 1][i % 3]]) : tri);
            g.computeVertexNormals();
            add(g, part);
        }
    };

    // ---- rodas: pneu, disco do atlas dos dois lados e disco de freio ----
    const { tyre } = s;
    /** Pneu misto, aro preto, 32 raios cruzados, cubo e discos de freio. */
    function wire(z, fat) {
        const r = s.rim[z > 0 ? 0 : 1], t = z > 0 ? tyre * 0.86 : tyre * 1.1;
        const spin = (g, part, map) => add(g.translate(0, r, z), part, map);
        const shine = () => [(wheel[0]) / size[0], 1 - wheel[1] / size[1]];
        hub = r + 1;
        spin(new THREE.TorusGeometry(r - t, t, 10, 40).scale(1, 1, z > 0 ? 1.05 : fat).rotateY(Math.PI / 2), 4);
        // gomos do cravo
        for (let i = 0; i < 34; i++) for (const k of [1, -1]) spin(new THREE.BoxGeometry(t * 0.95, 0.012, 0.03).translate(k * t * 0.55, r - 0.006, 0).rotateX((i + (k > 0 ? 0.5 : 0)) / 34 * Math.PI * 2), 4);
        const rim = r - t * 1.9;
        spin(new THREE.TorusGeometry(rim, 0.012, 6, 36).scale(1, 1, 2.2).rotateY(Math.PI / 2), 4);
        for (let i = 0; i < 32; i++) {
            const k = i % 2 ? 1 : -1, a = i / 32 * Math.PI * 2, b = a + (i % 4 < 2 ? 0.5 : -0.5);
            const from = v3([k * 0.045, Math.sin(b) * 0.045, Math.cos(b) * 0.045]), to = v3([k * 0.008, Math.sin(a) * rim, Math.cos(a) * rim]);
            const way = to.clone().sub(from);
            spin(new THREE.CylinderGeometry(0.0022, 0.0022, way.length(), 3, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()))
                .translate(...from.add(to).multiplyScalar(0.5).toArray()), 5, shine);
        }
        spin(new THREE.CylinderGeometry(0.046, 0.046, 0.11, 16).rotateZ(Math.PI / 2), 4);
        hub = s.r;
        const still = z > 0 ? 16 : 6;
        for (const k of z > 0 ? [1, -1] : [-1]) {
            add(new THREE.RingGeometry(0.085, z > 0 ? 0.145 : 0.11, 30).rotateY(k * Math.PI / 2).translate(k * 0.066, r, z), still);
            add(new THREE.RingGeometry(0.085, z > 0 ? 0.145 : 0.11, 30).rotateY(-k * Math.PI / 2).translate(k * 0.063, r, z), still);
        }
        cyl(0.014, 0.25, 0, r, z, z > 0 ? 19 : 9, 10);
        if (z < 0) cyl(0.085, 0.008, 0.1, r, z, 9, 20);
        blob(0.02, 0.05, 0.032, z > 0 ? 0.085 : -0.085, r + (z > 0 ? 0.07 : 0.02), z - 0.1, z > 0 ? 19 : 9);
    }
    for (const z of [s.front, s.back]) {
        const fat = z < 0 ? s.wide ?? 1.35 : Math.min(1.25, s.wide ?? 1.05);
        if (s.rim) {
            wire(z, fat);
            continue;
        }
        add(new THREE.TorusGeometry(s.r - tyre, tyre, 10, 26).scale(1, 1, fat).rotateY(Math.PI / 2).translate(0, s.r, z), 4);
        const rim = s.r - tyre * 1.45;
        both((k) => add(new THREE.CircleGeometry(rim, 26).rotateY(k * Math.PI / 2).translate(k * 0.024, s.r, z), 5,
            (p) => [(wheel[0] + (p[2] - z) / rim * wheel[2]) / size[0], 1 - (wheel[1] + (p[1] - s.r) / rim * wheel[2]) / size[1]]));
        cyl(Math.min(0.1, s.r * 0.45), 0.006, 0.05, s.r, z, z > 0 ? 16 : 6, 20);
        if (s.wide > 1.3 && z > 0) cyl(0.135, 0.006, -0.05, s.r, z, 16, 24);
        cyl(0.022, s.stand ? 0.1 : 0.17, 0, s.r, z, z > 0 ? 16 : 6, 10);
    }

    SHAPES[kind](s, { box, tube, cyl, blob, both, add, panel, strip });
    // descanso lateral e placa
    if (!s.stand) tube([[0.09, 0.3, 0.02], [0.17, 0.1, 0.0], [0.19, 0.035, 0.03]], 0.009, 22, 6);
    const back = s.tail;
    if (back) add(new THREE.PlaneGeometry(0.235, 0.15).rotateY(Math.PI).translate(0, s.plate, back), 10, () => plate);
    if (back) box(0.245, 0.16, 0.008, 0, s.plate, back + 0.014, 2);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aCar', new THREE.Float32BufferAttribute(car, 4));
    g.setIndex(idx);
    return g;
}
