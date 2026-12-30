/**
 * Via Cássia · montagem e laço.
 *
 * Regras da caminhada:
 *   sozinho    Aulo segue o eixo da estrada mirando um ponto 3,2 m à frente e para em cada parada nova
 *   livre      teclado, alavanca ou controle movem em relação à câmera; largar devolve a marcha à estrada
 *   limites    26 m do eixo; o ribeirão só se cruza pela ponte; troncos, muros e casas empurram para fora
 */
import * as THREE from 'three';
import { createStage } from '../../shared/gfx/stage.js';
import { clamp, damp, noise2, pickTier, smoothstep } from '../../shared/gfx/core.js';
import { createPad } from '../../shared/gamepad.js';
import { saveCanvas } from '../../shared/save-canvas.js';
import { altura, cobertura, COMPRIMENTO, eixo, leito, MEIA_PISTA, piso, PONTE, RIO, rumo } from './caminho.js';
import { carregadas, preparaTexturas } from './texturas.js';
import { criaMundo } from './mundo.js';
import { criaArvores, criaCobertura } from './plantas.js';
import { criaConstrucoes, obstaculos } from './construcoes.js';
import { criaAulo, RITMO } from './aulo.js';
import { criaCamera } from './camera.js';
import { criaSom } from './som.js';
import { PARADAS } from './historia.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const canvas = $('palco');
const LAPSO = 0.6;

const progresso = v => { $('veuBarra').style.transform = `scaleX(${v})`; };
const respira = () => new Promise(r => setTimeout(r, 0));

