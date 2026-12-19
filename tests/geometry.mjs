// Node 22.15+. Mesmo import map dos módulos de cena, sem instalar dependências.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const vendor = new URL('../labs/shared/vendor/three-0.185.1/', import.meta.url);
registerHooks({
    resolve(specifier, context, next) {
        if (specifier === 'three') return next(new URL('build/three.module.min.js', vendor).href, context);
        if (specifier.startsWith('three/addons/')) {
            return next(new URL(specifier.replace('three/addons/', 'examples/jsm/'), vendor).href, context);
        }
        return next(specifier, context);
    }
});
const { limbGeometry, profileTube, torsoGeometry } = await import('../labs/shared/realism.js');

// Em uma seção circular, o produto escalar da posição radial pela normal
// externa é positivo. A costura UV duplica a primeira coluna de vértices.
function checkSurface(mesh, axis, row = 6, sides = 16) {
    const { position, normal } = mesh.attributes;
    const get = { x: 'getX', y: 'getY', z: 'getZ' };
    for (let i = row * (sides + 1); i < (row + 1) * (sides + 1); i++) {
        let dot = 0;
        for (const key in get) {
            if (key !== axis) dot += position[get[key]](i) * normal[get[key]](i);
        }
        assert.ok(dot > 0, 'Normal invertida no eixo ' + axis + ', vértice ' + i);
    }
}

checkSurface(limbGeometry(), 'y');
checkSurface(torsoGeometry(), 'y', 6, 18);
assert.notEqual(limbGeometry({ rings: 4 }), limbGeometry({ rings: 12 }));
for (const axis of ['x', 'y', 'z']) {
    const tube = profileTube({ axis, length: 2, radius: () => 0.1 });
    checkSurface(tube, axis);
    const { position } = tube.attributes;
    const index = { x: 0, y: 1, z: 2 }[axis];
    assert.equal(position.getComponent(position.count - 2, index), -1);
    assert.equal(position.getComponent(position.count - 1, index), 1);
}

const { textureSet, pbr, disposeTextures } = await import('../labs/shared/gfx/textures.js');
const { worley2 } = await import('../labs/shared/gfx/core.js');
for (const x of [-0.25, 0, 0.75, 6.625]) {
    const [first, cell, second] = worley2(x, 1.5, 9, 4, true);
    assert.ok(first <= second);
    assert.deepEqual([first, cell], worley2(x, 1.5, 9, 4));
    const wrapped = worley2(x + 9, 1.5, 9, 4, true);
    assert.ok(Math.abs(wrapped[0] - first) < 1e-10 && Math.abs(wrapped[2] - second) < 1e-10);
}
for (const name of ['asphalt', 'sand', 'woodPlanks', 'cobble', 'cloth']) {
    const { map, normalMap, roughnessMap } = textureSet(name);
    const material = pbr(name);
    assert.equal(material.aoMap, roughnessMap);
    assert.equal(map.colorSpace, 'srgb');
    assert.equal(normalMap.colorSpace, '');
    assert.equal(roughnessMap.colorSpace, '');
    const n = normalMap.image.data;
    const arm = roughnessMap.image.data;
    let hasGroove = false;
    for (let i = 0; i < n.length; i += 4) {
        const length = Math.hypot(n[i] - 127.5, n[i + 1] - 127.5, n[i + 2] - 127.5);
        assert.ok(Math.abs(length - 127.5) < 2, name);
        assert.ok(arm[i] >= 127 && arm[i + 1] > 0);
        if (arm[i] < 220) hasGroove = true;
    }
    assert.ok(hasGroove, name);
    material.dispose();
}
disposeTextures();
