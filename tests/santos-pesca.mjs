import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Matrix4, Vector3 } = await import('three');
const { ANGLERS, LAND_Y } = await import('../labs/santos-orla-3d/src/config.js');
const { Crowd } = await import('../labs/santos-orla-3d/src/crowd.js');
const { pose } = await import('../labs/santos-orla-3d/src/people.js');
const { createFishing, fishingMotion } = await import('../labs/santos-orla-3d/src/pesca.js');

const crowd = new Crowd(1, true), person = crowd.add();
const right = crowd.joints.find(j => j.bone.name === 'handR').world;
const left = crowd.joints.find(j => j.bone.name === 'handL').world;
const fishing = createFishing(), kit = name => fishing.root.getObjectByName(name);
const pos = (mesh, i) => {
    const m = new Matrix4();
    kit(mesh).getMatrixAt(i, m);
    return new Vector3().setFromMatrixPosition(m);
};
const sea = { surfaceAt: (x, z, t) => 0.48 * Math.sin(t * 1.6 + x + z) };
function draw(a, t, height = 1, distance = 3) {
    person.object.position.set(a.x, LAND_Y, a.z);
    person.object.scale.setScalar(height);
    person.object.rotation.y = a.out < 0 ? Math.PI : 0;
    pose(person, 'idle', t);
    fishing.pose(person, a, t, 0.7);
    crowd.write(person);
    fishing.hold(a, right, left, t, sea, distance);
}

test('o ciclo alterna a espera, a fisgada, o recolhimento e o lançamento, mesmo com o Deck fora de vista', () => {
    const wait = fishingMotion(1, 19), bite = fishingMotion(1, 0.36), hook = fishingMotion(1, 1.16);
    assert.ok(bite.dip > wait.dip);
    assert.ok(hook.pitch > wait.pitch + 0.4 && hook.flex > wait.flex + 0.5);
    assert.ok(fishingMotion(1, 5).winding > hook.winding + 6);
    assert.equal(fishingMotion(1, 7).lift, 1);
    assert.ok(fishingMotion(1, 11.4).flight > 0.9);
    assert.equal(fishingMotion(1, 40).caught, false);
    assert.ok(fishingMotion(1, 3, 1).wind > fishingMotion(1, 3, 0).wind);
    const reused = fishingMotion(0, 60, 1);
    assert.deepEqual(fishingMotion(1, 1.16, 0, reused), hook);
    assert.notEqual(fishingMotion(0, 5).pitch, fishingMotion(1, 5).pitch);
});

test('as nove varas acompanham as palmas em ambas as bordas e as boias respeitam as ondas e o guarda-corpo', () => {
    for (let frame = 0; frame < 760; frame++) {
        const t = frame / 20;
        fishing.begin();
        for (const a of ANGLERS) {
            const s = fishingMotion(a.id, t, 0.7);
            draw(a, t, 0.88 + 0.025 * a.id);
            const palm = new Vector3(0, -0.067, 0).applyMatrix4(right);
            const reel = pos('molinetes', a.id);
            assert.ok(reel.distanceTo(palm) < 0.0002);
            assert.ok(reel.y > LAND_Y + 1.09);
            const bob = pos('boias', a.id);
            assert.ok((bob.z - a.z) * a.out > 0.9);
            if (!s.lift && !s.flight) {
                const wave = sea.surfaceAt(bob.x, bob.z, t);
                assert.ok(Math.abs(bob.y - wave - 0.035 + s.dip) < 0.0002);
            }
        }
        fishing.end();
        assert.equal(kit('molinetes').count, ANGLERS.length);
        for (const mesh of fishing.root.children) {
            if (mesh.isInstancedMesh) assert.ok(mesh.count <= mesh.instanceMatrix.count);
            else assert.ok(mesh.geometry.drawRange.count <= mesh.geometry.attributes.position.count);
        }
    }
});

test('tirar a pessoa do quadro recolhe o equipamento e de longe sobra só a silhueta da vara', () => {
    fishing.begin();
    draw(ANGLERS[1], 7);
    fishing.end();
    assert.equal(kit('tainhas').count, 1);
    assert.equal(kit('linhas').visible, true);
    fishing.begin();
    draw(ANGLERS[1], 7, 1, 45);
    fishing.end();
    assert.deepEqual(fishing.root.children.filter(c => c.visible).map(c => c.name), ['varas']);
    fishing.begin();
    fishing.end();
    assert.equal(fishing.root.visible, false);
});

test('a linha chega à boca do peixe e à boia sem folga entre segmentos', () => {
    fishing.begin();
    draw(ANGLERS[1], 7);
    fishing.end();
    const geometry = kit('linhas').geometry;
    const point = i => new Vector3().fromBufferAttribute(geometry.attributes.position, i);
    // O primeiro trecho é o do molinete. O segundo é o chicote sob a boia.
    assert.ok(pos('boias', 0).distanceTo(point(2)) < 0.0002);
    assert.ok(pos('tainhas', 0).distanceTo(point(3)) < 0.0002);
    for (let i = 6; i < geometry.drawRange.count; i += 2) assert.ok(point(i - 1).equals(point(i)));
    assert.ok(pos('boias', 0).distanceTo(point(geometry.drawRange.count - 1)) < 0.0002);
});

test('catraca, soltura do peixe e boia soam uma vez por evento, em alcance e sem tocar na pausa', () => {
    function run(hz, distance, paused = false) {
        const events = [];
        const hear = (kind, x, z) => {
            assert.ok(Number.isFinite(x + z));
            events.push(kind);
        };
        for (let i = 0; i < 14 * hz; i++) {
            const t = i / hz, a = ANGLERS[1];
            fishing.begin();
            fishing.pose(person, a, t, 0);
            fishing.hold(a, right, left, t, sea, distance, paused ? 0 : 1 / hz, hear);
            fishing.end();
        }
        return events;
    }
    for (const hz of [30, 60, 120]) assert.deepEqual(run(hz, 4), ['reel', 'fish', 'float']);
    assert.deepEqual(run(30, 25), []);
    assert.deepEqual(run(30, 4, true), []);
});
