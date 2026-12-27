/**
 * Bonde da Praça das Bandeiras: carro fechado 46, com lanterna de teto (clerestório), pintura
 * vermelho-carmim e creme, frisos de latão, bancos de madeira visíveis pelas janelas e farol
 * aceso à noite. O inventário só confirma que "o bondinho" faz parte do conjunto da praça;
 * número, cores e medidas (10,1 × 2,4 m de caixa) são ESTIMATIVA de modelo.
 *
 * O chão do interior e as ruas do mapa são de far.js; o enrocamento, as placas e os números
 * dos canais ficam com os marcos (landmarks.js).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyWorldUV } from '../../shared/gfx/core.js';
import { steel, lit, surf } from './batch.js';
import { P } from './props.js';

export const painter = (text, bg, fg, font) => (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = font;
    g.fillText(text, w / 2, h / 2 + 2);
};

let glassKit = null;

/**
 * Peças do bonde no referencial do carro (x ao longo do trilho, y = 0 no piso da praça):
 *   parts  lataria, truques, bancos e trilhos, prontos para `batch.add`;
 *   bed    leito de pedra de 13,2 × 3,4 m, para o chão (ground.js);
 *   glass  geometria e material dos vidros (um par só, reaproveitado a cada montagem).
 */
export function streetcar(batch) {
    // pintura da CSTC, pela foto: creme, faixa ocre sob as janelas, saia e testeira marrons
    const cream = 0xefe3b4;
    const brown = 0x3b2a22;
    const ochre = 0xa9691f;
    const roof = 0xe4dcc4;
    const brass = 0xc9a048;
    const dark = 0x222628;
    const wood = 0x74492a;
    const rail = 0x8f969c;

    const bed = new THREE.BoxGeometry(13.2, 0.08, 3.4);
    bed.translate(0, 0.04, 0);
    applyWorldUV(bed, 1.4);

    const parts = [
        // Dormentes e trilhos de aço
        ...Array.from({ length: 15 }, (_, k) => P.box(0.22, 0.05, 2.2, -5.8 + k * 0.83, 0.085, 0, 0x4b3626)),
        steel(P.box(12.6, 0.075, 0.08, 0, 0.125, -0.74, rail)),
        steel(P.box(12.6, 0.075, 0.08, 0, 0.125, 0.74, rail)),

        // Truque ferroviário (chassi inferior e salva-vidas)
        P.box(9.4, 0.30, 1.86, 0, 0.58, 0, dark),
        P.box(0.65, 0.06, 1.9, -4.95, 0.28, 0, dark),
        P.box(0.65, 0.06, 1.9, 4.95, 0.28, 0, dark),

        // Piso de madeira e bancos transversais internos (visíveis pelas janelas!)
        P.box(10.1, 0.10, 2.34, 0, 0.78, 0, wood),
        ...Array.from({ length: 7 }, (_, k) => P.box(0.42, 0.42, 0.72, -3.3 + k * 1.1, 1.02, -0.68, 0x8b5832)),
        ...Array.from({ length: 7 }, (_, k) => P.box(0.42, 0.42, 0.72, -3.3 + k * 1.1, 1.02, 0.68, 0x8b5832)),

        // Lateral creme, faixa ocre e saia marrom
        surf(P.box(10.1, 0.82, 2.40, 0, 1.24, 0, cream), 0.3),
        surf(P.box(10.14, 0.22, 2.43, 0, 1.6, 0, ochre), 0.3),
        surf(P.box(10.16, 0.34, 2.44, 0, 0.8, 0, brown), 0.36),
        P.box(10.14, 0.12, 2.42, 0, 1.78, 0, cream),

        // Cabeceiras boleadas (frente e ré)
        ...[-5.02, 5.02].flatMap((x) => [
            surf(P.cyl(1.18, 1.2, 0.92, x, 1.24, 0, cream, 28), 0.3),
            surf(P.cyl(1.205, 1.205, 0.22, x, 1.6, 0, ochre, 28), 0.3),
            surf(P.cyl(1.215, 1.2, 0.34, x, 0.8, 0, brown, 28), 0.36),
            surf(P.cyl(1.21, 1.21, 0.3, x, 2.98, 0, brown, 28), 0.32),
            surf(P.cyl(1.12, 1.27, 0.2, x, 3.22, 0, roof, 28), 0.8)
        ]),

        // Testeira marrom com o letreiro e teto de lona clara, abaulado
        surf(P.box(10.3, 0.3, 2.46, 0, 2.98, 0, brown), 0.32),
        surf(P.box(10.1, 0.12, 2.54, 0, 3.18, 0, roof), 0.8),
        surf(P.box(10.1, 0.1, 2.1, 0, 3.28, 0, roof), 0.8),
        surf(P.box(10.1, 0.07, 1.4, 0, 3.35, 0, roof), 0.8),

        // Alavanca pantográfica / trole de bronze no teto
        P.box(1.1, 0.08, 0.7, -0.6, 3.58, 0, dark),
        P.tube([[-0.6, 3.6, 0], [0.9, 4.1, 0], [4.6, 4.92, 0]], 0.042, dark),
        surf(P.cyl(0.09, 0.09, 0.16, 4.65, 4.94, 0, brass, 10, Math.PI / 2), 0.3, 0.75)
    ];

    for (const s of [-1, 1]) {
        // Para-choques, aros dos faróis de latão e estribos
        parts.push(
            P.box(0.22, 0.18, 2.2, s * 6.22, 0.72, 0, dark),
            surf(P.cyl(0.21, 0.23, 0.16, s * 6.18, 1.32, 0, brass, 16, 0, Math.PI / 2), 0.3, 0.75),
            P.box(10.2, 0.07, 0.08, 0, 2.83, s * 1.21, cream)
        );
        // Montantes de madeira/creme entre as janelas laterais
        for (let i = -5; i <= 5; i++) {
            parts.push(P.box(0.2, 1.02, 0.09, i * 0.88, 2.34, s * 1.18, cream));
            if (i < 5) for (const [w, h, x, y] of [[0.68, 0.05, 0.44, 1.92], [0.68, 0.05, 0.44, 2.66], [0.05, 0.74, 0.12, 2.29], [0.05, 0.74, 0.76, 2.29]]) parts.push(P.box(w, h, 0.07, i * 0.88 + x, y, s * 1.19, 0x6b3a22));
        }
        // Montantes das cabeceiras e portas sanfonadas de madeira
        for (const k of [-1, 1]) {
            parts.push(
                P.box(0.09, 1.02, 0.09, s * 6.08, 2.34, k * 0.44, cream),
                P.box(0.82, 1.88, 0.07, k * 4.55, 1.76, s * 1.19, wood),
                P.box(0.88, 0.07, 0.34, k * 4.55, 0.52, s * 1.28, dark)
            );
        }
        // Rodas ferroviárias e mancais nos 2 truques
        for (const x of [-3.45, -2.15, 2.15, 3.45]) {
            parts.push(
                P.cyl(0.37, 0.37, 0.16, x, 0.52, s * 0.74, dark, 16, Math.PI / 2),
                steel(P.cyl(0.23, 0.23, 0.19, x, 0.52, s * 0.74, rail, 12, Math.PI / 2))
            );
        }
        const line = batch.sign(256, 56, 1.48, 0.32, painter('SANTOS  42', '#3b2a22', '#f3ead0', 'bold 38px Arial'), { key: 'bonde:linha' });
        const number = batch.sign(64, 40, 0.42, 0.26, painter('46', '#3b2a22', '#c79a4a', 'bold 30px Arial'), { key: 'bonde:46' });
        const crest = batch.sign(160, 72, 1.0, 0.45, (g, w, h) => {
            g.fillStyle = '#efe3b4';
            g.fillRect(0, 0, w, h);
            g.font = 'bold 60px Arial';
            [...'CSTC'].forEach((c, k) => {
                g.fillStyle = k % 3 ? '#2b7488' : '#b98327';
                g.fillText(c, 32 + k * 32, h / 2 + 4);
            });
        }, { key: 'bonde:cstc' });
        parts.push(
            line.rotateY(s * Math.PI / 2).translate(s * 5.64 + s * 0.62, 3.0, 0),
            crest.rotateY(s < 0 ? Math.PI : 0).translate(s * -2.6, 1.22, 1.212 * s),
            number.rotateY(s < 0 ? Math.PI : 0).translate(0, 0.8, 1.232 * s)
        );
    }
    // Lentes dos faróis e luz interna do salão
    parts.push(
        lit(P.cyl(0.17, 0.17, 0.05, 6.25, 1.32, 0, 0xfff3d1, 14, 0, Math.PI / 2), 9),
        lit(P.cyl(0.17, 0.17, 0.05, -6.25, 1.32, 0, 0xfff3d1, 14, 0, Math.PI / 2), 9),
        lit(P.box(8.2, 0.08, 1.1, 0, 2.74, 0, 0xffdfae), 5)
    );

    // Vidros semitransparentes e reflexivos (deixam ver os bancos internos e refletem o céu!)
    if (!glassKit) {
        const panes = [
            new THREE.PlaneGeometry(8.8, 0.96).translate(0, 2.34, 1.18),
            new THREE.PlaneGeometry(8.8, 0.96).rotateY(Math.PI).translate(0, 2.34, -1.18),
            new THREE.CylinderGeometry(1.15, 1.15, 0.94, 14, 1, true, 0.15, Math.PI - 0.3).translate(5.02, 2.34, 0),
            new THREE.CylinderGeometry(1.15, 1.15, 0.94, 14, 1, true, Math.PI + 0.15, Math.PI - 0.3).translate(-5.02, 2.34, 0)
        ];
        glassKit = {
            geometry: mergeGeometries(panes),
            material: new THREE.MeshStandardMaterial({
                color: 0x1b3340, roughness: 0.09, metalness: 0.1,
                transparent: true, opacity: 0.56, envMapIntensity: 1.4, side: THREE.DoubleSide
            })
        };
        panes.forEach((g) => g.dispose());
    }
    return { parts, bed, glass: glassKit };
}
