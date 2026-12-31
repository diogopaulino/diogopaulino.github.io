import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WALK_EAST, WALK_WEST, ZONES, warpZ } from '../labs/santos-orla-3d/src/config.js';
import { collide, driver, driveCar, mergeSafe, returnLane, trafficConditions } from '../labs/santos-orla-3d/src/direcao.js';

const sedan = (dir = 1, x = 0) => driver(x, dir, 4.5, 1.78);
function drive(c, seconds, input, obstacles = [], hz = 60) {
    let impact = 0;
    for (let i = 0; i < Math.round(seconds * hz); i++) {
        driveCar(c, 1 / hz, input, obstacles);
        impact = Math.max(impact, c.impact);
    }
    return impact;
}

test('sai de uma vaga apertada nos dois sentidos e acompanha a curva da avenida', () => {
    for (const dir of [1, -1]) {
        const c = sedan(dir);
        const parked = [sedan(dir, 5.4 * dir), sedan(dir, -5.4 * dir)];
        drive(c, 4, { forward: 1 }, parked);
        assert.ok(c.x * dir > 10 && c.v > 5);
        const [a, b] = dir > 0 ? ZONES.roadS : ZONES.roadN;
        assert.ok(Math.abs(c.cz - (a + b) / 2) < 0.1);
        assert.equal(c.z, warpZ(c.x, c.cz));
        drive(c, 2, { forward: 1, strafe: -1 });
        assert.ok(c.cz >= a + c.wid / 2 && c.cz <= b - c.wid / 2);
        assert.ok((c.cz - (a + b) / 2) * dir < -2);
    }
});

test('freio de mão segura parado e a ré só engata após a parada', () => {
    const c = sedan();
    drive(c, 2, { forward: 1 });
    assert.ok(c.v > 8);
    drive(c, 1.3, { forward: -1 });
    assert.equal(c.v, 0);
    assert.ok(c.brake > 0.9);
    drive(c, 2, { forward: -1 });
    assert.ok(c.v < -2 && c.v >= -4.5);
    drive(c, 1, { jump: true });
    const x = c.x;
    drive(c, 1, { forward: 1, jump: true });
    assert.equal(c.x, x);
});

test('o desempenho do dispositivo não altera a distância de aceleração e frenagem', () => {
    const stops = [20, 30, 60, 120].map((hz) => {
        const c = sedan();
        drive(c, 6, { forward: 1 }, [], hz);
        drive(c, 3, { jump: true }, [], hz);
        assert.equal(c.v, 0);
        return c.x;
    });
    assert.ok(Math.max(...stops) - Math.min(...stops) < 0.2);
});

test('mesmo a 20 Hz, para antes de ônibus ou pedestre e volta a andar ao liberar a via', () => {
    for (const target of [{ len: 12, wid: 2.5 }, { vz: 0, len: 126 }]) {
        const c = sedan();
        const o = { x: 80, cz: -7.75, ...target };
        const hit = drive(c, 9, { forward: 1 }, [o], 20);
        assert.equal(c.v, 0);
        if (o.wid) assert.ok(hit > 15);
        else assert.equal(hit, 0, 'a frenagem de emergência evita a batida');
        assert.ok(o.x - c.x >= (c.len + (o.wid ? o.len : 0.8)) / 2);
        assert.ok(o.x - c.x < 10, 'o comprimento da rota não aumenta o corpo do pedestre');
        const stopped = c.x;
        drive(c, 1, { forward: 1 });
        assert.equal(c.impact, 0);
        assert.ok(c.x - stopped > 2);
    }
});

test('retorno exige parada e espaço, considera quem vem de trás e preserva o passageiro', () => {
    const c = sedan();
    c.passenger = true;
    drive(c, 1, { forward: 1 });
    assert.equal(returnLane(c, []), false);
    drive(c, 1, { jump: true });
    const approaching = [-21, -24].map((cz) => ({ ...sedan(-1, c.x + 13), cz, v: 10 }));
    assert.equal(returnLane(c, approaching), false);
    assert.equal(c.dir, 1);
    assert.ok(returnLane(c, approaching.slice(1)));
    assert.equal(c.dir, -1);
    assert.equal(c.passenger, true);
    assert.equal(c.z, warpZ(c.x, c.cz));
});

test('nas pontas o motorista pode parar e retornar sem ultrapassar o fim da pista', () => {
    for (const dir of [1, -1]) {
        const end = dir > 0 ? WALK_EAST : WALK_WEST;
        const c = sedan(dir, end - dir * 8);
        drive(c, 4, { forward: 1 });
        assert.equal(c.x, end);
        assert.ok(c.end && !c.v);
        assert.ok(returnLane(c, []));
        drive(c, 1, { forward: 1 });
        assert.ok(!c.end && (end - c.x) * dir > 1);
    }
});

test('o choque usa velocidade relativa e massa, amassa os dois para-choques e preserva o dano no retorno', () => {
    const c = sedan();
    const lead = sedan(1, 5);
    c.v = lead.v = 12;
    collide(c, lead);
    assert.equal(c.impact, 0);
    assert.equal(lead.damage, 0);
    lead.v = 4;
    collide(c, lead);
    assert.equal(c.impact, 8);
    assert.ok(c.v > 4 && lead.v > c.v);
    assert.ok(Math.abs(c.v + lead.v - 16) < 1e-6);
    assert.ok(c.frontDent > 0 && lead.rearDent > 0);
    assert.equal(c.rearDent + lead.frontDent, 0);
    const damage = c.damage;
    c.v = 0;
    assert.ok(returnLane(c, []));
    assert.equal(c.damage, damage);

    const bus = { ...sedan(1, 10), kind: 3, v: 4 };
    const other = { ...sedan(), v: 12 };
    collide(other, bus);
    assert.ok(bus.v < lead.v);
    assert.ok(other.damage > damage);
});

