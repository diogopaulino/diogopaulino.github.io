/**
 * Quimera — o personagem: três GLBs encaixados pelo pescoço e pela mão.
 *
 * As peças baixam sob demanda e ficam num cache LRU; quem sai dele é liberado da GPU.
 * Uma troca só aparece depois que a peça nova está pronta, então nunca há corpo sem cabeça.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SLOTS, KIT_BY_ID, COLOR_BY_ID, pieceUrl } from './config.js?v=7';

const POP = 0.34;                 // s do assentamento da peça nova
const HEAD_YAW = 0.34;            // rad: até onde a cabeça segue o olhar
const HEAD_PITCH = 0.14;
const FABRIC = 0.68;              // tecido reflete menos que a amostra de cor da tela
const MAPS = ['map', 'normalMap', 'roughnessMap'];

const loader = new GLTFLoader();

/** Tinta das roupas, comum a todas as peças: cor e quanto dela aparece (0 = textura original). */
const paint = { uTint: { value: new THREE.Color(0x1f56c4) }, uTintAmount: { value: 0 } };

/**
 * Tinge só o tecido marcado na máscara, guardando dobras, costuras e desgaste:
 *   cor final = tinta × (luminância do pixel / luminância média do tecido)
 * O GLB leva a máscara no canal de emissão e a média em emissiveFactor.r.
 */
function dye(m) {
    const mask = m.emissiveMap;
    if (!mask) return;
    const mean = m.emissive.r;
    m.emissiveMap = null;
    m.emissive.set(0);
    mask.colorSpace = THREE.NoColorSpace;
    m.userData.mask = mask;
    m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, paint, { uMask: { value: mask }, uMean: { value: mean } });
        shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', 'uniform sampler2D uMask;\nuniform vec3 uTint;\nuniform float uTintAmount;\nuniform float uMean;\nvoid main() {')
            .replace('#include <map_fragment>', `#include <map_fragment>
    {
        float shade = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / uMean;
        vec3 dyed = min(uTint * min(shade, 2.6), vec3(0.92));
        diffuseColor.rgb = mix(diffuseColor.rgb, dyed, texture2D(uMask, vMapUv).r * uTintAmount);
    }`);
    };
    m.customProgramCacheKey = () => 'quimera-dye';
}

/** Ajusta o que o glTF não descreve: recorte de fios e pelos, olhos acesos e nitidez rasante. */
function prepare(root, slot, { coverage, anisotropy }) {
    root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = true;
        o.userData.slot = slot;
        const m = o.material;
        dye(m);
        for (const k of MAPS) if (m[k]) m[k].anisotropy = anisotropy;
        if (m.name.startsWith('pelo_')) {
            m.transparent = false;
            m.depthWrite = true;
            m.side = THREE.DoubleSide;
            m.alphaTest = coverage ? 0.32 : 0.42;
            m.alphaToCoverage = coverage;
            if (m.name.includes('Beard')) m.color.set(0x4a3020);
        } else if (m.name === 'fios') {
            m.color.set(0x1c120c);
            m.roughness = 0.62;
            m.metalness = 0;
        } else if (m.name === 'luz') {
            m.color.set(0x05060a);
            m.emissive.set(0x7f9dff);
            m.emissiveIntensity = 3;
        } else if (m.name === 'chama') {
            m.color.set(0x000000);
            m.emissive.set(0xffa040);
            m.emissiveIntensity = 9;
            o.castShadow = false;
        } else if (m.name === 'cristal') {
            m.color.set(0x0c2f8c);
            m.emissive.set(0x2f7dff);
            m.emissiveIntensity = 1.1;
            m.roughness = 0.08;
        } else if (m.name === 'Lantern_01_glass') {
            m.transparent = true;
            m.opacity = 0.28;
            m.depthWrite = false;
            o.castShadow = false;
        }
    });
    return root;
}

function release(root) {
    root.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const v of [...Object.values(o.material), o.material.userData.mask]) {
            if (!v?.isTexture) continue;
            v.dispose();
            v.source?.data?.close?.();
        }
        o.material.dispose();
    });
}

export class Figure {
    constructor({ stage, coverage, reducedMotion }) {
        this.stage = stage;
        this.root = new THREE.Group();
        this.look = { coverage, anisotropy: Math.min(8, stage.renderer.capabilities.getMaxAnisotropy()) };
        this.keep = stage.tier === 'low' ? 9 : 16;
        this.reducedMotion = reducedMotion;
        this.cache = new Map();
        this.ids = {};
        this.sockets = {};
        this.pop = {};
        this.gaze = new THREE.Vector2();
        this.dye = 0;
        for (const s of SLOTS) {
            this.sockets[s] = new THREE.Group();
            this.root.add(this.sockets[s]);
            this.pop[s] = 1;
        }
    }

