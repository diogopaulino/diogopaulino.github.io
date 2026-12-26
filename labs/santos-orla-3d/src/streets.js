/**
 * Referências urbanas autênticas da orla de Santos:
 *   - Bonde Histórico 46 sobre leito de paralelepípedos e trilhos de aço na Praça das Bandeiras,
 *     com lanterna de teto (clerestório), pintura patrimônio vermelho-carmim e creme, frisos de
 *     latão, bancos internos de madeira visíveis pelas janelas envidraçadas e farol aceso à noite;
 *   - Placas esmaltadas azuis dos Canais 1–7 fundidas num único atlas (1 draw call para 14 faces!);
 *   - Letreiro do Cine Arte Posto 4, alameda de palmeiras da Av. Ana Costa e enrocamento granítico.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr } from '../../shared/gfx/textures.js';
import { applyWorldUV, seeded } from '../../shared/gfx/core.js';
import { CANALS, LAND_Y, ZONES, sandY } from './config.js';
import { P, instances, propMaterial, signTexture } from './props.js';

function plaque(text, width, height, bg, fg = '#ffffff') {
    const map = signTexture([text], { w: 512, h: 128, font: 'bold 68px Arial', bg, fg });
    return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map, roughness: 0.55 }));
}

/** Atlas único com as 7 placas dos canais (nome + avenida) → 1 draw call em vez de 14! */
function canalSignsMesh() {
    const w = 512;
    const rowH = 128;
    const h = rowH * 8;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#0a4a6e';
    g.fillRect(0, 0, w, h);

    CANALS.forEach((cn, i) => {
        const y0 = i * rowH;
        g.fillStyle = '#0b4f75';
        g.fillRect(4, y0 + 4, w - 8, rowH - 8);
        g.strokeStyle = 'rgba(255,255,255,0.82)';
        g.lineWidth = 4;
        g.strokeRect(10, y0 + 10, w - 20, rowH - 20);
        g.fillStyle = '#ffffff';
        g.font = 'bold 52px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(`CANAL ${cn.id}`, w / 2, y0 + 48);
        g.fillStyle = '#cfe8f7';
        g.font = '600 24px Arial, sans-serif';
        g.fillText(cn.avenue, w / 2, y0 + 93);
    });

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const geos = [];
    CANALS.forEach((cn, i) => {
        // Canvas Y=0 fica no topo → V=1 no UV do Three.js
        const vTop = 1 - (i * rowH) / h;
        const vBot = 1 - ((i + 1) * rowH) / h;
        for (const side of [1, -1]) {
            const p = new THREE.PlaneGeometry(1.56, 0.44);
            if (side < 0) p.rotateY(Math.PI);
            p.translate(cn.x, LAND_Y + 2.42, 6.87 + side * 0.032);
            const uv = p.attributes.uv;
            for (let k = 0; k < uv.count; k++) {
                uv.setY(k, uv.getY(k) > 0.5 ? vTop - 0.002 : vBot + 0.002);
            }
            geos.push(p);
        }
    });
    const merged = mergeGeometries(geos);
    geos.forEach((p) => p.dispose());
    const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.1 }));
    mesh.castShadow = false;
    return mesh;
}

