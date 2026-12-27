/**
 * Travessias da avenida: semáforos (posições do mapa) e faixas sem semáforo.
 *
 * Semáforo, ciclo de 75 s defasado ao longo da avenida (onda verde a ~60 km/h):
 *   0 a 44 s     carros verde
 *   44 a 48 s    amarelo
 *   50 a 68 s    pedestre verde            (2 s de vermelho geral antes)
 *   68 a 73 s    pedestre vermelho piscando (termina quem começou)
 * Faixa sem semáforo segue a Faixa Viva de Santos: quem está no meio-fio tem a preferência e
 * os carros param antes da linha de retenção, recuada 3,4 m do eixo da faixa.
 */
import * as THREE from 'three';
import { REAL } from './orla-real.js';
import { LAND_Y, S0, X_WEST, X_EAST, ZONES, warpZ } from './config.js';
import { CROSSINGS } from './terrain.js';
import { steel } from './batch.js';
import { P } from './props.js';

const PERIOD = 75;
const POSTS = REAL.infra.traffic_signals.filter((p) => Math.abs(p[1]) < 24).map((p) => p[0] - S0);

/** { x, signal } de cada travessia da avenida, de oeste para leste. */
export const JUNCTIONS = CROSSINGS.map((x) => ({ x, signal: POSTS.some((p) => Math.abs(p - x) < 16), asked: -1 }));

const clock = (j, t) => (((t - j.x / 16.5) % PERIOD) + PERIOD) % PERIOD;
/** Carros: 0 verde, 1 amarelo, 2 vermelho. */
export function carLight(j, t) {
    const c = clock(j, t);
    return c < 44 ? 0 : c < 48 ? 1 : 2;
}
/** Segundos que restam ao pedestre (0 = fechado). */
export function walkTime(j, t) {
    const c = clock(j, t);
    return c >= 50 && c < 68 ? 73 - c : 0;
}
const blinking = (j, t) => {
    const c = clock(j, t);
    return c >= 68 && c < 73;
};

const GALVA = 0x9aa0a2;
const BLACK = 0x15171a;
const ARM = 4.3;
let kit = null;
/** Coluna com braço projetado; o motorista vem pelo lado −z local, a pista fica em +x. */
function post() {
    if (kit) return kit;
    const parts = [
        steel(P.cyl(0.075, 0.095, 5.3, 0, 2.65, 0, GALVA, 14), 0.5), P.cyl(0.17, 0.2, 0.14, 0, 0.07, 0, 0x8a8f90, 14),
        steel(P.tube([[0, 5.2, 0], [0.1, 5.62, 0], [0.6, 5.82, 0], [ARM + 0.25, 5.98, 0]], 0.055, GALVA), 0.5)
    ];
    const head = (x, y, lamps, size) => {
        const h = lamps * size + 0.08;
        parts.push(P.box(size + 0.06, h, 0.17, x, y, -0.02, BLACK), P.box(size + 0.3, h + 0.24, 0.012, x, y, 0.07, BLACK));
        for (let k = 0; k < lamps; k++) {
            const ly = y + ((lamps - 1) / 2 - k) * size;
            parts.push(P.geo(new THREE.CylinderGeometry(size * 0.44, size * 0.44, 0.17, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9).rotateX(-Math.PI / 2).translate(x, ly, -0.18), BLACK));
        }
    };
    head(ARM, 5.45, 3, 0.31);
    head(0.26, 3.0, 3, 0.24);
    parts.push(P.box(0.27, 0.52, 0.16, -0.02, 2.35, 0.2, BLACK), P.box(0.05, 0.05, 0.3, 0, 2.35, 0.08, GALVA));
    parts.push(P.box(0.09, 0.15, 0.07, -0.02, 1.08, 0.11, 0xe0b21c));
    return kit = parts;
}

/** Duas colunas por travessia: pista leste (calçadão) e pista oeste (calçada dos prédios). */
const spots = (j) => [
    { x: j.x + 3.2, z: ZONES.roadS[1] + 0.5, ry: Math.PI / 2, dir: 1 },
    { x: j.x - 3.2, z: ZONES.roadN[0] - 0.5, ry: -Math.PI / 2, dir: -1 }
];

export function signalSector({ batch }) {
    const list = JUNCTIONS.filter((j) => j.signal && j.x >= X_WEST && j.x < X_EAST).flatMap(spots);
    if (list.length) batch.add(post(), list.map(({ x, z, ry }) => ({ x, y: LAND_Y, z, ry })));
    return null;
}

/** Focos acesos de todos os semáforos numa malha só. */
export function createSignals() {
    const lamps = [];
    const at = (spot, lx, ly, lz, turn) => {
        const c = Math.cos(spot.ry);
        const s = Math.sin(spot.ry);
        const x = spot.x + lx * c + lz * s;
        const z = spot.z - lx * s + lz * c;
        return new THREE.Matrix4().makeRotationY(spot.ry + turn).setPosition(x, LAND_Y + ly, warpZ(spot.x, spot.z) + z - spot.z);
    };
    JUNCTIONS.forEach((j) => {
        if (!j.signal) return;
        for (const spot of spots(j)) {
            for (const [x, y, size] of [[ARM, 5.45, 0.31], [0.26, 3.0, 0.24]]) {
                for (let k = 0; k < 3; k++) lamps.push({ j, kind: k, size: size * 0.41, m: at(spot, x, y + (1 - k) * size, -0.11, Math.PI) });
            }
            for (let k = 0; k < 2; k++) lamps.push({ j, kind: 3 + k, size: 0.095, m: at(spot, -0.02, 2.35 + (0.5 - k) * 0.24, 0.285, 0) });
        }
    });
    const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18), new THREE.MeshBasicMaterial(), lamps.length);
    mesh.name = 'semaforos';
    mesh.frustumCulled = false;
    lamps.forEach((l, i) => mesh.setMatrixAt(i, l.m.scale(new THREE.Vector3(l.size, l.size, 1))));
    const on = [new THREE.Color(4.6, 0.22, 0.12), new THREE.Color(4.4, 2.0, 0.1), new THREE.Color(0.12, 3.6, 1.5), new THREE.Color(3.6, 0.3, 0.12), new THREE.Color(0.2, 3.2, 1.3)];
    const off = [0x2a0a08, 0x2b1c06, 0x062016, 0x250a06, 0x06201a].map((c) => new THREE.Color(c));
    const root = new THREE.Group();
    root.name = 'signals';
    root.add(mesh);
    let last = -1;
    return {
        root,
        update(t) {
            const tick = Math.floor(t * 4);
            if (tick === last) return;
            last = tick;
            lamps.forEach(({ j, kind }, i) => {
                let lit;
                if (kind < 3) lit = carLight(j, t) === 2 - kind;
                else if (kind === 4) lit = walkTime(j, t) > 0;
                else lit = !walkTime(j, t) && (!blinking(j, t) || tick % 4 < 2);
                mesh.setColorAt(i, (lit ? on : off)[kind]);
            });
            mesh.instanceColor.needsUpdate = true;
        }
    };
}
