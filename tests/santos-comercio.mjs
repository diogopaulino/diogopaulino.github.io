import './santos-three.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { MENUS } = await import('../labs/santos-orla-3d/src/cardapio.js');
const { Comida } = await import('../labs/santos-orla-3d/src/comida.js');
const { Comercio, kioskMenu } = await import('../labs/santos-orla-3d/src/comercio.js');

test('todo item do cardápio tem preço inteiro, energia e um modelo válido para a mão', () => {
    const food = new Comida({ scene: { add() {} } });
    for (const [id, menu] of Object.entries(MENUS)) {
        assert.ok(menu.items.length >= 3, id);
        for (const it of menu.items) {
            assert.ok(Number.isInteger(it.price) && it.price > 0 && it.price < 100, it.name);
            assert.ok(it.energy > 0 && it.energy <= 1, it.name);
            const { geometry } = food.model(it.use, it.name), size = geometry.boundingBox;
            assert.ok(geometry.attributes.position.array.every(Number.isFinite), it.name);
            for (const k of ['x', 'y', 'z']) assert.ok(size.max[k] - size.min[k] < 0.3, `${it.name}: ${k}`);
        }
    }
});

test('o nome do quiosque decide o cardápio', () => {
    assert.equal(kioskMenu('D’boa'), 'cocos');
    assert.equal(kioskMenu('Coco Itabaiana'), 'cocos');
    assert.equal(kioskMenu('Quiosque do Pastel'), 'pastel');
    assert.equal(kioskMenu('Paladar Lanches'), 'quiosque');
});

test('comer devolve vida aos poucos e larga tudo ao sacar a arma', () => {
    let healed = 0;
    const app = { scene: { add() {} }, settings: {}, rig: { phase: 'walk' }, audio: {}, ui: { toast() {} }, actionKit: { armed: false }, brawl: { heal: (n) => { healed += n; } }, player: {} };
    const food = new Comida(app);
    food.hold = () => {};
    food.start({ name: 'Pastel de queijo', use: 'pastel', energy: 0.45, power: 2 });
    for (let t = 0; t < 3; t += 0.05) food.update(0.05);
    assert.ok(healed > 0 && healed < 0.45 * 70);
    for (let t = 0; t < 14; t += 0.05) food.update(0.05);
    assert.equal(food.item, null);
    assert.ok(Math.abs(healed - 0.45 * 70) < 0.01);
    assert.equal(app.settings.fed, 2);
    food.start({ name: 'Água de coco', use: 'coco', energy: 0.3 });
    app.actionKit.armed = true;
    food.update(0.05);
    assert.equal(food.item, null);
});

const { DUSK } = await import('../labs/santos-orla-3d/src/batch.js');
const { hawkerShop } = await import('../labs/santos-orla-3d/src/ambulantes.js');
const { warpZ } = await import('../labs/santos-orla-3d/src/config.js');
const { KIOSK_BAY } = await import('../labs/santos-orla-3d/src/kiosks.js');

function counter(sells = 'pastel') {
    const cart = { x: 0, z: 40, sells }, z = warpZ(cart.x, cart.z);
    const seller = { cart, who: 123, h: { object: { position: { x: -0.15, z: z - 0.8 } } } };
    const props = { carts: [cart] }, targets = [seller], walkers = [];
    const life = {
        forEachTarget(fn) { for (const p of targets) fn(p, 'person'); },
        *hawkers() { for (const w of walkers) { const shop = hawkerShop(w); if (shop) yield shop; } }
    };
    const world = { parts: { life }, sky: { night: 0 }, sectors: { around: () => [{ props }] } };
    const player = { x: 0, z: z + 2.1, look: Math.PI };
    const app = {
        world, player, missions: {}, race: {}, patrol: { state: {} }, actionKit: {}, driver: { cash: 100 },
        ui: { toast() {} }, input: { clear() {} }, audio: {}, settings: {}, saveSettings() {},
        talk: { speak(p, text) { app.hello = { p, text }; }, say(p) { app.bye = p; } }
    };
    const el = { open: false, showModal() { this.open = true; }, close() { this.open = false; }, querySelector: () => ({}) };
    const food = { update() {}, start(item) { this.item = item; } };
    const trade = Object.assign(Object.create(Comercio.prototype), { app, el, food, list() {} });
    return { app, world, player, cart, seller, trade, props, targets, walkers, z };
}

