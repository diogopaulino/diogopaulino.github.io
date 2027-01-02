import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ocorrencia } from '../labs/santos-orla-3d/src/ocorrencia.js';
import { BULLETINS, repairCost, transact } from '../labs/santos-orla-3d/src/caderno.js';

const { Patrulha } = await import('../labs/santos-orla-3d/src/patrulha.js');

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
    until(s, p, 7.8);
    assert.equal(s.progress, 0, 'a busca só conta depois que o chamado sai');
    until(s, p, 5.5);
    assert.equal(s.x, 0);
    assert.ok(s.progress > .4 && s.progress < .5);
    s.patrols = [{ x: 120, z: 0, dir: 1, v: 14 }];
    until(s, p, .25);
    assert.equal(s.x, p.x);
    assert.equal(s.progress, 0);
    p.x = 760;
    until(s, p, .1);
    p.x = 790;
    assert.equal(until(s, p, 11.7), undefined);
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
    assert.equal(until(s, p, 1.7), undefined);
    assert.equal(until(s, p, .6), 'caught');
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
    assert.equal(s.level, 0, 'sem ronda à vista, a câmera só multa');
    assert.equal(s.ticket.value, 8);
    s.ticket = null;
    s.driving(.05, p, w, true);
    assert.equal(s.ticket, null);
    s.patrols = [{ x: -30, z: 2, dir: 1 }];
    until(s, p, 3);
    s.driving(.05, p, w, true);
    s.driving(.05, p, w, true);
    assert.equal(s.level, 1);
    assert.equal(s.source, 'Patrulha');
    s.patrols = [];
    s.clear();
    p.vehicle.faultImpact = 6;
    s.driving(.05, p, w);
    assert.equal(s.level, 0);
    p.vehicle.faultImpact = 8;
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
    until(s, p, 33);
    assert.equal(s.reason, 'Fuga prolongada');
    assert.equal(s.level, 2);
});

test('despistar exige sair do lugar: parado onde foi visto, a busca quase não esfria', () => {
    const escape = x => {
        const s = new Ocorrencia(), p = player();
        s.report(p, 'Denúncia', 2, 'Central');
        p.x = x;
        for (let t = 0; t < 200; t += .05) if (s.update(.05, p) === 'escaped') return t;
    };
    assert.ok(escape(60) < 23);
    assert.ok(escape(0) > 60 && escape(0) < 70);
});

test('a central leva segundos para responder, e a ronda que flagra a cena encurta a espera', () => {
    const wait = level => {
        const s = new Ocorrencia(), p = player();
        s.report(p, 'Alarme', level, 'Central');
        let t = 0;
        while (s.reply > 0) { s.update(.05, p); t += .05; }
        return t;
    };
    const times = [1, 2, 3, 4, 5].map(wait);
    assert.ok(times[0] > 7.5 && times[4] > 3.5, times.join());
    for (let i = 1; i < 5; i++) assert.ok(times[i] < times[i - 1]);
    const s = new Ocorrencia(), p = player();
    s.report(p, 'Alarme', 1, 'Central');
    s.patrols = [{ x: 40, z: 0, dir: -1, v: 5 }];
    until(s, p, .2);
    assert.ok(s.reply <= 1.5);
});

test('infração leve em série para em três estrelas e as graves continuam subindo', () => {
    const s = new Ocorrencia(), p = player();
    for (let i = 0; i < 8; i++) {
        s.report(p, 'Leve ' + i, 1, 'Motorista');
        const before = s.level;
        s.report(p, 'Outra leve ' + i, 1, 'Motorista');
        assert.equal(s.level, before, 'duas leves seguidas contam uma vez');
        s.duration += 10;
    }
    assert.equal(s.level, 3);
    s.report(p, 'Atropelamento', 2, 'Denúncia');
    assert.equal(s.level, 3, 'um atropelamento só já não leva de três a cinco');
});

test('a quinta estrela exige insistir: crimes graves em série e meio minuto de cerco no nível quatro', () => {
    const s = new Ocorrencia(), p = player();
    const seen = [];
    for (let i = 0; i < 6; i++) {
        s.report(p, 'Grave ' + i, 2, 'Denúncia');
        seen.push(s.level);
        s.duration += 10;
    }
    assert.deepEqual(seen, [2, 3, 3, 4, 4, 4]);
    for (let i = 0; i < 4; i++) s.report(p, 'Ataque ' + i, 3, 'Patrulha');
    assert.equal(s.level, 4, 'nem um massacre relâmpago pula o cerco');
    s.siege = 30;
    s.report(p, 'Mais um', 2, 'Denúncia');
    assert.equal(s.level, 5);
    const t = new Ocorrencia();
    t.report(p, 'Veículo tomado', 2, 'Motorista');
    t.report(p, 'Viatura tomada', 3, 'Patrulha');
    assert.equal(t.level, 3, 'uma infração nunca vale menos que as estrelas dela');
});

test('a multa da câmera sai da carteira sem deixar saldo negativo', () => {
    const charge = Patrulha.prototype.charge;
    for (const [cash, left] of [[50, 42], [3, 0], [0, 0]]) {
        const app = { settings: {}, driver: { cash }, saveSettings() {}, ui: { toast(t) { this.text = t; } } };
        const state = { ticket: { reason: 'Sinal vermelho', value: 8 } };
        charge.call({ app, state }, state.ticket);
        assert.equal(app.driver.cash, left);
        assert.equal(state.ticket, null);
        assert.match(app.ui.text, /Sinal vermelho/);
    }
});

test('a vítima tem prioridade sobre uma batida no mesmo quadro e as estrelas têm limite', () => {
    const s = new Ocorrencia(), p = player(), w = street();
    p.vehicle.faultImpact = 16;
    for (const [type, reason, stars] of [['bike', 'Colisão com bicicleta', 2], ['person', 'Atropelamento', 3], ['officer', 'Agente atingido', 4]]) {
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

test('um veículo vazio não avista nem intercepta o jogador e quem caiu não denuncia', () => {
    const s = new Ocorrencia(), p = player(), w = street();
    const car = { x: -2, z: 0, dir: 1, v: 0, crew: 1 };
    s.patrols = [car];
    assert.ok(s.sight(p, 0) && s.contact(p));
    for (const missing of [{ deployed: true }, { dead: 1 }, { wound: 1 }, { crew: 0 }]) {
        s.patrols = [{ ...car, ...missing }];
        assert.ok(!s.sight(p, 0) && !s.contact(p));
    }
    w.walkers.push({ h: { object: { visible: true, position: { x: 1, z: 0 } } }, fall: { age: .2 } });
    w.cars.push({ ...car, dead: 1 });
    assert.equal(s.witness(p, w), '');
    w.walkers[0].fall = null;
    assert.equal(s.witness(p, w), 'Pedestre');
});
