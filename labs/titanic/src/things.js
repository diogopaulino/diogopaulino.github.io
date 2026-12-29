/**
 * things — o que dá para usar em cada cômodo: sentar, tocar, acionar.
 *
 * Assentos e aparelhos vêm das instâncias do cômodo (a frente de todos é +z local); o resto tem ponto fixo, no mesmo lugar da nota histórica.
 * Quem usa um assento vê a cena da altura de quem está sentado e levanta ao andar. Só textos com fonte em fontes.md.
 */
const TAU = Math.PI * 2;

/** Protótipo: [ação, altura dos olhos acima do piso, recuo para a frente, balanço]. Balanço: [altura, avanço, inclinação, Hz]. */
const SEATS = {
    chair: ['Sentar', 1.2, .05], cadeira: ['Sentar', 1.2, .05], banco: ['Sentar no banco', 1.2, .05], wchair: ['Sentar', 1.12, .05], wicker_chair: ['Sentar', 1.12, .05], tub: ['Sentar', 1.12, .02], bergere: ['Sentar', 1.12, .05],
    faut: ['Sentar', 1.16, .05], chester: ['Sentar no sofá', 1.12, .05], sofa: ['Sentar no sofá', 1.12, .05], sofa_blue: ['Sentar no sofá', 1.14, .05], arm_blue: ['Sentar', 1.14, .05],
    couch: ['Deitar no divã', .82, -.3], bed: ['Deitar na cama', .95, -.5],
    camel: ['Montar no camelo elétrico', 1.95, 0, [.07, .1, .05, 1.1]], horse: ['Montar no cavalo elétrico', 1.9, 0, [.1, .06, .07, 1.8]],
    bike: ['Pedalar', 1.55, 0, [.012, .01, .006, 1.7]], rower: ['Remar', .95, -.2, [.02, .32, .03, .45]]
};
const MOVES = { camel: 'Camelo elétrico: o motor balança a sela. Mova-se para descer.', horse: 'Cavalo elétrico, a galope. Mova-se para descer.', bike: 'Os ponteiros na parede marcavam a corrida. Mova-se para descer.', rower: 'O remo seco do ginásio. Mova-se para sair.' };

const MENU_FIRST = `Ostras e canapés
Consommé Olga · creme de cevada
Salmão com molho musseline e pepino
Filé mignon Lili · frango à lionesa · abobrinha recheada
Cordeiro com hortelã · pato com molho de maçã · contrafilé com batatas château
Punch Romaine
Pombo assado com agrião
Aspargos frios ao vinagrete
Patê de foie gras com aipo
Pudim Waldorf · pêssegos em geleia de Chartreuse · bombas de chocolate e baunilha · sorvete francês`;
const MENU_THIRD = `Manhã: mingau de aveia
Almoço: sopa de arroz, pão fresco, biscoitos de bordo, rosbife com molho, milho, batatas cozidas, pudim de ameixa, frutas
Tarde: chá
Ceia: mingau ralo, biscoitos de bordo e queijo`;

