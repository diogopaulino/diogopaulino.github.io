/**
 * Modelos cinematográficos anos 80: moto cromada PBR, carros, prédios densos,
 * palmeiras, postes e fitas VHS. MeshPhysical no metal; MeshBasic só no néon.
 */

import * as THREE from 'three';
import { neonSignTexture, SIGN_WORDS, windowTexture, chromeScratchMap } from './textures.js?v=17';
import { pick } from './utils.js?v=17';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { limbGeometry, torsoGeometry } from '../../shared/realism.js?v=4';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 36);
const SPH = new THREE.SphereGeometry(1, 36, 28);
const CONE = new THREE.ConeGeometry(1, 1, 24);

/**
 * Massa unitária (centrada, lado 1) compartilhada por todos os prédios.
 * Cornija para fora, vão de janela para dentro, cunhal só na quina.
 * O relevo máximo para fora é ~0.014 — as fitas de néon saem além disso.
 */
const BUILDING_MASS = (() => {
    const g = new THREE.BoxGeometry(1, 1, 1, 10, 28, 10);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        let y = pos.getY(i);
        let z = pos.getZ(i);
        const ax = Math.abs(x);
        const az = Math.abs(z);
        const onX = ax > 0.499;
        const onZ = az > 0.499;
        if (!onX && !onZ) continue;
        const t = y + 0.5;
        const floorWave = Math.sin(t * Math.PI * 12);
        const cornice = floorWave > 0.78 ? 0.012 : 0;
        const corner = ax > 0.46 && az > 0.46;
        const quoin = corner ? 0.02 : 0;
        const bay = !corner && floorWave < -0.05 && t > 0.06 && t < 0.94 ? 0.018 : 0;
        if (onX) x = Math.sign(x) * (0.5 + cornice + quoin - (onZ ? 0 : bay));
        if (onZ) z = Math.sign(z) * (0.5 + cornice + quoin - (onX ? 0 : bay));
        pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
})();

/** Braço e cabeça de poste: lathe ao longo de X, no lugar da caixa 1.4×0.08. */
const LAMP_ARM = (() => {
    const g = new THREE.LatheGeometry([
        new THREE.Vector2(0.04, -0.7),
        new THREE.Vector2(0.055, -0.15),
        new THREE.Vector2(0.048, 0.4),
        new THREE.Vector2(0.07, 0.68)
    ], 10);
    g.rotateZ(-Math.PI / 2);
    return g;
})();
const LAMP_HEAD = (() => {
    const g = new THREE.LatheGeometry([
        new THREE.Vector2(0.02, -0.2),
        new THREE.Vector2(0.1, -0.08),
        new THREE.Vector2(0.13, 0.04),
        new THREE.Vector2(0.08, 0.12),
        new THREE.Vector2(0.03, 0.16)
    ], 12);
    g.rotateZ(-Math.PI / 2);
    return g;
})();
const SEDAN_FENDER = new THREE.LatheGeometry([
    new THREE.Vector2(0.05, -0.55),
    new THREE.Vector2(0.18, -0.15),
    new THREE.Vector2(0.22, 0.2),
    new THREE.Vector2(0.1, 0.48),
    new THREE.Vector2(0.03, 0.62)
], 16);
SEDAN_FENDER.rotateZ(-Math.PI / 2);

/** Capota de vidro da van: arco baixo, no lugar da caixa 1.55×0.42×1.5. */
const VAN_GLASS = (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.72, 0);
    s.quadraticCurveTo(0, 0.18, 0.72, 0);
    s.lineTo(0.6, -0.06);
    s.quadraticCurveTo(0, 0.08, -0.6, -0.06);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
        depth: 1.4,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.02,
        bevelSegments: 1,
        curveSegments: 6
    });
    g.translate(0, 0, -0.7);
    return g;
})();

function mesh(geo, mat, sx, sy, sz, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
}

function hexColor(n) {
    return '#' + n.toString(16).padStart(6, '0');
}

function chromePhysical(scratch) {
    return new THREE.MeshPhysicalMaterial({
        color: 0xd8e0f0,
        roughness: 0.08,
        metalness: 1.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.4,
        roughnessMap: scratch
    });
}

