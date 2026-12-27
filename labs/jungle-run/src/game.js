/* ==========================================================================
   JUNGLE RUN: regras
   --------------------------------------------------------------------------
   Simulação pura, sem DOM: 60 passos fixos por segundo, iguais em telas de 60
   ou 144 Hz. Uma tela mede 640 × 400 unidades; 4 unidades equivalem a 1 pixel
   horizontal do Atari 2600, e os tempos seguem os de Pitfall! (1982).

   OBJETIVO   Achar 32 tesouros em 255 telas antes de o tempo acabar. O placar
              começa em 2.000. Tesouros valem 2.000, 3.000, 4.000 ou 5.000 (oito
              de cada), então a partida perfeita soma 114.000.
   TELAS      Andar para fora troca de tela. No túnel, cada tela vale três da
              superfície: é atalho, mas paredes fecham parte dos caminhos.
   CORRIDA    2 u/passo. PULO: 32 passos e 64 u de distância, com 40 u de altura:
              y(t) = 5t − (0,3125/2)t². A direção fica travada na saída (no Fácil
              dá para corrigir no ar).
   TRONCOS    Não matam: derrubam o explorador e tiram 1 ponto por passo de
              contato. Rolando, andam 2 u/passo para a esquerda.
   BURACOS    Tiram 100 pontos e levam ao túnel. A escada fica no do meio.
   MATAM      Piche, água, boca de jacaré, fogo, cobra e escorpião.
   CIPÓ       Pêndulo de período 286 passos: θ = θmáx · sen(2πt/286). Pular
              contra ele agarra; ↓ ou um novo pulo solta.
   JACARÉS    Boca aberta por 128 passos e fechada por 128. Fechada, a cabeça
              inteira é chão; aberta, só a nuca.
   POÇOS QUE  Ciclo de 256 passos: 152 fechado, 20 abrindo, 64 aberto e 20
   ABREM      fechando. Atravessar correndo leva 128 passos.
   ESCORPIÃO  Persegue o explorador a 0,5 u/passo.
   ========================================================================== */
import { RING, TREASURES, wrap } from './world.js?v=1';

export const WIDTH = 640, HEIGHT = 400;
export const GROUND = 250, FLOOR = 372, CENTER = 320;
export const LEFT = 1, RIGHT = 2, UP = 4, DOWN = 8, JUMP = 16;
export const PIT = [192, 448];
export const HOLES = { 1: [[304, 336]], 3: [[192, 240], [304, 336], [400, 448]] };
export const CROCS = [256, 320, 384];
export const VINE = { y: -120, grip: 296, tip: 320, swing: Math.asin(124 / 296), period: 286 };
export const OBJECT_X = 512;
export const MODES = {
    easy: { lives: 5, minutes: 30, steer: true, margin: 6, compass: true },
    normal: { lives: 3, minutes: 20, steer: false, margin: 0, compass: false }
};

const EDGE_LEFT = 48, EDGE_RIGHT = 608, RESPAWN_X = 96;
const RUN = 2, LAUNCH = 5, GRAVITY = 0.3125, CLIMB = 1.4;
const LOG_REACH = 18, KNOCK = 100, DEATH = 96;
const BUFFER = 6, COYOTE = 4;

export const vineAngle = t => VINE.swing * Math.sin(t * 2 * Math.PI / VINE.period);
export const jawsOpen = t => (t & 128) === 0;
export const wallX = side => CENTER + side * 238;

/* Quanto falta, de 0 (fechado) a 1 (aberto), no ciclo dos poços que respiram. */
export function pitOpening(t) {
    const f = t & 255;
    if (f < 20) return 1 - f / 20;
    if (f < 172) return 0;
    if (f < 192) return (f - 172) / 20;
    return 1;
}

