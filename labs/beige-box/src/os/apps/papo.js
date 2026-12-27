/**
 * Papo Messenger.
 *
 * As respostas saem de regras por contato: a primeira expressão que casar com o texto
 * (sem acentos, minúsculo) escolhe a fala; senão valem as regras gerais e, por fim, as
 * falas soltas. '|' separa mensagens seguidas. O tempo "digitando" cresce com o texto.
 *
 * Jogo da velha: 3×3, você é X e começa. O contato vence, bloqueia ou escolhe a melhor
 * casa por minimax; `skill` é a chance de ele jogar certo em vez de ao acaso.
 */
import { blob, hgrad, line, pick, rand, rect, rrect, text, TITLE, vgrad } from '../gfx.js?v=1';
import { EMO_LIST, emo, icon } from '../icons.js?v=1';
import { avatar } from '../art.js?v=1';
import { insertText, newText, rich } from '../ui.js?v=1';
import { node } from '../fs.js?v=1';

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const STATUS = { on: ['Disponível', '#3fbf3a'], busy: ['Ocupado', '#d8392d'], away: ['Ausente', '#f0a00a'], off: ['Off-line', '#9aa3ae'] };

const GERAL = [
    [/\b(oi+e?|ola|eai|e ai|opa|bom dia|boa tarde|boa noite|salve)\b/, ['oii', 'oie! td bem?', 'eae', 'oi :)']],
    [/(tudo bem|td bem|tudo bom|blz\?|beleza|como vai|como ta)/, ['td e vc?', 'tudo! e ai?', 'to bem :D e vc']],
    [/\b(k{3,}|rs+|haha|kkk+)/, ['kkkkkkk', 'rsrsrs', 'hahaha :D']],
    [/\b(tchau|flw|falou|xau|bjs?|ate mais|vou nessa|fui)\b/, ['ja vai?? :(', 'bjs! dps a gente tc mais', 'flw! nao some']],
    [/(brb|ja volto|pera|perai)/, ['blz, to aqui', 'vai la']],
    [/(caiu|conexao|modem|discada|telefone|pulso)/, ['aqui tb vive caindo afff', 'minha mae tira do gancho TODA HORA :@', 'pulso unico hj, da pra ficar ate tarde']],
    [/(virus|travou|travando|lento)/, ['reinicia q passa', 'chama o Beto', 'meu pc ta igual']],
    [/(scrap|ciranda|depoimento)/, ['vou la ver sua pagina', 'deixa scrap pra mim tb!!', 'faz um depoimento pra mim :$']],
    [/(jogar|jogo|velha|partida)/, ['bora! me chama no jogo da velha', 'demoro, clica ali em Jogar']],
    [/(obrigad|valeu|vlw|brigad)/, ['magina :)', 'por nada!', 'de nada rs']],
    [/\?$/, ['hmm sei la', 'boa pergunta rs', 'acho q sim', 'talvez... pq?']]
];
const PESSOAS = {
    ju: {
        nick: '~*Ju*~', group: 'Amigos', st: 'off', subs: ['♪ chuva na antena, saudade pequena... ♪', '♪ mexe um pouco pra esquerda que vc volta pra cena ♪'], color: '#c22b7a', skill: 0.6,
        open: ['oiiii :)|vc veio!!|pulso unico neh rs'], idle: ['ta ai?', '?', 'sumiu de novo...'],
        rules: [
            [/(cinema|sair|sorvete|passear|encontr)/, (m) => (m.cine = (m.cine || 0) + 1) === 1 ? ':O|serio??|sabado q vem? tem q ver com a minha mae|mas eu quero (L)' : 'ja combinamos bobo :P|sabado, 4 da tarde, na frente da bomboniere'],
            [/(gosto de (vc|voce|ti)|te adoro|te amo|namor|bonita|linda|gata)/, ['nossa :$', 'awnn para q eu fico vermelha :$|(L)', 'vc e fofo sabia|agora escreve isso num depoimento']],
            [/(cd|mix|gravou|gravei|gravar)/, ['o mix 2004 vol 3?? EU AMEI|a faixa da chuva eu ouvi umas 30x (8)', 'grava o vol 4 pra mim! coloca Garagem 04']],
            [/(musica|chuva|antena|static|letra|cifra|violao)/, ['(8) quando a imagem some, eu ligo pra vc (8)|amo essa', 'to aprendendo no violao! o F e impossivel :(']],
            [/(foto|flog|camera)/, ['postei hj no flog! ve la e comenta|www.fotodiario.net/ju_rock', 'tira uma foto sua com a camera nova e me mostra :P']],
            [/(trabalho|historia|sonia|prova|escola)/, ['nem comecei kkkkk socorro', 'a Carol ja terminou o dela. claro ne', 'o tema e revolucao industrial neh?']],
            [/(bilu|cachorro)/, ['o Bilu e a coisa mais linda (L)|traz ele um dia']],
            [/(xyzzy|97%)/, [':O onde vc viu isso??|...97% ta bom :$']],
            [/(oi|ola|eae|opa)/, ['oii sumido :)', 'oie!! achei q vc nao ia entrar']],
            [/(cancelou|pc|computador)/, ['homem e computador afff kkk']],
            [/(cheia|bonito)/, ['rs']]
        ],
        misc: ['hahaha vc e engracado', 'serio?', 'ahh entendi :)', 'conta mais!', 'eu tb acho', 'rsrs', 'q legal!! :D', 'hmm ;)']
    },
    thiago: {
        nick: '[SK]Thi4g0', group: 'Amigos', st: 'on', subs: ['headshot nao se pede, se da', 'corujao hj 22h'], color: '#1f5cbc', skill: 0.9,
        open: ['fala mano|corujao hj na lan? falta 1', 'eaeee|bora uma velha? aposto q ganho (H)'], idle: ['responde ae po', 'dormiu?'],
        rules: [
            [/(lan|corujao|marcao|jogar|cs|clan|bora)/, ['22h na lan do marcao|leva 8 real e um casaco q o ar é forte', 'demoro! traz o mouse, o de la ta sem bolinha', 'o marcao falou q vc pode dever ate 5 conto']],
            [/(labirinto|zero|jogo)/, ['zerei. a fase 3 é tensa, guarda municao', 'as porta abre no ESPACO. demorei 2h pra descobrir kkkk']],
            [/(embaixadinha|recorde|47)/, ['47. pode chorar (H)', 'ninguem passa meu 47. NINGUEM']],
            [/(ju|menina|namor)/, ['vc ta gamado kkkkkk|chama logo pro cinema mano', 'todo mundo sabe menos ela kkkk']],
            [/(hack|xit|roub)/, ['é skill. aprende', 'quem usa xit é o beto']],
            [/(mp3|musica|baix)/, ['pega no baixamais|mas nao abre a foto da festa. confia']],
            [/(nao posso|nao da|mae nao)/, ['fala q é trabalho em grupo', 'afff blz. domingo entao']]
        ],
        misc: ['kkkkkkk', 'pode crer', 'demoro', 'é nois', 'nem', 'to numa partida pera', 'morri. culpa sua']
    },
    carol: {
        nick: 'Carol =) [estudando]', group: 'Escola', st: 'busy', subs: ['segunda tem entrega. SEGUNDA.'], color: '#2f8a34', skill: 0.8,
        open: ['Rafa, boa tarde.|E o trabalho de História?'], idle: ['Vc visualizou que eu sei', 'Rafael...'],
        rules: [
            [/(fiz|pronto|terminei|acabei|ja imprimi)/, ['Aleluia! :D Colocou capa?', 'Duvido. Me manda por disquete segunda entao ;)']],
            [/(nao fiz|esqueci|comecei|ainda nao|depois|amanha)/, [':@|A Sônia vai DESCONTAR do grupo?|Ah nao, e individual. Boa sorte.', 'Rafael pelo amor']],
            [/(trabalho|historia|sonia|revolucao)/, ['Revolucao Industrial. 2 paginas, com capa e bibliografia.|E tira o "clique aqui" do meio do texto!!', 'Esta no seu disquete, aquele preto. Eu vi vc salvando.']],
            [/(cola|passa|manda o seu|copiar)/, ['NAO.', 'Nao vou passar. Mas a maquina a vapor e importante, fica a dica.']],
            [/(impressora|imprimir|cartucho)/, ['Imprime antes de domingo a noite. A tinta sempre acaba domingo a noite.']],
            [/(ju|cinema)/, ['Ela gosta de vc. Eu nao falei nada. ;)', 'Todo mundo sabe, Rafa.']]
        ],
        misc: ['Hm.', 'Foco, Rafa.', 'rsrs', 'Tá, mas e o trabalho?', 'Anotado.', 'Vou voltar a estudar, qualquer coisa chama']
    },
    beto: {
        nick: 'Beto Informatica', group: 'Família', st: 'away', subs: ['formatando o PC da tia'], color: '#8a5a1f', skill: 0.7,
        open: ['primo|achei umas fotos da festa, vou te mandar'], idle: ['abriu?', 'primo?'],
        rules: [
            [/(foto|festa|arquivo|mandou|abri)/, ['era pra ser foto... abriu alguma coisa preta aqui e sumiu', 'se aparecer tela azul nao fui eu', 'o meu deu tela azul mas dps voltou, normal']],
            [/(virus|tela azul|travou|lento|erro|problema)/, ['ja reiniciou?', 'passa o Escudo|se nao resolver formata', 'isso e memoria. ou fonte. ou virus. ou o mouse']],
            [/(formatar|format)/, ['levo o CD ai. salva suas coisas antes|vc nunca salva', 'R$ 40. pra vc 35']],
            [/(diario|disquete|secreto|nao abrir)/, ['que diario? kkkkk|...eu nao li nada sobre a Ju']],
            [/(impressora)/, ['tem q instalar o driver, desligar, ligar e dar um tapa do lado esquerdo']],
            [/(adsl|velocidade|megas|internet)/, ['256k mano. baixei um CD inteiro em 6 horas', 'um dia vai ter 1 MEGA. imagina']]
        ],
        misc: ['ja tentou desligar e ligar?', 'isso e facil', 'to indo ai arrumar', 'hmm. mexe no BIOS', 'kkk', 'manda print. nao sabe tirar print? pera']
    },
    mae: {
        nick: 'MAE', group: 'Família', st: 'off', subs: ['ESTOU NO TRABALHO'], color: '#7a1f6a', skill: 0.2,
        open: ['FILHO|COMO DESLIGA AS MAIUSCULAS'], idle: ['RAFAEL', 'EU SEI QUE VC ESTA AI. O TELEFONE ESTA OCUPADO'],
        rules: [
            [/(caps|maiuscul|capslock|fixa)/, ['ESSA TECLA DE CADEADO?|acho que foi|obrigada filho te amo']],
            [/(telefone|internet|desliga|gancho)/, ['PRECISO LIGAR PRA SUA TIA. SAI DA INTERNET UM POUQUINHO', 'JA FAZ 40 MINUTOS QUE DA OCUPADO']],
            [/(almoc|comi|janta|fome|comida|lixo|louca)/, ['TEM ARROZ NA GELADEIRA. ESQUENTA NO FOGAO', 'E O LIXO? ERA PRA TER DESCIDO DE MANHA', 'LAVA A LOUCA QUE EU CHEGO AS 6']],
            [/(dinheiro|cinema|sair|lan)/, ['COM QUEM? QUE HORAS VOLTA? TEM ADULTO?', 'PERGUNTA PRO SEU PAI']],
            [/(te amo|amo voce|beijo|bjs)/, ['TAMBEM TE AMO MEU AMOR (L)|ESSE CORACAO APARECEU SOZINHO']],
            [/(trabalho|escola|estud)/, ['ACHO BOM. A SONIA ME LIGOU']]
        ],
        misc: ['TA BOM', 'NAO ENTENDI', 'COMO EU FACO AQUELA CARINHA', 'JA COMEU?', 'ISSO E VIRUS?']
    },
    prof: { nick: 'Profª Sônia', group: 'Escola', st: 'off', subs: ['corrigindo provas'], color: '#3a4a5c', skill: 1, open: [], idle: [], rules: [], misc: [] },
    dani: { nick: 'dani_dark †', group: 'Escola', st: 'off', subs: ['a noite e longa e o dial-up e lento'], color: '#5a2a90', skill: 0.5, open: [], idle: [], rules: [], misc: [] }
};
const GROUPS = ['Amigos', 'Escola', 'Família'];

