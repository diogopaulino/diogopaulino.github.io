/**
 * A internet brasileira de 2004, em versão de bolso. Cada site devolve
 * { title, bytes, bg, popup, paint(g, w, h) → altura } e se desenha com o ajudante Page.
 *
 * Embaixadinha: bola com gravidade constante; cada toque a lança para cima e para o lado
 * oposto ao ponto tocado; o raio de acerto encolhe com os pontos. Caiu no chão, zera.
 */
import { blob, clamp, COMIC, font, hgrad, MONO, pick, rand, rect, rgrad, rrect, seeded, SERIF, store, TITLE, vgrad } from '../gfx.js?v=1';
import { bust, emo, icon } from '../icons.js?v=1';
import { avatar, PEOPLE, photo } from '../art.js?v=1';
import { newText } from '../ui.js?v=1';
import { TRACKS } from '../../catalog.js?v=1';
import { LETRAS } from './lhamp.js?v=1';
import { BARS } from './browser.js?v=1';

const CW = 760;
const cx = (w) => Math.max(4, Math.floor((w - CW) / 2));

/* =============== Tamborim: portal =============== */

const NEWS = [
    { t: 'Banda larga chega a mais 40 cidades; avó reclama que "ninguém mais liga"', k: 'Tecnologia', ph: 'antena', b: ['A internet rápida deixou de ser luxo de capital. Com planos a partir de 128 kbps, mais 40 municípios do interior passam a navegar sem ocupar a linha telefônica.', 'Dona Lourdes, 71, de Botucatu, não comemorou. "Antes o telefone dava ocupado e eu sabia que o meu neto estava em casa, vivo. Agora chama, chama e ninguém atende."', 'Especialistas calculam que, até 2010, será possível assistir a um vídeo inteiro sem que ele pare para carregar. Outros especialistas pediram calma.'] },
    { t: 'Celular com câmera vira febre; foto de 0,3 megapixel "já está ótima", diz lojista', k: 'Tecnologia', ph: 'galera', b: ['Eles tiram foto, mandam mensagem e, em alguns modelos, até fazem ligação. Os celulares com câmera dominaram as vitrines neste segundo semestre.', '"O cliente chega e pergunta quantas fotos cabem. Eu falo: doze. Ele fica maluco", conta o vendedor Adílson, do centro de Osasco.', 'Para passar as fotos para o computador é preciso um cabo que custa mais do que o aparelho, um CD de instalação e um primo.'] },
    { t: 'Vírus promete "fotos da festa" e entrega tela azul', k: 'Segurança', ph: 'gato', b: ['Um arquivo chamado foto_da_festa.jpg.exe circula em programas de troca de arquivos e já parou milhares de computadores no fim de semana.', '"Era uma festa em que eu nem fui, mas quis ver", admite Roberto, 16, técnico em informática da própria família.', 'A recomendação é manter o antivírus atualizado, desconfiar de duas extensões no mesmo arquivo e, principalmente, não clicar. As pessoas continuam clicando.'] },
    { t: 'Lan house bate recorde: cliente fica 34 horas e paga com moedas', k: 'Games', ph: 'lan', b: ['Marcão, dono da lan house que leva o seu nome, garante que o cadastro está no caderno: entrada na sexta às 20h, saída no domingo às 6h.', '"Ele tomou onze refrigerantes e comeu um salgado que já estava ali", diz. O corujão, das 22h às 6h, custa R$ 8,00.', 'O rapaz, que pediu para ser identificado apenas pelo apelido [SK]Thi4g0, afirma que ficou em segundo lugar no campeonato e "roubaram".'] },
    { t: 'Estudo: "já tô saindo" significa, em média, mais 1 hora e 52 minutos', k: 'Comportamento', ph: 'skate', b: ['Pesquisadores acompanharam 1.200 jovens conectados e cronometraram o intervalo entre a frase "já tô saindo" e a saída de fato.', 'O recorde ficou com uma estudante de Santos que se despediu às 21h, mandou beijo, colocou o status "Ausente" e ainda estava digitando às 3h40.', 'Entre os pais, o tempo médio de reação após a terceira ameaça de "vou puxar o fio" foi de 14 segundos.'] }
];
const tamHead = (g, x, tab) => {
    const c = g.c;
    g.box(0, 0, 4000, 62, vgrad(c, 0, 62, '#ff9a1f', '#f26a0a'));
    const lw = g.t('tamborim', x + 6, 10, { size: 34, bold: true, fam: TITLE, color: '#fff', shadow: 'rgba(120,40,0,.6)' });
    blob(c, x + lw + 19, 35, 8, 8, '#ffe27a', '#fff', 2);
    g.t('.com.br', x + lw + 32, 28, { size: 13, color: '#fff3d0', bold: true });
    g.t('sáb, 16 out 2004 — 29 °C em casa, 34 °C perto do monitor', x + CW - 6, 12, { size: 11, color: '#fff3d0', align: 'right' });
    g.box(0, 62, 4000, 26, '#1f3f7a');
    let tx = x + 4;
    [['Capa', 'www.tamborim.com.br'], ['Bate-papo', 'www.tamborim.com.br/batepapo'], ['E-mail', 'www.correiolegal.com.br'], ['Ciranda', 'www.ciranda.com'], ['Jogos', 'www.jogosdoze.com.br'], ['Cifras', 'www.palhetada.com.br'], ['Busca', 'www.achaqui.com.br'], ['Horóscopo', 'www.tamborim.com.br/horoscopo']].forEach(([s, u], i) => {
        const wd = g.a(s, tx + 10, 68, u, { color: i === tab ? '#ffd36a' : '#fff', bold: true, under: false, hover: '#ffd36a' });
        tx += wd + 24;
    });
};
const banner = (g, id, x, y, w, h, text1, text2, cols, url) => {
    g.anim(2);
    const on = g.time % 1.2 < 0.6;
    const k = g.b.need(id, 14 * 1024);
    g.img(id, x, y, w, h, (c) => {
        rect(c, 0, 0, w, h, hgrad(c, 0, w, ...cols));
        for (let i = 0; i < 9; i++) blob(c, w * 0.88 + (i % 3) * 12, h / 2 + (i - 4) * 4, 30 - i * 2, 30 - i * 2, 'rgba(255,255,255,.08)');
        rect(c, 0, 0, w, h, null, '#333');
    }, 14, url);
    if (k >= 1) {
        g.t(text1, x + 14, y + h / 2 - (text2 ? 10 : 0), { mid: true, size: 17, bold: true, fam: TITLE, color: on ? '#fff' : '#ffe95a', shadow: true, max: w - 130 });
        if (text2) g.t(text2, x + 14, y + h / 2 + 13, { mid: true, size: 12, color: '#fff', max: w - 130 });
        rrect(g.c, x + w - 108, y + h / 2 - 13, 94, 26, 5, on ? '#ffe95a' : '#fff', '#333');
        g.t('CLIQUE AQUI', x + w - 61, y + h / 2, { mid: true, align: 'center', bold: true, size: 11, color: '#b0120a' });
    }
};
const poll = store.get('enquete', [412, 388, 97, 1204]);
let voted = false;

function tamborim() {
    return {
        title: 'Tamborim — o portal que batuca', bytes: 17000, popup: true,
        paint(g, w) {
            const x = cx(w);
            const c = g.c;
            tamHead(g, x, 0);
            banner(g, 'ad-gratis', x, 96, CW, 54, 'GRÁTIS JÁ! Internet grátis de verdade*', '*você só paga o telefone. e o discador. e a sua paciência.', ['#0d4fb0', '#29a0e8', '#0d4fb0'], 'www.gratisja.com.br');
            // coluna principal
            let y = 162;
            const mw = 470;
            const n = NEWS[0];
            g.img('n0', x, y, 220, 150, photo(n.ph), 17, 'www.tamborim.com.br/noticia/1');
            const yy = g.ap(n.t, x + 232, y, mw - 236, 'www.tamborim.com.br/noticia/1', { size: 18, bold: true, fam: TITLE, color: '#1f3f7a', under: false });
            g.p('Planos a partir de 128 kbps prometem acabar com o "sai da internet que eu preciso ligar".', x + 232, yy + 6, mw - 236, { color: '#444' });
            y += 164;
            NEWS.slice(1).forEach((m, i) => {
                const nx = x + (i % 2) * 238;
                const ny = y + Math.floor(i / 2) * 120;
                g.box(nx, ny - 6, 228, 1, '#ddd');
                g.img(`n${i + 1}`, nx, ny, 78, 62, photo(m.ph), 7, `www.tamborim.com.br/noticia/${i + 2}`);
                g.t(m.k.toUpperCase(), nx + 86, ny, { size: 10, bold: true, color: '#f26a0a' });
                g.ap(m.t, nx + 86, ny + 14, 142, `www.tamborim.com.br/noticia/${i + 2}`, { size: 12, lh: 15 });
            });
            y += 244;
            g.box(x, y, mw, 24, '#1f3f7a');
            g.t('SALAS DE BATE-PAPO BOMBANDO AGORA', x + 10, y + 12, { mid: true, bold: true, color: '#fff' });
            ROOMS.slice(0, 4).forEach((r, i) => {
                const ry = y + 32 + i * 22;
                g.a(r[0], x + 10, ry, `www.tamborim.com.br/batepapo/${i + 1}`);
                g.t(`${r[1]} tecladores`, x + mw - 10, ry, { align: 'right', color: '#777', size: 11 });
            });
            // coluna lateral
            const sx = x + 490;
            const sw = 270;
            let sy = 162;
            const box = (title, h, col) => {
                g.box(sx, sy, sw, h, '#fdfaf3', '#e2d6bb');
                g.box(sx, sy, sw, 22, col);
                g.t(title, sx + 10, sy + 11, { mid: true, bold: true, color: '#fff', size: 11 });
                return sy + 30;
            };
            let by = box('CORREIOLEGAL', 74, '#f26a0a');
            icon(c, 'mail', sx + 10, by, 30);
            g.t('Oi, rafinha! Caixa cheia: 5,8 de 6 MB', sx + 50, by, { size: 11, max: sw - 56 });
            g.a('Ler as mensagens novas', sx + 50, by + 18, 'www.correiolegal.com.br', { bold: true });
            sy += 84;
            by = box('ENQUETE: qual o som mais bonito?', 158, '#1f8a70');
            const opts = ['O modem conectando', 'CD girando a 48x', 'O "uh-oh" do Papo', 'Mãe: "pode ficar mais meia hora"'];
            const tot = poll.reduce((a, b) => a + b, 0);
            opts.forEach((o, i) => {
                const oy = by + i * 23;
                if (voted) {
                    g.box(sx + 10, oy + 14, ((sw - 60) * poll[i]) / Math.max(...poll), 6, '#7fc9b4');
                    g.t(o, sx + 10, oy, { size: 11, max: sw - 60 });
                    g.t(`${Math.round((poll[i] / tot) * 100)}%`, sx + sw - 10, oy + 4, { size: 11, align: 'right', bold: true });
                } else g.ui.radio(`po${i}`, sx + 12, oy + 2, g.b.pv === i, o, () => { g.b.pv = i; }, { size: 11, max: sw - 44 });
            });
            if (!voted) g.btn('Votar', sx + sw - 80, by + 95, 70, 23, () => {
                if (g.b.pv == null) return;
                poll[g.b.pv]++;
                store.set('enquete', poll);
                voted = true;
            });
            else g.t('Obrigado! Seu voto mudou o Brasil.', sx + 10, by + 100, { size: 11, color: '#777' });
            sy += 168;
            by = box('NA CIRANDA HOJE', 112, '#8a3fa8');
            c.drawImage(avatar('ju', 56), sx + 10, by + 4);
            g.ap('Ju mudou a frase do perfil: "chuva na antena, saudade pequena"', sx + 76, by + 4, sw - 86, 'www.ciranda.com/perfil/ju', { size: 12 });
            g.t('há 12 minutos (mas quem tá contando)', sx + 76, by + 56, { size: 10, color: '#888', max: sw - 84 });
            sy += 122;
            by = box('LINKS LEGAIS', 116, '#1f3f7a');
            [['Flog da Ju: foto nova!', 'www.fotodiario.net/ju_rock'], ['Home page do Rafinha', 'www.cidadela.com.br/neopolis/1337'], ['Cifra de "Chuva na Antena"', 'www.palhetada.com.br/cifra/chuva'], ['Embaixadinha 2004', 'www.jogosdoze.com.br/embaixadinha']].forEach(([s, u], i) => g.a(s, sx + 12, by + i * 20, u));
            const end = Math.max(y + 128, sy + 126);
            g.box(x, end, CW, 1, '#ccc');
            g.t('© 2004 Tamborim. Melhor visualizado em 800×600, com Órbita 6 e a porta do quarto fechada.', x + CW / 2, end + 10, { align: 'center', size: 11, color: '#888' });
            return end + 40;
        }
    };
}

function noticia(i) {
    const n = NEWS[clamp(i - 1, 0, NEWS.length - 1)];
    return {
        title: `Tamborim: ${n.t.slice(0, 40)}…`, bytes: 9000,
        paint(g, w) {
            const x = cx(w);
            tamHead(g, x, 0);
            g.t(n.k.toUpperCase(), x, 104, { bold: true, color: '#f26a0a', size: 11 });
            let y = g.p(n.t, x, 122, CW - 210, { size: 24, bold: true, fam: TITLE, color: '#1f3f7a', lh: 30 }) + 6;
            g.t('16/10/2004 — 13h21. Da redação, que também está na discada', x, y, { size: 11, color: '#888' });
            y += 26;
            g.img(`f${n.ph}`, x, y, 300, 225, photo(n.ph), 26);
            g.t('Foto: arquivo pessoal (o disquete estava bom)', x, y + 230, { size: 10, color: '#888' });
            let ty = y;
            n.b.forEach((p, k) => {
                const left = ty < y + 246;
                ty = g.p(p, left ? x + 316 : x, ty, left ? CW - 526 : CW - 210, { size: 13, fam: SERIF, lh: 20, color: '#222' }) + 12;
                if (k === 0 && ty > y + 246) ty = Math.max(ty, y + 252);
            });
            ty = Math.max(ty, y + 262);
            const sx = x + CW - 190;
            g.box(sx, 104, 190, 230, '#fdfaf3', '#e2d6bb');
            g.t('LEIA TAMBÉM', sx + 12, 114, { bold: true, size: 11, color: '#f26a0a' });
            let ly = 136;
            NEWS.forEach((m, k) => { if (m !== n) ly = g.ap(m.t, sx + 12, ly, 168, `www.tamborim.com.br/noticia/${k + 1}`, { size: 11, lh: 14 }) + 8; });
            g.t('Comentários (3)', x, ty, { bold: true, size: 14, color: '#1f3f7a' });
            [['anônimo', 'primeiro!!!'], ['[SK]Thi4g0', 'roubaram sim'], ['dona_lourdes', 'COMO DESLIGA A LETRA GRANDE']].forEach(([a, b], k) => {
                g.box(x, ty + 24 + k * 34, CW - 210, 30, k % 2 ? '#fff' : '#f5f5f5');
                g.t(`${a} disse:`, x + 8, ty + 33 + k * 34, { bold: true, size: 11 });
                g.t(b, x + 130, ty + 32 + k * 34, { size: 12 });
            });
            return Math.max(ty + 150, 380);
        }
    };
}