    /** Baixa e prepara uma peça (ou devolve a do cache). */
    piece(slot, id) {
        const ref = `${slot}/${id}`;
        let p = this.cache.get(ref);
        if (!p) {
            p = loader.loadAsync(pieceUrl(slot, id)).then(({ scene }) => prepare(scene, slot, this.look));
            p.catch(() => this.cache.delete(ref));
        }
        this.cache.delete(ref);
        this.cache.set(ref, p);
        return p;
    }

    /** Troca as peças que mudaram. Resolve false se uma troca mais nova passou na frente. */
    async wear(ids) {
        const turn = (this.turn = {});
        const change = SLOTS.filter((s) => ids[s] !== this.ids[s]);
        const got = await Promise.all(change.map((s) => this.piece(s, ids[s])));
        if (turn !== this.turn) return false;
        change.forEach((s, i) => {
            this.sockets[s].clear();
            this.sockets[s].add(got[i]);
            this.ids[s] = ids[s];
            this.pop[s] = this.reducedMotion ? 1 : 0;
        });
        this.ids.color = ids.color;
        const { hex } = COLOR_BY_ID[ids.color];
        // saindo do original, a tinta já entra na cor certa; entre cores, passa de uma para a outra
        if (hex !== null) {
            this.tint = new THREE.Color(hex).multiplyScalar(FABRIC);
            if (!paint.uTintAmount.value) paint.uTint.value.copy(this.tint);
        }
        this.dye = hex === null ? 0 : 1;
        const body = KIT_BY_ID[this.ids.body];
        const { floor } = KIT_BY_ID[this.ids.accessory];
        this.sockets.head.position.fromArray(body.neck);
        this.sockets.accessory.position.set(body.hand[0], floor ? 0 : body.hand[1], body.hand[2]);
        this._trim();
        return true;
    }

    _trim() {
        const worn = new Set(SLOTS.map((s) => `${s}/${this.ids[s]}`));
        for (const [ref, p] of this.cache) {
            if (this.cache.size <= this.keep) break;
            if (worn.has(ref)) continue;
            this.cache.delete(ref);
            p.then((root) => { if (!root.parent) release(root); }, () => {});
        }
    }

    /** Termina o assentamento (a foto não pega a peça no meio do caminho). */
    settle() {
        for (const s of SLOTS) this.pop[s] = 1;
        paint.uTintAmount.value = this.dye;
        if (this.tint) paint.uTint.value.copy(this.tint);
        this._pose();
    }

    _pose() {
        for (const s of SLOTS) {
            const k = 1 - (1 - this.pop[s]) ** 3;
            if (s === 'body') this.sockets[s].scale.set(1, 0.97 + 0.03 * k, 1);
            else this.sockets[s].scale.setScalar(0.86 + 0.14 * k);
        }
    }

    /** target: ponto no mundo para onde a cabeça se volta. */
    update(dt, t, target) {
        for (const s of SLOTS) this.pop[s] = Math.min(1, this.pop[s] + dt / POP);
        this._pose();
        const mix = this.reducedMotion ? 1 : 1 - Math.exp(-12 * dt);
        const amount = paint.uTintAmount;
        amount.value += (this.dye - amount.value) * mix;
        if (Math.abs(this.dye - amount.value) < 0.003) amount.value = this.dye;
        if (this.tint) paint.uTint.value.lerp(this.tint, mix);
        const head = this.sockets.head;
        const local = this.root.worldToLocal(target.clone()).sub(head.position);
        local.y -= 0.16;
        const yaw = Math.atan2(local.x, local.z);
        // atrás do personagem não há para onde olhar: volta para a frente
        const front = THREE.MathUtils.smoothstep(Math.cos(yaw), -0.35, 0.25);
        const idle = this.reducedMotion ? 0 : 1;
        const x = THREE.MathUtils.clamp(yaw, -HEAD_YAW, HEAD_YAW) * front + Math.sin(t * 0.43) * 0.025 * idle;
        const y = THREE.MathUtils.clamp(-Math.atan2(local.y, Math.hypot(local.x, local.z)), -HEAD_PITCH, HEAD_PITCH) * front + Math.sin(t * 0.9) * 0.008 * idle;
        const k = 1 - Math.exp(-5 * dt);
        this.gaze.x += (x - this.gaze.x) * k;
        this.gaze.y += (y - this.gaze.y) * k;
        head.rotation.set(this.gaze.y, this.gaze.x, 0, 'YXZ');
    }
}