export class Papo {
    constructor(os) {
        this.os = os;
        this.nick = 'Rafinha (8)';
        this.sub = 'pulso único é vida';
        this.reset();
    }

    reset() {
        this.on = false;
        this.status = 'on';
        this.chats = {};
        this.out = []; // falas agendadas: {t, id, s, typed}
        this.people = {};
        for (const id in PESSOAS) this.people[id] = { id, ...PESSOAS[id], sub: PESSOAS[id].subs[0], mem: {}, wait: 0, asked: 0 };
        this.plan = [];
        this.signing = 0;
    }

    chat(id) {
        return (this.chats[id] ??= { id, log: [], typing: false, win: null });
    }

    onNet(on) {
        if (on) this.signIn();
        else if (this.on || this.signing) {
            this.on = false;
            this.signing = 0;
            this.out = [];
            this.plan = [];
            for (const id in this.chats) {
                const c = this.chats[id];
                c.typing = false;
                if (c.win) this.push(id, 'sys', 'A sua conexão caiu. As mensagens não serão entregues.');
            }
            for (const p of Object.values(this.people)) p.st = 'off';
        }
        this.refresh();
    }

    signIn() {
        if (this.on || this.signing || !this.os.net.online) return;
        this.signing = 2.2;
        this.refresh();
    }

