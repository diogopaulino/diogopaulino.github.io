/**
 * Ações a pé e disparos ao volante de carros. A mira usa o eixo óptico
 * da câmera, mas o segundo teste parte do corpo ou do banco do motorista,
 * para que olhar por cima de um obstáculo não permita atravessá-lo.
 * A patrulha recebe só o resultado. Trânsito e vida animam as próprias entidades.
 *
 * Disparo: segurar repete a cada 0,23 s. A dispersão parte de 0,2° parado, soma 0,6° andando
 * e 0,35° por tiro seguido, e se fecha em 0,6 s. Cada tiro ergue a vista 0,9° e devolve 60%.
 * No toque, a mira se prende a quem estiver a menos de 5° do centro e a até 38 m, sem parede
 * no meio. Para condutores, o limite é 3° e 30 m, com a saída da cabine
 * livre ou envidraçada. O traço percorre a trajetória a 260 m/s.
 */
import { shotSurface, waterLevel } from './superficies.js';
import { glyph } from './icones.js';
import { stampCloth } from './corpo.js';
import { aimCenter, personSurface } from './alvos.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GOLPES, bodyAt, contactHeight, swing } from './golpes.js';
import { BUS, FROTA, twoWheels } from './frota.js';
import { MOTOS } from './motos.js';
import { CITY_NORTH, ZONES, onIsland, unwarpZ, worldGroundY } from './config.js';

const MAG = 12;
const RELOAD = 1.15;
const RANGE = 85;
const DEG = Math.PI / 180;
const LOCK = 5 * DEG;
const LOCK_RANGE = 38;
const STREAK = 5;
const coarse = () => matchMedia('(pointer: coarse)').matches;
const HEIGHTS = [1.47, 1.45, 1.66, 3.08, 1.68, 1.25, 1.3, 1.84, 1.1, 1.1, 1.1, 1.1, 1.3, 1.1, 1.1, 1.3];
const vec = () => new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

function button(host, name, label, content, action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = name;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.innerHTML = content;
    b.hidden = true;
    b.addEventListener('click', action);
    host.append(b);
    return b;
}

// Malha curta com mira luminosa. Em primeira pessoa as luvas acompanham a
// empunhadura porque a malha inteira do visitante fica invisível nessa vista.
function weapon() {
    const model = new THREE.Group();
    const hands = new THREE.Group();
    const jabHand = new THREE.Group();
    model.add(hands);
    const dark = new THREE.MeshStandardMaterial({ color: 0x16222b, roughness: 0.64 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x5b7082, metalness: 0.46, roughness: 0.33 });
    const grip = new THREE.MeshStandardMaterial({ color: 0x303d45, roughness: 0.9 });
    const sight = new THREE.MeshBasicMaterial({ color: 0x8cffe0 });
    function box(parent, material, w, h, d, x, y, z) {
        const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * .16), material);
        m.position.set(x, y, z);
        parent.add(m);
        return m;
    }
    box(model, dark, .043, .145, .058, 0, -.016, .029).rotation.x = .2;
    box(model, dark, .048, .047, .208, 0, .052, .09);
    box(model, metal, .046, .036, .226, 0, .083, .092);
    box(model, dark, .027, .021, .015, 0, .083, -.019);
    box(model, dark, .038, .012, .023, 0, .106, -.001);
    box(model, sight, .008, .012, .01, 0, .106, .19);
    for (const s of [-1, 1]) {
        box(model, sight, .005, .005, .005, s * .013, .109, -.014);
        for (let i = 0; i < 4; i++) box(model, dark, .005, .021, .004, s * .022, .085, i * .009).rotation.x = .25;
        box(hands, grip, .054, .081, .082, s * .033, -.019, .023 + s * .012).rotation.z = s * .19;
        box(hands, dark, .029, .031, .073, s * .035, .014, .019).rotation.y = -s * .46;
        for (let i = 0; i < 3; i++) {
            box(hands, dark, .036, .017, .041, s * .046, .003 - i * .019, .05 + s * .016);
        }
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.052, .074, .33, 10), dark);
        sleeve.rotation.set(.8, 0, s * .52);
        sleeve.position.set(s * .09, -.13, -.095);
        hands.add(sleeve);
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.055, .059, .05, 10), grip);
        cuff.rotation.copy(sleeve.rotation);
        cuff.position.set(s * .048, -.061, -.029);
        hands.add(cuff);
        if (s < 0) for (const part of hands.children) jabHand.add(part.clone());
    }
    // Uma chamada por material, inclusive nas luvas vistas de perto.
    for (const group of [hands, jabHand, model]) {
        for (const material of [dark, metal, grip, sight]) {
            const parts = group.children.filter(m => m.material === material);
            if (parts.length < 2) continue;
            const shape = mergeGeometries(parts.map(m => {
                m.updateMatrix();
                const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
                return geo.applyMatrix4(m.matrix);
            }));
            group.remove(...parts);
            group.add(new THREE.Mesh(shape, material));
        }
    }
    // Halo aditivo que se apaga antes do recuo, sem criar outra luz no cenário.
    const flare = document.createElement('canvas');
    flare.width = flare.height = 96;
    const g = flare.getContext('2d');
    const glow = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    glow.addColorStop(0, '#ffffef');
    glow.addColorStop(.19, '#ffdf8bea');
    glow.addColorStop(.53, '#ffa3397a');
    glow.addColorStop(1, '#fa770000');
    g.fillStyle = glow;
    g.fillRect(0, 0, 96, 96);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(flare), blending: THREE.AdditiveBlending, depthWrite: false
    }));
    flash.position.set(0, .078, .237);
    flash.scale.set(.21, .18, 1);
    model.add(flash);
    return { model, hands, flash, jabHand };
}

