/** Autorun dos discos, instalador do jogo, revista do CD, Executar e as pegadinhas. */
import { blob, clamp, COMIC, H, hgrad, line, makeCanvas, para, path, rect, rgrad, rrect, text, TITLE, vgrad, W } from '../gfx.js?v=1';
import { icon } from '../icons.js?v=1';
import { drawProgress, newText } from '../ui.js?v=1';
import { WALLS } from '../art.js?v=1';

export function autorun(os, disc) {
    if (disc.kind === 'audio') {
        os.player.play(disc.tracks?.[0], true);
        os.open('lhamp');
        os.balloon({ title: 'CD de áudio', text: `"${disc.label}" está tocando no Lhamp.`, icon: 'cdaudio', sound: 'none', secs: 5 });
    } else if (disc.kind === 'game') os.open('mazesetup');
    else if (disc.kind === 'data') os.open('magazine');
    else if (disc.kind === 'blank') {
        os.alert({
            title: 'CD-R virgem', text: 'Você inseriu um CD em branco.\nQuer gravar um CD de música?', icon: 'cdr', buttons: ['Gravar CD', 'Agora não'],
            cb: (i) => i || os.open('burner')
        });
    }
}

/* ---------- Labirinto Zero: abertura e instalação ---------- */

function art(c, w, h, t) {
    rect(c, 0, 0, w, h, vgrad(c, 0, h, '#070208', '#2a0c0c', '#7a1f0a'));
    const cx = w / 2;
    const cy = h * 0.56;
    for (let i = 8; i > 0; i--) {
        const d = i - ((t * 0.35) % 1) + 0.3;
        const v = clamp(1.2 - d / 8, 0, 1);
        const bw = (w * 0.9) / d;
        const bh = (h * 1.05) / d;
        rect(c, cx - bw / 2, cy - bh / 2, bw, bh, null, `rgba(255,${(80 + v * 80) | 0},40,${v * 0.7})`);
    }
    blob(c, cx, cy, h * 0.3, h * 0.3, rgrad(c, cx, cy, h * 0.3, 'rgba(255,244,200,.95)', 'rgba(255,140,40,.45)', 'rgba(255,60,0,0)'));
    // silhueta de quem não devia estar ali
    path(c, `M${cx} ${cy - h * 0.12}q-${h * 0.035} 0 -${h * 0.035} ${h * 0.045}q-${h * 0.05} ${h * 0.03} -${h * 0.05} ${h * 0.12}l${h * 0.02} ${h * 0.12}h${h * 0.13}l${h * 0.02} -${h * 0.12}q0 -${h * 0.09} -${h * 0.05} -${h * 0.12}q0 -${h * 0.045} -${h * 0.035} -${h * 0.045}Z`, '#0a0406');
}

