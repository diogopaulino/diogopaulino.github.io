/** jornal — a primeira página do dia seguinte e o cartão-postal, desenhados em canvas para baixar. */
import { folgaTempo, relogio } from './missao.js';
import { PREMIO } from './config.js';

const PAPEL = '#e9ddc0', TINTA = '#231a10';

/** Copia o quadro atual em sépia, com grão, cortado na proporção pedida. */
export function foto(fonte, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    const r = Math.max(w / fonte.width, h / fonte.height), sw = w / r, sh = h / r;
    g.drawImage(fonte, (fonte.width - sw) / 2, (fonte.height - sh) / 2, sw, sh, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
        let l = (p[i] * 0.25 + p[i + 1] * 0.5 + p[i + 2] * 0.25) / 255; // chapa da época: quase cega ao vermelho
        const x = (i / 4) % w / w - 0.5, y = Math.floor(i / 4 / w) / h - 0.5;
        l = Math.min(1, Math.max(0, (l - 0.5) * 1.18 + 0.52)) * (1 - 0.75 * (x * x + y * y)) + (Math.random() - 0.5) * 0.075;
        p[i] = 32 + l * 214; p[i + 1] = 22 + l * 204; p[i + 2] = 12 + l * 172;
    }
    g.putImageData(d, 0, 0);
    return c;
}

function colunas(g, texto, x, y, larg, corpo, ate) {
    g.font = `${corpo}px Fraunces, Georgia, serif`;
    g.textAlign = 'left';
    const lh = corpo * 1.32;
    for (const par of texto) {
        let linha = [], ini = true;
        const solta = (fim) => {
            if (y > ate || !linha.length) return;
            const rec = ini ? corpo : 0, t = linha.join(' '), sobra = larg - rec - g.measureText(t).width;
            if (fim || linha.length < 3) g.fillText(t, x + rec, y);
            else { let px = x + rec; const e = sobra / (linha.length - 1) + g.measureText(' ').width; for (const p of linha) { g.fillText(p, px, y); px += g.measureText(p).width + e; } }
            y += lh; ini = false; linha = [];
        };
        for (const p of par.split(' ')) { if (g.measureText([...linha, p].join(' ')).width > larg - (ini ? corpo : 0)) solta(false); linha.push(p); }
        solta(true);
    }
    return y;
}

