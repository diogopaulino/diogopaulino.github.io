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
