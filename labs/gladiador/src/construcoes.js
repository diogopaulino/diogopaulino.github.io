/**
 * Gladiador · o que os romanos deixaram à beira da estrada:
 * miliários, sepulcro redondo, ponte em arco, muros de pedra seca e a casa rústica no alto.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyWorldUV, noise2, seeded, smoothstep, TAU } from '../../shared/gfx/core.js';
import { loadModel, pbrMaterial } from '../../shared/gfx/assets.js';
import { altura, eixo, MEIA_PISTA, perfil, PONTE, RIO, rumo, tabuleiro } from './caminho.js';
import { conjunto } from './texturas.js';

const limpa = g => {
    const q = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    return q;
};
const junta = lista => mergeGeometries(lista.map(limpa));
const caixa = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    return g.translate(x, y, z);
};

/** Quebra a regularidade: empurra os vértices pela posição, sem abrir fendas. */
function gasta(g, f, freq = 3) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const n = (a, s) => noise2(x * freq + a * 7.1 + 50, (y + z * 1.7) * freq + 50, 0, s) - 0.5;
        p.setXYZ(i, x + n(1, 3) * f, y + n(2, 5) * f, z + n(3, 7) * f);
    }
    g.computeVertexNormals();
    return g;
}

function malha(g, m, sombra = true) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = sombra;
    o.receiveShadow = true;
    return o;
}

function pedra(nome, cor, normal = 1) {
    const s = conjunto(nome);
    const m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.arm, color: cor });
    m.normalScale.setScalar(normal);
    return m;
}

/** Letras gravadas: escuras no fundo, com relevo pelo mapa de altura. */
function inscricao(linhas, { w = 512, h = 512, corpo = 74, tinta = 'rgba(122,30,16,.85)' } = {}) {
    const faz = relevo => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const x = c.getContext('2d');
        x.fillStyle = relevo ? '#fff' : 'rgba(0,0,0,0)';
        x.fillRect(0, 0, w, h);
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillStyle = relevo ? '#000' : tinta;
        linhas.forEach((l, i) => {
            const t = Array.isArray(l) ? l[1] : corpo;
            x.font = `600 ${t}px Cinzel, "Times New Roman", serif`;
            x.fillText(Array.isArray(l) ? l[0] : l, w / 2, h * (i + 0.6) / (linhas.length + 0.2), w * 0.94);
        });
        const t = new THREE.CanvasTexture(c);
        t.anisotropy = 8;
        if (!relevo) t.colorSpace = THREE.SRGBColorSpace;
        return t;
    };
    return { map: faz(false), bumpMap: faz(true) };
}

const materialLetra = i => new THREE.MeshStandardMaterial({ ...i, bumpScale: 2.5, transparent: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });

/** Miliário: coluna de travertino com a distância contada desde Roma. */
function miliario(linhas, material) {
    const g = new THREE.Group();
    const pts = [[0.0001, 1.96], [0.16, 1.95], [0.255, 1.91], [0.275, 1.86], [0.28, 1.2], [0.295, 0.42], [0.30, 0.40]];
    const col = gasta(new THREE.LatheGeometry(pts.reverse().map(([r, y]) => new THREE.Vector2(r, y)), 40), 0.018, 5);
    const uv = col.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * 1.6);
    g.add(malha(junta([col, gasta(new THREE.BoxGeometry(0.74, 0.55, 0.74, 5, 4, 5).translate(0, 0.14, 0), 0.03, 4)]), material));
    const letra = new THREE.Mesh(new THREE.CylinderGeometry(0.289, 0.296, 1.05, 24, 1, true, -0.95, 1.9).translate(0, 1.18, 0), materialLetra(inscricao(linhas)));
    letra.receiveShadow = true;
    g.add(letra);
    return g;
}

