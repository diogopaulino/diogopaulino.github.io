import { findRoute } from './navigation.mjs';

// Piloto de teste para os três jogos de capítulos. Observa destinos e colisões;
// todas as ações do personagem entram pelo teclado ou pelos botões do jogo.
export function adventureControls(lab, game) {
    // O piloto usa passos fixos de 1/60 s. Evite um segundo relógio
    // avançando o personagem entre as chamadas vindas do navegador.
    game.stage.stop();
    let held = new Set();
    let route = [];
    let destination = '';
    let blockedSteps = 0;
    let sidesteps = 0;
    let forestStage = 0;
    const ring = lab === 'jornada-do-anel';
    const player = game.player;
    const distance = point => Math.hypot(point.x - player.x, point.z - player.z);

    function press(keys) {
        const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
        for (const code of held) if (!keys.includes(code)) send('keyup', code);
        for (const code of keys) if (!held.has(code)) send('keydown', code);
        held = new Set(keys);
    }

    function advance(frames) {
        for (let i = 0; i < frames; i++) game._update(1 / 60);
    }

    function tap(code) {
        press([]);
        press([code]);
        advance(1);
        press([]);
    }

    function objective() {
        const world = game.world;
        const chapter = game.chapter.id;
        const items = world.interactables.filter(item => !item.done);
        const kind = name => items.find(item => item.kind === name);
        const id = name => items.find(item => item.id === name);
        if (ring) {
            if (['battle', 'ambush', 'balin'].includes(chapter)) {
                const enemies = world.goblins.filter(g => g.alive);
                const enemy = enemies.sort((a, b) => distance(a) - distance(b))[0];
                if (enemy) return { kind: 'enemy', id: 'combate', x: enemy.x, z: enemy.z, r: 1.5 };
            }
            // Contorna a patrulha pela mata e volta ao vau.
            if (chapter === 'forest') {
                if (player.z < 5 && Math.abs(player.x) < 2) forestStage = 0;
                const flanks = [{ x: 21, z: 8 }, { x: 21, z: 59 }, { x: 21, z: 96 }, { x: 21, z: 124 }];
                while (flanks[forestStage] && distance(flanks[forestStage]) < 2) forestStage++;
                if (flanks[forestStage]) return { ...flanks[forestStage], r: 1.6, id: 'desvio' };
            }
            // Braseiros, selos e luzes da passarela mudam de alvo ao chegar perto.
            if (world.goalItem && !world.goalItem.done) return world.goalItem;
            return kind('ring') || kind('goal');
        }
        if (lab === 'joao-e-o-pe-de-feijao') {
            if (['night', 'cottage'].includes(chapter) && !world.flags.talkedMother) return id('mother');
            return items.find(item => !['talk', 'goal'].includes(item.kind)) || id('merchant') || kind('goal');
        }
        if (world.needTalk && !world.progress.talked) return kind('talk');
        if (chapter === 'aldeia') return kind('memory') || kind('lamp') || kind('goal');
        const stops = items.filter(item => ['memory', 'lamp'].includes(item.kind));
        const root = items.find(item => item.kind === 'crystal' && item.index === world.progress.crystals.length);
        return stops.sort((a, b) => distance(a) - distance(b))[0] || kind('cage') || root || kind('place') || kind('goal');
    }

    function traversable(x, z) {
        const world = game.world;
        const b = world.bounds;
        if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ || world.heightAt(x, z) < -14) return false;
        // A tábua da carroça é mais alta que um degrau. Passe pela lateral.
        if (ring && game.chapter.id === 'town' && world.heightAt(x, z) > 0.5) return false;
        if (world.blockedAt) return !world.blockedAt(x, z, 0.47);
        if (world.blocked) return !world.blocked(x, z, 0.66);
        return !player._blocked(x, z, world);
    }

    function walk(target) {
        if (blockedSteps > 2) {
            press([['KeyD', 'KeyA', 'KeyW', 'KeyS'][sidesteps++ % 4]]);
            advance(18);
            route = [];
            blockedSteps = 0;
        }
        // Na passarela, os corrimãos conduzem o movimento entre os patamares.
        if (!route.length && !(ring && game.chapter.id === 'grove')) route = findRoute(player, target, traversable);
        while (route.length && distance(route[0]) < 0.75) route.shift();
        const aim = route[0] || target;
        const dx = aim.x - player.x;
        const dz = aim.z - player.z;
        const cos = Math.cos(player.camYaw);
        const sin = Math.sin(player.camYaw);
        const sideways = dx * cos - dz * sin;
        const forward = -dx * sin - dz * cos;
        const threshold = 0.4 * Math.max(Math.abs(sideways), Math.abs(forward));
        const keys = ['ShiftLeft'];
        if (ring && target.kind === 'enemy' && distance(target) < 2.8) keys.push('KeyJ');
        if (Math.abs(sideways) > threshold) keys.push(sideways > 0 ? 'KeyD' : 'KeyA');
        if (Math.abs(forward) > threshold) keys.push(forward > 0 ? 'KeyW' : 'KeyS');
        press(keys);
        const before = { x: player.x, z: player.z };
        advance(4);
        blockedSteps = distance(before) < 0.015 ? blockedSteps + 1 : 0;
    }

    // Centro de cada passagem entre rochas (z, x). O barco avança sozinho
    // e mantém um pouco de velocidade lateral depois de soltar a tecla.
    const channels = [[22, -3], [40, 0.5], [59, 3], [78, -3], [91, 2], [114, -3],
        [132, -1], [151, 3], [167, -3], [185, 3]];
    function paddle() {
        const gate = channels.find(([z]) => player.z < z);
        const dx = (gate?.[1] ?? 0) - (player.x + player.vx / 9);
        destination = 'river/' + (gate?.[0] ?? 'cais');
        press(Math.abs(dx) < 0.24 ? [] : [dx > 0 ? 'KeyA' : 'KeyD']);
        advance(4);
    }

    return function playBatch() {
        for (let step = 0; step < 75; step++) {
            if (game.state === 'dialogue') {
                press([]);
                document.querySelector('#dialogueContinue').click();
                continue;
            }
            if (['transition', 'loading', 'menu', 'defeat', 'victory'].includes(game.state)) {
                press([]);
                break;
            }
            if (game.state !== 'playing') {
                press([]);
                advance(10);
                continue;
            }
            if (ring && game.chapter.id === 'river') {
                paddle();
                continue;
            }
            if (ring && game.chapter.id === 'ford') {
                destination = 'ford/vau';
                const jump = [29, 55.5, 86].some(z => player.z >= z && player.z < z + 1.2);
                press(jump ? ['KeyW', 'Space'] : ['KeyW']);
                advance(4);
                continue;
            }
            if (ring && game.chapter.id === 'bridge') {
                destination = 'bridge/balrog';
                const windup = document.getElementById('message').textContent === 'O Balrog ergue a espada.';
                press(windup ? ['KeyF'] : player.z < 17.4 ? ['KeyW'] : ['KeyJ']);
                advance(4);
                continue;
            }
            if (ring && game.chapter.id === 'lurtz' && game.world.duel.alive) {
                const duel = game.world.duel;
                destination = 'lurtz/' + duel.mode;
                if (duel.mode === 'windup') {
                    if (duel.unblockable && duel.duration - duel.t < .13 && !player.dodgeCooldown) tap('KeyQ');
                    press(duel.unblockable ? [] : ['KeyF']);
                    advance(4);
                } else if (duel.mode === 'recover' && distance(duel) < 2.12) {
                    press(['KeyJ']);
                    advance(4);
                } else if (distance(duel) < 1.75) {
                    press([]);
                    advance(4);
                } else walk({ x: duel.x, z: duel.z });
                continue;
            }
            const target = objective();
            if (!target) { advance(4); continue; }
            const name = [game.chapter.id, target.id || target.label || target.name, Math.round(target.x), Math.round(target.z)].join('/');
            if (destination !== name) { destination = name; route = []; blockedSteps = 0; }
            if (target.id === 'clouds' && player.y < 66 && (player.climbing || distance(target) < 2.7)) {
                if (!player.climbing) tap('Space');
                press(['KeyW']);
                advance(8);
                continue;
            }
            if (target.kind === 'axe' && player.climbing) { press(['KeyS']); advance(8); continue; }
            const world = game.world;
            if (world.shadows && player.fuel >= 14 && !player.flashT) {
                const threatened = world.shadows.some(shadow => !shadow.stun && distance(shadow) < 3.7);
                if (threatened || (world.night && !world.night.stun && distance(world.night) < 4.2)) tap('Space');
            }
            if (ring && game.chapter.id === 'balin' && world.duel?.jumpNow && player.grounded
                && world.duel.duration - world.duel.t < .19 && distance(world.duel) < 3) {
                press(['Space', 'KeyJ']);
                advance(4);
            } else if (ring && target.kind === 'enemy' && distance(target) < target.r) {
                route = [];
                press(['KeyJ']);
                advance(4);
            } else if (ring && target.kind === 'boss' && distance(target) < target.r - .1) {
                press([]);
                advance(4);
            } else if (distance(target) < target.r - 0.1) {
                route = [];
                tap(target.kind === 'cage' ? 'Space' : 'KeyE');
                advance(4);
            } else walk(target);
        }
        if (game.state === 'victory') {
            const tick = game._safeUpdate || game._frame || game._update;
            game.stage.start(dt => tick.call(game, dt));
        }
        return { state: game.state, chapter: game.chapter.id, destination };
    };
}
