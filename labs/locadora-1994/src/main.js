/**
 * Balcão da locadora: junta a noite (noite.js), a loja, as fitas, o som e a interface.
 *
 * Cada visita segue a mesma ordem: a pessoa entra, devolve o que tiver, pede e leva ou desiste.
 * O relógio da loja só anda quando um atendimento acaba, então ler as sinopses com calma não pune
 * mais do que o teto da visita. A rebobinadora trabalha em tempo real, em paralelo.
 */

import { FILMES, GENEROS, LANCAMENTO, filme } from './filmes.js?v=1';
import { CLIENTES } from './pedidos.js?v=1';
import { FALAS } from './falas.js?v=1';
import { FECHA, Noite, PRECO, REBOBINA, hora, reais } from './noite.js?v=1';
import { VISTAS, lugar, projeta } from './layout.js?v=1';
import { Gente } from './gente.js?v=1';
import { Fitas } from './fitas.js?v=1';
import { acorda, chama, diz, motor, mudo, sfx, silencia } from './audio.js?v=1';

const $ = (id) => document.getElementById(id);
const CHAVE = 'locadora:melhor';
const HOJE = 'sábado, 17/12';
const DATA = ['sábado, 17/12', 'sexta, 16/12', 'quinta, 15/12'];
const CARA = { ama: 'ri', perdoa: 'ri', injusto: 'bravo', traido: 'bravo', negado: 'bravo', embora: 'bravo', errado: 'duvida', idade: 'duvida', longo: 'duvida', legenda: 'duvida', dublado: 'duvida', sangue: 'duvida', medo: 'duvida', tiro: 'duvida', triste: 'duvida' };

let noite = null;
let gente = null;
let fitas = null;
let vez = 0;
let maquina = null;
let escolha = null;
let recusados = new Set();

// --- Tempo ------------------------------------------------------------------

class Parou extends Error {}

/** Espera que morre junto com a noite: recomeçar não deixa nada correndo. */
async function segue(promessa) {
    const minha = vez;
    const valor = await promessa;
    if (minha !== vez) throw new Parou();
    return valor;
}

const espera = (ms) => segue(new Promise((r) => setTimeout(r, ms)));

// --- Falas --------------------------------------------------------------------

function balao(texto, fone = false) {
    const el = $('balao');
    el.textContent = texto;
    el.toggleAttribute('data-fone', fone);
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    poeBalao();
}

/** Ao lado da cabeça na tela deitada; acima dela na tela em pé, ou no peito se a fala não couber. */
function poeBalao() {
    const el = $('balao');
    if (el.hidden) return;
    const p = $('jogo').getBoundingClientRect();
    const s = $('sala').getBoundingClientRect();
    const [x, y] = projeta('balcao', [0, 1.45, 1.8]);
    const topo = s.top + y * s.height;
    const m = s.height * .13;
    if (p.width / p.height < .9) {
        const px = s.height / VISTAS.balcao.size[1];
        const rosto = el.dataset.fone === undefined && gente.quem?.rosto;
        const acima = (rosto ? s.top + (rosto[1] - 30) * px : topo) - el.offsetHeight - 8;
        el.style.left = `${Math.max(12, (p.width - el.offsetWidth) / 2)}px`;
        el.style.top = `${acima < 62 && rosto ? s.top + rosto[3] * px + 6 : Math.max(62, acima)}px`;
    } else {
        el.style.left = `${Math.min(p.width - el.offsetWidth - 12, s.left + x * s.width + m)}px`;
        el.style.top = `${Math.max(62, topo + m * .35)}px`;
    }
}

async function fala(quem, grupo, i = 0, { fone = false } = {}) {
    const texto = FALAS[quem][grupo][i];
    balao(texto, fone);
    const ms = diz(quem, grupo, i, texto, { telefone: fone });
    if (!fone) gente.fala(ms, CARA[grupo] || null);
    await espera(ms + 260);
}

function troco(texto) {
    const el = $('troco');
    el.textContent = texto;
    el.hidden = true;
    void el.offsetWidth;
    el.hidden = false;
    clearTimeout(el.relogio);
    el.relogio = setTimeout(() => { el.hidden = true; }, 1900);
}

// --- Tela ----------------------------------------------------------------------

function placar() {
    $('hora').textContent = hora(noite.minutos);
    $('caixa').textContent = reais(noite.caixa);
}