/** Pontos fixos. `at` é o título da nota do cômodo que marca o lugar, ou uma posição [x, y, z]. */
const FIXED = {
    reception: [{ at: 'Piano Steinway', r: 2.2, verb: 'Tocar o piano', act: 'piano' }],
    lounge: [{ at: 'Estante de livros', r: 2, verb: 'Folhear um livro', act: 'page', say: 'Os livros eram emprestados pelos comissários do salão.' }],
    bridge: [
        { at: 'Telégrafo de máquinas', r: 1.8, verb: 'Mover o telégrafo', act: 'telegraph' },
        { at: '"Hard a-starboard"', r: 1.9, verb: 'Girar o timão', act: 'wheel' },
        { at: 'Portas estanques', r: 1.7, verb: 'Fechar as portas estanques', act: 'watertight' },
        { at: '"Está uma calmaria"', r: 1.5, verb: 'Puxar o apito', act: 'horn', say: 'O apito triplo do Titanic, nas chaminés 1 e 2.' }
    ],
    marconi: [{ at: 'MGY', r: 1.8, verb: 'Transmitir o CQD', act: 'cqd' }, { at: 'Recados de passageiros', r: 1.2, verb: 'Ler o aviso de gelo', act: 'paper', title: 'Aviso do Mesaba, 14 de abril', text: 'Entre as latitudes 42° N e 41° 25′ N, e as longitudes 49° O e 50° 30′ O, vimos muito gelo compacto, grande número de icebergs enormes e também campos de gelo. Tempo bom, claro.' }],
    dining: [{ at: 'Último jantar', r: 2.2, verb: 'Ler o cardápio', act: 'paper', title: 'Jantar da primeira classe, 14 de abril de 1912', text: MENU_FIRST }],
    third: [{ at: 'Uma mala só', r: 1.1, verb: 'Ler o cardápio do dia', act: 'paper', title: 'Terceira classe, 14 de abril de 1912', text: MENU_THIRD }, { at: 'Terceira classe', r: 1.6, verb: 'Apagar a luz', act: 'light' }],
    suite: [{ at: 'Suíte B-52', r: 1.7, verb: 'Apagar a luz', act: 'light' }],
    smoking: [{ at: 'Mesa de jogo', r: 1.6, verb: 'Virar uma carta', act: 'card' }],
    writing: [{ at: 'Papel timbrado', r: 1.8, verb: 'Folhear o papel de carta', act: 'page', say: 'As cartas escritas aqui iam para o correio de bordo.' }],
    second: [{ at: [1.2, 0, 7.1], r: 2, verb: 'Folhear um livro', act: 'page', say: 'Na tarde de domingo, Lawrence Beesley leu aqui. Ele estava no bote 13.' }],
    general: [{ at: [-4.07, 0, 1.95], r: 1.9, verb: 'Tocar o piano', act: 'piano' }],
    scotland: [{ at: 'Porta na antepara', r: 1.9, verb: 'Mover a porta de aço', act: 'gate' }],
    engine: [
        { at: 'Plataforma de manobra', r: 1.7, verb: 'Responder ao telégrafo', act: 'telegraph' },
        { at: [1.62, 0, -6.3], r: 1.2, verb: 'Girar o volante do vapor', act: 'steam' },
        { at: [-1.62, 0, -6.3], r: 1.2, verb: 'Girar o volante do vapor', act: 'steam' }
    ],
    mail: [{ at: 'Correio Real', r: 1.9, verb: 'Separar as cartas', act: 'page', say: 'Cada escaninho era um destino. A triagem seguia durante a travessia.' }],
    pool: [{ at: 'Piscina de água salgada', r: 3, verb: 'Entrar na água', act: 'swim' }],
    boiler: [{ at: 'Fornalhas', r: 2.4, verb: 'Alimentar a fornalha', act: 'coal' }]
};

/** Melodia de "Bethany" (Lowell Mason, 1856, domínio público): [semitons a partir de dó 4, tempos]. */
const HYMN = [[4, 3], [2, 1], [0, 2], [0, 1], [-3, 1], [-3, 4], [-5, 3], [0, 1], [4, 2], [2, 4], [4, 3], [2, 1], [0, 2], [0, 1], [-3, 1], [-3, 4], [-5, 2], [0, 1], [-1, 1], [2, 2], [0, 4]];
const ORDERS = [['Meia força', 2], ['Devagar', 1], ['Parar', 1], ['Toda força a ré', 2], ['Toda força à frente', 2]];
const CARDS = ['Ás de copas', 'Rei de ouros', 'Dama de espadas', 'Valete de paus', 'Dez de copas', 'Sete de ouros', 'Três de espadas'];
const HEADINGS = ['Leme a bombordo: a proa abre devagar.', 'O navio demorava cerca de meio minuto para responder ao leme.', 'Leme a meio.'];