export class Game {
    constructor(mode = 'easy', saved = null) {
        this.mode = MODES[mode] ? mode : 'easy';
        this.rules = MODES[this.mode];
        this.events = [];
        this.visited = new Uint8Array(RING.length);
        this.score = saved?.score ?? 2000;
        this.lives = saved?.lives ?? this.rules.lives;
        this.time = saved?.time ?? this.rules.minutes * 3600;
        this.found = saved?.found ?? 0;
        this.count = 0;
        for (let bits = this.found; bits; bits &= bits - 1) this.count++;
        for (const index of saved?.visited ?? []) this.visited[index] = 1;
        this.state = 'playing';
        this.clock = 0;
        this.held = 0;
        this.buffer = 0;
        this.reason = '';
        this.enter(saved?.room ?? 0);
        this.spawn(saved?.tunnel ?? false);
    }

    save() {
        const visited = [];
        this.visited.forEach((seen, index) => { if (seen) visited.push(index); });
        return {
            mode: this.mode, score: this.score, lives: this.lives, time: this.time,
            found: this.found, room: this.room.index, tunnel: this.tunnel, visited
        };
    }

    get tunnel() { return this.y > GROUND + 60; }
    get treasureHere() { return this.room.treasure >= 0 && !(this.found >>> this.room.treasureId & 1); }

    enter(index) {
        this.room = RING[wrap(index)];
        this.visited[this.room.index] = 1;
        this.logX = OBJECT_X;
        this.scorpionX = CENTER;
        this.events.push('room');
    }

    /* pose: ground | air | vine | ladder | hurt | dead */
    spawn(tunnel) {
        this.x = RESPAWN_X;
        this.y = tunnel ? 330 : 120;
        this.vy = 0;
        this.dir = 0;
        this.facing = 1;
        this.pose = 'air';
        this.airTime = 99;
        this.coyote = 0;
        this.canGrab = false;
        this.cause = '';
        this.deadTime = 0;
        this.grabX = this.grabY = 0;
        this.stride = 0;
        this.scorpionX = CENTER;
        this.snap();
    }

    /* O desenho interpola entre o passo anterior e o atual. */
    snap() {
        this.lastX = this.x;
        this.lastY = this.y;
        this.lastLogX = this.logX;
        this.lastScorpionX = this.scorpionX;
    }

    lose(points) {
        this.score = Math.max(0, this.score - points);
    }

    die(cause) {
        this.pose = 'dead';
        this.cause = cause;
        this.deadTime = 0;
        this.events.push('die');
    }

    step(input) {
        if (this.state !== 'playing') return;
        this.snap();
        const pressed = input & ~this.held;
        this.held = input;
        if (this.pose === 'dead') return this.stepDeath();
        this.clock++;
        if (--this.time <= 0) {
            this.time = 0;
            return this.finish('time');
        }
        this.buffer = pressed & JUMP ? BUFFER : Math.max(0, this.buffer - 1);
        const side = (input & RIGHT ? 1 : 0) - (input & LEFT ? 1 : 0);
        this.stepWorld();
        if (this.pose === 'vine') this.stepVine(side, pressed);
        else if (this.pose === 'ladder') this.stepLadder(input, side);
        else if (this.pose === 'air') this.stepAir(input, side);
        else this.stepGround(input, side);
        if (this.pose === 'dead') return;
        this.touch();
        this.cross();
    }

    stepWorld() {
        const { room } = this;
        if (room.rolling) {
            this.logX -= 2;
            if (this.logX <= -16) {
                this.logX += WIDTH;
                this.lastLogX += WIDTH;
            }
        }
        if (!room.ladder && this.clock % 2 === 0) this.scorpionX += Math.sign(Math.round(this.x - this.scorpionX));
    }

    stepDeath() {
        if (++this.deadTime < DEATH) return;
        if (--this.lives <= 0) return this.finish('lives');
        this.spawn(this.tunnel);
    }

    finish(reason) {
        this.state = 'over';
        this.reason = reason;
        this.events.push(reason === 'complete' ? 'complete' : 'over');
    }

