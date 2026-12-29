import { CHAPTERS, LANGUAGES, course } from './lessons.js';
import { lantern, portrait, scene } from './scenes.js';
import { icon } from './art.js';
import { audio, haptic, speech } from './audio.js';
import { calm, pulse } from './fx.js';
import { addXp, normalizeAnswer, recordWordResult, shuffleArray } from './progress.js';
import { foreign, shown } from './lesson.js';

/*
 * História em treze capítulos: o prólogo e quatro por nível. Cada capítulo é uma lista de batidas tocadas em ordem:
 *   [texto]        narração em português
 *   find           a palavra aparece no idioma e o aluno toca no objeto da cena
 *   guess          deduz o sentido pelo contexto, antes de qualquer tradução
 *   talk           uma rodada de conversa; alterna entre escolher e montar a resposta
 *   page           uma página do caderno
 *   lights         acende as lanternas na ordem dos versos
 *   choice         decisão final
 * Errar nunca encerra: a opção apaga e a explicação aparece.
 *   XP  conversa 15 na primeira tentativa, 8 depois; objeto, dedução e lanterna 5; fim +15
 * Fora de um pedido, todo objeto da cena pode ser tocado: ele diz o próprio nome.
 */
const CAST = {
    nina: { name: 'Nina', pitch: 1.12, focus: [262, 214, 1.18, 18] },
    theo: { name: 'Theo', pitch: 0.75, focus: [207, 172, 1.16, 70] },
    iris: { name: 'Iris', pitch: 1.2, focus: [262, 206, 1.16, 30] },
    leo: { name: 'Leo', pitch: 0.92, focus: [200, 206, 1.14, 0] }
};
const VERSES = ['noite', 'música', 'amigo', 'feliz'];

const talks = [{ talk: true, turn: 0 }, { talk: true, turn: 1 }, { talk: true, turn: 2 }, { talk: true, end: true }];

