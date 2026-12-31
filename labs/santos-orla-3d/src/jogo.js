/**
 * Jogo de mundo aberto por cima da orla: junta carros, polícia, missões, objetos, falas e painel.
 * Vale no modo Turista, com o visitante no chão e fora do contra-relógio.
 *
 * Carro: entra-se em qualquer um a até 2,3 m. Estacionado vale "furto" se alguém viu; com motorista,
 *   "roubo": ele desce e reage conforme o temperamento. 1 em cada 5 estacionados tem alarme.
 * Batida em carro com gente, 1,4 s depois: o calmo confere e segue, o apressado buzina e arranca, o
 *   medroso larga o carro e corre, o briguento vem atrás por 18 s.
 * Vida 0 a 100: batida acima de 7 m/s tira 1,3 por m/s; atropelado, 3 por m/s. Volta 5/s após 8 s
 *   sem apanhar, até 50; o resto é com coco (+25) ou pastel (+100). Zerou, acorda no posto mais
 *   perto com R$ 80 a menos. Detido: multa de R$ 60 por estrela e o carro fica.
 * Bicicleta: atropelado ou puxado (F), o ciclista cai e a bike fica no chão, com peso. F monta nela.
 * Pedalando acima de 4 m/s ou disparando contra alguém, os dois sentem.
 * Fogo: carro que perde a lataria à bala queima 5 s e explode: até 5 m é fatal, até 10 m derruba, e
 *   os carros em volta podem pegar também.
 * Assalto a pedestre: arma na mão e E a 2,6 m, ou mirar nele.
 * Assalto a quiosque: arma na mão e E. R$ 25 por meio segundo, até R$ 200, enquanto não sair de perto. O mesmo
 *   quiosque leva 5 min para ter caixa de novo.
 * Tiro, soco e o que fica no chão: armas.js. Curiosidades no rádio e nas descobertas: curiosidades.js.
 */
import * as THREE from 'three';
import { Panel } from './painel.js';
import { Police } from './policia.js';
import { Missions, kerb } from './missoes.js';
import { STORY } from './historia.js';
import { Radar, BigMap } from './radar.js';
import { Speech } from './falas.js';
import { Pilot } from './pilotos.js';
import { CarSound } from './som-carro.js';
import { createObjects } from './objetos.js';
import { createEffects } from './efeitos.js';
import { SPECS } from './veiculo.js';
import { footBlocked, streetGap, offLimits } from './malha.js';
import { ZONES, BEACHES, CANALS, warpZ, unwarpZ, onIsland, WALK_WEST, WALK_EAST } from './config.js';
import { beachAt } from './utils.js';
import { setIcon } from './botoes.js';
import { Arms } from './armas.js';
import { Street } from './eventos.js';
import { Turf } from './pontos.js';
import { Lore } from './curiosidades.js';
import { createPad } from '../../shared/gamepad.js';

const NAMES = ['Caiçara 1.0', 'Gonzaga Sedã', 'Embaré Cross', 'Ônibus municipal'];
const tone = (id) => Math.imul(id | 0, 0x9e3779b1) >>> 24;
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

export class Game {
    constructor(app) {
        this.app = app;
        this.player = app.player;
        this.camera = app.camera;
        this.space = app.world.sectors.space;
        this.traffic = app.world.parts.traffic;
        this.life = app.world.parts.life;
        this.low = app.quality.id === 'low';
        this.time = 0;
        this.health = 100;
        this.hurtAt = -99;
        this.car = null;
        this.waypoint = null;
        this.prompt = null;
        this.scene = null;
        this.sceneK = 0;
        this.drivers = new Map();   // solto → { at, pilot, until }
        this.alarms = [];
        this.fires = [];            // { f, until }
        this.robbed = new Map();    // quiosque → quando tem caixa de novo
        this.heist = null;
        const saved = app.settings.jogo || {};
        this.money = Number.isFinite(saved.money) ? saved.money : 60;
        this.panel = new Panel();
        this.police = new Police(this);
        this.missions = new Missions(this, STORY);
        for (const id of saved.done || []) if (STORY.some((m) => m.id === id)) this.missions.done.add(id);
        Object.assign(this.missions.flags, saved.flags);
        this.speech = new Speech(document.getElementById('bubbles'), this);
        this.radar = new Radar(this);
        this.map = new BigMap(this);
        this.sound = new CarSound(app.audio);
        this.objects = createObjects(app.quality);
        this.effects = createEffects(app.quality);
        this.arms = new Arms(this, saved.arms);
        this.player.arms = this.arms;
        this.lore = new Lore(this, saved.lore);
        this.street = new Street(this);
        this.turf = new Turf(this);
        app.scene.add(this.objects.root, this.effects.root, this.arms.root, this.turf.root);
        this.ring = this.makeRing();
        app.scene.add(this.ring);

        this.traffic.onCrash = this.crash;
        this.objects.onHit = this.knocked;
        if (this.life) {
            const { life, objects } = this;
            life.actors.onState = (a, state) => {
                this.speech.react(a, state);
                if (state === 'down') this.struck(a);
            };
            life.actors.onPunch = (a) => {
                this.sound.thud(0.8);
                this.app.rig.shake = 0.07;
                this.hurt(a.role === 'cop' ? 11 : 7);
            };
            life.onArmed = this.arms.arm;
            life.onUnseat = (b) => {
                const o = objects.bike(b.x, b.z, b.yaw, Math.sin(b.yaw) * Math.abs(b.v) * 0.7, Math.cos(b.yaw) * Math.abs(b.v) * 0.7, b.color);
                if (this.pulled) this.pulled = o;
            };
            objects.bikeOf = { geometry: life.bikeGeometry, material: life.bikeMaterial };
        }
        this.panel.cash(this.money);
        this.panel.health(this.health);
        this.pad = createPad({ enter: 3, act: 2, horn: 5, radio: 14, gun: 15, reload: 12, view: 9, map: 8, hop: 0 }, (action, on) => this.button(action, on));
        this.arms.show();
        this.bind();
    }

