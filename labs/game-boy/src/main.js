// Junta tudo: o sistema que roda os cartuchos, a cena em 3D, os comandos e o guia ao lado.
import { criaCena } from './cena.js?v=2';
import { Sistema, PASSO, guarda, le } from './sistema.js?v=1';
import { toca } from './som.js?v=1';
import { FONTES, rotulo } from './rotulos.js?v=1';
import { zeros } from './visor.js?v=1';
import { COMANDOS, CARTUCHO, VISOR, W, H, D } from './modelo.js?v=2';
import { PILHA, CABO } from './enfeites.js?v=1';
import tetris, { ajustes, ajusta, PADRAO } from './jogos/tetris.js?v=2';
import snake from './jogos/snake.js?v=1';
import tijolada from './jogos/tijolada.js?v=1';
import invasores from './jogos/invasores.js?v=1';
import comecome from './jogos/comecome.js?v=1';
import zeca from './jogos/zeca.js?v=1';
import turbo from './jogos/turbo.js?v=1';

const JOGOS = [tetris, snake, zeca, turbo, comecome, tijolada, invasores], POR_ID = Object.fromEntries(JOGOS.map(j => [j.id, j]));
const $ = s => document.querySelector(s);
const raiz = document.documentElement, palco = $('#palco');
const grosso = matchMedia('(pointer: coarse)'), calmo = matchMedia('(prefers-reduced-motion: reduce)');

// ---------------------------------------------------------------- som e preferências
if (le('game-boy:muted', null) === null && le('tetris90s:muted', null) !== null) guarda('game-boy:muted', le('tetris90s:muted', '0'));
const prefs = { volume: +le('game-boy:volume', 60), contraste: +le('game-boy:contraste', 60), musica: le('game-boy:musica', '1') !== '0' };
const Som = window.LabAudio;
Som.configure({ storageKey: 'game-boy:muted', volume: prefs.volume / 100 * .8 });
Som.mountToggle('#som');

const aviso = $('#aviso');
const vibra = m => { if (grosso.matches) navigator.vibrate?.(m); };
const sistema = new Sistema({ anuncia: t => { aviso.textContent = t; }, vibra, mudou: () => pintaManual() });
sistema.trilha.volume = prefs.musica ? 1 : 0;