/** Sepulcro redondo com pódio quadrado, friso e tufos na cúpula de terra. */
function sepulcro(travertino, tijolo) {
    const g = new THREE.Group();
    const pod = gasta(new THREE.BoxGeometry(7.4, 1.9, 7.4, 18, 5, 18).translate(0, 0.75, 0), 0.07, 1.4);
    const perfilT = [[3.05, 1.7], [3.05, 1.95], [2.92, 2.05], [2.90, 4.6], [3.02, 4.68], [3.14, 4.95], [3.16, 5.15], [2.95, 5.2]];
    const tambor = gasta(new THREE.LatheGeometry(perfilT.map(([r, y]) => new THREE.Vector2(r, y)), 72), 0.05, 1.2);
    // blocos do topo que já caíram deixam o coroamento irregular
    const rnd = seeded(12);
    const ameias = [];
    for (let i = 0; i < 22; i++) {
        if (rnd() < 0.42) continue;
        const a = i / 22 * TAU;
        const h = rnd.range(0.35, 0.72);
        ameias.push(gasta(new THREE.BoxGeometry(0.72, h, 0.42, 4, 3, 3), 0.06, 3).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * 2.92, 5.18 + h / 2, Math.sin(a) * 2.92));
    }
    const pedraG = junta([pod, tambor, ...ameias]);
    applyWorldUV(pedraG, 2.6);
    g.add(malha(pedraG, travertino));
    const nucleo = gasta(new THREE.SphereGeometry(2.85, 30, 10, 0, TAU, 0, Math.PI / 2).scale(1, 0.42, 1).translate(0, 5.05, 0), 0.25, 1.6);
    applyWorldUV(nucleo, 1.8);
    g.add(malha(nucleo, tijolo));
    const placa = junta([caixa(2.3, 1.25, 0.14, 0, 1.02, 3.74)]);
    applyWorldUV(placa, 1.4);
    g.add(malha(placa, travertino));
    const letra = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.05).translate(0, 1.03, 3.825), materialLetra(inscricao([['LARTHIA · VETTIA', 82], ['VIXIT · ANNIS · LXI', 62], ['SISTE · VIATOR', 62]], { w: 1024, h: 512 })));
    g.add(letra);
    for (let i = 0; i < 9; i++) {
        const a = rnd() * TAU;
        const r = rnd.range(4.6, 7.2);
        const s = rnd.range(0.25, 0.6);
        const b = gasta(new THREE.BoxGeometry(s * 1.6, s, s, 4, 3, 3), 0.12 * s, 5);
        applyWorldUV(b, 1.4);
        const m = malha(b, travertino);
        m.position.set(Math.cos(a) * r, s * 0.2, Math.sin(a) * r);
        m.rotation.set(rnd.range(-0.3, 0.3), rnd() * 6, rnd.range(-0.3, 0.3));
        g.add(m);
    }
    return g;
}

/**
 * Ponte de um arco abatido: vão s = 7,2 m, flecha f = 1,9 m, raio R = (s²/4 + f²) / 2f = 4,36 m.
 * Aduelas salientes nas faces e parapeito de lajes.
 */
function ponte(material) {
    const g = new THREE.Group();
    const meio = 3.6;
    const flecha = 1.9;
    const R = (meio * meio + flecha * flecha) / (2 * flecha);
    const yc = -0.42 - R;
    const abre = Math.asin(meio / R);
    const nasce = yc + R * Math.cos(abre);
    const L = PONTE.z1 - PONTE.z0;
    const topo = z => tabuleiro(RIO + z) - 0.09;
    const contorno = new THREE.Shape();
    contorno.moveTo(-L / 2, -5.4);
    contorno.lineTo(-meio, -5.4);
    contorno.lineTo(-meio, nasce);
    contorno.absarc(0, yc, R, Math.PI / 2 + abre, Math.PI / 2 - abre, true);
    contorno.lineTo(meio, -5.4);
    contorno.lineTo(L / 2, -5.4);
    for (let i = 0; i <= 28; i++) contorno.lineTo(L / 2 - i / 28 * L, topo(L / 2 - i / 28 * L));
    const largura = 5.3;
    const corpo = new THREE.ExtrudeGeometry(contorno, { depth: largura, bevelEnabled: false, curveSegments: 26 });
    corpo.rotateY(-Math.PI / 2).translate(largura / 2, 0, 0);
    const pecas = [corpo];
    // aduelas
    const n = 19;
    for (const lado of [-1, 1]) {
        for (let i = 0; i < n; i++) {
            const a = ((i + 0.5) / n * 2 - 1) * abre;
            const h = i === (n - 1) / 2 ? 0.66 : 0.52;
            pecas.push(gasta(new THREE.BoxGeometry(0.20, h, 2 * abre * (R + 0.25) / n - 0.025, 1, 2, 2), 0.02, 4).translate(0, R + h / 2 - 0.02, 0).rotateX(a).translate(lado * (largura / 2 + 0.03), yc, 0));
        }
        // parapeito em lajes que acompanham o lombo
        // A argamassa recuada fecha as juntas contra a luz do céu.
        for (let z = -L / 2 + 0.48; z < L / 2 - 0.5; z += 0.68) {
            pecas.push(caixa(0.18, 0.50, 0.71, lado * (largura / 2 - 0.17), topo(z) + 0.2, z));
        }
        for (let z = -L / 2 + 0.5; z < L / 2 - 0.4; z += 1.24) {
            const h = 0.66 + noise2(z * 3, lado * 5, 0, 4) * 0.10;
            const inc = Math.atan((topo(z + 0.3) - topo(z - 0.3)) / 0.6);
            pecas.push(gasta(new THREE.BoxGeometry(0.34, h, 1.20, 3, 3, 5), 0.035, 3).rotateX(-inc).translate(lado * (largura / 2 - 0.17), topo(z) + h / 2, z));
        }
    }
    const geo = junta(pecas);
    applyWorldUV(geo, 2.1);
    g.add(malha(geo, material));
    // pegões de margem
    const alas = [];
    for (const s of [-1, 1]) for (const l of [-1, 1]) alas.push(gasta(new THREE.BoxGeometry(1.1, 3.6, 4.6, 5, 8, 10), 0.10, 1.8).rotateY(l * s * 0.42).translate(l * 3.0, -2.6, s * 7.4));
    const a = junta(alas);
    applyWorldUV(a, 2.1);
    g.add(malha(a, material));
    g.position.set(eixo(RIO), 0, RIO);
    g.rotation.y = rumo(RIO);
    return g;
}