const SIGNS = [['Áries', 'Hoje a conexão cai. Não é você, é a linha.'], ['Touro', 'Bom dia para terminar o download de terça.'], ['Gêmeos', 'Você está em duas janelas. Uma delas é a errada.'], ['Câncer', 'Um depoimento vai te fazer chorar. Aceite.'], ['Leão', 'Trocar a foto de novo não vai mudar os comentários.'], ['Virgem', 'Organize as músicas por pasta. Faça-se feliz.'], ['Libra', 'Entre o "oi" e o "tudo bem?", escolha os dois.'], ['Escorpião', 'Ela viu que você ficou invisível.'], ['Sagitário', 'Salve o trabalho. SALVE O TRABALHO.'], ['Capricórnio', 'O pulso é único, mas a sua mãe também é.'], ['Aquário', 'Você vai entender a letra da música. Ela é sobre chuva mesmo.'], ['Peixes', 'Alguém especial vai dizer "add aí".']];
const horoscopo = () => ({
    title: 'Tamborim: horóscopo', bytes: 7000,
    paint(g, w) {
        const x = cx(w);
        tamHead(g, x, 7);
        g.t('Horóscopo da Madame Banda', x, 106, { size: 24, bold: true, fam: TITLE, color: '#8a3fa8' });
        SIGNS.forEach(([s, t], i) => {
            const bx = x + (i % 2) * 384;
            const by = 150 + Math.floor(i / 2) * 62;
            g.box(bx, by, 374, 54, '#faf5ff', '#dcc6ee', 5);
            blob(g.c, bx + 28, by + 27, 18, 18, rgrad(g.c, bx + 24, by + 22, 24, '#d6b0f0', '#6a2a90'));
            g.t(s[0], bx + 28, by + 27, { mid: true, align: 'center', color: '#fff', bold: true, size: 17 });
            g.t(s, bx + 56, by + 8, { bold: true, color: '#6a2a90' });
            g.t(t, bx + 56, by + 28, { max: 310, size: 11 });
        });
        return 550;
    }
});

/* bate-papo */
const ROOMS = [['15 a 17 anos (sala 4)', 48], ['25 a 35 anos', 50], ['Cidades: São Paulo — Zona Leste', 41], ['Fãs da Banda Larga', 23], ['Só quem tem ADSL', 6], ['Amizade sem compromisso', 50], ['Assuntos: esotérico e informática', 12]];
const CHAT = {
    who: ['*GaTiNhA_16*', 'Lobo Solitário', 'Rockeiro_SP', '~Anjinha~', 'Morena_ZL', 'Kadu 25', 'Moderador', '|Dj_Neo|', 'carente_40'],
    say: ['alguém quer tc?', 'oi sala', 'de onde vc tecla?', 'alguém de SP?', 'tem alguém aí ou só robô', 'kkkkkkk', 'rsrsrs', 'manda foto no e-mail', 'quem tem Papo? add aí', 'to saindo, minha mãe vai usar o tel', 'voltei, caiu a net', 'idade?', 'vou ali comer um miojo', 'essa sala já foi melhor', 'alguém tem a cifra de Chuva na Antena?', 'homem não fala c/ homem aki naum rs', 'meu pc ta travando mt', 'BOM DIA SALA', 'já é tarde', 'quem é o Beto??']
};
const chatState = {};
function sala(i) {
    const r = ROOMS[clamp(i - 1, 0, ROOMS.length - 1)];
    const S = (chatState[i] ??= { msgs: [], st: newText(), sc: {}, nick: 'rafinha_16', t: 1, to: 'Todos' });
    const say = (who, to, s, priv) => {
        S.msgs.push([who, to, s, priv]);
        if (S.msgs.length > 60) S.msgs.shift();
    };
    if (!S.msgs.length) {
        say('Moderador', null, `${S.nick} entrou na sala. Seja educado.`);
        for (let k = 0; k < 5; k++) say(pick(CHAT.who), 'Todos', pick(CHAT.say));
    }
    const pend = [];
    const pg = {
        title: `Bate-papo: ${r[0]}`, bytes: 6000,
        tick(dt) {
            S.t -= dt;
            if (S.t < 0) {
                S.t = rand(1.6, 5);
                say(pick(CHAT.who), Math.random() < 0.7 ? 'Todos' : pick(CHAT.who), pick(CHAT.say));
                pg.b.win.dirty = true;
            }
            for (const p of [...pend]) if ((p.t -= dt) < 0) {
                pend.splice(pend.indexOf(p), 1);
                say(p.w, S.nick, p.s);
                pg.b.win.dirty = true;
            }
        },
        paint(g, w, vh) {
            pg.b = g.b;
            const x = cx(w);
            tamHead(g, x, 1);
            const H = Math.max(330, vh - 200);
            g.t(r[0], x, 98, { bold: true, size: 15, color: '#1f3f7a' });
            g.a('sair da sala', x + CW, 100, 'www.tamborim.com.br/batepapo', { align: 'right' });
            g.ui.scroller('chat', x, 122, 560, H, S.sc, (iw) => {
                let y = 8;
                for (const [who, to, s, priv] of S.msgs) {
                    const me = who === S.nick;
                    const wd = g.t(who, 8, y, { bold: true, color: me ? '#c22b2b' : who === 'Moderador' ? '#2f8a34' : '#1f3f7a' });
                    const v = g.t(to ? ` ${priv ? 'cochicha' : 'fala'} para ${to}:` : ' informa:', 8 + wd, y, { color: '#888', size: 11 });
                    const xx = 12 + wd + v;
                    if (xx > iw * 0.6) y = g.rich(s, 20, y + 17, iw - 30) + 4;
                    else y = g.rich(s, xx, y, iw - xx - 8) + 4;
                }
                return y + 6;
            }, { stick: true });
            g.box(x + 570, 122, 190, H, '#f5f8ff', '#a9c1ea');
            g.t(`Na sala: ${r[1]}`, x + 580, 130, { bold: true, size: 11 });
            ['Todos', S.nick, ...CHAT.who].forEach((n, k) => {
                const yy = 150 + k * 19;
                if (S.to === n) g.box(x + 574, yy - 3, 182, 18, '#ffe9b8');
                g.a(n, x + 582, yy, () => { if (n !== S.nick) S.to = n; }, { size: 11, under: false, color: n === S.nick ? '#c22b2b' : '#1f3f7a' });
            });
            const y = 132 + H;
            const send = () => {
                const s = S.st.v.trim();
                if (!s) return;
                say(S.nick, S.to, s);
                S.st.v = '';
                S.st.caret = S.st.anchor = 0;
                S.sc.atEnd = true;
                g.os.sound('msgOut');
                const w2 = S.to === 'Todos' ? pick(CHAT.who.filter((n) => n !== 'Moderador')) : S.to;
                const low = s.toLowerCase();
                pend.push({
                    t: rand(1.2, 3), w: w2,
                    s: w2 === 'Moderador' ? 'Sem flood, por favor.' : /oi|ol[aá]|eai|e a[ií]/.test(low) ? pick(['oi! de onde vc tc?', 'oie, idade?', 'oi gato, tem foto?']) : /\d+/.test(low) ? pick(['hmm novinho', 'eu tenho 19 (mentira 14)', 'td isso?? rs']) : /tc|onde|sp|rio/.test(low) ? pick(['sou da Penha e vc', 'moro perto do shopping', 'interior rs']) : /add|papo/.test(low) ? pick(['add aí: anjinha_loka@correiolegal', 'só add se for legal', 'manda depoimento antes kkk']) : /\?/.test(s) ? pick(['depende', 'pq quer saber?', 'sei lá kkkk']) : pick(['rsrs', 'kkkkkk vc é doido', 'afff', 'legal :)', 'blz', 'hahaha :D'])
                });
            };
            g.t(`Falar para ${S.to}:`, x, y + 5, { size: 11 });
            g.field('msg', x + 150, y, 340, 24, S.st, { enter: send });
            g.btn('Enviar', x + 500, y, 60, 24, send);
            return y + 40;
        }
    };
    return pg;
}
const batepapo = () => ({
    title: 'Tamborim: bate-papo', bytes: 6000,
    paint(g, w) {
        const x = cx(w);
        tamHead(g, x, 1);
        g.t('Escolha uma sala e seja quem você quiser', x, 104, { size: 20, bold: true, fam: TITLE, color: '#1f3f7a' });
        g.p('Lembre-se: a internet é cheia de gente legal, e o "Kadu 25" pode ter 12 ou 60 anos. Nunca diga onde mora.', x, 134, CW, { color: '#555' });
        ROOMS.forEach((r, i) => {
            const y = 170 + i * 36;
            g.box(x, y, CW, 32, i % 2 ? '#fff' : '#f3f7ff', '#d6e2f5');
            icon(g.c, 'speech', x + 10, y + 6, 20);
            g.a(r[0], x + 40, y + 10, `www.tamborim.com.br/batepapo/${i + 1}`, { bold: true });
            g.box(x + 520, y + 12, 120, 8, '#e4e4e4');
            g.box(x + 520, y + 12, 120 * (r[1] / 50), 8, r[1] > 48 ? '#d8392d' : '#4aa84a');
            g.t(`${r[1]}/50`, x + CW - 14, y + 9, { align: 'right', size: 11 });
        });
        return 450;
    }
});

/* =============== Achaqui: busca =============== */

const INDEX = [
    ['Tamborim — notícias, bate-papo e e-mail', 'www.tamborim.com.br', 'portal noticias noticia bate papo chat jornal horoscopo tamborim brasil', 'O portal que batuca. Notícias, salas de bate-papo e horóscopo atualizado quase todo dia.'],
    ['Ciranda: seus amigos em roda', 'www.ciranda.com', 'ciranda amigos rede social scrap comunidade depoimento convite ju', 'A rede de amigos só para convidados. Scraps, comunidades, depoimentos.'],
    ['ju_rock no FotoDiário', 'www.fotodiario.net/ju_rock', 'foto flog fotolog ju rock camera fotodiario', 'uma foto por dia. comenta ae, senão eu choro'],
    ['*** HOME PAGE DO RAFINHA ***', 'www.cidadela.com.br/neopolis/1337', 'rafa rafinha home page pessoal site cidadela gif', 'Seja bem-vindo à minha home page!! Você é o visitante nº 000427. EM CONSTRUÇÃO.'],
    ['Palhetada — cifras e letras', 'www.palhetada.com.br', 'cifra letra musica violao guitarra banda larga chuva antena acorde palhetada', 'Mais de 40 mil cifras enviadas por usuários. Umas 300 certas.'],
    ['Cifra: Chuva na Antena — Static Hearts', 'www.palhetada.com.br/cifra/chuva', 'chuva antena static hearts cifra', 'Tom: Am. Afinação: padrão. "Quando a imagem some / eu ligo pra você"'],
    ['Jogos do Zé: joguinhos on-line', 'www.jogosdoze.com.br', 'jogo jogos flash embaixadinha mosca online game gratis', 'Jogue Embaixadinha 2004 direto no navegador. Não funciona na escola (testamos).'],
    ['CorreioLegal: 6 MB grátis!', 'www.correiolegal.com.br', 'email correio e-mail mensagem corrente', 'O e-mail com SEIS megabytes. Quem precisa de mais do que isso?'],
    ['Grátis Já — provedor grátis', 'www.gratisja.com.br', 'provedor internet gratis discador discada adsl pulso', 'Baixe o discador e navegue sem mensalidade.'],
    ['BuscaMax Toolbar', 'www.buscamax.com.br', 'toolbar barra buscamax virus remover', 'A barra que você não pediu, no lugar em que você não queria.']
];
const q = newText();
function achaqui(path) {
    const term = path.startsWith('busca') ? decodeURIComponent(path.split('q=')[1] || '').trim() : null;
    if (term != null) {
        q.v = term;
        q.caret = q.anchor = term.length;
    }
    const words = (term || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).filter((s) => s.length > 2);
    const hits = INDEX.filter((r) => words.some((s) => r[2].split(' ').some((k) => k.startsWith(s) || s.startsWith(k))));
    return {
        title: term ? `Achaqui: ${term}` : 'Achaqui', bytes: 3200,
        enter() { this.fresh = true; },
        paint(g, w) {
            const c = g.c;
            const logoA = (x, y, s) => {
                let lx = x;
                [...'achaqui'].forEach((ch, i) => { lx += g.t(ch, lx, y + (i % 2 ? 2 : 0), { size: s, bold: true, fam: SERIF, color: ['#d8392d', '#f0a00a', '#2f8a34', '#1f5cbc'][i % 4], shadow: 'rgba(0,0,0,.18)' }); });
                return lx;
            };
            const go = () => q.v.trim() && g.b.go(`www.achaqui.com.br/busca?q=${q.v.trim()}`);
            if (term == null) {
                const m = w / 2;
                logoA(m - 150, 90, 74);
                g.field('q', m - 190, 196, 380, 26, q, { enter: go, size: 14 });
                g.btn('Achar', m - 120, 236, 110, 26, go);
                g.btn('Tô com sorte', m + 10, 236, 110, 26, () => g.b.go(pick(INDEX)[1]));
                g.t('Buscando em 1.284.306 páginas (contadas à mão)', m, 290, { align: 'center', color: '#777', size: 11 });
                g.a('Anuncie', m - 90, 330, 'www.buscamax.com.br', { size: 11 });
                g.a('Sobre o Achaqui', m - 34, 330, 'www.achaqui.com.br/sobre', { size: 11 });
                g.a('Tamborim', m + 68, 330, 'www.tamborim.com.br', { size: 11 });
                if (this.fresh) {
                    this.fresh = false;
                    g.b.win.focus = 'q';
                }
                return 380;
            }
            const lx = logoA(14, 10, 34);
            g.hit(14, 10, lx - 14, 40, 'www.achaqui.com.br');
            g.field('q', lx + 20, 18, 320, 24, q, { enter: go });
            g.btn('Achar', lx + 350, 18, 74, 24, go);
            g.box(0, 62, w, 24, '#e6eefc');
            g.box(0, 62, w, 1, '#5a86d0');
            g.t(`Resultados para "${term}": ${hits.length || 'nenhum'} (0,${(term.length * 7) % 90 + 10} segundo)`, 14, 74, { mid: true, size: 12 });
            let y = 104;
            if (!hits.length) {
                g.t(`Sua busca por "${term}" não achou nada.`, 14, y, { size: 14 });
                g.t('Sugestões:', 14, y + 30);
                g.t('• Confira se escreveu certo. Ou escreva errado, o autor da página talvez também tenha escrito.', 28, y + 50);
                g.t('• Pergunte para o Beto.', 28, y + 70);
                this.sug ??= pick(['embaixadinha', 'cifra chuva', 'ciranda']);
                g.t('• Você quis dizer:', 28, y + 90);
                g.a(this.sug, 140, y + 90, `www.achaqui.com.br/busca?q=${this.sug}`, { italic: true, bold: true });
                return 260;
            }
            for (const [t, u, , d] of hits) {
                g.a(t, 14, y, u, { size: 15 });
                y = g.p(d, 14, y + 22, Math.min(560, w - 40), { color: '#222' });
                g.t(`${u} — ${3 + (u.length % 17)} KB — em cache`, 14, y + 1, { color: '#2f7a34', size: 11 });
                y += 34;
            }
            if (w > 780) {
                g.box(w - 210, 104, 196, 104, '#fffbe6', '#e8d9a0');
                g.t('Links patrocinados', w - 200, 112, { size: 10, color: '#888' });
                g.a('Discador grátis!!!', w - 200, 130, 'www.gratisja.com.br', { bold: true });
                g.p('Navegue sem mensalidade. Só o pulso. E o telefone. E a luz.', w - 200, 150, 180, { size: 11 });
            }
            return y + 20;
        }
    };
}
const sobre = () => ({
    title: 'Sobre o Achaqui', bytes: 2600,
    paint(g) {
        g.t('Sobre o Achaqui', 20, 20, { size: 22, bold: true, fam: SERIF });
        g.p('Somos três amigos, um servidor debaixo da mesa e um ventilador apontado para ele.\n\nNosso algoritmo secreto lê todas as páginas da internet brasileira durante a madrugada, que é quando o pulso é mais barato.\n\nSe a sua página não aparece aqui, mande um e-mail com o endereço e uma foto do seu cachorro.', 20, 60, 560, { size: 13, lh: 20 });
        g.a('« voltar', 20, 220, 'www.achaqui.com.br');
        return 260;
    }
});

