/**
 * Marcos da orla de Santos, de oeste a leste:
 *   - Emissário / Parque Roberto Mário Santini — píer sobre o mar com juntas de dilatação,
 *     guarda-corpo marítimo de inox, arquibancada de surf, bowl de skate e a escultura
 *     vermelha de Tomie Ohtake (sombreamento contínuo ao longo da fita de aço + uplight noturno);
 *   - Praça das Bandeiras (Gonzaga) — 14 bandeiras reais em atlas vexilológico (Brasil, SP,
 *     Santos e estados) tremulando na brisa e Fonte 9 de Julho escalonada e iluminada;
 *   - Pinacoteca Benedicto Calixto — casarão eclético branco de 1900;
 *   - Basílica de Santo Antônio do Embaré — cantaria neogótica texturizada, rosácea de vitral
 *     translúcido iluminado por dentro à noite e adro escalonado;
 *   - Fonte do Sapo (Aparecida) — espelho d'água circular com jatos parabólicos;
 *   - Aquário Municipal e Museu de Pesca — Ponta da Praia;
 *   - Deck do Pescador — píer de ipê sobre estacas com quiosque de pesca iluminado;
 *   - Balsa Santos–Guarujá cruzando o estuário com esteira de Kelvin real no mar.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr } from '../../shared/gfx/textures.js';
import { applyWorldUV, seeded } from '../../shared/gfx/core.js';
import { wind } from '../../shared/gfx/flora.js';
import { createParticles } from '../../shared/gfx/particles.js';
import { ZONES, LAND_Y, PLATFORMS } from './config.js';
import { mosaicMaterial } from './terrain.js';
import { addStreetDetails } from './streets.js';
import { WASH_GLSL, surf, steel, glass, lit } from './batch.js';
import { night } from './lights.js';
import { P, instances, twoSided } from './props.js';

const WHITE = 0xf3f0e8;
const DARK = 0x2a2e33;

/** Pedra, reboco e pintura dos monumentos: recebem o refletor de piso à noite. */
const stone = (g, wash = 1, rough = 0.72) => surf(g, rough, 0, 0, wash);

/** Alvenaria texturizada dos marcos, um material para todos: cor por vértice + banho de luz. */
let masonry = null;
function masonryMaterial() {
    if (masonry) return masonry;
    masonry = pbr('plaster', { vertexColors: true, roughness: 0.82, normalScale: 0.4 });
    masonry.onBeforeCompile = (sh) => {
        sh.uniforms.uNight = night;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vWash;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vWash = vec2((modelMatrix * vec4(position, 1.0)).y - ${LAND_Y.toFixed(2)}, normal.y);`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\nuniform float uNight;\nvarying vec2 vWash;\n${WASH_GLSL}`)
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * orlaWash(vWash.x, vWash.y) * uNight;');
    };
    masonry.customProgramCacheKey = () => 'orlaMasonry';
    return masonry;
}

/** Tinta uniforme preservando UV (fundível com o resto da alvenaria). */
function tinted(g, color) {
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
}

function walls(geos) {
    const m = new THREE.Mesh(mergeGeometries(geos), masonryMaterial());
    geos.forEach((g) => g.dispose());
    m.castShadow = m.receiveShadow = true;
    return m;
}

function boxGeo(w, h, d, x, y, z, uvScale = 2) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    return applyWorldUV(g, uvScale);
}

/** Telhado de quatro águas indexado (fundível por material). */
function hipRoofGeo(w, d, h, x, y, z, overhang = 0.6) {
    const g = new THREE.BufferGeometry();
    const a = w / 2 + overhang;
    const b = d / 2 + overhang;
    const r = Math.max(0, a - b);
    const v = [
        [-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-r, h, 0], [r, h, 0]
    ];
    const tris = [[0, 4, 5], [0, 5, 1], [2, 5, 4], [2, 4, 3], [1, 5, 2], [3, 4, 0]];
    const pos = [];
    for (const t of tris) for (const i of t) pos.push(v[i][0] + x, v[i][1] + y, v[i][2] + z);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const idx = Uint16Array.from({ length: pos.length / 3 }, (_, i) => i);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    return applyWorldUV(g, 3);
}

/**
 * Fita de aço da escultura de Tomie Ohtake:
 * cada uma das 4 faces da seção retangular compartilha vértices ao longo da spline (160 divisões),
 * produzindo normais perfeitamente suaves na curvatura e arestas vivas nas quinas metálicas!
 */
