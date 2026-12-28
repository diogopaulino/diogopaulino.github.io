// Catálogo de pedais e amplificadores: a mesma lista alimenta o motor e a tela.
//
// Controle: [id, rótulo, padrão, opções]. Sem opções, é um botão de 0 a 1.
//   steps  chave com posições nomeadas (o valor é o índice)
//   min, max, unit, log   botão com unidade própria
//   kind   'slide' (deslizador) ou 'treadle' (pedal de expressão)

import * as drive from './drive.js';
import * as tone from './tone.js';
import * as space from './space.js';

const knob = (id, label, value = .5, extra = {}) => ({ id, label, value, ...extra });
const pick = (id, label, steps, value = 0) => ({ id, label, value, steps });
const time = value => knob('time', 'Tempo', value, { min: 40, max: 1600, unit: 'ms', log: true, tap: true });

export const PEDALS = {
    // Dinâmica e filtro
    afinador: { name: 'Afinador', kind: 'Afinação cromática', group: 'Dinâmica', make: tone.Mudo, about: 'Mostra a nota e quantos centésimos faltam. Com Mudo ligado, você afina em silêncio.', params: [pick('mute', 'Mudo', ['Não', 'Sim'], 1)] },
    portao: { name: 'Portão', kind: 'Portão de ruído', group: 'Dinâmica', make: tone.Portao, about: 'Fecha o som entre as notas. O detector ouve o instrumento limpo, então funciona mesmo depois de muita distorção.', params: [knob('thresh', 'Limiar', .35), knob('release', 'Soltura', .4), knob('depth', 'Corte', .8)] },
    aperto: { name: 'Aperto', kind: 'Compressor', group: 'Dinâmica', make: tone.Aperto, about: 'Compressor de transcondutância: segura o ataque e estica a sustentação. Em Mistura, o sinal seco volta por baixo.', params: [knob('sustain', 'Sustenta', .45), knob('attack', 'Ataque', .35), knob('level', 'Nível', .7), knob('blend', 'Mistura', .85)] },
    regua: { name: 'Régua', kind: 'Equalizador de 8 bandas', group: 'Dinâmica', make: tone.Regua, wide: true, about: 'Oito bandas de 63 Hz a 8 kHz, com 15 dB para cada lado. Serve para guitarra e baixo.', params: [...[63, 125, 250, 500, '1k', '2k', '4k', '8k'].map((f, i) => knob('b' + i, String(f), .5, { kind: 'slide', db: 15 })), knob('level', 'Nível', .5, { kind: 'slide', db: 15 })] },
    uaua: { name: 'Uauá', kind: 'Wah', group: 'Filtro', make: tone.Uaua, about: 'Ressonância que vai de 380 Hz a 2,3 kHz. Arraste a base para pisar, ou ligue o modo automático.', params: [knob('pedal', 'Pedal', .45, { kind: 'treadle' }), knob('q', 'Bico', .5), knob('rate', 'Giro', .35), knob('level', 'Nível', .5), pick('auto', 'Modo', ['Pé', 'Auto'])] },
    boca: { name: 'Boca', kind: 'Filtro de envelope', group: 'Filtro', make: tone.Boca, about: 'Quanto mais forte o toque, mais o filtro abre. No baixo, é o som de funk na hora.', params: [knob('sens', 'Sensib.', .5), knob('range', 'Faixa', .4), knob('q', 'Bico', .45), knob('decay', 'Queda', .3), knob('mix', 'Mistura', .9), pick('dir', 'Sentido', ['Abre', 'Fecha'])] },
    porao: { name: 'Porão', kind: 'Oitavador', group: 'Filtro', make: tone.Porao, about: 'Divisor analógico: uma e duas oitavas abaixo, com o timbre do próprio instrumento. Toque uma nota por vez.', params: [knob('dry', 'Direto', .75), knob('oct1', '−1 oit.', .6), knob('oct2', '−2 oit.', .2), knob('range', 'Faixa', .5)] },
    salto: { name: 'Salto', kind: 'Mudança de altura', group: 'Filtro', make: tone.Salto, about: 'Leva a nota até duas oitavas. O pedal faz a varredura entre a nota original e o intervalo.', params: [knob('pedal', 'Pedal', 1, { kind: 'treadle' }), knob('interval', 'Intervalo', 12, { min: -24, max: 24, unit: 'st', round: true }), knob('mix', 'Mistura', 1)] },
    // Ganho
    empurrao: { name: 'Empurrão', kind: 'Reforço', group: 'Ganho', make: drive.Empurrao, about: 'Até 24 dB para empurrar o amplificador. Em Agudo, vira o reforço de germânio dos anos 60.', params: [knob('gain', 'Força', .4), knob('tone', 'Tom', .5), pick('mode', 'Tipo', ['Limpo', 'Agudo'])] },
    jade: { name: 'Jade', kind: 'Overdrive', group: 'Ganho', make: drive.Jade, about: 'Diodos na realimentação do op-amp: médios em 720 Hz, grave firme e o toque limpo por baixo da saturação.', params: [knob('drive', 'Ganho', .5), knob('tone', 'Tom', .5), knob('level', 'Nível', .7)] },
    ouro: { name: 'Ouro Velho', kind: 'Overdrive transparente', group: 'Ganho', make: drive.Ouro, about: 'Soma o sinal limpo a um recorte de germânio. Com ganho baixo, é um reforço que mantém a cara da guitarra.', params: [knob('drive', 'Ganho', .4), knob('tone', 'Agudo', .5), knob('level', 'Nível', .6)] },
    tangerina: { name: 'Tangerina', kind: 'Distorção', group: 'Ganho', make: drive.Tangerina, about: 'Transistor, op-amp e diodos para o terra. Áspera e direta, com o tom que cava os médios.', params: [knob('drive', 'Ganho', .55), knob('tone', 'Tom', .4), knob('level', 'Nível', .55)] },
    ratazana: { name: 'Ratazana', kind: 'Distorção', group: 'Ganho', make: drive.Ratazana, about: 'O op-amp é lento de propósito: com ganho alto, ele arredonda o ataque antes do recorte.', params: [knob('drive', 'Ganho', .55), knob('filter', 'Filtro', .4), knob('level', 'Nível', .55)] },
    poeira: { name: 'Poeira', kind: 'Fuzz', group: 'Ganho', make: drive.Poeira, about: 'Fuzz de dois transistores. Baixe o volume da guitarra e ele limpa quase por completo.', params: [knob('drive', 'Fuzz', .8), knob('bias', 'Polariz.', .5), knob('level', 'Nível', .6), pick('type', 'Transistor', ['Germânio', 'Silício'])] },
    muralha: { name: 'Muralha', kind: 'Fuzz', group: 'Ganho', make: drive.Muralha, about: 'Quatro transistores e dois pares de diodos. Sustentação longa e médios cavados.', params: [knob('drive', 'Sustenta', .6), knob('tone', 'Tom', .45), knob('level', 'Nível', .5), pick('mid', 'Médios', ['Cavado', 'Cheio'])] },
    serrote: { name: 'Serrote', kind: 'Distorção sueca', group: 'Ganho', make: drive.Serrote, about: 'Ganho extremo com reforço em 90 Hz e 1 kHz. Tudo no máximo é o som do metal de Estocolmo.', params: [knob('drive', 'Ganho', .8), knob('low', 'Grave', .8), knob('high', 'Agudo', .8), knob('level', 'Nível', .5)] },
    trovao: { name: 'Trovão', kind: 'Pré de baixo', group: 'Ganho', make: drive.Trovao, about: 'Satura os médios e agudos e soma o grave limpo de volta. Funciona direto na mesa ou antes do amplificador.', params: [knob('drive', 'Ganho', .4), knob('blend', 'Mistura', .7), knob('low', 'Grave', .55), knob('high', 'Agudo', .5), knob('pres', 'Presença', .45), knob('level', 'Nível', .6)] },
    // Modulação
    orbita: { name: 'Órbita', kind: 'Phaser', group: 'Modulação', make: space.Orbita, about: 'De quatro a oito estágios girando a fase. Com ressonância alta, os entalhes assobiam.', params: [knob('rate', 'Giro', .3), knob('depth', 'Fundo', .8), knob('res', 'Resson.', .25), knob('mix', 'Mistura', .9), pick('stages', 'Estágios', ['4', '6', '8'])] },
    mare: { name: 'Maré', kind: 'Vibe', group: 'Modulação', make: space.Mare, about: 'Uma lâmpada pulsando sobre quatro fotocélulas. O giro é irregular, como no original.', params: [knob('rate', 'Giro', .4), knob('depth', 'Fundo', .8), knob('level', 'Nível', .5), pick('mode', 'Modo', ['Chorus', 'Vibrato'])] },
    coral: { name: 'Coral', kind: 'Chorus', group: 'Modulação', make: space.Coral, about: 'Linha de baldes (BBD) com filtro. No modo Trio, três vozes defasadas abrem o estéreo.', params: [knob('rate', 'Giro', .35), knob('depth', 'Fundo', .5), knob('mix', 'Mistura', .7), pick('mode', 'Vozes', ['Uma', 'Trio'])] },
    jato: { name: 'Jato', kind: 'Flanger', group: 'Modulação', make: space.Jato, about: 'Atraso de meio a nove milissegundos com realimentação positiva ou negativa.', params: [knob('rate', 'Giro', .25), knob('manual', 'Manual', .5), knob('depth', 'Fundo', .75), knob('regen', 'Realim.', .78), knob('mix', 'Mistura', .8)] },
    pulso: { name: 'Pulso', kind: 'Trêmulo', group: 'Modulação', make: space.Pulso, about: 'Válvula, fotocélula ou harmônico, que alterna graves e agudos.', params: [knob('rate', 'Giro', .5), knob('depth', 'Fundo', .6), knob('level', 'Nível', .5), pick('mode', 'Onda', ['Válvula', 'Célula', 'Harmôn.']), pick('pan', 'Saída', ['Mono', 'Estéreo'])] },
    ciranda: { name: 'Ciranda', kind: 'Caixa giratória', group: 'Modulação', make: space.Ciranda, about: 'Corneta e tambor girando, com o tempo real de acelerar e frear.', params: [knob('depth', 'Fundo', .8), knob('drive', 'Válvula', .2), knob('mix', 'Mistura', 1), pick('speed', 'Rotação', ['Lenta', 'Rápida'])] },
    // Espaço
    balde: { name: 'Balde', kind: 'Eco analógico', group: 'Espaço', make: space.Balde, about: 'Cada repetição sai mais escura e mais suja. Passando do meio em Repete, ele começa a se alimentar sozinho.', params: [time(340), knob('repeat', 'Repete', .4), knob('mix', 'Mistura', .4), knob('mod', 'Balanço', .2)] },
    fita: { name: 'Fita', kind: 'Eco de fita', group: 'Espaço', make: space.Fita, about: 'Saturação magnética, flutuação do motor e até três cabeças de leitura.', params: [time(420), knob('repeat', 'Repete', .38), knob('mix', 'Mistura', .35), knob('mod', 'Flutua', .35), knob('age', 'Desgaste', .4), pick('heads', 'Cabeças', ['1', '2', '3'])] },
    espelho: { name: 'Espelho', kind: 'Eco digital', group: 'Espaço', make: space.Espelho, about: 'Repetições limpas, com pingue-pongue entre os lados.', params: [time(480), knob('repeat', 'Repete', .4), knob('mix', 'Mistura', .3), knob('tone', 'Tom', .7), knob('mod', 'Balanço', .1), pick('pong', 'Lados', ['Igual', 'Alterna'], 1)] },
    mola: { name: 'Mola', kind: 'Reverb de molas', group: 'Espaço', make: space.Mola, about: 'Três molas com dispersão: os agudos chegam depois dos graves, e a pancada estala.', params: [knob('dwell', 'Batida', .4), knob('decay', 'Cauda', .5), knob('tone', 'Tom', .5), knob('mix', 'Mistura', .35)] },
    catedral: { name: 'Catedral', kind: 'Reverb', group: 'Espaço', make: space.Catedral, about: 'Quatro ambientes: sala, placa, salão e catedral.', params: [knob('decay', 'Cauda', .45), knob('tone', 'Tom', .55), knob('pre', 'Atraso', .1), knob('mix', 'Mistura', .4), pick('room', 'Lugar', ['Sala', 'Placa', 'Salão', 'Catedral'], 1)] },
    aurora: { name: 'Aurora', kind: 'Reverb com oitava', group: 'Espaço', make: space.Aurora, about: 'A cauda volta uma oitava ou uma quinta acima e se empilha. Entrada suaviza o ataque.', params: [knob('decay', 'Cauda', .5), knob('shimmer', 'Brilho', .6), knob('tone', 'Tom', .6), knob('swell', 'Entrada', .2), knob('mix', 'Mistura', .5), pick('interval', 'Volta', ['Oitava', 'Quinta'])] }
};