export function createSharedMaterials(station) {
    const windows = windowTexture(THREE);
    const scratch = chromeScratchMap(THREE);
    return {
        windows: windows.map,
        body: new THREE.MeshPhysicalMaterial({
            color: 0x0c0b14,
            roughness: 0.68,
            metalness: 0.35,
            clearcoat: 0.35,
            clearcoatRoughness: 0.4,
            map: windows.map,
            normalMap: windows.normalMap,
            emissiveMap: windows.emissiveMap,
            emissive: new THREE.Color(station.window),
            emissiveIntensity: 0.85,
            normalScale: new THREE.Vector2(0.55, 0.55)
        }),
        dark: new THREE.MeshPhysicalMaterial({
            color: 0x0a0912,
            roughness: 0.88,
            metalness: 0.2,
            clearcoat: 0.15,
            clearcoatRoughness: 0.55
        }),
        chrome: chromePhysical(scratch),
        rubber: new THREE.MeshPhysicalMaterial({
            color: 0x111114,
            roughness: 0.92,
            metalness: 0.05,
            clearcoat: 0.04
        }),
        neonA: new THREE.MeshBasicMaterial({
            color: station.neonA,
            toneMapped: false
        }),
        neonB: new THREE.MeshBasicMaterial({
            color: station.neonB,
            toneMapped: false
        }),
        glass: new THREE.MeshPhysicalMaterial({
            color: 0x081018,
            roughness: 0.05,
            metalness: 0.2,
            transmission: 0.55,
            thickness: 0.2,
            clearcoat: 1,
            clearcoatRoughness: 0.04,
            transparent: true,
            opacity: 0.7,
            side: THREE.DoubleSide,
            emissive: 0x112244,
            emissiveIntensity: 0.35
        }),
        palm: new THREE.MeshPhysicalMaterial({
            color: 0x0d2a18,
            roughness: 0.75,
            clearcoat: 0.12,
            emissive: 0x032010,
            emissiveIntensity: 0.35
        }),
        trunk: new THREE.MeshPhysicalMaterial({
            color: 0x3a2614,
            roughness: 0.88,
            clearcoat: 0.05
        }),
        lamp: new THREE.MeshBasicMaterial({
            color: station.lamp,
            toneMapped: false
        }),
        tapeBody: new THREE.MeshPhysicalMaterial({
            color: 0x1a1520,
            roughness: 0.35,
            metalness: 0.35,
            clearcoat: 0.55,
            clearcoatRoughness: 0.2
        }),
        tapeWindow: new THREE.MeshPhysicalMaterial({
            color: 0x8aa0c8,
            roughness: 0.08,
            metalness: 0.25,
            transmission: 0.35,
            thickness: 0.08,
            clearcoat: 0.8,
            emissive: 0x334466,
            emissiveIntensity: 0.55,
            transparent: true,
            opacity: 0.85
        }),
        _scratch: scratch
    };
}

export function tintMaterials(mats, station) {
    mats.body.emissive.setHex(station.window);
    mats.neonA.color.setHex(station.neonA);
    mats.neonB.color.setHex(station.neonB);
    mats.lamp.color.setHex(station.lamp);
}

