/** Prólogo jogável. O guarda do vale luta na muralha antes da história do portador. */
import * as THREE from 'three';
import { ChapterWorld, addAmbient, addFire, makePage, own, halo } from './world.js?v=36';
import { Batch, trs, block, arch, column, addBrazier } from './build.js?v=35';
import { makeGoblin, GoblinAI } from './actors.js?v=35';

export function buildBattle(ctx) {
    const w = new ChapterWorld(ctx);
    w.spawn = { x: 0, z: -9, yaw: 0 };
    w.bounds = { minX: -10.8, maxX: 10.8, minZ: -14, maxZ: 17 };
    w.overview.set(10, 6, -16);
    w.overviewLook.set(0, 2, 4);
    w.gear = { drawn: true };
    const b = new Batch();
    const box = (m, x, y, z, sx, sy, sz, tint = 0xffffff) =>
        b.add(m, block(sx, sy, sz, .035), trs(x, y - sy / 2, z), tint);
    box('cobble', 0, -1, 0, 26, 2, 44);
    // As duas faixas de pedra acompanham a linha de avanço.
    for (const x of [-5.9, 5.9]) {
        box('slateDark', x, -.08, 0, 1.9, .19, 43);
        for (const offset of [-.86, .86]) box('brass', x + offset, .018, 0, .042, .035, 43);
        for (let z = -12; z < 18; z += 4) {
            b.add('brass', new THREE.TorusGeometry(.5, .035, 4, 24), trs(x, .025, z, 0, 1, -Math.PI/2));
        }
    }
    // Torreões, merlões e pendões dos dois lados do corredor central.
    for (const side of [-1, 1]) {
        box('stoneWall', 8.8 * side, 3.8, 18.5, 11, 7.6, 3.2);
        box('stoneBlock', 11.8 * side, 0, 0, 1.5, 2, 38);
        for (let z = -16; z <= 16; z += 2.5) box('stoneDark', side * 11.8, 1.45, z, 1.4, 1, 1.4);
        for (const z of [-12, 0, 12]) {
            const x = side * 9.6;
            const height = z === 12 ? 10 : 5.7;
            b.add('stoneDark', column({ radius: .74, height }), trs(x, 0, z));
            box('brass', x, height - .5, z - .95, 2.15, .08, .1);
            box('cloth', x, height - 2.28, z - .91, 1.77, 3.5, .08, 0x962f23);
            b.add('brass', block(.68, .68, .09), trs(x, height - 2, z - .98, 0, 1, 0, Math.PI / 4));
            w.addCollider(x, z, 1.2, { top: height });
        }
        for (const z of [-6, 7, 15]) {
            const x = side * (z === 15 ? 3.9 : 8.7);
            addBrazier(b, trs(x, 0, z));
            w.addCollider(x, z, .58, { top: 1.4 });
            addFire(w, x, 1.25, z, { size: 1.65, intensity: 38, distance: 17 });
        }
        for (let i = 0; i < 12; i++) {
            const height = 6 + (i * 11 % 13);
            const x = side * (16 + 5 * i);
            const z = 29 + 14 * Math.sin(i * 2);
            box('stoneDark', x, height / 2 - 5, z, 6, height + 10, 6);
            b.add('slateDark', new THREE.ConeGeometry(5, 7, 4), trs(x, height - 1.5, z, .785));
        }
    }
    b.add('stoneBlock', arch({span: 6.4, rise: 4.8, thick: 4, pier: 1.1, crown: 1}), trs(0, 0, 18.5));
    for (let i = -8; i <= 8; i++) box('stoneBlock', i * 1.6, 8, 18.5, .9, 1.5, 2.8);
    box('woodDark', 0, 3.5, 20, 6.8, 7, .7);
    for (let i = -3; i <= 3; i++) box('iron', i, 3.5, 19.6, .12, 7, .12);
    for (const y of [1, 3.5, 6]) box('iron', 0, y, 19.54, 6.8, .15, .12);
    // Picos carbonizados por trás dos telhados.
    for (let i = 0; i < 26; i++) {
        const a = i * 2.4;
        b.add('rockDark', new THREE.DodecahedronGeometry(1, 1),
            trs(Math.cos(a) * 100, -18, Math.sin(a) * 100, a, [38, 32 + i % 6 * 6, 34], .24));
    }
    w.group.add(own(b.build()));
    addAmbient(w, { count: 380, life: 4, spread: new THREE.Vector3(12, 3, 14),
        velocity: new THREE.Vector3(1.7, 1.1, -.6), turbulence: .45, size: [.07, .015],
        color: 0xff8436, opacity: .94, additive: true }, { y: 1 });
    // Projéteis distantes em parábola, fora da área de colisão.
    const fire = new THREE.MeshBasicMaterial({ color: 0xffab49 });
    w.disposers.push(() => fire.dispose());
    for (let i = 0; i < 6; i++) {
        const bolt = own(new THREE.Mesh(new THREE.ConeGeometry(.14, 4, 6), fire));
        bolt.add(halo(0xff5a16, 4, .7));
        w.group.add(bolt);
        w.updateFns.push(t => {
            const k = (t / 3 + i * .457) % 1;
            bolt.position.set(42 - k * 84, 8 + 50 * k * (1 - k), 22 + i * 3);
            bolt.rotation.z = Math.atan2(84, 50 * (1 - 2 * k));
        });
    }

    makePage(w, -6, 6, 'battle-page');
    w.goal = 'gate';
    const gate = w.addInteract({ id: w.goal, kind: 'goal', x: 0, z: 15.8, r: 2.5, label: 'Concluir a batalha', done: true });
    const glow = halo(0xffc664, 4, .88);
    glow.position.set(0, 1.6, 16);
    glow.visible = false;
    w.group.add(glow);

    // Pares escalonados. Só o grupo mais próximo avança de imediato.
    for (const [i, [x, z]] of [[-1, -2], [2, 0], [-4, 9], [4, 10], [0, 13]].entries()) {
        const big = i === 4;
        const hero = makeGoblin(i, w.q.npc, big);
        w.disposers.push(() => hero.dispose());
        w.pending.push(hero.equip({ handR: big ? 'hammer' : 'axe' }));
        w.group.add(hero.object);
        const enemy = new GoblinAI(hero, x, z, { big, hp: big ? 5 : 2, speed: big ? 2.45 : 3.45, heightAt: w.heightAt });
        enemy.yaw = enemy.group.rotation.y = Math.PI;
        enemy.wanderT = 1000;
        // A tropa só avança depois do primeiro comando: quem ainda lia o
        // aviso perdia os cinco corações em 8 s sem ter tocado em nada.
        enemy.aggro = 0;
        w.goblins.push(enemy);
    }
    let waiting = true;
    let alive = w.goblins.length;
    w.play = (dt, p, info) => {
        if (waiting && (p.wantsMove || info.attacking || info.jump || info.dodge)) {
            waiting = false;
            for (const g of w.goblins) g.aggro = 11;
        }
        if (!alive) return;
        const foes = w.goblins.filter(g => g.alive);
        for (const g of foes) {
            // O recuo de um golpe não pode empurrar o próximo alvo para
            // fora da muralha nem através do portão.
            g.x = THREE.MathUtils.clamp(g.x, -10.35, 10.35);
            g.z = THREE.MathUtils.clamp(g.z, -13.4, 16);
        }
        const d = g => Math.hypot(g.x - p.x, g.z - p.z);
        const target = foes.sort((a,b) => d(a) - d(b))[0];
        w.goalItem = target ? { x: target.x, z: target.z, name: 'Inimigo', r: 2 } : gate;
        if (alive === foes.length) return;
        alive = foes.length;
        if (alive) return { objective: 'Defenda a muralha · ' + (5 - alive) + '/5' };
        gate.done = false;
        glow.visible = true;
        return { objective: 'Siga até o portão.', reward: 100, message: 'Muralha segura · +100' };
    };
    return w;
}
