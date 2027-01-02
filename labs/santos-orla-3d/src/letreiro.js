/** Letreiro de desfecho no meio da tela: detido, apagado. Um por vez, sem botão. */
let el = null;

export const letreiro = {
    mount(shell) {
        el = document.createElement('div');
        el.className = 'letreiro';
        el.hidden = true;
        el.setAttribute('role', 'status');
        el.innerHTML = '<strong></strong><span></span>';
        shell.append(el);
    },
    show(title, text = '', tone = 'bust') {
        if (!el) return;
        el.firstChild.textContent = title;
        el.lastChild.textContent = text;
        el.dataset.tone = tone;
        el.hidden = false;
    },
    hide() { if (el) el.hidden = true; }
};
