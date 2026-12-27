/**
 * Embarcações por seções transversais: cada estação t ∈ [0, 1] (popa → proa) tem meia-boca
 *   b(t, h) = B/2 · corpo(t) · fundo(h)   corpo afina na proa, fundo arredonda o bojo
 * O casco abaixo da linha d'água é vermelho-óxido; acima, a cor da pintura.
 * Origem: centro do casco na linha d'água, proa em +z.
 */
import * as THREE from 'three';

const std = (color, roughness = 0.6, metalness = 0.1, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });

function hull(L, B, free, draft, paint) {
    const ST = 40, LV = 12, pos = [], col = [], idx = [];
    const top = new THREE.Color(paint), red = new THREE.Color(0x6d1f16), line = new THREE.Color(0xd9d6cc);
    for (let i = 0; i <= ST; i++) {
        const t = i / ST;
        const bow = Math.max(0, (t - 0.66) / 0.34), stern = Math.max(0, (0.12 - t) / 0.12);
        for (let s = -LV; s <= LV; s++) {
            const h = Math.abs(s) / LV, side = Math.sign(s);
            const body = (1 - Math.pow(bow, 1.7 + h * 1.5)) * (1 - 0.22 * stern * stern);
            const y = -draft + h * (draft + free + bow * bow * free * 0.55);
            const w = B / 2 * body * Math.pow(Math.min(1, h * 3.2), 0.42) * (0.94 + 0.06 * h);
            // a roda de proa avança com a altura
            pos.push(side * w, y, (t - 0.5) * L + bow * h * L * 0.035);
            const c = y < 0 ? red : y < 0.35 + free * 0.04 ? line : top;
            const g = 0.86 + 0.14 * Math.sin(t * 91 + h * 17) * Math.sin(t * 37);
            col.push(c.r * g, c.g * g, c.b * g);
        }
    }
    const W = LV * 2 + 1;
    for (let i = 0; i < ST; i++) for (let k = 0; k < W - 1; k++) {
        const a = i * W + k;
        idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
    }
    // espelho de popa
    for (let k = 0; k < LV; k++) idx.push(k, k + 1, W - 1 - k, k + 1, W - 2 - k, W - 1 - k);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide }));
    // convés: contorno na altura da borda
    const s = new THREE.Shape();
    for (let i = 0; i <= ST; i++) {
        const o = (i * W + W - 1) * 3;
        i ? s.lineTo(pos[o] * 0.97, pos[o + 2]) : s.moveTo(pos[o] * 0.97, pos[o + 2]);
    }
    for (let i = ST; i >= 0; i--) { const o = i * W * 3; s.lineTo(pos[o] * 0.97, pos[o + 2]); }
    const dg = new THREE.ShapeGeometry(s);
    dg.rotateX(Math.PI / 2);
    const deck = new THREE.Mesh(dg, std(0x5c3f36, 0.85, 0, { side: THREE.DoubleSide }));
    deck.position.y = free * 0.86;
    const out = new THREE.Group();
    out.add(m, deck);
    return out;
}

/** Vidro com montantes a cada 1,3 m; uma janela em cada três está apagada. */
const GLOW = () => {
    const mat = std(0x1b242b, 0.12, 0.4, { emissive: 0xffc684, emissiveIntensity: 1.1 });
    mat.customProgramCacheKey = () => 'boreal-ship-glass';
    mat.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vK; varying vec3 vKn;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = position; vKn = normal;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK; varying vec3 vKn;')
            .replace('#include <emissivemap_fragment>', `
                float u = (abs(vKn.x) > 0.5 ? vK.z : vK.x) / 1.3 + 0.5;
                float soft = clamp(fwidth(u) * 1.5, 0.02, 1.0);
                float pane = mix(1.0 - smoothstep(0.38 - soft * 0.1, 0.38 + soft * 0.1, abs(fract(u) - 0.5)), 0.7, smoothstep(0.4, 1.0, soft));
                float on = step(0.34, fract(sin(floor(u) * 12.99 + vKn.x * 4.1 + vKn.z * 7.7) * 437.5));
                totalEmissiveRadiance *= pane * mix(0.08, 1.0, on);
                diffuseColor.rgb = mix(vec3(0.6), diffuseColor.rgb, pane);`);
    };
    return mat;
};

function block(g, w, h, d, x, y, z, mat) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y + h / 2, z);
    g.add(m);
    return m;
}

/** Superestrutura: pisos recuados com faixas de janela acesa. */
function bridge(g, w, d, floors, y, z, white, glass) {
    for (let i = 0; i < floors; i++) {
        const k = 1 - i * 0.07;
        block(g, w * k, 2.7, d * k, 0, y + i * 2.7, z, white);
        block(g, w * k + 0.06, 0.95, d * k + 0.06, 0, y + i * 2.7 + 1.15, z, glass);
        block(g, w * k + 0.7, 0.14, d * k + 0.7, 0, y + (i + 1) * 2.7 - 0.07, z, white);
    }
}

function rails(g, points, y, mat, h = 1) {
    const pts = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    for (const k of [0.5, 1]) {
        const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
        const m = new THREE.Mesh(new THREE.TubeGeometry(c, 60, 0.045, 5), mat);
        m.position.y = y + h * k;
        g.add(m);
    }
}

