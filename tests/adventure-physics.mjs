// Node 22.15+. Mesmo import map dos módulos de cena, sem instalar dependências.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const vendor = new URL('../labs/shared/vendor/three-0.185.1/', import.meta.url);
registerHooks({
    resolve(specifier, context, next) {
        if (specifier === 'three') return next(new URL('build/three.module.min.js', vendor).href, context);
        if (specifier.startsWith('three/addons/')) {
            return next(new URL(specifier.replace('three/addons/', 'examples/jsm/'), vendor).href, context);
        }
        return next(specifier, context);
    }
});

const { Vector3, Group } = await import('three');
const { PlayerController } = await import('../labs/guerreiro-castelo/js/player/PlayerController.js');
const { CollisionWorld } = await import('../labs/guerreiro-castelo/js/world/CollisionWorld.js');
const { Player: Nico } = await import('../labs/cupola-64/src/player.js');
const { PLAYER: NICO, DECKS } = await import('../labs/cupola-64/src/config.js');
const { Player: Drakkar } = await import('../labs/river-knight/src/player.js');

function warrior(hz) {
    const floor = new CollisionWorld();
    floor.addFloor(0, 0, 12, 12);
    floor.addWall(2, 0, 0.4, 8, 4);
    const player = { collider: { radius: 0.32, standing: 1.78 }, position: new Vector3(), grounded: true };
    const controller = new PlayerController(player, floor);
    const input = { move: { x: 0, z: 0, jump: true, jumpHeld: true } };
    let apex = 0;
    for (let i = 0; i < hz; i++) {
        controller.update(1 / hz, input, 0);
        apex = Math.max(apex, player.position.y);
    }
    input.move.x = 1;
    input.move.sprint = true;
    for (let i = 0; i < hz; i++) controller.update(1 / hz, input, 0);
    return { apex, player };
}

const meadow = { groundAt: () => 0, collide: (x, z) => ({ x, z }), ledgeAt: () => null };
const nico = (state) => Object.assign(Object.create(Nico.prototype), {
    x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, facing: 0, grounded: true, jumpCombo: 0, landTimer: 0,
    jumpBuf: 0, coyote: 0, airT: 0, wallT: 0, lockT: 0, grabCool: 0, skidT: 0, slideT: 0, lift: 0
}, state);
const buttons = (press = {}) => ({
    consumeJump: () => !!press.jump, consumeAction: () => !!press.action, consumeCrouch: () => !!press.crouch,
    flush() {}, jumpDown: true
});

function island(hz, sprint) {
    const p = nico();
    // Corrida → 100 ms agachado → pulo, mantendo o direcional.
    for (let i = 0; i < hz; i++) p._move(1 / hz, 1, 0, 1, !sprint, buttons(), meadow, {});
    for (let i = 0; i < Math.round(0.1 * hz); i++) p._move(1 / hz, 1, 0, 1, true, buttons(), meadow, {});
    p._move(1 / hz, 1, 0, 1, true, buttons({ jump: true }), meadow, {});
    return p;
}

for (const hz of [30, 60, 120, 144, 240]) {
    const { apex, player } = warrior(hz);
    const fast = island(hz, true);
    const slow = island(hz, false);
    assert.ok(Math.abs(apex - 1) < 0.01, 'Altura do salto em ' + hz + ' Hz');
    assert.ok(player.grounded && player.position.x > 1.46 && player.position.x <= 1.48);
    assert.ok(player.speed < 0.01 && !player.sprinting && player.noise < 0.1);
    assert.ok(fast.longJump && fast.vx > 12 && fast.jumpCombo === 0);
    assert.ok(!slow.longJump && slow.vx <= 3.25 && slow.jumpCombo === 1);

    // Um segundo A no ar não muda a rota; quem mergulha é o B.
    const dt = 1 / hz;
    const air = nico({ grounded: false, y: 3, vx: 9, facing: Math.PI / 2 });
    let flags = {};
    air._move(dt, 1, 0, 1, false, buttons({ jump: true }), meadow, flags);
    assert.ok(!air.diving && !flags.jumped && air.vx <= 9 + NICO.airAccel * dt + 1e-6, 'A no ar em ' + hz + ' Hz');
    air._move(dt, 1, 0, 1, false, buttons({ action: true }), meadow, flags);
    assert.ok(air.diving && flags.dived && air.vx >= NICO.diveSpeed - 1e-6);

    // Agachado e parado, A dá o mortal para trás; encostado na parede, quica para longe dela.
    const back = nico();
    flags = {};
    back._move(dt, 0, 0, 0, true, buttons({ jump: true }), meadow, flags);
    assert.ok(flags.jumped === 'back' && back.vz < 0);
    const cliff = { ...meadow, collide: (x, z) => ({ x: Math.min(x, 1), z, wall: x > 1 }) };
    const climber = nico({ grounded: false, x: 0.99, y: 3, vx: 9 });
    climber._move(dt, 1, 0, 1, false, buttons(), cliff, {});
    climber._move(dt, 1, 0, 1, false, buttons(), cliff, {});
    flags = {};
    climber._move(dt, 1, 0, 1, false, buttons({ jump: true }), cliff, flags);
    assert.ok(flags.jumped === 'wall' && climber.vx < 0 && climber.vy > 10);

    // Pulo que ficaria aquém do tampo: Nico agarra a beirada e, seguindo em frente, sobe.
    const edge = { x: 1, z: 0, top: 2.2, nx: 1, nz: 0 };
    const deck = { ...meadow, ledgeAt: (x, z, y) => (x > 0.6 && edge.top - y < NICO.ledgeReach ? edge : null) };
    const hanger = nico({ grounded: false, x: 0.4, y: 1.4, vx: 6 });
    for (let i = 0; i < hz && !hanger.ledge; i++) hanger._move(dt, 1, 0, 1, false, buttons(), deck, {});
    assert.ok(hanger.ledge, 'Agarrar a beirada em ' + hz + ' Hz');
    for (let i = 0; i < hz && hanger.ledge; i++) hanger._hang(dt, 1, 0, buttons(), {});
    assert.ok(hanger.grounded && hanger.y === edge.top && hanger.x > edge.x);
}