    /* Nos 3 primeiros passos a direção ainda acompanha o comando. */
    jump(side, locked = false) {
        this.pose = 'air';
        this.vy = -LAUNCH;
        this.dir = side;
        this.airTime = locked ? 3 : 0;
        this.buffer = 0;
        this.canGrab = true;
        if (side) this.facing = side;
        this.events.push('jump');
    }

    stepGround(input, side) {
        if (this.pose === 'hurt') {
            if (this.logAt()) return;
            this.pose = 'ground';
        }
        const ladder = this.room.ladder && Math.abs(this.x - CENTER) < 28;
        if (ladder && (this.tunnel ? input & UP : input & DOWN)) {
            this.pose = 'ladder';
            this.x = CENTER;
            this.y += this.tunnel ? -CLIMB : 14;
            return;
        }
        // Longe da escada, ↑ também pula: é o reflexo de quem joga no teclado.
        if (this.buffer || (input & UP && !ladder)) return this.jump(side);
        this.walk(side);
        if (!this.tunnel) this.support();
    }

    walk(side) {
        if (!side) {
            this.stride = 0;
            return;
        }
        this.facing = side;
        this.x += side * RUN;
        this.stride += RUN;
    }

    /* O chão da superfície depende do terreno; a borda dá um pequeno perdão. */
    support() {
        const { x, room, clock } = this;
        if (!this.gapAt(x)) {
            this.coyote = COYOTE;
            return;
        }
        if (this.coyote-- > 0) return;
        if (room.ladder) {
            this.pose = 'air';
            this.vy = 1;
            this.dir = 0;
            this.airTime = 99;
            this.canGrab = false;
        } else this.die(room.croc && x > PIT[0] + 40 && x < PIT[1] - 40 && jawsOpen(clock) ? 'croc' : room.pit);
    }

    gapAt(x) {
        const { room, clock, rules: { margin } } = this;
        if (room.ladder) return HOLES[room.holes].some(([a, b]) => x > a + margin && x < b - margin);
        const inset = room.shifting ? (1 - pitOpening(clock)) * 128 : 0;
        if (x <= PIT[0] + inset + margin || x >= PIT[1] - inset - margin) return false;
        if (!room.croc) return true;
        const open = jawsOpen(clock);
        return !CROCS.some(c => x >= c + (open ? 8 : -16) - margin && x < c + 16 + margin);
    }

    stepAir(input, side) {
        this.airTime++;
        if (this.airTime <= 3 || (this.rules.steer && side && this.airTime < 60)) {
            this.dir = side;
            if (side) this.facing = side;
        }
        this.x += this.dir * RUN;
        const before = this.y;
        this.vy = Math.min(LAUNCH, this.vy + GRAVITY);
        this.y += this.vy - GRAVITY / 2;
        if (this.room.ladder && before < GROUND + 6 && this.y >= GROUND + 6) {
            // No poço da escada não há como andar para o lado.
            this.dir = 0;
            this.airTime = 99;
            this.lose(KNOCK);
            this.events.push('fall');
        }
        if (this.room.vine && this.canGrab && this.grabVine()) return;
        const surface = before <= GROUND && this.y >= GROUND;
        if (surface && !(this.room.ladder && this.gapAt(this.x))) return this.land(GROUND);
        if (this.y >= FLOOR) this.land(FLOOR);
    }

    land(y) {
        this.y = y;
        this.vy = 0;
        this.pose = 'ground';
        this.coyote = 0;
        this.events.push('land');
        if (!this.tunnel) this.support();
    }

    /* A corda é uma reta que passa pelo pivô: compare o x dela na altura do peito. */
    grabVine() {
        const angle = vineAngle(this.clock);
        const chest = this.y - 44;
        const tip = VINE.y + Math.cos(angle) * VINE.tip;
        if (this.y - 64 > tip) return false;
        const rope = CENTER + Math.tan(angle) * (Math.min(chest, tip) - VINE.y);
        if (Math.abs(this.x - rope) > 14) return false;
        this.pose = 'vine';
        this.grabX = this.x - this.vineX();
        this.grabY = this.y - this.vineY();
        this.buffer = 0;
        this.events.push('vine');
        return true;
    }