const BUILD = {
    /** Pesqueiro de madeira, 17 m. */
    pesqueiro(g) {
        g.add(hull(17, 5.2, 1.7, 1.3, 0x1f6f8a));
        const white = std(0xe9e3d3, 0.7), wood = std(0x7a4b26, 0.8), glass = GLOW();
        block(g, 3.2, 2.2, 3.6, 0, 1.45, -3.4, white);
        block(g, 3.26, 0.8, 3.66, 0, 2.45, -3.4, glass);
        block(g, 3.7, 0.16, 4.3, 0, 3.65, -3.3, std(0xb5392a, 0.6));
        const mast = block(g, 0.18, 6.4, 0.18, 0, 1.5, 0.4, wood);
        mast.rotation.x = 0.04;
        for (const s of [-1, 1]) {
            const boom = block(g, 0.12, 6, 0.12, s * 2.2, 2.4, 0.6, wood);
            boom.rotation.z = -s * 0.75;
        }
        for (let i = 0; i < 9; i++) block(g, 0.8, 0.5, 1.1, -1.5 + (i % 3) * 1.4, 1.46 + Math.floor(i / 6) * 0.52, 2.6 + Math.floor((i % 6) / 3) * 1.3, std([0xd98b2b, 0x2f7a57, 0xcfd2d4][i % 3], 0.7));
        rails(g, [[-2.2, -7.6], [-2.4, 0], [-1.7, 5.4], [0, 9]], 1.5, white, 0.8);
        rails(g, [[2.2, -7.6], [2.4, 0], [1.7, 5.4], [0, 9]], 1.5, white, 0.8);
    },
    /** Balsa de travessia, 46 m, com carros e dois conveses. */
    balsa(g) {
        g.add(hull(46, 13, 2.4, 1.8, 0xe6e3da));
        const white = std(0xf0eee6, 0.6), blue = std(0x1d4f7c, 0.5), glass = GLOW();
        for (const s of [-1, 1]) for (let i = 0; i < 7; i++) block(g, 0.45, 4.4, 0.45, s * 5.5, 2.1, -15 + i * 4.6, white);
        block(g, 11.8, 0.35, 31, 0, 6.5, -1.4, white);
        bridge(g, 8.4, 15, 1, 6.8, -2, white, glass);
        bridge(g, 5, 4.4, 1, 9.6, 2.4, white, glass);
        block(g, 2, 3.4, 2.6, 0, 9.5, -7.4, blue);
        const paint = [0xb8bcc0, 0x7d2420, 0x20262e, 0xdedbd2, 0x2b4a78];
        for (let i = 0; i < 12; i++) {
            const c = std(paint[i % 5], 0.3, 0.4), x = (i % 3 - 1) * 3.2, z = -13 + Math.floor(i / 3) * 6;
            block(g, 1.8, 0.7, 4.2, x, 2.5, z, c);
            block(g, 1.55, 0.6, 2.2, x, 3.2, z - 0.2, glass);
        }
        rails(g, [[-5.9, -16.6], [-5.9, 0], [-5.9, 14]], 6.8, white);
        rails(g, [[5.9, -16.6], [5.9, 0], [5.9, 14]], 6.8, white);
    },
    /** Cargueiro porta-contêineres, 112 m. */
    cargueiro(g) {
        g.add(hull(112, 19, 6.5, 4.2, 0x23384f));
        const white = std(0xe8e6de, 0.6), glass = GLOW();
        bridge(g, 16, 10, 6, 5.6, -44, white, glass);
        block(g, 18.6, 0.4, 5, 0, 21.8, -42, white);
        block(g, 4.6, 7, 4.6, 0, 21, -47, std(0xc4622a, 0.5));
        const colors = [0x9c3a2a, 0x2f5f86, 0xc9c3b4, 0x3c7350, 0xc98a2e, 0x5a5f66];
        const list = [];
        for (let z = 0; z < 10; z++) for (let x = 0; x < 6; x++) {
            const n = 1 + (z * 7 + x * 3) % 4;
            for (let y = 0; y < n; y++) list.push([(x - 2.5) * 2.75, 5.7 + y * 2.62, -31 + z * 7.1, colors[(x * 5 + y * 3 + z * 11) % 6]]);
        }
        g.add(containers(list, 2.55, 2.55, 6.6));
        block(g, 0.8, 9, 0.8, 0, 7, 47, white);
    }
};
export const SHIPS = {
    pesqueiro: { name: 'Pesqueiro', L: 17, top: 4, draft: 1.3, rope: 12, cruise: 34 },
    balsa: { name: 'Balsa', L: 46, top: 12.5, draft: 1.8, rope: 19, cruise: 29 },
    cargueiro: { name: 'Cargueiro', L: 112, top: 22, draft: 4.2, rope: 34, cruise: 25 }
};

/** Contêineres instanciados com chapa corrugada no fragmento. */
export function containers(list, w, h, d) {
    const mat = std(0xffffff, 0.62, 0.3);
    mat.customProgramCacheKey = () => 'boreal-container';
    mat.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vK; flat varying vec3 vKn;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = position; vKn = normal;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vK; flat varying vec3 vKn;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                float u = abs(vKn.x) > 0.5 ? vK.z : vK.x;
                float px = fwidth(u) * 3.4;
                float rib = mix(smoothstep(-0.5, 0.5, sin(u * 21.0)), 0.5, clamp(px, 0.0, 1.0));
                float edge = step(${(h / 2 - 0.13).toFixed(2)}, abs(vK.y));
                diffuseColor.rgb *= mix(0.62 + 0.42 * rib, 0.85, edge);`);
    };
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, d), mat, list.length);
    const M = new THREE.Matrix4(), c = new THREE.Color();
    list.forEach(([x, y, z, color, turn], i) => {
        M.makeRotationY(turn || 0).setPosition(x, y + h / 2, z);
        m.setMatrixAt(i, M);
        m.setColorAt(i, c.set(color));
    });
    m.computeBoundingSphere();
    return m;
}

export function buildShip(kind) {
    const g = new THREE.Group();
    BUILD[kind](g);
    g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    g.userData = SHIPS[kind];
    return g;
}
