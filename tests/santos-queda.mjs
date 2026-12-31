import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Matrix4, Vector3 } = await import('three');
const { Reacoes, fallenBike } = await import('../labs/santos-orla-3d/src/queda.js');
const { createHuman, poseHuman } = await import('../labs/shared/gfx/human.js');

function fixture() {
    const player = { x: 0, z: 0 };
    const crowd = new Reacoes();
    const walker = { h: createHuman() };
    const rider = { h: createHuman(), cur: 5 };
    walker.h.object.position.set(1, 0, 2);
    rider.h.object.position.set(2, 0, 0);
    const space = { solid: () => false };
    const update = (dt) => {
        crowd.begin(dt, player, space);
        crowd.register(walker);
        crowd.register(rider, rider.taken ? 'person' : 'bike');
    };
    update(0);
    return { player, crowd, walker, rider, update, space };
}

test('um impacto interrompe novos acertos, assusta testemunhas e permite levantar', () => {
    const { crowd, walker, rider, update, space } = fixture();
    space.solid = (x) => x > 1.52;
    assert.equal(crowd.hit(walker, 'person', 1, 0, 18), true);
    assert.ok(walker.fall.slide <= 0.52);
    assert.equal(crowd.hit(walker, 'person', 1, 0, 18), false);
    const active = [];
    crowd.forEachTarget((p) => active.push(p));
    assert.deepEqual(active, [rider]);
    update(0.65);
    poseHuman(walker.h);
    crowd.pose(walker);
    assert.ok(walker.h.bones.hips.position.y < 0.21);
    poseHuman(rider.h);
    crowd.pose(rider);
    assert.notEqual(rider.h.bones.head.rotation.y, 0);
    update(2);
    assert.equal(rider.alarm, null);
    assert.ok(walker.fall);
    update(3);
    assert.equal(walker.fall, null);
    assert.equal(crowd.hit(walker, 'person', -1, 0, 3), true);
});

test('após amortecer a queda, mãos, calcanhares e cabeça repousam próximos do solo', () => {
    for (const s of [-1, 1]) {
        const { crowd, walker, update } = fixture();
        crowd.hit(walker, 'person', s, 0, 11);
        update(1.1);
        poseHuman(walker.h);
        crowd.pose(walker);
        walker.h.object.updateMatrixWorld(true);
        for (const name of ['handL', 'handR', 'footL', 'footR', 'head']) {
            const height = walker.h.bones[name].matrixWorld.elements[13];
            assert.ok(height >= 0 && height <= 0.2, name + ' a ' + height + ' m');
        }
    }
});

test('o quadro da bike se inclina durante a queda e só pode ser usado após a recuperação', () => {
    const { crowd, rider, update } = fixture();
    assert.ok(crowd.hit(rider, 'bike', 0.8, 0.6));
    update(0.75);
    const m = fallenBike(rider, new Matrix4(), new Vector3(), new Vector3(1, 1, 1));
    assert.ok(m.elements.every(Number.isFinite));
    assert.ok(Math.abs(m.elements[5]) < 0.2);
    assert.equal(crowd.nearBike(0, 0), null);
    update(5);
    assert.equal(crowd.nearBike(0, 0), rider);
});

test('a transferência confere distância e barreira, não duplica a bike e mantém a pessoa', () => {
    const { crowd, rider, space, player, update } = fixture();
    assert.equal(crowd.nearBike(-1, 0), null);
    space.solid = (x) => x > 0.5 && x < 1.5;
    assert.equal(crowd.nearBike(0, 0), null);
    space.solid = () => false;
    const offer = crowd.nearBike(0, 0);
    assert.equal(offer, rider);
    player.x = -5;
    assert.equal(crowd.takeBike(offer), false);
    player.x = 0;
    assert.equal(crowd.takeBike(offer), true);
    assert.equal(crowd.takeBike(offer), false);
    update(0.3);
    assert.equal(crowd.nearBike(0, 0), null);
    let type;
    crowd.forEachTarget((p, k) => { if (p === rider) type = k; });
    assert.equal(type, 'person');
    crowd.begin(0.1, player, space);
    assert.equal(crowd.hit(rider, 'person', 1, 0, 8), false, 'alvo fora da janela ativa');
});

test('troca de bicicleta mantém a cor do quadro e devolve a pintura original ao desmontar', async () => {
    const { Color } = await import('three');
    const { SharedBike } = await import('../labs/santos-orla-3d/src/bike.js');
    const { BIKE } = await import('../labs/santos-orla-3d/src/config.js');
    const { crowd, player, rider, update } = fixture();
    player.bike = new SharedBike(BIKE.color, BIKE.accent);
    const attr = player.bike.object.geometry.attributes.color;
    const original = attr.array.slice();
    rider.color = new Color(0x22aa88);
    assert.equal(crowd.takeBike(rider), true);
    player.riding = true;
    update(0.2);
    assert.equal(new Color().fromBufferAttribute(attr, 0).getHex(), rider.color.getHex());
    player.riding = false;
    update(0.2);
    assert.deepEqual(attr.array, original);
});
