/**
 * Prólogo — A Última Aliança. Isildur abre caminho na linha de frente,
 * sobrevive ao ataque de Sauron e toma o Anel da manopla.
 */
import * as THREE from 'three';
import { ChapterWorld, makePage } from './world.js?v=45';
import { makeElf, makeGoblin, makeHuman, GoblinAI } from './actors.js?v=45';
import { addAlly } from './ally.js?v=45';
import { buildBattleScene } from './battle-scene.js?v=45';
import { createSauron } from './battle-sauron.js?v=45';

export function buildBattle(ctx) {
    const world = new ChapterWorld(ctx);
    world.spawn = { x: -.6, z: -10.6, yaw: .03 };
    world.bounds = { minX: -12.2, maxX: 12.2, minZ: -14, maxZ: 30 };
    world.overview.set(-12.5, 6.7, -18);
    world.overviewLook.set(2.6, 7.5, 30);
    world.look = 'isildur';
    world.spawnPitch = .055;
    world.gear = { drawn: true };
    world.fighting = true;
    world.fogBase = 0;
    buildBattleScene(world);

    world.route = [[-.6, -10.6], [0, -6], [1.2, -.1], [-1.2, 6], [1.1, 13], [0, 22]];
    makePage(world, -4.35, 5.8, 'battle-page');

    // Este elenco cruza o primeiro plano até no perfil leve. A multidão
    // distante usa recortes do mesmo rig, sem duplicar esse custo.
    const detail = Math.max(1, world.q.npc);
    addAlly(world, makeElf(2, detail), -1);
    addAlly(world, makeHuman(0, detail), 1);
    // Três linhas sucessivas. Apenas os orcs próximos investem, e os aliados
    // diminuem a vida do alvo sem tirar o golpe decisivo de quem joga.
    const ranks = [[-1.9, -3.6], [2.2, -2.5], [-3.7, 5.8], [2.7, 6.9], [-3.2, 14.2], [1.5, 15.5]];
    const troop = ranks.map(([x, z], i) => {
        const big = i === ranks.length - 1;
        const hero = makeGoblin(i, detail, true);
        world.disposers.push(() => hero.dispose());
        world.pending.push(hero.equip({ handR: big ? 'hammer' : 'axe' }));
        world.group.add(hero.object);
        world.bodies.push(hero.object);
        const enemy = new GoblinAI(hero, x, z, {
            big, hp: big ? 4 : 2, speed: big ? 2.3 : 2.9, heightAt: world.heightAt
        });
        enemy.yaw = enemy.group.rotation.y = Math.PI;
        enemy.wanderT = 1000;
        enemy.aggro = 8.3;
        world.goblins.push(enemy);
        return enemy;
    });

    const boss = createSauron(world);
    let remaining = troop.length;
    world.goalItem = { x: ranks[0][0], z: ranks[0][1], name: 'Orc', r: 1.7, kind: 'enemy' };
    world.play = (dt, player) => {
        if (!remaining) return boss.play(dt, player);
        const foes = troop.filter(enemy => enemy.alive);
        if (!foes.length) {
            remaining = 0;
            return boss.begin();
        }
        let nearest = foes[0], distance = Infinity;
        for (const enemy of foes) {
            // O recuo não joga um inimigo para fora da área que o jogador alcança.
            enemy.x = THREE.MathUtils.clamp(enemy.x, -11.65, 11.65);
            enemy.z = THREE.MathUtils.clamp(enemy.z, -13.45, 29.45);
            const d = Math.hypot(enemy.x - player.x, enemy.z - player.z);
            if (d < distance) {
                nearest = enemy;
                distance = d;
            }
        }
        world.goalItem.x = nearest.x;
        world.goalItem.z = nearest.z;
        if (remaining !== foes.length) {
            remaining = foes.length;
            return { objective: `Derrote os orcs da linha de frente. ${troop.length - remaining}/${troop.length}` };
        }
    };
    return world;
}
