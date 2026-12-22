import assert from 'node:assert/strict';

export async function checkTools(lab, evaluate, waitFor, reload) {
    if (lab === 'tamagotchi') {
        // Usa o mesmo formato das partidas salvas antes da nova carcaça.
        const key = 'dinkie-dino-researched-v1';
        const saved = await evaluate(`localStorage.getItem('${key}')`);
        const savedColor = await evaluate("localStorage.getItem('dinokun:cor')");
        const read = () => evaluate(`JSON.parse(localStorage.getItem('${key}'))`);
        const press = code => evaluate(`document.querySelector('[data-btn="${code}"]').click()`);
        // Simule uma hora pendente ao voltar à aba. Cada passo usa o relógio
        // local do navegador e os mesmos eventos que sincronizam a partida.
        async function resume(pet, hour = 9) {
            await evaluate(`(() => {
                const now = Date.now();
                const clock = new Date(now);
                clock.setHours(${hour}, 5, 0, 0);
                const clockOffset = clock.getTime() - now;
                const lastProcessedHour = Math.ceil(clock.setMinutes(0, 0, 0) / 3600000) - 1;
                localStorage.setItem('${key}', JSON.stringify({
                    ...${JSON.stringify(pet)}, clockOffset, lastProcessedHour
                }));
                window.dispatchEvent(new StorageEvent('storage', { key: '${key}' }));
                document.dispatchEvent(new Event('visibilitychange'));
            })()`);
            return read();
        }
        try {
            await evaluate(`localStorage.removeItem('${key}'); localStorage.removeItem('dinokun:cor')`);
            await reload();
            const color = () => evaluate("document.querySelector('#tamaShell').dataset.color");
            assert.equal(await color(), 'vermelho');
            await evaluate("document.querySelector('#openManual').click(); document.querySelector('#growth').open = true");
            await waitFor("document.querySelectorAll('#growth canvas').length === 18");
            const chart = await evaluate(`Array.from(document.querySelectorAll('#growth canvas'), tile =>
                [tile.width, tile.height, tile.toDataURL()])`);
            assert.ok(chart.every(([w, h]) => w === 19 && h === 16));
            // Dois filhotes comuns e quatro formas distintas por espécie.
            assert.equal(new Set(chart.map(([, , image]) => image)).size, 14);
            await evaluate("document.querySelector('#manual').close()");
            for (const finish of ['turquesa', 'branco', 'vermelho', 'amarelo']) {
                await evaluate(`document.querySelector('button[data-color=${finish}]').click()`);
                assert.equal(await color(), finish);
            }
            await evaluate("document.querySelector('#soundToggle').click()");
            for (const code of ['ENTER', 'ENTER', 'ENTER']) await press(code);
            await waitFor("!document.querySelector('#care').hidden && !document.querySelector('[data-care=food]').disabled");
            const newborn = await read();
            assert.deepEqual([newborn.stage, newborn.wakeCount], [0, 1]);
            // 12h no relógio do jogo. A ação deve sobreviver à recarga durante a animação.
            await evaluate("document.querySelector('[data-care=food]').click()");
            await press('ENTER');
            await reload();
            assert.equal((await read()).food, 1);
            assert.equal((await read()).soundOn, false);
            assert.equal(await color(), 'amarelo');
            await waitFor("document.querySelectorAll('.face canvas.plastic:not([hidden])').length === 2");
            await press('LEFT');
            await press('ENTER');
            assert.equal((await read()).drink, 1);

            // No dia 1, o consumo é dobrado. Durante o sono, ele para.
            const evening = await resume({ ...newborn, food: 8, drink: 4, temperature: 21 }, 20);
            assert.deepEqual([evening.food, evening.drink, evening.weight], [4, 2, 2]);
            const night = await resume(evening, 21);
            assert.deepEqual([night.food, night.drink, night.weight], [4, 2, 2]);

            // Frango e cenoura enchem uma tigela. Macarrão enche meia.
            for (const [branch, choice, portions] of [['meat', 1, 2], ['vegetable', 4, 2], ['pasta', 2, 1]]) {
                const second = await resume({ ...newborn, food: 1, drink: 1, temperature: 21 });
                assert.deepEqual([second.stage, second.weight, second.wakeCount, second.branch], [1, 1, 2, null]);
                await evaluate("document.querySelector('[data-care=food]').click()");
                for (let i = 0; i < choice; i++) await press('RIGHT');
                await press('ENTER');
                let pet = await read();
                assert.equal(pet.food, 1 + portions);
                const stages = [2, 2, 3, 3, 4, 4, 5, 5, 5, 5];
                for (const [i, stage] of stages.entries()) {
                    pet = await resume({ ...pet, temperature: 21 });
                    assert.deepEqual([pet.wakeCount, pet.stage, pet.branch, pet.ending], [i + 3, stage, branch, null]);
                }
                pet = await resume(pet);
                assert.ok(['angel', 'devil'].includes(pet.ending) && pet.endingWake === 13);
                pet = await resume(pet);
                assert.ok(!pet.alive && pet.ending === 'grave');
            }

            // Mesmo com dias acumulados na versão anterior, cresce só uma fase.
            const old = await resume({ ...newborn, wakeCount: 18, food: 8, drink: 4, temperature: 21 });
            assert.deepEqual([old.wakeCount, old.stage, old.branch], [2, 1, null]);
            const awake = await resume({
                version: 1, initialized: true, food: 8, drink: 4, weight: 15,
                wakeCount: 1, temperature: 21, soundOn: false
            });
            assert.deepEqual([awake.stage, awake.weight, awake.wakeCount], [1, 16, 2]);
            await reload();
            assert.deepEqual(await read(), awake, 'A mesma manhã só conta uma vez');

            // Durante uma ausência longa, o prazo do remédio começa na volta.
            const away = { ...awake, stage: 0, weight: 1, food: 0, drink: 0, sick: true,
                sickSeenAt: null, lastProcessedHour: awake.lastProcessedHour - 40 * 24 };
            await evaluate(`localStorage.setItem('${key}', JSON.stringify(${JSON.stringify(away)}))`);
            await reload();
            const returned = await read();
            assert.equal(returned.lastProcessedHour, awake.lastProcessedHour);
            assert.ok(returned.alive && returned.sickSeenAt > 0, 'A primeira visão inicia o prazo');
            await evaluate("document.querySelector('.lcd-icons-right').click()");
            await evaluate("document.querySelector('[data-choice=medicine]').click()");
            assert.equal((await read()).sick, false);

            // A tecla rebaixada do verso nunca apaga um Dino vivo no primeiro toque.
            await evaluate("document.querySelector('#flipDevice').click()");
            assert.ok(await evaluate("document.querySelector('.front').inert"));
            await evaluate("document.querySelector('#resetButton').click()");
            assert.ok(await evaluate("document.querySelector('#confirmReset').open"));
            await evaluate("document.querySelector('#keepPet').click()");
            assert.ok((await read()).initialized);
            await evaluate("document.querySelector('#isolate').click()");
            assert.ok(await evaluate("document.body.classList.contains('pocket') && !document.querySelector('.front').inert"));
            await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'v' }))");
            assert.ok(await evaluate("!document.body.classList.contains('pocket')"));
        } finally {
            await evaluate(saved === null ? `localStorage.removeItem('${key}')`
                : `localStorage.setItem('${key}', ${JSON.stringify(saved)})`);
            await evaluate(savedColor === null ? "localStorage.removeItem('dinokun:cor')"
                : `localStorage.setItem('dinokun:cor', ${JSON.stringify(savedColor)})`);
            await reload();
        }
    }
    if (lab === 'menina-da-lanterna') {
        const peaks = await evaluate(`(async () => {
            const { playFootfall } = await import('/labs/shared/footsteps.js');
            const samples = [];
            for (const floor of ['stone', 'grass', 'wood', 'leaf']) {
                const audio = new OfflineAudioContext(1, 8192, 48000);
                playFootfall(audio, audio.destination, floor, 1.8);
                const data = (await audio.startRendering()).getChannelData(0);
                samples.push(data.reduce((v, x) => Math.max(v, Math.abs(x)), 0));
            }
            return samples;
        })()`);
        assert.ok(peaks.every(p => p > 0.0001 && p < 1), 'Picos dos passos ' + peaks);
    }
    if (lab === 'matrix') {
        await evaluate("document.querySelector('#bootSkip').click()");
        await waitFor("!document.querySelector('#boot').open");
        assert.deepEqual(await evaluate(`(() => {
            const el = id => document.getElementById(id);
            const key = name => document.activeElement.dispatchEvent(
                new KeyboardEvent('keydown', { key: name, bubbles: true }));
            el('toggleControls').click();
            const focus = document.activeElement.id;
            el('reset').click();
            const floor = el('floor').checked;
            el('speed').focus();
            key('Escape');
            const closed = el('controls').inert && document.activeElement === el('toggleControls');
            el('cinema').click();
            key('c');
            const visible = !document.body.classList.contains('cinema') && !el('controls').inert;
            el('message').value = 'TESTE 47';
            el('message').dispatchEvent(new Event('input'));
            el('message').focus();
            key('Enter');
            return [focus, floor, closed, visible, el('controls').inert];
        })()`), ['closeControls', false, true, true, true]);

        await evaluate("document.querySelector('#cinema').click()");
        await waitFor("document.body.classList.contains('pointer-idle')");
        assert.deepEqual(await evaluate(`(async () => {
            const el = id => document.getElementById(id);
            const canvas = el('matrix');
            canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
            const awake = !document.body.classList.contains('pointer-idle') && !el('cinemaTools').inert;
            el('cinemaPause').click();
            const paint = () => new Promise(requestAnimationFrame);
            await paint();
            const pixels = () => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
            const frame = pixels();
            await paint();
            await paint();
            const next = pixels();
            const still = frame.every((v, i) => v === next[i]);
            const lit = frame.some((v, i) => i % 4 === 1 && v > 100);
            el('pauseBadge').click();
            el('cinemaExit').click();
            el('toggleControls').click();
            el('message').value = '';
            el('message').dispatchEvent(new Event('input'));
            el('closeControls').click();
            return [awake, still, lit, el('pauseBadge').hidden, el('cinemaTools').inert];
        })()`), [true, true, true, true, true]);
    }
    if (lab === 'calculator') {
        assert.deepEqual(await evaluate(`(() => {
            const hit = selector => document.querySelector(selector).click();
            const key = name => hit('[data-memory=' + name + ']');
            key('clear');
            hit('[data-digit="3"]');
            key('add');
            hit('[data-key=clear]');
            hit('[data-digit="5"]');
            key('sub');
            hit('[data-key=clear]');
            key('read');
            const shown = document.querySelector('#display-main').textContent;
            key('clear');
            return [shown, document.querySelector('[data-memory=read]').disabled];
        })()`), ['−2', true]);
    }
    if (lab === 'image-optimizer') {
        // Fotos já distribuídas no editor. Nenhum upload sai do navegador.
        await evaluate(`(async () => {
            const batch = new DataTransfer();
            for (const name of ['city-dusk', 'sunset-horizon']) {
                const blob = await (await fetch('/labs/image-editor/samples/' + name + '.jpg')).blob();
                batch.items.add(new File([blob], name + '.jpg', { type: blob.type }));
            }
            const input = document.querySelector('#fileInput');
            input.files = batch.files;
            input.dispatchEvent(new Event('change'));
        })()`);
        const ready = "!document.querySelector('#downloadAllBtn').disabled && document.querySelectorAll('[data-act=download][href]').length === 2";
        await waitFor(ready);
        const changed = await evaluate(`(() => {
            const q = document.querySelector('#qualityRange');
            q.value = q.value === '50' ? '82' : '50';
            q.dispatchEvent(new Event('input'));
            const blocked = document.querySelector('#downloadAllBtn').disabled && !document.querySelector('[data-act=download][href]');
            q.dispatchEvent(new Event('change'));
            return blocked;
        })()`);
        assert.ok(changed);
        await waitFor(ready);
        assert.match(await evaluate("document.querySelector('#summaryStats').textContent"), /^2 imagens/);
        await evaluate("document.querySelector('#clearListBtn').click()");
        await waitFor("document.querySelector('#app').dataset.state === 'empty'");
        await evaluate("document.querySelector('#tryBatch').click()");
        await waitFor(ready);
        await evaluate(`const purpose = document.querySelector('#purpose');
            purpose.value = 'thumb';
            purpose.dispatchEvent(new Event('change'))`);
        await waitFor(ready);
        assert.equal(await evaluate("document.querySelector('#maxSide').value"), '512');
        assert.ok(await evaluate("!document.querySelector('#volume').hidden"));
    }
    if (lab === 'ravi-123') {
        await waitFor("window.__ravi");
        await evaluate("document.body.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowLeft', bubbles:true}))");
        assert.match(await evaluate("document.activeElement.ariaLabel"), /Número 9/);
    }
    if (lab === 'cyberos') {
        assert.equal(await evaluate(`(() => {
            const prompt = document.querySelector('#termInput');
            prompt.value = 'abc def ghi';
            prompt.setSelectionRange(4, 4);
            prompt.dispatchEvent(new KeyboardEvent('keydown', {key:'u',ctrlKey:true}));
            return prompt.value;
        })()`), 'def ghi');
    }
    if (lab === 'paint') {
        await waitFor("document.querySelector('.layer-row')");
        assert.deepEqual(await evaluate(`(() => {
            const tips = [...document.querySelectorAll('[data-tip]')];
            const mirror = document.querySelector('#mirrorStroke');
            mirror.click();
            const enabled = mirror.checked;
            mirror.click();
            return [tips.length, enabled, mirror.checked];
        })()`), [4, true, false]);
        assert.ok(await evaluate(`(() => {
            const canvas = document.getElementById('canvas');
            const slider = document.getElementById('brushSize');
            const saved = slider.value;
            const size = value => { slider.value = value; slider.dispatchEvent(new Event('input')); };
            const move = (pointerType, pressure) => {
                canvas.dispatchEvent(new PointerEvent('pointermove', { pointerType, pressure, buttons: 1 }));
                return parseFloat(document.getElementById('brushCursor').style.width);
            };
            size(80);
            const fine = move('pen', .1);
            const broad = move('pen', 1);
            const mouse = move('mouse', .1);
            size(saved);
            return fine > 0 && fine < broad && broad === mouse;
        })()`));
        assert.deepEqual(await evaluate(`(() => {
            const hit = id => document.getElementById(id).click();
            const count = () => document.querySelectorAll('.layer-row').length;
            const start = count();
            hit('layerAdd');
            const merge = document.querySelector('#layerMerge');
            const eye = () => document.querySelector('.layer-row .layer-eye').click();
            eye();
            const blocked = merge.disabled;
            eye();
            hit('layerMerge');
            const merged = count();
            hit('undoBtn');
            const undo = count();
            hit('redoBtn');
            return [blocked, merged - start, undo - start, count() - start];
        })()`), [true, 0, 1, 0]);
    }
    if (lab === 'snake' || lab === 'tetris') {
        const snake = lab === 'snake';
        const start = snake ? '#startScreen [data-action=start]' : '#overlayGo';
        const resume = snake ? '#pauseScreen [data-action=resume]' : '#overlayGo';
        await evaluate(`document.querySelector('${start}').click();
            document.body.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', code:'Escape', bubbles:true}))`);
        assert.ok(await evaluate(`document.querySelector('${resume}').matches(':focus')`));
        await evaluate(`document.querySelector('${resume}').click()`);
        assert.ok(await evaluate(`!document.querySelector('${resume}').offsetHeight`));
    }
    if (lab === 'grao') {
        assert.deepEqual(await evaluate(`(() => {
            const el = s => document.querySelector(s);
            const total = () => el('#today-total').textContent;
            const before = total();
            el('#dose-plan').click();
            el('[data-drink=coado]').click();
            const predicted = total() === before && el('#forecast').textContent.includes('sem a dose');
            el('#dose-save').click();
            const recorded = total() !== before;
            el('.toast-action').click();
            return [predicted, recorded, total() === before];
        })()`), [true, true, true]);
        assert.equal(await evaluate("new Set([...document.querySelectorAll('.drink-btn .vessel path')].map(p => p.getAttribute('d'))).size"), 12);
        assert.equal(await evaluate(`(() => {
            const graph = document.getElementById('curve');
            graph.focus();
            for (const key of ['Home', 'ArrowRight', 'PageUp']) graph.dispatchEvent(new KeyboardEvent('keydown', { key }));
            return graph.ariaValueNow;
        })()`), '75');
    }
    if (lab === 'piano') {
        const played = await evaluate(`(() => {
            const key = code => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
            ['KeyZ','KeyC','KeyB'].forEach(key);
            const label = document.querySelector('#played-notes');
            const name = label.textContent;
            window.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'}));
            return [name.split(' ')[0], label.hidden];
        })()`);
        assert.deepEqual(played, ['C',true]);
        assert.deepEqual(await evaluate(`(() => {
            const pedal = document.querySelector('#sustain-btn');
            const lock = document.querySelector('#sustain-lock-btn');
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
            lock.click();
            lock.click();
            const held = pedal.ariaPressed;
            window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
            return [held, pedal.ariaPressed];
        })()`), ['true', 'false']);
    }
    if (lab === 'partitura') {
        await evaluate(`document.querySelector('[data-mode=scales]').click();
            document.querySelector('#btn-play-scale-desc').click();
            document.querySelector('#scale-tempo').value = '90';
            document.querySelector('#scale-tempo').dispatchEvent(new Event('change'))`);
        assert.ok(await evaluate("!document.querySelector('#btn-stop-scale').disabled"));
        await evaluate("document.querySelector('#btn-stop-scale').click()");
        assert.ok(await evaluate("document.querySelector('#btn-stop-scale').disabled"));
        assert.ok(await evaluate("synth.voices.every(v => !v.signal || (v.signal.aborted && v.done))"));
        await waitFor("!synth.voices.some(v => v.signal)");
        // Comparar o PCM de controle com a mesma nota agendada e interrompida.
        const peaks = await evaluate(`(async () => {
            const samples = [];
            for (const instrument of ['piano', 'guitar', 'celesta']) {
                for (const cancel of [false, true]) {
                    const test = new WebAudioSynth();
                    test.ctx = new OfflineAudioContext(1, 16000, 32000);
                    test.bus = test.ctx.destination;
                    test.scheduleNote('C4', { when: .08, dur: .2, instrument });
                    if (cancel) test.fadeOut(test.voices[0], .012);
                    const pcm = (await test.ctx.startRendering()).getChannelData(0);
                    samples.push(pcm.reduce((v, x) => Math.max(v, Math.abs(x)), 0));
                }
            }
            return samples;
        })()`);
        assert.ok(peaks.every((peak, i) => i % 2 ? peak === 0 : peak > .001), 'Escalas ' + peaks);
    }
    if (lab === 'pulsar') {
        assert.equal(await evaluate(`(() => {
            const volume = document.querySelector('#mixVolume');
            volume.value = '35';
            volume.dispatchEvent(new Event('input'));
            return volume.getAttribute('aria-valuetext');
        })()`), '35%');
        await evaluate(`(async () => {
            const tempo = document.querySelector('#hudMeta');
            tempo.click();
            await new Promise(resolve => setTimeout(resolve, 500));
            tempo.click();
        })()`);
        const bpm = await evaluate("parseInt(document.querySelector('#hudMeta').textContent)");
        assert.ok(bpm >= 100 && bpm <= 122, 'BPM medido ' + bpm);
    }
    if (lab === 'pomodoro') {
        await evaluate("document.querySelector('#btn-toggle').click()");
        await waitFor("!document.querySelector('#finish-at').hidden");
        const end = () => evaluate("document.querySelector('#finish-at').textContent");
        const original = await end();
        await evaluate("document.querySelector('[data-mode=focus].mode-btn').click()");
        assert.equal(await end(), original);
        await evaluate("document.querySelector('#btn-focus').click()");
        assert.ok(await evaluate("!document.querySelector('#task-panel').getClientRects().length"));
        await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))");
        assert.ok(await evaluate("document.querySelector('#task-panel').getClientRects().length"));
        assert.equal(await end(), original);
        await evaluate("document.querySelector('#btn-extend').click()");
        assert.notEqual(await end(), original);
        await evaluate("document.querySelector('#btn-toggle').click()");
        assert.equal(await end(), '');
    }
}
