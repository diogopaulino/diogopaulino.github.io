/** Gladiador · tela do ludus: carreira, jogos do dia, arena livre, treino e resultado. Regras em carreira.js. */
import { ATRIBUTOS, cura, custo, jogosDoDia, LIBERA, LUTAS, multiplica, NIVEIS, pontos, sequencia, SOBRE, TRAJES } from './carreira.js';
import { numeroDoDia } from './calculo.js';
import { html } from './folha.js';
import { CURIOSIDADES } from './historia-roma.js';
import { guarda, libera, progresso } from './progresso.js';
import { CLASSES, palmas, premio } from './regras.js';

const CORES = [0x6b2f24, 0x2f4a3a, 0x54492c, 0x3c2c4a, 0x24405a, 0x6a5a20];
const corDe = nome => CORES[[...nome].reduce((a, c) => a + c.charCodeAt(0), 0) % CORES.length];
const estrelas = n => `<span class="palmas" role="img" aria-label="${n} de 3 palmas">${[0, 1, 2].map(i => `<i class="${i < n ? 'cheia' : ''}"></i>`).join('')}</span>`;
const SIMBOLO = {
    murmilo: '<path d="M6 4h12v16H6z"/><path d="M12 4v16M6 12h12"/><circle cx="12" cy="12" r="2"/>',
    tracio: '<path d="M4 20 14 10c2-2 2-4 4-6"/><path d="M6 15l3 3M14 10l4-1"/>',
    reciario: '<path d="M12 21V3M7 4v4c0 2 2 3 5 3s5-1 5-3V4"/><path d="M5 4h4M15 4h4M10 3h4"/>',
    secutor: '<path d="M6 20V11a6 7 0 0 1 12 0v9z"/><circle cx="9.5" cy="12" r="1.2"/><circle cx="14.5" cy="12" r="1.2"/><path d="M12 4v6"/>'
};
const icone = t => `<svg viewBox="0 0 24 24" aria-hidden="true">${SIMBOLO[t]}</svg>`;
const marcas = l => `<dl class="marcas">${l.map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

/** @param luta (dados) => Promise<{ d, desistiu } | null> abre a cena e espera o fim; null se ela não abriu */
export function criaLudus({ folha, luta, despedida }) {
    const livre = { tipo: 'murmilo', rival: 'tracio', nivel: 3, lugar: 'coliseu' };
    let fim = null;
    const aberta = t => progresso().luta >= LIBERA[t];
    const visual = () => {
        const t = TRAJES.find(x => x.id === progresso().traje) || TRAJES[0];
        return t.prata ? { prata: true } : { tecido: t.cor };
    };
    const bolsa = () => { document.getElementById('bolsa').textContent = `${progresso().denarios.toLocaleString('pt-BR')} denários`; };
    const classes = (nome, atual, minha) => `<div class="classes" role="group" aria-label="${nome}">${Object.entries(CLASSES).map(([t, c]) => {
        const sim = !minha || aberta(t);
        return `<button type="button" data-${minha ? 'classe' : 'rival'}="${t}" aria-pressed="${t === atual}"${sim ? '' : ' disabled'}>${icone(t)}<b>${c.nome}</b>${sim ? '' : `<small>Vença ${LIBERA[t]} lutas</small>`}</button>`;
    }).join('')}</div>`;

    /* ---- carreira */
    function carreira(corpo) {
        const p = progresso();
        const q = LUTAS[p.luta];
        corpo.innerHTML = `
            <section class="proxima">
                ${q ? `<p class="onde">${html(q.onde)}, ${q.ano} d.C.</p>
                <h3>${html(q.nome)}, ${CLASSES[q.tipoRival].nome.toLowerCase()}</h3>
                <p>${html(q.diz)}</p>
                ${classes('Lutar como', p.classe, true)}
                <p class="sobre">${SOBRE[p.classe]}</p>
                <button type="button" class="primario" data-luta="${p.luta}">${q.aprende ? 'Começar o treino' : `Lutar contra ${html(q.nome)}`}</button>`
        : `<p class="onde">Anfiteatro Flávio, 80 d.C.</p><h3>Livre</h3>
                <p>Aulo recebeu a rudis, a espada de madeira de quem não precisa mais lutar. Falta se despedir da arena e pegar a estrada para casa.</p>
                <button type="button" class="primario" data-despede>Viver a despedida</button>`}
            </section>
            <ol class="cartel">${LUTAS.map((l, i) => `<li class="${i < p.luta ? 'feita' : i === p.luta ? 'agora' : ''}">
                <b>${html(l.nome)}</b><span>${html(l.onde)}, ${l.ano} d.C.</span>
                ${i < p.luta ? `${estrelas(p.palmas[i] || 1)}<button type="button" data-luta="${i}" aria-label="Repetir a luta contra ${html(l.nome)}">Repetir</button>` : ''}</li>`).join('')}</ol>`;
    }
    async function lutaCarreira(i) {
        const q = LUTAS[i];
        const p = progresso();
        const r = await luta({
            tipo: p.classe, tipoRival: q.tipoRival, nome: q.nome, nivel: q.nivel, lugar: q.lugar, hora: q.hora, treino: multiplica(p.treino),
            visual: visual(), visualRival: { tecido: corDe(q.nome), prata: q.nivel >= 8 }, empate: q.empate, aprende: q.aprende && p.luta === 0, semente: Date.now() % 1e6
        });
        if (!r) return;
        if (r.desistiu) { folha.abre(vista, 'carreira'); return; }
        const d = r.d;
        const venceu = d.vence !== 'rival';
        const n = venceu ? Math.max(1, palmas(d)) : 0;
        const ganho = premio(d, q.nivel, i < p.luta ? 0.5 : 1);
        const nova = venceu && i === p.luta;
        p.denarios += ganho;
        if (venceu) {
            p.vitorias++;
            p.palmas[i] = Math.max(p.palmas[i] || 0, n);
            if (nova) p.luta++;
        }
        const abriu = nova ? Object.keys(LIBERA).find(t => LIBERA[t] === p.luta) : null;
        fim = {
            titulo: d.vence === 'empate' ? 'Empate com honra' : venceu ? 'Vitória' : d.favor >= 50 ? 'Missio' : 'Derrota',
            texto: d.vence === 'empate' ? 'Tito manda entregar a rudis aos dois. Você está livre.'
                : venceu ? (q.aprende ? 'Hermes ri, cospe areia e estende a mão. O lanista vai inscrever você nos próximos jogos.' : `O público pede a missio para ${q.nome}, e ele deixa a arena andando.`)
                    : d.favor >= 50 ? 'Você caiu, mas lutou bem. O público ergueu os panos e pediu a sua dispensa.' : 'O público ficou em silêncio. O lanista pagou o médico e descontou da bolsa.',
            n, ganho, d, curiosidades: nova ? libera(CURIOSIDADES, 2) : [],
            extra: abriu ? `Nova classe liberada: ${CLASSES[abriu].nome}. ${SOBRE[abriu]}` : '',
            botoes: venceu ? [['carreira', p.luta >= LUTAS.length ? 'Ver o que vem depois' : 'Próxima luta'], ['treino', 'Melhorar o treino']] : [[`luta:${i}`, 'Tentar de novo'], ['treino', 'Melhorar o treino']]
        };
        guarda();
        folha.abre(vistaFim);
    }

    /* ---- jogos do dia */
    function dia(corpo) {
        const g = progresso().dia;
        const j = jogosDoDia();
        const hoje = g.numero === j.numero;
        const ontem = new Date();
        ontem.setDate(ontem.getDate() - 1);
        const viva = hoje || g.numero === numeroDoDia(ontem);
        corpo.innerHTML = `
            <section class="proxima">
                <p class="onde">${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                <h3>Três rivais, um só fôlego</h3>
                <p>Hoje todos lutam como ${CLASSES[j.tipo].nome.toLowerCase()}, sem melhorias. O vigor que sobrar de uma luta vai para a próxima. Amanhã o cartaz muda.</p>
                <p class="modo"><b>${j.modo.nome}.</b> ${j.modo.diz}.</p>
                <button type="button" class="primario" data-dia>${hoje ? 'Tentar bater seus pontos' : 'Entrar nos jogos de hoje'}</button>
            </section>
            <div class="lado2">
                ${marcas([['Hoje', hoje ? g.pontos : '0'], ['Recorde', g.recorde], ['Dias seguidos', viva ? g.sequencia : 0]])}
                <ol class="cartel">${j.lutas.map(l => `<li class="agora"><b>${html(l.nome)}</b><span>${CLASSES[l.tipoRival].nome}</span></li>`).join('')}</ol>
            </div>`;
    }
    async function lutaDia() {
        const j = jogosDoDia();
        const feitos = { acertos: 0, aparos: 0, esquivas: 0 };
        let soma = 0;
        let vida = null;
        let vencidas = 0;
        let ultimo = null;
        for (const l of j.lutas) {
            const r = await luta({ ...l, tipo: j.tipo, visual: visual(), visualRival: { tecido: corDe(l.nome) }, treino: {}, vida });
            if (!r && !ultimo) return;
            if (!r || r.desistiu) { if (!ultimo) { folha.abre(vista, 'dia'); return; } break; }
            ultimo = r.d;
            soma += pontos(r.d, l.nivel);
            for (const k in feitos) feitos[k] += r.d.feitos[k];
            if (r.d.vence === 'rival') break;
            vencidas++;
            vida = cura(r.d.A.vida, r.d.A.vidaMax);
        }
        const p = progresso();
        const g = p.dia;
        const primeira = g.numero !== j.numero;
        if (primeira) { g.sequencia = sequencia(g.numero, g.sequencia); g.melhorSequencia = Math.max(g.melhorSequencia, g.sequencia); g.pontos = 0; }
        const novo = soma > g.recorde;
        g.numero = j.numero;
        g.pontos = Math.max(g.pontos, soma);
        g.recorde = Math.max(g.recorde, soma);
        const ganho = primeira ? 30 + vencidas * 40 + Math.min(g.sequencia, 7) * 10 : vencidas * 12;
        p.denarios += ganho;
        fim = {
            titulo: `${soma} pontos`,
            texto: `${vencidas === 3 ? 'Você passou pelos três rivais.' : vencidas ? `Você venceu ${vencidas} de 3.` : 'O primeiro rival levou a melhor.'} ${novo ? 'É o seu novo recorde.' : `Seu recorde é ${g.recorde}.`} ${g.sequencia > 1 ? `São ${g.sequencia} dias seguidos.` : 'Volte amanhã para começar uma sequência.'}`,
            n: vencidas, ganho, d: { favor: ultimo.favor, feitos }, curiosidades: vencidas && primeira ? libera(CURIOSIDADES, 1) : [],
            compartilha: `Gladiador, jogos de ${new Date().toLocaleDateString('pt-BR')}: ${soma} pontos, ${vencidas} de 3 lutas${g.sequencia > 1 ? `, ${g.sequencia} dias seguidos` : ''}.\nhttps://diogopaulino.com.br/labs/gladiador/`,
            botoes: [['lutaDia', 'Tentar de novo'], ['carreira', 'Ir para a carreira']]
        };
        guarda();
        folha.abre(vistaFim);
    }

    /* ---- arena livre e treino */
    function arena(corpo) {
        corpo.innerHTML = `
            <section class="proxima larga">
                <h3>Você</h3>${classes('Sua classe', livre.tipo, true)}
                <h3>Rival</h3>${classes('Classe do rival', livre.rival, false)}
                <label class="nivel" for="nivelLivre">Dificuldade <input id="nivelLivre" type="range" min="0" max="10" step="1" value="${livre.nivel}"><output>${livre.nivel}</output></label>
                <div class="classes dupla" role="group" aria-label="Lugar">${[['coliseu', 'Coliseu', '80 d.C.'], ['forum', 'Arena do Fórum', '65 a.C.']].map(([k, n, a]) => `<button type="button" data-lugar="${k}" aria-pressed="${k === livre.lugar}"><b>${n}</b><small>${a}</small></button>`).join('')}</div>
                <button type="button" class="primario" data-livre>Lutar</button>
            </section>`;
    }
    async function lutaLivre() {
        const nome = ['Aucto', 'Bato', 'Félix', 'Jasão', 'Materno', 'Viator'][Math.floor(Math.random() * 6)];
        const r = await luta({
            tipo: livre.tipo, tipoRival: livre.rival, nome, nivel: livre.nivel, lugar: livre.lugar, treino: multiplica(progresso().treino),
            visual: visual(), visualRival: { tecido: corDe(nome) }, semente: Date.now() % 1e6
        });
        if (!r) return;
        if (r.desistiu) { folha.abre(vista, 'livre'); return; }
        const p = progresso();
        const ganho = premio(r.d, livre.nivel, 0.4);
        const venceu = r.d.vence !== 'rival';
        p.denarios += ganho;
        if (venceu) p.vitorias++;
        fim = {
            titulo: venceu ? 'Vitória' : 'Derrota', texto: venceu ? `${nome} deixa a arena andando.` : `${nome} levou esta.`,
            n: venceu ? Math.max(1, palmas(r.d)) : 0, ganho, d: r.d, curiosidades: [], botoes: [['lutaLivre', 'Lutar de novo'], ['livre', 'Trocar a luta']]
        };
        guarda();
        folha.abre(vistaFim);
    }
    function treino(corpo) {
        const p = progresso();
        const atributo = ([k, a]) => {
            const n = p.treino[k];
            const cheio = n >= NIVEIS;
            return `<li><div><b>${a.nome}</b><span>${a.diz}</span></div>
                <span class="pinos" role="img" aria-label="Nível ${n} de ${NIVEIS}">${Array.from({ length: NIVEIS }, (_, i) => `<i class="${i < n ? 'cheio' : ''}"></i>`).join('')}</span>
                <button type="button" data-treina="${k}"${cheio || custo(n) > p.denarios ? ' disabled' : ''}>${cheio ? 'Completo' : `${custo(n)} denários`}</button></li>`;
        };
        const traje = t => {
            const tem = p.compras.includes(t.id);
            const usa = p.traje === t.id;
            const cor = t.prata ? 'linear-gradient(135deg, #f3f1ea, #8f9092)' : `#${t.cor.toString(16).padStart(6, '0')}`;
            return `<li><div><b><i class="amostra" style="background:${cor}"></i>${t.nome}</b></div>
                <button type="button" data-traje="${t.id}"${usa || !tem && t.preco > p.denarios ? ' disabled' : ''}>${usa ? 'Em uso' : tem ? 'Usar' : `${t.preco} denários`}</button></li>`;
        };
        corpo.innerHTML = `<section><h3>Treino</h3><ul class="atributos">${Object.entries(ATRIBUTOS).map(atributo).join('')}</ul></section>
            <section><h3>Equipamento</h3><ul class="atributos">${TRAJES.map(traje).join('')}</ul></section>`;
    }

    /* ---- resultado */
    const vistaFim = {
        titulo: 'Resultado', abas: [['fim', 'Resultado']],
        desenha(_, corpo) {
            bolsa();
            const f = fim.d.feitos;
            corpo.innerHTML = `
                <section class="resultado">
                    ${estrelas(fim.n)}
                    <h3>${html(fim.titulo)}</h3>
                    <p>${html(fim.texto)}</p>
                    ${marcas([['Denários', `+${fim.ganho}`], ['Golpes certos', f.acertos], ['Aparos', f.aparos], ['Esquivas', f.esquivas], ['Favor', Math.round(fim.d.favor)]])}
                    ${fim.extra ? `<p class="modo">${html(fim.extra)}</p>` : ''}
                    <div class="acoesFim">${fim.botoes.map(([k, n], i) => `<button type="button" class="${i ? 'secundario' : 'primario'}" data-vai="${k}">${html(n)}</button>`).join('')}${fim.compartilha ? '<button type="button" class="secundario" data-compartilha>Compartilhar</button>' : ''}</div>
                    ${fim.curiosidades.map(c => `<aside class="achado"><h4>${html(c.t)}</h4><p>${html(c.x)}</p></aside>`).join('')}
                </section>`;
        },
        toca
    };

    async function compartilha(b) {
        const text = fim.compartilha;
        try {
            if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
            else { await navigator.clipboard.writeText(text); b.textContent = 'Copiado'; }
        } catch (e) { if (e.name !== 'AbortError') b.textContent = 'Não deu para copiar'; }
    }
    function toca(b, corpo) {
        const p = progresso();
        const s = b.dataset;
        if (b.id === 'nivelLivre') { livre.nivel = Number(b.value); corpo.querySelector('output').textContent = b.value; }
        else if (s.luta) lutaCarreira(Number(s.luta));
        else if (s.dia !== undefined) lutaDia();
        else if (s.livre !== undefined) lutaLivre();
        else if (s.despede !== undefined) despedida();
        else if (s.compartilha !== undefined) compartilha(b);
        else if (s.vai) {
            if (s.vai.startsWith('luta:')) lutaCarreira(Number(s.vai.slice(5)));
            else if (s.vai === 'lutaDia') lutaDia();
            else if (s.vai === 'lutaLivre') lutaLivre();
            else folha.abre(vista, s.vai);
        } else if (s.classe) {
            if (corpo.classList.contains('v-livre')) livre.tipo = s.classe;
            else guarda({ classe: s.classe });
            repinta(corpo, `[data-classe="${s.classe}"]`);
        } else if (s.rival) { livre.rival = s.rival; repinta(corpo, `[data-rival="${s.rival}"]`); }
        else if (s.lugar) { livre.lugar = s.lugar; repinta(corpo, `[data-lugar="${s.lugar}"]`); }
        else if (s.treina) {
            const n = p.treino[s.treina];
            if (n >= NIVEIS || custo(n) > p.denarios) return;
            p.denarios -= custo(n);
            p.treino[s.treina] = n + 1;
            guarda();
            repinta(corpo, `[data-treina="${s.treina}"]`);
        } else if (s.traje) {
            const t = TRAJES.find(x => x.id === s.traje);
            if (!p.compras.includes(t.id)) {
                if (t.preco > p.denarios) return;
                p.denarios -= t.preco;
                p.compras.push(t.id);
            }
            guarda({ traje: t.id });
            repinta(corpo, `[data-traje="${s.traje}"]`);
        }
    }
    /** Redesenha a aba sem perder a rolagem nem o foco do teclado. */
    function repinta(corpo, foco) {
        const y = corpo.scrollTop;
        folha.redesenha();
        corpo.scrollTop = y;
        corpo.querySelector(foco)?.focus({ preventScroll: true });
    }

    const vista = {
        titulo: 'Ludus', abas: [['carreira', 'Carreira'], ['dia', 'Jogos do dia'], ['livre', 'Arena livre'], ['treino', 'Treino']],
        desenha(aba, corpo) { bolsa(); ({ carreira, dia, livre: arena, treino })[aba](corpo); },
        toca
    };
    return { abre: aba => folha.abre(vista, aba) };
}
