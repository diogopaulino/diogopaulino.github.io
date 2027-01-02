/** Ficha das missões: explica antes, conta o resultado depois e leva ao próximo capítulo. */
import { ACTS, BRIEF, CHAPTERS, DEBT, RANKS, actOf, nextChapter, numberOf, rankOf } from './campanha.js';
import { SYMBOL } from './radar.js';

const coarse = () => matchMedia('(pointer: coarse)').matches;
const real = (n) => 'R$ ' + n.toLocaleString('pt-BR');
const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
};

/** Quanto falta para o quiosque, ou a renda dele depois do acerto. */
export function goalLine(app) {
    const { cash } = app.driver;
    if (app.settings.completed?.acerto) return { text: 'O quiosque é seu e rende R$ 40 a cada 3 min', k: 1 };
    return { text: cash < DEBT ? `${real(cash)} de ${real(DEBT)} para quitar o quiosque` : `${real(cash)}: já dá para quitar o quiosque`, k: Math.min(1, cash / DEBT) };
}

export class Cartao {
    constructor(missions) {
        this.m = missions;
        this.app = missions.app;
        this.el = el('dialog', 'mission-card');
        this.el.setAttribute('aria-labelledby', 'missionCardTitle');
        document.querySelector('.game-shell')?.append(this.el);
        this.el.addEventListener('keydown', (e) => e.stopPropagation());
        this.el.addEventListener('cancel', (e) => { e.preventDefault(); this.close(); });
    }

    get open() { return !!this.el.open; }

    close() {
        if (!this.el.open) return;
        this.el.close();
        this.app.input.clear();
        this.app.canvas?.focus({ preventScroll: true });
    }