    _signed() {
        this.on = true;
        this.os.sound('signIn');
        for (const id in PESSOAS) this.people[id].st = PESSOAS[id].st;
        this.os.wm.bar.dirty = true;
        const P = this.plan;
        const at = (t, fn) => P.push({ t, fn });
        // roteiro de quem entra e puxa conversa (só na primeira conexão da sessão)
        at(5, () => this.setStatus('ju', 'on', true));
        if (this.intro) return;
        this.intro = true;
        at(15, () => this.say('ju', pick(PESSOAS.ju.open)));
        at(48, () => this.say('thiago', pick(PESSOAS.thiago.open)));
        at(95, () => this.say('carol', PESSOAS.carol.open[0]));
        at(140, () => {
            this.setStatus('beto', 'on', true);
            this.say('beto', PESSOAS.beto.open[0]);
        });
        at(156, () => this.sendFile('beto'));
        at(200, () => {
            this.setStatus('mae', 'on', true);
            this.say('mae', PESSOAS.mae.open[0]);
        });
        at(110, () => { this.people.ju.sub = PESSOAS.ju.subs[1]; this.refresh(); });
    }

    setStatus(id, st, notify) {
        const p = this.people[id];
        if (p.st === st) return;
        p.st = st;
        if (notify && st === 'on') {
            this.os.sound('signIn');
            this.os.balloon({ title: `${p.nick} acabou de entrar`, text: p.sub, icon: 'papo', sound: 'none', secs: 5, action: () => this.openChat(id) });
        }
        this.refresh();
    }

    /** Agenda uma ou mais falas, com o tempo de quem digita. */
    say(id, s, delay = 0) {
        let t = delay;
        for (const part of s.split('|')) {
            const d = 0.8 + part.length * 0.045 + Math.random() * 0.7;
            this.out.push({ id, s: part, at: t, end: t + d, t: 0 });
            t += d + 0.3;
        }
    }

    reply(id, raw) {
        const p = this.people[id];
        const s = norm(raw);
        p.asked = 0;
        if (p.st === 'off') return void this.push(id, 'sys', `${p.nick} está off-line. A mensagem será entregue quando entrar. Ou nunca.`);
        const run = (rules) => {
            for (const [re, r] of rules) if (re.test(s)) return typeof r === 'function' ? r(p.mem) : r;
            return null;
        };
        let r = run(p.rules) || run(GERAL) || p.misc;
        if (Array.isArray(r)) {
            const l = r.filter((k) => k !== p.mem.last);
            r = pick(l.length ? l : r);
        }
        p.mem.last = r;
        if (id === 'mae') r = /acho que foi/.test(r) ? r : r.toUpperCase();
        this.say(id, r, rand(0.5, 1.6));
        p.wait = 0;
    }

    push(id, who, s, extra) {
        const ch = this.chat(id);
        ch.log.push({ who, s, ...extra });
        if (ch.log.length > 120) ch.log.shift();
        const w = ch.win;
        if (w) w.dirty = true;
        return ch;
    }

    receive(id, s) {
        const p = this.people[id];
        const shake = s.endsWith('#'); // o contato revida o "chamar a atenção"
        if (shake) s = s.slice(0, -1);
        const ch = this.push(id, id, s);
        const w = ch.win;
        if (shake) w?.nudgeBack();
        if (w && w.active && !w.minimized) this.os.sound('msgIn');
        else {
            this.os.sound(w ? 'msgIn' : 'uhoh');
            if (w) w.flash = true;
            else {
                const n = this.openChat(id, true);
                n.flash = true;
                this.os.balloon({ title: `${p.nick} diz:`, text: s, icon: 'papo', sound: 'none', secs: 6, action: () => this.openChat(id) });
            }
        }
        p.wait = 42;
    }

