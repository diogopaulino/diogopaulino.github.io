/** Sistema de arquivos virtual: árvore de nós em memória, com as unidades A:, C: e D:. */
import { TRACKS } from '../catalog.js?v=1';
import { photo } from './art.js?v=1';

const ICONS = { dir: 'folder', txt: 'txt', img: 'img', mp3: 'mp3', app: 'exe', exe: 'exe', url: 'globe' };

export function node(name, type, extra = {}) {
    const n = { name, type, icon: ICONS[type] || 'txt', size: 1, ...extra };
    if (n.children) n.children.forEach((k) => { k.parent = n; });
    else if (type === 'dir') n.children = [];
    return n;
}
const txt = (name, body, extra) => node(name, 'txt', { body, size: Math.max(1, Math.round(body.length / 1024)), ...extra });
const app = (name, id, icon, extra) => node(name, 'app', { app: id, icon, size: 412, ...extra });
const pic = (name, id) => node(name, 'img', { img: () => photo(id), size: 214 });

export const TRABALHO = `TRABALHO DE HISTÓRIA
Escola Estadual Prof. Anísio Tavares
Aluno: Rafael    Nº 28    Turma: 8ª B
Professora: Sônia

TEMA: A REVOLUÇÃO INDUSTRIAL

INTRODUÇÃO
A Revolução Industrial foi uma revolução muito importante e que foi também industrial. Ela começou na Inglaterra no século XVIII.

DESENVOLVIMENTO
Antes da Revolução Industrial as pessoas faziam tudo na mão (manufatura). Com a máquina a vapor, as fábricas passaram a produzir muito mais rápido. As pessoas saíram do campo e foram morar nas cidades, que cresceram sem planejamento.

Os operários trabalhavam até 16 horas por dia, inclusive crianças, o que hoje em dia seria um absurdo (a professora concorda comigo).

Clique aqui para ver mais sobre: tear mecânico | carvão | ferrovias

CONCLUSÃO
Concluí que a Revolução Industrial mudou o mundo e que se não fosse ela eu não teria computador para fazer este trabalho.

BIBLIOGRAFIA
- Enciclopédia do CD-ROM
- Internet
- Meu primo Beto

(OBS: tirar o "clique aqui" antes de imprimir!!!!)`;

const SEGREDO = `==============================================
   D I Á R I O   S E C R E T O   D O   R A F A
   SE VOCÊ NÃO É O RAFA, PARE DE LER AGORA
   (Beto, eu sei que é você)
==============================================

12/08/2004
Hoje a Ju perguntou se eu tinha o caderno de geografia. Eu tinha. FALEI QUE NÃO. Por que eu falei que não???

03/09/2004
Gravei um CD pra ela. MIX 2004 vol. 3. Os vol. 1 e 2 queimaram no meio porque a minha mãe tirou o telefone do gancho e eu levei um susto e chutei a tomada.

21/09/2004
Descobri uma coisa e não posso contar pra NINGUÉM:
quem digitar  xyzzy  no Prompt de comando
vê uma coisa que o sistema não quer que ninguém veja.

15/10/2004
Amanhã é sábado. Depois das 14h é pulso único. Vou ficar conectado A TARDE TODA. Vou falar com ela no Papo.
Já escrevi e apaguei a mensagem 11 vezes.

PS: não abre o arquivo derreter.exe. É sério. Meu PC nunca mais foi o mesmo.`;

