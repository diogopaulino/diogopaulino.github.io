/**
 * Falas: balões sobre as pessoas e o que elas têm a dizer.
 *
 * A frase sai do momento: o que acabou de acontecer (quase atropelada, batida, polícia), a hora, a
 * praia em que se está, o carro do visitante e o temperamento de quem fala. Quem é abordado também
 * ensina o caminho: rumo e distância de verdade até um ponto do catálogo. Curiosidades vêm de `fact`.
 * Balões: até 3, projetados à mão, um por pessoa; somem em 1,6 s + 55 ms por letra.
 */
import { SPOTS } from './catalogo.js';
import { BEACHES } from './config.js';
import { beachAt } from './utils.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];

const LINES = {
    dodge: {
        calmo: ['Epa! Cuidado aí.', 'Olha a rua, meu amigo.', 'Calma, o mar não foge.'],
        medroso: ['Socorro!', 'Ai, meu Deus!', 'Vou embora daqui!'],
        briguento: ['Tá cego, é?!', 'Desce do carro, vem!', 'Tirou a carta onde, na balsa?', 'Vou anotar essa placa!'],
        curioso: ['Gente, vocês viram isso?', 'Tô filmando, hein!', 'Isso vai pro grupo do prédio.']
    },
    flee: { calmo: ['Para com isso!', 'Vou chamar a Guarda!'], medroso: ['Socorro!', 'Não me bate!'], briguento: ['Vou te pegar!'], curioso: ['Vocês viram? Vocês viram?!'] },
    fight: ['Agora é comigo!', 'Vem, então!', 'Mexeu com a pessoa errada!'],
    rob: ['Calma! Leva a carteira!', 'Não atira, pelo amor de Deus!', 'Tá aqui, tá aqui!'],
    down: ['Ai!', 'Meu, me acertou!', 'Minha perna…'],
    rise: { calmo: ['Tô bem, tô bem.'], medroso: ['Quero ir pra casa!'], briguento: ['Agora você vai ver!'], curioso: ['Alguém gravou?'] },
    greet: {
        manha: ['Bom dia! Já caminhou hoje?', 'Bom dia. Maré tá baixa, boa pra correr.', 'Sete da manhã e a praia já é dos aposentados.'],
        tarde: ['Boa tarde! Que calor, hein?', 'Uma água de coco agora caía bem.', 'Hoje deu praia.'],
        noite: ['Boa noite. A orla de noite é outra cidade.', 'Boa noite! O calçadão nunca dorme.', 'De noite dá pra ouvir o navio apitando.']
    },
    car: ['Carro bonito. É seu mesmo?', 'Vaga em Santos, só com reza.', 'Estacionou onde? Aqui guincham.'],
    police: ['Eu não vi nada, hein.', 'É você que a Guarda tá procurando?', 'Some daqui, vai sobrar pra mim.'],
    bike: ['De bike é outra vida.', 'Na ciclovia, tá? Senão o pessoal briga.'],
    driver: {
        calmo: ['Calma, foi só lata.', 'Vamos trocar telefone?'],
        apressado: ['Eu tô atrasado, pô!', 'Resolve com o seguro, tchau!'],
        medroso: ['Não me machuca, pode ficar!', 'Leva, leva!'],
        briguento: ['Olha o que você fez no meu carro!', 'Volta aqui!', 'Esse carro ainda tem 38 parcelas!']
    },
    jacked: { calmo: ['Ei! Esse carro é meu!'], apressado: ['Eu tenho reunião!'], medroso: ['Leva, leva! Só não me bate!'], briguento: ['Desce daí agora!'] }
};
const PLACES = {
    'José Menino': ['Do emissário dá pra ver a cidade inteira.', 'Surfista aqui acorda antes do sol.'],
    'Pompéia': ['A Pompéia é mais sossegada que o Gonzaga.'],
    Gonzaga: ['Se perdeu alguém, procura na Praça das Bandeiras.', 'No Gonzaga tudo acaba em café.'],
    Boqueirão: ['Sábado tem feirinha no Boqueirão.', 'Já reparou nos prédios tortos? Eu moro num.'],
    Embaré: ['A basílica do Embaré era uma capelinha, sabia?'],
    Aparecida: ['Os sapos da fonte tocam instrumento. Vai lá ver.'],
    'Ponta da Praia': ['Na Ponta da Praia o navio passa na sua cara.', 'O peixe do deck hoje tá fraco.']
};