test('a buzina só abre passagem se houver espaço inclusive no ponto cego e na emenda do anel', () => {
    const left = { z: -11 };
    const right = { z: -7.75, other: left };
    const c = { ...sedan(1, -295), lane: right, v: 10 };
    const o = { ...sedan(1, 297), lane: left, v: 14 };
    assert.equal(mergeSafe(c, [c, o], null, 600), false);
    o.x = -250;
    assert.equal(mergeSafe(c, [c, o], null, 600), true);
    o.x = -286;
    o.lane = right;
    o.from = left;
    assert.equal(mergeSafe(c, [c, o], null, 600), false);
    assert.equal(mergeSafe(c, [c], { ...o, cz: left.z }, 600), false);
});

test('a colisão provocada pelo jogador é informada por um quadro, inclusive em marcha a ré', () => {
    for (const dir of [-1, 1]) {
        const c = sedan();
        c.pullingOut = false;
        c.v = 4 * dir;
        const patrol = { ...sedan(1, 4.7 * dir), police: true };
        driveCar(c, 1 / 30, {}, [patrol]);
        assert.ok(c.policeImpact > 3.8 && c.policeImpact === c.faultImpact);
        driveCar(c, 1 / 30, {}, []);
        assert.equal(c.policeImpact + c.faultImpact, 0);
    }
    const c = sedan();
    collide(c, { ...sedan(1, -4.7), v: 8, police: true });
    driveCar(c, 1 / 30, {}, []);
    assert.equal(c.impact, 8);
    assert.equal(c.policeImpact + c.faultImpact, 0);
});

test('só sobe a guia com esterço sustentado, respeita a ciclovia, os postes e a volta à avenida', () => {
    const c = sedan();
    drive(c, 0.2, { forward: 1, strafe: 1 });
    assert.equal(c.onPath, false);
    drive(c, 3.5, { forward: 1, strafe: 1 });
    assert.ok(c.onPath && c.cz >= ZONES.bike[0] && c.cz < ZONES.bike[1]);
    assert.ok(c.y > 2.5 && !returnLane(c, []));
    const pole = c.x + 8;
    const space = { solid: (x, z, r) => Math.abs(x - pole) < r };
    for (let i = 0; i < 60; i++) driveCar(c, 1 / 30, { forward: 1 }, [], space);
    assert.ok(c.x <= pole - c.len / 2 && c.v === 0);
    drive(c, 4, { forward: 1, strafe: -1 });
    assert.equal(c.onPath, false);
});

test('o ônibus acelera mais devagar e permanece nas duas faixas de circulação', () => {
    const bus = Object.assign(driver(0, 1, 12.1, 2.52), { kind: 3, pullingOut: false, cz: -7.75 });
    drive(bus, 3, { forward: 1, strafe: 1 });
    assert.ok(bus.v > 5 && bus.v < 8);
    assert.ok(bus.cz < -7 && !bus.onPath);
});

test('mantendo o acelerador, um contato real atinge pessoa, bicicleta ou agente uma vez', () => {
    for (const type of ['person', 'bike', 'officer']) {
        const c = sedan();
        c.v = 12;
        c.pullingOut = false;
        let calls = 0;
        const owner = {
            hit(actor, t, dx, dz, speed) {
                calls++;
                assert.equal(t, type);
                assert.ok(speed > 10);
                assert.ok(Math.abs(Math.hypot(dx, dz) - 1) < 1e-6);
                return true;
            }
        };
        const person = { type, owner, actor: {}, x: 3.25, cz: c.cz, vz: 0 };
        driveCar(c, 0.05, { forward: 1 }, [person]);
        assert.equal(c.victimImpact, type);
        driveCar(c, 0.05, { forward: 1 }, [person]);
        assert.equal(c.victimImpact, null);
        assert.equal(calls, 1);
    }
});

test('sob chuva forte, 22% menos aderência aumenta a distância de frenagem dos carros e ônibus', () => {
    for (const kind of [1, 3]) for (const brake of [{ forward: -1 }, { jump: true }]) {
        const distance = wetness => {
            const c = Object.assign(sedan(), { kind, v: 20, wetness, cz: -7.75, pullingOut: false });
            for (let i = 0; i < 300 && c.v > 0; i++) driveCar(c, 1 / 60, brake, []);
            assert.equal(c.v, 0);
            return c.x;
        };
        const dry = distance(0), damp = distance(.5), wet = distance(1);
        assert.ok(dry < damp && damp < wet);
        assert.ok(Math.abs(wet / dry - 1 / .78) < .01);
    }
});

test('trânsito reduz o ritmo, amplia o intervalo e acende o farol baixo sob chuva', () => {
    const dry = trafficConditions();
    const rain = trafficConditions(1, 1);
    const wet = trafficConditions(0, .8);
    assert.deepEqual(dry, { pace: 1, headway: 1, lamps: 0, wet: 0 });
    assert.ok(rain.pace < wet.pace && wet.pace < dry.pace);
    assert.ok(rain.headway > wet.headway && wet.headway > dry.headway);
    assert.ok(rain.lamps > .5 && wet.lamps === 0);
    assert.equal(trafficConditions(1, 1, 1).lamps, 1);
    assert.deepEqual(trafficConditions(0, 0, 0, rain), dry);
});