const SCRIPT = [
    ({ city, hello }) => [
        { text: `Fim de tarde. Faltam dez minutos para ${city}.` },
        { find: 'vermelho', text: 'Alguém esqueceu um caderno no banco. Ele é:', cam: [262, 240, 1.2] },
        { page: '“Perdi este caderno e, com ele, todas as minhas canções. Se você o encontrou, não precisa falar a minha língua. Comece com uma palavra só.”', word: hello },
        { guess: 'Pelo jeito que o bilhete começa, essa palavra é…', options: ['Um cumprimento', 'O nome de uma pessoa', 'Uma despedida'], word: hello, why: 'Isso. É assim que uma conversa começa por aqui.' },
        { text: 'Sem nome. Sem telefone. Só desenhos, melodias e uma cidade inteira pela frente.' }
    ],
    ({ city }) => [
        { text: `${city}. A plataforma esvazia, menos por uma fotógrafa que não tira os olhos do caderno.` },
        { find: 'trem', who: 'nina', text: 'Ela ergue a câmera e pede que você olhe para:' },
        ...talks,
        { page: 'Nina folheia o caderno e para num desenho: uma janela redonda, uma xícara, pão quente. Ela conhece esse lugar.' },
        { text: 'Ela anota o caminho na sua mão e corre para o trem dela.' }
    ],
    () => [
        { text: 'A janela do desenho existe. O cheiro de pão também.' },
        { find: 'pão', who: 'theo', text: 'Theo está com as mãos ocupadas. Passe para ele:' },
        { find: 'leite', who: 'theo', text: 'Agora:' },
        ...talks,
        { find: 'conta', show: 'conta', text: 'Um papel dobrado aparece no balcão. É:', cam: [168, 260, 1.3] },
        { page: 'No verso da conta, uma letra conhecida: “Toco toda noite na praça. Se as canções não voltarem, hoje é a última vez.”' }
    ],
    () => [
        { text: 'O celular apaga na terceira esquina. Todas as ruas parecem a mesma.' },
        { find: 'cachorro', text: 'Alguém chega antes da dona. É:', cam: [170, 250, 1.2] },
        ...talks,
        { find: 'música', who: 'iris', text: 'Iris levanta o dedo e pede silêncio. De algum lugar vem:', cam: [150, 150, 1.15] },
        { text: 'Uma janela acesa, um violão e a mesma melodia do caderno.' }
    ],
    () => [
        { text: 'A praça está cheia. Leo afina o violão sem olhar para ninguém. Faltam as canções.' },
        ...talks.slice(0, 3),
        { lights: true, text: 'Leo esqueceu a ordem dos versos. O caderno lembra. Acenda as lanternas:' },
        talks[3],
        { page: 'Na última página, Leo escreve: “Você chegou com poucas palavras e saiu com uma história. O caderno agora é seu. Quando terminar, esqueça num trem.”' },
        {
            choice: 'O que você faz com o caderno?', options: [
                ['Esquecer no próximo trem', 'Outra cidade aparece na janela. No banco ao lado, alguma coisa vermelha.', true],
                ['Guardar por mais um tempo', 'Ainda há palavras para revisar. O caderno espera.', false]
            ]
        }
    ],
    // Intermediário: o caderno volta
    ({ city }) => [
        { text: `Um mês depois, ${city} parece menor. No banco da estação, o mesmo caderno vermelho.` },
        { page: 'Há uma página nova, com outra letra: “Você devolveu as canções. Falta devolver a história.”' },
        { text: 'Do outro lado da plataforma, Nina pendura fotografias numa parede.' },
        ...talks,
        { text: 'Numa das fotos, ao fundo, alguém de casaco azul segura o caderno.' }
    ],
    () => [
        { text: 'O café está cheio e cheira a queimado. Theo atende todo mundo ao mesmo tempo.' },
        ...talks,
        { page: 'No balcão, um guardanapo com a mesma letra da página nova: “O menino do violão ainda canta fora do tom?”' }
    ],
    () => [
        { text: 'Um casaco azul dobra a esquina. Você corre, mas a rua está vazia.' },
        ...talks,
        { text: 'Iris desliga o telefone e sorri. O cachorro já sabe o caminho.' }
    ],
    () => [
        { text: 'Leo não está sozinho na praça. Ao lado dele, a senhora do casaco azul afina um violão antigo.' },
        ...talks,
        { page: 'Na contracapa, dois nomes que você não tinha visto. Um é o de Leo. O outro foi escrito vinte anos antes.' }
    ],
    // Expert: o preço das canções
    ({ city }) => [
        { text: `As canções do caderno já tocam nas rádios de ${city}. Nem todo mundo está contente.` },
        { text: 'Nina espera na plataforma com um envelope fechado.' },
        ...talks,
        { page: '“Prezada Nina, temos interesse em publicar o conteúdo integral do caderno, desde que os autores cedam todos os direitos.”' }
    ],
    () => [
        { text: 'Theo coloca duas xícaras na mesa e uma pilha de papéis no meio.' },
        ...talks,
        { text: 'Três telefonemas depois, a editora aceita. Metade para o café, metade para quem escreveu.' }
    ],
    () => [
        { text: 'De manhã, a história do caderno está em todos os jornais. Com detalhes que só cinco pessoas conheciam.' },
        ...talks,
        { page: 'Iris recorta a notícia. A última frase não é de jornalista: “Uma canção guardada não é de ninguém.”' }
    ],
    () => [
        { text: 'A praça está mais cheia do que nunca. A senhora do casaco azul está na primeira fila.' },
        ...talks,
        { page: 'Leo entrega a você um caderno novo, vermelho, com todas as páginas em branco.' },
        {
            choice: 'O que você escreve primeiro?', options: [
                ['Uma palavra só, para quem o encontrar', 'Você escreve, fecha o caderno e o deixa no banco do trem. Lá fora, outra cidade.', true],
                ['O meu nome', 'É a sua história. Ainda há muito para contar, e agora você sabe como.', false]
            ]
        }
    ]
];

const root = document.getElementById('story');
const view = root.querySelector('.story-scene');
const panel = root.querySelector('.story-panel');
const meter = root.querySelector('.bar');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, calm() ? 0 : ms));

let run = null;

export const currentStory = () => run;

export function stopStory() {
    run?.resize?.disconnect();
    run = null;
    audio.hush();
    speech.stop();
    view.replaceChildren();
}

const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (tag === 'button') el.type = 'button';
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
};