export function openMazeSetup(os) {
    if (os.disc?.kind !== 'game') return void os.open('maze');
    return os.single('mazesetup', () => {
        const S = { step: 'menu', k: 0, icon: true, t: 0 };
        const files = ['paredes.wad', 'monstros_bonitos.dat', 'monstros_feios.dat', 'gritos.wav', 'porta_que_range.wav', 'fase3_boa_sorte.map', 'leiame_ninguem_le.txt', 'direct_algumacoisa_9.dll'];
        const win = os.wm.open({
            title: 'Labirinto Zero - Instalação', icon: 'maze', fixed: true, cw: 520, ch: 356, center: true,
            onDisc: (d) => {
                if (d?.kind === 'game') return;
                if (S.step === 'copy') os.alert({ title: 'Labirinto Zero', text: 'O CD foi removido durante a instalação.\nO assistente está profundamente decepcionado.', icon: 'error' });
                win.close();
            },
            tick(dt) {
                S.t += dt;
                if (S.step === 'copy') {
                    S.k = Math.min(1, S.k + dt / 5.2 * (S.k > 0.93 ? 0.35 : 1));
                    os.cdLed(0.9);
                    os.disk(0.8);
                    if (S.k >= 1) {
                        S.step = 'done';
                        os.flags.maze = true;
                        os.sound('ding');
                        if (S.icon) os.addIcon({ label: 'Labirinto Zero', icon: 'maze', open: () => os.open('maze') });
                        os.wm.start.dirty = true;
                    }
                }
                S.f = (S.f || 0) + dt;
                if (S.f > 0.05) {
                    S.f = 0;
                    win.dirty = true;
                }
            },
            paint(ui, w, h) {
                const c = ui.c;
                const play = () => {
                    win.close();
                    os.open('maze');
                };
                if (S.step === 'menu') {
                    art(c, w, h, S.t);
                    for (const [d, col] of [[3, '#000'], [0, vgrad(c, 20, 74, '#fff3b0', '#ffb02a', '#d8380a')]]) {
                        text(c, 'LABIRINTO ZERO', w / 2 + d, 18 + d, { size: 44, bold: true, fam: TITLE, align: 'center', color: col });
                    }
                    text(c, 'Eles não estão perdidos. Você está.', w / 2, 74, { italic: true, align: 'center', color: '#ffd2a8', size: 13 });
                    const b = (id, y, lb, fn, main) => {
                        const x = w / 2 - 95;
                        rrect(c, x, y, 190, 34, 5, vgrad(c, y, y + 34, ui.over(id) ? '#ffb04a' : main ? '#e0561a' : '#4a2018', ui.held(id) ? '#5a1408' : main ? '#8c2408' : '#200a08'), ui.over(id) ? '#ffe28a' : '#ff9a4a');
                        text(c, lb, w / 2, y + 17.5, { mid: true, bold: true, size: 14, align: 'center', color: '#fff', shadow: true });
                        ui.hot(id, x, y, 190, 34, { click: fn, cursor: 'hand' });
                    };
                    if (os.flags.maze) b('a', 216, 'JOGAR', play, true);
                    else b('a', 216, 'INSTALAR', () => { S.step = 'dir'; }, true);
                    b('b', 256, 'Manual', () => os.openNode(os.fs.d?.children.find((n) => n.name === 'manual.txt')));
                    b('c', 296, 'Sair', () => win.close());
                    return;
                }
                // assistente clássico: faixa lateral + conteúdo
                c.save();
                c.beginPath();
                c.rect(0, 0, 150, h - 46);
                c.clip();
                art(c, 150, h - 46, S.t);
                text(c, 'LABIRINTO', 75, 14, { size: 18, bold: true, fam: TITLE, align: 'center', color: '#ffb02a', shadow: true });
                text(c, 'ZERO', 75, 34, { size: 18, bold: true, fam: TITLE, align: 'center', color: '#ff7a2a', shadow: true });
                c.restore();
                rect(c, 150, 0, w - 150, h - 46, '#fff');
                rect(c, 0, h - 46, w, 1, '#a5a18c');
                const x = 170;
                const cw = w - 190;
                if (S.step === 'dir') {
                    text(c, 'Pronto para instalar', x, 18, { size: 17, bold: true });
                    para(c, 'O Labirinto Zero será copiado para o seu computador.\nEspaço necessário: 641 MB. Coragem necessária: alguma.', x, 48, cw);
                    text(c, 'Pasta:', x, 112);
                    rect(c, x, 130, cw, 24, '#f4f3ee', '#7f9db9');
                    text(c, 'C:\\Arquivos de programas\\Labirinto Zero', x + 6, 142, { mid: true, max: cw - 12 });
                    ui.check('ic', x, 172, S.icon, 'Criar atalho na área de trabalho', (v) => { S.icon = v; });
                    ui.check('eu', x, 200, true, 'Li e aceito o contrato (ninguém leu)', () => os.alert({ title: 'Contrato', text: 'Sem o contrato, sem labirinto. E você não leu mesmo.', icon: 'info', owner: win }));
                    ui.button('n', w - 196, h - 36, 88, 26, 'Instalar >', () => { S.step = 'copy'; }, { def: true });
                    ui.button('x', w - 100, h - 36, 88, 26, 'Cancelar', () => win.close());
                } else if (S.step === 'copy') {
                    text(c, 'Copiando arquivos', x, 18, { size: 17, bold: true });
                    text(c, files[Math.min(files.length - 1, Math.floor(S.k * files.length))], x, 56, { color: '#555', max: cw });
                    drawProgress(c, x, 78, cw, 20, S.k);
                    text(c, `${Math.round(S.k * 641)} MB de 641 MB`, x, 106, { size: 11, color: '#777' });
                    para(c, ['Dica: ESPAÇO abre portas. Também abre paredes, se você insistir na certa.', 'Dica: barris verdes não gostam de tiro. Os monstros também não gostam de barris.', 'Dica: jogar de luz apagada não dá mais pontos, mas devia.'][Math.floor(S.k * 2.99)], x, 150, cw, { italic: true, color: '#8a3a0a' });
                } else {
                    text(c, 'Instalação concluída', x, 18, { size: 17, bold: true });
                    para(c, 'Tudo pronto! Você não precisa reiniciar o computador, o que é estatisticamente um milagre.\n\nDeixe o CD na unidade para jogar.', x, 48, cw);
                    ui.button('n', w - 196, h - 36, 88, 26, 'Jogar!', play, { def: true });
                    ui.button('x', w - 100, h - 36, 88, 26, 'Concluir', () => win.close());
                }
            }
        });
        return win;
    });
}

