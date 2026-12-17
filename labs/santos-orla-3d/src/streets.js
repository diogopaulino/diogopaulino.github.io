/** Referências urbanas da orla. Medidas aproximadas na escala do passeio. */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { CANALS, LAND_Y, ZONES, sandY } from './config.js';
import { P, instances, propMaterial, signTexture } from './props.js';

function plaque(text, width, height, bg, fg = '#ffffff') {
    const map = signTexture([text], { w: 512, h: 128, font: 'bold 70px Arial', bg, fg });
    return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map }));
}

// Bonde fechado 46, em vermelho e metal, com o letreiro da linha 39.
// https://www.santos.sp.gov.br/?q=noticia/bonde-da-orla-resgata-identidade-e-recebe-decoracao-natalina
function streetcar() {
    const g = new THREE.Group();
    const metal = 0xb8bab1, red = 0xae1f20, dark = 0x252927, glass = 0x213744;
    const pieces = [
        P.box(12, 0.12, 4.6, 0, 0.05, 0, 0xbdbeb4),
        P.box(9.7, 0.32, 1.9, 0, 0.64, 0, dark),
        P.box(10.2, 1.08, 2.41, 0, 1.26, 0, red),
        P.box(10.1, 1.17, 2.32, 0, 2.32, 0, glass),
        P.box(10.22, 0.14, 2.45, 0, 1.78, 0, metal),
        P.box(10.28, 0.28, 2.49, 0, 3.01, 0, red),
        P.box(10.5, 0.13, 2.62, 0, 3.2, 0, 0x665846),
        P.box(8.98, 0.27, 1.75, 0, 3.37, 0, metal),
        P.tube([[-0.6, 3.52, 0], [0.5, 3.92, 0], [4.8, 4.95, 0]], 0.048, dark),
        P.box(0.08, 0.08, 0.79, 4.8, 4.95, 0, dark)
    ];
    for (const s of [-1, 1]) {
        pieces.push(P.box(11.8, 0.08, 0.087, 0, 0.15, s * 0.74, dark),
            P.box(10.1, 0.07, 0.08, 0, 2.66, s * 1.16, metal),
            P.box(10.2, 0.08, 0.08, 0, 0.81, s * 1.2, metal),
            P.box(0.19, 0.19, 2.58, s * 5.13, 0.74, 0, dark),
            P.cyl(0.19, 0.19, 0.14, s * 5.13, 1.4, 0, 0xf7e8bb, 16, 0, Math.PI / 2));
        for (let i = -6; i <= 6; i++) pieces.push(P.box(0.1, 1.16, 0.13, i * 0.84, 2.32, s * 1.15, metal));
        for (const x of [-3.47, -2.17, 2.17, 3.47]) {
            pieces.push(P.cyl(0.37, 0.37, 0.19, x, 0.53, s * 0.8, dark, 16, Math.PI / 2),
                P.cyl(0.21, 0.21, 0.22, x, 0.53, s * 0.8, 0x606054, 12, Math.PI / 2));
        }
        for (const k of [-1, 1]) {
            pieces.push(P.box(0.1, 1.14, 0.1, s * 5.05, 2.32, k * 0.44, metal),
                P.box(0.76, 0.94, 0.08, k * 4.63, 1.24, s * 1.22, 0x853526),
                P.box(0.83, 0.1, 0.36, k * 4.63, 0.55, s * 1.25, dark));
        }
        const line = plaque('39  PRAIA', 1.54, 0.35, '#201b18', '#fff3bc');
        line.rotation.y = s * Math.PI / 2;
        line.position.set(s * 5.151, 2.96, 0);
        const number = plaque('46', 1.25, 0.58, '#ae1f20', '#ffdfac');
        number.rotation.y = s < 0 ? Math.PI : 0;
        number.position.set(0, 1.26, 1.21 * s);
        g.add(line, number);
    }
    const body = new THREE.Mesh(P.merge(pieces), propMaterial());
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    g.position.set(-116, LAND_Y, 15.5);
    return g;
}

export function addStreetDetails(root, blockers) {
    root.add(streetcar());
    blockers.push({ x0: -121.4, x1: -110.6, z0: 14, z1: 17, h: 3.6 });
    const poles = [];
    for (const c of CANALS) {
        const sign = plaque('CANAL ' + c.id, 1.52, 0.41, '#005472');
        sign.position.set(c.x, LAND_Y + 2.42, 6.9);
        const back = sign.clone();
        back.rotation.y = Math.PI;
        back.position.z -= 0.062;
        poles.push({ x: c.x, y: LAND_Y, z: 6.87 });
        root.add(sign, back);
    }
    root.add(instances(P.merge([P.cyl(0.042, 0.055, 2.7, 0, 1.35, 0, 0x9eaaa9),
        P.box(1.58, 0.47, 0.05, 0, 2.42, 0, 0xd8e1e3)]), propMaterial(), poles));
    const cinema = plaque('CINE ARTE', 3.55, 0.76, '#202b44', '#ffedb8');
    cinema.position.set(-66.3, LAND_Y + 2.47, 39.15);
    root.add(cinema);

    // Alameda de palmeiras no canteiro da Ana Costa.
    const grove = [];
    for (let z = -38; z > -475; z -= 12) {
        if (Math.abs((96 + z) % 64) < 5) continue;
        grove.push({ x: -104, z, y: LAND_Y, ry: z, s: 1 + 0.08 * Math.cos(z) });
    }
    const palm = [P.cyl(0.18, 0.34, 9, 0, 4.5, 0, 0x887459)];
    for (let k = 0; k < 13; k++) {
        const a = k * 2.4;
        const frond = new THREE.SphereGeometry(1, 7, 4);
        frond.scale(0.46, 0.17, 1.98);
        frond.rotateX(0.4 * Math.sin(k * 3.1 + 1));
        frond.translate(0, 9 + 0.35 * Math.sin(k), 1.61);
        frond.rotateY(a);
        palm.push(P.geo(frond, k % 2 ? 0x365933 : 0x607d37));
    }
    const avenue = instances(P.merge(palm), propMaterial(), grove);
    avenue.userData.staticBatch = true;
    root.add(avenue);

    // Enrocamento na transição da praia para o estuário.
    const rnd = seeded(257);
    const stones = [];
    for (let k = 0; k < 310; k++) {
        const x = 268 + rnd() * 84;
        if (Math.abs(x - CANALS[6].x) < 4 || (x > 331 && x < 345)) continue;
        const z = ZONES.wall + 0.37 + 4.1 * rnd();
        stones.push({ x, z, y: Math.max(sandY(x, z), 1.64 - 0.41 * (z - ZONES.wall)) + rnd() * 0.32,
            s: 0.43 + rnd() * 0.8, ry: rnd() * 6.28, rx: rnd() * 3.1,
            color: rnd.pick([0x676661, 0x6c655b, 0x514d45, 0x413e38, 0x978980]) });
    }
    const rocks = instances(new THREE.DodecahedronGeometry(1), new THREE.MeshStandardMaterial({
        roughness: 0.87, flatShading: true
    }), stones, { colors: true, receive: true });
    rocks.userData.staticBatch = true;
    root.add(rocks);
}
