/**
 * A noite de sábado, sem tela: agenda, caixa, fitas e satisfação.
 *
 * RELÓGIO      das 18h às 22h. Cada atendimento avança o relógio pelo tempo que levou: cada segundo
 *   real vale 24 da loja, com piso de 14 e teto de 24 minutos por visita. Doze visitas enchem a noite.
 * PREÇOS       catálogo R$ 2, lançamento R$ 3, atraso R$ 2 por dia, rebobinar R$ 1.
 * DEVOLUÇÃO    a fita chega rebobinada ou não, em dia ou atrasada. Cobrar o que é devido entra no
 *   caixa; perdoar agrada; cobrar o que a pessoa não deve irrita (−2). Deixar passar sem avisar conta
 *   como perdão, mas o prejuízo aparece no fechamento.
 * REBOBINAR    a fita não rebobinada fica presa até passar pela máquina: REBOBINA segundos reais.
 * LANÇAMENTO   um só exemplar. Começa alugado, volta no começo da noite e tem reserva. Quem chega
 *   antes da reserva pode levar, até pagando o dobro, e aí a reserva vira problema de quem atende.
 * SATISFAÇÃO   cada visita fecha de 0 a 3: filme amado 3, serve 2, foi embora 0. Cada recusa tira
 *   0,5; acertos e erros de cobrança somam ou tiram. A média da noite vira estrelas de 0 a 5.
 */

import { FILMES, LANCAMENTO } from './filmes.js?v=1';
import { ALTERNATIVA, CLIENTES, PEDIDOS, avalia } from './pedidos.js?v=1';

export const PRECO = { catalogo: 2, lancamento: 3, atraso: 2, rebobinar: 1 };
export const REBOBINA = 12;
export const ABRE = 18 * 60;
export const FECHA = 22 * 60;
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Quem não volta para acertar o fiado. */
const CALOTE = ['wagner', 'marcelo'];

const limita = (v, a, b) => Math.max(a, Math.min(b, v));