// Alvos dos disparos em coordenadas de mundo. Golpes de luta usam volumes
// de contato mais largos, inclusive sobre o banco e na ciclovia.
export class Impact {
    constructor(app) {
        this.app = app;
        this.ray = new THREE.Ray();
        this.local = new THREE.Ray();
        this.box = new THREE.Box3();
        this.point = vec();
        this.agent = (o, type) => {
            const h = o.h;
            if (this.shooting && (h.palette || h.object.isSkinnedMesh)) {
                const surface = personSurface(o, type, this.ray, this.distance);
                if (!surface) return;
                this.distance = surface.distance;
                this.surface = surface;
                this.type = surface.part === 'frame' ? 'cycle' : type;
                this.target = o;
                return;
            }
            const pos = h.object.position;
            const height = type === 'bike' ? 1.74 : (h.height || 1.75) * (o.seated ? .82 : 1);
            const width = type === 'bike' ? .4 : .27;
            this.test(o, type, pos.x, pos.y, pos.z, width, height, width);
        };
        this.car = c => {
            if (c.off || (c.x - this.ray.origin.x) ** 2 + (c.z - this.ray.origin.z) ** 2 > (this.distance + 7) ** 2) return;
            const y = c.y ?? worldGroundY(c.x, c.z);
            const bike = twoWheels(c), pad = this.shooting && this.app.world.parts.traffic.surface ? .17 : 0;
            const width = bike && c.lying && pad ? 1.5 : (c.wid || 1.82) / 2 + pad;
            this.test(c, c.police ? 'police' : 'car', c.x, y, c.z, width,
                bike && c.crew && !c.deployed ? 1.92 : (HEIGHTS[c.kind] || 1.5) + pad, (c.len || 4.4) / 2 + pad, c.yaw ?? Math.PI / 2);
        };
    }

    test(entity, type, x, y, z, w, h, d, yaw = 0) {
        const ray = this.local.copy(this.ray);
        ray.origin.x -= x;
        ray.origin.y -= y;
        ray.origin.z -= z;
        if (yaw) {
            ray.origin.applyAxisAngle(up, -yaw);
            ray.direction.applyAxisAngle(up, -yaw);
        }
        this.box.min.set(-w, 0, -d);
        this.box.max.set(w, h, d);
        // intersectBox retorna a saída se o raio começa dentro. Nesse caso a
        // barreira já está em contato, mesmo se a saída ficar além do alvo.
        const inside = this.box.containsPoint(ray.origin);
        if (!inside && !ray.intersectBox(this.box, this.point)) return;
        let dist = inside ? 0 : ray.origin.distanceTo(this.point);
        if (dist > this.distance) return;
        // A caixa apenas descarta veículos distantes. O tiro chega à superfície da
        // carroceria, inclusive quando passa acima do capô ou entre duas quinas.
        const traffic = this.app.world.parts.traffic;
        let surface = null;
        if (this.shooting && (type === 'car' || type === 'police') && traffic.surface) {
            surface = traffic.surface(entity, ray, this.distance);
            if (!surface) return;
            dist = surface.distance;
        }
        this.surface = surface;
        this.distance = dist;
        this.target = entity;
        this.type = type;
    }

    people(check = this.agent) {
        this.app.world.parts.life.forEachTarget(check);
        for (const o of this.app.patrol.state.officers) if ((o.ready || o.stagger) && !o.fall) check(o, 'officer');
    }

    obstacle(b) {
        const x = b.x ?? (b.x0 + b.x1) / 2;
        const z = b.z ?? (b.z0 + b.z1) / 2;
        const w = b.r ?? (b.x1 - b.x0) / 2;
        const d = b.r ?? (b.z1 - b.z0) / 2;
        const { origin } = this.ray;
        if (Math.abs(x - origin.x) > this.distance + w || Math.abs(z - origin.z) > this.distance + d) return;
        this.test(b, 'object', x, worldGroundY(x, z) - .1, z, w, (b.h ?? 5) + .1, d);
    }

