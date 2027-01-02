import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const path = '../labs/santos-orla-3d/src/';
const T = await import('three');
const { StaticBatch, timber, steel, cloth, fragile } = await import(path + 'batch.js');
const { P } = await import(path + 'props.js');
const { indexSurface, touchMesh, shotSurface } = await import(path + 'superficies.js');
const { ImpactMarks } = await import(path + 'marcas.js');
const { Impact } = await import(path + 'acao.js');
const { LAND_Y } = await import(path + 'config.js');

const ray = (x, y = 1, z = 3) => new T.Ray(new T.Vector3(x, y, z), new T.Vector3(0,0,-1));
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-4, x + ' ≠ ' + y);
const box = (x, h = 1, d = .1) => P.box(1,h,d,x,1,0,0xececec);
function fixture(parts, removable = false) {
    const batch = Object.assign(Object.create(StaticBatch.prototype), { slices: new Map(), map: {}, material: new T.MeshBasicMaterial() });
    batch.add(parts, [{ x: 0, y: 0, z: 0 }], { real: true, removable });
    const { root } = batch.build();
    root.updateMatrixWorld();
    const mesh = root.children[0];
    assert.equal(indexSurface(mesh), true);
    const sector = { group: root, garden: { solids: [] }, surfaces: [mesh] };
    const world = { sectors: { around: () => [sector] } };
    return { mesh, g: mesh.geometry, world };
}
test('o tiro passa pelo vão e respeita o material, a face de entrada e o limite', () => {
    const { mesh, world } = fixture([timber(box(0)), steel(box(2)), cloth(box(4)), box(6)]);
    assert.equal(shotSurface(world, ray(1), 5), null);
    assert.equal(shotSurface(world, ray(0), 2.94), null);
    for (const [x, kind] of [[0,'wood'],[2,'metal'],[4,'cloth'],[6,'wall']]) {
        const hit = touchMesh(ray(x), mesh, 3);
        assert.equal(hit.kind, kind);
        near(hit.distance, 2.95);
        near(hit.normal.z, 1);
    }
    mesh.visible = false;
    assert.equal(shotSurface(world, ray(0), 5), null);
});
test('malha inclinada sem índice, com escala não uniforme e entrada pelo verso', () => {
    const mesh = new T.Mesh(new T.PlaneGeometry(2,2,30,30).toNonIndexed());
    mesh.rotation.y = .6;
    mesh.position.set(4, 1, .5);
    mesh.scale.set(1.7, 1.4, .54);
    mesh.updateMatrixWorld();
    indexSurface(mesh);
    const r = ray(4,1,-1);
    r.direction.z = 1;
    const h = touchMesh(r, mesh, 10);
    near(h.distance, 1.5);
    near(h.normal.z, -Math.cos(.6));
    near(h.normal.x, -Math.sin(.6));
    mesh.geometry.setDrawRange(0,3);
    assert.equal(touchMesh(r, mesh, 10), null);
});
test('só a vidraça atingida sai do lote e a quebra deixa a moldura livre no centro', () => {
    const { world, mesh, g } = fixture([fragile(box(0),'pane'), fragile(box(1.04),'pane'), fragile(box(2.12),'lamp'), box(0).translate(0,0,-1)]);
    const marks = new ImpactMarks(new T.Scene());
    const initial = g.index.array.slice();
    function hit(x) {
        const r = ray(x), h = shotSurface(world,r,10);
        return marks.hit(h.kind,x,1,3-h.distance,h.normal,h);
    }
    assert.equal(hit(.49), 'crack');
    for (let i=0; i<4; i++) assert.ok(marks.pos.getX(i) <= .501);
    assert.equal(hit(.17), 'break');
    assert.equal(shotSurface(world,ray(.17),10).kind, 'wall');
    assert.equal(shotSurface(world,ray(1.1),10).kind, 'pane');
    assert.equal(hit(2.14), 'break');
    assert.equal(shotSurface(world,ray(2.1),10), null);
    assert.ok(marks.pos.array.every(Number.isFinite) && marks.uv.array.every(Number.isFinite));
    marks.reset();
    assert.deepEqual(g.index.array, initial);
    assert.equal(hit(.17), 'crack');
    mesh.geometry.dispose();
    assert.equal(marks.panels.size,0);
    assert.equal(marks.mesh.visible,false);
});
test('marcas limitadas, sem perfurações no ar quando a peça sai, se move ou escurece', () => {
    const { world, mesh, g } = fixture([steel(box(0))],true);
    const marks = new ImpactMarks(new T.Scene());
    const h = shotSurface(world, ray(0), 4);
    assert.ok(h.moving);
    for (let i=0;i<100;i++) marks.hit('metal',0,1,.05,h.normal,h);
    assert.equal(marks.mesh.geometry.drawRange.count, 40*6);
    mesh.visible = false;
    marks.update();
    assert.equal(marks.mesh.visible,false);
    mesh.visible = true;
    marks.update();
    assert.equal(marks.mesh.visible,true);
    g.index.array.fill(0);
    marks.update();
    assert.equal(marks.marks.length,0);
    mesh.userData.fallen = true;
    marks.hit('metal',0,1,.05,h.normal,{mesh});
    mesh.rotation.x = .3;
    mesh.updateMatrix();
    mesh.updateMatrixWorld();
    marks.update();
    assert.equal(marks.mesh.visible,false);
});
test('o volume grosso do pedestre não fecha um vão nem oculta a superfície da água', () => {
    const { world, mesh } = fixture([box(0)]);
    mesh.position.y = LAND_Y;
    mesh.updateMatrix();
    mesh.updateMatrixWorld();
    world.ocean = { surfaceAt: () => .18 };
    world.parts = { traffic: { cars: [], forEachParked() {} } };
    const a = new Impact({ world, player: { space: { solid: () => true } }, time: 0 });
    a.people = () => {};
    const r = ray(0,LAND_Y + 1);
    near(a.trace(r.origin,r.direction,4).point.z, .05);
    r.origin.y += 1;
    assert.equal(a.trace(r.origin,r.direction,4), null);
    const h = a.trace(new T.Vector3(-1328,6,380), new T.Vector3(0,-1,0), 10);
    assert.equal(h.surface.kind,'water');
    assert.ok(Math.abs(h.point.y-.18)<.001);
});