/* ---------- Revista do CD ---------- */

const MAG = [
    ['Capa', 'magazine'], ['Jogos', 'pad'], ['Programas', 'exe'], ['Papéis de parede', 'desktop'], ['Dicas', 'help'], ['Internet', 'globe']
];
export function openMagazine(os) {
    if (os.disc?.kind !== 'data') return void os.alert({ title: 'Revista do CD', text: 'Insira o CD da revista na unidade D:.', icon: 'cdrom' });
    return os.single('magazine', () => {
        const S = { p: 0, t: 0, inst: {}, thumbs: {} };
        const thumb = (id) => {
            if (!S.thumbs[id]) {
                const [cv, c] = makeCanvas(150, 112);
                const old = os.wall;
                os.wall = id;
                os.paintWallpaper(c, 150, 112);
                os.wall = old;
                S.thumbs[id] = cv;
            }
            return S.thumbs[id];
        };
        const install = (n, then) => {
            if (S.inst[n] != null || S.then) return;
            S.inst[n] = 0.001;
            S.then = [n, then];
        };
        const win = os.wm.open({
            title: 'Revista do CD nº 47', icon: 'magazine', fixed: true, cw: 660, ch: 450, center: true,
            onDisc: (d) => d?.kind === 'data' || win.close(),
            tick(dt) {
                S.t += dt;
                if (S.then) {
                    const [n, f] = S.then;
                    S.inst[n] = Math.min(1, S.inst[n] + dt / 2.4);
                    os.cdLed(0.9);
                    os.disk(0.7);
                    win.dirty = true;
                    if (S.inst[n] >= 1) {
                        S.then = null;
                        os.sound('ding');
                        f?.();
                    }
                }
                if (S.p === 0 && Math.floor(S.t * 2) !== S.b) {
                    S.b = Math.floor(S.t * 2);
                    win.dirty = true;
                }
            },
            paint(ui, w, h) {
                const c = ui.c;
                rect(c, 0, 0, w, h, rgrad(c, w * 0.7, 60, 620, '#ff9a3a', '#e0361a', '#6a0a2a'));
                for (let i = 0; i < 12; i++) path(c, `M${w * 0.7} 60L${w * 0.7 + Math.cos(i * 0.524) * 900} ${60 + Math.sin(i * 0.524) * 900}L${w * 0.7 + Math.cos(i * 0.524 + 0.2) * 900} ${60 + Math.sin(i * 0.524 + 0.2) * 900}Z`, 'rgba(255,255,255,.06)');
                text(c, 'REVISTA DO', 18, 12, { size: 15, bold: true, fam: TITLE, color: '#ffe28a', shadow: true });
                const lw = text(c, 'CD', 18, 26, { size: 50, bold: true, italic: true, fam: TITLE, color: '#fff', shadow: 'rgba(0,0,0,.5)' });
                text(c, 'nº 47  ·  outubro de 2004  ·  650 MB que você não precisa baixar', 32 + lw, 62, { size: 11, color: '#ffe9d0', max: w - lw - 50 });
                // menu
                MAG.forEach(([n, ic], i) => {
                    const y = 92 + i * 44;
                    const on = S.p === i;
                    rrect(c, 12, y, 150, 38, 7, on ? '#fff' : ui.over(`m${i}`) ? 'rgba(255,255,255,.4)' : 'rgba(0,0,0,.28)', 'rgba(255,255,255,.45)');
                    icon(c, ic, 19, y + 7, 24);
                    text(c, n, 48, y + 19.5, { mid: true, bold: true, size: n.length > 14 ? 11 : 12, color: on ? '#a01a10' : '#fff', max: 112 });
                    ui.hot(`m${i}`, 12, y, 150, 40, { click: () => { S.p = i; os.cdLed(0.8); os.sound('click'); }, cursor: 'hand' });
                });
                ui.button('sair', 12, h - 38, 150, 27, 'Sair do CD', () => win.close());
                const x = 174;
                const pw = w - x - 12;
                rrect(c, x, 92, pw, h - 104, 8, 'rgba(255,255,255,.95)', '#fff');
                ui.push(x + 16, 104, pw - 32, h - 128);
                pages[S.p](ui, c, pw - 32);
                ui.pop();
            }
        });
        const row = (ui, c, y, w, ic, n, d, act) => {
            rrect(c, 0, y, w, 62, 6, '#fff7ec', '#f0c9a0');
            icon(c, ic, 10, y + 11, 40);
            text(c, n, 62, y + 9, { bold: true, size: 13, max: w - 176 });
            para(c, d, 62, y + 27, w - 180, { size: 11, color: '#555' });
            const k = S.inst[n];
            if (k > 0 && k < 1) drawProgress(c, w - 106, y + 22, 96, 18, k);
            else ui.button(`i${n}`, w - 106, y + 18, 96, 26, k >= 1 ? 'Abrir' : act[0], k >= 1 && act[2] ? act[2] : act[1], { def: k !== 1 });
        };
        const pages = [
            (ui, c, w) => {
                text(c, 'NESTA EDIÇÃO', 0, 2, { size: 20, bold: true, fam: TITLE, color: '#c22b10' });
                const L = [['EMBAIXADINHA 2004', 'O jogo que derrubou a média da 8ª B'], ['ADEUS, DISCADA?', 'Banda larga de 256k: quem precisa de tanto?'], ['MONTE SEU SITE', 'GIF animado, contador e fundo de estrelas em 5 passos'], ['TESTAMOS 9 ANTIVÍRUS', 'Três deles eram vírus']];
                L.forEach(([a, b], i) => {
                    const y = 40 + i * 54;
                    blob(c, 13, y + 15, 12, 12, '#e0361a');
                    text(c, String(i + 1), 13, y + 16, { mid: true, bold: true, align: 'center', color: '#fff', size: 14 });
                    text(c, a, 36, y, { bold: true, size: 14 });
                    text(c, b, 36, y + 19, { color: '#555', max: w - 40 });
                    line(c, 36, y + 43, w, y + 43, '#f0d9c0');
                });
                if (Math.floor(S.t * 2) % 2) {
                    rrect(c, w - 150, 262, 150, 40, 8, '#ffe23a', '#c22b10', 2);
                    text(c, 'GRÁTIS! 10 h', w - 75, 275, { mid: true, bold: true, align: 'center', color: '#c22b10', fam: COMIC, size: 14 });
                    text(c, 'de internet discada', w - 75, 291, { mid: true, align: 'center', size: 11 });
                }
                text(c, 'R$ 9,90 com o CD. Sem o CD, R$ 9,90.', 0, 288, { size: 11, italic: true, color: '#777' });
            },
            (ui, c, w) => {
                row(ui, c, 0, w, 'cards', 'Paciência Turbo', 'Igual à que você já tem. Mas veio num CD.', ['Jogar', () => os.open('cards')]);
                row(ui, c, 70, w, 'mines', 'Caça-Minas Deluxe', 'Sim, também já vem no computador. Não conte a ninguém.', ['Jogar', () => os.open('mines')]);
                row(ui, c, 140, w, 'pad', 'Cobrinha Clássica', 'A mesma do celular, agora com teclado de verdade.', ['Jogar', () => os.open('cmd', { run: 'cobra' })]);
                row(ui, c, 210, w, 'maze', 'Labirinto Zero (demo)', 'A demo não coube. Compre o CD completo na banca.', ['Hein?', () => os.alert({ title: 'Revista do CD', text: 'O CD do Labirinto Zero completo está em algum lugar deste quarto.', icon: 'maze', owner: win })]);
            },
            (ui, c, w) => {
                const scr = (kind) => () => { os.saver = kind; os.startSaver(); };
                const add = (n, k) => () => install(n, () => os.alert({ title: n, text: 'Instalado! Clique em Abrir para ver.\nFica escolhido no Painel de controle.', icon: 'screensaver', owner: win, cb: () => { os.saver = k; } }));
                row(ui, c, 0, w, 'screensaver', 'Protetor Canos 3D', 'Encanamento infinito. Hipnotiza visitas.', ['Instalar', add('Protetor Canos 3D', 'canos'), scr('canos')]);
                row(ui, c, 70, w, 'star', 'Protetor Hiperespaço', 'Estrelas vindo na sua direção a 70 km/h.', ['Instalar', add('Protetor Hiperespaço', 'estrelas'), scr('estrelas')]);
                row(ui, c, 140, w, 'shield', 'Vacinas em CD', 'Para quem não quer gastar pulso atualizando.', ['Instalar', () => install('Vacinas em CD', () => { os.flags.avOk = true; os.wm.bar.dirty = true; }), () => os.open('antivirus')]);
                row(ui, c, 210, w, 'broom', 'Turbinador de Memória', 'Transforma 512 MB em 512 MB. Incrível!', ['Turbinar', () => install('Turbinador de Memória', () => os.balloon({ title: 'Memória turbinada', text: 'Seu PC está exatamente igual, mas agora com um ícone a mais.', icon: 'broom', sound: 'none' })), () => os.open('taskmgr')]);
            },
            (ui, c, w) => {
                text(c, 'Clique para usar', 0, 2, { bold: true, color: '#c22b10', size: 14 });
                Object.keys(WALLS).slice(0, 4).forEach((id, i) => {
                    const x = (i % 2) * ((w + 10) / 2);
                    const y = 28 + Math.floor(i / 2) * 146;
                    rect(c, x, y, 158, 120, '#fff', ui.over(`w${id}`) || os.wall === id ? '#e0561a' : '#bbb');
                    c.drawImage(thumb(id), x + 4, y + 4);
                    text(c, WALLS[id] + (os.wall === id ? ' (em uso)' : ''), x + 79, y + 124, { align: 'center', size: 11 });
                    ui.hot(`w${id}`, x, y, 158, 138, { click: () => os.setWall(id), cursor: 'hand' });
                });
            },
            (ui, c, w) => {
                let y = 2;
                for (const [a, b] of [['PC lento?', 'Desfragmente o disco. Não resolve, mas os quadradinhos são lindos.'], ['Conexão caindo?', 'Cole um bilhete no telefone: "NÃO TIRE DO GANCHO". Sublinhe três vezes.'], ['CD riscado?', 'Pasta de dente, do centro para a borda. Funciona uma em cada quatro vezes e refresca.'], ['Janela travada?', 'Ctrl+Alt+Delete abre o Gerenciador de tarefas. Alt+Tab troca de janela quando a mãe entra.'], ['Quer impressionar?', 'Digite "help" no Prompt de comando e finja que sabe o que está fazendo.']]) {
                    text(c, a, 0, y, { bold: true, size: 13, color: '#c22b10' });
                    y = para(c, b, 0, y + 18, w) + 10;
                }
            },
            (ui, c, w) => {
                rrect(c, 0, 0, w, 104, 8, hgrad(c, 0, w, '#0b3a8a', '#3f9ae0'));
                text(c, 'Grátis Já', 18, 14, { size: 30, bold: true, italic: true, fam: TITLE, color: '#ffe23a', shadow: true });
                text(c, 'O provedor que não cobra. (Quem cobra é a telefônica.)', 18, 51, { color: '#fff', max: w - 30 });
                ui.button('gj', 18, 71, 150, 25, 'Conectar agora', () => os.open('connect'), { def: true, icon: 'phone' });
                text(c, 'SITES DO MÊS', 0, 120, { bold: true, size: 14, color: '#c22b10' });
                [['Achaqui: o buscador que acha', 'www.achaqui.com.br'], ['Jogos do Zé: tem embaixadinha', 'www.jogosdoze.com.br'], ['Palhetada: cifras e tablaturas', 'www.palhetada.com.br'], ['Home page do leitor: Rafa, 8ª B', 'www.cidadela.com.br/neopolis/1337']].forEach(([a, u], i) => {
                    icon(c, 'globe', 0, 146 + i * 34, 24);
                    ui.link(`l${i}`, a, 34, 146 + i * 34, () => os.open('browser', { url: u }), { bold: true });
                    text(c, u, 34, 161 + i * 34, { size: 11, color: '#777' });
                });
            }
        ];
        return win;
    });
}