function ribbonSculpture(points, width, thick) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
    const n = 160;
    const frames = curve.computeFrenetFrames(n, false);
    const pos = [];
    const idx = [];
    const v = new THREE.Vector3();

    // 4 faces longitudinais separadas ([c0, c1]) para aresta viva transversal + suavidade longitudinal
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let f = 0; f < 4; f++) {
        const [a0, b0] = corners[f];
        const [a1, b1] = corners[(f + 1) % 4];
        const base = pos.length / 3;
        for (let i = 0; i <= n; i++) {
            const u = i / n;
            const p = curve.getPointAt(u);
            const N = frames.normals[i];
            const Bn = frames.binormals[i];
            const w = width * (0.72 + 0.28 * Math.sin(u * Math.PI));
            v.copy(p).addScaledVector(Bn, a0 * w * 0.5).addScaledVector(N, b0 * thick * 0.5);
            pos.push(v.x, v.y, v.z);
            v.copy(p).addScaledVector(Bn, a1 * w * 0.5).addScaledVector(N, b1 * thick * 0.5);
            pos.push(v.x, v.y, v.z);
            if (i < n) {
                const o = base + i * 2;
                idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

/** Espelho d'água das fontes: lâmina quase especular, com luz submersa à noite. */
function basin(r, x, y, z) {
    const g = new THREE.CircleGeometry(r, 36);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    return lit(P.geo(g, 0x2c6670), 3.2, 0.05);
}

/** Atlas procedural 2×4 com 8 bandeiras reais (Brasil, São Paulo, Santos e estados) → 1 draw call! */
function flagAtlasTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const g = c.getContext('2d');
    const fw = 128;
    const fh = 128;

    const cell = (idx, fn) => {
        const ox = (idx % 4) * fw;
        const oy = Math.floor(idx / 4) * fh;
        g.save();
        g.translate(ox, oy);
        g.beginPath();
        g.rect(0, 0, fw, fh);
        g.clip();
        fn();
        // Sombra suave de trama têxtil nas bordas
        g.strokeStyle = 'rgba(0,0,0,0.08)';
        g.lineWidth = 2;
        g.strokeRect(0, 0, fw, fh);
        g.restore();
    };

    // 0: Brasil
    cell(0, () => {
        g.fillStyle = '#148842'; g.fillRect(0, 0, fw, fh);
        g.fillStyle = '#f4cb24';
        g.beginPath(); g.moveTo(fw * 0.5, 14); g.lineTo(fw - 12, fh * 0.5); g.lineTo(fw * 0.5, fh - 14); g.lineTo(12, fh * 0.5); g.closePath(); g.fill();
        g.fillStyle = '#163d8a';
        g.beginPath(); g.arc(fw * 0.5, fh * 0.5, 25, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#ffffff'; g.lineWidth = 4;
        g.beginPath(); g.arc(fw * 0.48, fh * 0.62, 28, -2.2, -0.75); g.stroke();
    });
    // 1: Estado de São Paulo
    cell(1, () => {
        for (let s = 0; s < 13; s++) {
            g.fillStyle = s % 2 === 0 ? '#1c1d20' : '#f4f2ec';
            g.fillRect(0, (s * fh) / 13, fw, fh / 13 + 1);
        }
        g.fillStyle = '#c92323'; g.fillRect(0, 0, 50, 48);
        g.fillStyle = '#f4f2ec'; g.beginPath(); g.arc(25, 24, 15, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#1e3c78'; g.beginPath(); g.arc(25, 24, 9, 0, Math.PI * 2); g.fill();
    });
    // 2: Cidade de Santos (branca e azul com brasão dourado/vermelho)
    cell(2, () => {
        g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, fw, fh);
        g.fillStyle = '#155999'; g.fillRect(0, 0, fw, 22); g.fillRect(0, fh - 22, fw, 22);
        g.fillStyle = '#c82824'; g.fillRect(fw * 0.5 - 16, fh * 0.5 - 20, 32, 36);
        g.fillStyle = '#e5b942'; g.fillRect(fw * 0.5 - 12, fh * 0.5 - 26, 24, 7);
    });
    // 3: Minas Gerais
    cell(3, () => {
        g.fillStyle = '#f5f3ed'; g.fillRect(0, 0, fw, fh);
        g.fillStyle = '#cc2222';
        g.beginPath(); g.moveTo(fw * 0.5, 26); g.lineTo(fw * 0.74, fh - 28); g.lineTo(fw * 0.26, fh - 28); g.closePath(); g.fill();
    });
    // 4: Bahia
    cell(4, () => {
        for (let s = 0; s < 4; s++) {
            g.fillStyle = s % 2 === 0 ? '#f4f2ec' : '#c92323';
            g.fillRect(0, (s * fh) / 4, fw, fh / 4 + 1);
        }
        g.fillStyle = '#183f8a'; g.fillRect(0, 0, 52, fh * 0.5);
        g.fillStyle = '#f4f2ec';
        g.beginPath(); g.moveTo(26, 12); g.lineTo(42, 48); g.lineTo(10, 48); g.closePath(); g.fill();
    });
    // 5: Paraná
    cell(5, () => {
        g.fillStyle = '#198744'; g.fillRect(0, 0, fw, fh);
        g.fillStyle = '#f4f2ec';
        g.beginPath(); g.moveTo(0, 14); g.lineTo(fw, fh - 40); g.lineTo(fw, fh - 14); g.lineTo(0, 40); g.closePath(); g.fill();
        g.fillStyle = '#1b559c'; g.beginPath(); g.arc(fw * 0.5, fh * 0.5, 20, 0, Math.PI * 2); g.fill();
    });
    // 6: Rio Grande do Sul
    cell(6, () => {
        g.fillStyle = '#198240'; g.fillRect(0, 0, fw, fh);
        g.fillStyle = '#cc2424';
        g.beginPath(); g.moveTo(fw, 0); g.lineTo(fw, fh * 0.65); g.lineTo(0, fh); g.lineTo(0, fh * 0.35); g.closePath(); g.fill();
        g.fillStyle = '#f0c420';
        g.beginPath(); g.moveTo(fw, fh * 0.55); g.lineTo(fw, fh); g.lineTo(0, fh); g.closePath(); g.fill();
        g.fillStyle = '#f5f3ed'; g.beginPath(); g.arc(fw * 0.5, fh * 0.5, 18, 0, Math.PI * 2); g.fill();
    });
    // 7: Santa Catarina
    cell(7, () => {
        g.fillStyle = '#cc2424'; g.fillRect(0, 0, fw, fh);
        g.fillStyle = '#f5f3ed'; g.fillRect(0, fh * 0.33, fw, fh * 0.34);
        g.fillStyle = '#1b8242';
        g.beginPath(); g.moveTo(fw * 0.5, 26); g.lineTo(fw * 0.72, fh * 0.5); g.lineTo(fw * 0.5, fh - 26); g.lineTo(fw * 0.28, fh * 0.5); g.closePath(); g.fill();
    });

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}

function flagMaterial(map) {
    const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.78 });
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uWindTime = wind.uWindTime;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 aFlagCell;\nvarying vec2 vFlagUv;\nuniform float uWindTime;')
            .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFlagUv = vec2((uv.x + aFlagCell.x) * 0.25, (uv.y + aFlagCell.y) * 0.5);')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                float fPh = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.9;
                float fW = uv.x;
                transformed.z += sin(uv.x * 7.0 - uWindTime * 5.0 + fPh) * 0.19 * fW
                    + sin(uv.x * 13.0 - uWindTime * 8.0 + fPh * 2.0) * 0.055 * fW;
                transformed.y += sin(uv.x * 5.0 - uWindTime * 4.0 + fPh) * 0.06 * fW - fW * fW * 0.11;`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vFlagUv;')
            .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vFlagUv);');
    };
    m.customProgramCacheKey = () => 'orlaFlagAtlasV2';
    return m;
}

export function createLandmarks(quality, batch) {
    const root = new THREE.Group();
    root.name = 'landmarks';
    const rnd = seeded(0x1a4d);
    const blockers = [];
    addStreetDetails(root, blockers, batch);
    const fountains = [];
    const roofTile = pbr('roofTile', { color: 0xd98a6c });
    const WARM_GLASS = 0x3c3128;
    const Y = LAND_Y;

    // =========================================================
    // Emissário / Parque Roberto Mário Santini
    // =========================================================
    {
        const pl = PLATFORMS[0];
        const cx = (pl.x0 + pl.x1) / 2;
        const w = pl.x1 - pl.x0;
        const len = pl.z1 - ZONES.wall;
        const deckMat = pbr('concrete', { color: 0xdad5cc, roughness: 0.84 });
        // Laje horizontal recebe sombra sem auto-projetar (evita shadow acne no pôr do sol!)
        const deckSlab = new THREE.Mesh(boxGeo(w, 0.56, len, cx, Y - 0.28, ZONES.wall + len / 2, 3), deckMat);
        deckSlab.castShadow = false;
        deckSlab.receiveShadow = true;
        root.add(deckSlab);

        // Plinto da escultura
        const parts = [stone(P.box(16, 0.34, 9.2, cx, Y + 0.17, 138, 0xaaa69c), 0.5, 0.9)];
        // Pilares marítimos com faixa escura de maré na base
        for (let z = ZONES.wall + 6; z < pl.z1; z += 12) {
            for (const s of [-0.38, 0.38]) {
                parts.push(
                    P.cyl(0.55, 0.6, 5.2, cx + s * w, Y - 2.9, z, 0xa8a8a0, 10),
                    P.cyl(0.6, 0.64, 2.4, cx + s * w, Y - 6.6, z, 0x4b4e48, 10)
                );
            }
        }
        // Guarda-corpo marítimo de inox (3 cabos horizontais + montantes)
        for (const s of [-1, 1]) {
            const x = cx + s * (w / 2 - 0.15);
            parts.push(
                steel(P.box(0.055, 0.055, len, x, Y + 1.06, ZONES.wall + len / 2, 0xd4d9de)),
                steel(P.box(0.03, 0.03, len, x, Y + 0.72, ZONES.wall + len / 2, 0xbec5cc)),
                steel(P.box(0.03, 0.03, len, x, Y + 0.38, ZONES.wall + len / 2, 0xbec5cc))
            );
            for (let z = ZONES.wall + 1; z < pl.z1; z += 2.4) {
                parts.push(steel(P.cyl(0.032, 0.036, 1.06, x, Y + 0.53, z, 0xc8cfd6, 6)));
            }
        }
        parts.push(
            steel(P.box(w, 0.055, 0.055, cx, Y + 1.06, pl.z1 - 0.15, 0xd4d9de)),
            steel(P.box(w, 0.03, 0.03, cx, Y + 0.72, pl.z1 - 0.15, 0xbec5cc)),
            steel(P.box(w, 0.03, 0.03, cx, Y + 0.38, pl.z1 - 0.15, 0xbec5cc))
        );
        for (let x = pl.x0 + 1.8; x < pl.x1 - 1; x += 2.4) {
            parts.push(steel(P.cyl(0.032, 0.036, 1.06, x, Y + 0.53, pl.z1 - 0.15, 0xc8cfd6, 6)));
        }

        // Bowl e pista de skate com coping metálico
        const bowl = new THREE.CylinderGeometry(4.2, 4.2, 14, 20, 1, true, Math.PI * 0.5, Math.PI);
        bowl.rotateZ(Math.PI / 2);
        bowl.rotateY(Math.PI / 2);
        bowl.scale(1, 0.42, 1);
        bowl.translate(cx - 6, Y + 1.78, 92);
        parts.push(...twoSided(P.geo(bowl, 0xbab6ae), 0.9));
        parts.push(
            P.box(14, 0.5, 0.45, cx - 6, Y + 0.25, 87.9, 0xccc8c0),
            P.box(14, 0.5, 0.45, cx - 6, Y + 0.25, 96.1, 0xccc8c0),
            steel(P.cyl(0.035, 0.035, 14, cx - 6, Y + 0.52, 88.1, 0xd8dde2, 6, 0, Math.PI / 2)),
            steel(P.cyl(0.035, 0.035, 14, cx - 6, Y + 0.52, 95.9, 0xd8dde2, 6, 0, Math.PI / 2))
        );
        parts.push(
            P.box(6, 0.08, 0.08, cx + 8, Y + 0.5, 100, DARK),
            P.cyl(0.04, 0.04, 0.5, cx + 5.4, Y + 0.25, 100, DARK, 6),
            P.cyl(0.04, 0.04, 0.5, cx + 10.6, Y + 0.25, 100, DARK, 6)
        );

        // Arquibancada vazada de madeira para observação do surf + bancos do mirante
        for (let step = 0; step < 3; step++) {
            const bx = pl.x0 + 2.4 + step * 0.92;
            const by = Y + 0.34 * (3 - step);
            parts.push(
                P.box(0.76, 0.08, 10.5, bx, by, 118, 0x94653d),
                P.box(0.10, by - Y, 0.12, bx, Y + (by - Y) * 0.5, 113.2, 0x485058),
                P.box(0.10, by - Y, 0.12, bx, Y + (by - Y) * 0.5, 122.8, 0x485058)
            );
        }
        for (let k = -1; k <= 1; k++) {
            parts.push(
                P.box(3.6, 0.38, 0.65, cx + k * 9, Y + 0.19, pl.z1 - 3.2, 0xd2cec4),
                P.box(3.6, 0.07, 0.68, cx + k * 9, Y + 0.41, pl.z1 - 3.2, 0x8a5b36)
            );
        }
        // Postes curvos marítimos do Emissário
        for (let z = ZONES.wall + 16; z < pl.z1 - 8; z += 26) {
            for (const s of [-1, 1]) {
                const px = cx + s * (w / 2 - 1.1);
                parts.push(
                    P.cyl(0.06, 0.09, 5.2, px, Y + 2.6, z, 0x485058, 8),
                    P.tube([[px, Y + 5.1, z], [px - s * 0.4, Y + 5.7, z], [px - s * 1.2, Y + 5.8, z]], 0.04, 0x485058)
                );
                parts.push(lit(P.sphere(0.16, px - s * 1.25, Y + 5.75, z, 0xfff5de), 12));
                batch.halos.push({ x: px - s * 1.25, y: Y + 5.75, z, s: 1.8 });
            }
        }
        // Escultura de Tomie Ohtake (aço naval vermelho acetinado, com refletor de piso)
        parts.push(surf(P.geo(ribbonSculpture([
            [-11, 0.2, 2], [-10, 7, 1], [-6, 13.5, -1], [0.5, 15.2, 0], [6.5, 11, 2], [8.5, 4.5, 1],
            [5, 1.2, -2.5], [-1, 3.6, -3], [-4.5, 8.2, -0.5], [-2, 11.2, 2.4], [2.5, 8.6, 3]
        ], 2.6, 0.18).translate(cx, Y + 0.3, 138), 0xc91914), 0.24, 0.12, 0, 1));
        for (const [dx, dz] of [[-6, 4], [0, 4.2], [6, 4], [-6, -4], [6, -4]]) {
            parts.push(P.box(0.34, 0.2, 0.26, cx + dx, Y + 0.42, 138 + dz, DARK), lit(P.box(0.26, 0.05, 0.18, cx + dx, Y + 0.53, 138 + dz, 0xfff0d8), 13));
        }
        batch.add(parts);
        blockers.push({ x: cx, z: 138, r: 3.4 });
    }

    // =========================================================
    // Deck do Pescador
    // =========================================================
    {
        const pl = PLATFORMS[1];
        const cx = (pl.x0 + pl.x1) / 2;
        const w = pl.x1 - pl.x0;
        const len = pl.z1 - ZONES.wall;
        // Tábuas horizontais do píer: sem auto-sombra para evitar listras rasantes
        const woodDeck = new THREE.Mesh(boxGeo(w, 0.22, len, cx, Y - 0.11, ZONES.wall + len / 2, 2.2), pbr('woodPlanks', { color: 0xc5b190 }));
        woodDeck.castShadow = false;
        woodDeck.receiveShadow = true;
        root.add(woodDeck);

        const parts = [];
        for (let z = ZONES.wall + 3; z < pl.z1; z += 5) {
            for (const s of [-0.42, 0.42]) {
                parts.push(
                    P.cyl(0.2, 0.22, 4.2, cx + s * w, Y - 2.3, z, 0x523f2e, 8),
                    P.cyl(0.22, 0.24, 2.2, cx + s * w, Y - 5.3, z, 0x2f332c, 8)
                );
            }
            parts.push(P.box(w, 0.3, 0.3, cx, Y - 0.38, z, 0x5a4634));
        }
        for (const s of [-1, 1]) {
            const x = cx + s * (w / 2 - 0.1);
            parts.push(
                P.box(0.11, 0.08, len, x, Y + 1.0, ZONES.wall + len / 2, 0x705a42),
                P.box(0.06, 0.06, len, x, Y + 0.52, ZONES.wall + len / 2, 0x705a42)
            );
            for (let z = ZONES.wall + 0.6; z < pl.z1; z += 2) {
                parts.push(P.box(0.1, 1.0, 0.1, x, Y + 0.5, z, 0x705a42));
            }
        }
        for (let z = ZONES.wall + 14; z < pl.z1 - 4; z += 20) {
            for (const s of [-1, 1]) {
                const lx = cx + s * (w / 2 - 0.12);
                parts.push(P.cyl(0.04, 0.05, 2.5, lx, Y + 2.2, z, 0x3b3530, 6));
                parts.push(lit(P.sphere(0.15, lx, Y + 3.5, z, 0xfff0d0), 11));
                batch.halos.push({ x: lx, y: Y + 3.5, z, s: 1.5 });
            }
        }
        parts.push(
            P.box(w, 0.08, 0.11, cx, Y + 1.0, pl.z1 - 0.1, 0x705a42),
            P.box(w, 0.06, 0.06, cx, Y + 0.52, pl.z1 - 0.1, 0x705a42)
        );
        // Quiosque de iscas e pesca
        parts.push(
            P.box(3.1, 2.35, 2.5, cx - 2.6, Y + 1.17, 62, 0xebe5d6),
            P.box(3.8, 0.16, 3.2, cx - 2.6, Y + 2.42, 62, 0x7d2f24),
            P.box(2.36, 1.12, 0.06, cx - 2.6, Y + 1.47, 60.72, 0x24343c),
            P.box(2.6, 0.09, 0.58, cx - 2.6, Y + 0.95, 60.58, 0x785238)
        );
        for (const dx of [-1.18, 0, 1.18]) parts.push(P.box(0.065, 1.16, 0.08, cx - 2.6 + dx, Y + 1.48, 60.68, WHITE));
        parts.push(P.box(0.05, 1.96, 0.94, cx - 1.04, Y + 1.0, 62, 0x315465));
        parts.push(
            batch.sign(256, 48, 2.7, 0.48, (g, w, h) => {
                g.fillStyle = '#165268';
                g.fillRect(0, 0, w, h);
                g.fillStyle = '#ffffff';
                g.font = 'bold 26px Arial, sans-serif';
                g.fillText('ISCAS E PESCA', w / 2, h / 2 + 1);
            }, { glow: 2.5 }).rotateY(Math.PI).translate(cx - 2.6, Y + 2.22, 60.38),
            lit(P.box(2.4, 0.04, 0.3, cx - 2.6, Y + 2.0, 60.62, 0xffe2b0), 7)
        );
        batch.add(parts);
        blockers.push({ x0: cx - 4.2, x1: cx - 1.0, z0: 60.5, z1: 63.5 });
    }

    // =========================================================
    // Praça das Bandeiras (Gonzaga) — Atlas de Bandeiras Reais + Fonte 9 de Julho
    // =========================================================
    {
        const cx = -104;
        const cz = 24;
        const plaza = new THREE.Mesh(new THREE.CircleGeometry(12.8, 44), mosaicMaterial().clone());
        plaza.rotation.x = -Math.PI / 2;
        plaza.position.set(cx, Y + 0.06, cz);
        plaza.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 25 / 5.4; });
        plaza.receiveShadow = true;
        plaza.material.polygonOffset = true;
        plaza.material.polygonOffsetFactor = -3;
        plaza.material.polygonOffsetUnits = -3;
        root.add(plaza);

        const parts = [];
        const flags = [];
        const cells = [];
        // Ordem cívica centralizada: Brasil, SP e Santos no centro do arco + estados
        const flagOrder = [5, 3, 4, 6, 7, 1, 0, 2, 1, 3, 5, 4, 7, 6];
        const n = 14;
        for (let k = 0; k < n; k++) {
            const a = Math.PI * 0.08 + (k / (n - 1)) * Math.PI * 0.84 + Math.PI;
            const x = cx + Math.cos(a) * 10.4;
            const z = cz - Math.sin(a) * 10.4;
            const isCenter = k === 6 || k === 7;
            const poleH = isCenter ? 11.6 : 10.5;
            parts.push(
                P.cyl(0.28, 0.34, 0.42, x, Y + 0.21, z, 0xd8d2c6, 10),
                steel(P.cyl(0.048, 0.088, poleH, x, Y + poleH / 2 + 0.3, z, 0xeeeeee, 8)),
                P.sphere(0.11, x, Y + poleH + 0.36, z, 0xd8b648)
            );
            flags.push({ x, y: Y + poleH - 0.55, z, ry: Math.PI * 0.5 });
            const fIdx = flagOrder[k % flagOrder.length];
            // Canvas linha 0 fica no topo (V alto = célula Y=1), linha 1 embaixo (V baixo = célula Y=0)
            cells.push(fIdx % 4, 1 - Math.floor(fIdx / 4));
        }

        // Fonte 9 de Julho escalonada (estilo Art Déco do Gonzaga)
        parts.push(
            P.cyl(4.1, 4.3, 0.14, cx, Y + 0.11, cz, 0xd6d0c4, 32),
            P.cyl(3.6, 3.8, 0.40, cx, Y + 0.26, cz, 0xe6e2d8, 32),
            P.cyl(1.65, 1.85, 0.32, cx, Y + 0.62, cz, 0xded9ce, 24),
            P.cyl(0.52, 0.68, 1.45, cx, Y + 1.25, cz, 0xd2cdc0, 14),
            P.cyl(1.15, 0.42, 0.22, cx, Y + 1.55, cz, 0xe4e0d6, 18),
            P.cyl(0.18, 0.34, 1.35, cx, Y + 2.3, cz, 0xc8c2b4, 10)
        );
        const rim = new THREE.TorusGeometry(3.58, 0.19, 8, 36);
        rim.rotateX(Math.PI / 2);
        rim.translate(cx, Y + 0.46, cz);
        parts.push(P.geo(rim, 0xeae6dc));

        batch.add(parts.map((g) => (g.attributes.aSurf ? g : stone(g, 0.55))));
        batch.add(basin(3.48, cx, Y + 0.43, cz));

        const flagGeo = new THREE.PlaneGeometry(2.55, 1.65, 14, 5);
        flagGeo.translate(1.275, 0, 0);
        flagGeo.setAttribute('aFlagCell', new THREE.InstancedBufferAttribute(new Float32Array(cells), 2));
        const fm = instances(flagGeo, flagMaterial(flagAtlasTexture()), flags);
        fm.frustumCulled = false;
        root.add(fm);

        fountains.push({ x: cx, y: Y + 1.65, z: cz, r: 3.3, h: 5.2, jets: 90 });
        blockers.push({ x: cx, z: cz, r: 4.3, h: 1.2 });
    }

    // =========================================================
    // Fonte do Sapo (Aparecida)
    // =========================================================
    {
        const cx = 175;
        const cz = 26;
        const parts = [];
        parts.push(
            P.cyl(8.8, 8.8, 0.06, cx, Y + 0.05, cz, 0xd8d2c4, 40),
            P.cyl(6.4, 6.6, 0.42, cx, Y + 0.22, cz, 0xe8e4da, 36),
            P.cyl(1.15, 1.5, 1.15, cx, Y + 0.86, cz, 0xc2bdb0, 16)
        );
        const rim = new THREE.TorusGeometry(6.35, 0.24, 8, 48);
        rim.rotateX(Math.PI / 2);
        rim.translate(cx, Y + 0.47, cz);
        parts.push(P.geo(rim, 0xebe7de));

        // Escultura do Sapo
        const G = 0x4b8838;
        parts.push(
            P.sphere(0.72, cx, Y + 1.86, cz - 0.1, G, 1.05, 0.72, 1.2, 14, 10),
            P.sphere(0.47, cx, Y + 2.13, cz + 0.62, G, 1.15, 0.7, 1.0, 14, 10)
        );
        for (const s of [-1, 1]) {
            parts.push(
                P.sphere(0.15, cx + s * 0.3, Y + 2.43, cz + 0.72, 0xebe2a4),
                P.sphere(0.07, cx + s * 0.32, Y + 2.46, cz + 0.84, 0x15150f),
                P.sphere(0.35, cx + s * 0.7, Y + 1.6, cz - 0.45, G, 0.8, 0.6, 1.3),
                P.sphere(0.22, cx + s * 0.6, Y + 1.5, cz + 0.7, G, 0.7, 0.5, 1.2)
            );
        }
        batch.add(parts.map((g) => (g.attributes.aSurf ? g : stone(g, 0.55))));
        batch.add(basin(6.1, cx, Y + 0.44, cz));

        fountains.push({ x: cx, y: Y + 2.2, z: cz + 0.9, r: 0.1, h: 3.4, jets: 60, forward: 2.4 });
        fountains.push({ x: cx, y: Y + 0.55, z: cz, r: 4.6, h: 2.6, jets: 120 });
        blockers.push({ x: cx, z: cz, r: 6.9, h: 1.4 });
    }

    // =========================================================
    // Pinacoteca Benedicto Calixto (casarão eclético de 1900)
    // =========================================================
    {
        const cx = -20;
        const z0 = ZONES.buildFront - 9;
        const g = new THREE.Group();
        const roofMesh = new THREE.Mesh(
            mergeGeometries([hipRoofGeo(24, 14, 4.2, 0, 9.4, -7), hipRoofGeo(8.4, 3.6, 2.6, 0, 10.6, 1.0, 0.4)]),
            roofTile
        );
        roofMesh.castShadow = true;
        g.add(walls([tinted(boxGeo(24, 9.4, 14, 0, 4.7, -7, 3), 0xf7f4ec), tinted(boxGeo(8.4, 10.6, 3, 0, 5.3, 1.0, 3), 0xfaf8f1)]), roofMesh);

        const parts = [];
        const pane = (fx, fy, z, w = 1.3, h = 2.6) => {
            parts.push(lit(P.box(w, h, 0.12, fx, fy, z, WARM_GLASS), 9, 0.12));
            parts.push(P.box(0.06, h, 0.05, fx, fy, z + 0.07, WHITE), P.box(w, 0.06, 0.05, fx, fy + h * 0.2, z + 0.07, WHITE));
        };
        const GREEN = 0x2c4b3b;
        for (const fy of [2.4, 6.6]) {
            for (const fx of [-9.6, -6.4, 6.4, 9.6]) {
                pane(fx, fy, 0.05);
                parts.push(
                    P.box(1.65, 0.24, 0.32, fx, fy + 1.45, 0.1, WHITE),
                    P.box(1.65, 0.18, 0.34, fx, fy - 1.4, 0.1, WHITE),
                    P.box(0.55, 2.6, 0.06, fx - 0.98, fy, 0.12, GREEN),
                    P.box(0.55, 2.6, 0.06, fx + 0.98, fy, 0.12, GREEN)
                );
            }
            for (const fx of [-2.4, 2.4]) {
                pane(fx, fy, 2.55);
                parts.push(P.box(1.65, 0.24, 0.32, fx, fy + 1.45, 2.6, WHITE));
            }
        }
        parts.push(P.box(1.9, 3.4, 0.14, 0, 1.7, 2.56, 0x4e3120));
        for (const fx of [-3.6, -1.2, 1.2, 3.6]) parts.push(P.cyl(0.2, 0.24, 4.2, fx, 2.1, 4.4, WHITE, 12));
        parts.push(P.box(9.4, 0.4, 2.6, 0, 4.4, 3.6, WHITE), P.box(9.6, 0.5, 2.9, 0, 0.25, 3.5, 0xded8ca));
        for (let k = -4; k <= 4; k++) parts.push(P.cyl(0.07, 0.09, 0.8, k * 1.0, 5.0, 4.75, WHITE, 6));
        parts.push(
            P.box(9.4, 0.14, 0.24, 0, 5.45, 4.75, WHITE),
            P.box(24.6, 0.45, 14.6, 0, 9.3, -7, WHITE),
            P.box(8.9, 0.45, 3.5, 0, 10.5, 1.0, WHITE)
        );
        for (const s of [-1, 1]) {
            parts.push(P.box(11, 0.7, 0.35, s * 8.6, 0.35, 8.2, WHITE));
            for (let k = 0; k < 10; k++) parts.push(P.box(0.05, 1.1, 0.05, s * (3.6 + k * 1.1), 1.25, 8.2, DARK));
            parts.push(P.box(11, 0.06, 0.06, s * 8.6, 1.75, 8.2, DARK), P.cyl(0.26, 0.26, 2.1, s * 2.9, 1.05, 8.2, WHITE, 8));
        }
        // balaústres no coroamento, cunhais e pinhas
        for (let k = -11; k <= 11; k++) if (Math.abs(k) > 4) parts.push(P.cyl(0.08, 0.12, 0.6, k * 1.04, 9.8, 0.12, WHITE, 6));
        for (const sx of [-1, 1]) {
            parts.push(P.box(7.4, 0.12, 0.3, sx * 8.2, 10.12, 0.12, WHITE), P.box(0.5, 9.2, 0.3, sx * 11.8, 4.7, 0.06, WHITE),
                P.box(0.45, 10.2, 0.26, sx * 4.0, 5.2, 2.56, WHITE), P.sphere(0.24, sx * 11.8, 10.5, 0.1, WHITE));
        }
        parts.push(P.box(24.3, 0.22, 0.22, 0, 4.75, 0.08, WHITE), P.box(8.6, 0.22, 0.22, 0, 4.75, 2.58, WHITE), P.box(24.2, 0.5, 14.2, 0, 0.25, -7, 0xc9c2b2));
        const at = [{ x: cx, y: Y, z: z0 }];
        batch.add(parts.map((p) => (p.attributes.aSurf ? p : stone(p, 1))), at);
        g.position.set(cx, Y, z0);
        root.add(g);
    }

    // =========================================================
    // Basílica de Santo Antônio do Embaré (neogótico com cantaria PBR + vitrais acesos à noite)
    // =========================================================
    {
        const cx = 86;
        const z0 = ZONES.buildFront - 4;
        const trim = 0xf4ecdc;
        const wall = 0xe4d9c5;
        const shaded = 0xb7a78f;
        const vitral = (geo, color = 0x4a3a30, glow = 9) => glassParts.push(lit(P.geo(geo, color), glow, 0.14));
        const g = new THREE.Group();
        const stoneParts = [];
        const glassParts = [];

        // Helper P.geo remove UV, então preservamos UV para trimStone
        const stonePiece = (geo, color) => {
            const n = geo.index ? geo.toNonIndexed() : geo;
            applyWorldUV(n, 3.2);
            const c = new THREE.Color(color);
            const cnt = n.attributes.position.count;
            const col = new Float32Array(cnt * 3);
            for (let i = 0; i < cnt; i++) {
                col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
            }
            n.setAttribute('color', new THREE.BufferAttribute(col, 3));
            if (!n.attributes.normal) n.computeVertexNormals();
            stoneParts.push(n);
        };

        const block = (x, y, z, w, h, d, color = trim, rx = 0, ry = 0, rz = 0) => {
            const bg = new THREE.BoxGeometry(w, h, d);
            if (rx || ry || rz) bg.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
            bg.translate(x, y, z);
            stonePiece(bg, color);
        };
        const archGeo = (x, base, z, width, height) => {
            const r = width / 2;
            const side = height - 1.6 * r;
            const s = new THREE.Shape();
            s.moveTo(-r, 0);
            s.lineTo(-r, side);
            s.quadraticCurveTo(-r, height - 0.8 * r, 0, height);
            s.quadraticCurveTo(r, height - 0.8 * r, r, side);
            s.lineTo(r, 0);
            s.closePath();
            return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 6 }).translate(x, base, z);
        };
        const opening = (x, y, z, w, h, isDoor = false) => {
            stonePiece(archGeo(x, y, z, w + 0.48, h + 0.46), trim);
            stonePiece(archGeo(x, y, z + 0.13, w + 0.23, h + 0.22), shaded);
            if (isDoor) {
                stonePiece(archGeo(x, y, z + 0.26, w, h), 0x4b2f20);
            } else {
                vitral(archGeo(x, y, z + 0.26, w, h));
            }
            block(x, y + h * 0.41, z + 0.40, 0.09, h * 0.82, 0.08, shaded);
            block(x, y, z + 0.18, w + 0.66, 0.16, 0.64);
        };
        const ring = (x, y, z, r, thickness, color) => {
            stonePiece(new THREE.TorusGeometry(r, thickness, 6, r > 1 ? 36 : 14).translate(x, y, z), color);
        };
        const cross = (x, y, z) => {
            block(x, y + 0.75, z, 0.14, 1.7, 0.14, 0xd8b264);
            block(x, y + 1.05, z, 1.05, 0.14, 0.14, 0xd8b264);
        };

        for (const [w, h, d, x, y, z] of [
            [15, 15.5, 37, 0, 7.75, -17], [25, 9.5, 29, 0, 4.75, -20],
            [6.2, 24.8, 8.6, -10, 12.4, -1.8], [6.2, 24.8, 8.6, 10, 12.4, -1.8]
        ]) stonePiece(new THREE.BoxGeometry(w, h, d).translate(x, y, z), wall);
        // fiadas de cantaria nas faces lisas da nave e das torres
        for (let k = 1; k < 7; k++) {
            block(0, k * 1.36, -20, 25.06, 0.05, 29.06, shaded);
            if (k > 1) for (const s of [-1, 1]) block(s * 10, 6.75 + k * 1.28, -1.8, 6.26, 0.05, 8.66, shaded);
        }

        const gable = new THREE.Shape();
        gable.moveTo(-7.5, 0); gable.lineTo(0, 7.5); gable.lineTo(7.5, 0); gable.closePath();
        stonePiece(new THREE.ExtrudeGeometry(gable, { depth: 37, bevelEnabled: false }).translate(0, 15.5, -35.5), 0xd9ccb6);

        for (const s of [-1, 1]) {
            block(s * 3.75, 19.35, -17, 10.95, 0.28, 37.7, 0x6d5a50, 0, 0, -s * Math.PI / 4);
            block(s * 3.75, 19.46, 1.93, 10.95, 0.42, 0.48, trim, 0, 0, -s * Math.PI / 4);
            const tx = s * 10;
            for (const height of [0.5, 6.75, 15.3, 17.2, 23.8, 24.7]) {
                block(tx, height, -1.8, 6.82, 0.32, 9.1);
                block(tx, height - 0.24, -1.8, 6.5, 0.15, 8.92, shaded);
            }
            for (const side of [-1, 1]) {
                const x = tx + 2.72 * side;
                block(x, 12.7, 2.72, 0.64, 25.4, 0.92);
                block(x, 4.4, 3.22, 0.83, 8.8, 0.4, 0xd8cab2);
                for (const z of [-5.68, 2.36]) {
                    stonePiece(new THREE.CylinderGeometry(0.52, 0.58, 2, 6).translate(x, 25.6, z), trim);
                    stonePiece(new THREE.CylinderGeometry(0.02, 0.66, 3.6, 6).translate(x, 28.4, z), 0xa8967f);
                }
                opening(tx + side * 0.94, 18.3, 2.5, 1.23, 4.55);
                opening(tx + side * 0.94, 8.1, 2.5, 1.16, 5.8);
            }
            opening(tx, 0.62, 2.5, 2.5, 4.97, true);
            stonePiece(new THREE.CylinderGeometry(0.08, 3.64, 12.4, 8).translate(tx, 31, -1.8), 0x8b7a6b);
            for (let j = 0; j < 8; j++) {
                const angle = j * Math.PI / 4;
                const curve = new THREE.CatmullRomCurve3([
                    new THREE.Vector3(tx + Math.sin(angle) * 3.65, 24.8, -1.8 + Math.cos(angle) * 3.65),
                    new THREE.Vector3(tx, 37.2, -1.8)
                ]);
                stonePiece(new THREE.TubeGeometry(curve, 6, 0.094, 5, false), trim);
            }
            cross(tx, 37.2, -1.8);
            for (let k = 0; k < 5; k++) {
                const z = -9 - k * 5.4;
                block(s * 12.74, 5.15, z, 1.1, 10.3, 1.1);
                glassParts.push(
                    lit(P.box(0.12, 5.1, 1.8, s * 12.54, 5, z + 2.7, 0x4a3a30), 9, 0.14),
                    lit(P.box(0.12, 3.8, 1.8, s * 7.54, 12.4, z + 2.7, 0x4a3a30), 9, 0.14)
                );
            }
        }
        // aberturas laterais das torres
        for (const s of [-1, 1]) for (const [y, h] of [[9.2, 4.6], [18.3, 4.4]]) for (const z of [-3.6, -0.2]) {
            const spin = (geo) => geo.rotateY(s * Math.PI / 2).translate(s * 13.1, y, z);
            stonePiece(spin(archGeo(0, 0, 0, 1.7, h + 0.4)), trim);
            stonePiece(spin(archGeo(0, 0, 0.08, 1.42, h + 0.2)), shaded);
            vitral(spin(archGeo(0, 0, 0.14, 1.2, h)));
        }
        cross(0, 23, 1.9);
        for (let j = -3; j <= 3; j++) opening(j * 1.69, 15.5, 1.5, 0.86, 4.35 - Math.abs(j) * 0.74);
        for (const x of [-4.35, 0, 4.35]) {
            opening(x, 0.74, 1.51, x ? 2.35 : 3.8, x ? 4.9 : 6.45, true);
            block(x, 0.37, 2, 4.5, 0.74, 1.4, shaded);
        }
        for (const x of [-5.66, -4.13, 4.13, 5.66]) opening(x, 8.14, 1.5, 0.84, 5.5);
        block(0, 7.82, 1.81, 14.3, 0.26, 1);
        block(0, 15.1, 1.81, 14.3, 0.28, 1);

        // Rosácea de vitral colorido + rendilhado gótico de pedra
        const roseDisc = new THREE.CylinderGeometry(2.96, 2.96, 0.25, 36);
        roseDisc.rotateX(Math.PI / 2);
        roseDisc.translate(0, 11.48, 1.58);
        vitral(roseDisc, 0x2c4b78, 6);
        for (const r of [0.53, 2.82, 3.02]) ring(0, 11.48, 1.84, r, 0.11, trim);
        for (let j = 0; j < 12; j++) {
            const a = j * Math.PI / 6;
            const dx = Math.sin(a);
            const dy = Math.cos(a);
            ring(dx * 2.12, 11.48 + dy * 2.12, 1.83, 0.52, 0.065, trim);
            const petal = new THREE.CylinderGeometry(0.42, 0.42, 0.22, 12);
            petal.rotateX(Math.PI / 2);
            petal.translate(dx * 2.12, 11.48 + dy * 2.12, 1.64);
            vitral(petal, j % 3 === 0 ? 0x9b2c38 : j % 3 === 1 ? 0xd4962a : 0x265894, 5);
            block(dx * 1.06, 11.48 + dy * 1.06, 1.82, 0.088, 1.13, 0.14, trim, 0, 0, -a);
        }
        for (let k = 0; k < 4; k++) block(0, 0.1 + k * 0.18, 4.58 - k * 0.55, 25 - k * 0.35, 0.2, 1.4, 0xc8beae);

        g.add(walls(stoneParts));
        g.position.set(cx, Y, z0);
        root.add(g);
        batch.add(glassParts, [{ x: cx, y: Y, z: z0 }]);
    }

    // =========================================================
    // Aquário Municipal + Museu de Pesca (Ponta da Praia)
    // =========================================================
    {
        const cx = 267;
        const cz = 22;
        const at = [{ x: cx, y: Y, z: cz }];
        const body = walls([
            tinted(boxGeo(34, 7.2, 15, 0, 3.6, 0, 3), 0xf6f4ee),
            tinted(boxGeo(12, 9.6, 9.6, 0, 4.8, 3.4, 3), 0xfaf9f5)
        ]);
        body.position.set(cx, Y, cz);
        root.add(body);

        // Corpo central avança até z = 8,2; a faixa azul corre só nas alas, sem coplanaridade
        const parts = [];
        const BAND = 0x1b7ab4;
        for (const s of [-1, 1]) {
            parts.push(P.box(11.1, 1.2, 0.18, s * 11.6, 6.15, 7.59, BAND), P.box(0.18, 1.2, 15.36, s * 17.09, 6.15, 0, BAND));
            for (let k = 0; k < 4; k++) {
                const x = s * (8 + k * 2.65);
                parts.push(P.box(2.3, 1.62, 0.1, x, 3.75, 7.53, WHITE), lit(P.box(2.1, 1.42, 0.08, x, 3.75, 7.57, 0x1d3b48), 5, 0.08));
                for (const dx of [-0.35, 0.35]) parts.push(P.box(0.05, 1.42, 0.05, x + dx, 3.75, 7.63, WHITE));
            }
        }
        parts.push(
            P.box(34.3, 1.2, 0.18, 0, 6.15, -7.59, BAND),
            P.box(34.6, 0.3, 15.6, 0, 7.3, 0, WHITE),
            P.box(12.5, 0.3, 10.1, 0, 9.7, 3.4, WHITE),
            P.box(34.3, 0.4, 15.3, 0, 0.2, 0, 0xb9b6ac)
        );
        for (let k = -3; k <= 3; k++) {
            const x = k * 1.22;
            parts.push(
                lit(P.box(1.19, 3.2, 0.12, x, 1.6, 8.24, k % 2 ? 0x2a4a58 : 0x233f4d), 4, 0.06),
                steel(P.box(0.065, 3.22, 0.11, x - 0.59, 1.61, 8.33, 0x94b0b5))
            );
        }
        parts.push(
            steel(P.box(8.56, 0.08, 0.12, 0, 2.42, 8.33, 0xc6d3d5)),
            P.box(11, 0.25, 3.6, 0, 3.6, 10.0, WHITE),
            P.box(11.04, 0.2, 0.08, 0, 3.6, 11.82, BAND),
            lit(P.box(9.6, 0.03, 2.4, 0, 3.46, 10.0, 0xffffff), 5),
            P.cyl(0.14, 0.14, 3.5, -4.8, 1.75, 11.3, 0xd8d8d8, 10),
            P.cyl(0.14, 0.14, 3.5, 4.8, 1.75, 11.3, 0xd8d8d8, 10)
        );
        for (let k = 0; k < 3; k++) parts.push(P.box(10.4 - k * 0.6, 0.14, 1.2, 0, 0.07 + k * 0.12, 12.2 - k * 0.42, 0xcfcac0));
        batch.add(parts.map((p) => (p.attributes.aSurf ? p : stone(p, 0.8))), at);
        batch.add(batch.sign(384, 64, 10.2, 1.7, (c, w, h) => {
            c.fillStyle = '#faf9f5';
            c.fillRect(0, 0, w, h);
            c.fillStyle = '#1868a2';
            c.font = 'bold 34px Arial, sans-serif';
            c.fillText('AQUÁRIO MUNICIPAL', w / 2, h / 2 + 2);
        }, { glow: 1.6 }).translate(0, 7.6, 8.23), at);
        // painéis de fauna marinha nas alas
        const mural = batch.sign(384, 72, 10.6, 1.98, (c, w, h) => {
            const gr = c.createLinearGradient(0, 0, 0, h);
            gr.addColorStop(0, '#4fb3cf');
            gr.addColorStop(1, '#115a86');
            c.fillStyle = gr;
            c.fillRect(0, 0, w, h);
            const r = seeded(77);
            c.strokeStyle = 'rgba(255,255,255,0.25)';
            c.lineWidth = 2;
            for (let k = 0; k < 6; k++) {
                c.beginPath();
                for (let x = 0; x <= w; x += 12) c.lineTo(x, 8 + k * 11 + Math.sin(x * 0.05 + k) * 4);
                c.stroke();
            }
            for (let k = 0; k < 15; k++) {
                const x = 16 + r() * (w - 32), y = 12 + r() * (h - 30), q = 5 + r() * 9, d = r() < 0.5 ? 1 : -1;
                c.fillStyle = ['#f3c443', '#e8703a', '#f4f1e6', '#1d3e5c'][k % 4];
                c.beginPath();
                c.ellipse(x, y, q, q * 0.46, 0, 0, 6.3);
                c.fill();
                c.beginPath();
                c.moveTo(x - d * q * 0.8, y);
                c.lineTo(x - d * q * 1.6, y - q * 0.5);
                c.lineTo(x - d * q * 1.6, y + q * 0.5);
                c.fill();
            }
            for (let x = 4; x < w; x += 15) {
                c.fillStyle = r() < 0.5 ? '#c8553d' : '#2f7d5b';
                c.beginPath();
                c.moveTo(x - 6, h);
                c.lineTo(x + r() * 6 - 3, h - 8 - r() * 16);
                c.lineTo(x + 6, h);
                c.fill();
            }
        }, { glow: 0.8 });
        for (const s of [-1, 1]) batch.add(mural.clone().translate(s * 11.7, 1.55, 7.53), at);
        blockers.push({ x0: cx - 17.6, x1: cx + 17.6, z0: cz - 8, z1: cz + 9.6 });

        // Museu de Pesca: casarão amarelo ocre com torreão
        const m = new THREE.Group();
        const mpRoofs = new THREE.Mesh(
            mergeGeometries([hipRoofGeo(26, 15, 4, 0, 11, -7.5), hipRoofGeo(6, 6, 3.4, 0, 16, -1.5, 0.4)]),
            roofTile
        );
        mpRoofs.castShadow = true;
        m.add(walls([tinted(boxGeo(26, 11, 15, 0, 5.5, -7.5, 3), 0xeac56a), tinted(boxGeo(6, 16, 6, 0, 8, -1.5, 3), 0xedca74)]), mpRoofs);

        const mp = [];
        for (const fy of [2.6, 7.2]) for (let k = 0; k < 7; k++) {
            const fx = -10.8 + k * 3.6;
            if (Math.abs(fx) < 3.4) continue;
            mp.push(
                lit(P.box(1.4, 2.6, 0.12, fx, fy, 0.05, WARM_GLASS), 7, 0.12), P.box(0.07, 2.6, 0.05, fx, fy, 0.12, WHITE), P.box(1.4, 0.07, 0.05, fx, fy + 0.5, 0.12, WHITE),
                P.box(1.8, 0.24, 0.3, fx, fy + 1.5, 0.1, WHITE),
                P.box(1.8, 0.2, 0.3, fx, fy - 1.42, 0.1, WHITE)
            );
        }
        mp.push(
            P.box(2.0, 3.6, 0.14, 0, 1.8, 1.55, 0x4a2f20),
            lit(P.box(1.3, 2.4, 0.12, 0, 7.4, 1.55, WARM_GLASS), 7, 0.12),
            lit(P.box(1.3, 2.0, 0.12, 0, 12.6, 1.55, WARM_GLASS), 7, 0.12),
            P.box(26.5, 0.45, 15.5, 0, 10.9, -7.5, WHITE),
            P.box(26.4, 0.3, 0.3, 0, 5.0, 0.1, WHITE)
        );
        for (const sx of [-1, 1]) mp.push(P.box(0.5, 10.6, 0.26, sx * 12.7, 5.3, 0.06, WHITE), P.box(0.4, 15.6, 0.22, sx * 2.8, 7.8, 1.54, WHITE));
        mp.push(P.box(6.5, 0.35, 6.5, 0, 15.9, -1.5, WHITE), P.box(26.3, 0.5, 15.3, 0, 0.25, -7.5, 0xb9b2a0));
        m.position.set(336, Y, ZONES.buildFront - 3);
        batch.add(mp.map((p) => (p.attributes.aSurf ? p : stone(p, 1))), [m.position]);
        root.add(m);
    }

    // =========================================================
    // Fontes (jatos parabólicos + spray) e Balsa Santos–Guarujá
    // =========================================================
    const streams = [];
    for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const path = [];
        for (let j = 0; j <= 10; j++) {
            const t = j / 10;
            const r = 0.45 + 2.65 * t;
            path.push([-104 + Math.cos(a) * r, Y + 1.55 - t + 4 * (i % 2 ? 1.2 : 2.25) * t * (1 - t), 24 + Math.sin(a) * r]);
        }
        streams.push(P.tube(path, 0.031, WHITE, 4));
    }
    const jetMat = new THREE.MeshStandardMaterial({
        color: 0xb7dfec, roughness: 0.14, transparent: true, opacity: 0.62, depthWrite: false
    });
    const jets = new THREE.Mesh(P.merge(streams), jetMat);
    root.add(jets);

    const emitters = [];
    for (const f of fountains) {
        const count = f.jets * (quality.id === 'low' ? 2 : 5);
        const e = createParticles({
            count,
            life: 2 * Math.sqrt(2 * f.h / 9.8),
            origin: new THREE.Vector3(f.x, f.y, f.z),
            spread: new THREE.Vector3(f.r, 0.02, f.r),
            velocity: new THREE.Vector3(0, Math.sqrt(2 * 9.8 * f.h), f.forward || 0),
            velocitySpread: new THREE.Vector3(0.35, 0.5, 0.35),
            accel: new THREE.Vector3(0, -9.8, 0),
            turbulence: 0.04,
            size: [0.08, 0.23], stretch: 1.5,
            color: 0xffffff,
            opacity: 0.6
        });
        root.add(e.mesh);
        emitters.push(e);
    }

    // Balsa Santos–Guarujá (Travessia Litorânea com rampas, cabine elevada e luzes de navegação)
    const ferry = new THREE.Group();
    {
        const parts = [
            P.box(13.2, 1.8, 44, 0, 0.3, 0, 0xf3f0e8),
            P.box(13.6, 0.6, 44.6, 0, -0.5, 0, 0x164a84),
            P.box(13.5, 0.32, 44.4, 0, 1.25, 0, 0x1e7a68),
            // Rampas de embarque articuladas nas duas pontas
            P.box(11.4, 0.18, 3.2, 0, 1.15, 23.4, 0x5c6268, 0, -0.18),
            P.box(11.4, 0.18, 3.2, 0, 1.15, -23.4, 0x5c6268, 0, 0.18),
            // Convés superior e cabine de comando central
            P.box(13.2, 0.26, 36, 0, 5.2, 0, 0xf3f0e8),
            P.box(4.4, 2.6, 6.4, 0, 6.6, 0, 0xf3f0e8),
            P.box(4.5, 0.9, 0.22, 0, 7.0, 3.25, 0x182834),
            P.box(4.5, 0.9, 0.22, 0, 7.0, -3.25, 0x182834),
            P.box(0.22, 0.9, 6.2, 2.22, 7.0, 0, 0x182834),
            P.box(0.22, 0.9, 6.2, -2.22, 7.0, 0, 0x182834),
            P.box(1.9, 2.2, 2.0, 0, 9.0, -1.1, 0x1e7a68),
            P.cyl(0.08, 0.1, 3.4, 0, 10.6, 0.6, 0xd8dde0, 6)
        ];
        for (const s of [-1, 1]) {
            parts.push(P.box(0.9, 1.1, 38, s * 6.1, 1.85, 0, 0xf3f0e8));
            for (let k = -3; k <= 3; k++) parts.push(P.cyl(0.14, 0.14, 3.6, s * 6.1, 3.35, k * 5.4, 0xd8d8d8, 6));
        }
        const CAR = [0xb23a2e, 0xe4e4e2, 0x283a4c, 0x8a8f96, 0x1f6a78, 0xf4f4f2];
        for (let r = 0; r < 2; r++) for (let k = -4; k <= 4; k++) {
            if (rnd() < 0.2) continue;
            const cx = -2.6 + r * 5.2;
            const cz = k * 4.6;
            const cc = rnd.pick(CAR);
            parts.push(
                P.box(1.78, 0.72, 4.1, cx, 1.66, cz, cc),
                P.box(1.52, 0.56, 2.2, cx, 2.24, cz - 0.15, 0x1c2832)
            );
        }
        parts.push(lit(P.box(10, 0.1, 30, 0, 5.02, 0, 0xfff0d0), 6), lit(P.sphere(0.26, 0, 12.3, 0.6, 0xfff0d0), 12));
        ferry.add(batch.solid(parts));
    }
    root.add(ferry);

    const waterTint = new THREE.Color();
    const ferryWake = { x: 366, z: -70, dir: Math.PI / 2 + 0.28, strength: 0 };

    return {
        root,
        blockers,
        ferryWake,
        update(t, dt, ctx) {
            for (const e of emitters) e.update(t);
            const cyc = (t / 95) % 1;
            let k;
            let moving = 0;
            let forward = 1;
            if (cyc < 0.4) { k = cyc / 0.4; moving = Math.sin(k * Math.PI); forward = 1; }
            else if (cyc < 0.5) { k = 1; moving = 0; }
            else if (cyc < 0.9) { k = 1 - (cyc - 0.5) / 0.4; moving = Math.sin((1 - k) * Math.PI); forward = -1; }
            else { k = 0; moving = 0; }

            const e = k * k * (3 - 2 * k);
            const fx = 366 + e * 92;
            const fz = -70 - e * 30;
            const yaw = Math.atan2(92, -30);
            ferry.position.set(fx, 0.9 + Math.sin(t * 0.8) * 0.06, fz);
            ferry.rotation.y = yaw;

            ferryWake.x = fx;
            ferryWake.z = fz;
            ferryWake.dir = forward > 0 ? yaw : yaw + Math.PI;
            ferryWake.strength = moving * 0.34;

            if (ctx?.sky) {
                waterTint.copy(ctx.sky.lightColor).multiplyScalar(ctx.sky.lightIntensity * 0.22).add(ctx.sky.zenithColor);
                for (const em of emitters) em.uniforms.uColor.value.copy(waterTint).multiplyScalar(1.3).addScalar(0.05);
            }
        },
        setNight(k) {
            jetMat.emissive.setRGB(0.10 * k, 0.48 * k, 0.76 * k);
        }
    };
}
