/**
 * Efemérides do Helios: onde cada astro está em uma data. Sem DOM nem Three,
 * então roda no Node (tests/helios-physics.mjs).
 *
 * Referencial: heliocêntrico, eclíptica J2000 (x para o ponto vernal, z para o
 * norte). Tempo `d`: dias desde J2000.0 (2000-01-01 12:00). Distâncias em UA.
 *
 * Planetas: elementos do JPL com deriva secular, elemento(T) = e0 + ė·T, em
 * séculos. Anomalia média M = L − ϖ e equação de Kepler E − e·sen E = M, por
 * Newton. No plano da órbita x' = a(cos E − e), y' = a√(1−e²)·sen E.
 * O erro típico entre 1800 e 2050 é de alguns minutos de arco.
 *
 * Lua: série truncada do Astronomical Almanac (~0,3° em longitude, 0,2° em
 * latitude), suficiente para as fases e os eclipses caírem na data certa.
 */
export const AU_KM = 149597870.7;
export const DAY_MS = 86400000;
export const LIGHT_DAY_AU = 173.1446326846693;
const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const J2000_MS = Date.UTC(2000, 0, 1, 12);
const OBLIQUITY = 23.4392911 * DEG;

export const daysFromMs = (ms) => (ms - J2000_MS) / DAY_MS;
export const msFromDays = (d) => d * DAY_MS + J2000_MS;

export function wrapPi(x) {
    x %= TAU;
    return x > Math.PI ? x - TAU : x <= -Math.PI ? x + TAU : x;
}

export function solveKepler(M, e) {
    M = wrapPi(M);
    let E = M + 0.85 * e * Math.sign(M);
    for (let k = 0; k < 10; k++) {
        const step = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
        E -= step;
        if (Math.abs(step) < 1e-12) break;
    }
    return E;
}

/** Ponto da órbita na anomalia excêntrica E, com ângulos em radianos. */
function onOrbit(a, e, inc, node, peri, E, out) {
    const w = peri - node;
    const x = a * (Math.cos(E) - e);
    const y = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cw = Math.cos(w), sw = Math.sin(w), cn = Math.cos(node), sn = Math.sin(node);
    const ci = Math.cos(inc), si = Math.sin(inc);
    out.x = x * (cw * cn - sw * sn * ci) + y * (-sw * cn - cw * sn * ci);
    out.y = x * (cw * sn + sw * cn * ci) + y * (-sw * sn + cw * cn * ci);
    out.z = x * sw * si + y * cw * si;
    return out;
}

const elements = new Float64Array(6);
function elementsAt(planet, d) {
    const T = d / 36525;
    for (let k = 0; k < 6; k++) elements[k] = planet.el[k] + planet.dot[k] * T;
    return elements;
}

/** Posição heliocêntrica de um planeta (UA). */
export function planetPosition(planet, d, out) {
    const [a, e, i, L, peri, node] = elementsAt(planet, d);
    out.E = solveKepler((L - peri) * DEG, e);
    return onOrbit(a, e, i * DEG, node * DEG, peri * DEG, out.E, out);
}

/** Velocidade (UA/dia) por diferença central, coerente com planetPosition. */
export function planetVelocity(planet, d, out) {
    const h = 0.05;
    const a = planetPosition(planet, d + h, {}), b = planetPosition(planet, d - h, {});
    out.x = (a.x - b.x) / (2 * h);
    out.y = (a.y - b.y) / (2 * h);
    out.z = (a.z - b.z) / (2 * h);
    return out;
}

/** n pontos da elipse, em passos iguais de anomalia excêntrica. */
export function orbitPath(planet, d, n, target) {
    const [a, e, i, , peri, node] = elementsAt(planet, d);
    const p = {};
    for (let k = 0; k < n; k++) {
        onOrbit(a, e, i * DEG, node * DEG, peri * DEG, (k / (n - 1)) * TAU, p);
        target[k * 3] = p.x;
        target[k * 3 + 1] = p.y;
        target[k * 3 + 2] = p.z;
    }
    return target;
}

export const orbitalPeriod = (planet) => 36525 * 360 / planet.dot[3];

/** Posição geocêntrica da Lua na eclíptica J2000 (km). */
function moonPosition(d, out) {
    const T = d / 36525;
    const s = (a, b) => Math.sin((a + b * T) * DEG), c = (a, b) => Math.cos((a + b * T) * DEG);
    const lon = 218.32 + 481267.881 * T
        + 6.29 * s(135.0, 477198.87) - 1.27 * s(259.3, -413335.36)
        + 0.66 * s(235.7, 890534.22) + 0.21 * s(269.9, 954397.74)
        - 0.19 * s(357.5, 35999.05) - 0.11 * s(186.5, 966404.03)
        - 1.397 * T; // precessão: do equinócio da data para J2000
    const lat = 5.13 * s(93.3, 483202.02) + 0.28 * s(228.2, 960400.89)
        - 0.28 * s(318.3, 6003.15) - 0.17 * s(217.6, -407332.21);
    const parallax = 0.9508 + 0.0518 * c(135.0, 477198.87) + 0.0095 * c(259.3, -413335.36)
        + 0.0078 * c(235.7, 890534.22) + 0.0028 * c(269.9, 954397.74);
    const r = 6378.14 / Math.sin(parallax * DEG);
    const cb = Math.cos(lat * DEG);
    out.x = r * cb * Math.cos(lon * DEG);
    out.y = r * cb * Math.sin(lon * DEG);
    out.z = r * Math.sin(lat * DEG);
    return out;
}

/**
 * Eixos do equador de um corpo na eclíptica: `pole` é o polo norte e `node`, o
 * nodo ascendente sobre o equador terrestre, origem do meridiano W.
 */
export function equator([ra, dec]) {
    const turn = (x, y, z) => ({
        x, y: Math.cos(OBLIQUITY) * y + Math.sin(OBLIQUITY) * z,
        z: -Math.sin(OBLIQUITY) * y + Math.cos(OBLIQUITY) * z
    });
    const a = ra * DEG, b = dec * DEG;
    const pole = turn(Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b));
    const node = turn(-Math.sin(a), Math.cos(a), 0);
    const side = {
        x: pole.y * node.z - pole.z * node.y,
        y: pole.z * node.x - pole.x * node.z,
        z: pole.x * node.y - pole.y * node.x
    };
    return { pole, node, side };
}

export const spinAngle = (spin, d) => wrapPi((spin[2] + spin[3] * d) * DEG);

/** Posição de uma lua em relação ao planeta, na eclíptica (km). */
export function moonOffset(moon, axes, d, out) {
    if (moon.lunar) return moonPosition(d, out);
    const M = (moon.L + 360 * d / moon.period) * DEG;
    onOrbit(moon.a, moon.e, moon.i * DEG, 0, 0, solveKepler(M, moon.e), out);
    const { x, y, z } = out;
    out.x = x * axes.node.x + y * axes.side.x + z * axes.pole.x;
    out.y = x * axes.node.y + y * axes.side.y + z * axes.pole.y;
    out.z = x * axes.node.z + y * axes.side.z + z * axes.pole.z;
    return out;
}