    // Mesmas barreiras no disparo e no alcance da mão. A grade não inclui
    // carrocerias móveis nem barracas de missão montadas após carregar o setor.
    barriers() {
        const { world, player } = this.app;
        const { traffic } = world.parts;
        for (const c of traffic.cars) this.car(c);
        traffic.forEachParked(this.car);
        const surface = this.shooting ? shotSurface(world, this.ray, this.distance) : undefined;
        if (surface === undefined) {
            for (const b of world.blockers()) this.obstacle(b);
        } else {
            if (surface) {
                this.type = 'object';
                this.target = null;
                this.distance = surface.distance;
                this.surface = surface;
            }
            // Os bloqueadores de câmera do setor são aproximações grandes.
            // Só volumes de missão montados fora dele ainda precisam da caixa.
            for (const part of Object.values(world.parts)) {
                if (part.blockers && !part.surfaces) for (const b of part.blockers) this.obstacle(b);
            }
        }
        // Os retângulos de trânsito são estáveis. Já testamos as caixas giradas
        // acima, sem os cantos vazios do retângulo que envolve cada carro.
        if (player.blockers?.length > (traffic.footprints?.length ?? 0)) {
            this.vehicleRects ??= new WeakSet(traffic.footprints);
            for (const b of player.blockers) if (!this.vehicleRects.has(b)) this.obstacle(b);
        }
        // Passos menores que o diâmetro da sonda cobrem inclusive um canto de
        // célula ou um poste estreito, mesmo num gesto diagonal.
        // Quem está sentado ou no aparelho ocupa a própria célula do móvel: ela não o protege.
        const seat = this.aimed ?? this.target?.h?.object?.position;
        const held = surface === undefined && seat && player.space?.solid(seat.x, seat.z, .055);
        for (let t = .05; t < this.distance; t += .1) {
            const { x, y, z } = this.ray.at(t, this.point);
            if (held && (x - seat.x) ** 2 + (z - seat.z) ** 2 < .81) continue;
            const ground = worldGroundY(x, z);
            const sea = this.shooting && y < 1.1 && ground < 1.1 ? waterLevel(world, x, z, this.app.time) : 0;
            const floor = y <= Math.max(sea, ground);
            if (floor || (!onIsland(z) && z < CITY_NORTH) ||
                (surface === undefined && y < ground + 2.7 && player.space?.solid(x, z, .055))) {
                this.type = 'object';
                this.target = null;
                this.surface = null;
                this.distance = t;
                // O passo de 10 cm é uma busca inicial. Refinar o ponto até
                // menos de 1 mm evita enterrar a marca no piso inclinado.
                if (floor && this.shooting) {
                    let low = Math.max(0, t - .1);
                    for (let i = 0; i < 7; i++) {
                        const mid = (low + this.distance) / 2;
                        const v = this.ray.at(mid, this.point);
                        const height = sea > ground ? waterLevel(world, v.x, v.z, this.app.time) : worldGroundY(v.x, v.z);
                        if (v.y > height) low = mid;
                        else this.distance = mid;
                    }
                    if (sea > ground) this.surface = { kind: 'water', normal: up };
                }
                break;
            }
        }
    }

    trace(origin, direction, limit) {
        this.ray.set(origin, direction);
        this.shooting = true;
        this.surface = null;
        this.distance = limit;
        this.type = this.target = null;
        this.people();
        this.barriers();
        this.shooting = false;
        this.ray.at(this.distance, this.point);
        return this.type ? { type: this.type, entity: this.target, point: this.point.clone(), surface: this.surface } : null;
    }

    /** Mesma trajetória para atacar e revidar. Testa na altura do golpe, inclusive junto ao chão. */
    meleeLine(pos, high = 1.1, seated = false) {
        const p = this.app.player;
        if (Math.abs(pos.y - p.y) > .9) return false;
        this.ray.origin.set(p.x, p.y + high, p.z);
        this.ray.direction.set(pos.x - p.x, pos.y - p.y, pos.z - p.z);
        this.distance = this.ray.direction.length();
        this.ray.direction.normalize();
        this.type = this.target = null;
        this.aimed = seated ? pos : null;
        this.barriers();
        this.aimed = null;
        return !this.type;
    }

    /**
     * Ao armar, escolhe o mais próximo no arco à frente e dá preferência a quem está de pé.
     * No contato confere de novo a distância, a altura e as barreiras. Se o alvo escapou,
     * o golpe passa no vazio, sem transferir o dano para outra pessoa que entrou na roda.
     */
    close(life = null, reach = 1.9, mark = null, blow = null) {
        const p = this.app.player;
        let nearest = reach * reach, entity = null, kind;
        const { foes, last } = this.app.brawl ?? {};
        const sn = Math.sin(p.look), cs = Math.cos(p.look);
        const low = blow && GOLPES[blow].zone === 'body';
        const check = (o, type) => {
            if ((mark && o !== mark) || o.gone) return;
            const pos = bodyAt(o);
            const x = pos.x - p.x, z = pos.z - p.z;
            const d2 = x * x + z * z;
            if (d2 >= nearest || life?.spared?.(o)) return;
            if (o !== mark && o !== last && !foes?.has(o) && x * sn + z * cs < (d2 < .81 ? .1 : .45) * Math.sqrt(d2)) return;
            if (!this.meleeLine(pos, blow ? contactHeight(blow, o) : 1.1, o.seated && !o.flee)) return;
            nearest = d2;
            entity = o;
            kind = type;
        };
        if (!low) this.people(check);
        if (!entity && life && (!blow || low)) {
            nearest = Math.min(reach, 1.75) ** 2;
            life.forEachDown?.(check);
            for (const o of this.app.patrol.state.officers) if (o.fall) check(o, 'officer');
        }
        if (!entity) return null;
        this.point.copy(bodyAt(entity)).y += blow ? contactHeight(blow, entity) : entity.fall ? .2 : 1.1;
        return { type: kind, entity, point: this.point.clone() };
    }
}