/* =============== Ciranda: rede social por convite =============== */

const CIR = { bg: '#e6f1ec', a: '#1f8a70', b: '#f28c28' };
const USERS = {
    rafa: { n: 'Rafa', city: 'São Paulo, Brasil', st: 'solteiro (por enquanto)', phr: 'pulso único é vida', fans: 7, k: [2.4, 2.1, 2.8], about: 'Curto rock, computador, skate (olhar) e a Banda Larga. NÃO aceito quem não manda scrap antes.', am: 58 },
    ju: { n: '~*Ju*~', city: 'São Paulo, Brasil', st: 'solteira', phr: 'chuva na antena, saudade pequena', fans: 41, k: [2.9, 3, 2.6], about: 'Quem me conhece sabe, quem não conhece manda scrap. Amo foto, amo chuva, odeio popup. add aí mas fala de onde me conhece!!!', am: 212 },
    thiago: { n: '[SK]Thi4g0', city: 'na lan do Marcão', st: 'casado com o PC', phr: 'headshot nao se pede, se da', fans: 19, k: [1.6, 2.7, 2.9], about: 'clan [SK] recrutando. sabado corujao. quem camperar é banido', am: 340 },
    carol: { n: 'Carol =)', city: 'São Paulo, Brasil', st: 'enrolada', phr: 'segunda tem prova e eu tô como?', fans: 33, k: [3, 2.8, 2.2], about: 'Representante da 8ª B. Sim, eu cobro o trabalho. Não, eu não vou passar cola.', am: 187 },
    beto: { n: 'Beto (primo)', city: 'Beto Informática', st: 'formatando', phr: 'já tentou desligar e ligar de novo?', fans: 12, k: [1.9, 2.2, 3], about: 'Formato PC: R$ 40. Tiro vírus: R$ 20. Coloco vírus: de graça, sem querer.', am: 96 }
};
const COMMS = [
    { n: 'Minha mãe tira do gancho', m: 184203, ic: 'phone', d: 'Para todos que já perderam um download em 98% porque a mãe precisava ligar para a tia.', t: [['Qual foi o maior % que vc perdeu?', '99,1%. eu chorei. — anônimo'], ['A minha OUVE o barulho e fala "alô"??', 'a minha conversa com o modem kkkkk'], ['Solução: esconder o telefone', 'tentei. castigo de 2 semanas']] },
    { n: 'Eu assopro e funciona', m: 97120, ic: 'pad', d: 'Cartucho, CD, disquete, mouse. Se assoprar não resolve, assopre mais forte.', t: [['Funciona com placa de vídeo?', 'funciona com TUDO'], ['A ciência explica', 'explica nada, é magia']] },
    { n: 'Já tô saindo (3 horas depois)', m: 256888, ic: 'clock2', d: 'Aqui ninguém nunca saiu.', t: [['Vou dormir', 'eu tb — 04h12'], ['Vou dormir (2)', 'kkkk — 05h30']] },
    { n: 'Trabalho copiado do CD-ROM', m: 143007, ic: 'cdrom', d: 'Enciclopédia, copiar, colar, trocar o nome, esquecer o "clique aqui" no meio do texto.', t: [['A profª Sônia descobriu', 'ela tb está nesta comunidade, gente'], ['Alguém tem sobre Revolução Industrial?', 'tenho, mas tá com o nome do Beto']] },
    { n: 'Fecho popup com raiva', m: 60214, ic: 'error', d: 'E eles se multiplicam. É pessoal.', t: [['Ganhei uma torradeira', 'frete 299??'], ['Alt+F4 neles', 'cuidado que fecha o jogo']] },
    { n: 'Banda Larga — fã-clube oficial', m: 8841, ic: 'music', d: 'Garagem 04, Verão, turnê no salão paroquial. TODO MUNDO CANTANDO.', t: [['Setlist do dia 23', 'abre com Garagem 04 certeza'], ['Vai ter CD?', 'grava um mix e assina pra mim']] }
];
const scraps = {
    rafa: [['ju', 'oii sumidooo! foi vc que gravou o mix 2004?? AMEI a faixa da chuva (L)', 'hoje'], ['thiago', 'corujao hj? falta 1 no time. leva moeda', 'hoje'], ['carol', 'Rafael, o trabalho é pra SEGUNDA. Segunda = depois de amanhã. :@', 'ontem'], ['beto', 'seu pc ta com virus. ou não. melhor eu ir aí ver (e jogar)', '14/10']],
    ju: [['carol', 'amigaaa foto nova tá linda!!!', 'hoje'], ['dani', 'vc vai no show da Banda Larga? vamossss', 'ontem']],
    thiago: [['marcao', 'vc me deve 6 reais', 'hoje'], ['beto', 'ganhei de vc com o mouse de bolinha', 'ontem']],
    carol: [['prof', 'Carolina, me confirme quem ainda não entregou.', 'ontem']],
    beto: [['mae', 'BETO VEM ARRUMAR A IMPRESSORA DO RAFA QUE EU FACO BOLO', 'hoje']]
};
const scrapSt = {};
const rates = {};
const nameOf = (k) => USERS[k]?.n || { dani: 'Dani', marcao: 'Marcão da Lan', prof: 'Profª Sônia', mae: 'Mãe' }[k] || k;
let joined = new Set([0, 2]);

