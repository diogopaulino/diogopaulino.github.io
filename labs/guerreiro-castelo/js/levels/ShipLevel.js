/**
 * Capítulos 2 e 3: Exploração marítima & Tempestade no mar.
 *
 * Fases: explore (conversar, horizonte, leme, Teco) → storm (cabo preso no leme; Teco solta)
 * → helm (Dico ao leme desvia da rocha) → clear.
 * Ao leme (física de veleiro, escala real): leme s ∈ [−1, 1] (s += entrada·1,4·dt; solto,
 * volta ao centro com e^(−0,6·dt)). Um fluyt holandês faz 5–7 m/s (10–14 nós) com vento
 * de tempestade: o navio avança SHIP_SPEED = 6,5 m/s em −Z e o leme cheio dá rumo de até
 * ~26° → deriva lateral 3,2·s m/s. O casco gira para o rumo real: ψ = atan(deriva/avanço).
 * Bater = passar a menos de 7,5 m do centro da rocha; livrar = 10 m além dela (~13 s ao leme).
 * A raia de estrelas passa 11 m a bombordo da rocha (levels/helm.js).
 */

import * as THREE from 'three';
import { Level } from './Level.js?v=50';
import { buildShip, addShipColliders, updateShip, setShipLamps, SHIP_MARKS, deckY } from '../world/Ship.js?v=60';
import { makeFriend } from '../characters/cast.js?v=50';
import { makeCrag } from '../world/Build.js?v=50';
import { HELM_SAIL, HELM_VIEW, layStars, sail } from './helm.js?v=60';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ROCK_Z = -78;
const SHIP_SPEED = 6.5;
const DRIFT = 3.2;
const LANE = [[-12, 0], [-60, -9]];

export class ShipLevel extends Level {
    get id() {
        return 'ship';
    }

    async build() {
        const g = this.game;
        this.group = new THREE.Group();
        this.ship = await buildShip(g);
        this.group.add(this.ship);
        addShipColliders(g.collision, this.ship);
        for (const c of this.ship.userData.cargo) g.toys.add(c.mesh, c.x, deckY(c.x, c.z), c.z, { height: c.h });

        this.friends = [];
        const lines = [
            ['AMIGO', 'Camila está do outro lado do mar. Vamos buscá-la.'],
            ['AMIGO', 'Espadas, cordas, água… está tudo a bordo.'],
            ['AMIGO', 'Teco já subiu em três barris hoje.']
        ];
        SHIP_MARKS.friends.forEach((s, i) => {
            const hero = makeFriend(i);
            hero.object.position.set(s.x, deckY(s.x, s.z), s.z);
            hero.object.rotation.y = s.yaw;
            this.ship.add(hero.object);
            const f = { hero, anim: { mode: 'idle', upper: undefined }, talkT: 0 };
            this.friends.push(f);
            this.addInteract({
                object: hero.object,
                offsetY: 1,
                interactionLabel: 'Conversar',
                interactionDistance: 2.6,
                interact: (_p, game) => {
                    f.talkT = 3.4;
                    game.dialogue.say(lines[i][0], lines[i][1]);
                    game.audio.play('speech');
                    game.story.notify('talk_friends');
                }
            });
        });

        const bow = SHIP_MARKS.bow;
        this.addInteract({
            object: this.proxy(bow.x, deckY(bow.x, bow.z) + 1.2, bow.z - 0.8, this.ship),
            interactionLabel: 'Observar o horizonte',
            interactionDistance: 2.8,
            interact: (_p, game) => {
                game.dialogue.say('DICO', 'Do outro lado do mar… uma ilha, e um castelo.');
                game.story.notify('horizon');
            }
        });

        this.addInteract({
            object: this.ship.userData.helm,
            interactionLabel: 'Verificar o leme',
            interactionDistance: 2.4,
            interact: (_p, game) => {
                if (this.phase === 'explore') {
                    game.dialogue.say('DICO', 'O leme responde. O mar está calmo… por enquanto.');
                    game.story.notify('helm');
                } else if (this.phase === 'storm') {
                    if (game.story.flags.ropeFreed) this.beginHelm();
                    else game.dialogue.say('DICO', 'Um cabo travou o leme! Teco, lá em cima!');
                }
            }
        });

        this.tecoItem = this.addInteract({
            object: g.teco.root,
            interactionLabel: 'Interagir com Teco',
            interactionDistance: 2.4,
            interact: (_p, game) => {
                if (this.phase !== 'explore') return;
                game.dialogue.say('DICO', 'Fica perto, Teco.');
                game.teco.ai.state = 'FOLLOW';
                game.teco.trick(game);
                /* tarefa cumprida: com Teco sempre por perto, o aviso taparia os outros */
                this.tecoItem.enabled = false;
                game.story.notify('teco_play');
            }
        });

        this.ropeItem = this.addInteract({
            object: this.ship.userData.ropeSpot,
            interactionLabel: 'Mandar Teco',
            interactionDistance: 3.6,
            enabled: false,
            interact: (_p, game) => this.sendTecoRope(game)
        });

        /* A rocha da tempestade e dois recifes de enfeite fora da rota. */
        this.rock = makeCrag(21, { rx: 6.5, ry: 11, rz: 7, detail: 5 });
        this.rock.position.set(2, 2, ROCK_Z);
        this.rock.visible = false;
        this.rocks = new THREE.Group();
        this.rocks.add(this.rock);
        for (const [x, z, s, seed] of [[-34, ROCK_Z + 30, 0.6, 22], [38, ROCK_Z - 20, 0.8, 23], [-26, ROCK_Z - 60, 0.5, 24]]) {
            const r = makeCrag(seed, { rx: 6 * s, ry: 9 * s, rz: 6 * s, detail: 4 });
            r.position.set(x, 1, z);
            this.rocks.add(r);
        }
        this.rocks.visible = false;
        g.scene.add(this.rocks);

        this.phase = 'explore';
        this.steer = 0;
        this.shipZ = 0;
        this.shipX = 0;
        this.nightStarted = false;
    }

