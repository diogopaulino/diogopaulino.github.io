document.addEventListener('DOMContentLoaded', () => {
    const search = document.getElementById('labsSearch');
    const count = document.getElementById('labsResultCount');
    const empty = document.getElementById('emptyResults');
    const grid = document.getElementById('projectsGrid');
    const list = document.getElementById('listMode');
    const previews = document.getElementById('showPreviews');
    const main = document.getElementById('labs');
    const filters = [...document.querySelectorAll('.filter-btn[data-filter]')];

    function normalize(text) {
        return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toLocaleLowerCase('pt-BR').replace(/[\s-]+/g, ' ').trim();
    }

    // Indexa uma vez. Filtrar não reinicia animações nem altera cards já visíveis.
    const cards = [...grid.querySelectorAll('.project-card')].map(card => {
        card.setAttribute('aria-label', card.querySelector('h3').textContent.trim());
        const groups = card.dataset.groups.split(',');
        const slug = card.pathname.split('/')[2];
        const names = filters.filter(btn => groups.includes(btn.dataset.filter)).map(btn => btn.firstChild.data);
        const text = normalize([slug, card.textContent, ...names].join(' '));
        return { card, groups, text, slug };
    });

    // A URL também funciona em uma nova aba. Recupera seleções anteriores à migração.
    const params = new URLSearchParams(location.search);
    const saved = history.state?.labs;
    const selected = params.get('grupo') ?? saved?.group;
    let group = filters.some(btn => btn.dataset.filter === selected) ? selected : 'all';
    search.value = params.get('q') ?? saved?.query ?? '';

    function render() {
        const terms = normalize(search.value).split(' ');
        const query = search.value.trim();
        const totals = { all: 0 };
        for (const { card, groups, text } of cards) {
            const matches = terms.every(term => text.includes(term));
            const hidden = !matches || (group !== 'all' && !groups.includes(group));
            if (card.hidden !== hidden) card.hidden = hidden;
            if (matches) for (const name of ['all', ...groups]) totals[name] = (totals[name] || 0) + 1;
        }
        const visible = totals[group] || 0;
        let label = '';
        for (const button of filters) {
            const active = button.dataset.filter === group;
            const total = button.querySelector('.filter-count');
            button.setAttribute('aria-pressed', String(active));
            total.textContent = totals[button.dataset.filter] || 0;
            if (active && group !== 'all') label = ` em ${button.firstChild.data.trim()}`;
        }
        // Com filtro ou busca, as seções somem e o total assume o lugar do título.
        const flat = group !== 'all' || query !== '';
        grid.classList.toggle('flat', flat);
        count.classList.toggle('sr-only', !flat);
        count.textContent = (visible === 0 ? 'Nenhum lab' : visible === 1 ? '1 lab' : `${visible} labs`)
            + label + (query ? ` para “${query}”` : '');
        previews.disabled = visible === 0;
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
        if (main.getBoundingClientRect().top < 0) main.scrollIntoView();
    }

    // No celular os filtros rolam na horizontal: mantém o escolhido à vista sem mexer na página.
    function showFilter(button) {
        const row = button.parentElement;
        row.scrollLeft = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2;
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
        showFilter(button);
    }));
    document.getElementById('resetFilters').addEventListener('click', () => {
        group = 'all';
        search.value = '';
        update();
        search.focus();
    });
    document.addEventListener('keydown', event => {
        if (dialog.open || event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || event.target === search) return;
        event.preventDefault();
        search.focus();
        search.select();
    });
    search.addEventListener('input', update);
    const shortcut = document.getElementById('searchShortcut');
    new IntersectionObserver(([entry]) => { shortcut.hidden = entry.isIntersecting; }).observe(search);
    shortcut.addEventListener('click', () => {
        window.scrollTo(0, 0);
        search.focus({ preventScroll: true });
        search.select();
    });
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
    // A grade só precisa das miniaturas. A imagem grande é pedida ao abrir a prévia.
    const dialog = document.getElementById('preview');
    const image = document.getElementById('previewImage');
    const error = document.getElementById('previewError');
    const jump = document.getElementById('jumpLab');
    const next = document.getElementById('nextLab');
    const previous = document.getElementById('previousLab');
    let selection = [];
    let current = 0;
    let opened = 0;

    function showLab(index) {
        current = (index + selection.length) % selection.length;
        const { card, slug } = selection[current];
        const name = card.querySelector('h3').textContent;
        document.getElementById('previewPosition').textContent = `${current + 1} / ${selection.length}`;
        document.getElementById('previewName').textContent = name;
        document.getElementById('previewDescription').textContent = card.querySelector('p').textContent;
        document.getElementById('openLab').href = card.href;
        error.hidden = true;
        image.hidden = false;
        const thumbnail = card.querySelector('img');
        image.alt = thumbnail.dataset.fullAlt || thumbnail.alt || name;
        image.parentElement.style.setProperty('--thumb', `url("${thumbnail.src}")`);
        image.style.opacity = '0';
        image.src = fullImage(selection[current]);
    }

    function fullImage({ card, slug }) {
        return `./previews/full/${slug}.jpg` + new URL(card.querySelector('img').src).search;
    }

    image.addEventListener('load', () => {
        image.style.opacity = '1';
        image.parentElement.style.removeProperty('--thumb');
        if (dialog.open) new Image().src = fullImage(selection[(current + 1) % selection.length]);
    });
    image.addEventListener('error', () => {
        if (!dialog.open) return;
        const fallback = selection[current].card.querySelector('img').src;
        if (image.src !== fallback) image.src = fallback;
        else {
            image.hidden = true;
            error.hidden = false;
        }
    });
    previews.addEventListener('click', () => {
        selection = cards.filter(({ card }) => !card.hidden);
        if (!selection.length) return;
        next.disabled = previous.disabled = jump.disabled = selection.length === 1;
        const placeholder = new Option('Ir para…', '');
        placeholder.disabled = true;
        jump.replaceChildren(placeholder, ...selection.map(({ card }, index) =>
            new Option(`${index + 1}. ${card.querySelector('h3').textContent}`, index)));
        jump.selectedIndex = 0;
        // Começa pelo primeiro card à vista, e não sempre pelo primeiro da página.
        const bar = filters[0].parentElement;
        const top = getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().bottom : 0;
        opened = Math.max(0, selection.findIndex(({ card }) => {
            const box = card.querySelector('img').getBoundingClientRect();
            return box.top + box.height / 2 > top;
        }));
        showLab(opened);
        dialog.showModal();
    });
    jump.addEventListener('change', () => {
        if (jump.value === '') return;
        showLab(Number(jump.value));
        jump.selectedIndex = 0;
    });
    previous.addEventListener('click', () => showLab(current - 1));
    next.addEventListener('click', () => showLab(current + 1));
    document.getElementById('closePreview').addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', event => {
        if (event.target === jump || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowRight') next.click();
        else if (event.key === 'ArrowLeft') previous.click();
        else return;
        event.preventDefault();
    });
    dialog.addEventListener('close', () => {
        image.removeAttribute('src');
        image.parentElement.style.removeProperty('--thumb');
        // Quem folheou as prévias volta para o card em que parou.
        const { card } = selection[current];
        if (current === opened) return previews.focus({ preventScroll: true });
        card.scrollIntoView({ block: 'center' });
        card.focus({ preventScroll: true });
    });
    let start = null;
    image.addEventListener('touchstart', event => {
        start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    image.addEventListener('touchcancel', () => { start = null; });
    image.addEventListener('touchend', event => {
        if (!start) return;
        const end = event.changedTouches[0];
        const dx = end.clientX - start.clientX;
        const dy = end.clientY - start.clientY;
        start = null;
        if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) (dx < 0 ? next : previous).click();
    }, { passive: true });
    render();
    if (group !== 'all') showFilter(filters.find(btn => btn.dataset.filter === group));
});
