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
 *
 * Coluna das fotos: tubo cinza que se curva sobre a pista, dois focos lado a lado na ponta do
 * braço, com anteparo preto retangular, um repetidor a 3 m na coluna e o do pedestre abaixo.
 */
import * as THREE from 'three';
import { REAL } from './orla-real.js';
import { CANALS, LAND_Y, S0, X_WEST, X_EAST, ZONES, warpZ, sectorOf } from './config.js';
import { CROSSINGS } from './terrain.js';
import { surf } from './batch.js';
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

const GREY = 0x84898b;
const BLACK = 0x111315;
/** Focos do motorista: [x, y, lado do módulo] no braço (dois) e na coluna (repetidor). */
const HEADS = [[4.05, 5.62, 0.31], [4.95, 5.62, 0.31], [0.3, 3.05, 0.24]];
const WALKER = { x: -0.02, y: 2.35, step: 0.24 };
let kit = null;
/** Coluna com braço projetado; o motorista vem pelo lado −z local, a pista fica em +x. */
function post() {
    if (kit) return kit;
    const grey = (g) => surf(g, 0.5, 0.18);
    const parts = [
        grey(P.cyl(0.075, 0.1, 4.6, 0, 2.3, 0, GREY, 14)), surf(P.cyl(0.19, 0.22, 0.16, 0, 0.08, 0, 0x8a877e, 14), 0.9),
        grey(P.tube([[0, 4.55, 0], [0.04, 5.2, 0], [0.42, 5.88, 0], [1.3, 6.2, 0], [3.2, 6.26, 0], [5.3, 6.24, 0]], 0.062, GREY, 9)),
        // gabinete do controlador ao pé da coluna
        surf(P.box(0.34, 0.62, 0.24, 0, 1.75, -0.2, 0x9a9f9f), 0.5, 0.15)
    ];
    for (const [x, y, size] of HEADS) {
        const h = 3 * size + 0.08;
        const arm = x > 1;
        // anteparo com filete claro, caixa e viseiras
        parts.push(P.box(size + 0.1, h, 0.19, x, y, -0.02, BLACK), P.box(size + 0.36, h + 0.32, 0.014, x, y, 0.08, BLACK),
            arm ? grey(P.box(0.05, 0.3, 0.05, x, y + h / 2 + 0.14, 0.05, GREY)) : grey(P.box(0.26, 0.05, 0.05, x - 0.14, y, 0.05, GREY)));
        // Moldura refletiva ao redor do anteparo, legível contra a copa das árvores.
        const rim = new THREE.RingGeometry(0.92, 1, 4, 1, Math.PI / 4);
        rim.scale((size + 0.28) / Math.SQRT2, (h + 0.24) / Math.SQRT2, 1).rotateY(Math.PI);
        parts.push(surf(P.geo(rim.translate(x, y, 0.064), 0xedece1), 0.55, 0, 0.32));
        for (let k = 0; k < 3; k++) {
            const ly = y + (1 - k) * size;
            for (const flip of [1, -1]) {
                const visor = new THREE.CylinderGeometry(size * 0.45, size * 0.45, 0.2, 14, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);
                if (flip < 0) {
                    const I = visor.index.array;
                    for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
                    visor.scale(0.96, 0.96, 1);
                }
                parts.push(P.geo(visor.translate(x, ly, -0.2), BLACK));
            }
        }
    }
    parts.push(P.box(0.27, 0.54, 0.16, WALKER.x, WALKER.y, 0.2, BLACK), grey(P.box(0.05, 0.05, 0.3, 0, WALKER.y, 0.08, GREY)));
    // botoeira amarela do pedestre
    parts.push(surf(P.box(0.11, 0.19, 0.08, -0.02, 1.08, 0.12, 0xe0b21c), 0.4), surf(P.cyl(0.028, 0.028, 0.02, -0.02, 1.07, 0.165, 0xd8dadb, 10, Math.PI / 2), 0.3, 0.6));
    return kit = parts;
}

/** Duas colunas por travessia: pista leste (calçadão) e pista oeste (calçada dos prédios). */
const spots = (j) => [
    { x: j.x + 3.2, z: ZONES.roadS[1] + 0.5, ry: Math.PI / 2, dir: 1 },
    { x: j.x - 3.2, z: ZONES.roadN[0] - 0.5, ry: -Math.PI / 2, dir: -1 }
];

// Referência ao volante: número do canal e avenida transversal do mapa. A posição da
// placa é estimada, no primeiro braço de semáforo de cada sentido perto da ponte.
const BOARDS = CANALS.flatMap((canal) => {
    const near = JUNCTIONS.filter((j) => j.signal && Math.abs(j.x - canal.x) < 36);
    if (!near.length) return [];
    return [near[0], near[near.length - 1]].map((j, i) => ({ ...spots(j)[i], axis: j.x, canal }));
});