test('o material de cada fachada vem do código normalizado da torre', async () => {
    const { MAT } = await import(path + 'fachada.js');
    const mesh = new T.Mesh(new T.PlaneGeometry(1, 1));
    mesh.position.y = 1;
    mesh.updateMatrixWorld();
    const mat = new T.BufferAttribute(new Uint8Array(16),4,true);
    mesh.geometry.setAttribute('aMat',mat);
    indexSurface(mesh);
    for (const [code, kind] of [[MAT.paint,'wall'],[MAT.glass,'glass'],[MAT.wood,'wood'],[MAT.grille,'metal']]) {
        mat.array.fill(code);
        assert.equal(touchMesh(ray(0),mesh,4).kind,kind);
    }
});

test('a camada distante usa as mesmas caixas e contornos que foram desenhados', async () => {
    const { BUILDINGS, createCity, buildingFrame } = await import(path + 'city.js');
    const city = createCity({ id: 'low' });
    const b = BUILDINGS.find(b => !b.osm?.outline && !b.lean && b.h > 8);
    const m = buildingFrame(b, new T.Matrix4());
    const eye = new T.Vector3(0,1,b.d/2 + .3).applyMatrix4(m);
    const r = new T.Ray(eye,new T.Vector3(0,0,-1).transformDirection(m));
    const first = city.surface(r,.35);
    assert.equal(first.mesh,city.root);
    near(first.distance,.3);
    city.cover([b],true);
    assert.equal(city.surface(r,.35),null);
    city.cover([b],false);
    near(city.surface(r,.35).distance,.3);
    const g = city.root.children[0].geometry;
    const p = (i) => new T.Vector3().fromBufferAttribute(g.attributes.position, g.index.array[i]);
    const a = p(0), normal = p(1).sub(a).cross(p(2).sub(a)).normalize();
    const center = a.add(p(1)).add(p(2)).multiplyScalar(1/3);
    const hit = city.surface(new T.Ray(center.addScaledVector(normal,.05),normal.negate()),.1);
    assert.equal(hit.mesh,city.root.children[0]);
    near(hit.distance,.05);
});

test('na Ilha das Palmas a trajetória usa a montagem local sem testar a cidade sob o mesmo meridiano', () => {
    const { mesh } = fixture([timber(box(0))]);
    mesh.position.z = 1600;
    mesh.updateMatrix();
    mesh.updateMatrixWorld();
    const world = { parts: { palmas: { surfaces:[mesh], trees:[] } } };
    near(shotSurface(world,ray(0,1,1602),4).distance,1.95);
    assert.equal(shotSurface(world,ray(0,3,1602),4),null);
    delete world.parts.palmas.surfaces;
    assert.equal(shotSurface(world,ray(0,1,1602),4),undefined);
});