export class Fs {
    constructor() {
        const docs = node('Meus documentos', 'dir', {
            icon: 'docs', children: [
                txt('senhas.txt', 'SENHAS (não mostrar pra ninguém)\n\nPapo Messenger: rafinha123\nCiranda: rafinha123\ne-mail: rafinha1234 (essa é mais segura)\nbanco: não tenho dinheiro\n\nNOTA: criar senha mais forte. Ideia: rafinha12345'),
                txt('carta pra ju (NUNCA ENVIAR).txt', 'Ju,\n\nOi. Tudo bem? Aqui tudo.\n\nEntão, eu queria falar uma coisa faz tempo mas toda vez que você fica on-line eu fico off-line sem querer (é sem querer mesmo, minha mãe usa o telefone).\n\nEu acho você muito legal. Tipo, MUITO. Quando toca aquela música da chuva na antena eu lembro de você.\n\nVocê quer ir no cinema? Eu pago a pipoca. Quer dizer, a gente racha.\n\nBeijo\nRafa\n\nPS: se você está lendo isso alguém invadiu meu computador.'),
                txt('macetes de jogos.txt', 'MACETES\n\nLabirinto Zero\n- as portas de pedra abrem com ESPAÇO\n- depois do primeiro monstro da fase 1, olhar atrás da parede: tem munição\n- fase 3: não gasta tudo no começo!!!\n\nCampo minado\n- o primeiro clique nunca explode\n- 1-2-1 na parede: as minas ficam nos 1\n\nPaciência\n- duplo clique manda a carta pro monte\n\nEmbaixadinha 2004\n- recorde do Thiagão: 47 (ele jura)'),
                txt('trabalho de geografia (copiado do Beto).txt', 'RELEVO BRASILEIRO\n\nO relevo brasileiro é formado por planaltos, planícies e depressões.\n\nAluno: Roberto (TROCAR O NOME!!!!!)'),
                txt('lista de compras cd virgem.txt', '- 1 pino de CD-R com 50 (dividir com o Thiagão)\n- capinha\n- caneta que escreve em CD\n- cartucho preto da impressora (R$ 89!!! mais caro que a impressora)\n- disquete não precisa mais\n- melhor levar um disquete'),
                txt('corrente.txt', 'NÃO APAGUE ESTA MENSAGEM!!!\n\nUma menina apagou e no dia seguinte a conexão dela caiu bem na hora do download terminar em 99%.\n\nMande para 15 amigos em 10 minutos e algo MUITO BOM vai acontecer na segunda-feira.\n\n(resultado: mandei pra 15. segunda-feira teve prova surpresa.)')
            ]
        });
        const music = node('Minhas músicas', 'dir', {
            icon: 'music', children: [
                ...TRACKS.map((t) => node(`${t.artist} - ${t.title}.mp3`, 'mp3', { track: t.id, size: Math.round(t.secs * 16) })),
                node('Faixa 01.mp3', 'mp3', { size: 3412, broken: true }),
                node('artista_desconhecido-(www.baixamais)-ao vivo.mp3', 'mp3', { size: 97, broken: true })
            ]
        });
        const photos = node('Minhas fotos', 'dir', {
            icon: 'photos', children: [
                pic('praia janeiro.jpg', 'praia'), pic('show da Banda Larga.jpg', 'show'), pic('galera.jpg', 'galera'), pic('Bilu.jpg', 'cachorro'),
                pic('gato no monitor.jpg', 'gato'), pic('sk8.jpg', 'skate'), pic('lan do Marcão.jpg', 'lan'), pic('pelada.jpg', 'futebol'),
                pic('antena.jpg', 'antena'), pic('caderno.jpg', 'caderno')
            ]
        });
        const recv = node('Arquivos recebidos', 'dir', { children: [] });
        const user = node('Documentos de Rafa', 'dir', { children: [docs, music, photos, recv] });
        const prog = node('Arquivos de programas', 'dir', {
            children: [
                node('Órbita', 'dir', { children: [app('orbita.exe', 'browser', 'globe'), txt('leiame.txt', 'Navegador Órbita 6.0\nMelhor visualizado em 1024x768 (igual a tudo).')] }),
                node('Papo', 'dir', { children: [app('papo.exe', 'papo', 'papo')] }),
                node('Lhamp', 'dir', { children: [app('lhamp.exe', 'lhamp', 'lhamp'), txt('novidades.txt', 'Lhamp 2.91\n- novo: três peles\n- a lhama continua sendo muito bem tratada')] }),
                node('Baixamais', 'dir', { children: [app('baixamais.exe', 'baixa', 'baixa')] }),
                node('Queimador Turbo', 'dir', { children: [app('queima.exe', 'burner', 'burner')] }),
                node('Escudo Antivírus', 'dir', { children: [app('escudo.exe', 'antivirus', 'shield')] })
            ]
        });
        const sys = node('NEXUS', 'dir', {
            children: [
                node('system32', 'dir', { children: [
                    node('nexus.dll', 'exe', { special: 'dll', size: 2048 }), node('kernel.sys', 'exe', { special: 'dll', size: 1892 }), node('tela_azul.exe', 'exe', { special: 'bsod', size: 4 }), app('cmd.exe', 'cmd', 'prompt')
                ] }),
                node('Temp', 'dir', { children: [txt('~lixo1.tmp', 'asdfghjkl'), txt('~lixo2.tmp', 'nao me apague tenho familia')] }),
                app('mines.exe', 'mines', 'mines'), app('paciencia.exe', 'cards', 'cards'), app('notepad.exe', 'notepad', 'notepad'),
                txt('config.ini', '[boot]\nrapido=sim\nrapido_mesmo=nao\n\n[usuario]\nnome=Rafa\norganizacao=Quarto do Rafa Ltda.')
            ]
        });
        this.c = node('Disco local (C:)', 'drive', { icon: 'hd', letter: 'C:', children: [prog, user, sys, txt('autoexec.bat', '@echo off\nrem nao mexer aqui, o Beto que arrumou\nset SOUND=A220 I5 D1\nprompt $p$g'), txt('LEIAME.TXT', 'Este computador pertence a Rafa.\nSe achar, devolver. Se for a mãe: estou fazendo trabalho de escola.')] });
        this.docs = docs;
        this.music = music;
        this.photos = photos;
        this.recv = recv;
        this.temp = sys.children[1];
        this.prog = prog;
        this.trash = node('Lixeira', 'trash', { icon: 'trash', children: [txt('novo documento de texto (7).txt', ''), txt('dieta da mãe.txt', 'segunda-feira eu começo')] });
        this.a = null;
        this.d = null;
        this.virtual = node('Meu computador', 'computer', { icon: 'pc', children: [] });
    }

