// node --test tests/game-boy.mjs
// Roda os sete cartuchos sem navegador: regras, botões e a prova de que cada jogo tem fim.
import assert from 'node:assert/strict';
import test from 'node:test';

const salvo = new Map();
globalThis.localStorage = { getItem: k => salvo.get(k) ?? null, setItem: (k, v) => salvo.set(k, String(v)) };

const src = '../labs/game-boy/src/';
const { Sistema } = await import(`${src}sistema.js?v=1`);
const ids = ['tetris', 'snake', 'zeca', 'turbo', 'comecome', 'tijolada', 'invasores'];
const jogos = Object.fromEntries(await Promise.all(ids.map(async id => [id, (await import(`${src}jogos/${id}.js?v=1`)).default])));
const { MAPA } = await import(`${src}jogos/comecome.js?v=1`);
const BOTOES = ['left', 'right', 'up', 'down', 'a', 'b', 'select'];

const sorteio = s => () => (s = s * 16807 % 2147483647) / 2147483647;
/** O mesmo que Sistema.gb oferece, com sorte repetível e os sons contados. */
function aparelho(semente = 7) {
    const presos = new Set(), novos = new Set(), desde = {}, sons = {}, r = sorteio(semente);
    const gb = {
        tem: b => presos.has(b), bateu: b => novos.has(b),
        repete: (b, espera = 14, ritmo = 5) => novos.has(b) || (presos.has(b) && desde[b] >= espera && (desde[b] - espera) % ritmo === 0),
        som: n => { sons[n] = (sons[n] || 0) + 1; }, vibra() {}, anuncia() {}, sorte: (n = 1) => r() * n, dado: n => Math.floor(r() * n)
    };
    let jogo;
    const eu = {
        gb, sons, r,
        poe: j => (jogo = j),
        aperta(b) { if (presos.has(b)) return; presos.add(b); novos.add(b); desde[b] = 0; jogo.aperta?.(b); },
        solta(b) { if (presos.delete(b)) jogo.solta?.(b); },
        toca(b) { eu.aperta(b); eu.solta(b); },
        segura(...quer) { for (const b of BOTOES) quer.includes(b) ? eu.aperta(b) : eu.solta(b); },
        passo() { for (const b of presos) desde[b]++; jogo.passo(); novos.clear(); }
    };
    return eu;
}
function abre(id, modo, semente, ...resto) {
    const ap = aparelho(semente), jogo = jogos[id].cria(ap.gb, modo, ...resto);
    ap.poe(jogo);
    return [jogo, ap];
}

test('o aparelho liga, mostra a capa, joga, pausa e guarda o recorde de cada cartucho', () => {
    for (const id of ids) {
        const avisos = [], s = new Sistema({ anuncia: t => avisos.push(t) }), jogo = jogos[id];
        assert.equal(s.estado, 'desligado');
        s.liga(jogo);
        for (let i = 0; s.estado === 'logo'; i++) { s.passo(); assert.ok(i < 600, `${id}: o logo não termina`); }
        assert.equal(s.estado, 'capa');
        s.desenha();
        assert.ok(new Set(s.visor.px).size >= 3, `${id}: capa vazia`);
        const antes = s.modo;
        s.aperta('right'); s.solta('right');
        assert.notEqual(s.modo, antes, `${id}: a capa não troca a dificuldade`);
        s.aperta('start'); s.solta('start');
        assert.equal(s.estado, 'jogo');
        for (let i = 0; i < 30; i++) s.passo();
        s.aperta('start'); s.solta('start');
        assert.equal(s.estado, 'pausa');
        s.aperta('start'); s.solta('start');
        assert.equal(s.estado, 'jogo');
        s.partida.pontos = 4321;
        s.partida.fim = { nota: 'TESTE' };
        s.acaba();
        assert.equal(s.estado, 'fim');
        assert.equal(salvo.get(jogo.recorde), '4321');
        for (let i = 0; i < 90; i++) s.passo();
        s.desenha();
        s.aperta('b'); s.solta('b');
        assert.equal(s.estado, 'capa');
        s.desliga();
        assert.equal(s.estado, 'desligado');
        assert.ok(avisos.length > 3);
    }
});

test('botões ao acaso nunca travam um jogo nem sujam o visor', () => {
    for (const id of ids) for (const { id: modo } of jogos[id].modos) {
        const s = new Sistema(), r = sorteio(11);
        s.liga(jogos[id]);
        s.modo = jogos[id].modos.findIndex(m => m.id === modo);
        s.comeca();
        for (let i = 0; i < 6000; i++) {
            const b = BOTOES[Math.floor(r() * BOTOES.length)];
            if (r() < .16) s.aperta(b); else if (r() < .3) s.solta(b);
            s.passo();
            if (i % 40 === 0) {
                s.desenha();
                assert.ok(s.visor.px.every(p => p <= 3), `${id}: tom fora da paleta`);
                assert.ok(Number.isFinite(s.partida.pontos) && s.partida.pontos >= 0, `${id}: pontuação inválida`);
            }
            if (s.estado === 'fim') s.comeca();
        }
    }
});

