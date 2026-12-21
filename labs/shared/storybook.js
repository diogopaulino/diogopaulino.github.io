/* As páginas são projeções do estado atual. Não mantemos um segundo inventário
   ou temporizadores de jogo no DOM. Só recriamos a lista ao abrir a pausa. */
function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
}

function insertNotes(el) {
    const pause = document.getElementById('pauseOverlay');
    pause.querySelector('.route-panel, .chapter-notes')?.remove();
    const resume = document.getElementById('resumeButton');
    resume.parentElement.before(el);
    resume.closest('.overlay-card').scrollTop = 0;
}

export function chooseRoute(title, options, selected, onSelect) {
    const sheet = node('details', '', 'route-panel');
    const active = options.find(o => o.key === selected && !o.disabled);
    sheet.append(node('summary', title + ' · ' + (active?.name || 'Automático')));
    for (const o of [{ key: null, name: 'Automático' }, ...options]) {
        const button = node('button');
        button.type = 'button';
        button.disabled = Boolean(o.disabled);
        const on = o.key === (active?.key ?? null);
        button.setAttribute('aria-pressed', String(on));
        const mark = node('i', o.done ? '✓' : on ? '◆' : '◇');
        mark.setAttribute('aria-hidden', 'true');
        const body = node('span', o.name);
        if (o.hint) body.append(node('small', o.hint));
        button.append(mark, body);
        button.addEventListener('click', () => {
            sheet.open = false;
            onSelect(o.key);
        });
        sheet.append(button);
    }
    insertNotes(sheet);
}

export function chapterNotes(chapter, status, hint = chapter.hint, detour = null) {
    const page = node('div', '', 'chapter-notes');
    page.append(node('strong', chapter.title),
        node('p', document.getElementById('objective').textContent || chapter.objective),
        node('span', status, 'route-status'));
    const help = node('details');
    help.append(node('summary', 'Ver uma pista'), node('p', hint));
    if (detour) {
        const button = node('button', detour.active ? 'Voltar à rota principal' : detour.label, 'detour-button');
        button.type = 'button';
        button.addEventListener('click', detour.toggle);
        page.append(button);
    }
    page.append(help);
    insertNotes(page);
}

/* Folhear só troca a página lida. A ação da personagem e a recompensa
   continuam exclusivamente no ramo final de _advanceDialogue do conto. */
export function readPage(hud, conversation, page) {
    const { lines, speaker } = conversation;
    conversation.page = page;
    hud.showDialogue(speaker, lines[page]);
    const back = document.getElementById('dialogueBack');
    back.disabled = page === 0;
    document.getElementById('dialoguePage').textContent = (page + 1) + ' / ' + lines.length;
    document.getElementById('dialogueContinue').textContent = page + 1 === lines.length ? 'Concluir' : 'Continuar';
}