// A arte das etiquetas usa as fontes do site. Se uma delas atrasar, o aparelho abre mesmo assim.
await Promise.race([Promise.all(FONTES.map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});

const cena = criaCena($('#mesa'), JOGOS.map(j => j.id), {
    fino: !grosso.matches && Math.min(screen.width, screen.height) > 700, calmo: calmo.matches, som: toca,
    virou(costas, indo) {
        if (indo) { comandos.clear(); sistema.pausa(); }
        if (costas || !indo) $('#convite').hidden = costas || !!cena.dentro || cena.ocupado;
        raiz.classList.toggle('de-costas', costas);
        pintaAcoes();
        if (!indo) enquadra(420);
        else if (costas && modoVista() !== 'largo') cena.vai(vistas.inteiro, 420);
    }
});

// ---------------------------------------------------------------- disposição
let vistas = {}, forma = '', telaCheia = false, prateleira = false, larg = 0, alto = 0;
const modoVista = () => forma;
const EXTRAS = [...document.querySelectorAll('#btnVirar, header .header-actions > .lab-icon-btn:not(.acao), header .theme-switch-wrapper')];
const segura = lado => parseFloat(getComputedStyle(raiz).getPropertyValue(`--s-${lado}`)) || 0;
const TAN = Math.tan(21 * Math.PI / 360), FUNDO = D + .1 - CARTUCHO.d; // da frente do aparelho ao topo do cartucho na mesa
const naFrente = kd => kd / (1 - kd * FUNDO * 2 * TAN / alto), naMesa = k => k / (1 + k * FUNDO * 2 * TAN / alto);

/** Reparte n cartuchos em w × h pixels: devolve colunas, linhas e o maior tamanho que cabe. */
function reparte(n, w, h, folga) {
    let melhor = { k: 0 };
    for (let c = 1; c <= n; c++) {
        const l = Math.ceil(n / c), k = Math.min((w - folga * (c - 1)) / c / CARTUCHO.w, (h - folga * (l - 1)) / l / CARTUCHO.h);
        if (k > melhor.k) melhor = { k, c, l };
    }
    return melhor;
}

let altura = 0, alturaDe = '';
/** Altura do guia mais comprido entre os sete cartuchos: o que fica abaixo dela nunca é coberto. */
function alturaDoGuia() {
    const chave = `${raiz.style.getPropertyValue('--painel')} ${alto <= 760} ${larg <= 1240}`;
    if (chave === alturaDe) return altura;
    const ajustes = $('#manual details'), aberto = ajustes.open, antes = aEncaixar;
    alturaDe = chave; altura = 0; ajustes.open = false; $('#manual').style.maxHeight = 'none';
    for (aEncaixar of JOGOS) { pintaManual(); altura = Math.max(altura, $('#manual').offsetHeight); }
    aEncaixar = antes; ajustes.open = aberto; $('#manual').style.maxHeight = '';
    pintaManual();
    return altura;
}

/**
 * Duas pilhas dentro de um retângulo da mesa, em mm: uma sobre a outra, lado a lado ou, sem espaço, uma só.
 * Devolve null se nem uma couber inteira. A folga já conta a inclinação de cada uma.
 */
function pilhas(x, y, w, h) {
    const { w: c, h: d } = PILHA;
    if (w >= c + 5 && h >= d * 2 + 6.5) return { pilhaA: [x - 1.4, y + d / 2 + 1.9, -Math.PI / 2 + .035, 1, .06], pilhaB: [x + 1.6, y - d / 2 - 1.9, -Math.PI / 2 - .03, 1, -.14] };
    if (h < d + 3 || w < c + 3) return null;
    if (w >= c * 2 + 6) return { pilhaA: [x - c / 2 - 1.7, y + .3, -Math.PI / 2 + .03, 1, .08], pilhaB: [x + c / 2 + 1.7, y - .3, -Math.PI / 2 - .025, 1, -.1] };
    return { pilhaA: [x, y, -Math.PI / 2 + .03, 1, .04] };
}
/** As duas em pé, ocupando a vaga de um cartucho. */
const pilhasNaVaga = ([x, y], s) => ({ pilhaA: [x - 9.6 * s, y + 1.4 * s, .05, s, .1], pilhaB: [x + 9.6 * s, y - 1.2 * s, -.045, s, -.12] });

function dispoe() {
    larg = palco.clientWidth; alto = palco.clientHeight;
    const st = segura('t'), sb = segura('b'), sl = segura('l'), sr = segura('r');
    forma = larg >= 880 && alto >= 520 && larg / alto > 1.12 ? 'largo' : larg > alto ? 'deitado' : 'retrato';
    raiz.dataset.forma = forma;
    // Sem espaço no cabeçalho, virar, tema e tela cheia passam para o pé do guia.
    if (forma === 'largo') { $('#btnTela').before(EXTRAS[0]); $('.header-actions').append(...EXTRAS.slice(1)); } else $('#extras').append(...EXTRAS);
    const [vx, vy] = [VISOR.x + VISOR.w / 2 - W / 2, H / 2 - VISOR.y - VISOR.h / 2];
    const casas = {}, folga = 14, vagas = JOGOS.length + 1; // uma vaga a mais: ali descansam as pilhas ou o cabo
    if (forma === 'largo') {
        const k = Math.min((alto - 22) / 151, 7.6), lado = (larg - W * k) / 2, painel = Math.round(Math.min(372, Math.max(250, lado - 62)));
        const cx = larg / 2, cy = alto / 2 + 3;
        raiz.style.setProperty('--painel', `${painel}px`);
        vistas = { inteiro: { k, ax: 0, ay: 0, cx, cy } };
        // Na tela maior, o visor sai de baixo dos botões: vai para a esquerda ou, sem largura, desce.
        const kt = (alto - 26) / 49, xt = Math.min(cx, larg - $('.header-actions').offsetWidth - 36 - kt * 24.5);
        const kb = Math.min((alto - 86) / 47, (larg - 40) / 54);
        vistas.tela = xt - kt * 24.5 > 118 ? { k: kt, ax: vx, ay: vy, cx: xt, cy: alto / 2 } : { k: kb, ax: vx, ay: vy, cx, cy: 66 + (alto - 74) / 2 };
        const x0 = cx + W / 2 * k + 40, x1 = larg - 30 - sr, y0 = 82, y1 = alto - 30, kd = naMesa(k);
        const g = reparte(vagas, x1 - x0, y1 - y0, folga + 4), kc = Math.min(g.k, kd * .98), pw = CARTUCHO.w * kc + folga + 4, ph = CARTUCHO.h * kc + folga + 4;
        const ix = (x0 + x1) / 2 - pw * (g.c - 1) / 2, iy = (y0 + y1) / 2 - ph * (g.l - 1) / 2;
        const naMesaPx = (x, y) => [(x - cx) / kd, -(y - cy) / kd];
        const vaga = i => naMesaPx(ix + i % g.c * pw, iy + Math.floor(i / g.c) * ph);
        JOGOS.forEach((j, i) => { const [x, y] = vaga(i); casas[j.id] = { x, y, s: kc / kd }; });
        vistas.prateleira = vistas.inteiro;
        vistas.troca = { ...vistas.inteiro, k: k * .74, cy: alto * .61 };
        // As pilhas ficam no que sobra abaixo do guia. Sem lugar ali, ocupam a vaga depois do último cartucho.
        const topoGuia = st + (alto <= 760 ? 68 : 76), pe = topoGuia + alturaDoGuia() + 14, xg = sl + 18, larguraPe = Math.min(painel + 40, lado - xg - 12);
        const soltas = pilhas(...naMesaPx(xg + larguraPe / 2, (pe + alto - 10) / 2), larguraPe / kd, (alto - 10 - pe) / kd);
        const ultima = g.c * g.l - 1, enfeites = { ...soltas || pilhasNaVaga(vaga(JOGOS.length), kc / kd) };
        if (soltas || ultima > JOGOS.length) enfeites.cabo = [...vaga(soltas ? Math.max(JOGOS.length, ultima) : ultima), .04, Math.min((pw - 8) / kd / CABO.w, (ph - 4) / kd / CABO.h)];
        cena.enfeita(enfeites);
    } else {
        const topo = st + (forma === 'retrato' ? 54 : 0), util = alto - topo - sb;
        let soltas = null;
        if (forma === 'deitado') {
            const lado = Math.min(178, Math.max(136, larg * .215)), livre = larg - lado * 2 - sl - sr, cx = sl + lado + livre / 2, cy = alto / 2;
            raiz.style.setProperty('--lado', `${lado}px`);
            vistas = {
                inteiro: { k: (alto - 14) / 150, ax: 0, ay: 0, cx, cy },
                jogo: { k: Math.min((alto - 8) / 62.4, livre / 80), ax: 0, ay: H / 2 - 42.6, cx, cy },
                tela: { k: Math.min((alto - 8) / 46.4, livre / 49.6), ax: vx, ay: vy, cx, cy }
            };
        } else {
            // No tablet o aparelho aparece inteiro e deixa uma faixa em cima; no celular curto, o pé dele sai da tela.
            const tablet = larg >= 600, k = tablet ? Math.min((larg - 10) / W, (util - 8) / (H + 21)) : Math.min((larg - 10) / W, (util - 4) / 131.5), inteiro = H * k <= util - 6;
            const faixa = util - H * k - 8, kd = naMesa(k), base = { k, ax: 0, ay: 0, cx: larg / 2, cy: topo + (inteiro ? util / 2 : H / 2 * k + 2) };
            if (inteiro && (soltas = pilhas(0, 0, (larg - 8) / kd, faixa / kd))) {
                base.cy = topo + util - H / 2 * k - 6;
                const meio = (base.cy - topo - faixa / 2) / kd;
                for (const p of Object.values(soltas)) p[1] += meio;
            }
            const kc = Math.min(k, (util - 8) / 149);
            const pads = util < 560 ? 214 : Math.min(330, util * .42), kt = Math.min((larg - 8) / 50.6, (util - pads - 8) / 47.4), yt = topo + 4 + 23.4 * kt;
            raiz.style.setProperty('--pads-topo', `${Math.round(yt + 24.6 * kt + 4)}px`);
            vistas = { inteiro: inteiro ? base : { ...base, k: kc, cy: topo + util / 2 }, jogo: base, tela: { k: kt, ax: vx, ay: vy, cx: larg / 2, cy: yt } };
        }
        vistas.troca = { ...vistas.inteiro, k: vistas.inteiro.k * .74, cy: forma === 'retrato' ? topo + util * .6 : alto * .62 };
        // Os cartuchos ficam na mesma mesa, à direita: escolher é levar o olhar até eles.
        const w = larg - 28 - sl - sr, y0 = (forma === 'retrato' ? topo : 58) + 6, h = alto - y0 - sb - 14, g = reparte(vagas, w, h, folga), kd = Math.min(g.k, 4.6);
        const pw = CARTUCHO.w + folga / kd, ph = CARTUCHO.h + folga / kd, X = larg / 2 / naMesa(vistas.troca.k) + larg / 2 / kd + 12;
        const vaga = i => { const c = i % g.c, l = Math.floor(i / g.c), sobra = l === g.l - 1 ? (g.l * g.c - vagas) / 2 : 0; return [X + (c + sobra - (g.c - 1) / 2) * pw, -(l - (g.l - 1) / 2) * ph]; };
        JOGOS.forEach((j, i) => { const [x, y] = vaga(i); casas[j.id] = { x, y, s: 1 }; });
        vistas.prateleira = { k: naFrente(kd), ax: X, ay: 0, cx: sl + (larg - sl - sr) / 2, cy: y0 + h / 2 };
        cena.enfeita(soltas ? { ...soltas, cabo: [...vaga(JOGOS.length), .04, Math.min(pw / CABO.w, (ph - 1) / CABO.h)] } : pilhasNaVaga(vaga(JOGOS.length), 1));
    }
    cena.mede(larg, alto, Math.min(devicePixelRatio || 1, 2));
    cena.arruma(casas);
    enquadra(0);
}

const vistaAtual = () => prateleira ? 'prateleira' : cena.deCostas ? 'inteiro' : telaCheia ? 'tela' : vistas.jogo ? 'jogo' : 'inteiro';
function enquadra(dura) {
    const v = vistaAtual();
    raiz.dataset.vista = v;
    cena.vai(vistas[v], dura);
    // Quem lê a tela e quem usa Tab encontra os botões no lugar em que a peça está desenhada.
    const q = vistas[v];
    for (const b of document.querySelectorAll('#cartuchos button')) {
        const r = cena.caixa(b.dataset.id, vistas.prateleira);
        Object.assign(b.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
    }
    const f = (x, y) => [q.cx + (x - W / 2 - q.ax) * q.k, q.cy - (H / 2 - y - q.ay) * q.k];
    for (const [id, x, y, w, h] of ALVOS) {
        const b = $(`#comandos [data-b="${id}"]`), [cx, cy] = f(x, y);
        Object.assign(b.style, { left: `${cx - w * q.k / 2}px`, top: `${cy - h * q.k / 2}px`, width: `${w * q.k}px`, height: `${h * q.k}px` });
    }
    const [tx, ty] = f(VISOR.x + VISOR.w / 2, VISOR.y + VISOR.h / 2);
    Object.assign($('#convite').style, { left: `${tx}px`, top: `${ty}px`, maxWidth: `${Math.max(150, VISOR.w * q.k - 8)}px` });
    // Uma letra do visor tem 8 pontos, e cada ponto mede k · 47 / 160 pixels da página.
    raiz.style.setProperty('--letra-visor', `${(q.k * 47 / 20).toFixed(2)}px`);
    $('#cartuchos').toggleAttribute('inert', forma !== 'largo' ? !prateleira : telaCheia);
    $('#comandos').toggleAttribute('inert', prateleira || cena.deCostas || telaCheia || forma === 'deitado');
    pintaAcoes();
}

// ---------------------------------------------------------------- comandos
const presos = new Set();
const { x: CX, y: CY } = COMANDOS.cruz;
const ALVOS = [['up', CX, CY - 9.5, 12, 13], ['down', CX, CY + 9.5, 12, 13], ['left', CX - 9.5, CY, 13, 12], ['right', CX + 9.5, CY, 13, 12],
    ['a', COMANDOS.a.x, COMANDOS.a.y, 13, 13], ['b', COMANDOS.b.x, COMANDOS.b.y, 13, 13], ['select', COMANDOS.select.x, COMANDOS.select.y, 13, 12], ['start', COMANDOS.start.x, COMANDOS.start.y, 13, 12], ['chave', 19, 2.5, 19, 9]];

const comandos = window.LabControls.sources((b, down) => {
    if (down) {
        presos.add(b);
        if (sistema.estado === 'desligado') { if (!cena.ocupado) semCartucho(); }
        else if (!cena.ocupado && !cena.deCostas) { if (sistema.estado !== 'jogo') toca('botao'); sistema.aperta(b); }
    } else { presos.delete(b); sistema.solta(b); }
    cena.botoes(presos);
    for (const e of document.querySelectorAll(`#pads [data-b="${b}"]`)) e.classList.toggle('preso', down);
});

const ultimo = () => { const id = le('game-boy:ultimo', 'tetris'); return POR_ID[id] ? id : 'tetris'; };
function semCartucho() {
    if (cena.dentro) return void ligaDesliga();
    if (forma === 'largo') return void insere(ultimo());
    if (!prateleira) mostraCartuchos(true);
}

async function insere(id) {
    if (!POR_ID[id]) id = 'tetris';
    if (cena.ocupado) return;
    fechaManual();
    if (cena.dentro === id) { mostraCartuchos(false); if (cena.deCostas) await cena.vira(false); if (sistema.estado === 'desligado') ligaDesliga(); return; }
    sistema.desliga();
    comandos.clear();
    prateleira = false; telaCheia = false;
    raiz.classList.add('trocando');
    raiz.dataset.vista = 'inteiro';
    $('#convite').hidden = true;
    aviso.textContent = `Encaixando ${POR_ID[id].nome}.`;
    cena.realca(null);
    aEncaixar = POR_ID[id];
    pintaManual();
    cena.vai(vistas.troca, 640);
    const certo = await cena.troca(id, () => cena.vai(vistas[vistaAtual()], 640));
    aEncaixar = null;
    raiz.classList.remove('trocando', 'de-costas');
    if (!certo) return;
    guarda('game-boy:ultimo', id);
    history.replaceState(null, '', `?cartucho=${id}`);
    sistema.liga(POR_ID[id]);
    document.title = `${POR_ID[id].nome} no Game Boy | Diogo Paulino`;
    enquadra(420);
    pintaManual();
}

function ligaDesliga() {
    if (cena.ocupado || !cena.dentro) return;
    toca('chave');
    if (sistema.estado === 'desligado') { cena.energia(1); sistema.liga(POR_ID[cena.dentro]); }
    else { sistema.desliga(); cena.energia(0); }
    pintaManual();
}

const TECLAS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
    KeyX: 'a', KeyK: 'a', Space: 'a', KeyZ: 'b', KeyJ: 'b', Enter: 'start', KeyP: 'start', ShiftLeft: 'select', ShiftRight: 'select', KeyC: 'select'
};
const apertadas = new Map();
addEventListener('keydown', e => {
    if (e.metaKey || e.altKey || (e.ctrlKey && !e.code.startsWith('Control'))) return;
    const alvo = e.target, texto = alvo.closest?.('input, select, textarea'), botao = alvo.closest?.('button, a, summary');
    if (e.code === 'Escape') {
        if (raiz.classList.contains('manual-aberto')) fechaManual(true);
        else if (prateleira) mostraCartuchos(false);
        else if (telaCheia) mudaTela(false);
        else if (sistema.estado === 'jogo' || sistema.estado === 'pausa') { sistema.aperta('start'); sistema.solta('start'); }
        return;
    }
    if (texto || (botao && (e.code === 'Space' || e.code === 'Enter'))) return;
    if (cena.ocupado) cena.apressa();
    const acao = { KeyV: () => vira(), KeyT: () => mudaTela(!telaCheia), KeyR: () => recomeca(), KeyM: () => Som.setMuted(!Som.isMuted()) }[e.code];
    if (acao && !e.ctrlKey) { if (!e.repeat) acao(); return; }
    const b = (sistema.estado === 'jogo' && sistema.jogo?.teclas?.[e.code]) || TECLAS[e.code];
    if (!b) return;
    e.preventDefault();
    if (e.repeat || apertadas.has(e.code)) return;
    apertadas.set(e.code, b);
    comandos.set(b, `t${e.code}`, true);
});
addEventListener('keyup', e => { const b = apertadas.get(e.code); if (b) { apertadas.delete(e.code); comandos.set(b, `t${e.code}`, false); } });
function soltaTudo() { apertadas.clear(); dedos.clear(); comandos.clear(); }
addEventListener('blur', () => { soltaTudo(); sistema.pausa(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { soltaTudo(); sistema.pausa(); } });

window.LabControls.pad({ a: 0, b: 2, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 }, (b, down) => comandos.set(b, 'controle', down));

/** Qual lado do direcional está sob o dedo, a partir do deslocamento do centro. O miolo mantém o último lado. */
const lado = (dx, dy, morto) => Math.hypot(dx, dy) < morto ? null : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';

function botaoEm(p) {
    if (Math.hypot(p.x - CX, p.y - CY) < COMANDOS.cruz.r) return 'cruz';
    const da = Math.hypot(p.x - COMANDOS.a.x, p.y - COMANDOS.a.y), db = Math.hypot(p.x - COMANDOS.b.x, p.y - COMANDOS.b.y);
    if (Math.min(da, db) < 11.5) return da < db ? 'a' : 'b';
    const ds = Math.hypot((p.x - COMANDOS.select.x) * .8, p.y - COMANDOS.select.y), dt = Math.hypot((p.x - COMANDOS.start.x) * .8, p.y - COMANDOS.start.y);
    if (Math.min(ds, dt) < 8) return ds < dt ? 'select' : 'start';
    if (p.y < 9 && p.y > -4 && p.x > 4 && p.x < 32) return 'chave';
    return null;
}
const noVisor = p => p.x > VISOR.x - 3 && p.x < VISOR.x + VISOR.w + 3 && p.y > VISOR.y - 3 && p.y < VISOR.y + VISOR.h + 3;

const dedos = new Map();
const ponto = e => { const r = palco.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
palco.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const [px, py] = ponto(e);
    document.activeElement?.blur?.();
    if (cena.ocupado) return cena.apressa();
    if (prateleira) return mostraCartuchos(false);
    const p = cena.toque(px, py), b = p && botaoEm(p);
    const d = { px, py, x: px, y: py, t: e.timeStamp, id: `d${e.pointerId}` };
    try { palco.setPointerCapture(e.pointerId); } catch { /* o toque já terminou */ }
    dedos.set(e.pointerId, d);
    if (b === 'chave') { d.tipo = 'nada'; if (cena.dentro) ligaDesliga(); else semCartucho(); }
    else if (b === 'cruz') { d.tipo = 'cruz'; d.b = lado(p.x - CX, p.y - CY, 1.6); if (d.b) comandos.set(d.b, d.id, true); vibra(8); }
    else if (b) { d.tipo = 'botao'; d.b = b; comandos.set(b, d.id, true); vibra(8); }
    else if (p && noVisor(p) && sistema.estado !== 'desligado') { d.tipo = 'visor'; d.colunas = 0; d.uy = py; d.ut = e.timeStamp; }
    else if ([...dedos.values()].every(o => o === d || o.tipo === 'nada')) d.tipo = 'giro';
    else d.tipo = 'nada';
});
palco.addEventListener('pointermove', e => {
    const [px, py] = ponto(e), d = dedos.get(e.pointerId);
    if (!d) {
        if (e.pointerType === 'mouse') {
            const p = cena.toque(px, py);
            palco.style.cursor = p && botaoEm(p) ? 'pointer' : cena.sobre(px, py) ? 'grab' : '';
        }
        return;
    }
    const dt = Math.max(1, e.timeStamp - d.t), dx = px - d.px, dy = py - d.py;
    if (d.tipo === 'cruz') {
        const p = cena.toque(px, py), b = p && lado(p.x - CX, p.y - CY, 1.6);
        if (b && b !== d.b) { if (d.b) comandos.set(d.b, d.id, false); d.b = b; comandos.set(b, d.id, true); vibra(6); }
    } else if (d.tipo === 'giro') {
        if (!d.puxou && Math.hypot(dx, dy) > 9) { d.puxou = cena.pega(); if (d.puxou) { sistema.pausa(); palco.style.cursor = 'grabbing'; } }
        if (d.puxou) { d.v = (d.v || 0) * .6 + (px - d.x) / dt * .4; cena.arrasta(dx, dy, d.v * 4); }
    } else if (d.tipo === 'visor') gesto(d, px, py, dx, dy, dt);
    d.x = px; d.y = py; d.t = e.timeStamp;
});
function levanta(e) {
    const d = dedos.get(e.pointerId);
    if (!d) return;
    dedos.delete(e.pointerId);
    if (d.b) comandos.set(d.b, d.id, false);
    if (d.tipo === 'giro') {
        palco.style.cursor = '';
        if (d.puxou) cena.larga();
        else if (cena.deCostas) vira(false);
    } else if (d.tipo === 'visor' && !d.agiu && e.type === 'pointerup') {
        const j = sistema.jogo;
        if (sistema.estado === 'jogo') { if (j.gestos === 'desliza') return; if (sistema.partida.gesto) sistema.partida.gesto('toque'); else pulsa('a'); }
        else pulsa('start');
    }
}
for (const t of ['pointerup', 'pointercancel']) palco.addEventListener(t, levanta);
palco.addEventListener('contextmenu', e => e.preventDefault());

const pulsa = b => { comandos.set(b, 'pulso', true); setTimeout(() => comandos.set(b, 'pulso', false), 70); };

/** Gestos sobre o visor. Um ponto do jogo vale k · 47 / 160 pixels da página. */
function gesto(d, px, py, dx, dy, dt) {
    const j = sistema.jogo, partida = sistema.partida, um = cena.quadro.k * 47 / 160;
    if (sistema.estado !== 'jogo') {
        if (!d.agiu && sistema.estado === 'capa' && Math.abs(dx) > 34) { d.agiu = true; pulsa(dx > 0 ? 'right' : 'left'); }
        return;
    }
    if (Math.hypot(dx, dy) > 12) d.agiu = true;
    if (j.gestos === 'arrasta') partida.arrasta((px - d.x) / um);
    else if (j.gestos === 'desliza') {
        // Cada trecho de 18 pixels vira uma curva: dá para emendar direções sem levantar o dedo.
        const ax = px - (d.ox ?? d.px), ay = py - (d.oy ?? d.py);
        if (Math.hypot(ax, ay) > 18) { const b = lado(ax, ay, 1); if (partida.gesto) partida.gesto('desliza', b); else sistema.partida.aperta?.(b); d.ox = px; d.oy = py; }
    } else if (j.gestos === 'peca' && !d.fim) {
        const passo = Math.max(17, um * 8), colunas = Math.trunc(dx / passo), v = (py - d.uy) / dt;
        d.uy = py;
        if (colunas !== d.colunas) { partida.gesto('lado', colunas - d.colunas); d.colunas = colunas; }
        if (Math.abs(dy) < Math.abs(dx) * 1.2) return;
        if (dy > 28 && v > .9) { partida.gesto('baixo'); d.fim = true; }
        else if (dy < -34) { partida.gesto('cima'); d.fim = true; }
        else { const n = Math.trunc(dy / passo); if (n > (d.linhas || 0)) { partida.gesto('desce', n - (d.linhas || 0)); d.linhas = n; } }
    }
}

// Botões invisíveis sobre as peças: o ponteiro passa direto para o palco; aqui chegam teclado e leitor de tela.
for (const b of document.querySelectorAll('#comandos button')) b.addEventListener('click', () => b.dataset.b === 'chave' ? (cena.dentro ? ligaDesliga() : semCartucho()) : pulsa(b.dataset.b));

// Comandos grandes ao lado do visor ampliado.
const cruzPad = $('#pads .pad-cruz');
{
    const dedosCruz = new Map();
    const acha = e => { const r = cruzPad.getBoundingClientRect(); return lado(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, r.width * .07); };
    const troca = (id, b) => { const a = dedosCruz.get(id); if (a === b) return; if (a) comandos.set(a, `p${id}`, false); if (b) { comandos.set(b, `p${id}`, true); vibra(8); } dedosCruz.set(id, b); };
    cruzPad.addEventListener('pointerdown', e => { e.preventDefault(); try { cruzPad.setPointerCapture(e.pointerId); } catch { /* toque curto */ } dedosCruz.set(e.pointerId, null); troca(e.pointerId, acha(e)); });
    cruzPad.addEventListener('pointermove', e => { if (dedosCruz.has(e.pointerId)) { const b = acha(e); if (b) troca(e.pointerId, b); } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) cruzPad.addEventListener(t, e => { if (dedosCruz.has(e.pointerId)) { troca(e.pointerId, null); dedosCruz.delete(e.pointerId); } });
    cruzPad.addEventListener('contextmenu', e => e.preventDefault());
}
for (const b of document.querySelectorAll('#pads button[data-b]')) {
    window.LabControls.hold(b, down => { comandos.set(b.dataset.b, 'pad', down); if (down) vibra(8); });
    b.addEventListener('click', e => { if (!e.detail) pulsa(b.dataset.b); });
}

// ---------------------------------------------------------------- ações do cabeçalho
const btn = { cartuchos: $('#btnCartuchos'), virar: $('#btnVirar'), tela: $('#btnTela'), manual: $('#btnManual') };
function vira(costas) {
    if (cena.ocupado) return cena.apressa();
    if (prateleira) mostraCartuchos(false);
    fechaManual();
    cena.vira(costas);
}
function mudaTela(sim) {
    if (cena.ocupado) return;
    if (sim && cena.deCostas) { telaCheia = true; prateleira = false; return void cena.vira(false); }
    telaCheia = sim;
    prateleira = false;
    fechaManual();
    enquadra(460);
}
function mostraCartuchos(sim) {
    if (cena.ocupado || forma === 'largo') return;
    prateleira = sim;
    fechaManual();
    if (sim) { sistema.pausa(); comandos.clear(); }
    $('#convite').hidden = sim || !!cena.dentro;
    enquadra(560);
    if (sim) aviso.textContent = 'Escolha um cartucho.';
}
function abreManual() {
    sistema.pausa();
    raiz.classList.add('manual-aberto');
    btn.manual.setAttribute('aria-expanded', 'true');
    $('#manual').removeAttribute('inert');
    if (forma !== 'largo') $('header').inert = true;
    $('#fechaManual').focus({ preventScroll: true });
}
function fechaManual(foco) {
    if (!raiz.classList.contains('manual-aberto')) return;
    raiz.classList.remove('manual-aberto');
    btn.manual.setAttribute('aria-expanded', 'false');
    $('header').inert = false;
    ajeitaManual();
    if (foco) btn.manual.focus({ preventScroll: true });
}
const ajeitaManual = () => $('#manual').toggleAttribute('inert', forma !== 'largo' && !raiz.classList.contains('manual-aberto'));
function recomeca() {
    if (cena.ocupado || cena.deCostas || !sistema.jogo || sistema.estado === 'logo') return;
    sistema.trilha.para();
    sistema.comeca();
}
function pintaAcoes() {
    const costas = cena?.deCostas;
    const nome = (b, t, p) => { b.setAttribute('aria-label', t); b.title = t; b.querySelector('span').textContent = p; };
    nome(btn.virar, costas ? 'Mostrar a frente (V)' : 'Virar o aparelho (V)', costas ? 'Frente' : 'Virar');
    nome(btn.tela, telaCheia ? 'Ver o aparelho inteiro (T)' : 'Tela maior (T)', telaCheia ? 'Aparelho' : 'Tela maior');
    nome(btn.cartuchos, prateleira ? 'Voltar ao aparelho' : 'Escolher cartucho', prateleira ? 'Voltar' : 'Cartuchos');
    btn.tela.setAttribute('aria-pressed', String(telaCheia));
    btn.cartuchos.setAttribute('aria-pressed', String(prateleira));
    ajeitaManual();
}
const semFoco = f => e => { if (e.detail) e.currentTarget.blur(); f(e); };
btn.virar.addEventListener('click', semFoco(() => vira()));
btn.tela.addEventListener('click', semFoco(() => mudaTela(!telaCheia)));
btn.cartuchos.addEventListener('click', semFoco(() => mostraCartuchos(!prateleira)));
btn.manual.addEventListener('click', () => raiz.classList.contains('manual-aberto') ? fechaManual(true) : abreManual());
$('#fechaManual').addEventListener('click', () => fechaManual(true));
$('#veu').addEventListener('click', () => fechaManual(true));
$('#convite').addEventListener('click', semFoco(() => semCartucho()));

for (const j of JOGOS) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.id = j.id;
    b.innerHTML = `<span class="sr-only">Encaixar ${j.nome}</span>`;
    b.title = j.nome;
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') cena.realca(j.id); });
    b.addEventListener('pointerleave', () => cena.realca(null));
    b.addEventListener('focus', () => { if (b.matches(':focus-visible')) cena.realca(j.id); });
    b.addEventListener('blur', () => cena.realca(null));
    b.addEventListener('click', semFoco(() => cena.ocupado ? cena.apressa() : insere(j.id)));
    $('#cartuchos').append(b);
}

// ---------------------------------------------------------------- manual
// Cada comando mostra a peça do aparelho e, com teclado, a tecla que faz o mesmo.
const SETAS = { '▲': 'M50 9l11 15H39z', '▶': 'M91 50L76 61V39z', '▼': 'M50 91L39 76h22z', '◀': 'M9 50l15-11v22z' };
const TECLA = { '◀ ▶': '← →', '▲': '↑', '▼': '↓', Direcional: '← ↑ ↓ →', A: 'X', B: 'Z', 'A B': 'X Z', Start: 'Enter', Select: 'Shift' };
const glifo = t => t === 'Start' || t === 'Select' ? `<b class="barrinha">${t}</b>` : /[AB]/.test(t) ? t.split(' ').map(l => `<b class="redonda">${l}</b>`).join('')
    : `<svg class="cruzeta" viewBox="0 0 100 100" role="img" aria-label="Direcional ${t === 'Direcional' ? '' : t}"><path d="M35 4h30q3 0 3 3v25h25q3 0 3 3v30q0 3-3 3H68v25q0 3-3 3H35q-3 0-3-3V68H7q-3 0-3-3V35q0-3 3-3h25V7q0-3 3-3z" fill="#121215" stroke="#77737f" stroke-width="3"/>${Object.entries(SETAS).map(([s, d]) => `<path d="${d}" fill="${t === 'Direcional' || t.includes(s) ? '#fff' : '#4a4751'}"/>`).join('')}</svg>`;
const listaComandos = l => l.map(([peca, faz, teclas = TECLA[peca]]) => `<div><dt>${glifo(peca)}</dt><dd>${faz}</dd><dd class="teclas so-teclado">${teclas.split(' ').map(t => `<kbd>${t}</kbd>`).join('')}</dd></div>`).join('');
$('#aparelhoComandos').innerHTML = listaComandos([['Direcional', 'Direcional <small>ou W A S D</small>'], ['A', 'Botão A', 'X Espaço'], ['B', 'Botão B'], ['Start', 'Começar e pausar'], ['Select', 'Escolher']]);
/** A capa do guia é a própria etiqueta do cartucho, desenhada sem a faixa de cima. */
function pintaCapa(id) {
    const t = $('#jogoCapa'), k = 100 * Math.min(devicePixelRatio || 1, 2) / 42.5, c = t.getContext('2d');
    t.width = Math.round(42.5 * k); t.height = Math.round(37 * k);
    c.scale(k, k); rotulo(id)(c);
}
let pintado = '', capaDe = '', aEncaixar = null;
function pintaManual() {
    const j = aEncaixar || sistema.jogo, e = aEncaixar ? 'logo' : sistema.estado;
    const chave = [j?.id, e, sistema.modo, sistema.recorde, !!aEncaixar].join();
    raiz.dataset.estado = e;
    if (chave === pintado) return;
    pintado = chave;
    $('#manual').classList.toggle('vazio', !j);
    $('#guiaDe').textContent = j ? 'Guia do cartucho' : 'Guia do aparelho';
    for (const b of document.querySelectorAll('#cartuchos button')) b.setAttribute('aria-pressed', String(b.dataset.id === cena?.dentro));
    $('#jogoNome').textContent = j ? j.nome : 'Game Boy';
    $('#jogoTexto').textContent = j ? j.texto : 'Escolha um cartucho na mesa e jogue.';
    const livre = !j || e === 'capa' || e === 'fim';
    $('#btnPausa').textContent = !j ? `Jogar ${POR_ID[ultimo()].nome}` : e === 'pausa' ? 'Continuar' : e === 'jogo' ? 'Pausar' : e === 'fim' ? 'Jogar de novo' : 'Jogar';
    $('#btnPausa').disabled = !!j && (e === 'logo' || e === 'desligado');
    $('#btnRecomeca').hidden = !(e === 'jogo' || e === 'pausa');
    $('#jogoModos').hidden = !j || e === 'jogo' || e === 'pausa';
    if (!j) return;
    if (capaDe !== j.id) { capaDe = j.id; pintaCapa(j.id); $('#jogoComandos').innerHTML = listaComandos(j.comandos); }
    const recorde = aEncaixar ? +le(j.recorde, 0) || 0 : sistema.recorde, modo = aEncaixar ? Math.max(0, j.modos.findIndex(m => m.id === le(j.chaveModo || `game-boy:${j.id}:modo`, ''))) : sistema.modo;
    $('#jogoRecorde').textContent = zeros(recorde, 5);
    $('#jogoModos').innerHTML = j.modos.map((m, i) => `<button type="button" data-i="${i}" aria-pressed="${i === modo}" ${livre ? '' : 'disabled'}><strong>${m.nome[0] + m.nome.slice(1).toLowerCase()}</strong><small>${m.texto}</small></button>`).join('');
    $('#ajustesTetris').hidden = j.id !== 'tetris';
}
$('#jogoModos').addEventListener('click', e => { const b = e.target.closest('button'); if (b) sistema.escolheModo(+b.dataset.i); });
$('#btnPausa').addEventListener('click', semFoco(async () => {
    if (!cena.dentro) return void insere(ultimo());
    fechaManual();
    if (cena.deCostas) await cena.vira(false);
    if (sistema.estado === 'jogo') sistema.pausa(); else if (sistema.estado === 'pausa') sistema.volta(); else sistema.comeca();
}));
$('#btnRecomeca').addEventListener('click', semFoco(() => { fechaManual(); recomeca(); }));

const liga = (id, valor, faz) => { const e = $(id); e.value = valor; e.addEventListener('input', () => faz(+e.value)); };
liga('#volume', prefs.volume, v => { prefs.volume = v; guarda('game-boy:volume', v); Som.configure({ volume: v / 100 * .8 }); cena.gira(v / 100, prefs.contraste / 100); });
liga('#contraste', prefs.contraste, v => { prefs.contraste = v; guarda('game-boy:contraste', v); cena.gira(prefs.volume / 100, v / 100); });
$('#volume').addEventListener('change', () => toca('cursor'));
$('#musica').checked = prefs.musica;
$('#musica').addEventListener('change', e => { prefs.musica = e.target.checked; guarda('game-boy:musica', prefs.musica ? '1' : '0'); sistema.trilha.volume = prefs.musica ? 1 : 0; });

const pintaAjustes = () => {
    $('#das').value = ajustes.das; $('#arr').value = ajustes.arr; $('#sdf').value = ajustes.sdf; $('#fantasma').checked = ajustes.ghost; $('#vibracao').checked = ajustes.haptics;
    $('#dasValor').textContent = `${ajustes.das} ms`; $('#arrValor').textContent = ajustes.arr ? `${ajustes.arr} ms` : 'na hora';
};
for (const [id, campo, lePor] of [['#das', 'das', e => +e.value], ['#arr', 'arr', e => +e.value], ['#sdf', 'sdf', e => +e.value], ['#fantasma', 'ghost', e => e.checked], ['#vibracao', 'haptics', e => e.checked]]) $(id).addEventListener('input', e => { ajusta({ [campo]: lePor(e.target) }); pintaAjustes(); });
$('#padrao').addEventListener('click', () => { ajusta(PADRAO); pintaAjustes(); });
pintaAjustes();

// ---------------------------------------------------------------- laço
let antes = 0, resto = 0, parado = 0;
const laco = window.LabRuntime.createLoop(agora => {
    const dt = Math.min(.1, (agora - antes) / 1000 || 0);
    antes = agora;
    if (!cena.ocupado && !prateleira && sistema.estado !== 'desligado') {
        let n = 0;
        resto = Math.min(resto + dt * 1000, PASSO * 6);
        while (resto >= PASSO - .5) { resto -= PASSO; n++; sistema.passo(); }
        parado = sistema.estado === 'pausa' ? parado + 1 : 0;
        if (n && parado < 24) { sistema.desenha(); cena.mostra(sistema.visor.px); }
    }
    sistema.trilha.atualiza(agora);
    cena.quadroNovo(dt);
});

window.LabTheme.onChange(t => cena.tema(t === 'dark'));
cena.tema(window.LabTheme.current() === 'dark');
cena.gira(prefs.volume / 100, prefs.contraste / 100);
new ResizeObserver(() => { if (palco.clientWidth && (palco.clientWidth !== larg || palco.clientHeight !== alto)) { soltaTudo(); dispoe(); } }).observe(palco);
dispoe();
pintaManual();
pintaAcoes();
cena.pronta.then(() => cena.redesenha());
// Relevos e reflexos moram na placa de vídeo. Se o sistema a reinicia, recomeça a página com o mesmo cartucho.
cena.render.domElement.addEventListener('webglcontextrestored', () => location.replace(`${location.pathname}${cena.dentro ? `?cartucho=${cena.dentro}` : ''}`));
await Promise.race([cena.pronta, new Promise(r => setTimeout(r, 3000))]);
await cena.render.compileAsync(cena.cena, new (await import('three')).PerspectiveCamera()).catch(() => {});
raiz.classList.add('pronto');
$('#carregando').remove();
const pedido = new URLSearchParams(location.search).get('cartucho');
const abre = cena.abertura();
laco.start();
await abre;
window.gameBoy = { sistema, cena, jogos: POR_ID, insere };
if (POR_ID[pedido]) insere(pedido);
else $('#convite').hidden = false;
