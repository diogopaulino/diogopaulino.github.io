/**
 * missao — regras do Prêmio Deutsch, na ordem do livro. Sem DOM.
 *
 * Partir de Saint-Cloud, contornar a Torre Eiffel e voltar ao ponto de partida em até 30 minutos.
 * Contorno: dentro de 700 m da Torre, passar pelos quatro lados (oeste, norte, leste, sul), em qualquer sentido.
 * Panes: uma ~500 m depois da Torre, outra sobre o Bois. O motor só volta acertando a mistura duas vezes.
 * Mistura: o ponteiro vai e volta; a faixa verde encolhe a cada acerto. Errar atrasa 2 s de voo.
 * Chegada: passar a menos de 120 m do centro do parque do Aéro-Club. O relógio para nesse instante.
 */
import { AERO, TORRE, PREMIO } from './config.js';

export function criaMissao() {
    return { fase: 'solo', t: 0, tTorre: null, lados: 0, panes: 0, pane: null, eventos: new Set(), fim: null, minTorre: 1e9, dist: PREMIO.distancia, alvo: { ...TORRE } };
}

/** Atualiza a missão com o voo v e devolve os eventos novos deste passo. */
export function passoMissao(m, v, dt, { folga, bois }) {
    const novos = [];
    const ev = (n) => { if (!m.eventos.has(n)) { m.eventos.add(n); novos.push(n); } };
    if (m.fim) return novos;
    const dT = Math.hypot(v.x - TORRE.x, v.z - TORRE.z), dA = Math.hypot(v.x - AERO.x, v.z - AERO.z);
    if (m.fase === 'solo') { if (!v.noChao && v.y > AERO.chao + 9) { m.fase = 'ida'; ev('largada'); } else return novos; }
    m.t += dt;
    if (m.fase === 'ida') {
        if (dA > 700) ev('sena');
        if (v.x > -3300) ev('bois-ida');
        if (dT < 2300) ev('torre-vista');
        if (dT < 700) {
            ev('contorno');
            const l = Math.abs(v.x) > Math.abs(v.z) ? (v.x > 0 ? 4 : 1) : v.z < 0 ? 2 : 8;
            m.lados |= l;
            if (m.lados === 15 && v.x < 20) { m.fase = 'volta'; m.tTorre = m.t; m.alvo = { ...AERO }; ev('contornou'); }
        }
    } else {
        m.dist = dA;
        if (m.panes === 0 && dT > 480) { m.panes = 1; m.pane = criaPane(1); ev('pane1'); }
        if (m.panes === 1 && !m.pane && v.x < -2450 && bois(v.x, v.z) > 0.3) { m.panes = 2; m.pane = criaPane(2); ev('pane2'); }
        if (m.panes === 1 && !m.pane && v.x < -3300) { m.panes = 2; m.pane = criaPane(2); ev('pane2'); }
        if (v.x < -4000) ev('longchamp');
        if (dA < 900) ev('reta');
        if (dA < 120) { m.fim = m.t <= PREMIO.limite ? 'premio' : 'tarde'; ev('chegada'); }
    }
    m.minTorre = Math.min(m.minTorre, folga);
    if (m.pane) {
        v.motor = 0.16;
        m.pane.t += dt;
        if (m.pane.acertos >= 2) { m.pane = null; v.motor = 1; novos.push('motor-voltou'); }
    } else v.motor = 1;
    if (folga < 3.4) { m.fim = 'torre'; novos.push('rasgou'); }
    if (m.t > PREMIO.limite) ev('estourou');
    return novos;
}

export function criaPane(n) { return { n, t: 0, acertos: 0, fase: 0, castigo: 0, larg: n === 1 ? 0.24 : 0.19, centro: 0.62 }; }

/** Ponteiro da mistura entre 0 e 1, em função do tempo real de quem joga (não do tempo acelerado). */
export function ponteiro(p, dt) { p.castigo = Math.max(0, p.castigo - dt); if (!p.castigo) p.fase += dt * (0.62 + 0.16 * p.acertos + 0.08 * p.n); return 0.5 - 0.5 * Math.cos(p.fase * Math.PI); }

export function tentaIgnicao(p) {
    if (p.castigo) return null;
    const x = 0.5 - 0.5 * Math.cos(p.fase * Math.PI);
    if (Math.abs(x - p.centro) < p.larg / 2) { p.acertos++; p.larg *= 0.8; p.centro = p.acertos === 1 ? 0.36 : p.centro; return true; }
    p.castigo = 0.8;
    return false;
}

export const relogio = (s) => { const t = Math.max(0, Math.round(s)); return `${Math.floor(t / 60)}min${String(t % 60).padStart(2, '0')}s`; };
/** Diferença de tempo por extenso curto: 31 s, 2min05s. */
export const folgaTempo = (s) => (s < 60 ? `${Math.round(s)} s` : relogio(s));
