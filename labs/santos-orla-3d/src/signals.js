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
 * No semáforo, os carros param 3,9 m antes disso: o vão entre as duas linhas é a área de espera
 * das motos, como a CET-Santos pintou na avenida da praia, da divisa à Rua Antonio Guenaga.
 *
 * Conjunto conforme a especificação da CET-Santos para a cidade (santos.sp.gov.br, EIV, anexo I):
 *   coluna      aço galvanizado, cônica, 4,28 m, de 170 a 123 mm; flange de 300 mm com reforços,
 *               tampa de inspeção a 1 m do pé e caixa de ligação no topo
 *   braço       cônico, de 123 a 76 mm, 4,08 m de projeção, curva de 50° com raio de 0,8 m e
 *               6,44 m livres sobre a pista
 *   principal   dois por braço, três focos redondos de 200 mm a LED, lente incolor, e anteparo
 *               preto com fita branca de 20 mm no contorno e na altura do amarelo
 *   repetidor   na coluna, os mesmos focos, sem anteparo
 *   pedestre    dois focos quadrados de 200 mm: boneco parado no vermelho, contagem no verde
 *   ciclista    dois focos quadrados com a bicicleta, nas travessias dos canais, junto do pedestre
 *   botoeira    amarela, a 1,05 m; controlador em gabinete no chão, sobre base de concreto
 * ESTIMATIVA: alturas do repetidor e do pedestre e tamanho do gabinete, que o anexo não traz.
 */
import * as THREE from 'three';
import { CANALS, LAND_Y, hasSignal, X_WEST, X_EAST, ZONES, warpZ, sectorOf } from './config.js';
import { CROSSINGS } from './terrain.js';
import { surf } from './batch.js';
import { P } from './props.js';

const PERIOD = 75;

/** { x, signal } de cada travessia da avenida, de oeste para leste. */
export const JUNCTIONS = CROSSINGS.map((x) => ({ x, signal: hasSignal(x), asked: -1 }));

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

const ZINC = 0x9ba2a4;
const BLACK = 0x121416;
const PITCH = 0.25;
const ARM_Y = 6.48;
/** Grupos do motorista: [x, y, z do eixo da caixa, tem anteparo]. */
const HEADS = [[3.02, 6.2, -0.14, true], [3.8, 6.2, -0.14, true], [0, 2.98, -0.21, false]];
const WALKER = { x: 0.2, y: 2.5, z: 0 };
const RIDER = { x: 0.2, y: 2.5, z: 0.31 };
const zinc = (g) => surf(g, 0.56, 0.34);

/** Braço: reta a 50° saindo da caixa, curva de raio 0,8 m e reta final até a ponta. */
function arm() {
    const bend = 50 * Math.PI / 180, r = 0.8, y0 = 4.4;
    const run = (ARM_Y - y0 - r * (1 - Math.cos(bend))) / Math.tan(bend);
    const turn = Array.from({ length: 9 }, (_, i) => {
        const a = bend * (1 - i / 8);
        return new THREE.Vector3(run + r * (Math.sin(bend) - Math.sin(a)), ARM_Y - r * (1 - Math.cos(a)), 0);
    });
    const at = (x) => new THREE.Vector3(x, y0 + x * Math.tan(bend), 0);
    const path = new THREE.CatmullRomCurve3([at(0), at(run * 0.5), ...turn, new THREE.Vector3(3.2, ARM_Y, 0), new THREE.Vector3(4.083, ARM_Y, 0)], false, 'centripetal');
    const rings = 22, geo = new THREE.TubeGeometry(path, rings, 1, 10);
    const p = geo.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
        const k = Math.floor(i / 11) / rings;
        path.getPointAt(k, c);
        v.fromBufferAttribute(p, i).sub(c).multiplyScalar(0.0615 - 0.0235 * k).add(c);
        p.setXYZ(i, v.x, v.y, v.z);
    }
    return [zinc(P.geo(geo, ZINC)), zinc(P.cyl(0.038, 0.038, 0.012, 4.085, ARM_Y, 0, ZINC, 10, 0, Math.PI / 2))];
}

function visor(x, y, z) {
    return [1, -1].map((flip) => {
        const g = new THREE.CylinderGeometry(0.116, 0.116, 0.17, 14, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);
        if (flip < 0) {
            const I = g.index.array;
            for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
            g.scale(0.97, 0.97, 1);
        }
        return P.geo(g.translate(x, y, z), BLACK);
    });
}