function canalBoard(batch, canal) {
    const face = batch.sign(256, 96, 2.52, 0.94, (g, w, h) => {
        g.fillStyle = '#084587';
        g.fillRect(0, 0, w, h);
        g.fillStyle = g.strokeStyle = '#fffefa';
        g.lineWidth = 3;
        g.strokeRect(5, 5, w - 10, h - 10);
        g.font = '800 46px Arial, sans-serif';
        g.fillText(canal.name.toUpperCase(), w / 2, 35);
        g.font = '600 19px Arial, sans-serif';
        g.fillText(canal.avenue, w / 2, 72, w - 25);
    }, { key: `canal:${canal.id}`, glow: 0.85 });
    return [
        P.box(2.56, 0.98, 0.06, 2.17, 5.58, 0, GREY),
        face.rotateY(Math.PI).translate(2.17, 5.58, -0.037),
        P.box(0.05, 0.22, 0.05, 1.35, 6.16, 0, GREY), P.box(0.05, 0.22, 0.05, 3, 6.16, 0, GREY)
    ];
}

export function signalSector({ batch }) {
    const list = JUNCTIONS.filter((j) => j.signal && j.x >= X_WEST && j.x < X_EAST).flatMap(spots);
    if (list.length) batch.add(post(), list.map(({ x, z, ry }) => ({ x, y: LAND_Y, z, ry })));
    for (const { x, z, ry, axis, canal } of BOARDS) {
        if (axis >= X_WEST && axis < X_EAST) batch.add(canalBoard(batch, canal), [{ x, y: LAND_Y, z, ry }]);
    }
    return null;
}

/** Focos dos semáforos em uma única malha, só nos setores em que há colunas. */
export function createSignals() {
    const signals = [];
    let capacity = 0;
    const at = (spot, lx, ly, lz, turn) => {
        const c = Math.cos(spot.ry);
        const s = Math.sin(spot.ry);
        const x = spot.x + lx * c + lz * s;
        const z = spot.z - lx * s + lz * c;
        return new THREE.Matrix4().makeRotationY(spot.ry + turn).setPosition(x, LAND_Y + ly, warpZ(x, z));
    };
    JUNCTIONS.forEach((j) => {
        if (!j.signal) return;
        const lamps = [];
        for (const spot of spots(j)) {
            for (const [x, y, size] of HEADS) {
                for (let k = 0; k < 3; k++) lamps.push({ kind: k, size: size * 0.41, m: at(spot, x, y + (1 - k) * size, -0.125, Math.PI) });
            }
            for (let k = 0; k < 2; k++) lamps.push({ kind: 3 + k, size: 0.095, m: at(spot, WALKER.x, WALKER.y + (0.5 - k) * WALKER.step, 0.285, 0) });
        }
        for (const l of lamps) l.m.scale(new THREE.Vector3(l.size, l.size, 1));
        signals.push({ j, lamps, sector: sectorOf(j.x) });
        capacity += lamps.length;
    });
    const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18), new THREE.MeshBasicMaterial(), capacity);
    mesh.name = 'semaforos';
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    // Cores lineares antes do ACES. Intensidade excessiva faz até o verde virar branco.
    const red = new THREE.Color(1.6, 0, 0.01);
    const green = new THREE.Color(0, 0.74, 0.21);
    const on = [red, new THREE.Color(1.6, 0.44, 0), green, red, green];
    const off = [0x2a0a08, 0x2b1c06, 0x062016, 0x250a06, 0x06201a].map((c) => new THREE.Color(c));
    const root = new THREE.Group();
    root.name = 'signals';
    root.add(mesh);
    const active = [];
    return {
        root,
        // O mundo informa os limites carregados em refresh(). Só ali mudam as matrizes.
        setHole(first, last) {
            active.length = 0;
            mesh.count = 0;
            for (const signal of signals) {
                if (signal.sector < first || signal.sector > last) continue;
                signal.start = mesh.count;
                signal.car = -1;
                for (const lamp of signal.lamps) mesh.setMatrixAt(mesh.count++, lamp.m);
                active.push(signal);
            }
            if (!mesh.count) return;
            mesh.instanceMatrix.clearUpdateRanges();
            mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
            mesh.instanceMatrix.needsUpdate = true;
        },
        update(t) {
            // O táxi é avaliado no instante em que cruza a faixa. O foco deve mudar no
            // mesmo quadro. Só enviamos cores à GPU quando algum sinal muda de estado.
            let changed = false;
            for (const signal of active) {
                const { j, lamps, start } = signal;
                const car = 2 - carLight(j, t);
                const walk = walkTime(j, t) > 0 ? 4 : blinking(j, t) && t % 1 >= 0.5 ? -1 : 3;
                if (signal.car === car && signal.walk === walk) continue;
                signal.car = car;
                signal.walk = walk;
                changed = true;
                for (let i = 0; i < lamps.length; i++) {
                    const { kind } = lamps[i];
                    mesh.setColorAt(start + i, (kind === car || kind === walk ? on : off)[kind]);
                }
            }
            if (!changed) return;
            mesh.instanceColor.clearUpdateRanges();
            mesh.instanceColor.addUpdateRange(0, mesh.count * 3);
            mesh.instanceColor.needsUpdate = true;
        }
    };
}