const MASTER = [knob('master', 'Mestre', .5), knob('level', 'Saída', .6)];
const EQ3 = (t = .5, m = .5, b = .5) => [knob('bass', 'Grave', b), knob('mid', 'Médio', m), knob('treble', 'Agudo', t)];
export const AMPS = {
    cristal: { name: 'Cristal 65', kind: 'Limpo americano', cab: '2x12-aberta', about: 'Dois triodos e 6L6 com muita folga. Limpo brilhante e fundo, médios cavados. Só quebra perto do 7.', params: [knob('gain', 'Volume', .45), ...EQ3(.55, .5, .45), knob('presence', 'Presença', .3), ...MASTER, pick('bright', 'Brilho', ['Não', 'Sim'], 1), knob('sag', 'Fonte', .3)] },
    palha: { name: 'Palha 15', kind: 'Tweed', cab: '1x12-aberta', about: '6V6 e retificadora a válvula. A fonte cede no ataque e volta devagar: o amplificador respira com a mão.', params: [knob('gain', 'Volume', .55), ...EQ3(.5, .6, .4), knob('presence', 'Presença', .3), ...MASTER, pick('bright', 'Brilho', ['Não', 'Sim']), knob('sag', 'Fonte', .65)] },
    sino: { name: 'Sino 30', kind: 'Britânico classe A', cab: '2x12-azul', about: 'Quatro EL84 sem realimentação negativa. O agudo salta e a saturação chega cedo.', params: [knob('gain', 'Volume', .5), ...EQ3(.55, .5, .4), ...MASTER, pick('bright', 'Brilho', ['Não', 'Sim'], 1), knob('sag', 'Fonte', .5)] },
    brado: { name: 'Brado 100', kind: 'Britânico de rock', cab: '4x12-verde', about: 'Catodo frio no segundo estágio e EL34 na saída. O médio que fura qualquer mixagem.', params: [knob('gain', 'Ganho', .6), ...EQ3(.6, .6, .5), knob('presence', 'Presença', .5), ...MASTER, pick('bright', 'Brilho', ['Não', 'Sim'], 1), knob('sag', 'Fonte', .4)] },
    fornalha: { name: 'Fornalha', kind: 'Alto ganho moderno', cab: '4x12-trinta', about: 'Quatro estágios em cascata e um recorte frio no meio. Aperto tira o grave antes da distorção.', params: [knob('gain', 'Ganho', .5), ...EQ3(.55, .45, .5), knob('presence', 'Presença', .5), knob('depth', 'Resson.', .45), ...MASTER, pick('tight', 'Aperto', ['Não', 'Sim'], 1), knob('sag', 'Fonte', .25)] },
    geladeira: { name: 'Geladeira', kind: 'Baixo valvulado', cab: '8x10', about: 'Seis válvulas 6550 e 300 watts. Grave redondo que rosna quando empurrado.', params: [knob('gain', 'Ganho', .5), ...EQ3(.5, .55, .55), knob('voice', 'Médio em', .25, { format: v => ['220 Hz', '450 Hz', '800 Hz', '1,6 kHz', '3 kHz'][Math.round(v * 4)] }), ...MASTER, knob('sag', 'Fonte', .3)] },
    cais: { name: 'Cais 800', kind: 'Baixo moderno', cab: '4x10', about: 'Transistor, rápido e limpo, com quatro bandas de equalização.', params: [knob('gain', 'Ganho', .5), knob('bass', 'Grave', .55), knob('mid', 'Méd. grave', .45), knob('presence', 'Méd. agudo', .5), knob('voice', 'Médio em', .4, { format: v => Math.round(500 * Math.pow(8, v)) + ' Hz' }), knob('treble', 'Agudo', .5), ...MASTER] },
    varanda: { name: 'Varanda', kind: 'Pré acústico', cab: 'direto', about: 'Transparente, para violão. Com captador de rastilho, use uma IR de corpo em vez de caixa.', params: [knob('gain', 'Ganho', .5), ...EQ3(.5, .45, .5), knob('voice', 'Médio em', .4, { format: v => Math.round(400 * Math.pow(6, v)) + ' Hz' }), knob('presence', 'Presença', .5), ...MASTER] }
};

export const defaults = spec => Object.fromEntries(spec.params.map(p => [p.id, p.value]));

// Posição do botão (0 a 1) ↔ valor.
export const toKnob = (p, v) => p.steps ? v / (p.steps.length - 1) : p.min === undefined ? v : p.log ? Math.log(v / p.min) / Math.log(p.max / p.min) : (v - p.min) / (p.max - p.min);
export const fromKnob = (p, t) => {
    t = Math.min(1, Math.max(0, t));
    if (p.steps) return Math.round(t * (p.steps.length - 1));
    if (p.min === undefined) return t;
    const v = p.log ? p.min * Math.pow(p.max / p.min, t) : p.min + (p.max - p.min) * t;
    return p.round ? Math.round(v) : v;
};
export const show = (p, v) => {
    if (p.steps) return p.steps[Math.round(v)];
    if (p.format) return p.format(v);
    if (p.db) { const d = (v - .5) * 2 * p.db; return (d > .05 ? '+' : d < -.05 ? '−' : '') + Math.abs(d).toFixed(1).replace('.', ',') + ' dB'; }
    if (p.unit === 'ms') return Math.round(v) + ' ms';
    if (p.unit === 'st') return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' st';
    return (v * 10).toFixed(1).replace('.', ',');
};
