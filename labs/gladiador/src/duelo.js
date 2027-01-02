/**
 * Gladiador · o duelo jogável.
 *
 * As regras (regras.js) decidem posição, tempo e dano. Aqui elas viram corpo, câmera, som e painel:
 *   CORPO    cada estado das regras escolhe uma postura de luta.js; as molas fazem a passagem.
 *   CÂMERA   atrás e ao lado do jogador, sempre com os dois no quadro.
 *   AVISO    a arma do rival brilha quando o golpe sai. Dourado: escudo ou aparo. Vermelho: só esquiva.
 *   TEMPO    o impacto segura a cena por alguns centésimos e o aparo a desacelera.
 */
import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, TAU } from '../../shared/gfx/core.js';
import { createPad } from '../../shared/gamepad.js';
import { CENTRO_Z } from './medidas-arena.js';
import { CLASSES, criaDuelo, GOLPES } from './regras.js';

const $ = id => document.getElementById(id);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const volta = a => Math.atan2(Math.sin(a), Math.cos(a));

const TONTO = { me: [0.36, 0.90, 0.20], le: [0.5, -0.2, 0.9], md: [-0.42, 0.84, 0.05], ld: [-0.3, -0.35, 0.9], incl: 0.40, bacia: -0.19, giro: 0.28 };
const TONTO_DOIS = { me: [0.22, 0.88, 0.34], le: [0.5, -0.4, 0.8], md: [-0.30, 0.94, -0.06], ld: [0.5, -0.4, 0.8], incl: 0.42, bacia: -0.19, giro: 0.2 };
const PRESO = { me: [0.13, 1.12, 0.26], md: [-0.16, 1.10, 0.20], le: [0.2, 0.1, 1], ld: [0.3, 0.6, 0.7], incl: 0.34, bacia: -0.22, giro: 0.1 };
const AGACHA = { bacia: -0.27, incl: 0.42, giro: -0.15 };
const SAUDA = { md: [-0.24, 1.86, 0.08], ld: [0, 1, 0.06], incl: -0.03, bacia: -0.02, giro: 0 };
const REPOUSO = { me: [0.30, 1.0, 0.22], md: [-0.34, 0.86, 0.10], ld: [0, -0.35, 1], incl: 0.04, bacia: -0.03, giro: -0.1 };
const RENDE = { me: [0.34, 0.86, 0.16], le: [0.8, 0.1, 0.5], md: [-0.20, 1.62, 0.16], ld: [0, 1, 0.12], dedoD: 1, incl: 0.05, giro: 0 };
const RENDE_DOIS = { me: [0.16, 1.60, 0.20], le: [0, 1, 0.1], dedoE: 1, md: [-0.24, 0.86, 0.20], ld: [0, -0.4, 1], incl: 0.10, giro: 0 };

/** Lugar da luta. `areia` em semieixos, `muro` onde a câmera para, `alto` é o nível do piso. */
const LUGARES = {
    forum: { epoca: 'cesar', areia: [10.5, 15], muro: [13.9, 31], alto: 0.065, hora: 15.1 },
    coliseu: { epoca: 'inauguracao', areia: [13, 18], muro: [22.8, 39.5], alto: 0.02, hora: 14.6 }
};

/* ---------------------------------------------------------------- efeitos */

/** Pó e faíscas em dois conjuntos de pontos reaproveitados em círculo. */
function criaPoeira(cena, n, aditivo) {
    const pos = new Float32Array(n * 3).fill(-999);
    const cor = new Float32Array(n * 4);
    const tam = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aCor', new THREE.BufferAttribute(cor, 4));
    g.setAttribute('aTam', new THREE.BufferAttribute(tam, 1));
    const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { uPx: { value: 800 } },
        vertexShader: 'attribute vec4 aCor; attribute float aTam; uniform float uPx; varying vec4 vC; void main() { vC = aCor; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(220.0, aTam * uPx * projectionMatrix[1][1] * 0.5 / max(0.2, -p.z)); }',
        fragmentShader: `varying vec4 vC; void main() { float d = length(gl_PointCoord * 2.0 - 1.0); if (d > 1.0) discard; gl_FragColor = vec4(vC.rgb, vC.a * ${aditivo ? 'pow(1.0 - d, 1.6)' : '(1.0 - d) * (1.0 - d * 0.4)'}); }`
    });
    const o = new THREE.Points(g, m);
    o.frustumCulled = false;
    o.renderOrder = 5;
    cena.add(o);
    const p = Array.from({ length: n }, () => ({ v: V3(), t: 9, vida: 1, tam: 1, cresce: 0, queda: 0, freio: 1, a: 1 }));
    let k = 0;
    let vivos = 0;
    return {
        objeto: o,
        solta(onde, v, { vida = 0.5, tam: s = 0.05, cresce = 0, queda = 9, freio = 1, c = [1, 1, 1], a = 1 } = {}) {
            const q = p[k];
            pos.set([onde.x, onde.y, onde.z], k * 3);
            cor.set([...c, a], k * 4);
            Object.assign(q, { t: 0, vida, tam: s, cresce, queda, freio, a });
            q.v.copy(v);
            k = (k + 1) % n;
            vivos = 2;
        },
        atualiza(dt, px, piso) {
            if (!vivos) { o.visible = false; return; }
            o.visible = true;
            m.uniforms.uPx.value = px;
            let algum = false;
            for (let i = 0; i < n; i++) {
                const q = p[i];
                if (q.t >= q.vida) { tam[i] = 0; continue; }
                algum = true;
                q.t += dt;
                q.v.y -= q.queda * dt;
                q.v.multiplyScalar(Math.exp(-q.freio * dt));
                pos[i * 3] += q.v.x * dt;
                pos[i * 3 + 1] = Math.max(piso + 0.015, pos[i * 3 + 1] + q.v.y * dt);
                pos[i * 3 + 2] += q.v.z * dt;
                const u = clamp(q.t / q.vida);
                tam[i] = q.tam + q.cresce * u;
                cor[i * 4 + 3] = q.a * (1 - u) ** 1.4;
            }
            vivos = algum ? 1 : 0;
            for (const nome of ['position', 'aCor', 'aTam']) g.attributes[nome].needsUpdate = true;
        }
    };
}

