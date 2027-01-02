/**
 * Gladiador · montagem e laço.
 *
 * PRIMEIRO ATO — Anfiteatro Flávio. Cada saudação levanta um quadrante da arquibancada; com os
 *   quatro de pé o portão se abre e o túnel leva Aulo para fora de Roma.
 * SEGUNDO ATO — a estrada. No modo de colheita Aulo beira o canteiro, estende o braço ao chegar
 *   perto de uma planta madura e colhe o que fica a menos de ALCANCE metros da palma; completar RECEITA fecha a coroa que ele deixa na pousada.
 *
 * HISTÓRIA — linha do tempo à parte (museu.js): suspende a caminhada, troca a época do anfiteatro e devolve tudo ao fechar.
 *
 * Regras da caminhada:
 *   sozinho    Aulo segue o eixo da estrada mirando um ponto 3,2 m à frente e para em cada parada nova
 *   livre      teclado, alavanca ou controle movem em relação à câmera; largar devolve a marcha à estrada
 *   limites    26 m do eixo; o ribeirão só se cruza pela ponte; troncos, muros e casas empurram para fora
 */
import * as THREE from 'three';
import { createStage } from '../../shared/gfx/stage.js';
import { clamp, damp, detectMobile, noise2, pickTier, smoothstep } from '../../shared/gfx/core.js';
import { createPad } from '../../shared/gamepad.js';
import { saveCanvas } from '../../shared/save-canvas.js';
import { altura, cobertura, COMPRIMENTO, eixo, leito, MEIA_PISTA, piso, PONTE, RIO, rumo } from './caminho.js';
import { preparaTexturas } from './texturas.js';
import { AZ, CENTRO_Z, SAIDA } from './medidas-arena.js';
import { ALCANCE, criaVida, plantaColheita, RECEITA } from './vida.js';
import { criaAulo, RITMO } from './aulo.js?v=3';
import { criaCamera, terrenoArena } from './camera.js?v=3';
import { criaSom } from './som.js?v=2';
import { PARADAS } from './historia.js?v=2';
import { guarda as guardaProgresso } from './progresso.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const canvas = $('palco');
const LAPSO = 0.6;
const HORA_ARENA = 15.6;
const HORA_ESTRADA = 16.9;

/**
 * Todo celular cai no perfil leve do kit. Aqui os recentes sobem para o médio, que ainda desce sozinho
 * se o quadro atrasar, e os demais ficam no leve com densidade suficiente para não borrar.
 *   iPhone e iPad   Safari 17 ou mais novo exige A12, e a tela 3× separa os modelos de entrada
 *   Android         8 GB ou mais e 8 núcleos
 */
function perfilMovel() {
    const ua = navigator.userAgent;
    const ipad = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    if (ipad || /iPhone|iPad/.test(ua)) return Number(/Version\/(\d+)/.exec(ua)?.[1]) >= 17 && (ipad || devicePixelRatio >= 3) ? 'medium' : 'low';
    return navigator.deviceMemory >= 8 && navigator.hardwareConcurrency >= 8 ? 'medium' : 'low';
}

const respira = () => new Promise(r => setTimeout(r, 0));

