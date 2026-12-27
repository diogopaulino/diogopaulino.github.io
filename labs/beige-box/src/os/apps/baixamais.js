/**
 * Baixamais: troca de arquivos ponto a ponto.
 *
 * O KB/s mostrado é o real da conexão simulada, mas o relógio dos downloads anda 20× mais
 * rápido (BOOST): um MP3 de 4 MB na discada leva uns 40 s em vez de 14 min. A velocidade
 * máxima de cada arquivo depende das fontes; no máximo 3 baixam ao mesmo tempo.
 */
import { clamp, hgrad, line, rand, rect, rrect, text, TITLE, vgrad } from '../gfx.js?v=1';
import { icon } from '../icons.js?v=1';
import { newText } from '../ui.js?v=1';
import { node } from '../fs.js?v=1';
import { photo } from '../art.js?v=1';
import { TRACKS } from '../../catalog.js?v=1';

const BOOST = 20;
const MB = 1024;
const FILES = [
    ...TRACKS.map((t, i) => ({ n: `${t.artist} - ${t.title} (128kbps).mp3`, kb: Math.round(t.secs * 58), src: 310 - i * 52, t: 'Música', k: 'track', track: t.id })),
    { n: 'Banda Larga - Garagem 04 (AO VIVO salao paroquial).mp3', kb: 5.1 * MB, src: 14, t: 'Música', k: 'bad' },
    { n: 'Static Hearts - Chuva na Antena (karaoke).mp3', kb: 3.9 * MB, src: 41, t: 'Música', k: 'bad' },
    { n: 'foto_da_festa.jpg.exe', kb: 148, src: 2841, t: 'Imagem?', k: 'virus' },
    { n: 'Labirinto_Zero_CRACK_100%_funciona.exe', kb: 312, src: 977, t: 'Programa', k: 'virus' },
    { n: 'O Filme do Ano - DUBLADO (camera no cinema).avi', kb: 698 * MB, src: 88, t: 'Vídeo', k: 'movie' },
    { n: 'video_do_gato_no_ventilador.mpg', kb: 6.4 * MB, src: 203, t: 'Vídeo', k: 'cat' },
    { n: 'praia_do_sonho_1024.jpg', kb: 402, src: 65, t: 'Imagem', k: 'img', ph: 'praia' },
    { n: 'por_do_sol_com_antenas.jpg', kb: 377, src: 22, t: 'Imagem', k: 'img', ph: 'antena' },
    { n: 'como_beijar_bem_GUIA_COMPLETO.txt', kb: 11, src: 1204, t: 'Texto', k: 'txt', body: 'COMO BEIJAR BEM - GUIA COMPLETO\npor: Mestre_do_Amor_87\n\n1. escove os dentes\n2. respire pelo nariz\n3. feche os olhos (mas não antes de mirar)\n4. se usar óculos, incline para o lado contrário\n5. não estude por arquivo de texto\n\nMande para 10 amigos.' },
    { n: 'respostas_livro_matematica_8a_serie.txt', kb: 24, src: 356, t: 'Texto', k: 'txt', body: 'RESPOSTAS - LIVRO DE MATEMÁTICA 8ª SÉRIE\n\ncap 1: 42\ncap 2: x = 3 (ou -3)\ncap 3: a professora disse que não precisa\ncap 4: "resposta pessoal"\ncap 5: 42 de novo\n\nobs: nao garanto a 4' },
    { n: 'emulador_de_tudo_v0.1.zip', kb: 1.7 * MB, src: 73, t: 'Programa', k: 'zip' }
];
const ICON = { 'Música': 'mp3', 'Vídeo': 'viewer', 'Imagem': 'img', 'Imagem?': 'img', 'Texto': 'txt', 'Programa': 'exe' };
const size = (kb) => (kb >= MB ? `${(kb / MB).toFixed(1).replace('.', ',')} MB` : `${Math.round(kb)} KB`);

const Q = { jobs: [], up: 0 }; // sobrevive ao fechamento da janela

