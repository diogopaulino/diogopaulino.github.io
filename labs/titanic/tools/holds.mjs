/**
 * holds — o que existe para se agarrar ao lado de cada célula de nav.bin, medido na geometria do navio.
 * Uso: node tools/holds.mjs <raiz http> <saida.bin>   (precisa de Playwright e do site servido em HTTP; rode depois de nav.mjs)
 *
 * De cada célula com vizinha faltando saem raios horizontais nesse rumo, de 0,15 a 1,95 m do piso, até 1,2 m.
 * Um byte por célula, na ordem de nav.bin: 0 = nada; senão tipo × 64 + distância em passos de 2 cm.
 * Tipo 1 = baixo (braçola, cabeço, até 0,85 m), 2 = guarda (até 1,35 m), 3 = parede.
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [,, root, out] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
await p.route('**/__nav.html', (r) => r.fulfill({ contentType: 'text/html', body: `<script type="importmap">{"imports":{"three":"/labs/shared/vendor/three-0.185.1/build/three.module.min.js","three/addons/":"/labs/shared/vendor/three-0.185.1/examples/jsm/"}}</script>` }));
await p.goto(root + '/__nav.html');
const res = await p.evaluate(async () => {
    const THREE = await import('three');
    const { createShip } = await import('/labs/titanic/src/ship.js?v=7');
    const { loadNav, createNav } = await import('/labs/titanic/src/nav.js?v=7');
    const nav = createNav(await loadNav()); const ship = await createShip();
    const tris = []; const bins = new Map(); const v = [0, 1, 2].map(() => new THREE.Vector3());
    const key = (x, z) => Math.floor(z + 200) * 100 + Math.floor(x + 50);
    for (const part of ship.parts) {
        if (/^(wire|rope|void|halo)$/.test(part.name.split('__')[0])) continue;
        const pos = part.geometry.attributes.position; const idx = part.geometry.index;
        for (let t = 0; t < idx.count; t += 3) {
            for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx.getX(t + k)).applyMatrix4(part.matrix);
            if (Math.max(v[0].y, v[1].y, v[2].y) < 6 || Math.min(v[0].y, v[1].y, v[2].y) > 25) continue;
            const id = tris.length; tris.push(v.flatMap((q) => [q.x, q.y, q.z]));
            for (let z = Math.floor(Math.min(v[0].z, v[1].z, v[2].z)); z <= Math.max(v[0].z, v[1].z, v[2].z); z++) for (let x = Math.floor(Math.min(v[0].x, v[1].x, v[2].x)); x <= Math.max(v[0].x, v[1].x, v[2].x); x++) { const k = key(x, z); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(id); }
        }
    }
    const ray = new THREE.Ray(); const A = new THREE.Vector3(); const B = new THREE.Vector3(); const C = new THREE.Vector3(); const hit = new THREE.Vector3();
    const list = new Uint8Array(nav.N); const count = [0, 0, 0, 0];
    for (let i = 0; i < nav.N; i++) {
        const g = nav.way[i]; if (g !== g) continue;
        const sx = Math.sin(g); const sz = Math.cos(g); const near = new Set();
        for (let d = -.3; d <= 1.3; d += .4) for (const o of [-.3, 0, .3]) for (const t of bins.get(key(nav.X[i] + sx * d + sz * o, nav.Z[i] + sz * d - sx * o)) ?? []) near.add(t);
        let low = 0; let tall = 0; let far = 9;
        ray.direction.set(sx, 0, sz);
        for (let h = .15; h < 2; h += .1) {
            let best = 1.2;
            for (const o of [-.14, 0, .14]) for (const t of near) {
                const q = tris[t]; ray.origin.set(nav.X[i] + sz * o, nav.Y[i] + h, nav.Z[i] - sx * o); A.set(q[0], q[1], q[2]); B.set(q[3], q[4], q[5]); C.set(q[6], q[7], q[8]);
                if (ray.intersectTriangle(A, B, C, false, hit)) best = Math.min(best, hit.distanceTo(ray.origin));
            }
            if (best >= 1.2) continue;
            if (h < 1.36) { low = h; far = Math.min(far, best); } else tall++;
        }
        const type = low < .3 ? 0 : tall > 3 && low > .8 ? 3 : low < .85 ? 1 : 2; count[type]++;
        if (type) list[i] = type * 64 + Math.min(63, Math.round(far * 50));
    }
    return { list: [...list], count, tris: tris.length };
});
await b.close();
writeFileSync(out, Buffer.from(res.list));
console.log('células', res.list.length, 'triângulos', res.tris, 'nada/baixo/guarda/parede', res.count.join(' '));