/** Muro de pedra seca que acompanha o terreno, um bloco irregular por pedra. */
function muros(material, simples) {
    const rnd = seeded(321);
    const trechos = [];
    const g = new THREE.Group();
    for (const [z0, z1, d] of [[606, 742, -4.7], [606, 690, 4.7], [698, 770, 4.7], [828, 890, 5.2], [776, 842, -5.2]]) {
        for (let za = z0; za < z1; za += 24) {
            const pecas = [];
            for (let z = za; z < Math.min(z1, za + 24);) {
                const w = rnd.range(0.34, 0.68);
                const alto = 0.82 + (noise2(z * 0.35, d, 0, 5) - 0.5) * 0.42;
                const x = eixo(z) + d;
                const y0 = altura(x, z) - 0.1;
                const ry = rumo(z);
                let y = 0;
                while (y < alto) {
                    const h = rnd.range(0.13, 0.24);
                    const ww = w * rnd.range(0.88, 1.05);
                    const b = new THREE.BoxGeometry(0.46 - y * 0.10 + rnd.range(-0.03, 0.05), h * 1.02, ww, simples ? 1 : 2, simples ? 1 : 2, simples ? 1 : 2);
                    if (!simples) {
                        const p = b.attributes.position;
                        // arredonda as quinas puxando o vértice para o centro
                        for (let i = 0; i < p.count; i++) {
                            const e = Math.abs(p.getX(i)) / 0.23 + Math.abs(p.getY(i)) / (h / 2) + Math.abs(p.getZ(i)) / (ww / 2);
                            const k = 1 - 0.07 * smoothstep(1.7, 3, e);
                            p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
                        }
                        gasta(b, 0.045, 6 + rnd());
                    }
                    b.rotateY(ry + rnd.range(-0.05, 0.05)).rotateX(rnd.range(-0.03, 0.03)).translate(x + rnd.range(-0.02, 0.02), y0 + y + h / 2, z + w / 2 + (rnd() - 0.5) * 0.12);
                    pecas.push(b);
                    y += h;
                }
                z += w;
            }
            const m = junta(pecas);
            applyWorldUV(m, 1.5);
            const o = malha(m, material);
            g.add(o);
            trechos.push(o);
        }
    }
    return g;
}