export function openBaixa(os) {
    return os.single('baixa', () => {
        const S = { tab: 0, q: newText(), res: null, busy: 0, sel: -1, sc: {}, sc2: {} };
        const search = () => {
            if (!os.net.online) return void offline();
            S.busy = 1.6;
            S.res = [];
            S.sel = -1;
        };
        const offline = () => os.alert({ title: 'Baixamais', text: 'Você não está conectado à internet.\nO Baixamais precisa de outras pessoas. Todos precisamos.', icon: 'error', owner: win, buttons: ['Conectar', 'Cancelar'], cb: (i) => i || os.open('connect') });
        const results = () => {
            const w = S.q.v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).filter(Boolean);
            const nn = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const hit = FILES.filter((f) => !w.length || w.some((k) => nn(f.n).includes(k)));
            const term = S.q.v.trim();
            const fake = term ? [
                { n: `${term} - completo - HQ - sem virus.exe`, kb: 187, src: 3120, t: 'Programa', k: 'virus' },
                { n: `${term} (parte 1 de 47).zip`, kb: 1.4 * MB, src: 6, t: 'Programa', k: 'zip' },
                ...(hit.length ? [] : [{ n: `${term} [versão acústica rara].mp3`, kb: 3.2 * MB, src: 9, t: 'Música', k: 'bad' }])
            ] : [];
            S.res = [...hit, ...fake].map((f) => ({ ...f, live: Math.max(1, Math.round(f.src * rand(0.8, 1.2))) })).sort((a, b) => b.live - a.live);
        };
        const start = (f) => {
            if (!os.net.online) return void offline();
            if (Q.jobs.some((j) => j.f.n === f.n && j.st !== 'fim' && j.st !== 'erro')) return;
            Q.jobs.unshift({ f, k: 0, st: 'fila', pos: 1 + ((Math.random() * 30) | 0), t: 0, job: null, rate: 0 });
            S.tab = 1;
            win.dirty = true;
        };
        const cancel = (j) => {
            if (j.job) os.net.cancel(j.job);
            Q.jobs.splice(Q.jobs.indexOf(j), 1);
        };
        const run = (j) => {
            j.st = 'baixando';
            j.job = os.net.get(j.f.kb * 1024, (k) => {
                j.k = Math.max(j.k, k);
                j.rate = j.job?.rate || 0;
            }, (ok) => {
                j.job = null;
                if (!ok) {
                    j.st = 'erro';
                    return;
                }
                done(j);
            }, { boost: BOOST, max: 900 + Math.min(1, j.f.src / 300) * 26000 });
            j.job.got = j.k * j.f.kb * 1024;
        };
        const done = (j) => {
            j.st = 'fim';
            j.k = 1;
            const f = j.f;
            let n;
            if (f.k === 'track') n = node(f.n, 'mp3', { track: f.track, size: f.kb });
            else if (f.k === 'bad') n = node(f.n, 'mp3', { broken: true, size: f.kb });
            else if (f.k === 'virus') n = node(f.n, 'exe', { special: 'virus', icon: f.n.includes('.jpg') ? 'img' : 'exe', size: f.kb });
            else if (f.k === 'img') n = node(f.n, 'img', { img: () => photo(f.ph), size: f.kb });
            else if (f.k === 'txt') n = node(f.n, 'txt', { body: f.body, size: f.kb });
            else n = node(f.n, 'exe', { special: 'fake', fake: f.k, icon: ICON[f.t], size: f.kb });
            j.node = os.fs.add(f.k === 'track' || f.k === 'bad' ? os.fs.music : os.fs.recv, n);
            os.sound('ding');
            os.fsChanged();
            os.balloon({ title: 'Baixamais: download concluído', text: f.n, icon: 'baixa', secs: 5, sound: 'none', action: () => openFile(j) });
        };
        const openFile = (j) => {
            const k = j.f.k;
            if (k === 'movie') os.alert({ title: j.f.n, text: 'Quarenta minutos de um casamento em Uberaba.\nNão é o filme. Nunca é o filme.', icon: 'info' });
            else if (k === 'cat') os.open('viewer', { node: os.fs.photos.children.find((n) => /gato/.test(n.name)) });
            else if (k === 'zip') os.alert({ title: 'Descompactador', text: 'Arquivo corrompido. Baixe de novo as outras 46 partes.', icon: 'error' });
            else os.openNode(j.node);
        };
        const win = os.wm.open({
            title: 'Baixamais 2.1', icon: 'baixa', resizable: true, w: 748, h: 500, minW: 520, minH: 320, x: 120, y: 84,
            onNet: (on) => {
                if (!on) for (const j of Q.jobs) if (j.st === 'fila' || j.st === 'baixando') Object.assign(j, { st: 'erro', job: null });
            },
            onClose: () => {
                for (const j of Q.jobs) if (j.job) {
                    os.net.cancel(j.job);
                    Object.assign(j, { job: null, st: 'pausa' });
                }
            },
            tick(dt) {
                if (S.busy > 0) {
                    S.busy -= dt;
                    if (S.busy <= 0) results();
                    win.dirty = true;
                }
                S.t = (S.t || 0) + dt;
                let live = Q.jobs.filter((j) => j.st === 'baixando').length;
                for (const j of Q.jobs) {
                    if (j.st !== 'fila' || !os.net.online) continue;
                    j.t += dt;
                    if (j.t > 0.32) {
                        j.t = 0;
                        j.pos -= 1 + ((Math.random() * 4) | 0);
                    }
                    j.pos = Math.max(j.pos, 1);
                    if (j.pos <= 1 && live < 3) {
                        run(j);
                        live++;
                    }
                }
                if (S.t > 0.2 && Q.jobs.some((j) => j.st === 'baixando' || j.st === 'fila')) {
                    S.t = 0;
                    if (live) os.disk(0.35);
                    Q.up = os.net.online ? rand(0.4, 2.2) : 0;
                    win.dirty = true;
                }
            },
            paint(ui, w, h) {
                const c = ui.c;
                rect(c, 0, 0, w, 44, hgrad(c, 0, w, '#1d5f1a', '#5fbf3a', '#1d5f1a'));
                icon(c, 'baixa', 8, 6, 32);
                text(c, 'Baixamais', 48, 8, { size: 20, bold: true, italic: true, fam: TITLE, color: '#fff', shadow: true });
                text(c, os.net.online ? `${os.net.mode === 'dial' ? '412.608' : '1.204.377'} pessoas trocando arquivos agora` : 'desconectado da rede', w - 12, 22, { mid: true, align: 'right', size: 11, color: '#e8ffd8' });
                const y = ui.tabs('t', 6, 50, w - 12, h - 78, ['Buscar', `Transferências (${Q.jobs.filter((j) => j.st !== 'fim').length})`], S.tab, (i) => { S.tab = i; });
                if (S.tab === 0) find(ui, w, h, y);
                else queue(ui, w, h, y);
                const down = Q.jobs.reduce((a, j) => a + (j.st === 'baixando' ? j.rate : 0), 0) / 1024;
                ui.status(0, h - 22, w, 22, [[os.net.label, Math.max(180, w - 330)], [`Baixando: ${down.toFixed(1).replace('.', ',')} KB/s`, 170], [`Enviando: ${Q.up.toFixed(1).replace('.', ',')} KB/s`, 0]]);
            }
        });
        win.focus = 'q';

        function head(c, x, y, w, cols) {
            rect(c, x, y, w, 22, vgrad(c, y, y + 22, '#fbfaf5', '#e2decb'), '#c8c4b0');
            let cx = x;
            cols.forEach(([s, cw, al]) => {
                text(c, s, al ? cx + cw - 8 : cx + 8, y + 11, { mid: true, align: al ? 'right' : 'left' });
                cx += cw;
                line(c, cx, y + 4, cx, y + 18, '#c8c4b0');
            });
        }
        function find(ui, w, h, y) {
            const c = ui.c;
            text(c, 'O que você procura?', 20, y + 12, { mid: true });
            ui.field('q', 146, y, w - 280, 25, S.q, { enter: search, hint: 'nome da música, do artista, do milagre…' });
            ui.button('go', w - 126, y, 104, 25, 'Buscar', search, { def: true, icon: 'search' });
            const ly = y + 34;
            const cols = [['Arquivo', w - 372], ['Fontes', 74, 1], ['Tamanho', 84, 1], ['Tipo', 90], ['Qualidade', 80]];
            head(c, 16, ly, w - 32, cols);
            const lh = h - ly - 22 - 74;
            ui.scroller('r', 16, ly + 21, w - 32, lh, S.sc, (iw) => {
                if (S.busy > 0) {
                    text(c, `Perguntando para desconhecidos${'.'.repeat(1 + (Math.floor(S.busy * 4) % 3))}`, 14, 14, { color: '#1d5f1a' });
                    return 40;
                }
                if (!S.res) {
                    text(c, 'Digite algo e clique em Buscar. Deixe vazio para ver o que está em alta.', 14, 14, { color: '#777' });
                    return 40;
                }
                S.res.forEach((f, i) => {
                    const ry = i * 23;
                    const on = S.sel === i;
                    rect(c, 0, ry, iw, 23, on ? '#316ac5' : i % 2 ? '#f4faf0' : '#fff');
                    const color = on ? '#fff' : f.k === 'virus' ? '#7a1f10' : '#000';
                    icon(c, ICON[f.t], 5, ry + 3, 16);
                    text(c, f.n, 26, ry + 11.5, { mid: true, color, max: cols[0][1] - 34 });
                    let x = cols[0][1];
                    text(c, f.live.toLocaleString('pt-BR'), x + 66, ry + 11.5, { mid: true, color, align: 'right' });
                    x += 74;
                    text(c, size(f.kb), x + 76, ry + 11.5, { mid: true, color, align: 'right' });
                    x += 84;
                    text(c, f.t, x + 8, ry + 11.5, { mid: true, color });
                    x += 90;
                    const q = clamp(Math.ceil(Math.log10(f.live + 1) * 1.5), 1, 5);
                    for (let k = 0; k < 5; k++) rect(c, x + 8 + k * 9, ry + 15 - k * 2, 7, 4 + k * 2, k < q ? '#3fae2a' : '#d5d5cc');
                    ui.hot(`f${i}`, 0, ry, iw, 23, { down: () => { S.sel = i; }, dbl: () => start(f), menu: (e) => { S.sel = i; os.wm.popup(e.px, e.py, [{ label: 'Baixar', bold: true, icon: 'baixa', action: () => start(f) }, { label: 'Procurar mais fontes', action: () => { f.live += (Math.random() * 9) | 0; win.dirty = true; } }]); } });
                });
                return S.res.length * 23;
            });
            const by = h - 66;
            ui.button('dl', w - 156, by, 140, 28, 'Baixar', () => start(S.res[S.sel]), { disabled: !S.res?.[S.sel], icon: 'baixa', bold: true });
            const f = S.res?.[S.sel];
            text(c, f?.k === 'virus' ? 'Dica: 2.841 pessoas também acharam que era uma foto.' : S.res ? `${S.res.length} resultado(s). Duplo clique para baixar.` : 'Compartilhe! Quem só baixa vai para o fim da fila.', 20, by + 14, { mid: true, size: 11, color: '#666', max: w - 190 });
        }
        function queue(ui, w, h, y) {
            const c = ui.c;
            const cols = [['Arquivo', w - 412], ['Progresso', 180], ['Velocidade', 90, 1], ['Restante', 110]];
            head(c, 16, y, w - 32, cols);
            ui.scroller('q2', 16, y + 21, w - 32, h - y - 21 - 72, S.sc2, (iw) => {
                if (!Q.jobs.length) text(c, 'Nada na fila. Que silêncio.', 14, 14, { color: '#777' });
                Q.jobs.forEach((j, i) => {
                    const ry = i * 30;
                    const on = S.qs === j;
                    rect(c, 0, ry, iw, 30, on ? '#dbe9ff' : i % 2 ? '#f4faf0' : '#fff');
                    icon(c, ICON[j.f.t], 6, ry + 7, 16);
                    text(c, j.f.n, 28, ry + 15, { mid: true, max: cols[0][1] - 36 });
                    const x = cols[0][1];
                    rrect(c, x + 6, ry + 7, 168, 16, 2, '#fff', '#8a8a80');
                    // blocos: pedaços chegam fora de ordem, como numa rede de verdade
                    const n = 40;
                    for (let k = 0; k < n; k++) {
                        const o = (k * 17 + i * 5) % n;
                        if (o / n < j.k) rect(c, x + 7.5 + (k * 165) / n, ry + 8.5, 165 / n + 0.4, 13, j.st === 'erro' ? '#d8a090' : vgrad(c, ry + 8, ry + 22, '#a6e88c', '#3fae2a'));
                    }
                    text(c, `${(j.k * 100).toFixed(j.f.kb > 9e4 ? 1 : 0)}%`, x + 90, ry + 15, { mid: true, align: 'center', bold: true, size: 11 });
                    const dl = j.st === 'baixando';
                    text(c, dl ? `${(j.rate / 1024).toFixed(1).replace('.', ',')} KB/s` : '', x + 262, ry + 15, { mid: true, align: 'right' });
                    const left = dl && j.rate > 10 ? (j.f.kb * 1024 * (1 - j.k)) / j.rate : 0;
                    const eta = left > 86400 ? `${(left / 86400).toFixed(0)} dias` : left > 3600 ? `${Math.floor(left / 3600)} h ${Math.floor((left % 3600) / 60)} min` : left > 60 ? `${Math.floor(left / 60)} min` : `${Math.ceil(left)} s`;
                    text(c, { fila: `Fila: nº ${j.pos}`, baixando: j.k > 0.985 ? '99%... respira' : eta, fim: 'Concluído', erro: 'Conexão perdida', pausa: 'Pausado' }[j.st], x + 278, ry + 15, { mid: true, color: { fim: '#1d7a1d', erro: '#a82010' }[j.st] || '#333', max: iw - x - 282 });
                    ui.hot(`j${i}`, 0, ry, iw, 30, { down: () => { S.qs = j; }, dbl: () => j.st === 'fim' && openFile(j) });
                });
                return Math.max(40, Q.jobs.length * 30);
            });
            const by = h - 66;
            const j = Q.jobs.includes(S.qs) ? S.qs : null;
            ui.button('op', w - 316, by, 96, 28, 'Abrir', () => openFile(j), { disabled: j?.st !== 'fim', def: true });
            ui.button('rs', w - 214, by, 96, 28, 'Continuar', () => (os.net.online ? Object.assign(j, { st: 'fila', pos: 6 }) : offline()), { disabled: !j || !['erro', 'pausa'].includes(j.st) });
            ui.button('cx', w - 112, by, 96, 28, 'Cancelar', () => cancel(j), { disabled: !j || j.st === 'fim' });
            text(c, 'O tempo restante é uma opinião.', 20, by + 14, { mid: true, size: 11, color: '#666', max: w - 340 });
        }
        return win;
    });
}