export function createBike(mats) {
    const root = new THREE.Group();
    const lean = new THREE.Group();
    // A modelagem usa +Z para a frente. A pista avança em −Z.
    const frame = new THREE.Group();
    frame.rotation.y = Math.PI;
    root.add(lean);
    lean.add(frame);

    const paint = new THREE.MeshPhysicalMaterial({
        color: 0x1a1028,
        roughness: 0.22,
        metalness: 0.85,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        emissive: 0x2a1038,
        emissiveIntensity: 0.35,
        roughnessMap: mats._scratch
    });

    // Carenagem — lathe alongada (não caixa)
    const fairPts = [
        new THREE.Vector2(0.08, -0.75),
        new THREE.Vector2(0.32, -0.45),
        new THREE.Vector2(0.36, 0.05),
        new THREE.Vector2(0.28, 0.45),
        new THREE.Vector2(0.14, 0.72)
    ];
    const fairGeo = new THREE.LatheGeometry(fairPts, 32);
    fairGeo.rotateX(Math.PI / 2);
    fairGeo.scale(1, 0.55, 0.85);
    const fairing = new THREE.Mesh(fairGeo, paint);
    fairing.position.set(0, 0.72, 0.05);
    fairing.castShadow = true;
    frame.add(fairing);

    const nosePts = [
        new THREE.Vector2(0.04, 0),
        new THREE.Vector2(0.16, 0.12),
        new THREE.Vector2(0.2, 0.28),
        new THREE.Vector2(0.1, 0.42)
    ];
    const noseGeo = new THREE.LatheGeometry(nosePts, 20);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, paint);
    nose.position.set(0, 0.9, 0.55);
    nose.castShadow = true;
    frame.add(nose);

    const tailCowl = new THREE.LatheGeometry([
        new THREE.Vector2(0.05, 0),
        new THREE.Vector2(0.16, 0.18),
        new THREE.Vector2(0.12, 0.42),
        new THREE.Vector2(0.04, 0.55)
    ], 16);
    tailCowl.rotateX(-Math.PI / 2);
    const cowl = new THREE.Mesh(tailCowl, mats.chrome);
    cowl.position.set(0, 0.84, -0.4);
    cowl.castShadow = true;
    frame.add(cowl);

    const tankPts = [
        new THREE.Vector2(0.02, -0.22),
        new THREE.Vector2(0.16, -0.08),
        new THREE.Vector2(0.2, 0.08),
        new THREE.Vector2(0.12, 0.2),
        new THREE.Vector2(0.03, 0.26)
    ];
    const tankGeo = new THREE.LatheGeometry(tankPts, 22);
    tankGeo.rotateX(Math.PI / 2);
    tankGeo.scale(1.15, 0.72, 0.85);
    const tank = new THREE.Mesh(tankGeo, paint);
    tank.position.set(0, 0.98, 0.12);
    tank.castShadow = true;
    frame.add(tank);

    const seatMat = new THREE.MeshPhysicalMaterial({
        color: 0x1a0c14,
        roughness: 0.55,
        metalness: 0.08,
        clearcoat: 0.25,
        clearcoatRoughness: 0.4
    });
    const seatGeo = new THREE.LatheGeometry([
        new THREE.Vector2(0.04, -0.28),
        new THREE.Vector2(0.14, -0.08),
        new THREE.Vector2(0.13, 0.12),
        new THREE.Vector2(0.05, 0.28)
    ], 16);
    seatGeo.rotateX(Math.PI / 2);
    seatGeo.scale(1, 0.55, 0.7);
    const seat = new THREE.Mesh(seatGeo, seatMat);
    seat.position.set(0, 0.9, -0.38);
    seat.castShadow = true;
    frame.add(seat);

    const fork = mesh(CYL, mats.chrome, 0.035, 0.69, 0.035, 0.16, 0.68, 0.72);
    fork.rotation.x = -0.17;
    const fork2 = fork.clone();
    fork2.position.x = -0.16;
    frame.add(fork, fork2);

    const bars = mesh(CYL, mats.chrome, 0.025, 0.78, 0.025, 0, 1.12, 0.62);
    bars.rotation.z = Math.PI / 2;
    frame.add(bars);
    frame.add(mesh(SPH, mats.rubber, 0.07, 0.07, 0.07, 0.38, 1.12, 0.62));
    frame.add(mesh(SPH, mats.rubber, 0.07, 0.07, 0.07, -0.38, 1.12, 0.62));

    const head = mesh(SPH, mats.neonB, 0.14, 0.14, 0.1, 0, 0.82, 0.88);
    frame.add(head);
    const tail = mesh(SPH, mats.neonA, 0.176, 0.042, 0.075, 0, 0.87, -0.895);
    frame.add(tail);
    // O brilho fica no piso mesmo ao inclinar a moto. O miolo escuro
    // simula a oclusão sob os pneus inclusive com sombras desativadas.
    const halo = document.createElement('canvas');
    halo.width = halo.height = 64;
    const ctx = halo.getContext('2d');
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(0.39, '#ffffff87');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    const mask = new THREE.CanvasTexture(halo);
    const plane = new THREE.PlaneGeometry(1.15, 2.9);
    const shadow = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
        map: mask, color: 0, transparent: true, opacity: 0.93, depthWrite: false
    }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.014;
    shadow.scale.x = 1.5;
    const glow = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
        color: 0xff2bd6, map: mask, transparent: true,
        depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
    }));
    glow.position.y = 0.02;
    glow.rotation.x = -Math.PI / 2;
    root.add(shadow, glow);

    const wheels = [];
    for (const z of [0.78, -0.72]) {
        const w = new THREE.Group();
        w.position.set(0, 0.38, z);
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.09, 12, 36), mats.rubber);
        tire.scale.z = z < 0 ? 1.25 : 0.95;
        tire.rotation.y = Math.PI / 2;
        tire.castShadow = true;
        const rim = new THREE.Mesh(CYL, mats.chrome);
        rim.scale.set(0.215, 0.095, 0.215);
        rim.rotation.z = Math.PI / 2;
        const disc = new THREE.Mesh(
            new THREE.TorusGeometry(0.26, 0.025, 10, 36),
            mats.chrome
        );
        disc.rotation.y = Math.PI / 2;
        w.add(tire, rim, disc);
        frame.add(w);
        wheels.push(w);
    }

    const rider = new THREE.Group();
    const suit = new THREE.MeshPhysicalMaterial({
        color: 0x140818,
        roughness: 0.45,
        metalness: 0.15,
        clearcoat: 0.35,
        clearcoatRoughness: 0.3
    });
    // A cápsula de cada segmento liga duas articulações, sem vãos nas
    // luvas ou nas botas. Os dois lados compartilham a malha em cache.
    const down = new THREE.Vector3(0, -1, 0);
    const ball = new THREE.SphereGeometry(1, 16, 12);
    function joint(mat, a, b, r0, r1) {
        const dir = new THREE.Vector3().subVectors(b, a);
        const geo = limbGeometry({ length: dir.length(), r0, r1, bulge: 0.009, seg: 12, rings: 8 });
        const part = new THREE.Mesh(geo, mat);
        part.position.copy(a);
        part.quaternion.setFromUnitVectors(down, dir.normalize());
        rider.add(part);
    }
    const chest = new THREE.Mesh(torsoGeometry({ height: 0.52, girth: 0.19, seg: 18 }), suit);
    chest.position.set(0, 1.005, -0.32);
    chest.rotation.x = 0.74;
    chest.scale.z = 0.74;
    rider.add(chest, mesh(ball, suit, .19, .13, .17, 0, 1.013, -.3));
    const helmet = mesh(ball, paint, .158, .17, .18, 0, 1.475, .116);
    const visor = mesh(ball, mats.chrome, .16, .087, .138, 0, 1.492, .18);
    rider.add(helmet, visor, mesh(ball, mats.neonB, .159, .017, .181, 0, 1.44, .115));
    rider.add(mesh(ball, suit, .11, .144, .11, 0, 1.36, .045));
    const v = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const sign of [-1, 1]) {
        const shoulder = v(.16 * sign, 1.314, -.034);
        const elbow = v(.31 * sign, 1.108, .212);
        const hand = v(.36 * sign, 1.12, .62);
        const hip = v(.128 * sign, 1, -.31);
        const knee = v(.274 * sign, .699, -.002);
        const ankle = v(.226 * sign, .461, -.363);
        joint(suit, shoulder, elbow, .079, .055);
        joint(suit, elbow, hand, .057, .045);
        joint(suit, hip, knee, .108, .078);
        joint(suit, knee, ankle, .075, .058);
        rider.add(mesh(ball, mats.rubber, .078, .08, .144, ankle.x, ankle.y, ankle.z + .05));
        rider.add(mesh(ball, suit, .095, .085, .088, shoulder.x, shoulder.y, shoulder.z));
        rider.add(mesh(ball, mats.neonB, .101, .033, .082, shoulder.x, shoulder.y + .022, shoulder.z - .008));
        rider.add(mesh(ball, mats.rubber, .074, .07, .073, elbow.x, elbow.y, elbow.z));
        rider.add(mesh(ball, mats.rubber, .086, .079, .095, knee.x, knee.y, knee.z));
        const pipe = mesh(CYL, mats.chrome, .071, .51, .071, .204 * sign, .499, -.688);
        pipe.rotation.x = -1.23;
        const outlet = mesh(CYL, mats.dark, .055, .025, .055, pipe.position.x, .586, -.932);
        outlet.rotation.x = pipe.rotation.x;
        rider.add(pipe, outlet);
    }
    // Uma chamada por material para a roupa, capacete, proteções e escapamentos.
    const batches = new Map();
    for (const part of rider.children) {
        part.updateMatrix();
        if (!batches.has(part.material)) batches.set(part.material, []);
        batches.get(part.material).push(part.geometry.clone().applyMatrix4(part.matrix));
    }
    for (const [material, parts] of batches) {
        const batch = new THREE.Mesh(mergeGeometries(parts), material);
        batch.castShadow = true;
        frame.add(batch);
        for (const part of parts) part.dispose();
    }

    root.userData = { lean, wheels, glow, paint, head, tail };
    return root;
}