function carHead([x, y, z, board]) {
    const parts = [];
    for (let k = -1; k <= 1; k++) {
        const cy = y + k * PITCH;
        parts.push(surf(P.box(0.262, PITCH - 0.008, 0.14, x, cy, z, BLACK), 0.62), ...visor(x, cy + 0.004, z - 0.155));
    }
    if (!board) {
        parts.push(zinc(P.box(0.04, 0.86, 0.03, x, y, z + 0.085, ZINC)), zinc(P.box(0.05, 0.04, 0.1, x, y + 0.32, z + 0.12, ZINC)), zinc(P.box(0.05, 0.04, 0.1, x, y - 0.32, z + 0.12, ZINC)));
        return parts;
    }
    const w = 0.56, h = 1.06, pz = z - 0.03, tape = (tw, th, tx, ty) => surf(P.box(tw, th, 0.003, tx, ty, pz - 0.005, 0xe9ece8), 0.5, 0, 0.3);
    const wing = (w - 0.262) / 2 - 0.022;
    parts.push(surf(P.box(w, h, 0.006, x, y, pz, BLACK), 0.7),
        tape(w, 0.02, x, y + h / 2 - 0.01), tape(w, 0.02, x, y - h / 2 + 0.01),
        tape(0.02, h - 0.04, x - w / 2 + 0.01, y), tape(0.02, h - 0.04, x + w / 2 - 0.01, y),
        tape(wing, 0.02, x - 0.131 - wing / 2, y), tape(wing, 0.02, x + 0.131 + wing / 2, y),
        zinc(P.box(0.07, 0.2, 0.06, x, ARM_Y - 0.02, z + 0.1, ZINC)), zinc(P.box(0.05, 0.46, 0.02, x, y + 0.06, z + 0.08, ZINC)));
    return parts;
}

/** Dois focos quadrados virados para a pista (+x), vistos por quem espera do outro lado. */
function squareHead({ x, y, z }) {
    const parts = [zinc(P.box(0.16, 0.04, 0.04, x - 0.12, y + 0.16, z * 0.5, ZINC)), zinc(P.box(0.16, 0.04, 0.04, x - 0.12, y - 0.16, z * 0.5, ZINC))];
    if (z) for (const s of [1, -1]) parts.push(zinc(P.box(0.03, 0.04, z, x - 0.08, y + s * 0.16, z / 2, ZINC)));
    for (const s of [0.5, -0.5]) {
        const cy = y + s * PITCH;
        parts.push(surf(P.box(0.14, PITCH - 0.008, 0.262, x, cy, z, BLACK), 0.62),
            surf(P.box(0.15, 0.008, 0.25, x + 0.14, cy + 0.113, z, BLACK), 0.62),
            surf(P.box(0.11, 0.2, 0.008, x + 0.12, cy + 0.014, z - 0.121, BLACK), 0.62), surf(P.box(0.11, 0.2, 0.008, x + 0.12, cy + 0.014, z + 0.121, BLACK), 0.62));
    }
    return parts;
}

