/**
 * Relevo em volta da baía, em posição real, numa malha e num material só.
 *
 * MEDIDA DO MAPA (orla-real.js):
 *   cumes       REAL.hills: posição e altitude de 45 morros (Santos, São Vicente, Guarujá);
 *   ilha        contorno da Ilha Urubuqueçaba e o anel de rocha nua
 *               em volta dela (REAL.islands); Pedra da Feiticeira (só a posição);
 *   costa       trecho da Ilha de Santo Amaro (Guarujá) em frente à Ponta da Praia, do outro
 *               lado do canal do porto (REAL.coastlines).
 * ESTIMATIVA DO MODELO (o mapa não traz curvas de nível):
 *   encosta     cada cume vira um cone suave de raio R = 3,3 · h + 60 m,
 *                   y(d) = h · (1 − (d / R)²)²        (vale o cone mais alto em cada ponto,
 *               mais 22 % da soma dos outros, que preenche as selas);
 *   pé do morro atrás do José Menino o relevo some entre 330 e 170 m da avenida;
 *   costa       a oeste de Santos (Itararé, São Vicente), ao sul e a leste do trecho mapeado
 *               de Santo Amaro e o cais do porto além da balsa são prolongamentos retos;
 *   forte       ponto da Fortaleza da Barra Grande no OSM; muralhas, arcada, capela e guaritas
 *               pelas fotos, medidas estimadas;
 *   Porchat     torres e casas da Ilha Porchat nas pegadas e alturas do OSM; as cores vêm das
 *               fotos. Onde o OSM não dá altura, a casa tem 7 m;
 *   Palmas      contorno da Ilha das Palmas no OSM. Fica a 2,5 km do Deck do Pescador e a
 *               ~480 m do costão, como na realidade; o rumo é aproximado, porque aqui a orla
 *               está retificada. Altura de 17 m e telhados do clube de pesca: estimativa.
 *
 * De longe a mata é textura: copas em cúpula espalhadas numa grade perturbada,
 *   h = H · √(1 − d² / r²)      (vale a copa mais alta em cada ponto)
 * e dela saem inclinação (R, G), altura (B, fecha a luz entre copas) e espécie (A).
 * Só a Ilha Urubuqueçaba, a 190 m da ponta do Emissário, ganha copas de folhas de verdade.
 *
 * `aGround`: 0 mata · 1 rocha · 2 cor lisa (planície urbana, areia, fortaleza) · 3 prédio
 * (cor lisa com faixas de janela a cada 3 m, que somem quando ficam menores que o pixel).
 */
import * as THREE from 'three';
import { groundArrays, ROCK_LAYER } from './ground.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, seeded, smoothstep, lerp } from '../../shared/gfx/core.js';
import { LAND_Y, S0, N0, WORLD_WEST, WORLD_EAST, westShore, westBeachY } from './config.js';
import { REAL } from './orla-real.js';
import { crownKit, palmKit, plant, shadowSubset } from './flora.js';

/** Contorno do mapa [s, n, s, n…] em pontos do mundo [x, z]. */
const world = (pts) => {
    const out = [];
    for (let i = 0; i < pts.length; i += 2) out.push([pts[i] - S0, pts[i + 1] - N0]);
    return out;
};

function inside(poly, x, z) {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i];
        const b = poly[j];
        if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
    }
    return hit;
}

/**
 * Distância (m) até a linha quebrada; `closed` liga o último ponto ao primeiro. `cap` é o
 * teto do resultado: quem só usa a distância até certo raio passa o raio e o laço descarta,
 * pela caixa do segmento, tudo que não pode melhorar a resposta (a costa do mapa tem
 * centenas de pontos e esta conta roda por vértice do relevo).
 */
function edgeDistance(line, x, z, closed = true, cap = 1e9) {
    let best = cap;
    for (let i = closed ? 0 : 1, j = closed ? line.length - 1 : 0; i < line.length; j = i++) {
        const ax = line[j][0];
        const az = line[j][1];
        const bx = line[i][0];
        const bz = line[i][1];
        if ((ax < bx ? ax : bx) - x > best || x - (ax > bx ? ax : bx) > best || (az < bz ? az : bz) - z > best || z - (az > bz ? az : bz) > best) continue;
        const dx = bx - ax;
        const dz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        if (d < best) best = d;
    }
    return best;
}

const PEAKS = REAL.hills.map(([s, n, h, name]) => ({ x: s - S0, z: n - N0, h, r: 3.3 * h + 60, name }));
// só os cumes a menos de ~5 km de alguma ponta da orla: além disso a câmera não alcança
const SANTOS = PEAKS.filter((p) => p.z < -200 && p.x > -5700 && p.x < -1300);
const OESTE = PEAKS.filter((p) => p.x < -4800 && p.z > -200 && Math.hypot(p.x + S0, p.z - 250) < 4700);
const GUARUJA = PEAKS.filter((p) => p.x > 2000 && p.z > 500 && Math.hypot(p.x - S0, p.z - 100) < 5200);
// morrote logo atrás da fortaleza: aparece nas fotos, o mapa não traz o cume (altura estimada)
GUARUJA.push({ x: 2790, z: 640, h: 62, r: 260 });

function cones(list, x, z, power = 2) {
    let top = 0;
    let sum = 0;
    for (const p of list) {
        const u = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r);
        if (u >= 1) continue;
        const g = p.h * (1 - u) ** power;
        sum += g;
        if (g > top) top = g;
    }
    return top + 0.22 * (sum - top);
}