    sendFile(id) {
        const ch = this.push(id, 'file', 'foto_da_festa.jpg.exe', { state: 'ask', k: 0 });
        this.receive(id, 'ta ai o arquivo, aceita');
        return ch;
    }

    acceptFile(m) {
        m.state = 'down';
        this.os.net.get(148 * 1024, (k) => {
            m.k = k;
            this.refresh();
        }, (ok) => {
            m.state = ok ? 'ok' : 'fail';
            if (ok) {
                m.node = this.os.fs.add(this.os.fs.recv, node('foto_da_festa.jpg.exe', 'exe', { special: 'virus', icon: 'img', size: 148 }));
                this.os.sound('ding');
                this.os.fsChanged();
            }
            this.refresh();
        });
    }

    refresh() {
        for (const w of this.os.wm.wins) if (w.papo) w.dirty = true;
        this.os.wm.bar.dirty = true;
    }

    tick(dt) {
        if (this.signing > 0) {
            this.signing -= dt;
            if (this.signing <= 0) this._signed();
            this.refresh();
        }
        if (!this.on) return;
        if (this.status !== 'off') {
            for (const e of [...this.plan]) if ((e.t -= dt) <= 0) {
                this.plan.splice(this.plan.indexOf(e), 1);
                e.fn();
            }
        }
        const busy = {};
        for (const o of [...this.out]) {
            o.t += dt;
            if (o.t >= o.at) busy[o.id] = true;
            if (o.t >= o.end) {
                this.out.splice(this.out.indexOf(o), 1);
                this.receive(o.id, o.s);
            }
        }
        for (const id in this.chats) {
            const c = this.chats[id];
            if (c.typing !== !!busy[id]) {
                c.typing = !!busy[id];
                if (c.win) c.win.dirty = true;
            }
        }
        // cobra uma vez se ficar no vácuo
        for (const p of Object.values(this.people)) {
            if (p.wait > 0 && (p.wait -= dt) <= 0 && !p.asked && p.idle.length && p.st !== 'off') {
                p.asked = 1;
                this.say(p.id, pick(p.idle));
            }
        }
    }

    openChat(id, quiet) {
        const ch = this.chat(id);
        if (ch.win && this.os.wm.wins.includes(ch.win)) {
            if (!quiet) this.os.wm.focusWin(ch.win);
            return ch.win;
        }
        ch.win = chatWindow(this.os, this, ch, quiet);
        return ch.win;
    }
}

/* ---------- lista de contatos ---------- */

const dude = (c, x, y, st, s = 1) => {
    const k = STATUS[st][1];
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    blob(c, 8, 5, 3.8, 4, vgrad(c, 1, 9, '#fff', k), 'rgba(0,0,0,.45)', 0.8);
    c.beginPath();
    c.moveTo(1.5, 15.5);
    c.quadraticCurveTo(1.5, 9, 8, 9);
    c.quadraticCurveTo(14.5, 9, 14.5, 15.5);
    c.closePath();
    c.fillStyle = vgrad(c, 9, 16, '#fff', k);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,.45)';
    c.lineWidth = 0.8;
    c.stroke();
    if (st === 'busy') {
        blob(c, 12, 12, 4, 4, '#d8392d', '#fff', 1);
        rect(c, 9.8, 11.2, 4.4, 1.6, '#fff');
    } else if (st === 'away') {
        blob(c, 12, 12, 4, 4, '#ffd36a', '#8a5a00', 0.8);
        line(c, 12, 12, 12, 9.5, '#5a3a00', 1);
    }
    c.restore();
};