/** Fita que segue o terço final da lâmina enquanto o golpe corre. */
function criaRastro(cena) {
    const N = 14;
    const pos = new Float32Array(N * 6);
    const al = new Float32Array(N * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aA', new THREE.BufferAttribute(al, 1));
    const I = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(I);
    const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uCor: { value: new THREE.Color(1, 1, 1) } },
        vertexShader: 'attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying float vA; uniform vec3 uCor; void main() { gl_FragColor = vec4(uCor, vA * vA * 0.55); }'
    });
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    o.visible = false;
    o.renderOrder = 4;
    cena.add(o);
    const fila = [];
    return {
        objeto: o,
        cor: m.uniforms.uCor.value,
        limpa() { fila.length = 0; o.visible = false; },
        atualiza(arma, ativo) {
            if (ativo && arma.userData.ponta) {
                const q = arma.userData.ponta;
                fila.unshift([arma.localToWorld(V3(q.x, q.y, q.z)), arma.localToWorld(V3(q.x * 0.5, q.y * 0.62, 0))]);
                if (fila.length > N) fila.pop();
            } else if (fila.length) { fila.pop(); fila.pop(); }
            o.visible = fila.length > 1;
            if (!o.visible) return;
            for (let i = 0; i < N; i++) {
                const [a, b] = fila[Math.min(i, fila.length - 1)];
                pos.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
                const v = i < fila.length ? 1 - i / fila.length : 0;
                al[i * 2] = v;
                al[i * 2 + 1] = v * 0.1;
            }
            g.attributes.position.needsUpdate = g.attributes.aA.needsUpdate = true;
        }
    };
}

function criaBrilho(cena) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 60);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.16, 'rgba(255,255,255,.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#fff';
    for (const [a, l] of [[0, 62], [Math.PI / 2, 62], [Math.PI / 4, 26], [-Math.PI / 4, 26]]) {
        x.save();
        x.translate(64, 64);
        x.rotate(a);
        x.beginPath();
        x.moveTo(-l, 0); x.quadraticCurveTo(0, -2.6, l, 0); x.quadraticCurveTo(0, 2.6, -l, 0);
        x.fill();
        x.restore();
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.visible = false;
    s.renderOrder = 9;
    cena.add(s);
    return s;
}

/** Rede aberta no ar e, depois do acerto, caída sobre o corpo. */
function criaRede(elenco, grupo) {
    const chao = elenco.rede();
    const malha = chao.material;
    const voa = new THREE.Mesh(new THREE.CircleGeometry(1.15, 30, 0, TAU), malha);
    const p = voa.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.1 * Math.sin(p.getX(i) * 5) * Math.cos(p.getY(i) * 4));
    voa.geometry.computeVertexNormals();
    const perfil = [[0.02, 1.95], [0.16, 1.93], [0.24, 1.80], [0.34, 1.52], [0.44, 1.38], [0.50, 1.05], [0.56, 0.72], [0.66, 0.42], [0.78, 0.26]].map(q => new THREE.Vector2(...q));
    const cai = new THREE.Mesh(new THREE.LatheGeometry(perfil, 40), malha);
    const q = cai.geometry.attributes.position;
    for (let i = 0; i < q.count; i++) {
        const a = Math.atan2(q.getX(i), q.getZ(i));
        const k = 1 + 0.10 * Math.sin(a * 7 + q.getY(i) * 3) + 0.05 * Math.sin(a * 13);
        q.setX(i, q.getX(i) * k);
        q.setZ(i, q.getZ(i) * k);
    }
    cai.geometry.computeVertexNormals();
    for (const o of [voa, cai, chao]) { o.visible = false; o.castShadow = true; grupo.add(o); }
    const e = { t: 9, de: V3(), para: V3(), alvo: null };
    return {
        lanca(de, para) { e.t = 0; e.de.copy(de); e.para.copy(para); voa.visible = true; chao.visible = false; },
        prende(L) { e.alvo = L; voa.visible = false; cai.visible = true; },
        solta(y) { if (!e.alvo) return; chao.position.set(e.alvo.x - Math.sin(e.alvo.r) * 0.5, y, e.alvo.z - Math.cos(e.alvo.r) * 0.5); chao.visible = true; cai.visible = false; e.alvo = null; },
        limpa() { e.alvo = null; e.t = 9; voa.visible = cai.visible = chao.visible = false; },
        get prende_() { return e.alvo; },
        atualiza(dt, y) {
            e.t += dt;
            if (voa.visible) {
                const u = e.t / 0.34;
                voa.position.lerpVectors(e.de, e.para, Math.min(u, 1.25));
                voa.position.y += 0.5 * Math.sin(Math.PI * clamp(u));
                voa.scale.setScalar(0.25 + 0.85 * smoothstep(0, 0.7, u));
                voa.lookAt(e.para.x * 2 - e.de.x, voa.position.y + 0.4, e.para.z * 2 - e.de.z);
                voa.rotateZ(e.t * 7);
                if (u > 1.25) { voa.visible = false; chao.position.set(voa.position.x, y, voa.position.z); chao.visible = true; }
            }
            if (e.alvo) {
                cai.position.set(e.alvo.x, e.alvo.y - 0.12, e.alvo.z);
                const s = 1 + 0.04 * Math.sin(e.t * 17);
                cai.scale.set(s, 0.93, 1 / s);
            }
        }
    };
}

/* ---------------------------------------------------------------- treino */

const LICOES = [
    { texto: ['Aproxime-se do rival.', 'W ou ↑', 'direcional para a frente'], ordem: null, passivo: true, ok: (d, c) => d.distancia() < d.A.c.alcance + 0.3 },
    { texto: ['Encadeie três golpes.', 'J ou clique esquerdo', 'Atacar'], ordem: null, passivo: true, ok: (d, c) => c.acerta >= 3 },
    { texto: ['Brilho dourado: segure o escudo e bloqueie.', 'segure K ou o botão direito', 'segure Defender'], ordem: 'ataca', ok: (d, c) => c.bloqueia + c.apara >= 1 },
    { texto: ['Agora erga o escudo no último instante. Isso é o aparo, e ele abre a guarda do rival.', 'toque K na hora do impacto', 'toque Defender na hora do impacto'], ordem: 'ataca', ok: (d, c) => c.apara >= 1, desiste: 5 },
    { texto: ['Brilho vermelho atravessa o escudo. Esquive.', 'Espaço com uma direção', 'Esquivar'], ordem: 'forte', ok: (d, c) => c.esquivou >= 1 },
    { texto: ['O rival se fechou. Empurre com o escudo para quebrar a guarda.', 'L', 'Empurrar'], ordem: 'guarda', ok: (d, c) => c.quebra >= 1 },
    { texto: ['O treino acabou. Vença o duelo e conquiste a plateia: variar e aparar contam mais que bater.', '', ''], ordem: null, fim: true, ok: () => true }
];