export async function startStory({ lang, step, finish }) {
    const me = run = { lang, xp: 0, tries: 0, hits: 0, turn: 0, phrases: [], listening: null, travel: false };
    const alive = () => run === me;
    const chapter = CHAPTERS[step.chapter];
    const { voice, city, hello } = LANGUAGES[lang];
    const { items, dialogues } = course(lang);
    const script = dialogues[step.chapter];
    const lessonOf = (word) => items.find((l) => l.translation === word);
    const beats = SCRIPT[step.chapter]({ city, hello });

    view.innerHTML = `${scene(chapter.scene, LANGUAGES[lang].mark || lang)}
        <div class="story-title" aria-hidden="true"><span>${step.chapter ? `Capítulo ${step.chapter}` : 'Prólogo'}</span><strong>${chapter.title}</strong></div>
        <div class="story-tip" hidden></div>`;
    const world = view.querySelector('.world');
    const tip = view.querySelector('.story-tip');
    view.querySelectorAll('.layer').forEach((el) => el.style.setProperty('--d', el.dataset.depth));
    view.querySelectorAll('.hot').forEach((el) => {
        if (!lessonOf(el.dataset.word)) { el.removeAttribute('role'); el.removeAttribute('tabindex'); }
    });
    panel.replaceChildren();
    audio.ambience(chapter.scene);

    /* ----- Câmera e personagens ----- */

    // A cena preenche a largura; em telas baixas sobra só uma faixa de `tall` da altura,
    // então o quadro sobe (`lift`, medido em cada personagem) para manter os rostos dentro dela.
    // O objeto pedido (`goal`) sempre cabe no quadro, mesmo em celular baixo ou deitado.
    let shot;
    let aim;
    function camera(to = [200, 200, 1], goal = null) {
        shot = to;
        aim = goal;
        const [x, y, z, lift = 80] = to;
        const tall = Math.min(1, view.clientHeight / view.clientWidth || 1);
        const wide = Math.min(1, view.clientWidth / view.clientHeight || 1);
        const fit = (value, edge) => Math.max(edge, Math.min(400 - edge, value));
        const cx = fit(x, 200 * wide / z);
        let cy = fit(y - (1 - tall) * lift, 200 * tall / z);
        if (goal) {
            const { y: top, height } = goal.getBBox();
            const toWorld = world.getCTM().inverse().multiply(goal.getCTM());
            const half = 200 * tall / z;
            const low = (top + height) * toWorld.d + toWorld.f + 8 - half;
            cy = fit(Math.max(cy, Math.min(low, top * toWorld.d + toWorld.f - 8 + half)), half);
        }
        world.style.transform = `translate(200px, 200px) scale(${z}) translate(${-cx}px, ${-cy}px)`;
    }

    me.resize = new ResizeObserver(() => { if (alive() && shot) camera(shot, aim); });
    me.resize.observe(view);

    const actor = () => view.querySelector('.who');
    const mood = (name) => { if (actor()) actor().dataset.mood = name; };

    /** Fala com voz e boca em movimento, mesmo onde não há voz sintética. */
    function speakAs(who, text) {
        if (audio.enabled) speech.speak(text, voice, 0.88, CAST[who]?.pitch);
        if (!who) return;
        mood('talk');
        clearTimeout(me.mouth);
        me.mouth = setTimeout(() => { if (alive()) mood('idle'); }, 500 + text.length * 70);
    }

    /* ----- Painel ----- */

    function draw({ who, text, word, big, cls = '' }) {
        const box = make('div', `line-box ${cls}${who ? ' with-face' : ''}`);
        if (who) box.insertAdjacentHTML('beforeend', `<span class="speaker">${portrait(who)}<b>${CAST[who].name}</b></span>`);
        if (text) box.append(make('p', 'narration', text));
        if (word) {
            const row = make('div', 'said');
            const said = foreign(word.text, word.roman, lang);
            if (big) said.classList.add('big');
            row.append(said);
            if (speech.canSpeak(voice)) {
                const play = make('button', 'round play-line');
                play.setAttribute('aria-label', 'Ouvir');
                play.innerHTML = icon('speaker', 22);
                play.onclick = () => speakAs(who, word.text);
                row.prepend(play);
            }
            box.append(row);
            if (word.pt) {
                // Primeiro o idioma, depois a tradução: tentar entender antes de ler ajuda a fixar.
                const peek = make('button', 'peek', 'Ver tradução');
                peek.onclick = () => { peek.textContent = word.pt; peek.disabled = true; };
                box.append(peek);
            }
        }
        const actions = make('div', 'story-actions');
        panel.replaceChildren(box, actions);
        panel.scrollTop = 0;
        if (!calm()) panel.animate([{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'cubic-bezier(.2,.9,.3,1)' });
        return { box, actions, reveal: () => box.querySelector('.peek')?.click() };
    }

    const proceed = (actions, label = 'Continuar') => new Promise((resolve) => {
        const btn = make('button', 'btn', label);
        btn.onclick = () => { audio.click(); resolve(); };
        actions.append(btn);
        btn.focus({ preventScroll: true });
    });

    function explain(actions, text) {
        actions.querySelector('.why')?.remove();
        actions.prepend(make('p', 'why', text));
        actions.firstChild.setAttribute('role', 'status');
    }

    function reward(el, gained, level = 1) {
        me.xp += gained;
        me.hits++;
        me.tries++;
        addXp(lang, gained);
        audio.correct(level);
        haptic(12);
        // Quem comemora é o personagem; objetos e lanternas acendem no lugar.
        if (el && !panel.contains(el)) pulse(el, '#ffd45e');
        else if (actor() && !calm()) actor().querySelector('.who-all').animate([{ transform: 'none' }, { transform: 'translateY(-22px) rotate(-1.5deg)' }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    }

    function stumble() {
        me.tries++;
        audio.wrong();
        haptic([30, 40, 30]);
        mood('sad');
        setTimeout(() => { if (alive()) mood('idle'); }, 1300);
    }

    function showTip(el, lesson, note) {
        const frame = view.getBoundingClientRect();
        const spot = el.getBoundingClientRect();
        tip.replaceChildren(foreign(shown(lesson), lesson.roman, lang), make('small', '', note || lesson.translation));
        tip.hidden = false;
        const half = tip.offsetWidth / 2;
        tip.style.left = `${Math.max(half + 8, Math.min(frame.width - half - 8, spot.left + spot.width / 2 - frame.left))}px`;
        tip.style.top = `${Math.max(tip.offsetHeight + 8, spot.top - frame.top - 4)}px`;
        clearTimeout(me.tip);
        me.tip = setTimeout(() => { tip.hidden = true; }, 2200);
    }

    function touch(el) {
        const lesson = el && lessonOf(el.dataset.word);
        if (!lesson || el.matches('.later:not(.shown)')) return;
        if (me.listening) { me.listening(el, lesson); return; }
        showTip(el, lesson);
        audio.pop(1);
        if (audio.enabled) speech.speak(shown(lesson), voice);
    }
    view.onclick = (ev) => touch(ev.target.closest('.hot'));
    view.onkeydown = (ev) => {
        if (ev.key !== 'Enter' && ev.key !== ' ') return;
        const el = ev.target.closest('.hot, .lantern');
        if (!el) return;
        ev.preventDefault();
        if (el.matches('.hot')) touch(el); else el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    };

    /* ----- Batidas ----- */

    async function find({ find: word, text, who, cam, show }) {
        const lesson = lessonOf(word);
        if (show) view.querySelector(`.hot[data-word="${show}"]`).classList.add('shown');
        const target = view.querySelector(`.hot[data-word="${word}"]`);
        camera(cam, target);
        const { box, actions } = draw({ who, text, word: { text: shown(lesson), roman: lesson.roman }, big: true });
        actions.append(make('p', 'cue', 'Toque na cena'));
        view.classList.add('searching');
        speakAs(who, shown(lesson));
        let clean = true;
        me.expect = word;
        await new Promise((resolve) => {
            me.listening = (el, other) => {
                if (el !== target) {
                    clean = false;
                    stumble();
                    // Mostra o que foi tocado: o erro também ensina uma palavra.
                    showTip(el, other);
                    if (me.tries > 1) target.classList.add('hint');
                    return;
                }
                me.listening = null;
                reward(target, clean ? 5 : 3);
                target.classList.remove('hint');
                target.classList.add('found');
                showTip(target, lesson);
                mood('happy');
                resolve();
            };
        });
        me.expect = null;
        view.classList.remove('searching');
        box.append(make('p', 'meaning', `${shown(lesson)} = ${lesson.translation}`));
        actions.replaceChildren();
        await proceed(actions);
    }

    async function guess({ guess: question, options, word, why }) {
        const { actions } = draw({ text: question, word: { text: word }, big: true });
        await new Promise((resolve) => {
            shuffleArray(options).forEach((label, i) => {
                const btn = make('button', 'key option', label);
                btn.dataset.key = i + 1;
                btn.dataset.right = label === options[0] ? '1' : '';
                btn.onclick = () => {
                    if (label !== options[0]) {
                        btn.disabled = true;
                        btn.classList.add('wrong');
                        stumble();
                        explain(actions, 'Pense no que se diz logo ao encontrar alguém.');
                        return;
                    }
                    reward(btn, 5);
                    resolve();
                };
                actions.append(btn);
            });
        });
        actions.replaceChildren();
        explain(actions, why);
        await proceed(actions);
    }

    async function talk({ turn: at, end }) {
        const { who } = chapter;
        const line = end ? script.end : script.turns[at].ask;
        camera(CAST[who].focus);
        const ui = draw({ who, word: line });
        speakAs(who, line.text);
        if (end) {
            ui.reveal();
            mood('happy');
            await proceed(ui.actions);
            return;
        }
        const turn = script.turns[at];
        // Em francês, a pontuação solta fica com a palavra anterior.
        const words = turn.answer.text.replace(/ ([!?:;»])/g, '\u00a0$1').split(' ');
        me.answer = turn.answer.text;
        // A segunda rodada pede produção: montar a frase, onde o idioma separa palavras. Depois
        // do Básico, a terceira também.
        const clean = (at === 1 || (at === 2 && step.chapter > 4)) && words.length > 2 && !['ja', 'zh'].includes(lang) ? await assemble(ui, turn, words) : await reply(ui, turn);
        if (!alive()) return;
        me.answer = null;
        me.phrases.push(turn.answer);
        recordWordResult(lang, `frase:${step.chapter - 1}-${at}`, clean);
        me.turn++;
        mood('happy');
        const said = draw({ text: 'Você', word: turn.answer, cls: 'mine' });
        said.reveal();
        reward(said.box, clean ? 15 : 8, at + 1);
        if (audio.enabled) speech.speak(turn.answer.text, voice);
        await proceed(said.actions);
    }

    const reply = (ui, turn) => new Promise((resolve) => {
        let clean = true;
        shuffleArray(turn.options).forEach((option, i) => {
            const btn = make('button', 'key option');
            btn.dataset.key = i + 1;
            btn.dataset.value = option.text;
            btn.append(foreign(option.text, option.roman, lang));
            btn.onclick = () => {
                if (option === turn.answer) { resolve(clean); return; }
                clean = false;
                btn.disabled = true;
                btn.classList.add('wrong');
                stumble();
                ui.reveal();
                explain(ui.actions, `“${option.pt}” não responde à pergunta.`);
            };
            ui.actions.append(btn);
        });
    });

    const assemble = (ui, turn, words) => new Promise((resolve) => {
        let clean = true;
        let i = 0;
        const line = make('div', 'built');
        words.forEach((w) => line.append(make('span', 'gap', w)));
        const bank = make('div', 'bank');
        const own = new Set(words.map((w) => normalizeAnswer(w)));
        const decoy = turn.options.slice(1).flatMap((o) => o.text.split(' ')).find((w) => !own.has(normalizeAnswer(w)));
        shuffleArray([...words, ...(decoy ? [decoy] : [])]).forEach((word) => {
            const chip = make('button', 'key chip', word);
            chip.lang = voice;
            chip.onclick = () => {
                if (word !== words[i]) {
                    clean = false;
                    audio.soft();
                    chip.classList.remove('shake');
                    void chip.offsetWidth;
                    chip.classList.add('shake');
                    return;
                }
                chip.disabled = true;
                line.children[i].classList.add('filled');
                audio.step(i++);
                haptic(8);
                if (i === words.length) setTimeout(() => resolve(clean), calm() ? 0 : 350);
            };
            bank.append(chip);
        });
        ui.reveal();
        ui.actions.append(make('p', 'cue', `Monte: “${turn.answer.pt}”`), line, bank);
    });

    async function page({ page: text, word }) {
        camera();
        const { box, actions } = draw({ cls: 'paper', text, word: word && { text: word }, big: true });
        audio.step(3);
        if (word) speakAs(null, word);
        box.classList.add('turn');
        await proceed(actions, 'Virar a página');
    }

    async function lights({ text }) {
        camera([200, 150, 1.04]);
        const lessons = VERSES.map(lessonOf);
        const holder = view.querySelector('.lanterns');
        const order = shuffleArray(lessons);
        holder.innerHTML = order.map((l, i) => lantern(i, shown(l), l.roman, voice)).join('');
        const { box, actions } = draw({ text });
        const verse = make('div', 'verses');
        VERSES.forEach((w) => verse.append(make('span', '', w)));
        box.append(verse);
        actions.append(make('p', 'cue', 'Toque nas lanternas, na ordem dos versos'));
        me.expect = 'lights';
        view.classList.add('searching');
        await new Promise((resolve) => {
            let i = 0;
            let clean = true;
            holder.onclick = (ev) => {
                const el = ev.target.closest('.lantern');
                if (!el || el.matches('.lit')) return;
                const lesson = order[el.dataset.i];
                if (lesson !== lessons[i]) {
                    clean = false;
                    me.tries++;
                    audio.soft();
                    explain(actions, `${shown(lesson)} é “${lesson.translation}”. Falta “${VERSES[i]}”.`);
                    return;
                }
                el.classList.add('lit');
                verse.children[i].classList.add('on');
                if (audio.enabled) speech.speak(shown(lesson), voice);
                reward(el, clean ? 5 : 3, i + 1);
                clean = true;
                if (++i === lessons.length) resolve();
            };
        });
        me.expect = null;
        view.classList.remove('searching');
        actions.replaceChildren(make('p', 'cue', 'Leo encontra o primeiro acorde.'));
        await wait(700);
        if (!alive()) return;
        speech.stop();
        view.classList.add('playing');
        mood('happy');
        await wait(audio.song());
        if (alive()) await proceed(actions);
    }

    async function choice({ choice: question, options }) {
        const { actions } = draw({ text: question });
        const [, ending, travel] = await new Promise((resolve) => {
            options.forEach((option, i) => {
                const btn = make('button', 'key option', option[0]);
                btn.dataset.key = i + 1;
                btn.onclick = () => { audio.click(); resolve(option); };
                actions.append(btn);
            });
        });
        if (!alive()) return;
        me.travel = travel;
        await proceed(draw({ text: ending }).actions, 'Fim');
    }

    const kinds = { find, guess, page, lights, choice };
    camera(chapter.who ? CAST[chapter.who].focus : [200, 200, 1.12]);
    void world.getBoundingClientRect();
    for (const [i, beat] of beats.entries()) {
        meter.querySelector('i').style.width = `${Math.max(4, i / beats.length * 100)}%`;
        meter.setAttribute('aria-valuenow', Math.round(i / beats.length * 100));
        me.beat = beat;
        const kind = Object.keys(kinds).find((k) => beat[k]);
        if (beat.talk !== undefined) await talk(beat);
        else if (kind) await kinds[kind](beat);
        else {
            camera(beat.cam);
            await proceed(draw({ text: beat.text }).actions);
        }
        if (!alive()) return;
    }
    addXp(lang, 15);
    const { xp, tries, hits, phrases, travel } = me;
    finish({
        won: true, kind: 'story', lang, step, xp: xp + 15, accuracy: tries ? Math.round(hits / tries * 100) : null,
        words: [], phrases, travel, hook: chapter.hook
    });
}

// Paralaxe: as camadas deslizam com o ponteiro.
view.addEventListener('pointermove', (ev) => {
    if (calm()) return;
    const box = view.getBoundingClientRect();
    view.style.setProperty('--px', ((ev.clientX - box.left) / box.width * 2 - 1).toFixed(2));
    view.style.setProperty('--py', ((ev.clientY - box.top) / box.height * 2 - 1).toFixed(2));
}, { passive: true });

document.addEventListener('keydown', (ev) => {
    if (!run || root.hidden || document.querySelector('dialog[open]') || !/^[1-9]$/.test(ev.key)) return;
    panel.querySelector(`[data-key="${ev.key}"]:not(:disabled)`)?.click();
});