function embaralha(lista, random) {
    const a = [...lista];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

/** Monta as doze visitas. As nove pessoas aparecem, três voltam para devolver ou insistir. */
export function agenda(random = Math.random) {
    const gente = embaralha(Object.keys(CLIENTES), random);
    const adultos = gente.filter((q) => q !== 'beto');
    const [traz, tenta, reserva] = adultos;
    const outros = gente.filter((q) => ![traz, tenta, reserva].includes(q));
    const usados = new Set();
    const pedido = (quem) => {
        const livres = PEDIDOS[quem].map((p, i) => i).filter((i) => !usados.has(quem + i));
        const i = livres[Math.floor(random() * livres.length)];
        usados.add(quem + i);
        return { quem, i, ...PEDIDOS[quem][i] };
    };
    const volta = (quem, extra = {}) => {
        const fm = extra.fita || FILMES[Math.floor(random() * FILMES.length)].id;
        const dias = random() < .4 ? 1 + Math.floor(random() * 2) : 0;
        const sorte = random();
        return { fita: fm, rebobinada: sorte > .5, atraso: dias, vence: DIAS[(6 - dias + 7) % 7], ...extra, quem };
    };
    const v = [];
    v.push({ quem: outros[0], pedido: pedido(outros[0]) });
    v.push({ quem: outros[1], devolve: volta(outros[1]), pedido: pedido(outros[1]) });
    v.push({ quem: traz, devolve: volta(traz, { fita: LANCAMENTO.id, rebobinada: false }), pedido: null });
    v.push({ quem: outros[2], pedido: pedido(outros[2]), fiado: true });
    v.push({ quem: tenta, pedido: { quem: tenta, lancamento: true, serve: ALTERNATIVA }, dobro: true });
    v.push({ quem: outros[3], devolve: volta(outros[3]), pedido: pedido(outros[3]) });
    v.push({ quem: outros[4], pedido: pedido(outros[4]) });
    v.push({ quem: reserva, reserva: true, pedido: { quem: reserva, lancamento: true, serve: ALTERNATIVA } });
    v.push({ quem: outros[5] || outros[0], devolve: volta(outros[5] || outros[0]), pedido: pedido(outros[5] || outros[0]) });
    v.push({ quem: traz, pedido: pedido(traz) });
    v.push({ quem: tenta, pedido: pedido(tenta), fiado: random() < .5 });
    v.push({ quem: outros[1], pedido: pedido(outros[1]) });
    // Fita que volta não pode ser uma já na mão de outra pessoa.
    const vistas = new Set([LANCAMENTO.id]);
    for (const { devolve } of v) {
        if (!devolve || devolve.fita === LANCAMENTO.id) continue;
        while (vistas.has(devolve.fita)) devolve.fita = FILMES[Math.floor(random() * FILMES.length)].id;
        vistas.add(devolve.fita);
    }
    return { visitas: v, reserva };
}

export class Noite {
    constructor(random = Math.random) {
        this.random = random;
        Object.assign(this, agenda(random));
        this.n = -1;
        this.minutos = ABRE;
        this.caixa = 0;
        this.fiado = [];
        this.perdido = 0;
        this.notas = [];
        this.fitas = Object.fromEntries([...FILMES, LANCAMENTO].map((f) => [f.id, 'loja']));
        this.fitas[LANCAMENTO.id] = 'alugada';
        for (const { devolve } of this.visitas) if (devolve) this.fitas[devolve.fita] = 'alugada';
    }

    get visita() {
        return this.visitas[this.n];
    }

    /** Chama a próxima pessoa. `undefined` quando a fila acabou. */
    proxima() {
        this.n++;
        const v = this.visita;
        if (!v) return undefined;
        if (v.pedido && !v.pedido.lancamento && !this.temSaida(v.pedido)) {
            // O filme certo já saiu nesta noite: a pessoa vem com outro pedido.
            const troca = PEDIDOS[v.quem].map((p, i) => ({ quem: v.quem, i, ...p })).find((p) => this.temSaida(p));
            if (troca) v.pedido = troca;
        }
        this.humor = 0;
        this.paciencia = CLIENTES[v.quem].paciencia;
        return v;
    }

    temSaida(pedido) {
        return FILMES.some((f) => this.fitas[f.id] !== 'alugada' && avalia(pedido, f).nota);
    }

    // --- Devolução ---

    /** `cobra` = { rebobinar, dias }. Devolve o que a pessoa responde: paga, injusto, perdoa ou ok. */
    recebe(cobra) {
        const d = this.visita.devolve;
        const deve = { rebobinar: d.rebobinada ? 0 : PRECO.rebobinar, atraso: d.atraso * PRECO.atraso };
        const pede = { rebobinar: cobra.rebobinar ? PRECO.rebobinar : 0, atraso: cobra.dias * PRECO.atraso };
        this.fitas[d.fita] = d.rebobinada ? 'loja' : 'rebobinar';
        const injusto = pede.rebobinar > deve.rebobinar || pede.atraso > deve.atraso;
        const entra = Math.min(pede.rebobinar, deve.rebobinar) + Math.min(pede.atraso, deve.atraso);
        const solta = deve.rebobinar + deve.atraso - entra;
        this.caixa += entra;
        this.perdido += solta;
        if (injusto) {
            this.humor -= 2;
            return { fala: 'injusto', entra };
        }
        if (entra) return { fala: 'paga', entra };
        if (solta) {
            this.humor += .5;
            return { fala: 'perdoa', entra };
        }
        return { fala: 'ok', entra };
    }

    rebobina(id) {
        if (this.fitas[id] === 'rebobinar') this.fitas[id] = 'loja';
    }

    // --- Pedido ---

    /** Mostra um filme. Só dá para indicar o que está na loja e rebobinado. */
    indica(fm) {
        const v = this.visita;
        const r = avalia(v.pedido, fm);
        if (r.nota) return r;
        this.humor -= .5;
        this.paciencia--;
        return { ...r, foi: this.paciencia <= 0 };
    }

    aluga(fm, { fiado = false, dobro = false } = {}) {
        const valor = (fm === LANCAMENTO ? PRECO.lancamento : PRECO.catalogo) * (dobro ? 2 : 1);
        const nota = avalia(this.visita.pedido, fm).nota;
        this.fitas[fm.id] = 'alugada';
        this.humor += nota === 2 ? 3 : 2;
        if (fiado) {
            this.fiado.push({ quem: this.visita.quem, valor });
            this.humor += .5;
        } else this.caixa += valor;
        return valor;
    }

    /** A reserva não está mais lá: a culpa é de quem atende. */
    quebraReserva() {
        this.humor -= 1.5;
    }

    /** Fecha a visita e anda o relógio. `segundos` é quanto o atendimento levou. */
    encerra(segundos, levou) {
        const v = this.visita;
        const soDevolveu = !v.pedido;
        const base = soDevolveu ? 2 : 0;
        const nota = limita((levou || soDevolveu ? base + this.humor : Math.min(.5, 1 + this.humor)), 0, 3);
        this.notas.push(nota);
        this.minutos = Math.min(FECHA, this.minutos + limita(segundos * 24 / 60, 14, 24));
        return nota;
    }

    /** Caixa fechado: quem é fiel paga o fiado, e a média vira estrelas. */
    fechamento() {
        const fiado = this.fiado.reduce((s, f) => s + f.valor, 0);
        const sumiu = this.fiado.filter(({ quem }) => CALOTE.includes(quem));
        const media = this.notas.reduce((s, n) => s + n, 0) / Math.max(1, this.notas.length);
        const estrelas = Math.round(media / 3 * 10) / 2;
        return { caixa: this.caixa, fiado, sumiu, perdido: this.perdido, estrelas, atendidos: this.notas.length, felizes: this.notas.filter((n) => n >= 2.5).length };
    }
}

export const hora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
export const reais = (v) => `R$ ${v.toFixed(2).replace('.', ',')}`;