function atende(v) {
    $('freguesia').hidden = !v;
    if (!v) return;
    $('freguesia').querySelector('strong').textContent = CLIENTES[v.quem].nome;
    const total = CLIENTES[v.quem].paciencia;
    const p = $('paciencia');
    p.hidden = !v.pedido;
    p.setAttribute('aria-label', `Paciência: ${noite.paciencia} de ${total}`);
    p.replaceChildren(...Array.from({ length: total }, (_, i) => {
        const ponto = document.createElement('i');
        ponto.className = i < noite.paciencia ? '' : 'gasta';
        return ponto;
    }));
}

/** Botões do momento. `lista`: [texto, valor, { vai, larga }]. Resolve com o valor escolhido. */
function pergunta(lista) {
    return segue(new Promise((resolve) => {
        escolha = (valor) => {
            escolha = null;
            $('acoes').replaceChildren();
            sfx.clique();
            resolve(valor);
        };
        $('acoes').replaceChildren(...lista.map(([texto, valor, { vai = false, larga = false } = {}]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `acao ${vai ? 'acao--vai' : 'acao--quieta'}`;
            b.toggleAttribute('data-larga', larga);
            b.textContent = texto;
            b.onclick = () => escolha?.(valor);
            return b;
        }));
        $('acoes').querySelector('.acao--vai')?.focus({ preventScroll: true });
    }));
}

const estado = (id) => ({ alugada: 'ALUGADA', rebobinar: 'REBOBINAR' }[noite.fitas[id]] || (recusados.has(id) ? 'RECUSADA' : ''));

function montaEstante() {
    const { caixa } = VISTAS.parede;
    $('estante').append(...FILMES.map((fm, i) => {
        const [x, y, z] = lugar(i);
        const [x0, y0] = projeta('parede', [x - caixa[0] / 2, y, z + caixa[1] / 2]);
        const [x1, y1] = projeta('parede', [x + caixa[0] / 2, y, z - caixa[1] / 2]);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'caixinha';
        b.dataset.id = fm.id;
        Object.assign(b.style, { left: `${x0 * 100}%`, top: `${y0 * 100}%`, width: `${(x1 - x0) * 100}%`, height: `${(y1 - y0) * 100}%` });
        b.onclick = () => abreCaixa(fm);
        return b;
    }));
    // Setas andam pela estante: 12 colunas, com cada gênero ocupando duas.
    $('estante').addEventListener('keydown', (evento) => {
        const passo = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[evento.key];
        const i = FILMES.findIndex((f) => f.id === evento.target.dataset?.id);
        if (!passo || i < 0) return;
        evento.preventDefault();
        const col = Math.max(0, Math.min(11, Math.floor(i / 8) * 2 + i % 2 + passo[0]));
        const lin = Math.max(0, Math.min(3, Math.floor(i % 8 / 2) + passo[1]));
        $('estante').querySelectorAll('.caixinha')[Math.floor(col / 2) * 8 + lin * 2 + col % 2].focus();
    });
}

function etiquetas() {
    for (const b of $('estante').querySelectorAll('.caixinha')) {
        const fm = filme(b.dataset.id);
        const e = estado(fm.id);
        if (e) b.dataset.estado = e;
        else delete b.dataset.estado;
        b.setAttribute('aria-label', `${fm.titulo}, ${GENEROS[fm.g]}${e ? `, ${e.toLowerCase()}` : ''}`);
    }
}

/** Em pé a parede cabe quase inteira: sem esta sobra, a última fileira nunca sai de trás da fala. */
function sobraDaParede() {
    const fim = Math.max(...[...document.querySelectorAll('.caixinha')].map((c) => c.offsetTop + c.offsetHeight));
    const alto = document.querySelector('.rolagem').clientHeight + fim + 12 - document.querySelector('.lembrete').offsetTop;
    $('estante').style.marginBottom = `${Math.max(0, alto - $('estante').offsetHeight)}px`;
    return fim;
}

function vista(nome) {
    document.body.dataset.vista = nome;
    $('parede').hidden = nome !== 'parede';
    fitas.escondeLoja = nome === 'parede';
    $('balao').hidden = true;
    fitas.pede();
    if (nome !== 'parede') return;
    etiquetas();
    // Começa na primeira caixa e desce o mínimo para a última fileira não ficar atrás da fala.
    const area = document.querySelector('.rolagem');
    const caixas = [...document.querySelectorAll('.caixinha')];
    const fim = sobraDaParede();
    area.scrollLeft = Math.min(...caixas.map((c) => c.offsetLeft)) - 20;
    area.scrollTop = innerWidth > innerHeight ? Math.min(fim + 8 - document.querySelector('.lembrete').offsetTop, area.clientHeight * .05) : 0;
    caixas[0]?.focus({ preventScroll: true });
}