async function inicia() {
    const stage = createStage({
        canvas,
        tier: pickTier(params.get('tier') || 'auto'),
        preset: 'entardecer',
        time: 16.9,
        fov: 42,
        near: 0.12,
        far: 5200,
        shadowRadius: 34,
        // a estrada corre para +z: gira a rosa dos ventos para o sol da tarde cair à frente e à esquerda
        sky: { declination: -20, north: new THREE.Vector3(-0.86, 0, -0.51), east: new THREE.Vector3(0.51, 0, -0.86), turbidity: 3.2, cloudCover: 0.4, ground: 0x7a6a48 },
        post: { fogDensity: 0.0011, fogFalloff: 0.018, haze: 0.00020, fogSunGlow: 0.16, rays: 0.42, bloom: 0.10, saturation: 1.02, vignette: 0.24 }
    });
    if (!stage) { $('veu').hidden = true; return; }
    preparaTexturas(stage.renderer, stage.tier);
    stage.pipeline.params.fogBase = -3;
    const tempo = { value: 0 };
    const uni = { uT: tempo, uVento: { value: 0.9 }, uAulo: { value: new THREE.Vector3(0, -99, 0) } };
    await document.fonts?.load('600 60px Cinzel').catch(() => {});

    progresso(0.08);
    const promessaAulo = criaAulo(stage);
    promessaAulo.catch(() => {});
    await respira();
    const mundo = criaMundo(stage, tempo);
    progresso(0.35);
    await respira();
    const arvores = criaArvores(stage, uni);
    progresso(0.5);
    await respira();
    await criaConstrucoes(stage);
    const circulos = obstaculos(arvores.lista);
    progresso(0.66);
    await respira();
    const inicio = clamp(parseFloat(params.get('z')) || 0, 0, COMPRIMENTO - 20);
    const plantio = criaCobertura(stage, uni);
    while (plantio.falta(inicio)) { plantio.proximo(inicio); await respira(); }
    progresso(0.86);
    const aulo = await promessaAulo;
    await carregadas();
    progresso(0.95);

    const camera = criaCamera(stage, canvas);
    const som = criaSom();
    const p = { x: eixo(inicio), z: inicio, y: 0, r: rumo(inicio), vel: 0, alvo: 0 };
    const jogo = { anda: true, corre: false, livre: false, parada: -1, vistas: new Set(), espera: 0, fim: false, iniciado: false, hora: 16.9 };
    if (inicio > 0) PARADAS.forEach((q, i) => { if (q.z < inicio - 4) jogo.vistas.add(i); });

    /* ---------------- entrada */
    const teclas = new Set();
    const DIR = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [1, 0], ArrowLeft: [1, 0], KeyD: [-1, 0], ArrowRight: [-1, 0] };
    window.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey || !jogo.iniciado) return;
        if (e.target.closest?.('input, a')) return;
        if (DIR[e.code]) { teclas.add(e.code); e.preventDefault(); return; }
        if (e.repeat) return;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') jogo.corre = true;
        else if (e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); marcha(); }
        else if (e.code === 'KeyC') alternaCinema();
        else if (e.code === 'KeyM') alternaSom();
        else if (e.code === 'KeyF') foto();
    });
    window.addEventListener('keyup', e => {
        teclas.delete(e.code);
        if (e.code.startsWith('Shift')) jogo.corre = false;
    });
    const limpa = () => { teclas.clear(); jogo.corre = false; soltaAlavanca(); };
    window.addEventListener('blur', limpa);
    const pad = createPad({ marcha: 0, cinema: 3, corre: 7 }, (a, d) => {
        if (a === 'corre') jogo.corre = d;
        else if (d && a === 'marcha') jogo.iniciado ? marcha() : comeca();
        else if (d && a === 'cinema') alternaCinema();
    });

    const alavanca = $('alavanca');
    const manche = $('manche');
    const stick = { id: null, x: 0, y: 0 };
    const leStick = e => {
        const b = alavanca.getBoundingClientRect();
        const R = b.width / 2;
        let x = (e.clientX - b.left - R) / (R * 0.72);
        let y = (e.clientY - b.top - R) / (R * 0.72);
        const l = Math.hypot(x, y);
        if (l > 1) { x /= l; y /= l; }
        stick.x = x;
        stick.y = y;
        manche.style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`;
    };
    function soltaAlavanca() {
        stick.id = null;
        stick.x = stick.y = 0;
        manche.style.transform = '';
    }
    alavanca.addEventListener('pointerdown', e => {
        e.preventDefault();
        stick.id = e.pointerId;
        try { alavanca.setPointerCapture(e.pointerId); } catch { /* toque já encerrado */ }
        leStick(e);
    });
    alavanca.addEventListener('pointermove', e => { if (e.pointerId === stick.id) leStick(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) alavanca.addEventListener(t, e => { if (e.pointerId === stick.id) soltaAlavanca(); });
    alavanca.addEventListener('contextmenu', e => e.preventDefault());

    /* ---------------- interface */
    function atualizaMarcha() {
        const andando = jogo.anda && jogo.parada < 0 && !jogo.fim;
        $('marcha').setAttribute('aria-pressed', String(andando));
        $('marcha').querySelector('span').textContent = andando ? 'Parar' : 'Andar';
    }
    function marcha(v = !jogo.anda || jogo.parada >= 0 || jogo.fim) {
        if (jogo.fim && v) { recomeca(); return; }
        if (v && jogo.parada >= 0) esconde();
        jogo.anda = v;
        jogo.espera = 0;
        atualizaMarcha();
    }
    function alternaCinema() { camera.define(camera.estado.modo === 'cinema' ? 'seguir' : 'cinema'); }
    camera.aoTrocar = m => {
        $('cinema').setAttribute('aria-pressed', String(m === 'cinema'));
        document.body.classList.toggle('cinema', m === 'cinema');
    };
    function alternaSom() {
        const v = som.alterna();
        $('som').setAttribute('aria-pressed', String(v));
        $('som').setAttribute('aria-label', v ? 'Desligar o som' : 'Ligar o som');
    }
    async function foto() {
        stage.render(0);
        try { await saveCanvas(canvas, 'via-cassia.jpg', 'image/jpeg', 0.94); } catch { avisa('Não foi possível salvar a foto.'); }
    }
    let relogioAviso = 0;
    function avisa(t) {
        $('aviso').textContent = t;
        $('aviso').hidden = false;
        clearTimeout(relogioAviso);
        relogioAviso = setTimeout(() => { $('aviso').hidden = true; }, 3200);
    }
    function defineHora(h) {
        jogo.hora = h;
        stage.setTimeOfDay(h);
        const minutos = Math.round(h * 60);
        const hh = Math.floor(minutos / 60);
        const mm = minutos % 60;
        const txt = `${hh}h${String(mm).padStart(2, '0')}`;
        $('horaValor').textContent = txt;
        $('hora').setAttribute('aria-valuetext', txt);
        const baixo = 1 - smoothstep(0.12, 0.5, stage.sky.sunDir.y);
        const f = stage.pipeline.params;
        f.fogSunGlow = 0.06 + 0.14 * baixo;
        f.gain.setRGB(1 + 0.05 * baixo, 1, 1 - 0.06 * baixo);
    }
    const trilha = $('trilha');
    PARADAS.forEach((q, i) => {
        const b = document.createElement('i');
        b.style.left = `${q.z / COMPRIMENTO * 100}%`;
        b.dataset.i = i;
        trilha.append(b);
    });
    function mostra(i) {
        const q = PARADAS[i];
        jogo.parada = i;
        $('nome').textContent = q.nome;
        $('texto').textContent = q.texto;
        $('cartao').hidden = false;
        $('cartao').inert = false;
        requestAnimationFrame(() => $('cartao').classList.add('visivel'));
        trilha.children[i + 1]?.classList.add('vista');
        const v = new THREE.Vector3(eixo(q.z) + q.lado, 0, q.z);
        v.y = altura(eixo(q.z), q.z) + q.alto;
        aulo.olha(v);
    }
    function esconde() {
        jogo.parada = -1;
        jogo.espera = 0;
        if ($('cartao').contains(document.activeElement)) canvas.focus({ preventScroll: true });
        $('cartao').inert = true;
        $('cartao').classList.remove('visivel');
        atualizaMarcha();
        aulo.olha(null);
        setTimeout(() => { if (jogo.parada < 0) $('cartao').hidden = true; }, 400);
    }
    function recomeca() {
        jogo.fim = false;
        jogo.vistas.clear();
        [...trilha.querySelectorAll('i')].forEach(b => b.classList.remove('vista'));
        Object.assign(p, { x: eixo(0), z: 0, r: rumo(0), vel: 0 });
        aulo.reinicia();
        esconde();
        jogo.anda = true;
        marcha(true);
    }
    $('marcha').addEventListener('click', () => marcha());
    $('cinema').addEventListener('click', alternaCinema);
    $('som').addEventListener('click', alternaSom);
    $('foto').addEventListener('click', foto);
    $('segue').addEventListener('click', () => marcha(true));
    $('hora').addEventListener('input', e => defineHora(parseFloat(e.target.value)));

    /* ---------------- movimento */
    const MUROS = [[606, 742, -1], [606, 690, 1], [698, 770, 1], [828, 890, 1], [776, 842, -1]];
    function anda(dt) {
        const dev = pad.poll();
        let ix = stick.x * -1;
        let iy = -stick.y;
        for (const t of teclas) { ix += DIR[t][0]; iy += DIR[t][1]; }
        if (dev) {
            if (Math.hypot(dev.axes[0], dev.axes[1]) > 0.2) { ix -= dev.axes[0]; iy -= dev.axes[1]; }
            if (Math.hypot(dev.axes[2], dev.axes[3]) > 0.15) camera.gira(dev.axes[2] * dt * 2.2, dev.axes[3] * dt * 1.4);
        }
        const forca = Math.min(1, Math.hypot(ix, iy));
        const guiando = forca > 0.12;
        camera.guia(guiando, guiando ? Math.abs(ix) / Math.hypot(ix, iy) : 0);
        let quer = p.r;
        if (guiando) {
            if (jogo.parada >= 0 && jogo.espera > LAPSO) esconde();
            jogo.livre = true;
            quer = camera.frente + Math.atan2(ix, iy);
            p.alvo = (jogo.corre ? RITMO.trote : RITMO.passo) * (forca > 0.92 ? 1 : 0.35 + 0.65 * forca);
        } else if (jogo.anda && jogo.parada < 0 && !jogo.fim) {
            const zf = Math.min(COMPRIMENTO, p.z + 3.2);
            quer = Math.atan2(eixo(zf) + 0.35 * Math.sin(zf * 0.05) - p.x, zf - p.z);
            // fora da pista, volta primeiro até ela
            p.alvo = jogo.corre ? RITMO.trote : RITMO.passo;
            jogo.livre = false;
        } else p.alvo = 0;
        const dif = Math.atan2(Math.sin(quer - p.r), Math.cos(quer - p.r));
        const giro = clamp(dif, -2.6 * dt, 2.6 * dt) * (guiando ? 1.5 : 1);
        p.r += Math.abs(giro) > Math.abs(dif) ? dif : giro;
        p.vel = damp(p.vel, p.alvo * (1 - 0.6 * smoothstep(0.6, 2, Math.abs(dif))), 3.2, dt);
        let x = p.x + Math.sin(p.r) * p.vel * dt;
        let z = p.z + Math.cos(p.r) * p.vel * dt;

        for (const [cx, cz, r] of circulos) {
            const dx = x - cx;
            const dz = z - cz;
            const d = Math.hypot(dx, dz);
            if (d < r && d > 1e-4) { x = cx + dx / d * r; z = cz + dz / d * r; }
        }
        z = clamp(z, -14, COMPRIMENTO);
        let lado = clamp(x - eixo(z), -26, 26);
        for (const [z0, z1, s] of MUROS) {
            if (z < z0 - 0.4 || z > z1 + 0.4) continue;
            const d = lado * s;
            if (Math.abs(d - 4.8) < 0.62) lado = s * ((p.x - eixo(p.z)) * s < 4.8 ? 4.18 : 5.42);
        }
        if (z > PONTE.z0 && z < PONTE.z1 && Math.abs(p.x - eixo(p.z)) < 2.5) lado = clamp(lado, -2.0, 2.0);
        else if (Math.abs(z - leito(eixo(z) + lado)) < 6.5 && Math.abs(lado) > 2.2) { z = p.z; lado = p.x - eixo(p.z); }
        p.x = eixo(z) + lado;
        p.z = z;
        p.y = damp(p.y, piso(p.x, p.z), 16, dt);
    }

    function paradas(dt) {
        if (jogo.parada >= 0) {
            jogo.espera += dt;
            const q = PARADAS[jogo.parada];
            if (Math.abs(p.z - q.z) > 14) esconde();
            return;
        }
        const i = PARADAS.findIndex((q, k) => !jogo.vistas.has(k) && p.z >= q.z - 0.4 && p.z < q.z + 9);
        if (i < 0) return;
        jogo.vistas.add(i);
        mostra(i);
        if (i === PARADAS.length - 1) {
            jogo.fim = true;
            $('segue').textContent = 'Voltar ao começo';
        } else $('segue').textContent = 'Seguir';
        atualizaMarcha();
    }

    aulo.aoPisar = (_, v) => {
        const d = Math.abs(p.x - eixo(p.z));
        som.pisa(d < MEIA_PISTA + 0.2 ? 'stone' : 'grass', clamp(0.35 + v * 0.3, 0.4, 1.2));
    };

    /* ---------------- quadro */
    const ar = new THREE.Vector3();
    const foco = new THREE.Vector3();
    stage.focus = foco;
    let marcador = -1;
    let cobreT = 0;
    const cob = { trigo: 0, capim: 0 };
    function quadro(dt, t) {
        tempo.value = t;
        if (jogo.iniciado) { anda(dt); paradas(dt); }
        const raj = noise2(p.x * 0.055 - 0.33 * t + 500, p.z * 0.055 - 0.21 * t + 500, 0, 3);
        ar.set(0.85, 0.06, 0.52).multiplyScalar(0.35 + 0.95 * raj);
        ar.x -= Math.sin(p.r) * p.vel * 0.28;
        ar.z -= Math.cos(p.r) * p.vel * 0.28;
        aulo.objeto.position.set(p.x, p.y, p.z);
        aulo.objeto.rotation.y = p.r;
        aulo.atualiza(dt, p.vel, ar);
        uni.uAulo.value.set(p.x, p.y, p.z);
        if (jogo.iniciado) camera.atualiza(dt, aulo.objeto, p.vel);
        else camera.abertura?.(dt, t);
        const c = stage.camera.position;
        const fx = Math.sin(camera.frente);
        const fz = Math.cos(camera.frente);
        foco.set(p.x + fx * 13, p.y, p.z + fz * 13);
        mundo.atualiza(c.z);
        arvores.atualiza(c);
        plantio.atualiza(c.z);
        plantio.proximo(p.z);
        cobreT -= dt;
        if (cobreT < 0) { cobreT = 0.4; Object.assign(cob, cobertura(p.x + 4, p.z)); }
        som.atualiza(dt, { rajada: raj, agua: Math.abs(p.z - leito(p.x)), hora: jogo.hora, planta: cob.trigo + cob.capim });
        const m = Math.round(clamp(p.z / COMPRIMENTO) * 1000);
        if (m !== marcador) {
            marcador = m;
            $('feito').style.transform = `scaleX(${m / 1000})`;
            $('metros').textContent = `${Math.max(0, Math.round(p.z))} m`;
        }
    }

    function comeca() {
        if (jogo.iniciado) return;
        jogo.iniciado = true;
        document.body.classList.add('andando');
        $('barra').inert = false;
        $('abertura').inert = true;
        $('abertura').classList.add('sai');
        setTimeout(() => { $('abertura').hidden = true; }, 700);
        camera.reto(p.z);
        som.alterna(true);
        $('som').setAttribute('aria-pressed', 'true');
        $('som').setAttribute('aria-label', 'Desligar o som');
        canvas.focus({ preventScroll: true });
    }
    $('comeca').addEventListener('click', comeca);

    /** Abertura: retrato lento em três quartos, com a estrada atrás. */
    camera.abertura = (dt, t) => {
        const estreito = stage.camera.aspect < 0.8;
        const a = p.r + 0.62 + Math.sin(t * 0.09) * 0.10;
        const d = estreito ? 5.4 : 4.1;
        const lado = estreito ? 0 : -1.0;
        const px = p.x + Math.sin(a) * d;
        const pz = p.z + Math.cos(a) * d;
        const y = p.y + (estreito ? 0.62 : 1.12);
        camera.fixa([px, Math.max(p.y + 1.15, altura(px, pz) + 0.5), pz], [p.x + Math.cos(a) * lado, y, p.z - Math.sin(a) * lado], estreito ? 38 : 34);
    };

    document.addEventListener('visibilitychange', () => { som.pausa(document.hidden); if (document.hidden) limpa(); });
    p.y = piso(p.x, p.z);
    const hora = $('hora');
    const horaInicial = Number.parseFloat(params.get('h'));
    if (Number.isFinite(horaInicial)) hora.value = horaInicial;
    defineHora(Number(hora.value));
    quadro(0, 0);
    arvores.atualiza(stage.camera.position, true);
    await stage.warmup();
    for (let i = 0; i < 40; i++) quadro(1 / 45, i / 45);
    stage.start(quadro);
    progresso(1);
    document.body.classList.add('pronto');
    setTimeout(() => { $('veu').hidden = true; }, 700);
    $('comeca').disabled = false;

    if (params.has('teste')) window.__cassia = { stage, camera, aulo, p, jogo, quadro, comeca, marcha, defineHora, mostra, THREE };
}

inicia().catch(e => {
    console.error(e);
    $('veu').hidden = true;
    $('erro').hidden = false;
});