const cirHead = (g, x, w) => {
    const c = g.c;
    g.box(0, 0, w, 46, vgrad(c, 0, 46, '#2aa587', '#176b56'));
    for (let i = 0; i < 6; i++) blob(c, x + 22 + Math.cos(i * 1.047) * 13, 23 + Math.sin(i * 1.047) * 13, 4.6, 4.6, ['#ffd36a', '#ff8a5a', '#fff', '#9be0ff', '#ffb0d0', '#c6f08a'][i]);
    g.t('ciranda', x + 46, 10, { size: 24, bold: true, fam: TITLE, color: '#fff' });
    let tx = x + 180;
    [['início', ''], ['amigos', '/amigos'], ['scraps', '/scraps/rafa'], ['comunidades', '/comunidades'], ['convidar', '/convidar']].forEach(([s, u]) => { tx += g.a(s, tx, 17, `www.ciranda.com${u}`, { color: '#fff', hover: '#ffd36a', under: false, bold: true }) + 20; });
    g.t('rafinha@gratisja', x + CW, 17, { align: 'right', color: '#c6ecdf', size: 11 });
};
const cirBox = (g, x, y, w, h, title) => {
    g.box(x, y, w, h, '#fff', '#a9d3c5', 4);
    if (title) {
        g.box(x + 1, y + 1, w - 2, 24, '#cfe8de');
        g.t(title, x + 10, y + 13, { mid: true, bold: true, color: '#0f5a46' });
    }
};
const meter = (g, x, y, v, kind) => {
    // três figurinhas; a parte cheia representa a média
    const c = g.c;
    for (let i = 0; i < 3; i++) {
        const k = clamp(v - i, 0, 1);
        c.globalAlpha = 0.22;
        if (kind === 0) icon(c, 'shield', x + i * 20, y, 17);
        else if (kind === 1) icon(c, 'star', x + i * 20, y, 17);
        else emo(c, 'grin', x + i * 20, y, 17);
        c.globalAlpha = 1;
        if (k > 0) {
            c.save();
            c.beginPath();
            c.rect(x + i * 20, y, 17 * k, 18);
            c.clip();
            if (kind === 0) icon(c, 'shield', x + i * 20, y, 17);
            else if (kind === 1) icon(c, 'star', x + i * 20, y, 17);
            else emo(c, 'grin', x + i * 20, y, 17);
            c.restore();
        }
    }
};
function perfil(who) {
    const u = USERS[who] || USERS.rafa;
    const me = who === 'rafa';
    const R = (rates[who] ??= { fan: false, r: [0, 0, 0] });
    return {
        title: `Ciranda — ${u.n}`, bytes: 11000, bg: CIR.bg,
        paint(g, w) {
            const x = cx(w);
            cirHead(g, x, w);
            const y = 60;
            cirBox(g, x, y, 170, 420);
            g.img(`cir-${who}`, x + 15, y + 14, 140, 140, avatar(who, 140), 9);
            g.t(u.n, x + 85, y + 164, { bold: true, align: 'center', size: 14, max: 160 });
            g.t(u.st, x + 85, y + 184, { align: 'center', size: 11, color: '#666', max: 160 });
            g.t(u.city, x + 85, y + 199, { align: 'center', size: 11, color: '#666', max: 160 });
            const nv = [['speech', `scraps (${(scraps[who] || []).length})`, `/scraps/${who}`], ['photos', 'fotos (12)', who === 'ju' ? 'www.fotodiario.net/ju_rock' : '/fotos'], ['mail', 'depoimentos', `/depoimentos/${who}`], ['users', 'comunidades', '/comunidades']];
            nv.forEach(([ic, s, l], i) => {
                const yy = y + 230 + i * 26;
                icon(g.c, ic, x + 18, yy - 3, 18);
                g.a(s, x + 44, yy, l[0] === '/' ? `www.ciranda.com${l}` : l);
            });
            if (!me) {
                g.btn(R.fan ? 'você é fã ★' : 'virar fã', x + 24, y + 346, 122, 25, () => {
                    R.fan = !R.fan;
                    u.fans += R.fan ? 1 : -1;
                    g.os.sound('click');
                });
                g.btn('mandar scrap', x + 24, y + 378, 122, 25, () => g.b.go(`www.ciranda.com/scraps/${who}`));
            } else {
                g.t('Perfil visto 38 vezes', x + 85, y + 350, { align: 'center', size: 11, color: '#666' });
                g.t('(36 foram você)', x + 85, y + 366, { align: 'center', size: 11, color: '#666' });
            }
            const mx = x + 182;
            const mw = 376;
            cirBox(g, mx, y, mw, 150, me ? `Bem-vindo de volta, ${u.n}!` : `Perfil de ${u.n}`);
            g.t(`"${u.phr}"`, mx + 14, y + 36, { italic: true, color: '#8a5a1f', size: 13, max: mw - 28 });
            const stat = (i, s, ic) => {
                const sx = mx + 14 + i * 92;
                g.t(s, sx, y + 66, { bold: true, size: 11, color: '#0f5a46' });
                ic(sx, y + 84);
            };
            stat(0, 'fãs', (sx, sy) => {
                icon(g.c, 'star', sx, sy, 18);
                g.t(String(u.fans), sx + 24, sy + 2, { bold: true, size: 14 });
            });
            ['confiável', 'legal', 'engraçado'].forEach((s, i) => stat(i + 1, s, (sx, sy) => {
                meter(g, sx, sy, me ? u.k[i] : (u.k[i] * 9 + (R.r[i] || u.k[i])) / 10, i);
                if (!me) g.hit(sx, sy - 2, 62, 24, () => {
                    R.r[i] = (R.r[i] % 3) + 1;
                    g.os.sound('click');
                }, { tip: `Sua nota: ${R.r[i] || 'nenhuma'} (clique para mudar)` });
            }));
            g.t(me ? 'Frase do dia: "Uma mensagem importante chega depois da meia-noite."' : R.r.some(Boolean) ? 'Você avaliou este amigo. Ele nunca vai saber quem foi.' : 'Clique nas figurinhas para dar a sua nota.', mx + 14, y + 120, { size: 11, color: '#666', max: mw - 28 });
            cirBox(g, mx, y + 162, mw, 110, 'quem sou eu');
            g.p(u.about, mx + 14, y + 198, mw - 28, { lh: 18 });
            cirBox(g, mx, y + 284, mw, 196, me ? 'últimos scraps' : 'depoimentos');
            if (me) {
                scraps.rafa.slice(0, 3).forEach(([k, s, d], i) => {
                    const yy = y + 318 + i * 52;
                    g.c.drawImage(avatar(k, 40), mx + 14, yy);
                    g.a(nameOf(k), mx + 64, yy, `www.ciranda.com/perfil/${k}`, { bold: true });
                    g.t(d, mx + mw - 14, yy, { align: 'right', size: 10, color: '#888' });
                    g.rich(s.length > 82 ? `${s.slice(0, 80)}…` : s, mx + 64, yy + 16, mw - 80, { size: 11, lh: 16 });
                });
            } else {
                DEPO[who]?.slice(0, 2).forEach(([k, s], i) => {
                    const yy = y + 318 + i * 80;
                    g.c.drawImage(avatar(k, 48), mx + 14, yy);
                    g.a(nameOf(k), mx + 74, yy, `www.ciranda.com/perfil/${k}`, { bold: true });
                    g.rich(s, mx + 74, yy + 17, mw - 88, { size: 11, lh: 16 });
                });
            }
            const rx = mx + mw + 12;
            const rw = x + CW - rx;
            cirBox(g, rx, y, rw, 232, `amigos (${u.am})`);
            Object.keys(USERS).filter((k) => k !== who).concat(['dani', 'marcao', 'mae', 'prof'], me ? [] : ['rafa']).filter((k, i, a) => a.indexOf(k) === i).slice(0, 6).forEach((k, i) => {
                const ax = rx + 12 + (i % 3) * 60;
                const ay = y + 34 + Math.floor(i / 3) * 80;
                g.img(`cs-${k}`, ax, ay, 48, 48, avatar(k, 48), 3, USERS[k] ? `www.ciranda.com/perfil/${k}` : 'www.ciranda.com/amigos');
                g.t(nameOf(k), ax + 24, ay + 52, { size: 10, align: 'center', max: 58, color: '#1f5cbc' });
            });
            g.a('ver todos', rx + rw - 12, y + 206, 'www.ciranda.com/amigos', { align: 'right', size: 11 });
            cirBox(g, rx, y + 244, rw, 236, 'comunidades');
            [0, 2, 1, 3, 4, 5].forEach((ci, i) => {
                const m = COMMS[ci];
                const ax = rx + 12 + (i % 3) * 60;
                const ay = y + 278 + Math.floor(i / 3) * 88;
                g.box(ax, ay, 48, 48, '#f1f8f5', '#a9d3c5');
                icon(g.c, m.ic, ax + 8, ay + 8, 32);
                g.hit(ax, ay, 48, 78, `www.ciranda.com/comunidade/${ci + 1}`);
                g.p(m.n, ax - 4, ay + 51, 58, { size: 9, lh: 11, align: 'center', color: '#1f5cbc' });
            });
            return y + 500;
        }
    };
}
const DEPO = {
    rafa: [['ju', 'Rafa é aquele amigo que grava CD pra vc sem vc pedir. E ainda escreve o nome das músicas com caneta colorida. Fica quieto no recreio mas fala muito no Papo rs. Não muda nunca!! (F)'], ['beto', 'Primo, vc é o melhor cliente da Beto Informática. Nunca aprenda a usar o computador.'], ['mae', 'FILHO TE AMO. COMO SAI DAQUI']],
    ju: [['carol', 'amiga de verdade é a que divide o fone de ouvido. te amo fofaaa'], ['rafa', 'Você é legal. (era pra ser maior mas eu travei)']],
    thiago: [['marcao', 'Melhor cliente. Pior pagador.'], ['rafa', 'mira boa, desculpa ruim']],
    carol: [['prof', 'Aluna dedicada. E eu sei ver quem copiou de quem.'], ['ju', 'a única pessoa que faz sumário em trabalho de 2 páginas (L)']],
    beto: [['rafa', 'Meu primo. Entrou pra arrumar a impressora, saiu com o PC formatado.'], ['mae', 'BETO O BOLO TA PRONTO']]
};
const depo = (who) => ({
    title: `Ciranda — depoimentos de ${nameOf(who)}`, bytes: 7000, bg: CIR.bg,
    paint(g, w) {
        const x = cx(w);
        cirHead(g, x, w);
        const L = DEPO[who] || [];
        cirBox(g, x, 60, CW, 40 + L.length * 86, `Depoimentos de ${nameOf(who)}`);
        L.forEach(([k, s], i) => {
            const y = 98 + i * 86;
            g.c.drawImage(avatar(k, 60), x + 14, y);
            g.a(nameOf(k), x + 90, y, USERS[k] ? `www.ciranda.com/perfil/${k}` : 'www.ciranda.com/amigos', { bold: true });
            g.rich(s, x + 90, y + 20, CW - 110, { size: 13, lh: 19 });
        });
        g.a('« voltar para o perfil', x, 120 + L.length * 86, `www.ciranda.com/perfil/${who}`);
        return 170 + L.length * 86;
    }
});
const REPLY = {
    ju: ['rsrs vc é fofo :$', 'aeee até que enfim um scrap seu! :D', 'me chama no papo depois das 14h, pulso único! (L)', 'adoreiii'],
    thiago: ['blz mano', 'kkkkkk demoro', 'cola na lan'], carol: ['E o trabalho???', 'rsrs tá, mas e o trabalho?'], beto: ['já reiniciou?', 'isso é vírus', 'manda o PC pra cá']
};
function scrapbook(who) {
    if (!USERS[who]) who = 'rafa';
    const L = (scraps[who] ??= []);
    const st = (scrapSt[who] ??= newText());
    return {
        title: `Ciranda — scraps de ${nameOf(who)}`, bytes: 8000, bg: CIR.bg,
        paint(g, w) {
            const x = cx(w);
            cirHead(g, x, w);
            const send = () => {
                const s = st.v.trim();
                if (!s) return;
                L.unshift(['rafa', s, 'agora']);
                Object.assign(st, newText());
                g.os.sound('msgOut');
                if (REPLY[who]) g.os.later(rand(7, 14), () => {
                    scraps.rafa.unshift([who, pick(REPLY[who]), 'agora']);
                    g.os.balloon({ title: 'Ciranda: scrap novo!', text: `${nameOf(who)} deixou um recado na sua página.`, icon: 'speech', action: () => g.os.open('browser', { url: 'www.ciranda.com/scraps/rafa' }) });
                    g.b.win.dirty = true;
                });
            };
            cirBox(g, x, 60, CW, 124, who === 'rafa' ? 'Seus scraps' : `Deixar um scrap para ${nameOf(who)}`);
            g.ui.area('sc', x + 14, 94, CW - 130, 78, st, { size: 12 });
            g.btn('enviar scrap', x + CW - 106, 94, 92, 26, send);
            emo(g.c, 'heart', x + CW - 70, 134, 20);
            let y = 198;
            L.forEach(([k, s, d], i) => {
                const h = 74;
                cirBox(g, x, y, CW, h);
                g.c.drawImage(avatar(k, 52), x + 12, y + 11);
                g.a(`${nameOf(k)}:`, x + 78, y + 10, `www.ciranda.com/perfil/${k}`, { bold: true });
                g.t(d, x + CW - 14, y + 10, { align: 'right', size: 11, color: '#888' });
                g.rich(s, x + 78, y + 30, CW - 170, { size: 13 });
                if (who === 'rafa' && k !== 'rafa') {
                    g.a('responder', x + CW - 80, y + 50, `www.ciranda.com/scraps/${k}`, { size: 11 });
                    g.a('apagar', x + CW - 130, y + 50, () => L.splice(i, 1), { size: 11 });
                }
                y += h + 8;
            });
            return y + 20;
        }
    };
}
const amigos = () => ({
    title: 'Ciranda — amigos', bytes: 7000, bg: CIR.bg,
    paint(g, w) {
        const x = cx(w);
        cirHead(g, x, w);
        cirBox(g, x, 60, CW, 420, 'Seus amigos (58, sendo 8 que você conhece de verdade)');
        ['ju', 'thiago', 'carol', 'beto', 'dani', 'marcao', 'mae', 'prof'].forEach((k, i) => {
            const ax = x + 20 + (i % 4) * 184;
            const ay = 104 + Math.floor(i / 4) * 184;
            g.img(`am-${k}`, ax, ay, 120, 120, avatar(k, 120), 7, USERS[k] ? `www.ciranda.com/perfil/${k}` : null);
            if (USERS[k]) g.a(nameOf(k), ax + 60, ay + 128, `www.ciranda.com/perfil/${k}`, { align: 'center', bold: true });
            else g.t(nameOf(k), ax + 60, ay + 128, { align: 'center', bold: true });
            g.t({ ju: 'amiga', thiago: 'da lan', carol: 'da escola', beto: 'primo', dani: 'amiga da Ju', marcao: 'cobrador', mae: 'mãe (conta nova)', prof: 'PERIGO' }[k], ax + 60, ay + 146, { align: 'center', size: 11, color: '#666' });
        });
        return 500;
    }
});
const convidar = () => ({
    title: 'Ciranda — convidar', bytes: 4000, bg: CIR.bg,
    paint(g, w) {
        const x = cx(w);
        cirHead(g, x, w);
        cirBox(g, x + 120, 80, 520, 190, 'Convites');
        g.t('Você tem 0 convites.', x + 150, 124, { size: 20, bold: true, color: '#8a5a1f' });
        g.p('Na Ciranda só entra quem é convidado. Você já deu os seus dez: três para os amigos, um para a mãe (ela insistiu) e seis vendidos na escola por R$ 2,00.\n\nVolte quando a gente resolver dar mais.', x + 150, 158, 460, { lh: 19 });
        return 320;
    }
});
const comunidades = () => ({
    title: 'Ciranda — comunidades', bytes: 9000, bg: CIR.bg,
    paint(g, w) {
        const x = cx(w);
        cirHead(g, x, w);
        cirBox(g, x, 60, CW, 40 + COMMS.length * 70, 'Comunidades em alta');
        COMMS.forEach((m, i) => {
            const y = 96 + i * 70;
            g.box(x + 14, y, 54, 54, '#f1f8f5', '#a9d3c5');
            icon(g.c, m.ic, x + 23, y + 9, 36);
            g.a(m.n, x + 82, y + 2, `www.ciranda.com/comunidade/${i + 1}`, { bold: true, size: 14 });
            g.t(`${m.m.toLocaleString('pt-BR')} membros`, x + 82, y + 22, { size: 11, color: '#888' });
            g.t(m.d, x + 82, y + 38, { size: 11, max: CW - 200 });
            g.btn(joined.has(i) ? 'sair' : 'participar', x + CW - 104, y + 14, 88, 24, () => {
                joined.has(i) ? joined.delete(i) : joined.add(i);
                m.m += joined.has(i) ? 1 : -1;
            });
        });
        return 130 + COMMS.length * 70;
    }
});
const topicSt = newText();
function comunidade(i) {
    const m = COMMS[clamp(i - 1, 0, COMMS.length - 1)];
    const idx = COMMS.indexOf(m);
    return {
        title: `Ciranda — ${m.n}`, bytes: 8000, bg: CIR.bg,
        paint(g, w) {
            const x = cx(w);
            cirHead(g, x, w);
            cirBox(g, x, 60, 180, 260);
            g.box(x + 34, 74, 112, 112, '#f1f8f5', '#a9d3c5');
            icon(g.c, m.ic, x + 54, 94, 72);
            g.p(m.n, x + 10, 196, 160, { bold: true, align: 'center', lh: 17 });
            g.t(`${m.m.toLocaleString('pt-BR')} membros`, x + 90, 240, { align: 'center', size: 11, color: '#888' });
            g.btn(joined.has(idx) ? 'sair' : 'participar', x + 40, 274, 100, 25, () => {
                joined.has(idx) ? joined.delete(idx) : joined.add(idx);
                m.m += joined.has(idx) ? 1 : -1;
            });
            const mx = x + 192;
            const mw = CW - 192;
            cirBox(g, mx, 60, mw, 90, 'descrição');
            g.p(m.d, mx + 14, 96, mw - 28, { lh: 18 });
            cirBox(g, mx, 162, mw, 74 + m.t.length * 50, 'fórum');
            m.t.forEach(([a, b], k) => {
                const y = 196 + k * 50;
                g.box(mx + 10, y, mw - 20, 44, k % 2 ? '#fff' : '#f4faf7');
                g.t(a, mx + 20, y + 6, { bold: true, color: '#1f5cbc', max: mw - 40 });
                g.t(b, mx + 20, y + 24, { size: 11, color: '#555', max: mw - 40 });
            });
            const y = 200 + m.t.length * 50;
            const post = () => {
                const s = topicSt.v.trim();
                if (!s) return;
                m.t.push([s, joined.has(idx) ? 'por Rafa — ninguém respondeu ainda. calma.' : 'por Rafa (visitante) — entra na comunidade antes, po']);
                Object.assign(topicSt, newText());
            };
            g.field('tp', mx + 12, y, mw - 130, 24, topicSt, { hint: 'criar um tópico…', enter: post });
            g.btn('postar', mx + mw - 108, y, 96, 24, post);
            g.a('« todas as comunidades', mx, y + 50, 'www.ciranda.com/comunidades');
            return y + 90;
        }
    };
}

/* =============== FotoDiário: flog =============== */