// --- Exame ----------------------------------------------------------------------

function examina({ titulo, corpo, acoes }) {
    $('exTitulo').textContent = titulo;
    $('exCorpo').replaceChildren(...corpo);
    $('exAcoes').className = `acoes ${acoes.length > 1 ? 'par' : ''}`;
    $('exAcoes').replaceChildren(...acoes);
    $('fundo').hidden = $('exame').hidden = false;
    document.body.toggleAttribute('data-exame', true);
    for (const id of ['palco', 'parede', 'dock']) $(id).inert = true;
    fitas.escondeLoja = true;
    fitas.area = $('vitrine');
    fitas.pede();
}

function guarda() {
    if ($('exame').hidden) return;
    $('fundo').hidden = $('exame').hidden = true;
    document.body.removeAttribute('data-exame');
    for (const id of ['palco', 'parede', 'dock']) $(id).inert = false;
    fitas.escondeLoja = document.body.dataset.vista === 'parede';
    fitas.solta();
    fitas.pede();
}

function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
}

function botao(texto, classe, acao) {
    const b = el('button', `acao ${classe}`, texto);
    b.type = 'button';
    b.onclick = acao;
    return b;
}

function devolveCaixa(id) {
    guarda();
    $('estante').querySelector(`[data-id="${id}"]`).focus({ preventScroll: true });
}

function abreCaixa(fm) {
    if (!$('exame').hidden) return;
    sfx.capa();
    const dados = el('ul', 'dados');
    dados.append(...[GENEROS[fm.g], fm.ano, `${fm.min} min`, fm.idade ? `${fm.idade} anos` : 'Livre', fm.som === 'D' ? 'Dublado' : 'Legendado'].map((t) => el('li', '', t)));
    const e = estado(fm.id);
    const indica = botao({ ALUGADA: 'Está alugada', REBOBINAR: 'Falta rebobinar', RECUSADA: 'Já recusou essa' }[e] || 'Indicar esta', 'acao--vai', () => {
        guarda();
        vista('balcao');
        escolha?.(fm);
    });
    indica.disabled = Boolean(e) || !escolha;
    examina({ titulo: fm.titulo, corpo: [dados, el('p', 'sinopse', fm.sinopse)], acoes: [botao('Pôr de volta', 'acao--quieta', () => devolveCaixa(fm.id)), indica] });
    fitas.pega(fm, 'caixa').catch(() => {});
    (indica.disabled ? $('exAcoes').firstChild : indica).focus({ preventScroll: true });
}

/** Ficha de devolução. Resolve com o que foi cobrado. */
function confere(d) {
    const fm = filme(d.fita);
    return segue(new Promise((resolve) => {
        const recibo = el('dl', 'recibo');
        for (const [k, v] of [['Devolver até', DATA[d.atraso]], ['Hoje', HOJE]]) recibo.append(el('dt', '', k), el('dd', '', v));
        const grupo = (nome, titulo, opcoes) => {
            const f = el('fieldset', 'cobra');
            const linha = el('div', 'opcoes');
            f.append(el('legend', '', titulo), linha);
            opcoes.forEach(([texto, valor], i) => {
                const l = el('label');
                const r = el('input');
                Object.assign(r, { type: 'radio', name: nome, value: valor, checked: i === 0 });
                l.append(r, el('span', '', texto));
                linha.append(l);
            });
            return f;
        };
        const corpo = el('form');
        corpo.append(recibo, grupo('rebobinar', 'Rebobinagem', [['Não cobrar', 0], [`Cobrar ${reais(PRECO.rebobinar)}`, 1]]), grupo('dias', 'Atraso', [['Em dia', 0], ['1 dia', 1], ['2 dias', 2]]));
        const valores = () => ({ rebobinar: corpo.elements.rebobinar.value === '1', dias: Number(corpo.elements.dias.value) });
        const ok = botao('Receber a fita', 'acao--vai', () => {
            guarda();
            resolve(valores());
        });
        corpo.onchange = () => {
            const { rebobinar, dias } = valores();
            const total = (rebobinar ? PRECO.rebobinar : 0) + dias * PRECO.atraso;
            ok.textContent = total ? `Cobrar ${reais(total)}` : 'Receber a fita';
            sfx.clique();
        };
        corpo.onsubmit = (evento) => evento.preventDefault();
        examina({ titulo: fm.titulo, corpo: [corpo], acoes: [ok] });
        fitas.pega(fm, 'fita', d.rebobinada);
        ok.focus({ preventScroll: true });
    }));
}