/* ---------- Executar ---------- */

export function openRun(os) {
    return os.single('run', () => {
        const st = newText('');
        const RUN = { cmd: 'cmd', command: 'cmd', notepad: 'notepad', pintor: 'paint', paint: 'paint', calc: null, minas: 'mines', mines: 'mines', paciencia: 'cards', cobra: ['cmd', { run: 'cobra' }], defrag: 'defrag', painel: 'panel', control: 'panel', taskmgr: 'taskmgr', regedit: null, lhamp: 'lhamp', papo: 'papo', baixamais: 'baixa', limpeza: 'cleanup' };
        const go = () => {
            const v = st.v.trim();
            if (!v) return;
            const k = v.toLowerCase().replace(/\.exe$/, '');
            win.close();
            if (k === 'calc') os.alert({ title: 'Calculadora', text: 'A calculadora foi emprestada para o Beto e nunca mais voltou.\n2 + 2 = 4. De nada.', icon: 'calcu' });
            else if (k === 'regedit') os.alert({ title: 'Editor do registro', text: 'O seu primo já mexeu aqui. Melhor não.', icon: 'warn' });
            else if (k === 'tela_azul' || k === 'bsod') os.bsod('VOCE_PEDIU_VOCE_RECEBEU');
            else if (k === 'xyzzy') os.open('cmd', { run: 'xyzzy' });
            else if (RUN[k]) Array.isArray(RUN[k]) ? os.open(...RUN[k]) : os.open(RUN[k]);
            else if (/^(www\.|https?:)|\.com/.test(k) && !k.includes('\\')) os.open('browser', { url: v });
            else {
                const n = os.fs.resolve(v);
                if (n) os.openNode(n);
                else os.alert({ title: v, text: `Não foi possível encontrar "${v}".\nVerifique se digitou certo. Ou se isso existe.`, icon: 'error' });
            }
        };
        const win = os.wm.open({
            title: 'Executar', icon: 'run', fixed: true, cw: 360, ch: 136, x: 12, y: 556,
            paint(ui, w, h) {
                icon(ui.c, 'run', 14, 14, 32);
                para(ui.c, 'Digite o nome de um programa, pasta ou site, e o Nexus abre para você.', 58, 14, w - 72);
                text(ui.c, 'Abrir:', 14, 70, { mid: true });
                ui.field('r', 58, 58, w - 72, 24, st, { enter: go });
                ui.button('ok', w - 180, h - 38, 80, 26, 'OK', go, { def: true });
                ui.button('no', w - 94, h - 38, 80, 26, 'Cancelar', () => win.close());
            },
            key(ev) {
                if (ev.key !== 'Escape') return false;
                win.close();
                return true;
            }
        });
        win.focus = 'r';
        return win;
    });
}