const ISLET = REAL.islands.find((i) => i.class === 'islet');
const URUBU = world(ISLET.ring);
/**
 * Topo do terreno (m). O mapa traz 12,3 m, mas as fotos da areia mostram a mata com altura de
 * 0,43 a 0,49 da largura da ilha (~160 m), ou seja, ~70 m com as copas de ~10 m.
 */
const URUBU_TOP = 57;
const URUBU_ROCK = world(REAL.islands.find((i) => i.class === 'bare_rock' && i.ring[0] < 600).ring);
const FEITICEIRA = world(REAL.islands.find((i) => i.class === 'rock').ring);

/**
 * Ilha de Santo Amaro: a costa do mapa (do terminal de Vicente de Carvalho à ponta em frente
 * ao Deck do Pescador) e, daí em diante, o prolongamento estimado pelos cumes do Guarujá.
 */
const AMARO_COAST = world(REAL.coastlines.find(([name]) => name === 'Ilha de Santo Amaro')[1]);
const AMARO_SHORE = [[12000, -600], [7500, -600], [5600, 150], [4600, 380], ...AMARO_COAST,
    [2330, 1500], [2200, 1900], [2080, 2300], [1960, 2800], [1800, 3400], [1740, 3900], [1900, 4400], [2400, 5200], [2700, 6400]];
const AMARO = [...AMARO_SHORE, [12000, 6400]];

/** Ilha das Palmas: contorno do OSM em volta do centro. */
const PALMAS_AT = [1560, 2380];
const PALMAS = [[-24, -73], [-52, -67], [-64, -51], [-76, -35], [-83, -11], [-74, 9], [-56, 35], [-35, 56], [-4, 69], [9, 71],
    [18, 87], [40, 92], [52, 73], [33, 44], [32, 23], [47, 21], [64, 32], [71, 22], [68, -31], [37, -86], [16, -101], [-1, -85]]
    .map(([x, z]) => [x + PALMAS_AT[0], z + PALMAS_AT[1]]);

/** Prédios da Ilha Porchat: [x, z, largura, fundo, giro, altura, cor], do OSM (cor: fotos). */
const PORCHAT = [
    [-5261, 1055, 34, 13.8, 0.79, 66, 0xe9e6de], [-5221, 1081, 30.1, 12.8, 0.81, 63, 0xe2ded4], [-5072, 1340, 51.4, 19, 0.64, 63, 0xd8d3c8],
    [-5269, 1240, 59, 25.5, 1.34, 54, 0xe6e3da], [-5320, 728, 49.4, 37.2, 1.48, 48, 0xdedad0], [-5069, 1353, 58.8, 36.7, 0.62, 48, 0xcfcabf],
    [-5014, 1299, 27.4, 10.2, 1.5, 42, 0xf0ede6], [-5312, 1043, 63.4, 26.8, 0.37, 9, 0xe9e4da], [-5039, 1233, 55.6, 32, 0.98, 7, 0xefebe2],
    [-5068, 1150, 45.3, 21.9, 0.62, 7, 0xe5dccb], [-5405, 1307, 58.1, 44.2, 1.4, 7, 0xd9cdb9], [-5298, 1098, 35.1, 14.9, 1.77, 7, 0xe8e2d6],
    [-5211, 1352, 22.8, 22.3, 2.47, 7, 0xe2d6c2], [-5329, 1147, 30.7, 15.8, 0.41, 7, 0xe6e0d4], [-5365, 1188, 29.4, 14.7, 0.28, 7, 0xd8cdbb],
    [-5163, 1373, 24.6, 15.5, 1.3, 7, 0xece7dc], [-4995, 1384, 36, 10.1, 2.91, 7, 0xe9e3d7], [-4984, 1488, 24.6, 14.1, -0.45, 7, 0xddd2bf]
];

/** Cais do porto além da balsa: a margem de Santos vira para o norte (estimativa). */
const eastShore = (x) => -24 - 0.25 * (x - WORLD_EAST);

const SAND = new THREE.Color(0xc9b48c);
const TOWN = new THREE.Color(0x77787a);
const QUAY = new THREE.Color(0x6f7174);

