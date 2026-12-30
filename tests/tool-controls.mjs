import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

export async function checkTools(lab, evaluate, waitFor, reload) {
    if (lab === 'tamagotchi') {
        // Usa o mesmo formato das partidas salvas antes da nova carcaça.
        const key = 'dinkie-dino-researched-v1';
        const hourMs = 3_600_000;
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
                const lastProcessedHour = Math.ceil(clock.setMinutes(0, 0, 0) / ${hourMs}) - 1;
                // Fixe a sorte do banho para não adoecer por sujeira
                // durante os testes isolados de alimentação.
                const seed = (lastProcessedHour + 1 + 137) ^ 1;
                localStorage.setItem('${key}', JSON.stringify({
                    ...${JSON.stringify(pet)}, clockOffset, lastProcessedHour, seed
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
            await waitFor("document.querySelectorAll('#growth canvas').length === 17");
            // A moldura é sempre 19 × 16. Meça só os pontos acesos de cada desenho.
            const chart = await evaluate(`Array.from(document.querySelectorAll('#growth canvas'), tile => {
                const { width, height } = tile;
                const { data } = tile.getContext('2d').getImageData(0, 0, width, height);
                const x = [], y = [];
                for (let i = 0; i < width * height; i++) {
                    if (!data[4 * i + 3]) continue;
                    x.push(i % width);
                    y.push(Math.floor(i / width));
                }
                const span = values => Math.max(...values) - Math.min(...values) + 1;
                return { width, height, size: [span(x), span(y), x.length] };
            })`);
            assert.ok(chart.every(tile => tile.width === 19 && tile.height === 16));
            // Largura, altura e pontos acesos da cartela. Filhotes, frango/hambúrguer,
            // maçã/cenoura, macarrão e as três telas de despedida.
            assert.deepEqual(chart.map(tile => tile.size), [
                [8, 7, 22], [12, 11, 34],
                [14, 12, 41], [13, 12, 38], [14, 14, 50], [16, 15, 67],
                [14, 11, 39], [15, 12, 42], [14, 13, 47], [17, 16, 62],
                [14, 11, 41], [15, 12, 44], [17, 14, 54], [19, 15, 89],
                [19, 16, 92], [19, 16, 124], [18, 15, 87]
            ]);
            await evaluate("document.querySelector('#manual').close()");
            for (const finish of ['turquesa', 'branco', 'vermelho', 'amarelo']) {
                await evaluate(`document.querySelector('button[data-color=${finish}]').click()`);
                assert.equal(await color(), finish);
            }
            await evaluate("document.querySelector('#soundToggle').click()");
            // Como no brinquedo: acerta o relógio (0h até 12h), confirma e só
            // então CLOCK choca o ovo. ESC é o atalho do site para a cena.
            for (const code of ['ENTER', ...Array(12).fill('LEFT'), 'ENTER']) await press(code);
            assert.equal(await evaluate("document.querySelector('#guideAction').dataset.action"), 'hatch');
            assert.ok(!(await read())?.initialized, 'O ovo espera a tecla CLOCK');
            await press('CLOCK');
            assert.match(await evaluate("document.querySelector('#guideText').textContent"), /chocando/);
            await press('ESC');
            await waitFor("!document.querySelector('#care').hidden && !document.querySelector('[data-care=food]').disabled");
            const newborn = await read();
            assert.deepEqual([newborn.stage, newborn.wakeCount], [0, 1]);
            assert.ok(newborn.foodEmptyAt > 0 && newborn.drinkEmptyAt > 0);
            // 12h no relógio do jogo. A ação deve sobreviver à recarga durante a animação.
            await evaluate("document.querySelector('[data-care=food]').click()");
            await press('ENTER');
            await reload();
            const firstMeal = await read();
            assert.deepEqual([firstMeal.food, firstMeal.foodEmptyAt, firstMeal.drinkEmptyAt], [1, null, newborn.drinkEmptyAt]);
            assert.equal(firstMeal.soundOn, false);
            assert.equal(await color(), 'amarelo');
            await waitFor("document.querySelectorAll('.face canvas.plastic:not([hidden])').length === 2");
            await press('LEFT');
            await press('ENTER');
            const firstDrink = await read();
            assert.deepEqual([firstDrink.drink, firstDrink.drinkEmptyAt], [1, null]);

            // Luz e ar abrem a mesma tela ON/OFF, já marcando a troca. ESC desiste,
            // ◀ marca ON, ▶ marca OFF e só o ENTER muda o estado.
            await waitFor("!document.querySelector('[data-care=food]').disabled");
            for (const [id, side, field] of [['light', 'left', 'lightsOn'], ['ac', 'right', 'acOn']]) {
                const toggle = async (...codes) => {
                    await evaluate(`document.querySelector('.lcd-icons-${side}').click()`);
                    await evaluate(`document.querySelector('[data-choice=${id}]').click()`);
                    for (const code of codes) await press(code);
                    return (await read())[field];
                };
                const before = (await read())[field];
                assert.equal(await toggle('ESC'), before, id + ' com ESC');
                const [same, other] = before ? ['LEFT', 'RIGHT'] : ['RIGHT', 'LEFT'];
                assert.equal(await toggle(same, 'ENTER'), before, id + ' de volta à posição atual');
                assert.equal(await toggle(same, other, other, 'ENTER'), !before, id + ' trocado');
                await waitFor("!document.querySelector('[data-care=food]').disabled");
                assert.equal(await toggle('ENTER'), before, id + ' restaurado');
                await waitFor("!document.querySelector('[data-care=food]').disabled");
            }

            // O comando vale ao encostar o dedo. O ícone lateral acende logo,
            // também com o relógio na tela e no meio de uma animação.
            const lit = () => evaluate("[...document.querySelectorAll('.lcd-icon.active, .lcd-icon.selected')].map(icon => icon.dataset.icon).join()");
            const finger = (code, type) => evaluate(`document.querySelector('[data-btn=${code}]').dispatchEvent(
                new PointerEvent('pointer${type}', { pointerId: 5, isPrimary: true, button: 0, bubbles: true }))`);
            const tap = async code => {
                await finger(code, 'down');
                const icon = await lit();
                await finger(code, 'up');
                assert.equal(await lit(), icon, code + ' ao soltar');
                return icon;
            };
            await press('ESC');
            assert.deepEqual([await tap('LEFT'), await tap('LEFT'), await tap('RIGHT')], ['drink', 'food', 'play']);
            assert.deepEqual([await tap('ESC'), await tap('CLOCK'), await tap('LEFT')], ['', '', 'drink']);
            await press('ESC');
            await evaluate("document.querySelector('[data-care=play]').click()");
            assert.deepEqual([await lit(), await tap('RIGHT')], ['play', 'play'], 'Jogo');
            await press('ESC');
            await press('ESC');
            await evaluate("document.querySelector('.lcd-icons-left').click()");
            await evaluate("document.querySelector('[data-choice=discipline]').click()");
            assert.deepEqual([await lit(), await tap('RIGHT')], ['discipline', 'play'], 'Animação');
            // Um toque sem fim, engolido por um gesto do sistema, não prende a tecla.
            await finger('LEFT', 'down');
            assert.equal(await tap('LEFT'), 'food');
            assert.ok(await evaluate("!document.querySelector('.pressed')"));
            await press('ESC');

            // Depois do aperto, a tecla volta ponto a ponto ao desenho de repouso.
            assert.ok(await evaluate(`(async () => {
                const face = document.querySelector('.front canvas.plastic');
                const pixels = () => face.getContext('2d').getImageData(0, 0, face.width, face.height).data;
                const same = (a, b) => a.every((value, i) => value === b[i]);
                const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
                const key = document.querySelector('[data-btn=ESC]');
                // A tecla usada antes ainda pode estar subindo.
                await wait(800);
                const rest = pixels();
                const send = type => key.dispatchEvent(new PointerEvent(type, { pointerId: 9, button: 0, bubbles: true }));
                send('pointerdown');
                await wait(400);
                const down = !same(pixels(), rest);
                send('pointercancel');
                await wait(1200);
                return down && same(pixels(), rest);
            })()`), 'Aperto e retorno da tecla');

            // No nível 1, o consumo é dobrado. Durante o sono, ele para.
            const fullMeal = { food: 8, drink: 4, foodEmptyAt: null, drinkEmptyAt: null, temperature: 21 };
            const fed = { ...newborn, ...fullMeal, birthAt: newborn.birthAt - 24 * hourMs };
            const evening = await resume(fed, 20);
            assert.deepEqual([evening.food, evening.drink, evening.weight], [4, 2, 2]);

            // O prato continua selecionado depois da animação para repetir a porção.
            const menu = "!!document.querySelector('.lcd.browsing .lcd-icon.active[data-icon=food]')";
            const guide = () => evaluate("document.querySelector('#guideText').textContent");
            await evaluate("document.querySelector('[data-care=food]').click()");
            assert.ok(await evaluate(menu));
            for (const dish of ['Hambúrguer', 'Frango', 'Maçã', 'Cenoura', 'Sorvete', 'Macarrão']) {
                if (dish !== 'Hambúrguer') await press('RIGHT');
                assert.ok((await guide()).startsWith(dish), dish);
            }
            const started = await evaluate('performance.now()');
            await press('ENTER');
            assert.ok(await evaluate("!!document.querySelector('.lcd:not(.browsing) .lcd-icon.active[data-icon=food]')"));
            await waitFor(menu);
            assert.ok(await evaluate('performance.now()') - started >= 1760);
            assert.ok((await guide()).startsWith('Macarrão'));
            assert.equal((await read()).food, 5);
            await press('ESC');
            assert.ok(await evaluate("!document.querySelector('.lcd.browsing, .lcd-icon.active') && !document.querySelector('#care').hidden"));

            const night = await resume(evening, 21);
            assert.deepEqual([night.food, night.drink, night.weight], [4, 2, 2]);

            // Às 9h o quilo ganho com os dois medidores cheios já conta para a evolução.
            for (const meal of [{ weight: 13 }, { weight: 14, food: 7 }, { weight: 14, drink: 3 }]) {
                const small = await resume({ ...fed, ...meal });
                assert.deepEqual([small.weight, small.stage, small.wakeCount], [14, 0, 1]);
            }
            const second = await resume({ ...fed, weight: 14 });
            assert.deepEqual([second.weight, second.stage, second.wakeCount, second.branch], [15, 1, 2, null]);
            await evaluate("document.querySelector('[data-care=food]').click()");
            await press('ENTER');
            assert.match(await guide(), /recusou/);
            const refused = await read();
            assert.deepEqual([refused.food, refused.foodBias], [8, second.foodBias]);
            const heavy = await resume({ ...fed, weight: 14 }, 20);
            assert.deepEqual([heavy.weight, heavy.stage], [15, 0], 'O peso sozinho não antecipa a evolução');
            const nextMorning = await resume({ ...heavy, temperature: 21 });
            assert.deepEqual([nextMorning.weight, nextMorning.stage], [15, 1]);
            const limit = await resume({ ...fed, weight: 99, stageWeight: 99, stage: 4, wakeCount: 8, branch: 'meat' });
            assert.deepEqual([limit.stage, limit.weight], [5, 99], 'O limite do visor não trava a evolução');

            // Sem ganho de peso, continua no nível 2. A dieta ainda pode mudar.
            // Frango e cenoura enchem uma tigela. Macarrão enche meia.
            for (const [branch, choice, portions] of [['meat', 1, 2], ['vegetable', 3, 2], ['pasta', 5, 1]]) {
                const same = await resume({ ...second, food: 1, drink: 1, temperature: 21 });
                assert.deepEqual([same.weight, same.stage, same.wakeCount, same.branch], [15, 1, 2, null]);
                await evaluate("document.querySelector('[data-care=food]').click()");
                for (let i = 0; i < choice; i++) await press('RIGHT');
                await press('ENTER');
                let pet = await read();
                assert.equal(pet.food, 1 + portions);
                const stages = [2, 2, 3, 3, 4, 4, 5, 5];
                for (const [i, stage] of stages.entries()) {
                    pet = await resume({ ...pet, ...fullMeal });
                    assert.deepEqual([pet.wakeCount, pet.stage, pet.branch, pet.ending], [i + 3, stage, branch, null]);
                }
                pet = await resume({ ...pet, temperature: 21 });
                assert.ok(['angel', 'vampire'].includes(pet.ending) && pet.wakeCount === 11);
                assert.ok(await evaluate("document.querySelector('#care').hidden && document.querySelector('#guideAction').hidden"));
                pet = await resume(pet);
                assert.ok(!pet.alive && pet.ending === 'grave');
                assert.equal(await evaluate("document.querySelector('#guideAction').dataset.action"), 'egg');
            }

            // A despedida resiste ao ENTER no modo de bolso até as 9h seguintes.
            // Partidas antigas gravavam o vampiro como "devil".
            for (const ending of ['angel', 'devil']) {
                const farewell = await resume({ ...fed, stage: 5, wakeCount: 13, ending }, 8);
                assert.equal(farewell.ending, ending === 'devil' ? 'vampire' : 'angel');
                await evaluate("document.querySelector('#isolate').click()");
                await press('ENTER');
                assert.deepEqual(await read(), farewell);
                await evaluate("document.querySelector('#restore').click()");
                assert.equal((await resume(farewell)).ending, 'grave');
            }

            // Mesmo com dias acumulados na versão anterior, cresce só uma fase.
            const old = await resume({ ...fed, wakeCount: 18, weight: 14 });
            assert.deepEqual([old.wakeCount, old.stage, old.branch], [2, 1, null]);
            const awake = await resume({
                version: 1, initialized: true, food: 8, drink: 4, weight: 15,
                wakeCount: 1, temperature: 21, soundOn: false
            });
            assert.deepEqual([awake.stage, awake.weight, awake.wakeCount], [1, 16, 2]);
            await reload();
            assert.deepEqual(await read(), awake, 'A mesma manhã só conta uma vez');

            // Às 10h esvazia só um dos medidores. A falta de qualquer um deles
            // por duas horas causa doença. Sem remédio, mais duas horas levam à lápide.
            for (const [food, drink, empty, other] of [
                [2, 4, 'foodEmptyAt', 'drinkEmptyAt'], [8, 1, 'drinkEmptyAt', 'foodEmptyAt']
            ]) {
                let pet = await resume({ ...awake, food, drink, temperature: 21 }, 10);
                const start = pet[empty];
                assert.ok(start > 0 && pet[other] === null && !pet.sick);
                pet = await resume({ ...pet, temperature: 21 }, 11);
                assert.ok(!pet.sick && pet[empty] === start);
                pet = await resume({ ...pet, temperature: 21 }, 12);
                assert.deepEqual([pet.sick, pet.sickAt, pet[other]], [true, start + 2 * hourMs, null]);
                pet = await resume({ ...pet, temperature: 21 }, 13);
                assert.ok(pet.sick && pet.alive);
                pet = await resume({ ...pet, temperature: 21 }, 14);
                assert.ok(!pet.alive && pet.ending === 'grave');
            }

            // Água às 10h e comida às 11h. O guia deve pedir a água primeiro.
            const thirsty = await resume({ ...awake, food: 4, drink: 1, temperature: 21 }, 10);
            await resume({ ...thirsty, temperature: 21 }, 11);
            assert.equal(await evaluate("document.querySelector('#guideAction').dataset.action"), 'drink');
            await evaluate("document.querySelector('#openManual').click(); document.querySelector('#timeline').open = true");
            await waitFor("document.querySelector('#today').textContent.includes('Água em até 55 min')");
            await evaluate("document.querySelector('#manual').close()");

            // De ontem às 20h até hoje às 9h só passou uma hora acordado.
            // Tanto a fome quanto o prazo do remédio retomam de onde pararam.
            const morning = await evaluate(`(() => {
                const date = new Date(${awake.lastProcessedHour} * ${hourMs});
                return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 2;
            })()`);
            for (const sick of [false, true]) {
                const yesterday = sick ? { sick, sickAt: morning - hourMs } : { food: 0, foodEmptyAt: morning - hourMs };
                let pet = await resume({ ...awake, ...yesterday, lightsOn: false, temperature: 21 }, 8);
                assert.ok(pet.alive && pet.sick === sick);
                pet = await resume({ ...pet, temperature: 21 }, 9);
                assert.ok(pet.alive && pet.sick === sick);
                pet = await resume({ ...pet, temperature: 21 }, 10);
                assert.ok(sick ? pet.ending === 'grave' : pet.sick && pet.alive);
            }

            // Mesmo saindo com prato e copo cheios, 40 dias sem cuidados encerram a partida.
            const away = { ...awake, lastProcessedHour: awake.lastProcessedHour - 40 * 24 };
            await evaluate(`localStorage.setItem('${key}', JSON.stringify(${JSON.stringify(away)}))`);
            await reload();
            const returned = await read();
            assert.equal(returned.lastProcessedHour, awake.lastProcessedHour);
            assert.ok(!returned.alive && returned.ending === 'grave');

            // Uma doença recente ainda pode ser tratada.
            const recent = await resume({ ...awake, sick: true, sickAt: morning, temperature: 21 }, 10);
            assert.ok(recent.alive && recent.sick);
            await evaluate("document.querySelector('.lcd-icons-right').click()");
            await evaluate("document.querySelector('[data-choice=medicine]').click()");
            const cured = await read();
            assert.deepEqual([cured.alive, cured.sick, cured.sickAt], [true, false, null]);

            // A tecla rebaixada do verso nunca apaga um Dino vivo no primeiro toque.
            // Filtros CSS sobre o WebGL deixavam a sombra dobrada no Safari.
            const shown = () => evaluate("['.front', '.back', '.turn-view'].filter(name => getComputedStyle(document.querySelector(name)).visibility === 'visible').join()");
            await evaluate("document.querySelector('#flipDevice').click()");
            assert.ok(await evaluate("document.querySelector('.front').inert"));
            assert.ok(await evaluate("[tamaShell, ...tamaShell.querySelectorAll('canvas')].every(item => getComputedStyle(item).filter === 'none')"));
            await waitFor("!document.querySelector('#tamaShell.turning')");
            assert.equal(await shown(), '.back');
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
        await evaluate("document.querySelector('#start').click()");
        await waitFor("window.__ravi.options");
        assert.equal(await evaluate("[...document.querySelectorAll('#number-pad button')].filter((b) => !b.hidden).length"), 6);
        await evaluate("document.body.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowLeft', bubbles:true}))");
        assert.match(await evaluate("document.activeElement.ariaLabel"), /Número 6, Batman/);
        // O nível dos adultos limita os números da contagem; a escolha fica salva
        await evaluate("document.querySelector('[data-max=\"3\"]').click(); window.__ravi.go('market')");
        await waitFor("window.__ravi.scene === 'market' && window.__ravi.options");
        assert.deepEqual(await evaluate("window.__ravi.options"), [1, 2, 3]);
        assert.equal(await evaluate("localStorage.getItem('ravi-max')"), '3');
    }
    if (lab === 'cyberos') {
        assert.equal(await evaluate(`(() => {
            const prompt = document.querySelector('#termInput');
            prompt.value = 'abc def ghi';
            prompt.setSelectionRange(4, 4);
            prompt.dispatchEvent(new KeyboardEvent('keydown', {key:'u',ctrlKey:true}));
            return prompt.value;
        })()`), 'def ghi');
        // Início da missão: o recado leva a mensagem para a Cifra e a barra acompanha.
        const missionText = "document.querySelector('#missionBar').textContent";
        await evaluate("document.querySelector('#bootSkip').click()");
        await waitFor("document.querySelector('#bootScreen').hidden");
        await evaluate("document.querySelector('#missionStart').click()");
        // “Limpar” não pode deixar o passo sem o recado para abrir.
        await evaluate("document.querySelector('[data-cmd=limpar]').click()");
        assert.equal(await evaluate("!!document.querySelector('.term-output .is-hint')"), false);
        await evaluate("document.querySelector('#homeBtn').click()");
        await evaluate("document.querySelector('#missionStart').click()");
        await evaluate("document.querySelector('.term-output .is-hint').click()");
        assert.match(await evaluate(missionText), /2\/4/);
        await evaluate("document.querySelector('.term-output .is-action').click()");
        await evaluate("document.querySelector('[data-mode=decode]').click()");
        await waitFor("document.querySelector('#cipherOut').value === 'A senha do cofre é FOSFORO'");
        assert.match(await evaluate(missionText), /3\/4/);
        // Duas janelas dividem a tela sem se cobrir; a terceira fecha a mais antiga.
        const openWindows = "[...document.querySelectorAll('.window.is-open')].map(win => win.dataset.window).sort()";
        assert.deepEqual(await evaluate(openWindows), ['cipher', 'terminal']);
        await evaluate("document.querySelector('.dock [data-open=oracle]').click()");
        await waitFor("!document.querySelector('.window.is-open[data-window=terminal]')");
        assert.deepEqual(await evaluate(openWindows), ['cipher', 'oracle']);
        await waitFor(`(() => {
            const [a, b] = [...document.querySelectorAll('.window.is-open')].map(win => win.getBoundingClientRect());
            return a.right <= b.left || b.right <= a.left;
        })()`);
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
        // Uma edição durante a codificação não pode cancelar a gravação em andamento.
        const saved = await evaluate(`new Promise((resolve, reject) => {
            const { toBlob } = HTMLCanvasElement.prototype;
            const { put } = IDBObjectStore.prototype;
            const add = document.querySelector('#layerAdd');
            const count = () => document.querySelectorAll('.layer-row').length;
            const expected = count() + 1;
            const restore = () => {
                HTMLCanvasElement.prototype.toBlob = toBlob;
                IDBObjectStore.prototype.put = put;
            };
            const limit = setTimeout(() => { restore(); reject(Error('O autosave não gravou')); }, 6000);
            let edited = false;
            HTMLCanvasElement.prototype.toBlob = function (done, ...args) {
                if (!edited) { edited = true; setTimeout(() => add.click()); }
                toBlob.call(this, blob => setTimeout(() => done(blob), 300), ...args);
            };
            IDBObjectStore.prototype.put = function (data, key) {
                clearTimeout(limit);
                restore();
                resolve([data.layers.length - expected, count() - expected]);
                return put.call(this, data, key);
            };
            add.click();
        })`);
        assert.deepEqual(saved, [0, 1], 'Autosave durante a edição');
        await delay(2500);
        const layers = await evaluate("document.querySelectorAll('.layer-row').length");
        await reload();
        await waitFor("document.querySelector('#paintApp') && !document.querySelector('#paintApp').inert");
        assert.equal(await evaluate("document.querySelectorAll('.layer-row').length"), layers, 'Desenho restaurado');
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
        assert.ok(await evaluate(`(() => {
            const modal = document.querySelector('#modal-badges');
            const toasts = document.querySelector('#toast-container');
            document.querySelector('#btn-open-badges').click();
            const above = modal.contains(toasts);
            document.querySelector('#btn-close-badges').click();
            return new Promise(resolve => setTimeout(() => resolve(above && !modal.contains(toasts)), 50));
        })()`), 'Avisos visíveis sobre as Conquistas');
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
        // A nota criada pelo teclado passa pela grade, pelo histórico e pelo salvamento.
        const score = () => evaluate(`(() => {
            window.dispatchEvent(new Event('pagehide'));
            return JSON.parse(localStorage.getItem('pulsar-state-v4')).orbs;
        })()`);
        const press = code => evaluate(`document.body.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', bubbles: true }))`);
        await evaluate("document.querySelector('#clear').click()");
        assert.deepEqual(await score(), []);
        for (const code of ['ArrowRight', 'ArrowRight', 'ArrowUp', 'Enter']) await press(code);
        assert.deepEqual(await score(), [[1, 6]]);
        assert.ok(await evaluate("document.querySelector('#startCard').hidden"));
        await press('Enter');
        assert.deepEqual(await score(), []);
        await evaluate("document.querySelector('#undoOrb').click()");
        assert.deepEqual(await score(), [[1, 6]]);
        await evaluate("document.querySelector('#shuffle').click()");
        assert.ok((await score()).length >= 5);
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