test('carrinhos de pastel, sorvete e bebidas fecham com a areia e perdem o pedido se forem destruídos', () => {
    for (const menu of ['pastel', 'sorvete', 'bebida', 'milho', 'churros']) {
        const { trade, app, world, seller, cart } = counter(menu);
        world.sky.night = DUSK;
        assert.equal(trade.act(), true);
        assert.equal(app.hello.p, seller);
        assert.ok(app.hello.text);
        world.sky.night += 0.001;
        trade.update(0.01);
        assert.ok(!trade.el.open && !trade.action);
        world.sky.night = 0;
        assert.equal(trade.act(), true);
        cart.broken = true;
        trade.pay(MENUS[menu].items[0]);
        assert.equal(trade.action, '');
        assert.ok(!trade.el.open && !trade.food.item && !app.bye);
        assert.equal(app.driver.cash, 100);
    }
});

test('carrinhos de suco e crepe entregam a especialidade anunciada na placa', () => {
    for (const [kind, name, menu, food] of [
        ['bebida', 'GABI SUCOS E AÇAÍ', 'acai', 'tigela'],
        ['bebida', 'MAR DE FRUTAS', 'acai', 'tigela'],
        ['pastel', 'CREPE DA BIA', 'crepe', 'crepe']
    ]) {
        const { cart, trade } = counter(kind);
        cart.name = name;
        assert.equal(trade.find().menu, menu);
        assert.ok(trade.act());
        trade.pay(MENUS[menu].items[0]);
        assert.equal(trade.food.item.use, food);
    }
});

test('um cliente ou o dono do outro balcão não atende no lugar de quem caiu ou fugiu', () => {
    const { trade, targets, seller, props, cart, world, player, z } = counter();
    targets.unshift({ who: 1, h: seller.h });
    assert.equal(trade.find().who, seller);
    for (const key of ['fall', 'flee', 'threat', 'aimFear', 'stagger', 'alarm', 'panic', 'gone']) {
        seller[key] = 1;
        assert.equal(trade.action, '', key);
        seller[key] = null;
    }
    world.sky.night = 1;
    const kiosk = { x: 0, z: cart.z, names: ['Coco Itabaiana', 'Quiosque do Pastel'] };
    props.kiosks = [kiosk];
    player.x = -KIOSK_BAY;
    player.z = z + 4;
    const vendor = { kiosk, who: 5, h: { object: { position: { x: KIOSK_BAY, z: z + 0.55 } } } };
    targets.push(vendor);
    assert.equal(trade.action, '');
    player.x = KIOSK_BAY;
    assert.equal(trade.find().who, vendor);
    assert.equal(trade.find().menu, 'pastel');
});

test('o alcance acompanha a caixa móvel e o diálogo continua com o dono até o pagamento', () => {
    const { trade, app, walkers, props, player, z } = counter();
    props.carts = [];
    const w = { hawk: 'sorvete', lane: {}, who: 456, seen: true, lx: 0, lz: z - 0.95, left: { x: 0, z } };
    walkers.push(w);
    player.z = z + 3.21;
    assert.equal(trade.action, '');
    player.z = z + 3.19;
    player.look = 0;
    assert.equal(trade.action, '');
    player.look = Math.PI;
    assert.equal(trade.act(), true);
    assert.equal(app.hello.p, w);
    for (let i = 0; i < 60; i++) {
        w.talk -= 0.1;
        trade.update(0.1);
        assert.ok(w.talk > 0);
    }
    const item = MENUS.sorvete.items[0];
    trade.choose(item);
    trade.pay(item);
    assert.equal(app.driver.cash, 100 - item.price);
    assert.equal(app.bye, w);
    assert.equal(trade.food.item.name, item.name);
});

test('o ambulante em fuga ou sem carrinho não vende e não cobra se o dono da vaga mudar', () => {
    const { trade, app, world, walkers, props, z } = counter();
    props.carts = [];
    const w = { hawk: 'milho', lane: {}, who: 12, seen: true, lx: 0, lz: z };
    walkers.push(w);
    assert.equal(trade.action, '');
    w.left = { x: 0, z: z + 0.95 };
    w.flee = {};
    assert.equal(trade.action, '');
    w.flee = null;
    w.left.broken = true;
    assert.equal(trade.action, '');
    w.left = null;
    w.hawk = 'mate';
    assert.equal(trade.act(), true);
    w.who++;
    trade.pay(MENUS.mate.items[0]);
    assert.equal(app.driver.cash, 100);
    world.sky.night = 1;
    assert.equal(trade.action, '');
});

test('ao trocar de partida o alarme e o pedido antigos não bloqueiam o balcão restaurado', () => {
    const { trade, seller, cart, props, world, app } = counter();
    let refreshed = 0;
    trade.food.stop = () => { trade.food.item = null; };
    world.parts.life.restoreVendors = () => { refreshed++; };
    assert.ok(trade.act());
    trade.alarm(cart.x, warpZ(cart.x, cart.z));
    props.carts.length = 0;
    trade.restore();
    assert.equal(trade.action, '');
    assert.ok(!trade.el.open && !trade.scare && !trade.who);
    props.carts.push(cart);
    trade.restore();
    assert.equal(refreshed, 2);
    trade.pay(MENUS.pastel.items[0]);
    assert.equal(app.driver.cash, 100);
    assert.equal(trade.find().who, seller);
    assert.equal(trade.action, 'Pedir pastel');
});