// Todo vão entre deques cabe em um pulo simples de corrida:
//   subida ≤ ápice = v²/2g · vão ≤ corrida × (v/g + √(2(ápice − subida)/g de queda))
const apex = NICO.jump ** 2 / (2 * NICO.gravity);
for (const [side, decks] of Object.entries(DECKS)) {
    for (let i = 1; i < decks.length; i++) {
        const [ax, ay, az, aw] = decks[i - 1];
        const [bx, by, bz, bw] = decks[i];
        const reach = (aw + bw) / 2;
        const gap = Math.hypot(Math.max(0, Math.abs(bx - ax) - reach), Math.max(0, Math.abs(bz - az) - reach));
        const rise = by - ay;
        assert.ok(rise <= apex, `Deque ${side} ${i + 1}: subida de ${rise.toFixed(2)} m`);
        const flight = NICO.jump / NICO.gravity + Math.sqrt(2 * (apex - rise) / NICO.fallGravity);
        assert.ok(gap < NICO.run * flight, `Deque ${side} ${i + 1}: vão de ${gap.toFixed(2)} m`);
    }
}

// Com a proa para norte, uma pancada frontal não empurra o barco de lado.
// Em qualquer rumo a energia independe da orientação do referencial local.
for (const angle of [0, 0.5, -1.3]) {
    const boat = Object.assign(Object.create(Drakkar.prototype), { heading: angle, u: 0, v: 0, r: 0 });
    boat.bump(-Math.sin(angle), Math.cos(angle), 3);
    assert.ok(Math.abs(boat.v) < 1e-8 && Math.abs(boat.r) < 1e-8);
    assert.ok(Math.abs(boat.u + 3) < 1e-8);
    boat.u = 0;
    boat.bump(1, 0.4, 3);
    assert.ok(Math.abs(Math.hypot(boat.u, boat.v) - 3) < 1e-8);
}

const { freeReach } = await import('../labs/shared/camera-collision.js');
const pivot = new Vector3(0, 2, 0);
const blocked = (wall, x, y, z) => z >= wall;
assert.equal(freeReach(pivot, 0, 0, 1, 6, 10, 8, blocked), 6);
for (let wall = 0.1; wall < 6; wall += 0.077) {
    const free = freeReach(pivot, 0, 0, 1, 6, 10, wall, blocked);
    assert.ok(free <= wall && wall - free <= 0.6 / 16 + 1e-8, 'Limite livre antes do muro');
}

const { Zone } = await import('../labs/menina-da-lanterna/src/world.js');
const { Player: Clara } = await import('../labs/menina-da-lanterna/src/player.js');
const zone = new Zone('teste');
const clara = Object.assign(Object.create(Clara.prototype), {
    x: 0, y: 0, z: 0, camPitch: 0, camYaw: 0, camDist: 10.5, camFree: 10.5
});
const cam = new Vector3();
let heights = 0;
zone.heightAt = () => { heights++; return 0; };
for (let i = 0; i < 120; i++) zone.addCollider(12, i, 0.5);
zone.addBox(0, 3.2, 2, 0.05);
clara.cameraPosition(cam, zone, 1 / 60);
assert.ok(cam.z <= 2.9 && cam.z >= 2.87);
assert.ok(heights < 24, 'Não consultar o terreno dos obstáculos fora do raio');
zone.boxes.length = 0;
clara.cameraPosition(cam, zone, 1 / 60);
assert.ok(cam.z > 2.9 && cam.z < 3.5, 'Afastamento suave ao sair da parede');