const FLOG = [
    { ph: 'espelho', d: '15/10/2004', t: 'eu e meu flash', s: 'cortei a franja sozinha. antes q alguem fale: EU SEI. comenta aeee :P', c: [['caroool', 'lindaaaaa! ficou d+'], ['dani_dark', 'afff inveja branca'], ['thi4g0_sk', 'esse espelho é da casa do 98?'], ['bilu_fan', 'oi sou nova aki add meu flog']] },
    { ph: 'show', d: '14/10/2004', t: 'banda larga ao vivo!!!', s: 'melhor noite da vida. perdi a voz e um tenis. (8)', c: [['caroool', 'EU TAVA LÁ'], ['anonimo', 'essa banda se vendeu']] },
    { ph: 'cachorro', d: '12/10/2004', t: 'o Bilu do Rafa', s: 'ele não parava quieto. o Bilu, não o Rafa. o Rafa ficou MUITO quieto rs', c: [['rafinha_16', 'oi'], ['caroool', 'rafa fala alguma coisa kkkkk']] },
    { ph: 'praia', d: '10/10/2004', t: 'saudade de janeiro', s: 'pq a gente não mora na praia?', c: [['dani_dark', 'pq é caro'], ['rafinha_16', 'saudade tb']] },
    { ph: 'antena', d: '08/10/2004', t: 'da janela', s: 'chuva na antena, saudade pequena...', c: [['caroool', 'poeta'], ['rafinha_16', 'gostei da foto']] }
];
const flogSt = newText();
function flog(path) {
    const i = clamp((parseInt(path.split('/')[1], 10) || 1) - 1, 0, FLOG.length - 1);
    const f = FLOG[i];
    return {
        title: `FotoDiário — ju_rock: ${f.t}`, bytes: 9000, bg: '#17131c',
        paint(g, w) {
            const x = cx(w);
            const c = g.c;
            g.box(0, 0, w, 40, '#c23a7a');
            g.t('foto', x, 8, { size: 22, bold: true, fam: TITLE, color: '#fff' });
            g.t('diário', x + 50, 8, { size: 22, bold: true, italic: true, fam: TITLE, color: '#ffd0e4' });
            g.t('uma foto por dia (a segunda é paga)', x + CW, 14, { align: 'right', color: '#ffe0ee', size: 11 });
            g.t('ju_rock', x, 52, { size: 24, bold: true, color: '#ff8ac0', fam: TITLE });
            g.t('São Paulo, BR  |  1.204 visitas  |  gold camera desde nunca', x + 110, 62, { size: 11, color: '#9a8fa8' });
            // miniaturas
            FLOG.forEach((p, k) => {
                const y = 92 + k * 82;
                g.img(`fl-t${k}`, x, y, 92, 69, photo(p.ph), 4, `www.fotodiario.net/ju_rock/${k + 1}`);
                g.box(x, y, 92, 69, null, k === i ? '#ff8ac0' : '#4a4256');
            });
            // foto do dia
            g.box(x + 106, 92, 452, 342, '#fff');
            g.img(`fl-${f.ph}`, x + 112, 98, 440, 330, photo(f.ph), 34);
            g.t(f.t, x + 106, 446, { size: 18, bold: true, color: '#fff', fam: TITLE });
            g.t(f.d, x + 558, 450, { align: 'right', color: '#9a8fa8', size: 11 });
            const y = g.rich(f.s, x + 106, 474, 450, { color: '#e2d8ea', size: 13 });
            let nx = x + 106;
            if (i > 0) nx += g.a('« mais nova', nx, y + 6, `www.fotodiario.net/ju_rock/${i}`, { color: '#ff8ac0' }) + 20;
            if (i < FLOG.length - 1) g.a('mais antiga »', nx, y + 6, `www.fotodiario.net/ju_rock/${i + 2}`, { color: '#ff8ac0' });
            // comentários
            const sx = x + 572;
            const sw = 188;
            g.box(sx, 92, sw, 26, '#2a2234');
            g.t(`comentários (${f.c.length}/20)`, sx + 8, 105, { mid: true, bold: true, color: '#ffd0e4', size: 11 });
            let cy = 126;
            f.c.forEach(([n, s]) => {
                g.t(n, sx + 4, cy, { bold: true, size: 11, color: n === 'rafinha_16' ? '#ffd36a' : '#8ad0ff' });
                cy = g.rich(s, sx + 4, cy + 15, sw - 8, { size: 11, color: '#e2d8ea', lh: 15 }) + 9;
            });
            const send = () => {
                const s = flogSt.v.trim();
                if (!s) return;
                f.c.push(['rafinha_16', s]);
                Object.assign(flogSt, newText());
                g.os.sound('msgOut');
                g.os.later(rand(5, 9), () => {
                    f.c.push(['ju_rock', pick(['brigadaaa rafa :$', 'awnnn (L)', 'só vc comenta de verdade', 'rsrsrs bobo'])]);
                    g.b.win.dirty = true;
                });
            };
            cy = Math.max(cy + 6, 300);
            g.field('fc', sx, cy, sw, 24, flogSt, { hint: 'comenta ae...', enter: send, size: 11 });
            g.btn('comentar', sx + sw - 84, cy + 30, 84, 24, send);
            blob(c, sx + 12, cy + 42, 4, 4, '#4ce04c');
            g.t('1 on-line (você)', sx + 22, cy + 36, { size: 10, color: '#9a8fa8' });
            return Math.max(y + 50, 520, cy + 80);
        }
    };
}

/* =============== Cidadela: home page pessoal =============== */

let hits = store.get('visitas', 426);
const guest = store.get('visitasLivro', []);
const gName = newText('');
const gMsg = newText('');
const GUEST0 = [['Beto', 'site mto loko primo! mas tira a musica'], ['Thiagão', 'primeiro!!!!1'], ['anônimo', 'vim pelo achaqui procurando receita de bolo'], ['~*Ju*~', 'adorei as estrelinhas :D']];
function cidadela() {
    return {
        title: '*** HOME PAGE DO RAFINHA *** SEJA BEM-VINDO!!!', bytes: 14000, bg: '#050514',
        enter() { store.set('visitas', ++hits); },
        paint(g, w) {
            const c = g.c;
            const t = g.time;
            g.anim(12);
            // fundo estrelado repetido, claro
            g.b.stars ??= Array.from({ length: 26 }, (_, i) => [seeded(i * 7 + 1)() * 160, seeded(i * 13 + 5)() * 160, seeded(i * 3 + 9)()]);
            const y0 = Math.max(0, Math.floor((g.b.sc.scroll || 0) / 160)) * 160;
            for (let ty = y0; ty < y0 + 800; ty += 160) for (let tx = 0; tx < w; tx += 160) for (const [sx, sy, k] of g.b.stars) {
                c.fillStyle = k > 0.8 ? '#ffe9a0' : k > 0.5 ? '#9fb8ff' : '#fff';
                const s = k > 0.86 ? 2.4 : 1.3;
                c.fillRect(tx + sx, ty + sy, s, s);
            }
            const x = cx(w);
            const m = x + CW / 2;
            const blink = t % 1 < 0.6;
            const rainbow = (s, y, size) => {
                c.font = font(size, true, false, COMIC);
                let lx = m - c.measureText(s).width / 2;
                [...s].forEach((ch, i) => {
                    const wv = Math.sin(t * 5 + i * 0.5) * 4;
                    lx += g.t(ch, lx, y + wv, { size, bold: true, fam: COMIC, color: `hsl(${(i * 24 + t * 120) % 360},100%,65%)`, shadow: '#000' });
                });
            };
            rainbow('HOME PAGE DO RAFINHA', 22, 40);
            // letreiro
            g.box(x, 84, CW, 24, '#00007a', '#ffd36a');
            c.save();
            c.beginPath();
            c.rect(x + 2, 85, CW - 4, 22);
            c.clip();
            const mq = '*** SEJA BEM-VINDO À MINHA HOME PAGE!!! *** NÃO REPARE A BAGUNÇA *** ASSINE O LIVRO DE VISITAS OU SEU PC VAI TRAVAR (brincadeira) *** ATUALIZADO EM 16/10/2004 *** ';
            c.font = font(13, true, false, COMIC);
            const mqw = c.measureText(mq).width;
            const off = (t * 70) % mqw;
            for (let k = 0; k < 2; k++) g.t(mq, x + 4 - off + k * mqw, 88, { size: 13, bold: true, fam: COMIC, color: '#ffff5a' });
            c.restore();
            // em construção animado
            for (const sx of [x + 14, x + CW - 134]) {
                g.img('constr', sx, 124, 120, 34, (d, iw, ih) => {
                    rect(d, 0, 0, iw, ih, '#ffd800');
                    d.fillStyle = '#111';
                    for (let i = -2; i < 10; i++) {
                        d.beginPath();
                        d.moveTo(i * 20, ih);
                        d.lineTo(i * 20 + 10, ih);
                        d.lineTo(i * 20 + 30, 0);
                        d.lineTo(i * 20 + 20, 0);
                        d.fill();
                    }
                    rect(d, 12, 8, iw - 24, 18, '#ffd800');
                    d.font = font(11, true);
                    d.textAlign = 'center';
                    d.fillStyle = '#111';
                    d.fillText('EM CONSTRUÇÃO', iw / 2, 21, iw - 10);
                }, 5);
            }
            digger(c, m, 158, t);
            g.box(x, 176, CW, 3, hgrad(c, x, x + CW, '#f00', '#ff0', '#0f0', '#0ff', '#00f', '#f0f', '#f00'));
            // menu
            const T = (s, tx, y, o = {}) => g.t(s, tx, y, { fam: COMIC, color: '#fff', size: 13, ...o });
            g.box(x, 194, 170, 330, 'rgba(0,0,60,.85)', '#5a7aff');
            T('MENU', x + 85, 204, { align: 'center', bold: true, color: '#ffff5a', size: 16 });
            [['Minha banda favorita', 'www.palhetada.com.br'], ['Flog da Ju ;)', 'www.fotodiario.net/ju_rock'], ['Minha Ciranda', 'www.ciranda.com'], ['Joguinhos', 'www.jogosdoze.com.br'], ['Macetes secretos', 'www.cidadela.com.br/neopolis/1337/macetes'], ['Página do Beto', 'www.cidadela.com.br/neopolis/1338']].forEach(([s, u], i) => {
                const y = 238 + i * 30;
                const sp = t * 3 + i;
                blob(c, x + 18, y + 8, 6 * Math.abs(Math.cos(sp)) + 0.6, 6, '#ffd36a', '#8a5a00', 0.8);
                g.a(s, x + 32, y, u, { color: '#7affff', fam: COMIC, size: 12, hover: '#ff5aff' });
            });
            g.img('melhor', x + 41, 436, 88, 31, (d, iw, ih) => {
                rect(d, 0, 0, iw, ih, hgrad(d, 0, iw, '#0a2a7a', '#3a8ae0'), '#fff');
                icon(d, 'globe', 4, 5, 20);
                d.font = font(9, true);
                d.textAlign = 'left';
                d.fillStyle = '#fff';
                d.fillText('ÓRBITA 6', 28, 14);
                d.fillText('OBRIGATÓRIO', 28, 25, 56);
            }, 2);
            g.img('nota10', x + 41, 474, 88, 31, (d, iw, ih) => {
                rect(d, 0, 0, iw, ih, '#111', '#5dff6a');
                d.font = font(10, true, false, MONO);
                d.textAlign = 'center';
                d.fillStyle = '#5dff6a';
                d.fillText('SITE NOTA 10', iw / 2, 14);
                d.fillText('(dei eu mesmo)', iw / 2, 25);
            }, 2);
            // miolo
            const bx = x + 186;
            const bw = CW - 186;
            g.box(bx, 194, bw, 330, 'rgba(0,0,60,.85)', '#5a7aff');
            T('Quem sou eu???', bx + 16, 204, { bold: true, color: blink ? '#ff5a5a' : '#ffff5a', size: 18 });
            g.p('Oi! Eu sou o Rafinha, tenho 14 (quase 15) anos e moro em São Paulo. Fiz esta página SOZINHO (o Beto só ajudou no começo, no meio e no fim).\n\nGosto de: computador, rock, skate, pão de queijo.\nNão gosto de: matemática, popup, quando tiram o telefone do gancho.', bx + 16, 236, bw - 190, { fam: COMIC, color: '#fff', size: 13, lh: 20 });
            g.img('rafapg', bx + bw - 160, 210, 144, 144, (d, iw, ih) => {
                d.drawImage(avatar('rafa', 144), 0, 0);
                rect(d, 0, 0, iw, ih, null, '#ffd36a');
            }, 12);
            T('eu (cara de sério)', bx + bw - 88, 358, { align: 'center', size: 11, color: '#ffd36a' });
            flame(c, bx + 40, 512, t);
            flame(c, bx + bw - 40, 512, t + 1.7);
            T('Você é o visitante número', bx + bw / 2, 426, { align: 'center' });
            const ds = String(hits).padStart(6, '0');
            [...ds].forEach((d, i) => {
                const dx = bx + bw / 2 - 72 + i * 24;
                rrect(c, dx, 450, 22, 32, 2, vgrad(c, 450, 482, '#3a3a3a', '#000', '#2a2a2a'), '#888');
                g.t(d, dx + 11, 466, { mid: true, align: 'center', bold: true, size: 22, color: '#ff4a2a', fam: MONO });
            });
            if (blink) T('ASSINE O LIVRO DE VISITAS!!!', bx + bw / 2, 494, { align: 'center', bold: true, color: '#5dff6a' });
            // livro de visitas
            const all = [...guest, ...GUEST0];
            const gh = 150 + Math.min(all.length, 8) * 44;
            g.box(x, 540, CW, gh, 'rgba(40,0,50,.88)', '#ff5aff');
            T('Livro de visitas', x + 16, 550, { bold: true, size: 18, color: '#ff8aff' });
            T('Nome:', x + 16, 588);
            g.field('gn', x + 100, 584, 180, 24, gName);
            T('Recado:', x + 16, 620);
            g.field('gm', x + 100, 616, CW - 230, 24, gMsg, { enter: sign });
            g.btn('ASSINAR', x + CW - 118, 615, 100, 26, sign);
            function sign() {
                const s = gMsg.v.trim();
                if (!s) return;
                guest.unshift([gName.v.trim() || 'visitante misterioso', s]);
                guest.length = Math.min(guest.length, 12);
                store.set('visitasLivro', guest);
                Object.assign(gMsg, newText());
                g.os.sound('ding');
            }
            all.slice(0, 8).forEach(([n, s], i) => {
                const y = 656 + i * 44;
                g.box(x + 12, y, CW - 24, 38, i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.1)');
                T(`${n}:`, x + 22, y + 11, { bold: true, color: '#ffd36a', max: 150 });
                g.rich(s.slice(0, 80), x + 184, y + 12, CW - 220, { color: '#fff', size: 13 });
            });
            const y = 560 + gh;
            T('Este site faz parte do WebRing "Sites de Amigos do Beto"', m, y, { align: 'center', size: 12, color: '#9fb8ff' });
            g.a('« anterior', m - 120, y + 22, 'www.cidadela.com.br/neopolis/1338', { color: '#7affff' });
            g.a('sorteio', m - 20, y + 22, () => g.b.go(pick(INDEX)[1]), { color: '#7affff' });
            g.a('próximo »', m + 60, y + 22, 'www.jogosdoze.com.br', { color: '#7affff' });
            return y + 60;
        }
    };
}
function digger(c, x, y, t) {
    const a = Math.sin(t * 7) * 0.5;
    c.save();
    c.translate(x, y);
    c.strokeStyle = '#ffd800';
    c.lineWidth = 3;
    c.lineCap = 'round';
    blob(c, 0, -30, 5, 5, '#ffd800');
    c.beginPath();
    c.moveTo(0, -24);
    c.lineTo(-3, -10);
    c.lineTo(-10, 4);
    c.moveTo(-3, -10);
    c.lineTo(6, 4);
    c.moveTo(-1, -20);
    c.lineTo(14, -14 + a * 8);
    c.stroke();
    c.strokeStyle = '#c0c0c0';
    c.beginPath();
    c.moveTo(6, -22 + a * 6);
    c.lineTo(24, -2 + a * 10);
    c.stroke();
    blob(c, 34, 4, 12, 7, '#b0703a');
    for (let i = 0; i < 4; i++) {
        const k = (t * 1.4 + i / 4) % 1;
        blob(c, 26 + k * 18, -2 - Math.sin(k * 3.14) * 18, 1.6, 1.6, '#d09050');
    }
    c.restore();
}
function flame(c, x, y, t) {
    for (let i = 0; i < 9; i++) {
        const k = (t * 1.5 + i / 9) % 1;
        const s = (1 - k) * 13 + 2;
        blob(c, x + Math.sin(t * 6 + i * 2) * 4 * k, y - 6 - k * 40, s, s * 1.25, `rgba(255,${Math.round(210 - k * 190)},${Math.round(60 - k * 60)},${0.75 - k * 0.6})`);
    }
}
const macetes = () => ({
    title: 'MACETES SECRETOS', bytes: 4000, bg: '#001a00',
    paint(g, w) {
        const x = cx(w);
        const T = (s, y, o) => g.t(s, x + 20, y, { fam: MONO, size: 14, color: '#5dff6a', ...o });
        T('>>> MACETES SECRETOS DO RAFINHA <<<', 24, { size: 20, bold: true });
        ['1. No Labirinto Zero, a munição boa fica em becos sem saída.', '2. No Prompt de comando, digite xyzzy. NÃO CONTE PRA NINGUÉM.', '3. Tem um disquete que não é pra abrir. Então abra.', '4. Fechar popup abre popup. O segredo é não fechar. Ou fechar rápido.', '5. A Ju responde diferente se você perguntar do cinema.', '6. Segure CTRL+ALT+DEL para ver quem está comendo a memória.', '7. Ligue o PC com o disco de boot: tem cobrinha.'].forEach((s, i) => T(s, 76 + i * 30));
        g.a('voltar pra home', x + 20, 306, 'www.cidadela.com.br/neopolis/1337', { color: '#fff' });
        return 350;
    }
});
const beto = () => ({
    title: 'BETO INFORMATICA', bytes: 5000, bg: '#c0c0c0',
    paint(g, w) {
        const x = cx(w);
        g.t('BETO INFORMÁTICA', x + CW / 2, 24, { size: 32, bold: true, align: 'center', color: '#00007a', fam: SERIF });
        g.t('"Se quebrou, fui eu. Se funcionou, também."', x + CW / 2, 66, { italic: true, align: 'center', size: 14, fam: SERIF });
        const R = [['Formatação + cópia do sistema', 'R$ 40,00'], ['Formatação sem perguntar o que salvar', 'R$ 25,00'], ['Remoção de barras do navegador', 'R$ 10,00 cada'], ['Limpeza do mouse (tirar a bolinha)', 'R$ 2,00'], ['Gravar CD de MP3 (12 álbuns!)', 'R$ 5,00'], ['Explicar para a sua mãe', 'sob consulta']];
        g.box(x + 120, 104, 520, R.length * 30 + 4, '#fff', '#000');
        R.forEach(([a, b], i) => {
            g.box(x + 122, 106 + i * 30, 516, 29, i % 2 ? '#e4e4e4' : '#fff');
            g.t(a, x + 134, 114 + i * 30, { size: 13, fam: SERIF });
            g.t(b, x + 628, 114 + i * 30, { size: 13, fam: SERIF, bold: true, align: 'right' });
        });
        bust(g.c, x + 60, 300, 1.2, PEOPLE.beto);
        g.t('Tratar no Papo ou gritar na janela.', x + CW / 2, 320, { align: 'center', fam: SERIF, size: 14 });
        g.a('Voltar para a página do Rafinha', x + CW / 2, 350, 'www.cidadela.com.br/neopolis/1337', { align: 'center' });
        return 400;
    }
});