test('coco só no quiosque, inclusive nas batidas, na caixa ambulante e na hora de pagar', () => {
    for (const [kind, menu] of Object.entries(MENUS)) {
        assert.equal(menu.items.some(item => /coco/i.test(item.name) || item.use === 'coco'), ['cocos', 'quiosque'].includes(kind), kind);
    }
    for (const legacy of ['coco', 'cocos', 'quiosque']) {
        assert.equal(counter(legacy).trade.find(), null);
        assert.equal(hawkerShop({ hawk: legacy, seen: true, left: {} }), null);
    }
    const { trade, props, app, targets, player, z } = counter('bebida');
    assert.ok(trade.act());
    trade.pay(MENUS.cocos.items[0]);
    assert.equal(app.driver.cash, 100);
    assert.ok(!trade.food.item);
    props.carts = [];
    const kiosk = { x: 0, z: 40, names: ['Coco Itabaiana', 'Quiosque do Pastel'] };
    props.kiosks = [kiosk];
    player.x = -KIOSK_BAY;
    player.z = z + 4;
    targets.push({ kiosk, who: 77, h: { object: { position: { x: player.x, z: z + .55 } } } });
    assert.ok(trade.act());
    trade.pay(MENUS.cocos.items[0]);
    assert.equal(app.driver.cash, 90);
    assert.equal(trade.food.item.use, 'coco');
});

test('a barraca vende com funcionário e balcão intactos e cancela o pedido durante o acidente', () => {
    for (const key of ['counterDown', 'roofDown', 'freezerDown']) {
        const { trade, app, seller, props, player, z } = counter();
        const t = { x: 0, z: 40, len: 8 };
        props.carts = [];
        props.tents = [t];
        player.x = -1.2;
        player.z = z - .45;
        seller.h.object.position = { x: player.x, z: z - 2.52 };
        assert.equal(trade.find(), null);
        seller.counter = t;
        assert.ok(trade.act());
        t[key] = true;
        trade.pay(MENUS.mercado.items[0]);
        assert.equal(trade.action, '');
        assert.equal(app.driver.cash, 100);
        assert.ok(!trade.food.item && !trade.el.open);
    }
});

test('loja, banca e serviço local têm atendimento próprio e o mesmo postal não é cobrado duas vezes', async () => {
    const { SPOTS } = await import('../labs/santos-orla-3d/src/catalogo.js');
    const { storeMenu } = await import('../labs/santos-orla-3d/src/cardapio.js');
    for (const [type, name, menu] of [['loja', 'Loja', 'postal'], ['bar', 'Bar', 'bar'],
        ['hotel', 'Hotel', 'atendimento'], ['comida', 'Pastel do Trevo', 'pastel'], ['sorvete', 'Açaí da Barra', 'acai']]) {
        assert.equal(storeMenu({ type, name }), menu);
    }
    const { trade, app, seller, props, z } = counter();
    props.carts = [];
    const shop = { x: 0, z, menu: 'postal', name: 'Banca' };
    props.counters = [shop];
    seller.counter = { ...shop };
    assert.equal(trade.find(), null);
    seller.counter = shop;
    assert.ok(trade.act());
    assert.ok(trade.buyPostcard(SPOTS[0]));
    assert.equal(trade.buyPostcard(SPOTS[0]), false);
    assert.equal(app.driver.cash, 96);
    assert.deepEqual(app.settings.postcards, [SPOTS[0].id]);
    seller.flee = {};
    assert.equal(trade.buyPostcard(SPOTS[1]), false);
    assert.equal(app.driver.cash, 96);
});

test('os 30 módulos duplos preservam os 60 balcões e deixam a Concha Acústica livre', async () => {
    const { kioskSpots } = await import('../labs/santos-orla-3d/src/props.js');
    const { PLACES } = await import('../labs/santos-orla-3d/src/config.js');
    const modules = kioskSpots(10000);
    assert.equal(modules.length, 30);
    const concha = PLACES.concha;
    for (const k of modules) {
        assert.ok(k.names.length === 2 && k.names.every(name => MENUS[kioskMenu(name)]));
        const z = warpZ(k.x, k.z);
        assert.ok(k.x + 7 < concha.x - 31 || k.x - 7 > concha.x + 9 || z + 7 < concha.z - 25 || z - 7 > concha.z + 12);
    }
});
