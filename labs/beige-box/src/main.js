// Beige Box: um quarto de 2004. Este arquivo liga as peças: laço, luz, telas, câmera, entrada e interface.
import * as THREE from 'three';
import { Audio } from './audio.js?v=3';
import { TRACKS } from './catalog.js?v=1';
import { DesktopOs } from './os/index.js?v=2';
import { CellPhone } from './phone.js?v=1';
import { Television } from './tv.js?v=1';
import { Camera, VISTAS } from './room/camera.js?v=2';
import { carregaCena } from './room/cena.js?v=1';
import { Quarto } from './room/itens.js?v=2';
import { Luz } from './room/luz.js?v=1';
import { Imagem } from './room/render.js?v=1';
import { DESCOBERTAS, NOMES } from './room/textos.js?v=1';
import { AREA } from './room/shaders.js?v=1';

const VERSAO = 8;
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const teste = params.has('teste');
const toque = matchMedia('(pointer: coarse)').matches;
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const leve = params.has('leve') || toque || (navigator.deviceMemory || 8) <= 2;
const canvas = $('scene'), hud = $('hud'), legenda = $('statusLine'), dica = $('tooltip'), entrada = $('entrada');
const clamp = THREE.MathUtils.clamp;

// ---------------------------------------------------------------- interface
let sumiu = 0;
function avisa(texto, ms = 2800) {
    legenda.textContent = texto;
    legenda.classList.add('on');
    clearTimeout(sumiu);
    sumiu = setTimeout(() => legenda.classList.remove('on'), ms);
}

const CHAVE = 'beige-box:descobertas';
let achados = new Set();
try { achados = new Set(JSON.parse(localStorage.getItem(CHAVE) || '[]').filter(k => DESCOBERTAS.some(d => d[0] === k))); } catch { /* sem armazenamento */ }
function listaDescobertas() {
    $('listaButton').querySelector('b').textContent = `${achados.size}/${DESCOBERTAS.length}`;
    $('lista').replaceChildren(...DESCOBERTAS.map(([k, t]) => { const li = document.createElement('li'); li.textContent = t; li.classList.toggle('ok', achados.has(k)); return li; }));
}
function achou(k) {
    if (achados.has(k)) return;
    achados.add(k);
    try { localStorage.setItem(CHAVE, JSON.stringify([...achados])); } catch { /* sem armazenamento */ }
    listaDescobertas();
    const b = $('listaButton');
    b.classList.remove('novo');
    void b.offsetWidth;
    b.classList.add('novo');
    if (achados.size === DESCOBERTAS.length) setTimeout(() => avisa('Você mexeu em tudo. Agora vai almoçar.', 6000), 3000);
}
listaDescobertas();

function falha(msg) {
    $('loadingOverlay').hidden = true;
    $('errorOverlay').hidden = false;
    if (msg) $('errorText').textContent = msg;
}

// ---------------------------------------------------------------- começo
let renderer;
try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch {
    falha();
}
if (renderer) comeca().catch(e => { console.error(e); falha('O quarto não carregou por completo. Confira a conexão e recarregue a página.'); });