    vineX() { return CENTER + Math.sin(vineAngle(this.clock)) * VINE.grip; }
    vineY() { return VINE.y + Math.cos(vineAngle(this.clock)) * VINE.grip + 66; }

    stepVine(side, pressed) {
        // O desvio da pegada some em poucos passos, sem teleporte até a ponta.
        this.grabX *= 0.8;
        this.grabY *= 0.8;
        const swing = Math.sign(vineAngle(this.clock + 1) - vineAngle(this.clock)) || 1;
        this.x = this.vineX() + this.grabX;
        this.y = this.vineY() + this.grabY;
        this.facing = side || swing;
        if (!(pressed & (DOWN | JUMP))) return;
        this.pose = 'air';
        this.vy = 0;
        this.dir = side || swing;
        this.airTime = 16;
        this.buffer = 0;
        this.canGrab = false;
        this.events.push('release');
    }

    stepLadder(input, side) {
        const top = GROUND + 14;
        if (this.y <= top + CLIMB && (side || this.buffer)) {
            this.y = GROUND;
            return this.jump(side || this.facing, true);
        }
        const climb = (input & DOWN ? 1 : 0) - (input & UP ? 1 : 0);
        this.y = Math.max(top, this.y + climb * CLIMB);
        if (climb) this.stride += CLIMB;
        if (this.y < top + 12 && this.room.rolling && this.hitLog()) this.y += CLIMB * 2;
        if (this.y >= FLOOR) {
            this.y = FLOOR;
            this.pose = 'ground';
        }
    }

    logAt() {
        for (const offset of this.room.logs) {
            const x = (this.logX + offset + 16) % WIDTH - 16;
            if (Math.abs(this.x - x) < LOG_REACH) return true;
        }
        return false;
    }

    hitLog() {
        if (this.tunnel || !this.logAt()) return false;
        this.lose(1);
        return true;
    }

    touch() {
        const { room, x, y } = this;
        const reach = this.rules.steer ? 10 : 14;
        if (this.tunnel) {
            if (room.wall) {
                const wall = wallX(room.wall);
                if (Math.abs(x - wall) < 22 && this.pose !== 'ladder') {
                    this.x = wall + (this.lastX < wall ? -22 : 22);
                    if (this.x !== this.lastX) this.events.push('wall');
                    this.dir = 0;
                }
            } else if (y > FLOOR - 12 && Math.abs(x - this.scorpionX) < reach) this.die('scorpion');
            return;
        }
        if (this.pose === 'vine' || this.pose === 'ladder') return;
        if (room.logs.length && y > GROUND - 12 && y <= GROUND && this.hitLog()) {
            if (this.pose === 'ground' && room.rolling) this.pose = 'hurt';
            if (this.clock % 8 === 0) this.events.push('hurt');
        }
        if (y <= GROUND - 12 && !this.treasureHere) return;
        if (Math.abs(x - OBJECT_X) >= (this.treasureHere ? 24 : reach)) return;
        if (room.hazard) this.die(room.hazard);
        else if (this.treasureHere) this.collect();
    }

    collect() {
        const { room } = this;
        this.found = (this.found | 1 << room.treasureId) >>> 0;
        this.count++;
        this.score += TREASURES[room.treasure].points;
        this.events.push('treasure');
        if (this.count === 32) this.finish('complete');
    }

    cross() {
        if (this.x >= EDGE_LEFT && this.x <= EDGE_RIGHT) return;
        const side = this.x < EDGE_LEFT ? -1 : 1;
        this.enter(this.room.index + side * (this.tunnel ? 3 : 1));
        this.x = side < 0 ? EDGE_RIGHT : EDGE_LEFT;
        this.coyote = COYOTE;
        this.snap();
    }
}