export function openPapo(os) {
    return os.single('papo', () => {
        const P = os.papo;
        const S = { sc: {}, closed: {}, edit: null, st: newText(), sel: null };
        const win = os.wm.open({
            title: 'Papo Messenger', icon: 'papo', papo: true, resizable: true, cw: 282, ch: 560, minW: 240, minH: 340, x: 706, y: 44,
            menu: () => [
                { label: 'Arquivo', items: [
                    { label: 'Meu status', sub: Object.entries(STATUS).map(([k, v]) => ({ label: k === 'off' ? 'Aparecer off-line' : v[0], checked: P.status === k, action: () => setSt(k) })) },
                    { label: 'Mudar o subnick…', action: () => sub() }, { label: 'Abrir arquivos recebidos', icon: 'folder', action: () => os.open('explorer', { node: os.fs.recv }) }, { sep: true }, { label: 'Fechar', action: () => win.close() }
                ] },
                { label: 'Contatos', items: [{ label: 'Adicionar um contato…', icon: 'user', action: add }] },
                { label: 'Ajuda', items: [{ label: 'Sobre o Papo', icon: 'papo', action: () => os.alert({ title: 'Papo Messenger 6.2', text: 'O papo que cabe em 56k.\nSe o bonequinho ficar azul, não é porque você quebrou a corrente. :)', icon: 'info', owner: win }) }] }
            ],
            paint(ui, w, h) {
                const c = ui.c;
                rect(c, 0, 0, w, h, vgrad(c, 0, h, '#dcebfb', '#fff'));
                rect(c, 0, 0, w, 74, vgrad(c, 0, 74, '#7fb4f0', '#c5dff9'));
                if (!P.on) return signin(ui, w, h);
                rrect(c, 9, 9, 56, 56, 4, '#fff', '#3a6fb0');
                c.drawImage(os.userPic(50), 12, 12);
                dude(c, 74, 12, P.status);
                text(c, P.nick, 94, 13, { bold: true, color: '#0b2f6a', max: w - 104 });
                text(c, `(${STATUS[P.status][0]})  ▾`, 94, 29, { size: 11, color: '#0b2f6a' });
                ui.hot('st', 72, 8, w - 80, 36, { click: (e) => os.wm.popup(e.px, win.y + 100, Object.entries(STATUS).map(([k, v]) => ({ label: k === 'off' ? 'Aparecer off-line' : v[0], checked: P.status === k, action: () => setSt(k) }))) });
                if (S.edit) ui.field('sub', 72, 46, w - 82, 20, S.st, { size: 11, enter: save });
                else {
                    text(c, P.sub || '<clique para escrever um subnick>', 74, 49, { size: 11, italic: true, color: '#1f4a86', max: w - 84 });
                    ui.hot('sube', 72, 45, w - 80, 22, { click: sub, cursor: 'text', tip: 'Editar o subnick' });
                }
                const mail = P.os.flags.mail ? 0 : 3;
                icon(c, 'mail', 10, 80, 16);
                ui.link('ml', mail ? `${mail} mensagens não lidas no CorreioLegal` : 'Caixa de entrada', 32, 82, () => os.open('browser', { url: 'www.correiolegal.com.br' }), { size: 11, max: w - 40 });
                ui.scroller('list', 6, 102, w - 12, h - 172, S.sc, (iw) => {
                    let y = 4;
                    for (const g of GROUPS) {
                        const L = Object.values(P.people).filter((p) => p.group === g).sort((a, b) => (a.st === 'off') - (b.st === 'off'));
                        const on = L.filter((p) => p.st !== 'off').length;
                        const cl = S.closed[g];
                        text(c, cl ? '▸' : '▾', 6, y + 2, { color: '#1f5cbc' });
                        text(c, `${g} (${on}/${L.length})`, 20, y + 2, { bold: true, color: '#1f3f7a' });
                        ui.hot(`g${g}`, 0, y, iw, 20, { click: () => { S.closed[g] = !cl; } });
                        y += 21;
                        if (cl) continue;
                        for (const p of L) {
                            const id = `p${p.id}`;
                            const sel = S.sel === p.id;
                            if (sel || ui.over(id)) rrect(c, 4, y, iw - 8, 34, 3, sel ? '#c1d9f7' : '#e6f1fd', sel ? '#7fa8de' : null);
                            dude(c, 14, y + 3, p.st);
                            const off = p.st === 'off';
                            text(c, p.nick, 36, y + 3, { bold: !off, color: off ? '#7a8494' : '#111', max: iw - 44 });
                            text(c, off ? STATUS.off[0] : p.sub, 36, y + 18, { size: 11, italic: !off, color: '#6a7484', max: iw - 44 });
                            ui.hot(id, 4, y, iw - 8, 34, {
                                down: () => { S.sel = p.id; }, dbl: () => P.openChat(p.id),
                                menu: (e) => os.wm.popup(e.px, e.py, [{ label: 'Enviar mensagem', bold: true, icon: 'speech', action: () => P.openChat(p.id) }, { label: 'Jogar jogo da velha', icon: 'ttt', disabled: off, action: () => openTtt(os, P, p.id) }, { label: 'Ver na Ciranda', icon: 'users', disabled: !['ju', 'thiago', 'carol', 'beto'].includes(p.id), action: () => os.open('browser', { url: `www.ciranda.com/perfil/${p.id}` }) }, { sep: true }, { label: 'Bloquear', action: () => os.alert({ title: 'Bloquear', text: `Você não tem coragem de bloquear ${p.nick}.`, icon: 'warn', owner: win }) }])
                            });
                            y += 35;
                        }
                        y += 4;
                    }
                    return y;
                }, { border: '#9fbfe4' });
                const b = h - 62;
                ui.button('msg', 8, b, (w - 22) / 2, 24, 'Conversar', () => S.sel && P.openChat(S.sel), { icon: 'speech', disabled: !S.sel });
                ui.button('add', 14 + (w - 22) / 2, b, (w - 22) / 2, 24, 'Adicionar', add, { icon: 'user' });
                rrect(c, 6, h - 32, w - 12, 27, 3, hgrad(c, 0, w, '#ff9a1f', '#ffd36a'), '#c0660a');
                text(c, 'Toques polifônicos: envie CHUVA', w / 2, h - 18.5, { mid: true, align: 'center', bold: true, size: 11, color: '#5a2a00', max: w - 24 });
                ui.hot('ad', 6, h - 32, w - 12, 27, { cursor: 'hand', click: () => os.open('browser', { url: 'www.jogosdoze.com.br' }) });
            }
        });
        function signin(ui, w, h) {
            const c = ui.c;
            icon(c, 'papo', w / 2 - 44, 112, 88);
            text(c, 'Papo Messenger', w / 2, 22, { size: 19, bold: true, fam: TITLE, align: 'center', color: '#0b2f6a' });
            text(c, 'converse. já. de graça.', w / 2, 47, { size: 11, align: 'center', color: '#1f4a86' });
            if (P.signing > 0) {
                text(c, 'Entrando…', w / 2, 226, { bold: true, align: 'center', color: '#0b2f6a' });
                for (let i = 0; i < 8; i++) {
                    const a = i * 0.785 + os.time * 5;
                    blob(c, w / 2 + Math.cos(a) * 16, 276 + Math.sin(a) * 16, 3.4, 3.4, `rgba(31,92,188,${0.2 + i * 0.1})`);
                }
            } else if (os.net.online) ui.button('in', w / 2 - 65, 226, 130, 30, 'Entrar', () => P.signIn(), { def: true });
            else {
                ['Não foi possível entrar no Papo.', 'Você não está conectado à internet', '(erro 0x81000301).'].forEach((s, i) => text(c, s, w / 2, 218 + i * 18, { align: 'center', max: w - 16, bold: !i, color: i ? '#333' : '#a82010' }));
                ui.button('cn', w / 2 - 70, 290, 140, 30, 'Conectar-se', () => os.open('connect'), { def: true, icon: 'phone' });
            }
            text(c, 'rafinha@correiolegal.com.br', w / 2, h - 40, { size: 11, align: 'center', color: '#6a7484' });
        }
        function setSt(k) {
            P.status = k;
            P.refresh();
        }
        function sub() {
            S.edit = true;
            Object.assign(S.st, newText(P.sub), { anchor: 0 });
            win.focus = 'sub';
            win.dirty = true;
        }
        function save() {
            P.sub = S.st.v.slice(0, 60);
            S.edit = null;
            win.focus = null;
            if (P.on && !P.subbed && P.people.ju.st !== 'off') {
                P.subbed = true;
                P.say('ju', 'gostei do subnick novo rs|e indireta? ;)', 4);
            }
        }
        win.blur = () => S.edit && save();
        function add() {
            os.prompt({
                title: 'Adicionar um contato', icon: 'user', label: 'E-mail da pessoa:', value: '', owner: win, ok: 'Adicionar',
                cb: (v) => os.alert({ title: 'Papo Messenger', text: `Convite enviado para ${v}.\nAgora é só esperar. Ela vai ver, pensar três dias e aceitar às 3 da manhã.`, icon: 'info', owner: win })
            });
        }
        if (os.net.online) P.signIn();
        return win;
    });
}

