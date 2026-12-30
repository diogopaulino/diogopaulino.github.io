/**
 * Mesa em WebGL: cartas, fichas e sombras sobre a sala renderizada em Cycles.
 *
 * A sala é uma imagem (path tracing, tools/room.py). O canvas transparente fica
 * por cima com a mesma câmera, a mesma curva de tons e a luz medida na sala
 * (luz.bin), então carta e ficha caem no feltro com a perspectiva certa.
 * Nada é desenhado com a mesa parada: o quadro só roda durante animações.
 */

import * as THREE from '../../shared/vendor/three-0.185.1/build/three.module.min.js';
import { detectSoftwareGL } from '../../shared/gfx/capabilities.js';
import { CARD, CHIP, LAMP, PLACES, ROOM } from './layout.js?v=1';
import { drawBack, drawChip, drawDealer, drawFace } from './faces.js?v=1';

const DENOMS = [1000, 500, 100, 25, 10, 5, 1];
/** Troco de cada ficha por valores menores, para a pilha ter corpo. */
const CHANGE = { 1000: [500, 500], 500: [100, 100, 100, 100, 100], 100: [25, 25, 25, 25], 25: [10, 10, 5], 10: [5, 5], 5: [1, 1, 1, 1, 1] };
const PILE = { stack: 12, bet: 4, pot: 9 };
const COLUMN = { stack: 7, bet: 6, pot: 6 };
const MAX_CHIPS = 90;
const RAD = Math.PI / 180;
const MIN_PIXEL_RATIO = .55;

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const at = (x, y, z = 0) => new THREE.Vector3(x, z, -y);
const lerp = (a, b, t) => a + (b - a) * t;
const EASE = {
    out: (t) => 1 - (1 - t) ** 3,
    inOut: (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
};
/** Desalinho estável por posição: a pilha não treme quando é refeita. */
const jitter = (i, salt) => {
    const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
};

/** Fichas que somam exatamente `amount`, com pelo menos `target` quando dá. */
export function chipsFor(amount, target) {
    const chips = [];
    let left = Math.max(0, Math.round(amount));
    for (const d of DENOMS) for (; left >= d; left -= d) chips.push(d);
    while (chips.length < target) {
        const i = chips.findIndex((d) => CHANGE[d] && chips.length + CHANGE[d].length - 1 <= target + 2);
        if (i < 0) break;
        chips.splice(i, 1, ...CHANGE[chips[i]]);
        chips.sort((a, b) => b - a);
    }
    return chips;
}

function cardGeometry() {
    const { w, h, thick } = CARD;
    const r = .0075;
    const rows = [];
    for (let i = 0; i <= 5; i++) {
        const t = i / 5 * Math.PI / 2;
        rows.push([-h / 2 + r - r * Math.cos(t), w / 2 - r + r * Math.sin(t)]);
    }
    for (let i = 1; i < 6; i++) rows.push([lerp(-h / 2 + r, h / 2 - r, i / 6), w / 2]);
    for (let i = 5; i >= 0; i--) {
        const t = i / 5 * Math.PI / 2;
        rows.push([h / 2 - r + r * Math.cos(t), w / 2 - r + r * Math.sin(t)]);
    }
    const cols = 12;
    const pos = [];
    const uv = [];
    const index = [[], [], []];
    // Leve arco no sentido da largura, como carta que já foi embaralhada.
    const arch = (x) => .0011 * (1 - (2 * x / w) ** 2);
    for (const side of [1, -1]) {
        for (const [y, half] of rows) {
            for (let c = 0; c <= cols; c++) {
                const x = lerp(-half, half, c / cols);
                pos.push(x, y, arch(x) + side * thick / 2);
                uv.push(side * x / w + .5, y / h + .5);
            }
        }
    }
    const stride = cols + 1;
    const back = rows.length * stride;
    for (let i = 0; i < rows.length - 1; i++) {
        for (let c = 0; c < cols; c++) {
            const q = i * stride + c;
            index[0].push(q, q + 1, q + stride, q + 1, q + stride + 1, q + stride);
            index[1].push(back + q, back + q + stride, back + q + 1, back + q + 1, back + q + stride, back + q + stride + 1);
        }
    }
    const ring = [];
    for (let i = 0; i < rows.length; i++) ring.push(i * stride + cols);
    for (let c = cols - 1; c >= 0; c--) ring.push((rows.length - 1) * stride + c);
    for (let i = rows.length - 2; i >= 0; i--) ring.push(i * stride);
    for (let c = 1; c < cols; c++) ring.push(c);
    const base = pos.length / 3;
    for (const q of ring) {
        for (const off of [0, back]) {
            pos.push(...pos.slice((q + off) * 3, (q + off) * 3 + 3));
            uv.push(.5, .5);
        }
    }
    for (let i = 0; i < ring.length; i++) {
        const a = base + i * 2;
        const b = base + ((i + 1) % ring.length) * 2;
        index[2].push(a, a + 1, b, b, a + 1, b + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index.flat());
    let start = 0;
    index.forEach((list, i) => {
        geometry.addGroup(start, list.length, i);
        start += list.length;
    });
    geometry.computeVertexNormals();
    return geometry;
}

/** Ficha com quinas boleadas. O raio máximo é duplicado: ali o UV troca da face para a borda. */
function chipGeometry(radius = CHIP.r, height = CHIP.h) {
    const b = height * .22;
    const inlay = radius * .62;
    const profile = [[0, height / 2 - .00022], [inlay, height / 2 - .00022], [inlay + .0006, height / 2], [radius - b, height / 2],
        [radius - b * .3, height / 2 - b * .3], [radius, height / 2 - b], [radius, height / 2 - b]];
    const points = [...profile, ...profile.map(([r, y]) => [r, -y]).reverse()].map(([r, y]) => new THREE.Vector2(r, y));
    const geometry = new THREE.LatheGeometry(points.reverse(), 48);
    const pos = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    const rows = points.length;
    for (let i = 0; i < pos.count; i++) {
        const row = i % rows;
        const turn = Math.floor(i / rows) / 48;
        const x = pos.getX(i);
        const z = pos.getZ(i);
        if (row === 6 || row === 7) uv.setXY(i, turn, row === 7 ? .005 : .105);
        else uv.setXY(i, .5 + x / radius * .5, (64 + 256 - z / radius * 256) / 576);
    }
    geometry.computeVertexNormals();
    return geometry;
}

function softTexture(draw, size = 128) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    draw(canvas.getContext('2d'), size);
    return new THREE.CanvasTexture(canvas);
}

/** Retângulo ou disco esfumado: sombra de contato e brilho das cartas vencedoras. */
const blurRect = softTexture((ctx, s) => {
    for (let i = 0; i < 26; i++) {
        const t = i / 25;
        ctx.globalAlpha = .085;
        ctx.beginPath();
        ctx.roundRect(s * .15 * t, s * .12 * t, s * (1 - .3 * t), s * (1 - .24 * t), s * .1);
        ctx.fillStyle = '#fff';
        ctx.fill();
    }
});
const blurDisc = softTexture((ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, s * .2, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(.45, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
});

function decal(map, color, opacity) {
    return new THREE.MeshBasicMaterial({ alphaMap: map, map, color, opacity, transparent: true, depthWrite: false, toneMapped: false });
}

export class Table {
    /** `stage` contém a imagem da sala (`plate`) e o canvas. */
    constructor({ stage, plate, canvas }) {
        this.stage = stage;
        this.plate = plate;
        this.tweens = new Set();
        this.cards = [];
        this.flights = [];
        this.piles = new Map();
        this.faces = new Map();
        this.count = 3;
        this.speed = 1;

        const software = detectSoftwareGL();
        this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !software, powerPreference: 'high-performance' });
        this.renderer.toneMapping = THREE.NeutralToneMapping;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(40, 1, .2, 6);
        this.canvas = canvas;
        this.lowEnd = software || matchMedia('(pointer: coarse)').matches;
        this.quality = software ? .7 : 1;

        this.buildLight();
        this.buildCards();
        this.buildChips();
        this.frame = this.frame.bind(this);
        canvas.addEventListener('webglcontextrestored', () => this.invalidate());
        new ResizeObserver(() => this.resize()).observe(stage);
        this.resize();
    }

    // --- Montagem ---------------------------------------------------------

    /** O pendente elíptico vira quatro focos: sombra macia como a de área. */
    buildLight() {
        const [w, d] = LAMP.size;
        const spots = this.lowEnd ? [[-.6, 0], [.6, 0]] : [[-.62, -.3], [.62, .3], [-.3, .62], [.3, -.62]];
        for (const [i, j] of spots) {
            const light = new THREE.SpotLight(0xffffff, LAMP.watts / Math.PI * 1.12 / spots.length, 3, 62 * RAD, 1, 2);
            light.color.setRGB(...LAMP.color);
            light.position.copy(at(LAMP.at[0] + i * w / 2, LAMP.at[1] + j * d / 2, LAMP.at[2]));
            light.target.position.copy(at(LAMP.at[0], LAMP.at[1]));
            light.castShadow = true;
            light.shadow.mapSize.setScalar(this.lowEnd ? 1024 : 2048);
            light.shadow.camera.near = .5;
            light.shadow.camera.far = 1.7;
            light.shadow.radius = 5;
            light.shadow.bias = -.0004;
            light.shadow.normalBias = .0012;
            this.scene.add(light, light.target);
        }
        const catcher = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.5), new THREE.ShadowMaterial({ opacity: .46, depthWrite: false }));
        catcher.rotation.x = -Math.PI / 2;
        catcher.position.y = .0008;
        catcher.receiveShadow = true;
        catcher.renderOrder = -2;
        this.scene.add(catcher);
    }

    async loadLight(url) {
        const data = new Uint16Array(await (await fetch(url)).arrayBuffer());
        const map = new THREE.DataTexture(data, 128, 64, THREE.RGBAFormat, THREE.HalfFloatType);
        map.mapping = THREE.EquirectangularReflectionMapping;
        map.colorSpace = THREE.LinearSRGBColorSpace;
        map.magFilter = map.minFilter = THREE.LinearFilter;
        map.needsUpdate = true;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pmrem.fromEquirectangular(map).texture;
        map.dispose();
        this.invalidate();
    }

    buildCards() {
        this.cardGeometry = cardGeometry();
        const back = this.canvasTexture((canvas) => drawBack(canvas), 512, 716);
        const surface = { roughness: .46, clearcoat: .3, clearcoatRoughness: .28 };
        this.newFront = (map) => new THREE.MeshPhysicalMaterial({ map, ...surface });
        this.newBack = () => new THREE.MeshPhysicalMaterial({ map: back, ...surface });
        this.edge = new THREE.MeshStandardMaterial({ color: 0xe9e3d4, roughness: .8 });
        this.decalPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

        const deck = new THREE.Mesh(new THREE.BoxGeometry(CARD.w * .74, .0185, CARD.h * .74), [this.edge, this.edge, this.newBack(), this.edge, this.edge, this.edge]);
        deck.castShadow = deck.receiveShadow = true;
        this.deck = deck;
        const contact = new THREE.Mesh(this.decalPlane, decal(blurRect, 0x000000, .75));
        contact.scale.set(CARD.w * .92, 1, CARD.h * .9);
        contact.position.y = -.0082;
        contact.renderOrder = -1;
        deck.add(contact);
        this.scene.add(deck);
    }

    canvasTexture(draw, width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        draw(canvas);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        return texture;
    }

    face(id) {
        if (!this.faces.has(id)) this.faces.set(id, this.canvasTexture((canvas) => drawFace(canvas, id), 512, 716));
        return this.faces.get(id);
    }

    buildChips() {
        const geometry = chipGeometry();
        this.chips = {};
        for (const denom of DENOMS) {
            const material = new THREE.MeshStandardMaterial({ map: this.canvasTexture((canvas) => drawChip(canvas, denom), 512, 576), roughness: .52 });
            const mesh = new THREE.InstancedMesh(geometry, material, MAX_CHIPS);
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            mesh.count = 0;
            this.chips[denom] = mesh;
            this.scene.add(mesh);
        }
        this.contacts = new THREE.InstancedMesh(this.decalPlane, decal(blurDisc, 0x000000, .62), 80);
        this.contacts.frustumCulled = false;
        this.contacts.renderOrder = -1;
        this.scene.add(this.contacts);

        this.button = new THREE.Mesh(chipGeometry(.021, .007), new THREE.MeshPhysicalMaterial({
            map: this.canvasTexture(drawDealer, 512, 576), roughness: .3, clearcoat: .6, clearcoatRoughness: .1
        }));
        this.button.castShadow = true;
        this.button.visible = false;
        this.scene.add(this.button);
    }

    // --- Enquadramento ----------------------------------------------------

    /** O CSS posiciona a sala; a câmera copia o recorte exato que ele fez. */
    resize() {
        const stage = this.stage.getBoundingClientRect();
        const plate = this.plate.getBoundingClientRect();
        if (!stage.width || !plate.width) return;
        const name = getComputedStyle(this.stage).getPropertyValue('--room').trim() || 'wide';
        const room = ROOM[name];
        const changed = name !== this.name;
        this.name = name;
        this.places = PLACES[name];
        this.camera.fov = room.fov;
        this.camera.aspect = plate.width / plate.height;
        this.camera.position.copy(at(...room.eye));
        this.camera.lookAt(at(...room.target));
        this.camera.setViewOffset(plate.width, plate.height, stage.left - plate.left, stage.top - plate.top, stage.width, stage.height);
        this.camera.updateMatrixWorld();
        this.view = { w: stage.width, h: stage.height };
        this.setResolution();
        if (changed) this.replace();
        this.invalidate();
    }

    setResolution() {
        const { w, h } = this.view;
        const budget = Math.sqrt((this.lowEnd ? 3e6 : 5.6e6) / (w * h));
        this.renderer.setPixelRatio(Math.max(MIN_PIXEL_RATIO, Math.min(devicePixelRatio, 3, budget) * this.quality));
        this.renderer.setSize(w, h, false);
    }

    place(seat) {
        return seat === 0 ? this.places.hero : this.places.rivals[this.count][seat - 1];
    }

    /** Troca paisagem ↔ retrato: recoloca tudo sem animar. */
    replace() {
        for (const card of this.cards) this.apply(card, this.pose(card));
        const [x, y] = this.places.deck;
        this.deck.position.copy(at(x, y, .0095));
        this.deck.rotation.y = .16;
        if (this.button.visible) this.button.position.copy(at(...this.place(this.dealer).button, .0042));
        this.drawChips();
    }

    // --- Quadros ----------------------------------------------------------

    invalidate() {
        if (!this.pending) this.pending = requestAnimationFrame(this.frame);
    }

    frame(now) {
        this.pending = 0;
        const gap = now - (this.last || now);
        this.last = now;
        for (const tween of [...this.tweens]) tween(now);
        if (this.chipsDirty || this.flights.length) this.drawChips();
        this.renderer.render(this.scene, this.camera);
        if (this.tweens.size) {
            this.watchSpeed(gap);
            this.invalidate();
        } else this.last = 0;
    }

    /** Aparelho lento durante a animação: baixa a resolução, uma etapa por vez. */
    watchSpeed(gap) {
        if (!gap || gap > 200) return;
        this.average = lerp(this.average ?? gap, gap, .08);
        this.samples = (this.samples || 0) + 1;
        if (this.samples > 40 && this.average > 26 && this.quality > MIN_PIXEL_RATIO) {
            this.quality = Math.max(MIN_PIXEL_RATIO, this.quality - .2);
            this.samples = 0;
            this.average = undefined;
            this.setResolution();
        }
    }

    /** Interpola números de `target`. Resolve quando termina. */
    tween(target, to, { ms = 360, delay = 0, ease = EASE.out, step } = {}) {
        if (calm.matches || document.hidden) {
            Object.assign(target, to);
            step?.(1);
            this.invalidate();
            return Promise.resolve();
        }
        return new Promise((resolve) => {
            let from;
            let start;
            const span = ms / this.speed;
            const run = (now) => {
                start ??= now + delay / this.speed;
                if (now < start) return;
                from ??= Object.fromEntries(Object.keys(to).map((key) => [key, target[key]]));
                const t = Math.min(1, (now - start) / span);
                const e = ease(t);
                for (const key in to) target[key] = lerp(from[key], to[key], e);
                step?.(t);
                if (t < 1) return;
                this.tweens.delete(run);
                resolve();
            };
            this.tweens.add(run);
            this.invalidate();
        });
    }

    // --- Cartas -----------------------------------------------------------

    /** Pose de repouso conforme o papel da carta: mesa, mão, rival ou aberta. */
    pose({ role, seat, slot, id, shown }) {
        const p = this.places;
        const pitch = CARD.w + CARD.gap;
        if (role === 'board') return { x: (slot - 2) * pitch, y: ROOM[this.name].board, z: 0, yaw: jitter(slot, 3) * .8, tilt: 0, flip: 0, scale: 1 };
        const side = slot ? 1 : -1;
        const place = this.place(seat);
        if (role === 'hero') {
            const { scale, tilt, cards: [x, y] } = p.hero;
            return { x: x + side * CARD.w * scale * .505, y: y - slot * .003, z: .002 + slot * .0012, yaw: -side * 2.4, tilt, flip: 0, scale };
        }
        const [x, y] = shown ? place.show : place.cards;
        const scale = shown ? p.showScale : p.rivalScale;
        const yaw = shown ? 0 : place.yaw;
        const gap = CARD.w * scale * (shown ? .51 : .34);
        return {
            x: x + side * gap * Math.cos(yaw * RAD), y: y - side * gap * Math.sin(yaw * RAD),
            z: slot * .0014, yaw: -yaw - side * (shown ? 1.5 : 5), tilt: shown ? 12 : 0, flip: shown && id ? 0 : 1, scale
        };
    }

    apply(card, values) {
        Object.assign(card.at, values);
        const { x, y, z, yaw, tilt, flip, scale, dim, glow } = card.at;
        const { mesh, contact, halo } = card;
        mesh.position.copy(at(x, y, .0012 + z + Math.sin(tilt * RAD) * CARD.h / 2 * scale));
        mesh.rotation.set((tilt - 90) * RAD, yaw * RAD, 0, 'YXZ');
        mesh.rotateY(flip * Math.PI);
        mesh.scale.setScalar(scale);
        const shade = 1 - dim * .68;
        mesh.material[0].color.setScalar(shade);
        mesh.material[1].color.setScalar(shade);
        const spread = 1.06 + z * 3 + tilt * .002;
        contact.position.copy(at(x, y - tilt * .0002, .0009));
        contact.rotation.y = yaw * RAD;
        contact.scale.set(CARD.w * scale * spread, 1, CARD.h * scale * spread * Math.cos(tilt * RAD));
        contact.material.opacity = .4 / (1 + z * 38);
        halo.visible = glow > .01;
        halo.position.copy(mesh.position).add(at(0, 0, -.0012));
        halo.rotation.set(tilt * RAD, yaw * RAD, 0, 'YXZ');
        halo.scale.set(CARD.w * scale * 1.3, 1, CARD.h * scale * 1.22);
        halo.material.opacity = glow * .95;
    }

    addCard(role, seat, slot, id) {
        const mesh = new THREE.Mesh(this.cardGeometry, [this.newFront(id ? this.face(id) : null), this.newBack(), this.edge]);
        mesh.castShadow = mesh.receiveShadow = true;
        const contact = new THREE.Mesh(this.decalPlane, decal(blurRect, 0x000000, .6));
        const halo = new THREE.Mesh(this.decalPlane, decal(blurRect, 0xffc24d, 0));
        contact.renderOrder = -1;
        halo.renderOrder = 1;
        const card = { role, seat, slot, id, mesh, contact, halo, at: { dim: 0, glow: 0 } };
        const [x, y] = this.places.deck;
        this.apply(card, { x, y, z: .02, yaw: 10, tilt: 0, flip: 1, scale: .74 });
        this.scene.add(contact, halo, mesh);
        this.cards.push(card);
        return card;
    }

    removeCard(card) {
        this.scene.remove(card.mesh, card.contact, card.halo);
        card.mesh.material[0].dispose();
        card.mesh.material[1].dispose();
        card.contact.material.dispose();
        card.halo.material.dispose();
        this.cards = this.cards.filter((c) => c !== card);
    }

    /** Leva a carta até a pose, com um arco e a virada no meio do caminho. */
    move(card, to, { lift = .06, ...options } = {}) {
        const target = { ...card.at };
        const base = { z0: card.at.z, z1: to.z ?? card.at.z };
        return this.tween(target, to, {
            ...options,
            step: (t) => {
                const flight = { ...target, z: lerp(base.z0, base.z1, t) + Math.sin(t * Math.PI) * lift };
                this.apply(card, t < 1 ? flight : { ...target, z: base.z1 });
            }
        });
    }

    find(role, seat) {
        return this.cards.filter((c) => c.role === role && (seat === undefined || c.seat === seat));
    }

    /** Distribui as duas cartas de cada assento, uma rodada por vez. */
    async deal(seats, heroCards, onCard) {
        const moves = [];
        let turn = 0;
        for (let slot = 0; slot < 2; slot++) {
            for (const seat of seats) {
                const card = seat === 0 ? this.addCard('hero', 0, slot, heroCards[slot]) : this.addCard('rival', seat, slot, null);
                const delay = turn++ * 95;
                if (onCard) setTimeout(onCard, delay / this.speed);
                moves.push(this.move(card, this.pose(card), { ms: 430, delay, lift: seat === 0 ? .12 : .05 }));
            }
        }
        await Promise.all(moves);
    }

    async dealBoard(ids, first, onCard) {
        await Promise.all(ids.map((id, i) => {
            const card = this.addCard('board', undefined, first + i, id);
            const delay = i * 210;
            if (onCard) setTimeout(onCard, delay / this.speed);
            return this.move(card, this.pose(card), { ms: 560, delay, lift: .085, ease: EASE.inOut });
        }));
    }

    async reveal(seat, ids) {
        await Promise.all(this.find('rival', seat).map((card) => {
            card.id = ids[card.slot];
            card.shown = true;
            card.mesh.material[0].map = this.face(card.id);
            card.mesh.material[0].needsUpdate = true;
            return this.move(card, this.pose(card), { ms: 520, delay: card.slot * 80, lift: .09, ease: EASE.inOut });
        }));
    }

    /** Desistência: rival devolve as cartas ao baralho; as do jogador apagam. */
    async fold(seat) {
        if (seat === 0) {
            await Promise.all(this.find('hero').map((card) => this.move(card, { dim: 1, tilt: 4 }, { ms: 380, lift: 0 })));
            return;
        }
        const [x, y] = this.places.deck;
        await Promise.all(this.find('rival', seat).map((card) =>
            this.move(card, { x, y, yaw: 30 + card.slot * 24, scale: .7 }, { ms: 420, delay: card.slot * 40, lift: .03 }).then(() => this.removeCard(card))));
    }

    /** Acende as cinco cartas que ganharam e escurece as outras abertas. */
    highlight(best) {
        for (const card of this.cards) {
            if (!card.id) continue;
            const on = best.has(card.id);
            const pose = this.pose(card);
            this.move(card, { z: pose.z + (on ? .012 : 0), glow: on ? 1 : 0, dim: on ? 0 : .72 }, { ms: 420, lift: 0 });
        }
    }

    async clearCards() {
        const [x, y] = this.places.deck;
        await Promise.all(this.cards.map((card, i) => this.move(card, { x, y, flip: 1, tilt: 0, yaw: 20, scale: .7, glow: 0 }, { ms: 340, delay: i * 14, lift: .03 })));
        for (const card of [...this.cards]) this.removeCard(card);
        for (const [id, texture] of this.faces) {
            texture.dispose();
            this.faces.delete(id);
        }
    }

    // --- Fichas -----------------------------------------------------------

    spot(key) {
        if (key === 'pot') return [...this.places.pot, this.places.chip];
        const [kind, seat] = key.split(':');
        return [...this.place(Number(seat))[kind], seat === '0' ? this.places.chip : this.places.rivalChip];
    }

    setPile(key, amount) {
        const kind = key.split(':')[0];
        this.piles.set(key, amount > 0 ? this.arrange(chipsFor(amount, PILE[kind]), kind, key.length + (Number(key.split(':')[1]) || 0) * 7) : []);
        this.chipsDirty = true;
        this.invalidate();
    }

    /** Colunas por valor, em colmeia; apostas formam uma ou duas colunas. */
    arrange(chips, kind, salt) {
        const columns = [];
        if (kind === 'bet') {
            for (let i = 0; i < chips.length; i += COLUMN.bet) columns.push(chips.slice(i, i + COLUMN.bet));
        } else {
            for (const denom of DENOMS) {
                const same = chips.filter((d) => d === denom);
                for (let i = 0; i < same.length; i += COLUMN[kind]) columns.push(same.slice(i, i + COLUMN[kind]));
            }
            columns.sort((a, b) => b.length - a.length);
        }
        const step = CHIP.r * 2.07;
        // Pote em fila, para caber entre a mesa e a mão; pilhas em colmeia.
        const cells = kind === 'stack' ? [[0, 0], [1, 0], [.5, -.87], [-.5, -.87], [1.5, -.87], [-1, 0]]
            : [[0, 0], [1, 0], [-1, 0], [2, 0], [-2, 0], [3, 0]];
        const shift = columns.length === 1 ? 0 : kind === 'stack' ? -.5 : columns.length % 2 ? 0 : -.5;
        return columns.flatMap((column, c) => {
            const [cx, cy] = cells[c % cells.length];
            return column.map((denom, i) => ({
                denom, base: i === 0,
                x: (cx + shift) * step + jitter(i + c * 9, salt) * .0011,
                y: cy * step + jitter(i + c * 9, salt + 1) * .0011,
                z: CHIP.h / 2 + i * CHIP.h,
                turn: jitter(i + c * 9, salt + 2) * Math.PI
            }));
        });
    }

    drawChips() {
        this.chipsDirty = false;
        const matrix = new THREE.Matrix4();
        const turn = new THREE.Quaternion();
        const tip = new THREE.Quaternion();
        const up = new THREE.Vector3(0, 1, 0);
        const axis = new THREE.Vector3(1, 0, 0);
        const scale = new THREE.Vector3();
        const count = Object.fromEntries(DENOMS.map((d) => [d, 0]));
        let shadows = 0;
        const put = (denom, position, size, angle, lean = 0) => {
            if (count[denom] >= MAX_CHIPS) return;
            turn.setFromAxisAngle(up, angle);
            if (lean) turn.multiply(tip.setFromAxisAngle(axis, lean));
            this.chips[denom].setMatrixAt(count[denom]++, matrix.compose(position, turn, scale.setScalar(size)));
        };
        for (const [key, chips] of this.piles) {
            const [x, y, k] = this.spot(key);
            for (const chip of chips) {
                put(chip.denom, at(x + chip.x * k, y + chip.y * k, .0012 + chip.z * k), k, chip.turn);
                if (!chip.base || shadows >= 80) continue;
                const size = CHIP.r * 2.7 * k;
                this.contacts.setMatrixAt(shadows++, matrix.makeScale(size, 1, size).setPosition(at(x + chip.x * k, y + chip.y * k, .0009)));
            }
        }
        for (const f of this.flights) put(f.denom, at(f.x, f.y, f.z), f.size, f.turn, f.lean);
        for (const denom of DENOMS) {
            this.chips[denom].count = count[denom];
            this.chips[denom].instanceMatrix.needsUpdate = true;
        }
        this.contacts.count = shadows;
        this.contacts.instanceMatrix.needsUpdate = true;
    }

    /**
     * Leva `amount` de uma pilha a outra. Quem chama informa quanto fica em cada
     * ponta: a origem baixa na saída e o destino sobe quando as fichas chegam.
     */
    async transfer(from, to, amount, { left = 0, total = amount, delay = 0 } = {}) {
        if (amount <= 0) return;
        const [x0, y0, size] = this.spot(from);
        const [x1, y1, grown] = this.spot(to);
        const chips = chipsFor(amount, 4).slice(0, 7);
        this.setPile(from, left);
        const own = chips.map((denom, i) => ({ denom, size, x: x0, y: y0, z: CHIP.h * (i + 1), turn: jitter(i, 5) * 3, lean: 0 }));
        this.flights.push(...own);
        await Promise.all(own.map((flight, i) => {
            const goal = { x: x1 + jitter(i, 8) * .008, y: y1 + jitter(i, 9) * .008, turn: flight.turn + 2.4, size: grown };
            const z = CHIP.h * (i + .7);
            return this.tween(flight, goal, {
                ms: 400, delay: delay + i * 38,
                step: (t) => {
                    flight.z = z + Math.sin(t * Math.PI) * .055;
                    flight.lean = Math.sin(t * Math.PI) * .5 * jitter(i, 11);
                }
            });
        }));
        this.flights = this.flights.filter((f) => !own.includes(f));
        this.setPile(to, total);
    }

    setDealer(seat) {
        const goal = at(...this.place(seat).button, .0042);
        this.dealer = seat;
        if (!this.button.visible) {
            this.button.visible = true;
            this.button.position.copy(goal);
            this.invalidate();
            return;
        }
        this.tween(this.button.position, { x: goal.x, z: goal.z }, { ms: 520, ease: EASE.inOut });
    }

    /** Mesa de abertura: um royal flush pronto, sem animação. */
    showcase() {
        this.reset(3);
        const show = (role, seat, slot, id) => {
            const card = this.addCard(role, seat, slot, id);
            this.apply(card, this.pose(card));
        };
        ['Qh', 'Jh', 'Th', '7s', '2c'].forEach((id, i) => show('board', undefined, i, id));
        ['Ah', 'Kh'].forEach((id, i) => show('hero', 0, i, id));
        for (const seat of [1, 2, 3]) for (const slot of [0, 1]) show('rival', seat, slot, null);
        [1000, 640, 1380, 820].forEach((amount, seat) => this.setPile(`stack:${seat}`, amount));
        this.setPile('pot', 385);
        this.setDealer(2);
    }

    /** Mesa vazia para `count` rivais. */
    reset(count) {
        this.tweens.clear();
        for (const card of [...this.cards]) this.removeCard(card);
        this.flights.length = 0;
        this.piles.clear();
        this.count = count;
        this.button.visible = false;
        this.chipsDirty = true;
        this.invalidate();
    }
}