    /** `options`: [texto, ação]; o primeiro é o botão principal. */
    show({ tone, eyebrow, title, symbol, body, options }) {
        this.app.input.clear();
        this.el.dataset.tone = tone;
        const head = el('header');
        head.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SYMBOL[symbol] || SYMBOL.expresso}"/></svg>`;
        const names = el('div');
        const h = el('h2', '', title);
        h.id = 'missionCardTitle';
        names.append(el('small', '', eyebrow), h);
        head.append(names);
        const main = el('div', 'mission-body');
        main.append(...body.filter(Boolean));
        const foot = el('footer');
        options.forEach(([label, run], i) => {
            const b = el('button', i ? 'ghost-button' : 'primary-button', label);
            b.type = 'button';
            b.onclick = () => { this.close(); run?.(); };
            foot.append(b);
        });
        this.el.replaceChildren(head, main, foot);
        if (!this.el.open) this.el.showModal();
        main.scrollTop = 0;
        foot.querySelector('button').focus({ preventScroll: true });
    }

    goal() {
        const { text, k } = goalLine(this.app);
        const box = el('p', 'mission-goal', text), bar = el('i');
        bar.style.setProperty('--k', k);
        box.append(bar);
        return box;
    }

    label(id) {
        return CHAPTERS.includes(id) ? `Capítulo ${numberOf(id)} de ${CHAPTERS.length} · ${ACTS[actOf(id)].name}` : 'Bico · repita quando quiser';
    }

    /** Abertura: quem você é, o que tem no bolso e como se joga. */
    intro() {
        const kit = el('ul', 'mission-kit');
        for (const [icon, name, note] of [
            ['M3 7H21V18H3ZM12 15A2.5 2.5 0 1 0 12 10A2.5 2.5 0 0 0 12 15M6 10V10.1M18 15V15.1', 'R$ ' + this.app.driver.cash, 'no bolso'],
            ['M2 7H21V12H13L12 15H9L8 20H3L5 12H2ZM17 7V5', 'Pistola', 'do seu avô'],
            ['M4 21V10M20 21V10M2 10L4 4H20L22 10H2M4 15H20M9 21V15', 'R$ 2.500', 'para o quiosque']
        ]) {
            const li = el('li');
            li.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}"/></svg>`;
            li.append(el('b', '', name), el('span', '', note));
            kit.append(li);
        }
        const keys = coarse() ?
            ['Círculo à esquerda anda', 'Arraste a tela para olhar', 'Perto de gente, carro ou balcão aparece um botão', 'Toque no radar para ver mapa e missões'] :
            ['W A S D andam, Shift corre', 'Arraste para olhar', 'E fala, entra no carro e compra', 'J ataca, Q saca a pistola', 'N abre mapa e missões'];
        const list = el('ul', 'mission-keys');
        list.append(...keys.map((t) => el('li', '', t)));
        this.show({
            tone: 'brief', eyebrow: 'Santos, sua primeira tarde', title: 'O quiosque do Vô', symbol: 'acerto',
            body: [el('p', 'mission-why', 'Seu avô deixou um quiosque na praia e uma dívida com Brandão. O que você tem não paga: dá para ganhar dinheiro nos capítulos e nos bicos.'), kit, list],
            options: [['Começar o capítulo 1', () => this.m.start('chegada')], ['Andar por aí primeiro']]
        });
    }

    brief(id, start) {
        const mission = this.m.list.find((m) => m.id === id), info = BRIEF[id];
        const list = el('ol');
        list.append(...info.todo.map((t) => el('li', '', t)));
        const best = id === 'pesca' && this.app.settings.fishingBest;
        const prize = el('p', 'mission-prize');
        prize.append(el('span', '', best ? 'Recorde de ' + real(best) : 'Prêmio'), el('b', '', info.prize));
        this.show({
            tone: 'brief', eyebrow: this.label(id) + (mission.done ? ' · já cumprida' : ''), title: mission.name, symbol: id,
            body: [el('p', 'mission-why', info.why), list, el('p', 'mission-tip', info.tip[coarse() ? 'touch' : 'keys']), prize],
            options: [['Começar', start], ['Agora não']]
        });
    }

    done(mission, reward, before) {
        const { completed } = this.app.settings;
        const rank = rankOf(completed), next = nextChapter(completed);
        const chapters = CHAPTERS.filter((id) => completed[id]).length;
        const sum = el('p', 'mission-sum');
        sum.append(el('b', reward < 0 ? 'debit' : '', reward ? (reward > 0 ? '+ ' : '− ') + real(Math.abs(reward)) : 'O quiosque é seu'), el('span', '', `História ${chapters}/${CHAPTERS.length}`));
        let up = null;
        if (rank > before) {
            up = el('p', 'mission-up');
            up.append(el('small', '', 'Sua fama subiu'), el('b', '', RANKS[rank].name), el('span', '', RANKS[rank].perk));
        }
        const name = next && this.m.list.find((m) => m.id === next).name;
        const result = mission.id === 'pesca' && el('p', 'mission-why', 'Três tainhas devolvidas ao mar. ' +
            (reward === 120 ? 'Nenhuma isca perdida!' : 'Seu melhor prêmio foi de ' + real(this.app.settings.fishingBest) + '.'));
        const act = rank > before && rank < ACTS.length ? el('p', 'mission-why', `Ato ${rank + 1} aberto: ${ACTS[rank].name}.`) : null;
        this.show({
            tone: 'done', eyebrow: 'Missão cumprida', title: mission.name, symbol: mission.id,
            body: [sum, result, up, act, this.goal(), next ? null : el('p', 'mission-why', 'Você fechou a história. Os bicos e a orla inteira continuam abertos, e qualquer capítulo pode ser repetido.')],
            options: next ? [['Próximo: ' + name, () => this.m.brief(next)], ['Explorar a orla']] : [['Explorar a orla']]
        });
    }

    fail(mission, reason, again) {
        this.show({
            tone: 'fail', eyebrow: 'Não foi dessa vez', title: mission.name, symbol: mission.id,
            body: [el('p', 'mission-why', reason), el('p', 'mission-tip', BRIEF[mission.id].tip[coarse() ? 'touch' : 'keys'])],
            options: [['Tentar de novo', again], ['Voltar para a orla']]
        });
    }
}