export function createCar(mats, kind = 0) {
    const g = new THREE.Group();
    const bodyCol = [0x1a2030, 0x2a1520, 0x102028, 0x241810, 0x181828][kind % 5];
    const body = new THREE.MeshPhysicalMaterial({
        color: bodyCol,
        roughness: 0.28,
        metalness: 0.78,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
        roughnessMap: mats._scratch
    });

    if (kind % 3 === 0) {
        // Sedã — perfil lathe (comprimento ~4.2)
        const sedanPts = [
            new THREE.Vector2(0.35, -2.05),
            new THREE.Vector2(0.72, -1.7),
            new THREE.Vector2(0.82, -0.4),
            new THREE.Vector2(0.78, 0.9),
            new THREE.Vector2(0.55, 1.7),
            new THREE.Vector2(0.22, 2.05)
        ];
        const sedanGeo = new THREE.LatheGeometry(sedanPts, 32);
        sedanGeo.rotateX(Math.PI / 2);
        sedanGeo.scale(0.95, 0.58, 1);
        const sedan = new THREE.Mesh(sedanGeo, body);
        sedan.name = 'carBody';
        sedan.position.y = 0.55;
        sedan.castShadow = true;
        g.add(sedan);
        g.add(mesh(SPH, mats.glass, 0.95, 0.38, 1.35, 0, 1.0, -0.15));
        const fender = new THREE.Mesh(SEDAN_FENDER, body);
        fender.position.set(0, 0.92, -1.2);
        fender.scale.set(1.15, 0.55, 0.7);
        fender.castShadow = true;
        g.add(fender);
    } else if (kind % 3 === 1) {
        // Van / wagon
        const vanPts = [
            new THREE.Vector2(0.55, -2.2),
            new THREE.Vector2(0.85, -1.6),
            new THREE.Vector2(0.9, 0.2),
            new THREE.Vector2(0.85, 1.5),
            new THREE.Vector2(0.5, 2.1)
        ];
        const vanGeo = new THREE.LatheGeometry(vanPts, 28);
        vanGeo.rotateX(Math.PI / 2);
        vanGeo.scale(0.95, 0.75, 1);
        const van = new THREE.Mesh(vanGeo, body);
        van.name = 'carBody';
        van.position.y = 0.75;
        van.castShadow = true;
        g.add(van);
        const cabin = new THREE.Mesh(VAN_GLASS, mats.glass);
        cabin.position.set(0, 1.2, 0.35);
        cabin.castShadow = false;
        cabin.receiveShadow = true;
        g.add(cabin);
    } else {
        // Coupé baixo
        const coupePts = [
            new THREE.Vector2(0.28, -1.75),
            new THREE.Vector2(0.68, -1.35),
            new THREE.Vector2(0.75, -0.2),
            new THREE.Vector2(0.7, 0.9),
            new THREE.Vector2(0.4, 1.45),
            new THREE.Vector2(0.15, 1.75)
        ];
        const coupeGeo = new THREE.LatheGeometry(coupePts, 28);
        coupeGeo.rotateX(Math.PI / 2);
        coupeGeo.scale(0.92, 0.48, 1);
        const coupe = new THREE.Mesh(coupeGeo, body);
        coupe.name = 'carBody';
        coupe.position.y = 0.48;
        coupe.castShadow = true;
        g.add(coupe);
        g.add(mesh(SPH, mats.glass, 0.75, 0.28, 1.2, 0, 0.82, 0.1));
    }

    const lampGeo = new THREE.LatheGeometry([
        new THREE.Vector2(0.015, 0),
        new THREE.Vector2(0.055, 0.015),
        new THREE.Vector2(0.07, 0.04),
        new THREE.Vector2(0.055, 0.07),
        new THREE.Vector2(0.02, 0.09)
    ], 14);
    lampGeo.rotateX(Math.PI / 2);
    const addLamp = (mat, x, y, z, rear) => {
        const m = new THREE.Mesh(lampGeo, mat);
        m.name = 'carLamp';
        m.position.set(x, y, z);
        m.scale.set(2.2, 0.9, 1);
        if (rear) m.rotation.y = Math.PI;
        g.add(m);
    };
    addLamp(mats.neonB, 0.32, 0.52, 1.82, false);
    addLamp(mats.neonB, -0.32, 0.52, 1.82, false);
    addLamp(mats.neonA, 0.36, 0.5, -1.78, true);
    addLamp(mats.neonA, -0.36, 0.5, -1.78, true);

    for (const [x, z] of [[0.7, 1.35], [-0.7, 1.35], [0.7, -1.4], [-0.7, -1.4]]) {
        const tire = mesh(CYL, mats.rubber, 0.28, 0.18, 0.28, x, 0.28, z);
        tire.rotation.z = Math.PI / 2;
        const rim = mesh(CYL, mats.chrome, 0.16, 0.19, 0.16, x, 0.28, z);
        rim.rotation.z = Math.PI / 2;
        g.add(tire, rim);
    }

    g.userData.length = kind % 3 === 1 ? 4.8 : 4.2;
    g.userData.width = 1.9;
    return g;
}