/* ---------- pegadinhas do disquete ---------- */

/**
 * Derreter: a foto da tela escorre em colunas de 8 px, cada uma com atraso próprio
 * (passeio aleatório entre vizinhas), e depois sobe de volta como se nada tivesse acontecido.
 */
export function startMelt(os) {
    if (os.fx) return;
    const [snap, s] = makeCanvas(W, H);
    s.drawImage(os.canvas, 0, 0);
    const n = W / 8;
    const lag = [Math.random() * 0.6];
    for (let i = 1; i < n; i++) lag.push(clamp(lag[i - 1] + (Math.random() - 0.5) * 0.28, 0, 1.1));
    const t0 = os.time;
    os.sound('uhoh');
    os.fx = (c) => {
        const t = os.time - t0;
        const back = t > 5.4;
        rect(c, 0, 0, W, H, vgrad(c, 0, H, '#12061f', '#3a0d3f', '#7a1a3a'));
        text(c, 'eu avisei para não abrir', W / 2, H / 2 - 24, { size: 30, bold: true, fam: COMIC, align: 'center', color: '#ffd2f0' });
        text(c, 'mas relaxa, é só um disquete', W / 2, H / 2 + 20, { size: 16, fam: COMIC, align: 'center', color: '#ff9ad0' });
        for (let i = 0; i < n; i++) {
            const k = back ? Math.max(0, 1 - (t - 5.4 - lag[i] * 0.4) / 0.9) : Math.max(0, t - lag[i]);
            const y = back ? H * k * k : k * k * 260 + k * 30;
            const str = back ? 1 : 1 + Math.min(0.5, k * 0.25);
            if (y < H) c.drawImage(snap, i * 8, 0, 8, H, i * 8, y, 8, H * str);
        }
        if (t < 6.8) return true;
        os.sound('win');
        os.alert({ title: 'derreter.exe', text: 'Brincadeira! Nada foi derretido.\nAssinado: Beto, 2003.', icon: 'secret' });
        return false;
    };
    os.wm.scene = true;
}