export function inicia(avanca = () => {}) {
    const norte = new THREE.Vector3();
    const leste = new THREE.Vector3();
    function orientaCeu(rumo) {
        const az = THREE.MathUtils.degToRad(rumo);
        const sin = Math.sin(az);
        const cos = Math.cos(az);
        norte.set(sin, 0, cos);
        leste.set(-cos, 0, sin);
    }
    // A saída da arena fica no extremo oeste-noroeste do eixo maior do Coliseu.
    const AZIMUTE_ARENA = 296;
    const AZIMUTE_ESTRADA = 345;
    orientaCeu(AZIMUTE_ARENA);
    const movel = detectMobile();
    const tier = pickTier(params.get('tier') || (movel ? perfilMovel() : 'auto'));
    const stage = createStage({
        canvas,
        tier,
        pixelRatio: tier === 'low' ? (movel ? 1.5 : 1) : null,
        msaa: tier === 'low' && !movel ? 0 : null,
        smooth: tier === 'high',
        preset: 'dia-claro',
        time: HORA_ARENA,
        fov: 42,
        near: 0.18,
        far: 5200,
        shadowRadius: 34,
        // Latitude de Roma e declinação de uma tarde de verão.
        sky: { latitude: 41.89, declination: 20, north: norte, east: leste, turbidity: 2.7, ground: 0x796b55 },
        post: { fogDensity: 0.0009, fogFalloff: 0.018, haze: 0.00018, fogSunGlow: 0.08, rays: 0.15, bloom: 0.035, saturation: 1.0, contrast: 1.03, vignette: 0.09, grain: 0.004, ao: 0.63, aoRadius: 0.76 }
    });
    if (!stage) throw Object.assign(new Error('WebGL 2 indisponível'), { code: 'WEBGL' });
    if (stage.tier === 'high') {
        const mapa = Math.min(3072, stage.renderer.capabilities.maxTextureSize);
        stage.sun.shadow.mapSize.setScalar(mapa);
    }
    preparaTexturas(stage.renderer, stage.tier);
    stage.pipeline.params.fogBase = -3;
    const tempo = { value: 0 };
    const uni = { uT: tempo, uVento: { value: 0.9 }, uAulo: { value: new THREE.Vector3(0, -99, 0) }, uMao: { value: new THREE.Vector4(0, -99, 0, 0) }, uPasso: { value: new THREE.Vector2(0, 1) } };
    const inicio = clamp(parseFloat(params.get('z')) || 0, 0, COMPRIMENTO - 20);
    const camera = criaCamera(stage, canvas);
    const som = criaSom();
    const pularApresentacao = $('pulaVoo');
    const colheita = plantaColheita();
    const vida = criaVida(stage, tempo, CENTRO_Z);
    let aulo, arena, bosque, mundo, arvores, construcoes, plantio, maduras;
    let circulos = [];
    let instalaAulo, instalaArena, instalaEstrada;
    let museu = { estado: { aberto: false } };
    let duelo;
    let cesar;
    /** Cena que toma o palco no lugar da caminhada: o duelo ou a vida de César. */
    let cena = null;
    let emCena = false;
    let luzExterior = stage.scene.environmentIntensity;

    function carregaAulo() {
        return instalaAulo ??= criaAulo(stage).then(personagem => {
            aulo = personagem;
            aulo.chao = (x, z) => jogo.ato === 'arena' ? arena.chao() : piso(x, z);
            aulo.aoPisar = passo;
            aulo.objeto.visible = false;
        }).catch(erro => { instalaAulo = null; throw erro; });
    }

    function carregaArena() {
        return instalaArena ??= (async () => {
            const [{ criaArena, arvoresDeRoma }, { criaArvores }] = await Promise.all([
                import('./arena.js?v=2'), import('./plantas.js')
            ]);
            await respira();
            arena = criaArena(stage, tempo);
            arena.grupo.visible = false;
            await respira();
            bosque = criaArvores(stage, uni, arvoresDeRoma());
            bosque.grupo.visible = false;
        })().catch(erro => { instalaArena = null; throw erro; });
    }

    function carregaEstrada(z = 0) {
        return instalaEstrada ??= (async () => {
            const [{ criaMundo }, { criaArvores, criaCobertura, criaColheita }, ideias] = await Promise.all([
                import('./mundo.js'), import('./plantas.js'), import('./construcoes.js?v=2')
            ]);
            await respira();
            mundo = criaMundo(stage, tempo, z);
            mundo.grupo.visible = false;
            await respira();
            arvores = criaArvores(stage, uni);
            arvores.grupo.visible = false;
            circulos = ideias.obstaculos(arvores.lista);
            camera.obstaculos = circulos;
            plantio = criaCobertura(stage, uni);
            plantio.grupo.visible = false;
            // Dois trechos cobrem a chegada; o resto entra aos poucos durante a caminhada.
            plantio.proximo(z);
            await respira();
            plantio.proximo(z);
            maduras = criaColheita(stage, uni, colheita);
            maduras.malha.visible = false;
            construcoes = ideias.criaConstrucoes(stage);
            construcoes.grupo.visible = false;
        })().catch(erro => { instalaEstrada = null; throw erro; });
    }

    const p = { x: eixo(inicio), z: inicio, y: 0, r: rumo(inicio), vel: 0, alvo: 0 };
    const jogo = { ato: 'estrada', anda: true, corre: false, livre: false, parada: -1, vistas: new Set(), espera: 0, fim: false, iniciado: false, hora: HORA_ESTRADA, mao: false, lado: 0, sauda: 0, quadrante: 0, saudados: 0, troca: false, coroa: false };
    const cesto = Object.fromEntries(Object.keys(RECEITA).map(k => [k, 0]));
    if (inicio > 0) PARADAS.forEach((q, i) => { if (q.z < inicio - 4) jogo.vistas.add(i); });

    /* ---------------- entrada */
    const teclas = new Set();
    const DIR = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [1, 0], ArrowLeft: [1, 0], KeyD: [-1, 0], ArrowRight: [-1, 0] };
    window.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (cena) return;
        if (e.code === 'KeyH' && !e.repeat && (jogo.iniciado || museu.estado.aberto)) { alternaHistoria(); return; }
        if (!jogo.iniciado || museu.estado.aberto) return;
        if (e.target.closest?.('input, a, summary')) return;
        if (DIR[e.code]) { teclas.add(e.code); e.preventDefault(); return; }
        if (e.repeat) return;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') jogo.corre = true;
        else if (e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); marcha(); }
        else if (e.code === 'KeyE') acao();
        else if (e.code === 'KeyC') alternaCinema();
        else if (e.code === 'KeyM') alternaSom();
        else if (e.code === 'KeyF') foto();
    });
    window.addEventListener('keyup', e => {
        teclas.delete(e.code);
        if (e.code.startsWith('Shift')) jogo.corre = false;
    });
    const limpa = () => { teclas.clear(); jogo.corre = false; $('corre').setAttribute('aria-pressed', 'false'); soltaAlavanca(); };
    window.addEventListener('blur', limpa);
    const pad = createPad({ marcha: 0, acao: 2, cinema: 3, corre: 7 }, (a, d) => {
        if (museu.estado.aberto || jogo.troca || !emCena || cena) return;
        if (a === 'corre') jogo.corre = d;
        else if (d && a === 'marcha') jogo.iniciado ? marcha() : comeca();
        else if (d && a === 'acao') acao();
        else if (d && a === 'cinema') alternaCinema();
    });

    const alavanca = $('alavanca');
    const manche = $('manche');
    const zona = $('zona');
    const stick = { id: null, x: 0, y: 0, corre: false };
    const leStick = e => {
        const b = alavanca.getBoundingClientRect();
        const R = b.width / 2;
        let x = (e.clientX - b.left - R) / (R * 0.72);
        let y = (e.clientY - b.top - R) / (R * 0.72);
        const l = Math.hypot(x, y);
        if (l > 1) { x /= l; y /= l; }
        // Empurrar além do aro faz correr; voltar para dentro dele retoma o passo.
        const corre = l > (stick.corre ? 1.5 : 1.8);
        if (corre !== stick.corre) {
            stick.corre = corre;
            alavanca.classList.toggle('correndo', corre);
            if (corre) navigator.vibrate?.(8);
        }
        stick.x = x;
        stick.y = y;
        manche.style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`;
    };
    function soltaAlavanca() {
        stick.id = null;
        stick.x = stick.y = 0;
        stick.corre = false;
        manche.style.transform = '';
        alavanca.style.left = alavanca.style.top = alavanca.style.bottom = '';
        alavanca.classList.remove('ativa', 'correndo');
    }
    /** O direcional nasce onde o polegar toca, sem sair da tela, e volta ao canto quando ele solta. */
    zona.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (stick.id !== null || jogo.troca) return;
        stick.id = e.pointerId;
        try { zona.setPointerCapture(e.pointerId); } catch { /* toque já encerrado */ }
        const tela = $('app').getBoundingClientRect();
        const d = alavanca.offsetWidth;
        alavanca.style.left = `${clamp(e.clientX - tela.left - d / 2, 8, tela.width - d - 8)}px`;
        alavanca.style.top = `${clamp(e.clientY - tela.top - d / 2, 8, tela.height - d - 8)}px`;
        alavanca.style.bottom = 'auto';
        alavanca.classList.add('ativa');
        leStick(e);
        som.retoma();
    });
    // O arrasto termina mesmo quando o Safari libera a captura fora da alavanca.
    window.addEventListener('pointermove', e => { if (e.pointerId === stick.id) leStick(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(t, e => { if (e.pointerId === stick.id) soltaAlavanca(); });
    zona.addEventListener('contextmenu', e => e.preventDefault());

    /* No toque, o que se usa jogando fica sob os polegares. O resto mora no painel de ajustes. */
    const toque = matchMedia('(pointer: coarse), (max-width: 768px), (max-height: 520px)');
    const barra = $('barra');
    const mais = $('mais');
    function abreAjustes(v) {
        document.body.classList.toggle('ajustes', v);
        mais.setAttribute('aria-expanded', String(v));
    }
    function arrumaControles() {
        abreAjustes(false);
        if (toque.matches) {
            $('acoes').prepend($('marcha'));
            $('topoToque').prepend($('som'));
        } else {
            barra.prepend($('marcha'));
            $('foto').before($('som'));
        }
    }
    toque.addEventListener('change', arrumaControles);
    arrumaControles();
    document.body.classList.toggle('sem-tela', !document.fullscreenEnabled);
    mais.addEventListener('click', () => abreAjustes(!document.body.classList.contains('ajustes')));
    document.addEventListener('pointerdown', e => {
        if (document.body.classList.contains('ajustes') && !e.target.closest('#barra, #mais')) abreAjustes(false);
    });
    $('historiaBarra').addEventListener('click', () => { abreAjustes(false); alternaHistoria(); });

    /* ---------------- atos */
    function cenario(na) {
        orientaCeu(na ? AZIMUTE_ARENA : AZIMUTE_ESTRADA);
        if (arena) arena.grupo.visible = na;
        if (bosque) bosque.grupo.visible = na;
        for (const g of [mundo?.grupo, arvores?.grupo, construcoes?.grupo, plantio?.grupo, maduras?.malha]) {
            if (g) g.visible = !na;
        }
        const f = stage.pipeline.params;
        f.fogDensity = na ? 0.00036 : 0.0009;
        f.fogBase = na ? 0 : -3;
        f.haze = na ? 0.00013 : 0.00018;
        f.rays = na ? 0.10 : 0.15;
        stage.shadowRadius = na ? 30 : 34;
    }
    function mostraAto() {
        const na = jogo.ato === 'arena';
        cenario(na);
        document.body.classList.toggle('arena', na);
        camera.terreno = na ? terrenoArena(arena) : null;
        aulo.reinicia();
        rotulaAcao();
    }
    function vaiArena() {
        jogo.ato = 'arena';
        Object.assign(jogo, { sauda: 0, saudados: 0, quadrante: 0, anda: true, fim: false });
        Object.assign(p, { x: 0, z: CENTRO_Z - 15, y: arena.chao(), r: 0, vel: 0, alvo: 0 });
        arena.reinicia();
        vida.limpaPetalas();
        mostraAto();
        defineHora(HORA_ARENA);
        $('hora').value = HORA_ARENA;
        atualizaClamor();
        atualizaMarcha();
    }
    function vaiEstrada(z = 0) {
        jogo.ato = 'estrada';
        Object.assign(jogo, { anda: true, fim: false, sauda: 0 });
        Object.assign(p, { x: eixo(z), z, r: rumo(z), vel: 0, alvo: 0 });
        desvio = 0;
        p.y = piso(p.x, p.z);
        aulo.sauda(false);
        mostraAto();
        const h = Number.parseFloat(params.get('h'));
        defineHora(Number.isFinite(h) ? h : HORA_ESTRADA);
        $('hora').value = jogo.hora;
        atualizaCesto();
        atualizaMarcha();
        camera.alinha(p.r);
        arvores.atualiza(stage.camera.position, true);
    }
    /** O cartão cobre a troca de cena, inclusive quando a outra paisagem ainda está chegando. */
    async function passagem(titulo, texto, troca) {
        if (jogo.troca || museu.estado.aberto) return;
        jogo.troca = true;
        limpa();
        $('letreiroNome').textContent = titulo;
        $('letreiroTexto').textContent = texto;
        $('letreiro').classList.add('visivel');
        try {
            const corte = new Promise(resolve => setTimeout(resolve, 360));
            const leitura = new Promise(resolve => setTimeout(resolve, 1400));
            await Promise.all([corte.then(troca), leitura]);
        } catch (erro) {
            console.error(erro);
            jogo.anda = false;
            atualizaMarcha();
            objetivo('A próxima cena não abriu. Selecione Andar para tentar novamente.', 0);
        } finally {
            $('letreiro').classList.remove('visivel');
            jogo.troca = false;
        }
    }
    const deixaRoma = () => passagem('Sete dias depois', 'Via Cássia, na Etrúria', async () => {
        await carregaEstrada();
        await stage.warmup();
        vaiEstrada(0);
        objetivo('Ative Colher para pegar flores, espigas e ramos. A coroa fica na pousada.');
    });

    let relogioObj = 0;
    function objetivo(t, seg = 9) {
        $('objetivo').textContent = t;
        $('objetivo').classList.add('visivel');
        clearTimeout(relogioObj);
        if (seg) relogioObj = setTimeout(() => $('objetivo').classList.remove('visivel'), seg * 1000);
    }

    /* ---------------- história: a caminhada espera, com a hora e o lugar guardados */
    let guardada = null;
    function instalaMuseu(criaMuseu) {
        museu = criaMuseu({
            stage, canvas, arena, aulo: () => aulo, carregaElenco, tempo, camera, som, defineHora, respira,
            aoAbrir() {
                limpa();
                guardada = jogo.hora;
                cenario(true);
            },
            aoFechar() {
                cenario(jogo.ato === 'arena');
                defineHora(guardada);
                stage.pipeline.params.dofRange = 0;
                if (jogo.iniciado) camera.alinha(p.r);
                else {
                    document.body.classList.remove('em-cena');
                    stage.stop();
                    emCena = false;
                    $('abreHistoria').focus({ preventScroll: true });
                }
            }
        });
    }
    camera.bloqueiaEntrada = () => museu.estado.aberto || jogo.troca || Boolean(cena);
    /* ---------------- duelo e vida de César: o elenco é montado uma vez e serve às duas cenas */
    let instalaElenco;
    const carregaElenco = () => instalaElenco ??= (async () => {
        const [{ criaElenco }] = await Promise.all([import('./luta.js?v=3'), carregaAulo()]);
        return criaElenco(aulo.molde);
    })().catch(erro => { instalaElenco = null; throw erro; });
    async function preparaForum() {
        const { montaForum } = await import('./ruina.js?v=3');
        montaForum(stage, arena);
    }
    function largaCena() {
        cena = null;
        if (!jogo.iniciado) {
            stage.stop();
            emCena = false;
            document.body.classList.remove('em-cena');
        }
    }
    async function montaDuelo(luta) {
        const [{ criaCenaDuelo }, elenco] = await Promise.all([import('./duelo.js'), carregaElenco(), carregaArena()]);
        avanca(0.6);
        if (luta.lugar === 'forum') await preparaForum();
        return duelo ??= criaCenaDuelo({ stage, canvas, arena, elenco, camera, som, vida, defineHora, stick, aoSair: largaCena });
    }
    async function montaCesar() {
        const [{ criaCenaCesar }, elenco] = await Promise.all([import('./cesar.js'), carregaElenco(), carregaArena()]);
        avanca(0.6);
        await preparaForum();
        return cesar ??= criaCenaCesar({ stage, canvas, arena, elenco, camera, som, tempo, vida, defineHora, respira, aoSair: largaCena });
    }

    async function abreMuseu(sinal) {
        const [, { criaMuseu }] = await Promise.all([carregaArena(), import('./museu.js?v=4')]);
        if (sinal?.aborted) throw new DOMException('Entrada cancelada', 'AbortError');
        if (!museu.abre) instalaMuseu(criaMuseu);
        return museu.abre();
    }
    async function alternaHistoria() {
        if (museu.estado.aberto) { museu.fecha(); return; }
        if (jogo.troca) return;
        jogo.troca = true;
        try { await abreMuseu(); }
        catch (erro) {
            console.error(erro);
            avisa('A história do Coliseu não abriu. Tente novamente.');
        } finally { jogo.troca = false; }
    }
    $('historiaTopo').addEventListener('click', alternaHistoria);

    /* ---------------- ação: saudar na arena, estender a mão na estrada */
    function rotulaAcao() {
        const na = jogo.ato === 'arena';
        $('acaoNome').textContent = na ? 'Saudar' : jogo.mao ? 'Colhendo' : 'Colher';
        $('acao').setAttribute('aria-pressed', String(!na && jogo.mao));
        $('acao').hidden = na && jogo.saudados >= 4;
        $('acao').disabled = na && jogo.sauda > 0;
    }
    function acao() {
        if (!jogo.iniciado || jogo.troca || museu.estado.aberto) return;
        camera.pula();
        if (jogo.ato === 'arena') { sauda(); return; }
        jogo.mao = !jogo.mao;
        if (jogo.mao && jogo.parada >= 0) esconde();
        rotulaAcao();
    }
    function sauda() {
        if (jogo.sauda > 0 || jogo.saudados >= 4) return;
        const feitos = arena.estado.feitos;
        // vira para o quadrante calado mais perto de onde já está olhando
        const base = arena.quadrante(p.r);
        jogo.quadrante = [base, (base + 1) % 4, (base + 3) % 4, (base + 2) % 4].find(q => !feitos[q]);
        jogo.sauda = 2.2;
        $('acao').disabled = true;
        aulo.sauda(true);
    }
    function atualizaClamor() {
        [...$('clamor').children].forEach((b, i) => b.classList.toggle('cheio', Boolean(arena.estado.feitos[i])));
        $('clamor').setAttribute('aria-label', `Arquibancada de pé: ${jogo.saudados} de 4 lados`);
    }
    function saudando(dt) {
        if (jogo.sauda <= 0) return;
        const antes = jogo.sauda;
        jogo.sauda -= dt;
        // o público responde quando o braço chega ao alto
        if (antes > 1.3 && jogo.sauda <= 1.3) {
            arena.estado.feitos[jogo.quadrante] = 1;
            jogo.saudados++;
            arena.estado.clamor = 0.16 + jogo.saudados * 0.09;
            vida.celebra(jogo.quadrante);
            navigator.vibrate?.(18);
            som.palmas(0.4 + jogo.saudados * 0.15, panorama(Math.sin(p.r) * 39, CENTRO_Z + Math.cos(p.r) * 45));
            atualizaClamor();
            if (jogo.saudados === 4) {
                arena.onda(p.r);
                arena.estado.clamor = 0.92;
                arena.abre();
                som.portao();
                som.festa();
                rotulaAcao();
                objetivo('O portão abriu. Atravesse o túnel para seguir viagem.', 0);
                carregaEstrada().catch(erro => console.warn('Gladiador: a estrada será preparada na próxima cena.', erro));
                jogo.anda = true;
                atualizaMarcha();
            } else objetivo(['', 'As arquibancadas separavam os espectadores por posição social. Faltam três lados.', 'O velário, feito de tecido, dava sombra à plateia. Faltam dois lados.', 'Os números nos arcos ajudavam a achar a entrada certa. Falta um lado.'][jogo.saudados], 0);
        }
        if (jogo.sauda <= 0) {
            aulo.sauda(false);
            $('acao').disabled = false;
        }
    }

    function atualizaCesto() {
        for (const b of $('cesto').children) {
            const k = b.dataset.tipo;
            b.querySelector('span').textContent = `${Math.min(cesto[k], RECEITA[k])}/${RECEITA[k]}`;
            b.classList.toggle('cheio', cesto[k] >= RECEITA[k]);
        }
    }
    let colhidas = 0;
    /** A planta madura mais próxima à frente, para o caminho automático e para o olhar. */
    const proximaPlanta = () => colheita.find(c => !c.colhida && c.z > p.z + 0.2 && c.z < p.z + 16);
    function mao(dt) {
        const naEstrada = jogo.ato === 'estrada';
        let topo = 1;
        if (naEstrada && jogo.mao) {
            const lat = p.x - eixo(p.z);
            const c = proximaPlanta();
            const quer = c ? c.lado : jogo.lado || Math.sign(lat) || 1;
            // o braço só sai do corpo perto da planta madura e volta depois de colher
            const alcanca = c && Math.hypot(c.x - p.x, c.z - p.z) < 1.6 + p.vel * 1.1;
            // troca de mão só depois de recolher a outra
            if (quer !== jogo.lado && aulo.mao().peso < 0.12) jogo.lado = quer;
            const cb = cobertura(p.x + Math.cos(p.r) * jogo.lado * 0.7, p.z - Math.sin(p.r) * jogo.lado * 0.7);
            topo = cb.trigo > 0.4 ? 1.06 : 0.98;
            aulo.estende(alcanca && quer === jogo.lado ? jogo.lado : 0, topo);
        } else if (naEstrada) aulo.estende(0);
        const m = aulo.mao();
        const ativa = naEstrada ? m.peso : 0;
        uni.uMao.value.set(m.ponto.x, m.ponto.y, m.ponto.z, ativa * smoothstep(0, 0.5, p.vel));
        uni.uPasso.value.set(Math.sin(p.r), Math.cos(p.r));
        camera.estado.mao = naEstrada && jogo.mao ? jogo.lado : 0;
        if (ativa < 0.5) return 0;
        const cb = cobertura(m.ponto.x, m.ponto.z);
        const roca = Math.max(cb.trigo, cb.papoula, cb.giesta, cb.capim * 0.5) * smoothstep(0.1, 1, p.vel);
        for (let i = 0; i < colheita.length; i++) {
            const c = colheita[i];
            if (c.colhida || Math.hypot(c.x - m.ponto.x, c.z - m.ponto.z) > ALCANCE) continue;
            c.colhida = true;
            cesto[c.tipo]++;
            maduras.corta(i);
            vida.solta(m.ponto, c.tipo);
            som.colhe(colhidas++);
            navigator.vibrate?.(12);
            atualizaCesto();
            if (!jogo.coroa && Object.keys(RECEITA).every(k => cesto[k] >= RECEITA[k])) {
                jogo.coroa = true;
                document.body.classList.add('coroa');
                som.festa();
                objetivo('A coroa está pronta. Falta chegar à pousada.', 10);
            }
        }
        return roca;
    }

    /* ---------------- interface */
    function atualizaMarcha() {
        const andando = jogo.anda && jogo.parada < 0 && !jogo.fim;
        $('marcha').setAttribute('aria-pressed', String(andando));
        $('marcha').querySelector('span').textContent = andando ? 'Parar' : 'Andar';
    }
    function marcha(v = !jogo.anda || jogo.parada >= 0 || jogo.fim) {
        if (jogo.fim && v) { recomeca(); return; }
        camera.pula();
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
        guardaProgresso({ som: v });
        for (const b of [$('som'), ...document.querySelectorAll('[data-som]')]) {
            b.setAttribute('aria-pressed', String(v));
            b.setAttribute('aria-label', v ? 'Desligar o som' : 'Ligar o som');
        }
    }
    const arquivoFoto = $('arquivoFoto');
    let urlFoto;
    let prazoFoto = 0;
    function escondeFoto() {
        arquivoFoto.hidden = true;
        arquivoFoto.removeAttribute('href');
        if (urlFoto) URL.revokeObjectURL(urlFoto);
        urlFoto = null;
        clearTimeout(prazoFoto);
    }
    async function foto() {
        try {
            if (!stage.render(0)) throw new Error('Quadro indisponível');
            if (!detectMobile()) {
                await saveCanvas(canvas, 'gladiador.jpg', 'image/jpeg', 0.94);
                return;
            }
            // No Safari móvel, o clique real no link preserva a ativação após o toBlob assíncrono.
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.94));
            if (!blob) throw new Error('Imagem indisponível');
            escondeFoto();
            arquivoFoto.href = urlFoto = URL.createObjectURL(blob);
            arquivoFoto.hidden = false;
            prazoFoto = setTimeout(escondeFoto, 45_000);
        } catch {
            avisa('Não foi possível salvar a foto.');
        }
    }
    arquivoFoto.addEventListener('click', () => {
        arquivoFoto.hidden = true;
        clearTimeout(prazoFoto);
        prazoFoto = setTimeout(escondeFoto, 45_000);
    });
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
        luzExterior = stage.scene.environmentIntensity;
        const minutos = Math.round(h * 60);
        const hh = Math.floor(minutos / 60);
        const mm = minutos % 60;
        const txt = `${hh}h${String(mm).padStart(2, '0')}`;
        $('horaValor').textContent = txt;
        $('hora').setAttribute('aria-valuetext', txt);
        const baixo = 1 - smoothstep(0.12, 0.5, stage.sky.sunDir.y);
        const f = stage.pipeline.params;
        // Aulo segue para o norte e mostra o lado da sombra: na estrada o céu preenche mais.
        if (jogo.ato === 'estrada' && !museu.estado.aberto) {
            f.exposure *= 1.12;
            stage.fill.intensity *= 2.4;
        }
        f.fogSunGlow = 0.04 + 0.08 * baixo;
        f.gain.setRGB(1 + 0.018 * baixo, 1, 1 - 0.024 * baixo);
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
        document.body.classList.add('parada');
        $('nome').textContent = q.nome;
        $('texto').textContent = q.texto;
        if (i === PARADAS.length - 1) {
            construcoes.exibeCoroa(jogo.coroa);
            $('texto').textContent += fecho();
        }
        $('cartao').hidden = false;
        $('cartao').inert = false;
        requestAnimationFrame(() => {
            if (jogo.parada !== i) return;
            $('cartao').classList.add('visivel');
            const tela = canvas.clientHeight;
            const retrato = canvas.clientWidth < tela * 0.8;
            camera.estado.coberto = retrato ? clamp((tela - $('cartao').offsetTop) / tela, 0, 0.5) : 0;
            camera.estado.cobertoLado = retrato || !toque.matches ? 0 : clamp(1 - $('cartao').offsetLeft / canvas.clientWidth, 0, 0.55);
        });
        trilha.children[i + 1]?.classList.add('vista');
        const v = new THREE.Vector3(eixo(q.z) + q.lado, 0, q.z);
        v.y = altura(eixo(q.z), q.z) + q.alto;
        if (q.porta) construcoes.vila.localToWorld(v.set(0.6, 1.9, 3.4));
        aulo.olha(v);
        camera.estado.mira = q.mira === false ? null : v;
    }
    function fecho() {
        if (jogo.coroa) return ' A coroa de trigo, papoula, giesta e oliveira fica pendurada na porta.';
        return colhidas ? ` Ele chega com ${colhidas} ${colhidas === 1 ? 'planta' : 'plantas'} na mão.` : '';
    }
    function esconde() {
        jogo.parada = -1;
        camera.estado.coberto = camera.estado.cobertoLado = 0;
        camera.estado.mira = null;
        document.body.classList.remove('parada');
        jogo.espera = 0;
        if ($('cartao').contains(document.activeElement)) canvas.focus({ preventScroll: true });
        $('cartao').inert = true;
        $('cartao').classList.remove('visivel');
        atualizaMarcha();
        aulo.olha(null);
        setTimeout(() => { if (jogo.parada < 0) $('cartao').hidden = true; }, 400);
    }
    function recomeca() {
        passagem('Roma, 80 d.C.', 'Anfiteatro Flávio', async () => {
            await carregaArena();
            jogo.fim = false;
            jogo.vistas.clear();
            [...trilha.querySelectorAll('i')].forEach(b => b.classList.remove('vista'));
            esconde();
            colheita.forEach(c => { c.colhida = false; });
            for (const k of Object.keys(cesto)) cesto[k] = 0;
            colhidas = 0;
            jogo.coroa = jogo.mao = false;
            construcoes.exibeCoroa(false);
            document.body.classList.remove('coroa');
            maduras.repoe();
            vida.reinicia();
            vaiArena();
            entraArena(false);
        });
    }
    $('marcha').addEventListener('click', () => marcha());
    $('acao').addEventListener('click', acao);
    $('corre').addEventListener('click', () => { jogo.corre = !jogo.corre; $('corre').setAttribute('aria-pressed', String(jogo.corre)); });
    $('cinema').addEventListener('click', alternaCinema);
    $('som').addEventListener('click', alternaSom);
    $('foto').addEventListener('click', foto);
    $('segue').addEventListener('click', () => marcha(true));
    $('hora').addEventListener('input', e => defineHora(parseFloat(e.target.value)));

    /* ---------------- movimento */
    const MUROS = [[606, 742, -1], [606, 690, 1], [698, 770, 1], [828, 890, 1], [776, 842, -1]];
    let desvio = 0;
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
        const guiando = forca > 0.12 && !jogo.troca;
        const naArena = jogo.ato === 'arena';
        if (guiando) camera.pula();
        camera.guia(guiando);
        let quer = p.r;
        if (naArena && jogo.sauda > 0) {
            quer = arena.rumoDo(jogo.quadrante);
            p.alvo = 0;
        } else if (guiando) {
            if (jogo.parada >= 0 && jogo.espera > LAPSO) esconde();
            jogo.livre = true;
            quer = camera.frente + Math.atan2(ix, iy);
            p.alvo = (jogo.corre || stick.corre ? RITMO.trote : RITMO.passo) * (forca > 0.92 ? 1 : 0.35 + 0.65 * forca);
        } else if (naArena && jogo.anda && !camera.voando) {
            // sozinho ele vai até o meio da areia; com o portão aberto, sai por ele
            const zc = p.z - CENTRO_Z;
            const saindo = arena.estado.aberto > 0.7;
            const ax = 0;
            const az = saindo ? Math.max(zc + 4, Math.min(38, zc + 9)) : 0;
            const falta = Math.hypot(ax - p.x, az - zc);
            quer = saindo || falta > 0.8 ? Math.atan2(ax - p.x, az - zc) : p.r;
            p.alvo = jogo.corre && (saindo || falta > 0.8) ? RITMO.trote : saindo ? RITMO.largo : falta > 0.8 && jogo.saudados < 4 ? RITMO.passo : 0;
            jogo.livre = false;
        } else if (!naArena && jogo.anda && jogo.parada < 0 && !jogo.fim) {
            const zf = Math.min(COMPRIMENTO, p.z + 3.2);
            // com a mão estendida ele beira a planta: o ombro fica a 0,7 m do que vai colher
            const c = jogo.mao && proximaPlanta();
            const margem = c ? c.x - eixo(c.z) - c.lado * 0.62 : jogo.mao ? jogo.lado * (cobertura(eixo(zf) + jogo.lado * 5.6, zf).trigo > 0.4 ? 4.6 : 2.9) : 0.35 * Math.sin(zf * 0.05);
            const naPonte = zf > PONTE.z0 - 7 && zf < PONTE.z1 + 7;
            desvio = damp(desvio, naPonte ? clamp(margem, -1.2, 1.2) : margem, 0.9, dt);
            quer = Math.atan2(eixo(zf) + desvio - p.x, zf - p.z);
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

        if (naArena) {
            [p.x, p.z] = arena.limita(x, z);
            p.y = damp(p.y, arena.chao(), 16, dt);
            if (jogo.anda && p.z - CENTRO_Z > SAIDA) deixaRoma();
            return;
        }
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

    const eixoOuvinte = new THREE.Vector3();
    function panorama(x, z) {
        const c = stage.camera;
        c.getWorldDirection(eixoOuvinte);
        const dx = x - c.position.x;
        const dz = z - c.position.z;
        const norma = Math.hypot(eixoOuvinte.x, eixoOuvinte.z) * Math.max(1.2, Math.hypot(dx, dz));
        return norma ? clamp((dz * eixoOuvinte.x - dx * eixoOuvinte.z) / norma, -1, 1) : 0;
    }

    function passo(lado, v, contato) {
        const { x, z } = contato?.ponto ?? p;
        const naArena = jogo.ato === 'arena';
        const areia = naArena && z - CENTRO_Z < AZ - 0.2;
        const foraVia = Math.abs(x - eixo(z)) > MEIA_PISTA + 0.2;
        const solo = areia ? 'sand' : !naArena && foraVia ? 'grass' : 'stone';
        const forca = clamp(0.22 + v * 0.24 + (contato?.forca ?? 0.6) * 0.33, 0.38, 1.24);
        if (areia && contato) arena.registraPegada?.(x, z, p.r, forca);
        if (!som.ligado) return;
        const estereo = panorama(x, z) * 0.65 + (lado === 'Left' ? -0.08 : 0.08);
        som.pisa(solo, forca, estereo);
    }

    /* ---------------- quadro */
    const ar = new THREE.Vector3();
    const foco = new THREE.Vector3();
    stage.focus = foco;
    let marcador = -1;
    let cobreT = 0;
    const olhar = new THREE.Vector3();
    const cob = { trigo: 0, capim: 0, papoula: 0, giesta: 0 };
    function quadro(dt, t) {
        tempo.value = t;
        if (museu.estado.aberto) {
            const plateia = museu.quadro(dt, foco);
            bosque.atualiza(stage.camera.position);
            som.atualiza(dt, { rajada: 0.35, agua: 999, hora: jogo.hora, planta: 0, plateia, mao: 0 });
            return;
        }
        if (cena) {
            const plateia = cena.quadro(dt, foco);
            bosque?.atualiza(stage.camera.position);
            som.atualiza(dt, { rajada: 0.3, agua: cena.agua ?? 999, hora: jogo.hora, planta: 0, plateia, mao: 0 });
            return;
        }
        if (!jogo.iniciado) return;
        const naArena = jogo.ato === 'arena';
        const x0 = p.x;
        const z0 = p.z;
        if (!jogo.troca) { anda(dt); if (naArena) saudando(dt); else paradas(dt); }
        p.velReal = dt > 0 ? Math.min(p.vel, Math.hypot(p.x - x0, p.z - z0) / dt) : 0;
        const raj = noise2(p.x * 0.055 - 0.33 * t + 500, p.z * 0.055 - 0.21 * t + 500, 0, 3);
        ar.set(0.85, 0.06, 0.52).multiplyScalar(0.35 + 0.95 * raj);
        ar.x -= Math.sin(p.r) * p.vel * 0.28;
        ar.z -= Math.cos(p.r) * p.vel * 0.28;
        aulo.objeto.position.set(p.x, p.y, p.z);
        aulo.objeto.rotation.y = p.r;
        aulo.atualiza(dt, p.velReal, ar);
        uni.uAulo.value.set(p.x, p.y, p.z);
        const roca = mao(dt);
        camera.atualiza(dt, aulo.objeto, p.velReal);
        if (pularApresentacao.hidden === camera.voando) pularApresentacao.hidden = !camera.voando;
        const c = stage.camera.position;
        const fx = Math.sin(camera.frente);
        const fz = Math.cos(camera.frente);
        foco.set(p.x + fx * 13, p.y, p.z + fz * 13);
        let escuro = 0;
        if (naArena) {
            arena.atualiza(dt, c);
            bosque.atualiza(c);
            // o olho leva um tempo para se acostumar com o túnel
            escuro = arena.penumbra(p.z);
            stage.shadowRadius = camera.voando ? clamp(c.y * 1.5, 30, stage.tier === 'low' ? 82 : 130) : 30;
            const ambiente = luzExterior * (1 - 0.75 * escuro);
            stage.scene.environmentIntensity = damp(stage.scene.environmentIntensity, ambiente, 4.0, dt);
            aulo.olha(jogo.sauda > 0 || jogo.saudados === 4 ? null : olhar.copy(foco).setY(p.y + 9));
        } else {
            mundo.atualiza(c.z);
            if (plantio.falta(p.z)) plantio.proximo(p.z);
            arvores.atualiza(c);
            plantio.atualiza(c.z);
            cobreT -= dt;
            if (cobreT < 0) { cobreT = 0.4; Object.assign(cob, cobertura(p.x + 4, p.z)); }
            const alvoOlhar = jogo.mao && jogo.parada < 0 ? proximaPlanta() : null;
            if (jogo.parada < 0) aulo.olha(alvoOlhar && alvoOlhar.z - p.z < 7 ? olhar.set(alvoOlhar.x, alvoOlhar.y + 1, alvoOlhar.z) : null);
        }
        const pan = vida.atualiza({ x: p.x, y: p.y, z: p.z, naArena, papoulas: cob.papoula + cob.giesta });
        if (pan !== null) som.revoada(pan);
        const longe = naArena ? 1 - 0.85 * smoothstep(44, 92, p.z - CENTRO_Z) : 0;
        if (som.ligado) {
            const aguaZ = leito(p.x);
            const palma = uni.uMao.value;
            som.atualiza(dt, {
                rajada: raj * (naArena ? 0.4 : 1),
                agua: naArena ? 999 : Math.abs(p.z - aguaZ),
                hora: jogo.hora,
                planta: naArena ? 0 : cob.trigo + cob.capim,
                plateia: naArena ? longe * (0.22 + 0.78 * arena.estado.clamor) : 0,
                recinto: escuro,
                mao: roca,
                panAgua: naArena ? 0 : panorama(p.x, aguaZ),
                panPovo: naArena ? panorama(0, CENTRO_Z) : 0,
                panMao: roca ? panorama(palma.x, palma.z) : 0
            });
        }
        if (naArena) return;
        const m = Math.round(clamp(p.z / COMPRIMENTO) * 1000);
        if (m !== marcador) {
            marcador = m;
            $('feito').style.transform = `scaleX(${m / 1000})`;
            $('metros').textContent = `${Math.max(0, Math.round(p.z))} m`;
        }
    }

    function comeca(exibe = true) {
        if (jogo.iniciado) return;
        jogo.iniciado = true;
        aulo.objeto.visible = true;
        if (jogo.ato === 'arena') entraArena();
        else {
            camera.alinha(p.r);
            objetivo('Ative Colher para pegar flores, espigas e ramos. A coroa fica na pousada.');
        }
        if (exibe) revelaJogo();
    }
    function revelaJogo() {
        document.body.classList.add('andando');
        $('barra').inert = false;
        $('abertura').hidden = true;
        if (!matchMedia('(pointer: coarse)').matches) canvas.focus({ preventScroll: true });
    }
    /** Do alto de Roma, por dentro da abertura do velário, até as costas de Aulo. */
    function entraArena(apresenta = true) {
        camera.alinha(p.r);
        const Z = CENTRO_Z;
        if (!apresenta || matchMedia('(prefers-reduced-motion: reduce)').matches) camera.pula();
        else camera.voa([
            { p: [150, 92, Z - 175], a: [0, 14, Z], fov: 40 },
            { p: [82, 75, Z - 106], a: [0, 12, Z], fov: 44 },
            { p: [20, 63, Z - 59], a: [0, 7, Z + 6], fov: 50 },
            { p: [4, 49, Z - 31], a: [0, 5, Z + 5], fov: 52 },
            { p: [2, 22, Z - 27], a: [0, 3, Z + 4], fov: 49 },
            { p: [1.5, 3, Z - 20], a: [0, 1.8, Z - 8], fov: 42 }
        ], 5.2);
        objetivo(toque.matches ? 'Toque em Saudar para levantar os quatro lados e abrir o portão.' : 'Saúde os quatro lados da arquibancada para abrir o portão.', 0);
    }
    pularApresentacao.addEventListener('click', () => {
        camera.pula();
        pularApresentacao.hidden = true;
        canvas.focus({ preventScroll: true });
    });
    document.addEventListener('visibilitychange', () => { som.pausa(document.hidden); if (document.hidden) limpa(); });
    document.querySelector('#app').addEventListener('click', som.retoma);
    canvas.addEventListener('pointerup', som.retoma);
    canvas.addEventListener('webglcontextlost', () => {
        limpa();
        $('aviso').textContent = 'Restaurando a cena 3D…';
        $('aviso').hidden = false;
        clearTimeout(relogioAviso);
    });
    canvas.addEventListener('webglcontextrestored', () => {
        camera.alinha(p.r);
        $('aviso').hidden = true;
    });

    /** Primeiro quadro atrás da capa; depois o laço. */
    function estreia() {
        if (emCena) return;
        stage.resize();
        quadro(0, 0);
        stage.render(0, 0);
        stage.start(quadro);
        emCena = true;
        avanca(1);
    }
    function poeTeste() {
        if (params.has('teste')) window.__cassia = {
            stage, camera, aulo, p, jogo, quadro, comeca, marcha, defineHora, mostra, acao,
            get arena() { return arena; }, vida, colheita, cesto, vaiEstrada, vaiArena, uni,
            get museu() { return museu; }, get duelo() { return duelo; }, get cesar() { return cesar; }, carregaArena, carregaEstrada
        };
    }
    /** Volta ao menu sem recarregar a página. */
    function sai() {
        limpa();
        if (jogo.parada >= 0) esconde();
        jogo.iniciado = false;
        camera.define('seguir');
        camera.pula();
        pularApresentacao.hidden = true;
        aulo.objeto.visible = false;
        document.body.classList.remove('andando', 'arena', 'em-cena', 'cinema');
        $('objetivo').classList.remove('visivel');
        $('barra').inert = true;
        $('abertura').hidden = false;
        stage.stop();
        emCena = false;
        window.dispatchEvent(new CustomEvent('gladiador:menu'));
    }
    $('inicio').addEventListener('click', () => { abreAjustes(false); sai(); });

    /**
     * Abre o duelo ou a vida de César. Devolve { fim }, promessa que se cumpre quando a cena termina;
     * o objeto em volta evita que `await abrirCena()` espere pela partida inteira.
     */
    async function abrirCena(qual, dados, sinal) {
        const nova = qual === 'duelo' ? await montaDuelo(dados) : await montaCesar();
        if (sinal?.aborted) throw new DOMException('Entrada cancelada', 'AbortError');
        limpa();
        cenario(true);
        aulo.objeto.visible = false;
        if (cena && cena !== nova) cena.guarda();
        cena = nova;
        const fim = nova.comeca(dados);
        avanca(0.8);
        await stage.warmup();
        if (sinal?.aborted) { nova.termina(); nova.guarda(); throw new DOMException('Entrada cancelada', 'AbortError'); }
        poeTeste();
        estreia();
        document.body.classList.add('em-cena');
        return { fim };
    }

    async function abrir(modo, sinal) {
        if (modo === 'historia') {
            if (!await abreMuseu(sinal)) throw new Error('Não foi possível abrir a história.');
        } else {
            const lugar = modo === 'estrada' ? carregaEstrada(inicio) : carregaArena();
            await Promise.all([carregaAulo().then(() => avanca(0.5)), lugar.then(() => avanca(0.7))]);
            if (sinal?.aborted) throw new DOMException('Entrada cancelada', 'AbortError');
            if (modo === 'arena') vaiArena();
            else vaiEstrada(inicio);
            avanca(0.85);
            await stage.warmup();
            if (sinal?.aborted) throw new DOMException('Entrada cancelada', 'AbortError');
            comeca(false);
        }
        poeTeste();
        // Mantém a capa até o primeiro quadro de verdade, sem esperar texturas opcionais.
        try { estreia(); } catch (erro) {
            if (museu.estado.aberto) museu.fecha();
            jogo.iniciado = false;
            if (aulo) aulo.objeto.visible = false;
            throw erro;
        }
        if (jogo.iniciado && modo !== 'historia') revelaJogo();
        document.body.classList.add('em-cena');
    }

    return { abrir, abrirCena, sai, guardaCena() { cena?.guarda(); }, elenco: carregaElenco, alternaSom, get som() { return som; } };
}
