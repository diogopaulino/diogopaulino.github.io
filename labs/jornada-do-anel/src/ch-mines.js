/**
 * IX — As Minas. Salão subterrâneo de colunas colossais, escadaria, braseiros,
 * cristais, a ponte estreita sobre o abismo e o portão de saída. Sem sol: a luz
 * vem do fogo e do cajado do mago, que acompanha o portador.
 *
 * Planta (eixo +Z):   0…46 salão alto (y = 0) · 46…54 escadaria (12 degraus de 0,25 m)
 *                     54…74 salão baixo (y = −3) · 74…92 ponte (2,6 m de largura, lombada de 0,5 m)
 *                     92…112 patamar e portão. Cair abaixo de y = −8 é derrota.
 */

import * as THREE from 'three';
import { smoothstep } from '../../shared/gfx/core.js';
import { ChapterWorld, own, makePage, lightShaft, halo, addFire, addAmbient } from './world.js?v=42';
import { Batch, mat, trs, block, column, arch, stairs, crystal, stoneBridge, addBrazier } from './build.js?v=41';
import { makeGoblin, GoblinAI, makeWizard, turnTo } from './actors.js?v=42';
import { Duel } from './duel.js?v=42';
import { makeStaff } from './ch-shire.js?v=42';

const HALF = 17; // meia largura do salão
const LOW = -3;

/** Silhueta animada. O Balrog fica fora da ponte, que usa a própria colisão. */
function makeBalrog(world) {
    const body = new THREE.Group();
    const rock = new THREE.MeshStandardMaterial({ color: 0x221b19, roughness: 0.86, metalness: 0.19, emissive: 0x30120b });
    const ash = new THREE.MeshStandardMaterial({ color: 0x131217, roughness: 0.91, emissive: 0x290b06, side: THREE.DoubleSide });
    const fire = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6519).multiplyScalar(2.1), toneMapped: false });
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc36b).multiplyScalar(2.5), toneMapped: false });
    const shard = new THREE.IcosahedronGeometry(1, 1);
    const shape = (x, y, z, sx, sy, sz, rz = 0) => {
        const part = new THREE.Mesh(shard, rock);
        part.position.set(x, y, z);
        part.scale.set(sx, sy, sz);
        part.rotation.z = rz;
        body.add(part);
    };
    const vein = (target, path, thickness, material) => {
        const curve = new THREE.CatmullRomCurve3(path.map(point => new THREE.Vector3(...point)));
        target.add(own(new THREE.Mesh(new THREE.TubeGeometry(curve, world.low ? 9 : 17, thickness, 5, false), material)));
    };
    shape(0, 0.65, 0.11, 0.64, 2.6, 0.69, -0.35);
    shape(0.95, 0.9, -0.22, 0.63, 2.3, 0.69, 0.2);
    shape(0, 2.5, -0.05, 1.12, 1.45, 0.81);
    shape(0, 4.15, 0.01, 1.65, 1.95, 1.07);
    shape(0, 5.99, 0.25, 0.73, 0.9, 0.67);
    shape(0, 5.64, 0.53, 0.49, 0.54, 0.54);
    vein(body, [[0.34, 5.32, 0.7], [-0.27, 4.88, 0.97], [0.35, 3.94, 1.02], [-0.07, 3.28, 0.91]], 0.064, fire);
    vein(body, [[-0.32, 5.61, 0.94], [0, 5.48, 1.04], [0.33, 5.62, 0.94]], 0.04, core);
    const wings = [];
    for (const side of [-1, 1]) {
        shape(side * 1.6, 4.52, -0.02, 0.87, 1.4, 0.81, side * 0.6);
        shape(side * 2.34, 3.35, 0.14, 0.54, 1.32, 0.65, side * 0.48);
        shape(side * 2.76, 2.55, 0.26, 0.42, 0.62, 0.42, side * 0.45);
        vein(body, [[side * 0.49, 6.25, 0.48], [side * 0.99, 6.34, 0.39], [side * 1.25, 6.81, 0.18], [side * 1.05, 7.42, 0.04]], 0.19, rock);
        vein(body, [[side * 1.04, 7.25, 0.04], [side * 0.98, 7.62, 0.04]], 0.085, rock);
        vein(body, [[side * 0.11, 6.04, 0.93], [side * 0.39, 6.14, 0.89]], 0.07, core);
        vein(body, [[side * 0.81, 4.61, 0.99], [side * 1.26, 4.29, 0.97], [side * 1.94, 3.63, 0.57]], 0.059, fire);
        const wing = new THREE.Group();
        wing.position.set(side * 0.78, 4.67, -0.54);
        wing.scale.x = side;
        const edge = new THREE.Shape();
        edge.moveTo(0, 0);
        edge.quadraticCurveTo(2.3, 3.7, 5.7, 3.05);
        edge.quadraticCurveTo(4.57, 2.24, 6.2, 0.27);
        edge.quadraticCurveTo(3.85, 1.39, 4.31, -1.71);
        edge.quadraticCurveTo(2.31, -0.43, 2.38, -2.3);
        edge.quadraticCurveTo(1.19, -0.92, 0, -0.7);
        wing.add(own(new THREE.Mesh(new THREE.ShapeGeometry(edge, 12), ash)));
        vein(wing, [[0, 0, 0.04], [1.7, 1.94, 0.37], [3.58, 2.91, 0.21], [5.7, 3.05, 0.04]], 0.1, rock);
        vein(wing, [[1.36, 1.22, 0.37], [2.55, 1.93, 0.22], [3.88, 2.64, 0.1]], 0.037, fire);
        body.add(wing);
        wings.push(wing);
    }
    vein(body, [[2.74, 2.47, 0.41], [3.24, 2.82, 0.59], [3.83, 3.45, 0.38], [4.1, 4.41, 0.14], [4.35, 4.87, 0.13]], 0.17, fire);
    vein(body, [[3.26, 2.87, 0.72], [3.77, 3.41, 0.5], [4.28, 4.58, 0.21]], 0.051, core);
    return { body, wings, dispose: () => [rock, ash, fire, core, shard].forEach(asset => asset.dispose()) };
}

