/** Menu em HTML. A pintura da capa, o ludus e a crônica não dependem do WebGL. */
import { dataRomana, numeroDoDia } from './calculo.js';
import { LUTAS } from './carreira.js';
import { criaCronica } from './cronica.js';
import { criaFolha } from './folha.js';
import { CURIOSIDADES, efemeride } from './historia-roma.js';
import { criaLudus } from './ludus.js';
import { libera, progresso } from './progresso.js';
import { CAPITULOS, LEGADOS } from './cesar-vida.js';

const $ = id => document.getElementById(id);
const passeios = { comeca: 'arena', pulaArena: 'estrada', abreHistoria: 'historia' };
const textos = {
    arena: 'Preparando o Anfiteatro Flávio…',
    estrada: 'Preparando a Via Cássia…',
    historia: 'Preparando a linha do tempo…',
    duelo: 'Alisando a areia…',
    cesar: 'Acordando a Roma de César…'
};
const botoes = [...document.querySelectorAll('#abertura .entradas button')];
const params = new URLSearchParams(location.search);
const painel = $('abertura');
const estado = $('estadoEntrada');
const preparo = $('preparo');
const avanca = v => { $('progresso').style.transform = `scaleX(${v})`; };
let jogo;
let sessao;
let entrando;
/** O som do duelo e de César começa ligado, salvo se a pessoa já o desligou. */
const ligaSom = () => { if (progresso().som && !sessao.som.ligado) sessao.alternaSom(); };

if (params.has('z')) {
    passeios.comeca = 'estrada';
    $('comeca').textContent = 'Pegar a estrada';
    $('pulaArena').hidden = true;
}

/** Mostra o preparo, monta o 3D e entrega a sessão a `abre`. Devolve null se a pessoa cancelar ou a cena falhar. */
async function prepara(modo, botao, abre) {
    if (entrando) return null;
    const aborta = new AbortController();
    entrando = aborta;
    $('leitura').hidden = true;
    painel.classList.add('preparando');
    estado.textContent = textos[modo];
    preparo.hidden = false;
    avanca(0.08);
    painel.setAttribute('aria-busy', 'true');
    for (const b of botoes) b.disabled = true;
    botao.classList.add('ativo');
    $('cancelaEntrada').hidden = false;
    $('cancelaEntrada').focus({ preventScroll: true });
    try {
        // Aguarda uma pintura do menu antes de importar e montar o 3D.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (aborta.signal.aborted) return null;
        jogo ??= import('./main.js?v=12').then(m => { avanca(0.25); return m.inicia(avanca); }).catch(erro => { jogo = null; throw erro; });
        sessao = await jogo;
        if (aborta.signal.aborted) return null;
        const r = await abre(aborta.signal);
        preparo.hidden = true;
        return r ?? true;
    } catch (erro) {
        if (aborta.signal.aborted) return null;
        if (document.body.classList.contains('em-cena')) menu();
        $('cancelaEntrada').hidden = true;
        if (erro.code !== 'WEBGL') console.error(erro);
        estado.textContent = erro.code === 'WEBGL'
            ? 'Seu navegador não abriu o 3D. Você pode ler a história abaixo.'
            : 'A cena demorou a responder. Você pode tentar novamente ou ler a história abaixo.';
        $('leitura').open = true;
        $('leitura').hidden = false;
        return null;
    } finally {
        if (entrando === aborta) {
            volta();
            if (!preparo.hidden) botao.focus({ preventScroll: true });
        }
    }
}
const entrar = id => prepara(passeios[id], $(id), sinal => sessao.abrir(passeios[id], sinal));

function volta() {
    entrando = null;
    painel.classList.remove('preparando');
    painel.removeAttribute('aria-busy');
    for (const b of botoes) {
        b.disabled = false;
        b.classList.remove('ativo');
    }
}
/** Tira a cena do palco e mostra a capa de novo. */
function menu() {
    if (sessao && document.body.classList.contains('em-cena')) {
        sessao.guardaCena();
        sessao.sai();
    }
    pinta();
}

/* ---- telas que ficam sobre a capa ou sobre a cena parada */
const folha = criaFolha({ aoFechar() { menu(); $('jogar').focus({ preventScroll: true }); } });

async function luta(dados) {
    folha.fecha();
    const cena = await prepara('duelo', $('jogar'), sinal => sessao.abrirCena('duelo', dados, sinal));
    if (!cena) return null;
    ligaSom();
    return cena.fim;
}
async function vidaDeCesar(botao = $('vidaBotao')) {
    const antes = progresso().legados.length;
    folha.fecha();
    const cena = await prepara('cesar', botao, sinal => sessao.abrirCena('cesar', { retoma: true }, sinal));
    if (!cena) return;
    ligaSom();
    await cena.fim;
    if (progresso().legados.length > antes) libera(CURIOSIDADES.filter(c => c.g === 'César'), 3);
    menu();
}
const ludus = criaLudus({ folha, luta, despedida() { folha.fecha(); menu(); entrar('comeca'); } });
const cronica = criaCronica({ folha, vidaDeCesar: () => vidaDeCesar() });

function pinta() {
    const p = progresso();
    const q = LUTAS[p.luta];
    const diz = (id, t) => { $(id).querySelector('small').textContent = t; };
    const hoje = numeroDoDia();
    diz('jogar', q ? `Luta ${p.luta + 1} de ${LUTAS.length}, ${q.onde}` : 'Aulo está livre');
    diz('jogosDia', p.dia.numero === hoje ? `${p.dia.pontos} pontos hoje` : p.dia.sequencia > 1 ? `${p.dia.sequencia} dias seguidos` : 'Cartaz novo hoje');
    diz('vidaBotao', p.cesar?.i > 0 && p.cesar.i < CAPITULOS.length ? `Capítulo ${p.cesar.i + 1} de ${CAPITULOS.length}` : p.legados.length ? `${p.legados.length} de ${LEGADOS.length} legados` : 'Você decide');
    diz('roma', p.curiosidades.length ? `${p.curiosidades.length} de ${CURIOSIDADES.length} curiosidades` : 'De 753 a.C. a 1453');
    $('dataRomana').textContent = dataRomana();
    const e = efemeride();
    const quando = e.falta === 0 ? 'Hoje' : e.falta === 1 ? 'Amanhã' : new Date(2000, e.mes - 1, e.dia).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
    $('efemeride').innerHTML = `<b>${quando}.</b> ${e.texto}`;
}

$('cancelaEntrada').addEventListener('click', () => {
    entrando?.abort();
    volta();
    preparo.hidden = true;
    if (document.body.classList.contains('em-cena')) menu();
    $('jogar').focus({ preventScroll: true });
});
for (const id in passeios) $(id).addEventListener('click', () => entrar(id));
$('jogar').addEventListener('click', () => ludus.abre('carreira'));
$('jogosDia').addEventListener('click', () => ludus.abre('dia'));
$('vidaBotao').addEventListener('click', () => vidaDeCesar());
$('roma').addEventListener('click', () => cronica.abre());
document.addEventListener('click', e => {
    const b = e.target.closest('[data-som]');
    if (b && sessao) sessao.alternaSom();
});
document.addEventListener('keydown', e => {
    if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !folha.aberta && !document.body.matches('.andando, .historia, .em-duelo, .em-cesar')) entrar('abreHistoria');
});
window.addEventListener('gladiador:menu', pinta);
pinta();
for (const b of botoes) b.disabled = false;