/** Terremoto: a cena treme e os ícones são empurrados; no fim tudo volta para a grade. */
export function startQuake(os) {
    if (os.fx) return;
    const [snap, s] = makeCanvas(W, H);
    const t0 = os.time;
    const home = os.wm.icons.map((i) => [i, i.x, i.y]);
    os.sound('bomb');
    os.fx = (c) => {
        const t = os.time - t0;
        const a = 16 * Math.exp(-t * 0.42) * (0.6 + 0.4 * Math.sin(t * 9));
        s.drawImage(os.canvas, 0, 0);
        c.save();
        c.translate(W / 2, H / 2);
        c.rotate(((Math.random() - 0.5) * a) / 420);
        c.drawImage(snap, -W / 2 + (Math.random() - 0.5) * a * 2, -H / 2 + (Math.random() - 0.5) * a * 2);
        c.restore();
        if (t < 3.4) {
            for (const [ic] of home) {
                ic.y = Math.min(H - 116, ic.y + Math.random() * a * 0.5);
                ic.x = clamp(ic.x + (Math.random() - 0.5) * a * 0.8, 0, W - 80);
            }
            for (const w of os.wm.wins) if (!w.maximized) w.y = Math.round(Math.min(660, w.y + Math.random() * a * 0.25));
            os.wm.backDirty = true;
        }
        if (t < 4.2) return true;
        for (const [ic, x, y] of home) Object.assign(ic, { x, y });
        os.wm.backDirty = true;
        os.alert({ title: 'terremoto.exe', text: 'Magnitude 6,4 na escala Rafa.\nOs ícones já foram recolocados no lugar.', icon: 'info' });
        return false;
    };
    os.wm.scene = true;
}

