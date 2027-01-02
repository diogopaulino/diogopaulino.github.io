/** Gladiador · painel em tela cheia usado pelo ludus e pela crônica. Cuida de título, abas, foco e fechamento. */
const $ = id => document.getElementById(id);
export const html = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function criaFolha({ aoFechar }) {
    const raiz = $('folha');
    const corpo = $('folhaCorpo');
    const abas = $('abas');
    let vista = null;
    let atual = null;

    function mostra(aba) {
        atual = aba;
        vista.solta?.();
        for (const b of abas.children) {
            const sim = b.dataset.aba === aba;
            b.setAttribute('aria-selected', String(sim));
            b.tabIndex = sim ? 0 : -1;
            if (sim) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
        corpo.className = `v-${aba}`;
        corpo.innerHTML = '';
        corpo.scrollTop = 0;
        vista.desenha(aba, corpo);
    }
    /** v: { titulo, abas: [[id, nome]], desenha(aba, corpo), toca(alvo, corpo), solta() } */
    function abre(v, aba = v.abas[0][0]) {
        vista?.solta?.();
        vista = v;
        $('folhaTitulo').textContent = v.titulo;
        abas.innerHTML = v.abas.map(([id, nome]) => `<button type="button" role="tab" data-aba="${id}" aria-controls="folhaCorpo">${html(nome)}</button>`).join('');
        abas.hidden = v.abas.length < 2;
        raiz.hidden = false;
        document.body.classList.add('em-folha');
        mostra(aba);
        $('folhaVolta').focus({ preventScroll: true });
    }
    function fecha() {
        if (raiz.hidden) return;
        vista?.solta?.();
        raiz.hidden = true;
        document.body.classList.remove('em-folha');
    }
    const volta = () => { fecha(); aoFechar(); };

    abas.addEventListener('click', e => { const b = e.target.closest('[data-aba]'); if (b) mostra(b.dataset.aba); });
    abas.addEventListener('keydown', e => {
        if (e.code !== 'ArrowRight' && e.code !== 'ArrowLeft') return;
        const l = [...abas.children];
        const b = l[(l.findIndex(x => x.dataset.aba === atual) + (e.code === 'ArrowRight' ? 1 : l.length - 1)) % l.length];
        mostra(b.dataset.aba);
        b.focus();
    });
    corpo.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) vista.toca(b, corpo); });
    corpo.addEventListener('input', e => vista.toca(e.target, corpo));
    $('folhaVolta').addEventListener('click', volta);
    document.addEventListener('keydown', e => { if (e.code === 'Escape' && !raiz.hidden) volta(); });
    return { abre, fecha, redesenha() { mostra(atual); }, get aberta() { return !raiz.hidden; } };
}
