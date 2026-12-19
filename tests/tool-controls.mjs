import assert from 'node:assert/strict';

export async function checkTools(lab, evaluate, waitFor) {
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
    }
    if (lab === 'grao') {
        assert.equal(await evaluate(`(() => {
            const graph = document.getElementById('curve');
            graph.focus();
            for (const key of ['Home', 'ArrowRight', 'PageUp']) graph.dispatchEvent(new KeyboardEvent('keydown', { key }));
            return graph.ariaValueNow;
        })()`), '75');
    }
    if (lab === 'piano') {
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
    }
    if (lab === 'pulsar') {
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
