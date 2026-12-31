/**
 * Soco e tiro do visitante, dos guardas, e o que fica caído no chão (dinheiro, munição, armas).
 *
 * Armas (WEAPONS): dano por projétil, intervalo entre tiros, pente, abertura do cone (rad) e alcance.
 *   Pessoa tem 100 de vida; tiro acima de 1,45 m do pé (cabeça) vale 3×. Carro perde dano/420 de lataria
 *   por tiro; zerou à bala, pega fogo e explode em 5 s.
 * Mira: botão direito do mouse ou LT. A reta sai da câmera pelo centro da tela, e o tiro vai da mão até
 *   onde ela bate. Sem mirar (X, RT no volante, botão do toque), trava em quem estiver mais perto do
 *   centro, a até ±35° (±80° no carro) e com visada; sem alvo, sai reto.
 * Toque ou clique numa pessoa ou num carro trava a mira nele (a até 60 m) até cair, sumir da vista por 1,5 s ou
 *   um toque no vazio. Travado, o corpo encara o alvo e o losango vai do verde ao vermelho com a vida.
 * Soco: alcance 1,5 m, ±60°, 24 de dano. A pessoa cambaleia e responde pelo temperamento.
 * Criança nunca é alvo, e quem é da história não se fere: a missão falha e a pessoa vai embora.
 * Sem sangue. Quem cai some quando sai da vista.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { driveY, inlandBlocked, offLimits } from './malha.js';
import { warpZ } from './config.js';

export const WEAPONS = [
    { id: 'punho', name: 'Punhos', damage: 24, gap: 0.46 },
    { id: 'pistola', name: 'Pistola', damage: 34, gap: 0.24, clip: 12, cone: 0.012, range: 90, reload: 1.3, kick: 0.012, box: 24 },
    { id: 'metralha', name: 'Submetralhadora', damage: 18, gap: 0.085, clip: 30, cone: 0.034, range: 70, reload: 1.9, kick: 0.007, auto: true, box: 60 },
    { id: 'espingarda', name: 'Espingarda', damage: 16, gap: 0.85, clip: 6, cone: 0.055, range: 32, reload: 2.4, kick: 0.035, pellets: 8, box: 12 }
];
/** Onde há arma escondida: [x, z canônico, índice em WEAPONS]. Volta depois de 120 s. */
const CACHES = [[-2720, 30, 2], [-1010, 34, 3], [215, 32, 2], [1330, 34, 3], [2388, 26, 2], [-2070, 32, 1], [760, 30, 1]];
const COPS = { damage: 9, gap: 0.95, range: 34 };