/** Telhado de duas águas com tégulas e ímbrices em relevo. */
function telhado(w, d, alt, material, simples) {
    const g = new THREE.Group();
    const inc = Math.atan(alt / (d / 2));
    const comp = Math.hypot(alt, d / 2) + 0.45;
    const pecas = [];
    for (const s of [-1, 1]) {
        const laje = new THREE.BoxGeometry(w + 0.7, 0.10, comp);
        laje.translate(0, 0, comp / 2 - 0.02).rotateX(inc);
        const uv = laje.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2.2, uv.getY(i) * comp / 2.2);
        if (s < 0) laje.rotateY(Math.PI);
        pecas.push(laje);
        const n = Math.round((w + 0.7) / 0.34);
        const fiadas = simples ? 1 : Math.round(comp / 0.46);
        for (let i = 0; i <= n; i++) {
            for (let f = 0; f < fiadas; f++) {
                const c = comp / fiadas;
                const t = new THREE.CylinderGeometry(0.085, 0.10, c * 1.06, 7, 1, true, -Math.PI / 2, Math.PI);
                const u = t.attributes.uv;
                for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * 0.15 + (i * 0.37 + f * 0.23) % 1, u.getY(k) * 0.24 + f * 0.24);
                t.rotateX(-Math.PI / 2).rotateZ(Math.PI).scale(1, -1, 1);
                const p = t.attributes.position;
                for (let k = 0; k < p.count; k++) p.setY(k, Math.abs(p.getY(k)));
                t.computeVertexNormals();
                t.translate(-(w + 0.7) / 2 + i * (w + 0.7) / n, 0.045 + ((i * 7 + f * 3) % 5) * 0.004, (f + 0.5) * c - 0.02).rotateX(inc);
                if (s < 0) t.rotateY(Math.PI);
                pecas.push(t);
            }
        }
    }
    const cume = new THREE.CylinderGeometry(0.13, 0.13, w + 0.74, 9).rotateZ(Math.PI / 2).translate(0, 0.05, 0);
    pecas.push(cume);
    const m = malha(junta(pecas), material);
    m.material.side = THREE.DoubleSide;
    g.add(m);
    g.position.y = alt;
    return g;
}