// Um novo comando depois do primeiro corte inicia o segundo. Encostado
// na parede o herói continua atacando, mas não faz barulho de corrida.
const { Player: Bearer } = await import('../labs/jornada-do-anel/src/player.js');
const bearer = Object.assign(Object.create(Bearer.prototype), {
    x: 0, y: 0, z: 0, camYaw: 0, facing: 0, yaw: 0, alive: true, hurtT: 0, info: {},
    root: {}, animate() {}, sync() {}
});
bearer.stop();
const wall = { bounds: zone.bounds, heightAt: () => 0, blockedAt: () => true };
let strikes = 0;
for (let frame = 0; frame < 90; frame++) {
    const info = bearer.update(1 / 60, {
        move: { x: 1, z: 0, sprint: true },
        consumeJump: () => false,
        consumeAttack: () => frame === 0 || frame === 25
    }, wall);
    if (info.strike) strikes++;
    assert.ok(!info.footstep && !info.moving);
}
assert.equal(strikes, 2);

// Deslocamento medido pelo controlador de jogo. Em 120 ms o trote alcança
// 90% do alvo, inclusive na diagonal. Inverter o analógico não gira a câmera.
const road = { bounds: { minX: -30, maxX: 30, minZ: -30, maxZ: 30 }, heightAt: () => 0, blockedAt: () => false };
for (const hz of [30, 60, 120]) {
    const dt = 1 / hz;
    const input = {
        move: { x: 1, z: 1 }, consumeJump: () => false, consumeAttack: () => false,
        consumeDodge: () => false, attackHeld: false
    };
    bearer.stop();
    Object.assign(bearer, { x: 0, z: 0, y: 0, camYaw: 0 });
    for (let i = 0; i < .12 * hz; i++) bearer.update(dt, input, road);
    assert.ok(bearer.speed > 4.05 && bearer.speed <= 4.5);
    input.move = { x: -1, z: 0, sprint: true };
    bearer.update(dt, input, road);
    bearer.update(dt, input, road);
    assert.ok(bearer.vx < 0, 'A inversão deve acontecer em até dois quadros');
    for (let i = 0; i < .3 * hz; i++) bearer.update(dt, input, road);
    assert.ok(bearer.speed > 6.65 && bearer.speed <= 6.7);

    input.consumeDodge = () => true;
    assert.ok(bearer.update(dt, input, road).dodge);
    assert.equal(bearer.hurt(), false, 'A esquiva protege do golpe');
    assert.equal(bearer.update(dt, input, road).dodge, false, 'Esquiva em recarga');
    input.consumeDodge = () => false;
    input.move = { x: 0, z: 0 };
    input.attackHeld = true;
    const sequence = [];
    for (let i = 0; i < 1.27 * hz; i++) {
        if (bearer.update(dt, input, road).strike) sequence.push(bearer.step);
    }
    assert.deepEqual(sequence, [1, 2, 3], 'Combo completo segurando ataque');
    const behind = { alive: true, x: bearer.x - Math.sin(bearer.yaw), z: bearer.z - Math.cos(bearer.yaw) };
    assert.deepEqual(bearer.attackHit([behind]), [behind], 'O terceiro golpe cobre as costas');
}

// Nas minas, o golpe atinge quem fica no chão. O aviso deve permitir
// tanto o salto imediato quanto uma reação 200 ms depois.
const { Duel } = await import('../labs/jornada-do-anel/src/duel.js');
for (const hz of [30, 60, 120]) {
    for (const delay of [0, 0.2, Infinity]) {
        const room = { ...wall, group: new Group(), heightAt: () => -3, disposers: [] };
        const orc = new Duel({ object: new Group(), lookAt() {}, update() {} }, 0, 68, room);
        bearer.stop();
        Object.assign(bearer, { x: 0, y: -3, z: 66.5 });
        let cue = Infinity, impact = null;
        for (let frame = 0; frame < 2 * hz && orc.mode !== 'recover'; frame++) {
            if (orc.jumpNow && cue === Infinity) cue = frame + Math.round(delay * hz);
            bearer.update(1 / hz, {
                move: { x: 0, z: 0 }, consumeJump: () => frame === cue,
                jumpHeld: frame >= cue, consumeAttack: () => false
            }, room);
            impact = orc.update(1 / hz, bearer, room);
        }
        assert.equal(orc.mode, 'recover');
        assert.equal(impact, delay === Infinity ? 'hit' : null, 'Martelo a ' + hz + ' Hz');
        orc.hit();
        assert.equal(orc.hp, orc.maxHp - 2);
        bearer.z = 75;
        orc.update(1 / hz, bearer, room);
        assert.ok(!orc.active && !orc.signal.visible, 'Atravessar a ponte encerra o duelo');
    }
}

