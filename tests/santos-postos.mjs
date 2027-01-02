import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Box3, PlaneGeometry } = await import('three');
const { P, postoSpots } = await import('../labs/santos-orla-3d/src/props.js');
const { culturalEntrance, culturalSign } = await import('../labs/santos-orla-3d/src/postos-culturais.js');

test('as duas entradas culturais usam o lado do jardim sem aumentar a área ocupada no piso', () => {
    const places = postoSpots();
    assert.equal(places.length, 7);
    for (const id of [4, 5]) {
        const p = places.find(q => q.id === id);
        const parts = culturalEntrance(P, p);
        const low = new Box3();
        for (const g of parts) {
            g.computeBoundingBox();
            assert.ok(g.boundingBox.min.z < -p.d / 2);
            if (g.boundingBox.min.y < 2.2) low.union(g.boundingBox);
        }
        assert.ok(low.min.z >= -p.d / 2 - .4);
        assert.ok(low.min.x >= -p.hx && low.max.x <= p.hx);
        assert.equal(parts.filter(g => g.userData.fragile === 'lamp').length, 1);
        assert.equal(parts.filter(g => g.attributes.aSurf?.getX(0) < .095).length, 2);
    }
});

test('as placas no jardim ficam à frente da marquise e distinguem as instituições', () => {
    const texts = [];
    const ctx = {
        beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, fill() {}, fillRect() {},
        fillText(text) { texts.push(text); }
    };
    const batch = {
        sign(w, h, width, height, paint) {
            paint(ctx, w, h);
            return new PlaneGeometry(width, height);
        }
    };
    for (const p of postoSpots().filter(q => q.id === 4 || q.id === 5)) {
        const face = culturalSign(batch, p);
        assert.ok(face.attributes.normal.getZ(0) < -.99);
        assert.ok(face.attributes.position.getZ(0) < -p.d / 2 - 1);
        assert.ok(texts.includes(p.id === 4 ? 'Cine Arte' : 'Marcel Rodrigues Paes'));
    }
});

test('resgate e soltura encontram o posto mesmo durante a montagem de um setor sem posto', async () => {
    const { setRange } = await import('../labs/santos-orla-3d/src/config.js');
    const { nearestPost } = await import('../labs/santos-orla-3d/src/props.js');
    const posto = postoSpots().find(p => p.id === 4);
    try {
        setRange(0, 176);
        assert.deepEqual(postoSpots(), []);
        assert.equal(nearestPost(posto.x).id, 4);
        assert.ok(Math.abs(nearestPost(posto.x, 40).x - posto.x) > 40);
    } finally {
        setRange();
    }
});