/* =============== Palhetada: cifras =============== */

const CIFRAS = {
    verao: ['G', 'D', 'Em', 'C'], pulso: ['Em', 'G', 'Am', 'B7'], garagem: ['A5', 'D5', 'E5', 'A5'], chuva: ['Am', 'F', 'C', 'G'], fliper: ['Dm', 'Bb', 'F', 'C']
};
const NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SHAPES = { G: '320003', D: 'xx0232', Em: '022000', C: 'x32010', Am: 'x02210', F: '133211', B7: 'x21202', Dm: 'xx0231', Bb: 'x13331', A5: 'x022xx', D5: 'xx023x', E5: '022xxx', A: 'x02220', E: '022100', Bm: 'x24432', Gm: '355333', 'F#m': '244222', B: 'x24442', Cm: 'x35543' };
const trans = (ch, n) => {
    const m = ch.match(/^([A-G][b#]?)(.*)$/);
    return NOTES[(NOTES.indexOf(m[1]) + n + 120) % 12] + m[2];
};
const palHead = (g, x, w) => {
    g.box(0, 0, w, 54, vgrad(g.c, 0, 54, '#3a2a1c', '#6a4526'));
    for (let i = 0; i < 6; i++) g.box(0, 8 + i * 8, w, i < 3 ? 1 : 1.6, 'rgba(230,200,140,.35)');
    g.t('palhetada', x, 11, { size: 28, bold: true, italic: true, fam: SERIF, color: '#ffe0a0', shadow: '#000' });
    g.t('cifras, letras e dedos doendo', x + 180, 25, { size: 12, color: '#e8cfa0' });
    g.a('capa', x + CW - 120, 22, 'www.palhetada.com.br', { color: '#ffe0a0' });
    g.a('portal', x + CW - 60, 22, 'www.tamborim.com.br', { color: '#ffe0a0' });
};
const palhetada = () => ({
    title: 'Palhetada — cifras e letras', bytes: 8000, bg: '#f7efe0', popup: true,
    paint(g, w) {
        const x = cx(w);
        palHead(g, x, w);
        g.t('As mais tocadas da semana', x, 74, { size: 20, bold: true, fam: SERIF, color: '#5a3416' });
        TRACKS.forEach((t, i) => {
            const y = 110 + i * 54;
            g.box(x, y, 500, 46, i % 2 ? '#fffaf0' : '#f0e2c6', '#d8c090');
            g.t(`${i + 1}º`, x + 16, y + 23, { mid: true, size: 20, bold: true, fam: SERIF, color: '#b0702a' });
            g.a(t.title, x + 62, y + 6, `www.palhetada.com.br/cifra/${t.id}`, { size: 15, bold: true, color: '#7a2f10' });
            g.t(t.artist, x + 62, y + 27, { size: 11, color: '#7a6a50' });
            g.t(`${(9200 - i * 1310).toLocaleString('pt-BR')} acessos`, x + 490, y + 23, { mid: true, align: 'right', size: 11, color: '#7a6a50' });
        });
        const sx = x + 520;
        g.box(sx, 110, 240, 262, '#fffaf0', '#d8c090');
        g.t('Dica do Mestre Palheta', sx + 14, 120, { bold: true, fam: SERIF, size: 14, color: '#5a3416' });
        g.p('Pestana dói. Vai doer por três meses. Depois disso você toca F sem pensar e pensa em vender o violão por causa do Bm.\n\nToda música brasileira de 2004 cabe em quatro acordes. As de 2003 cabiam em três.', sx + 14, 146, 212, { lh: 18 });
        g.a('Pedir cifra', sx + 14, 334, 'www.palhetada.com.br/pedido');
        return 420;
    }
});
let tone = 0;
function cifra(id) {
    const t = TRACKS.find((k) => k.id === id);
    if (!t) return null;
    tone = 0;
    return {
        title: `Cifra: ${t.title} — ${t.artist}`, bytes: 7000, bg: '#f7efe0',
        paint(g, w) {
            const x = cx(w);
            palHead(g, x, w);
            const ch = CIFRAS[id].map((k) => trans(k, tone));
            g.t(t.title, x, 72, { size: 26, bold: true, fam: SERIF, color: '#5a3416' });
            g.t(t.artist, x, 106, { size: 14, color: '#7a6a50', fam: SERIF });
            g.t(`Tom: ${ch[0]}`, x + 330, 82, { bold: true, size: 14, color: '#b0702a' });
            g.btn('−½', x + 420, 76, 40, 26, () => { tone--; });
            g.btn('+½', x + 464, 76, 40, 26, () => { tone++; });
            const on = g.os.player.playing && g.os.player.id === id;
            g.btn(on ? 'Pausar' : 'Ouvir junto', x + 330, 110, 174, 27, () => (on ? g.os.player.pause() : g.os.player.play(id)), { icon: 'lhamp' });
            let y = 150;
            const L = LETRAS[id];
            L.forEach((ln, i) => {
                if (!ln) {
                    y += 14;
                    return;
                }
                const a = ch[(i * 2) % 4];
                const b = ch[(i * 2 + 1) % 4];
                g.t(a, x, y, { bold: true, color: '#c0560a', fam: MONO, size: 13 });
                g.t(b, x + 150 + (i % 3) * 20, y, { bold: true, color: '#c0560a', fam: MONO, size: 13 });
                g.t(ln, x, y + 17, { fam: MONO, size: 13, color: '#2a1a0c' });
                y += 40;
            });
            const sx = x + 540;
            g.box(sx, 72, 220, 306, '#fffaf0', '#d8c090');
            g.t('Acordes', sx + 14, 82, { bold: true, fam: SERIF, size: 14, color: '#5a3416' });
            [...new Set(ch)].forEach((k, i) => chord(g.c, k, sx + 30 + (i % 2) * 104, 124 + Math.floor(i / 2) * 124));
            g.t('enviado por: beto_guitar (nota 4)', x, y + 14, { size: 11, color: '#7a6a50' });
            g.t('Achou erro? Todo mundo achou. Ninguém arruma.', x, y + 32, { size: 11, color: '#7a6a50' });
            return Math.max(y + 60, 410);
        }
    };
}
function chord(c, name, x, y) {
    c.font = font(15, true, false, SERIF);
    c.textAlign = 'center';
    c.fillStyle = '#5a3416';
    c.fillText(name, x + 30, y - 6);
    const s = SHAPES[name];
    rect(c, x, y + 6, 60, 3, '#3a2a1c');
    c.strokeStyle = '#8a6a40';
    c.lineWidth = 1;
    for (let i = 0; i < 6; i++) rect(c, x + i * 12, y + 6, 1, 72, '#8a6a40');
    for (let i = 1; i < 6; i++) rect(c, x, y + 6 + i * 14.4, 61, 1, '#8a6a40');
    if (!s) {
        c.font = font(10);
        c.fillStyle = '#7a6a50';
        c.fillText('(se vira)', x + 30, y + 46);
        return;
    }
    [...s].forEach((f, i) => {
        const px = x + i * 12 + 0.5;
        if (f === 'x' || f === '0') {
            c.font = font(9, true);
            c.fillStyle = '#5a3416';
            c.fillText(f === 'x' ? '×' : '○', px, y + 4);
        } else blob(c, px, y + 6 + (Number(f) - 0.5) * 14.4, 5, 5, '#c0560a');
    });
}

/* =============== Jogos do Zé =============== */

const zeHead = (g, x, w) => {
    g.box(0, 0, w, 60, vgrad(g.c, 0, 60, '#3ac0f0', '#0a6ab8'));
    g.t('JOGOS DO ZÉ', x, 12, { size: 32, bold: true, fam: TITLE, color: '#ffe95a', shadow: '#003a70' });
    icon(g.c, 'pad', x + 244, 8, 42);
    g.a('todos os jogos', x + CW, 24, 'www.jogosdoze.com.br', { align: 'right', color: '#fff' });
};
const GAMES = [['embaixadinha', 'Embaixadinha 2004', 'Não deixe a bola cair. Recorde do Thiagão: 47.', '#2f9a3a'], ['mosca', 'Mosca na Sopa', '30 segundos. Uma sopa. Muitas moscas.', '#c0560a']];
const jogos = () => ({
    title: 'Jogos do Zé — joguinhos on-line', bytes: 9000, bg: '#dff3ff', popup: true,
    paint(g, w) {
        const x = cx(w);
        zeHead(g, x, w);
        banner(g, 'ad-toque', x, 72, CW, 50, 'TOQUES POLIFÔNICOS!!!', 'Mande CHUVA para 40404 e receba o hit', ['#7a1fb0', '#e24a8c', '#7a1fb0'], 'www.carinhafeliz.com.br');
        GAMES.forEach(([id, n, d, col], i) => {
            const bx = x + i * 384;
            g.box(bx, 138, 374, 262, '#fff', '#0a6ab8', 8);
            g.img(`gm-${id}`, bx + 12, 150, 350, 170, (c, iw, ih) => {
                rect(c, 0, 0, iw, ih, vgrad(c, 0, ih, '#8fd0ff', col));
                if (id === 'mosca') {
                    blob(c, iw / 2, ih - 20, 150, 60, '#fff', '#8a8a8a', 2);
                    blob(c, iw / 2, ih - 28, 126, 44, rgrad(c, iw / 2, ih - 40, 130, '#ffb04a', '#d8661a'));
                    fly(c, iw / 2 - 30, 70, 3, 0);
                    fly(c, iw / 2 + 60, 110, 2.2, 1);
                } else {
                    rect(c, 0, ih - 40, iw, 40, '#3f8a2f');
                    ball(c, iw / 2, 70, 40, 0.4);
                }
            }, 15, `www.jogosdoze.com.br/${id}`);
            g.t(n, bx + 14, 330, { size: 17, bold: true, fam: TITLE, color: '#0a4a88' });
            g.t(d, bx + 14, 354, { size: 12, color: '#444' });
            g.btn('JOGAR', bx + 262, 324, 96, 26, () => g.b.go(`www.jogosdoze.com.br/${id}`), { bold: true });
            g.t(`Recorde: ${store.get(id, 0)}`, bx + 14, 376, { size: 11, color: '#888' });
        });
        g.t('Em breve: "Corrida do Fusca" (o Zé está de recuperação em física)', x, 420, { color: '#0a4a88' });
        return 460;
    }
});
function ball(c, x, y, r, a) {
    blob(c, x, y, r, r, rgrad(c, x - r * 0.35, y - r * 0.4, r * 1.5, '#fff', '#e4e4e0', '#9a9a94'), '#333', 1);
    c.save();
    c.beginPath();
    c.arc(x, y, r - 0.5, 0, 7);
    c.clip();
    c.translate(x, y);
    c.rotate(a);
    const pent = (px, py, s, rt) => {
        c.beginPath();
        for (let i = 0; i < 5; i++) {
            const an = rt + (i * Math.PI * 2) / 5;
            c.lineTo(px + Math.cos(an) * s, py + Math.sin(an) * s);
        }
        c.closePath();
        c.fillStyle = '#1c1c20';
        c.fill();
    };
    pent(0, 0, r * 0.34, -Math.PI / 2);
    c.strokeStyle = '#444';
    c.lineWidth = Math.max(0.8, r / 26);
    for (let i = 0; i < 5; i++) {
        const an = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        pent(Math.cos(an) * r * 0.98, Math.sin(an) * r * 0.98, r * 0.34, an + Math.PI);
        c.beginPath();
        c.moveTo(Math.cos(an) * r * 0.34, Math.sin(an) * r * 0.34);
        c.lineTo(Math.cos(an) * r * 0.66, Math.sin(an) * r * 0.66);
        c.stroke();
    }
    c.restore();
    blob(c, x - r * 0.35, y - r * 0.45, r * 0.3, r * 0.2, 'rgba(255,255,255,.75)', null, 1, -0.5);
}
const GW = 560;
const GH = 380;
function embaixadinha() {
    const S = { on: false, x: GW / 2, y: 120, vx: 0, vy: 0, a: 0, va: 0, pts: 0, best: store.get('embaixadinha', 0), msg: '', fx: [] };
    const R = () => Math.max(24, 38 - S.pts * 0.25);
    const kick = (e) => {
        if (!S.on) {
            Object.assign(S, { on: true, x: GW / 2, y: 150, vx: 0, vy: -330, pts: 0, msg: '' });
            return;
        }
        const dx = e.x - S.x;
        const dy = e.y - S.y;
        if (Math.hypot(dx, dy) > R() + 14) return;
        S.vy = -430 - Math.random() * 60 - S.pts;
        S.vx = clamp(S.vx * 0.3 - dx * 7 + rand(-30, 30), -330, 330);
        S.va = -dx * 0.18;
        S.pts++;
        S.fx.push([e.x, e.y, 0]);
        pg.b.os.sound('click');
        if (S.pts === 10) S.msg = 'Boa!';
        if (S.pts === 25) S.msg = 'CRAQUE!';
        if (S.pts === 48) S.msg = 'PASSOU O THIAGÃO!!!';
    };
    const pg = {
        title: 'Embaixadinha 2004 — Jogos do Zé', bytes: 6000, bg: '#dff3ff',
        tick(dt) {
            S.fx.forEach((f) => { f[2] += dt * 3; });
            S.fx = S.fx.filter((f) => f[2] < 1);
            if (!S.on) return;
            S.vy += 900 * dt;
            S.x += S.vx * dt;
            S.y += S.vy * dt;
            S.a += S.va * dt;
            const r = R();
            if (S.x < r || S.x > GW - r) {
                S.vx *= -0.8;
                S.x = clamp(S.x, r, GW - r);
            }
            if (S.y > GH - 34 - r) {
                S.on = false;
                S.y = GH - 34 - r;
                S.msg = S.pts > S.best ? 'NOVO RECORDE!' : pick(['A bola caiu.', 'Quase.', 'O vento atrapalhou.']);
                pg.b.os.sound('hurt');
                if (S.pts > S.best) store.set('embaixadinha', (S.best = S.pts));
            }
        },
        paint(g, w) {
            pg.b = g.b;
            const x = cx(w);
            const c = g.c;
            zeHead(g, x, w);
            const k = g.b.need('swf-emb', 58 * 1024);
            const gx = x;
            const gy = 74;
            if (k < 1) {
                g.box(gx, gy, GW, GH, '#111');
                g.t('Carregando o jogo…', gx + GW / 2, gy + 160, { align: 'center', color: '#fff', size: 16 });
                g.box(gx + 160, gy + 194, 240, 14, null, '#fff');
                g.box(gx + 163, gy + 197, 234 * k, 8, '#ffe95a');
                g.t(`${Math.round(k * 100)}% de 58 KB`, gx + GW / 2, gy + 220, { align: 'center', color: '#aaa', size: 11 });
            } else {
                g.anim(30);
                g.ui.push(gx, gy, GW, GH);
                rect(c, 0, 0, GW, GH, vgrad(c, 0, GH, '#5ab4f0', '#c9ecff'));
                for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) blob(c, ((g.time * 6 + i * 170) % (GW + 160)) - 80 + j * 24, 60 + (i % 2) * 40 - (j % 2) * 10, 28, 18, 'rgba(255,255,255,.75)');
                rect(c, 0, GH - 90, GW, 60, '#8a9ab0');
                for (let i = 0; i < 26; i++) rect(c, i * 22, GH - 90 + (i % 3) * 4, 20, 60, ['#c9b090', '#a8886a', '#b9c4d0'][i % 3]);
                rect(c, 0, GH - 36, GW, 36, vgrad(c, GH - 36, GH, '#4aa838', '#2a7a20'));
                blob(c, S.x, GH - 30, R() * clamp(S.y / GH, 0.3, 1), 6, 'rgba(0,0,0,.3)');
                g.t(String(S.pts), GW / 2, 40, { size: 72, bold: true, align: 'center', color: 'rgba(255,255,255,.75)', fam: TITLE });
                ball(c, S.x, S.y, R(), S.a);
                for (const [fx, fy, ft] of S.fx) {
                    c.globalAlpha = 1 - ft;
                    blob(c, fx, fy, 10 + ft * 30, 10 + ft * 30, null, '#fff', 3);
                    c.globalAlpha = 1;
                }
                if (S.msg) g.t(S.msg, GW / 2, 130, { size: 24, bold: true, align: 'center', color: '#ffe95a', shadow: '#003a70', fam: TITLE });
                if (!S.on) g.t('Clique para chutar. Depois, clique NA bola.', GW / 2, GH - 70, { size: 15, bold: true, align: 'center', color: '#fff', shadow: true });
                g.ui.hot('emb', 0, 0, GW, GH, { down: kick, cursor: S.on ? 'cross' : 'hand' });
                g.ui.pop();
            }
            g.box(gx, gy, GW, GH, null, '#0a4a88');
            const sx = x + GW + 14;
            g.box(sx, gy, 186, 200, '#fff', '#0a6ab8', 6);
            g.t('RANKING', sx + 93, gy + 12, { align: 'center', bold: true, color: '#0a4a88' });
            [['Thiagão', 47], ['Zé', 41], ['Beto', 33], ['Rafa', S.best], ['Mãe do Rafa', 2]].sort((a, b) => b[1] - a[1]).forEach(([n, v], i) => {
                g.t(`${i + 1}. ${n}`, sx + 14, gy + 42 + i * 24, { bold: n === 'Rafa', color: n === 'Rafa' ? '#c0560a' : '#222' });
                g.t(String(v), sx + 172, gy + 42 + i * 24, { align: 'right', bold: true });
            });
            g.p('Toque embaixo da bola, do lado contrário para onde ela precisa ir. Ela encolhe a cada toque.', sx + 4, gy + 214, 180, { size: 11, color: '#345' });
            return gy + GH + 20;
        }
    };
    return pg;
}
function fly(c, x, y, s, t) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    const f = Math.sin(t * 60) * 0.4;
    c.rotate(Math.sin(t * 3) * 0.3);
    blob(c, -6, -5, 7, 3.4, 'rgba(210,230,255,.75)', '#667', 0.4, 0.6 + f);
    blob(c, 6, -5, 7, 3.4, 'rgba(210,230,255,.75)', '#667', 0.4, -0.6 - f);
    blob(c, 0, 0, 4, 6, '#1c2030', '#000', 0.4);
    blob(c, 0, -6, 3.4, 3, '#2a3044');
    blob(c, -1.8, -7, 1.4, 1.6, '#c22b2b');
    blob(c, 1.8, -7, 1.4, 1.6, '#c22b2b');
    c.restore();
}
function mosca() {
    const S = { on: false, t: 30, pts: 0, best: store.get('mosca', 0), f: [], sp: [] };
    const spawn = () => ({ x: rand(40, GW - 40), y: rand(40, GH - 80), a: rand(0, 6), v: rand(90, 170) + S.pts * 5, n: 0 });
    const pg = {
        title: 'Mosca na Sopa — Jogos do Zé', bytes: 6000, bg: '#dff3ff',
        tick(dt) {
            if (!S.on) return;
            S.t -= dt;
            for (const f of S.f) {
                f.n -= dt;
                if (f.n < 0) {
                    f.n = rand(0.15, 0.7);
                    f.a += rand(-1.6, 1.6);
                }
                f.x += Math.cos(f.a) * f.v * dt;
                f.y += Math.sin(f.a) * f.v * dt;
                if (f.x < 20 || f.x > GW - 20 || f.y < 20 || f.y > GH - 30) {
                    f.a += Math.PI + rand(-0.4, 0.4);
                    f.x = clamp(f.x, 20, GW - 20);
                    f.y = clamp(f.y, 20, GH - 30);
                }
            }
            S.sp = S.sp.filter((s) => (s.t += dt) < 1.2);
            if (S.t <= 0) {
                S.on = false;
                pg.b.os.sound('win');
                if (S.pts > S.best) store.set('mosca', (S.best = S.pts));
            }
        },
        paint(g, w) {
            pg.b = g.b;
            const x = cx(w);
            const c = g.c;
            zeHead(g, x, w);
            const k = g.b.need('swf-mos', 44 * 1024);
            const gy = 74;
            if (k < 1) {
                g.box(x, gy, GW, GH, '#111');
                g.t(`Carregando… ${Math.round(k * 100)}%`, x + GW / 2, gy + 180, { align: 'center', color: '#fff', size: 16 });
            } else {
                g.anim(30);
                g.ui.push(x, gy, GW, GH);
                rect(c, 0, 0, GW, GH, '#d8392d');
                for (let i = 0; i < GW / 40; i++) for (let j = 0; j < GH / 40; j++) rect(c, i * 40, j * 40, 40, 40, (i + j) % 2 ? '#f5e8dc' : '#d8584a');
                blob(c, GW / 2, GH / 2 + 24, 246, 158, 'rgba(0,0,0,.25)');
                blob(c, GW / 2, GH / 2 + 14, 240, 152, rgrad(c, GW / 2, GH / 2, 250, '#fff', '#fff', '#d0d0d0'), '#a0a0a0', 1.5);
                blob(c, GW / 2, GH / 2 + 14, 196, 120, rgrad(c, GW / 2 - 40, GH / 2 - 30, 220, '#ffc06a', '#ef8a2c', '#c0560a'), '#a04400', 1);
                for (let i = 0; i < 16; i++) blob(c, GW / 2 + Math.cos(i * 2.4) * (30 + i * 9), GH / 2 + 14 + Math.sin(i * 2.4) * (18 + i * 5), 7, 5, ['#4a9a3a', '#ffe08a', '#d8392d'][i % 3], 'rgba(0,0,0,.25)', 0.8, i);
                for (const s of S.sp) {
                    c.globalAlpha = 1 - s.t / 1.2;
                    for (let i = 0; i < 7; i++) blob(c, s.x + Math.cos(i * 0.9) * 14, s.y + Math.sin(i * 0.9) * 12, 6, 5, '#4a5a20');
                    g.t('SPLAT!', s.x, s.y - 30 - s.t * 20, { bold: true, size: 18, align: 'center', color: '#fff', shadow: true });
                    c.globalAlpha = 1;
                }
                for (const f of S.f) fly(c, f.x, f.y, 2.6, g.time + f.v);
                g.t(`Moscas: ${S.pts}`, 14, 10, { size: 18, bold: true, color: '#fff', shadow: true });
                g.t(`${Math.max(0, S.t).toFixed(1).replace('.', ',')} s`, GW - 14, 10, { size: 18, bold: true, color: '#fff', align: 'right', shadow: true });
                g.ui.hot('mos', 0, 0, GW, GH, {
                    cursor: 'aim',
                    down: (e) => {
                        if (!S.on) {
                            Object.assign(S, { on: true, t: 30, pts: 0, f: [], sp: [] });
                            S.f = [spawn(), spawn(), spawn()];
                            return;
                        }
                        const i = S.f.findIndex((f) => Math.hypot(f.x - e.x, f.y - e.y) < 28);
                        if (i < 0) return;
                        S.sp.push({ x: S.f[i].x, y: S.f[i].y, t: 0 });
                        S.f[i] = spawn();
                        S.pts++;
                        g.os.sound('hurt');
                    }
                });
                if (!S.on) g.t(S.t <= 0 ? `Acabou! ${S.pts} moscas. Clique para repetir.` : 'Clique para começar', GW / 2, GH / 2, { size: 22, bold: true, align: 'center', color: '#fff', shadow: true, fam: TITLE });
                g.ui.pop();
            }
            g.box(x, gy, GW, GH, null, '#0a4a88');
            g.t(`Seu recorde: ${S.best}`, x + GW + 18, gy + 8, { bold: true, size: 14, color: '#0a4a88' });
            g.p('O garçom disse que "vem com a sopa".', x + GW + 18, gy + 34, 170, { size: 12, color: '#345' });
            return gy + GH + 20;
        }
    };
    return pg;
}

/* =============== CorreioLegal: webmail =============== */

const MAILS = [
    { f: 'Tia Cidinha', s: 'FW: FW: FW: ENC: LINDA MENSAGEM (com som)', d: '15 out', k: 812, b: 'Amados,\n\nligue o som e abra o anexo com o coração aberto.\n\nSe você receber esta mensagem é porque alguém gosta de você. Mande para 12 pessoas, inclusive para mim, e um anjinho vai consertar a sua impressora.\n\nBjs da tia Cidinha\n\nAnexo: Lindas_Paisagens_com_Violino.pps (800 KB)', nw: true },
    { f: 'NÃO QUEBRE A CORRENTE', s: 'LEIA ATÉ O FIM!!! (é verdade, meu primo trabalha lá)', d: '15 out', k: 9, b: 'ATENÇÃO!!!!\n\nO dono do Papo Messenger vai CANCELAR a sua conta se você não mandar isto para 18 contatos. O bonequinho vai ficar AZUL. Se ficar azul, funcionou.\n\nUm rapaz de Goiânia não mandou e hoje ele só consegue conversar com a mãe.\n\nNão é brincadeira, saiu na televisão.', nw: true },
    { f: 'Profª Sônia', s: 'Trabalho de História', d: '14 out', k: 3, b: 'Caros alunos,\n\nlembro que o trabalho sobre a Revolução Industrial é para SEGUNDA-FEIRA, impresso, com capa.\n\nTrabalhos que contenham as palavras "clique aqui" receberão nota zero. De novo.\n\nAtenciosamente,\nSônia', nw: true },
    { f: 'ju_rock', s: 'a foto que vc pediu :P', d: '12 out', k: 214, b: 'oi rafa!\n\ntá aí a foto do Bilu que eu tirei com a sua câmera. ele saiu melhor que vc rs\n\nvc vai estar on sábado depois das 2? pulso único né\n\nbjs\nju', ph: 'cachorro' },
    { f: 'Príncipe distante (sério)', s: 'Proposta comercial de US$ 18.000.000', d: '10 out', k: 5, b: 'Caro amigo de confiança,\n\nEu sou príncipe e tenho dinheiro muito. Preciso um conta bancário para guardar ele. Você ficar com 30%.\n\nEnviar por favor: nome, conta, senha, signo.\n\nCom estima,\nO Príncipe' },
    { f: 'CorreioLegal', s: 'Sua caixa está 97% cheia', d: '09 out', k: 2, b: 'Olá, rafinha!\n\nVocê está usando 5,8 MB dos seus incríveis 6 MB. Apague mensagens da tia Cidinha para continuar recebendo mensagens da tia Cidinha.' }
];
let mailOpen = -1;
const mail = () => ({
    title: 'CorreioLegal — rafinha', bytes: 9000, bg: '#eef3f8',
    enter() { mailOpen = -1; },
    paint(g, w) {
        const x = cx(w);
        g.box(0, 0, w, 50, vgrad(g.c, 0, 50, '#fff', '#c8dcf0'));
        icon(g.c, 'mail', x, 8, 34);
        g.t('correio', x + 42, 12, { size: 24, bold: true, fam: TITLE, color: '#1f5cbc' });
        g.t('legal', x + 136, 12, { size: 24, bold: true, fam: TITLE, color: '#f26a0a' });
        g.t('rafinha@correiolegal.com.br', x + CW, 20, { align: 'right', size: 11 });
        g.box(x, 62, 150, 210, '#fff', '#b9cde2');
        ['Entrada (3)', 'Enviadas', 'Rascunhos (11)', 'Lixo eletrônico (482)', 'Lixeira'].forEach((s, i) => g.t(s, x + 14, 76 + i * 26, { bold: i === 0, color: i ? '#345' : '#1f5cbc', size: 12, max: 130 }));
        g.t('Espaço: 5,8 / 6 MB', x + 14, 218, { size: 11 });
        g.box(x + 14, 236, 122, 10, '#eee', '#999');
        g.box(x + 15, 237, 116, 8, '#d8392d');
        const mx = x + 162;
        const mw = CW - 162;
        if (mailOpen < 0) {
            g.box(mx, 62, mw, 26, '#1f5cbc');
            g.t('De', mx + 34, 69, { bold: true, color: '#fff' });
            g.t('Assunto', mx + 200, 69, { bold: true, color: '#fff' });
            g.t('Data', mx + mw - 14, 69, { bold: true, color: '#fff', align: 'right' });
            MAILS.forEach((m, i) => {
                const y = 88 + i * 34;
                const over = g.hit(mx, y, mw, 34, () => {
                    mailOpen = i;
                    m.nw = false;
                    g.b.sc.scroll = 0;
                });
                g.box(mx, y, mw, 34, over ? '#fff6da' : m.nw ? '#fff' : '#f3f6fa', '#d6e2ee');
                icon(g.c, 'mail', mx + 10, y + 9, 16);
                g.t(m.f, mx + 34, y + 17, { mid: true, bold: m.nw, max: 158 });
                g.t(m.s, mx + 200, y + 17, { mid: true, bold: m.nw, max: mw - 270, color: '#1f3f7a' });
                g.t(m.d, mx + mw - 14, y + 17, { mid: true, align: 'right', size: 11 });
            });
            return 88 + MAILS.length * 34 + 40;
        }
        const m = MAILS[mailOpen];
        g.a('« voltar para a caixa de entrada', mx, 66, () => { mailOpen = -1; });
        g.box(mx, 90, mw, 64, '#dfeaf6', '#b9cde2');
        g.t(m.s, mx + 14, 98, { bold: true, size: 14, max: mw - 28 });
        g.t(`De: ${m.f}      ${m.d} de 2004      ${m.k} KB`, mx + 14, 126, { size: 11, max: mw - 28 });
        const lines = m.b.split('\n').length;
        const bh = Math.max(200, lines * 24 + 60) + (m.ph ? 220 : 0);
        g.box(mx, 154, mw, bh, '#fff', '#b9cde2');
        const y = g.p(m.b, mx + 18, 170, mw - 36, { size: 13, lh: 20 });
        if (m.ph) g.img(`ml-${m.ph}`, mx + 18, y + 10, 264, 198, photo(m.ph), 30);
        return 200 + bh;
    }
});

/* =============== downloads e páginas de sistema =============== */

const instalar = (name, idx) => ({
    title: name, bytes: 5000, bg: '#fffbe0',
    paint(g, w) {
        const x = cx(w);
        const [, a, b] = BARS[idx];
        g.box(0, 0, w, 90, vgrad(g.c, 0, 90, b, a));
        g.t(name, x + CW / 2, 20, { size: 36, bold: true, align: 'center', color: '#fff', shadow: 'rgba(0,0,0,.5)', fam: TITLE });
        g.t('INSTALE AGORA E NUNCA MAIS DESINSTALE!', x + CW / 2, 64, { align: 'center', bold: true, color: '#fff' });
        ['Busca de qualquer lugar (inclusive de onde você não quer)', '500 carinhas animadas que travam o Papo', 'Muda a sua página inicial por carinho', 'Previsão do tempo de Moscou'].forEach((s, i) => {
            icon(g.c, 'ok', x + 170, 116 + i * 34, 22);
            g.t(s, x + 204, 119 + i * 34, { size: 14 });
        });
        const n = g.os.flags.bars || 0;
        const has = n > idx;
        g.btn(has ? 'JÁ INSTALADA (parabéns)' : 'INSTALAR GRÁTIS', x + 250, 268, 260, 44, () => {
            if (has) return;
            g.os.disk(1);
            g.os.flags.bars = Math.min(BARS.length, n + 1);
            g.os.sound('ding');
            g.os.alert({ title: 'Instalação concluída', text: `${BARS[n][0]} foi instalada no Órbita.\nVocê aceitou os termos ao pensar em clicar.`, icon: 'info', owner: g.b.win });
        }, { size: 15, bold: true });
        g.t('Ao não instalar, você também concorda com os termos.', x + CW / 2, 326, { align: 'center', size: 10, color: '#887' });
        g.a('fugir daqui', x + CW / 2, 352, 'www.tamborim.com.br', { align: 'center' });
        return 400;
    }
});
const gratisja = () => ({
    title: 'Grátis Já — internet grátis', bytes: 7000, bg: '#fff',
    paint(g, w) {
        const x = cx(w);
        g.box(0, 0, w, 110, hgrad(g.c, 0, w, '#0a3f9c', '#2aa0e8', '#0a3f9c'));
        g.t('GRÁTIS JÁ!', x, 20, { size: 46, bold: true, italic: true, fam: TITLE, color: '#ffe95a', shadow: '#002a60' });
        g.t('a internet que cabe no seu telefone', x + 6, 78, { color: '#fff', size: 14 });
        icon(g.c, 'phone', x + CW - 100, 16, 78);
        const T = [['Horário', 'O que você paga'], ['Dias úteis, 6h à meia-noite', '1 pulso a cada 4 min (R$ 0,147)'], ['Madrugada, 0h às 6h', '1 pulso por ligação'], ['Sábado depois das 14h', '1 pulso por ligação'], ['Domingo e feriado', '1 pulso por ligação (e brigas)']];
        g.t('Quando conectar', x, 130, { size: 18, bold: true, color: '#0a3f9c', fam: TITLE });
        T.forEach((r, i) => {
            const y = 162 + i * 30;
            g.box(x, y, 470, 30, i ? (i % 2 ? '#f3f8ff' : '#fff') : '#0a3f9c', '#c9dcf2');
            g.t(r[0], x + 12, y + 15, { mid: true, bold: !i, color: i ? '#222' : '#fff' });
            g.t(r[1], x + 230, y + 15, { mid: true, bold: !i, color: i ? '#222' : '#fff' });
        });
        g.box(x + 500, 130, 260, 182, '#fff8d8', '#e8c860', 8);
        g.t('Discador Grátis Já 5.0', x + 516, 144, { bold: true, size: 14 });
        g.p('Ícone na área de trabalho, na bandeja, no menu e no seu coração.', x + 516, 170, 228, { lh: 18 });
        g.btn('Abrir o discador', x + 540, 256, 180, 34, () => g.os.open('connect'), { bold: true, icon: 'phone' });
        g.t('Como a gente ganha dinheiro? Boa pergunta.', x, 340, { color: '#888', size: 11 });
        return 380;
    }
});
const notFound = (u) => ({
    title: 'Página não encontrada', bytes: 1800, bg: '#fff',
    paint(g, w) {
        const x = Math.min(60, w * 0.06);
        icon(g.c, 'info', x, 34, 36);
        g.t('A página não foi encontrada', x + 50, 40, { size: 20, bold: true });
        g.p(`A página que você procura pode ter sido removida, trocada de nome ou apagada pelo irmão mais novo do dono.`, x, 92, 560, { size: 13, lh: 20 });
        g.box(x, 142, Math.min(600, w - 2 * x), 1, '#ccc');
        g.t('Tente o seguinte:', x, 158, { size: 13 });
        g.t(`• Confira se digitou certo: http://${u}`, x + 16, 184, { size: 13, max: w - 2 * x });
        const w1 = g.t('• Volte para a', x + 16, 208, { size: 13 });
        g.a('página inicial do Tamborim', x + 21 + w1, 208, 'www.tamborim.com.br', { size: 13 });
        const w2 = g.t('• Procure no', x + 16, 232, { size: 13 });
        g.a('Achaqui', x + 21 + w2, 232, 'www.achaqui.com.br', { size: 13 });
        g.t('HTTP 404 — Arquivo não encontrado', x, 274, { size: 13, color: '#555' });
        g.t('Órbita (e o arquivo também não está debaixo da cama, já olhamos)', x, 294, { size: 12, color: '#888' });
        const c = g.c;
        g.anim(12);
        const k = (g.time * 40) % (w + 80);
        fly(c, k - 40, 360 + Math.sin(g.time * 5) * 14, 1.6, g.time);
        return 420;
    }
});
const offline = () => ({
    title: 'Não é possível exibir a página', bytes: 0, bg: '#fff',
    paint(g, w) {
        const x = Math.min(60, w * 0.06);
        icon(g.c, 'warn', x, 34, 36);
        g.t('A página não pode ser exibida', x + 50, 40, { size: 20, bold: true });
        g.p('Você não está conectado à internet. O Órbita procurou a internet em todos os lugares e não encontrou.', x, 92, 560, { size: 13, lh: 20 });
        g.t('Tente o seguinte:', x, 150, { size: 13 });
        g.t('• Verifique se o modem ADSL está ligado e com a luz de link acesa.', x + 16, 176, { size: 13, max: w - 2 * x });
        g.t('• Ou disque: hoje é sábado, depois das 14h é pulso único.', x + 16, 200, { size: 13, max: w - 2 * x });
        g.t('• Confira se ninguém está no telefone (tire a dúvida gritando).', x + 16, 224, { size: 13, max: w - 2 * x });
        g.btn('Conectar agora', x, 262, 150, 30, () => g.os.open('connect'), { icon: 'phone', def: true });
        g.btn('Tentar de novo', x + 162, 262, 130, 30, () => g.b.reload());
        return 340;
    }
});

/* =============== roteador =============== */

export function findPage(u) {
    if (u === 'erro:offline') return offline();
    const s = u.indexOf('/');
    const host = (s < 0 ? u : u.slice(0, s)).replace(/^www\./, '');
    const p = s < 0 ? '' : u.slice(s + 1);
    const [a, id] = p.split('/');
    const num = parseInt(id, 10) || 0;
    let pg = null;
    switch (host) {
        case 'tamborim.com.br': pg = !p ? tamborim() : a === 'noticia' ? noticia(num) : a === 'horoscopo' ? horoscopo() : a === 'batepapo' ? (id ? sala(num) : batepapo()) : null; break;
        case 'achaqui.com.br': pg = !p || p.startsWith('busca') ? achaqui(p) : a === 'sobre' ? sobre() : null; break;
        case 'ciranda.com': pg = !p ? perfil('rafa') : { perfil: () => perfil(id), scraps: () => scrapbook(id), depoimentos: () => depo(id || 'rafa'), amigos, comunidades, convidar, comunidade: () => comunidade(num), fotos: () => flog('ju_rock/3') }[a]?.(); break;
        case 'fotodiario.net': pg = !p || a === 'ju_rock' ? flog(p || 'ju_rock') : null; break;
        case 'cidadela.com.br': pg = p === 'neopolis/1337' || !p ? cidadela() : p === 'neopolis/1337/macetes' ? macetes() : p === 'neopolis/1338' ? beto() : null; break;
        case 'palhetada.com.br': pg = !p ? palhetada() : a === 'cifra' ? cifra(id) : null; break;
        case 'jogosdoze.com.br': pg = !p ? jogos() : a === 'embaixadinha' ? embaixadinha() : a === 'mosca' ? mosca() : null; break;
        case 'correiolegal.com.br': pg = mail(); break;
        case 'gratisja.com.br': pg = gratisja(); break;
        case 'buscamax.com.br': pg = instalar('BuscaMax Toolbar', 0); break;
        case 'carinhafeliz.com.br': pg = instalar('CarinhaFeliz Plus', 1); break;
    }
    return pg || notFound(u);
}