let kit = null;
/** Coluna com braço projetado; o motorista vem pelo lado −z local, a pista fica em +x. */
function post() {
    if (kit) return kit;
    const parts = [
        zinc(P.cyl(0.0615, 0.085, 4.28, 0, 2.16, 0, ZINC, 16)), zinc(P.box(0.3, 0.018, 0.3, 0, 0.012, 0, ZINC)),
        zinc(P.box(0.17, 0.2, 0.17, 0, 4.36, 0, ZINC)), zinc(P.box(0.085, 0.2, 0.02, 0, 1, 0.078, 0x8b9294)), ...arm(),
        ...HEADS.flatMap(carHead), ...squareHead(WALKER),
        // botoeira sonora: caixa amarela, aro, botão e grade do alto-falante
        surf(P.box(0.11, 0.21, 0.07, 0, 1.05, -0.115, 0xe2b014), 0.55), surf(P.cyl(0.036, 0.036, 0.012, 0, 1.02, -0.155, BLACK, 14, Math.PI / 2), 0.6),
        surf(P.cyl(0.025, 0.025, 0.02, 0, 1.02, -0.163, 0xd5d8d9, 14, Math.PI / 2), 0.35, 0.6)
    ];
    for (const k of [-1, 0, 1]) parts.push(P.box(0.05, 0.006, 0.004, 0, 1.11 + k * 0.014, -0.151, BLACK));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(zinc(P.cyl(0.013, 0.013, 0.05, sx * 0.118, 0.045, sz * 0.118, 0x7f8688, 6)));
    for (const a of [0, 1, 2, 3]) {
        const rib = new THREE.Shape([new THREE.Vector2(0.08, 0.02), new THREE.Vector2(0.145, 0.02), new THREE.Vector2(0.08, 0.13)]);
        parts.push(zinc(P.geo(new THREE.ExtrudeGeometry(rib, { depth: 0.008, bevelEnabled: false }).translate(0, 0, -0.004).rotateY(a * Math.PI / 2), ZINC)));
    }
    return kit = parts;
}
/** Gabinete do controlador: um por cruzamento, na calçada dos prédios, afastado do meio-fio. */
const cabinet = () => [
    surf(P.box(0.7, 0.24, 0.5, -0.95, 0.12, 0.75, 0x9b978d), 0.95), surf(P.box(0.56, 1.14, 0.38, -0.95, 0.81, 0.75, 0xb4b9b7), 0.6, 0.15),
    surf(P.box(0.62, 0.03, 0.44, -0.95, 1.39, 0.75, 0xa6abaa), 0.6, 0.15), P.box(0.5, 0.006, 0.006, -0.95, 1.3, 0.558, 0x6d7271), P.box(0.006, 1.02, 0.006, -1.2, 0.79, 0.558, 0x6d7271),
    surf(P.box(0.03, 0.12, 0.03, -0.74, 0.86, 0.55, 0x3a3e40), 0.4, 0.5), ...[0, 1, 2, 3].map((i) => P.box(0.26, 0.008, 0.006, -0.95, 0.38 + i * 0.03, 0.558, 0x5e6362))
];
const byCanal = (j) => CANALS.some((c) => Math.abs(c.x - j.x) < 36);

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
        surf(P.box(2.54, 0.96, 0.03, 1.43, 5.55, -0.115, ZINC), 0.6, 0.2),
        face.rotateY(Math.PI).translate(1.43, 5.55, -0.133),
        zinc(P.box(1.9, 0.04, 0.04, 1.2, 5.32, -0.08, ZINC)), zinc(P.box(1.9, 0.04, 0.04, 1.5, 5.8, -0.08, ZINC))
    ];
}

export function signalSector({ batch }) {
    const here = JUNCTIONS.filter((j) => j.signal && j.x >= X_WEST && j.x < X_EAST);
    const place = ({ x, z, ry }) => ({ x, y: LAND_Y, z, ry });
    if (here.length) {
        batch.add(post(), here.flatMap(spots).map(place));
        batch.add(cabinet(), here.map((j) => place(spots(j)[1])));
    }
    const riders = here.filter(byCanal);
    if (riders.length) batch.add(squareHead(RIDER), riders.flatMap(spots).map(place));
    for (const { x, z, ry, axis, canal } of BOARDS) {
        if (axis >= X_WEST && axis < X_EAST) batch.add(canalBoard(batch, canal), [{ x, y: LAND_Y, z, ry }]);
    }
    return null;
}

/**
 * Desenho dos focos, 8 × 4 células: LEDs em pontos. Vermelho = brilho do LED, verde = contorno.
 *   0 redondo · 1 boneco parado · 2 bicicleta · 3 + n boneco andando com n segundos (1 a 18)
 */