export function createCassette(mats) {
    const g = new THREE.Group();
    // Carcaça com cantos arredondados e saia embaixo. O centro continua na origem.
    const shellShape = new THREE.Shape();
    const shellPts = [
        [0.22, 0.275], [0.38, 0.24], [0.43, 0.12], [0.44, -0.08], [0.48, -0.18], [0.45, -0.275],
        [-0.45, -0.275], [-0.48, -0.18], [-0.44, -0.08], [-0.43, 0.12], [-0.38, 0.24], [-0.22, 0.275]
    ];
    shellShape.moveTo(shellPts[0][0], shellPts[0][1]);
    for (let i = 1; i < shellPts.length; i++) shellShape.lineTo(shellPts[i][0], shellPts[i][1]);
    const shellGeo = new THREE.ExtrudeGeometry(shellShape, { depth: 0.16, bevelEnabled: false, curveSegments: 4 });
    shellGeo.translate(0, 0, -0.08);
    shellGeo.computeVertexNormals();
    const shell = new THREE.Mesh(shellGeo, mats.tapeBody);
    shell.name = 'tapeShell';
    shell.castShadow = true;
    shell.receiveShadow = true;
    g.add(shell);
    g.add(mesh(BOX, mats.tapeWindow, 0.55, 0.28, 0.06, 0, 0.02, 0.08));
    const reel = mesh(CYL, mats.chrome, 0.12, 0.08, 0.12, -0.16, 0.02, 0.1);
    reel.rotation.x = Math.PI / 2;
    const reel2 = reel.clone();
    reel2.position.x = 0.16;
    g.add(reel, reel2);
    const label = mesh(BOX, mats.neonA, 0.7, 0.12, 0.04, 0, -0.16, 0.1);
    g.add(label);
    g.userData.reels = [reel, reel2];
    return g;
}