    static path(n) {
        if (n.type === 'computer' || n.type === 'trash') return n.name;
        if (n.letter) return `${n.letter}\\`;
        const p = n.parent ? Fs.path(n.parent) : '';
        return p.endsWith('\\') ? p + n.name : `${p}\\${n.name}`;
    }

    add(dir, n) {
        const dot = n.name.lastIndexOf('.');
        const [b, e] = dot > 0 ? [n.name.slice(0, dot), n.name.slice(dot)] : [n.name, ''];
        let i = 2;
        while (dir.children.some((k) => k.name === n.name)) n.name = `${b} (${i++})${e}`;
        n.parent = dir;
        dir.children.push(n);
        return n;
    }

    remove(n) {
        const list = n.parent?.children;
        if (!list) return;
        const i = list.indexOf(n);
        if (i >= 0) list.splice(i, 1);
    }

    toTrash(n) {
        n.origin = n.parent;
        this.remove(n);
        n.parent = this.trash;
        this.trash.children.push(n);
    }

    restore(n) {
        this.remove(n);
        this.add(n.origin || this.docs, n);
    }

    setFloppy(f) {
        if (!f) {
            this.a = null;
            return;
        }
        const kids = {
            trabalho: [txt('Trabalho de História.rtf', TRABALHO, { icon: 'rich', rich: true, size: 38 }), txt('nao esquecer.txt', 'Entregar SEGUNDA!!!\nImprimir em casa porque a papelaria cobra R$ 0,50 a folha.')],
            boot: [node('COMMAND.COM', 'exe', { special: 'com', size: 92 }), txt('AUTOEXEC.BAT', '@echo off\nprompt $p$g\necho Boa sorte.'), txt('CONFIG.SYS', 'DEVICE=HIMEM.SYS\nDOS=HIGH,UMB\nFILES=40'), node('COBRA.EXE', 'exe', { special: 'cobra', icon: 'pad', size: 12 }), txt('LEIAME.TXT', 'DISCO DE BOOT DO BETO\n\nLigue o PC com este disquete para cair no DOS.\nComandos: dir, cls, type, cd, cobra, win')],
            secreto: [txt('diario.txt', SEGREDO, { icon: 'secret', size: 3 }), node('derreter.exe', 'exe', { special: 'melt', size: 13 }), node('terremoto.exe', 'exe', { special: 'quake', size: 13 })]
        }[f.id] || [];
        this.a = node(f.label, 'drive', { icon: 'floppy', letter: 'A:', label: f.label, children: kids });
    }