// --- Rebobinadora ------------------------------------------------------------------

const paraRebobinar = () => [LANCAMENTO, ...FILMES].filter((f) => noite.fitas[f.id] === 'rebobinar');

function botaoMaquina() {
    const b = $('btnRebobina');
    const n = paraRebobinar().length;
    b.hidden = !n;
    if (!n) return;
    b.disabled = Boolean(maquina);
    b.querySelector('span').textContent = maquina ? (n > 1 ? `Rebobinando, falta ${n - 1}` : 'Rebobinando') : `Rebobinar (${n})`;
    if (!maquina) b.querySelector('i').style.setProperty('--p', 0);
}

async function rebobina() {
    const [fm] = paraRebobinar();
    if (!fm || maquina) return;
    const minha = vez;
    maquina = fm;
    botaoMaquina();
    sfx.fita();
    const para = motor(REBOBINA);
    const anel = $('btnRebobina').querySelector('i');
    const inicio = performance.now();
    const relogio = setInterval(() => anel.style.setProperty('--p', Math.min(1, (performance.now() - inicio) / REBOBINA / 1000)), 200);
    fitas.rebobina(fm, REBOBINA);
    await new Promise((r) => setTimeout(r, REBOBINA * 1000));
    clearInterval(relogio);
    para();
    maquina = null;
    if (minha === vez) noite.rebobina(fm.id);
    botaoMaquina();
    etiquetas();
    document.dispatchEvent(new Event('rebobinou'));
}

/** Rebobina o lançamento, esperando a máquina se ela estiver ocupada com outra fita. */
function rebobinaLancamento() {
    rebobina();
    return segue(new Promise((pronto) => {
        const ve = () => {
            if (noite.fitas[LANCAMENTO.id] === 'rebobinar') return void rebobina();
            document.removeEventListener('rebobinou', ve);
            pronto();
        };
        document.addEventListener('rebobinou', ve);
    }));
}

// --- Visita ---------------------------------------------------------------------------

function recebe(valor) {
    if (!valor) return;
    placar();
    sfx.caixa();
    troco(`+ ${reais(valor)}`);
}

async function devolucao(v) {
    const d = v.devolve;
    const fm = filme(d.fita);
    fala(v.quem, 'devolve').catch(() => {});
    sfx.fita();
    await segue(fitas.chegaFita(fm, d.rebobinada));
    await espera(500);
    await pergunta([['Conferir a fita', 1, { vai: true, larga: true }]]);
    const r = noite.recebe(await confere(d));
    fitas.limpa();
    botaoMaquina();
    recebe(r.entra);
    if (r.fala !== 'ok') await fala(v.quem, r.fala);
}

/** Opções enquanto o lançamento está em jogo: depende de onde a única cópia foi parar. */
function disputa(v) {
    const onde = noite.fitas[LANCAMENTO.id];
    const valor = PRECO.lancamento * (v.dobro ? 2 : 1);
    if (onde === 'alugada') return [[v.reserva ? 'Pedir desculpa: já saiu' : 'Já está na rua', 'negar', { vai: true }]];
    return [
        onde === 'loja' ? [`Entregar por ${reais(valor)}`, 'entrega', { vai: true }] : ['Rebobinar e entregar', 'rebobina', { vai: true }],
        [v.reserva ? 'Dizer que já saiu' : 'Está reservado', 'negar']
    ];
}