export class Acao {
    constructor(app) {
        this.app = app;
        this.cast = new Impact(app);
        this.grip = vec();
        this.muzzle = vec();
        this.aim = vec();
        this.course = vec();
        this.flight = this.flown = 0;
        this.forward = vec();
        this.tmp = vec();
        this.side = vec();
        this.tall = vec();
        this.normal = vec();
        this.item = weapon();
        const light = new THREE.MeshBasicMaterial({ color: 0xffdf8c, transparent: true, opacity: .76, depthWrite: false });
        this.tracer = new THREE.Mesh(new THREE.CylinderGeometry(.009, .003, 1, 5), light);
        this.spark = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.022), light, 7);
        this.spark.frustumCulled = false;
        this.bit = new THREE.Object3D();
        app.scene.add(this.item.model, this.item.jabHand, this.tracer, this.spark);
        const hud = app.ui.els.hud;
        const keys = hud.querySelector('.hud-arms');
        this.toggleButton = button(keys, 'icon-button equip', 'Sacar ou guardar (Q)', glyph('pistol'), () => this.toggle());
        this.ammo = button(keys, 'icon-button ammo', 'Recarregar (K)', '<b></b><small></small>', () => this.reload());
        this.touch = button(hud.querySelector('.touch-actions'), 'round-button trigger', 'Atirar (J)', glyph('aim'), () => {});
        this.reticle = document.createElement('div');
        this.reticle.className = 'reticle';
        this.reticle.setAttribute('aria-hidden', 'true');
        hud.append(this.reticle);
        this.held = new Set();
        this.touch.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            this.touch.setPointerCapture?.(e.pointerId);
            this.held.add('touch');
            this.fire();
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) this.touch.addEventListener(type, () => this.held.delete('touch'));
        // Teclado e leitor de tela acionam por clique, sem ponteiro.
        this.touch.addEventListener('click', (e) => { if (e.detail === 0 && !e.pointerType && this.held.size === 0 && !coarse()) this.fire(); });
        window.addEventListener('keyup', (e) => { if (e.code === 'KeyJ') this.held.delete('key'); });
        window.addEventListener('blur', () => this.held.clear());
        window.addEventListener('soltar', () => this.held.delete('touch'));
        this.reset();
        window.addEventListener('keydown', e => {
            if (e.repeat || e.altKey || e.metaKey || e.ctrlKey || e.target.closest?.('input,textarea,select,dialog,[contenteditable]')) return;
            if (e.code === 'KeyQ') this.toggle();
            if (e.code === 'KeyJ') {
                this.held.add('key');
                this.fire();
            }
            if (e.code === 'KeyK' && this.armed) this.reload();
        });
    }

    get available() {
        const a = this.app;
        const p = a.player;
        const car = p.vehicle;
        const driving = car && car === a.driver?.car && !car.boat && !twoWheels(car) && car.kind !== BUS &&
            !car.crewless && !car.passenger && !a.driver.fare && !a.boarding?.active && !a.missions.id;
        return a.state === 'playing' && !a.paused && a.rig.phase === 'walk' &&
            (!car || driving) && !p.riding && !p.seat && !p.seated && !p.down && !a.brawl?.out && !a.patrol.prison.active && !a.race.active &&
            !a.missions.foto.active && a.missions.id !== 'pesca' && !a.missions.tape.el.open;
    }

    reset(rounds = MAG) {
        this.armed = false;
        this.rounds = rounds;
        this.cool = this.loading = this.recoil = this.check = 0;
        this.triggered = false;
        this.held.clear();
        this.spread = this.climb = this.turnBack = 0;
        this.item.model.visible = this.item.flash.visible = this.tracer.visible = this.spark.visible = false;
        this.item.jabHand.visible = false;
        this.reticle.classList.remove('impact', 'locked');
        this.toggleButton.hidden = this.ammo.hidden = this.reticle.hidden = this.touch.hidden = true;
        this.toggleButton.setAttribute('aria-pressed', 'false');
        this.app.ui.els.hud.classList.remove('aiming', 'drive-shot');
        this.driving = false;
    }

    syncDriving() {
        const driving = !!this.app.player.vehicle;
        if (driving !== this.driving) {
            // Limpa um gatilho segurado ao entrar ou sair, inclusive antes
            // do primeiro quadro, conservando o pente da partida carregada.
            this.reset(this.rounds);
            this.driving = driving;
            this.app.ui.els.hud.classList.toggle('drive-shot', driving);
        }
    }

    toggle() {
        if (!this.available || this.app.brawl.blow || this.app.brawl.held) return;
        this.syncDriving();
        this.armed = !this.armed;
        this.triggered = false;
        this.loading = this.recoil = this.cool = 0;
        this.item.model.visible = this.armed && (!this.driving || this.app.rig.inside);
        this.item.flash.visible = this.tracer.visible = this.spark.visible = false;
        this.reticle.classList.remove('impact');
        this.ammo.hidden = this.reticle.hidden = !this.armed;
        this.toggleButton.setAttribute('aria-pressed', String(this.armed));
        this.app.ui.els.hud.classList.toggle('aiming', this.armed);
        this.triggerLabel();
        this.touch.hidden = this.driving && !this.armed;
        this.check = 0;
        this.counter();
        if (this.armed) this.app.ui.toast(coarse() ? 'Arraste para mirar · botão vermelho dispara' : 'Arraste para mirar · clique ou J dispara', 2200);
    }

    triggerLabel() {
        this.touch.innerHTML = glyph(this.armed ? 'aim' : 'fist');
        this.touch.title = this.armed ? 'Atirar (J)' : 'Socar (J)';
        this.touch.setAttribute('aria-label', this.touch.title);
    }

    counter() {
        this.ammo.firstChild.textContent = this.rounds;
        this.ammo.lastChild.textContent = this.loading ? 'Carga' : '/ ' + MAG;
        this.ammo.setAttribute('aria-label', this.rounds + ' de ' + MAG + ' disparos. Recarregar (K)');
        this.ammo.classList.toggle('loading', !!this.loading);
    }

    reload() {
        if (!this.available || !this.armed || this.loading || this.rounds === MAG) return;
        this.loading = RELOAD;
        this.counter();
    }

    fire() {
        if (!this.available || this.cool > 0 || this.loading || (this.app.player.vehicle && !this.armed)) return;
        if (this.armed && !this.rounds) return this.reload();
        this.triggered = this.fresh = true;
    }

    /** `blow`: o golpe em curso (luta.js); sem ele, foi tiro. */
    react(hit, blow, course) {
        if (!hit) return;
        const { type, entity, point } = hit;
        const { player, patrol, world } = this.app;
        const dx = point.x - player.x, dz = point.z - player.z;
        const k = 1 / Math.max(.01, Math.hypot(dx, dz));
        if (type === 'person' || type === 'bike') {
            // Crianças e personagens da história não são atingidos.
            if (blow) this.app.brawl.strike(entity, type, dx * k, dz * k, blow);
            else if (!world.parts.life.spared(entity) && world.parts.life.hit(entity, type, dx * k, dz * k, 8, 'shot', hit.surface?.part)) {
                if (hit.surface?.cloth) {
                    entity.fall.cloth = hit.surface.cloth;
                    stampCloth(entity.h, hit.surface.cloth);
                }
            }
        }
        else if (type === 'cycle') {
            // Atingiu o quadro ou o aro, sem acertar o corpo do condutor.
            if (!world.parts.life.spared(entity)) world.parts.life.hit(entity, 'bike', dx * k, dz * k, 5, 'frame');
        }
        else if (type === 'officer') {
            if (blow) this.app.brawl.strike(entity, type, dx * k, dz * k, blow);
            else patrol.hitOfficer(entity, dx * k, dz * k, 8, 'shot', hit.surface?.part);
        }
        else if (type === 'police' || type === 'car') hit.car = world.parts.traffic.hit(entity, dx * k, dz * k, point, course, hit.surface);
    }

    /** Converte o raio da câmera na trajetória a partir do jogador.
     * A mira enxerga a pessoa atrás do vidro. Se pararmos no vidro ao
     * traçar do ombro, a paralaxe pode tirar o disparo do banco. */
    trajectory(origin, direction, sight) {
        const { player, world } = this.app, { traffic } = world.parts;
        const contact = sight?.surface?.contact;
        if (contact && (sight.type === 'car' || sight.type === 'police'))
            direction.multiplyScalar(contact.distance + .04).add(origin);
        else direction.copy(this.cast.point);
        const car = player.vehicle;
        const start = car ? traffic.gunOrigin(car, this.tmp) : this.tmp.set(player.x, player.y + 1.42, player.z);
        const reach = direction.sub(start).length();
        direction.normalize();
        const exit = car && traffic.shotExit(car, direction);
        return { start, reach, exit };
    }

    shoot() {
        const { camera, player, patrol } = this.app;
        const direction = camera.getWorldDirection(this.forward);
        const locked = coarse() && this.lock(camera.position, direction);
        if (!locked) {
            const cone = (0.2 + 0.6 * Math.min(1, player.speed / 4) + this.spread) * DEG * Math.sqrt(Math.random());
            const turn = Math.random() * 2 * Math.PI;
            this.side.crossVectors(direction, up).normalize();
            this.tall.crossVectors(this.side, direction);
            direction.addScaledVector(this.side, Math.cos(turn) * cone).addScaledVector(this.tall, Math.sin(turn) * cone).normalize();
        }
        const sight = this.cast.trace(camera.position, direction, RANGE);
        const { start, reach, exit } = this.trajectory(camera.position, direction, sight);
        const car = player.vehicle, { traffic } = this.app.world.parts;
        const own = exit && traffic.hit(car, direction.x, direction.z, start, direction, exit);
        const blocked = exit && !exit.pane;
        let hit;
        if (blocked) {
            this.cast.point.copy(own.at);
            hit = { type: 'car', entity: car, point: this.cast.point, car: own };
        } else {
            if (own?.glass) {
                this.app.effects.glass(own.at.x, own.at.y, own.at.z, own.glass === 'trinca' ? 8 : 24,
                    direction.x * .92, direction.z * .92, car);
                this.app.audio.glass(own.glass, own.at.y - car.y);
            }
            // A câmera pode enxergar por cima de uma barreira.
            hit = this.cast.trace(start, direction, reach + .12);
        }
        // Uma pessoa protegida interrompe a trajetória. A patrulha registra
        // o disparo, mas não anuncia ferimento nem acende a confirmação de acerto.
        if ((hit?.type === 'person' || hit?.type === 'bike') && this.app.world.parts.life.spared(hit.entity)) hit = null;
        if (!blocked) this.react(hit, null, direction);
        const { near, yell } = this.app.world.parts.life.gunfire(player.x, player.z);
        this.app.audio.screams(near);
        this.app.talk?.scare(yell);
        this.app.trade?.alarm(player.x, player.z);
        patrol.shot(blocked ? null : hit);
        this.rounds--;
        this.cool = .23;
        this.recoil = .18;
        this.counter();
        this.reticle.classList.toggle('impact', !!hit && !blocked && hit.type !== 'object');
        this.aim.copy(this.cast.point);
        this.spread = Math.min(1.8, this.spread + .35);
        const { flash } = this.item;
        flash.visible = true;
        flash.material.rotation = Math.random() * 6.28;
        flash.scale.setScalar(.17 + Math.random() * .11);
        this.spark.visible = !!hit?.car?.fresh && hit.car.material === 1;
        const line = this.tmp.subVectors(this.aim, this.muzzle);
        this.flight = line.length();
        this.flown = 0;
        this.tracer.visible = this.flight > 3;
        this.tracer.quaternion.setFromUnitVectors(up, this.course.copy(line).normalize());
        this.fly(0);
        this.traces(hit);
        if (!this.app.rig.reducedMotion) {
            const lift = .9 * DEG * (.85 + Math.random() * .3);
            const yaw = (Math.random() - .5) * .5 * DEG;
            this.app.rig.tilt(-lift);
            player.turnLook(yaw);
            this.climb += lift * .6;
            this.turnBack -= yaw * .6;
        }
    }

    /** Sondagem de ameaça independente do gatilho. Só há traçado quando
     * alguém está no cone da mira e a origem é a altura da arma do jogador.
     * Assim a câmera acima do ombro não intimida quem está atrás de um muro. */
    warn(origin, direction) {
        const { player, world } = this.app, { life } = world.parts;
        if (this.loading || this.recoil || !life?.pointed) return;
        let best = Math.cos(4 * DEG), person = null;
        life.forEachTarget((o, type) => {
            if (type !== 'person' || !o.pedestrian || o.flee || o.threat || life.spared(o)) return;
            const p = o.h.object.position;
            if ((p.x - player.x) ** 2 + (p.z - player.z) ** 2 > 17 ** 2) return;
            // Considere também a cabeça e o resto do tronco. Quem se abaixa
            // continua em alerta se a mira permanecer onde estava o peito.
            const delta = aimCenter(o, this.side).sub(origin);
            const t = (delta.x * direction.x + delta.z * direction.z) / Math.max(.01, 1 - direction.y ** 2);
            delta.y = THREE.MathUtils.clamp(t * direction.y, delta.y - .4, delta.y + (o.aimFear ? .62 : .38));
            const dot = delta.normalize().dot(direction);
            if (dot <= best) return;
            best = dot;
            person = o;
        });
        if (!person) return;
        const start = this.tmp.set(player.x, player.y + 1.42, player.z);
        aimCenter(person, this.tall).sub(start);
        const distance = this.tall.length();
        const visible = this.cast.trace(start, this.tall.normalize(), distance + .2);
        if (visible?.type === 'person' && visible.entity === person) life.pointed(person, player.x, player.z);
    }

    /** Quem está mais perto do eixo da mira, com linha livre. Ajusta `direction` para o peito. */
    lock(origin, direction) {
        const { player } = this.app;
        let best = LOCK, found = null;
        this.cast.people((o, type) => {
            const p = o.h.object.position;
            if ((p.x - player.x) ** 2 + (p.z - player.z) ** 2 > LOCK_RANGE ** 2 || (type !== 'officer' && this.app.world.parts.life.spared(o))) return;
            aimCenter(o, this.side).sub(origin).normalize();
            const angle = this.side.angleTo(direction);
            if (angle >= best) return;
            best = angle;
            found = o;
            this.tall.copy(this.side);
        });
        if (!found) {
            // Ninguém a pé na mira: quem dirige ou pilota, a até 3° e 30 m.
            best = LOCK * .6;
            const seat = (c) => {
                if (c.off || !c.crew || c.deployed || c.dead & 1 || (c.x - player.x) ** 2 + (c.z - player.z) ** 2 > 900) return;
                const bike = twoWheels(c), bus = c.kind === 3;
                const model = FROTA[c.kind], moto = MOTOS[model?.id];
                const u = bike ? moto.seat[1] + .38 * Math.sin(moto.lean) : bus ? 4.87 : .18;
                const y = bike ? moto.seat[0] + .36 : bus ? 2.03 : 1.16 + (model?.high || 0);
                const w = bike ? 0 : bus ? .64 : .355;
                const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
                this.side.set(c.x + sn * u + cs * w, (c.y ?? worldGroundY(c.x, c.z)) + y, c.z + cs * u - sn * w).sub(origin).normalize();
                const angle = this.side.angleTo(direction);
                if (angle >= best) return;
                best = angle;
                found = c;
                this.tall.copy(this.side);
            };
            const { traffic } = this.app.world.parts;
            for (const c of traffic.cars) seat(c);
            traffic.forEachParked(seat);
        }
        if (!found) return false;
        const free = this.cast.trace(origin, this.tall, RANGE);
        if (free?.entity !== found) return false;
        if ((free.type === 'car' || free.type === 'police') && free.surface?.contact?.victim !== 0) return false;
        if (player.vehicle) {
            const { exit } = this.trajectory(origin, this.side.copy(this.tall), free);
            if (exit && !exit.pane) return false;
        }
        direction.copy(this.tall);
        return true;
    }

    /** Fumaça e cápsula na arma; furo, reboco, terra, faísca ou vidro onde a bala pegou. */
    traces(hit) {
        const { effects, player, world, audio } = this.app;
        const { muzzle, course, aim } = this;
        effects.muzzle(muzzle.x, muzzle.y, muzzle.z, course.x, course.y, course.z);
        effects.casing(muzzle.x - course.x * .16, muzzle.y + .02, muzzle.z - course.z * .16, -course.z * 1.4 + player.vx, course.x * 1.4 + player.vz);
        if (!hit) return;
        if (hit.type === 'car' || hit.type === 'police') {
            const { glass, hurt, victim, alarm, at } = hit.car;
            if (glass) {
                effects.glass(at.x, at.y, at.z, glass === 'estoura' ? 34 : 9, course.x * .46, course.z * .46, hit.entity);
                audio.glass(glass, at.y - (hit.entity.y ?? 0));
                const exit = hit.car.exit;
                if (exit) effects.glass(exit.x, exit.y, exit.z, 21, course.x * .92, course.z * .92, hit.entity);
            } else if (hit.car.fresh && hit.car.material >= 3) {
                effects.glass(at.x, at.y, at.z, 7, course.x * .5, course.z * .5, hit.entity);
                audio.glass('trinca', at.y - (hit.entity.y ?? 0));
            } else if (!hit.car.open) {
                if (hit.car.material === 2) audio.tyre(hit.car.deflated);
                else audio.clank();
                if (hit.car.fresh && hit.car.material === 1) {
                    for (let i = -1; i <= 1; i++) effects.chip(at.x, at.y, at.z,
                        -course.x * .8 + .46 * i, .68 + .23 * i, -course.z * .8 - .37 * i, .005, [.52,.5,.46], 1, .34);
                }
            }
            if (hurt) {
                const target = hit.car.interior ?? at;
                effects.blood(target.x, target.y, target.z, course.x, course.z, .55);
            }
            if (alarm) audio.alarm();
            if (hit.type === 'car' && (glass || hurt) && hurt !== 'dead') this.app.talk?.shout?.('vidro', hit.entity);
            else if (victim === 0 && hurt === 'dead') this.app.talk?.comment?.('corpo', at.x, at.z);
            return;
        }
        if (hit.type === 'cycle') {
            audio.clank();
            for (let i = -1; i <= 1; i++) effects.chip(aim.x, aim.y, aim.z,
                -.5 * course.x + i * .4, .6 - .2 * i, -.5 * course.z - i * .4, .004, [.64, .62, .59], 1, .34);
            return;
        }
        const cloth = hit.type !== 'object';
        const ground = worldGroundY(aim.x, aim.z);
        if (cloth) {
            effects.puffAt(aim.x, aim.y, aim.z, { vx: course.x * .5, vz: course.z * .5, vy: .1, life: .4, size: .08, grow: .5, tone: [.5, .47, .44], alpha: .3 });
            if (!world.parts.life.spared(hit.entity)) effects.blood(aim.x, aim.y, aim.z, course.x, course.z, 1.3);
            return;
        }
        const surface = hit.surface;
        const flat = aim.y < ground + .12 && (!surface || surface.normal.y > .72);
        const z = unwarpZ(aim.x, aim.z);
        const kind = surface?.kind === 'water' ? 'water' : !flat ? surface?.kind ?? 'wall' :
            z > ZONES.sandTop && ground < 2.55 ? 'sand' : z > ZONES.garden[0] && z < ZONES.garden[1] ? 'earth' : 'wall';
        const n = this.normal.copy(surface?.normal ?? up);
        if (!surface && !flat) n.copy(course).negate();
        // Nunca solte uma cadeira só porque a grade dela coincide com um
        // poste atrás. A peça atingida precisa ser a mesma que a do lote.
        if (surface?.moving) {
            const drop = surface.moving.strike?.(aim.x, aim.z, course.x, course.z);
            if (drop) effects.bullet(kind, aim.x, aim.y, aim.z, n, null, true);
            else effects.bullet(kind, aim.x, aim.y, aim.z, n, surface);
        } else effects.bullet(kind, aim.x, aim.y, aim.z, n, surface);
        world.parts.life.startle?.(aim.x, aim.z);
    }

    fly(dt) {
        this.flown += 260 * dt;
        const a = Math.min(this.flight, this.flown), b = Math.min(this.flight, this.flown + STREAK);
        this.tracer.scale.y = Math.max(.01, b - a);
        this.tracer.position.copy(this.muzzle).addScaledVector(this.course, (a + b) / 2);
        if (this.flown >= this.flight) this.tracer.visible = false;
    }

    effects(dt) {
        this.recoil = Math.max(0, this.recoil - dt);
        if (this.tracer.visible) this.fly(dt);
        if (this.recoil < .14) this.item.flash.visible = false;
        if (!this.recoil) this.tracer.visible = false;
        if (!this.recoil) {
            this.reticle.classList.remove('impact');
            this.spark.visible = false;
        } else if (this.spark.visible) {
            const t = .18 - this.recoil;
            for (let i = 0; i < this.spark.count; i++) {
                this.bit.position.copy(this.aim);
                this.bit.position.x += Math.sin(i * 2.4) * t * 1.8;
                this.bit.position.z += Math.cos(i * 2.4) * t * 1.8;
                this.bit.position.y += (i * .55 - .25) * t - 5 * t * t;
                this.bit.scale.setScalar(this.recoil * 6);
                this.bit.updateMatrix();
                this.spark.setMatrixAt(i, this.bit.matrix);
            }
            this.spark.instanceMatrix.needsUpdate = true;
        }
    }

    pose() {
        const { camera, rig, player: p } = this.app;
        const { model, hands } = this.item;
        const car = p.vehicle;
        const b = p.human.bones;
        const kick = this.recoil * (rig.reducedMotion ? .3 : 1);
        const lowering = Math.sin(Math.PI * this.loading / RELOAD);
        if (car) {
            // Ao mirar, conservar o olhar livre sem girar o volante. A câmera
            // externa usa o braço já limitado por paredes e postes no passeio.
            p.freeLook = .85;
            rig.calm = 0;
            model.visible = rig.inside;
            if (!rig.inside) {
                const d = Math.min(3.6, rig.arm);
                const height = 1.97 + FROTA[car.kind].high + d * Math.sin(rig.pitch) * .53;
                camera.position.set(p.x - d * Math.sin(p.look), p.y + height, p.z - d * Math.cos(p.look));
                camera.rotation.set(.14 - 1.32 * rig.pitch, p.look + Math.PI, 0, 'YXZ');
                camera.updateMatrixWorld();
                this.app.world.parts.traffic.gunOrigin(car, this.muzzle);
                return;
            }
        }
        // Aproxima o ombro sem estender o braço da câmera através da geometria.
        if (!rig.inside) {
            const d = Math.min(1.85, rig.arm);
            const aim = this.tmp.set(p.x, p.y + 1.73, p.z);
            const side = Math.min(camera.aspect < .85 ? .43 : .58, d * .36);
            const tx = -Math.sin(p.look) * d - Math.cos(p.look) * side;
            const tz = -Math.cos(p.look) * d + Math.sin(p.look) * side;
            let reach = 1;
            for (let i = .1; i <= 1; i += .1) {
                if (p.space?.solid(p.x + i * tx, p.z + i * tz, .16)) { reach = i - .1; break; }
            }
            camera.position.set(aim.x + reach * tx, aim.y, aim.z + reach * tz);
            camera.rotation.set(.14 - rig.pitch, p.look + Math.PI, 0, 'YXZ');
            camera.updateMatrixWorld();
            rig.calm = 0;
        }
        if (!car) {
            // A animação da marcha continua nos quadris e nas pernas.
            p.mesh.rotation.y = 0;
            b.chest.rotation.set(.04, .14, 0);
            b.armR.rotation.set(-1.18 + rig.pitch - .14 + lowering * .66 - kick, 0, .05);
            b.foreR.rotation.set(-.72, -.1, -.05);
            b.handR.rotation.set(.25, 0, 0);
            b.armL.rotation.set(-1.22 + rig.pitch - .14 + lowering * .82 - kick, -.17, -.36);
            b.foreL.rotation.set(-.66, -.44, -.33);
            b.handL.rotation.set(.42, .1, 0);
        }
        hands.visible = rig.inside;
        if (rig.inside) {
            this.grip.set(.105, -.185 - lowering * .1 + kick * .26, -.61 + kick * .21);
            this.grip.applyMatrix4(camera.matrixWorld);
        } else b.handR.getWorldPosition(this.grip);
        model.position.copy(this.grip);
        camera.getWorldDirection(this.forward);
        this.tmp.copy(camera.position).addScaledVector(this.forward, 12);
        model.lookAt(this.tmp);
        model.rotateX(lowering * .64 - kick);
        model.rotateZ(lowering * .38);
        this.muzzle.set(0, .079, .214).applyQuaternion(model.quaternion).add(model.position);
    }

    /** Em primeira pessoa o corpo não aparece: a luva acompanha o soco. */
    fistInView() {
        const { brawl, rig, camera } = this.app;
        const hand = this.item.jabHand, w = brawl.blow, g = w && GOLPES[w.kind];
        hand.visible = rig.inside && !!g && !g.foot;
        if (!hand.visible) return;
        const { hit } = swing(w.kind, w.t / g.dur);
        hand.position.set(-g.hand * (.18 - .15 * hit), -.32 + .27 * hit, -.4 - .32 * hit);
        hand.position.applyMatrix4(camera.matrixWorld);
        hand.quaternion.copy(camera.quaternion);
        hand.rotateY(Math.PI);
        hand.rotateZ(-g.hand * .55 * hit);
    }

    update(dt) {
        if (this.app.paused) return;
        if (!this.available) {
            if (!this.toggleButton.hidden || this.armed) this.reset(this.rounds);
            return;
        }
        this.syncDriving();
        const { driving } = this;
        if (this.toggleButton.hidden) {
            this.toggleButton.hidden = false;
            this.triggerLabel();
        }
        this.cool = Math.max(0, this.cool - dt);
        this.spread = Math.max(0, this.spread - 1.6 * dt);
        if (this.climb > 1e-5 || this.turnBack) {
            const k = 1 - Math.exp(-9 * dt);
            this.app.rig.tilt(this.climb * k);
            this.app.player.turnLook(this.turnBack * k);
            this.climb *= 1 - k;
            this.turnBack = Math.abs(this.turnBack) < 1e-4 ? 0 : this.turnBack * (1 - k);
        }
        if (this.held.size && !this.cool && !this.triggered) {
            this.fire();
            this.fresh = false;
        }
        if (!this.armed) {
            this.touch.hidden = driving;
            if (driving) return;
            if (this.triggered) this.app.brawl.attack(this.fresh);
            this.fistInView();
        } else {
            if (this.loading) {
                this.loading = Math.max(0, this.loading - dt);
                if (!this.loading) { this.rounds = MAG; this.counter(); }
            }
            this.pose();
            this.touch.hidden = false;
            this.check -= dt;
            if (this.check <= 0) {
                this.check = .135;
                const { camera } = this.app;
                const direction = camera.getWorldDirection(this.forward);
                if (!this.triggered && !driving) this.warn(camera.position, direction);
                this.reticle.classList.toggle('locked', coarse() && this.lock(camera.position, direction));
            }
            if (this.triggered) this.shoot();
            if (this.recoil || this.tracer.visible) this.effects(this.triggered ? 0 : dt);
        }
        this.triggered = false;
    }
}
