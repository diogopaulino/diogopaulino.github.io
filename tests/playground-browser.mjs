// Node 22+, sem dependências. Sirva a raiz e abra Chrome com um perfil de teste
// e --remote-debugging-port=9222. Execute: node tests/playground-browser.mjs
// LAB_URL e CHROME_URL permitem escolher outras portas. Slugs opcionais filtram o catálogo.
import assert from 'node:assert/strict';
import { createCapture } from './capture.mjs';
import { checkActionControls } from './action-controls.mjs';
import { checkTools } from './tool-controls.mjs';
import { checkGameSettings } from './game-settings.mjs';
import { readdir, stat } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const origin = process.env.LAB_URL || 'http://localhost:8000';
const chrome = process.env.CHROME_URL || 'http://localhost:9222';
// Vários testes WebGL em paralelo com renderização por CPU podem atrasar
// as respostas do Chrome. O prazo padrão permanece em 30 s.
const commandTimeout = Number(process.env.CHROME_TIMEOUT_MS) || 30000;
const mode = process.env.CAPTURE ? process.env.CAPTURE_MODE || 'entry' : 'entry';
assert.ok(['entry', 'scene', 'tablet'].includes(mode), 'CAPTURE_MODE inválido');
const viewports = mode === 'scene' ? [[1280, 800]] : mode === 'tablet' ? [[820, 1180]] : [[375, 667], [390, 844], [667, 375], [1280, 800]];
const adventures = ['jornada-do-anel', 'joao-e-o-pe-de-feijao', 'menina-da-lanterna'];
const touchTargets = {
    'game-boy': ['header button.acao, #som button', 4],
    tamagotchi: ['.side-key, .bottom-key', 5],
    lander: ['#btnNewGame, #btnPause', 2],
    minesweeper: ['#noguess-toggle', 1]
};

// offsetWidth não inclui pseudo-elementos, escala do console ou sobreposições.
// Meça dois segmentos contínuos que passam pelo centro de cada tecla. No
// direcional, por exemplo, o alvo cresce para fora e não em direção ao centro.
function measureTargets(selector) {
    return Array.from(document.querySelectorAll(selector), button => {
        const box = button.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        function hits(px, py) {
            const at = document.elementFromPoint(px, py);
            return at && (button.contains(at) || at.closest('label')?.control === button);
        }
        function span(dx, dy) {
            if (!hits(x, y)) return 0;
            let length = 1;
            for (const sign of [-1, 1]) {
                for (let i = 1; i < 44 && hits(x + sign * i * dx, y + sign * i * dy); i++) length++;
            }
            return length;
        }
        return [button.id || button.className, span(1, 0), span(0, 1)];
    });
}
const root = new URL('../labs/', import.meta.url);
const pages = [];
for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.isDirectory() && await stat(new URL(entry.name + '/index.html', root)).catch(() => null)) {
        pages.push('/labs/' + entry.name + '/');
    }
}
const filters = process.argv.slice(2);
const paths = filters.length ? filters.map(slug => {
    if (slug === 'home') return '/';
    if (slug === 'galeria') return '/labs/';
    const path = '/labs/' + slug + '/';
    assert.ok(pages.includes(path), 'Lab desconhecido: ' + slug);
    return path;
}) : mode === 'scene' ? pages : ['/', '/labs/', ...pages];