function casa({ reboco, telha, madeira, tijolo, travertino }, simples) {
    const g = new THREE.Group();
    const paredes = [];
    const vaos = [];
    const aberturas = [
        { x: -2.4, y: 2.6, w: 0.75, h: 1.00 },
        { x: 0.6, y: 1.28, w: 1.30, h: 2.56 },
        { x: 3.6, y: 2.6, w: 0.75, h: 1.00 }
    ];
    const bloco = (w, h, d, x, z, alt, virado = false, interior = false) => {
        if (interior) {
            const t = 0.46;
            paredes.push(
                caixa(w, h + 1.6, t, x, h / 2 - 0.8, z - (d - t) / 2),
                caixa(t, h + 1.6, d - 2 * t, x - (w - t) / 2, h / 2 - 0.8, z),
                caixa(t, h + 1.6, d - 2 * t, x + (w - t) / 2, h / 2 - 0.8, z)
            );
            let esquerda = -w / 2;
            const painel = (a, b, base, topo) => caixa(b - a, topo - base, t, (a + b) / 2, (base + topo) / 2, (d - t) / 2);
            for (const a of aberturas) {
                const inicio = a.x - a.w / 2;
                const fim = a.x + a.w / 2;
                paredes.push(
                    painel(esquerda, inicio, -1.6, h),
                    painel(inicio, fim, -1.6, a.y - a.h / 2),
                    painel(inicio, fim, a.y + a.h / 2, h)
                );
                esquerda = fim;
            }
            paredes.push(painel(esquerda, w / 2, -1.6, h));
        } else {
            paredes.push(gasta(new THREE.BoxGeometry(w, h + 1.6, d, Math.ceil(w * 1.4), 8, Math.ceil(d * 1.4)), 0.05, 0.9).translate(x, h / 2 - 0.8, z));
        }
        // oitões
        for (const s of [-1, 1]) {
            const t = new THREE.Shape([new THREE.Vector2(-(virado ? w : d) / 2, 0), new THREE.Vector2((virado ? w : d) / 2, 0), new THREE.Vector2(0, alt - 0.06)]);
            const o = new THREE.ExtrudeGeometry(t, { depth: 0.3, bevelEnabled: false }).translate(0, 0, -0.15);
            if (!virado) o.rotateY(Math.PI / 2);
            o.translate(x + (virado ? 0 : s * (w / 2 - 0.16)), h, z + (virado ? s * (d / 2 - 0.16) : 0));
            paredes.push(o);
        }
        const r = telhado(virado ? d : w, virado ? w : d, alt, telha, simples);
        if (virado) r.rotation.y = Math.PI / 2;
        r.position.set(x, h + alt, z);
        g.add(r);
    };
    // corpo principal, ala e torre do pombal
    bloco(13.5, 4.6, 6.4, 0, 0, 1.75, false, true);
    bloco(6.0, 3.3, 9.5, -7.2, 6.4, 1.35, true);
    bloco(4.2, 8.2, 4.2, 6.0, -1.4, 1.1);
    // Umbral de pedra. A folha se abre para dentro da sala.
    const guarnicoes = [];
    const folhas = [];
    for (const { x, y, w, h } of aberturas) {
        const porta = h > 2;
        const borda = porta ? 0.14 : 0.075;
        const face = 3.23;
        guarnicoes.push(
            caixa(w + borda * 2, borda + 0.07, 0.22, x, y + h / 2 + borda / 2, face),
            caixa(w + borda * 2, 0.12, 0.28, x, y - h / 2, face),
            ...[-1, 1].map(l => caixa(borda, h, 0.19, x + l * (w + borda) / 2, y, face))
        );
        for (const l of [-1, 1]) {
            const a = porta ? (l === -1 ? 0 : -1.47) : (l === -1 ? -0.38 : 0.94);
            const largura = w / 2 - 0.026;
            const px = x + l * (w / 2 - 0.015);
            const z = porta ? 3.28 : 3.25;
            folhas.push(caixa(largura, h - 0.065, 0.049, -l * largura / 2, 0, 0).rotateY(a).translate(px, y, z));
            for (const t of [-1, 1]) {
                folhas.push(caixa(largura, 0.095, 0.045, -l * largura / 2, t * h * 0.30, 0.04).rotateY(a).translate(px, y, z));
            }
        }
    }
    // As aberturas secundárias do pombal e da ala conservam os postigos fechados.
    const vao = (x, y, z, w, h, ry = 0) => {
        const e = new THREE.Group();
        const fundo = malha(new THREE.BoxGeometry(w, h, 0.06), madeira);
        fundo.position.z = 0.03;
        const verga = malha(junta([caixa(w + 0.36, 0.20, 0.16, 0, h / 2 + 0.09, 0.05), caixa(w + 0.24, 0.10, 0.22, 0, -h / 2 - 0.03, 0.08)]), h > 1.8 ? travertino : madeira);
        e.add(fundo, verga);
        e.position.set(x, y, z);
        e.rotation.y = ry;
        vaos.push(e);
    };
    vao(-4.17, 1.7, 7.2, 0.8, 1.05, Math.PI / 2);
    vao(-7.2, 1.7, 11.17, 0.8, 1.05);
    vao(6.0, 6.7, 0.73, 0.6, 0.8);
    vao(8.13, 6.7, -1.4, 0.6, 0.8, Math.PI / 2);
    g.add(...vaos);
    const p = junta(paredes);
    applyWorldUV(p, 2.4);
    g.add(malha(p, reboco));
    const pedra = junta([
        ...guarnicoes, caixa(13.3, 0.16, 6.18, 0, -0.045, 0),
        caixa(1.92, 0.15, 0.51, 0.60, -0.14, 3.51),
        caixa(1.93, 0.15, 0.77, 0.60, -0.27, 3.63)
    ]);
    applyWorldUV(pedra, 1.55);
    g.add(malha(pedra, travertino));
    // Sala comum: bancos, mesa de travessas e um banco baixo junto à parede.
    const moveis = [...folhas];
    const mesa = (x, z, w, d, h) => {
        moveis.push(caixa(w, 0.078, d, x, h, z), caixa(w - 0.14, 0.082, 0.09, x, h * 0.47, z));
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
            moveis.push(caixa(0.092, h, 0.092, x + a * (w / 2 - 0.09), h / 2, z + b * (d / 2 - 0.065)));
        }
    };
    mesa(0.92, 0.92, 2.0, 0.82, 0.80);
    mesa(1.0, 1.63, 1.85, 0.32, 0.46);
    mesa(-1.6, -2.45, 2.24, 0.38, 0.46);
    g.add(malha(junta(moveis), madeira));
    // alpendre de quatro colunas
    const cols = [];
    for (let i = 0; i < 4; i++) {
        cols.push(gasta(new THREE.CylinderGeometry(0.17, 0.21, 2.5, 16, 6), 0.015, 4).translate(-1.9 + i * 2.55, 1.25, 5.9), caixa(0.52, 0.16, 0.52, -1.9 + i * 2.55, 2.56, 5.9), caixa(0.56, 0.18, 0.56, -1.9 + i * 2.55, 0.09, 5.9));
    }
    cols.push(gasta(new THREE.BoxGeometry(9.6, 0.24, 3.4, 12, 1, 5), 0.03, 2).translate(1.9, 0.0, 4.8));
    const c = junta(cols);
    applyWorldUV(c, 1.8);
    g.add(malha(c, travertino));
    const viga = malha(junta([caixa(9.4, 0.22, 0.24, 1.9, 2.74, 5.9), ...Array.from({ length: 9 }, (_, i) => caixa(0.12, 0.14, 3.2, -2.5 + i * 1.12, 2.98, 4.6).rotateX(0))]), madeira);
    g.add(viga);
    const agua = new THREE.BoxGeometry(9.7, 0.10, 3.2);
    const ua = agua.attributes.uv;
    for (let i = 0; i < ua.count; i++) ua.setXY(i, ua.getX(i) * 4.4, ua.getY(i) * 1.45);
    const cob = malha(agua.rotateX(0.23).translate(1.9, 3.30, 4.65), telha);
    g.add(cob);
    // dólios: vasos bojudos de barro
    const dolio = new THREE.LatheGeometry([[0.10, 0], [0.30, 0.12], [0.48, 0.45], [0.50, 0.75], [0.38, 1.05], [0.27, 1.14], [0.33, 1.20], [0.30, 1.22], [0.24, 1.12]].map(([r, y]) => new THREE.Vector2(r, y)), 26);
    const barro = new THREE.MeshStandardMaterial({ map: tijolo.map, normalMap: tijolo.normalMap, color: 0xc98a62, roughness: 0.9 });
    barro.normalScale.setScalar(0.4);
    for (const [x, z, s, i, y = 0.10] of [[-2.40, 4.17, 1, 0], [-2.37, 5.33, 0.86, 0.03], [6.12, 4.4, 1.05, 0], [6.22, 5.54, 0.8, -0.03], [0.54, 0.82, 0.28, 0, 0.84]]) {
        const d = malha(dolio, barro);
        d.position.set(x, y, z);
        d.scale.setScalar(s);
        d.rotation.set(i, x, i);
        g.add(d);
    }
    return g;
}

