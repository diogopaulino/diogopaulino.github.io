document.addEventListener('DOMContentLoaded', () => {
    const search = document.getElementById('labsSearch');
    const count = document.getElementById('labsResultCount');
    const empty = document.getElementById('emptyResults');
    const filters = [...document.querySelectorAll('.filter-btn[data-filter]')];

    function normalize(text) {
        return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ').trim();
    }

    // Indexa uma vez. Filtrar não reinicia animações nem altera cards já visíveis.
    const cards = [...document.querySelectorAll('#projectsGrid .project-card')].map(card => {
        card.setAttribute('aria-label', card.querySelector('h2').textContent.trim());
        return { card, groups: card.dataset.groups.split(','), text: normalize(card.textContent) };
    });

    // Ao voltar pelo navegador, recupera a seleção antes de restaurar a rolagem.
    const saved = history.state?.labs;
    let group = filters.some(btn => btn.dataset.filter === saved?.group) ? saved.group : 'all';
    search.value = saved?.query ?? '';

    function render() {
        const query = normalize(search.value);
        let visible = 0;
        for (const { card, groups, text } of cards) {
            const hidden = (group !== 'all' && !groups.includes(group)) || !text.includes(query);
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
        history.replaceState({ ...history.state, labs: { group, query: search.value } }, '');
    }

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
    search.addEventListener('input', update);
    search.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            search.value = '';
            update();
            search.blur();
        }
    });
    render();
});