/** Pedido até alguém ceder. Devolve true se a pessoa levou fita. */
async function pedido(v) {
    const { quem, pedido: p } = v;
    recusados = new Set();
    const texto = p.lancamento ? 'Queria o Meia-Noite no Viaduto. No lugar, um de ação ou ficção com suspense ou polícia, sem faroeste.' : p.diz;
    $('lembrete').querySelector('strong').textContent = `${CLIENTES[quem].nome}:`;
    $('lembrete').querySelector('span').textContent = texto;
    fala(quem, v.reserva ? 'reserva' : p.lancamento ? 'lancamento' : 'pedido', p.lancamento ? 0 : p.i).catch(() => {});
    let querLancamento = Boolean(p.lancamento);
    for (;;) {
        const r = await pergunta(querLancamento ? disputa(v) : [['Ir até a parede', 'parede', { vai: true }], ['Não tenho nada assim', 'desiste']]);
        if (r === 'desiste') return false;
        if (r === 'entrega') return leva(v, LANCAMENTO, 2);
        if (r === 'rebobina') {
            await rebobinaLancamento();
            continue;
        }
        if (r === 'negar') {
            querLancamento = false;
            if (v.reserva) {
                noite.quebraReserva();
                sfx.ruim();
                await fala(quem, 'traido');
            }
            balao('Então me indica outro parecido.');
            continue;
        }
        vista('parede');
        const fm = await segue(new Promise((ok) => {
            escolha = (x) => {
                escolha = null;
                ok(x);
            };
        }));
        if (!fm) {
            vista('balcao');
            balao(texto);
            continue;
        }
        const resposta = noite.indica(fm);
        sfx.fita();
        await segue(fitas.mostraCaixa(fm));
        await espera(420);
        if (resposta.nota) return leva(v, fm, resposta.nota);
        recusados.add(fm.id);
        atende(v);
        sfx.ruim();
        await fala(quem, resposta.motivo);
        fitas.limpa();
        if (resposta.foi) return false;
    }
}

async function leva(v, fm, nota) {
    if (fm === LANCAMENTO) await segue(fitas.mostraCaixa(fm));
    if (nota === 2) sfx.bom();
    await fala(v.quem, nota === 2 ? 'ama' : 'serve');
    let fiado = false;
    if (v.fiado) {
        await fala(v.quem, 'fiado');
        fiado = await pergunta([['Anotar no caderno', true], ['Só à vista', false]]);
        if (!fiado) {
            await fala(v.quem, 'negado');
            fitas.limpa();
            return false;
        }
    }
    const valor = noite.aluga(fm, { fiado, dobro: v.dobro && fm === LANCAMENTO });
    if (fiado) troco(`Fiado: ${reais(valor)}`);
    else recebe(valor);
    sfx.fita();
    await segue(fitas.entrega());
    return true;
}

async function visita(v) {
    chama(v.quem);
    await segue(gente.carrega(v.quem));
    sfx.porta();
    await segue(gente.entra(v.quem));
    const inicio = performance.now();
    atende(v);
    await fala(v.quem, 'oi');
    if (v.devolve) await devolucao(v);
    const levou = v.pedido ? await pedido(v) : false;
    await fala(v.quem, levou || !v.pedido ? 'tchau' : 'embora');
    $('balao').hidden = true;
    atende(null);
    noite.encerra((performance.now() - inicio) / 1000, levou);
    placar();
    await segue(gente.sai());
}

function bilhete() {
    $('bilhete').textContent = `Viaduto reservado: ${CLIENTES[noite.reserva].nome}`;
    $('bilhete').hidden = noite.visitas.findIndex((v) => v.reserva) < noite.n;
}

async function comeca() {
    vez++;
    guarda();
    fitas.limpa();
    gente.limpa();
    escolha = null;
    noite = new Noite();
    vista('balcao');
    document.body.dataset.fase = 'jogo';
    $('acoes').replaceChildren();
    atende(null);
    placar();
    botaoMaquina();
    $('bilhete').hidden = true;
    // A parede baixa durante o telefonema: adiada até a primeira visita, ela abria vazia.
    $('estante').querySelector('.placa').loading = 'eager';
    try {
        gente.carrega(noite.visitas[0].quem);
        await segue(chama('chefe'));
        sfx.toca();
        await espera(1500);
        await fala('chefe', 'abre', 0, { fone: true });
        bilhete();
        await fala('chefe', 'reserva', 0, { fone: true });
        $('balao').hidden = true;
        for (let v = noite.proxima(); v; v = noite.proxima()) {
            bilhete();
            const seguinte = noite.visitas[noite.n + 1];
            if (seguinte) setTimeout(() => { gente.carrega(seguinte.quem).catch(() => {}); chama(seguinte.quem); }, 4000);
            await visita(v);
            await espera(700);
        }
        noite.minutos = FECHA;
        placar();
        sfx.toca(1);
        await espera(900);
        await fala('chefe', 'fecha', 0, { fone: true });
        fecha();
    } catch (err) {
        if (!(err instanceof Parou)) throw err;
    }
}

// --- Fechamento --------------------------------------------------------------------------