/*
 * Peças recicladas a cada quarteirão (palmeira, letreiro, outdoor) usam geometria, textura e
 * material em cache: antes cada reciclagem criava malhas e CanvasTextures novas que nunca eram
 * liberadas (vazamento de GPU + engasgo de upload a cada ~1 s de corrida).
 */
const CACHE = { palm: null, signTex: new Map(), signMat: new Map(), board: new Map(), rails: null };
const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);

function palmGeometry() {
    if (CACHE.palm) return CACHE.palm;
    const trunkPts = [];
    for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        trunkPts.push(new THREE.Vector2(0.2 - t * 0.08 + Math.sin(t * 9) * 0.015, t * 4.2));
    }
    const frond = new THREE.Shape();
    frond.moveTo(0, 0);
    frond.quadraticCurveTo(0.35, 0.7, 0.08, 1.9);
    frond.quadraticCurveTo(-0.05, 1.1, -0.22, 0.15);
    frond.quadraticCurveTo(-0.08, 0.02, 0, 0);
    CACHE.palm = {
        trunk: new THREE.LatheGeometry(trunkPts, 10),
        frond: new THREE.ExtrudeGeometry(frond, {
            depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 1, curveSegments: 6
        })
    };
    return CACHE.palm;
}

/** Material de letreiro por (texto, cor): no máximo |SIGN_WORDS| × 2 texturas na vida do jogo. */
function signMaterial(word, color) {
    const key = `${word}|${color}`;
    let mat = CACHE.signMat.get(key);
    if (!mat) {
        mat = new THREE.MeshBasicMaterial({
            map: neonSignTexture(THREE, word, color),
            transparent: true,
            toneMapped: false,
            side: THREE.DoubleSide
        });
        CACHE.signMat.set(key, mat);
    }
    return mat;
}

