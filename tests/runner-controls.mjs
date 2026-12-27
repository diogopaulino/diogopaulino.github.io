// Os pilotos usam o teclado e avançam os mesmos quadros da partida.
function keyboard() {
    let held = new Set();
    return keys => {
        const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
        for (const code of held) if (!keys.includes(code)) send('keyup', code);
        for (const code of keys) if (!held.has(code)) send('keydown', code);
        held = new Set(keys);
    };
}

// Atravessa telas do Jungle Run com o teclado, seguindo o piloto que planeja cada uma.
export async function jungleTrail(lab, rooms) {
    const { plan } = await import('/tests/jungle-pilot.mjs');
    const codes = [[1, 'ArrowLeft'], [2, 'ArrowRight'], [4, 'ArrowUp'], [8, 'ArrowDown'], [16, 'Space']];
    const press = keyboard();
    lab.loop.stop();
    while (lab.game.pose !== 'ground') lab.advance();
    for (let i = 0; i < rooms; i++) {
        for (const input of plan(lab.game, 'right') ?? []) {
            press(codes.filter(([bit]) => input & bit).map(([, code]) => code));
            lab.advance();
        }
    }
    press([]);
    lab.loop.start();
    const { room, count, lives, score } = lab.game;
    return { room: room.index, count, lives, score };
}

// No WebGL por software, o RAF concorreria com os passos de 1/60 s dos pilotos.
// Primeiro exija um quadro real com simulação e desenho. Entre lotes, só o piloto
// avança o relógio. O teclado continua ligado e o palco volta ao terminar ou falhar.
export function fixedBatches(game, expected, update, batch) {
    const { stage } = game;
    if (!stage.software) return batch;
    let manual = false;
    return async () => {
        if (!manual) {
            const before = game.elapsed;
            await new Promise(requestAnimationFrame);
            if (game.state !== expected || !(game.elapsed > before) || !stage.stats().calls) {
                throw Error('A partida não avançou em um quadro real do navegador');
            }
            stage.stop();
            manual = true;
        }
        let keep = false;
        try {
            const result = batch();
            keep = game.state === expected || game.state === 'defeat' || game.state === 'victory-seq';
            return result;
        } finally {
            if (!keep) {
                manual = false;
                stage.start(update);
            }
        }
    };
}

export async function riverControls(game) {
    const { centerX, halfWidth } = await import('/labs/river-knight/src/river.js?v=60');
    const press = keyboard();
    // Compare faixas paralelas à correnteza. Só desviar da primeira pedra
    // deixa o casco apontado para a segunda quando as duas nascem juntas.
    function lane({ x, z, hull, maxHull }) {
        const pools = game.entities.pools;
        const ahead = ['rocks', 'barricades', 'enemyShips', 'pickups'].flatMap(key => pools[key])
            .filter(e => e.active && !e.sinking && !e.crumble && z - e.position.z > -4 && z - e.position.z < 64)
            .map(e => ({
                x: e.position.x - centerX(e.position.z),
                weight: Math.min(1, (64 - z + e.position.z) / 24),
                bonus: e.type === 'shield' || (e.type === 'heart' && hull < maxHull),
                radius: e.radius,
                pickup: e.kind === 'pickup'
            }));
        const current = x - centerX(z);
        const bound = Math.floor(Math.min(halfWidth(z), halfWidth(z - 36)) - 6);
        let best = 0;
        let lowest = Infinity;
        for (let side = -bound; side <= bound; side++) {
            let cost = Math.abs(side - current) * 0.4 + Math.abs(side) * 0.5;
            for (const e of ahead) {
                const gap = Math.abs(e.x - side);
                if (e.pickup) {
                    if (e.bonus) cost -= Math.max(0, 6 - gap) * 3 * e.weight;
                } else {
                    // Meia boca efetiva de 3,6 m + folga para deriva e guinada.
                    cost += Math.max(0, e.radius + 8 - gap) * 7 * e.weight;
                }
            }
            if (cost < lowest) { best = side; lowest = cost; }
        }
        return best;
    }
    return fixedBatches(game, 'playing', dt => game.frame(dt), () => {
        let side = 0;
        for (let i = 0; i < 300; i++) {
            if (['victory', 'gameover', 'menu'].includes(game.state)) break;
            const { x, z, heading, r, gear, stamina } = game.player;
            if (i % 6 === 0) side = lane(game.player);
            const aim = game.boss.active ? game.boss.group.position.x : centerX(z - 22) + side;
            // O drakkar vira pela proa (leme). Antecipe o giro que resta ao soltar a tecla.
            const err = Math.atan2(aim - x, 22) - heading - r * 0.75;
            const keys = gear < 3 && stamina > .85 ? ['KeyW'] : [];
            if (Math.abs(err) > 0.04) keys.push(err > 0 ? 'KeyD' : 'KeyA');
            if (i % 4 < 2) keys.push('Space');
            press(keys);
            game.frame(1 / 60);
        }
        if (game.state !== 'playing') press([]);
        return game.state;
    });
}
