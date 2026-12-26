/**
 * Relevo e mata ao redor da baía, numa malha e num material só: morros de Santos, Serra do
 * Mar, Guarujá (com a Fortaleza da Barra), São Vicente, promontório do José Menino e Ilha
 * Urubuqueçaba com o costão de matacões.
 *
 * De longe a mata é textura: copas em cúpula espalhadas numa grade perturbada,
 *   h = H · √(1 − d² / r²)      (vale a copa mais alta em cada ponto)
 * e dela saem inclinação (R, G), altura (B, fecha a luz entre copas) e espécie (A).
 * De perto, nas encostas viradas para a orla, entram copas de folhas de verdade.
 *
 * `aGround`: 0 mata · 1 rocha · 2 cor lisa (construções da fortaleza).
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, seeded, smoothstep, lerp } from '../../shared/gfx/core.js';
import { LAND_Y } from './config.js';
import { crownKit, palmKit, plant, shadowSubset } from './flora.js';

const gauss = (x, z, cx, cz, h, r, rz = r) => h * Math.exp(-(((x - cx) / r) ** 2 + ((z - cz) / rz) ** 2));

const RELIEF = {
    // Ilha Urubuqueçaba
    urubu(x, z) {
        const core = gauss(x, z, -364, 179, 15.5, 13.5, 16.5) + gauss(x, z, -356, 171, 6.5, 8.5, 9.5);
        return core * (0.82 + fbm2(x * 0.085, z * 0.085, 3, 0, 9) * 0.45) - 0.9;
    },
    // Promontório rochoso do José Menino / Itaquitanduva fechando a enseada a oeste
    point(x, z) {
        const rise = gauss(x, z, -468, 48, 44, 34, 62) + gauss(x, z, -438, 102, 17, 16, 30);
        return rise * (0.68 + fbm2(x * 0.055, z * 0.055, 4, 0, 75) * 0.62) - 1.0;
    },
    // Ilha Porchat e São Vicente
    west(x, z) {
        let y = gauss(x, z, -690, 102, 42, 70, 64) + gauss(x, z, -980, -300, 165, 260)
            + gauss(x, z, -1530, -175, 165, 355, 215) + gauss(x, z, -840, 42, 46, 82);
        y *= 0.78 + fbm2(x * 0.008, z * 0.008, 4, 0, 41) * 0.5;
        const plain = smoothstep(95, 32, z + (x + 440) * 0.06) * smoothstep(-1240, -940, x) * 3.0;
        const edge = smoothstep(-1950, -1680, x) * smoothstep(360, 190, z);
        return Math.max(y * edge * 0.77, plain) - 1.0;
    },
    // Guarujá, do outro lado do canal do porto
    guaruja(x, z) {
        let y = gauss(x, z, 640, 150, 92, 120, 150) + gauss(x, z, 760, -260, 150, 240)
            + gauss(x, z, 1000, 260, 190, 300) + gauss(x, z, 1350, -150, 230, 380)
            + gauss(x, z, 900, -760, 170, 300) + gauss(x, z, 780, 590, 58, 90);
        y *= 0.75 + fbm2(x * 0.007, z * 0.007, 4, 0, 23) * 0.5;
        const plain = smoothstep(470, 500, x) * smoothstep(420, 330, z) * 3.2;
        return Math.max(y, plain) - 1.2;
    },
    // Morros de Santos, atrás da cidade
    city(x, z) {
        let y = gauss(x, z, -190, -820, 168, 190, 150) + gauss(x, z, -390, -700, 138, 170)
            + gauss(x, z, -30, -980, 152, 230, 170) + gauss(x, z, -560, -900, 185, 250, 200)
            + gauss(x, z, 190, -1150, 118, 240) + gauss(x, z, -760, -620, 120, 180);
        y *= 0.8 + fbm2(x * 0.006, z * 0.006, 4, 0, 3) * 0.45;
        return y * smoothstep(-1450, -1250, z) + LAND_Y - 0.5;
    },
    serra(x, z) {
        const ridge = Math.exp(-(((z + 3250) / 520) ** 2));
        const n = fbm2(x * 0.0011, z * 0.0011, 5, 0, 11);
        return ridge * (305 + n * 360) * smoothstep(3350, 2200, Math.abs(x)) - 30;
    }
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
     * vez de esticar as copas morro abaixo.
     */
    relief(fn, { x0, x1, z0, z1, nx, nz, crown, away, skipBelow, rocky = 3.2 }) {
        const w = nx + 1;
        const dx = (x1 - x0) / nx;
        const dz = (z1 - z0) / nz;
        const h = new Float32Array(w * (nz + 1));
        for (let j = 0; j <= nz; j++) {
            for (let i = 0; i <= nx; i++) {
                const border = Math.min(i / nx, 1 - i / nx, j / nz, 1 - j / nz);
                h[j * w + i] = (fn(x0 + i * dx, z0 + j * dz) + 2) * smoothstep(0, 0.065, border) - 2;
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
            id[k] = this.vert(x, y, z, -sx * n, n, -sz * n, (x + y * away[0]) / crown, (z + y * away[1]) / crown,
                tone, tone, tone, rock);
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

let material = null;
export function hillMaterial() {
    if (material) return material;
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.name = 'orlaMorros';
    const canopy = { value: canopyTexture() };
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uCanopy = canopy;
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
                normal = normalize((viewMatrix * vec4(normalize(vHillN) + vec3(hillSlope.x, 0.0, hillSlope.y), 0.0)).xyz);`);
    };
    m.customProgramCacheKey = () => 'orlaMorros';
    material = m;
    return m;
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
    // anel de matacões graníticos na linha d'água de Urubuqueçaba
    for (let k = 0; k < 84; k++) {
        const a = (k / 84) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
        const x = -363 + Math.cos(a) * (13.5 + rnd() * 7.5);
        const z = 178 + Math.sin(a) * (16.5 + rnd() * 8.5);
        const y = Math.max(-0.2, RELIEF.urubu(x, z));
        if (y <= 3.6) put(x, y + 0.15, z, 0.8 + rnd() * rnd() * 2.6);
    }
    // rochas na ponta oeste junto ao Emissário
    for (let k = 0; k < 46; k++) {
        const x = -442 + rnd() * 42;
        const z = 56 + rnd() * 96;
        const y = RELIEF.point(x, z);
        if (y >= -0.3 && y <= 4.2) put(x, y + 0.1, z, 1.1 + rnd() * 2.2);
    }
}

/** Fortaleza de Santo Amaro da Barra Grande (Guarujá). */
function fortress(b) {
    const site = new THREE.Matrix4().makeRotationY(-0.5).setPosition(532, 0, 128);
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
    const low = quality.id === 'low';
    const b = new HillBuilder();
    // a ilha e as rochas vêm primeiro no índice: são as únicas que projetam sombra
    b.relief(RELIEF.urubu, { x0: -394, x1: -336, z0: 141, z1: 211, nx: 38, nz: 38, crown: 17, away: [0, 0.7], skipBelow: -0.6, rocky: 4.4 });
    boulders(b);
    const cast = b.idx.length;
    b.relief(RELIEF.point, { x0: -548, x1: -395, z0: -99, z1: 185, nx: 44, nz: 60, crown: 34, away: [-0.8, 0.2], skipBelow: -0.5, rocky: 4.6 });
    b.relief(RELIEF.west, { x0: -1950, x1: -360, z0: -700, z1: 420, nx: 106, nz: 74, crown: 74, away: [-0.8, -0.3], skipBelow: -0.3 });
    b.relief(RELIEF.guaruja, { x0: 405, x1: 1800, z0: -1100, z1: 760, nx: 70, nz: 76, crown: 62, away: [0.8, 0], skipBelow: -0.4 });
    b.relief(RELIEF.city, { x0: -1300, x1: 800, z0: -1500, z1: -470, nx: 84, nz: 46, crown: 92, away: [0, -0.85], skipBelow: LAND_Y + 1.5, rocky: 0 });
    b.relief(RELIEF.serra, { x0: -3400, x1: 3400, z0: -4300, z1: -2300, nx: 110, nz: 18, crown: 300, away: [0, -0.8], skipBelow: 0, rocky: 0 });
    fortress(b);

    const land = new THREE.Mesh(b.build(), hillMaterial());
    land.name = 'relevo';
    land.castShadow = true;
    land.receiveShadow = true;
    land.geometry.userData.shadowIndices = cast;
    root.add(shadowSubset(land));

    // ---------- copas de folhas nas encostas próximas ----------
    const rnd = seeded(120);
    const k = low ? 0.55 : quality.id === 'medium' ? 0.8 : 1;
    const crown = crownKit();
    const grove = (name, tint, regions) => {
        const crowns = [];
        let casters = 0;
        for (const [fn, cx, cz, w, d, size, count, minY] of regions) {
            for (let i = 0; i < count * k; i++) {
                const x = cx + (rnd() - 0.5) * w;
                const z = cz + (rnd() - 0.5) * d;
                const y = fn(x, z);
                const s = size * (0.6 + rnd() * 0.75);
                if (y > minY) crowns.push({ x, z, y: y - s * 0.12, scale: s, scaleY: lerp(0.75, 1.15, rnd()), rot: rnd() * 6.28 });
            }
            casters ||= crowns.length;
        }
        const mata = plant(crown, crowns, { cast: name === 'mataOeste', vary: 0.42, tint });
        mata.name = name;
        mata.userData.casters = casters;
        root.add(mata);
    };
    // um lote por ponta da orla: o que fica às costas da câmera sai inteiro do quadro
    grove('mataOeste', 0.9, [
        [RELIEF.urubu, -364, 179, 32, 42, 2.15, 260, 3.1],
        [RELIEF.point, -458, 63, 84, 150, 3.9, 250, 3.6],
        [RELIEF.west, -690, 96, 210, 120, 6.4, 120, 4]
    ]);
    grove('mataLeste', 0.62, [
        [RELIEF.guaruja, 580, 125, 170, 260, 5.8, 200, 4],
        // encosta em frente ao Deck do Pescador, a mais próxima da câmera
        [RELIEF.guaruja, 535, 150, 80, 190, 4.6, 330, 3.4]
    ]);

    const palms = [];
    for (let i = 0; i < (low ? 6 : 13); i++) {
        const x = -374 + rnd() * 22;
        const z = 166 + rnd() * 26;
        const y = RELIEF.urubu(x, z);
        if (y > 4.2) palms.push({ x, y: y - 0.25, z, rot: rnd() * 6.28, scale: 0.78 + rnd() * 0.32 });
    }
    if (palms.length) root.add(plant(palmKit({ kind: 'coco', fronds: 13, seed: 19 }), palms, { cast: false }));
    return root;
}
