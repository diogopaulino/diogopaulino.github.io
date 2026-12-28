// Som do aparelho: duas vozes quadradas, uma triangular no baixo e ruído, sobre o LabAudio (mudo e volume são dele).
const audio = () => globalThis.LabAudio;
const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function nota(n) {
    const [, l, s, o] = n.match(/^([A-G])([#b]?)(\d)$/);
    return 440 * 2 ** ((BASE[l] + (s === '#' ? 1 : s === 'b' ? -1 : 0) + (o - 4) * 12 - 9) / 12);
}

/** "E5:2 B4 R:4" vira [{ em, freq, dura }]. O número é a duração em semicolcheias; R é pausa. */
function voz(texto) {
    let em = 0;
    const notas = [];
    for (const parte of texto.trim().split(/\s+/)) {
        const [n, t = 1] = parte.split(':');
        if (n !== 'R') notas.push({ em, freq: nota(n), dura: +t });
        em += +t;
    }
    return { notas, fim: em };
}

const EFEITOS = {
    cursor: a => a.tone({ freq: 520, duration: .04, gain: .07 }),
    escolhe: a => a.sequence([660, 880], { step: .05, duration: .08, gain: .08 }),
    comeca: a => a.sequence([392, 523, 659, 784], { step: .08, duration: .12, gain: .11 }),
    pausa: a => a.sequence([880, 1175, 880], { step: .06, duration: .07, gain: .08 }),
    // O aviso de ligar: a nota curta e a longa uma oitava acima.
    ligar: a => { a.tone({ freq: 1047, duration: .09, gain: .13 }); a.tone({ freq: 2093, duration: .95, gain: .13, delay: .085 }); },
    chave: a => { a.noise({ duration: .03, gain: .3, filter: 3400 }); a.noise({ duration: .02, gain: .16, filter: 5200, delay: .045 }); },
    encaixa: a => { a.noise({ duration: .16, gain: .06, filter: 1500 }); a.noise({ duration: .05, gain: .5, filter: 900, delay: .15 }); a.tone({ freq: 130, slideTo: 70, duration: .07, type: 'triangle', gain: .3, delay: .15 }); },
    solta: a => { a.noise({ duration: .06, gain: .3, filter: 1300 }); a.noise({ duration: .18, gain: .06, filter: 2200, delay: .05 }); },
    botao: a => a.noise({ duration: .016, gain: .05, filter: 2600 }),
    gira: a => a.noise({ duration: .34, gain: .035, filter: 700 }),
    pancada: a => { a.tone({ freq: 110, slideTo: 60, duration: .07, type: 'triangle', gain: .22 }); a.noise({ duration: .04, gain: .1, filter: 500 }); },
    sopro: a => { a.noise({ duration: .55, gain: .16, filter: 2400, type: 'bandpass' }); a.noise({ duration: .4, gain: .05, filter: 6000, type: 'highpass', delay: .05 }); },
    fim: a => a.sequence([440, 349, 262, 175], { step: .12, duration: .18, type: 'sawtooth', gain: .07 }),
    vitoria: a => a.sequence([523, 659, 784, 1047, 784, 1047], { step: .1, duration: .16, gain: .11 }),

    move: a => a.tone({ freq: 220, duration: .03, gain: .05 }),
    gira1: a => a.tone({ freq: 440, duration: .05, gain: .07 }),
    chute: a => a.tone({ freq: 520, slideTo: 640, duration: .06, gain: .07 }),
    guarda: a => a.tone({ freq: 330, slideTo: 495, duration: .08, type: 'triangle', gain: .12 }),
    trava: a => a.noise({ duration: .07, gain: .1, filter: 900 }),
    derruba: a => { a.tone({ freq: 520, slideTo: 120, duration: .12, gain: .09 }); a.noise({ duration: .09, gain: .09, filter: 600 }); },
    linha: a => a.sequence([523, 659, 784], { step: .05, duration: .09, gain: .11 }),
    quatro: a => a.sequence([523, 659, 784, 1047, 1319], { step: .06, duration: .14, gain: .12 }),
    tspin: a => a.sequence([392, 587, 784, 1175], { step: .05, duration: .12, type: 'triangle', gain: .15 }),
    combo: (a, n) => a.tone({ freq: 660 * 2 ** (Math.min(n, 12) / 12), duration: .08, gain: .08, delay: .12 }),
    nivel: a => a.sequence([784, 988, 1175], { step: .05, duration: .1, gain: .1 }),

    come: a => a.sequence([660, 990], { step: .055, duration: .07, gain: .08 }),
    vira: a => a.tone({ freq: 320, duration: .03, gain: .03 }),
    rebate: a => a.tone({ freq: 330, duration: .04, gain: .07 }),
    tijolo: (a, n = 0) => a.tone({ freq: 494 * 2 ** (Math.min(n, 14) / 12), duration: .05, gain: .08 }),
    metal: a => a.tone({ freq: 1400, slideTo: 1100, duration: .05, gain: .05 }),
    item: a => a.sequence([523, 784, 1047], { step: .045, duration: .08, gain: .09 }),
    tiro: a => a.tone({ freq: 1200, slideTo: 260, duration: .13, gain: .06 }),
    explode: a => { a.noise({ duration: .26, gain: .18, filter: 1100 }); a.tone({ freq: 160, slideTo: 40, duration: .22, gain: .07 }); },
    marcha: (a, n) => a.tone({ freq: [98, 87, 82, 73][n], duration: .07, gain: .11 }),
    bonus: a => a.tone({ freq: 720, slideTo: 1080, duration: .09, gain: .035 }),
    ponto: (a, n) => a.tone({ freq: n ? 392 : 294, duration: .045, gain: .05 }),
    forca: a => a.sequence([262, 330, 392, 523], { step: .05, duration: .08, type: 'triangle', gain: .14 }),
    devora: a => a.tone({ freq: 220, slideTo: 1320, duration: .28, gain: .09 }),
    perde: a => { for (let i = 0; i < 7; i++) a.tone({ freq: 740 * .86 ** i, slideTo: 500 * .86 ** i, duration: .1, gain: .09, delay: i * .1 }); },
    pulo: a => a.tone({ freq: 240, slideTo: 620, duration: .16, gain: .06 }),
    pisa: a => { a.tone({ freq: 420, slideTo: 130, duration: .1, gain: .1 }); a.noise({ duration: .05, gain: .08, filter: 1600 }); },
    moeda: a => a.sequence([988, 1319], { step: .06, duration: .12, gain: .07 }),
    mola: a => a.tone({ freq: 180, slideTo: 900, duration: .22, gain: .08 }),
    bate: a => { a.noise({ duration: .22, gain: .2, filter: 700 }); a.tone({ freq: 90, slideTo: 45, duration: .2, type: 'sawtooth', gain: .1 }); },
    passa: a => a.tone({ freq: 640, slideTo: 330, duration: .14, gain: .05 }),
    largada: (a, n) => a.tone({ freq: n ? 1047 : 523, duration: n ? .5 : .16, gain: .1 }),
    motor: (a, n) => a.tone({ freq: 48 + n * 120, duration: .07, type: 'sawtooth', gain: .018, attack: .012 })
};

export function toca(nome, extra) {
    const a = audio();
    if (a && !a.isMuted()) EFEITOS[nome]?.(a, extra);
}

/** Trilha em laço. As notas entram 120 ms antes do tempo, então um quadro atrasado não desafina o ritmo. */
export class Trilha {
    constructor() { this.faixa = null; this.volume = 1; }

    toca(faixa) {
        if (this.faixa === faixa) return;
        this.faixa = faixa;
        if (!faixa) return;
        faixa.prontas ||= faixa.vozes.map(v => ({ ...v, ...voz(v.notas) }));
        this.cursores = faixa.prontas.map(() => 0);
        this.volta = 0;
        this.inicio = performance.now() + 60;
    }

    para() { this.faixa = null; }

    atualiza(agora) {
        const a = audio(), f = this.faixa;
        if (!f || !a) return;
        const passo = 60000 / f.bpm / 4, total = Math.max(...f.prontas.map(v => v.fim)) * passo;
        // Aba parada ou máquina lenta: recomeça do ponto atual em vez de despejar as notas perdidas.
        if (agora - this.inicio > total + 400) { this.inicio = agora; this.cursores.fill(0); }
        let faltam = false;
        f.prontas.forEach((v, i) => {
            while (this.cursores[i] < v.notas.length) {
                const n = v.notas[this.cursores[i]], em = this.inicio + n.em * passo;
                if (em > agora + 120) { faltam = true; return; }
                this.cursores[i]++;
                if (em < agora - 80 || !this.volume || a.isMuted()) continue;
                const delay = Math.max(0, (em - agora) / 1000);
                if (v.tipo === 'noise') a.noise({ duration: .04, gain: (v.ganho || .05) * this.volume, filter: n.freq * 8, type: 'highpass', delay });
                else a.tone({ freq: n.freq, duration: Math.max(.05, n.dura * passo / 1000 * (v.corta || .8)), type: v.tipo || 'square', gain: (v.ganho || .035) * this.volume, delay });
            }
        });
        if (!faltam && agora >= this.inicio + total - 120) { this.inicio += total; this.cursores.fill(0); }
    }
}