/** Três vimes entrelaçados recebem ramos, espigas e flores presas por linho. */
function coroaDaPousada() {
    const g = new THREE.Group();
    const rnd = seeded(22);
    const r = 0.23;
    const vimes = [];
    for (let n = 0; n < 3; n++) {
        const fase = n * TAU / 3;
        const pontos = Array.from({ length: 48 }, (_, i) => {
            const a = i / 48 * TAU;
            const curva = r + 0.007 * Math.cos(5 * a + fase) + 0.012 * Math.sin(2 * a);
            return new THREE.Vector3(Math.cos(a) * curva, Math.sin(a) * curva, 0.008 * Math.sin(5 * a + fase));
        });
        vimes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pontos, true), 56, 0.005, 4, true));
    }
    g.add(malha(junta(vimes), new THREE.MeshStandardMaterial({ color: 0x766040, roughness: 0.95 }), false));

    const folha = new THREE.BufferGeometry();
    folha.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 0, -0.012, 0.031, 0, 0, 0.047, 0.006, 0.012, 0.031, 0, 0, 0.074, 0.003
    ], 3));
    folha.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 4]);
    folha.computeVertexNormals();
    const ramos = [];
    const avesso = [];
    for (let i = 0; i < 62; i++) {
        const a = i * TAU / 62 + rnd.range(-0.055, 0.055);
        const raio = r + rnd.range(-0.017, 0.019);
        const o = folha.clone().rotateY(rnd.range(-1.07, 1.07)).rotateZ(a - 1.15 + rnd.range(-0.7, 0.7));
        o.translate(Math.cos(a) * raio, Math.sin(a) * raio, rnd.range(0.001, 0.038));
        (i % 4 === 0 ? avesso : ramos).push(o);
    }
    const verde = color => new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.88 });
    g.add(malha(junta(ramos), verde(0x62724b), false), malha(junta(avesso), verde(0xa0a785), false));

    const graos = [];
    for (const a of [-0.2, 0.12, 0.27, 2.72, 2.93, 3.21]) {
        const x = Math.cos(a) * (r + 0.02);
        const y = Math.sin(a) * (r + 0.02);
        for (let i = 0; i < 6; i++) for (const l of [-1, 1]) {
            graos.push(new THREE.SphereGeometry(1, 5, 3).scale(0.003, 0.008, 0.003).rotateZ(a + 0.54 * l)
                .translate(x + Math.sin(a) * i * 0.006 + 0.004 * l, y - Math.cos(a) * i * 0.006, 0.032));
        }
    }
    const flores = (angulos, escala) => {
        const pecas = [];
        for (const a of angulos) for (let j = 0; j < 4; j++) {
            const giro = j * Math.PI / 2 + rnd.range(-0.21, 0.21);
            const petala = new THREE.SphereGeometry(1, 6, 4, 0, TAU, 0, Math.PI / 2)
                .scale(0.010 * escala, 0.014 * escala, 0.0055 * escala)
                .translate(0, 0.008 * escala, 0).rotateZ(giro);
            petala.translate(Math.cos(a) * r, Math.sin(a) * r, 0.038);
            pecas.push(petala);
        }
        return junta(pecas);
    };
    g.add(malha(junta(graos), verde(0xab8651), false));
    g.add(malha(flores([0.76, 2.05, 4.14, 5.5], 1.0), verde(0x9e3226), false));
    g.add(malha(flores([0.56, 1.03, 2.40, 4.55, 5.11], 0.44), verde(0xcf9e2b), false));
    const linho = new THREE.MeshStandardMaterial({ color: 0xac9680, roughness: 1 });
    const laco = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.017, r - 0.013, 0.02),
        new THREE.Vector3(-0.019, r + 0.046, -0.011),
        new THREE.Vector3(0.013, r + 0.054, -0.009),
        new THREE.Vector3(0.017, r - 0.013, 0.02)
    ]);
    g.add(malha(new THREE.TubeGeometry(laco, 12, 0.003, 4, false), linho, false));
    return g;
}