const compass = (dx, dz) => {
    const d = Math.round(Math.hypot(dx, dz) / 50) * 50;
    const far = d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.max(50, d)} m`;
    return Math.abs(dx) > Math.abs(dz) ? `${far} sentido ${dx > 0 ? 'Ponta da Praia' : 'José Menino'}` : `${far} ${dz > 0 ? 'pro lado do mar' : 'pra dentro do bairro'}`;
};

export class Speech {
    constructor(host, game) {
        this.game = game;
        this.pool = Array.from({ length: 3 }, () => {
            const el = document.createElement('p');
            el.className = 'bubble';
            el.hidden = true;
            host.append(el);
            return { el, who: null, until: 0, at: '' };
        });
        this.asked = new Map(); // ator → nº de perguntas
        this.told = new Set();
        this.quiet = 0;
    }

    /** `who`: { x, y, z } vivo. Uma fala nova da mesma pessoa troca a anterior. */
    say(who, text) {
        const { time } = this.game;
        const slot = this.pool.find((b) => b.who === who) || this.pool.find((b) => b.until < time) || this.pool.reduce((a, b) => (a.until < b.until ? a : b));
        slot.who = who;
        slot.until = time + 1.6 + text.length * 0.055;
        slot.el.textContent = text;
        slot.el.hidden = false;
        slot.at = '';
    }

    react(a, state) {
        if (a.role === 'cast' || a.role === 'crew' || a.far > 900) return;
        const { time } = this.game;
        if (a.role === 'cop') {
            if (state === 'chase') this.say(a, pick(['Parado aí! Guarda Municipal!', 'Mão na cabeça!', 'Encosta!']));
            return;
        }
        if (state !== 'down' && time < this.quiet) return;
        this.quiet = time + 0.7;
        if (state === 'flee' && a.t < 0.1 && a.prey) this.say(a, pick(LINES.flee[a.temper]));
        else if (state === 'fight') this.say(a, pick(LINES.fight));
        else if (state === 'rob') this.say(a, pick(LINES.rob));
        else if (state === 'dodge') this.say(a, pick(LINES.dodge[a.temper]));
        else if (state === 'down' && !a.dead) this.say(a, pick(LINES.down));
        else if (state === 'rise') this.say(a, pick(LINES.rise[a.temper]));
    }

    driver(who, temper, jacked = false) {
        this.say(who, pick((jacked ? LINES.jacked : LINES.driver)[temper] || LINES.driver.calmo));
    }

    /** Conversa puxada pelo visitante: cumprimento, depois caminho, depois curiosidade. */
    talk(a) {
        const { game } = this;
        const { player } = game;
        const n = this.asked.get(a) || 0;
        this.asked.set(a, n + 1);
        if (game.police.level) return this.say(a, pick(LINES.police));
        const hour = game.app.world.hour;
        const near = SPOTS.map((s) => ({ s, d: Math.hypot(s.x - player.x, s.z - player.z) })).filter((o) => o.d > 40).sort((p, q) => p.d - q.d);
        if (n % 3 === 0) {
            const place = PLACES[beachAt(player.x, BEACHES)?.name] || [];
            const base = LINES.greet[hour < 12 ? 'manha' : hour < 18 ? 'tarde' : 'noite'];
            this.say(a, pick(player.riding ? LINES.bike : game.recentCar ? LINES.car : Math.random() < 0.5 && place.length ? place : base));
        } else if (n % 3 === 1) {
            const { s } = near.find((o) => !game.app.visited.has(o.s.id)) || near[0];
            this.say(a, `Já foi em ${s.short || s.name}? Fica a ${compass(s.x - player.x, s.z - player.z)}.`);
        } else if (n % 2) this.say(a, game.lore.any());
        else {
            const { s } = near.find((o) => o.s.fact && !this.told.has(o.s.id)) || near[0];
            this.told.add(s.id);
            this.say(a, `${s.short || s.name}: ${s.fact || s.blurb}`);
        }
    }

    update() {
        const { game } = this;
        for (const b of this.pool) {
            if (!b.who) continue;
            const { who } = b;
            const p = b.until > game.time && who.on !== false ? game.project(who.x, who.y + (who.state === 'down' ? 0.7 : who.tall ?? 1.95), who.z) : null;
            const show = p && p.d < 34 && p.x > 30 && p.x < innerWidth - 30 && p.y > 50;
            if (b.until <= game.time) b.who = null;
            if (!show) b.px = undefined;
            if (b.el.hidden === !!show) b.el.hidden = !show;
            if (!show) continue;
            // balões que cairiam um sobre o outro sobem
            for (const o of this.pool) if (o !== b && o.who && o.px !== undefined && Math.abs(o.px - p.x) < 170 && Math.abs(o.py - p.y) < 44 && o.until > b.until) p.y = o.py - 46;
            b.px = p.x;
            b.py = p.y;
            const at = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px) translate(-50%,-100%)`;
            if (at !== b.at) b.el.style.transform = b.at = at;
        }
    }
}
