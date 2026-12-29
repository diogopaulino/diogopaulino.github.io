// O que acompanha o aparelho na mesa: um par de pilhas e o cabo que liga dois Game Boys. Tudo em milímetros,
// deitado no plano da mesa. Quem escolhe o lugar de cada uma é src/main.js.
import * as THREE from 'three';
import { pinta, folha, capsula, escreve, contorno, mapeia, borra, funde, BRANCO } from './modelo.js?v=2';
import { casca, relevo, envelhece } from './materia.js?v=2';

const PI = Math.PI;
// Pilha AA de verdade: 50,5 × 14,5 mm contando o polo. A capa impressa dobra sobre as duas beiradas.
export const PILHA = { w: 50.5, h: 14.5 };
const RAIO = 7.25, CAPA = { de: -24.75, ate: 23.55 }, VOLTA = 2 * PI * RAIO, COMPRIDA = CAPA.ate - CAPA.de;
export const CABO = { w: 57, h: 93 };

/** Assenta o material na mesa: o que olha para os lados recebe menos luz do quarto e um pouco do marrom do tampo. */
function pousa(mat) {
    mat.customProgramCacheKey = () => 'pousa';
    mat.onBeforeCompile = s => {
        s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
            outgoingLight *= mix(vec3(.5, .38, .31), vec3(1.), smoothstep(-.35, .7, nonPerturbedNormal.z));
            #include <opaque_fragment>`);
    };
    return mat;
}
const lisa = (cor, r, extra) => pousa(new THREE.MeshStandardMaterial({ map: BRANCO, color: cor, roughness: r, ...extra }));
const torno = (pts, lados) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), lados);

/** Um raio dentro de uma estrela de doze pontas: a marca da pilha, inventada para esta mesa. */
function faisca(c, x, y, r, estrela, raio) {
    c.save(); c.translate(x, y); c.beginPath();
    for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI, q = i & 1 ? r * .62 : r * (i % 4 ? .86 : 1); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    c.closePath(); c.fillStyle = estrela; c.fill();
    c.scale(r / 5, r / 5); c.beginPath();
    for (const [i, j] of [[1.1, -3.1], [-1.9, .5], [-.2, .5], [-1.1, 3.1], [1.9, -.6], [.2, -.6]]) c.lineTo(i, j);
    c.closePath(); c.fillStyle = raio; c.fill(); c.restore();
}

