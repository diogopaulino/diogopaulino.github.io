import * as THREE from 'three';
import { h, icone, regua, dado, abas } from '../ui.js';
import { br } from '../dados.js';
import { Animal } from '../animal.js';
import { FICHAS } from '../fichas.js';
import { Cenario } from '../cenario.js';
import { peca } from '../vitrine.js';
import { modelo, limita, suave, rumo } from '../motor.js';
import { som } from '../som.js';

/**
 * Ovos: comp e larg em metros, dias de incubação e tipo de casca.
 * Erickson e colegas (PNAS, 2017) contaram linhas de crescimento em dentes de embriões: cerca de 3 meses em Protoceratops e 6 em Hypacrosaurus.
 * Modelo ilustrativo de incubação: velocidade = máx(0, 1 - ((T - 34) / 9)²), com o melhor perto de 34 °C, entre crocodilos e aves. Fora de 28 a 38 °C o risco sobe.
 */
const OVOS = {
    raptor: { nome: 'Raptor', comp: .17, larg: .072, dias: 90, cor: ['#8a9c94', '#3a4640'], tipo: 0, ponta: .16, filho: 'velociraptor', cresce: 1.7, texto: 'Ovo alongado e azul-esverdeado, a cor achada em cascas de parentes próximos do Velociraptor. Os pais provavelmente chocavam sentados no meio do ninho.', nota: 'Ovo com base em Deinonychus e oviraptorídeos. O filhote real teria penugem.' },
    gigante: { nome: 'Titã', comp: .16, larg: .15, dias: 120, cor: ['#cbbfa6', '#9a8464'], tipo: 1, ponta: 0, filho: 'sauroposeidon', cresce: 2.1, texto: 'Quase uma bola, com casca grossa e cheia de grânulos. Um animal de 40 toneladas saía de um ovo menor do que uma bola de futebol.', nota: 'Ovo com base nos ninhos de titanossauros de Auca Mahuevo, na Argentina.' },
    rex: { nome: 'T. rex', comp: .42, larg: .19, dias: 170, cor: ['#c9b896', '#7a5f41'], tipo: 2, ponta: .12, filho: 'trex', cresce: 1.75, texto: 'Ninguém achou um ovo de T. rex até hoje. Mandíbulas de embriões de tiranossauros indicam filhotes de quase um metro, do porte de um cachorro.', nota: 'Forma, cor e prazo são hipóteses, a partir de parentes.' },
};