export function createPalm(mats) {
    const g = new THREE.Group();
    const geo = palmGeometry();
    const trunk = new THREE.Mesh(geo.trunk, mats.trunk);
    trunk.castShadow = true;
    g.add(trunk);
    const frondGeo = geo.frond;
    for (let i = 0; i < 8; i++) {
        const leaf = new THREE.Mesh(frondGeo, mats.palm);
        leaf.position.y = 4.15;
        leaf.rotation.z = 0.95;
        leaf.rotation.y = (i / 8) * Math.PI * 2;
        leaf.castShadow = true;
        g.add(leaf);
    }
    return g;
}

export function createLamp(mats) {
    const g = new THREE.Group();
    g.add(mesh(CYL, mats.dark, 0.08, 5.2, 0.08, 0, 2.6, 0));
    g.add(mesh(CYL, mats.chrome, 0.06, 0.12, 0.06, 0, 5.15, 0));
    const arm = new THREE.Mesh(LAMP_ARM, mats.dark);
    arm.position.set(0.5, 5.15, 0);
    arm.castShadow = true;
    g.add(arm);
    const head = new THREE.Mesh(LAMP_HEAD, mats.dark);
    head.position.set(1.15, 5.14, 0);
    head.castShadow = true;
    g.add(head);
    const bulb = mesh(CYL, mats.lamp, 0.07, 0.16, 0.07, 1.16, 5.04, 0);
    bulb.rotation.z = Math.PI / 2;
    g.add(bulb);
    g.userData.bulb = bulb;
    return g;
}

