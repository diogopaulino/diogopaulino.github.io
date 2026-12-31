/**
 * Porta do motorista quando alguém entra ou sai de um carro.
 *
 * A frota inteira é um lote só, com a porta pintada na lataria. No carro da cena o shader troca
 * esse trecho pelo vão escuro e aqui entra uma folha de verdade, presa à dobradiça dianteira:
 * chapa na cor do carro, forro, maçaneta, retrovisor, moldura e vidro. Abre até 66°.
 * O vão vai de z = 0,72 (dobradiça) a −0,40 e de 0,12 m acima da soleira até a linha do teto.
 */
import * as THREE from 'three';
import { P } from './props.js';
import { twoWheels } from './frota.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const HINGE = 0.72;
export const LATCH = -0.4;
const OPEN = 1.15;

function leaf(L, W, ground, belt, roof) {
    const depth = HINGE - LATCH;
    const low = ground + 0.12;
    const mid = -depth / 2;
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.26, metalness: 0.3 });
    const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1a2a30, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    // Chapa com a barriga da lateral: três faixas em alturas diferentes.
    const shell = [];
    const bands = [[low, 0.36, -0.035], [low + 0.3, 0.34, 0.012], [belt - 0.2, 0.22, -0.004]];
    for (const [y, h, out] of bands) shell.push(new THREE.BoxGeometry(0.05, Math.min(h, belt - y), depth).translate(out, y + Math.min(h, belt - y) / 2, mid));
    const body = new THREE.Mesh(mergeGeometries(shell), paint);
    const slant = Math.atan2(0.46, roof - belt - 0.06);
    const post = Math.hypot(0.46, roof - belt - 0.06);
    const inside = new THREE.Mesh(mergeGeometries([
        P.box(0.05, belt - low - 0.08, depth - 0.08, -0.055, (belt + low) / 2, mid, 0x23262a),
        P.box(0.05, 0.05, depth * 0.55, -0.1, belt - 0.24, mid - 0.05, 0x101214),
        P.box(0.03, 0.03, 0.16, -0.1, belt - 0.13, mid + 0.2, 0xa9adb0),
        P.box(0.03, 0.035, 0.17, 0.045, belt - 0.12, -depth + 0.17, 0xb9bdc0),
        P.box(0.035, 0.045, depth, 0, belt, mid, 0x0c0e10),
        P.box(0.035, 0.04, depth - 0.5, 0, roof - 0.07, -depth + (depth - 0.5) / 2, 0x0c0e10),
        P.box(0.035, roof - belt - 0.05, 0.05, 0, (roof + belt) / 2 - 0.04, -depth + 0.03, 0x0c0e10),
        P.box(0.035, post, 0.045, 0, (roof + belt) / 2 - 0.03, -0.25, 0x0c0e10, -slant),
        P.box(0.17, 0.12, 0.08, 0.11, belt + 0.06, -0.14, 0x15181b)
    ]), trim);
    const shape = new THREE.Shape([[-0.04, belt], [-depth + 0.03, belt], [-depth + 0.03, roof - 0.08], [-0.5, roof - 0.08]].map(([z, y]) => new THREE.Vector2(-z, y)));
    const pane = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateY(Math.PI / 2), glass);
    // Acima da linha de cintura a cabine se fecha: a moldura inclina junto.
    for (const { geometry } of [inside, pane]) {
        const { position } = geometry.attributes;
        for (let i = 0; i < position.count; i++) {
            const up = (position.getY(i) - belt) / (roof - belt);
            if (up > 0) position.setX(i, position.getX(i) - 0.13 * W * Math.sqrt(up));
        }
        geometry.computeVertexNormals();
    }
    const root = new THREE.Group();
    root.add(body, inside, pane);
    body.castShadow = inside.castShadow = true;
    root.visible = false;
    root.userData = { paint, pane, x: W / 2 - 0.03 };
    return root;
}

export class Porta {
    constructor(scene, kinds) {
        this.car = null;
        this.side = 1;
        this.open = 0;
        // Lido pelo shader da frota: centro do carro da cena e lado do vão (0 = nenhum).
        this.uniform = { value: new THREE.Vector4(0, 0, 0, 0) };
        this.kinds = kinds;
        this.leaves = [];
        this.scene = scene;
    }

    update(attitude) {
        for (const l of this.leaves) if (l) l.visible = false;
        const c = this.car;
        const wide = c && c.kind !== 3 && !twoWheels(c) && this.open > 0.004;
        this.uniform.value.w = wide ? this.side : 0;
        if (!wide) return;
        this.uniform.value.set(c.x, c.y, c.z, this.side);
        const k = this.kinds[c.kind];
        const l = this.leaves[c.kind] ??= leaf(k.L, k.W, k.ground, k.belt, k.roof);
        if (!l.parent) this.scene.add(l);
        l.userData.pane.scale.setScalar(k.open ? 0 : 1);
        l.visible = true;
        // Na porta direita a folha é espelhada.
        l.scale.x = this.side;
        l.quaternion.copy(attitude);
        l.position.set(this.side * l.userData.x, 0, HINGE).applyQuaternion(attitude);
        l.position.x += c.x;
        l.position.y += c.y;
        l.position.z += c.z;
        l.rotateY(-this.side * OPEN * this.open);
        l.userData.paint.color.copy(c.tint);
        l.userData.pane.visible = !c.shattered;
    }
}
