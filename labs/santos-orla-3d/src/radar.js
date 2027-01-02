/**
 * Minimapa orientado pela câmera. A carta usa metros do mundo jogável, inclusive o desvio
 * das pistas e das margens. Os símbolos permanecem do mesmo tamanho em todas as escalas.
 */
import { TRAVESSAS } from './travessas.js';
import { route, metric } from './rotas.js';
import { WEST, EAST, GATES } from './navegacao.js';
import { REAL } from './orla-real.js';
import { twoWheels } from './frota.js';
import { CATEGORIES, SPOTS } from './catalogo.js';
import { canalRings } from './canais.js';
import {
    S0, N0, ZONES, CANALS, PLATFORMS, ISLAND, BEACH_BRIDGES, CROSSINGS, CROSSOVERS,
    WORLD_EAST, WORLD_WEST, warpZ, shoreline, canalEnd, onIsland
} from './config.js';

const TILE = 224; // meia largura em metros, 2 px/m
const R = 96;     // raio da bússola, em px lógicos
const SEA = '#103440';
const ROAD = '#d8dfe1';
const INK = '#0b1c26';
const GOLD = '#ffd58c';
const ARROW = [[7, 0], [-4, -6], [-1, 0], [-4, 6]];
const PIN = [[6, 0], [0, -6], [-6, 0], [0, 6]];
const PLAYER = [[0, -13], [10, 10], [0, 6], [-10, 10]];

function polygon(g, points, color) {
    g.beginPath();
    for (const [x, z] of points) g.lineTo(x, z);
    g.closePath();
    g.fillStyle = color;
    g.fill();
}