async function comeca() {
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const manager = new THREE.LoadingManager();
    const FALAS = ['Destrancando a porta…', 'Abrindo a persiana…', 'Arrumando a cama…', 'Soprando o cartucho…', 'Procurando o mouse…', 'Quase lá…'];
    let prog = 0;
    manager.onProgress = (_, feito, total) => {
        prog = Math.max(prog, feito / total);
        $('loadingFill').style.transform = `scaleX(${prog * .92})`;
        $('loadingText').textContent = FALAS[Math.min(FALAS.length - 1, prog * FALAS.length | 0)];
    };
    const base = 'assets/', luz = new Luz(renderer, { base, leve });
    const [, C] = await Promise.all([luz.load(manager, VERSAO), carregaCena({ renderer, luz, base, leve, manager, version: VERSAO })]);
    const scene = new THREE.Scene();
    scene.add(C.root);
    const no = C.no, cam = new Camera(), audio = new Audio(), img = new Imagem(renderer, { max: leve ? 48 : 96 });

    // ------------------------------------------------------------ aparelhos
    let q;
    const os = new DesktopOs({ hooks: {
        sound: n => { if (n !== 'print') audio.som(n); },
        disk: v => { led('led_hdd', v); if (v > .5 && Math.random() < .35) audio.som('hd'); },
        cd: v => led('led_cd', v),
        floppy: v => led('led_floppy', v),
        ejectCd: () => q.bandeja(true),
        music: (cmd, id, seg) => {
            if (cmd === 'play') { audio.toca(id, 0, 'pc'); achou('som'); }
            else if (cmd === 'pause') { if (audio.musica.onde === 'pc') audio.pausa(); }
            else if (cmd === 'stop') { if (audio.musica.onde === 'pc') audio.para(); }
            else if (cmd === 'seek') audio.toca(id, seg, 'pc');
        },
        print: c => q.imprime(c),
        burned: d => { q.gravado = d; achou('grava'); },
        volume: v => q.volume(v),
        powerChanged: on => {
            audio.loop('cooler', on ? 1 : 0, { tau: on ? .9 : .5 });
            if (!on) audio.loop('cd', 0);
            if (on && q.e.disco && !q.e.bandeja) q.leDisco(q.e.disco);
        }
    } });
    os.spectrumSource = () => audio.espectro();
    const tv = new Television({ hooks: { sound: (n, o) => audio.som(n, o), rumble: ms => navigator.vibrate?.(ms) } });
    const phone = new CellPhone({ hooks: { key: k => audio.som('cel', { k }), notes: s => audio.notas(s), vibrate: ms => { audio.som('vibra', { ms }); navigator.vibrate?.(Math.min(ms, 120)); }, ring: tipo => { if (cam.vista !== 'celular') avisa(tipo === 'sms' ? 'Chegou uma mensagem no celular.' : 'O celular está tocando.'); } } });

    const tela = (cv, u, mip) => {
        const t = new THREE.CanvasTexture(cv);
        t.flipY = false;
        t.colorSpace = THREE.SRGBColorSpace;
        t.generateMipmaps = mip;
        t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
        t.anisotropy = 8;
        u.uTela.value = t;
        return t;
    };
    const tPc = tela(os.canvas, no.screen_pc_u, true), tTv = tela(tv.canvas, no.screen_tv_u, true), tCel = tela(phone.canvas, no.screen_phone_u, true);

    // ------------------------------------------------------------ foto: guarda o quadro e manda para o PC
    let clarao = 0, pedeFoto = null;
    function foto() { clarao = 1; return new Promise(r => { pedeFoto = r; }).then(() => avisa(os.state === 'desktop' || os.state === 'saver' ? 'Foto copiada para o PC, em Minhas fotos.' : 'Foto tirada. Ligue o PC para copiar as próximas.')); }
    function revela() {
        const w = 1280, h = 960, c = document.createElement('canvas'), g = c.getContext('2d');
        c.width = w; c.height = h;
        const W = canvas.width, H = canvas.height, k = Math.max(w / W, h / H);
        g.drawImage(canvas, (w - W * k) / 2, (h - H * k) / 2, W * k, H * k);
        g.font = '700 38px "IBM Plex Mono", monospace';
        g.textAlign = 'right'; g.fillStyle = '#ff9a2e'; g.shadowColor = '#ff5a00'; g.shadowBlur = 10;
        g.fillText("16 10 '04", w - 46, h - 44);
        revela.n = (revela.n || 0) + 1;
        const nome = `DSC0${String(revela.n).padStart(3, '0')}.JPG`;
        os.addPhoto(c, nome);
        c.toBlob(b => {
            if (!b) return;
            const a = $('foto'), antes = a.href;
            a.href = URL.createObjectURL(b);
            if (antes.startsWith('blob:')) URL.revokeObjectURL(antes);
            a.download = nome.toLowerCase();
            a.querySelector('img').src = a.href;
            a.querySelector('span').textContent = `Salvar ${nome}`;
            a.hidden = false;
            clearTimeout(revela.t);
            revela.t = setTimeout(() => { a.hidden = true; }, 9000);
        }, 'image/jpeg', .9);
        pedeFoto();
        pedeFoto = null;
    }

    q = new Quarto({ C, luz, cam, audio, os, tv, phone, avisa, achou, foto });
    const e = q.e;

    // ------------------------------------------------------------ luz do quarto
    const leds = C.leds, alvoLed = {}, valLed = {};
    function led(n, v) { alvoLed[n] = v; }
    // brilho médio da tela, medido num quadro minúsculo
    const mini = document.createElement('canvas');
    mini.width = 8; mini.height = 6;
    const gm = mini.getContext('2d', { willReadFrequently: true });
    const media = (cv, cor) => {
        gm.drawImage(cv, 0, 0, 8, 6);
        const d = gm.getImageData(0, 0, 8, 6).data;
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += (d[i] / 255) ** 2.2; g += (d[i + 1] / 255) ** 2.2; b += (d[i + 2] / 255) ** 2.2; }
        const n = d.length / 4, l = (r * .3 + g * .6 + b * .1) / n;
        cor.setRGB((r / n + .004) / (l + .004), (g / n + .004) / (l + .004), (b / n + .004) / (l + .004));
        return l;
    };
    const brilho = { crt: 0, tv: 0 }, corAlvo = { crt: new THREE.Color(1, 1, 1), tv: new THREE.Color(1, 1, 1) };
    const RITMO = { dia: 1.5, noite: 1.5, teto: 11, mesa: 13, crt: 7, tv: 9 };
    let expo = 1, expoAlvo = 1, tReflexo = 9, tMedia = 9;
    const I = new THREE.Vector3(), chave = () => { let s = 0; for (const [k, w] of [['mesa', .55], ['quarto', .45]]) { luz.irradianciaSonda(k, I); s += w * (I.x * .3 + I.y * .6 + I.z * .1); } return s; };
    let refDia = 0, vistaExpo = '';

    function luzes(dt, forca) {
        const p = luz.peso, pe = no.persiana, passa = clamp(.14 + .86 * Math.cos(pe.gira) ** 1.6, 0, 1) * (1 + .12 * pe.sobe);
        if ((tMedia += dt) > .2) {
            tMedia = 0;
            brilho.crt = e.monitor && os.state !== 'off' ? media(os.canvas, corAlvo.crt) : 0;
            brilho.tv = tv.on ? media(tv.canvas, corAlvo.tv) : 0;
        }
        const alvo = { dia: e.dia ? passa : 0, noite: e.dia ? 0 : passa, teto: e.teto ? 1 : 0, mesa: e.mesa ? 1 : 0, crt: brilho.crt * .7, tv: brilho.tv };
        let mud = 0, mudou = forca;
        for (const g in alvo) {
            const d = alvo[g] - p[g];
            if (Math.abs(d) < .0015) { p[g] = alvo[g]; continue; }
            p[g] += d * (forca ? 1 : 1 - Math.exp(-dt * RITMO[g]));
            mud = Math.max(mud, g === 'crt' || g === 'tv' ? 1 : 2);
        }
        for (const g of ['crt', 'tv']) {
            const c = luz.cor[g], a = corAlvo[g], d = Math.abs(c.r - a.r) + Math.abs(c.g - a.g) + Math.abs(c.b - a.b);
            if (d > .03 && p[g] > .002) { c.lerp(a, forca ? 1 : 1 - Math.exp(-dt * 6)); mud ||= 1; }
        }
        if (mud || forca || q.luzSuja) {
            luz.aplica();
            if ((tReflexo += dt) > .16 || forca) { if (luz.reflexos(forca)) { tReflexo = 0; mudou = true; } }
            if (mud || forca || q.luzSuja) q.iluminaSoltos();
            q.luzSuja = false;
            no.fora.kDia.value = p.dia / Math.max(passa, .01) || 0;
            no.fora.kNoite.value = p.noite / Math.max(passa, .01) || 0;
            const s = p.dia * (.35 + .65 * Math.abs(Math.sin(pe.gira + .5)));
            pe.mat.userData.un.uSol.value.set(.95 * s + .010 * p.noite, .86 * s + .012 * p.noite, .70 * s + .020 * p.noite);
            no.bulbo.value = p.teto * 9;
            no.lampada.emissive.setRGB(1, .72, .42);
            no.lampada.emissiveIntensity = p.mesa * 26;
        }
        // o olho se acostuma: exposição pela luz que chega às superfícies
        if (mudou || cam.vista !== vistaExpo) {
            const k = chave();
            refDia ||= k;
            vistaExpo = cam.vista;
            expoAlvo = clamp(1.2 * VISTAS[vistaExpo].ev ** Math.min(1, k / refDia * 2) * (refDia / Math.max(k, 1e-5)) ** .72, .5, 26);
        }
        const de = Math.log(expoAlvo / expo);
        const mexeu = Math.abs(de) > .004;
        expo = mexeu && !forca ? expo * Math.exp(de * (1 - Math.exp(-dt * (de < 0 ? 5 : 2.4)))) : expoAlvo;
        img.fim.uniforms.exp.value = expo;
        const g = 1 / expo ** .92;
        no.screen_pc_u.uGanho.value = 1.55 * g;
        no.screen_tv_u.uGanho.value = 1.6 * g;
        if (no.lava_u) no.lava_u.uGanho.value = Math.min(1, g * 1.5);
        no.screen_phone_u.uFundo.value = phone.backlight * .75 * g;
        for (const n in leds) {
            const a = alvoLed[n] || 0, v = valLed[n] || 0;
            valLed[n] = Math.abs(a - v) < .01 ? a : v + (a - v) * (1 - Math.exp(-dt * 28));
            leds[n].emissiveIntensity = valLed[n] * 5 * g;
        }
        if (no.mouse_glow) { no.mouse_glow.emissive.setRGB(1, .05, .02); no.mouse_glow.emissiveIntensity = os.state === 'off' ? 0 : 3 * g; }
        if (no.regua) { no.regua.emissive.setRGB(1, .08, .02); no.regua.emissiveIntensity = 1.2 * g; }
        return { mud, mexeu };
    }

    function ledsFixos(t) {
        const pc = os.state !== 'off';
        led('led_power', pc ? 1 : 0);
        led('led_speaker', pc ? 1 : 0);
        led('led_monitor', e.monitor ? 1 : 0);
        led('led_kb0', pc && os.state !== 'post' ? 1 : os.state === 'post' && t % 1 < .5 ? 1 : 0);
        led('led_kb1', caps ? 1 : 0);
        led('led_webcam', e.web ? 1 : 0);
        led('led_printer', e.imprimindo ? (t * 3 % 1 < .5 ? 1 : .1) : 1);
        led('led_modem_pwr', e.modem ? 1 : 0);
        led('led_modem_adsl', e.adsl ? 1 : e.sinc && t * 3 % 1 < .5 ? 1 : 0);
        led('led_modem_lan', e.modem && pc ? 1 : 0);
        led('led_modem_net', e.adsl && pc && os.net.online ? (Math.random() < .12 + os.net.rate / 40000 ? 1 : .15) : 0);
        led('led_console', tv.console.on ? 1 : .25);
    }

    // ------------------------------------------------------------ tamanho e resolução
    let escala = 1, larg = 0, alt = 0;
    function mede() {
        const w = innerWidth, h = innerHeight, teto = (leve ? 1.9e6 : 4.2e6);
        const pr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(teto / (w * h))) * escala;
        larg = w; alt = h;
        renderer.setPixelRatio(pr);
        renderer.setSize(w, h, false);
        enquadra();
        img.resize(renderer.domElement.width, renderer.domElement.height);
    }
    // em pé o controle do console fica sobre a TV: a câmera sobe a tela para a área livre
    function enquadra(desliza) {
        const pe = toque && alt > larg && !$('pad').hidden ? $('pad') : $('painel');
        cam.resize(larg, alt, document.querySelector('header').getBoundingClientRect().bottom, alt - pe.getBoundingClientRect().top, desliza);
    }
    addEventListener('resize', mede);

    // ------------------------------------------------------------ vistas e ações
    const DOCK = [['quarto', 'Quarto'], ['mesa', 'Mesa'], ['monitor', 'Tela'], ['torre', 'Gabinete'], ['telatv', 'TV'], ['celular', 'Celular'], ['cubo', 'Cubo'], ['som', 'Som'], ['prateleira', 'Prateleira'], ['impressora', 'Impressora'], ['cama', 'Cama'], ['telefone', 'Telefone'], ['chao', 'Tapete'], ['janela', 'Janela'], ['porta', 'Porta']];
    const FAMILIA = { pc: 'mesa', teclado: 'mesa', direita: 'mesa', tv: 'telatv' };
    const NA_MESA = new Set(['mesa', 'pc', 'monitor', 'torre', 'teclado', 'direita', 'celular', 'cubo']);
    const naTv = () => cam.vista === 'tv' || cam.vista === 'telatv';
    const ACOES = {
        dia: [() => e.dia ? 'Anoitecer' : 'Amanhecer', () => q.hora(!e.dia)],
        teto: ['Luz do teto', () => q.c_switch(), () => e.teto],
        mesa: ['Luminária', () => q.c_lamp(), () => e.mesa],
        persiana: ['Persiana', () => q.c_blinds(), () => e.persiana !== 1],
        pc: [() => os.state === 'off' ? 'Ligar o PC' : 'Desligar o PC', () => q.c_power(), () => os.state !== 'off'],
        sentar: ['Usar o PC', () => vai('monitor')],
        digitar: ['Teclado', () => { entrada.value = ' '; entrada.focus(); }],
        cd: [() => e.bandeja ? 'Fechar a gaveta' : 'Abrir a gaveta', () => q.c_cd_eject(), () => e.bandeja],
        disquete: ['Ejetar disquete', () => q.c_floppy_eject()],
        modem: ['Modem ADSL', () => q.c_modem(), () => e.modem],
        toca: [() => audio.musica.playing ? 'Próxima faixa' : 'Tocar música', () => q.musica(audio.musica.playing ? audio.musica.onde : os.state === 'off' ? 'som' : 'pc')],
        pausa: ['Pausar', () => { audio.pausa(); avisa('Silêncio.'); }, null, () => audio.musica.playing],
        tv: [() => tv.on ? 'Desligar a TV' : 'Ligar a TV', () => { tv.togglePower(); achou('tv'); }, () => tv.on],
        menos: ['Canal −', () => tv.nextChannel(-1), null, () => tv.on && tv.input === 'antena'],
        mais: ['Canal +', () => tv.nextChannel(1), null, () => tv.on && tv.input === 'antena'],
        volMenos: ['Volume −', () => tv.changeVolume(-2), null, () => tv.on],
        volMais: ['Volume +', () => tv.changeVolume(2), null, () => tv.on],
        console: ['NEXUS 2', () => q.c_console(), () => tv.console.on],
        turbo: ['Turbo Noturno', () => q.poeJogo('turbo'), () => e.jogo === 'turbo'],
        orbital: ['Defesa Orbital', () => q.poeJogo('orbital'), () => e.jogo === 'orbital'],
        embaralha: ['Embaralhar', () => q.cb.embaralha()],
        resolve: ['Resolver', () => q.cb.resolve()],
        cel: [() => phone.on ? 'Desligar' : 'Ligar', () => phone.togglePower()],
        lava: ['Luminária de lava', () => q.c_lava(), () => e.lava],
        alarme: ['Despertador', () => q.c_alarm()],
        imprime: ['Imprimir teste', () => q.c_printer()],
        gancho: [() => e.gancho ? 'Pôr no gancho' : 'Tirar do gancho', () => q.c_landline(), () => e.gancho],
        pendulo: ['Pêndulo', () => q.c_cradle()],
        bola: ['Chutar a bola', () => q.c_ball()],
        fan: ['Ventilador', () => q.c_fan(), () => e.fan > 0],
        porta: ['Bater na porta', () => q.c_door()]
    };
    const POR_VISTA = {
        quarto: ['pc', 'dia', 'teto', 'persiana', 'toca', 'pausa', 'fan'], mesa: ['pc', 'sentar', 'mesa', 'modem', 'dia'], pc: ['pc', 'sentar', 'cd', 'disquete'], monitor: toque ? ['pc', 'digitar'] : ['pc'], torre: ['pc', 'cd', 'disquete'],
        teclado: ['pc', 'sentar'], direita: ['mesa', 'modem', 'toca', 'pausa'], celular: ['cel'], cubo: ['embaralha', 'resolve'], tv: ['tv', 'console', 'turbo', 'orbital'], telatv: ['tv', 'menos', 'mais', 'console', 'turbo', 'orbital', 'volMenos', 'volMais'],
        prateleira: ['lava', 'alarme'], impressora: ['imprime'], cama: ['dia', 'persiana', 'teto'], telefone: ['gancho'], som: ['toca', 'pausa', 'pendulo'], chao: ['turbo', 'orbital', 'bola'], janela: ['persiana', 'dia'], porta: ['porta', 'teto']
    };
    const dock = $('dock'), acoes = $('acoes');
    for (const [v, n] of DOCK) {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = n; b.dataset.vista = v;
        b.addEventListener('click', () => vai(v));
        dock.append(b);
    }
    const bordas = f => { f.classList.toggle('tem-antes', f.scrollLeft > 4); f.classList.toggle('tem-depois', f.scrollLeft + f.clientWidth < f.scrollWidth - 4); };
    for (const f of [dock, acoes]) { f.addEventListener('scroll', () => bordas(f), { passive: true }); new ResizeObserver(() => bordas(f)).observe(f); }
    let botoes = [];
    function montaAcoes() {
        botoes = POR_VISTA[cam.vista].map(k => {
            const b = document.createElement('button'), [t, f, on, ve] = ACOES[k];
            b.type = 'button';
            b.addEventListener('click', () => { audio.acorda(); f(); atualizaAcoes(); });
            return { b, t, on, ve };
        });
        acoes.replaceChildren(...botoes.map(x => x.b));
        atualizaAcoes();
        bordas(acoes);
        for (const b of dock.children) {
            const a = b.dataset.vista === (FAMILIA[cam.vista] || cam.vista);
            b.setAttribute('aria-current', a ? 'true' : 'false');
            if (a) dock.scrollTo({ left: b.offsetLeft - dock.clientWidth / 2 + b.offsetWidth / 2, behavior: calmo ? 'auto' : 'smooth' });
        }
    }
    function atualizaAcoes() {
        let mudou = false;
        for (const x of botoes) {
            const t = typeof x.t === 'function' ? x.t() : x.t, some = x.ve ? !x.ve() : false;
            if (x.b.textContent !== t) x.b.textContent = t;
            if (x.on) x.b.setAttribute('aria-pressed', x.on() ? 'true' : 'false');
            if (x.b.hidden !== some) { x.b.hidden = some; mudou = true; }
        }
        if (mudou) bordas(acoes);
        const semPad = !(naTv() && tv.on && tv.input === 'av' && tv.console.on);
        if ($('pad').hidden !== semPad) { $('pad').hidden = semPad; enquadra(true); }
        $('soundButton').setAttribute('aria-pressed', audio.mudo ? 'false' : 'true');
    }
    const vaiCam = cam.vai.bind(cam);
    cam.vai = (v, seco) => { if (v === cam.vista && !seco) return cam.centraliza(); entrada.blur(); vaiCam(v, seco || calmo); montaAcoes(); };
    const vai = v => { audio.acorda(); cam.vai(v); };

    // ------------------------------------------------------------ raio: o que está embaixo do ponteiro
    const raio = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const PEQUENO = new Set(['power', 'reset', 'cd_eject', 'floppy_eject', 'monitor_btn', 'console_power', 'switch', 'paper_ball', 'cradle', 'can', 'duck']);
    const acha = (x, y) => {
        ndc.set(x / larg * 2 - 1, 1 - y / alt * 2);
        raio.setFromCamera(ndc, cam.cam);
        for (const h of raio.intersectObject(C.root, true)) {
            if (h.object.material.name === 'window_glass') continue;
            let o = h.object, tecla = null;
            const pc = o === no.screen_pc, celu = o.material.name === 'screen_phone';
            while (o && !o.userData.id) { if (o.userData.key !== undefined) tecla = o; o = o.parent; }
            const id = o && NOMES[o.userData.id] ? o.userData.id : null;
            return { id, hit: h, tela: pc, celu, tecla };
        }
        return { id: null };
    };
    const achaPerto = (x, y) => {
        const c = acha(x, y);
        if (!toque || c.tela || PEQUENO.has(c.id) || c.tecla) return c;
        for (const [dx, dy] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) { const o = acha(x + dx, y + dy); if (PEQUENO.has(o.id) || o.tecla) return o; }
        return c;
    };
    const naTela = a => a.tela && cam.vista === 'monitor' && os.state !== 'off' && e.monitor;
    const ponto = h => [clamp(((h.uv.x - .5) / AREA[0] + .5) * 1024, 0, 1023), clamp(((h.uv.y - .5) / AREA[1] + .5) * 768, 0, 767)];

    // itens que só fazem sentido de perto: o primeiro clique leva até lá
    const SO_CHEGAR = new Set(['tower', 'monitor', 'phone', 'cube', 'gamepad', 'bed', 'keyboard']);
    function clica(a) {
        const { id, hit, tecla } = a;
        if (tecla && cam.vista === 'celular') return q.teclaCel(tecla);
        if (!id) return;
        const v = NOMES[id][2], perto = !v || cam.vista === v || cam.vista !== 'quarto' && NA_MESA.has(v) && NA_MESA.has(cam.vista) || v === 'telatv' && cam.vista === 'tv' || v === 'tv' && cam.vista === 'telatv';
        if (id === 'cube' && cam.vista === 'cubo') return void q.cb.toca(hit);
        if (id === 'paper_ball') { avisa('Puxe a bolinha para trás e solte. A lixeira está à direita.'); return void (cam.vista === 'mesa' || cam.vista === 'direita' || cam.vai('mesa')); }
        if (id === 'bin') { avisa('Arremesse a bolinha de papel que está na mesa.'); if (!NA_MESA.has(cam.vista)) cam.vai('mesa'); return; }
        if (SO_CHEGAR.has(id)) {
            if (id === 'keyboard' && ['teclado', 'monitor', 'pc'].includes(cam.vista)) return q.c_keyboard(hit);
            if (cam.vista !== v) cam.vai(v);
            q['c_' + id]?.(hit);
            return;
        }
        if (!perto) cam.vai(v);
        q.clica(id, hit);
    }

    // ------------------------------------------------------------ ponteiro
    const dedos = new Map();
    const FORA = [-1e4, -1e4]; // soltar aqui termina o toque sem clicar em nada
    let modo = null, ini = null, pinca = 0, hover = null, mudouPonteiro = false, px = 0, py = 0, segura = 0;
    canvas.addEventListener('pointerdown', ev => {
        audio.acorda();
        if (document.activeElement === entrada && cam.vista !== 'monitor') entrada.blur();
        try { canvas.setPointerCapture(ev.pointerId); } catch { /* evento sintético */ }
        dedos.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        esconde();
        if (dedos.size === 2) {
            if (modo === 'tela') os.pointerUp(...FORA, 0);
            if (modo === 'papel') q.fis.mira(null);
            clearTimeout(segura);
            modo = 'pinca';
            const [a, b] = [...dedos.values()];
            pinca = Math.hypot(a.x - b.x, a.y - b.y);
            foca((a.x + b.x) / 2, (a.y + b.y) / 2);
            return;
        }
        if (dedos.size > 2) return;
        const a = achaPerto(ev.clientX, ev.clientY);
        ini = { x: ev.clientX, y: ev.clientY, a, andou: 0, bt: ev.button };
        if (naTela(a)) {
            modo = 'tela';
            const [x, y] = ponto(a.hit);
            os.pointerMove(x, y);
            os.pointerDown(x, y, ev.button);
            audio.som('rato');
            if (ev.pointerType === 'touch') segura = setTimeout(longo, 560);
        } else modo = a.id === 'paper_ball' && !q.fis.papel.on ? 'papel' : 'camera';
    });
    // toque longo: vira botão direito só no que tem menu; o resto (botões de jogo, setas de rolagem) segue apertado
    function longo() {
        if (modo !== 'tela' || ini.andou > 9 || os.state !== 'desktop') return;
        const c = os.wm.cap, r = c?.win?.byId(c.id);
        if (!(c?.band || c?.ic || (r?.menu || r?.alt) && !r.anyButton)) return;
        const { x, y } = os;
        os.pointerUp(...FORA, 0); os.pointerDown(x, y, 2); os.pointerUp(x, y, 2);
        ini.bt = -1;
    }
    canvas.addEventListener('pointermove', ev => {
        px = ev.clientX; py = ev.clientY;
        const d = dedos.get(ev.pointerId);
        if (!d) { mudouPonteiro = ev.pointerType !== 'touch'; return; }
        const dx = px - d.x, dy = py - d.y;
        d.x = px; d.y = py;
        if (modo === 'pinca') {
            if (dedos.size < 2) return;
            const [a, b] = [...dedos.values()], n = Math.hypot(a.x - b.x, a.y - b.y);
            if (pinca > 0 && n > 0) cam.aproxima(pinca / n);
            pinca = n;
            cam.arrasta(dx / 2, dy / 2, alt);
            return;
        }
        ini.andou = Math.max(ini.andou, Math.hypot(px - ini.x, py - ini.y));
        if (modo === 'tela') {
            const a = acha(px, py);
            if (a.tela) os.pointerMove(...ponto(a.hit));
        } else if (modo === 'papel') {
            if (ini.andou > 6) q.fis.mira(ini.v = q.fis.puxa(px - ini.x, py - ini.y, alt));
        } else if (ini.andou > 6) cam.arrasta(dx, dy, alt);
    });
    const solta = ev => {
        if (!dedos.delete(ev.pointerId)) return;
        clearTimeout(segura);
        if (modo === 'pinca') { if (!dedos.size) modo = null; return; }
        if (modo === 'tela') {
            if (ini.bt >= 0) os.pointerUp(...ev.type === 'pointercancel' ? FORA : [os.x, os.y], ini.bt);
            if (ev.pointerType === 'touch') os.wm.hotWin?.leave?.();
        }
        else if (modo === 'papel') {
            q.fis.mira(null);
            if (ini.v && ini.andou > 18) q.fis.arremessa(ini.v); else clica(ini.a);
        } else if (modo === 'camera' && ini.andou <= 6 && ev.type === 'pointerup' && ini.bt === 0) clica(ini.a);
        modo = null;
        mudouPonteiro = ev.pointerType !== 'touch';
    };
    canvas.addEventListener('pointerup', solta);
    canvas.addEventListener('pointercancel', solta);
    canvas.addEventListener('pointerleave', () => { if (!dedos.size) esconde(); });
    canvas.addEventListener('contextmenu', ev => ev.preventDefault());
    canvas.addEventListener('wheel', ev => {
        ev.preventDefault();
        const n = ev.deltaY * (ev.deltaMode === 1 ? 16 : 1);
        if (!ev.ctrlKey && hover?.tela && cam.vista === 'monitor' && os.state === 'desktop') return os.wheel(n);
        if (cam.zoom > .98) foca(ev.clientX, ev.clientY);
        cam.aproxima(Math.exp(clamp(n, -120, 120) * .0014));
    }, { passive: false });
    function foca(x, y) { const a = acha(x, y); cam.foca(VISTAS[cam.vista].tela && a.hit ? a.hit.point : null); }
    function esconde() { dica.hidden = true; hover = null; }

    function passaPonteiro() {
        mudouPonteiro = false;
        const a = hover = acha(px, py);
        if (naTela(a)) {
            os.pointerMove(...ponto(a.hit));
            canvas.style.cursor = ['desktop', 'login'].includes(os.state) ? 'none' : 'default';
            dica.hidden = true;
            return;
        }
        const t = a.tecla && cam.vista === 'celular';
        canvas.style.cursor = a.id || t ? 'pointer' : 'grab';
        dica.hidden = !a.id || t || SO_CHEGAR.has(a.id) && NOMES[a.id][2] === cam.vista && a.id !== 'keyboard';
        if (dica.hidden) return;
        const [n, f] = NOMES[a.id];
        if (dica.dataset.id !== a.id) { dica.dataset.id = a.id; dica.firstElementChild.textContent = n; dica.lastElementChild.textContent = f; }
        const w = dica.offsetWidth, h = dica.offsetHeight;
        dica.style.transform = `translate(${clamp(px + 16, 8, larg - w - 8)}px, ${clamp(py + 20 + h > alt - 8 ? py - h - 14 : py + 20, 8, alt - h - 8)}px)`;
    }

    // ------------------------------------------------------------ teclado
    let caps = false, escAntes = 0;
    const presas = new Map();
    const BOTAO = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', KeyX: 'a', Space: 'a', KeyZ: 'b', ShiftLeft: 'b', Enter: 'start', Backspace: 'select' };
    const noPc = () => ['monitor', 'teclado', 'pc'].includes(cam.vista) && os.state !== 'off';
    const volta = () => cam.vai(cam.vista === 'monitor' ? 'pc' : cam.vista === 'telatv' ? 'tv' : cam.vista === 'cubo' || cam.vista === 'celular' || cam.vista === 'torre' || cam.vista === 'pc' || cam.vista === 'teclado' || cam.vista === 'direita' ? 'mesa' : 'quarto');
    addEventListener('keydown', ev => {
        if (ev.target.closest?.('button, a, dialog') && (ev.code === 'Enter' || ev.code === 'Space' || ev.code === 'Tab')) return;
        if ($('listaPainel').open) return;
        caps = ev.getModifierState?.('CapsLock') ?? caps;
        audio.acorda();
        if (ev.target === entrada && (ev.key.length === 1 || ['Backspace', 'Enter', 'Unidentified', 'Dead'].includes(ev.key))) return;
        presas.set(ev.code, ev.key);
        if (NA_MESA.has(cam.vista) && cam.vista !== 'celular') q.pressiona(ev.code, true);
        if (noPc()) {
            if (ev.metaKey || ev.ctrlKey && ['KeyR', 'KeyW', 'KeyT', 'KeyL', 'KeyN'].includes(ev.code) || /^F(5|11|12)$/.test(ev.code)) return;
            if (ev.code === 'Tab' && !ev.altKey && ev.shiftKey) return;
            ev.preventDefault();
            if (ev.code === 'Escape') { if (performance.now() - escAntes < 600) return volta(); escAntes = performance.now(); }
            os.key({ key: ev.key, type: 'down', ctrl: ev.ctrlKey, alt: ev.altKey, shift: ev.shiftKey });
            return;
        }
        if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
        if (naTv() && tv.on) {
            if (tv.input === 'av' && BOTAO[ev.code]) { ev.preventDefault(); if (!ev.repeat) tv.pad(BOTAO[ev.code], true); return; }
            const f = { ArrowUp: () => tv.nextChannel(1), ArrowDown: () => tv.nextChannel(-1), ArrowRight: () => tv.changeVolume(1), ArrowLeft: () => tv.changeVolume(-1) }[ev.code];
            if (f) { ev.preventDefault(); return f(); }
        }
        if (cam.vista === 'celular') {
            const k = /^[0-9*#]$/.test(ev.key) ? ev.key : { ArrowUp: 'up', ArrowDown: 'down', Enter: 'menu', Backspace: 'c' }[ev.code];
            if (k) { ev.preventDefault(); const o = Object.values(no).find(o => o.userData?.key === ({ '#': 'hash', '*': 'star' }[k] || k)); return o ? q.teclaCel(o) : phone.press(k); }
        }
        if (ev.repeat) return;
        const f = { Escape: volta, KeyM: mudo, KeyR: () => vai('quarto'), KeyN: () => q.hora(!e.dia), KeyL: () => q.c_switch() }[ev.code];
        if (f) f();
        else if (/^Digit[1-9]$/.test(ev.code)) vai(DOCK[+ev.code[5] - 1][0]);
        atualizaAcoes();
    });
    const soltaTecla = (code, key, ev = {}) => {
        q.pressiona(code, false);
        if (presas.delete(code) || noPc()) os.key({ key, type: 'up', ctrl: ev.ctrlKey, alt: ev.altKey, shift: ev.shiftKey });
        if (BOTAO[code]) tv.pad(BOTAO[code], false);
    };
    addEventListener('keyup', ev => soltaTecla(ev.code, ev.key, ev));
    // ao trocar de aba ou janela o navegador não manda o keyup
    addEventListener('blur', () => { for (const [c, k] of [...presas]) soltaTecla(c, k); });
    // teclado virtual do celular: um campo invisível repassa o que foi digitado
    const digita = k => { os.key({ key: k, type: 'down' }); os.key({ key: k, type: 'up' }); audio.som('tecla'); };
    entrada.addEventListener('beforeinput', ev => {
        ev.preventDefault();
        if (ev.inputType.startsWith('delete')) digita('Backspace');
        else if (ev.inputType === 'insertLineBreak' || ev.inputType === 'insertParagraph') digita('Enter');
        else for (const c of ev.data || '') digita(c);
    });
    entrada.addEventListener('input', () => { entrada.value = ' '; });

    for (const b of $('pad').querySelectorAll('button')) {
        const k = b.dataset.b;
        b.addEventListener('pointerdown', ev => { ev.preventDefault(); audio.acorda(); b.setPointerCapture?.(ev.pointerId); b.classList.add('on'); tv.pad(k, true); });
        for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { b.classList.remove('on'); tv.pad(k, false); });
        b.addEventListener('contextmenu', ev => ev.preventDefault());
    }

    // ------------------------------------------------------------ cabeçalho
    // depois de um clique, Enter e Espaço são do PC e do console, não do botão que ficou com o foco
    addEventListener('click', ev => { const b = ev.target.closest?.('button'); if (b && ev.detail && !b.closest('dialog')) b.blur(); }, true);
    function mudo() { audio.acorda(); audio.setMudo(!audio.mudo); avisa(audio.mudo ? 'Som desligado.' : 'Som ligado.'); atualizaAcoes(); }
    $('soundButton').addEventListener('click', mudo);
    $('resetCamera').addEventListener('click', () => vai('quarto'));
    $('listaButton').addEventListener('click', () => $('listaPainel').showModal());
    $('listaPainel').addEventListener('click', ev => { if (ev.target === $('listaPainel') || ev.target.closest('.fecha')) $('listaPainel').close(); });
    document.addEventListener('visibilitychange', () => { if (audio.ctx) document.hidden ? audio.ctx.suspend() : audio.ctx.resume(); antes = 0; });

    // ------------------------------------------------------------ laço
    let antes = 0, tempo = 0, tAcoes = 0, tVivo = 0, ritmo = [], somLigado = false, tv0 = true, pc0 = true;
    function quadro(agora) {
        requestAnimationFrame(quadro);
        if (document.hidden || window.__labGlReleased) return;
        const real = antes ? (agora - antes) / 1000 : 1 / 60, dt = Math.min(.1, real);
        antes = agora;
        passo(dt);
        // aparelho sem fôlego: baixa a resolução em degraus, e a soma de quadros recupera a nitidez parado
        if (img.modo === 'camera' && !teste) {
            ritmo.push(real);
            if (ritmo.length >= 40) { const m = ritmo.sort((a, b) => a - b)[20]; ritmo = []; if (m > .027 && escala > .72) { escala = Math.max(.72, escala * .84); mede(); } }
        }
    }

    function passo(dt) {
        tempo += dt;
        if (!somLigado && audio.ctx) { somLigado = true; audio.ambiente(!e.dia); if (os.state !== 'off') audio.loop('cooler', 1); }
        const m = audio.musica;
        os.musicState = { playing: m.playing && m.onde === 'pc', track: m.id, pos: audio.posicao(), dur: TRACKS.find(t => t.id === m.id)?.secs || 0 };
        if (m.playing && m.onde !== 'pc' && os.musicState.pos >= TRACKS.find(t => t.id === m.id).secs - .1) q.musica(m.onde);
        if (os.net.online) achou('conecta');
        if (audio.ctx && m.playing) { tv.beat = audio.batida(); tv.track = m.id; } else tv.beat = tv.track = null;

        let viva = false;
        if (os.update(dt) || pc0) { tPc.needsUpdate = true; viva = true; pc0 = false; }
        if (tv.update(dt) || tv0) { tTv.needsUpdate = true; viva = true; tv0 = false; }
        if (phone.update(dt)) { tCel.needsUpdate = true; viva = true; }
        // tubo: abre a varredura ao ligar, colapsa em linha ao desligar
        for (const [u, on] of [[no.screen_pc_u, e.monitor && os.state !== 'off'], [no.screen_tv_u, tv.on || tv.powering]]) {
            const v = u.uLiga.value, n = on ? Math.min(1, v + dt / .9) : Math.max(0, v - dt / .28);
            if (n !== v) { u.uLiga.value = n; viva = true; }
        }
        ledsFixos(tempo);
        if (mudouPonteiro && !dedos.size) passaPonteiro();
        const r = q.update(dt), moveu = cam.update(dt), l = luzes(dt);
        if (no.lava_u) no.lava_u.uOlho.value.copy(cam.cam.position);
        if (clarao > 0) { clarao = pedeFoto ? .32 : Math.max(0, clarao - dt * 2.6); img.fim.uniforms.flash.value = clarao; }
        if ((tAcoes += dt) > .25) { tAcoes = 0; atualizaAcoes(); }

        img.modo = moveu ? 'camera' : r.peca || l.mud === 2 ? 'peca' : '';
        if (l.mud === 1) img.n = Math.min(img.n, 14);
        const parado = img.pronta && !moveu && !r.peca && !l.mud;
        tVivo += dt;
        if (parado && !((viva || r.vivo) && tVivo > .03)) { if (l.mexeu || clarao > 0) img.compoe(); return; }
        tVivo = 0;
        img.render(scene, cam.cam, cam.lente, img.modo);
        if (pedeFoto && img.n >= 3) revela();
    }

    // ------------------------------------------------------------ abre a porta
    mede();
    montaAcoes();
    luz.peso.dia = 1;
    luzes(0, true);
    cam.update(0);
    $('loadingText').textContent = 'Acendendo o sol…';
    await renderer.compileAsync(scene, cam.cam);
    passo(.016);
    $('loadingFill').style.transform = 'scaleX(1)';
    if (!calmo && !teste) { cam.cam.position.set(.30, 1.52, 1.76); cam.alvoAtual.set(-.1, 1.0, -1.2); cam.fov = 1.15; vaiCam('quarto'); cam.dur = 2.6; }
    hud.hidden = false;
    mede();
    $('loadingOverlay').classList.add('fora');
    setTimeout(() => { $('loadingOverlay').hidden = true; }, 700);
    setTimeout(() => avisa(toque ? 'Sábado, 14h07. Toque nas coisas do quarto.' : 'Sábado, 14h07. O PC está desligado e tudo aqui funciona.', 5200), 900);
    if (!teste) {
        setTimeout(() => phone.receive('Bia', 'Entra no Papo! To online desde as 14h, eh pulso unico :)'), 48000);
        setTimeout(() => q.chama(), 100000);
        requestAnimationFrame(quadro);
    } else window.BB = { THREE, C, luz, cam, img, scene, renderer, q, os, tv, phone, audio, passo, vai, acha, clica, mede, no };
    document.documentElement.dataset.pronto = '1';
}