/* ---------- conversa ---------- */

function chatWindow(os, P, ch, quiet) {
    const p = P.people[ch.id];
    const S = { sc: {}, st: newText(), emo: false, nud: 0 };
    const n = Object.values(P.chats).filter((k) => k.win).length;
    const send = () => {
        const s = S.st.v.trim();
        if (!s) return;
        Object.assign(S.st, newText());
        S.sc.atEnd = true;
        if (!P.on) return void P.push(ch.id, 'sys', 'Você está off-line. A mensagem não foi enviada.');
        P.push(ch.id, 'me', s);
        os.sound('msgOut');
        P.reply(ch.id, s);
    };
    const nudge = () => {
        if (!P.on) return;
        if (os.time - S.nud < 6) return void P.push(ch.id, 'sys', 'Você não pode chamar a atenção com tanta frequência. Calma, ansioso.');
        S.nud = os.time;
        P.push(ch.id, 'sys', 'Você acabou de chamar a atenção.');
        shake();
        if (p.st !== 'off') P.say(ch.id, { ju: pick(['PARAAAA kkkk :P', 'aii que susto! toma!#']), thiago: 'PARA MANO EU TO JOGANDO#', carol: 'Rafael, eu estou ESTUDANDO. :@', beto: 'kkkkk quase derrubei o HD', mae: 'O COMPUTADOR TREMEU. E TERREMOTO?' }[ch.id] || '...', 1);
    };
    const shake = () => {
        os.sound('nudge');
        win.shakeT = 0.8;
        win.shakeAmp = 7;
    };
    const win = os.wm.open({
        title: `${p.nick} — Conversa`, icon: 'papo', papo: true, resizable: true, w: 500, h: 444, minW: 380, minH: 320, x: 130 + n * 34, y: 70 + n * 30, background: quiet,
        onClose: () => { ch.win = null; },
        paint(ui, w, h) {
            const c = ui.c;
            rect(c, 0, 0, w, h, vgrad(c, 0, h, '#cfe3fa', '#eaf3fd'));
            // ações
            rect(c, 0, 0, w, 46, vgrad(c, 0, 46, '#f7fbff', '#bcd7f4'));
            [['ttt', 'Jogar', () => openTtt(os, P, ch.id)], ['speech', 'Atenção!', nudge], ['photos', 'Enviar foto', () => sendPhoto(os, P, ch, win)], ['users', 'Perfil', () => os.open('browser', { url: `www.ciranda.com/perfil/${ch.id}` })]].forEach(([ic, s, fn], i) => {
                const x = 6 + i * 84;
                const id = `ac${i}`;
                if (ui.over(id)) rrect(c, x, 3, 82, 40, 4, 'rgba(255,255,255,.75)', '#7fa8de');
                icon(c, ic, x + 30, 5, 22);
                text(c, s, x + 41, 28, { size: 11, align: 'center', max: 80 });
                ui.hot(id, x, 3, 82, 40, { click: fn });
            });
            const rw = w > 430 ? 108 : 0;
            const lw = w - 16 - rw;
            const inH = 74;
            const logH = h - 46 - inH - 58 - (S.emo ? 56 : 0);
            rrect(c, 8, 52, lw, 20, [4, 4, 0, 0], '#e6f0fb', '#9fbfe4');
            text(c, `Para: ${p.nick}`, 16, 62, { mid: true, size: 11, max: lw - 20 });
            ui.scroller('log', 8, 71, lw, logH - 19, S.sc, (iw) => {
                let y = 6;
                if (ch.id !== 'mae') y = rich(c, 'Nunca informe sua senha ou o número do cartão da sua mãe em uma conversa.', 8, y, iw - 16, { size: 10, color: '#8a94a4', lh: 14 }) + 4;
                let last = null;
                ch.log.forEach((m, i) => {
                    if (m.who === 'sys') {
                        line(c, 8, y + 2, iw - 8, y + 2, '#d6e2f0');
                        y = rich(c, m.s, 8, y + 7, iw - 16, { size: 11, color: '#6a7484', lh: 16 }) + 3;
                        last = null;
                        return;
                    }
                    if (m.who === 'file') {
                        rrect(c, 8, y + 2, iw - 16, 58, 4, '#fff8dc', '#e0c878');
                        icon(c, 'img', 16, y + 14, 32);
                        text(c, `${m.s} (148 KB)`, 56, y + 10, { bold: true, max: iw - 74 });
                        if (m.state === 'ask') {
                            ui.link(`fa${i}`, 'Aceitar', 56, y + 32, () => P.acceptFile(m));
                            ui.link(`fr${i}`, 'Recusar', 112, y + 32, () => { m.state = 'no'; P.say(ch.id, 'pq??? era só foto', 1); });
                        } else if (m.state === 'down') {
                            rect(c, 56, y + 34, iw - 90, 10, '#fff', '#999');
                            rect(c, 57, y + 35, (iw - 92) * m.k, 8, '#3fbf3a');
                        } else if (m.state === 'ok') ui.link(`fo${i}`, 'Abrir o arquivo', 56, y + 32, () => os.openNode(m.node));
                        else text(c, m.state === 'no' ? 'Você recusou a transferência.' : 'A transferência falhou.', 56, y + 32, { color: '#a82010' });
                        y += 66;
                        last = null;
                        return;
                    }
                    if (m.who === 'pic') {
                        text(c, `${P.nick} envia:`, 8, y, { size: 11, color: '#6a7484' });
                        const k = 150 / m.img.width;
                        c.drawImage(m.img, 20, y + 18, 150, m.img.height * k);
                        rect(c, 20, y + 18, 150, m.img.height * k, null, '#9fbfe4');
                        y += 28 + m.img.height * k;
                        last = null;
                        return;
                    }
                    const me = m.who === 'me';
                    if (last !== m.who) {
                        text(c, `${me ? P.nick : p.nick} diz:`, 8, y + 2, { size: 11, color: '#6a7484', max: iw - 16 });
                        y += 18;
                    }
                    last = m.who;
                    const url = m.s.match(/^(www\.\S+)$/);
                    if (url) {
                        ui.link(`u${i}`, m.s, 20, y, () => os.open('browser', { url: m.s }));
                        y += 18;
                    } else y = rich(c, m.s, 20, y, iw - 30, { color: me ? '#1a1a1a' : p.color, size: 13 });
                });
                return y + 6;
            }, { stick: true, border: '#9fbfe4' });
            if (rw) {
                const ax = w - rw + 2;
                rrect(c, ax, 52, 98, 98, 5, '#fff', '#7fa8de');
                c.drawImage(avatar(ch.id, 90), ax + 4, 56);
                dude(c, ax, 156, p.st);
                text(c, STATUS[p.st][0], ax + 20, 158, { size: 11 });
                if (h > 380) {
                    rrect(c, ax + 14, h - 106, 74, 74, 5, '#fff', '#7fa8de');
                    c.drawImage(os.userPic(66), ax + 18, h - 102);
                }
            }
            let y = 46 + logH + 10;
            if (S.emo) {
                rrect(c, 8, y, lw, 52, 4, '#fff', '#9fbfe4');
                EMO_LIST.forEach(([code, name], i) => {
                    const ex = 14 + (i % 8) * Math.min(42, (lw - 12) / 8);
                    const ey = y + 3 + Math.floor(i / 8) * 24;
                    if (ui.over(`e${i}`)) rrect(c, ex - 3, ey - 1, 26, 24, 3, '#e0edfb', '#7fa8de');
                    emo(c, name, ex, ey + 1, 20);
                    ui.hot(`e${i}`, ex - 4, ey - 2, 32, 25, { click: () => {
                        insertText(S.st, `${S.st.v && !/\s$/.test(S.st.v) ? ' ' : ''}${code} `);
                        win.focus = 'in';
                    }, tip: code });
                });
                y += 56;
            }
            // barra de formatação
            emo(c, 'smile', 14, y + 1, 18);
            text(c, 'Carinhas ▾', 36, y + 10, { mid: true, size: 11 });
            ui.hot('emo', 8, y - 2, 96, 24, { click: () => { S.emo = !S.emo; } });
            icon(c, 'speech', 116, y + 2, 16);
            text(c, 'Chamar a atenção', 136, y + 10, { mid: true, size: 11 });
            ui.hot('nud', 110, y - 2, 128, 24, { click: nudge });
            y += 22;
            ui.area('in', 8, y, lw - 74, inH - 26, S.st, { size: 13, enter: send });
            ui.button('send', 8 + lw - 68, y, 68, inH - 26, 'Enviar', send, { def: true, disabled: !S.st.v.trim() });
            text(c, ch.typing ? `${p.nick} está digitando uma mensagem…` : ch.log.length ? 'Última mensagem recebida agora há pouco.' : 'Diga oi. Não dói.', 10, h - 10, { mid: true, size: 11, color: ch.typing ? '#1f5cbc' : '#6a7484', max: lw });
            if (ch.typing) icon(c, 'notepad', lw - 8, h - 19, 14);
        }
    });
    win.keepFocus = true;
    win.focus = 'in';
    win.nudgeBack = shake;
    return win;
}

