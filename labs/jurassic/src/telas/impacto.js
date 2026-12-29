import * as THREE from 'three';
import { h, icone, regua, dado } from '../ui.js';
import { br } from '../dados.js';
import { Terra, asteroide, naEsfera } from '../terra.js';
import { limita, suave } from '../motor.js';
import { som } from '../som.js';

/**
 * Física do impacto (escalas de Collins, Melosh e Marcus, 2005):
 * energia E = π/12 · ρ · D³ · v²
 * cratera transitória Dt = 1,161 · (ρ/ρalvo)^(1/3) · D^0,78 · v^0,44 · g^-0,22 · sen(θ)^(1/3)
 * cratera final Df = 1,17 · Dt^1,13 / 3,2^0,13 (km), quando Dt passa de 2,56 km; abaixo disso Df = 1,25 · Dt
 * magnitude sísmica M = 0,67 · log10(E) - 5,87
 * O clima é uma curva ilustrativa: usa como teto a queda de cerca de 26 °C de Brugger e colegas (2017).
 */
export function calcula({ D, v, ang, rho }) {
    const m = D * 1000, V = v * 1000, E = Math.PI / 12 * rho * m ** 3 * V ** 2, t = 1.161 * Math.cbrt(rho / 2750) * m ** .78 * V ** .44 * 9.81 ** -.22 * Math.cbrt(Math.sin(ang * Math.PI / 180)) / 1000;
    const cratera = t > 2.56 ? 1.17 * t ** 1.13 / 3.2 ** .13 : 1.25 * t, mag = .67 * Math.log10(E) - 5.87, f = limita((Math.log10(E) - 20.6) / 3.1, 0, 1);
    return { E, cratera, mag, f, frio: 26 * f ** 1.3, bombas: E / 6.3e13 };
}
const POT = (x) => { const e = Math.floor(Math.log10(x)); return `${br(x / 10 ** e, 1)} × 10${String(e).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])}`; };

const ETAPAS = [['Chegada', 'O asteroide cruza a atmosfera em um ou dois segundos. Não há tempo de reagir.'], ['Impacto', 'Rocha e enxofre viram vapor. O clarão é mais brilhante do que o Sol visto daqui.'], ['Primeiras horas', 'Ondas gigantes varrem o Golfo. Detritos voltam do espaço em brasa e aquecem o ar no mundo todo.'], ['Primeiras semanas', 'Fuligem, poeira fina e enxofre fecham o céu. A luz some.'], ['Primeiros anos', 'Sem luz, as plantas param. Primeiro caem os herbívoros, depois os predadores.'], ['Décadas depois', 'O céu limpa devagar. Samambaias cobrem o chão queimado, e pequenos mamíferos e aves herdam o mundo.']];