// Mesma base cartográfica em metros para a bússola e o mapa de tela cheia.
export function paintMap(g, x0, z0, x1, z1, zoom, boat = false) {
    g.fillStyle = SEA;
    g.fillRect(x0, z0, x1 - x0, z1 - z0);
    if (onIsland(z0)) {
        if (ISLAND.area) polygon(g, ISLAND.area, '#315847');
        return;
    }
    const left = Math.max(x0, WORLD_WEST);
    const right = Math.min(x1, WORLD_EAST);
    if (left >= right) return;
    const step = zoom < 0.35 ? 20 : 5;

    // Ruas e pegadas dos prédios do mesmo levantamento da carta do guia.
    g.fillStyle = '#1c2127';
    g.fillRect(left, z0, right - left, z1 - z0);
    g.lineJoin = g.lineCap = 'round';
    const b = zoom < 0.16 ? [] : REAL.buildings;
    g.fillStyle = '#30363c';
    for (let i = 0; i < b.length; i += 7) {
        const x = b[i] / 10 - S0;
        const z = b[i + 1] / 10 - N0;
        if (x < left - 60 || x > right + 60 || z < z0 - 60 || z > z1 + 60) continue;
        g.save();
        g.translate(x, z);
        g.rotate(b[i + 4] / 1000);
        g.fillRect(-b[i + 2] / 20, -b[i + 3] / 20, b[i + 2] / 10, b[i + 3] / 10);
        g.restore();
    }

    const trace = (line) => {
        g.moveTo(line[0] - S0, line[1] - N0);
        for (let i = 2; i < line.length; i += 2) g.lineTo(line[i] - S0, line[i + 1] - N0);
    };
    g.strokeStyle = '#616f78';
    for (const [kind, width] of Object.entries({ residential: 8, tertiary: 9, secondary: 11, primary: 14 })) {
        g.lineWidth = Math.max(width * 0.82, 0.95 / zoom);
        g.beginPath();
        for (const road of REAL.roads[kind]) {
            trace(Array.isArray(road[2]) ? road[2] : road);
        }
        g.stroke();
    }
    // Faixas do corte real, da calçada dos prédios à arrebentação.
    const band = (from, color) => {
        g.fillStyle = color;
        g.beginPath();
        for (let x = left; x < right; x += step) g.lineTo(x, warpZ(x, from ?? shoreline(x)));
        g.lineTo(right, warpZ(right, from ?? shoreline(right)));
        g.lineTo(right, z1);
        g.lineTo(left, z1);
        g.fill();
    };
    band(ZONES.buildFront, '#4b5660');
    band(ZONES.roadN[0], ROAD);
    band(ZONES.median[0], '#214137');
    band(ZONES.roadS[0], ROAD);
    band(ZONES.walk[0], '#79868c');
    band(ZONES.bike[0], '#a35b55');
    band(ZONES.garden[0], '#285649');
    band(ZONES.promenade[0], '#83938f');
    band(ZONES.sandTop, '#776f5c');
    band(null, SEA);
    g.fillStyle = '#265344';
    for (const island of REAL.islands) {
        if (island.class !== 'islet') continue;
        g.beginPath();
        trace(island.ring);
        g.fill();
    }
    if (zoom > 0.4) {
        g.beginPath();
        for (const footway of REAL.roads.footway) trace(footway);
        g.lineWidth = 1.6;
        g.strokeStyle = '#e2f5df5c';
        g.stroke();
    }
    g.strokeStyle = '#5c777e';
    g.lineWidth = Math.max(1.5, 1 / zoom);
    g.beginPath();
    for (let x = left; x < right; x += step) g.lineTo(x, warpZ(x, shoreline(x)));
    g.stroke();
    for (const p of PLATFORMS) {
        if (p.area) polygon(g, p.area, '#83938f');
        else {
            const z = warpZ(p.x0, ZONES.wall);
            g.fillStyle = '#315847';
            g.fillRect(p.x0, z, p.x1 - p.x0, warpZ(p.x0, p.z1) - z);
        }
    }
    g.fillStyle = SEA;
    for (const c of CANALS) {
        // o eixo do Canal 7 se afasta 230 m da foz até o fim do levantamento
        if (c.x < left - 250 || c.x > right + 250) continue;
        for (const ring of canalRings(c, 0)) {
            g.beginPath();
            for (let i = 0; i < ring.length; i += 2) g.lineTo(ring[i], ring[i + 1]);
            g.fill();
        }
        const z = warpZ(c.x, ZONES.garden[0]);
        g.fillRect(c.x - c.width / 2, z, c.width, warpZ(c.x, canalEnd(c)) - z);
    }
    // Somente os trechos abertos têm o mesmo pavimento claro da avenida.
    // As ruas do levantamento fora do jogo continuam como referência urbana.
    g.lineCap = 'butt';
    for (const street of TRAVESSAS) {
        if (street.x < left - 75 || street.x > right + 75 || street.z < z0 || street.z - street.length > z1) continue;
        const pts = street.points;
        g.beginPath();
        g.moveTo(street.x, street.z + 1);
        for (const p of pts) g.lineTo(p.x, p.z);
        g.strokeStyle = '#76dec1';
        g.lineWidth = Math.max(street.width + 3, 2.6 / zoom);
        g.stroke();
        g.strokeStyle = ROAD;
        g.lineWidth = Math.max(street.width, 1.35 / zoom);
        g.stroke();
        const end = pts.at(-1);
        g.fillStyle = '#86ffdb';
        const size = Math.max(2, 2.1 / zoom);
        g.fillRect(end.x - size, end.z - size, 2 * size, 2 * size);
    }
    g.lineCap = 'round';
    g.fillStyle = '#cccebb';
    for (const bridge of BEACH_BRIDGES) g.fillRect(bridge.x - bridge.half, bridge.zr - bridge.wide, bridge.half * 2, bridge.wide * 2);
    g.fillStyle = ROAD;
    for (const x of CROSSOVERS) {
        if (x < left || x > right) continue;
        const north = warpZ(x, ZONES.roadN[1] - 1);
        g.fillRect(x - 4, north, 8, warpZ(x, ZONES.roadS[0] + 1) - north);
    }
    if (z1 > 1000 && ISLAND.area) polygon(g, ISLAND.area, '#315847');
    if (boat && right > WEST && left < EAST) {
        // Mesmas margens e boias usadas pela física do bote.
        g.save();
        g.beginPath();
        for (let x = WEST; x < EAST; x += 10) g.lineTo(x, warpZ(x, shoreline(x) + 70));
        g.lineTo(EAST, warpZ(EAST, shoreline(EAST) + 70));
        for (let x = EAST; x > WEST; x -= 10) g.lineTo(x, warpZ(x, shoreline(x) + 450));
        g.lineTo(WEST, warpZ(WEST, shoreline(WEST) + 450));
        g.closePath();
        g.fillStyle = '#3099bf45';
        g.fill();
        g.setLineDash([6 / zoom, 5 / zoom]);
        g.strokeStyle = '#96e5fa';
        g.lineWidth = 1.5 / zoom;
        g.stroke();
        for (const b of GATES) {
            disc(g, b.x, b.z, Math.max(2, 3.7 / zoom), '#091c2a');
            disc(g, b.x, b.z, Math.max(1.3, 2.2 / zoom), '#ff8868');
        }
        g.restore();
    }
    if (zoom < 0.5) return;
    g.fillStyle = '#fff9';
    for (const x of CROSSINGS) {
        if (x < left || x > right) continue;
        const south = warpZ(x, ZONES.roadS[1]);
        for (let z = warpZ(x, ZONES.roadN[0]); z < south; z += 2) g.fillRect(x - 2, z, 4, 1);
    }
}