function geometriaOvo(o) {
    const n = 96, m = 128, p = [], c = [], id = [], a = o.comp / 2, b = o.larg / 2, semente = Array.from({ length: 74 }, () => new THREE.Vector3().randomDirection());
    const P = (i, j) => { const t = Math.PI * i / n, f = 2 * Math.PI * j / m, y = Math.cos(t), r = Math.sin(t) * b * (1 - o.ponta * y); return new THREE.Vector3(Math.cos(f) * r, y * a, Math.sin(f) * r); };
    const tri = (A, B, C) => { const q = A.clone().add(B).add(C).divideScalar(3).divide(new THREE.Vector3(b, a, b)).normalize(); let k = 0, d = 9; semente.forEach((s, i) => { const e = s.distanceToSquared(q); if (e < d) { d = e; k = i; } }); const s = semente[k]; for (const v of [A, B, C]) { p.push(v.x, v.y, v.z); c.push(s.x * b, s.y * a, s.z * b); id.push(k / 74); } };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const A = P(i, j), B = P(i + 1, j), C = P(i + 1, j + 1), D = P(i, j + 1); if (i < n - 1) tri(A, C, B); if (i > 0) tri(A, D, C); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('centro', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('caco', new THREE.Float32BufferAttribute(id, 1)); const N = [], v = new THREE.Vector3(); for (let i = 0; i < p.length; i += 3) { v.set(p[i] / (b * b), p[i + 1] / (a * a), p[i + 2] / (b * b)).normalize(); N.push(v.x, v.y, v.z); } g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}

function cascaMat(o, u) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .62, metalness: 0, side: THREE.DoubleSide, clearcoat: .08, clearcoatRoughness: .5, transparent: true });
    m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 centro; attribute float caco; varying vec3 vP; varying float vC, vAlto; uniform float uAbre, uComp, uSeed;')
            .replace('#include <begin_vertex>', `vP = position; vC = caco; vAlto = centro.y / uComp; vec3 transformed = position;
                float sai = step(.02, vAlto - .02 + sin(atan(centro.z, centro.x) * 3.) * .06); float t0 = (1. - smoothstep(0., .5, vAlto)) * .45, k = clamp((uAbre - t0) / .55, 0., 1.) * sai;
                if (k > 0.) { float an = k * (2. + caco * 5.); vec3 ax = normalize(vec3(sin(caco * 40.), .2, cos(caco * 57.))), q = position - centro; q = q * cos(an) + cross(ax, q) * sin(an) + ax * dot(ax, q) * (1. - cos(an)); vec2 fora = normalize(centro.xz + vec2(.001)); transformed = centro + q; transformed.xz += fora * uComp * k * (.5 + caco * 1.1); transformed.y += uComp * (.5 + caco * .5) * k * (1. - k) * 2.2 - k * k * (centro.y + uComp * .42); }`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
            varying vec3 vP; varying float vC, vAlto; uniform float uComp, uRacha, uLuz, uProg, uT, uTomo, uAbre, uTipo, uSeed; uniform vec3 uCorA, uCorB;
            float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
            float rd(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
            float cel(vec3 x){ vec3 i = floor(x), f = fract(x); float d = 9.; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) { vec3 g = vec3(a, b, c), r = g + vec3(h3(i + g), h3(i + g + 7.), h3(i + g + 13.)) - f; d = min(d, dot(r, r)); } return sqrt(d); }
            float relevo(vec3 q){ if (uTipo > 1.5) return rd(q * 60.) * .35 + (1. - abs(rd(vec3(q.x * 70., q.y * 14., q.z * 70.)) * 2. - 1.)) * .65; if (uTipo > .5) return 1. - smoothstep(.0, .55, cel(q * 46.)); return rd(q * 90.) * .5 + smoothstep(.35, .0, cel(q * 60.)) * -.4; }`)
            .replace('#include <map_fragment>', `vec3 q = vP / uComp; float n1 = rd(q * 5.), n2 = rd(q * 26.), mc = smoothstep(.60, .70, rd(q * 17. + 3.) * .6 + rd(q * 43.) * .4), rl = relevo(q);
                diffuseColor.rgb = mix(uCorA, uCorB, mc * (uTipo < .5 ? .85 : .6)) * (.72 + .35 * n1 + .16 * n2) * (.82 + .28 * rl); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .11, .07), smoothstep(.1, -.45, q.y + (n2 - .5) * .3) * .55);
                float bo = length(vec2(dFdx(vC), dFdy(vC))) > .0001 ? 1. : 0.; float ra = uRacha * bo * step(1. - uRacha * 1.15, vAlto + .5 + (h3(vec3(vC * 90.)) - .5) * .3); diffuseColor.rgb *= 1. - ra * .85; if (!gl_FrontFacing) diffuseColor.rgb = vec3(.62, .55, .45) * (.8 + .3 * n2);`)
            .replace('#include <normal_fragment_maps>', `if (gl_FrontFacing) { vec3 q2 = vP / uComp; float e = .004; vec3 gr = vec3(relevo(q2 + vec3(e, 0., 0.)), relevo(q2 + vec3(0., e, 0.)), relevo(q2 + vec3(0., 0., e))) - relevo(q2); normal = normalize(normal - (viewMatrix * vec4(gr, 0.)).xyz * (uTipo > .5 ? .9 : .35)); }`)
            .replace('#include <opaque_fragment>', `
                if (uLuz > 0.) { /* ovoscopia: a luz atravessa a casca; vasos, câmara de ar e sombra do embrião */
                    vec3 vv = normalize(vViewPosition); float esp = pow(max(dot(normalize(vNormal), vv), 0.), .55); vec2 w = vec2(dot(vP, vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])), vP.y) / uComp; float pulso = .5 + .5 * pow(max(sin(uT * 7.5), 0.), 8.);
                    float ar = smoothstep(.015, -.015, .335 - uProg * .07 - w.y + sin(w.x * 9.) * .012); float t = 0., am = 1.; vec3 qq = q * 4.; for (int i = 0; i < 4; i++) { t = max(t, am * smoothstep(.075, .0, abs(rd(qq + rd(qq * 1.7) * .7) - .5))); qq = qq * 1.9 + 4.1; am *= .72; }
                    float vaso = t * smoothstep(.05, .3, uProg) * (1. - ar) * smoothstep(uProg * .9 + .12, .0, length(w - vec2(0., .05))) ; vec2 c = w - vec2(.03 * sin(uT * .5), -.05 + .015 * sin(uT * .8)); float a0 = atan(c.y, c.x), R = uProg * (.30 + .035 * sin(a0 * 2. + 1. + .3 * sin(uT * .7)) + .02 * sin(a0 * 5. + uT * .4)); float emb = smoothstep(R + .05, R - .06, length(c * vec2(1.9 - uTipo * .35, 1.)));
                    vec3 br = mix(vec3(2.6, .62, .08), vec3(3., 1.5, .5), ar) * (.25 + .95 * esp) * (.8 + .3 * n1); br = mix(br, vec3(.55, .02, .01), vaso * .8 * (.7 + .3 * pulso)); br = mix(br, vec3(.07, .008, .004), emb * .93 * (1. - ar)); br += vec3(.7, .03, .02) * pulso * smoothstep(.05, .0, length(c - vec2(-.02, .05))) * smoothstep(.1, .25, uProg) * (1. - smoothstep(.5, .8, uProg)); outgoingLight = mix(outgoingLight, br * .55, uLuz); }
                if (uTomo > 0.) { float fr = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition))); outgoingLight = mix(outgoingLight, vec3(.22, .55, .75) * (pow(fr, 2.2) * 1.5 + .03), uTomo); diffuseColor.a = mix(1., pow(fr, 1.8) * .85 + .04, uTomo); }
                #include <opaque_fragment>`);
    };
    return m;
}