export function buildMines(ctx) {
    const world = new ChapterWorld(ctx);
    const { tier } = ctx;
    const q = world.q;
    world.bounds = { minX: -15, maxX: 15, minZ: -3, maxZ: 109 };
    world.spawn = { x: 0, z: 2, yaw: 0 };
    world.overview.set(5, 4, -9);
    world.overviewLook.set(0, 3, 18);
    world.gear = { drawn: true, lantern: true };
    world.fallY = -8;
    world.shadowZ = 72;
    world.fogBase = -30;
    /* Câmera presa ao salão: paredes internas em |x| = 15,8 (pilastras), fundo em
       z = −4, portão em z ≈ 111 e teto em y = 16. Sem isso, com o portador no
       início (z = 2) e a câmera 5 m atrás, ela nascia dentro da parede do fundo. */
    world.camBounds = { minX: -15.2, maxX: 15.2, minZ: -3.6, maxZ: 110.6, maxY: 15.2 };

    const bridge = stoneBridge({ length: 18, width: 2.6, rise: 0.5, arches: 2, depth: 3.4, rail: false });
    world.ground = (x, z) => {
        if (z < 46) return 0;
        if (z < 54) return Math.max(LOW, -Math.ceil((z - 46) / (8 / 12) + 0.001) * 0.25 + 0.25);
        if (z < 74) return LOW;
        if (z < 92) return Math.abs(x) < 1.3 ? LOW + bridge.deck(z - 83) : -40;
        return LOW;
    };
    /* Parapeito invisível (jogo infantil): a ponte não tem corrimão e a fenda
       engolia o portador a um passo torto. Cilindros ao longo das bordas do
       tabuleiro (|x| = 1,3) e da boca do abismo (z = 74 e z = 92) seguram o
       passo; o tabuleiro tem 2,6 m e o portador 0,42 m de raio. */
    const RAIL = 0.45;
    for (const sx of [-1, 1]) {
        world.addWall(sx * (1.3 + RAIL), 73.4, sx * (1.3 + RAIL), 92.6, RAIL, { top: 0.4 });
        world.addWall(sx * (1.3 + RAIL), 73.6 - RAIL, sx * 15.5, 73.6 - RAIL, RAIL, { top: 0.4 });
        world.addWall(sx * (1.3 + RAIL), 92.4 + RAIL, sx * 15.5, 92.4 + RAIL, RAIL, { top: 0.4 });
    }
    world.applyAtmosphere = (stage) => {
        // Reflexo frio dos cristais nas pedras escuras, inclusive na ponte
        // que fica fora do alcance da luz direta dos braseiros.
        stage.fill.intensity = 0.95;
        stage.fill.color.set(0xa1beec);
    };

    const batch = new Batch();
    const DARK = 0xa8acb4;
    // pisos
    batch.add('slateDark', block(HALF * 2, 1, 52, 0.05), trs(0, -1, 20), 0xffffff, 2.2);
    batch.add('slateDark', block(HALF * 2, 1, 20, 0.05), trs(0, LOW - 1, 64), 0xf0e8e0, 2.2);
    batch.add('slateDark', block(HALF * 2, 1, 22, 0.05), trs(0, LOW - 1, 103), 0xf0e8e0, 2.2);
    batch.add('stoneDark', stairs({ n: 12, run: 8 / 12, riser: 0.25, width: HALF * 2 }), trs(0, LOW, 54, Math.PI), 0xffffff, 1.6);
    // bordas do abismo (paredes que descem na escuridão)
    batch.add('rockDark', block(HALF * 2, 40, 2, 0.1), trs(0, LOW - 40.5, 73), 0x9a9088, 4);
    batch.add('rockDark', block(HALF * 2, 40, 2, 0.1), trs(0, LOW - 40.5, 93), 0x9a9088, 4);
    // paredes laterais com pilastras e teto
    for (const sx of [-1, 1]) {
        batch.add('stoneDark', block(2, 64, 122, 0.1), trs(sx * (HALF + 1), -44, 53), DARK, 3);
        for (let z = 4; z <= 104; z += 9) {
            batch.add('stoneDark', block(1.6, 22, 2.2, 0.12), trs(sx * (HALF - 0.4), LOW, z), 0xc8c0b8, 2.4);
        }
    }
    batch.add('rockDark', block(HALF * 2 + 4, 2, 122, 0.1), trs(0, 17, 53), 0x8a827c, 5);
    batch.add('stoneDark', block(HALF * 2 + 4, 26, 2, 0.1), trs(0, -6, -5), DARK, 3);
    batch.add('stoneDark', block(HALF * 2 + 4, 26, 2, 0.1), trs(0, -6, 113), DARK, 3);
    // vigas de pedra em arco entre as colunas (travam o teto a cada vão)
    for (let z = 4; z <= 40; z += 9) {
        batch.add('stoneDark', arch({ span: 13.2, pier: 1.3, rise: 9.5, thick: 1.6, crown: 1.0, ogival: 2.4 }), trs(0, 0, z), 0xd0c8c0, 3);
    }
    // colunas colossais
    const cols = [];
    for (let z = 4; z <= 40; z += 9) cols.push([8, 0, z], [-8, 0, z]);
    for (const z of [59, 69]) cols.push([8, LOW, z], [-8, LOW, z]);
    for (const z of [97, 106]) cols.push([6.5, LOW, z], [-6.5, LOW, z]);
    cols.forEach(([x, y, z], i) => {
        if (world.low && i % 2 && z > 50) return;
        batch.add('stoneDark', column({ height: 17 - y, radius: 1.15, flutes: 8, depth: 0.07, capital: 1.2, base: 1.3 }), trs(x, y, z, i * 0.4), 0xd8d0c8, 2.6);
        world.addCollider(x, z, 1.75, { block: true, top: 20 });
    });
    // ponte
    for (const [, g] of bridge.parts) batch.add('stoneDark', g, trs(0, LOW, 83), 0xe0d8d0, 1.8);
    // portão de saída: arco ogival com folhas de luz do dia
    batch.add('stoneDark', arch({ span: 4.4, pier: 1.6, rise: 4.2, thick: 2.2, crown: 1.6, ogival: 1.2 }), trs(0, LOW, 111.2), 0xe8e0d8, 2);
    // braseiros
    const braziers = [[-5, 0, 9], [5, 0, 27], [-5, 0, 44], [6, LOW, 57], [-6, LOW, 70], [3.4, LOW, 95], [-3.4, LOW, 104]];
    braziers.forEach(([x, y, z]) => {
        addBrazier(batch, trs(x, y, z));
        world.addCollider(x, z, 0.5, { top: 1.5 });
    });
    const tomb = { x: -11.4, z: 35.8, yaw: -0.16 };
    batch.add('stoneDark', block(2.85, 0.69, 1.45, 0.1), trs(tomb.x, 0, tomb.z, tomb.yaw), 0xb3afa3, 1.55);
    batch.add('stoneLight', block(3.06, 0.2, 1.6, 0.06), trs(tomb.x, 0.69, tomb.z, tomb.yaw), 0xd8cfbb);
    batch.add('stoneBlock', block(2.22, 0.08, 0.64, 0.025), trs(tomb.x, 0.89, tomb.z, tomb.yaw), 0xb2a08c);
    world.addCollider(tomb.x, tomb.z, 1.18, { top: 0.97 });
    world.addInteract({ ...tomb, r: 2.8, id: 'balin', kind: 'talk', speaker: 'Túmulo de Balin', label: 'Ler a lápide de Balin', done: false,
        lines: ['Balin, filho de Fundin, Senhor de Moria.', 'O diário ao lado da pedra termina durante o ataque. As marcas na porta ainda estão frescas.'] });
    // cristais nas paredes
    const gems = [[-15.2, 0, 17, 1], [15.3, 0, 35, 1.3], [-15, LOW, 63, 1.5], [15.2, LOW, 66, 1.1], [-12, LOW, 100, 1.2], [14.6, 0, 6, 0.9]];
    gems.forEach(([x, y, z, s], i) => {
        for (let k = 0; k < 6; k++) {
            const a = k * 1.1 + i;
            batch.add('crystal', crystal((0.7 + (k % 3) * 0.5) * s, (0.13 + (k % 2) * 0.06) * s),
                trs(x + Math.cos(a) * 0.35 * s, y - 0.1, z + Math.sin(a) * 0.5 * s, a, 1, Math.cos(a) * 0.35, Math.sin(a) * 0.35 - Math.sign(x) * 0.25), 0xffffff, 0);
        }
        const h = halo(0x6fd8ff, 3.2 * s, 0.3);
        h.position.set(x - Math.sign(x) * 0.3, y + 0.8, z);
        world.group.add(h);
        world.addCollider(x, z, 0.8, { top: 2 });
    });
    world.group.add(own(batch.build({ name: 'minas' })));
    mat('crystal').vertexColors = true;

    // Alterna luz quente dos braseiros com faixas de luz fria. No celular
    // as três luzes cobrem a chegada, o primeiro combate e a ponte.
    const lit = world.low ? [0, 4] : [0, 1, 2, 4];
    braziers.forEach(([x, y, z], i) => addFire(world, x, y + 1.3, z, { size: 1.5, light: tier === 'high' || lit.includes(i), intensity: 34, distance: 27 }));
    for (const [x, y, z] of [gems[0], gems[2]]) world.addLight(x - Math.sign(x) * 2.2, y + 2, z, 0x58c8ff, 58, 24);

    // luz do dia atrás do portão
    const day = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 7.6), new THREE.MeshBasicMaterial({ color: 0xffdeb1, toneMapped: false }));
    day.material.color.multiplyScalar(3);
    day.userData.own = true;
    // A parede de fundo começa em z=112. O vão iluminado precisa ficar
    // entre ela e a face frontal do arco (z=110,1).
    day.position.set(0, LOW + 3.75, 111.8);
    day.rotation.y = Math.PI;
    world.group.add(day);
    const shaft = lightShaft(7, 2.6, 0xffe6b0);
    shaft.position.set(0, LOW, 109.5);
    world.group.add(shaft);
    const exitLight = new THREE.SpotLight(0xffe2b0, 230, 33, 0.68, 0.74, 1.4);
    exitLight.position.set(0, LOW + 4, 112);
    exitLight.target.position.set(0, LOW, 100);
    world.group.add(exitLight, exitLight.target);
    world.addInteract({ x: 0, z: 108, r: 2.8, id: 'exit', kind: 'goal', label: 'Sair de Moria', done: false });
    world.goal = 'exit';

    // brilho de brasa no fundo do abismo
    const ember = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 18), new THREE.MeshBasicMaterial({ color: 0xff4a12, transparent: true, opacity: 0.5, fog: false }));
    ember.userData.own = true;
    ember.rotation.x = -Math.PI / 2;
    ember.position.set(0, -34, 83);
    world.group.add(ember);
    const emberLight = new THREE.PointLight(0xff5a1c, 145, 46, 1.2);
    emberLight.position.set(0, -12, 83);
    world.group.add(emberLight);
    // Contraluz sob o tabuleiro. A corrente ascendente levanta brasas
    // nos dois lados do vão sem riscar o piso por onde o jogador corre.
    for (const side of [-1, 1]) {
        const glow = halo(0xff4c13, 18, 0.44);
        glow.position.set(side * 5.8, -6.7, 84);
        world.group.add(glow);
        world.disposers.push(() => glow.material.dispose());
        const cinders = addAmbient(world, {
            count: 150, life: 5.8, origin: new THREE.Vector3(side * 7.2, -7.5, 83),
            spread: new THREE.Vector3(5.4, 1.4, 8.2), velocity: new THREE.Vector3(0, 2.9, 0.14),
            velocitySpread: new THREE.Vector3(0.3, 1.1, 0.45), turbulence: 1.4,
            size: [0.15, 0.045], stretch: 1.2, color: 0xff9f36, opacity: 1, additive: true
        }, { follow: false });
        world.updateFns.push(t => {
            const heat = world.shadowAwake ? 1.5 : 1;
            glow.material.opacity = (0.35 + 0.045 * Math.sin(t * 3.5 + side)) * heat;
            cinders.uniforms.uVel.value.y = 2.9 * heat;
        });
    }

    // ---------- goblins ----------
    const npc = q.npc;
    const horde = [
        [-4, 22, 0], [4, 26, 0], [-6, 36, 0], [5, 40, 1], [-3, 50, 0], [4, 52, 0], [-5, 58, 0], [0, 68, 1]
    ];
    horde.forEach(([x, z, big], i) => {
        const hero = makeGoblin(i, big ? Math.max(npc, 1) : npc, !!big);
        hero.equip({ handR: big ? 'hammer' : 'axe' });
        world.group.add(hero.object);
        if (i === horde.length - 1) {
            hero.object.scale.setScalar(1.35);
            world.duel = new Duel(hero, x, z, world);
            world.goblins.push(world.duel);
        } else {
            world.goblins.push(new GoblinAI(hero, x, z, { hp: big ? 3 : 2, speed: big ? 2.3 : 2.75, big: !!big, heightAt: world.heightAt }));
        }
    });

    // ---------- o mago e a luz do cajado ----------
    const wizard = makeWizard(tier === 'low' ? 1 : 2);
    const staff = makeStaff();
    wizard.attach('handR', staff, { position: [0, -0.86, 0], upright: true });
    staff.userData.glow.scale.setScalar(1.6);
    world.group.add(wizard.object);
    world.disposers.push(() => wizard.dispose());
    const staffLight = new THREE.PointLight(0xd8ecff, 30, 30, 1.5);
    if (q.pointShadow) {
        staffLight.castShadow = true;
        staffLight.shadow.mapSize.set(q.pointShadow, q.pointShadow);
        staffLight.shadow.camera.near = 0.3;
        staffLight.shadow.camera.far = 30;
        staffLight.shadow.bias = -0.004;
    }
    world.group.add(staffLight);
    world.bodies.push(wizard.object);
    // Lanterna do portador: o caminho continua legível se o mago ficar para trás.
    const lamp = new THREE.PointLight(0xffc48a, 9, 15, 1.4);
    world.group.add(lamp);
    world.updateFns.push((t, dt, p) => { if (p) lamp.position.set(p.x - 0.3, p.y + 1.5, p.z + 0.5); });
    const w = { x: 1.6, z: 0.4, yaw: 0, st: { mode: 'idle', speed: 0 } };
    world.updateFns.push((t, dt, p) => {
        if (!p) return;
        // segue 2,4 m atrás e à direita do portador; não entra na ponte antes dele
        // No duelo, afasta o mago do eixo da câmera. A luz do cajado
        // ilumina lateralmente os dois combatentes, sem outra luz dinâmica.
        const duel = world.duel.active;
        const defendsBridge = world.shadowAwake && p.z >= 75;
        const tx = defendsBridge ? -0.25 : duel ? world.duel.x + 3.25 : p.x - Math.sin(p.yaw) * 2.2 + Math.cos(p.yaw);
        const tz = defendsBridge ? 79.1 : duel ? world.duel.z - 1.5 : p.z - Math.cos(p.yaw) * 2.2 - Math.sin(p.yaw);
        const dx = tx - w.x;
        const dz = tz - w.z;
        const d = Math.hypot(dx, dz);
        const sp = d > 6 ? 8 : d > 0.7 ? Math.min(4.2, 1 + d * 1.4) : 0;
        if (sp > 0) {
            const nx = w.x + (dx / d) * sp * dt;
            const nz = w.z + (dz / d) * sp * dt;
            if (world.ground(nx, nz) > -10) {
                w.x = nx;
                w.z = nz;
            } else if (defendsBridge && world.ground(nx, w.z) > -10) w.x = nx;
            w.yaw = turnTo(w.yaw, Math.atan2(dx, dz), Math.min(1, dt * 6));
        }
        if (defendsBridge && d < 0.8) w.yaw = turnTo(w.yaw, -Math.PI * 0.5, Math.min(1, dt * 6));
        w.st.mode = sp > 3 ? 'run' : sp > 0 ? 'walk' : 'idle';
        w.st.speed = sp;
        const y = world.heightAt(w.x, w.z);
        wizard.object.position.set(w.x, y, w.z);
        wizard.object.rotation.y = w.yaw;
        wizard.update(dt, w.st);
        staffLight.position.set(w.x + Math.sin(w.yaw) * 0.5, y + 2.9, w.z + Math.cos(w.yaw) * 0.5);
        const ward = defendsBridge ? 36 * (1 + Math.sin(t * 5.1) * 0.37) : 0;
        staffLight.intensity = ((duel ? 54 : 30) + ward) * (1 + Math.sin(t * 3.1) * 0.05);
    });

    // ---------- Balrog: o clarão vem primeiro, seguido dos chifres e das asas ----------
    const beast = makeBalrog(world);
    beast.body.position.set(-6.5, -25, 80.5);
    beast.body.rotation.y = 1.4;
    beast.body.visible = false;
    world.group.add(beast.body);
    world.disposers.push(() => beast.dispose());
    let escape = 0;
    world.updateFns.push((t, dt, p) => {
        if (!world.shadowAwake) return;
        if (p?.z >= 92 || escape > 0) escape += dt;
        beast.body.visible = escape < 2.3;
        const k = 1 - Math.exp(-2.45 * dt);
        beast.body.position.y += (LOW - 0.85 + Math.sin(t * 1.45) * 0.48 - Math.max(0, escape - 0.2) * 7 - beast.body.position.y) * k;
        beast.body.rotation.y = turnTo(beast.body.rotation.y, Math.atan2(-beast.body.position.x, 78.8 - beast.body.position.z), k);
        for (let i = 0; i < beast.wings.length; i++) {
            const wing = beast.wings[i];
            const side = i ? 1 : -1;
            wing.rotation.y = side * (0.29 + Math.sin(t * 2.2) * 0.24);
            wing.rotation.z = side * Math.sin(t * 1.6) * 0.16;
        }
        const falling = smoothstep(0.21, 1.37, escape);
        if (falling > 0) {
            wizard.object.position.y -= falling * 9;
            wizard.object.visible = falling < 0.94;
            staffLight.intensity *= 1 - falling;
        }
        emberLight.intensity = (260 + Math.sin(t * 7) * 60) * (1 - 0.65 * falling);
    });

    // poeira suspensa
    addAmbient(world, {
        count: 60, life: 9, spread: new THREE.Vector3(9, 3, 9), velocity: new THREE.Vector3(0.05, 0.06, 0.05),
        velocitySpread: new THREE.Vector3(0.12, 0.08, 0.12), turbulence: 0.7, size: [0.05, 0.05], color: 0xffd8a0, opacity: 0.45, additive: true
    }, { y: 1.8 });

    world.route = [[0, 4], [-3, 16], [3, 30], [-2, 44], [0, 54], [3, 62], [0, 73], [0, 92], [0, 104]];
    makePage(world, 5, 14, 'mines-page');
    void smoothstep;
    return world;
}