function sendPhoto(os, P, ch, owner) {
    os.pick({
        title: 'Enviar foto', label: 'Examinar: Minhas fotos', files: os.fs.photos.children.filter((n) => n.img), owner,
        cb: (n) => {
            P.push(ch.id, 'pic', n.name, { img: n.img() });
            os.sound('msgOut');
            if (P.on && P.people[ch.id].st !== 'off') P.say(ch.id, { ju: n.camera ? 'AAAA vc tirou agora?? :D|q quarto bagunçado kkkkk adorei' : 'aii q foto linda (L)', thiago: 'boa. manda uma do placar', carol: 'Bonita. E o trabalho?', beto: 'quantos megapixel?', mae: 'QUE LINDO. ARRUMA ESSE QUARTO' }[ch.id] || 'legal', 2);
        }
    });
}

/* ---------- jogo da velha ---------- */

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = (b) => {
    for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return [b[l[0]], l];
    return b.every(Boolean) ? ['=', null] : null;
};
/** Minimax do ponto de vista de O: vitória rápida vale mais que vitória lenta. */
function minimax(b, me, d) {
    const w = winner(b);
    if (w) return [w[0] === 'O' ? 10 - d : w[0] === 'X' ? d - 10 : 0];
    let best = [me === 'O' ? -99 : 99, -1];
    for (let i = 0; i < 9; i++) {
        if (b[i]) continue;
        b[i] = me;
        const [v] = minimax(b, me === 'O' ? 'X' : 'O', d + 1);
        b[i] = null;
        if (me === 'O' ? v > best[0] : v < best[0]) best = [v, i];
    }
    return best;
}