    makeRing() {
        const ring = new THREE.Mesh(
            new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0),
            new THREE.ShaderMaterial({
                transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
                uniforms: { uColor: { value: new THREE.Color(1.5, 1.05, 0.2) }, uTime: { value: 0 } },
                vertexShader: 'varying float vH; void main() { vH = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
                fragmentShader: 'uniform vec3 uColor; uniform float uTime; varying float vH; void main() { float a = pow(1.0 - vH, 2.2) * (0.62 + 0.12 * sin(uTime * 4.0)) + smoothstep(0.05, 0.0, vH) * 0.7; gl_FragColor = vec4(uColor, a); }'
            })
        );
        ring.frustumCulled = ring.visible = false;
        ring.renderOrder = 4;
        return ring;
    }

    bind() {
        const $ = (id) => document.getElementById(id);
        const { pedals } = this.app.input;
        const hold = (id, set) => {
            const el = $(id);
            el.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                el.setPointerCapture(e.pointerId);
                set(true);
                el.classList.add('is-held');
            });
            for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, () => {
                set(false);
                el.classList.remove('is-held');
            });
        };
        hold('gasPedal', (on) => { pedals.gas = on; });
        hold('brakePedal', (on) => { pedals.brake = on; });
        hold('handBrake', (on) => { pedals.hand = on; });
        const { arms } = this;
        window.addEventListener('keyup', (e) => { if (e.code === 'KeyX') arms.trigger = false; });
        for (const id of ['fireButton', 'driveFire']) hold(id, (on) => {
            if (on && this.active && !this.held) arms.attack();
            arms.trigger = on && !!arms.weapon.auto;
        });
        hold('runButton', (on) => { this.app.input.runToggle = on; });
        hold('steerLeft', (on) => { pedals.left = on; });
        hold('steerRight', (on) => { pedals.right = on; });
        $('weapon').addEventListener('click', () => arms.cycle());
        $('hornButton').addEventListener('click', () => this.horn());
        $('radioButton').addEventListener('click', () => this.tune());
        for (const id of ['exitCar', 'enterCar']) $(id).addEventListener('click', () => this.enterOrLeave());
        $('radar').addEventListener('click', () => this.map.show());
        $('mapButton').addEventListener('click', () => this.map.show());
        $('quitMission').addEventListener('click', () => {
            this.missions.quit();
            this.app.setPaused(false);
        });
        $('subtitle').addEventListener('click', () => this.panel.skip());
        $('gameHud').addEventListener('click', () => { if (this.scene) this.panel.skip(); });
    }

    save() {
        this.app.settings.jogo = { money: Math.round(this.money), done: [...this.missions.done], flags: { ...this.missions.flags }, arms: this.arms.stock.map((s) => ({ ...s })), lore: [...this.lore.found] };
        this.app.saveSettings();
    }

    /** Assume o estado de um jogo salvo (salvos.js). */
    adopt(d) {
        this.missions.done = new Set(d.done.filter((id) => STORY.some((m) => m.id === id)));
        this.missions.flags = { ...d.flags };
        this.money = d.money;
        this.health = Math.max(1, Math.min(100, d.health ?? 100));
        this.arms.stock.forEach((s, i) => Object.assign(s, d.arms?.[i]));
        this.arms.at = 0;
        this.arms.target = null;
        this.arms.show();
        this.lore.found = new Set(d.lore);
        this.waypoint = null;
        this.parked = null;
        this.panel.cash(this.money);
        this.panel.health(this.health);
        this.save();
    }

    reset() {
        this.missions.clean();
        this.missions.done.clear();
        this.missions.flags = {};
        this.money = 60;
        this.health = 100;
        this.arms.renew();
        this.robbed.clear();
        this.turf.clear();
        this.panel.health(this.health);
        this.lore.found.clear();
        this.panel.cash(this.money);
        this.save();
    }

    /** `why`: o que rendeu, ao lado do valor. */
    earn(n, why = '') {
        this.money = Math.max(0, this.money + n);
        this.panel.cash(this.money, n, why);
        if (n > 0) this.sound.cash();
        this.save();
    }

    get active() {
        const { app } = this;
        return app.state === 'playing' && app.mode === 'tourist' && app.rig.phase === 'walk' && !app.race.active;
    }

    /** O passo está preso por uma conversa? */
    get held() { return !!this.scene || this.panel.choosing; }

    /** Ponto do mundo na tela (px) e distância, ou null atrás da câmera. */
    project(x, y, z) {
        const d = _v.set(x, y, z).distanceTo(this.camera.position);
        _v.project(this.camera);
        if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) return null;
        return { x: ((_v.x + 1) * innerWidth) / 2, y: ((1 - _v.y) * innerHeight) / 2, d };
    }

    /** Ponto mais perto de (x, z) a que se chega. */
    reachable(x, z) {
        x = Math.max(WALK_WEST + 6, Math.min(WALK_EAST - 6, x));
        for (let r = 0; r < 90; r += 3) for (let a = 0; a < 6.28; a += r ? 0.5 : 9) {
            const px = x + Math.cos(a) * r;
            const pz = z + Math.sin(a) * r;
            if (!offLimits(px, pz, 0.6)) return { x: px, z: pz, name: 'Destino marcado' };
        }
        return { ...kerb(x), name: 'Destino marcado' };
    }

    // ---------- mapa ----------
    goal() {
        const { active } = this.missions;
        if (active) {
            const m = active.step?.mark;
            return m && !m.moving && !m.r ? { x: m.x, z: m.z, kind: 'alvo' } : null;
        }
        return this.waypoint && { x: this.waypoint.x, z: this.waypoint.z, kind: 'destino' };
    }

    blips(all = false) {
        const out = [];
        const { active } = this.missions;
        if (active) {
            const m = active.step?.mark;
            if (m) out.push({ ...m, pin: true, name: null });
            for (const o of active.owned) if (o.pilot && o.pilot.f.on && !o.pilot.done && o.pilot.f !== this.car) out.push({ x: o.pilot.f.v.x, z: o.pilot.f.v.z, kind: 'inimigo', pin: true });
        } else for (const m of this.missions.open()) out.push({ x: m.giver.x, z: m.giver.z, kind: m.chapter ? 'historia' : m.kind, pin: !!m.chapter || !!m.line, name: m.title, note: m.chapter || m.line ? `${m.line || `Capítulo ${m.chapter}`} · ${m.giver.name}` : 'Bico' });
        out.push(...this.turf.blips(all));
        if (all && !active) for (const m of STORY) if ((m.chapter || m.once) && this.missions.done.has(m.id)) out.push({ x: m.giver.x, z: m.giver.z, kind: 'racha', name: `${m.title} (refazer)`, note: `${m.line || `Capítulo ${m.chapter}`} · concluído`, replay: m.id });
        if (all || !active) for (const d of this.arms.drops) if (d.fixed && d.back <= this.time && (all || Math.hypot(d.x - this.player.x, d.z - this.player.z) < 160)) out.push({ x: d.x, z: d.z, kind: 'arma', name: 'Arma escondida' });
        if (all) for (const s of this.lore.spots()) out.push({ x: s.x, z: s.z, kind: 'achado', name: s.name, note: 'Curiosidade para descobrir' });
        if (this.waypoint) out.push({ x: this.waypoint.x, z: this.waypoint.z, kind: 'destino', pin: true });
        const { theft } = this.street;
        if (theft) out.push({ x: theft.thief.x, z: theft.thief.z, kind: 'inimigo', pin: true });
        for (const u of this.police.units) if (!u.leaving) out.push({ x: u.f.v.x, z: u.f.v.z, kind: 'policia' });
        if (this.parked) out.push({ x: this.parked.v.x, z: this.parked.v.z, kind: 'amigo', name: 'Seu último carro' });
        return out;
    }

    // ---------- carro ----------
    enterOrLeave() {
        if (!this.active || this.held || this.app.paused || this.busy) return;
        if (this.car) return this.leave();
        const { player } = this;
        if (player.seat) player.stand();
        if (player.riding) {
            this.app.toggleBike();
            return;
        }
        const found = this.near;
        if (!found) return;
        if (found.type === 'bike') this.mount(found.o);
        else if (found.type === 'rider') this.unhorse(found.rider);
        else this.enter(found);
    }

    enter({ car, type }) {
        const { player, traffic } = this;
        const crewed = (car.crew || 0) > 0.1 && type !== 'parked';
        const { x, z, yaw } = car;
        const f = type === 'free' ? car : traffic.detach(car, 'wreck', true);
        if (!f) return;
        this.busy = 0.35;
        this.drivers.delete(f);
        if (crewed) this.evict(f, x, z, yaw);
        else if (type === 'parked') {
            this.police.crime('furto', x, z);
            if (tone(car.id) % 5 === 0) {
                this.alarms.push({ f, until: this.time + 9, beat: 0 });
                this.panel.help('Este tinha alarme. Todo mundo olhou.', 3500);
            }
        }
        f.role = 'player';
        f.v.tough = 0.55;
        f.crew = Math.max(0.5, f.crew);
        f.v.off = false;
        f.v.asleep = false;
        f.input.handbrake = false;
        this.car = f;
        this.parked = null;
        player.drive(f);
        this.app.input.touch.active = false;
        this.app.syncBikeUi();
        this.sound.door();
        this.panel.zone(NAMES[f.kind], f.skin ? 'Guarda Municipal' : '', 3000);
        document.documentElement.classList.add('is-driving');
        this.app.ui.setHint('');
    }

    /** Monta na bike caída no chão. */
    mount(o) {
        const { player } = this;
        this.objects.drop(o);
        player.x = o.x;
        player.z = o.z;
        player.cz = unwarpZ(o.x, o.z);
        this.app.toggleBike();
        if (!player.riding) return;
        player.bike.object.traverse((m) => { if (m.isMesh) m.material.color?.copy(o.color || m.material.color); });
        this.stolen = o.color || true;
        this.sound.thud(0.3);
    }

    /** Puxa o ciclista do selim; a bike fica com o visitante. */
    unhorse(found) {
        const { player, life } = this;
        const yaw = Math.atan2(found.x - player.x, found.z - player.z);
        this.pulled = true;
        const a = life.take(found, 'down', { vx: Math.sin(yaw) * 2.2, vz: Math.cos(yaw) * 2.2, vy: 1.4, wait: 1.8, tx: player.x, tz: player.z, prey: player });
        const o = this.pulled;
        this.pulled = null;
        if (!a) return;
        if (a.temper === 'briguento') a.after = 'fight';
        this.speech.say(a, { calmo: 'Ei, minha bike!', medroso: 'Socorro! Ladrão!', briguento: 'Devolve isso agora!', curioso: 'Tô filmando teu rosto!' }[a.temper] || 'Ei!');
        this.police.crime('roubo', player.x, player.z);
        this.sound.thud(0.7);
        if (o?.on) this.mount(o);
    }

    /** Desceu de uma bike roubada: ela fica ali. */
    dismount() {
        const { player } = this;
        const { bike } = player;
        if (!this.stolen) return;
        this.objects.bike(player.x + Math.cos(player.yaw) * 0.6, player.z - Math.sin(player.yaw) * 0.6, player.yaw, player.vx * 0.5, player.vz * 0.5, this.stolen === true ? null : this.stolen);
        this.stolen = null;
        bike.object.traverse((m) => { if (m.isMesh) m.material.color?.set(0xffffff); });
    }

    // ---------- estrago ----------
    /** Tiro na lataria. `hit` = { car, kind } do trânsito, estacionado ou solto. */
    shootCar({ car, kind }, k) {
        const crewed = kind !== 'parked' && (car.crew || 0) > 0.1;
        const f = kind === 'free' ? car : this.traffic.detach(car, 'wreck');
        if (!f) return;
        const { v } = f;
        if (f.role === 'cop') this.police.crime('viatura', v.x, v.z);
        else if (crewed || kind === 'parked') this.police.crime('batida', v.x, v.z);
        const was = v.damage;
        v.damage = Math.min(1, v.damage + k);
        v.asleep = false;
        if (v.damage >= 1 && was < 1) this.ignite(f);
        if (crewed && f.role === 'wreck' && !this.drivers.has(f)) {
            // sob tiro ninguém para para conversar: acelera ou larga o carro
            f.temper = f.temper === 'briguento' || f.temper === 'medroso' ? 'medroso' : 'apressado';
            this.drivers.set(f, { at: this.time + 0.3, pilot: null, until: 0 });
        }
    }

    ignite(f) {
        if (this.fires.some((b) => b.f === f)) return;
        this.fires.push({ f, until: this.time + 5 });
        if (f === this.car) this.panel.help('O carro está pegando fogo. |F| para pular fora!', 4500);
    }

    burn(dt) {
        for (const b of this.fires) {
            const { v } = b.f;
            if (!b.f.on) b.until = 0;
            else if (this.time > b.until) this.explode(b.f);
            else for (let i = 0; i < 3; i++) if (Math.random() < dt * 24) {
                const nose = v.spec.L / 2 - 0.8;
                const x = v.x + Math.sin(v.yaw) * nose;
                const z = v.z + Math.cos(v.yaw) * nose;
                const y = (v.y ?? 2.6) + 0.95;
                this.effects.emit('fire', x, y, z, v.vx * 0.5, 0.8, v.vz * 0.5);
                if (Math.random() < 0.4) this.effects.emit('engine', x, y + 0.6, z, v.vx * 0.3, 1.4, v.vz * 0.3, 1);
            }
        }
        this.fires = this.fires.filter((b) => b.until > this.time);
        for (const f of this.traffic.free) if (f.on && f.burnt > this.time) {
            const y = (f.v.y ?? 2.6) + 0.8;
            if (Math.random() < dt * 9) this.effects.emit('engine', f.v.x, y + 0.5, f.v.z, 0, 1.2, 0, 1);
            if (f.burnt - this.time > 14 && Math.random() < dt * 20) this.effects.emit('fire', f.v.x + (Math.random() - 0.5) * 1.2, y - 0.1, f.v.z + (Math.random() - 0.5) * 1.6, 0, 0.7, 0, 1);
        }
    }

    explode(f) {
        const { v } = f;
        const { effects, life, player, traffic } = this;
        const y = (v.y ?? 2.6) + 0.8;
        const far = Math.hypot(v.x - player.x, v.z - player.z);
        effects.emit('blast', v.x, y + 0.5, v.z);
        for (let i = 0; i < (this.low ? 3 : 7); i++) effects.emit('blast', v.x + (Math.random() - 0.5) * 2.6, y + Math.random() * 1.6, v.z + (Math.random() - 0.5) * 2.6, (Math.random() - 0.5) * 7, 1.5 + Math.random() * 4, (Math.random() - 0.5) * 7);
        effects.burst('fire', v.x, y, v.z, 26, 9);
        effects.burst('engine', v.x, y + 0.8, v.z, 22, 5);
        effects.burst('dust', v.x, y - 0.6, v.z, 12, 9);
        effects.burst('spark', v.x, y, v.z, 40, 15);
        effects.burst('glass', v.x, y + 0.4, v.z, 30, 9);
        effects.scorch(v.x, this.app.groundAt(v.x, v.z), v.z, 3.4);
        this.objects.debris(v.x, y, v.z);
        v.dentF = v.dentR = 1;
        this.sound.boom(far);
        this.app.rig.shake = Math.max(this.app.rig.shake, 0.5 / (1 + far / 14));
        const mine = f === this.car;
        const drove = f.crew > 0.1 && !mine;
        f.burnt = this.time + 40;
        f.crew = 0;
        f.siren = false;
        f.tint.setHex(0x0c0b0a);
        f.v.off = true;
        f.input.throttle = 0;
        f.input.handbrake = true;
        if (f.role !== 'story') f.role = mine ? 'player' : 'idle';
        this.drivers.delete(f);
        if (mine) this.leave(true);
        this.police.crime(drove ? 'homicidio' : 'explosao', v.x, v.z);
        const hit = [];
        life?.everyone((p, kind, x, z) => {
            const d = Math.hypot(x - v.x, z - v.z);
            if (d < 10 && !p.minor && p.role !== 'cast') hit.push({ p, kind, x, z, d });
        });
        for (const h of hit.slice(0, 8)) {
            const k = (12 - h.d) * 0.7 / (h.d || 1);
            this.arms.strike(h, h.d < 5 ? 200 : 45, (h.x - v.x) * k, (h.z - v.z) * k, true);
        }
        life?.scare(v.x, v.z, 60);
        for (const o of traffic.free) {
            const d = Math.hypot(o.v.x - v.x, o.v.z - v.z);
            if (!o.on || o === f || d > 9) continue;
            const push = (9 - d) * 0.8;
            o.v.asleep = false;
            o.v.damage = Math.min(1, o.v.damage + (9 - d) * 0.1);
            o.v.setVelocity(o.v.vx + ((o.v.x - v.x) / d) * push, o.v.vz + ((o.v.z - v.z) / d) * push);
            if (o.v.damage >= 1) this.ignite(o);
        }
        if (far < 10 || mine) this.hurt(mine ? 100 : (10 - far) * 14);
    }

    /** Alguém da história levou um tiro ou um soco. */
    spooked(a) {
        const { missions } = this;
        if (Object.values(missions.active?.cast || {}).includes(a)) missions.fail('Você espantou quem ia te ajudar.');
        else {
            for (const [id, g] of missions.givers) if (g === a) missions.givers.delete(id);
            missions.cooldown = 20;
            a.keep = false;
            a.role = '';
        }
    }

    rob(k) {
        this.heist = { x: k.x, z: warpZ(k.x, k.z), key: k.x.toFixed(1), left: 200, beat: 0 };
        this.robbed.set(this.heist.key, this.time + 300);
        this.police.crime('assalto', this.player.x, this.player.z);
        this.life?.scare(k.x, this.heist.z, 14);
        this.speech.say({ x: k.x, z: this.heist.z, y: this.app.groundAt(k.x, this.heist.z) }, 'Calma, calma! Leva tudo, só não atira!');
    }

    /** O caixa enche a sacola enquanto se fica por perto. */
    holdUp() {
        const { heist, player } = this;
        if (!heist || this.time < heist.beat) return;
        if (Math.hypot(heist.x - player.x, heist.z - player.z) > 6.5 || heist.left <= 0 || this.fallen) {
            this.heist = null;
            this.panel.help(heist.left > 0 ? 'Você saiu antes de a sacola encher.' : 'Caixa vazio. Agora some daqui.', 3000);
            return;
        }
        heist.beat = this.time + 0.5;
        heist.left -= 25;
        this.earn(25);
    }

    /** Trombada a pé ou de bike. */
    bump() {
        const { player, life } = this;
        if (!life || this.car || player.seat || player.speed < (player.riding ? 4 : 7) || this.time < (this.bumped || 0)) return;
        const s = Math.sin(Math.atan2(player.vx, player.vz));
        const c = Math.cos(Math.atan2(player.vx, player.vz));
        let who = null;
        life.everyone((p, kind, x, z) => {
            const dx = x - player.x;
            const dz = z - player.z;
            const ahead = dx * s + dz * c;
            if (!who && !p.minor && p.role !== 'cast' && ahead > -0.1 && ahead < 1.05 && Math.abs(dx * c - dz * s) < 0.5) who = { p, kind, x, z };
        });
        if (!who) return;
        this.bumped = this.time + 0.9;
        const v = player.speed;
        const a = life.take(who, 'down', { vx: s * v * 0.6, vz: c * v * 0.6, vy: 1, wait: 1.6, tx: player.x, tz: player.z, prey: player });
        if (!a) return;
        if (a.temper === 'briguento') a.after = 'fight';
        this.sound.thud(0.8);
        this.app.rig.shake = 0.09;
        this.police.crime('batida', a.x, a.z);
        player.vx *= 0.25;
        player.vz *= 0.25;
        player.bv *= 0.25;
        if (player.riding && v > 6.5) {
            this.hurt(6);
            this.app.toggleBike();
        }
    }

    /** Tira o motorista pela porta. */
    evict(f, x, z, yaw) {
        this.police.crime('roubo', x, z);
        const temper = f.temper || 'calmo';
        const side = SPECS[f.kind].W / 2 + 0.7;
        const px = x + Math.cos(yaw) * side;
        const pz = z - Math.sin(yaw) * side;
        const a = this.life?.actors.cast({ roster: this.life.ROSTER.street, who: 3000 + Math.floor(Math.random() * 5000) }, px, pz, yaw, temper === 'medroso' ? 'flee' : 'angry', { wait: 4, tx: x, tz: z }, true);
        if (a) this.speech.driver(a, temper, true);
        if (f.role === 'cop') this.police.add(26);
    }

    leave(force = false) {
        const f = this.car;
        const { v } = f;
        if (!force && v.speed > 9) {
            this.panel.help('Devagar para descer.', 2000);
            return;
        }
        const spots = [];
        for (const side of [1, -1]) for (const along of [0.3, -1.2, 1.6]) for (const gap of [0.65, 1.2]) {
            const l = side * (v.spec.W / 2 + gap);
            spots.push([v.x + Math.cos(v.yaw) * l + Math.sin(v.yaw) * along, v.z - Math.sin(v.yaw) * l + Math.cos(v.yaw) * along]);
        }
        spots.push([v.x - Math.sin(v.yaw) * (v.spec.L / 2 + 0.8), v.z - Math.cos(v.yaw) * (v.spec.L / 2 + 0.8)]);
        const at = spots.find(([x, z]) => !footBlocked(x, z, 0.3) && !this.space.solid(x, z, 0.32)) || spots[0];
        this.player.leave(...at);
        this.drop();
        this.parked = f;
        this.busy = 0.35;
        this.recentCar = this.time + 25;
        this.sound.door();
    }

    /** O carro fica onde está, desligado. */
    drop() {
        const f = this.car;
        f.role = 'idle';
        f.v.tough = 1;
        f.crew = 0;
        f.v.off = true;
        f.input.throttle = f.input.steer = 0;
        f.input.handbrake = true;
        f.siren = false;
        this.car = null;
        document.documentElement.classList.remove('is-driving');
        this.app.syncBikeUi();
    }

    horn() {
        if (!this.car) return;
        if (this.car.skin) this.car.siren = !this.car.siren;
        this.app.audio.honk(2);
        this.life?.scare(this.car.v.x + Math.sin(this.car.v.yaw) * 7, this.car.v.z + Math.cos(this.car.v.yaw) * 7, 5);
    }

    tune() { if (this.car) this.panel.radio(this.sound.tune()); }

    crash = (a, b, v, at) => {
        const mine = a === this.car ? a : b === this.car ? b : null;
        const { player } = this;
        const [x, z] = at || [a.v.x, a.v.z];
        const d = Math.hypot(x - player.x, z - player.z);
        if (d > 160) return;
        this.sound.crash(v, mine ? 0 : d);
        const y = (a.v.y ?? 2.6) + 0.6;
        if (v > 8) this.effects.burst('glass', x, y + 0.3, z, Math.min(26, v * 1.6), Math.min(6, v * 0.4));
        if (v > 4) this.effects.burst('spark', x, y, z, Math.min(16, v * 1.2), Math.min(7, v * 0.5));
        if (v > 7) this.life?.scare(x, z, 10 + v * 0.6);
        if (mine) {
            if (v > 1.5) this.street.crash();
            this.app.rig.shake = Math.min(0.3, v * 0.022);
            if (v > 7) this.hurt((v - 7) * 1.3);
            if (v > 9 && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(Math.min(90, v * 5));
        }
        const other = mine && (mine === a ? b : a);
        if (!other) return;
        if (other.role === 'cop' && v > 4) this.police.crime('viatura', x, z);
        else if (other.role === 'wreck' && other.crew > 0.1) {
            if (v > 3) this.police.crime('batida', x, z);
            if (!this.drivers.has(other)) this.drivers.set(other, { at: this.time + 1.4, pilot: null, until: 0 });
        }
    };

    /** O que cada motorista faz depois da batida. */
    runDrivers(dt) {
        const { player, traffic } = this;
        for (const [f, d] of this.drivers) {
            const far = Math.hypot(f.v.x - player.x, f.v.z - player.z);
            if (!f.on || (f.role !== 'wreck' && f.role !== 'driver')) {
                this.drivers.delete(f);
                continue;
            }
            if (d.at > this.time) continue;
            if (!d.pilot) {
                const says = { x: f.v.x, z: f.v.z, get y() { return (f.v.y ?? 2.6) - 0.2; } };
                this.speech.driver(says, f.temper);
                if (f.v.damage >= 0.9 || f.temper === 'medroso') {
                    this.walkOff(f, f.temper === 'medroso' ? 'flee' : 'angry');
                    this.drivers.delete(f);
                    continue;
                }
                f.role = 'driver';
                f.input.handbrake = false;
                f.v.off = false;
                d.pilot = new Pilot(f, { speed: { calmo: 10, apressado: 18, briguento: 24 }[f.temper] ?? 11, polite: f.temper === 'calmo' });
                d.until = this.time + (f.temper === 'briguento' ? 18 : 60);
                if (f.temper !== 'briguento') d.pilot.to(f.v.x + (Math.sin(f.v.yaw) > 0 ? 420 : -420), f.v.z);
                if (f.temper !== 'calmo') this.app.audio.honk(far);
                d.think = 0;
            }
            if (f.temper === 'briguento' && this.time < d.until && far < 150) {
                if ((d.think -= dt) <= 0) {
                    d.think = 0.25;
                    if (far < 40) d.pilot.aim(player.x + player.vx * 0.4, player.z + player.vz * 0.4);
                    else d.pilot.to(player.x, player.z, true);
                    d.pilot.prey = this.car;
                    if (Math.random() < 0.05) this.app.audio.honk(far);
                }
                if (!player.car && far < 9) {
                    this.walkOff(f, 'angry');
                    this.drivers.delete(f);
                    continue;
                }
            } else if (f.temper === 'briguento' && !d.gone) {
                d.gone = true;
                d.pilot.speed = 13;
                d.pilot.to(f.v.x + (Math.sin(f.v.yaw) > 0 ? 420 : -420), f.v.z);
            }
            d.pilot.update(dt, traffic);
            if (d.pilot.done || far > 190) {
                traffic.release(f);
                this.drivers.delete(f);
            }
        }
    }

    walkOff(f, state) {
        const { v } = f;
        const side = v.spec.W / 2 + 0.7;
        const a = this.life?.actors.cast({ roster: this.life.ROSTER.street, who: 3000 + Math.floor(Math.random() * 5000) }, v.x + Math.cos(v.yaw) * side, v.z - Math.sin(v.yaw) * side, v.yaw, state, { wait: 6, tx: this.player.x, tz: this.player.z }, true);
        f.role = 'wreck';
        f.crew = 0;
        f.input.throttle = 0;
        f.input.handbrake = true;
        if (a) this.speech.driver(a, f.temper);
    }

    /** Pancada num objeto; `o.broke` quando ele se partiu. */
    knocked = (o, v) => {
        const d = Math.hypot(o.x - this.player.x, o.z - this.player.z);
        if (o.broke === undefined) {
            if (v > 1.2) this.sound.thud(Math.min(1, v / 10) / (1 + d / 12));
            return;
        }
        if (o.broke) this.sound.snap(o.T.dust === 'glass', v, d);
        else this.sound.crash(Math.min(12, v * Math.min(1, o.T.mass / 60)), d);
        if (o.type === 'luminaria') this.app.world.pool?.douse(o.x, o.z, 1.6);
        if (o.T.dust) this.effects.burst(o.T.dust, o.x, o.y, o.z, o.T.dust === 'glass' ? 22 : 9, Math.min(5, v * 0.35));
        if (d < 4 && this.car) this.app.rig.shake = Math.max(this.app.rig.shake, Math.min(0.2, v * o.T.mass * 0.00009));
        if (o.T.mass < 40 || !this.life) return;
        this.life.scare(o.x, o.z, 14);
        // quem estava sentado ali cai junto
        const near = [];
        this.life.everyone((p, kind, x, z) => { if (kind === 'spot' && Math.hypot(x - o.x, z - o.z) < o.T.near + 0.5) near.push({ p, kind, x, z }); });
        for (const who of near) {
            const s = Math.hypot(who.x - this.player.x, who.z - this.player.z) || 1;
            const [dx, dz] = [(who.x - this.player.x) / s, (who.z - this.player.z) / s];
            if (who.p.minor) this.life.take(who, 'dodge', { vx: dx * 4.6, vz: dz * 4.6, tx: this.player.x, tz: this.player.z });
            else this.arms.strike(who, v * 4, dx * v * 0.5, dz * v * 0.5);
        }
    };

    struck(a) {
        const { car } = this;
        if (this.arms.hitting || !car || Math.hypot(a.x - car.v.x, a.z - car.v.z) > 5) return;
        this.sound.thud(0.9);
        this.app.rig.shake = 0.08;
        car.v.u *= 0.93;
        const cop = a.role === 'cop';
        this.police.crime(cop ? 'guarda' : a.dead ? 'homicidio' : 'atropelo', a.x, a.z);
        if (!a.dead) return;
        a.keep = false;
        this.arms.leave(cop ? 'municao' : 'grana', a.x + 0.6, a.z, cop ? 12 : 6 + Math.floor(Math.random() * 60));
    }

    // ---------- vida ----------
    hurt(n) {
        if (this.fallen) return;
        this.health = Math.max(0, this.health - n);
        this.hurtAt = this.time;
        this.panel.health(this.health);
        this.panel.el.gameHud.classList.remove('is-hurt');
        void this.panel.el.gameHud.offsetWidth;
        this.panel.el.gameHud.classList.add('is-hurt');
        if (!this.health) this.knockout();
    }

    /** Tela escura, troca de lugar e volta. */
    blackout(title, note, act) {
        if (this.fallen) return;
        this.fallen = this.player.fallen = true;
        this.arms.aiming = this.arms.trigger = false;
        this.heist = null;
        const failed = this.missions.active;
        this.panel.splash(title, note, 'lost', 3400);
        this.panel.el.fade.classList.add('is-on');
        this.app.input.clear();
        setTimeout(() => {
            if (this.car) this.leave(true);
            this.police.clear(true);
            act();
            this.health = 100;
            this.panel.health(100);
            this.panel.el.fade.classList.remove('is-on');
            this.fallen = this.player.fallen = false;
            if (failed && this.missions.active === failed) this.missions.fail(note);
        }, 2300);
    }

    knockout() {
        this.blackout('Você apagou', 'Um guarda-vidas cuidou de você.', () => {
            this.earn(-Math.min(80, this.money));
            this.place(kerb(this.player.x));
        });
    }

    busted() {
        const fine = this.police.level * 60;
        this.blackout('Detido', `Multa de R$ ${fine}. Carro no pátio, armas na delegacia.`, () => {
            const f = this.car;
            this.arms.seize();
            this.earn(-Math.min(fine, this.money));
            if (f) this.traffic.release(f);
            this.parked = null;
            this.place(kerb(this.player.x + (this.player.x > 0 ? -160 : 160)));
        });
    }

    place({ x, z }) {
        const zc = ZONES.promenade[0] + 1.6;
        this.player.reset(x, warpZ(x, zc), Math.PI / 2);
        this.app.world.arrive(x, z);
        this.app.rig.snap(this.player);
    }

    /** Volta ao ponto de partida do estágio da missão. */
    restore({ x, z, look, car }) {
        const { player, traffic } = this;
        if (this.car) this.leave(true);
        this.police.clear(true);
        this.app.world.arrive(x, z);
        player.reset(x, z, look);
        if (car) {
            const f = traffic.spawn(car.kind, x, z, car.yaw, { role: 'idle', tint: car.tint, must: true });
            if (f) this.enter({ car: f, type: 'free' });
        }
        this.app.rig.snap(player);
    }

    /** Refaz um capítulo já concluído, do lugar onde ele começa. */
    replay(id) {
        const m = STORY.find((s) => s.id === id);
        if (!m || !this.active) return;
        this.missions.quit();
        const { giver } = m;
        this.app.cut(() => {
            this.restore({ x: giver.x + 1.6, z: giver.z + 1.2, look: Math.PI, car: null });
            this.missions.start(m);
        });
    }

    onWanted(level, was) {
        if (!level) {
            this.panel.help('Perderam você de vista.', 3000);
            return;
        }
        if (!was) this.panel.help('A Guarda está atrás de você. Saia da vista deles ou se entregue.', 6000);
    }

    setNight() { if (this.app.world.dayIndex !== 3) this.app.setHour(3); }

    // ---------- conversa ----------
    /** Câmera ao lado dos dois, do lado que estiver livre. */
    frameTwo(a) {
        const { player, space } = this;
        const dx = a.x - player.x;
        const dz = a.z - player.z;
        const d = Math.hypot(dx, dz) || 1;
        player.look = player.yaw = Math.atan2(dx, dz);
        const mx = player.x + dx * 0.62;
        const mz = player.z + dz * 0.62;
        let best = null;
        for (const side of [1, -1]) for (const back of [-1.5, -0.6]) {
            const x = mx + (dz / d) * side * 2.5 + (dx / d) * back;
            const z = mz - (dx / d) * side * 2.5 + (dz / d) * back;
            if (!space.solid(x, z, 0.35) && !footBlocked(x, z, 0.3)) best ||= [x, z];
        }
        best ||= [player.x - (dx / d) * 1.6 + (dz / d) * 0.7, player.z - (dz / d) * 1.6 - (dx / d) * 0.7];
        this.scene = { eye: new THREE.Vector3(best[0], Math.max(a.y, player.y) + 1.55, best[1]), at: new THREE.Vector3(mx, Math.max(a.y, player.y) + 1.28, mz), fov: 42 };
        this.app.input.clear();
    }

    // ---------- comandos ----------
    /** Tecla do jogo; devolve se foi usada. */
    press(code) {
        const { panel } = this;
        if (panel.choosing) {
            const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'].indexOf(code.replace('Numpad', 'Digit'));
            if (n >= 0) panel.pick(n);
            return n >= 0 || code === 'KeyE' || code === 'KeyF';
        }
        if (code === 'KeyM') this.map.show();
        else if (!this.active) return false;
        else if (code === 'KeyF') this.enterOrLeave();
        else if (code === 'KeyX') {
            if (this.held || this.app.paused) return true;
            this.arms.attack();
            this.arms.trigger = !!this.arms.weapon.auto;
        } else if (code === 'KeyR') this.arms.reload();
        else if (/^Digit[1-4]$/.test(code)) this.arms.pick(Number(code[5]) - 1);
        else if (code === 'KeyQ' && this.car) this.tune();
        else if (code === 'KeyH' && this.car) this.horn();
        else if ((code === 'KeyE' || code === 'Enter' || code === 'Space') && this.scene) panel.skip();
        else if (code === 'KeyB' && this.car) return true;
        else return false;
        return true;
    }

    button(action, on) {
        if (!on || this.app.state !== 'playing') return;
        const { app } = this;
        if (this.map.open) {
            if (action === 'map' || action === 'enter') this.map.close();
            return;
        }
        if (action === 'view' && !this.held) app.setPaused(!app.paused);
        if (app.paused) return;
        if (action === 'enter') this.enterOrLeave();
        else if (action === 'act') this.scene ? this.panel.skip() : app.act();
        else if (action === 'horn') this.car ? this.horn() : app.toggleBike();
        else if (action === 'radio') this.car ? this.tune() : this.arms.cycle(-1);
        else if (action === 'gun') this.arms.cycle();
        else if (action === 'reload') this.arms.reload();
        else if (action === 'map') this.map.show();
        else if (action === 'hop' && this.panel.choosing) document.activeElement?.click?.();
    }

    pollPad(dt) {
        const pad = this.pad.poll();
        const { input, player, rig } = this.app;
        if (!pad) {
            input.pad = null;
            return;
        }
        const dead = (v) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
        const p = pad.buttons;
        const [lx, ly, rx, ry] = pad.axes.map(dead);
        input.pad = {
            x: lx, y: ly, gas: p[7].value, brake: p[6].value, hand: p[0].pressed, back: p[11]?.pressed, jump: p[0].pressed && !this.panel.choosing, run: p[1].pressed || p[10]?.pressed
        };
        const { arms } = this;
        const fire = this.car ? p[4].pressed : p[7].value > 0.4;
        if (fire && !this.firing && !this.held) arms.attack();
        if (fire !== !!this.firing) arms.trigger = fire && !!arms.weapon.auto;
        this.firing = fire;
        if (!this.car && p[6].value > 0.3) arms.aiming = this.padAim = true;
        else if (this.padAim) arms.aiming = this.padAim = false;
        if (rx || ry) {
            player.turnLook(-rx * Math.abs(rx) * 2.9 * dt);
            rig.tilt(ry * 1.4 * dt);
            if (Math.abs(rx) > 0.05) rig.idle = 0;
        }
    }

    /** Ação de E com o jogo ligado: { label, act } ou null. */
    action() {
        const { player, missions, app } = this;
        if (this.prompt) return this.prompt;
        if (this.held || this.car) return null;
        if (missions.offer && !missions.active) return { label: missions.offer.chapter || missions.offer.line ? `Falar com ${missions.offer.giver.name}` : `${missions.offer.title}: aceitar`, act: () => missions.start(missions.offer) };
        if (player.seat || player.riding || onIsland(player.z)) return null;
        const ball = this.objects.nearest(player.x, player.z, 1.3);
        if (ball) return { label: ball.type === 'bola' ? 'Chutar a bola' : 'Chutar', act: () => this.kick(ball) };
        for (const { props } of app.world.sectors.around(player.x, 1)) {
            for (const k of props.kiosks || []) if (Math.hypot(k.x - player.x, warpZ(k.x, k.z) - player.z) < 5.2) {
                if (this.heist) return null;
                if (this.arms.armed) {
                    if ((this.robbed.get(k.x.toFixed(1)) || 0) > this.time) return null;
                    return { label: 'Assaltar o quiosque', act: () => this.rob(k) };
                }
                return { label: this.health < 60 ? 'Comer um pastel · R$ 12' : 'Água de coco · R$ 8', act: () => this.buy() };
            }
            for (const b of props.stops || []) if (Math.hypot(b.x - player.x, warpZ(b.x, b.z) - player.z) < 3) return { label: 'Pegar o ônibus · R$ 5', act: () => this.ride() };
        }
        const deal = this.turf.action();
        if (deal) return deal;
        const find = this.lore.near();
        if (find) return { label: `Descobrir: ${find.name}`, act: () => this.lore.reveal(find) };
        const who = this.life?.nearest(player.x, player.z, this.arms.armed ? 2.6 : 2);
        if (who && this.arms.armed) {
            if (who.p.minor || who.p.role || who.p.state === 'rob' || who.p.state === 'flee') return null;
            return { label: 'Assaltar', act: () => this.arms.menace(who) };
        }
        if (who) return { label: 'Puxar conversa', act: () => {
            const a = this.life.engage(who, 7);
            if (a) this.speech.talk(a);
        } };
        return null;
    }

    kick(o) {
        const { player } = this;
        const k = o.type === 'bola' ? 9.5 : 4.5;
        this.objects.push(o, Math.sin(player.look) * k + player.vx * 0.5, o.type === 'bola' ? 3.6 : 2, Math.cos(player.look) * k + player.vz * 0.5);
        this.sound.thud(0.5);
    }

    buy() {
        const meal = this.health < 60;
        const price = meal ? 12 : 8;
        if (this.money < price) return this.panel.help('Falta dinheiro. Os bicos no mapa pagam bem.', 4000);
        this.earn(-price);
        this.health = Math.min(100, this.health + (meal ? 100 : 25));
        this.panel.health(this.health);
        this.panel.help(meal ? 'Pastel de feira na praia. Novo em folha.' : 'Coco gelado. +25 de vida.', 2600);
    }

    ride() {
        if (this.missions.active) return this.panel.help('Agora não: termine a missão primeiro.', 3000);
        if (this.money < 5) return this.panel.help('Falta dinheiro para a passagem.', 3000);
        const here = beachAt(this.player.x, BEACHES);
        const to = BEACHES.filter((b) => b !== here);
        this.panel.choose('Para onde?', [...to.map((b) => b.name), 'Ficar aqui'], (i) => {
            const b = to[i];
            if (!b) return;
            this.earn(-5);
            this.app.cut(() => this.app.goTo((b.x0 + b.x1) / 2, warpZ((b.x0 + b.x1) / 2, ZONES.promenade[0] + 1.6), Math.PI / 2));
        });
    }

    // ---------- quadro ----------
    /** Antes do visitante andar: física dos carros, polícia e missão. */
    step(dt) {
        const { player, traffic, life, app } = this;
        this.time += dt;
        this.busy = this.busy > dt ? this.busy - dt : 0;
        // teleporte e contra-relógio tiram o visitante do volante sem passar pela porta
        if (this.car && player.car !== this.car) this.drop();
        if (this.recentCar && this.time > this.recentCar) this.recentCar = 0;
        if (!this.active) {
            if (this.car && app.mode !== 'tourist') {
                this.car.input.throttle = 0;
                this.car.input.handbrake = true;
            }
            traffic.simulate(dt, this.space);
            return;
        }
        this.pollPad(dt);
        if (this.car) {
            const cmd = app.input.drive();
            const { input, v } = this.car;
            const stop = this.held || this.fallen || this.busy;
            input.throttle = stop ? (v.speed > 0.5 ? -1 : 0) : cmd.throttle;
            input.steer = stop ? 0 : cmd.steer;
            input.handbrake = stop || cmd.handbrake;
            app.rig.back = cmd.back;
        } else app.rig.back = false;
        this.police.update(dt);
        this.missions.update(dt);
        this.runDrivers(dt);
        this.objects.smash(traffic.free, app.world.sectors, dt);
        traffic.simulate(dt, this.space);
        if (life) {
            life.cars.length = 0;
            for (const f of traffic.free) if (f.on && f.v.speed > 2.4) life.cars.push({ x: f.v.x, z: f.v.z, vx: f.v.vx, vz: f.v.vz, yaw: f.v.yaw, hl: f.v.spec.L / 2, hw: f.v.spec.W / 2 });
        }
        if (!this.car) this.runOver();
        this.bump();
        this.burn(dt);
        this.holdUp();
        this.lore.update(dt);
        app.saves.update(dt);
        this.street.update(dt);
        this.turf.update(dt);
        if (this.stolen && !player.riding) this.dismount();
        this.arms.update(dt, !this.held && !this.busy);
        if (this.car && this.car.v.surface === 'water' && this.car.v.speed < 1 && !this.wet) {
            this.wet = true;
            this.panel.help('Atolou na beira. Ré, ou desça.', 3500);
        } else if (this.car?.v.surface !== 'water') this.wet = false;
        for (const a of this.alarms) if (this.time > a.beat) {
            a.beat = this.time + 0.55;
            app.audio.honk(Math.hypot(a.f.v.x - player.x, a.f.v.z - player.z) + 6);
        }
        this.alarms = this.alarms.filter((a) => a.until > this.time && a.f.on);
        if (this.health < 50 && this.health > 0 && this.time - this.hurtAt > 8) {
            this.health = Math.min(50, this.health + 5 * dt);
            this.panel.health(this.health);
        }
        if (this.car?.v.damage >= 1 && !this.told) {
            this.told = true;
            this.panel.help('O motor morreu. |F| para descer.', 4000);
        } else if (!(this.car?.v.damage >= 1)) this.told = false;
    }

    /** Carro solto pegando o visitante a pé. */
    runOver() {
        const { player } = this;
        if (this.time - this.hurtAt < 0.8 || player.riding) return;
        for (const f of this.traffic.free) {
            if (!f.on || f.v.speed < 3.5) continue;
            const b = f.rect.box;
            const dx = player.x - b.x;
            const dz = player.z - b.z;
            if (Math.abs(dx * b.s + dz * b.c) > b.hl + 0.35 || Math.abs(dx * b.c - dz * b.s) > b.hw + 0.35) continue;
            const v = f.v.speed;
            player.vx += f.v.vx * 0.8;
            player.vz += f.v.vz * 0.8;
            this.app.rig.shake = 0.2;
            this.sound.thud(1);
            this.hurt(v * 3);
            return;
        }
    }

    /** Depois da câmera: cena, efeitos, som, radar e painel. */
    after(dt, on) {
        const { app, player, traffic, camera } = this;
        const { panel } = this;
        const playing = on && this.active;
        if (this.shown !== playing) {
            this.shown = playing;
            panel.el.gameHud.hidden = !playing;
            if (!playing) for (const b of this.speech.pool) b.el.hidden = true;
        }
        this.sceneK += ((this.scene ? 1 : 0) - this.sceneK) * (1 - Math.exp(-(app.rig.reducedMotion ? 60 : 7) * dt));
        if (this.sceneK > 0.004 && playing) {
            if (this.scene) this.shot = this.scene;
            const { eye, at, fov } = this.shot;
            const k = this.sceneK;
            _m.lookAt(eye, at, _up);
            _q.setFromRotationMatrix(_m);
            camera.position.lerp(eye, k);
            camera.quaternion.slerp(_q, k);
            camera.fov += (fov - camera.fov) * k;
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
        }
        const ctx = { focus: app.rig.focus, player: playing ? player : null, camera, world: app.world };
        this.objects.update(this.time, dt, ctx);
        for (const f of traffic.free) if (f.on && Math.hypot(f.v.x - camera.position.x, f.v.z - camera.position.z) < 130) this.effects.wheels(traffic.free.indexOf(f), f.v, this.time, dt);
        this.arms.flush();
        this.effects.update(this.time, app.renderer, camera, app.world.sky.night);
        this.sound.update(this.car, this.sirenAt());
        this.drawMark(playing);
        if (!playing) return;

        panel.update(dt);
        panel.wanted(this.police.level, this.police.hidden > 0.6);
        panel.dash(this.car);
        this.speech.update();
        this.radar.update(dt);
        if (this.waypoint && Math.hypot(this.waypoint.x - player.x, this.waypoint.z - player.z) < 12) {
            this.waypoint = null;
            this.sound.cash();
        }
        this.look = (this.look || 0) - dt;
        if (this.look > 0) return;
        this.look = 0.16;
        this.near = !this.car && !player.seat && !this.held && !player.riding ? this.ridable() : null;
        const enter = document.getElementById('enterCar');
        enter.hidden = !this.near;
        const ride = document.getElementById('bikeTouchButton');
        ride.hidden = !player.riding && !(Math.abs(player.cz - 5) < 3.4 && !this.near);
        if (this.near) setIcon(enter, this.near.type === 'bike' || this.near.type === 'rider' ? 'bike' : 'car');
        if (this.near) enter.setAttribute('aria-label', { bike: 'Pegar a bike', rider: 'Tomar a bike' }[this.near.type] || 'Entrar no carro');
        if (this.near) enter.lastElementChild.textContent = { bike: 'Pegar a bike', rider: 'Tomar a bike', rail: 'Tomar o carro' }[this.near.type] || (this.near.car?.crew > 0.1 ? 'Tomar o carro' : 'Entrar');
        this.nameZone();
    }

    /** O que F faz aqui: bike no chão, ciclista ou carro. */
    ridable() {
        const { player } = this;
        const o = this.objects.nearestBike(player.x, player.z, 1.8);
        if (o) return { type: 'bike', o };
        const car = this.traffic.nearest(player.x, player.z, 2.3);
        const rider = this.life?.rider(player.x, player.z, 2.5);
        if (rider && !rider.p.minor && (!car || rider.d < car.d)) return { type: 'rider', rider };
        return car;
    }

    sirenAt() {
        let best = null;
        for (const f of this.traffic.free) {
            if (!f.on || !f.siren) continue;
            const dx = f.v.x - this.camera.position.x;
            const dz = f.v.z - this.camera.position.z;
            const d = Math.hypot(dx, dz);
            if (best && d >= best.d) continue;
            const { look } = this.player;
            best = { d, pan: -(dx * Math.cos(look) - dz * Math.sin(look)) / (d || 1) };
        }
        return best;
    }

    drawMark(playing) {
        const { ring, missions } = this;
        let mark = null;
        if (playing) {
            const m = missions.active?.step?.mark;
            if (m && !m.r && !m.moving) mark = { x: m.x, z: m.z, r: m.near ?? m.ring ?? 3 };
            else if (!missions.active) {
                const near = missions.open().map((o) => o.giver).sort((a, b) => Math.hypot(a.x - this.player.x, a.z - this.player.z) - Math.hypot(b.x - this.player.x, b.z - this.player.z))[0];
                if (near && Math.hypot(near.x - this.player.x, near.z - this.player.z) < 120) mark = { x: near.x, z: near.z, r: 1.1 };
            }
        }
        ring.visible = !!mark && !this.scene;
        if (!ring.visible) return;
        const y = this.app.groundAt(mark.x, mark.z);
        ring.position.set(mark.x, y + 0.03, mark.z);
        ring.scale.set(mark.r, mark.r > 2 ? 2.4 : 1.5, mark.r);
        ring.material.uniforms.uTime.value = this.time;
    }

    nameZone() {
        const { player } = this;
        const canal = CANALS.find((c) => Math.abs(c.x - player.x) < 26);
        const beach = beachAt(player.x, BEACHES);
        const inland = unwarpZ(player.x, player.z) < ZONES.buildFront && streetGap(player.x, player.z) < 3;
        const name = onIsland(player.z) ? 'Guarujá' : canal ? canal.name : beach.name;
        if (name === this.zoneNow) return;
        this.zoneNow = name;
        this.panel.zone(name, onIsland(player.z) ? 'Ilha das Palmas' : canal ? canal.avenue : inland ? 'Ruas do bairro' : beach.vibe);
    }
}
