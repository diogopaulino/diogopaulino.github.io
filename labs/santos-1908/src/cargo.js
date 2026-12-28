/**
 * cargo — a carga do cais: sacas de café de 60 kg (P03), barris, caixotes, fardos, carvão.
 *
 * Saca: duas folhas de juta costuradas na borda. A espessura em cada ponto (a, b ∈ [−1, 1]) é
 *   e = E · (1 − |a|^2,6)^0,5 · (1 − |b|^2,6)^0,5
 * com cantos amarrados (orelhas), rugas que nascem na costura e a base achatada pelo peso.
 * As pilhas só guardam as sacas da casca: o miolo não aparece e não custa nada.
 */
import * as THREE from 'three';
import { seeded, fbm2, smoothstep } from '../../shared/gfx/core.js';
import { ASSET_BASE } from '../../shared/gfx/assets.js';
import { surface } from './surface.js';
import { matrixOf } from './shapes.js';

export const SACK = { l: 0.84, w: 0.54, h: 0.27 };

/** `bend`: curvatura em torno do eixo curto (saca pendurada no ombro). */
export function sackGeometry(nx = 8, nz = 6, { bend = 0, seed = 1, flat = 0.55 } = {}) {
    const pos = [];
    const uv = [];
    const mark = [];
    const col = [];
    const idx = [];
    const L = SACK.l / 2;
    const W = SACK.w / 2;
    // malha mais fina perto da costura
    const ease = (t) => Math.sin(t * Math.PI / 2) * 0.55 + t * 0.45;
    for (const side of [1, -1]) {
        const base = pos.length / 3;
        for (let j = 0; j <= nz; j++) {
            for (let i = 0; i <= nx; i++) {
                const a = ease((i / nx) * 2 - 1);
                const b = ease((j / nz) * 2 - 1);
                const ea = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), 2.6)), 0.5);
                const eb = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(b), 2.6)), 0.5);
                const edge = Math.max(Math.abs(a), Math.abs(b));
                const lump = (fbm2(a * 1.7 + seed * 9 + side, b * 1.7, 3, 0, seed) - 0.5);
                const pucker = Math.sin((Math.abs(a) > Math.abs(b) ? b : a) * 17 + seed) * smoothstep(0.55, 0.95, edge) * 0.012;
                let h = SACK.h * 0.56 * ea * eb * (side > 0 ? 1.1 : flat) + (lump * 0.05 + pucker) * ea * eb;
                // a costura encolhe o contorno entre os cantos e deixa as orelhas para fora
                const corner = smoothstep(0.62, 1, Math.abs(a)) * smoothstep(0.62, 1, Math.abs(b));
                const pull = 1 - 0.055 * (1 - Math.abs(a * b)) * smoothstep(0.6, 1, edge);
                let x = a * L * pull * (1 + corner * 0.05);
                const z = b * W * pull * (1 + corner * 0.09);
                let y = side * h + corner * 0.02 + (side < 0 ? 0 : 0);
                if (bend) {
                    // enrola a saca num cilindro de raio 1/bend
                    const t = x * bend;
                    const r = 1 / bend + y;
                    x = Math.sin(t) * r;
                    y = Math.cos(t) * r - 1 / bend;
                }
                pos.push(x, y, z);
                uv.push(a * L / 0.44 + (side < 0 ? 0.37 : 0), b * W / 0.44);
                mark.push(side > 0 ? a * 0.5 + 0.5 : -1, b * 0.5 + 0.5);
                const ao = 0.42 + 0.58 * Math.min(1, (ea * eb) * 1.25) * (side > 0 ? 1 : 0.7);
                col.push(ao, ao, ao);
            }
        }
        for (let j = 0; j < nz; j++) {
            for (let i = 0; i < nx; i++) {
                const p = base + j * (nx + 1) + i;
                const q = p + nx + 1;
                if (side > 0) idx.push(p, q, p + 1, p + 1, q, q + 1);
                else idx.push(p, p + 1, q, p + 1, q + 1, q);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aMark', new THREE.Float32BufferAttribute(mark, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

/** Marcas de embarque pintadas a estêncil: destino, tipo e monograma do exportador (inventados). */
function markTexture() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 640;
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1024, 640);
    g.fillStyle = g.strokeStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const rnd = seeded(8);
    const cell = (i, draw) => { g.save(); g.translate((i % 2) * 512 + 256, Math.floor(i / 2) * 320 + 160); draw(); g.restore(); };
    const txt = (s, y, px) => { g.font = `900 ${px}px "Arial Narrow", Impact, sans-serif`; g.fillText(s, 0, y); };
    cell(0, () => {
        txt('SANTOS', -86, 74);
        g.lineWidth = 9;
        g.beginPath(); g.moveTo(0, -42); g.lineTo(96, 30); g.lineTo(0, 102); g.lineTo(-96, 30); g.closePath(); g.stroke();
        txt('J&C', 32, 58);
        txt('60 K', 130, 40);
    });
    cell(1, () => { txt('CAFÉ', -92, 72); txt('BRAZIL', -14, 78); txt('TYPO 4', 62, 52); txt('HAVRE', 118, 44); });
    cell(2, () => {
        g.lineWidth = 10;
        g.beginPath(); g.arc(0, -20, 92, 0, 7); g.stroke();
        txt('T.S.', -18, 72);
        txt('NEW YORK', 108, 60);
    });
    cell(3, () => { txt('SANTOS', -70, 88); txt('HAMBURG', 24, 70); txt('Nº 1908', 96, 46); });
    // falhas da tinta na trama grossa
    g.globalCompositeOperation = 'destination-out';
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(0,0,0,0.75)';
    for (let i = 0; i < 9000; i++) g.fillRect(rnd() * 1024, rnd() * 640, 1 + rnd() * 5, 1 + rnd() * 3);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
}