export const paint = (g, hex) => {
    const out = g.index ? g.toNonIndexed() : g;
    out.deleteAttribute('uv');
    const c = new THREE.Color(hex);
    const a = new Float32Array(out.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    out.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return out;
};
export const box = (w, h, d, x, y, z, hex) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const tube = (r, l, y, z, hex) => paint(new THREE.CylinderGeometry(r, r, l, 10).translate(0, y, z), hex);
const STEEL = 0x2c3036;
const WOOD = 0x4a2d1a;
/** Na mão: o cano aponta para −y (eixo do braço) e o topo da arma para +z. */
const SHAPES = {
    pistola: () => mergeGeometries([box(0.028, 0.2, 0.036, 0, -0.17, 0.055, STEEL), box(0.024, 0.17, 0.02, 0, -0.16, 0.03, 0x2b2e33), box(0.026, 0.045, 0.12, 0, -0.085, -0.01, 0x15171a), tube(0.007, 0.03, -0.28, 0.058, 0x0a0b0c)]),
    metralha: () => mergeGeometries([box(0.04, 0.3, 0.07, 0, -0.17, 0.05, STEEL), box(0.03, 0.05, 0.13, 0, -0.08, -0.02, 0x15171a), box(0.024, 0.04, 0.2, 0, -0.2, -0.07, 0x26292d), tube(0.011, 0.13, -0.38, 0.055, 0x0a0b0c), box(0.02, 0.2, 0.03, 0, 0.07, 0.05, 0x26292d)]),
    espingarda: () => mergeGeometries([tube(0.013, 0.62, -0.42, 0.06, STEEL), tube(0.012, 0.5, -0.36, 0.032, 0x2b2e33), box(0.045, 0.17, 0.045, 0, -0.33, 0.028, WOOD), box(0.04, 0.2, 0.06, 0, -0.07, 0.045, STEEL), box(0.038, 0.28, 0.075, 0, 0.13, 0.015, WOOD)])
};
const DROPS = {
    grana: () => mergeGeometries([box(0.2, 0.05, 0.1, 0, 0, 0, 0x3f8f52), box(0.045, 0.054, 0.104, 0, 0, 0, 0xe9e2c4)]),
    municao: () => mergeGeometries([box(0.24, 0.15, 0.15, 0, 0, 0, 0x4b5a32), box(0.245, 0.03, 0.155, 0, 0.05, 0, 0xd8b23c)]),
    pistola: () => SHAPES.pistola().rotateX(Math.PI / 2).scale(1.7, 1.7, 1.7),
    metralha: () => SHAPES.metralha().rotateX(Math.PI / 2).scale(1.4, 1.4, 1.4),
    espingarda: () => SHAPES.espingarda().rotateX(Math.PI / 2).scale(1.2, 1.2, 1.2)
};

export class Arms {
    constructor(game, saved = {}) {
        this.game = game;
        this.at = 0;
        /** Por arma: { has, clip, spare }. */
        this.stock = WEAPONS.map((w, i) => ({ has: i < 2, clip: w.clip || 0, spare: i === 1 ? 36 : 0, ...saved[i] }));
        this.aiming = false;
        this.trigger = false;
        this.cool = 0;
        this.reloading = 0;
        this.swing = 0;       // s que faltam do soco
        this.raise = 0;       // braço erguido 0 … 1
        this.hot = 0;         // s com o braço erguido depois do último tiro
        this.kick = 0;
        this.lock = null;
        this.root = new THREE.Group();
        this.root.name = 'armas';
        this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 });
        this.held = {};
        for (const id in SHAPES) {
            const m = this.held[id] = new THREE.Mesh(SHAPES[id](), this.mat);
            m.castShadow = true;
            m.visible = false;
        }
        this.guns = new THREE.InstancedMesh(SHAPES.pistola(), this.mat, 16);
        this.guns.frustumCulled = this.guns.visible = false;
        this.guns.count = 0;
        this.root.add(this.guns);
        this.drops = [];
        for (const [x, zc, i] of CACHES) this.drops.push({ kind: WEAPONS[i].id, x, z: warpZ(x, zc), n: 0, back: 0, fixed: true });
        this.glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1, 0.35), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
        this.pads = new THREE.InstancedMesh(new THREE.CircleGeometry(0.55, 24).rotateX(-Math.PI / 2), this.glow, 40);
        this.pads.frustumCulled = false;
        this.root.add(this.pads);
        this.piles = {};
        for (const id in DROPS) {
            const m = this.piles[id] = new THREE.InstancedMesh(DROPS[id](), this.mat, 24);
            m.frustumCulled = false;
            m.castShadow = true;
            this.root.add(m);
        }
    }

    get weapon() { return WEAPONS[this.at]; }
    get ammo() { return this.stock[this.at]; }
    get armed() { return this.at > 0; }

    pick(i) {
        if (i === this.at || !this.stock[i]?.has) return;
        this.at = i;
        this.reloading = 0;
        this.cool = 0.25;
        this.hot = 0;
        this.game.sound.click();
        this.show();
    }

    cycle(d = 1) {
        for (let k = 1; k <= WEAPONS.length; k++) {
            const i = (this.at + d * k + WEAPONS.length * 2) % WEAPONS.length;
            if (this.stock[i].has) return this.pick(i);
        }
    }

    show() { this.game.panel.weapon(this.weapon, this.ammo); }

    /** Detido: ficam os punhos e a pistola quase vazia. */
    /** Arsenal de quem está começando. */
    renew() {
        this.seize();
        this.ammo.spare = 0;
        this.stock[1].spare = 36;
    }

    seize() {
        this.stock.forEach((s, i) => Object.assign(s, { has: i < 2, clip: i === 1 ? 12 : WEAPONS[i].clip || 0, spare: 0 }));
        this.at = 0;
        this.show();
    }

    /** Arma apontada de perto: mãos ao alto, e a carteira cai. O briguento encara. */
    menace(near = null) {
        const { game } = this;
        const d = game.camera.getWorldDirection(new THREE.Vector3());
        const from = game.camera.position.clone();
        from.addScaledVector(d, Math.max(0, (game.player.x - from.x) * d.x + (game.player.z - from.z) * d.z));
        const hit = near || this.cast(from, d, 9);
        if ((!near && hit.type !== 'pessoa') || hit.p.role === 'crew' || hit.p.role === 'cop' || hit.p.role === 'cast' || (hit.kind === 'actor' && hit.p.state !== 'leave' && hit.p.state !== 'angry')) return;
        if (hit.p.shaken) return;
        const bold = hit.kind === 'actor' && hit.p.temper === 'briguento';
        const a = game.life.take(hit, bold ? 'fight' : 'rob', { tx: game.player.x, tz: game.player.z, prey: game.player });
        if (!a) return;
        if (!bold && a.temper === 'briguento') game.life.actors.set(a, 'fight');
        else this.leave('grana', a.x + d.x * 0.7, a.z + d.z * 0.7, 10 + Math.floor(Math.random() * 60));
        game.speech.react(a, a.state);
        game.police.crime('ameaca', a.x, a.z);
    }

    reload() {
        const { weapon, ammo } = this;
        if (!weapon.clip || this.reloading || ammo.clip === weapon.clip || !ammo.spare) return;
        this.reloading = weapon.reload;
        this.game.sound.reload(weapon.reload);
    }

    // ---------- geometria do tiro ----------
    /** Primeiro obstáculo na reta: { t, type: 'pessoa' | 'carro' | 'parede' | 'chao' | null, … }. `me` não conta. */
    cast(o, d, max, { people = true, hero = false } = {}) {
        const { game } = this;
        let best = { t: max, type: null };
        for (let t = 0.6; t < max; t += 0.6) {
            const x = o.x + d.x * t;
            const y = o.y + d.y * t;
            const z = o.z + d.z * t;
            if (y < driveY(x, z)) {
                best = { t, type: 'chao' };
                break;
            }
            const h = y - driveY(x, z);
            if ((h < 14 && inlandBlocked(x, z, -1.6, true)) || (h < 1.7 && game.space.solid(x, z, 0.05))) {
                best = { t, type: 'parede' };
                break;
            }
        }
        const car = game.traffic.ray(o, d, best.t);
        if (car) best = { ...car, type: 'carro', kind: car.type };
        const flat = d.x * d.x + d.z * d.z || 1e-6;
        const test = (x, z, h, r, hit) => {
            const t = ((x - o.x) * d.x + (z - o.z) * d.z) / flat;
            if (t < 0.2 || t > best.t) return;
            if ((o.x + d.x * t - x) ** 2 + (o.z + d.z * t - z) ** 2 > r * r) return;
            const y = o.y + d.y * t - driveY(x, z);
            if (y < 0.05 || y > h + 0.08) return;
            best = { t, type: 'pessoa', y, h, ...hit };
        };
        if (people) game.life?.everyone((p, kind, x, z, h) => { if (!p.minor && !(p.uniform && !p.on)) test(x, z, h, 0.3, { p, kind, x, z }); });
        if (hero && !game.player.car) test(game.player.x, game.player.z, 1.8, 0.32, { hero: true });
        return best;
    }

    /** Trava em quem estiver sob (px, py) na tela; devolve se pegou ou soltou alguém. */
    tap(px, py) {
        const { game } = this;
        if (!game.active || game.held || !this.armed) return false;
        let best = null;
        let near = 1;
        const offer = (x, z, h, hit) => {
            const y = driveY(x, z);
            const a = game.project(x, y + h, z);
            if (!a || a.d > 60) return;
            const b = game.project(x, y, z) || { x: a.x, y: a.y + 40 };
            const reach = Math.max(26, (b.y - a.y) * 0.45);
            const k = Math.hypot(px - (a.x + b.x) / 2, Math.max(0, Math.abs(py - (a.y + b.y) / 2) - (b.y - a.y) / 2)) / reach;
            if (k < near) {
                near = k;
                best = hit;
            }
        };
        game.life?.everyone((p, kind, x, z, h) => { if (!p.minor && p.role !== 'cast') offer(x, z, h, { p, kind }); });
        for (const f of game.traffic.free) if (f.on && f !== game.car) offer(f.v.x, f.v.z, 1.4, { car: f });
        const had = !!this.target;
        this.target = best && { ...best, lost: 0 };
        if (best) game.sound.click();
        return !!best || had;
    }

    /** Onde está o alvo travado agora, ou null se já não vale. */
    track(dt = 0) {
        const { target: t, game } = this;
        if (!t) return null;
        if (t.car) {
            if (!t.car.on || t.car === game.car || t.car.burnt) return (this.target = null);
            Object.assign(t, { x: t.car.v.x, z: t.car.v.z, h: 1.2, hp: 1 - t.car.v.damage });
        } else {
            let found = null;
            game.life.everyone((p, kind, x, z, h) => { if (p === t.p || (kind === 'actor' && t.who && p.who === t.who)) found = { p, kind, x, z, h, hp: kind === 'actor' ? Math.max(0, p.hp / (p.full || 100)) : 1 }; });
            if (!found) {
                t.lost += dt;
                return t.lost > 0.4 ? (this.target = null) : null;
            }
            Object.assign(t, found, { who: found.p.who });
        }
        if (Math.hypot(t.x - game.player.x, t.z - game.player.z) > 64) return (this.target = null);
        t.lost = game.police.sees(game.player.x, game.player.z, t.x, t.z, 64) ? 0 : t.lost + dt;
        return t.lost > 1.5 ? (this.target = null) : t;
    }

    /** Alvo da trava: quem está mais perto do centro da vista, com visada. */
    seek(half, range) {
        const { game } = this;
        const { player } = game;
        let best = null;
        let score = Infinity;
        const offer = (x, z, h, hit) => {
            const dx = x - player.x;
            const dz = z - player.z;
            const d = Math.hypot(dx, dz);
            if (d > range || d < 0.3) return;
            const a = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - player.look), Math.cos(Math.atan2(dx, dz) - player.look)));
            if (a > half) return;
            const s = a * 22 + d * 0.5 - (hit.foe ? 30 : 0);
            if (s >= score || !game.police.sees(player.x, player.z, x, z, range)) return;
            score = s;
            best = { x, z, h, ...hit };
        };
        game.life?.everyone((p, kind, x, z, h) => { if (!p.minor && p.role !== 'cast') offer(x, z, h, { p, kind, foe: p.role === 'cop' || p.role === 'crew' || p.state === 'fight' }); });
        for (const u of game.police.units) if (!u.leaving) offer(u.f.v.x, u.f.v.z, 1.2, { car: u.f, foe: true });
        for (const o of game.missions.active?.owned || []) if (o.pilot && !o.pilot.done && o.pilot.f.on) offer(o.pilot.f.v.x, o.pilot.f.v.z, 1.2, { car: o.pilot.f, foe: true });
        return best;
    }

    // ---------- visitante ----------
    attack() {
        const { game, weapon } = this;
        const { player } = game;
        if (this.cool > 0 || this.reloading || player.seat || player.air || player.vault) return;
        if (!weapon.clip) return player.car || player.riding ? undefined : this.punch();
        const { ammo } = this;
        if (!ammo.clip) {
            this.cool = 0.3;
            if (ammo.spare) this.reload();
            else game.sound.click();
            return;
        }
        ammo.clip--;
        this.cool = weapon.gap;
        this.hot = 1.4;
        this.kick = 1;
        const muzzle = this.muzzle(new THREE.Vector3());
        const dir = new THREE.Vector3();
        const from = new THREE.Vector3();
        if (this.aiming && !player.car) {
            from.copy(game.camera.position);
            game.camera.getWorldDirection(dir);
            // a reta da câmera começa depois do corpo do visitante
            from.addScaledVector(dir, Math.max(0, (player.x - from.x) * dir.x + (player.z - from.z) * dir.z));
        } else {
            const lock = this.lock = this.track() || this.seek(player.car ? 1.4 : 0.62, Math.min(weapon.range, 46));
            from.copy(muzzle);
            if (lock) dir.set(lock.x - from.x, driveY(lock.x, lock.z) + lock.h * 0.7 - from.y, lock.z - from.z).normalize();
            else dir.set(Math.sin(player.look), -0.02, Math.cos(player.look));
            if (!player.car && !player.riding) player.yaw = lock ? Math.atan2(dir.x, dir.z) : player.look;
        }
        for (let i = 0; i < (weapon.pellets || 1); i++) {
            const spread = weapon.cone * (this.aiming ? 1 : 1.6) * (player.speed > 3 ? 1.7 : 1);
            const d = dir.clone();
            d.x += (Math.random() - 0.5) * spread * 2;
            d.y += (Math.random() - 0.5) * spread * 2;
            d.z += (Math.random() - 0.5) * spread * 2;
            d.normalize();
            const hit = this.cast(from, d, weapon.range);
            const end = from.clone().addScaledVector(d, hit.t);
            game.effects.trace(muzzle, end);
            this.land(hit, d, weapon.damage, end);
        }
        game.effects.emit('flash', muzzle.x, muzzle.y, muzzle.z);
        game.sound.shot(weapon.id, 0);
        game.app.rig.shake = Math.max(game.app.rig.shake, weapon.kick);
        if (!game.app.rig.reducedMotion) game.app.rig.tilt(-weapon.kick * 0.5);
        game.life?.scare(player.x, player.z, 38);
        game.police.crime('tiro', player.x, player.z);
        this.show();
        if (!ammo.clip) this.reload();
    }

    /** Boca do cano no mundo. */
    muzzle(out) {
        const { player } = this.game;
        if (player.car) {
            const { v } = player.car;
            const side = Math.sin(player.look - v.yaw) >= 0 ? 1 : -1;
            return out.set(v.x + Math.cos(v.yaw) * side * 1.05, (v.y ?? 2.6) + 1.15, v.z - Math.sin(v.yaw) * side * 1.05);
        }
        return out.set(player.x + Math.sin(player.look) * 0.75 - Math.cos(player.look) * 0.2, player.y + 1.42, player.z + Math.cos(player.look) * 0.75 + Math.sin(player.look) * 0.2);
    }

    /** O que o projétil faz onde bate. `by`: 'visitante' ou 'guarda'. */
    land(hit, d, damage, end, by = 'visitante') {
        const { game } = this;
        const { effects, sound } = game;
        if (hit.type === 'pessoa') {
            if (hit.hero) return;
            const head = hit.y > hit.h - 0.27;
            this.strike(hit, damage * (head ? 3 : 1), d.x * 2.4, d.z * 2.4, true);
            effects.burst('cloth', end.x, end.y, end.z, 5, 1.6);
            if (by === 'visitante') game.panel.mark(head);
        } else if (hit.type === 'carro') {
            effects.burst('spark', end.x, end.y, end.z, 5, 3);
            if (end.y - driveY(end.x, end.z) > 0.85) effects.burst('glass', end.x, end.y, end.z, 9, 2.4);
            sound.ping(Math.hypot(end.x - game.player.x, end.z - game.player.z));
            game.shootCar(hit, damage / 420);
        } else if (hit.type) {
            effects.burst('dust', end.x - d.x * 0.1, end.y - d.y * 0.1, end.z - d.z * 0.1, 3, 0.9);
            if (Math.random() < 0.5) effects.burst('spark', end.x, end.y, end.z, 3, 2.4);
        }
    }

    /** Dano numa pessoa: `found` = { p, kind, x, z }. */
    strike(found, damage, vx, vz, shot = false) {
        const { game } = this;
        const { life, police, player } = game;
        const { p } = found;
        if (p.minor) return null;
        if (found.kind === 'actor' && p.role === 'cast') {
            life.actors.set(p, 'flee', { tx: player.x, tz: player.z });
            game.spooked(p);
            return null;
        }
        this.hitting = true;
        const a = life.take(found, 'reel', { vx, vz, tx: player.x, tz: player.z });
        if (!a) {
            this.hitting = false;
            return null;
        }
        const cop = a.role === 'cop';
        const crew = a.role === 'crew';
        life.actors.wound(a, damage);
        a.prey = player;
        if (a.dead) {
            a.keep = false;
            life.actors.fell(a, vx * 1.2, vz * 1.2, 5);
            police.crime(cop ? 'guarda' : shot && !crew ? 'homicidio' : 'agressao', a.x, a.z);
            // no soco a pessoa só apaga
            if (!shot && !cop && !crew) Object.assign(a, { dead: false, hp: 30, wait: 9 });
            this.leave(cop || a.gun ? 'municao' : 'grana', a.x, a.z, cop || a.gun ? 12 : 6 + Math.floor(Math.random() * 70));
        } else {
            if (shot && a.hp < 45) life.actors.fell(a, vx, vz, 2.6);
            police.crime(cop ? 'viatura' : 'agressao', a.x, a.z);
            if (!cop) game.speech.react(a, a.temper === 'briguento' ? 'fight' : 'flee');
        }
        this.hitting = false;
        return a;
    }

    punch() {
        const { game } = this;
        const { player } = game;
        this.cool = this.weapon.gap;
        this.swing = 0.36;
        this.left = !this.left;
        const lock = this.seek(1.05, 1.7);
        if (lock && !lock.car) player.yaw = Math.atan2(lock.x - player.x, lock.z - player.z);
        // o golpe chega 0,11 s depois; até lá o corpo avança o que falta para o braço alcançar
        const gap = lock?.p ? Math.hypot(lock.x - player.x, lock.z - player.z) - 0.8 : 0.12;
        this.blow = { t: 0.11, lock, step: Math.max(0, Math.min(0.8, gap)) / 0.11 };
    }

    /** Avanço e contato do soco. */
    connect(dt) {
        const { game, blow } = this;
        const { player } = game;
        const s = Math.sin(player.yaw);
        const c = Math.cos(player.yaw);
        const x = player.x + s * blow.step * Math.min(dt, blow.t);
        const z = player.z + c * blow.step * Math.min(dt, blow.t);
        if (!offLimits(x, z, 0.3) && !game.space.solid(x, z, 0.25)) {
            player.x = x;
            player.z = z;
        }
        blow.t -= dt;
        if (blow.t > 0) return;
        this.blow = null;
        const { lock } = blow;
        if (!lock?.p || lock.car) return game.sound.whoosh();
        game.sound.thud(0.9);
        game.app.rig.shake = 0.03;
        game.panel.mark(false);
        this.strike(lock, this.weapon.damage, s * 3, c * 3);
    }

    // ---------- guardas ----------
    /** Um guarda atira do ponto (x, y, z). */
    copShot(x, y, z) {
        const { game } = this;
        const { player } = game;
        const from = new THREE.Vector3(x, y, z);
        const at = new THREE.Vector3(player.x, player.y + 1.1, player.z);
        const d = from.distanceTo(at);
        const luck = Math.max(0.08, Math.min(0.55, 0.62 - d * 0.013 - player.speed * 0.028));
        const hit = Math.random() < luck;
        if (!hit) at.add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.2) * 1.2, (Math.random() - 0.5) * 3));
        game.effects.trace(from, at);
        game.effects.emit('flash', x, y, z);
        game.sound.shot('pistola', d);
        if (!hit) return;
        if (player.car) {
            player.car.v.damage = Math.min(1, player.car.v.damage + COPS.damage / 520);
            game.effects.burst('spark', at.x, at.y, at.z, 4, 3);
            game.sound.ping(0);
            if (Math.random() < 0.4) game.hurt(COPS.damage * 0.6);
        } else game.hurt(COPS.damage);
    }

    // ---------- chão ----------
    leave(kind, x, z, n) {
        this.drops.push({ kind, x, z, n, back: 0, fixed: false, until: this.game.time + 60 });
        if (this.drops.length > 34) this.drops.splice(this.drops.findIndex((d) => !d.fixed), 1);
    }

    collect(dt) {
        const { game } = this;
        const { player, time } = game;
        const count = {};
        let pads = 0;
        const m = new THREE.Matrix4();
        this.drops = this.drops.filter((d) => d.fixed || d.until > time);
        for (const d of this.drops) {
            if (d.back > time || Math.abs(d.x - player.x) > 90) continue;
            if (!player.car && Math.hypot(d.x - player.x, d.z - player.z) < 1.15 && game.active && !game.fallen) {
                this.gain(d);
                if (d.fixed) d.back = time + 120;
                else d.until = 0;
                continue;
            }
            const y = driveY(d.x, d.z);
            const i = count[d.kind] = (count[d.kind] || 0) + 1;
            const pile = this.piles[d.kind];
            if (i > 24) continue;
            pile.setMatrixAt(i - 1, m.makeRotationY(time * 1.6 + d.x).setPosition(d.x, y + 0.5 + Math.sin(time * 2.4 + d.x) * 0.06, d.z));
            if (pads < 40) this.pads.setMatrixAt(pads++, m.makeTranslation(d.x, y + 0.03, d.z));
        }
        for (const id in this.piles) {
            const n = Math.min(24, count[id] || 0);
            this.piles[id].count = n;
            this.piles[id].visible = n > 0;
            if (n) this.piles[id].instanceMatrix.needsUpdate = true;
        }
        this.pads.count = pads;
        this.pads.visible = pads > 0;
        if (pads) this.pads.instanceMatrix.needsUpdate = true;
    }

    gain({ kind, n }) {
        const { game } = this;
        if (kind === 'grana') return game.earn(n);
        const i = kind === 'municao' ? 1 : WEAPONS.findIndex((w) => w.id === kind);
        const s = this.stock[i];
        const isNew = !s.has;
        s.has = true;
        s.spare = Math.min(240, s.spare + (n || WEAPONS[i].box));
        game.sound.reload(0.3);
        game.panel.help(isNew ? `${WEAPONS[i].name}. |${i + 1}| escolhe, |R| recarrega.` : `Munição de ${WEAPONS[i].name.toLowerCase()}.`, 2600);
        if (isNew) this.pick(i);
        this.show();
        game.save();
    }

    /** Matriz da mão de um guarda armado, neste quadro (life.js). */
    arm = (hand) => {
        if (this.guns.count < 16) this.guns.setMatrixAt(this.guns.count++, hand);
    };

    // ---------- quadro ----------
    update(dt, free) {
        const { game, weapon, ammo } = this;
        const { player } = game;
        this.cool = Math.max(0, this.cool - dt);
        this.swing = Math.max(0, this.swing - dt);
        if (this.blow) this.connect(dt);
        this.kick *= Math.exp(-14 * dt);
        if (this.reloading) {
            this.reloading = Math.max(0, this.reloading - dt);
            if (!this.reloading) {
                const n = Math.min(weapon.clip - ammo.clip, ammo.spare);
                ammo.clip += n;
                ammo.spare -= n;
                this.show();
            }
        }
        const can = free && !player.seat && !game.fallen;
        const aim = can && this.aiming && this.armed && !player.car && !player.riding;
        if (can && this.trigger) {
            this.attack();
            if (!weapon.auto && weapon.clip) this.trigger = false;
        }
        this.hot = Math.max(0, this.hot - dt);
        const locked = can && this.armed ? this.track(dt) : null;
        if (locked) {
            const at = game.project(locked.x, driveY(locked.x, locked.z) + locked.h * 0.62, locked.z);
            game.panel.lock(aim ? null : at, locked.hp);
            if (!player.car && !player.riding && player.speed < 5) player.yaw = Math.atan2(locked.x - player.x, locked.z - player.z);
        } else game.panel.lock(null);
        if (aim) player.yaw = player.look;
        player.square = aim || this.hot > 0 || (!!locked && player.speed < 5);
        this.raise += ((aim || ((this.hot > 0 || (locked && player.speed < 5)) && this.armed && !player.car) ? 1 : 0) - this.raise) * (1 - Math.exp(-16 * dt));
        this.stare = aim ? (this.stare || 0) + dt : 0;
        if (this.stare > 0.35) {
            this.stare = 0.1;
            this.menace();
        }
        game.app.rig.aim = aim;
        game.panel.sight(aim, weapon);
        this.guns.count = 0;
        this.collect(dt);
    }

    /** Depois do passo do corpo: ergue o braço, soca, prende a arma na mão. */
    pose() {
        const { player } = this.game;
        const { bones } = player.human;
        const { weapon } = this;
        for (const id in this.held) {
            const m = this.held[id];
            m.visible = weapon.id === id && !player.riding && !player.seat && !player.car;
            if (m.visible && m.parent !== bones.handR) bones.handR.add(m);
        }
        const mix = (bone, x, y, z, k) => {
            bone.rotation.x += (x - bone.rotation.x) * k;
            bone.rotation.y += (y - bone.rotation.y) * k;
            bone.rotation.z += (z - bone.rotation.z) * k;
        };
        const k = player.riding || player.seat ? 0 : this.raise;
        if (k > 0.01) {
            const p = this.game.app.rig.pitch * 0.8 - this.kick * 0.14;
            const busy = this.reloading ? 0.5 : 0;
            mix(bones.armR, -1.54 + p + busy, 0, 0.12, k);
            mix(bones.foreR, -0.04 - busy, 0, 0, k);
            mix(bones.handR, 0, 0, 0, k);
            mix(bones.armL, -1.4 + p + busy, 0, -0.62, k);
            mix(bones.foreL, -0.18 - busy, 0, -0.1, k);
        }
        if (this.swing > 0) {
            const t = 1 - this.swing / 0.36;
            const out = Math.sin(Math.min(1, t * 1.5) * Math.PI);
            const [arm, fore, arm2, fore2] = this.left ? [bones.armL, bones.foreL, bones.armR, bones.foreR] : [bones.armR, bones.foreR, bones.armL, bones.foreL];
            const side = this.left ? -1 : 1;
            mix(arm, -0.8 - 0.75 * out, 0, side * 0.18 * out, 0.95);
            mix(fore, -1.9 * (1 - out), 0, 0, 0.95);
            mix(arm2, -0.75, 0, 0, 0.9);
            mix(fore2, -1.95, 0, 0, 0.9);
            bones.chest.rotation.y += side * 0.4 * out;
        }
    }

    /** Depois de a multidão ser escrita. */
    flush() {
        this.guns.visible = this.guns.count > 0;
        if (this.guns.visible) this.guns.instanceMatrix.needsUpdate = true;
    }
}

export { COPS };