    _spawn(x, z, yaw) {
        this.game.player.spawn(x, deckY(x, z), z, yaw);
    }

    enter(checkpoint) {
        const g = this.game;
        /* Retomada na tempestade (storm_start / storm_rope): o objetivo e o checkpoint
           ficam os da tempestade. Antes o enter regravava 'ship_start' e a segunda batida
           na rocha mandava Dico de volta para a exploração do convés. */
        const resumeStorm = checkpoint === 'storm_start' || checkpoint === 'storm_rope';
        g.player.attachTo(this.ship);
        g.teco.attachTo(this.ship);
        const s = SHIP_MARKS.spawn;
        this._spawn(s.x, s.z, Math.PI);
        g.teco.spawn(s.x + 0.8, deckY(s.x + 0.8, s.z - 0.8), s.z - 0.8);
        g.player.controller.setMode('walk');
        g.input.enabled = true;
        g.weather.apply('day');
        g.audio.setTheme('sea');
        g.storm.setIntensity(0);
        g.ocean.setMode('calm');
        g.ocean.visible = true;
        if (!resumeStorm) {
            g.quests.set('explore_ship');
            g.checkpoints.save('ship_start', g.story._saveBlob());
        }
        g.cameraRig.setWorld(g.collision, this.ship, false);
        g.cameraRig.yaw = 0;
        g.cameraRig.pitch = 0.42;
        if (resumeStorm) return;
        g.hud.hint({ touch: 'Arraste a tela para olhar. O botão grande fala e usa.', desk: 'Arraste para olhar. E fala e usa, Shift corre.' }, 7);
        g.coach.start();
    }

    _storm() {
        const g = this.game;
        this.phase = 'storm';
        /* Na tempestade o aviso "Interagir com Teco" (que não faz nada) roubava o
           "Mandar Teco" do cabo — Teco está sempre colado em Dico. */
        this.tecoItem.enabled = false;
        g.weather.apply('storm');
        g.ocean.setMode('storm');
        g.audio.setTheme('storm');
        g.storm.setIntensity(0.9);
        g.quests.set('free_helm');
        this.ship.userData.rope.visible = !g.story.flags.ropeFreed;
        this.ropeItem.enabled = !g.story.flags.ropeFreed;
        this.rocks.visible = true;
        this.rock.visible = true;
        setShipLamps(this.ship, 34);
        g.cameraRig.addShake(0.04, 8);
        const h = SHIP_MARKS.helmStand;
        this._spawn(h.x + 1.2, h.z + 0.4, Math.PI);
        g.teco.spawn(h.x + 2, deckY(h.x + 2, h.z), h.z);
    }