export function createBuilding(mats, rng, density, side = 1) {
    const g = new THREE.Group();
    const w = 5.5 + rng() * 7.5;
    const d = 7 + rng() * 11;
    const h = 8 + rng() ** 1.4 * (28 + density * 18);

    const body = mesh(BUILDING_MASS, mats.body, w, h, d, 0, h / 2, 0);
    g.add(body);

    // Cornija / setbacks para densificar a fachada
    if (rng() > 0.4) {
        const ledge = mesh(BOX, mats.dark, w * 1.04, 0.35, d * 1.04, 0, h * 0.55, 0);
        g.add(ledge);
    }
    if (rng() > 0.55) {
        const top = mesh(BOX, mats.dark, w * 0.88, h * 0.12, d * 0.88, 0, h * 0.94, 0);
        g.add(top);
    }
    // Faixas horizontais de néon intercaladas
    const bands = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < bands; i++) {
        const y = h * (0.2 + (i / bands) * 0.65);
        const stripH = mesh(BOX, rng() > 0.5 ? mats.neonA : mats.neonB,
            w * 0.92, 0.08, 0.12,
            0, y, -side * (d / 2 + 0.06 + d * 0.016));
        g.add(stripH);
    }

    const strip = mesh(BOX, rng() > 0.5 ? mats.neonA : mats.neonB, 0.16, h * 0.92, 0.16,
        -side * (w / 2 + 0.08 + w * 0.016), h / 2, (rng() - 0.5) * d * 0.6);
    g.add(strip);

    if (rng() > 0.35) {
        const word = pick(SIGN_WORDS);
        const color = rng() > 0.5 ? 0xff2bd6 : 0x00f0ff;
        const signMat = signMaterial(word, hexColor(color));
        const sign = new THREE.Mesh(UNIT_PLANE, signMat);
        sign.scale.set(Math.min(w * 0.9, 6.5), 1.15, 1);
        sign.position.set(-side * (w / 2 + 0.12 + w * 0.016), 3.2 + rng() * (h * 0.4), 0);
        sign.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        g.add(sign);
        g.userData.signMat = signMat;
        g.userData.signColor = color;
    }

    if (rng() > 0.7) {
        const dish = mesh(CYL, mats.chrome, 0.55, 0.08, 0.55, rng() * 1.4 - 0.7, h + 0.2, rng() * 1.4 - 0.7);
        g.add(dish);
    }

    g.userData.height = h;
    return g;
}

export function createBillboard(mats, title = 'NEON RIDER') {
    const g = new THREE.Group();
    g.name = 'billboard';
    g.add(mesh(CYL, mats.dark, 0.1, 6.2, 0.1, -1.6, 3.1, 0));
    g.add(mesh(CYL, mats.dark, 0.1, 6.2, 0.1, 1.6, 3.1, 0));
    const mat = signMaterial(title, '#00f0ff');
    const board = new THREE.Mesh(UNIT_PLANE, mat);
    board.scale.set(5.4, 1.4, 1);
    board.name = 'boardFace';
    board.position.set(0, 6.4, 0);
    g.add(board);
    // Moldura: ogee em volta do letreiro. shape.x negativo, depois de rotateY(π/2), é a frente (+Z).
    const railExtrude = (pts, depth) => {
        const shape = new THREE.Shape();
        shape.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
        const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 3 });
        geo.translate(0, 0, -depth / 2);
        return geo;
    };
    const topProfile = [
        [0.02, 7.02], [-0.05, 7.06], [-0.12, 7.14], [-0.06, 7.22],
        [-0.14, 7.30], [-0.04, 7.38], [0.05, 7.36], [0.05, 7.02]
    ];
    // as quatro réguas da moldura são iguais em todo outdoor: geradas uma vez só
    let railIndex = 0;
    const rails = CACHE.rails || (CACHE.rails = []);
    const addRail = (pts, depth, rot, material, y) => {
        let geo = rails[railIndex];
        if (!geo) {
            geo = railExtrude(pts, depth);
            if (rot === 'x') geo.rotateY(Math.PI / 2);
            else geo.rotateX(Math.PI / 2);
            geo.computeVertexNormals();
            rails[railIndex] = geo;
        }
        railIndex++;
        const m = new THREE.Mesh(geo, material);
        m.name = 'boardRail';
        if (y) m.position.y = y;
        m.castShadow = true;
        g.add(m);
    };
    addRail(topProfile, 5.9, 'x', mats.chrome, 0);
    addRail(topProfile.map(([x, y]) => [x, 12.8 - y]), 5.9, 'x', mats.dark, 0);
    const sideProfile = [
        [2.72, -0.02], [2.76, 0.06], [2.84, 0.12], [2.90, 0.05],
        [2.98, 0.14], [3.02, 0.02], [3.00, -0.04], [2.72, -0.04]
    ];
    addRail(sideProfile, 1.56, 'y', mats.dark, 6.4);
    addRail(sideProfile.map(([x, y]) => [-x, y]), 1.56, 'y', mats.dark, 6.4);
    return g;
}