async function checkControls(path, evaluate, reload) {
    async function waitFor(expression, attempts = 240) {
        for (let attempt = 0; attempt < attempts; attempt++) {
            if (await evaluate(expression)) return;
            await delay(125);
        }
        assert.fail('Controle não chegou ao estado esperado: ' + expression);
    }
    if (await evaluate("!!document.querySelector('.overlay[data-scene] #startButton')")) {
        await waitFor("document.querySelector('.overlay[data-scene] #startButton')?.offsetWidth");
        const menu = await evaluate(`(() => {
            const scene = document.querySelector('.overlay[data-scene]');
            const guides = [...scene.querySelectorAll('.menu-disclosure')];
            const chapters = scene.querySelector('#chapterList');
            const results = [];
            for (const guide of guides) {
                guide.querySelector('summary').click();
                results.push(guide.open && scene.querySelectorAll('details[open]').length === 1);
            }
            for (const guide of guides) guide.open = false;
            return { panels: results, selected: chapters ? chapters.querySelectorAll('[aria-pressed="true"]').length : null };
        })()`);
        assert.ok(menu.panels.length && menu.panels.every(Boolean), path + ' painéis do menu');
        if (menu.selected !== null) assert.equal(menu.selected, 1, path + ' capítulo atual');
    }
    if (path === '/labs/aurora-flow/') {
        assert.ok(await evaluate(`(() => {
            const scenes = [...document.querySelectorAll('#sceneRail [data-scene]')];
            return scenes.length > 1 && scenes.every(btn => {
                btn.click();
                return btn.ariaSelected === 'true' && scenes.filter(b => b.ariaSelected === 'true').length === 1;
            });
        })()`));
    }
    await checkGameSettings(evaluate, reload, waitFor);
    const lab = path.split('/')[2];
    if (lab === 'game-boy') await waitFor("Boolean(window.gameBoy)");
    await checkTools(lab, evaluate, waitFor, reload);
    if (lab === 'castelo-estelar') {
        await waitFor("document.querySelector('#exploreStart')?.offsetWidth");
        const supported = await evaluate(`(() => {
            const canvas = document.querySelector('#scene');
            const gl = canvas.getContext('webgl2');
            const ext = gl?.getExtension('WEBGL_lose_context');
            if (!ext) return false;
            window.restoreScene = () => ext.restoreContext();
            ext.loseContext();
            return true;
        })()`);
        if (supported) {
            await waitFor("document.querySelector('#scene').ariaBusy === 'true'");
            await evaluate("window.restoreScene()");
            await waitFor("!document.querySelector('#scene').ariaBusy && !document.querySelector('#scene').getContext('webgl2').isContextLost()");
            await evaluate("document.querySelector('#exploreStart').click()");
            // O erro de framebuffer do contexto antigo só aparecia ao trocar de resolução.
            await evaluate(`new Promise(resolve => {
                document.querySelector('#scene').style.width = '95%';
                requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)));
            })`);
            assert.equal(await evaluate("document.querySelector('#scene').getContext('webgl2').getError()"), 0);
            await evaluate("document.querySelector('#scene').style.removeProperty('width')");
        } else console.warn('WEBGL_lose_context indisponível, recuperação sem teste.');
    }
    if (lab === 'videogame') {
        const input = value => evaluate(`document.querySelector('#game-search').value = ${JSON.stringify(value)};
            document.querySelector('#game-search').dispatchEvent(new Event('input'))`);
        await waitFor("document.querySelector('.game-card img[src]')");
        await waitFor("document.querySelector('.game-card img').naturalWidth > 0");
        assert.ok(await evaluate("document.querySelector('.game-card:last-of-type img[data-cover]')"));
        assert.ok(await evaluate(`(() => {
            const img = document.querySelector('.game-card img');
            return img.src === gamesCatalog[0].cover && img.nextElementSibling.hidden
                && document.querySelectorAll('.game-card').length === gamesCatalog.length;
        })()`));
        await input('Turrican');
        await waitFor(`document.querySelector('[data-id="turri.zip"] img')?.naturalWidth > 0`);
        await input('Fido Dido');
        await waitFor(`document.querySelector('[data-id="fido.zip"] .cover-placeholder')?.offsetWidth > 0`);
        assert.ok(await evaluate(`!document.querySelector('[data-id="fido.zip"] img').hasAttribute('src')`));
        await input('zzzzxxyy');
        await waitFor("!document.querySelector('.empty-games').hidden");
        const last = await evaluate("document.querySelector('.game-card:last-of-type .game-title').textContent");
        await input(last);
        await waitFor("document.querySelector('.game-card:last-of-type img')?.naturalWidth > 0");
        assert.ok(await evaluate("document.querySelector('.game-card:last-of-type img').src === gamesCatalog.at(-1).cover"));
        await input('');
        await waitFor("!document.querySelector('.game-card[hidden]')");
    }
    if (path === '/') {
        await waitFor("document.querySelector('#profile-pic img')?.naturalWidth > 0");
        assert.deepEqual(await evaluate("[...document.querySelectorAll('main a[href^=\"/labs/\"]')].map(a => a.pathname)"), ['/labs/']);
        const theme = await evaluate("document.documentElement.dataset.theme");
        await evaluate("document.querySelector('.theme-toggle').click()");
        assert.notEqual(await evaluate("document.documentElement.dataset.theme"), theme);
        await evaluate("document.querySelector('.theme-toggle').click()");
        assert.equal(await evaluate("document.documentElement.dataset.theme"), theme);
        await evaluate("document.querySelector('#profile-pic').click()");
        assert.ok(await evaluate("!!document.querySelector('#labs-easter-egg.revealed a[href=\"/labs/\"]')"));
    }
    if (path === '/labs/') {
        assert.ok(await evaluate("!performance.getEntriesByType('resource').some(e => e.name.includes('/previews/full/'))"));
        if (process.env.CHECK_RENDER === '1') {
            console.log('Renderização', await evaluate("import('/tests/render-pipeline.mjs').then(m => m.checkRender())"));
        }
        if (process.env.CHECK_IMAGES === '1') {
            const { checkAssets } = await import('./visual-assets.mjs');
            await checkAssets(evaluate);
        }
        const visibleCards = "[...document.querySelectorAll('#projectsGrid .project-card:not([hidden])')]";
        assert.equal(await evaluate(visibleCards + '.length'), pages.length);
        // Todo card tem a mesma largura, com o título embaixo da imagem, em qualquer posição da grade.
        assert.ok(await evaluate(`(() => {
            const box = element => element.getBoundingClientRect();
            const cards = ${visibleCards};
            return cards.every(card => Math.abs(box(card).width - box(cards[0]).width) < 1
                && box(card.querySelector('h3')).top >= box(card.querySelector('.lab-preview')).bottom);
        })()`));
        await evaluate(`document.querySelector('[data-filter="music"]').click();
            document.getElementById('labsSearch').value = 'Piáno';
            document.getElementById('labsSearch').dispatchEvent(new Event('input'))`);
        assert.deepEqual(await evaluate(visibleCards + '.map(card => card.pathname)'), ['/labs/piano/']);
        assert.equal(await evaluate("new URL(location.href).searchParams.get('grupo')"), 'music');
        assert.equal(await evaluate("new URL(location.href).searchParams.get('q')"), 'Piáno');
        await reload();
        assert.deepEqual(await evaluate(visibleCards + '.map(card => card.pathname)'), ['/labs/piano/']);
        assert.equal(await evaluate("document.querySelector('[data-filter=music]').ariaPressed"), 'true');
        await evaluate("document.querySelector('#showPreviews').click()");
        assert.ok(await evaluate("document.querySelector('#preview').open && document.querySelector('#nextLab').disabled"));
        assert.equal(await evaluate("document.querySelector('#openLab').pathname"), '/labs/piano/');
        await evaluate("document.querySelector('#closePreview').click()");
        await waitFor("document.activeElement.id === 'showPreviews'");
        await evaluate(`document.getElementById('labsSearch').value = 'xyz-inexistente';
            document.getElementById('labsSearch').dispatchEvent(new Event('input'))`);
        assert.ok(await evaluate("!document.getElementById('emptyResults').hidden && document.querySelector('#showPreviews').disabled"));
        await evaluate("document.getElementById('resetFilters').click()");
        assert.equal(await evaluate(visibleCards + '.length'), pages.length);
        await evaluate(`document.querySelector('[data-filter="3d"]').click();
            document.querySelector('#labsSearch').value = 'orla santos';
            document.querySelector('#labsSearch').dispatchEvent(new Event('input'));
            document.querySelector('#listMode').click()`);
        assert.deepEqual(await evaluate(visibleCards + '.map(card => card.pathname)'), ['/labs/santos-orla-3d/']);
        const compact = await evaluate("document.querySelector('#listMode').ariaPressed");
        await reload();
        assert.equal(await evaluate("document.querySelector('#projectsGrid').classList.contains('compact')"), compact === 'true');
        await evaluate("document.querySelector('#listMode').click(); document.querySelector('#resetFilters').click()");
        const previews = await evaluate(`(async () => {
            const image = document.querySelector('#previewImage');
            const paths = [];
            document.querySelector('#showPreviews').click();
            for (const card of document.querySelectorAll('.project-card')) {
                await image.decode();
                if (!image.alt || image.naturalWidth !== 1280 || image.naturalHeight !== 800) throw Error(image.src);
                const link = document.querySelector('#openLab');
                const version = new URL(card.querySelector('img').src).search;
                const full = '/labs/previews/full/' + card.pathname.split('/')[2] + '.jpg' + version;
                if (link.href !== card.href || image.src !== location.origin + full) throw Error(link.href);
                paths.push(link.pathname);
                document.querySelector('#nextLab').click();
            }
            const jump = document.querySelector('#jumpLab');
            jump.value = String(paths.length - 2);
            jump.dispatchEvent(new Event('change'));
            await image.decode();
            if (document.querySelector('#openLab').pathname !== paths.at(-2)) throw Error('Seleção de prévia');
            const card = document.querySelector('.project-card[href="' + paths[0] + '"]');
            jump.value = '0';
            jump.dispatchEvent(new Event('change'));
            await image.decode();
            image.dispatchEvent(new Event('error'));
            await image.decode();
            if (image.alt !== card.querySelector('.lab-preview').alt) throw Error('Texto da miniatura em caso de falha');
            document.querySelector('#closePreview').click();
            return paths.sort();
        })()`);
        assert.deepEqual(previews, [...pages].sort());
    }
    if (lab === 'image-editor') {
        assert.ok(await evaluate("document.getElementById('controlsArea').inert"));
        assert.deepEqual(await evaluate(`(() => {
            const current = () => [...document.querySelectorAll('.sample-item')]
                .filter(b => b.offsetWidth).map(b => b.dataset.sample.split('/').pop());
            document.querySelector('[data-gallery=art]').click();
            const art = current();
            document.querySelector('[data-gallery=photos]').click();
            return [art.length, ...current()];
        })()`), [4, 'monarca.jpg', 'chuva.jpg', 'canyon.jpg', 'manhattan.jpg']);
        await evaluate("document.querySelector('.sample-item').click()");
        await waitFor("!document.getElementById('controlsArea').inert");
        assert.ok(await evaluate(`(() => {
            const slider = document.querySelector('#exposure');
            slider.value = slider.max;
            for (const type of ['input','change']) slider.dispatchEvent(new Event(type));
            const reset = slider.closest('.slider-group').querySelector('.reset-one');
            if (reset.hidden) return false;
            reset.click();
            return reset.hidden && slider.value === slider.dataset.default && document.activeElement === slider;
        })()`));
        await waitFor("document.querySelector('#tone-mean').textContent.startsWith('Média ')");
        assert.ok(await evaluate(`(() => {
            const sliders = () => ['exposure', 'contrast'].map(id => document.getElementById(id).value).join('/');
            const before = sliders();
            document.querySelector('#balance').click();
            const adjusted = sliders();
            document.querySelector('#undoBtn').click();
            return before !== adjusted && sliders() === before;
        })()`));
        // Clique com ponteiro em Cortar e Enter aplica o corte. Pelo teclado, Enter fica com o botão.
        assert.deepEqual(await evaluate(`(() => {
            const tab = document.querySelector('[data-tab=crop]');
            const overlay = document.querySelector('#cropOverlay');
            const enter = () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
            const applied = [1, 0].map(detail => {
                tab.focus();
                tab.dispatchEvent(new MouseEvent('click', { detail, bubbles: true }));
                enter();
                const closed = document.querySelector('[data-tab=adjust]').classList.contains('active');
                document.querySelector('#cropApplyBtn').click();
                return closed;
            });
            return applied;
        })()`), [true, false]);
        await evaluate("document.getElementById('changeImageBtn').click()");
        assert.ok(await evaluate("document.getElementById('controlsArea').inert"));
    }
    if (lab === 'jungle-run') {
        await waitFor("window.__lab?.screen === 'menu'");
        await evaluate("document.querySelector('[data-mode=normal]').click()");
        await evaluate("document.querySelector('#startBtn').click()");
        await waitFor("__lab.screen === 'playing'");
        const walk = rooms => evaluate(`import('/tests/runner-controls.mjs').then(m => m.jungleTrail(__lab, ${rooms}))`);
        const trail = await walk(8);
        assert.deepEqual([trail.room, trail.count, trail.lives], [8, 1, 3]);
        await evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }))");
        await waitFor("__lab.screen === 'pause'");
        assert.equal(await evaluate("document.querySelector('#mapSeen').textContent"), '9');
        await evaluate("document.querySelector('#quitBtn').click()");
        // A expedição salva sobrevive à recarga e volta na mesma tela.
        await reload();
        await waitFor("window.__lab?.screen === 'menu'");
        assert.match(await evaluate("document.querySelector('#resumeSaveBtn').textContent"), /^Continuar: 1\/32/);
        await evaluate("document.querySelector('#resumeSaveBtn').click()");
        await waitFor("__lab.screen === 'playing' && __lab.game.pose === 'ground'");
        assert.deepEqual(await evaluate('[__lab.game.room.index, __lab.game.count, __lab.game.mode]'), [8, 1, 'normal']);
        await evaluate('__lab.game.time = 1');
        await waitFor("__lab.screen === 'over'");
        assert.equal(await evaluate("document.querySelector('#overTreasures').textContent"), '1/32');
        await waitFor("(document.querySelector('#menuBtn').click(), __lab.screen === 'menu')");
        assert.ok(await evaluate("document.querySelector('#resumeSaveBtn').hidden"));
    }
    if (lab === 'duo-lang') {
        await evaluate("localStorage.removeItem('talk-data-v1')");
        await reload();
        // Cinco idiomas; o inglês tem um cartão por país.
        const cards = await evaluate("Array.from(document.querySelectorAll('.language-card'), b => [b.dataset.lang, b.dataset.accent || ''])");
        assert.equal(new Set(cards.map(([language]) => language)).size, 5);
        assert.equal(cards.length, 6);
        const controls = "import('/tests/lesson-controls.mjs')";
        const levels = ['basico', 'intermediario', 'expert'];
        for (const [index, [language, accent]] of cards.entries()) {
            await evaluate(`document.querySelector('.language-card[data-lang="${language}"]${accent && `[data-accent="${accent}"]`}').click()`);
            // O inglês britânico divide o progresso com o americano e abre direto na trilha. Idioma
            // novo pergunta o nível, e a resposta já começa a história.
            if (accent === 'gb') await waitFor("__lab.screen === 'trail'");
            else {
                assert.equal(await evaluate('__lab.screen'), 'home', language);
                await evaluate(`document.querySelector('#levels [data-level=${levels[index % 3]}]').click()`);
                // O Básico abre com o prólogo; os outros níveis, com a primeira aula.
                await waitFor("['story', 'lesson'].includes(__lab.screen)");
                await waitFor(`(__lab.screen === 'story' && ${controls}.then(m => m.advanceStory()), __lab.screen === 'lesson' && ${controls}.then(m => m.answerExercise()), __lab.screen === 'result')`);
                await evaluate("document.querySelector('#continue').click()");
                await waitFor("__lab.screen === 'trail'");
            }
            if (accent) assert.equal(await evaluate('document.body.dataset.accent'), accent);
            await evaluate("(document.querySelector('.step.now') || document.querySelector('.step.lesson')).click()");
            for (let question = 0; question < 40; question++) {
                if (await evaluate("__lab.screen === 'result'")) break;
                await evaluate(`${controls}.then(m => m.answerExercise())`);
            }
            assert.equal(await evaluate('__lab.screen'), 'result', language);
            await evaluate("document.querySelector('#continue').click()");
            await waitFor("__lab.screen === 'trail'");
            // Passar na prova libera a unidade inteira.
            await evaluate("document.querySelector('.step.test').click()");
            await waitFor(`(__lab.screen === 'lesson' && ${controls}.then(m => m.answerExercise()), __lab.screen === 'result')`);
            await evaluate("document.querySelector('#continue').click()");
            await waitFor("__lab.screen === 'trail'");
            assert.ok(await evaluate("__lab.path().units[0].learned"), language);
            await evaluate("document.querySelector('#btn-back-lang').click()");
            await waitFor("__lab.screen === 'home'");
            assert.ok(await evaluate("!document.querySelector('#practice-again').hidden"));
        }
        // A próxima visita lembra do idioma e do nível.
        const last = cards.at(-1)[0];
        const level = levels[(cards.length - 1) % 3];
        await reload();
        assert.equal(await evaluate("document.querySelector('#practice-again').dataset.lang"), last);
        assert.equal(await evaluate("document.querySelector('#levels [aria-pressed=true]').dataset.level"), level);
    }
    if (lab === 'calculator') {
        // Modo simples: teclado único (#keypad) e display com a expressão (#display-main).
        // Também prova a precedência: 2 + 3 × 4 = 14 (não 20).
        const result = await evaluate(`(() => {
            document.querySelector('.mode-btn[data-mode="calculator"]').click();
            const keys = [...document.querySelectorAll('#keypad button.btn')].filter(k => k.offsetWidth);
            const press = (labels) => {
                for (const label of labels) keys.find(k => k.textContent.trim() === label).click();
                return document.querySelector('#display-main').textContent;
            };
            press(['AC', '9', '×']);
            const op = document.querySelector('#keypad .pending')?.dataset.op;
            return [op, press(['7', '=']), press(['AC', '2', '+', '3', '×', '4', '=']), !!document.querySelector('#keypad .pending')];
        })()`);
        assert.deepEqual(result, ['*', '63', '14', false]);
        assert.equal(await evaluate(`(() => {
            const key = value => document.dispatchEvent(new KeyboardEvent('keydown', { key: value }));
            key('+');
            document.querySelector('#recall').click();
            key('Enter');
            return document.querySelector('#display-main').textContent;
        })()`), '28');
        await evaluate("document.getElementById('btn-history').click()");
        assert.ok(await evaluate("document.getElementById('btn-history-copy').offsetWidth >= 44"));
    }
    if (lab === 'minesweeper') {
        const endings = await evaluate("import('/tests/board-controls.mjs').then(m => m.minefield())");
        assert.deepEqual(endings, ['#lost', '#won']);
    }
    if (lab === 'xadrez') {
        await waitFor("document.querySelector('#startButton').offsetWidth");
        await evaluate("import('/tests/board-controls.mjs').then(m => m.chessMatch())");
        await waitFor("!document.querySelector('#resultOverlay').hidden");
        // Mate do louco no modo local: o selo diz "Xeque-mate" e o título, quem venceu.
        assert.match(await evaluate("document.querySelector('#resultKicker').textContent"), /Xeque-mate/);
        assert.equal(await evaluate("document.querySelector('#resultTitle').textContent"), 'Pretas vencem');
        await evaluate("document.querySelector('#resultAgain').click()");
        await waitFor("document.body.dataset.state === 'play'");
    }
    if (lab === 'rastro-vermelho') {
        await waitFor("window.__rastro?.state === 'menu'");
        await evaluate("const start = __rastro.ui.newButton; (start.offsetWidth ? start : __rastro.ui.startButton).click()");
        await evaluate("import('/tests/trail-controls.mjs').then(m => { window.ride = m.trailControls(__rastro); })");
        let journey;
        for (let batch = 0; batch < 160; batch++) {
            journey = await evaluate('window.ride()');
            if (journey.state !== 'play') break;
        }
        assert.equal(journey.stage, 6, JSON.stringify(journey));
        assert.equal(journey.kills, 7);
        assert.ok(journey.jumps >= 12, 'O cavalo deve saltar os troncos e as cercas da trilha: ' + journey.jumps);
        assert.equal(journey.state, 'end');
        await evaluate('__rastro.ui.retryButton.click()');
        await waitFor("__rastro.state === 'play'");
        await evaluate('__rastro.ui.pauseButton.click()');
        await waitFor("__rastro.state === 'pause'");
        const paused = await evaluate(`(() => {
            const game = __rastro;
            game.step();
            const { time, elapsed } = game;
            const { frame } = game.renderer.info.render;
            game.step();
            return time === game.time && elapsed === game.elapsed && frame === game.renderer.info.render.frame;
        })()`);
        assert.ok(paused, 'A pausa deve congelar a cena e o relógio da partida');
        await evaluate('__rastro.ui.resumeButton.click()');
        await waitFor("__rastro.state === 'play'");
    }
    if (lab === 'rock-kombat') {
        assert.ok(await evaluate("import('/tests/fight-controls.mjs').then(m => m.checkCombat())"));
        assert.ok(await evaluate("import('/tests/fight-controls.mjs').then(m => m.checkModes())"));
        await evaluate(`document.querySelector('#enter-button').click();
            document.querySelectorAll('.roster-portrait')[0].click();
            document.querySelector('[data-pick="cpu"]').click();
            document.querySelectorAll('.roster-portrait')[1].click();
            document.querySelector('[data-difficulty="easy"]').click();
            document.querySelector('#fight-button').click();`);
        await waitFor("!document.querySelector('#versus-start').disabled");
        await evaluate("document.querySelector('#versus-start').click()");
        await waitFor("window.__lab.match?.phase === 'intro' || window.__lab.match?.phase === 'fight'");
        const fight = await evaluate("import('/tests/fight-controls.mjs').then(m => m.fightRounds())");
        assert.deepEqual(fight, { hits: true, phase: 'complete', wins: 2 });
        await waitFor("document.querySelector('#results-screen').classList.contains('is-active')");
        assert.match(await evaluate("document.querySelector('#result-score').textContent"), /KURT [0-2] × [0-2] AXL/);
        await evaluate("document.querySelector('#rematch-button').click()");
        await waitFor("window.__lab.match.round === 1 && document.querySelector('#arena-screen').classList.contains('is-active')");
    }
    if (lab === 'lander') {
        await evaluate("document.querySelector('#btnStart').click()");
        for (let level = 1; level <= 3; level++) {
            const flight = await evaluate("import('/tests/lander-controls.mjs').then(m => m.flyMission())");
            assert.equal(flight.state, 'LANDED');
            assert.equal(flight.level, level);
            assert.ok(flight.score > 0);
            await evaluate("document.querySelector('#btnContinue').click()");
        }
    }
    if (lab === 'jurassic') {
        const pronta = tela => waitFor(`document.querySelector('#app').dataset.pronta === '${tela}' && !document.querySelector('#veu').classList.contains('ativo')`);
        await evaluate("document.querySelector('.pular')?.click()");
        for (const rota of ['animal/trex', 'bercario', 'pegadas', 'museu', 'tempo', 'impacto', 'safari']) {
            await evaluate(`location.hash = '#/${rota}'`);
            await pronta(rota.split('/')[0]);
        }
        await waitFor("document.querySelector('.obturador')");
        await evaluate("document.querySelector('.obturador').click()");
        await waitFor("document.querySelector('.revelada:not([hidden]) b')?.textContent.includes('pontos')");
    }
    if (lab === 'nina') {
        await waitFor("window.__lab?.game.state === 'menu'");
        await evaluate("document.querySelector('#startButton').click()");
        await evaluate("import('/tests/valley-controls.mjs').then(m => { window.walkValley = m.valleyControls(__lab.game); })");
        let result;
        for (let batch = 0; batch < 300; batch++) {
            result = await evaluate('window.walkValley()');
            if (result.won) break;
        }
        assert.equal(result.home, 7, JSON.stringify(result));
        await waitFor("window.__lab.game.state === 'victory'");
        await evaluate("document.querySelector('#victoryMenuButton').click()");
        await waitFor("window.__lab.game.state === 'menu'");
    }
    if (lab === 'river-knight') {
        await waitFor("window.__lab?.game.state === 'menu'");
        await evaluate("document.querySelector('#difficultyOptions button').click()");
        await evaluate("document.querySelector('#startButton').click()");
        await evaluate("import('/tests/runner-controls.mjs').then(async m => { window.sail = await m.riverControls(__lab.game); })");
        let state;
        for (let batch = 0; batch < 240; batch++) {
            state = await evaluate('window.sail()');
            if (state === 'victory') break;
            if (state === 'gameover') await evaluate("document.querySelector('#retryButton').click()");
            await delay(40);
        }
        assert.equal(state, 'victory');
        await evaluate("document.querySelector('#victoryMenuButton').click()");
        await waitFor("window.__lab.game.state === 'menu'");
    }
    if (adventures.includes(lab)) {
        await waitFor("window.__lab?.game.state === 'menu'");
        // Mesmo perfil de uma execução interrompida pode oferecer "Continuar".
        if (lab === 'jornada-do-anel') await evaluate("document.querySelector('#chapterList button').click()");
        await evaluate("document.querySelector('#startButton').click()");
        await waitFor("window.__lab.game.state !== 'menu'");
        // A jornada só monta o primeiro cenário depois da transição de abertura.
        if (lab === 'jornada-do-anel') await waitFor("window.__lab.game.chapter?.id === 'battle'");
        await evaluate(`import('/tests/adventure-controls.mjs').then(({ adventureControls }) => {
            window.playBatch = adventureControls(${JSON.stringify(lab)}, window.__lab.game);
        })`);
        const chapters = new Set();
        let result;
        // O intervalo inclui a montagem dos cenários no WebGL por software.
        // Mantém o mesmo orçamento de 160 consultas por capítulo.
        const maxBatches = 160 * (lab === 'jornada-do-anel' ? 17 : 5);
        for (let batch = 0; batch < maxBatches; batch++) {
            result = await evaluate('window.playBatch()');
            chapters.add(result.chapter);
            if (result.state === 'defeat') await evaluate("document.querySelector('#retryButton').click()");
            if (result.state === 'victory') break;
            await delay(100);
        }
        assert.equal(result.state, 'victory', result.destination);
        if (lab === 'jornada-do-anel') {
            assert.deepEqual([...chapters], ['battle', 'shire', 'forest', 'town', 'ruins', 'ford', 'vale', 'pass',
                'lake', 'balin', 'mines', 'bridge', 'grove', 'river', 'summit', 'ambush', 'lurtz']);
        } else assert.equal(chapters.size, 5);
        await evaluate("document.querySelector('#victoryMenuButton').click()");
        await waitFor("window.__lab.game.state === 'menu'");
    }
    if (lab === 'guerreiro-castelo') {
        await waitFor("document.querySelector('#loadingOverlay').hidden");
        await evaluate(`document.querySelector('#menuOverlay [data-set-mode="easy"]').click()`);
        await evaluate("document.querySelector('#btnNewGame').click()");
        await evaluate("import('/tests/castle-controls.mjs').then(m => { window.playStory = m.castleControls(__lab.game); })");
        let story;
        const started = Date.now();
        while (Date.now() - started < 240000) {
            story = await evaluate('window.playStory()');
            if (story.done) break;
            await delay(20);
        }
        assert.ok(story.done, 'História parada em ' + story.stage + '/' + story.quest);
        for (const quest of ['steer_rock', 'reach_castle', 'find_camila', 'free_camila', 'reach_ship', 'take_helm']) {
            assert.ok(story.quests.includes(quest), 'Faltou o objetivo ' + quest);
        }
        assert.ok(story.stars > 50, 'Poucas estrelas: ' + story.stars);
        await evaluate("document.querySelector('#btnEndMenu').click()");
        await waitFor("document.querySelector('#btnNewGame').offsetWidth && !document.querySelector('#menuOverlay').hidden");
    }
    if (path === '/labs/universo/') {
        const maps = `performance.getEntriesByType('resource').filter(e =>
            ['earth', 'earth-r', 'earth-night', 'clouds', 'moon'].some(id => e.name.endsWith('/universo/assets/' + id + '.webp')))`;
        await waitFor("document.querySelector('[data-go=terra]')");
        assert.equal(await evaluate(maps + '.length'), 0, 'Mapas carregados antes de visitar a Terra');
        await evaluate("document.querySelector('[data-go=terra]').click()");
        await waitFor("document.querySelector('#card h2')?.textContent === 'Terra' && location.hash === '#terra'");
        await waitFor(maps + '.filter(e => e.decodedBodySize > 0).length >= 5');
        await evaluate("document.querySelector('#whatBtn').click()");
        assert.ok(await evaluate("!document.querySelector('#what').hidden && document.querySelectorAll('[data-what]').length === 5"));
        await evaluate("document.querySelector('[data-what=sem-sol]').click()");
        assert.ok(await evaluate("document.querySelector('#what').hidden && document.querySelector('#card').hidden"));
        await waitFor("/^0 de 8/.test(document.querySelector('#statusText').textContent)");
        await evaluate("document.querySelector('#restore').click()");
        await waitFor("document.querySelector('#status').hidden");
        await evaluate("location.hash = '#saturno'; location.reload()");
        await waitFor("document.querySelector('#card h2')?.textContent === 'Saturno' && !document.querySelector('#loading')");
    }
    if (path === '/labs/poker/') {
        await waitFor("document.querySelector('#intro').open");
        await evaluate("document.querySelector('#btnAcademyIntro').click()");
        assert.ok(await evaluate("document.querySelector('#academyPanel').open"));
        await evaluate("document.querySelector('#nextLesson').click()");
        assert.match(await evaluate("document.querySelector('#lessonProgress').textContent"), /^2 \//);
        await evaluate("document.querySelector('#modePlay').click()");
        await waitFor("document.querySelector('#handNumber').textContent === 'Mão #1'");
        await waitFor("!!document.querySelector('[data-action=call]:not(:disabled), [data-action=check]:not(:disabled)')");
        // Tudo na primeira dobra: sem rolagem, com texto legível e botões ao alcance do dedo.
        assert.deepEqual(await evaluate(`(() => {
            const seen = [...document.querySelectorAll('.game :is(.seat, .seat-act, .pot, .hand-name, .meter, .status, .hint, .act, .tool, .back-link)')]
                .filter(el => el.offsetWidth && !el.closest('dialog'));
            const box = el => el.getBoundingClientRect();
            return {
                scroll: document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth,
                small: seen.filter(el => parseFloat(getComputedStyle(el).fontSize) < 16).map(el => el.className),
                outside: seen.filter(el => box(el).left < 0 || box(el).top < 0 || box(el).right > innerWidth || box(el).bottom > innerHeight).map(el => el.className),
                tight: seen.filter(el => el.matches('button, a') && Math.min(box(el).width, box(el).height) < 44).map(el => el.className)
            };
        })()`), { scroll: false, small: [], outside: [], tight: [] });
        // Uma mão com vários rivais pode levar mais de 21 s quando o WebGL roda por software.
        await waitFor(`(() => {
            if (document.querySelector('[data-action=nexthand]')) return true;
            document.querySelector('[data-action=call]:not(:disabled), [data-action=check]:not(:disabled)')?.click();
            return false;
        })()`, 600);
        const expected = await evaluate(`(() => {
            const next = document.querySelector('[data-action=nexthand]');
            const restart = next.textContent === 'Jogar de novo';
            const button = document.querySelector('#sessionOverlay').open ? document.querySelector('#sessionAgain') : next;
            button.click();
            return restart ? 'Mão #1' : 'Mão #2';
        })()`);
        assert.equal(await evaluate("document.querySelector('#handNumber').textContent"), expected);
    }
    if (path === '/labs/winamp/') {
        const lit = key => `document.querySelector('#wa-lamp-${key}').classList.contains('is-lit')`;
        const press = key => evaluate(`document.querySelector('[data-cmd="${key}"]').click()`);
        await press('play');
        await waitFor(lit('play'));
        await press('pause');
        assert.ok(await evaluate(lit('pause')));
        await press('play');
        await waitFor(lit('play'));
        await press('next');
        await press('stop');
        await delay(500);
        assert.ok(await evaluate(lit('stop')));
        const shuffle = () => evaluate("document.getElementById('wa-shuffle').click()");
        const current = () => evaluate("document.querySelector('.wa-pl-item.is-current').id");
        if (await evaluate("document.getElementById('wa-shuffle').ariaPressed === 'true'")) await shuffle();
        await shuffle();
        const size = await evaluate("document.querySelectorAll('.wa-pl-item').length");
        const order = [await current()];
        for (let i = 1; i < size; i++) {
            await press('next');
            order.push(await current());
        }
        assert.equal(new Set(order).size, size);
        await press('prev');
        assert.equal(await current(), order.at(-2));
        await shuffle();
        // "#" no começo do nome não transforma a música em comentário da lista.
        assert.equal(await evaluate(`(async () => {
            const sound = name => new File([new Uint8Array(64)], name, { type: 'audio/wav' });
            const load = files => {
                const data = new DataTransfer();
                files.forEach(file => data.items.add(file));
                window.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }));
                return new Promise(resolve => setTimeout(resolve, 400));
            };
            await load([sound('#1 Hit.wav'), sound('Outra.wav'), new File(['#EXTM3U\\n#EXTINF:1,Hit\\n#1 Hit.wav\\nOutra.wav'], 'lista.m3u')]);
            return document.querySelectorAll('.wa-pl-item').length;
        })()`), 2);
    }
}