export async function abre(ctx, [qual = 'raptor']) {
    if (!OVOS[qual]) qual = 'raptor'; const o = OVOS[qual], { palco } = ctx, s = palco.scene, cen = new Cenario(s);
    const [ninho, emb] = await Promise.all([peca('ninho', 'bercario'), modelo('bercario/embriao.glb'), cen.usa('mata', { h: .85, alcance: .9 })]); if (palco.scene !== s) return null; som.ambiente('mata');
    const nd = ninho.userData.dim, en = Math.max(o.comp, o.larg * 1.5) * 5.6 / Math.max(nd.x, nd.y), deita = nd.z < nd.y * .5; const gn = new THREE.Group(); if (deita) { ninho.position.set(0, 0, nd.y / 2); ninho.rotation.x = -Math.PI / 2; } gn.add(ninho); gn.scale.setScalar(en); const topo = Math.min(nd.y, nd.z) * en * .42; gn.position.y = -topo * .15; s.add(gn);
    const u = { uAbre: { value: 0 }, uRacha: { value: 0 }, uComp: { value: o.comp }, uLuz: { value: 0 }, uTomo: { value: 0 }, uProg: { value: 0 }, uT: { value: 0 }, uTipo: { value: o.tipo }, uSeed: { value: 1 }, uCorA: { value: new THREE.Color(o.cor[0]) }, uCorB: { value: new THREE.Color(o.cor[1]) } };
    const geo = geometriaOvo(o), ovo = new THREE.Mesh(geo, cascaMat(o, u)); ovo.castShadow = ovo.receiveShadow = true; const g = new THREE.Group(); g.add(ovo); s.add(g); g.position.set(0, topo + o.comp * .47, 0); g.rotation.set(.10, 0, .13);
    const u2 = { ...u, uAbre: { value: 0 }, uRacha: { value: 0 }, uLuz: { value: 0 }, uTomo: { value: 0 } }, mo = cascaMat(o, u2), irmaos = new THREE.Group(); for (let i = 0; i < 6; i++) { const q = new THREE.Mesh(geo, mo), a = i * 1.047 + .35, r = Math.max(o.comp, o.larg) * (o.tipo === 1 ? 1.12 : 1.02); q.position.set(Math.sin(a) * r, topo + o.larg * .40, Math.cos(a) * r); q.rotation.set(0, a + Math.random() * .3, 0); q.rotateX(1.42 + (Math.random() - .5) * .15); q.castShadow = q.receiveShadow = true; irmaos.add(q); } s.add(irmaos);
    const osso = emb.scene.getObjectByProperty('isMesh', true).clone(); osso.material = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: .5, emissive: 0x4f8fb0, emissiveIntensity: .35 }); const eg = new THREE.Group(); const eb = new THREE.Box3().setFromObject(osso).getSize(new THREE.Vector3()); eg.add(osso); g.add(eg); eg.visible = false;
    const ajusteE = Math.min(o.comp * .82 / eb.y, o.larg * .84 / eb.z, o.larg * .84 / eb.x);
    const luz = new THREE.PointLight(0xff9a3a, 0, 0, 2); luz.position.set(0, topo + .02, 0); s.add(luz);
    const an = new Animal(o.filho, { ...FICHAS[o.filho], sombraCorpo: 0, molhado: 1 }); let bebe, aberto = 0, nasceu = false; const fEsc = o.comp * o.cresce;

    let dia = 0, temp = 34, corre = false, risco = 0, modo = 'ninho', escuro = 0;
    const vel = () => Math.max(0, 1 - ((temp - 34) / 9) ** 2), est = h('p.guia', { 'aria-live': 'polite' }), dados = h('dl.dados');
    const rd = regua('Dia da incubação', { min: 0, max: o.dias, valor: 0, fmt: (v) => `dia ${br(v)}`, muda: (v) => { if (nasceu) volta(v); dia = v; corre = false; pb(); pinta(); } }), rt = regua('Temperatura do ninho', { min: 24, max: 42, passo: .5, valor: 34, un: ' °C', fmt: (v) => br(v, 1), muda: (v) => { temp = v; pinta(); } });
    const bt = h('button.primario', { type: 'button', onclick: () => { if (nasceu) { volta(0); return; } corre = !corre; if (corre && dia >= o.dias) nasce(); pb(); } });
    const pb = () => bt.replaceChildren(icone(nasceu ? 'gira' : corre ? 'pausa' : 'toca'), nasceu ? 'Recomeçar' : corre ? 'Pausar' : dia >= o.dias ? 'Fazer nascer' : 'Incubar');
    const ab = abas([['ninho', 'Ninho'], ['luz', 'Contra a luz'], ['tomo', 'Tomografia']], 'ninho', (k) => { modo = k; if (nasceu && k !== 'ninho') volta(o.dias * .9); eg.visible = k === 'tomo'; som.toque(); pinta(); }); ab.classList.add('camadas');
    const FASE = [[.02, 'A gema alimenta um ponto quase invisível.'], [.18, 'O coração começa a bater e os vasos se espalham.'], [.4, 'Cabeça, cauda e patas já aparecem. Os olhos são enormes.'], [.65, 'Os ossos endurecem e os primeiros dentes surgem.'], [.88, 'O filhote dobra o corpo e ocupa quase todo o ovo.'], [1, 'Ele empurra a câmara de ar e respira pela primeira vez.']];
    function pinta() { const p = dia / o.dias; dados.replaceChildren(dado('Ovo', `${br(o.comp * 100)} × ${br(o.larg * 100)} cm`), dado('Incubação', `cerca de ${br(o.dias)} dias`), dado('Ritmo', vel() ? `${br(vel() * 100)}% do ideal` : 'parado'), dado('Sobrevivência', `${br(Math.max(2, 82 * (1 - risco)))}%`)); est.textContent = nasceu ? 'Nasceu. Em poucas horas já fica de pé e segue os adultos.' : !vel() ? 'Nesta temperatura o embrião não se desenvolve.' : (FASE.find((f) => p <= f[0]) || FASE.at(-1))[1]; }
    function volta(d) { nasceu = false; aberto = 0; u.uAbre.value = u.uRacha.value = 0; if (bebe) bebe.visible = false; dia = d; risco = 0; rd.poe(d); pb(); pinta(); }
    async function nasce() {
        if (nasceu) return; nasceu = true; aberto = 0; corre = false; pb(); ab.vai('ninho', false); modo = 'ninho'; eg.visible = false; pinta();
        if (!bebe) { await ctx.espera(an.carrega()); if (palco.scene !== s) return; bebe = new THREE.Group(); const k = fEsc / an.comp; bebe.scale.setScalar(k); bebe.add(an.g); s.add(bebe); /* proporções de filhote: cabeça e olhos grandes, focinho e cauda curtos */ an.ossos.head.scale.setScalar(o.filho === 'sauroposeidon' ? 1.7 : 1.35); an.pescoco.forEach((b) => b.scale.setScalar(o.filho === 'sauroposeidon' ? .92 : 1)); an.u.uMolhado.value = .9; an.u.uEscama.value *= .45; an.contatos?.forEach((q) => { q.visible = false; }); an.corpoSombra && (an.corpoSombra.visible = false); }
        bebe.visible = true; bebe.rotation.y = .5; som.quebra(1); [300, 700, 900, 1500, 1700].forEach((t) => setTimeout(() => nasceu && som.quebra(.8), t)); setTimeout(() => { if (nasceu && palco.scene === s) { an.ruge(.6); som.voz(3, 'cinema', .4); } }, 3400);
    }
    ctx.acoes(h('div.palco-topo', ab), h('div.palco-base', bt));
    ctx.painel(h('div.ficha', h('p.olho', 'Berçário'), h('h2', `Ovo de ${o.nome}`), h('div.chips', Object.entries(OVOS).map(([k, v]) => h('a.chip', { href: `#/bercario/${k}`, 'aria-current': k === qual }, v.nome))), h('p.guia', o.texto), rd, rt, est, dados, h('details.mais', h('summary', 'E clonar, daria certo?'), h('div', h('p', 'No cinema, o DNA vem de mosquitos presos em âmbar. Na prática, o DNA se quebra: a meia-vida medida em ossos de moa é de 521 anos. O mais antigo já lido tem cerca de 2 milhões de anos. Os dinossauros sumiram há 66 milhões. O âmbar é real e guarda insetos lindos, mas nenhum DNA de dinossauro.'))), h('p.nota', `${o.nota} O efeito da temperatura é um modelo ilustrativo, inspirado em crocodilos e aves.`)), 'Berçário');
    const enq = (d = 0) => palco.enquadra(new THREE.Vector3(0, topo + o.comp * .42, 0), Math.max(o.comp * .95, o.larg * 1.5), o.comp * .82, .55, .2, d); palco.cam.near = .01; palco.piso = topo + .02; enq(); pb(); pinta();
    const bg = { ei: s.environmentIntensity, sol: cen.sol.intensity };
    palco.quadros.add((dt) => {
        cen.foca(palco.cam.position.distanceTo(palco.orbita.target), .011);
        u.uT.value += dt; if (corre) { const v = vel(); dia = Math.min(o.dias, dia + dt * v * o.dias / 22); risco = limita(risco + dt * Math.max(0, Math.abs(temp - 34) - 3.5) * .02, 0, 1); rd.poe(dia); pinta(); if (dia >= o.dias) nasce(); }
        const p = dia / o.dias; u.uProg.value = rumo(u.uProg.value, suave(0, 1, p) * .97 + .02, 5, dt); escuro = rumo(escuro, modo === 'ninho' ? 0 : modo === 'luz' ? .965 : .93, 4, dt); u.uLuz.value = rumo(u.uLuz.value, modo === 'luz' ? 1 : 0, 5, dt); u.uTomo.value = rumo(u.uTomo.value, modo === 'tomo' ? 1 : 0, 5, dt); ovo.material.depthWrite = modo !== 'tomo';
        s.environmentIntensity = bg.ei * (1 - escuro); cen.sol.intensity = bg.sol * (1 - escuro); cen.mat.uniforms.ganho.value = 1 - escuro; luz.intensity = u.uLuz.value * o.comp * o.comp * 5; eg.scale.setScalar(ajusteE * (.16 + .84 * u.uProg.value)); eg.rotation.y += dt * .35; osso.material.emissiveIntensity = .3 + .1 * Math.sin(u.uT.value * 2);
        const frente = Math.atan2(palco.cam.position.x, palco.cam.position.z); irmaos.children.forEach((q) => { q.visible = modo === 'ninho' || Math.cos(Math.atan2(q.position.x, q.position.z) - frente) < .55; });
        const mexe = nasceu ? 1 - suave(0, 2.4, aberto) : suave(.75, 1, p) * (Math.sin(u.uT.value * .9) > .8 ? 1 : 0); g.rotation.z = .13 + mexe * Math.sin(u.uT.value * 17) * .022;
        if (nasceu && bebe) { aberto += dt; u.uRacha.value = suave(0, 1.9, aberto); u.uAbre.value = suave(1.7, 4, aberto); if (bebe) { const k = suave(1.6, 4.2, aberto), alt = an.alt * bebe.scale.x; bebe.position.set(0, topo + THREE.MathUtils.lerp(-alt * .55, o.comp * .02, k), 0); an.olharAlvo.set(Math.sin(u.uT.value * .8) * .5, .1); an.u.uMolhado.value = .9 - .5 * suave(4, 14, aberto); an.update(dt); if (aberto > 6 && Math.floor(aberto / 5) !== Math.floor((aberto - dt) / 5)) { an.ruge(.5); som.voz(3, 'cinema', .3 + Math.random() * .4); } } }
    });
    return { titulo: 'Berçário', mede: () => enq(), nasce, poe: (d) => { dia = d * o.dias; rd.poe(dia); pinta(); } };
}
