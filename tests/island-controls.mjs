import { fixedBatches } from './runner-controls.mjs';
import { findRoute } from './navigation.mjs';

// Dirige pelos dois ramais e pela volta principal. Para ao avistar uma espécie
// nova e segura o botão de observação até o diário confirmar o registro.
export function islandControls(game) {
    // A depressão na primeira curva é seca, embora fique abaixo do
    // nível do mar. A vedação do lago e da costa continua necessária.
    if (game.world.flooded(10, 70)) throw Error('Água invisível na curva do portão');
    if (!game.world.flooded(-14, -6) || !game.world.flooded(175, 45)) throw Error('Lago ou mar sem bloqueio');
    const stops = [[4,86],[6,73],[20,60],[31,42],[35,22],[39,12],[32,2],[25,-21],
        [40,-31],[54,-41],[59,-50],[49,-50],[40,-32],[24,-30],[20,-48],[8,-49],
        [-10,-56],[-28,-52],[-38,-36],[-48,-34],[-54,-43],[-59,-51],[-52,-33],[-50,-12],[-48,16],
        [-56,33],[-38,42],[-18,58],[-3,69]];
    let index = 0;
    let route = null;
    let anchor = { x: game.jeep.x, z: game.jeep.z };
    let still = 0;
    let reversing = 0;
    let reverseSteer;
    function clear(x, z) {
        // Assim como a física do jipe, o planejador ignora o próprio veículo.
        return !game.world.flooded(x, z) && !game.world.collide(x, z, 2.45, game.jeep.collider).hit;
    }
    let held = [];
    function input(keys) {
        for (const code of held) if (!keys.includes(code)) window.dispatchEvent(new KeyboardEvent('keyup', { code }));
        for (const code of keys) if (!held.includes(code)) window.dispatchEvent(new KeyboardEvent('keydown', { code }));
        held = keys;
    }
    return fixedBatches(game, 'play', (dt, t) => game._frame(dt, t), () => {
        for (let step = 0; step < 180 && game.state === 'play'; step++) {
            const j = game.jeep;
            const [x, z] = stops[index];
            const near = game._nearestDino();
            // Só planeja a saída quando o portão terminar de abrir. Se a
            // passagem ainda estiver fechada, a busca contorna toda a cerca.
            if (!index && game.park.gateOpen() < 1) {
                input([]);
            } else if (near && !game.logged.has(near.id)) {
                still = 0;
                input(['KeyE', 'Space']);
            } else if (reversing > 0) {
                reversing--;
                input(['KeyS', reverseSteer]);
            }
            else {
                if (Math.hypot(x - j.x, z - j.z) < 5) {
                    index = index + 1 === stops.length ? 2 : index + 1;
                    route = null;
                    continue;
                }
                // Uma busca por trecho. Se o destino estiver ocupado, não
                // repete o A* a cada quadro enquanto o carro se aproxima.
                if (!route) route = findRoute(j, { x, z, r: 3 }, clear);
                // O jipe faz curvas com raio mínimo de ~5 m. Mire além
                // desse raio para não ficar circulando o primeiro nó da rota.
                while (route.length && Math.hypot(route[0].x - j.x, route[0].z - j.z) < 7) route.shift();
                const aim = route[0] || { x, z };
                const angle = Math.atan2(aim.x - j.x, aim.z - j.z) - j.yaw;
                const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
                if (Math.hypot(j.x - anchor.x, j.z - anchor.z) > 1.2) {
                    anchor = { x: j.x, z: j.z };
                    still = 0;
                } else if (++still > 120) {
                    reverseSteer = turn > 0 ? 'KeyD' : 'KeyA';
                    reversing = 65;
                    route = null;
                    still = 0;
                }
                const keys = [];
                if (Math.abs(turn) > 0.07) keys.push(turn > 0 ? 'KeyA' : 'KeyD');
                const targetSpeed = Math.abs(turn) > .4 ? 3 : 6;
                if (j.speed < targetSpeed) keys.push('KeyW');
                else if (j.speed > targetSpeed + 1) keys.push('KeyS');
                input(keys);
            }
            game._frame(1 / 60, game.elapsed + 1 / 60);
        }
        if (game.state !== 'play') input([]);
        return { state: game.state, seen: [...game.logged], stop: index, x: game.jeep.x, z: game.jeep.z };
    });
}
