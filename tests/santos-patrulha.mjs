import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ocorrencia } from '../labs/santos-orla-3d/src/ocorrencia.js';
import { BULLETINS, repairCost, transact } from '../labs/santos-orla-3d/src/caderno.js';

const player = () => ({ x: 0, z: 0, speed: 0, vehicle: { v: 0, dir: 1 } });
const street = () => ({ cars: [], walkers: [], night: 0 });
function until(s, p, seconds) {
    for (let elapsed = 0; elapsed + .001 < seconds; elapsed += .05) {
        const result = s.update(.05, p);
        if (result) return result;
    }
}

test('o radar congela a última posição conhecida, cancela a busca ao avistar e esquece ao escapar', () => {
    const s = new Ocorrencia(), p = player();
    s.report(p, 'Alarme', 1, 'Central');
    p.x = 170;
    until(s, p, 8);
    assert.equal(s.x, 0);
    assert.ok(s.progress > .4 && s.progress < .5);
    s.patrols = [{ x: 120, z: 0, dir: 1, v: 14 }];
    until(s, p, .25);
    assert.equal(s.x, p.x);
    assert.equal(s.progress, 0);
    p.x = 760;
    assert.equal(until(s, p, 8.8), undefined);
    assert.equal(until(s, p, .5), 'escaped');
    s.clear();
    assert.equal(s.level, 0);
    assert.equal(s.seen, false);
    assert.equal(s.reports, 0);
});

test('partir antes da abordagem interrompe a contagem, pausa não consome tempo', () => {
    const s = new Ocorrencia(), p = player();
    s.report(p, 'Alarme', 1, 'Central');
    s.patrols = [{ x: -5, z: 0, v: 1, dir: 1 }];
    until(s, p, 2);
    const progress = s.progress;
    s.update(0, p);
    assert.equal(s.progress, progress);
    p.vehicle.v = 8;
    until(s, p, .15);
    assert.equal(s.progress, 0);
    p.vehicle.v = 0;
    assert.equal(until(s, p, 3.3), undefined);
    assert.equal(until(s, p, .5), 'caught');
    assert.equal(s.fine(120, false), 20);
    assert.equal(s.fine(120, true), 10);
    assert.equal(s.fine(3, false), 3);
});

test('no chão o agente precisa estar de pé, perto e sem uma barreira no caminho', () => {
    const s = new Ocorrencia(), p = player();
    p.vehicle = null;
    s.report(p, 'Agressão', 1, 'Denúncia');
    s.officers = [{ x: 14, z: 0, ready: true }];
    p.space = { solid: (x) => x > 3 && x < 9 };
    assert.equal(s.sight(p, 0), false);
    s.officers[0].x = 2;
    s.officers[0].ready = false;
    assert.equal(until(s, p, 2), undefined);
    s.officers[0].ready = true;
    assert.equal(until(s, p, 1.7), 'caught');
});

test('aeronave em trânsito não enxerga e aeronave sozinha não detém', () => {
    const s = new Ocorrencia(), p = player();
    s.report(p, 'Disparo', 5, 'Central');
    s.heli = { x: 8, z: 0, ready: false };
    assert.equal(s.sight(p, 0), false);
    s.heli.ready = true;
    assert.equal(until(s, p, 5), undefined);
    assert.equal(s.seen, true);
    s.duration = 19;
    assert.equal(s.sight(p, 0), false);
    assert.equal(s.fine(500, false), 210);
});

test('o semáforo, a testemunha de batida e o radar de velocidade têm tolerâncias distintas', () => {
    const s = new Ocorrencia(), p = player(), w = street();
    p.vehicle.v = 7;
    s.driving(.05, p, w, true);
    s.driving(.05, p, w, true);
    assert.equal(s.level, 1);
    s.clear();
    p.vehicle.faultImpact = 6;
    s.driving(.05, p, w);
    assert.equal(s.level, 0);
    w.cars.push({ x: 25, z: 0 });
    until(s, p, 3);
    s.driving(.05, p, w);
    assert.equal(s.source, 'Motorista');
    s.clear();
    Object.assign(p.vehicle, { faultImpact: 0, v: 24 });
    s.driving(3, p, w);
    assert.equal(s.level, 0);
    s.patrols = [{ x: -40, z: 2, dir: 1 }];
    until(s, p, 3);
    s.driving(.05, p, w);
    assert.equal(s.reason, 'Excesso de velocidade');
    p.speed = 24;
    until(s, p, 23);
    assert.equal(s.reason, 'Fuga prolongada');
    assert.equal(s.level, 2);
});

test('a vítima tem prioridade sobre uma batida no mesmo quadro e as estrelas têm limite', () => {
    const s = new Ocorrencia(), p = player(), w = street();
    p.vehicle.faultImpact = 16;
    for (const [type, reason, stars] of [['bike', 'Colisão com bicicleta', 2], ['person', 'Atropelamento', 4], ['officer', 'Agente atingido', 5]]) {
        p.vehicle.victimImpact = type;
        s.driving(.05, p, w, true);
        assert.equal(s.reason, reason);
        assert.equal(s.level, stars);
    }
    assert.equal(s.reports, 3);
});

test('carteira atualiza saldo e extrato juntos e recusa débitos sem cobertura', () => {
    const app = { settings: {}, driver: { cash: 0 }, saveSettings() { this.writes = (this.writes || 0) + 1; } };
    assert.equal(transact(app, 'Oficina', -15), false);
    assert.equal(transact(app, 'Erro', Infinity), false);
    assert.equal(transact(app, 'Pedal dos canais', 75), true);
    assert.equal(repairCost(null), 0);
    assert.equal(repairCost({ damage: 1 }), 40);
    assert.equal(transact(app, 'Oficina', -repairCost({ damage: .6 })), true);
    assert.equal(app.driver.cash, 49);
    assert.equal(app.writes, 2);
    for (let i = 0; i < 10; i++) transact(app, 'Táxi ' + i, 12);
    assert.equal(app.settings.ledger.length, 8);
    assert.equal(app.settings.ledger[0].name, 'Táxi 9');
    assert.equal(app.settings.cash, app.driver.cash);
});

test('as curiosidades remetem a lugares únicos do guia com fontes consultáveis', () => {
    assert.equal(new Set(BULLETINS.map(({ spot }) => spot.id)).size, 27);
    for (const { spot, text } of BULLETINS) {
        assert.ok(Number.isFinite(spot.x) && Number.isFinite(spot.z));
        assert.ok(spot.sources.length, spot.id);
        assert.ok(text.length < 165);
    }
});

test('uma parede fora do ponto médio também impede a abordagem a pé', () => {
    const s = new Ocorrencia();
    s.officers = [{ x: 0, z: 0, ready: true }];
    const p = { x: 2, z: 0, space: { solid: x => Math.abs(x - 1.55) < .12 } };
    assert.equal(s.contact(p), false);
    p.space = null;
    assert.equal(s.contact(p), true);
});