export function createThings({ inside, audio, toast, paper }) {
    let count = {};
    let list = [];
    let id = '';
    const step = (k, n) => { const v = count[k] ?? 0; count[k] = v + 1; return v % n; };

    /** Levanta os pontos de uso do cômodo que acabou de abrir. */
    function open(room) {
        count = {};
        list = [];
        id = room.id;
        for (const [proto, inst] of Object.entries(room.meta.inst ?? {})) {
            const seat = SEATS[proto];
            if (!seat) continue;
            const [verb, eye, ahead, swing] = seat;
            for (let i = 0; i < inst.m.length; i += 16) {
                const e = inst.m.slice(i, i + 16);
                const l = Math.hypot(e[8], e[10]) || 1;
                const fx = e[8] / l;
                const fz = e[10] / l;
                list.push({ verb, x: e[12], y: e[13], z: e[14], r: swing || proto === 'bed' ? 1.8 : 1.15, act: 'sit', yaw: Math.atan2(fx, fz), eye, ahead, swing, proto });
            }
        }
        for (const f of FIXED[id] ?? []) {
            const p = Array.isArray(f.at) ? f.at : room.meta.notes.find((n) => n.t === f.at)?.p;
            if (p) list.push({ ...f, x: p[0], y: null, z: p[2], fixed: true });
        }
    }

    /** O que está ao alcance e à frente de quem olha; pontos fixos ganham dos assentos. */
    function near(pos, feet, yaw) {
        let best = null;
        const s = Math.sin(yaw);
        const c = Math.cos(yaw);
        for (const t of list) {
            const dx = t.x - pos.x;
            const dz = t.z - pos.z;
            const d = Math.hypot(dx, dz);
            if (t.act === 'sit' && !inside.vacant(t.x, t.z)) continue;
            if (d > t.r || (t.y !== null && Math.abs(t.y - feet) > 1)) continue;
            const facing = d < .4 ? 1 : (dx * s + dz * c) / d;
            if (facing < .35) continue;
            const q = d / t.r + (1 - facing) - (t.fixed ? .6 : 0);
            if (!best || q < best.q) best = { q, t };
        }
        return best?.t ?? null;
    }

    const acts = {
        sit(t) {
            inside.sit({ x: t.x + Math.sin(t.yaw) * t.ahead, y: t.y + t.eye, z: t.z + Math.cos(t.yaw) * t.ahead, yaw: t.yaw, swing: t.swing });
            audio.fx.cloth();
            if (MOVES[t.proto]) toast(MOVES[t.proto]);
        },
        swim(t) {
            inside.sit({ x: t.x, y: inside.feet + .02, z: t.z, yaw: inside.yaw, swing: [.05, .04, .015, .22] });
            audio.fx.splash();
            toast('Água do mar, aquecida. Mova-se para sair da piscina.');
        },
        piano() {
            const from = (count.piano ?? 0) * 5 % HYMN.length;
            count.piano = (count.piano ?? 0) + 1;
            audio.fx.piano(HYMN.slice(from, from + 5));
            if (!from) toast('"Bethany", de 1856. Toque de novo para seguir a melodia.');
        },
        telegraph() { const [order, rings] = ORDERS[step('telegraph', ORDERS.length)]; audio.fx.gong(rings); toast(`Telégrafo: ${order.toLowerCase()}. A casa de máquinas repete a ordem.`); },
        wheel() { audio.fx.creak(); toast(HEADINGS[step('wheel', HEADINGS.length)]); },
        watertight() { audio.fx.gong(6); toast('Sinal nas caldeiras: as 12 portas estanques descem.'); },
        horn(t) { audio.fx.horn(); toast(t.say); },
        steam() { audio.fx.steam(); toast(step('steam', 2) ? 'Volante fechado: a máquina perde força.' : 'O vapor entra nos cilindros. As bielas começam a girar.'); },
        gate() { audio.fx.gate(); toast(step('gate', 2) ? 'A porta volta para o vão da parede.' : 'A porta de aço corre pesada no trilho.'); },
        cqd() {
            const [text, tell] = step('cqd', 2) ? ['SOS DE MGY', 'SOS: naquela noite Phillips alternou os dois sinais.'] : ['CQD DE MGY', 'CQD, o pedido de socorro. MGY era o Titanic.'];
            audio.fx.morse(text);
            toast(tell, 6000);
        },
        paper(t) { audio.fx.page(); paper(t.title, t.text); },
        page(t) { audio.fx.page(); toast(t.say); },
        card() { audio.fx.page(); toast(CARDS[Math.floor(Math.random() * CARDS.length)]); },
        light(t) { const on = inside.dim(); audio.fx.click(); t.verb = on ? 'Apagar a luz' : 'Acender a luz'; },
        coal() { audio.fx.coal(); inside.flash(); toast(step('coal', 2) ? 'Tudo à mão, pá por pá, a noite inteira.' : 'Uma pá de carvão. O fogo pede mais.'); }
    };
    return { open, near, use(t) { acts[t.act](t); }, get list() { return list; } };
}