/** Capa da pilha. O eixo x vai do polo negativo ao positivo; y dá a volta, com duas faces iguais. */
function desenhaPilha(c, brilho) {
    // No mapa de brilho o verde é a aspereza e o azul diz quanto é metal: só o que é folha metálica reflete.
    const cor = (tinta, aspera, metal) => brilho ? `rgb(0,${aspera * 255 | 0},${metal * 255 | 0})` : tinta;
    c.translate(0, COMPRIDA); c.rotate(-PI / 2);
    const faixa = (x, w, tinta) => { c.fillStyle = tinta; c.fillRect(x, 0, w, VOLTA); };
    faixa(0, COMPRIDA, cor('#1f3a9e', .34, .3));
    if (!brilho) {
        const g = c.createLinearGradient(0, 0, 34, 0); g.addColorStop(0, '#14256e'); g.addColorStop(.55, '#0000'); faixa(0, 34, g);
        c.strokeStyle = '#ffffff12'; c.lineWidth = .28;
        for (let i = -60; i < 60; i += 1.15) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 26, VOLTA); c.stroke(); }
    }
    faixa(34.4, COMPRIDA, cor('#f0bd55', .3, .92));
    for (const [x, w, t] of [[31.2, .9, '#e8483a'], [32.1, .9, '#f2872f'], [33, .9, '#f6c343'], [33.9, .5, '#f7f1e2'], [47.2, 1.2, '#b98326']]) faixa(x, w, cor(t, .34, t === '#b98326' ? 1 : .1));
    faixa(0, 1.7, cor('#0f1530', .38, .2)); faixa(1.7, .45, cor('#f0bd55', .3, .92));
    if (!brilho) {
        // Riscos do metal escovado: seguem a volta da pilha.
        let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
        for (let i = 0; i < 150; i++) { c.fillStyle = i & 1 ? '#fff3c41c' : '#6a430a1c'; c.fillRect(34.4 + r() * 12.8, r() * VOLTA, .06 + r() * .1, 6 + r() * 20); }
    }
    for (const y of [VOLTA / 4, VOLTA * 3 / 4]) {
        const claro = cor('#fbf5e6', .36, 0), ouro = cor('#f3c552', .3, .8), noite = cor('#1a1f45', .4, .1);
        if (!brilho) escreve(c, 'FAÍSCA', 4.75, y + 2.35, '900 7.4px Outfit', '#0b143f', { largura: 24.6, inclina: .16 });
        escreve(c, 'FAÍSCA', 4.4, y + 2, '900 7.4px Outfit', claro, { largura: 24.6, inclina: .16 });
        escreve(c, 'ALCALINA', 4.5, y + 5.1, '700 2.3px Outfit', cor('#f6cf6b', .34, .1), { largura: 12.6 });
        escreve(c, 'AA  1,5 V', 28.4, y + 5.1, '800 2.4px Outfit', claro, { alinha: 'right', largura: 10.6 });
        c.fillStyle = ouro; c.fillRect(4.5, y - 5.4, 23.7, .32);
        faisca(c, 38.6, y, 3.5, cor('#1f3a9e', .34, .3), cor('#fbf5e6', .36, 0));
        c.fillStyle = noite; c.fillRect(43.1, y - .35, 2.6, .7); c.fillRect(44.05, y - 1.3, .7, 2.6);
        // Letra miúda na emenda, quase toda virada para a mesa.
        const m = y + VOLTA / 4;
        ['TAMANHO AA · LR6 · 1,5 V', 'NÃO RECARREGUE NEM JOGUE NO FOGO', 'NÃO MISTURE COM PILHAS USADAS'].forEach((t, i) => escreve(c, t, 4.5, (m - 1.9 + i * 1.75) % VOLTA, '500 1.25px Outfit', cor('#cfd6f5', .36, 0)));
    }
}

function criaPilhas(fino) {
    const lados = fino ? 56 : 32, e = fino ? 16 : 12;
    const capa = torno([[6.05, CAPA.de + .06], [6.6, CAPA.de], [7, CAPA.de + .14], [RAIO, CAPA.de + .55], [RAIO, CAPA.ate - .55], [7, CAPA.ate - .14], [6.55, CAPA.ate], [5.85, CAPA.ate - .1]], lados);
    { const p = capa.attributes.position, uv = capa.attributes.uv; for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) - CAPA.de) / COMPRIDA); }
    const brilho = new THREE.CanvasTexture(folha(VOLTA, COMPRIDA, e / 2, c => desenhaPilha(c, true)));
    const impressa = pousa(new THREE.MeshPhysicalMaterial({ map: pinta(VOLTA, COMPRIDA, e, c => desenhaPilha(c, false)), roughnessMap: brilho, metalnessMap: brilho, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: .2, envMapIntensity: 1.35 }));
    const aco = lisa('#d9dbde', .24, { metalness: 1 }), isola = lisa('#efece4', .6);
    const anel = torno([[5.95, 23.4], [4.1, 23.35]], lados);
    // Polo positivo com ombro, quina arredondada e topo chato; o negativo é um prato raso.
    const mais = torno([[4.15, 23.3], [3.95, 23.62], [3.05, 23.7], [2.8, 23.95], [2.75, 24.75], [2.6, 25.1], [2.25, 25.25], [0, 25.25]], 28);
    const menos = torno([[0, -25.1], [4.3, -25.1], [4.75, -24.85], [6.1, -24.72]], lados);
    return () => {
        const g = new THREE.Group(), eixo = new THREE.Group();
        for (const [geo, mat] of [[capa, impressa], [anel, isola], [mais, aco], [menos, aco]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; eixo.add(m); }
        eixo.position.z = RAIO;
        g.add(eixo);
        /** Vira a pilha no próprio eixo; em zero a marca fica bem de frente. */
        g.rola = a => { eixo.rotation.y = a - PI / 2; };
        g.rola(0);
        return g;
    };
}

