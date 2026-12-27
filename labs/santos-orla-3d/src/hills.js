/**
 * Relevo em volta da baía, em posição real, numa malha e num material só.
 *
 * MEDIDA DO MAPA (orla-real.js):
 *   cumes       REAL.hills: posição e altitude de 45 morros (Santos, São Vicente, Guarujá);
 *   ilha        contorno e cota do topo (12,3 m) da Ilha Urubuqueçaba e o anel de rocha nua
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
 *   forte       posição, planta e cores da Fortaleza de Santo Amaro da Barra Grande (o
 *               inventário só confirma que ela fica na margem do Guarujá, na boca do canal).
 *
 * De longe a mata é textura: copas em cúpula espalhadas numa grade perturbada,
 *   h = H · √(1 − d² / r²)      (vale a copa mais alta em cada ponto)
 * e dela saem inclinação (R, G), altura (B, fecha a luz entre copas) e espécie (A).
 * Só a Ilha Urubuqueçaba, a 190 m da ponta do Emissário, ganha copas de folhas de verdade.
 *
 * `aGround`: 0 mata · 1 rocha · 2 cor lisa (planície urbana, areia, fortaleza).
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, seeded, smoothstep, lerp } from '../../shared/gfx/core.js';
import { LAND_Y, S0, N0, WORLD_WEST, WORLD_EAST } from './config.js';
import { REAL } from './orla-real.js';
import { crownKit, plant, shadowSubset } from './flora.js';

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

function cones(list, x, z) {
    let top = 0;
    let sum = 0;
    for (const p of list) {
        const u = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r);
        if (u >= 1) continue;
        const g = p.h * (1 - u) ** 2;
        sum += g;
        if (g > top) top = g;
    }
    return top + 0.22 * (sum - top);
}

const ISLET = REAL.islands.find((i) => i.class === 'islet');
const URUBU = world(ISLET.ring);
const URUBU_ROCK = world(REAL.islands.find((i) => i.class === 'bare_rock' && i.ring[0] < 600).ring);
const FEITICEIRA = world(REAL.islands.find((i) => i.class === 'rock').ring);

/**
 * Ilha de Santo Amaro: a costa do mapa (do terminal de Vicente de Carvalho à ponta em frente
 * ao Deck do Pescador) e, daí em diante, o prolongamento estimado pelos cumes do Guarujá.
 */
const AMARO_COAST = world(REAL.coastlines.find(([name]) => name === 'Ilha de Santo Amaro')[1]);
const AMARO_SHORE = [[12000, -600], [7500, -600], [5600, 150], [4600, 380], ...AMARO_COAST,
    [2330, 1500], [2190, 2300], [2230, 3100], [2560, 3900], [2620, 5200], [2700, 6400]];
const AMARO = [...AMARO_SHORE, [12000, 6400]];

/** Praia do Itararé e São Vicente: a costa segue o rumo dos dois últimos pontos do mapa. */
const westShore = (x) => (x > -5000 ? 358 + 0.82 * (-3973 - x) : 1200 + (x + 5000));
/** Cais do porto além da balsa: a margem de Santos vira para o norte (estimativa). */
const eastShore = (x) => -24 - 0.25 * (x - WORLD_EAST);

const SAND = new THREE.Color(0xc9b48c);
const TOWN = new THREE.Color(0x77787a);
const QUAY = new THREE.Color(0x6f7174);

const RELIEF = {
    urubu(x, z) {
        const d = edgeDistance(URUBU, x, z);
        if (!inside(URUBU, x, z)) return -0.5 - d * 0.22;
        // topo plano de ~2.000 m² (inventário) na cota do mapa; a borda cai para o costão
        return (ISLET.top + 0.6) * smoothstep(0, 44, d) * (0.88 + fbm2(x * 0.03, z * 0.03, 3, 0, 9) * 0.24) + 0.5;
    },
    // Morros de Santos e São Vicente, atrás da cidade e do José Menino
    santos(x, z) {
        const y = cones(SANTOS, x, z) * (0.84 + fbm2(x * 0.004, z * 0.004, 4, 0, 3) * 0.34);
        return y * smoothstep(-170, -330, z) + LAND_Y - 1.4;
    },
    // Ilha Porchat, Barbosas, Japuí e Xixová fechando a baía a oeste + planície do Itararé
    oeste(x, z) {
        const hills = cones(OESTE, x, z) * (0.8 + fbm2(x * 0.005, z * 0.005, 4, 0, 41) * 0.4) - 1.5;
        const shore = westShore(x);
        const land = x < WORLD_WEST + 3 && x > -6300 && z < shore;
        return Math.max(hills, land ? Math.min(LAND_Y - 0.3, (shore - z) * 0.0105 - 0.25) : -3);
    },
    guaruja(x, z) {
        if (!inside(AMARO, x, z)) return -3;
        // 170 m = onde o degrau das encostas satura: além disso a distância exata não muda nada
        const d = edgeDistance(AMARO_SHORE, x, z, false, 170);
        const hills = cones(GUARUJA, x, z) * (0.8 + fbm2(x * 0.006, z * 0.006, 4, 0, 23) * 0.4) * smoothstep(15, 170, d);
        return Math.max(3.6 * smoothstep(0, 22, d), hills + 2.4) - 0.4;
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
 * Cor do horizonte, para a perspectiva aérea do relevo: a 2 km o morro já perdeu metade do
 * contraste (1 − e^(−d · 0,00034)). Atualizada a cada quadro por `createHills().update`.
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
                gl_FragColor.rgb = mix(gl_FragColor.rgb, uHillHaze, 1.0 - exp(-length(vViewPosition) * 0.00034));
                #include <tonemapping_fragment>`);
    };
    m.customProgramCacheKey = () => 'orlaMorros';
    material = m;
    return m;
}

