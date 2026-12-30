/**
 * Mesa em WebGL: cartas, feijões e sombras sobre o boteco renderizado em Cycles.
 *
 * O boteco é uma imagem (path tracing, tests/blender/truco-locadora). O canvas transparente fica por cima
 * com a mesma câmera e a luz medida no meio da mesa (luz.bin), então a carta cai na madeira com a
 * perspectiva e a sombra certas. Só há quadro novo enquanto algo se mexe.
 *
 * Coordenadas da mesa: x para a direita, y para o fundo, z para cima, em metros, com o tampo em 0.
 */

import * as THREE from '../../shared/vendor/three-0.185.1/build/three.module.min.js';
import { CARD, LAMP, PLACES, ROOM } from './layout.js?v=1';
import { drawFace } from './faces.js?v=1';

const RAD = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const at = (x, y, z = 0) => new THREE.Vector3(x, z, -y);
const lerp = (a, b, t) => a + (b - a) * t;
export const EASE = {
    out: (t) => 1 - (1 - t) ** 3,
    in: (t) => t ** 2.4,
    inOut: (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
};
/** Leva o decalque, que nasce deitado, para o plano da carta. */
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
/** Desalinho estável por posição: nada treme quando a mesa é refeita. */
const jitter = (i, salt) => {
    const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
    return (v - Math.floor(v)) * 2 - 1;
};

/** Carta com cantos redondos e leve arco, em três grupos: frente, verso e borda. */
function cardGeometry() {
    const { w, h, thick } = CARD;
    const r = .0045;
    const rows = [];
    for (let i = 0; i <= 5; i++) rows.push([-h / 2 + r - r * Math.cos(i / 5 * Math.PI / 2), w / 2 - r + r * Math.sin(i / 5 * Math.PI / 2)]);
    for (let i = 1; i < 6; i++) rows.push([lerp(-h / 2 + r, h / 2 - r, i / 6), w / 2]);
    for (let i = 5; i >= 0; i--) rows.push([h / 2 - r + r * Math.cos(i / 5 * Math.PI / 2), w / 2 - r + r * Math.sin(i / 5 * Math.PI / 2)]);
    const cols = 12;
    const pos = [];
    const uv = [];
    const index = [[], [], []];
    const arch = (x, y) => .0013 * (1 - (2 * x / w) ** 2) + .0006 * (y / h);
    for (const side of [1, -1]) {
        for (const [y, half] of rows) {
            for (let c = 0; c <= cols; c++) {
                const x = lerp(-half, half, c / cols);
                pos.push(x, y, arch(x, y) + side * thick / 2);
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

/** Feijão: elipsoide dobrado, com a cova do lado de dentro da curva. */
function beanGeometry() {
    const g = new THREE.SphereGeometry(1, 20, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const dent = z < 0 ? .28 * Math.exp(-(x * x) * 6) : 0;
        p.setXYZ(i, x * .0068, y * .0036, (z * (1 - dent) - .32 * x * x + .12) * .0044);
    }
    g.computeVertexNormals();
    return g;
}

function softRect(size = 128) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 26; i++) {
        const t = i / 25;
        ctx.globalAlpha = .085;
        ctx.beginPath();
        ctx.roundRect(size * .15 * t, size * .12 * t, size * (1 - .3 * t), size * (1 - .24 * t), size * .1);
        ctx.fill();
    }
    return new THREE.CanvasTexture(canvas);
}

export class Table {
    constructor({ stage, room, canvas }) {
        Object.assign(this, { stage, room, canvas });
        this.tweens = new Set();
        this.cards = [];
        this.faces = new Map();
        this.beans = [0, 0];
        this.lowEnd = matchMedia('(pointer: coarse)').matches;
        this.quality = 1;
        this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
        this.renderer.toneMapping = THREE.AgXToneMapping;
        this.renderer.toneMappingExposure = 1.7;
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.scene = new THREE.Scene();
        this.scene.environmentIntensity = 1.1;
        this.camera = new THREE.PerspectiveCamera(40, 1, .1, 6);
        this.soft = softRect();
        this.buildLight();
        this.buildCards();
        this.buildBeans();
        this.frame = this.frame.bind(this);
        canvas.addEventListener('webglcontextrestored', () => this.invalidate());
        this.resize();
    }

    // --- Montagem ---------------------------------------------------------

    /** O pendente vira um anel de focos, para a sombra sair macia como a da lâmpada de verdade. */
    buildLight() {
        const n = this.lowEnd ? 3 : 5;
        this.spots = Array.from({ length: n }, () => {
            const light = new THREE.SpotLight(new THREE.Color().setRGB(...LAMP.color), LAMP.power / n, 3, 60 * RAD, .8, 2);
            light.castShadow = true;
            light.shadow.mapSize.setScalar(this.lowEnd ? 1024 : 2048);
            light.shadow.camera.near = .5;
            light.shadow.camera.far = 1.8;
            light.shadow.radius = 4;
            light.shadow.bias = -.0004;
            light.shadow.normalBias = .0012;
            this.scene.add(light, light.target);
            return light;
        });
        const front = new THREE.DirectionalLight(new THREE.Color().setRGB(1, .88, .74), 1.7);
        front.position.copy(at(-.7, -1.7, 1.5));
        this.scene.add(front);
        this.catcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: .5, depthWrite: false }));
        this.catcher.rotation.x = -Math.PI / 2;
        this.catcher.position.y = .0006;
        this.catcher.receiveShadow = true;
        this.catcher.renderOrder = -2;
        this.scene.add(this.catcher);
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

    async loadBack(url) {
        this.back.map = this.tune(await new THREE.TextureLoader().loadAsync(url));
        this.back.color.setScalar(.8);
        this.back.needsUpdate = true;
        this.invalidate();
    }

    tune(texture) {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        return texture;
    }

    buildCards() {
        const surface = { roughness: .44, clearcoat: .25, clearcoatRoughness: .3 };
        this.geometry = cardGeometry();
        // o AgX lava vermelho e preto sob a luz do bar: a tinta entra mais funda e o papel reflete menos
        const ink = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    float paper = smoothstep(.45, .92, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
    diffuseColor.rgb = mix(diffuseColor.rgb * diffuseColor.rgb * .9, diffuseColor.rgb, paper);`);
        };
        this.newFront = (map) => Object.assign(new THREE.MeshPhysicalMaterial({ map, roughness: .62, clearcoat: .08, clearcoatRoughness: .4, specularIntensity: .45 }), { onBeforeCompile: ink, customProgramCacheKey: () => 'carta' });
        this.back = new THREE.MeshPhysicalMaterial({ color: 0x7d1420, ...surface });
        this.edge = new THREE.MeshStandardMaterial({ color: 0xded6c4, roughness: .8 });
        this.plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
        this.deck = new THREE.Mesh(new THREE.BoxGeometry(CARD.w, .011, CARD.h), [this.edge, this.edge, this.back, this.edge, this.edge, this.edge]);
        this.deck.castShadow = this.deck.receiveShadow = true;
        this.scene.add(this.deck);
    }

    face(id) {
        if (!this.faces.has(id)) {
            const canvas = document.createElement('canvas');
            canvas.width = 512;
            canvas.height = 716;
            drawFace(canvas, id);
            this.faces.set(id, this.tune(new THREE.CanvasTexture(canvas)));
        }
        return this.faces.get(id);
    }

    buildBeans() {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#c79a68';
        ctx.fillRect(0, 0, 256, 128);
        for (let i = 0; i < 70; i++) {
            ctx.strokeStyle = `rgba(${96 + jitter(i, 1) * 20}, 48, 24, ${.35 + jitter(i, 2) * .25})`;
            ctx.lineWidth = 1.5 + jitter(i, 3);
            ctx.beginPath();
            const y = 64 + jitter(i, 4) * 64;
            const x = 128 + jitter(i, 5) * 128;
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + 18, y + jitter(i, 6) * 12, x + 34 + jitter(i, 7) * 20, y + jitter(i, 8) * 10);
            ctx.stroke();
        }
        const material = new THREE.MeshPhysicalMaterial({ map: this.tune(new THREE.CanvasTexture(canvas)), roughness: .38, clearcoat: .35, clearcoatRoughness: .25 });
        this.beanMesh = new THREE.InstancedMesh(beanGeometry(), material, 24);
        this.beanMesh.castShadow = this.beanMesh.receiveShadow = true;
        this.beanMesh.frustumCulled = false;
        this.beanMesh.count = 0;
        this.scene.add(this.beanMesh);
    }

    // --- Enquadramento ----------------------------------------------------

    /** O CSS posiciona a sala; a câmera copia o recorte exato que ele fez. */
    resize() {
        const stage = this.stage.getBoundingClientRect();
        const plate = this.room.getBoundingClientRect();
        if (!stage.width || !plate.width) return;
        this.name = getComputedStyle(this.stage).getPropertyValue('--room').trim() || 'wide';
        const room = ROOM[this.name];
        this.places = PLACES[this.name];
        this.camera.fov = room.fov;
        this.camera.aspect = plate.width / plate.height;
        this.camera.position.copy(at(...room.eye));
        this.camera.lookAt(at(...room.target));
        this.camera.setViewOffset(plate.width, plate.height, stage.left - plate.left, stage.top - plate.top, stage.width, stage.height);
        this.camera.updateMatrixWorld();
        this.view = { w: stage.width, h: stage.height, focal: plate.height / 2 / Math.tan(room.fov * RAD / 2) };
        this.catcher.scale.set(room.a * 2, room.b * 2, 1);
        this.spots.forEach((light, i) => {
            const turn = i / this.spots.length * Math.PI * 2;
            const [x, y, z] = room.lamp;
            light.position.copy(at(x + Math.cos(turn) * .1, y + Math.sin(turn) * .1, z));
            light.target.position.copy(at(x, y));
        });
        this.setResolution();
        for (const card of this.cards) this.apply(card, this.pose(card));
        const [x, y] = this.places.deck;
        this.deck.position.copy(at(x, y, .0055));
        this.deck.rotation.y = .1;
        this.deck.scale.set(this.places.scale, 1, this.places.scale);
        this.drawBeans();
        this.invalidate();
    }

    setResolution() {
        const { w, h } = this.view;
        const budget = Math.sqrt((this.lowEnd ? 2.8e6 : 5.6e6) / (w * h));
        this.renderer.setPixelRatio(Math.max(1, Math.min(devicePixelRatio, 3, budget) * this.quality));
        this.renderer.setSize(w, h, false);
    }

    /** Onde ficam as cartas do jogador, em pixels do palco. Quem manda é a interface. */
    setHand({ x, bottom, height }) {
        this.hand = { x, bottom, height };
        // Tela baixa: as cartas jogadas sobem na mesa até saírem de trás da mão.
        const [seatX, seatY] = this.places.seats[0];
        const edge = seatY - CARD.h / 2 * this.places.scale;
        this.lift = 0;
        while (this.lift < .15 && this.toScreen([seatX, edge + this.lift, 0]).y > bottom - height - 4) this.lift += .01;
        for (const card of this.cards) if (card.role === 'hero' || card.role === 'table') this.apply(card, this.pose(card));
        this.invalidate();
    }

    /** Ponto da mesa → pixels do palco. */
    toScreen(point) {
        const v = at(...point).project(this.camera);
        return { x: (v.x + 1) / 2 * this.view.w, y: (1 - v.y) / 2 * this.view.h };
    }

    // --- Quadros ----------------------------------------------------------

    invalidate() {
        this.pending ||= requestAnimationFrame(this.frame);
    }

    frame(now) {
        this.pending = 0;
        const gap = now - (this.last || now);
        this.last = now;
        for (const tween of [...this.tweens]) tween(now);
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
        if (this.samples > 40 && this.average > 26 && this.quality > .55) {
            this.quality -= .2;
            this.samples = 0;
            this.average = undefined;
            this.setResolution();
        }
    }

    /** Chama `step` de 0 a 1. Resolve no fim, e na hora se a pessoa prefere menos movimento. */
    animate(step, { ms = 360, delay = 0, ease = EASE.out } = {}) {
        if (calm.matches || document.hidden) {
            step(1);
            this.invalidate();
            return Promise.resolve();
        }
        return new Promise((resolve) => {
            let start;
            const run = (now) => {
                start ??= now + delay;
                if (now < start) return;
                const t = Math.min(1, (now - start) / ms);
                step(ease(t), t);
                if (t < 1) return;
                this.tweens.delete(run);
                resolve();
            };
            this.tweens.add(run);
            this.invalidate();
        });
    }

    // --- Cartas -----------------------------------------------------------

    /** Deitada na mesa, girada `yaw` graus; `flip` mostra o verso. */
    flat(x, y, z, yaw, flip = false, scale = this.places.scale) {
        const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, yaw * RAD, 0, 'YXZ'));
        if (flip) quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
        return { pos: at(x, y, z), quat, scale };
    }

    pose({ role, seat, slot, count, hidden, order = 0 }) {
        const p = this.places;
        if (role === 'vira') return this.flat(...p.vira, .0012, 84);
        if (role === 'table') {
            const [x, base, yaw] = p.seats[seat];
            const y = base + (this.lift || 0) * (seat === 2 ? .4 : 1);
            return this.flat(x + jitter(slot * 4 + seat, 1) * .006, y + jitter(slot * 4 + seat, 2) * .006, .0012 + order * .0011, yaw + jitter(slot * 4 + seat, 3) * 7);
        }
        if (role === 'pile') {
            const [x, y] = p.piles[seat];
            return this.flat(x + jitter(slot, 4) * .008, y + jitter(slot, 5) * .008, .001 + order * .0006, 90 + jitter(slot, 6) * 14, true, p.scale * .8);
        }
        if (role === 'rival') return { ...this.flat(...p.hands[seat], 0, true, .9), quat: this.camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)) };
        // Mão do jogador: presa à tela, de frente para a câmera, em leque.
        const { w, h, focal } = this.view;
        const hand = this.hand || { x: w / 2, bottom: h - 70, height: 140 };
        const depth = .6;
        const k = slot - (count - 1) / 2;
        const px = hand.x + k * hand.height * .6;
        const py = hand.bottom - hand.height / 2 + k * k * hand.height * .035;
        const ray = new THREE.Vector3(px / w * 2 - 1, 1 - py / h * 2, .5).unproject(this.camera).sub(this.camera.position).normalize();
        const ahead = this.camera.getWorldDirection(new THREE.Vector3());
        const pos = this.camera.position.clone().addScaledVector(ray, (depth - slot * .004) / ray.dot(ahead));
        const quat = this.camera.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-10 * RAD, 0, -k * 4.5 * RAD)));
        if (hidden) quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
        return { pos, quat, scale: hand.height * depth / (focal * CARD.h) };
    }

    apply(card, { pos, quat, scale }) {
        card.at = { pos: pos.clone(), quat: quat.clone(), scale };
        card.mesh.position.copy(pos);
        card.mesh.quaternion.copy(quat);
        card.mesh.scale.setScalar(scale);
        if (card.role === 'hero') {
            // Na mão, a sombra fica colada atrás da carta e separa uma da outra.
            card.contact.position.copy(pos).addScaledVector(this.camera.getWorldDirection(new THREE.Vector3()), .0015);
            card.contact.quaternion.copy(quat).multiply(FLAT);
            card.contact.material.opacity = .55;
            card.contact.scale.set(CARD.w * scale * 1.16, 1, CARD.h * scale * 1.12);
            return;
        }
        card.contact.position.set(pos.x, .0009, pos.z);
        card.contact.rotation.set(0, 0, 0);
        card.contact.rotation.y = new THREE.Euler().setFromQuaternion(quat, 'YXZ').y;
        const height = Math.max(0, pos.y);
        card.contact.material.opacity = height > .12 ? 0 : .42 / (1 + height * 60);
        card.contact.scale.set(CARD.w * scale * 1.1, 1, CARD.h * scale * 1.1);
    }

    add(role, seat, slot, id, extra = {}) {
        const mesh = new THREE.Mesh(this.geometry, [this.newFront(id ? this.face(id) : null), this.back, this.edge]);
        mesh.castShadow = role !== 'hero';
        mesh.receiveShadow = role !== 'hero';
        const contact = new THREE.Mesh(this.plane, new THREE.MeshBasicMaterial({ alphaMap: this.soft, map: this.soft, color: 0, transparent: true, depthWrite: false, toneMapped: false }));
        contact.renderOrder = -1;
        const card = { role, seat, slot, id, mesh, contact, ...extra };
        const [x, y] = this.places.deck;
        this.apply(card, this.flat(x, y, .013, 6, true));
        this.scene.add(contact, mesh);
        this.cards.push(card);
        return card;
    }

    remove(card) {
        this.scene.remove(card.mesh, card.contact);
        card.mesh.material[0].dispose();
        card.contact.material.dispose();
        this.cards = this.cards.filter((c) => c !== card);
    }

    /** Leva a carta até a pose do papel atual, com um arco e o giro no caminho. */
    move(card, { lift = .07, spin = 0, to = this.pose(card), ...options } = {}) {
        const from = card.at;
        const extra = new THREE.Quaternion();
        const up = new THREE.Vector3(0, 1, 0);
        return this.animate((e, t = e) => {
            const pos = from.pos.clone().lerp(to.pos, e);
            pos.y += Math.sin(t * Math.PI) * lift;
            const quat = from.quat.clone().slerp(to.quat, e);
            if (spin) quat.premultiply(extra.setFromAxisAngle(up, spin * (1 - e)));
            this.apply(card, t < 1 ? { pos, quat, scale: lerp(from.scale, to.scale, e) } : to);
        }, options);
    }

    find(role, seat) {
        return this.cards.filter((c) => c.role === role && (seat === undefined || c.seat === seat));
    }

    /** Dá as cartas em três rodadas. `onCard(seat, n)` avisa quando cada uma chega à mão. */
    async deal(lead, hero, { hidden, onCard }) {
        const moves = [];
        for (let i = 0; i < 12; i++) {
            const seat = (lead + i) % 4;
            const slot = Math.floor(i / 4);
            const card = this.add(seat === 0 ? 'hero' : 'rival', seat, slot, seat === 0 ? hero[slot] : null, { count: 3, hidden });
            moves.push(this.move(card, { ms: 360, delay: i * 85, lift: seat === 0 ? .05 : .03, spin: seat === 0 ? 0 : 1.5 }).then(() => {
                if (seat !== 0) this.remove(card);
                onCard(seat, slot + 1);
            }));
        }
        await Promise.all(moves);
    }

    turnVira(id) {
        return this.move(this.add('vira', null, 0, id), { ms: 520, lift: .07, ease: EASE.inOut });
    }

    /** Carta jogada. A do jogador sai da mão; a dos outros nasce onde a mão deles está. */
    async play(seat, slot, id, order, slam = false) {
        let card = seat === 0 && this.find('hero').find((c) => c.id === id);
        if (card) {
            Object.assign(card, { role: 'table', slot, order });
            card.mesh.castShadow = card.mesh.receiveShadow = true;
            this.find('hero').sort((a, b) => a.slot - b.slot).forEach((c, i, all) => {
                Object.assign(c, { slot: i, count: all.length });
                this.move(c, { ms: 260, lift: 0 });
            });
        } else {
            card = this.add('rival', seat, slot, id);
            this.apply(card, this.pose(card));
            Object.assign(card, { role: 'table', order });
        }
        await this.move(card, slam ? { ms: 300, lift: .16, ease: EASE.in, spin: .3 } : { ms: 380, lift: .06, spin: .5 });
    }

    /** Recolhe a vaza para o lado de quem ganhou; no empate, ela fica de escanteio com a dupla que saiu. */
    async collect(team, n) {
        await Promise.all(this.find('table').map((card, i) => {
            Object.assign(card, { role: 'pile', seat: team, slot: n * 4 + i, order: n * 4 + i });
            return this.move(card, { ms: 420, delay: i * 35, lift: .04, ease: EASE.inOut });
        }));
    }

    dim(keep) {
        for (const card of this.find('table')) card.mesh.material[0].color.setScalar(!keep || card.seat === keep.seat ? 1 : .5);
        this.invalidate();
    }

    async clear() {
        const [x, y] = this.places.deck;
        const cards = [...this.cards];
        await Promise.all(cards.map((card, i) => this.move(card, { to: this.flat(x, y, .013, 6, true), ms: 320, delay: i * 14, lift: .03 }).then(() => this.remove(card))));
        for (const [id, texture] of this.faces) {
            texture.dispose();
            this.faces.delete(id);
        }
    }

    reset() {
        this.tweens.clear();
        for (const card of [...this.cards]) this.remove(card);
        this.invalidate();
    }

    // --- Tentos -----------------------------------------------------------

    /** Um feijão por ponto, em dois montes: o nosso e o deles. */
    setScore(score) {
        const fresh = score.map((n, t) => Math.max(0, n - this.beans[t]));
        this.beans = [...score];
        if (!fresh[0] && !fresh[1]) return this.drawBeans();
        return this.animate((e) => this.drawBeans(fresh, (1 - e) * .12), { ms: 420, ease: EASE.in });
    }

    drawBeans(fresh = [0, 0], height = 0) {
        const matrix = new THREE.Matrix4();
        const quat = new THREE.Quaternion();
        const one = new THREE.Vector3().setScalar(this.places.bean);
        let n = 0;
        this.beans.forEach((count, team) => {
            const [x, y] = this.places.beans[team];
            for (let i = 0; i < count; i++) {
                const col = i % 4;
                const row = Math.floor(i / 4);
                const size = this.places.bean;
                quat.setFromEuler(new THREE.Euler(jitter(i, team + 9) * .25, jitter(i, team + 3) * 3, 0));
                matrix.compose(at(x + (col - 1.5) * .0175 * size + jitter(i, team + 5) * .003, y - row * .0145 * size + jitter(i, team + 7) * .003,
                    .0034 * size + (i >= count - fresh[team] ? height : 0)), quat, one);
                this.beanMesh.setMatrixAt(n++, matrix);
            }
        });
        this.beanMesh.count = n;
        this.beanMesh.instanceMatrix.needsUpdate = true;
        this.invalidate();
    }
}
