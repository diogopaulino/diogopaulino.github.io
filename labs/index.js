document.addEventListener('DOMContentLoaded', () => {
    const search = document.getElementById('labsSearch');
    const count = document.getElementById('labsResultCount');
    const empty = document.getElementById('emptyResults');
    const grid = document.getElementById('projectsGrid');
    const list = document.getElementById('listMode');
    const filters = [...document.querySelectorAll('.filter-btn[data-filter]')];

    function normalize(text) {
        return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toLocaleLowerCase('pt-BR').replace(/[\s-]+/g, ' ').trim();
    }

    // Indexa uma vez. Filtrar não reinicia animações nem altera cards já visíveis.
    const cards = [...grid.querySelectorAll('.project-card')].map(card => {
        card.setAttribute('aria-label', card.querySelector('h2').textContent.trim());
        const groups = card.dataset.groups.split(',');
        const slug = card.pathname.split('/')[2];
        const text = normalize([slug, card.textContent, groups.includes('3d') ? '3D' : ''].join(' '));
        return { card, groups, text };
    });

    // A URL também funciona em uma nova aba. Recupera seleções anteriores à migração.
    const params = new URLSearchParams(location.search);
    const saved = history.state?.labs;
    const selected = params.get('grupo') ?? saved?.group;
    let group = filters.some(btn => btn.dataset.filter === selected) ? selected : 'all';
    search.value = params.get('q') ?? saved?.query ?? '';

    function render() {
        const terms = normalize(search.value).split(' ');
        let visible = 0;
        for (const { card, groups, text } of cards) {
            const hidden = (group !== 'all' && !groups.includes(group)) || !terms.every(term => text.includes(term));
            if (card.hidden !== hidden) card.hidden = hidden;
            if (!hidden) visible++;
        }
        for (const button of filters) {
            button.setAttribute('aria-pressed', String(button.dataset.filter === group));
        }
        count.textContent = visible === 0 ? 'Nenhum lab encontrado' : visible === 1 ? '1 lab' : `${visible} labs`;
        empty.hidden = visible !== 0;
    }

    function update() {
        render();
        const url = new URL(location.href);
        if (group === 'all') url.searchParams.delete('grupo');
        else url.searchParams.set('grupo', group);
        if (search.value.trim()) url.searchParams.set('q', search.value.trim());
        else url.searchParams.delete('q');
        history.replaceState({ ...history.state, labs: { group, query: search.value } }, '', url);
    }

    function setList(enabled) {
        list.setAttribute('aria-pressed', String(enabled));
        grid.classList.toggle('compact', enabled);
    }
    try { setList(localStorage.getItem('labs.list') === '1'); } catch { /* navegação privada */ }
    list.addEventListener('click', () => {
        const enabled = !grid.classList.contains('compact');
        setList(enabled);
        try { localStorage.setItem('labs.list', enabled ? '1' : '0'); } catch { /* apenas nesta aba */ }
    });

    filters.forEach(button => button.addEventListener('click', () => {
        group = button.dataset.filter;
        update();
    }));
    document.getElementById('resetFilters').addEventListener('click', () => {
        group = 'all';
        search.value = '';
        update();
        search.focus();
    });
    document.addEventListener('keydown', event => {
        if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || event.target === search) return;
        event.preventDefault();
        search.focus();
        search.select();
    });
    search.addEventListener('input', update);
    search.addEventListener('keydown', event => {
        if (event.isComposing) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            search.value = '';
            update();
            search.blur();
        } else if (event.key === 'Enter') {
            const results = cards.filter(({ card }) => !card.hidden);
            if (results.length === 1) results[0].card.click();
            else results[0]?.card.focus();
        }
    });
    render();
});