const RELIEF = {
    urubu(x, z) {
        const d = edgeDistance(URUBU, x, z);
        if (!inside(URUBU, x, z)) return -0.5 - d * 0.22;
        // saia de rocha de ~8 m e daí a encosta íngreme até o topo arredondado
        const k = Math.min(1, Math.max(0, d - 8) / 74);
        return URUBU_TOP * (1 - (1 - k) ** 2) ** 0.72 * (0.86 + fbm2(x * 0.03, z * 0.03, 3, 0, 9) * 0.28) + 0.5 + Math.min(d, 8) * 0.22;
    },
    // Morros de Santos e São Vicente, atrás da cidade e do José Menino
    santos(x, z) {
        const y = cones(SANTOS, x, z) * (0.84 + fbm2(x * 0.004, z * 0.004, 4, 0, 3) * 0.34);
        return y * smoothstep(-170, -330, z) + LAND_Y - 1.4;
    },
    // Ilha Porchat, Barbosas, Japuí e Xixová fechando a baía a oeste + planície do Itararé
    oeste(x, z) {
        const hills = cones(OESTE, x, z) * (0.8 + fbm2(x * 0.005, z * 0.005, 4, 0, 41) * 0.4) - 1.5;
        // a rampa segue mar adentro: a linha d'água sai do corte com um plano, sem degrau de malha
        const land = x < WORLD_WEST + 3 && x > -6300;
        return Math.max(hills, land ? Math.min(LAND_Y - 0.3, westBeachY(x, z)) : -3);
    },
    guaruja(x, z) {
        if (!inside(AMARO, x, z)) return -3;
        // 460 m = onde o degrau das encostas satura: além disso a distância exata não muda nada
        const d = edgeDistance(AMARO_SHORE, x, z, false, 460);
        // ao sul de Santa Cruz dos Navegantes o morro desce ao mar em rampa longa, sem paredão
        const foot = lerp(170, 460, smoothstep(1200, 2200, z));
        const crest = 0.72 + fbm2(x * 0.0042, z * 0.0042, 5, 0, 23) * 0.56;
        const hills = cones(GUARUJA, x, z, 1.5) * crest * smoothstep(12, foot, d);
        return Math.max(3.6 * smoothstep(0, 22, d), hills + 2.4) - 0.4;
    },
    palmas(x, z) {
        const d = edgeDistance(PALMAS, x, z);
        if (!inside(PALMAS, x, z)) return -0.5 - d * 0.25;
        return 0.6 + 16.5 * smoothstep(0, 46, d) * (0.7 + fbm2(x * 0.03, z * 0.03, 3, 0, 77) * 0.6);
    },
    porto(x, z) {
        return x > WORLD_EAST - 2 && z < eastShore(x) ? LAND_Y - 0.1 : -3;
    }
};

/** Cor lisa das planícies (`aGround` 2): areia junto à água, chão urbano no resto. */
const FLAT = {
    oeste: (x, z, y) => (y > LAND_Y + 0.4 ? null : westShore(x) - z < 215 ? SAND : TOWN),
    porto: () => QUAY
};

/** Acumula relevo, matacões e construções num buffer só. */
class HillBuilder {
    constructor() {
        this.pos = [];
        this.nor = [];
        this.uv = [];
        this.col = [];
        this.kind = [];
        this.idx = [];
    }

    vert(x, y, z, nx, ny, nz, u, v, r, g, b, kind) {
        this.pos.push(x, y, z);
        this.nor.push(nx, ny, nz);
        this.uv.push(u, v);
        this.col.push(r, g, b);
        this.kind.push(kind);
        return this.kind.length - 1;
    }

    /**
     * Grade de alturas; `rocky` é a cota até onde o costão aparece. `away` aponta para longe
     * da orla: somar a altura nesse sentido abre o UV nas encostas que se veem da praia, em
     * vez de esticar as copas morro abaixo. `flat(x, z, y)` devolve a cor lisa do ponto, ou
     * nada onde vale a mata. A borda da grade desce até −2 m para fechar a malha; `open`
     * deixa a borda na cota do relevo (grade que encosta em outra ou no chão da orla).
     */
    relief(fn, { x0, x1, z0, z1, nx, nz, crown, away, skipBelow, rocky = 3.2, flat = null, open = false }) {
        const w = nx + 1;
        const dx = (x1 - x0) / nx;
        const dz = (z1 - z0) / nz;
        const h = new Float32Array(w * (nz + 1));
        for (let j = 0; j <= nz; j++) {
            for (let i = 0; i <= nx; i++) {
                const border = Math.min(i / nx, 1 - i / nx, j / nz, 1 - j / nz);
                h[j * w + i] = open ? fn(x0 + i * dx, z0 + j * dz) : (fn(x0 + i * dx, z0 + j * dz) + 2) * smoothstep(0, 0.065, border) - 2;
            }
        }
        const id = new Int32Array(h.length).fill(-1);
        const at = (i, j) => {
            const k = j * w + i;
            if (id[k] >= 0) return id[k];
            const x = x0 + i * dx;
            const z = z0 + j * dz;
            const y = h[k];
            const sx = (h[j * w + Math.min(nx, i + 1)] - h[j * w + Math.max(0, i - 1)]) / (dx * (i && i < nx ? 2 : 1));
            const sz = (h[Math.min(nz, j + 1) * w + i] - h[Math.max(0, j - 1) * w + i]) / (dz * (j && j < nz ? 2 : 1));
            const n = 1 / Math.hypot(sx, 1, sz);
            const tone = 0.74 + fbm2(x * 0.018, z * 0.018, 2, 0, 5) * 0.56;
            const rock = rocky ? smoothstep(rocky, rocky * 0.35, y + (fbm2(x * 0.2, z * 0.2, 2, 0, 61) - 0.5) * rocky) : 0;
            const plain = flat?.(x, z, y);
            id[k] = plain
                ? this.vert(x, y, z, -sx * n, n, -sz * n, x / crown, z / crown, plain.r * tone, plain.g * tone, plain.b * tone, 2)
                : this.vert(x, y, z, -sx * n, n, -sz * n, (x + y * away[0]) / crown, (z + y * away[1]) / crown, tone, tone, tone, rock);
            return id[k];
        };
        for (let j = 0; j < nz; j++) {
            for (let i = 0; i < nx; i++) {
                const k = j * w + i;
                if (Math.max(h[k], h[k + 1], h[k + w], h[k + w + 1]) <= skipBelow) continue;
                const a = at(i, j);
                const b = at(i, j + 1);
                const c = at(i + 1, j + 1);
                const d = at(i + 1, j);
                this.idx.push(a, b, d, b, c, d);
            }
        }
    }