    setDisc(d) {
        if (!d) {
            this.d = null;
            return;
        }
        let kids = [];
        let icon = 'cdrom';
        if (d.kind === 'audio') {
            icon = 'cdaudio';
            kids = (d.tracks || []).map((id, i) => node(`Faixa ${String(i + 1).padStart(2, '0')}.cda`, 'mp3', { track: id, icon: 'cdaudio', size: 1, cd: true }));
        } else if (d.kind === 'game') {
            icon = 'maze';
            kids = [node('INSTALAR.EXE', 'exe', { special: 'mazesetup', icon: 'maze', size: 641000 }), txt('manual.txt', 'LABIRINTO ZERO\nManual do prisioneiro\n\nSetas ou WASD: andar e virar\nMouse: olhar e atirar\nCTRL ou clique: atirar\nESPAÇO: abrir portas\nTAB: mapa\nESC: pausa\n\nVocê acorda num porão que não existe em nenhuma planta. Três andares separam você da saída. Boa sorte.')];
        } else if (d.kind === 'data') {
            icon = 'magazine';
            kids = [node('REVISTA.EXE', 'exe', { special: 'magazine', icon: 'magazine', size: 5120 }), node('Papéis de parede', 'dir', { children: [node('galaxia.jpg', 'img', { wall: 'espaco', size: 512, img: null }), node('noite.jpg', 'img', { wall: 'noite', size: 498, img: null })] }), txt('editorial.txt', 'REVISTA DO CD Nº 47 — OUTUBRO DE 2004\n\nCaro leitor,\nneste mês, 650 MB de programas que levariam 41 horas para baixar na sua conexão discada.\nDe nada.')];
        } else icon = 'cdr';
        this.d = node(d.label, 'drive', { icon, letter: 'D:', label: d.label, blank: d.kind === 'blank', children: kids });
    }

    /** Conteúdo de "Meu computador" conforme as mídias presentes. */
    computer() {
        this.virtual.children = [
            this.docs, this.photos, this.music,
            this.c,
            this.a || node('Disquete de 3½ (A:)', 'drive', { icon: 'floppy', letter: 'A:', empty: true, children: [] }),
            this.d || node('Unidade de CD-RW (D:)', 'drive', { icon: 'cdrom', letter: 'D:', empty: true, children: [] })
        ];
        return this.virtual;
    }

    resolve(path) {
        let p = path.trim().replace(/\//g, '\\');
        if (/^meu computador$/i.test(p)) return this.computer();
        if (/^lixeira$/i.test(p)) return this.trash;
        const L = p.slice(0, 2).toUpperCase();
        let cur = { 'C:': this.c, 'A:': this.a, 'D:': this.d }[L];
        if (!cur) return null;
        for (const s of p.slice(2).split('\\').filter(Boolean)) {
            cur = cur.children?.find((k) => k.name.toLowerCase() === s.toLowerCase());
            if (!cur) return null;
        }
        return cur;
    }
}