test('Tetris: saco de sete, linha completa, peça guardada e fim no topo', () => {
    const [j, ap] = abre('tetris', 'normal', 3);
    const vistas = [];
    let antes = null;
    while (vistas.length < 7) {
        if (j.peca.tipo && j.peca !== antes) vistas.push(j.peca.tipo);
        ap.toca('up');
        for (let i = 0; i < 40; i++) ap.passo();
    }
    assert.equal(new Set(vistas).size, 7, `saco repetiu peça: ${vistas}`);

    const [k, kp] = abre('tetris', 'normal', 5);
    const fundo = k.arena.length - 1;
    for (let l = fundo - 3; l <= fundo; l++) k.arena[l].fill('T');
    const buraco = 4;
    for (let l = fundo - 3; l <= fundo; l++) k.arena[l][buraco] = 0;
    for (let i = 0; i < 9 && k.peca.tipo !== 'I'; i++) { kp.toca('select'); kp.passo(); if (k.peca.tipo !== 'I') { k.arena.forEach((l, y) => { if (y < fundo - 3) l.fill(0); }); kp.toca('up'); for (let n = 0; n < 40; n++) kp.passo(); k.arena.forEach((l, y) => { if (y < fundo - 3) l.fill(0); }); } }
    assert.equal(k.peca.tipo, 'I');
    const pontos = k.pontos;
    kp.toca('a');
    for (let i = 0; i < 10; i++) { kp.toca('left'); kp.passo(); }
    for (let i = 0; i < buraco; i++) { kp.toca('right'); kp.passo(); }
    kp.toca('up');
    for (let i = 0; i < 60; i++) kp.passo();
    assert.equal(k.linhas, 4);
    assert.ok(k.pontos - pontos >= 800);

    for (let i = 0; i < 4000 && !k.fim; i++) { kp.toca('up'); kp.passo(); }
    assert.ok(k.fim, 'a pilha chegou ao topo e o jogo seguiu');
});

test('Snake: duas curvas rápidas contam, meia-volta não, parede só encerra no normal', () => {
    const [j, ap] = abre('snake', 'normal', 7);
    ap.toca('up'); ap.toca('left');
    assert.equal(j.mapa().curvas.length, 2);
    ap.toca('right');
    assert.equal(j.mapa().curvas.length, 2);
    for (const [modo, encerra] of [['normal', true], ['easy', false]]) {
        const [k, kp] = abre('snake', modo, 7);
        kp.toca('up');
        for (let i = 0; i < 900 && !k.fim; i++) kp.passo();
        assert.equal(!!k.fim, encerra);
    }
    const [m, mp] = abre('snake', 'easy', 7);
    for (let i = 0; i < 40000 && m.pontos < 300 && !m.fim; i++) {
        const { cobra: [[x, y]], maca, curvas } = m.mapa();
        if (!curvas.length) mp.toca(maca[0] !== x ? (maca[0] > x ? 'right' : 'left') : maca[1] > y ? 'down' : 'up');
        mp.passo();
    }
    assert.ok(m.pontos >= 100, `comeu só ${m.pontos / 10} maçãs`);
});

// Busca o caminho por tentativas: guarda o trecho que avançou, corta o fim e tenta de novo.
function atravessa(modo, fase) {
    const acoes = [[14, 'right'], [6, 'right'], [10, 'right', 'b'], [22, 'right', 'a'], [8, 'right', 'a'], [30, 'right', 'b', 'a'], [14, 'right', 'b', 'a'], [10], [24], [8, 'left']];
    const r = sorteio(5 + fase);
    const roda = seq => {
        const [j, ap] = abre('zeca', modo, 9, fase), xs = [];
        ap.gb.sorte = (n = 1) => n / 2; ap.gb.dado = () => 1;
        for (let i = 0; i < 70; i++) ap.passo();
        for (const [quadros, ...b] of seq) {
            ap.solta('a');
            ap.segura(...b);
            for (let i = 0; i < quadros; i++) { ap.passo(); if (ap.sons.vitoria || ap.sons.perde) return { xs, venceu: !!ap.sons.vitoria, morreu: !!ap.sons.perde }; }
            xs.push(j.mundo.z.x);
        }
        return { xs };
    };
    let seq = [], x = 0, falhas = 0;
    for (let n = 0; n < 6000; n++) {
        const base = seq.slice(0, seq.length - Math.min(seq.length, Math.floor(r() * Math.min(26, 3 + falhas / 12)))), nova = [...base];
        for (let i = seq.length - base.length + 2 + Math.floor(r() * 4); i > 0; i--) nova.push(acoes[Math.floor(r() * acoes.length)]);
        const f = roda(nova);
        if (f.venceu) return nova.reduce((s, a) => s + a[0], 0) / 60;
        const fim = f.morreu ? Math.max(base.length, f.xs.length - 3) : nova.length, chegou = f.xs[fim - 1] ?? 0;
        if (chegou > x + 2) { x = chegou; seq = nova.slice(0, fim); falhas = 0; } else falhas++;
    }
    return null;
}
test('Pula Zeca: as três fases têm caminho até a bandeira nas duas dificuldades', () => {
    for (const modo of ['easy', 'normal']) for (const fase of [0, 1, 2]) {
        const s = atravessa(modo, fase);
        assert.ok(s, `fase ${fase + 1} no ${modo} não tem saída`);
        assert.ok(s < 200, `fase ${fase + 1} levou ${s} s e o relógio é de 200 s`);
    }
});