/**
 * Lucernas acesas na porta da pousada. A luz é um plano que multiplica o que já está desenhado:
 *   cor' = cor · (1 + chama · queda radial)
 * Revela a textura do reboco sem somar uma luz à cena, o que recompilaria todos os materiais.
 */
function lucernas() {
    const g = new THREE.Group();
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 8; i++) { const v = Math.round(255 * (1 - i / 8) ** 2.4); r.addColorStop(i / 8, `rgb(${v},${v},${v})`); }
    x.fillStyle = r;
    x.fillRect(0, 0, 128, 128);
    const queda = new THREE.CanvasTexture(c);
    const luz = new THREE.MeshBasicMaterial({
        map: queda, color: new THREE.Color(9.5, 5.2, 2.0), toneMapped: false, transparent: true, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor
    });
    const fogo = new THREE.SpriteMaterial({ map: queda, color: new THREE.Color(5.5, 2.5, 0.7), toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const barro = new THREE.MeshStandardMaterial({ color: 0x8a4e30, roughness: 0.9 });
    const cor = luz.color.clone();
    const plano = new THREE.PlaneGeometry(1, 1);
    for (const px of [-0.72, 1.92]) {
        const parede = new THREE.Mesh(plano, luz);
        parede.position.set(px, 2.15, 3.36);
        parede.scale.set(5.4, 4.6, 1);
        const chama = new THREE.Sprite(fogo);
        chama.position.set(px, 2.13, 3.47);
        chama.scale.set(0.16, 0.26, 1);
        const vaso = malha(new THREE.SphereGeometry(0.075, 10, 6).scale(1, 0.5, 1.35), barro, false);
        vaso.position.set(px, 1.99, 3.44);
        const braco = malha(new THREE.BoxGeometry(0.03, 0.03, 0.2), barro, false);
        braco.position.set(px, 1.945, 3.34);
        g.add(parede, chama, vaso, braco);
    }
    const chao = new THREE.Mesh(plano, luz);
    chao.rotation.x = -Math.PI / 2;
    chao.position.set(0.6, -0.1, 4.9);
    chao.scale.set(7, 5, 1);
    g.add(chao);
    chao.onBeforeRender = () => {
        const t = performance.now() / 1000;
        luz.color.copy(cor).multiplyScalar(0.92 + 0.05 * Math.sin(t * 7.1) + 0.03 * Math.sin(t * 17.3 + 1));
    };
    return g;
}

export function criaConstrucoes(stage) {
    const simples = stage.tier === 'low';
    const travertino = pbrMaterial('rough_plaster_03', { color: 0xc9b99c, normalScale: 1.3 });
    const cantaria = pedra('rock_wall_10', 0xd8c8ac, 1.2);
    const seca = pedra('rock_boulder_dry', 0xc9b899, 1.1);
    const telha = pedra('roof_09', 0xe0b79a);
    const tijolo = pbrMaterial('plastered_wall_04', { color: 0xb59070 });
    const reboco = pbrMaterial('plastered_wall_04', { color: 0xe0b98a, normalScale: 1.2 });
    const madeira = pbrMaterial('weathered_brown_planks', { color: 0x8c6a4a });
    const blocos = pbrMaterial('medieval_blocks_02', { color: 0xd0bd9b, normalScale: 1.2 });
    const g = new THREE.Group();
    stage.scene.add(g);

    const pousa = (o, z, d, ry, dy = 0) => {
        const x = eixo(z) + d;
        o.position.set(x, altura(x, z) + dy, z);
        o.rotation.y = ry;
        g.add(o);
        return o;
    };
    const m1 = pousa(miliario(['VIA', 'CASSIA', ['A · ROMA', 60], ['XCV', 96]], travertino), 13, 3.15, Math.PI + 0.62);
    const m2 = pousa(miliario(['VIA', 'CASSIA', ['CLVSIVM', 66], ['M · P · VI', 72]], travertino), 545, -3.3, Math.PI - 0.62);
    const tumba = pousa(sepulcro(blocos, tijolo), 74, -11.5, Math.PI / 2 - 0.35, 0.05);
    g.add(ponte(cantaria), muros(seca, simples));
    const zc = 886;
    const vila = pousa(casa({ reboco, telha, madeira, tijolo, travertino }, simples), zc, 13.5, -Math.PI / 2 - 0.25);
    vila.position.y = perfil(zc) + 0.12;
    vila.add(lucernas());

    // pertences: cada um é opcional, a cena fica de pé se faltar
    const poe = async (nome, z, d, ry, op) => {
        const o = await loadModel(nome, op).catch(() => null);
        if (o) pousa(o, z, d, ry, op.dy || 0);
    };
    void Promise.all([
        poe('wicker_basket_01', 640, -6.2, 0.4, { height: 0.36 }),
        poe('wicker_basket_01', 879, 7.0, 1.3, { height: 0.4 }),
        poe('tree_stump_01', 505, 5.6, 0.9, { height: 0.55, dy: -0.05 }),
        poe('rock_moss_set_01', RIO + 5.5, 9.5, 0.4, { height: 0.9, dy: -0.25 }),
        poe('rock_07', RIO - 7, -8.5, 1.4, { height: 0.8, dy: -0.2 }),
        poe('rock_09', 452, -6.4, 0.7, { height: 0.75, dy: -0.15 })
    ]);
    let coroa;
    return {
        grupo: g, m1, m2, tumba, vila,
        exibeCoroa(exibe) {
            if (exibe && !coroa) {
                coroa = coroaDaPousada();
                coroa.name = 'coroa-da-pousada';
                coroa.position.set(0.28, 1.66, 3.33);
                coroa.rotation.z = -0.075;
                vila.add(coroa);
            }
            if (coroa) coroa.visible = exibe;
        }
    };
}

/** Círculos e caixas em que não se entra: [x, z, raio]. */
export function obstaculos(arvores) {
    const lista = [];
    const poe = (z, d, r) => lista.push([eixo(z) + d, z, r]);
    poe(13, 3.15, 0.62);
    poe(545, -3.3, 0.62);
    poe(74, -11.5, 4.9);
    poe(886, 13.5, 8.6);
    for (const k of Object.keys(arvores)) for (const a of arvores[k]) if (Math.abs(a.x - eixo(a.z)) < 30) lista.push([a.x, a.z, k === 'cipreste' ? 0.75 : 0.55]);
    return lista;
}
export const LIMITE_LADO = MEIA_PISTA + 5.5;