    add(geometry, matrix, color, kind) {
        const g = geometry.clone().applyMatrix4(matrix);
        const p = g.attributes.position;
        const n = g.attributes.normal;
        const base = this.kind.length;
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i);
            const y = p.getY(i);
            const z = p.getZ(i);
            this.vert(x, y, z, n.getX(i), n.getY(i), n.getZ(i), (x + y * 0.7) / 14, (z + y) / 14, color.r, color.g, color.b, kind);
        }
        for (const i of g.index.array) this.idx.push(base + i);
    }

    build() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
        g.setAttribute('aGround', new THREE.Float32BufferAttribute(this.kind, 1));
        g.setIndex(this.idx);
        return g;
    }
}

function canopyTexture(size = 256, cells = 12) {
    const rnd = seeded(731);
    const crowns = Array.from({ length: cells * cells }, () => ({
        x: 0.5 + (rnd() - 0.5) * 0.8, y: 0.5 + (rnd() - 0.5) * 0.8, r: 0.56 + rnd() * 0.42, h: 0.55 + rnd() * 0.45, tone: rnd()
    }));
    const height = new Float32Array(size * size);
    const tone = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const u = (x / size) * cells;
            const v = (y / size) * cells;
            const cu = Math.floor(u);
            const cv = Math.floor(v);
            let best = 0;
            let sp = 0.3;
            for (let j = -1; j <= 1; j++) {
                for (let i = -1; i <= 1; i++) {
                    const c = crowns[((cv + j + cells) % cells) * cells + ((cu + i + cells) % cells)];
                    const ex = u - (cu + i + c.x);
                    const ey = v - (cv + j + c.y);
                    const k = 1 - (ex * ex + ey * ey) / (c.r * c.r);
                    if (k <= 0) continue;
                    const h = c.h * Math.sqrt(k);
                    if (h > best) {
                        best = h;
                        sp = c.tone;
                    }
                }
            }
            height[y * size + x] = best + (rnd() - 0.5) * 0.09;
            tone[y * size + x] = sp;
        }
    }
    const data = new Uint8Array(size * size * 4);
    const mask = size - 1;
    const steep = (size / cells) * 0.26;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const i = y * size + x;
            const gx = (height[y * size + ((x - 1) & mask)] - height[y * size + ((x + 1) & mask)]) * steep;
            const gy = (height[((y - 1) & mask) * size + x] - height[((y + 1) & mask) * size + x]) * steep;
            const n = 1 / Math.hypot(gx, gy, 1);
            data[i * 4] = 127.5 + gx * n * 127;
            data[i * 4 + 1] = 127.5 + gy * n * 127;
            data[i * 4 + 2] = Math.min(255, Math.max(0, height[i] * 255));
            data[i * 4 + 3] = tone[i] * 255;
        }
    }
    const tex = new THREE.DataTexture(data, size, size);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
}

/**
 * Cor do horizonte, para a perspectiva aérea do relevo: a 2 km o morro já perdeu um terço do
 * contraste (1 − e^(−d · 0,00021)); acima de 240 m de altitude ela afina com 240 / altura, como
 * a névoa do modo Mapa. Atualizada a cada quadro por `createHills().update`.
 */
const hillHaze = { value: new THREE.Color(0.62, 0.72, 0.84) };

let material = null;
export function hillMaterial() {
    if (material) return material;
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.name = 'orlaMorros';
    const canopy = { value: canopyTexture() };
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uCanopy = canopy;
        sh.uniforms.uHillHaze = hillHaze;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute float aGround;
                varying vec2 vHillUv;
                varying vec3 vHillN;
                varying float vGround;
                varying float vHillY;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vHillUv = uv;
                vHillN = normal;
                vGround = aGround;
                vHillY = position.y;
                #ifdef USE_INSTANCING
                    vHillN = mat3(instanceMatrix) * normal;
                    vHillY = (instanceMatrix * vec4(position, 1.0)).y;
                #endif`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform sampler2D uCanopy;
                uniform vec3 uHillHaze;
                varying vec2 vHillUv;
                varying vec3 vHillN;
                varying float vGround;
                varying float vHillY;
                vec2 hillSlope;`)
            .replace('#include <color_fragment>', `
                hillSlope = vec2(0.0);
                if (vGround > 1.5) {
                    diffuseColor.rgb = vColor.rgb;
                    if (vGround > 2.5 && abs(vHillN.y) < 0.5) {
                        // faixa de janelas de 1,35 m a cada 3 m de altura
                        float floors = vHillY / 3.0;
                        float band = smoothstep(0.32, 0.38, fract(floors)) - smoothstep(0.78, 0.84, fract(floors));
                        diffuseColor.rgb *= mix(1.0 - 0.34 * band, 0.8, smoothstep(0.25, 0.6, fwidth(floors)));
                    }
                } else {
                    vec4 crown = texture2D(uCanopy, vHillUv);
                    vec4 patchy = texture2D(uCanopy, vHillUv * 0.137 + 0.31);
                    vec4 grain = texture2D(uCanopy, vHillUv.yx * 2.7);
                    float rock = smoothstep(0.35, 0.65, clamp(vGround, 0.0, 1.0) + (grain.b - 0.5) * 0.25);
                    vec3 leaf = mix(vec3(0.03, 0.082, 0.016), vec3(0.088, 0.152, 0.032), crown.a);
                    leaf = mix(leaf, vec3(0.15, 0.16, 0.06), step(0.93, crown.a) * 0.6);
                    leaf *= mix(0.3, 1.24, crown.b) * mix(0.78, 1.2, patchy.b) * vColor.rgb;
                    vec3 stone = mix(vec3(0.115, 0.105, 0.094), vec3(0.285, 0.265, 0.235), grain.b * 0.6 + crown.b * 0.4) * vColor.rgb;
                    // lodo e cracas na faixa que a maré molha
                    stone *= mix(vec3(0.34, 0.36, 0.33), vec3(1.0), smoothstep(0.35, 1.5, vHillY));
                    diffuseColor.rgb = mix(leaf, stone, rock);
                    hillSlope = mix((crown.rg * 2.0 - 1.0) * 1.15, (grain.rg * 2.0 - 1.0) * 0.8 + (crown.rg * 2.0 - 1.0) * 0.4, rock);
                }`)
            .replace('#include <normal_fragment_maps>', `
                normal = normalize((viewMatrix * vec4(normalize(vHillN) + vec3(hillSlope.x, 0.0, hillSlope.y), 0.0)).xyz);`)
            // perspectiva aérea: o cume alto fica acima da névoa de altura do pós-processo
            .replace('#include <tonemapping_fragment>', `
                gl_FragColor.rgb = mix(gl_FragColor.rgb, uHillHaze, 1.0 - exp(-length(vViewPosition) * 0.00021 * min(1.0, 240.0 / max(240.0, cameraPosition.y))));
                #include <tonemapping_fragment>`);
    };
    m.customProgramCacheKey = () => 'orlaMorros';
    material = m;
    return m;
}

