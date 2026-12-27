(function () {
    'use strict';

    const html = document.documentElement;
    const THEME_CORE_URL = '/assets/js/theme.js?v=2';
    const SLOT_SELECTOR = '[data-slot]';
    const HEADER_SELECTOR = '[data-lab-header]';
    const FOOTER_SELECTOR = '[data-lab-footer]';

    function applySavedTheme() {
        try {
            const savedTheme = localStorage.getItem('theme');
            if (savedTheme && !html.getAttribute('data-theme')) {
                html.setAttribute('data-theme', savedTheme);
            }
        } catch (err) {
            /* Storage can be unavailable in private browsing contexts. */
        }
    }

    function extractSlotMarkup(root, name) {
        const slot = root.querySelector(`${SLOT_SELECTOR}[data-slot="${name}"]`);
        if (!slot) return '';

        const markup = slot.innerHTML.trim();
        slot.remove();
        return markup;
    }

    function renderThemeToggle() {
        return `
            <div class="theme-switch-wrapper">
                <button class="theme-toggle" aria-label="Alternar tema" title="Alternar tema" type="button"
                    aria-pressed="false">
                    <span class="theme-toggle-track" aria-hidden="true">
                        <span class="theme-toggle-thumb">
                            <svg class="sun-icon" width="14" height="14" viewBox="0 0 24 24" fill="none"
                                stroke="currentColor" stroke-width="2.5" stroke-linecap="round"
                                stroke-linejoin="round">
                                <circle cx="12" cy="12" r="4"></circle>
                                <path
                                    d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41">
                                </path>
                            </svg>
                            <svg class="moon-icon" width="14" height="14" viewBox="0 0 24 24" fill="none"
                                stroke="currentColor" stroke-width="2.5" stroke-linecap="round"
                                stroke-linejoin="round">
                                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                            </svg>
                        </span>
                    </span>
                </button>
            </div>
        `;
    }

    function buildHeader(header) {
        if (header.dataset.labReady === 'true') return;

        const backHref = header.getAttribute('data-back-href') || '/labs/';
        const backLabel = header.getAttribute('data-back-label') || 'Labs';
        const title = header.getAttribute('data-title') || document.title || 'Labs';
        const subtitle = header.getAttribute('data-subtitle');
        const logoMarkup = extractSlotMarkup(header, 'logo');
        const actionsMarkup = extractSlotMarkup(header, 'actions');
        const renderedLogo = logoMarkup
            ? (/<.+>/.test(logoMarkup) ? logoMarkup : `<div class="app-logo">${logoMarkup}</div>`)
            : `<h1 class="app-logo">${title}</h1>`;

        header.innerHTML = `
            <a href="${backHref}" class="back-link">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M19 12H5M12 19l-7-7 7-7"></path>
                </svg>
                <span>${backLabel}</span>
            </a>
            ${renderedLogo}
            <div class="header-actions">
                ${actionsMarkup}
                ${renderThemeToggle()}
            </div>
            ${subtitle ? `<p class="subtitle lab-shell-subtitle">${subtitle}</p>` : ''}
        `;

        header.querySelector('.back-link').setAttribute('aria-label', backLabel);
        const logo = header.querySelector('.app-logo');
        if (logo && !logo.matches('h1, [role="heading"]')) {
            logo.setAttribute('role', 'heading');
            logo.setAttribute('aria-level', '1');
        }

        if (header.hasAttribute('data-fullscreen') && document.fullscreenEnabled) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'lab-icon-btn';
            button.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path/></svg>';
            const sync = () => {
                const full = Boolean(document.fullscreenElement);
                button.setAttribute('aria-pressed', String(full));
                button.querySelector('path').setAttribute('d', full
                    ? 'M3 8h5V3M21 8h-5V3M8 21v-5H3M16 21v-5h5'
                    : 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5');
                button.title = full ? 'Sair da tela cheia' : 'Tela cheia';
                button.setAttribute('aria-label', button.title);
            };
            button.addEventListener('click', async () => {
                try {
                    if (document.fullscreenElement) await document.exitFullscreen();
                    else await html.requestFullscreen();
                } catch {
                    // O navegador pode cancelar a transição ao trocar de aba.
                    sync();
                }
            });
            document.addEventListener('fullscreenchange', sync);
            sync();
            header.querySelector('.header-actions').prepend(button);
        }
        header.dataset.labReady = 'true';
    }

    function buildFooter(footer) {
        if (footer.dataset.labReady === 'true') return;

        const homeHref = footer.getAttribute('data-home-href') || '/';
        const homeLabel = footer.getAttribute('data-home-label') || '← voltar para home';
        const extraMarkup = extractSlotMarkup(footer, 'extra');

        footer.innerHTML = `
            <a href="${homeHref}">${homeLabel}</a>
            ${extraMarkup}
        `;
        footer.dataset.labReady = 'true';
    }

    function initChrome() {
        document.querySelectorAll(HEADER_SELECTOR).forEach(buildHeader);
        document.querySelectorAll(FOOTER_SELECTOR).forEach(buildFooter);
    }

    function ensureThemeMeta() {
        let meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) {
            meta = document.createElement('meta');
            meta.name = 'theme-color';
            meta.content = '#fafbfc';
            document.head.appendChild(meta);
        }
        return meta;
    }

    function stripInlineIconStyles() {
        document.querySelectorAll('.sun-icon, .moon-icon').forEach((icon) => {
            icon.removeAttribute('style');
        });
    }

    function initToggle() {
        if (!window.ThemeManager) return;

        window.ThemeManager.initToggle({
            toggleSelector: '.theme-toggle',
            metaThemeSelector: ensureThemeMeta()
        });
        stripInlineIconStyles();
    }

    function ensureThemeCore() {
        if (window.ThemeManager) {
            initToggle();
            return;
        }

        const existingScript = document.querySelector('script[data-theme-core]');
        if (existingScript) {
            existingScript.addEventListener('load', initToggle, { once: true });
            return;
        }

        const script = document.createElement('script');
        script.src = THEME_CORE_URL;
        script.defer = true;
        script.dataset.themeCore = 'true';
        script.addEventListener('load', initToggle, { once: true });
        document.head.appendChild(script);
    }

    function ensureFavicon() {
        if (document.querySelector('link[rel="icon"], link[rel="shortcut icon"]')) return;
        const icon = document.createElement('link');
        icon.rel = 'icon';
        icon.href = '/favicon.ico';
        icon.sizes = 'any';
        document.head.appendChild(icon);
    }

    /* --- Áudio no Safari do iPhone ------------------------------------------
       Bloquear a tela, trocar de app ou receber uma ligação deixa o contexto em
       'interrupted', um estado que só existe no WebKit e do qual ele nem sempre
       volta sozinho. E o toque só libera áudio ao SOLTAR o dedo: um contexto
       criado no pointerdown nasce suspenso. Os dois casos voltam aqui, no próximo
       gesto. Um contexto que o próprio lab suspendeu (pausa, aba oculta) não é
       tocado. */
    const audioContexts = new Map();

    function wakeAudio() {
        for (const [ctx, started] of audioContexts) {
            if (ctx.state === 'interrupted' || (ctx.state === 'suspended' && !started)) {
                ctx.resume().catch(() => {});
            }
        }
    }

    function trackAudioContexts() {
        for (const name of ['AudioContext', 'webkitAudioContext']) {
            const Native = window[name];
            if (!Native) continue;
            window[name] = new Proxy(Native, {
                construct(target, args) {
                    const ctx = new target(...args);
                    const sync = () => {
                        if (ctx.state === 'closed') audioContexts.delete(ctx);
                        else if (ctx.state === 'running') audioContexts.set(ctx, true);
                    };
                    audioContexts.set(ctx, false);
                    ctx.addEventListener('statechange', sync);
                    sync();
                    return ctx;
                }
            });
        }
        for (const type of ['touchend', 'pointerup', 'click', 'keydown']) {
            window.addEventListener(type, wakeAudio, { capture: true, passive: true });
        }
        window.addEventListener('pageshow', wakeAudio);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeAudio(); });
    }

    /* --- LabAudio ----------------------------------------------------------
       Sintetizador mínimo compartilhado pelos labs: nenhum asset de áudio, só
       osciladores criados na hora. Existe aqui (e não em cada lab) porque a
       parte chata é sempre a mesma — política de autoplay, mudo persistido e o
       botão do header.

       O AudioContext só nasce no primeiro som pedido depois de um gesto do
       usuário; antes disso os navegadores recusam ou criam um contexto suspenso
       que nunca toca. */
    const AudioAPI = (function () {
        let ctx = null;
        let master = null;
        let noiseBuffer = null;
        let storageKey = 'labs:muted';
        let muted = false;
        let volume = 0.5;
        const listeners = new Set();

        function readMuted() {
            try {
                return localStorage.getItem(storageKey) === '1';
            } catch (err) {
                return false;
            }
        }

        function persist() {
            try {
                localStorage.setItem(storageKey, muted ? '1' : '0');
            } catch (err) {
                /* Storage can be unavailable in private browsing contexts. */
            }
        }

        function ensureContext() {
            if (muted) return null;
            if (!ctx) {
                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (!Ctx) return null;
                try { ctx = new Ctx({ latencyHint: 'interactive' }); }
                catch { ctx = new Ctx(); }
                master = ctx.createGain();
                master.gain.value = volume;
                master.connect(ctx.destination);
            }
            if (ctx.state !== 'running') ctx.resume().catch(() => {});
            return ctx;
        }

        // A panorâmica é opcional. Vozes centrais não alocam nós adicionais.
        function output(node, pan) {
            if (pan && ctx.createStereoPanner) {
                const panner = ctx.createStereoPanner();
                panner.pan.value = Math.max(-1, Math.min(1, pan));
                node.connect(panner).connect(master);
            } else node.connect(master);
        }

        function ramp() {
            if (!master) return;
            // Suaviza o corte para não introduzir clique no meio de uma onda.
            master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.006);
        }

        /* Uma nota. `slideTo` faz o glissando usado em power-ups e quedas;
           `delay` agenda sem setTimeout, então a sequência não desalinha se a
           thread principal engasgar. */
        function tone(options) {
            const audio = ensureContext();
            if (!audio) return;

            const {
                freq = 440,
                duration = 0.12,
                type = 'square',
                gain = 0.18,
                delay = 0,
                slideTo = null,
                attack = 0.006
            } = options || {};

            const start = audio.currentTime + delay;
            const osc = audio.createOscillator();
            const amp = audio.createGain();

            osc.type = type;
            osc.frequency.setValueAtTime(freq, start);
            if (slideTo && slideTo > 0) {
                osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
            }

            amp.gain.setValueAtTime(0.0001, start);
            amp.gain.linearRampToValueAtTime(gain, start + attack);
            amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

            osc.connect(amp);
            output(amp, options?.pan);
            osc.start(start);
            osc.stop(start + duration + 0.03);
        }

        /* Ruído branco filtrado: percussão, explosão, passo. */
        function noise(options) {
            const audio = ensureContext();
            if (!audio) return;

            const { duration = 0.18, gain = 0.12, delay = 0, filter = 1200, type = 'lowpass' } = options || {};
            const start = audio.currentTime + delay;
            // Sorteia um trecho por efeito. Golpes simultâneos compartilham as amostras,
            // mas cada voz tem início, filtro e envelope próprios.
            if (!noiseBuffer || noiseBuffer.duration < duration) {
                const frames = Math.ceil(audio.sampleRate * Math.max(1, duration));
                noiseBuffer = audio.createBuffer(1, frames, audio.sampleRate);
                const data = noiseBuffer.getChannelData(0);
                for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
            }
            const offset = Math.random() * Math.max(0, noiseBuffer.duration - duration);
            const src = audio.createBufferSource();
            src.buffer = noiseBuffer;

            const biquad = audio.createBiquadFilter();
            biquad.type = type;
            biquad.frequency.value = filter;

            const amp = audio.createGain();
            amp.gain.setValueAtTime(gain, start);
            amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);

            src.connect(biquad).connect(amp);
            output(amp, options?.pan);
            src.start(start, offset, duration);
            src.stop(start + duration + 0.02);
        }

        /* Arpejo: lista de frequências tocadas em passos regulares. */
        function sequence(freqs, options) {
            const { step = 0.07, duration = 0.1, type = 'square', gain = 0.16 } = options || {};
            freqs.forEach((freq, i) => tone({ freq, duration, type, gain, pan: options?.pan, delay: i * step }));
        }

        function setMuted(next) {
            muted = Boolean(next);
            persist();
            ramp();
            listeners.forEach(fn => fn(muted));
        }

        function configure(options) {
            if (options && options.storageKey) {
                storageKey = options.storageKey;
                muted = readMuted();
            }
            if (options && typeof options.volume === 'number') {
                volume = Math.max(0, Math.min(1, options.volume));
            }
            ramp();
            return AudioAPI;
        }

        /* Botão de mudo do header. Devolve o elemento para o lab posicionar. */
        function mountToggle(target) {
            const host = typeof target === 'string' ? document.querySelector(target) : target;
            if (!host) return null;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'lab-icon-btn';
            const ICON_ON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 10v4h3l4 3V7l-4 3H4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 010 7M18 6a8 8 0 010 12" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>';
            const ICON_OFF = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 10v4h3l4 3V7l-4 3H4z" fill="currentColor"/><path d="M18 9l-6 6M12 9l6 6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>';

            const sync = () => {
                btn.innerHTML = muted ? ICON_OFF : ICON_ON;
                btn.setAttribute('aria-pressed', String(muted));
                btn.setAttribute('aria-label', muted ? 'Ativar som' : 'Desativar som');
                btn.title = muted ? 'Ativar som' : 'Desativar som';
            };

            btn.addEventListener('click', () => {
                setMuted(!muted);
                if (!muted) tone({ freq: 880, duration: 0.07, gain: 0.14 });
            });

            listeners.add(sync);
            sync();
            host.appendChild(btn);
            return btn;
        }

        muted = readMuted();

        document.addEventListener('visibilitychange', () => {
            if (document.hidden && ctx?.state === 'running') {
                void ctx.suspend().catch(() => {});
            }
        });

        return Object.freeze({
            configure,
            tone,
            noise,
            sequence,
            mountToggle,
            setMuted,
            isMuted: () => muted,
            onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); }
        });
    })();

    /* --- Rede caiu, engine não veio ---------------------------------------
       Metade dos labs carrega Babylon ou three.js de CDN. Quando o CDN falha
       (rede ruim, bloqueio corporativo, offline) a página abre PRETA e sem uma
       palavra: o canvas fica lá, vazio, e o erro só aparece no console.

       Esta guarda transforma isso numa mensagem. Ela não tenta consertar nada
       — só explica o que houve e oferece recarregar. */
    const ENGINE_PROBES = [
        { host: 'cdn.babylonjs.com', global: 'BABYLON', label: 'Babylon.js' },
        { host: 'cdn.jsdelivr.net/npm/pixi.js', global: 'PIXI', label: 'PixiJS' }
    ];

    let engineNoticeShown = false;

    function showEngineNotice(label) {
        if (engineNoticeShown) return;
        engineNoticeShown = true;

        const notice = document.createElement('div');
        notice.className = 'lab-engine-notice';
        notice.setAttribute('role', 'alert');
        notice.innerHTML = `
            <div class="lab-engine-notice__card">
                <p class="lab-engine-notice__title">Não deu para carregar o ${label}</p>
                <p class="lab-engine-notice__text">
                    O navegador não conseguiu carregar os arquivos gráficos deste lab.
                    Verifique a conexão e tente novamente.
                </p>
                <div class="lab-engine-notice__actions">
                    <button type="button" class="lab-engine-notice__btn" data-engine-retry>Tentar de novo</button>
                    <a class="lab-engine-notice__link" href="/labs/">Voltar aos labs</a>
                </div>
            </div>
        `;
        notice.querySelector('[data-engine-retry]').addEventListener('click', () => location.reload());
        document.body.appendChild(notice);
    }

    /* Um lab só é cobrado pelo global se de fato pedir aquele script. */
    function checkEngines() {
        const html = Array.from(document.scripts).map(el => el.src || '').join(' ');
        for (const probe of ENGINE_PROBES) {
            if (html.includes(probe.host) && !window[probe.global]) {
                showEngineNotice(probe.label);
                return;
            }
        }
    }

    /* Scripts cuja falha realmente inviabiliza o lab. Um pacote de ícones que
       não carrega deixa a página feia, não quebrada — avisar ali seria alarme
       falso, então a lista é só de motores gráficos. */
    const CRITICAL_SCRIPT = /babylonjs|pixi\.js|\bthree(\.module)?\.js|three@/;

    function watchModuleFailures() {
        /* three.js entra por importmap dentro de <script type="module">: não há
           global para checar, e a falha de import não sobe como erro de janela.
           O evento `error` no próprio elemento do script sobe — mas só na fase
           de captura, porque não borbulha. */
        window.addEventListener('error', (event) => {
            const target = event.target;
            if (!target || target === window || target.tagName !== 'SCRIPT') return;

            const src = target.src || '';
            // Módulo local que falhou por causa do import de CDN conta; módulo
            // local com erro próprio, não — por isso o teste do importmap.
            const isEngineModule = target.type === 'module' && document.querySelector('script[type="importmap"]');
            if (isEngineModule || CRITICAL_SCRIPT.test(src)) {
                showEngineNotice('motor 3D');
            }
        }, true);
    }

    /* --- LabVisibility / LabRuntime ----------------------------------------
       Pausa loops e timers quando a aba fica oculta — evita GPU/CPU em
       background. Vários labs repetiam o mesmo visibilitychange; centralizar
       aqui deixa a adoção de uma linha. */
    const VisibilityAPI = (function () {
        const listeners = new Set();

        function notify() {
            listeners.forEach((fn) => {
                try {
                    fn(document.hidden);
                } catch (err) {
                    console.error(err);
                }
            });
        }

        document.addEventListener('visibilitychange', notify);

        function onChange(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        }

        return Object.freeze({
            isHidden: () => document.hidden,
            onChange,
            whenHidden: (fn) => onChange((hidden) => { if (hidden) fn(); }),
            whenVisible: (fn) => onChange((hidden) => { if (!hidden) fn(); })
        });
    })();

    const RuntimeAPI = (function () {
        /* Loop rAF com auto-pausa: wantsRun mantém intenção entre hide/show. */
        function createLoop(onFrame, options) {
            const autoPause = !options || options.autoPause !== false;
            let id = null;
            let wantsRun = false;
            let loggedError = false;
            const interval = options?.maxFps > 0 ? 1000 / options.maxFps : 0;
            let nextFrame = 0;

            function tick(now) {
                if (!wantsRun || document.hidden) {
                    id = null;
                    return;
                }
                // Mantém a fase em painéis de 90/120/144 Hz. O atraso de uma
                // aba oculta é descartado para não renderizar quadros em rajada.
                if (interval) {
                    if (now + 0.5 < nextFrame) {
                        id = requestAnimationFrame(tick);
                        return;
                    }
                    nextFrame = (now - nextFrame >= interval ? now : nextFrame) + interval;
                }
                // Uma exceção num quadro não pode matar o laço (o jogo congelaria
                // sem saída). Registra a primeira e segue no próximo quadro.
                try {
                    onFrame(now);
                } catch (err) {
                    if (!loggedError) {
                        loggedError = true;
                        console.error('[LabRuntime] erro no quadro:', err);
                    }
                }
                id = wantsRun && !document.hidden ? requestAnimationFrame(tick) : null;
            }

            function start() {
                wantsRun = true;
                if (document.hidden || id !== null) return;
                nextFrame = 0;
                id = requestAnimationFrame(tick);
            }

            function stop() {
                wantsRun = false;
                if (id !== null) {
                    cancelAnimationFrame(id);
                    id = null;
                }
            }

            let unbind = null;
            if (autoPause) {
                unbind = VisibilityAPI.onChange((hidden) => {
                    if (hidden) {
                        if (id !== null) {
                            cancelAnimationFrame(id);
                            id = null;
                        }
                    } else if (wantsRun) {
                        id = requestAnimationFrame(tick);
                    }
                });
            }

            return Object.freeze({
                start,
                stop,
                isRunning: () => wantsRun,
                destroy: () => {
                    stop();
                    if (unbind) unbind();
                }
            });
        }

        function bindBabylonLoop(engine, loopFn) {
            if (!engine || typeof loopFn !== 'function') return () => {};
            engine.runRenderLoop(loopFn);
            return VisibilityAPI.onChange((hidden) => {
                if (hidden) engine.stopRenderLoop();
                else engine.runRenderLoop(loopFn);
            });
        }

        function bindThreeLoop(renderer, loopFn) {
            if (!renderer || typeof loopFn !== 'function') return () => {};
            renderer.setAnimationLoop(loopFn);
            return VisibilityAPI.onChange((hidden) => {
                if (hidden) renderer.setAnimationLoop(null);
                else renderer.setAnimationLoop(loopFn);
            });
        }

        /* PixiJS: para o ticker na aba oculta (ou no pause do lab). Sem isto o
           canvas continua apresentando frames e o updateAmbient segue vivo. */
        function bindPixiTicker(app, options) {
            if (!app || !app.ticker) return () => {};
            const mode = options && options.onHidden === 'pause' ? 'pause' : 'stop';
            let resumeWhenVisible = false;
            return VisibilityAPI.onChange((hidden) => {
                if (hidden) {
                    resumeWhenVisible = Boolean(app.ticker.started);
                    if (mode === 'pause' && typeof app.ticker.pause === 'function') app.ticker.pause();
                    else app.ticker.stop();
                } else if (!resumeWhenVisible) {
                    return;
                } else if (mode === 'pause' && typeof app.ticker.resume === 'function') {
                    app.ticker.resume();
                } else {
                    app.ticker.start();
                }
            });
        }

        function debounceResize(fn, ms) {
            const delay = typeof ms === 'number' ? ms : 150;
            let timer = null;
            const run = () => {
                clearTimeout(timer);
                timer = setTimeout(fn, delay);
            };
            window.addEventListener('resize', run);
            if (window.visualViewport) window.visualViewport.addEventListener('resize', run);
            return () => {
                clearTimeout(timer);
                window.removeEventListener('resize', run);
                if (window.visualViewport) window.visualViewport.removeEventListener('resize', run);
            };
        }

        /* Intervalo que congela o relógio enquanto a aba está oculta.
           stop() é definitivo: voltar para a aba não rearma um timer pausado. */
        function createInterval(fn, ms) {
            let id = null;
            let active = false;

            function arm() {
                if (id !== null) {
                    clearInterval(id);
                    id = null;
                }
                if (!active || document.hidden) return;
                id = setInterval(fn, ms);
            }

            function start() {
                active = true;
                arm();
            }

            function stop() {
                active = false;
                if (id !== null) {
                    clearInterval(id);
                    id = null;
                }
            }

            const unbind = VisibilityAPI.onChange((hidden) => {
                if (hidden) {
                    if (id !== null) {
                        clearInterval(id);
                        id = null;
                    }
                } else {
                    arm();
                }
            });

            return Object.freeze({
                start,
                stop,
                destroy: () => {
                    stop();
                    unbind();
                }
            });
        }

        return Object.freeze({
            // Um canvas RGBA com 4 milhões de pixels ocupa ~16 MB por camada.
            // Evita multiplicar a área de monitores grandes pelo DPR ao quadrado.
            canvasRatio(limit = 2) {
                const area = Math.max(1, window.innerWidth * window.innerHeight);
                return Math.min(window.devicePixelRatio || 1, limit, Math.sqrt(4_000_000 / area));
            },
            createLoop,
            bindBabylonLoop,
            bindThreeLoop,
            bindPixiTicker,
            debounceResize,
            createInterval
        });
    })();

    /* Observa mudanças de data-theme sem cada lab montar seu MutationObserver. */
    const ThemeAPI = (function () {
        const listeners = new Set();
        let observing = false;

        function current() {
            return html.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        }

        function notify() {
            const theme = current();
            listeners.forEach((fn) => {
                try { fn(theme); } catch (err) { console.error(err); }
            });
        }

        function ensureObserver() {
            if (observing) return;
            observing = true;
            new MutationObserver(notify).observe(html, {
                attributes: true,
                attributeFilter: ['data-theme']
            });
        }

        function onChange(fn) {
            ensureObserver();
            listeners.add(fn);
            return () => listeners.delete(fn);
        }

        return Object.freeze({ current, onChange });
    })();

    function init() {
        ensureFavicon();
        initChrome();
        document.querySelectorAll('.menu-disclosure:not([data-ready])').forEach((panel) => {
            // Um único painel aberto por vez mantém o botão de jogar ao alcance.
            if (panel.closest('[data-scene]')) {
                panel.setAttribute('name', 'world-menu');
                panel.addEventListener('keydown', (event) => {
                    if (event.key !== 'Escape' || !panel.open || event.defaultPrevented) return;
                    event.preventDefault();
                    panel.open = false;
                    panel.querySelector('summary').focus();
                });
            } else panel.open = !matchMedia('(max-width: 768px), (max-height: 520px)').matches;
            panel.dataset.ready = 'true';
        });
        ensureThemeCore();
        // Depois do load: até lá o script do CDN teve sua chance de definir o global.
        if (document.readyState === 'complete') setTimeout(checkEngines, 400);
        else window.addEventListener('load', () => setTimeout(checkEngines, 400), { once: true });
    }

    applySavedTheme();
    /* Registrado já na avaliação do script, não no init: o `error` do
       <script type="module"> pode disparar antes do DOMContentLoaded, e um
       listener criado depois disso perderia o evento (acontecia quando um lab
       carregava este arquivo de forma síncrona). */
    watchModuleFailures();
    trackAudioContexts();

    window.LabShell = Object.freeze({ init, buildHeader, buildFooter });
    window.LabAudio = AudioAPI;
    window.LabVisibility = VisibilityAPI;
    window.LabRuntime = RuntimeAPI;
    window.LabTheme = ThemeAPI;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