const { PerspectiveCamera } = await import('three');
const { FollowCamera } = await import('../labs/castelo-estelar/src/camera.js');
const follow = new FollowCamera(new PerspectiveCamera(), () => 0, (x, y, z) => z >= 2.3);
follow.snap(0, 0, 0, -Math.PI);
assert.ok(follow.camera.position.z < 2.3 && follow.camera.position.z > 2.25);
follow.update(1 / 30, 0, 0, 0, 0, 3);
assert.equal(follow.yaw, 0, 'Recuar deve manter a orientação da câmera');

// Corrida da Meia-Noite: 200 m em linha reta, para isolar relógio, obstáculos e sequência.
const { Track, NightRun, KILL_TIME } = await import('../labs/castelo-estelar/src/run.js');
const steps = Array.from({ length: 401 }, (_, i) => i / 2);
const line = new Track({ xs: steps.map(() => 0), zs: steps, count: steps.length, length: 200 });
const night = new NightRun(new Group(), { world: { onDeck: false, ground: () => 0 }, track: line, magic: { spawn() {} } });
const princess = (z, extra) => ({
    x: 0, y: 0, z, vy: 0, speed: 8.4, grounded: true, dashT: 0, knocks: 0, bounces: 0,
    knock() { this.knocks++; }, bounce() { this.bounces++; }, ...extra
});
night.start(1);
const full = night.time;
night.update(1 / 60, 0, princess(1, { speed: 0 }));
assert.equal(night.time, full, 'O relógio espera o primeiro passo');

const thorn = night.brambles.find((b) => b.on);
for (const [name, extra, cost, knocks, standing] of [
    ['correndo', {}, 3, 1, false], ['pulando', { y: 1.2, grounded: false, vy: 1 }, 0, 0, true], ['no impulso', { dashT: 0.2 }, 0, 0, false]
]) {
    night.start(1);
    for (const h of night.shadows) h.on = false;
    const runner = princess(thorn.z, extra);
    night.update(1 / 60, 0, runner);
    assert.ok(Math.abs(night.time - (full - cost - 1 / 60)) < 1e-6, 'Espinheiro ' + name + ': tempo');
    assert.equal(runner.knocks, knocks, 'Espinheiro ' + name + ': tranco');
    assert.equal(thorn.on, standing, 'Espinheiro ' + name + ': segue de pé');
}

for (const [name, extra, delta, kills, bounces] of [
    ['correndo', {}, -3, 0, 0], ['no impulso', { dashT: 0.2 }, KILL_TIME, 1, 0], ['por cima', { y: 1.4, grounded: false, vy: -4 }, KILL_TIME, 1, 1]
]) {
    night.start(1);
    const shade = night.shadows.find((h) => h.on && !h.hunter);
    for (const h of night.shadows) h.on = h === shade;
    const at = shade.amp * Math.sin(shade.ph);
    const runner = princess(shade.s, { x: -at, ...extra });
    night.update(1 / 60, 0, runner);
    assert.ok(Math.abs(night.time - (full + delta - 1 / 60)) < 1e-6, 'Sombra ' + name + ': tempo');
    assert.deepEqual([night.kills, runner.bounces], [kills, bounces], 'Sombra ' + name);
}

night.start(1);
for (const o of [...night.brambles, ...night.shadows]) o.on = false;
let ends = 0;
for (let t = 0; t < 60; t += 1 / 60) {
    if (night.update(1 / 60, t, princess(Math.min(199, t * 8.4))).timeUp) ends++;
}
assert.equal(night.got, night.total, 'Correr pelo traçado recolhe toda a poeira');
assert.equal(night.mult, 6, 'A sequência chega ao teto do multiplicador');
assert.ok(night.bestChain > 72 && night.score > night.total * 30, 'Sequência multiplica os pontos');
assert.equal(ends, 1, 'A meia-noite toca uma vez');
night.start(5);
assert.ok(night.time < full && night.shadows.filter((h) => h.on).length > 7, 'Noites seguintes apertam o relógio');