/** Bonde fechado histórico 46 de Santos, com leito de trilhos, interior e farol noturno. */
function streetcar() {
    const g = new THREE.Group();
    const cream = 0xf2e7cf;
    const red = 0x9e1c1e;
    const brass = 0xc9a048;
    const dark = 0x222628;
    const wood = 0x74492a;
    const steel = 0x8f969c;

    // Leito de pedra + dormentes + trilhos de aço
    const cobbleBed = new THREE.BoxGeometry(13.2, 0.08, 3.4);
    cobbleBed.translate(0, 0.04, 0);
    applyWorldUV(cobbleBed, 1.4);
    const bedMesh = new THREE.Mesh(cobbleBed, pbr('concrete', { color: 0x9c968b, roughness: 0.9, normalScale: 1.2 }));
    bedMesh.receiveShadow = true;
    g.add(bedMesh);

    const pieces = [
        // Dormentes e trilhos de aço
        ...Array.from({ length: 15 }, (_, k) => P.box(0.22, 0.05, 2.2, -5.8 + k * 0.83, 0.085, 0, 0x4b3626)),
        P.box(12.6, 0.075, 0.08, 0, 0.125, -0.74, steel),
        P.box(12.6, 0.075, 0.08, 0, 0.125, 0.74, steel),

        // Truque ferroviário (chassi inferior e salva-vidas)
        P.box(9.4, 0.30, 1.86, 0, 0.58, 0, dark),
        P.box(0.65, 0.06, 1.9, -4.95, 0.28, 0, dark),
        P.box(0.65, 0.06, 1.9, 4.95, 0.28, 0, dark),

        // Piso de madeira e bancos transversais internos (visíveis pelas janelas!)
        P.box(10.1, 0.10, 2.34, 0, 0.78, 0, wood),
        ...Array.from({ length: 7 }, (_, k) => P.box(0.42, 0.42, 0.72, -3.3 + k * 1.1, 1.02, -0.68, 0x8b5832)),
        ...Array.from({ length: 7 }, (_, k) => P.box(0.42, 0.42, 0.72, -3.3 + k * 1.1, 1.02, 0.68, 0x8b5832)),

        // Saia carmim + friso dourado + faixa creme sob as janelas
        P.box(10.1, 0.82, 2.40, 0, 1.24, 0, red),
        P.box(10.16, 0.07, 2.44, 0, 1.66, 0, brass),
        P.box(10.14, 0.18, 2.42, 0, 1.78, 0, cream),

        // Cabeceiras boleadas (frente e ré)
        P.cyl(1.18, 1.2, 0.92, 5.02, 1.24, 0, red, 16),
        P.cyl(1.18, 1.2, 0.92, -5.02, 1.24, 0, red, 16),
        P.cyl(1.20, 1.20, 0.07, 5.02, 1.66, 0, brass, 16),
        P.cyl(1.20, 1.20, 0.07, -5.02, 1.66, 0, brass, 16),

        // Testeira superior carmim, beiral do teto de madeira envernizada e lanterna (clerestório)
        P.box(10.3, 0.26, 2.46, 0, 2.98, 0, red),
        P.cyl(1.21, 1.21, 0.26, 5.02, 2.98, 0, red, 16),
        P.cyl(1.21, 1.21, 0.26, -5.02, 2.98, 0, red, 16),
        P.box(10.6, 0.12, 2.58, 0, 3.16, 0, 0x5c4c3e),
        P.cyl(1.26, 1.26, 0.12, 5.02, 3.16, 0, 0x5c4c3e, 16),
        P.cyl(1.26, 1.26, 0.12, -5.02, 3.16, 0, 0x5c4c3e, 16),
        P.box(8.6, 0.28, 1.54, 0, 3.35, 0, cream),
        P.box(8.8, 0.08, 1.66, 0, 3.52, 0, 0x5c4c3e),

        // Alavanca pantográfica / trole de bronze no teto
        P.box(1.1, 0.08, 0.7, -0.6, 3.58, 0, dark),
        P.tube([[-0.6, 3.6, 0], [0.9, 4.1, 0], [4.6, 4.92, 0]], 0.042, dark),
        P.cyl(0.09, 0.09, 0.16, 4.65, 4.94, 0, brass, 10, Math.PI / 2)
    ];

    for (const s of [-1, 1]) {
        // Para-choques, aros dos faróis de latão e estribos
        pieces.push(
            P.box(0.22, 0.18, 2.2, s * 6.22, 0.72, 0, dark),
            P.cyl(0.21, 0.23, 0.16, s * 6.18, 1.32, 0, brass, 16, 0, Math.PI / 2),
            P.box(10.2, 0.07, 0.08, 0, 2.83, s * 1.21, cream)
        );
        // Montantes de madeira/creme entre as janelas laterais
        for (let i = -5; i <= 5; i++) {
            pieces.push(P.box(0.11, 1.02, 0.09, i * 0.88, 2.34, s * 1.18, cream));
        }
        // Montantes das cabeceiras e portas sanfonadas de madeira
        for (const k of [-1, 1]) {
            pieces.push(
                P.box(0.09, 1.02, 0.09, s * 6.08, 2.34, k * 0.44, cream),
                P.box(0.82, 1.88, 0.07, k * 4.55, 1.76, s * 1.19, wood),
                P.box(0.88, 0.07, 0.34, k * 4.55, 0.52, s * 1.28, dark)
            );
        }
        // Rodas ferroviárias e mancais nos 2 truques
        for (const x of [-3.45, -2.15, 2.15, 3.45]) {
            pieces.push(
                P.cyl(0.37, 0.37, 0.16, x, 0.52, s * 0.74, dark, 16, Math.PI / 2),
                P.cyl(0.23, 0.23, 0.19, x, 0.52, s * 0.74, steel, 12, Math.PI / 2)
            );
        }
        const line = plaque('39  PRAIA', 1.48, 0.32, '#1b1714', '#ffe9a8');
        line.rotation.y = s * Math.PI / 2;
        line.position.set(s * 5.64, 3.0, 0);
        const number = plaque('46', 0.92, 0.46, '#9e1c1e', '#ffe4a8');
        number.rotation.y = s < 0 ? Math.PI : 0;
        number.position.set(0, 1.26, 1.215 * s);
        g.add(line, number);
    }

    const body = new THREE.Mesh(P.merge(pieces), propMaterial());
    body.castShadow = body.receiveShadow = true;
    g.add(body);

    // Vidros semitransparentes e reflexivos (deixam ver os bancos internos e refletem o céu!)
    const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x1b3340, roughness: 0.09, metalness: 0.1, transmission: 0,
        transparent: true, opacity: 0.56, envMapIntensity: 1.4, side: THREE.DoubleSide
    });
    const glassGeos = [
        new THREE.PlaneGeometry(8.8, 0.96).translate(0, 2.34, 1.18),
        new THREE.PlaneGeometry(8.8, 0.96).rotateY(Math.PI).translate(0, 2.34, -1.18),
        new THREE.CylinderGeometry(1.15, 1.15, 0.94, 14, 1, true, 0.15, Math.PI - 0.3).translate(5.02, 2.34, 0),
        new THREE.CylinderGeometry(1.15, 1.15, 0.94, 14, 1, true, Math.PI + 0.15, Math.PI - 0.3).translate(-5.02, 2.34, 0)
    ];
    const glassMesh = new THREE.Mesh(mergeGeometries(glassGeos), glassMat);
    glassGeos.forEach((gg) => gg.dispose());
    g.add(glassMesh);

    // Lentes dos faróis e iluminação interna quente do bonde à noite
    const lampMat = new THREE.MeshStandardMaterial({
        color: 0xfff3d1, emissive: 0xffc46b, emissiveIntensity: 0.15, roughness: 0.3
    });
    const lampGeos = [
        new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14).rotateZ(Math.PI / 2).translate(6.25, 1.32, 0),
        new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14).rotateZ(Math.PI / 2).translate(-6.25, 1.32, 0),
        new THREE.BoxGeometry(8.2, 0.08, 1.1).translate(0, 2.74, 0)
    ];
    const lampMesh = new THREE.Mesh(mergeGeometries(lampGeos), lampMat);
    lampGeos.forEach((lg) => lg.dispose());
    g.add(lampMesh);
    g.userData.lampMat = lampMat;

    g.position.set(-116, LAND_Y, 15.5);
    return g;
}

