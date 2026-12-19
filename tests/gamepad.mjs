import assert from 'node:assert/strict';
import { createPad } from '../labs/shared/gamepad.js';

const pad = { mapping: 'standard', connected: true, axes: [0, 0], buttons: [{ pressed: false }] };
const first = { ...pad, axes: [0, 0], buttons: [] };
const devices = [null, { ...pad, mapping: '' }, first, pad];
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => devices } });
globalThis.document = { hasFocus: () => true, hidden: false };
const changes = [];
const input = createPad({ jump: 0, right: 15 }, (key, down) => {
    assert.equal(input.held.has(key), down);
    changes.push([key, down]);
}, 1);

for (const x of [0.45, 0.75, 0.5, 0.38, 0.18]) {
    pad.axes[0] = x;
    input.poll();
}
assert.deepEqual(changes, [['right', true], ['right', false]]);
pad.buttons[0].pressed = true;
input.poll();
input.poll();
document.hidden = true;
input.poll();
assert.deepEqual(changes.slice(2), [['jump', true], ['jump', false]]);
document.hidden = false;
input.poll();
pad.connected = false;
input.poll();
assert.equal(input.held.size, 0);
assert.equal(changes.length, 6);