let sackMat = null;
export function sackMaterial() {
    if (sackMat) return sackMat;
    sackMat = surface('own:juta', { size: 0.44, macro: 0.12, normal: 0.8 });
    const uniforms = { tMark: { value: markTexture() } };
    const base = sackMat.onBeforeCompile;
    sackMat.onBeforeCompile = (s) => {
        base(s);
        Object.assign(s.uniforms, uniforms);
        s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 aMark; varying vec3 vMark;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vec3 mo = vec3(0.0);
                #ifdef USE_INSTANCING
                mo = instanceMatrix[3].xyz;
                #endif
                vMark = vec3(aMark, fract(sin(dot(floor(mo * 8.0), vec3(12.9, 78.2, 37.7))) * 43758.5));`);
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vMark; uniform sampler2D tMark;')
            .replace('#include <roughnessmap_fragment>', `
                if (vMark.x > 0.0 && vMark.z < 0.8) {
                    float k = floor(vMark.z * 5.0);
                    vec2 q = clamp((vMark.xy - 0.5) * 1.32 + 0.5, 0.0, 1.0);
                    if (fract(vMark.z * 40.0) > 0.5) q = 1.0 - q;
                    vec2 m = (vec2(mod(k, 2.0), 1.0 - floor(k / 2.0)) + q) * 0.5;
                    float ink = texture2D(tMark, m).r * step(0.001, q.x) * step(q.x, 0.999) * step(0.001, q.y) * step(q.y, 0.999);
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.04, 0.05), ink * 0.72);
                }
                #include <roughnessmap_fragment>`);
    };
    const key = sackMat.customProgramCacheKey();
    sackMat.customProgramCacheKey = () => `${key}:marca`;
    return sackMat;
}

const JUTE = [0xffffff, 0xf2e8d4, 0xe4d6b8, 0xfff4dc, 0xd8c8a6, 0xece0c6];

/**
 * Pilha de sacas em fiadas cruzadas, com degrau nas pontas. Devolve lugares [{x, y, z, ry, rz, c}].
 * nx sacas no comprido, nz na largura, `layers` fiadas; `taper` sacas a menos a cada 2 fiadas.
 */
