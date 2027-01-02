import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { antecipa, atender, impacto, olhar } = await import('../labs/santos-orla-3d/src/atencao.js');
const { Reacoes } = await import('../labs/santos-orla-3d/src/queda.js');
const { createHuman, poseHuman } = await import('../labs/shared/gfx/human.js');

const walker = () => ({ prevX: 0, prevZ: 0, dir: 1, pace: 1.2, caution: 0.7, dodge: 0 });
const car = { x: 11, z: 0.6, yaw: -Math.PI / 2, len: 4.2, wid: 1.8 };

test('quem anda na orla desvia do carro que se aproxima, inclusive de ré, e mantém o lado', () => {
    const p = walker();
    antecipa(p, car, -11, 0, 0);
    assert.equal(p.danger, car);
    assert.ok(p.escape < -1 && p.wait);
    assert.ok(p.eta > 0 && p.eta < 1);
    const offset = p.escape;
    Object.assign(p, { danger: null, prevZ: -0.7, dodge: -0.7 });
    antecipa(p, { ...car, yaw: Math.PI / 2 }, -11, 0, 0);
    assert.ok(Math.abs(p.escape - offset) < 1e-8);
});

test('a previsão ignora quem se afasta, está longe ou segue a faixa ao lado', () => {
    const p = walker();
    antecipa(p, car, 10, 0, 0);
    antecipa(p, { ...car, z: -2 }, -10, 0, 0);
    antecipa(p, { ...car, x: 60 }, -10, 0, 0);
    assert.equal(p.danger, undefined);
    antecipa(p, car, -11, 0, 0);
    antecipa(p, { ...car, x: 13, z: -0.2 }, -11, 0, 0);
    assert.equal(p.danger, car);
});

test('carro derrapando de lado ocupa a extensão da carroceria e intercepta o passeio', () => {
    const p = walker();
    const loose = { ...car, x: 2.2, z: 8 };
    antecipa(p, loose, 1.2, -11, 0);
    assert.ok(p.danger && !p.wait && p.escape < 0);
    const stopped = walker();
    antecipa(stopped, { ...loose, yaw: 0, x: 1.4 }, 1.2, -11, 0);
    assert.ok(stopped.danger && stopped.wait && stopped.escape === 0);
    const other = walker();
    antecipa(other, { ...loose, yaw: 0 }, 1.2, -11, 0);
    assert.equal(other.danger, undefined);
});

test('um acidente interrompe quem está perto em tempos distintos sem repetir o susto em cadeia', () => {
    const crowd = new Reacoes();
    const person = (x, caution) => {
        const p = { h: createHuman(), caution };
        p.h.object.position.x = x;
        crowd.register(p);
        return p;
    };
    const close = person(2, 0.9), slow = person(2, 0.1), far = person(17, 0.6);
    const down = person(2, 0.5);
    down.fall = {};
    impacto(crowd, 0, 0, 4);
    assert.equal(crowd.active.size, 2);
    assert.ok(close.alarm.age > slow.alarm.age);
    const first = close.alarm;
    impacto(crowd, 0, 0, 15);
    assert.equal(close.alarm, first);
    assert.ok(far.alarm);
    assert.equal(down.alarm, undefined);
    crowd.begin(0.6);
    poseHuman(close.h);
    crowd.pose(close);
    assert.ok(close.h.bones.spine.rotation.x > 0.1);
    crowd.begin(2);
    assert.equal(close.alarm, null);
    assert.equal(crowd.active.size, 0);
});

test('ambulante só para para atender o cliente interessado, acena uma vez e retoma o caminho', () => {
    const p = { ...walker(), seen: true, lx: 0, lz: 0, yaw: 0, service: 0, greeting: 0, patience: 0 };
    const me = { x: 1, z: 1, speed: 0, look: 0 };
    for (let i = 0; i < 60; i++) assert.equal(atender(p, me, 1 / 60), false);
    me.look = -Math.PI * 0.75;
    me.speed = 3;
    for (let i = 0; i < 60; i++) assert.equal(atender(p, me, 1 / 60), false);
    me.speed = 0;
    assert.equal(atender(p, me, 0.05), false);
    for (let i = 0; i < 45; i++) atender(p, me, 1 / 60);
    assert.ok(p.greeting > 0.9 && p.waveSide === 1);
    for (let i = 0; i < 240; i++) assert.equal(atender(p, me, 1 / 60), true);
    assert.ok(p.greeting < 0.001);
    me.x = 7;
    assert.equal(atender(p, me, 0.1), true);
    assert.equal(atender(p, me, 0.5), false);
    p.talk = 3;
    assert.equal(atender(p, me, 0.1), true);
    p.alarm = {};
    assert.equal(atender(p, me, 0.1), false);
});

test('olhar acompanha a aproximação com inércia e volta ao repouso sem torcer a nuca', () => {
    const gaze = fps => {
        const p = { h: createHuman(), gaze: 0, tilt: 0, caution: 0.4 };
        for (let i = 0; i < fps / 2; i++) {
            poseHuman(p.h);
            olhar(p, 0, 1, 0, 1, 1 / fps);
        }
        return p;
    };
    const p = gaze(60);
    assert.ok(Math.abs(gaze(30).gaze - p.gaze) < 1e-8);
    assert.ok(p.gaze > 1 && p.gaze < 1.26);
    olhar(p, 0, 0, -1, 1, 1 / 60);
    assert.ok(p.gaze > 0.8);
    olhar(p, 0, 0, -1, 1, 1);
    assert.ok(Math.abs(p.gaze) < 0.001);
});