const TITULO = [[4.5, 'A melhor locadora do bairro'], [3.5, 'Boa noite de trabalho'], [2, 'Deu para o gasto'], [0, 'Noite para esquecer']];

function recado(f) {
    const linhas = [];
    if (f.sumiu.length) linhas.push(`${f.sumiu.map(({ quem }) => CLIENTES[quem].nome).join(' e ')} nunca mais ${f.sumiu.length > 1 ? 'apareceram' : 'apareceu'} para pagar o fiado.`);
    else if (f.fiado) linhas.push('Na segunda-feira, o fiado foi pago antes do almoço.');
    if (f.perdido >= 4) linhas.push(`Você deixou passar ${reais(f.perdido)} em multas. O chefe viu.`);
    if (!linhas.length) linhas.push(f.estrelas >= 4 ? 'O chefe deixou um bilhete: “Sábado que vem é seu de novo”.' : 'Dica: leia o verso inteiro antes de indicar.');
    return linhas.join(' ');
}

function melhor() {
    try {
        return JSON.parse(localStorage.getItem(CHAVE));
    } catch (err) {
        return null;
    }
}

function fecha() {
    const f = noite.fechamento();
    const antes = melhor();
    if (!antes || f.estrelas > antes.estrelas || (f.estrelas === antes.estrelas && f.caixa > antes.caixa)) {
        try {
            localStorage.setItem(CHAVE, JSON.stringify({ estrelas: f.estrelas, caixa: f.caixa }));
        } catch (err) {
            /* Storage pode falhar em modo privado. */
        }
    }
    $('balao').hidden = true;
    $('fimTitulo').textContent = TITULO.find(([n]) => f.estrelas >= n)[1];
    $('estrelas').style.setProperty('--n', f.estrelas);
    $('estrelas').setAttribute('aria-label', `${String(f.estrelas).replace('.', ',')} de 5 estrelas`);
    $('contas').replaceChildren(...[['Caixa', reais(f.caixa)], ['Fiado no caderno', reais(f.fiado)], ['Multas perdoadas', reais(f.perdido)], ['Saíram felizes', `${f.felizes} de ${f.atendidos}`]].map(([a, b]) => {
        const li = el('li');
        li.append(el('span', '', a), el('b', '', b));
        return li;
    }));
    $('recado').textContent = recado(f);
    $('fim').showModal();
}

// --- Início ---------------------------------------------------------------------------------

function som() {
    $('btnSom').textContent = mudo() ? 'Som desligado' : 'Som ligado';
    $('btnSom').setAttribute('aria-pressed', String(!mudo()));
}

function inicia() {
    gente = new Gente($('sala'));
    fitas = new Fitas({ palco: $('jogo'), sala: $('sala'), canvas: $('canvas') });
    fitas.luz('assets/luz.bin');
    montaEstante();
    new ResizeObserver(() => {
        fitas.ajusta();
        poeBalao();
        if (!$('parede').hidden) sobraDaParede();
    }).observe($('jogo'));

    for (const b of document.querySelectorAll('[data-abre]')) b.onclick = () => {
        b.closest('dialog#menu')?.close();
        $(b.dataset.abre).showModal();
    };
    for (const b of document.querySelectorAll('[data-fecha]')) b.onclick = () => b.closest('dialog').close();
    for (const id of ['intro', 'fim']) $(id).addEventListener('cancel', (evento) => evento.preventDefault());
    $('btnAbre').onclick = () => {
        acorda();
        $('intro').close();
        comeca();
    };
    $('btnOutra').onclick = () => {
        $('fim').close();
        comeca();
    };
    $('btnRecomeca').onclick = () => {
        $('menu').close();
        if (noite) comeca();
    };
    $('btnSom').onclick = () => {
        silencia(!mudo());
        som();
    };
    $('btnRebobina').onclick = rebobina;
    $('btnBalcao').onclick = () => escolha?.(null);
    document.addEventListener('keydown', (evento) => {
        if (evento.key !== 'Escape' || document.querySelector('dialog[open]') || document.body.dataset.vista !== 'parede') return;
        if ($('exame').hidden) escolha?.(null);
        else $('exAcoes').firstChild.click();
    });
    som();
    const m = melhor();
    if (m) {
        $('melhor').hidden = false;
        $('melhor').textContent = `Melhor noite: ${String(m.estrelas).replace('.', ',')} estrelas, ${reais(m.caixa)}`;
    }
    $('intro').showModal();
}

inicia();
