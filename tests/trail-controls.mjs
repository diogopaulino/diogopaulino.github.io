import { findRoute } from './navigation.mjs';
import { angleDelta, roadX } from '/labs/rastro-vermelho/src/simulation.js';

// Aponta a rédea para a trilha, deixa o cavalo saltar troncos e cercas,
// para nos destinos e enfrenta as duas emboscadas com a mira travada.
export function trailControls(game) {
    let held = [];
    let route = [];
    let previousStage;
    let jumps = 0;
    let airborne = false;
    const clear = (x, z) => !(game.world.colliders || []).some(o => !(o.height < 1.05) && Math.hypot(x - o.x, z - o.z) < o.radius + 0.85);
    function press(next) {
        for (const code of held) if (!next.includes(code)) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
        for (const code of next) if (!held.includes(code)) window.dispatchEvent(new KeyboardEvent('keydown', { code }));
        held = next;
    }
    return () => {
        for (let i = 0; i < 180 && game.state === 'play'; i++) {
            const p = game.player;
            const goal = game.target();
            const far = Math.hypot(goal.x - p.x, goal.z - p.z) > 27;
            const z = far ? Math.min(p.z + 14, goal.z) : goal.z;
            const next = { x: far ? roadX(z) : goal.x, z, r: far ? 2 : 8 };
            if (previousStage !== game.stage) { previousStage = game.stage; route = []; }
            if (!route.length) route = findRoute(p, next, clear);
            while (route.length && Math.hypot(route[0].x - p.x, route[0].z - p.z) < 4) route.shift();
            const enemy = game.liveEnemies().find(e => game.hasLineOfSight(p.x, p.z, e.x, e.z));
            const target = enemy || route[0] || next;
            const turn = angleDelta(p.yaw, Math.atan2(target.x - p.x, target.z - p.z));
            const side = turn > 0 ? 'KeyD' : 'KeyA';
            const keys = [];
            if (enemy) {
                if (!game.aimTarget()) keys.push(side);
                else if (p.cooldown === 0 && !p.reload && i % 2 === 0) keys.push('KeyF');
            } else if (game.interaction()?.mission) {
                if (i % 2 === 0) keys.push('KeyE');
            } else {
                if (Math.abs(turn) < 0.9) keys.push('KeyW');
                if (Math.abs(turn) > 0.12) keys.push(side);
            }
            press(keys);
            if (game.state === 'play') game.update(1 / 60);
            if (p.air && !airborne) jumps++;
            airborne = p.air;
        }
        if (game.state !== 'play') press([]);
        return { state: game.state, stage: game.stage, kills: game.player.kills, jumps, elapsed: Math.round(game.elapsed), health: game.player.health, x: game.player.x, z: game.player.z };
    };
}
