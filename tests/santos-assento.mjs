import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Vector3 } = await import('three');
const { ASSENTO, sitOn } = await import('../labs/santos-orla-3d/src/assento.js');
const { bandGone, bandScale, hasSand } = await import('../labs/santos-orla-3d/src/config.js');
const { createHuman } = await import('../labs/shared/gfx/human.js');

test('o corpo apoia no assento: quadril acima do tampo, costas à frente do encosto e pé no chão', () => {
    for (const [name, seat] of Object.entries(ASSENTO)) for (const sex of ['m', 'f']) for (const e of [0.9, 1, 1.08]) {
        const h = createHuman();
        h.object.scale.setScalar(e);
        sitOn(h, seat, seat.low ? 'lounge' : 'sit', 2, { sex, who: 3 });
        h.object.updateMatrixWorld(true);
        const at = (b) => h.bones[b].getWorldPosition(new Vector3());
        const hips = at('hips');
        assert.ok(Math.abs(hips.y - seat.h - 0.133 * e) < 1e-6, `${name}: quadril a ${hips.y}`);
        if (seat.back > -1) assert.ok(hips.z - 0.12 * e > seat.back - Math.tan(seat.tilt) * 0.133 * e, `${name}: costas dentro do encosto`);
        for (const b of ['footL', 'footR']) assert.ok(at(b).y > 0.05 * e && at(b).y < 0.2, `${name}: ${b} a ${at(b).y}`);
    }
});

test('perna cruzada passa por cima da outra', () => {
    const h = createHuman();
    sitOn(h, ASSENTO.banco, 'cross', 2);
    h.object.updateMatrixWorld(true);
    const y = (b) => h.bones[b].getWorldPosition(new Vector3()).y;
    assert.ok(y('footR') > y('footL') + 0.25);
});

test('praia estreita continua praia: guarda-sol e cadeira não somem do lote', () => {
    let narrow = 0;
    for (let x = -3600; x < 3500; x += 20) {
        if (!hasSand(x) || bandScale(x, 100) > 0.3 || bandScale(x, 100) < 0.12) continue;
        narrow++;
        assert.equal(bandGone(x, 100), false);
    }
    assert.ok(narrow > 20);
});

test('o jogador passa do corpo em pé ao assento sem perder nenhum osso', async () => {
    const { Player } = await import('../labs/santos-orla-3d/src/player.js');
    const { createHuman } = await import('../labs/shared/gfx/human.js');
    const p = Object.assign(Object.create(Player.prototype), { human: createHuman({}), idleT: 0 });
    for (const k of [0, 0.5, 1]) p.settleIn({ kind: ASSENTO.banco, mode: 'sit' }, k);
    for (const [name, b] of Object.entries(p.human.bones)) assert.ok(Number.isFinite(b.quaternion.x + b.quaternion.w), name);
});