export function stack(rnd, cx, y, cz, nx, nz, layers, ry = 0, { taper = 1, dark = null } = {}) {
    const out = [];
    const px = SACK.l * 0.93;
    const pz = SACK.w * 0.93;
    const ph = SACK.h * 0.8;
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    for (let l = 0; l < layers; l++) {
        const cut = Math.floor(l / 2) * taper;
        const mx = Math.max(1, nx - cut);
        const mz = Math.max(1, nz - cut);
        const top = l === layers - 1;
        const nextX = Math.max(1, nx - Math.floor((l + 1) / 2) * taper);
        const nextZ = Math.max(1, nz - Math.floor((l + 1) / 2) * taper);
        for (let i = 0; i < mx; i++) {
            for (let j = 0; j < mz; j++) {
                const rim = i === 0 || j === 0 || i === mx - 1 || j === mz - 1 || top || nextX < mx || nextZ < mz;
                if (!rim) continue;
                const shift = l % 2 ? 0.5 : 0;
                const ox = (i - (mx - 1) / 2 + (shift ? 0.18 : -0.08)) * px + (rnd() - 0.5) * 0.07;
                const oz = (j - (mz - 1) / 2) * pz + (rnd() - 0.5) * 0.05;
                const e = dark ? dark(cx + ox * c + oz * s, cz - ox * s + oz * c) : 1;
                out.push({
                    x: cx + ox * c + oz * s, y: y + SACK.h * 0.3 + l * ph, z: cz - ox * s + oz * c,
                    ry: ry + (rnd() - 0.5) * 0.14 + (rnd() < 0.5 ? Math.PI : 0),
                    rx: (rnd() - 0.5) * 0.07, rz: (rnd() - 0.5) * 0.08,
                    sx: 0.98 + rnd() * 0.08, sy: 0.9 + rnd() * 0.18, sz: 0.98 + rnd() * 0.08,
                    c: new THREE.Color(JUTE[Math.floor(rnd() * JUTE.length)]).multiplyScalar(e)
                });
            }
        }
    }
    return out;
}

const _m = new THREE.Matrix4();
/** Sacas em duas malhas: a fina perto do trilho da câmera, a leve no resto. `hero(x, z)` decide. */
export function placeSacks(ctx, list, hero) {
    const mat = sackMaterial();
    const fine = ctx.tier === 'low' ? [6, 4] : [8, 6];
    const groups = [[], []];
    for (const p of list) groups[hero(p.x, p.z) ? 0 : 1].push(p);
    groups.forEach((g, i) => {
        if (!g.length) return;
        const geo = i ? sackGeometry(ctx.tier === 'low' ? 4 : 5, ctx.tier === 'low' ? 2 : 3, { seed: 2 }) : sackGeometry(...fine, { seed: 1 });
        const im = new THREE.InstancedMesh(geo, mat, g.length);
        g.forEach((p, k) => { im.setMatrixAt(k, matrixOf(p, _m)); im.setColorAt(k, p.c); });
        im.castShadow = im.receiveShadow = true;
        im.computeBoundingSphere();
        im.name = `sacas-${i}`;
        ctx.scene.add(im);
    });
}

/**
 * Props fotogramétricos do Poly Haven com a malha reduzida (assets/props.bin, tests/santos-1908/props.mjs).
 * As texturas são as de labs/shared/assets/models.
 */
export async function loadProps(ctx) {
    const buf = await fetch(new URL('../assets/props.bin', import.meta.url)).then((r) => {
        if (!r.ok) throw new Error(`props.bin ${r.status}`);
        return r.arrayBuffer();
    });
    const len = new DataView(buf).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
    const at = 4 + len;
    const loader = new THREE.TextureLoader();
    const small = ctx.tier === 'low' ? '512/' : '';
    const out = {};
    for (const p of head) {
        const g = new THREE.BufferGeometry();
        const f = new Float32Array(buf.slice(at + p.v, at + p.v + p.n * 32));
        const ib = new THREE.InterleavedBuffer(f, 8);
        g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
        g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
        g.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 6));
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(at + p.i, at + p.i + p.m * 2)), 1));
        const tex = (kind, srgb) => {
            const t = loader.load(`${ASSET_BASE}models/${p.name}/textures/${small}${p.name}_${kind}_1k.jpg?v=1`);
            t.flipY = false;
            t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            t.anisotropy = 4;
            return t;
        };
        const arm = tex('arm', false);
        const mat = new THREE.MeshStandardMaterial({
            map: tex('diff', true), normalMap: tex('nor_gl', false), roughnessMap: arm, aoMap: arm, metalnessMap: arm, metalness: 1, roughness: 1
        });
        out[p.name] = { geometry: g, material: mat, size: p.size };
    }
    return out;
}

export function placeProps(ctx, prop, list, { name = 'prop' } = {}) {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(prop.geometry, prop.material, list.length);
    const c = new THREE.Color();
    list.forEach((p, i) => { im.setMatrixAt(i, matrixOf(p, _m)); im.setColorAt(i, c.set(p.c ?? 0xffffff)); });
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    im.name = name;
    ctx.scene.add(im);
    return im;
}
