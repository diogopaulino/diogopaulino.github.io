/**
 * torre — a Torre Eiffel de 1901, barra a barra.
 *
 * Altura de 300 m até o topo da estrutura, base de 125 m, plataformas a 57,6 m, 115,7 m e 276,1 m.
 * O perfil externo segue a curva da torre real: meia-largura W(z) interpolada nos pontos medidos abaixo.
 * Cada perna é uma treliça de quatro montantes; acima da segunda plataforma as pernas se fundem.
 * Cor: a pintura de 1899 ia do amarelo-alaranjado na base ao amarelo-claro no topo, em cinco tons.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TORRE } from './config.js';

const PERFIL = [[0, 62.4], [12, 55.6], [24, 49.2], [36, 43.6], [48, 38.7], [57.6, 35.2], [70, 30.6], [85, 25.9], [100, 22.1], [115.7, 18.9], [130, 16.2], [150, 13.2], [175, 10.4], [200, 8.4], [225, 6.9], [250, 5.8], [276, 5.0]];
const PERNA = [[0, 25.6], [57.6, 15.6], [115.7, 10.6], [150, 9.8], [190, 9.2]];
const inter = (t, z) => { let i = 0; while (i < t.length - 2 && z > t[i + 1][0]) i++; const [a, x] = t[i], [b, y] = t[i + 1]; return x + (y - x) * (z - a) / (b - a); };
const W = (z) => inter(PERFIL, z);
const dentro = (z) => Math.max(0, W(z) - inter(PERNA, Math.min(190, z)));

export function criaTorre({ scene, tier }) {
    const barras = [];
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const barra = (a, b, w) => barras.push([a, b, w]);
    const fino = tier !== 'low';
    /** Viga em treliça: dois banzos e ziguezague, no plano dado pela normal n. */
    function viga(a, b, larg, w, n, passos = 0) {
        const d = new THREE.Vector3().subVectors(b, a), L = d.length();
        if (!fino || larg < 0.3) { barra(a, b, Math.max(w * 2.2, larg * 0.55)); return; }
        const l = new THREE.Vector3().crossVectors(d, n).normalize().multiplyScalar(larg / 2);
        const p = (t, s) => a.clone().addScaledVector(d, t).addScaledVector(l, s);
        barra(p(0, 1), p(1, 1), w); barra(p(0, -1), p(1, -1), w);
        const m = passos || Math.max(2, Math.round(L / (larg * 1.25)));
        for (let k = 0; k < m; k++) barra(p(k / m, k % 2 ? 1 : -1), p((k + 1) / m, k % 2 ? -1 : 1), w * 0.62);
    }
    /** Montante em caixão: quatro cantoneiras com ziguezague nas faces. */
    function caixao(a, b, lado, w) {
        if (!fino) { barra(a, b, lado); return; }
        const d = new THREE.Vector3().subVectors(b, a), L = d.length();
        const u = V(1, 0, 0).addScaledVector(d, -d.x / (L * L)).normalize(), v = new THREE.Vector3().crossVectors(d, u).normalize();
        const p = (t, s, q) => a.clone().addScaledVector(d, t).addScaledVector(u, s * lado / 2).addScaledVector(v, q * lado / 2);
        const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], m = Math.max(2, Math.round(L / (lado * 1.3)));
        for (let i = 0; i < 4; i++) {
            barra(p(0, ...c[i]), p(1, ...c[i]), w);
            const e = c[(i + 1) % 4];
            for (let k = 0; k < m; k++) barra(p(k / m, ...(k % 2 ? c[i] : e)), p((k + 1) / m, ...(k % 2 ? e : c[i])), w * 0.6);
        }
    }
    const andares = [0, 10.5, 21, 31.5, 41, 50, 57.6, 66, 75.5, 85.5, 95.5, 105.5, 115.7];
    const NOR = [V(0, 0, 1), V(1, 0, 0), V(0, 0, -1), V(-1, 0, 0)];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const c = (z) => { const o = W(z), i = dentro(z); return [V(sx * o, z, sz * o), V(sx * i, z, sz * o), V(sx * i, z, sz * i), V(sx * o, z, sz * i)]; };
        for (let k = 0; k < andares.length - 1; k++) {
            const A = c(andares[k]), B = c(andares[k + 1]), e = 1 - k / 26;
            for (let i = 0; i < 4; i++) {
                const j = (i + 1) % 4;
                caixao(A[i], B[i], 0.95 * e, 0.17);
                const n = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(A[j], A[i]), new THREE.Vector3().subVectors(B[i], A[i])).normalize();
                viga(A[i], B[j], 0.85 * e, 0.13, n); viga(A[j], B[i], 0.85 * e, 0.13, n);
                viga(B[i], B[j], 0.8 * e, 0.12, n);
                if (fino) { // contraventamento secundário no cruzamento
                    const m0 = A[i].clone().lerp(B[i], 0.5), m1 = A[j].clone().lerp(B[j], 0.5);
                    barra(m0, m1, 0.16);
                }
            }
        }
        // alvenaria das sapatas
    }
    // arcos ornamentais entre as pernas, até a primeira plataforma
    for (let f = 0; f < 4; f++) {
        const q = (x, y, o) => V(x, y, o).applyAxisAngle(V(0, 1, 0), f * Math.PI / 2);
        const m = 36, r0 = 37.4;
        const pt = (t, r, w) => { const x = -Math.cos(t) * r, y = 6 + Math.sin(t) * r * 1.07; return q(x, y, W(Math.min(57, y)) - 0.8 - w); };
        for (let k = 0; k < m; k++) {
            const a = Math.PI * k / m, b = Math.PI * (k + 1) / m;
            if (Math.sin((a + b) / 2) * r0 < 5) continue;
            for (const [r, w] of [[r0, 0.42], [r0 + 3.4, 0.36]]) { barra(pt(a, r, 0), pt(b, r, 0), w); barra(pt(a, r, 1.6), pt(b, r, 1.6), w * 0.8); }
            barra(pt(a, r0, 0), pt(a, r0 + 3.4, 0), 0.2);
            if (fino) { barra(pt(a, r0, 0), pt(b, r0 + 3.4, 0), 0.13); barra(pt(b, r0, 0), pt(a, r0 + 3.4, 0), 0.13); barra(pt(a, r0 + 3.4, 0), pt(a, r0 + 3.4, 1.6), 0.13); }
        }
        // treliça horizontal sob cada plataforma, com o guarda-corpo em arcadas
        for (const [z, h, saia, vaos] of [[57.6, 7.2, 1.5, 34], [115.7, 4.6, 1.9, 20]]) {
            const o = W(z) + saia, l = q(-o, z - h, o), r = q(o, z - h, o), L = q(-o, z, o), R = q(o, z, o);
            for (const [a, b] of [[l, r], [L, R]]) barra(a, b, 0.42);
            for (let k = 0; k < vaos; k++) {
                const a = k / vaos, b = (k + 1) / vaos;
                barra(l.clone().lerp(r, a), L.clone().lerp(R, b), 0.17); barra(l.clone().lerp(r, b), L.clone().lerp(R, a), 0.17); barra(l.clone().lerp(r, a), L.clone().lerp(R, a), 0.22);
                const g = q(-o + 2 * o * a, z + 4.2, o), g1 = q(-o + 2 * o * b, z + 4.2, o), p = q(-o + 2 * o * a, z, o);
                barra(p, g, 0.16); barra(g, g1, 0.3);
                if (fino) { const mei = q(-o + 2 * o * (a + b) / 2, z + 3.7, o), h1 = q(-o + 2 * o * a, z + 2.9, o), h2 = q(-o + 2 * o * b, z + 2.9, o); barra(h1, mei, 0.12); barra(mei, h2, 0.12); }
            }
            barra(q(-o, z + 1.1, o), q(o, z + 1.1, o), 0.1);
            if (fino) for (let k = 0; k < vaos * 5; k++) barra(q(-o + 2 * o * k / vaos / 5, z, o), q(-o + 2 * o * k / vaos / 5, z + 1.1, o), 0.05);
        }
    }
    // fuste: duas pernas por face que se fundem perto dos 190 m
    const N = 29, hs = Array.from({ length: N + 1 }, (_, k) => 115.7 + (276 - 115.7) * (1 - (1 - k / N) ** 1.18));
    for (let k = 0; k < N; k++) {
        const z0 = hs[k], z1 = hs[k + 1], o0 = W(z0), o1 = W(z1), i0 = dentro(z0), i1 = dentro(z1), e = 0.75 - 0.4 * k / N;
        for (let f = 0; f < 4; f++) {
            const q = (x, y, o) => V(x, y, o).applyAxisAngle(V(0, 1, 0), f * Math.PI / 2);
            caixao(q(-o0, z0, o0), q(-o1, z1, o1), e, 0.13);
            if (i0 > 0.9) {
                for (const s of [-1, 1]) {
                    caixao(q(s * i0, z0, o0), q(s * i1, z1, o1), e * 0.75, 0.11);
                    viga(q(s * o0, z0, o0), q(s * i1, z1, o1), e * 0.7, 0.1, NOR[f]); viga(q(s * i0, z0, o0), q(s * o1, z1, o1), e * 0.7, 0.1, NOR[f]);
                    viga(q(s * i1, z1, o1), q(s * o1, z1, o1), e * 0.6, 0.09, NOR[f]);
                }
                barra(q(-i1, z1, o1), q(i1, z1, o1), 0.2);
            } else {
                viga(q(-o0, z0, o0), q(o1, z1, o1), e * 0.85, 0.1, NOR[f]); viga(q(o0, z0, o0), q(-o1, z1, o1), e * 0.85, 0.1, NOR[f]);
                viga(q(-o1, z1, o1), q(o1, z1, o1), e * 0.7, 0.09, NOR[f]);
            }
        }
        // poço do elevador e escada em espiral
        if (fino) for (let j = 0; j < 4; j++) { const a = (k * 4 + j) * 0.9, b = a + 0.9, h = (t) => z0 + (z1 - z0) * t; barra(V(Math.cos(a) * 1.1, h(j / 4), Math.sin(a) * 1.1), V(Math.cos(b) * 1.1, h((j + 1) / 4), Math.sin(b) * 1.1), 0.12); }
        for (const s of [-1, 1]) barra(V(s * 1.6, z0, 0), V(s * 1.6, z1, 0), 0.22);
    }
    // topo: consolos, galeria envidraçada, terraço, arcos do campanário, farol e bandeira
    const topo = [];
    for (let f = 0; f < 4; f++) {
        const q = (x, y, o) => V(x, y, o).applyAxisAngle(V(0, 1, 0), f * Math.PI / 2);
        for (let k = 0; k <= 8; k++) { const x = -1 + k / 4; barra(q(x * 5, 270, 5), q(x * 8.1, 276.2, 8.1), 0.2); barra(q(x * 8.1, 276.2, 8.1), q(x * 8.1, 279.6, 8.1), 0.16); }
        barra(q(-8.2, 279.8, 8.2), q(8.2, 279.8, 8.2), 0.4); barra(q(-8.2, 276.2, 8.2), q(8.2, 276.2, 8.2), 0.5); barra(q(-7.4, 281.4, 7.4), q(7.4, 281.4, 7.4), 0.1);
        for (let k = 0; k < 10; k++) { const a = Math.PI / 2 * k / 10, b = Math.PI / 2 * (k + 1) / 10, p = (t) => V(Math.cos(t) * 6.4, 281 + Math.sin(t) * 11.5, 0).applyAxisAngle(V(0, 1, 0), f * Math.PI / 2 + Math.PI / 4); barra(p(a), p(b), 0.42); }
    }
    for (const [z, r] of [[292.5, 1.9], [296.5, 1.9]]) for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, b = a + Math.PI / 6; barra(V(Math.cos(a) * r, z, Math.sin(a) * r), V(Math.cos(b) * r, z, Math.sin(b) * r), 0.2); barra(V(Math.cos(a) * r, 292.5, Math.sin(a) * r), V(Math.cos(a) * r, 296.5, Math.sin(a) * r), 0.13); }
    barra(V(0, 298, 0), V(0, 312, 0), 0.22);

    // as peças grossas vêm primeiro: de longe desenha-se só o começo da lista
    barras.sort((p, q) => q[2] * q[0].distanceTo(q[1]) - p[2] * p[0].distanceTo(p[1]));
    const box = new THREE.BoxGeometry(1, 1, 1);
    const idx = Array.from(box.index.array).slice(0, 12).concat(Array.from(box.index.array).slice(24)); // sem as tampas ±y
    box.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.25, envMapIntensity: 0.9 });
    const tinta = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vZ; varying vec3 vP;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 pT = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\npT = instanceMatrix * pT;\n#endif\nvZ = pT.y; vP = pT.xyz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vZ; varying vec3 vP;').replace('#include <map_fragment>', `
            vec3 bx = vec3(0.30, 0.135, 0.040), al = vec3(0.40, 0.265, 0.095);
            float f = floor(clamp(vZ / 300.0, 0.0, 0.999) * 5.0) / 4.0;
            float g = fract(sin(dot(floor(vP * 1.7), vec3(12.9, 78.2, 37.7))) * 43758.5);
            diffuseColor.rgb = mix(bx, al, f) * (0.80 + 0.28 * g);`);
    };
    mat.onBeforeCompile = tinta;
    const m = new THREE.InstancedMesh(box, mat, barras.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), Y = V(0, 1, 0);
    barras.forEach(([a, b, w], i) => {
        D.subVectors(b, a);
        const L = D.length();
        M.compose(C.addVectors(a, b).multiplyScalar(0.5), Q.setFromUnitVectors(Y, D.divideScalar(L)), S.set(w, L + w * 0.5, w));
        m.setMatrixAt(i, M);
    });
    m.castShadow = m.receiveShadow = true;
    m.computeBoundingSphere();
    m.name = 'torre';
    const g = new THREE.Group();
    g.position.set(TORRE.x, TORRE.chao, TORRE.z);
    g.rotation.y = -Math.PI / 4 - 0.02; // as faces olham para o Trocadéro e o Champ de Mars, a noroeste e sudeste
    g.add(m);
    // cheios: pisos, sapatas, pavilhões da 1ª plataforma, galeria envidraçada e farol
    const solido = (geo, cor, y, op = {}) => { const o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cor, roughness: 0.7, envMapIntensity: 0.8, ...op })); o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const piso = (o, i, y, e) => { const s = new THREE.Shape([[-o, -o], [o, -o], [o, o], [-o, o]].map((p) => new THREE.Vector2(...p))); if (i) s.holes.push(new THREE.Path([[-i, -i], [-i, i], [i, i], [i, -i]].map((p) => new THREE.Vector2(...p)))); return solido(new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: false }).rotateX(-Math.PI / 2), 0x7d5a30, y); };
    piso(W(57.6) + 1.5, 13, 57, 0.6); piso(W(115.7) + 1.9, 0, 115.2, 0.5); piso(8.2, 0, 276, 0.4); piso(7.6, 0, 279.8, 0.3);
    solido(new THREE.BoxGeometry(14.6, 3.1, 14.6), 0x1b2226, 278, { roughness: 0.12, metalness: 0.3 });
    solido(new THREE.CylinderGeometry(1.6, 1.6, 3.6, 16), 0xc9d6d8, 294.5, { roughness: 0.08, metalness: 0.2 });
    solido(new THREE.SphereGeometry(2, 20, 10, 0, 6.2832, 0, 1.5708), 0x9a7a45, 296.5);
    for (const [x, z, r] of [[0, 25, 0], [25, 0, 1], [0, -25, 0], [-25, 0, 1]]) { const p = solido(new THREE.BoxGeometry(24, 5.4, 11), 0xa8793f, 60.4); p.position.x = x; p.position.z = z; p.rotation.y = r * Math.PI / 2; const t = solido(new THREE.CylinderGeometry(6.4, 6.4, 24, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), 0x6e7378, 63.1, { metalness: 0.4 }); t.scale.y = 0.45; t.position.x = x; t.position.z = z; t.rotation.y = r * Math.PI / 2; }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const [a, b] of [[62.4, 62.4], [36.8, 62.4], [62.4, 36.8], [36.8, 36.8]]) { const s = solido(new THREE.CylinderGeometry(3.1, 4.6, 5.2, 4).rotateY(Math.PI / 4), 0xb9a988, 0.6); s.position.x = sx * a; s.position.z = sz * b; }
    // tudo o que é fosco e parado vira uma malha só
    g.updateMatrixWorld(true);
    const juntos = g.children.filter((o) => o !== m && o.material.roughness > 0.5), inv = g.matrixWorld.clone().invert();
    const fundido = mergeGeometries(juntos.map((o) => {
        const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)), c = o.material.color, n = q.attributes.position.count;
        q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
        q.deleteAttribute('uv');
        return q;
    }));
    g.remove(...juntos);
    const cheios = new THREE.Mesh(fundido, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMapIntensity: 0.8 }));
    cheios.name = 'torre-cheios'; cheios.castShadow = cheios.receiveShadow = true;
    g.add(cheios);
    // bandeira tricolor
    const pano = new THREE.PlaneGeometry(9, 6, 18, 6).translate(4.5, 0, 0);
    const mb = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
    const tempo = { value: 0 };
    mb.onBeforeCompile = (s) => {
        s.uniforms.uT = tempo;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec2 vB;').replace('#include <begin_vertex>', 'vB = uv; vec3 transformed = position; transformed.z += sin(position.x * 0.95 - uT * 6.0) * 0.09 * position.x; transformed.y -= position.x * 0.06;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <map_fragment>', 'diffuseColor.rgb = vB.x < 0.333 ? vec3(0.02, 0.045, 0.20) : vB.x < 0.667 ? vec3(0.78) : vec3(0.52, 0.02, 0.03);');
    };
    const flag = new THREE.Mesh(pano, mb);
    flag.position.y = 308.8;
    flag.rotation.y = Math.PI / 4 - 0.67; // sopra para nordeste
    g.add(flag);
    scene.add(g);
    return {
        grupo: g, barras: barras.length,
        update(t, cam) {
            tempo.value = t;
            const d = cam ? Math.hypot(cam.x - TORRE.x, cam.z - TORRE.z) : 0;
            m.count = Math.ceil(barras.length * (d < 900 ? 1 : d < 2200 ? 0.55 : 0.22));
        }
    };
}

/** Folga entre um ponto e a estrutura, em metros (negativa = dentro), para a colisão do balão. */
export function folgaTorre(x, y, z) {
    const h = y - TORRE.chao, a = Math.PI / 4 + 0.02;
    const c = Math.cos(a), s = Math.sin(a), dx = x - TORRE.x, dz = z - TORRE.z;
    const u = Math.abs(dx * c - dz * s), v = Math.abs(dx * s + dz * c);
    const w = h < 276 ? W(Math.max(0, h)) : h < 282 ? 8.4 : h < 298 ? 4 : 0.4;
    const fora = Math.max(u, v) - w;
    return h > 312 ? Math.max(fora, h - 312) : fora;
}