/**
 * Bloco de gnaisse: esfera lascada por planos. Cada direção v para no plano mais próximo,
 *   r(v) = −ln(Σ e^(−k·dᵢ/(nᵢ·v))) / k     (mínimo suave: k alto = quina viva)
 * e o ruído de três oitavas gasta as faces. `detail` dá 20·(d + 1)² triângulos.
 */
function chippedRock(seed, detail) {
    const rnd = seeded(seed);
    const planes = Array.from({ length: 11 }, (_, i) => {
        // direções bem espalhadas (espiral de Fibonacci) com desvio, para nenhuma forma repetir
        const y = 1 - (2 * (i + 0.5)) / 11;
        const a = i * 2.39996 + rnd() * 0.9;
        const r = Math.sqrt(1 - y * y);
        return [new THREE.Vector3(Math.cos(a) * r, y + (rnd() - 0.5) * 0.4, Math.sin(a) * r).normalize(), 0.66 + rnd() * 0.3];
    });
    const waves = Array.from({ length: 9 }, (_, i) => {
        const f = [2.3, 2.9, 3.4, 6.1, 7.3, 8.2, 14, 17, 19][i];
        return [new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(f), rnd() * 6.28, 0.075 / f];
    });
    const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal'), 1e-3);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    const k = 26;
    for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        let sum = Math.exp(-k * 1.25);
        for (const [n, d] of planes) {
            const c = n.dot(v);
            if (c > 0.12) sum += Math.exp((-k * d) / c);
        }
        let r = -Math.log(sum) / k;
        for (const [w, phase, amp] of waves) r += Math.sin(w.dot(v) + phase) * amp;
        p.setXYZ(i, v.x * r * 1.22, v.y * r * 0.82, v.z * r);
    }
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
}

/**
 * Pedras instanciáveis do enrocamento: quatro formas, cada uma com a malha de perto em
 * `userData.near` (ver visibility.js). A textura é a rocha fotografada do chão, projetada nos
 * três eixos do mundo; abaixo da maré alta (0,9 m) a pedra escurece, brilha e cria limo.
 */