async function inspect(path) {
    const tab = await (await fetch(chrome + '/json/new?about:blank', { method: 'PUT' })).json();
    const socket = new WebSocket(tab.webSocketDebuggerUrl);
    const pending = new Map();
    const errors = [];
    const capture = process.env.CAPTURE ? createCapture(process.env.CAPTURE, path, errors) : null;
    let serial = 0;
    let loaded = false;
    socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        capture?.receive(message);
        if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
            errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(' '));
        }
        if (message.method === 'Page.loadEventFired') loaded = true;
        if (message.method === 'Runtime.exceptionThrown') {
            const error = message.params.exceptionDetails;
            errors.push(error.exception?.description || error.text);
        }
        if (message.method === 'Network.responseReceived') {
            const { response } = message.params;
            if (response.status >= 400) errors.push(response.status + ' ' + response.url);
        }
        pending.get(message.id)?.(message);
        pending.delete(message.id);
    };
    function send(method, params = {}) {
        const id = ++serial;
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error(method + ' expirou')), commandTimeout);
            pending.set(id, reply => {
                clearTimeout(timeout);
                if (reply.error) reject(new Error(reply.error.message));
                else resolve(reply.result);
            });
            socket.send(JSON.stringify({ id, method, params }));
        });
    }
    async function evaluate(expression) {
        const result = await send('Runtime.evaluate', { expression, returnByValue: true, userGesture: true, awaitPromise: true });
        assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description || result.exceptionDetails?.text);
        return result.result.value;
    }
    try {
        await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
        await Promise.all(['Network', 'Runtime', 'Page'].map(domain => send(domain + '.enable')));
        await send('Network.setCacheDisabled', { cacheDisabled: true });
        for (const [width, height] of viewports) {
            await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 820 });
            await send('Emulation.setTouchEmulationEnabled', { enabled: width <= 820 });
            if (!loaded) {
                const url = new URL(path, origin);
                if ([...adventures, 'river-knight', 'jungle-run', 'nina', 'rock-kombat', 'guerreiro-castelo'].includes(path.split('/')[2])) url.searchParams.set('debug', '1');
                const response = await send('Page.navigate', { url: url.href });
                assert.ok(!response.errorText, response.errorText);
                for (let i = 0; !loaded && i * 200 < commandTimeout; i++) await delay(200);
                assert.ok(loaded, 'Tempo de carregamento excedido');
            }
            if (capture) await capture.measure(send, evaluate, width);
            else await delay(180);
            assert.ok(await evaluate('document.title && document.body.childElementCount'), 'Página vazia');
            const overflow = await evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth');
            assert.ok(overflow <= 1, width + '×' + height + ' excedeu a largura em ' + overflow + ' px');
            const targets = touchTargets[path.split('/')[2]];
            if (!capture && targets && width <= 667) {
                const [selector, count] = targets;
                await evaluate('document.fonts.ready.then(() => true)');
                const areas = await evaluate(`(${measureTargets})(${JSON.stringify(selector)})`);
                assert.equal(areas.length, count, 'Controles de ' + path);
                for (const [name, w, h] of areas) {
                    assert.ok(w >= 44 && h >= 44, `${name} em ${width}×${height} recebe toque em ${w}×${h}`);
                }
            }
        }
        if (capture) {
            await capture.save();
            assert.deepEqual(errors, []);
            return;
        }
        await send('Page.bringToFront');
        await checkControls(path, evaluate, async () => {
            loaded = false;
            await send('Page.reload', { ignoreCache: true });
            for (let i = 0; !loaded && i * 200 < commandTimeout; i++) await delay(200);
            assert.ok(loaded, 'Tempo de recarga excedido');
        });
        await checkActionControls(path, evaluate, send);
        if (path === '/labs/partitura/') {
            // 375×553 e 390×664 são o Safari com as barras abertas; 1366×650, um notebook.
            for (const [width, height] of [...viewports, [375, 553], [390, 664], [844, 340], [1366, 650]]) {
                await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 844 });
                await delay(120);
                const hidden = await evaluate(`(() => ['quiz', 'ear', 'arcade', 'scales'].filter(mode => {
                    document.querySelector('[data-mode=' + mode + ']').click();
                    scrollTo(0, 0);
                    return ['.staff-paper', '.trigger-pads-row'].some(part =>
                        document.querySelector(part).getBoundingClientRect().bottom > innerHeight);
                }))()`);
                assert.deepEqual(hidden, [], `Pauta e respostas na primeira dobra em ${width}×${height}`);
            }
        }
        if (path === '/labs/rock-kombat/') {
            for (const [width, height] of viewports.slice(0, 3)) {
                await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
                await send('Emulation.setTouchEmulationEnabled', { enabled: true });
                await delay(120);
                assert.ok(await evaluate(`(() => {
                    let stage = document.querySelector('#game').getBoundingClientRect();
                    // Deitado, a luta ocupa a tela e os comandos entram nas bordas, longe dos 40% centrais.
                    if (innerWidth > innerHeight) stage = new DOMRect(stage.x + stage.width * .3, stage.y, stage.width * .4, stage.height);
                    const pause = document.querySelector('#pause-button').getBoundingClientRect();
                    const keys = [...document.querySelectorAll('.touch-controls button')].map(button => button.getBoundingClientRect());
                    const inside = rect => rect.width >= 44 && rect.height >= 44
                        && rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
                    const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
                    return document.documentElement.scrollWidth === innerWidth && keys.length === 12
                        && inside(pause) && keys.every(key => inside(key) && !overlaps(key, stage) && !overlaps(key, pause))
                        && keys.every((key, i) => keys.every((other, j) => i === j || !overlaps(key, other)));
                })()`), `Controles da arena em ${width}×${height}`);
            }
        }
        assert.deepEqual(errors, []);
    } finally {
        socket.close();
        await fetch(chrome + '/json/close/' + tab.id);
    }
}
for (const path of paths) {
    try {
        await inspect(path);
        console.log('OK', path);
    } catch (error) {
        console.error('FALHOU', path, error.message);
        process.exitCode = 1;
    }
}
