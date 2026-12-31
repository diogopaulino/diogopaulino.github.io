import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from '../labs/shared/vendor/three-0.185.1/build/three.module.min.js';
import { FOTO, Foto, photoHint } from '../labs/santos-orla-3d/src/foto.js';
import { spotById } from '../labs/santos-orla-3d/src/catalogo.js';

test('a primeira foto está ao alcance e o roteiro passa por três peças vizinhas', () => {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const [a, b, c] = FOTO.shots;
    assert.equal(new Set(FOTO.shots.map(s => s.id)).size, 3);
    assert.ok(dist(a, b) + dist(b, c) < 100);
    assert.equal(photoHint(a, dist(FOTO, a), 0, 0, 0, false), '');
    for (const s of FOTO.shots) {
        const spot = spotById(s.id);
        assert.deepEqual([s.x, s.z], [spot.lx, spot.lz]);
        assert.ok(s.radius < s.min && s.min < s.max);
        assert.ok(photoHint(s, s.min - 1, 0, 0, 0, false));
        assert.ok(photoHint(s, s.max + 1, 0, 0, 0, false));
        assert.ok(photoHint(s, s.max, 2, 0, 0, false));
    }
});

test('a mira usa a projeção da câmera e rejeita fotos de costas ou atrás de obstáculos', () => {
    for (const aspect of [375 / 667, 16 / 9]) {
        const camera = new PerspectiveCamera(70, aspect, 0.1, 3000);
        const player = { ...FOTO, speed: 0 };
        const rig = { _clearance: () => Infinity };
        const f = new Foto({ camera, player, rig });
        f.active = true;
        f.index = 0;
        f.panel = { classList: { toggle() {} } };
        f.arrow = { style: {} };
        f.hint = {};
        f.counter = {};
        f.name = {};
        const { x, y, z } = f.target;
        camera.position.set(player.x, 4.28, player.z);
        camera.lookAt(x, y, z);
        camera.updateMatrixWorld();
        f.update();
        assert.equal(f.advice, '');
        rig._clearance = () => 2;
        f.update();
        assert.match(f.advice, /livre/);
        camera.rotateY(Math.PI);
        camera.updateMatrixWorld();
        f.update();
        assert.match(f.advice, /Arraste/);
        assert.equal(f.arrow.hidden, false);
    }
});