let rock = null;
export function rockKit(low = false) {
    if (rock) return rock;
    const geometries = [257, 611, 1033, 1487].map((seed) => {
        const g = chippedRock(seed, low ? 2 : 4);
        if (!low) {
            g.userData.near = chippedRock(seed, 9);
            g.userData.nearReach = 0.6;
        }
        return g;
    });
    const tex = groundArrays();
    const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    material.name = 'orlaRocha';
    material.onBeforeCompile = (sh) => {
        sh.uniforms.uColor = { value: tex.color };
        sh.uniforms.uRelief = { value: tex.relief };
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vRockP;\nvarying vec3 vRockN;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vRockP = position;
                vRockN = normal;
                #ifdef USE_INSTANCING
                    vRockP = (instanceMatrix * vec4(position, 1.0)).xyz;
                    vRockN = mat3(instanceMatrix) * normal;
                #endif`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform highp sampler2DArray uColor;
                uniform highp sampler2DArray uRelief;
                varying vec3 vRockP;
                varying vec3 vRockN;
                vec3 rockN;
                float rockRough, rockCavity, rockWet;`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    vec3 n = normalize(vRockN);
                    vec3 w = pow(abs(n), vec3(5.0));
                    w /= w.x + w.y + w.z;
                    vec3 q = vRockP / 1.7;
                    float L = ${ROCK_LAYER}.0;
                    vec3 c = texture(uColor, vec3(q.zy, L)).rgb * w.x + texture(uColor, vec3(q.xz, L)).rgb * w.y + texture(uColor, vec3(q.xy, L)).rgb * w.z;
                    vec4 rx = texture(uRelief, vec3(q.zy, L)), ry = texture(uRelief, vec3(q.xz, L)), rz = texture(uRelief, vec3(q.xy, L));
                    vec4 far = texture(uColor, vec3(q.xz * 0.21 + 0.4, L));
                    rockN = normalize(n + (vec3(0.0, rx.y, rx.x) * 2.0 - vec3(0.0, 1.0, 1.0)) * w.x * 0.9
                        + (vec3(ry.x, 0.0, ry.y) * 2.0 - vec3(1.0, 0.0, 1.0)) * w.y * 0.9 + (vec3(rz.x, rz.y, 0.0) * 2.0 - vec3(1.0, 1.0, 0.0)) * w.z * 0.9);
                    rockCavity = rx.a * w.x + ry.a * w.y + rz.a * w.z;
                    rockWet = 1.0 - smoothstep(0.55, 1.15, vRockP.y + (c.r - 0.23) * 1.6);
                    float slime = (1.0 - smoothstep(0.1, 0.7, vRockP.y + (far.g - 0.18) * 2.0)) * 0.7;
                    c *= 0.72 + far.r * 1.25;
                    c = mix(c, c * vec3(0.42, 0.42, 0.4), rockWet);
                    c = mix(c, c * vec3(0.62, 0.78, 0.4), slime);
                    diffuseColor.rgb *= c;
                    rockRough = mix(0.62 + (rx.b * w.x + ry.b * w.y + rz.b * w.z) * 0.45, 0.24, rockWet);
                }`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = min(rockRough, 1.0);')
            .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(rockN, 0.0)).xyz);')
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                reflectedLight.indirectDiffuse *= rockCavity;
                reflectedLight.indirectSpecular *= rockCavity;`);
    };
    material.customProgramCacheKey = () => 'orlaRocha';
    return rock = { geometries, material };
}

function boulders(b) {
    const rnd = seeded(884);
    const forms = [257, 611, 1033, 1487].map((seed) => chippedRock(seed, 3));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const c = new THREE.Color();
    const put = (x, y, z, s) => {
        e.set((rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.5);
        m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(s, s * (0.65 + rnd() * 0.5), s));
        b.add(forms[Math.floor(rnd() * 4)], m, c.setScalar(0.86 + rnd() * 0.34), 1);
    };
    // matacões no anel de rocha nua do mapa, em volta de Urubuqueçaba: um a cada ~5 m
    for (let i = 0; i < URUBU_ROCK.length; i++) {
        const [ax, az] = URUBU_ROCK[i];
        const [bx, bz] = URUBU_ROCK[(i + 1) % URUBU_ROCK.length];
        const steps = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 5));
        for (let k = 0; k < steps; k++) {
            const x = lerp(ax, bx, k / steps) + (rnd() - 0.5) * 5;
            const z = lerp(az, bz, k / steps) + (rnd() - 0.5) * 5;
            put(x, Math.max(-0.3, Math.min(2.6, RELIEF.urubu(x, z))) + 0.2, z, 1.3 + rnd() * rnd() * 3.2);
        }
    }
    // Pedra da Feiticeira: o mapa dá o contorno (~13 m); a altura de 4 m é estimativa
    const fx = FEITICEIRA.reduce((s, p) => s + p[0], 0) / FEITICEIRA.length;
    const fz = FEITICEIRA.reduce((s, p) => s + p[1], 0) / FEITICEIRA.length;
    put(fx, 0.6, fz, 5.2);
    for (let k = 0; k < 7; k++) put(fx + (rnd() - 0.5) * 12, 0.1, fz + (rnd() - 0.5) * 11, 1.6 + rnd() * 2.2);
}

/** Caixa apoiada no chão, com o giro do OSM (0 = largura no eixo x). */
function slab(b, x, z, w, d, ry, y0, h, color, kind = 3) {
    const m = new THREE.Matrix4().makeRotationY(-ry).setPosition(x, y0 + h / 2, z);
    b.add(new THREE.BoxGeometry(w, h, d), m, new THREE.Color(color), kind);
}

/** Telhado de quatro águas sobre a casa de `slab`. */
function tiles(b, x, z, w, d, ry, y0, h, color = 0x9c4f36) {
    const m = new THREE.Matrix4().makeRotationY(-ry).setPosition(x, y0 + h / 2, z);
    m.multiply(new THREE.Matrix4().makeScale(w * 0.74, 1, d * 0.74));
    b.add(new THREE.CylinderGeometry(0.32, 1, h, 4, 1).rotateY(Math.PI / 4), m, new THREE.Color(color), 2);
}

/**
 * Fortaleza de Santo Amaro da Barra Grande, pelas fotos: duas muralhas caiadas em degrau à
 * beira da água, a Casa de Pólvora/quartel com cinco arcos e telhado de barro, o frontão da
 * capela à esquerda e guaritas de cúpula nas quinas. +z local olha para a praia de Santos.
 */
function fortress(b) {
    const site = new THREE.Matrix4().makeRotationY(-2.0).setPosition(2640, 0, 505);
    const white = new THREE.Color(0xf0ede4);
    const dark = new THREE.Color(0x3a4046);
    const roof = new THREE.Color(0x9a4a32);
    const put = (g, x, y, z, color, kind = 2) => b.add(g, new THREE.Matrix4().makeTranslation(x, y, z).premultiply(site), color, kind);
    const box = (w, h, d, x, y, z, color = white) => put(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, color);
    box(62, 8, 30, 2, 0, 6);
    box(63, 0.7, 31, 2, 7.6, 6);
    box(50, 9.5, 24, 0, 6.5, -6);
    box(51, 0.7, 25, 0, 15.6, -6);
    box(33, 6.4, 11, 6, 16, -8);
    put(new THREE.CylinderGeometry(0.3, 1, 3.6, 4, 1).rotateY(Math.PI / 4).scale(25.5, 1, 9), 6, 24.2, -8, roof);
    for (let i = 0; i < 5; i++) {
        box(2.5, 3.2, 0.3, -1.6 + i * 3.8, 16.2, -2.45, dark);
        put(new THREE.CylinderGeometry(1.25, 1.25, 0.3, 12).rotateX(Math.PI / 2), -1.6 + i * 3.8, 19.4, -2.45, dark);
    }
    for (const x of [-8.6, -5.4, 17.4, 20.6]) box(1.2, 2.2, 0.3, x, 17.2, -2.45, dark);
    box(12, 3.2, 1.2, -18, 16, -1);
    box(6, 1.8, 1.2, -18, 19.2, -1);
    box(0.3, 1.8, 0.3, -18, 21, -1);
    for (const [x, y, z] of [[-28, 8, 20], [32, 8, 20], [-24, 16, 5.4], [14, 16, 5.4]]) {
        put(new THREE.CylinderGeometry(1.1, 1.1, 2.6, 8), x, y + 1.3, z, white);
        put(new THREE.SphereGeometry(1.2, 8, 5), x, y + 2.7, z, white);
    }
    // muro que sobe a encosta até a guarita de cima
    for (let i = 0; i < 9; i++) box(9.4, 3.4, 1.2, 37 + i * 9, 5 + Math.sin(i * 0.5) * 3 + i * 0.6, -4 - i * 2.2);
}

/** Construções do entorno: Ilha Porchat, prédios do Itararé, vila de Santa Cruz e Palmas. */
function settlements(b) {
    const rnd = seeded(4021);
    for (const [x, z, w, d, ry, h, color] of PORCHAT) {
        const y = Math.max(1.5, RELIEF.oeste(x, z)) - 2;
        slab(b, x, z, w, d, ry, y, h + 2, color);
        if (h > 40) slab(b, x, z, w * 0.34, d * 0.7, ry, y + h + 2, 5, color, 2);
        else if (h < 8) tiles(b, x, z, w, d, ry, y + h + 2, 2);
    }
    // antena listrada ao lado da torre mais alta
    const ay = RELIEF.oeste(-5285, 1070);
    for (let i = 0; i < 8; i++) slab(b, -5285, 1070, 1.4 - i * 0.12, 1.4 - i * 0.12, 0, ay + i * 11, 11, i % 2 ? 0xf2f0ea : 0xc33a2c, 2);

    // Itararé: a muralha de prédios claros atrás da praia (posição e altura: estimativa)
    const tones = [0xe8e3d8, 0xdcd5c6, 0xefece4, 0xd3c8b4, 0xc9cdd0, 0xe3d6c0, 0xbfb3a2];
    for (let x = -4080; x > -4990; x -= 21 + rnd() * 20) {
        for (let row = 0; row < 2; row++) {
            const z = westShore(x) - 268 - row * 62 - rnd() * 16;
            slab(b, x, z, 15 + rnd() * 12, 15 + rnd() * 9, -0.68, 1, 24 + rnd() * rnd() * 46 + row * 6, tones[Math.floor(rnd() * tones.length)]);
        }
    }
    // Santa Cruz dos Navegantes: casas baixas de telha à beira do canal, ao lado do forte
    for (let i = 0; i < 90; i++) {
        const x = 2480 + rnd() * 330;
        const z = 700 + rnd() * 420;
        if (!inside(AMARO, x, z)) continue;
        const y = RELIEF.guaruja(x, z);
        if (y > 14 || y < 1.4) continue;
        const w = 7 + rnd() * 6;
        const h = 3.4 + (rnd() < 0.35 ? 3 : 0);
        const ry = rnd() * 0.5;
        slab(b, x, z, w, w * 0.8, ry, y - 1, h + 1, [0xe6ddcb, 0xd9b98f, 0xa9c3cc, 0xe9e6de, 0xd49a82][Math.floor(rnd() * 5)], 2);
        tiles(b, x, z, w, w * 0.8, ry, y + h, 1.5);
    }
    // clube de pesca na Ilha das Palmas: sede, anexos e o píer do OSM
    const [px, pz] = PALMAS_AT;
    for (const [dx, dz, w, d, h] of [[-26, -34, 24, 11, 6.5], [6, -46, 13, 9, 4], [-46, -8, 12, 8, 4], [28, -10, 10, 8, 4]]) {
        const y = RELIEF.palmas(px + dx, pz + dz);
        slab(b, px + dx, pz + dz, w, d, 0.3, y - 3, h + 3, 0xf0ede4, 2);
        tiles(b, px + dx, pz + dz, w + 1, d + 1, 0.3, y + h, 2.4);
    }
    slab(b, px - 28, pz - 84, 3, 26, 0.2, 0.9, 0.5, 0xb9b4a8, 2);
}

export function createHills(quality) {
    const root = new THREE.Group();
    root.name = 'hills';
    const k = quality.id === 'low' ? 0.6 : quality.id === 'medium' ? 0.8 : 1;
    const n = (v) => Math.max(8, Math.round(v * k));
    const b = new HillBuilder();
    // a ilha e as rochas vêm primeiro no índice: são as únicas que projetam sombra
    b.relief(RELIEF.urubu, { x0: -3548, x1: -3274, z0: 492, z1: 726, nx: n(48), nz: n(42), crown: 17, away: [0, 0.7], skipBelow: -0.6, rocky: 2.6 });
    boulders(b);
    const cast = b.idx.length;
    // células de 256 m que têm ilha ou rocha: fora delas o relevo não entra no passe de sombra
    const CELL = 256;
    const cellKey = (x, z) => (Math.floor(x / CELL) + 512) * 4096 + Math.floor(z / CELL) + 512;
    const castCells = new Set();
    for (let i = 0; i < b.pos.length; i += 3) castCells.add(cellKey(b.pos[i], b.pos[i + 2]));
    b.relief(RELIEF.santos, { x0: -5750, x1: -1250, z0: -3980, z1: -140, nx: n(100), nz: n(86), crown: 92, away: [0, -0.85], skipBelow: LAND_Y + 0.8, rocky: 0 });
    b.relief(RELIEF.oeste, { x0: -8400, x1: WORLD_WEST + 2, z0: -3900, z1: 3500, nx: n(88), nz: n(124), crown: 80, away: [0.8, -0.3], skipBelow: -0.6, flat: FLAT.oeste, open: true });
    // Santo Amaro: grade fina em frente à Ponta da Praia; ao sul e a leste, grades grossas
    // 4 m mais baixas que entram por baixo da fina (sem fresta nem disputa de profundidade)
    const coarse = (x, z) => RELIEF.guaruja(x, z) - 4;
    b.relief(RELIEF.guaruja, { x0: 1700, x1: 4500, z0: 300, z1: 3500, nx: n(107), nz: n(118), crown: 62, away: [0, 0.8], skipBelow: -0.5, rocky: 2.2, open: true });
    b.relief(coarse, { x0: 1700, x1: 4500, z0: 3100, z1: 5800, nx: n(31), nz: n(30), crown: 90, away: [0, 0.8], skipBelow: -0.5, rocky: 0 });
    b.relief(coarse, { x0: 3900, x1: 9400, z0: -900, z1: 3800, nx: n(62), nz: n(50), crown: 90, away: [-0.4, 0.7], skipBelow: -0.5, rocky: 0 });
    b.relief(RELIEF.porto, { x0: WORLD_EAST - 1, x1: 7200, z0: -3900, z1: 0, nx: n(34), nz: n(40), crown: 80, away: [0, 0], skipBelow: -0.5, flat: FLAT.porto, open: true });
    b.relief(RELIEF.palmas, { x0: PALMAS_AT[0] - 100, x1: PALMAS_AT[0] + 90, z0: PALMAS_AT[1] - 120, z1: PALMAS_AT[1] + 110, nx: n(26), nz: n(30), crown: 15, away: [0, -0.7], skipBelow: -0.4, rocky: 4.2 });
    fortress(b);
    settlements(b);

    const land = new THREE.Mesh(b.build(), hillMaterial());
    land.name = 'relevo';
    land.castShadow = true;
    land.receiveShadow = true;
    land.geometry.userData.shadowIndices = cast;
    root.add(shadowSubset(land));

    // ---------- copas de folhas na Ilha Urubuqueçaba (Mata Atlântica, inventário) ----------
    const rnd = seeded(120);
    const crowns = [];
    const palms = [];
    for (let i = 0; i < 2600 * k; i++) {
        const x = -3545 + rnd() * 268;
        const z = 495 + rnd() * 228;
        const y = RELIEF.urubu(x, z);
        if (y < 4) continue;
        // copas por área de encosta, não por área em planta: 1 / cos da inclinação
        const steep = Math.hypot(RELIEF.urubu(x + 2, z) - y, RELIEF.urubu(x, z + 2) - y, 2) / 2;
        if (rnd() * 2.6 > steep) continue;
        const s = 5 * (0.6 + rnd() * 0.7);
        crowns.push({ x, z, y: y - s * 0.1, scale: s, scaleY: lerp(0.75, 1.15, rnd()), rot: rnd() * 6.28, real: true });
        // jerivás furando o dossel, como nas fotos
        if (rnd() < 0.11) palms.push({ x, z, y: y - 1.5, scale: 0.62 + rnd() * 0.22, rot: rnd() * 6.28, real: true });
    }
    const jerivas = plant(palmKit({ kind: 'coco', fronds: 13, seed: 5 }), palms, { cast: false });
    jerivas.name = 'jerivas';
    root.add(jerivas);
    const mata = plant(crownKit(), crowns, { cast: true, vary: 0.42, tint: 0.9 });
    mata.name = 'mataUrubuquecaba';
    root.add(mata);
    return {
        root,
        update(t, dt, { sky, focus, shadow = 90 }) {
            hillHaze.value.copy(sky.horizonColor);
            // sombra da ilha e das rochas só quando o quadrado da sombra (meio-lado `shadow`) chega nelas
            const r = shadow + 40;
            let near = false;
            for (let x = focus.x - r; x <= focus.x + r + CELL && !near; x += CELL) {
                for (let z = focus.z - r; z <= focus.z + r + CELL && !near; z += CELL) near = castCells.has(cellKey(Math.min(x, focus.x + r), Math.min(z, focus.z + r)));
            }
            land.castShadow = mata.castShadow = near;
        }
    };
}