// ------------------------------------------------------------ cabo
const BIT = 1.6, PLUGUE = { w: 14, h: 17 };
/** O traçado do cabo visto de cima. As voltas têm raio e centro que passeiam, como um rolo feito na mão. */
function tracado(plugues) {
    const p = [], sai = ([x, y, giro], sobe) => [x - Math.sin(giro) * sobe, y + Math.cos(giro) * sobe];
    p.push(sai(plugues[0], 9), sai(plugues[0], 14), sai(plugues[0], 19.5), [16.6, -7.5]);
    for (let i = 1; i < 44; i++) {
        const a = i / 44 * PI * 6.9 - .25, r = 21.3 + Math.sin(a * .41 + 2) * 2.7 + Math.sin(a * 1.27 + .6) * .9;
        p.push([Math.cos(a) * r * 1.06 + Math.sin(a * .29) * 1.8 - .6, Math.sin(a) * r * .94 + 11.5 + Math.cos(a * .37) * 1.5]);
    }
    p.push([-20.6, -2.5], [-15.2, -10.5], sai(plugues[1], 19.5), sai(plugues[1], 14), sai(plugues[1], 9));
    const curva = new THREE.CatmullRomCurve3(p.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal'), longo = curva.getLength(), n = Math.round(longo / 1.1), q = curva.getSpacedPoints(n);
    // Altura: quem passa depois sobe no que já está na mesa e desce devagar, porque a borracha não dobra em quina.
    const alvo = new Float32Array(n + 1).fill(BIT);
    for (let i = 0; i <= n; i++) {
        if (i < 12 || i > n - 12) alvo[i] = 3.7;
        for (let j = 0; j < i - 8; j++) { const d = Math.hypot(q[i].x - q[j].x, q[i].y - q[j].y); if (d < BIT * 2) alvo[i] = Math.max(alvo[i], q[j].z + Math.sqrt(BIT * BIT * 4 - d * d)); }
        for (let j = Math.max(0, i - 14); j < i; j++) alvo[j] = Math.max(alvo[j], alvo[i] - (i - j) * .32);
        alvo[i] = Math.max(alvo[i], i ? alvo[i - 1] - .3 : 0);
        for (let j = Math.max(0, i - 14); j <= i; j++) q[j].z = alvo[j];
    }
    for (let v = 0; v < 3; v++) { const z = q.map(o => o.z); for (let i = 1; i < n; i++) q[i].z = Math.max(BIT, (z[i - 1] + z[i] * 2 + z[i + 1]) / 4); }
    // Dentro do alívio de tensão o fio corre reto, no centro da peça.
    for (let i = 0; i <= n; i++) { const t = Math.min(1, Math.max(0, (Math.min(i, n - i) - 9) / 9)); q[i].z += (3.7 - q[i].z) * (1 - t * t * (3 - 2 * t)); }
    return { q, longo };
}

function desenhaPlugue(c, alto) {
    const { w, h } = PLUGUE, base = alto ? '#808080' : '#86848a';
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    if (!alto) envelhece(c, w, h, .7);
    // Rebaixo do polegar com frisos, a seta de encaixe, o nome em relevo e o parafuso que fecha as duas metades.
    c.beginPath(); c.roundRect(2.1, 5.3, w - 4.2, 7, 1.5); c.fillStyle = alto ? '#6a6a6a' : '#7d7b81'; c.fill();
    for (let i = 0; i < 5; i++) { capsula(c, w / 2, 6.6 + i * 1.12, w - 6.2, .56); c.fillStyle = alto ? '#a2a2a2' : '#8d8b91'; c.fill(); }
    escreve(c, 'LINK', w / 2, 15.1, '800 1.9px Outfit', alto ? '#b4b4b4' : '#95939a', { alinha: 'center', largura: 5.4 });
    c.beginPath(); c.arc(w / 2, 2.9, 1.35, 0, 7); c.fillStyle = alto ? '#303030' : '#59575c'; c.fill();
    c.beginPath(); c.arc(w / 2, 2.9, 1.02, 0, 7); c.fillStyle = alto ? '#6c6c6c' : '#b3b3b2'; c.fill();
    c.strokeStyle = alto ? '#161616' : '#3a3937'; c.lineWidth = .32; c.beginPath(); c.moveTo(w / 2 - .7, 2.75); c.lineTo(w / 2 + .7, 3.05); c.moveTo(w / 2 + .15, 2.2); c.lineTo(w / 2 - .15, 3.6); c.stroke();
}

function criaCabo(poe, fino) {
    const todo = new THREE.Group(), g = new THREE.Group(), plugues = [[14, -34, .1], [-9.5, -37, -.36]], { q, longo } = tracado(plugues);
    const fio = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q, false, 'centripetal'), Math.round(longo / (fino ? .75 : 1.3)), BIT, fino ? 14 : 9);
    { const uv = fio.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * longo, uv.getY(i) * 2 * PI * BIT); }
    const suja = pinta(64, 10, 8, c => { c.fillStyle = '#a19ea2'; c.fillRect(0, 0, 64, 10); envelhece(c, 64, 10, .55); });
    suja.wrapS = suja.wrapT = THREE.RepeatWrapping; suja.repeat.set(1 / 64, 1 / 10);
    const borracha = lisa('#fff', .66, { map: suja, normalMap: casca(6, [[0, .8], [1, .5]], .035) });
    poe(g, fio, borracha);

    const { w, h } = PLUGUE, molde = new THREE.Shape(); // casco que afunila para o lado do fio
    molde.moveTo(-w / 2 + 1, -h / 2); molde.lineTo(w / 2 - 1, -h / 2); molde.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + 1); molde.lineTo(w / 2, h / 2 - 6);
    molde.bezierCurveTo(w / 2, h / 2 - 2, w / 2 - 2.6, h / 2, w / 2 - 4, h / 2); molde.lineTo(-w / 2 + 4, h / 2); molde.bezierCurveTo(-w / 2 + 2.6, h / 2, -w / 2, h / 2 - 2, -w / 2, h / 2 - 6); molde.lineTo(-w / 2, -h / 2 + 1); molde.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + 1, -h / 2);
    const injeta = (forma, fundo, quina) => new THREE.ExtrudeGeometry(forma, { depth: fundo - quina * 2, bevelEnabled: true, bevelSize: quina, bevelThickness: quina, bevelOffset: -quina, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, quina);
    const meia = injeta(molde, 3.7, .7), casco = lisa('#86848a', .6, { normalMap: casca(9, [[0, .5], [1, 1]], .08) }), e = fino ? 26 : 16;
    const face = mapeia(new THREE.ShapeGeometry(molde, 10), w, h).scale(.9, .915, 1), impressa = lisa('#fff', .6, { map: pinta(w, h, e, c => desenhaPlugue(c, false)), normalMap: relevo(folha(w, h, e, c => desenhaPlugue(c, true)), { forca: 4.5, grao: .008 }) });
    const gomos = [[2, 9.6]]; for (let i = 0; i < 5; i++) { const r = 2.15 + i * .2, y = 9.2 - i * 1.75; gomos.push([r, y], [r + .12, y - .2], [r + .14, y - 1], [r, y - 1.2], [r - .22, y - 1.3], [r - .22, y - 1.6]); } gomos.push([3, .2]);
    const alivio = torno(gomos.reverse(), fino ? 24 : 14), caixa = (a, b) => contorno(a, b, [.5, .5, .5, .5]);
    const gola = injeta(caixa(11, 2.4), 6, .4), concha = mapeia(injeta(caixa(9.6, 7.4), 4.6, .35), 9.6, 7.4), lingua = injeta(caixa(7.4, 1.6), 2.6, .2), pino = new THREE.BoxGeometry(.7, 1.7, .3);
    const preto = lisa('#1b1c1f', .5), niquel = lisa('#fff', .3, { metalness: .75, map: pinta(9.6, 7.4, 30, c => {
        const q = c.createLinearGradient(0, 0, 9.6, 7.4); for (const [i, t] of [[0, '#f3f4f5'], [.3, '#b9bdc3'], [.46, '#eceef0'], [.62, '#9ca1a8'], [1, '#cfd2d6']]) q.addColorStop(i, t);
        c.fillStyle = q; c.fillRect(0, 0, 9.6, 7.4);
        for (let i = 0; i < 90; i++) { c.fillStyle = i & 1 ? '#ffffff18' : '#3d424a14'; c.fillRect(0, i * .083, 9.6, .05); }
        for (const x of [2.3, 7.3]) { c.fillStyle = '#0c0d0f'; c.fillRect(x - .42, 2.3, .84, 2.5); c.fillStyle = '#c3c7cc'; c.fillRect(x - .26, 2.3, .52, 2.1); c.fillStyle = '#ffffff88'; c.fillRect(x + .42, 2.3, .07, 2.5); }
    }) }), ouro = lisa('#e0b04c', .28, { metalness: 1 });
    const porMaterial = new Map([[casco, []], [impressa, []], [preto, []], [niquel, []], [ouro, []]]);
    for (const [x, y, giro] of plugues) {
        const lugar = new THREE.Matrix4().makeRotationZ(giro).setPosition(x, y, 0), bota = (geo, mat, a, b, c) => porMaterial.get(mat).push([geo, lugar.clone().multiply(new THREE.Matrix4().makeTranslation(a, b, c))]);
        bota(meia, casco, 0, 0, .1); bota(meia, casco, 0, 0, 3.88); bota(face, impressa, 0, 0, 7.6);
        bota(alivio, casco, 0, h / 2 - .5, 3.7);
        bota(gola, preto, 0, -h / 2 - .9, .9); bota(concha, niquel, 0, -h / 2 - 5.2, 1.6); bota(lingua, preto, 0, -h / 2 - 8.9, 2.4);
        for (let i = -1; i < 2; i++) bota(pino, ouro, i * 2, -h / 2 - 8.9, 5.05);
    }
    for (const [mat, partes] of porMaterial) poe(g, funde(partes), mat).castShadow = mat !== impressa;

    // Sombra de contato no mesmo desenho do fio: sem ela o rolo parece flutuar.
    const lado = 104, m = pinta(lado, lado, 6, c => {
        c.translate(lado / 2, lado / 2); c.lineJoin = c.lineCap = 'round';
        for (const [b, a, l] of [[13, .5, 4.4], [4, .62, 2.6]]) {
            borra(c, b, `rgba(16,7,2,${a})`, () => {
                c.lineWidth = l; c.beginPath(); q.forEach(o => c.lineTo(o.x + .5, .7 - o.y)); c.stroke();
                for (const [x, y, giro] of plugues) { c.save(); c.translate(x + .4, .6 - y); c.rotate(-giro); c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 2); c.rect(-4.8, h / 2, 9.6, 8.6); c.fill(); c.restore(); }
            });
        }
    });
    const mancha = new THREE.Mesh(new THREE.PlaneGeometry(lado, lado), new THREE.MeshBasicMaterial({ map: m, transparent: true, depthWrite: false }));
    mancha.position.z = .05; g.add(mancha);
    g.position.set(-1.5, 9, 0); // o rolo e os plugues ficam centrados no ponto de apoio
    return todo.add(g);
}

export function criaEnfeites(cena, contato, MESA, fino) {
    const itens = {};
    const poe = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    const nova = (nome, g, sombra) => { g.name = nome; g.position.z = MESA; g.sombra = sombra; cena.add(g); itens[nome] = g; };
    const pilha = criaPilhas(fino);
    for (const nome of ['pilhaA', 'pilhaB']) nova(nome, pilha(), contato(11, 48, 5));
    nova('cabo', criaCabo(poe, fino), null);
    /** Cada lugar é [x, y, giro, tamanho, rolagem]; o que não vem na lista sai de cena. */
    return lugares => {
        for (const [n, g] of Object.entries(itens)) {
            const l = lugares[n];
            g.visible = !!l;
            if (g.sombra) g.sombra.visible = !!l;
            if (!l) continue;
            const [x, y, giro = 0, tamanho = 1, rolagem = 0] = l;
            g.position.set(x, y, MESA); g.rotation.z = giro; g.scale.setScalar(tamanho);
            g.rola?.(rolagem);
            if (g.sombra) { g.sombra.position.set(x, y, MESA + .03); g.sombra.rotation.z = giro; g.sombra.scale.setScalar(tamanho); }
        }
    };
}
