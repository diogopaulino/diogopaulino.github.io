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
const { createHero, poseHero, HERO_PRESETS } = await import('../labs/shared/gfx/hero.js');
const { createHuman } = await import('../labs/shared/gfx/human.js');

function checkSkin(mesh) {
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    assert.equal(skinIndex.array.byteLength + skinWeight.array.byteLength, skinIndex.count * 12);
    for (let i = 0; i < skinIndex.count; i++) {
        let total = 0;
        for (let j = 0; j < 4; j++) {
            assert.ok(skinIndex.getComponent(i, j) < mesh.skeleton.bones.length);
            total += skinWeight.getComponent(i, j);
        }
        assert.ok(Math.abs(total - 1) < 1e-6);
    }
}

// Detail 0 não requer canvas. Exercita também as proporções não humanas e a
// passagem da fase negativa para a positiva ao andar para trás.
checkSkin(createHuman().object);
for (const preset of Object.keys(HERO_PRESETS)) {
    const h = createHero({ preset, detail: 0 });
    checkSkin(h.mesh);
    for (const mode of ['walk', 'sneak', 'run']) {
        for (let i = -24; i <= 24; i++) {
            poseHero(h, mode, i * Math.PI / 12, mode === 'run' ? 1.25 : 1);
            h.object.updateMatrixWorld();
            for (const b of h.mesh.skeleton.bones) assert.ok(b.matrixWorld.elements.every(Number.isFinite));
        }
    }
    h.dispose();
}

// Mede o deslizamento longitudinal real do tornozelo durante o apoio.
// O personagem avança exatamente speed * dt, com a fase calculada pelo kit.
for (const [mode, speed, start, end] of [['walk', 1.4, 0.25, 0.75], ['run', 4.6, 0.4, 0.6]]) {
    const h = createHero({ detail: 0 });
    const z = [];
    for (let i = 0; i < 240; i++) {
        h.object.position.z += speed / 120;
        h.update(1 / 120, { mode, speed, blend: 0 });
        const cycle = h.phase / (2 * Math.PI);
        if (cycle > end) break;
        if (cycle < start) continue;
        h.object.updateMatrixWorld();
        z.push(h.bones.footL.matrixWorld.elements[14]);
    }
    const slip = Math.max(...z) - Math.min(...z);
    assert.ok(z.length > 10 && slip < 0.015, mode + ' · deslocamento em apoio ' + slip);
    console.log(mode, z.length, 'amostras de apoio, variação longitudinal', (slip * 1000).toFixed(1), 'mm');
    h.dispose();
}

// Nos detalhes 0 e 1 o cabelo divide o material com a pele. Quem troca o rosto
// por fora (Jornada do Anel) depende destas faixas para não deixar o elenco careca.
for (const [hairStyle, expected] of [['long', true], ['curly', true], ['bald', false]]) {
    const h = createHero({ detail: 0, hairStyle, beard: 'none', brows: 0 });
    const { hair } = h.mesh.geometry.userData;
    const { count } = h.mesh.geometry.attributes.position;
    assert.equal(hair.length > 0, expected, hairStyle + ' · faixas de cabelo');
    for (const [from, to] of hair) assert.ok(from < to && to <= count);
    h.dispose();
}
