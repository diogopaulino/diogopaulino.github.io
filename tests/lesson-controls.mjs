// Resolve a questão atual pelos elementos que o aluno usa.
const $ = id => document.getElementById(id);

export async function answerExercise(advance = true) {
    const { lesson, type } = window.__lab.session.exercise;
    const answers = $('answers');
    const buttons = selector => [...answers.querySelectorAll(selector)];
    const shown = lesson.display || lesson.word;
    if (type === 'tip') {
        $('check').click();
        return;
    }
    if (type === 'speak') {
        // Sem microfone no teste: o aluno pula e a palavra volta em outro formato.
        $('skip').click();
        return;
    }
    if (type === 'matchPairs') {
        for (const word of buttons('[data-side=word]')) {
            word.click();
            buttons('[data-side=meaning]').find(b => b.dataset.word === word.dataset.word).click();
        }
    } else if (type === 'introduce' && answers.querySelector('.puzzle')) {
        for (const gap of buttons('.gap')) {
            buttons('.bank .chip').find(b => b.textContent === gap.textContent && !b.disabled).click();
        }
    } else if (type === 'orderWords' || type === 'listenBuild') {
        for (const word of lesson.sentenceWords) {
            buttons('.bank .chip').find(b => b.dataset.word === word).click();
        }
        $('check').click();
    } else if (['writeWord', 'typeGap', 'listenWrite'].includes(type)) {
        const input = answers.querySelector('input');
        input.value = { writeWord: shown, typeGap: lesson.fillAnswer, listenWrite: lesson.sentence }[type];
        input.dispatchEvent(new Event('input'));
        $('check').click();
    } else {
        // Múltipla escolha: a resposta depende do que a questão pede.
        const answer = {
            introduce: shown,
            translate: shown,
            guess: lesson.translation,
            context: lesson.translation,
            understand: lesson.sentenceTranslation,
            findWord: lesson.fillAnswer,
            reverse: lesson.translation,
            listenPick: lesson.translation,
            listenChoose: lesson.sentence,
            fillBlank: lesson.fillAnswer,
            reply: lesson.sentence
        }[type];
        if (answer === undefined) throw Error('Tipo de exercício sem resposta no teste: ' + type);
        const plain = text => text.toLowerCase().replace(/[.,!?¡¿。、！？]/g, '');
        const option = buttons('.option').find(b => plain(b.dataset.value) === plain(answer));
        if (!option) throw Error(`Opção "${answer}" ausente em ${type}`);
        option.click();
    }
    if (!$('feedback').matches('.right')) throw Error('Sem confirmação para ' + type);
    if (advance) $('next').click();
}

// Avança a história um gesto por vez, sempre pelo caminho certo.
export function advanceStory() {
    const panel = document.querySelector('.story-panel');
    const { expect, answer } = window.__lab.story;
    const click = el => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const go = panel.querySelector('.btn');
    if (go) return go.click();
    if (expect === 'lights') {
        const verse = panel.querySelector('.verses span:not(.on)')?.textContent;
        const lessons = window.__lab.course().items;
        const lesson = lessons.find(l => l.translation === verse);
        const target = lesson && [...document.querySelectorAll('.lantern')].find(l => l.getAttribute('aria-label') === (lesson.display || lesson.word));
        return target && click(target);
    }
    if (expect) return click(document.querySelector(`.story-scene .hot[data-word="${expect}"]`));
    const gap = panel.querySelector('.gap:not(.filled)');
    if (gap) return [...panel.querySelectorAll('.chip:not(:disabled)')].find(c => c.textContent === gap.textContent).click();
    const option = [...panel.querySelectorAll('.option')].find(b => (answer ? b.dataset.value === answer : b.dataset.right !== ''));
    option?.click();
}
