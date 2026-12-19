import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

// Executar por último em cada aba descartável. A física avança com os passos
// originais, mas as situações raras (ex.: dois tiros no mesmo instante) são montadas aqui.
export async function checkActionControls(path, evaluate, send) {
    const slug = path.split('/')[2];
    const run = code => evaluate(`(() => {
        const key = (code, type = 'keydown', repeat = false) =>
            document.body.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true, repeat }));
        const touch = (id, type, pointerId) => document.getElementById(id).dispatchEvent(
            new PointerEvent('pointer' + type, { button: 0, pointerType: 'touch', pointerId, bubbles: true, cancelable: true }));
        ${code}
    })()`);
    const left = "key('ArrowLeft'); key('KeyA'); key('KeyA', 'keyup');";
    if (['claude-bros', 'kong-kong', 'jungle-run'].includes(slug)) {
        const button = slug === 'jungle-run' ? 'leftBtn' : 'btnLeft';
        const active = slug === 'kong-kong' ? 'is-down' : 'is-active';
        assert.deepEqual(await run(`
            const id = '${button}';
            const held = () => document.getElementById(id).classList.contains('${active}');
            touch(id, 'down', 41);
            touch(id, 'down', 42);
            touch(id, 'up', 41);
            const afterFirst = held();
            touch(id, 'cancel', 42);
            return [afterFirst, held()];
        `), [true, false]);
    }
    if (slug === 'snake') {
        assert.deepEqual(await run(`
            initGame();
            key('ArrowUp');
            key('ArrowLeft');
            key('ArrowUp', 'keydown', true);
            key('KeyP');
            key('KeyP', 'keydown', true);
            return [turns.length, isPaused];
        `), [2, true]);
    }
    if (slug === 'space-shooter') {
        assert.ok(await run(`
            const button = document.getElementById('soundToggle');
            const muted = labAudio.isMuted();
            button.click();
            const changed = labAudio.isMuted() !== muted;
            button.click();
            return changed && button.offsetWidth >= 44 && labAudio.isMuted() === muted;
        `));
        const resize = async (width, height) => {
            await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
            await send('Emulation.setTouchEmulationEnabled', { enabled: true });
            await delay(280);
        };
        await resize(390, 844);
        assert.deepEqual(await run(`
            document.querySelector('[data-mode=normal]').click();
            startGame();
            cancelAnimationFrame(animationId);
            const hit = { x: player.x + player.width / 2, y: player.y + player.height / 2, vx: 0, vy: 0 };
            enemyBullets = [{ ...hit }, { ...hit }];
            update(1/120);
            player.invuln = 0;
            for (let i = 0; i < 2; i++) {
                key('Space');
                update(1/120);
                key('Space', 'keyup');
            }
            enemies.forEach(e => e.y += 95);
            return [lives, enemyBullets.length, bullets.length, enemies.length];
        `), [2, 0, 1, 32]);
        await resize(667, 375);
        assert.deepEqual(await run(`
            const out = enemies.some(e => e.x < 0 || e.x + e.width > gameWidth || e.y + e.height > player.y + 4);
            update(.01);
            pulseCharge = PULSE_COST;
            enemies[0].charge = .3;
            enemyBullets = [{ x: 30, y: 10 }, { x: 30, y: 15 }];
            const before = score;
            key('KeyX');
            key('KeyX', 'keyup');
            return [out, lives, enemies.length, score - before, pulseCharge, enemyBullets.length, enemies[0].charge];
        `), [false, 2, 32, 50, 0, 0, 0]);
    }
    if (slug === 'tetris') {
        assert.deepEqual(await run(`
            startGame();
            ${left}
            const kept = input.left;
            key('ArrowLeft', 'keyup');
            queue = ['J','T','Z','I','L','S','O'];
            clearing = { rows: [ROWS-1], timer: 80 };
            player.type = null;
            pressAction('cw');
            pressAction('hold');
            pressAction('ccw');
            pressAction('hard');
            finishClear();
            return [kept, input.left, holdType, player.type, player.rot, holdUsed];
        `), [true, false, 'J', 'T', 3, true]);
    }
    if (slug === 'lander') {
        assert.deepEqual(await run(`
            document.getElementById('btnStart').click();
            touch('btnThrust', 'down', 2);
            touch('btnThrust', 'down', 3);
            touch('btnThrust', 'up', 2);
            handleInput();
            const kept = lander.thrusting;
            touch('btnThrust', 'cancel', 3);
            handleInput();
            return [kept, lander.thrusting];
        `), [true, false]);
    }
    if (slug === 'cupola-64') {
        assert.deepEqual(await run(`
            const g = __cupola64;
            g.start();
            ${left}
            const kept = g.input.sample().axisX;
            key('KeyP');
            key('KeyP','keydown', true);
            return [kept, g.state, g.input.sample().axisX];
        `), [-1, 'pause', 0]);
    }
    if (slug === 'river-knight') {
        assert.deepEqual(await run(`
            document.querySelector('#difficultyOptions button:last-child').click();
            document.getElementById('startButton').click();
            const g = __riverKnight;
            ${left}
            const kept = g.input.steer;
            key('ArrowLeft','keyup');
            g.player.throwTimer = .075;
            key('KeyJ');
            key('KeyJ','keyup');
            for (let i = 0; i < 8; i++) g.updatePlaying(1/60);
            const fired = g.player.throwTimer > .2;
            key('KeyJ');
            g.updatePlaying(1/60);
            g.pause();
            return [kept, fired, g.input.fireBuffer, g.input.firing];
        `), [-1, true, 0, false]);
    }
    if (slug === 'neon-rider') {
        assert.deepEqual(await run(`
            const g = __neon;
            document.getElementById('startButton').click();
            g.pause();
            const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
            const mock = value => Object.defineProperty(navigator, 'getGamepads', { configurable: true, value });
            mock(() => [{ connected: true, mapping: 'standard', buttons, axes: [0,0] }]);
            const frame = g.renderer.info.render.frame;
            g.frame(g.lastFrame + 12);
            const frozen = frame === g.renderer.info.render.frame;
            buttons[9].pressed = true;
            g.frame(g.lastFrame + 12);
            g.frame(g.lastFrame + 12);
            mock(() => { throw Error('API indisponível'); });
            key('ArrowLeft');
            g.input.sample(.05);
            return [frozen, g.state, g.input.steer < 0];
        `), [true, 'playing', true]);
    }
    if (slug === 'tamagotchi') {
        assert.deepEqual(await run(`
            const btn = document.querySelector('[data-btn=LEFT]');
            btn.id = 'leftButton';
            touch(btn.id, 'down', 1);
            touch(btn.id, 'down', 2);
            touch(btn.id, 'up', 1);
            const kept = btn.classList.contains('pressed');
            touch(btn.id, 'cancel', 2);
            key('ArrowLeft');
            document.body.dispatchEvent(new KeyboardEvent('keyup', {
                key: 'ArrowLeft', code: 'ArrowLeft', ctrlKey: true, bubbles: true
            }));
            return [kept, btn.classList.contains('pressed')];
        `), [true, false]);
    }
    if (slug === 'minesweeper') {
        await run(`
            document.querySelector('#reset-btn').click();
            document.querySelector('.cell').id = 'fieldButton';
            touch('fieldButton', 'down', 44);
            touch('fieldButton', 'cancel', 44);
        `);
        await delay(510);
        assert.equal(await evaluate("document.getElementById('fieldButton').classList.contains('flagged')"), false);
    }
    if (slug === 'rock-kombat') {
        await run(`
            window.fightPad = { connected: true, mapping: 'standard', axes: [], buttons: { 9: { pressed: false } } };
            Object.defineProperty(navigator, 'getGamepads', { value: () => [fightPad], configurable: true });
        `);
        // Espera a leitura do controle, inclusive nos quadros em que a arena está pausada.
        const states = [];
        for (const down of [true, false, true]) {
            states.push(await evaluate(`(async () => {
                fightPad.buttons[9].pressed = ${down};
                for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
                return document.querySelector('#pause-layer').open;
            })()`));
        }
        assert.deepEqual(states, [true, true, false]);
        await evaluate("delete navigator.getGamepads; delete window.fightPad");
    }
}