function piloto(ap, c) {
    let alvo = c.curva * .3;
    for (const r of c.rivais) if (r.z - c.pos > -1 && r.z - c.pos < 24 && Math.abs(r.x - alvo) < .6) alvo = r.x > 0 ? r.x - .8 : r.x + .8;
    const d = Math.max(-.95, Math.min(.95, alvo)) - c.x;
    ap.segura('a', ...(d > .06 ? ['right'] : d < -.06 ? ['left'] : []));
}
test('Turbo GP: dirigindo bem, o pódio sai nas quatro pistas', () => {
    for (const modo of ['easy', 'normal']) for (const pista of [0, 1, 2, 3]) {
        const lugares = [1, 2, 3].map(semente => {
            const [j, ap] = abre('turbo', modo, semente * 31, pista);
            for (let i = 0; i < 30000 && !j.ultimo; i++) { piloto(ap, j.corrida()); ap.passo(); }
            return j.ultimo;
        });
        assert.ok(Math.min(...lugares) <= 3, `pista ${pista + 1} no ${modo}: chegou em ${lugares}`);
    }
});

test('Tijolada: os oito muros caem', () => {
    const [j, ap] = abre('tijolada', 'easy', 4);
    let muros = 0;
    for (let i = 0; i < 900000 && !j.fim; i++) {
        const { bolas, raq, muro } = j.mesa(), b = bolas.filter(b => !b.presa && b.dy > 0).sort((a, c) => c.y - a.y)[0] || bolas[0];
        muros = muro;
        const d = b.x + ((i >> 8) % 7 - 3) * 2.4 - raq;
        ap.segura(...(d > 2 ? ['right'] : d < -2 ? ['left'] : []));
        if (i % 20 === 0) ap.toca('a');
        ap.passo();
        // Aqui interessa se o muro é possível, não a mira do robô.
        if (b.dy > 0 && b.y > 120) j.arrasta(d);
    }
    assert.ok(j.fim?.vitoria, `parou no muro ${muros + 1}`);
});

test('Invasores: a primeira onda pode ser vencida e a frota que desce encerra a partida', () => {
    const [j, ap] = abre('invasores', 'easy', 6);
    for (let i = 0; i < 40000 && !j.campo().onda && !j.fim; i++) {
        const { x, alvos, bombas } = j.campo(), perto = bombas.find(b => Math.abs(b.x - x - 6) < 9 && b.y > 85);
        const a = alvos.sort((p, q) => q.y - p.y || Math.abs(p.x - x) - Math.abs(q.x - x))[0];
        const d = perto ? (perto.x > x + 6 ? -1 : 1) * 9 : a ? a.x - x - 6 : 0;
        ap.segura(...(d > 2 ? ['right'] : d < -2 ? ['left'] : []));
        if (i % 12 === 0) ap.toca('a');
        ap.passo();
    }
    assert.ok(j.campo().onda >= 1, 'a frota não caiu');
    const [k, kp] = abre('invasores', 'normal', 6);
    for (let i = 0; i < 200000 && !k.fim; i++) kp.passo();
    assert.ok(k.fim);
});

test('Come-Come: todas as pastilhas podem ser alcançadas', () => {
    const [j, ap] = abre('comecome', 'easy', 8);
    const DIR = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }, { past } = j.labirinto(), COLS = past[0].length, CASA = 8;
    const livre = (x, y) => !'#-'.includes(MAPA[y]?.[x] ?? '#');
    let menor = Infinity;
    for (let i = 0; i < 60000 && j.labirinto().fase === 1; i++) {
        const l = j.labirinto();
        // O robô ignora os fantasmas: sem eles, sobra só a forma do labirinto.
        for (const f of l.fant) { f.x = -99; f.y = -99; f.sai = 1e9; }
        menor = Math.min(menor, l.restam);
        const cx = (Math.round(l.eu.x / CASA) + COLS) % COLS, cy = Math.round(l.eu.y / CASA);
        const fila = [[cx, cy, null]], visto = new Set([`${cx},${cy}`]);
        let vai = null;
        while (fila.length) {
            const [x, y, d] = fila.shift();
            if (l.past[y]?.[x] && d) { vai = d; break; }
            for (const [n, [dx, dy]] of Object.entries(DIR)) { const a = (x + dx + COLS) % COLS, b = y + dy, k = `${a},${b}`; if (!visto.has(k) && livre(a, b)) { visto.add(k); fila.push([a, b, d || n]); } }
        }
        if (vai) ap.segura(vai);
        ap.passo();
    }
    assert.equal(j.labirinto().fase, 2, `sobraram ${menor} pastilhas`);
});