/**
 * Pedra de enrocamento e matacão: icosaedro de 20 faces amassado, instanciável. Um só par
 * geometria + material para a orla inteira (o lote global junta todos os setores).
 */
let rock = null;
export function rockKit() {
    if (rock) return rock;
    const rnd = seeded(257);
    const base = mergeVertices(new THREE.IcosahedronGeometry(1, 0).deleteAttribute('uv').deleteAttribute('normal'));
    const p = base.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const k = 0.78 + rnd() * 0.42;
        p.setXYZ(i, p.getX(i) * k * 1.15, p.getY(i) * k * 0.74, p.getZ(i) * k);
    }
    const g = base.toNonIndexed();
    g.computeVertexNormals();
    g.computeBoundingSphere();
    // granito fosco de faces lascadas; o tom de cada pedra vem da cor da instância
    rock = { geometry: g, material: new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, flatShading: true }) };
    return rock;
}

function boulders(b) {
    const rnd = seeded(884);
    const base = mergeVertices(new THREE.IcosahedronGeometry(1, 1).deleteAttribute('uv').deleteAttribute('normal'));
    // quatro formas: vértices puxados por um ruído grosso dão arestas de granito lascado
    const forms = Array.from({ length: 4 }, () => {
        const g = base.clone();
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const k = 0.74 + rnd() * 0.46;
            p.setXYZ(i, p.getX(i) * k * 1.2, p.getY(i) * k * 0.72, p.getZ(i) * k);
        }
        g.computeVertexNormals();
        return g;
    });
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

/**
 * Fortaleza de Santo Amaro da Barra Grande, na margem do Guarujá. ESTIMATIVA: fica na ponta
 * da costa mapeada em frente ao Deck do Pescador; muralha caiada e casa de telha são de
 * memória (o inventário não confirma cores nem medidas).
 */
function fortress(b) {
    const site = new THREE.Matrix4().makeRotationY(1.25).setPosition(2538, 0, 398);
    const white = new THREE.Color(0xe9e4d8);
    const put = (g, x, y, z, color, sx = 1, sz = 1, ry = 0) => {
        const m = new THREE.Matrix4().makeRotationY(ry);
        m.premultiply(new THREE.Matrix4().makeScale(sx, 1, sz)).setPosition(x, y, z);
        b.add(g, m.premultiply(site), color, 2);
    };
    put(new THREE.CylinderGeometry(30, 34, 9, 7, 1, false, 0.4), 0, 3.5, 0, white, 1, 0.62);
    put(new THREE.BoxGeometry(26, 5, 9), -2, 10.5, -2, white);
    put(new THREE.CylinderGeometry(0.1, 7.2, 3.4, 4, 1), -2, 14.6, -2, new THREE.Color(0x9c5a40), 2.6, 0.92, Math.PI / 4);
    const dark = new THREE.Color(0x2b2d2c);
    for (let i = 0; i < 6; i++) put(new THREE.BoxGeometry(1.5, 2.1, 0.2), -12 + i * 4, 10.6, 2.55, dark);
}

export function createHills(quality) {
    const root = new THREE.Group();
    root.name = 'hills';
    const k = quality.id === 'low' ? 0.6 : quality.id === 'medium' ? 0.8 : 1;
    const n = (v) => Math.max(8, Math.round(v * k));
    const b = new HillBuilder();
    // a ilha e as rochas vêm primeiro no índice: são as únicas que projetam sombra
    b.relief(RELIEF.urubu, { x0: -3548, x1: -3274, z0: 492, z1: 726, nx: n(48), nz: n(42), crown: 17, away: [0, 0.7], skipBelow: -0.6, rocky: 3.4 });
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
    b.relief(RELIEF.guaruja, { x0: 2100, x1: 4500, z0: 300, z1: 3500, nx: n(92), nz: n(118), crown: 62, away: [0, 0.8], skipBelow: -0.5, rocky: 2.2, open: true });
    b.relief(coarse, { x0: 2100, x1: 4500, z0: 3100, z1: 5800, nx: n(27), nz: n(30), crown: 90, away: [0, 0.8], skipBelow: -0.5, rocky: 0 });
    b.relief(coarse, { x0: 3900, x1: 9400, z0: -900, z1: 3800, nx: n(62), nz: n(50), crown: 90, away: [-0.4, 0.7], skipBelow: -0.5, rocky: 0 });
    b.relief(RELIEF.porto, { x0: WORLD_EAST - 1, x1: 7200, z0: -3900, z1: 0, nx: n(34), nz: n(40), crown: 80, away: [0, 0], skipBelow: -0.5, flat: FLAT.porto, open: true });
    fortress(b);

    const land = new THREE.Mesh(b.build(), hillMaterial());
    land.name = 'relevo';
    land.castShadow = true;
    land.receiveShadow = true;
    land.geometry.userData.shadowIndices = cast;
    root.add(shadowSubset(land));

    // ---------- copas de folhas na Ilha Urubuqueçaba (Mata Atlântica, inventário) ----------
    const rnd = seeded(120);
    const crowns = [];
    for (let i = 0; i < 520 * k; i++) {
        const x = -3545 + rnd() * 268;
        const z = 495 + rnd() * 228;
        const y = RELIEF.urubu(x, z);
        const s = 3.4 * (0.6 + rnd() * 0.75);
        if (y > 3.2) crowns.push({ x, z, y: y - s * 0.12, scale: s, scaleY: lerp(0.75, 1.15, rnd()), rot: rnd() * 6.28, real: true });
    }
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