/** foto_da_festa.jpg.exe: cascata de janelas, tela azul e reinício. */
export function startVirus(os) {
    if (os.flags.avOk && !os.flags.dare) {
        os.alert({
            title: 'Escudo Antivírus', icon: 'shield', buttons: ['Bloquear', 'Abrir assim mesmo'],
            text: 'Ameaça encontrada: Festa.jpg.exe!\nIsto não é uma foto. Nunca foi uma foto.',
            cb: (i) => {
                if (i !== 1) return;
                os.flags.dare = true;
                startVirus(os);
            }
        });
        return;
    }
    os.flags.dare = false;
    os.disk(1);
    const M = [['Sua foto', 'kkkkk caiu', 'info'], ['AVISO', 'SEU PC ESTÁ INFECTADO!!!', 'error'], ['Nexus XP', 'O mouse foi movido. Reinicie para aplicar.', 'warn'], ['foto_da_festa', 'não era foto', 'question'], ['Beto diz:', 'eu falei pra atualizar o antivírus', 'papo'], ['Erro', 'Erro ao exibir o erro.', 'error'], ['Prêmio!', 'Você é o visitante nº 1.000.000', 'smileybar'], ['Impressora', 'Preto acabou. Ciano também. Boa sorte.', 'printer']];
    const n = 15;
    for (let i = 0; i < n; i++) {
        os.later(0.4 + i * 0.26 - i * i * 0.004, () => {
            if (os.state !== 'desktop') return;
            const [title, body, ic] = M[i % M.length];
            const w = os.alert({ title, text: body, icon: ic, sound: i % 3 ? 'ding' : 'error', x: 40 + ((i * 173) % 640), y: 30 + ((i * 97) % 520) });
            w.modal = false;
            w.shakeT = 0.5;
        });
    }
    os.later(4.9, () => {
        if (os.state !== 'desktop') return;
        os.flags.virus = true;
        const bad = [];
        const go = (d) => d.children.forEach((k) => (k.children ? go(k) : k.special === 'virus' && bad.push(k)));
        go(os.fs.c);
        bad.forEach((k) => os.fs.remove(k));
        os.bsod('FOTO_DA_FESTA_JPG_EXE_NAO_ERA_FOTO');
    });
}