function lampAtlas() {
    const S = 128, canvas = document.createElement('canvas');
    canvas.width = S * 8;
    canvas.height = S * 4;
    const g = canvas.getContext('2d');
    const limb = (w, pts) => {
        g.lineWidth = w;
        g.beginPath();
        pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
        g.stroke();
    };
    const head = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    const cell = (i, draw, round) => {
        g.save();
        g.translate((i % 8) * S, Math.floor(i / 8) * S);
        g.fillStyle = '#0f0';
        if (round) head(64, 64, 62);
        else g.fillRect(2, 2, 124, 124);
        g.beginPath();
        g.rect(2, 2, 124, 124);
        g.clip();
        g.fillStyle = g.strokeStyle = '#ff0';
        g.lineCap = g.lineJoin = 'round';
        draw();
        // a grade entre os LEDs
        g.globalCompositeOperation = 'multiply';
        g.strokeStyle = '#7f0';
        g.lineWidth = 2.2;
        g.beginPath();
        for (let k = 4; k < 128; k += 8) { g.moveTo(k, 0); g.lineTo(k, 128); g.moveTo(0, k); g.lineTo(128, k); }
        g.stroke();
        g.restore();
    };
    cell(0, () => head(64, 64, 57), true);
    cell(1, () => {
        head(64, 24, 12);
        limb(25, [[64, 52], [64, 72]]);
        for (const s of [-1, 1]) { limb(9, [[64 + s * 15, 46], [64 + s * 19, 80]]); limb(12, [[64 + s * 7, 74], [64 + s * 8, 112]]); }
    });
    cell(2, () => {
        g.lineWidth = 7;
        for (const x of [32, 96]) { g.beginPath(); g.arc(x, 82, 21, 0, 7); g.stroke(); }
        limb(7, [[32, 82], [50, 48], [82, 48], [60, 82], [32, 82]]);
        limb(7, [[60, 82], [46, 40]]);
        limb(7, [[38, 39], [54, 39]]);
        limb(7, [[96, 82], [80, 36], [94, 36]]);
    });
    for (let n = 1; n <= 18; n++) cell(3 + n, () => {
        head(30, 22, 9);
        limb(16, [[29, 43], [26, 62]]);
        limb(7, [[32, 42], [43, 54], [52, 50]]);
        limb(7, [[25, 41], [14, 52], [12, 64]]);
        limb(9, [[28, 66], [40, 82], [41, 106]]);
        limb(9, [[24, 66], [20, 86], [8, 104]]);
        g.font = '800 62px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(n, 88, 68, 64);
    });
    const map = new THREE.CanvasTexture(canvas);
    map.anisotropy = 4;
    return map;
}

function lampMaterial() {
    const m = new THREE.MeshBasicMaterial({ map: lampAtlas() });
    m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;')
            .replace('#include <uv_vertex>', 'vMapUv = (uv + vec2(mod(aCell, 8.0), 3.0 - floor(aCell / 8.0))) / vec2(8.0, 4.0);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
            vec3 led = texture2D(map, vMapUv).rgb;
            if (led.g < 0.5) discard;`)
            // apagado: lente incolor, só o cinza dos LEDs atrás dela
            .replace('#include <color_fragment>', 'diffuseColor.rgb = vec3(0.016, 0.018, 0.019) + led.r * (vec3(0.03, 0.032, 0.032) + vColor.rgb);');
    };
    m.customProgramCacheKey = () => 'orlaLamp';
    return m;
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
            for (const [x, y, z] of HEADS) {
                for (let k = 0; k < 3; k++) lamps.push({ kind: k, size: 0.1, cell: 0, m: at(spot, x, y + (1 - k) * PITCH, z - 0.0745, Math.PI) });
            }
            for (const [who, cell] of byCanal(j) ? [[WALKER, 1], [RIDER, 2]] : [[WALKER, 1]]) {
                for (let k = 0; k < 2; k++) lamps.push({ kind: 3 + k, size: 0.1, cell, m: at(spot, who.x + 0.0745, who.y + (0.5 - k) * PITCH, who.z, Math.PI / 2) });
            }
        }
        for (const l of lamps) l.m.scale(new THREE.Vector3(l.size, l.size, 1));
        signals.push({ j, lamps, sector: sectorOf(j.x) });
        capacity += lamps.length;
    });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), lampMaterial(), capacity);
    const cells = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.setAttribute('aCell', cells);
    mesh.name = 'semaforos';
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    // Cores lineares antes do ACES. Intensidade excessiva faz até o verde virar branco.
    const red = new THREE.Color(2.1, 0.02, 0.02);
    const green = new THREE.Color(0, 0.98, 0.4);
    const on = [red, new THREE.Color(2.1, 0.66, 0), green, red, green];
    const off = new THREE.Color(0, 0, 0);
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
                const left = Math.max(0, Math.ceil(walkTime(j, t) - 5));
                const walk = left > 0 ? 4 : blinking(j, t) && t % 1 >= 0.5 ? -1 : 3;
                if (signal.car === car && signal.walk === walk && signal.left === left) continue;
                signal.car = car;
                signal.walk = walk;
                signal.left = left;
                changed = true;
                for (let i = 0; i < lamps.length; i++) {
                    const { kind, cell } = lamps[i];
                    mesh.setColorAt(start + i, kind === car || kind === walk ? on[kind] : off);
                    cells.array[start + i] = kind === 4 && cell === 1 ? 3 + Math.max(1, left) : cell;
                }
            }
            if (!changed) return;
            mesh.instanceColor.clearUpdateRanges();
            mesh.instanceColor.addUpdateRange(0, mesh.count * 3);
            mesh.instanceColor.needsUpdate = true;
            cells.needsUpdate = true;
        }
    };
}
