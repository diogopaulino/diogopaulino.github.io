import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = new EventTarget();
globalThis.document = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true });
await import('../labs/shared/controls.js');
const { sources, hold, pad } = window.LabControls;

test('a ação pertence a todas as fontes e solta uma só vez', () => {
    const events = [];
    const keys = sources((...event) => events.push(event));
    for (const code of ['KeyA', 'KeyA', 'ArrowLeft', 'controle']) keys.set('left', code, true);
    keys.set('left', 'KeyA', false);
    keys.set('left', 'ArrowLeft', false);
    assert.deepEqual(events, [['left', true]]);
    keys.clear();
    keys.set('left', 'controle', false);
    assert.deepEqual(events, [['left', true], ['left', false]]);
});

test('captura recusada, segundo dedo, cancelamento e perda de foco', () => {
    const el = new EventTarget();
    const fire = (type, pointerId) => el.dispatchEvent(Object.assign(new Event(type), { pointerId, button: 0 }));
    const events = [];
    const clear = hold(el, down => events.push(down));
    fire('pointerdown', 1);
    fire('pointerdown', 2);
    fire('pointercancel', 1);
    assert.deepEqual(events, [true]);
    fire('lostpointercapture', 2);
    fire('pointerup', 2);
    fire('pointerdown', 3);
    window.dispatchEvent(new Event('blur'));
    clear();
    fire('pointerdown', 4);
    fire('pointerleave', 4);
    assert.deepEqual(events, [true, false, true, false, true, false]);
});

test('sem controle não há loop e voltar à aba segurando Start não despausa', async () => {
    const start = { pressed: true };
    const device = { connected: false, mapping: 'standard', axes: [], buttons: { 9: start } };
    Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [device] } });
    let frame;
    globalThis.requestAnimationFrame = callback => { frame = callback; return 1; };
    globalThis.cancelAnimationFrame = () => { frame = null; };
    const events = [];
    pad({ pause: 9 }, (key, down) => events.push([key, down]));
    assert.ok(!frame);
    device.connected = true;
    window.dispatchEvent(new Event('gamepadconnected'));
    await import('../labs/shared/gamepad.js?v=2');
    await new Promise(resolve => setImmediate(resolve));
    frame();
    window.dispatchEvent(new Event('blur'));
    assert.ok(!frame);
    window.dispatchEvent(new Event('focus'));
    frame();
    start.pressed = false;
    frame();
    assert.deepEqual(events, [['pause', true], ['pause', false]]);
    start.pressed = true;
    frame();
    device.connected = false;
    window.dispatchEvent(new Event('gamepaddisconnected'));
    assert.ok(!frame);
    assert.equal(events.length, 4);
});