/* ---------------------------------------------------------------- cena */

export function criaCenaDuelo({ stage, canvas, arena, elenco, camera, som, tempo, vida, defineHora, stick, aoSair }) {
    const grupo = new THREE.Group();
    grupo.visible = false;
    stage.scene.add(grupo);
    const leve = stage.tier === 'low';
    const po = criaPoeira(grupo, leve ? 90 : 190, false);
    const fagulha = criaPoeira(grupo, leve ? 60 : 130, true);
    const rastros = [criaRastro(grupo), criaRastro(grupo)];
    const brilho = criaBrilho(grupo);
    const rede = criaRede(elenco, grupo);
    const corpos = new Map();
    const arbitro = elenco.arbitro();
    grupo.add(arbitro.grupo);
    const calmo = matchMedia('(prefers-reduced-motion: reduce)');
    const grosso = matchMedia('(pointer: coarse)');
    const est = { ativo: false, fase: 'fora', pausa: false, t: 0, tf: 0, lento: 1, lentoT: 0, treme: 0, az: 0, corte: true, falaT: 0, brilhoT: 9, licao: -1, conta: {}, licaoT: 0 };
    let d, A, B, luta, lugar, resolve;
    const olho = V3(), mira = V3(), _a = V3(), _b = V3(), _v = V3();

    function corpo(tipo, { prata = false, tecido }) {
        const k = `${tipo}-${prata}-${tecido}`;
        // dois lutadores iguais precisam de dois corpos
        for (const s of ['a', 'b']) {
            const c = corpos.get(k + s);
            if (c && c.grupo.visible) continue;
            if (c) return c;
            const novo = elenco.gladiador(tipo, { prata, tecido });
            corpos.set(k + s, novo);
            grupo.add(novo.grupo);
            return novo;
        }
        return null;
    }

    /* ------------------------------------------------ painel */
    const raiz = $('duelo');
    raiz.innerHTML = `
        <div id="placar">
            <div class="lado" id="ladoA"><p><b></b><span></span></p><div class="vigor" role="meter" aria-label="Seu vigor" aria-valuemin="0" aria-valuemax="100"><i class="atraso"></i><i></i></div><div class="folego"><i></i></div></div>
            <div id="favor" role="meter" aria-label="Favor da plateia" aria-valuemin="0" aria-valuemax="100"><svg viewBox="0 0 64 40" aria-hidden="true"><path class="base" d="M5 35A27 27 0 0 1 59 35" pathLength="100"/><path class="cheio" d="M5 35A27 27 0 0 1 59 35" pathLength="100"/></svg><b></b><span>Plateia</span></div>
            <div class="lado" id="ladoB"><p><b></b><span></span></p><div class="vigor" role="meter" aria-label="Vigor do rival" aria-valuemin="0" aria-valuemax="100"><i class="atraso"></i><i></i></div><div class="folego"><i></i></div></div>
        </div>
        <p id="fala" aria-live="off"></p>
        <div id="licao" role="status" hidden><span></span><p></p><kbd></kbd><button type="button" id="pulaLicao">Pular treino</button></div>
        <button type="button" id="pausaLuta" aria-label="Pausar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 6v12M15.500 6v12"/></svg></button>
        <button type="button" data-som aria-pressed="false" aria-label="Ligar o som"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="ondas" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="corte" d="M16 9.5l5 5m0-5l-5 5"/></svg></button>
        <div id="golpes">
            <button type="button" data-g="esquiva"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16c3-8 9-10 15-8M15 3.500L19.500 8 15 12.500M5 20h6"/></svg><span>Esquivar</span></button>
            <button type="button" data-g="especial"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v16M8 7c4 0 6 2 6 5s-2 5-6 5zM17 8l4 4-4 4"/></svg><span>Empurrar</span></button>
            <button type="button" data-g="defende"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.500c4.700-1.300 9.300-1.300 14 0v8.500c0 3.500-3 5.800-7 7.500-4-1.700-7-4-7-7.500zM12 9v5M9.500 11.500h5"/></svg><span>Defender</span></button>
            <button type="button" data-g="ataca"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4l-1 4.500L9.500 18 6 14.500 15.500 5zM8.500 20.500L3.500 15.500M6.500 17.500L3.500 20.500"/></svg><span>Atacar</span></button>
        </div>
        <p id="teclasLuta" aria-hidden="true"><kbd>WASD</kbd>mover<kbd>J</kbd>atacar<kbd>K</kbd>defender<kbd>L</kbd><span>empurrar</span><kbd>Espaço</kbd>esquivar</p>
        <div id="intervalo" hidden><div class="papel"><h2>Pausa</h2><dl></dl><div class="linha"><button type="button" class="primario" id="voltaLuta">Voltar à luta</button><button type="button" class="secundario" id="desiste">Deixar a arena</button></div></div></div>`;
    const el = {
        a: $('ladoA'), b: $('ladoB'), favor: $('favor'), fala: $('fala'), licao: $('licao'), golpes: $('golpes'), intervalo: $('intervalo')
    };
    const barras = [el.a, el.b].map(o => ({ nome: o.querySelector('b'), tipo: o.querySelector('span'), vigor: o.querySelector('.vigor'), cheio: o.querySelector('.vigor i:last-child'), atraso: o.querySelector('.atraso'), folego: o.querySelector('.folego i'), v: 1 }));
    const arcoFavor = el.favor.querySelector('.cheio');
    const numFavor = el.favor.querySelector('b');
    $('intervalo').querySelector('dl').innerHTML = [
        ['Atacar', 'J ou clique', 'três toques seguidos formam o combo; o terceiro pesa mais'],
        ['Defender', 'segure K', 'no último instante vira aparo e abre a guarda do rival'],
        ['Empurrar', 'L', 'quebra a guarda. O reciário lança a rede'],
        ['Esquivar', 'Espaço', 'única resposta ao brilho vermelho']
    ].map(([a, t, x]) => `<div><dt>${a} <kbd>${t}</kbd></dt><dd>${x}</dd></div>`).join('');

    function fala(t, tipo = '') {
        el.fala.textContent = t;
        el.fala.className = '';
        void el.fala.offsetWidth;
        el.fala.className = `viva ${tipo}`;
    }

    /* ------------------------------------------------ entrada */
    const teclas = new Set();
    const toque = { ataca: false, especial: false, esquiva: false, defende: false };
    const DIR = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [1, 0], ArrowLeft: [1, 0], KeyD: [-1, 0], ArrowRight: [-1, 0] };
    const MAPA = { KeyJ: 'ataca', KeyK: 'defende', KeyL: 'especial', Space: 'esquiva' };
    const segura = new Set();
    function aperta(a, v, quem) {
        if (!est.ativo) return;
        if (a === 'defende') { if (v) segura.add(quem); else segura.delete(quem); return; }
        if (v) { if (est.fase === 'entra') est.tf = 9; else toque[a] = true; }
    }
    window.addEventListener('keydown', e => {
        if (!est.ativo || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (est.fase === 'luta') pausa(!est.pausa); return; }
        if (est.pausa || est.fase === 'fora' || e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return;
        if (DIR[e.code]) { teclas.add(e.code); e.preventDefault(); return; }
        const a = MAPA[e.code];
        if (!a) return;
        e.preventDefault();
        if (!e.repeat) aperta(a, true, e.code);
    });
    window.addEventListener('keyup', e => { teclas.delete(e.code); if (MAPA[e.code]) aperta(MAPA[e.code], false, e.code); });
    const limpa = () => { teclas.clear(); segura.clear(); for (const k in toque) toque[k] = false; for (const b of el.golpes.children) b.classList.remove('ativo'); };
    window.addEventListener('blur', () => { limpa(); });
    canvas.addEventListener('pointerdown', e => {
        if (!est.ativo || e.pointerType !== 'mouse') { if (est.ativo && est.fase === 'entra') est.tf = 9; return; }
        if (e.button === 0) aperta('ataca', true, 'm0');
        else if (e.button === 2) aperta('defende', true, 'm2');
    });
    window.addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button === 2) aperta('defende', false, 'm2'); });
    canvas.addEventListener('contextmenu', e => { if (est.ativo) e.preventDefault(); });
    for (const b of el.golpes.children) {
        const a = b.dataset.g;
        b.addEventListener('pointerdown', e => {
            e.preventDefault();
            try { b.setPointerCapture(e.pointerId); } catch { /* toque já encerrado */ }
            b.classList.add('ativo');
            aperta(a, true, b);
            som.retoma();
        });
        for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { b.classList.remove('ativo'); aperta(a, false, b); });
        b.addEventListener('contextmenu', e => e.preventDefault());
        // leitor de tela e teclado sobre o botão
        b.addEventListener('click', e => { if (e.detail === 0) aperta(a, true, b); });
    }
    const pad = createPad({ ataca: 2, especial: 3, esquiva: 0, defende: 5, defende2: 7, pausa: 9 }, (a, v) => {
        if (!est.ativo) return;
        if (a === 'pausa') { if (v && est.fase === 'luta') pausa(!est.pausa); } else aperta(a === 'defende2' ? 'defende' : a, v, 'pad' + a);
    });
    function entrada() {
        const e = { mx: stick.x * -1, my: -stick.y, defende: segura.size > 0, ataca: toque.ataca, especial: toque.especial, esquiva: toque.esquiva };
        for (const k of teclas) { e.mx += DIR[k][0]; e.my += DIR[k][1]; }
        const dev = pad.poll();
        if (dev && Math.hypot(dev.axes[0], dev.axes[1]) > 0.2) { e.mx -= dev.axes[0]; e.my -= dev.axes[1]; }
        const l = Math.hypot(e.mx, e.my);
        if (l > 1) { e.mx /= l; e.my /= l; }
        toque.ataca = toque.especial = toque.esquiva = false;
        return e;
    }

    function pausa(v) {
        est.pausa = v;
        limpa();
        el.intervalo.hidden = !v;
        if (v) $('voltaLuta').focus({ preventScroll: true });
        else if (!grosso.matches) canvas.focus({ preventScroll: true });
    }
    $('pausaLuta').addEventListener('click', () => pausa(true));
    $('voltaLuta').addEventListener('click', () => pausa(false));
    $('desiste').addEventListener('click', () => termina({ desistiu: true }));
    document.addEventListener('visibilitychange', () => { if (document.hidden && est.ativo && est.fase === 'luta' && !est.pausa) pausa(true); });
    $('pulaLicao').addEventListener('click', () => poeLicao(LICOES.length - 1));

    /* ------------------------------------------------ treino */
    function poeLicao(i) {
        est.licao = i;
        est.licaoT = 0;
        est.conta = { acerta: 0, bloqueia: 0, apara: 0, esquivou: 0, quebra: 0, golpe: 0 };
        const L = LICOES[i];
        d.passivo = Boolean(L?.passivo);
        d.ordem = L?.ordem ?? null;
        d.piso.A = L && !L.fim ? 0.35 : 0;
        d.piso.B = L && !L.fim ? 0.55 : 0;
        el.licao.hidden = !L;
        if (!L) return;
        el.licao.querySelector('span').textContent = L.fim ? 'Duelo' : `${i + 1} de ${LICOES.length - 1}`;
        el.licao.querySelector('p').textContent = L.texto[0];
        const t = L.texto[grosso.matches ? 2 : 1];
        el.licao.querySelector('kbd').textContent = t;
        el.licao.querySelector('kbd').hidden = !t;
        $('pulaLicao').hidden = Boolean(L.fim);
    }
    function licoes(dt) {
        if (est.licao < 0) return;
        est.licaoT += dt;
        const L = LICOES[est.licao];
        if (!L) return;
        if (L.fim) { if (est.licaoT > 7) poeLicao(-1); return; }
        const passou = L.ok(d, est.conta) || L.desiste && est.conta.golpe >= L.desiste && est.conta.bloqueia >= 2;
        if (passou && est.licaoT > 0.9) { som.colhe(est.licao * 2); poeLicao(est.licao + 1); }
    }

    /* ------------------------------------------------ eventos das regras */
    const peito = L => (out, alto) => {
        // superfície do tronco voltada para quem ataca
        const o = L === A ? B : A;
        const a = Math.atan2(o.x - L.x, o.z - L.z);
        return out.set(L.x + Math.sin(a) * 0.15, L.y + alto * L.altura, L.z + Math.cos(a) * 0.15);
    };
    const corpoDe = q => (q === d.A ? A : B);
    function pan(L) {
        stage.camera.getWorldDirection(_v);
        const dx = L.x - stage.camera.position.x;
        const dz = L.z - stage.camera.position.z;
        return clamp((dz * _v.x - dx * _v.z) / Math.max(1, Math.hypot(dx, dz)), -1, 1);
    }
    function faz(alvo, lento, dura) { if (!calmo.matches || alvo) { est.lento = lento; est.lentoT = dura; } }
    function pulso(v) { est.treme = Math.max(est.treme, calmo.matches ? 0 : v); }
    function espirra(onde, n, forca) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * TAU;
            fagulha.solta(onde, _v.set(Math.cos(a) * forca * Math.random(), (0.3 + Math.random()) * forca * 0.7, Math.sin(a) * forca * Math.random()), { vida: 0.18 + Math.random() * 0.3, tam: 0.022 + Math.random() * 0.03, queda: 7, freio: 1.5, c: [3.2, 1.9, 0.8], a: 1 });
        }
    }
    function levanta(x, z, n, v = 1) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * TAU;
            _a.set(x + Math.cos(a) * 0.12, lugar.alto + 0.04, z + Math.sin(a) * 0.12);
            po.solta(_a, _v.set(Math.cos(a) * (0.3 + Math.random()) * v, (0.35 + Math.random() * 0.8) * v, Math.sin(a) * (0.3 + Math.random()) * v), { vida: 0.6 + Math.random() * 0.7, tam: 0.10 + Math.random() * 0.12, cresce: 0.55, queda: 0.7, freio: 2.6, c: [0.52, 0.42, 0.29], a: 0.34 });
        }
    }
    const urra = v => { arena.estado.clamor = Math.min(1, arena.estado.clamor + v); };
    const NOMES = { apara: 'Aparo!', esquiva: 'Esquiva perfeita', quebra: 'Guarda quebrada' };

    function reage(ev) {
        const L = ev.quem && corpoDe(ev.quem);
        if (est.licao >= 0) {
            const meu = ev.tipo === 'golpe' ? ev.quem === d.B : ev.quem === d.A;
            if (meu && ev.tipo in est.conta) est.conta[ev.tipo]++;
        }
        if (ev.tipo === 'golpe') {
            const o = L === A ? B : A;
            const lo = L === A ? d.B : d.A;
            L.age(ev.nome, o, { ritmo: ev.ritmo, peito: lo.defende ? null : peito(o) });
            const r = rastros[L === A ? 0 : 1];
            r.limpa();
            if (ev.forte) r.cor.setRGB(2.4, 0.34, 0.16); else r.cor.setRGB(1.3, 1.15, 0.9);
            som.corte(ev.forte, pan(L));
            if (L === B) {
                est.brilhoT = 0;
                est.brilhoForte = ev.forte || ev.nome === 'rede';
                brilho.material.color.setRGB(...(est.brilhoForte ? [3.4, 0.22, 0.10] : [2.6, 1.7, 0.6]));
                brilho.material.rotation = Math.random();
                if (est.brilhoForte) { som.tinido(); fala('Esquive', 'perigo'); }
            }
            if (ev.nome === 'rede') {
                est.rede = { t: TEMPO_REDE / ev.ritmo, de: L, para: o };
            }
        } else if (ev.tipo === 'acerta') {
            const V = corpoDe(ev.em);
            const f = ev.marca === 'fura' ? 0.4 : ev.marca === 'critico' || ev.marca === 'forte' ? 1.5 : 1;
            V.recua(f);
            V.canal.avanca.v -= 1.1 * f;
            V.canal.bacia.v -= 0.5 * f;
            peito(V)(_b, GOLPES[ev.nome]?.altura ?? 1.1);
            levanta(V.x, V.z, leve ? 4 : 7, 0.8 * f);
            for (let i = 0; i < 6 * f; i++) { const a = Math.random() * TAU; po.solta(_b, _v.set(Math.cos(a) * 0.9, Math.random() * 1.1, Math.sin(a) * 0.9), { vida: 0.35 + Math.random() * 0.3, tam: 0.05, cresce: 0.25, queda: 1.5, freio: 3, c: [0.60, 0.50, 0.37], a: 0.5 }); }
            som.baque(0.6 * f + 0.25, pan(V));
            faz(false, 0.08, 0.045 * f);
            pulso(V === A ? 0.055 * f : 0.03 * f);
            urra(0.10 * f);
            if (V === A) { raiz.classList.remove('ferido'); void raiz.offsetWidth; raiz.classList.add('ferido'); navigator.vibrate?.(28); } else navigator.vibrate?.(9);
            if (ev.marca === 'critico' && V === B) fala('Golpe certeiro');
        } else if (ev.tipo === 'bloqueia' || ev.tipo === 'apara') {
            const o = corpoDe(ev.de);
            _b.copy(L.nada.escudo ? L.mundo.escudo : L.mundo.me).lerp(o.mundo.ponta, 0.35);
            L.recua(ev.tipo === 'apara' ? 0.25 : 0.8);
            o.canal.avanca.v -= 0.7;
            espirra(_b, ev.tipo === 'apara' ? (leve ? 18 : 34) : (leve ? 6 : 12), ev.tipo === 'apara' ? 3.4 : 1.9);
            pulso(ev.tipo === 'apara' ? 0.045 : 0.02);
            if (ev.tipo === 'apara') {
                som.tinido();
                som.choque(1.1);
                faz(false, 0.22, 0.34);
                urra(0.26);
                navigator.vibrate?.([14, 30, 22]);
                fala(L === A ? NOMES.apara : 'Ele aparou', L === A ? 'bom' : 'perigo');
            } else { som.choque(0.85); faz(false, 0.12, 0.03); urra(0.05); }
        } else if (ev.tipo === 'quebra') {
            som.choque(1.3);
            som.baque(0.9, pan(L));
            pulso(0.06);
            urra(0.16);
            fala(ev.em === d.B ? NOMES.quebra : 'Sua guarda caiu', ev.em === d.B ? 'bom' : 'perigo');
        } else if (ev.tipo === 'abre') {
            L.interrompe();
            L.postura(L.dois ? TONTO_DOIS : TONTO, 11);
            L.estadoVisto = 'aberto';
        } else if (ev.tipo === 'esquiva') {
            L.interrompe();
            L.postura({ ...AGACHA, giro: -0.15 + ev.mx * 0.5 }, 15);
            levanta(L.x, L.z, leve ? 5 : 9, 1);
            som.corte(false, pan(L));
        } else if (ev.tipo === 'esquivou') {
            if (ev.perfeita && L === A) { faz(false, 0.28, 0.30); fala(NOMES.esquiva, 'bom'); }
            urra(0.12);
        } else if (ev.tipo === 'preso') {
            rede.prende(L);
            L.interrompe();
            L.postura(PRESO, 10);
            fala(L === A ? 'Toque rápido para se soltar' : 'Rede!', L === A ? 'perigo' : 'bom');
            urra(0.3);
        } else if (ev.tipo === 'ovacao') {
            fala('A plateia está com você', 'bom');
            som.festa();
            som.palmas(1, 0);
            arena.onda(A.r);
            for (let i = 0; i < 4; i++) vida.celebra(i);
        } else if (ev.tipo === 'fim') fecha();
    }
    const TEMPO_REDE = 0.24;

    /* ------------------------------------------------ começo e fim */

    /** Lente da luta: fundo desfocado, cantos mais escuros e um pouco mais de contraste. */
    const CINEMA = { dofRange: 11, dofMax: 0.5, vignette: 0.24, contrast: 1.07, bloom: 0.05 };
    const lente = Object.fromEntries(Object.keys(CINEMA).map(k => [k, stage.pipeline.params[k]]));
    lente.dofRange = 0;

    /**
     * @param q { rival, tipo, nivel, lugar, treino, nome, tipoRival, visual, empate, aprende, semente, sol }
     * Resolve com { d, desistiu } quando a cena da decisão termina.
     */
    function comeca(q) {
        luta = q;
        lugar = LUGARES[q.lugar];
        for (const c of corpos.values()) c.grupo.visible = false;
        A = corpo(q.tipo, { tecido: 0x3a4250, ...q.visual });
        A.grupo.visible = true;
        B = corpo(q.tipoRival, { tecido: 0x6b2f24, ...q.visualRival });
        B.grupo.visible = true;
        arbitro.grupo.visible = true;
        d = criaDuelo({ jogador: q.tipo, rival: q.tipoRival, nivel: q.nivel, semente: q.semente, areia: lugar.areia, treino: q.treino, empate: q.empate, folegoSol: q.sol ?? 1, favorInicial: q.favor ?? 30, vidaInicial: q.vida ?? null });
        d.poe(0, -2.0, 0, 2.0);
        for (const [L, k] of [[A, d.A], [B, d.B]]) {
            L.poe(k.x, k.z + CENTRO_Z, k.r);
            Object.assign(L, { y: lugar.alto, queixo: 0, guia: null, largou: false, estadoVisto: 'livre' });
            L.olha = null;
            L.postura(SAUDA, 6);
        }
        arbitro.y = lugar.alto;
        arbitro.poe(-3.2, CENTRO_Z, Math.PI / 2);
        arbitro.postura({});
        arena.epoca(lugar.epoca);
        defineHora(q.hora ?? lugar.hora);
        stage.shadowRadius = 9;
        Object.assign(stage.pipeline.params, CINEMA);
        arena.estado.clamor = 0.45;
        vida.limpaPetalas();
        rede.limpa();
        rastros.forEach(r => r.limpa());
        brilho.visible = false;
        grupo.visible = true;
        Object.assign(est, { ativo: true, fase: 'entra', pausa: false, tf: 0, lento: 1, lentoT: 0, treme: 0, az: 0, corte: true, brilhoT: 9, rede: null });
        el.intervalo.hidden = true;
        el.fala.className = '';
        barras[0].nome.textContent = 'Aulo Vétio';
        barras[0].tipo.textContent = CLASSES[q.tipo].nome;
        barras[1].nome.textContent = q.nome;
        barras[1].tipo.textContent = CLASSES[q.tipoRival].nome;
        barras[0].v = d.A.vida / d.A.vidaMax;
        barras[1].v = 1;
        const especial = CLASSES[q.tipo].especial === 'rede' ? 'Rede' : 'Empurrar';
        el.golpes.querySelector('[data-g="especial"] span').textContent = especial;
        $('teclasLuta').querySelector('span').textContent = especial.toLowerCase();
        el.licao.hidden = true;
        est.licao = -1;
        limpa();
        raiz.hidden = false;
        document.body.classList.add('em-duelo');
        document.body.classList.remove('decide');
        if (!grosso.matches) canvas.focus({ preventScroll: true });
        som.trompa([0, 2, 4]);
        painel();
        return new Promise(r => { resolve = r; });
    }

    function fecha() {
        est.fase = 'fim';
        est.tf = 0;
        limpa();
        document.body.classList.add('decide');
        el.licao.hidden = true;
        el.fala.className = '';
        faz(true, 0.26, 0.9);
        urra(0.5);
        som.palmas(1.1, 0);
        for (const L of [A, B]) L.guia = null;
        for (const [L, k] of [[A, d.A], [B, d.B]]) { L.alvo.set(k.x, 0, k.z + CENTRO_Z); L.vmax = 1.1; }
        rede.solta(lugar.alto);
    }

    function termina(extra = {}) {
        if (!est.ativo) return;
        est.ativo = false;
        est.fase = 'fora';
        el.intervalo.hidden = true;
        limpa();
        document.body.classList.remove('em-duelo', 'decide');
        raiz.hidden = true;
        const r = resolve;
        resolve = null;
        r?.({ d, luta, ...extra });
    }
    /** Tira a cena do palco. O resultado pode ficar por cima dela até lá. */
    function guarda() {
        Object.assign(stage.pipeline.params, lente);
        grupo.visible = false;
        for (const c of corpos.values()) c.grupo.visible = false;
        arena.presente();
        arena.estado.clamor = 0.16;
        vida.limpaPetalas();
        aoSair();
    }

    /** Cena da decisão: o vencido larga a arma e pede a missio; o árbitro entra. */
    function decide(dt) {
        const t = est.tf;
        const cruza = s => t >= s && t - dt < s;
        const perde = d.vence === 'rival' ? [A] : d.vence === 'empate' ? [A, B] : [B];
        for (const P of perde) {
            if (t < 0.3) continue;
            if (d.vence !== 'empate') P.joelho = damp(P.joelho, 1, 3.4, dt);
            P.cansado = 1;
            if (cruza(0.3)) { P.interrompe(); P.larga(); P.postura(P.dois ? RENDE_DOIS : RENDE, 6); levanta(P.x, P.z, 10, 1); som.baque(0.5, pan(P)); }
            P.queixo = damp(P.queixo || 0, -0.16, 2, dt);
        }
        for (const V of [A, B]) if (!perde.includes(V)) {
            if (cruza(0.9)) { V.interrompe(); V.postura(V.dois ? {} : REPOUSO, 5); }
            if (cruza(3.1)) V.postura(V.dois ? {} : SAUDA, 5);
        }
        if (cruza(0.7)) arbitro.postura({ md: [-0.10, 1.16, 0.52], ld: [0.95, 0.02, 0.3], incl: 0.10 }, 7);
        if (cruza(2.4)) { som.festa(); urra(0.4); if (d.vence !== 'rival') for (let i = 0; i < 4; i++) vida.celebra(i); }
        if (cruza(1.5)) fala(d.vence === 'empate' ? 'Stantes missi' : 'Missio', d.vence === 'rival' ? '' : 'bom');
        if (t > 4.3 && t - dt <= 4.3) termina();
    }

    /* ------------------------------------------------ quadro */
    let ultimoPainel = '';
    function painel() {
        for (const [i, k] of [[0, d.A], [1, d.B]]) {
            const b = barras[i];
            const v = k.vida / k.vidaMax;
            b.cheio.style.transform = `scaleX(${v.toFixed(3)})`;
            b.atraso.style.transform = `scaleX(${b.v.toFixed(3)})`;
            b.folego.style.transform = `scaleX(${(k.folego / 100).toFixed(3)})`;
            b.folego.parentNode.classList.toggle('baixo', k.folego < 22);
            b.vigor.classList.toggle('baixo', v < 0.3);
        }
        const f = Math.round(d.favor);
        arcoFavor.style.strokeDashoffset = 100 - f;
        el.favor.classList.toggle('ovacao', d.A.ovacao > 0);
        const chave = `${f}|${Math.ceil(d.A.ovacao)}|${Math.round(d.A.vida)}|${Math.round(d.B.vida)}`;
        if (chave === ultimoPainel) return;
        ultimoPainel = chave;
        numFavor.textContent = d.A.ovacao > 0 ? `${Math.ceil(d.A.ovacao)}s` : f;
        el.favor.setAttribute('aria-valuenow', f);
        barras[0].vigor.setAttribute('aria-valuenow', Math.round(d.A.vida / d.A.vidaMax * 100));
        barras[1].vigor.setAttribute('aria-valuenow', Math.round(d.B.vida / d.B.vidaMax * 100));
    }

    function segue(L, k, dt) {
        L.guia = { x: k.x, z: k.z + CENTRO_Z, vx: k.vx, vz: k.vz, r: k.r };
        L.cansado = damp(L.cansado, 1 - k.folego / 100, 2, dt);
        const o = L === A ? d.B : d.A;
        if (k.defende) {
            // a guarda sobe ou desce para a altura do golpe que vem
            const g = o.estado === 'ataque' && !o.bateu ? GOLPES[o.golpe].altura : 1.10;
            if (L.estadoVisto !== `d${g}`) { L.interrompe(); L.sustenta(g); L.estadoVisto = `d${g}`; }
        } else if (L.estadoVisto !== k.estado && (k.estado === 'livre' || k.estado === 'tonto')) {
            if (L.estadoVisto !== 'ataque' || !L.acao) { L.interrompe(); L.postura({}, k.estado === 'tonto' ? 12 : 9); }
            if (L.estadoVisto === 'preso') rede.solta(lugar.alto);
            L.estadoVisto = k.estado;
        } else if (!k.defende) L.estadoVisto = k.estado;
        if (rede.prende_ === L && k.estado !== 'preso') rede.solta(lugar.alto);
    }

    const evPes = { pisa: (L, p) => { levanta(p.x, p.z, 1, 0.45); som.pisa('sand', 0.55, pan(L)); arena.registraPegada?.(p.x, p.z, L.r, 0.7); } };

    function filma(dt, foco) {
        const alvoAz = Math.atan2(B.x - A.x, B.z - A.z);
        est.az = est.corte ? alvoAz : est.az + volta(alvoAz - est.az) * (1 - Math.exp(-5 * dt));
        const retrato = stage.camera.aspect < 0.8;
        const dist = Math.hypot(B.x - A.x, B.z - A.z);
        let ang = retrato ? 0.42 : 0.62;
        let raio = (retrato ? 4.9 : 3.5) + Math.max(0, dist - 2) * 0.55;
        let alto = retrato ? 2.05 : 1.72;
        let fov = retrato ? 58 : 45;
        let meio = clamp(0.5 + (dist - 2) * 0.03, 0.45, 0.6);
        let miraY = retrato ? 0.98 : 1.06;
        if (est.fase === 'entra' && !calmo.matches) {
            const u = 1 - smoothstep(0, 2.3, est.tf);
            ang += u * 1.5; raio += u * 6.5; alto += u * 2.6; miraY += u * 0.4;
        }
        if (est.fase === 'fim') {
            const u = smoothstep(0.1, 1.6, est.tf);
            ang = lerp(ang, d.vence === 'rival' ? 1.9 : 1.15, u) + est.tf * 0.05; raio = lerp(raio, retrato ? 4.7 : 3.9, u); alto = lerp(alto, 1.25, u); meio = lerp(meio, 0.5, u); fov = lerp(fov, retrato ? 54 : 40, u);
        }
        const a = est.az + Math.PI - ang;
        _a.set(A.x + Math.sin(a) * raio, lugar.alto + alto, A.z + Math.cos(a) * raio);
        // não atravessa a mureta
        const e = Math.hypot(_a.x / lugar.muro[0], (_a.z - CENTRO_Z) / lugar.muro[1]);
        if (e > 1 && _a.y < 6) { _a.x /= e; _a.z = (_a.z - CENTRO_Z) / e + CENTRO_Z; _a.y += Math.min(1.1, (e - 1) * 4); }
        _b.set(lerp(A.x, B.x, meio), lugar.alto + miraY, lerp(A.z, B.z, meio));
        const k = est.corte ? 1 : 1 - Math.exp(-7.5 * dt);
        olho.lerp(_a, k);
        mira.lerp(_b, k);
        est.corte = false;
        est.treme = Math.max(0, est.treme - dt * 0.28);
        const s = est.treme * Math.min(1, est.treme * 30);
        camera.fixa([olho.x + Math.sin(est.t * 71) * s, olho.y + Math.sin(est.t * 83 + 1) * s, olho.z + Math.cos(est.t * 67) * s], [mira.x, mira.y + Math.sin(est.t * 59) * s * 0.6, mira.z], fov);
        const f = stage.pipeline.params;
        f.dofFocus = olho.distanceTo(mira);
        f.dofRange = est.fase === 'fim' ? 6 : 11;
        foco.copy(mira);
    }

    /** Um quadro. Devolve o volume da plateia. */
    function quadro(dtReal, foco) {
        if (!d) return 0;
        const dt0 = est.pausa ? 0 : Math.min(dtReal, 0.05);
        est.t += dt0;
        if (est.lentoT > 0) { est.lentoT -= dtReal; if (est.lentoT <= 0) est.lento = 1; }
        const dt = dt0 * (est.lentoT > 0 ? est.lento : 1);
        if (dt0 > 0) est.tf += est.fase === 'fim' ? dt : dt0;
        if (est.fase === 'entra') {
            pad.poll();
            if (est.tf > 1.5 && !est.pronto) { est.pronto = true; A.postura({}, 8); B.postura({}, 8); }
            if (est.tf > 2.3 || calmo.matches && est.tf > 1) {
                est.fase = 'luta';
                est.pronto = false;
                A.postura({}, 9); B.postura({}, 9);
                fala('Lutem');
                urra(0.2);
                if (luta.aprende) poeLicao(0);
            }
        } else if (est.fase === 'luta' && dt0 > 0) {
            // passos curtos mantêm as regras iguais em 30 e 120 quadros por segundo
            const e = entrada();
            const n = Math.max(1, Math.ceil(dt * 90));
            for (let i = 0; i < n && est.fase === 'luta'; i++) {
                for (const ev of d.avanca(dt / n, e)) reage(ev);
                e.ataca = e.especial = e.esquiva = false;
            }
            if (est.fase === 'luta') { segue(A, d.A, dt); segue(B, d.B, dt); licoes(dt); }
        } else if (est.fase === 'fim') {
            if (d.vence !== 'empate') { const P = d.vence === 'rival' ? A : B, V = P === A ? B : A; V.alvo.set(P.x - Math.sin(V.r) * 1.75, 0, P.z - Math.cos(V.r) * 1.75); V.rumo = Math.atan2(P.x - V.x, P.z - V.z); }
            decide(dt);
        }
        if (est.fase === 'entra') for (const L of [A, B]) L.rumo = L.r;
        if (est.rede) {
            est.rede.t -= dt;
            if (est.rede.t <= 0) { rede.lanca(est.rede.de.mundo.md, _a.set(est.rede.para.x, lugar.alto + 1.25, est.rede.para.z)); est.rede = null; }
        }
        for (const L of [A, B]) L.atualiza(dt, evPes);
        for (const L of [A, B]) {
            const k = L === A ? d.A : d.B;
            rastros[L === A ? 0 : 1].atualiza(L.nada.arma, dt > 0 && L.acao && L.acao.nome !== 'rede' && L.acao.nome !== 'empurra' && k.estado === 'ataque' && L.acao.t > L.acao.bate - 0.17 && L.acao.t < L.acao.bate + 0.10);
        }
        // árbitro: fica do lado oposto ao da câmera e acompanha o par
        const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
        const perto = est.fase === 'fim' ? 1.7 : 3.1;
        arbitro.alvo.set(mx - Math.cos(est.az) * perto, 0, mz + Math.sin(est.az) * perto);
        arbitro.vmax = 1.7;
        arbitro.rumo = Math.atan2(mx - arbitro.x, mz - arbitro.z);
        arbitro.olha = B.mundo.me;
        arbitro.atualiza(dt, null);

        rede.atualiza(dt, lugar.alto);
        const px = stage.renderer.domElement.height;
        po.atualiza(dt, px, lugar.alto);
        fagulha.atualiza(dt, px, lugar.alto);
        est.brilhoT += dt;
        brilho.visible = est.brilhoT < 0.42;
        if (brilho.visible) {
            const arma = B.nada.arma;
            if (arma.userData.ponta) brilho.position.copy(arma.localToWorld(_a.copy(arma.userData.ponta).multiplyScalar(0.9)));
            const u = est.brilhoT / 0.42;
            brilho.scale.setScalar((est.brilhoForte ? 1.25 : 0.72) * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.1)));
            brilho.material.opacity = 1 - u * u;
        }
        for (const [i, k] of [[0, d.A], [1, d.B]]) barras[i].v = Math.max(k.vida / k.vidaMax, damp(barras[i].v, k.vida / k.vidaMax, 2.2, dt0));
        const base = 0.22 + d.favor / 100 * 0.34 + (d.A.ovacao > 0 ? 0.35 : 0);
        arena.estado.clamor = damp(arena.estado.clamor, base, 0.8, dt0);
        arena.atualiza(dt0, stage.camera.position);
        vida.atualiza({ x: A.x, y: A.y, z: A.z, naArena: true });
        filma(dt0, foco);
        painel();
        return est.pausa ? 0.1 : arena.estado.clamor;
    }

    return { estado: est, comeca, termina, guarda, quadro, pausa, aperta, get d() { return d; }, get corpos() { return [A, B]; } };
}