export async function jornal({ fim, t, tTorre, minTorre, lastro, foto: f }) {
    await Promise.all(['700 80px Fraunces', '400 20px Fraunces'].map((x) => document.fonts.load(x).catch(() => 0)));
    const W = 1000, H = 1400, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = PAPEL; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '90,62,28' : '255,250,232'},${Math.random() * 0.07})`; g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 3, 1); }
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.78); v.addColorStop(0, 'rgba(120,82,34,0)'); v.addColorStop(1, 'rgba(110,72,28,.34)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
    g.fillStyle = g.strokeStyle = TINTA;
    const linha = (y, e = 2) => { g.lineWidth = e; g.beginPath(); g.moveTo(50, y); g.lineTo(W - 50, y); g.stroke(); };
    const meio = (s, y, font) => { g.font = font; g.textAlign = 'center'; g.fillText(s, W / 2, y); };
    meio('O Correio dos Ares', 118, '700 82px Fraunces, Georgia, serif');
    linha(142, 4); linha(149, 1);
    g.font = '19px Fraunces, Georgia, serif'; g.textAlign = 'left'; g.fillText('Paris, domingo, 20 de outubro de 1901', 52, 174); g.textAlign = 'right'; g.fillText('Edição imaginária · 5 cêntimos', W - 52, 174);
    linha(188, 1);
    const venceu = fim === 'premio', dif = Math.round(t - PREMIO.dele);
    const manchete = venceu ? ['A Torre contornada', 'em ' + relogio(t) + '!'] : fim === 'tarde' ? ['Contornou a Torre,', 'perdeu o relógio'] : fim === 'torre' ? ['A seda se rasga', 'no céu de Paris'] : ['O balão desce', 'sobre os telhados'];
    manchete.forEach((s, i) => meio(s, 266 + i * 70, '700 72px Fraunces, Georgia, serif'));
    const sub = venceu ? (dif < 0 ? `${folgaTempo(-dif)} mais rápido que o voo real de Santos-Dumont` : `${folgaTempo(dif)} a mais que o voo real, e ainda dentro do prazo`) : fim === 'tarde' ? `${relogio(t)} no cronômetro. O limite era de trinta minutos` : 'O piloto está ileso e já fala em construir outro';
    meio(sub, 382, 'italic 27px Fraunces, Georgia, serif');
    linha(404, 1);
    if (f) { g.drawImage(f, 50, 424, 900, 506); g.lineWidth = 2; g.strokeRect(50, 424, 900, 506); }
    g.font = 'italic 19px Fraunces, Georgia, serif'; g.textAlign = 'left'; g.fillText('O dirigível Nº 6 no seu voo, em chapa do nosso fotógrafo.', 52, 956);
    linha(972, 1);
    const a = venceu
        ? [`O Sr. Santos-Dumont partiu do parque do Aéro-Club, em Saint-Cloud, e contornou a Torre Eiffel ${tTorre ? 'aos ' + relogio(tTorre) : ''} de voo${isFinite(minTorre) && minTorre < 400 ? `, a ${Math.max(4, Math.round(minTorre))} metros do ferro` : ''}.`, 'Na volta, contra o vento, o motor falhou duas vezes. O piloto largou o leme, acertou a mistura e a máquina respondeu. A multidão, que aplaudia, passou a gritar.', `Restavam ${Math.round(lastro)} quilos de lastro quando o cabo tocou a grama.`]
        : fim === 'tarde'
            ? ['O contorno foi perfeito. A volta, não. O vento de sudoeste segurou o balão, e o cronômetro da comissão passou dos trinta minutos.', 'O piloto não se abalou. Pediu mais hidrogênio e perguntou a previsão para amanhã.']
            : ['O balão murchou em pleno voo e desceu sobre a cidade. Os bombeiros de Passy, já com prática, trouxeram a corda.', 'O piloto agradeceu, pediu um café e passou as medidas do próximo balão.'];
    const b = ['O voo verdadeiro foi ontem: 29 minutos e 31 segundos entre a largada e a passagem sobre a linha.', 'Parte da comissão alegou que a corda só foi agarrada aos 30 minutos e 40 segundos. O prêmio saiu mesmo assim, dias depois.', 'Dos 125 mil francos, 75 mil foram para os pobres de Paris. O restante, para os que trabalharam com ele.'];
    g.fillStyle = TINTA;
    g.font = '700 25px Fraunces, Georgia, serif'; g.fillText('O seu voo', 52, 1010); g.fillText('O voo dele', 522, 1010);
    colunas(g, a, 52, 1044, 426, 22, 1310); colunas(g, b, 522, 1044, 426, 22, 1310);
    g.lineWidth = 1; g.beginPath(); g.moveTo(500, 990); g.lineTo(500, 1310); g.stroke();
    linha(1334, 1);
    meio('Jornal fictício · Santos-Dumont, um lab de Diogo Paulino · diogopaulino.com.br/labs/santos-dumont', 1362, '17px Fraunces, Georgia, serif');
    return c;
}

export async function postal(fonte, legenda) {
    const f = foto(fonte, 1420, 830); // antes de qualquer espera: o canvas WebGL se apaga depois do quadro
    await document.fonts.load('italic 40px Fraunces').catch(() => 0);
    const c = document.createElement('canvas');
    c.width = 1500; c.height = 1000;
    const g = c.getContext('2d');
    g.fillStyle = '#efe6cf'; g.fillRect(0, 0, 1500, 1000);
    g.drawImage(f, 40, 40);
    g.fillStyle = TINTA; g.font = 'italic 40px Fraunces, Georgia, serif'; g.fillText(legenda, 48, 938);
    g.textAlign = 'right'; g.font = '22px Fraunces, Georgia, serif'; g.fillText('Lembrança de Paris · diogopaulino.com.br', 1454, 936);
    return c;
}

export function baixa(canvas, nome) {
    canvas.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, nome.endsWith('.png') ? 'image/png' : 'image/jpeg', 0.92);
}
