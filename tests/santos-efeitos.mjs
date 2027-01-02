import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { PerspectiveCamera, Scene, Matrix4 } = await import('three');
const { Efeitos } = await import('../labs/santos-orla-3d/src/efeitos.js');
const { driver, driveCar } = await import('../labs/santos-orla-3d/src/direcao.js');

function setup() {
    const car = Object.assign(driver(0, 1, 4.5, 1.78), { kind: 1, v: 24, pullingOut: false });
    const app = { scene: new Scene(), camera: new PerspectiveCamera(), driver: { car } };
    const fx = new Efeitos(app);
    fx.update(1 / 30);
    function brake(n = 15) {
        for (let i = 0; i < n; i++) {
            driveCar(car, 1 / 30, { jump: true }, []);
            fx.update(1 / 30);
        }
    }
    return { car, app, fx, brake };
}

test('a freada deixa duas trilhas finitas e a fumaça dissipa ao desembarcar', () => {
    const { app, fx, brake } = setup();
    brake();
    assert.ok(fx.rubber.visible && fx.smoke.visible);
    assert.ok(fx.rubber.count > 0 && fx.rubber.count % 2 === 0);
    const a = new Matrix4(), b = new Matrix4();
    fx.rubber.getMatrixAt(0, a);
    fx.rubber.getMatrixAt(1, b);
    const track = Math.hypot(a.elements[12] - b.elements[12], a.elements[14] - b.elements[14]);
    assert.ok(track > 1.35 && track < 1.65);
    app.driver.car = null;
    for (let i = 0; i < 500; i++) fx.update(1 / 30);
    assert.ok(!fx.rubber.visible && !fx.smoke.visible);
});

test('sem marcas na calçada nem ligação entre posições depois do retorno', () => {
    const { fx, car, brake } = setup();
    brake();
    const previous = fx.rubber.count;
    car.x += 500;
    brake(1);
    assert.equal(fx.rubber.count, previous);
    Object.assign(car, { onPath: true, v: 12, brake: 1 });
    fx.update(1 / 30);
    assert.equal(fx.rubber.count, previous);
    fx.reset();
    assert.equal(fx.rubber.count, 0);
    assert.equal(fx.smoke.count, 0);
});

test('um impacto em pessoas não aciona faíscas de lataria', () => {
    const { fx, car } = setup();
    Object.assign(car, { victimImpact: 'person', impact: 13, faultImpact: 13 });
    fx.update(1 / 30);
    assert.equal(fx.sparks.visible, false);
    car.victimImpact = null;
    fx.update(1 / 30);
    assert.ok(fx.sparks.visible && fx.sparks.count > 0 && fx.sparks.count <= 18);
    car.impact = car.faultImpact = 0;
    fx.update(.5);
    assert.equal(fx.sparks.visible, false);
});

test('frota inteira deixa marcas finitas, moto usa só uma faixa central', async () => {
    const { FROTA } = await import('../labs/santos-orla-3d/src/frota.js');
    const { carSpecs } = await import('../labs/santos-orla-3d/src/cars.js');
    const { fx, car } = setup();
    for (const [kind, model] of FROTA.entries()) {
        const { L, W } = carSpecs(kind);
        Object.assign(car, { kind, len: L, wid: W, yaw: Math.PI / 2 });
        fx.reset();
        fx.brake(car);
        car.x += 1;
        fx.brake(car);
        assert.equal(fx.rubber.count, model.two ? 1 : 2, model.id);
        assert.ok(fx.rubber.instanceMatrix.array.every(Number.isFinite), model.id);
    }
});

test('para-brisa solta fragmentos uma só vez, cacos assentam e saem do lote', async () => {
    const { app, fx, car } = setup();
    const { crashGlass } = await import('../labs/santos-orla-3d/src/tiros.js');
    let sounds = 0;
    app.audio = { glass() { sounds++; } };
    car.yaw = Math.PI / 2;
    crashGlass(car, 2, 0, 12);
    fx.update(.03);
    assert.equal(fx.grains.count, 7);
    crashGlass(car, 2, 0, 12);
    fx.update(.03);
    assert.equal(sounds, 1);
    assert.equal(fx.grains.count, 7);
    for (let i = 0; i < 60; i++) fx.update(1 / 30);
    assert.ok(fx.shards.every(p => !p.life || p.hops === 3));
    for (let i = 0; i < 60; i++) fx.update(1 / 30);
    assert.equal(fx.grains.visible, false);
});

test('duas janelas no mesmo quadro espalham cacos com a velocidade do carro e lote limitado', async () => {
    const { fx, car } = setup();
    const { crashGlass } = await import('../labs/santos-orla-3d/src/tiros.js');
    car.yaw = Math.PI / 2;
    car.v = 16;
    crashGlass(car, .35, -.9, 9);
    crashGlass(car, -.55, .9, 9);
    fx.update(.01);
    assert.equal(fx.grains.count, 68);
    assert.ok(fx.shards.filter(p => p.life > 0).every(p => p.vx > 10));
    assert.equal(car.burst, 0);
    fx.glass(0, 1.25, 0, 34);
    fx.update(.016);
    assert.equal(fx.grains.count, 90);
    assert.equal(fx.chips.count, 0);
    fx.reset();
    assert.equal(fx.grains.count, 0);
});