export async function abre(ctx) {
    const { palco } = ctx, s = palco.scene, terra = await new Terra(s).carrega(); som.ambiente('espaco'); palco.cam.near = .005; palco.cam.far = 900; palco.piso = -9; palco.orbita.minPolarAngle = .4; palco.orbita.maxPolarAngle = 2.6;
    const P = { D: 17, v: 12, ang: 60, rho: 2630 }, alvo = naEsfera(20, -72), u = terra.u; u.imp.value.copy(alvo); u.sol.value.copy(naEsfera(16, -12)).normalize();
    const norte = new THREE.Vector3(0, 1, 0), leste = new THREE.Vector3().crossVectors(norte, alvo).normalize(), nn = new THREE.Vector3().crossVectors(alvo, leste).normalize(), ne = leste.clone().add(nn).normalize();
    const roc = await asteroide(); if (palco.scene !== s) return null; roc.material.uniforms.sol.value = u.sol.value; s.add(roc);
    const lado = Math.atan2(alvo.x, alvo.z), enq = (d = 0) => palco.enquadra(new THREE.Vector3(0, 0, 0), 1.3, 1.24, lado + .42, .2, d);
    const clarao = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new THREE.Color(1, .8, .5) } }, vertexShader: 'varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 n, v; uniform float k; uniform vec3 c; void main(){ float d = max(dot(n, v), 0.); gl_FragColor = vec4(c * (pow(d, 2.5) * 2.2 + pow(d, 14.) * 5.) * k, 1.); }' })); clarao.position.copy(alvo); s.add(clarao);
    /* ejeção: cada fragmento sai em cone e segue um arco sobre a esfera até reentrar */
    const N = 9000, dir = new Float32Array(N * 3), par = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const a = Math.random() * 6.283; dir.set(leste.clone().multiplyScalar(Math.cos(a)).addScaledVector(nn, Math.sin(a)).toArray(), i * 3); const v = Math.random() ** 2; par.set([v * 2.9 + .05, .08 + v * .75 * (.6 + Math.random() * .8), .4 + v * 2.2 + Math.random() * .4, Math.random()], i * 4); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(dir, 3)); eg.setAttribute('par', new THREE.BufferAttribute(par, 4));
    const ej = new THREE.Points(eg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: -1 }, f: { value: 1 }, o: { value: alvo }, px: { value: 900 } }, vertexShader: 'attribute vec4 par; uniform float t, f, px; uniform vec3 o; varying float b, r; void main(){ float k = t / par.z; float a = par.x * k * f; vec3 d = o * cos(a) + position * sin(a); float hh = 1. + par.y * f * 4. * k * (1. - k); vec4 p = modelViewMatrix * vec4(d * hh, 1.); b = step(0., t) * step(k, 1.) * (.35 + .65 * smoothstep(.75, 1., k) + .8 * smoothstep(.25, 0., k)); r = par.w; gl_PointSize = clamp((.004 + .012 * r * r) * px / -p.z, 1., 9.); gl_Position = projectionMatrix * p; if (b <= 0.) gl_Position = vec4(2., 2., 2., 1.); }', fragmentShader: 'varying float b, r; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(vec3(1.5, .35, .06), vec3(1.6, .9, .4), r) * b * pow(max(1. - d, 0.), 1.5), 1.); }' })); ej.frustumCulled = false; s.add(ej);

    let R = calcula(P), T = -1, corre = false; const etapa = h('p.etapa'), conta = h('p.guia', { 'aria-live': 'polite' }), res = h('dl.dados'), veredito = h('p.selo');
    const pinta = () => { R = calcula(P); res.replaceChildren(dado('Energia', `${POT(R.E)} J`), dado('Bombas de Hiroshima', R.bombas >= 1e9 ? `${br(R.bombas / 1e9, 1)} bilhões` : R.bombas >= 1e6 ? `${br(R.bombas / 1e6, 1)} milhões` : br(R.bombas)), dado('Cratera', `${br(R.cratera)} km`), dado('Tremor', `magnitude ${br(R.mag, 1)}`), dado('Queda de temperatura', `até ${br(R.frio)} °C`)); veredito.textContent = R.f > .72 ? 'Extinção em massa' : R.f > .35 ? 'Colapso climático global' : R.f > .08 ? 'Desastre continental' : 'Desastre regional'; veredito.dataset.nivel = R.f > .72 ? 3 : R.f > .35 ? 2 : 1; };
    const muda = (k) => (v) => { P[k] = v; pinta(); if (!corre && T > 5) volta(); };
    const rs = [regua('Diâmetro', { min: 1, max: 25, valor: P.D, un: ' km', muda: muda('D') }), regua('Velocidade', { min: 11, max: 40, valor: P.v, un: ' km/s', muda: muda('v') }), regua('Ângulo', { min: 15, max: 90, passo: 5, valor: P.ang, un: '°', muda: muda('ang') }), regua('Densidade', { min: 1000, max: 8000, passo: 10, valor: P.rho, un: ' kg/m³', fmt: (v) => br(v), muda: muda('rho') })];
    const bt = h('button.primario', { type: 'button', onclick: () => { if (corre) { T = 24; return; } ctx.comSom(() => {}); volta(); corre = true; T = 0; bt.replaceChildren(icone('prox'), 'Pular para o fim'); } }, icone('toca'), 'Soltar o asteroide');
    const pres = h('div.chips', [['Chicxulub', 17, 12, 60, 2630], ['Só 1 km', 1, 20, 45, 2600], ['Metálico', 10, 20, 45, 7800]].map(([n, ...x]) => h('button.chip', { type: 'button', onclick: () => { ['D', 'v', 'ang', 'rho'].forEach((k, i) => { P[k] = x[i]; rs[i].poe(x[i]); }); pinta(); if (!corre) volta(); } }, n)));
    const linha = h('ol.fases', ETAPAS.map(([n], i) => h('li', h('button', { type: 'button', onclick: () => { corre = false; T = [1.5, 5, 9, 13, 17.5, 23.9][i]; som.toque(); aplica(0); pinta2(); fimBt(); } }, n))));
    const fimBt = () => bt.replaceChildren(icone('gira'), 'Repetir'); let ue = -2;
    function pinta2() { const i = T < 0 ? -1 : T < 4 ? 0 : T < 7 ? 1 : T < 11 ? 2 : T < 15.5 ? 3 : T < 20 ? 4 : 5; if (i === ue) return; ue = i; etapa.textContent = i < 0 ? 'Há 66 milhões de anos' : ETAPAS[i][0]; conta.textContent = i < 0 ? 'Aperte o botão e solte o asteroide que caiu no atual México. Depois teste outros tamanhos.' : R.f < .35 && i > 2 ? 'Com esta energia o céu não se fecha por completo. O estrago fica grande perto do ponto de queda, e a vida segue no resto do planeta.' : ETAPAS[i][1]; [...linha.children].forEach((l, k) => l.firstChild.setAttribute('aria-current', k === i)); }
    function volta() { T = -1; corre = false; bt.replaceChildren(icone('toca'), 'Soltar o asteroide'); aplica(0); pinta2(); }
    const tmp = new THREE.Vector3();
    function aplica(dt) {
        const k = T < 0 ? 0 : limita(T / 4, 0, 1), a = P.ang * Math.PI / 180, d = tmp.copy(alvo).multiplyScalar(Math.sin(a)).addScaledVector(ne, Math.cos(a)), dist = T < 0 ? .62 : .62 * (1 - k) ** 1.15, raio = .016 + P.D * .0042 * (T < 0 ? 1 : 1 - k * .55);
        roc.visible = T < 4; roc.position.copy(alvo).addScaledVector(d, dist + raio * .4); if (T < 0) roc.position.addScaledVector(alvo, .06); roc.scale.setScalar(raio); roc.rotation.x += dt * .35; roc.rotation.y += dt * .22; roc.material.uniforms.brasa.value = suave(.9, 1, k) * 4;
        const f = R.f, t = T - 4, vale = t >= 0; clarao.visible = vale && t < 5; clarao.scale.setScalar(.02 + (.10 + f * .30) * (1 - Math.exp(-Math.max(t, 0) * 1.3))); clarao.material.uniforms.k.value = vale ? Math.exp(-t * .95) * 1.7 : 0; clarao.material.uniforms.c.value.setRGB(1, .85 - Math.min(Math.max(t, 0) * .14, .5), .6 - Math.min(Math.max(t, 0) * .2, .5));
        ej.material.uniforms.t.value = vale ? t * .55 : -1; ej.material.uniforms.f.value = .12 + f * .88; u.cratera.value = vale ? limita(R.cratera / 6371 * 1.6, 0, .09) * suave(0, 1.2, t) : 0;
        u.onda.value = vale ? t * .42 : -1; u.calor.value = vale ? f * suave(.6, 3, t) * (1 - suave(5, 8, t)) * .9 : 0; u.fogo.value = vale ? f * f * suave(2, 5, t) * (1 - suave(8, 11.5, t)) : 0; u.fuligem.value = vale ? f * suave(3.5, 9.5, t) * (1 - suave(13.5, 20, t) * .97) : 0; u.frio.value = vale ? f * suave(8, 12, t) * (1 - suave(16.5, 20, t) * .8) : 0;
    }
    ctx.painel(h('div.ficha', etapa, conta, linha, pres, h('details.mais', h('summary', 'Montar o meu asteroide'), h('div.reguas', rs)), veredito, res, h('p.nota', 'Energia, cratera e tremor seguem as escalas de Collins e colegas (2005). O frio é uma aproximação, com teto em torno do que calculou Brugger e equipe (2017). O asteroide aparece bem maior do que seria nesta escala.')), 'Impacto'); ctx.acoes(h('div.palco-base', bt));
    pinta(); volta(); enq(); let ex = false;
    palco.quadros.add((dt) => { terra.quadro(dt); if (corre) { const a = T; T += dt * (ctx.reduzido ? 1.6 : 1); if (a < 4 && T >= 4 && !ex) { ex = true; som.explosao(); if (!ctx.reduzido) treme = 1; } if (T >= 24) { T = 24; corre = false; fimBt(); } pinta2(); } if (T < 4) ex = false; aplica(dt); if (treme > 0) { treme -= dt * .9; palco.cam.position.x += (Math.random() - .5) * .012 * treme * R.f; palco.cam.position.y += (Math.random() - .5) * .012 * treme * R.f; } }); let treme = 0;
    return { titulo: 'O impacto', mede: () => enq() };
}