    /** `instant` = retomada de checkpoint (sem fade nem falas). */
    beginNight(instant = false) {
        if (this.nightStarted) return;
        this.nightStarted = true;
        const g = this.game;
        if (instant) {
            this._storm();
            return;
        }
        g.hud.showChapter('A Tempestade', 'ondas ferozes na escuridão');
        g.fadeTo(1.2, () => {
            this._storm();
            g.dialogue.say('DICO', 'Segurem firme!');
            g.dialogue.say('DICO', 'O leme travou! Teco, solte aquele cabo!');
            g.checkpoints.save('storm_start', g.story._saveBlob());
        }, 0.9);
    }

    sendTecoRope(game) {
        this.ropeItem.enabled = false;
        game.dialogue.say('DICO', 'Cuidado, Teco!');
        const hz = SHIP_MARKS.helm.z;
        const y = deckY(0, hz);
        const path = [V(1.2, y + 0.4, hz + 0.6), V(0.8, y + 2.4, hz - 0.3), V(1.5, y + 5, hz - 1.1), V(0.4, y + 1.3, hz)];
        game.teco.ai.command(path, {
            climb: true,
            onComplete: () => {
                this.ship.userData.rope.visible = false;
                game.audio.play('success');
                game.story.notify('rope_freed');
            }
        });
    }

    beginHelm() {
        const g = this.game;
        this.phase = 'helm';
        this.ship.userData.rope.visible = false;
        this.ropeItem.enabled = false;
        g.player.controller.setMode('helm');
        const h = SHIP_MARKS.helmStand;
        this._spawn(h.x, h.z, Math.PI);
        g.cameraRig.override = HELM_VIEW;
        g.cameraRig.yaw = 0;
        g.quests.set('steer_rock', true);
        g.hud.hint({ easy: 'Use as setas para virar o navio e pegar as estrelas!', touch: 'Vire o navio com as setas da tela', desk: 'Vire o navio com A / D ou ← →' }, 6);
        layStars(this, LANE, -16, ROCK_Z - 4);
        this.shipZ = 0;
        this.shipX = 0;
        this.steer = 0;
    }

    endStorm() {
        const g = this.game;
        this.phase = 'dawn';
        g.player.controller.setMode('locked');
        g.storm.setIntensity(0.15);
        g.audio.setTheme('land');
    }

    update(dt) {
        this.time += dt;
        const g = this.game;
        const stormy = this.phase !== 'explore';
        const wave = g.ocean.sample(this.shipX, this.shipZ);
        const k = stormy ? 0.8 : 1;
        this.ship.position.y = wave.y * k;
        this.ship.rotation.x = wave.pitch * k;
        this.ship.rotation.z = wave.roll * k + this.steer * 0.05;
        this.heading = Math.atan2(this.steer * DRIFT, SHIP_SPEED) * (this.phase === 'helm' ? 1 : 0.3);
        this.ship.rotation.y = wave.yaw - this.heading;
        this.ship.userData.helm.rotation.z = this.steer * 2.4 + (stormy && !g.story.flags.ropeFreed ? Math.sin(this.time * 9) * 0.04 : 0);
        updateShip(this.ship, dt, stormy ? 2 : 1, 1, this.phase === 'helm' ? HELM_SAIL : 1);

        for (const f of this.friends) {
            f.talkT = Math.max(0, f.talkT - dt);
            f.anim.mode = f.talkT > 0 ? 'talk' : stormy ? 'block' : 'idle';
            f.hero.update(dt, f.anim);
        }

        if (this.phase === 'helm') {
            const hit = sail(this, dt, { lane: LANE, speed: SHIP_SPEED, drift: DRIFT, turn: 1.4, rocks: [this.rock], radius: 7.5 });
            if (hit) {
                g.story.notify('rock_hit');
                this.phase = 'dead';
            } else if (this.shipZ < ROCK_Z - 10) {
                g.story.notify('rock_cleared');
                this.phase = 'clear';
            }
        }

        if (this.phase === 'storm') g.cameraRig.addShake(0.015, 0.2);
    }

    exit() {
        for (const f of this.friends) f.hero.dispose?.();
        this.rocks.removeFromParent();
        this.rocks.traverse((o) => o.geometry?.dispose());
        super.exit();
        this.game.player.controller.setMode('walk');
    }
}