export function addStreetDetails(root, blockers) {
    const tram = streetcar();
    root.add(tram);
    blockers.push({ x0: -122.4, x1: -109.6, z0: 14.0, z1: 17.0, h: 3.6 });

    // Placas dos 7 canais num único atlas + postes num único InstancedMesh
    const poles = CANALS.map((c) => ({ x: c.x, y: LAND_Y, z: 6.87 }));
    root.add(canalSignsMesh());
    root.add(instances(P.merge([
        P.cyl(0.042, 0.055, 2.7, 0, 1.35, 0, 0x9eaaa9),
        P.box(1.62, 0.50, 0.05, 0, 2.42, 0, 0xd8e1e3)
    ]), propMaterial(), poles));

    const cinema = plaque('CINE ARTE · POSTO 4', 3.65, 0.74, '#1c2840', '#ffedb8');
    cinema.position.set(-66.3, LAND_Y + 2.47, 39.15);
    root.add(cinema);

    // Alameda de palmeiras no canteiro da Av. Ana Costa
    const grove = [];
    for (let z = -38; z > -475; z -= 12) {
        if (Math.abs((96 + z) % 64) < 5) continue;
        grove.push({ x: -104, z, y: LAND_Y, ry: z, s: 1 + 0.08 * Math.cos(z) });
    }
    const palm = [P.cyl(0.18, 0.34, 9, 0, 4.5, 0, 0x8d7b62)];
    for (let k = 0; k < 13; k++) {
        const a = k * 2.4;
        const frond = new THREE.SphereGeometry(1, 7, 4);
        frond.scale(0.46, 0.17, 1.98);
        frond.rotateX(0.4 * Math.sin(k * 3.1 + 1));
        frond.translate(0, 9 + 0.35 * Math.sin(k), 1.61);
        frond.rotateY(a);
        palm.push(P.geo(frond, k % 2 ? 0x385e35 : 0x5c7c38));
    }
    const avenue = instances(P.merge(palm), propMaterial(), grove);
    avenue.userData.staticBatch = true;
    root.add(avenue);

    // Enrocamento granítico realista na transição da Aparecida/Ponta da Praia para o estuário
    const rnd = seeded(257);
    const stones = [];
    for (let k = 0; k < 300; k++) {
        const x = 268 + rnd() * 84;
        if (Math.abs(x - CANALS[6].x) < 4.2 || (x > 331 && x < 345)) continue;
        const z = ZONES.wall + 0.38 + 4.2 * rnd();
        const y = Math.max(sandY(x, z), 1.62 - 0.41 * (z - ZONES.wall)) + rnd() * 0.28;
        const wet = y < 0.85 ? 0.58 : 1;
        const base = new THREE.Color(rnd.pick([0x8b867d, 0x7c756b, 0x6b665d, 0x9c9388, 0x73706a])).multiplyScalar(wet);
        stones.push({
            x, z, y,
            s: 0.48 + rnd() * 0.82, ry: rnd() * 6.28, rx: rnd() * 3.1,
            color: base.getHex()
        });
    }
    const rockGeo = new THREE.IcosahedronGeometry(1, 1);
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
        const k = 0.8 + rnd() * 0.38;
        rp.setXYZ(i, rp.getX(i) * k, rp.getY(i) * k * 0.75, rp.getZ(i) * k);
    }
    rockGeo.computeVertexNormals();
    applyWorldUV(rockGeo, 1.4);
    const rocks = instances(rockGeo, pbr('rock', { color: 0xffffff, roughness: 0.86 }), stones, { colors: true, receive: true });
    rocks.userData.staticBatch = true;
    root.add(rocks);

    return {
        setNight(k) {
            tram.userData.lampMat.emissiveIntensity = 0.15 + k * 4.5;
        }
    };
}
