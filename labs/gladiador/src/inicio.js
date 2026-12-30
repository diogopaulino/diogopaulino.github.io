/** Menu em HTML. A pintura da capa e a escolha de cena não dependem do WebGL. */
(() => {
    const $ = id => document.getElementById(id);
    const escolhas = { comeca: 'arena', pulaArena: 'estrada', abreHistoria: 'historia' };
    const textos = {
        arena: 'Preparando o Anfiteatro Flávio…',
        estrada: 'Preparando a Via Cássia…',
        historia: 'Preparando a linha do tempo…'
    };
    const params = new URLSearchParams(location.search);
    const painel = $('abertura');
    const estado = $('estadoEntrada');
    const preparo = $('preparo');
    const avanca = v => { $('progresso').style.transform = `scaleX(${v})`; };
    let jogo;
    let entrando;

    if (params.has('z')) {
        escolhas.comeca = 'estrada';
        $('comeca').firstChild.textContent = 'Pegar a estrada ';
        $('pulaArena').hidden = true;
    }

    async function entrar(id) {
        if (entrando) return;
        const aborta = new AbortController();
        entrando = aborta;
        const modo = escolhas[id];
        const botao = $(id);
        $('leitura').hidden = true;
        painel.classList.add('preparando');
        estado.textContent = textos[modo];
        preparo.hidden = false;
        avanca(0.08);
        painel.setAttribute('aria-busy', 'true');
        for (const nome in escolhas) $(nome).disabled = true;
        botao.classList.add('ativo');
        $('cancelaEntrada').hidden = false;
        $('cancelaEntrada').focus({ preventScroll: true });
        try {
            // Aguarda uma pintura do menu antes de importar e montar o 3D.
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            if (aborta.signal.aborted) return;
            jogo ??= import('./main.js?v=10').then(m => { avanca(0.25); return m.inicia(avanca); }).catch(erro => { jogo = null; throw erro; });
            const sessao = await jogo;
            if (aborta.signal.aborted) return;
            await sessao.abrir(modo, aborta.signal);
            preparo.hidden = true;
        } catch (erro) {
            if (aborta.signal.aborted) return;
            $('cancelaEntrada').hidden = true;
            if (erro.code !== 'WEBGL') console.error(erro);
            estado.textContent = erro.code === 'WEBGL'
                ? 'Seu navegador não abriu o 3D. Você pode ler a história abaixo.'
                : 'A cena demorou a responder. Você pode tentar novamente ou ler a história abaixo.';
            $('leitura').open = true;
            $('leitura').hidden = false;
        } finally {
            if (entrando === aborta) {
                volta();
                if (!preparo.hidden) botao.focus({ preventScroll: true });
            }
        }
    }

    function volta() {
        entrando = null;
        painel.classList.remove('preparando');
        painel.removeAttribute('aria-busy');
        for (const nome in escolhas) {
            $(nome).disabled = false;
            $(nome).classList.remove('ativo');
        }
    }

    $('cancelaEntrada').addEventListener('click', () => {
        entrando?.abort();
        volta();
        preparo.hidden = true;
        $('comeca').focus({ preventScroll: true });
    });
    for (const id in escolhas) $(id).addEventListener('click', () => entrar(id));
    document.addEventListener('keydown', e => {
        if (e.code === 'KeyH' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !document.body.classList.contains('andando') && !document.body.classList.contains('historia')) entrar('abreHistoria');
    });
})();