export function openTtt(os, P, id) {
    const p = P.people[id];
    if (p.st === 'off' || !P.on) return void os.alert({ title: 'Jogo da velha', text: `${p.nick} não está disponível para jogar agora.`, icon: 'info' });
    return os.single(`ttt${id}`, () => {
        const S = { b: new Array(9).fill(null), turn: 'X', wait: 0, end: null, sc: [0, 0], n: 0 };
        P.push(id, 'sys', `Você convidou ${p.nick} para jogar jogo da velha. O convite foi aceito.`);
        P.say(id, { ju: 'ebaaa vc e o X :)', thiago: 'vai perder (H)', carol: 'Uma partida e volto a estudar.', beto: 'eu programei um desse em 98', mae: 'O QUE EU FACO' }[id] || 'bora', 1);
        const finish = () => {
            const r = winner(S.b);
            if (!r) return false;
            S.end = r;
            if (r[0] === 'X') S.sc[0]++;
            if (r[0] === 'O') S.sc[1]++;
            os.sound(r[0] === 'X' ? 'win' : 'ding');
            const f = r[0] === 'X' ? { ju: 'aaaa nao valeu :P', thiago: 'LAG. foi lag. revanche', carol: 'Hm. Parabéns. Agora estuda.', beto: 'deixei', mae: 'PARABENS FILHO' } : r[0] === 'O' ? { ju: 'GANHEI!!! :D :D', thiago: 'EZ (H) kkkkkkk', carol: 'Lógica, Rafa. Lógica.', beto: 'tecnica', mae: 'GANHEI? COMO?' } : { ju: 'deu velha! kkkk', thiago: 'velha. chato', carol: 'Empate justo.', beto: 'velha', mae: 'QUEM E VELHA?' };
            P.say(id, f[id] || 'gg', 0.6);
            return true;
        };
        const win = os.wm.open({
            title: `Jogo da velha com ${p.nick}`, icon: 'ttt', papo: true, fixed: true, cw: 300, ch: 372, x: 640, y: 130,
            tick(dt) {
                S.n += dt;
                if (S.wait > 0 && (S.wait -= dt) <= 0) {
                    let i = Math.random() < p.skill ? minimax(S.b, 'O', 0)[1] : -1;
                    if (i < 0) i = pick(S.b.map((v, k) => (v ? -1 : k)).filter((k) => k >= 0));
                    S.b[i] = 'O';
                    S.turn = 'X';
                    os.sound('click');
                    finish();
                    win.dirty = true;
                }
            },
            paint(ui, w, h) {
                const c = ui.c;
                rect(c, 0, 0, w, h, vgrad(c, 0, h, '#eaf3fd', '#c5dcf5'));
                c.drawImage(os.userPic(36), 12, 8);
                text(c, `Você (X): ${S.sc[0]}`, 54, 18, { bold: true, color: '#d8392d' });
                c.drawImage(avatar(id, 36), w - 48, 8);
                text(c, `(O): ${S.sc[1]}`, w - 54, 18, { bold: true, color: '#1f5cbc', align: 'right' });
                const x0 = 30;
                const y0 = 56;
                const s = 80;
                rrect(c, x0 - 8, y0 - 8, s * 3 + 16, s * 3 + 16, 8, '#fff', '#7fa8de');
                for (let i = 0; i < 9; i++) {
                    const x = x0 + (i % 3) * s;
                    const y = y0 + Math.floor(i / 3) * s;
                    const can = !S.b[i] && !S.end && S.turn === 'X';
                    if (S.end?.[1]?.includes(i)) rrect(c, x + 4, y + 4, s - 8, s - 8, 6, '#fff0b8');
                    else if (can && ui.over(`c${i}`)) rrect(c, x + 4, y + 4, s - 8, s - 8, 6, '#eef5fd');
                    c.lineCap = 'round';
                    c.lineWidth = 9;
                    if (S.b[i] === 'X') {
                        c.strokeStyle = '#d8392d';
                        c.beginPath();
                        c.moveTo(x + 22, y + 22);
                        c.lineTo(x + s - 22, y + s - 22);
                        c.moveTo(x + s - 22, y + 22);
                        c.lineTo(x + 22, y + s - 22);
                        c.stroke();
                    } else if (S.b[i] === 'O') blob(c, x + s / 2, y + s / 2, 20, 20, null, '#1f5cbc', 9);
                    if (can) ui.hot(`c${i}`, x, y, s, s, { cursor: 'hand', click: () => {
                        S.b[i] = 'X';
                        os.sound('click');
                        if (!finish()) {
                            S.turn = 'O';
                            S.wait = rand(0.6, 1.4);
                        }
                    } });
                }
                c.lineCap = 'round';
                for (let i = 1; i < 3; i++) {
                    line(c, x0 + i * s, y0 + 4, x0 + i * s, y0 + s * 3 - 4, '#7f9ac6', 4);
                    line(c, x0 + 4, y0 + i * s, x0 + s * 3 - 4, y0 + i * s, '#7f9ac6', 4);
                }
                c.lineCap = 'butt';
                const msg = S.end ? { X: 'Você ganhou!', O: `${p.nick} ganhou!`, '=': 'Deu velha!' }[S.end[0]] : S.turn === 'X' ? 'Sua vez' : `${p.nick} está pensando…`;
                text(c, msg, S.end ? 16 : w / 2, 342, { bold: true, mid: true, align: S.end ? 'left' : 'center', color: '#0b2f6a', max: S.end ? w - 130 : w - 20 });
                if (S.end) ui.button('re', w - 112, 328, 98, 27, 'De novo', () => Object.assign(S, { b: new Array(9).fill(null), turn: S.end[0] === 'X' ? 'O' : 'X', wait: S.end[0] === 'X' ? 0.8 : 0, end: null }), { def: true });
            }
        });
        return win;
    });
}
