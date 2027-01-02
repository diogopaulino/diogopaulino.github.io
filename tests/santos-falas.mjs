import './santos-three.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const element = () => ({ hidden: false, textContent: '', style: {}, classList: { toggle() {} }, append() {} });
globalThis.window = globalThis;
globalThis.document = { getElementById: element, createElement: element };
const { Falas } = await import('../labs/santos-orla-3d/src/falas.js');

const person = (who) => ({ who, sex: 'm', h: { object: { position: { x: 0, y: 0, z: 0 }, visible: true } } });
const make = () => new Falas({ settings: {}, audio: { live: false }, player: { x: 0, z: 0 }, missions: { list: [{ id: 'fita', done: false }, { id: 'pedal', done: true }] } });

test('no máximo três balões, e a reação tira o lugar da conversa comum', () => {
    const talk = make();
    for (let i = 1; i <= 3; i++) assert.equal(talk.say(person(i), 'Oi'), true);
    assert.equal(talk.say(person(4), 'Oi'), false);
    const loud = person(5);
    assert.equal(talk.say(loud, 'Corre!', { urgent: true }), true);
    assert.equal(talk.free.filter((b) => b.p === loud).length, 1);
    talk.reset();
    assert.ok(talk.free.every((b) => !b.p && b.el.hidden));
});

test('a conversa só indica missão aberta e não repete antes de esgotar', () => {
    const talk = make(), heard = [];
    for (let i = 0; i < 6; i++) heard.push(talk.advice({ x: 9e4, z: 9e4 }).join(' '));
    assert.equal(new Set(heard).size, heard.length);
    assert.ok(heard.some((t) => /fita/.test(t)));
    assert.ok(heard.every((t) => !/ciclovia/.test(t)));
});

test('tiros seguidos não empilham gritos', () => {
    const talk = make();
    talk.scare([person(1), person(2)]);
    const queued = talk.queue.length;
    talk.scare([person(3), person(4)]);
    assert.equal(talk.queue.length, queued);
});

test('nenhuma lista repete fala antes de acabar, nem ao emendar a rodada seguinte', async () => {
    const { Baralho } = await import('../labs/santos-orla-3d/src/falas.js');
    const { FALAS, DUETOS, CORRIDA } = await import('../labs/santos-orla-3d/src/conversas.js');
    const lists = { ...FALAS, DUETOS, ...CORRIDA };
    for (const [key, list] of Object.entries(lists)) {
        const deck = new Baralho(), out = Array.from({ length: list.length * 3 }, () => deck.draw(key, list));
        assert.equal(new Set(out.slice(0, list.length)).size, list.length, key);
        for (let i = 1; i < out.length; i++) assert.notEqual(out[i], out[i - 1], key);
    }
    const all = [...Object.values(FALAS).flat(), ...DUETOS.flat()];
    const twice = Object.values(FALAS).flat().filter((t, i, l) => l.indexOf(t) !== i);
    assert.deepEqual(twice, [], 'fala duplicada entre listas');
    assert.ok(all.every((t) => t.length <= 72), all.filter((t) => t.length > 72).join(' | '));
});