function disc(g, x, z, r, color) {
    g.beginPath();
    g.arc(x, z, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
}

// Afasta o ícone do carro quando já estamos na porta, sem cobrir o jogador.
function parked(g, dx, dz, angle, reserved) {
    const distance = Math.max(1, Math.hypot(dx, dz));
    const k = Math.max(1, 26 / distance);
    g.save();
    g.strokeStyle = g.fillStyle = reserved ? '#ffb05b' : '#8ff5da';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(dx, dz);
    g.lineTo(k * dx, k * dz);
    g.stroke();
    g.translate(k * dx, k * dz);
    g.rotate(-angle);
    disc(g, 0, 0, 10, INK);
    g.fillStyle = g.strokeStyle;
    g.fillRect(-6, -1, 12, 4);
    g.fillRect(-5, 3, 2, 2);
    g.fillRect(3, 3, 2, 2);
    g.beginPath();
    g.moveTo(-5, 0);
    g.lineTo(-3.5, -4);
    g.lineTo(3.5, -4);
    g.lineTo(5, 0);
    g.stroke();
    g.restore();
}

// O contexto já está centrado no jogador. No radar, o marcador de saída
// segue o primeiro segmento que cruza o aro, inclusive antes de um retorno.
export function paintRoute(g, path, player, k, compact = false) {
    const { points, foot } = path;
    const limit = 68;
    let x = 0, z = 0, angle = null;
    g.save();
    g.lineJoin = g.lineCap = 'round';
    const stroke = () => {
        g.lineWidth = compact ? 8 : 7;
        g.strokeStyle = '#171922';
        g.stroke();
        g.lineWidth = compact ? 5 : 4;
        g.strokeStyle = GOLD;
        g.stroke();
    };
    g.beginPath();
    g.moveTo(0, 0);
    for (let i = 1; i < points.length; i++) {
        if (i === foot + 1) {
            stroke();
            g.beginPath();
            g.moveTo(x, z);
            g.setLineDash([5, 6]);
        }
        const nx = (points[i].x - player.x) * k;
        const nz = (points[i].z - player.z) * k;
        if (compact && nx * nx + nz * nz > limit * limit) {
            const dx = nx - x, dz = nz - z;
            const a = dx * dx + dz * dz;
            const b = x * dx + z * dz;
            const t = (Math.sqrt(b * b + a * (limit * limit - x * x - z * z)) - b) / a;
            x += dx * t;
            z += dz * t;
            g.lineTo(x, z);
            angle = Math.atan2(dz, dx);
            break;
        }
        x = nx;
        z = nz;
        g.lineTo(x, z);
    }
    stroke();
    g.restore();
    if (!compact) return;
    g.save();
    g.translate(x, z);
    if (x * x + z * z < 16 * 16) {
        g.beginPath();
        g.arc(0, 0, 16, 0, Math.PI * 2);
        g.strokeStyle = GOLD;
        g.lineWidth = 3;
        g.stroke();
    } else {
        if (angle !== null) g.rotate(angle);
        disc(g, 0, 0, 10, INK);
        polygon(g, angle !== null ? ARROW : PIN, GOLD);
    }
    g.restore();
}

// Os mesmos pictogramas e cores no mapa, nas missões e no radar.
export const SYMBOL = {
    chegada: 'M12 3A4 4 0 0 1 16 7V11A4 4 0 0 1 8 11V7A4 4 0 0 1 12 3M5 11A7 7 0 0 0 19 11M12 18V22M8 22H16',
    cobranca: 'M6 12V7A2 2 0 0 1 10 7V5A2 2 0 0 1 14 5V6A2 2 0 0 1 18 7V14A6 6 0 0 1 12 20H11A5 5 0 0 1 6 15L3 12A2 2 0 0 1 6 10ZM10 7V11M14 6V11',
    cola: 'M1 12C5 6 19 6 23 12C19 18 5 18 1 12ZM15.5 12A3.5 3.5 0 1 1 8.5 12A3.5 3.5 0 0 1 15.5 12',
    perseguicao: 'M2 16V12L5 7H15L19 12L22 13V16ZM7 18A2 2 0 1 0 7 14A2 2 0 0 0 7 18M17 18A2 2 0 1 0 17 14A2 2 0 0 0 17 18M1 4H7M3 8H1M11 7V12H19',
    acerto: 'M4 21V10M20 21V10M2 10L4 4H20L22 10H2M4 15H20M9 21V15M15 21V15',
    baia: 'M3 13L12 9L21 13L18 19H6ZM7 10V5H17V10M12 5V2M2 21L7 20L12 22L17 20L22 21',
    retreta: 'M9 18A3 3 0 1 1 3 18A3 3 0 0 1 9 18V4L21 2V15A3 3 0 1 1 15 15A3 3 0 0 1 21 15M9 9L21 7',
    mare: 'M2 9L4 4H20L22 9H2M4 9V20H20V9M8 20V14H13V20M8 4L7 9M16 4L17 9',
    placa: 'M12 2L21 6V11C21 16 17 20 12 22C7 20 3 16 3 11V6ZM12 7L13.3 10L16.5 10.3L14 12.5L14.8 15.7L12 14L9.2 15.7L10 12.5L7.5 10.3L10.7 10Z',
    fita: 'M2 5H22V19H2ZM6 19L8 15H16L18 19M9 10A2 2 0 1 1 5 10A2 2 0 1 1 9 10M19 10A2 2 0 1 1 15 10A2 2 0 1 1 19 10M7 8H17M7 12H17',
    taxi: 'M3 17V11L6 5H18L21 11V17H3ZM3 11H21M6 17V20M18 17V20M7 14H8M16 14H17M10 3H14',
    pedal: 'M8 16A3.5 3.5 0 1 1 1 16A3.5 3.5 0 0 1 8 16M23 16A3.5 3.5 0 1 1 16 16A3.5 3.5 0 0 1 23 16M4 16L9 8H16L12 16H4M7 5L12 16M14 4H16L20 16M5 5H9',
    resgate: 'M22 12A10 10 0 1 1 2 12A10 10 0 0 1 22 12M16 12A4 4 0 1 1 8 12A4 4 0 0 1 16 12M5 5L9 9M15 15L19 19M5 19L9 15M15 9L19 5',
    foto: 'M2 7H8L10 4H14L16 7H22V20H2ZM16 13A4 4 0 1 1 8 13A4 4 0 0 1 16 13',
    expresso: 'M3 7L12 2L21 7V17L12 22L3 17ZM3 7L12 12L21 7M12 12V22M8 5L16 10',
    bateria: 'M2 19C6 19 7 17 7 14C7 8 12 4 18 5C14 7 13 10 15 12C17 14 20 13 21 11M2 22H22M11 17L21 16',
    marlimpo: 'M10 2H14V5L16 8V13H8V8L10 5ZM8 10H16M2 17Q5 14 8 17T14 17T20 17M4 21Q7 18 10 21T16 21T22 21',
    pesca: 'M17 3A2 2 0 1 1 13 3A2 2 0 1 1 17 3M15 5V15A6 6 0 0 1 3 15V12L7 15M20 2V17',
    remada: 'M2 15C7 18 17 18 22 15C20 20 4 20 2 15ZM5 4L19 13M3 2L7 5L5 7ZM21 15L17 12L19 10ZM12 9V14'
};
const paths = {};
export function missionPin(g, m, size) {
    const id = SYMBOL[m.id] ? m.id : 'expresso';
    g.save();
    disc(g, 0, 0, size + 2, '#091418');
    disc(g, 0, 0, size, m.done ? '#afc2c1' : m.next ? '#ffd58c' : '#79f8d3');
    g.scale(size / 17, size / 17);
    g.translate(-12, -12);
    g.strokeStyle = '#081f25';
    g.lineWidth = 2.4;
    g.lineJoin = g.lineCap = 'round';
    g.stroke(paths[id] ??= new Path2D(SYMBOL[id]));
    g.restore();
}

// A região tracejada é a última pista recebida pelo rádio, em metros do mundo.
// O mapa e o radar têm a mesma origem local (o jogador), mas escalas diferentes.
export function searchArea(g, police, k, player) {
    if (!police?.level || police.seen || !police.radius) return;
    const x = k * (police.x - player.x);
    const z = k * (police.z - player.z);
    const r = k * police.radius;
    g.save();
    disc(g, x, z, r, '#61aff539');
    g.lineWidth = 2;
    g.strokeStyle = '#8ad3ff';
    g.setLineDash([6, 4]);
    g.stroke();
    g.setLineDash([]);
    disc(g, x, z, 5, INK);
    disc(g, x, z, 3.5, '#93d8ff');
    g.restore();
}

// O giro do radar inclina as viaturas conforme a pista. A aeronave continua legível
// de qualquer ângulo. Unidades a caminho aparecem no aro mesmo antes de entrar no raio.
export function policeUnits(g, police, k, player, rotation) {
    if (!police) return;
    const mini = rotation !== undefined;
    const scale = mini ? 0.76 : 1;
    const active = police.level > 0;
    const color = active && police.seen ? '#ff8a82' : '#92d4ff';
    function pin(unit, kind) {
        const dx = k * (unit.x - player.x);
        const dz = k * (unit.z - player.z);
        const d = Math.hypot(dx, dz);
        if (mini && d > 85 && (!active || unit.responding === false)) return;
        // Guarde o centro para a seta do jogador, mesmo durante a abordagem.
        const extent = mini ? Math.min(80, d) : d;
        const shift = Math.max(kind === 'heli' ? 28 : 20, extent) / (d || 1);
        g.save();
        g.translate(d ? dx * shift : 0, d ? dz * shift : -23);
        g.scale(scale, scale);
        if (kind === 'car') {
            if (unit.dir < 0) g.rotate(Math.PI);
            if (twoWheels(unit)) g.scale(0.74, 0.74);
            polygon(g, [[11, 0], [-7, -9], [-5, 0], [-7, 9]], INK);
            polygon(g, [[7, 0], [-4, -5.5], [-3, 0], [-4, 5.5]], unit.responding === false ? '#92d4ff' : color);
        } else if (kind === 'heli') {
            g.rotate(-(rotation || 0));
            disc(g, 0, 0, 13, INK);
            g.lineWidth = 2;
            g.strokeStyle = color;
            g.stroke();
            g.lineCap = 'round';
            g.beginPath();
            g.moveTo(-6, -5); g.lineTo(7, -5);
            g.moveTo(1, -5); g.lineTo(1, -2);
            g.moveTo(-9, -3); g.lineTo(-7, 0); g.lineTo(-2, 1);
            g.moveTo(-3, 6); g.lineTo(6, 6);
            g.stroke();
            g.fillStyle = '#fff';
            g.beginPath();
            g.ellipse(2, 1, 5.5, 3.5, 0, 0, Math.PI * 2);
            g.fill();
        } else {
            disc(g, 0, 0, 6, INK);
            disc(g, 0, 0, 4, color);
        }
        g.restore();
    }
    for (const car of police.patrols) if (!car.off) pin(car, 'car');
    for (const person of police.officers) pin(person, 'officer');
    if (police.heli) pin(police.heli, 'heli');
}

// As cinco estrelas e o texto pertencem ao HUD. A simulação continua dona do nível,
// dos tempos e do motivo da ocorrência. Só o avanço da barra muda a cada quadro.
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2 15 8.5 22 9.4 16.8 14.4 18.1 21.5 12 18 5.9 21.5 7.2 14.4 2 9.4 9 8.5Z"/></svg>';
class Wanted {
    constructor(button) {
        this.radar = button;
        this.el = document.createElement('div');
        this.el.className = 'wanted';
        this.el.hidden = true;
        this.el.setAttribute('role', 'status');
        this.el.innerHTML = '<div aria-hidden="true">' + STAR.repeat(5) + '</div><b></b><span></span><i></i>';
        this.stars = this.el.querySelectorAll('svg');
        this.status = this.el.querySelector('b');
        this.reason = this.el.querySelector('span');
        document.getElementById('hudScore').append(this.el);
    }

    update(state) {
        if (!state) return;
        const { level, status, seen, progress, reason } = state;
        if (this.el.hidden) this.el.hidden = false;
        if (this.level !== level || this.last !== status || this.seen !== seen || this.cause !== reason) {
            this.level = level;
            this.last = status;
            this.seen = seen;
            this.cause = reason;
            const mode = !level ? 'idle' : status === 'Abordagem' ? 'stop' : seen ? 'chase' : 'search';
            this.el.dataset.alert = this.radar.dataset.alert = mode;
            this.stars.forEach((s, i) => s.classList.toggle('lit', i < level));
            this.status.textContent = status;
            this.reason.textContent = reason;
            this.el.setAttribute('aria-label', level ? 'Procurado, nível ' + level + ' de 5. ' + status + '. ' + reason : 'Sem ocorrências');
        }
        const amount = Math.round((progress || 0) * 100);
        if (amount !== this.amount) {
            this.el.style.setProperty('--progress', amount / 100);
            this.amount = amount;
        }
    }
}

const TURN = {
    left: 'M19 20V11Q19 7 15 7H4M9 2L4 7L9 12',
    right: 'M5 20V11Q5 7 9 7H20M15 2L20 7L15 12',
    return: 'M19 21V11A7 7 0 0 0 5 11V17M1 13L5 17L9 13',
    reverse: 'M12 3V20M5 13L12 20L19 13',
    cross: 'M3 6H21M3 18H21M6 10V14M10 10V14M14 10V14M18 10V14',
    walk: 'M16 4A2 2 0 1 1 12 4A2 2 0 1 1 16 4M5 12L9 8H14L16 12H21M13 8L10 14L15 16L16 21M10 14L8 19L4 21',
    goal: 'M5 21V4H19L16 8L19 12H5'
};

export class Radar {
    constructor(button) {
        this.button = button;
        this.wanted = new Wanted(button);
        this.nav = document.createElement('span');
        this.nav.className = 'radar-nav';
        this.nav.hidden = true;
        this.nav.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg><b></b><small></small>';
        document.getElementById('taskPanel').before(this.nav);
        const canvas = button.querySelector('canvas');
        canvas.width = canvas.height = R * 4;
        this.g = canvas.getContext('2d');
        const base = document.createElement('canvas');
        base.width = base.height = TILE * 4;
        this.base = base.getContext('2d');
        this.cx = this.cz = Infinity;
        this.next = 0;
    }

    // A rosa gira a 20 Hz. Recalcula os trechos apenas quando a posição,
    // o alvo ou o sentido mudam, inclusive no retorno com o veículo parado.
    navigate(player, target) {
        if (!target) {
            if (this.path) {
                this.nav.hidden = true;
                this.path = null;
                this.button.setAttribute('aria-label', 'Minimapa · Abrir mapa e missões');
            }
            return;
        }
        const car = player.vehicle;
        const direction = car?.street ? (car.outbound ? 2 : -2) : car?.dir || 0;
        if (this.path && this.dir === direction && this.car === car && this.bike === player.riding &&
            this.tx === target.x && this.tz === target.z && this.name === target.name &&
            Math.hypot(player.x - this.px, player.z - this.pz) < .65) return;
        this.px = player.x;
        this.pz = player.z;
        this.tx = target.x;
        this.tz = target.z;
        this.name = target.name;
        this.dir = direction;
        this.car = car;
        this.bike = player.riding;
        this.path = route(player, target);
        const { kind, label, at } = this.path.turn;
        const next = car?.boat ? Math.ceil(at) + ' m' : kind !== 'goal' && at < 4 ? 'Agora' : metric(at);
        this.nav.hidden = false;
        if (this.nav.dataset.kind !== kind) {
            this.nav.dataset.kind = kind;
            this.nav.querySelector('path').setAttribute('d', TURN[kind]);
        }
        if (this.nav.lastChild.textContent !== label) this.nav.lastChild.textContent = label;
        if (this.nav.children[1].textContent !== next || this.label !== label) {
            this.label = label;
            this.nav.children[1].textContent = next;
            const side = kind === 'right' ? 'À direita · ' : kind === 'left' ? 'À esquerda · ' : '';
            this.button.setAttribute('aria-label', side + label + ' · ' + next + ' · Abrir mapa e missões');
        }
    }

    update(time, player, target, traffic, driving, missions) {
        if (!this.g || !this.base) return;
        if (this.button.hidden !== !player) this.button.hidden = !player;
        if (!player || time < this.next) return;
        this.next = time + 1 / 20;
        this.wanted.update(this.police);
        const { x, z, look } = player;
        const boat = !!player.vehicle?.boat;
        const radius = driving || boat ? 144 : player.riding ? 112 : 84;
        const k = R / radius;
        if (boat !== this.boat || Math.abs(x - this.cx) > TILE - radius - 4 || Math.abs(z - this.cz) > TILE - radius - 4) {
            this.boat = boat;
            this.cx = Math.round(x);
            this.cz = Math.round(z);
            const x0 = this.cx - TILE;
            const z0 = this.cz - TILE;
            this.base.setTransform(2, 0, 0, 2, -2 * x0, -2 * z0);
            paintMap(this.base, x0, z0, this.cx + TILE, this.cz + TILE, 2, boat);
        }

        // +Z aponta para o sul. O topo acompanha o olhar até na marcha à ré.
        const g = this.g;
        const angle = look - Math.PI;
        g.setTransform(2, 0, 0, 2, R * 2, R * 2);
        g.save();
        g.rotate(angle);
        g.drawImage(this.base.canvas, k * (this.cx - TILE - x), k * (this.cz - TILE - z), k * 2 * TILE, k * 2 * TILE);
        g.fillStyle = '#293a44';
        for (const c of traffic.cars) {
            if (c.off || c.police || Math.abs(c.x - x) > radius || Math.abs(c.z - z) > radius) continue;
            const w = c.kind === 3 ? 9 : 5;
            g.fillRect(k * (c.x - x) - w / 2, k * (c.z - z) - 1.4, w, 2.8);
        }
        searchArea(g, this.police, k, player);
        // Mesmo código de cores da carta que se abre com um toque no minimapa.
        if (!driving) for (const spot of SPOTS) {
            if (spot.id === target?.id || Math.abs(spot.x - x) > radius || Math.abs(spot.z - z) > radius) continue;
            const dx = k * (spot.x - x);
            const dz = k * (spot.z - z);
            disc(g, dx, dz, 4.5, INK);
            disc(g, dx, dz, 2.8, CATEGORIES[spot.cat].color);
        }
        if (missions) for (const mission of missions) {
            if (mission.locked || mission.done && !mission.job) continue;
            const dx = k * (mission.x - x);
            const dz = k * (mission.z - z);
            const d2 = dx * dx + dz * dz;
            if (d2 < 22 * 22 || d2 > 78 * 78) continue;
            g.save();
            g.translate(dx, dz);
            g.rotate(-angle);
            missionPin(g, mission, 10);
            g.restore();
        }
        this.navigate(player, target);
        if (this.path) paintRoute(g, this.path, player, k, true);
        const car = !driving && traffic.nearbyCar(x, z, radius * 0.75);
        if (car) parked(g, k * (car.x - x), k * (car.z - z), angle, car.private);
        policeUnits(g, this.police, k, player, angle);
        g.restore();

        // Norte legível em qualquer orientação.
        const nx = Math.sin(angle) * 84;
        const nz = -Math.cos(angle) * 84;
        disc(g, nx, nz, 10, INK);
        g.font = 'bold 12px system-ui';
        g.fillStyle = '#fff';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('N', nx, nz + 0.5);
        if (driving || boat || player.riding) g.rotate(look - player.yaw);
        polygon(g, PLAYER, '#fff');
        g.strokeStyle = INK;
        g.lineWidth = 2.5;
        g.lineJoin = 'round';
        g.stroke();
    }
}
