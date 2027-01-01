/** Semirrígido de apoio, 5,6 m. Casco, defensas, consoles e ferragens ficam
 * numa só malha. As boias compartilham geometria, com uma matriz por onda. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { poseHuman } from '../../shared/gfx/human.js';
import { P, signTexture } from './props.js';
import { person } from './people.js';
import { createAvatarHuman } from './avatars.js';
import { GATES } from './navegacao.js';

const ORANGE = 0xf26021, INK = 0x182736, WHITE = 0xf5f0de, STEEL = 0x95a6af;
const half = Math.PI / 2;
const torus = (x, y, z, r, width, color, rx = 0) =>
    P.geo(new THREE.TorusGeometry(r, width, 8, 24).rotateX(rx).translate(x, y, z), color);
const box = (x, y, z, w, h, d, r, color) =>
    P.geo(new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z), color);

function hull() {
    const skin = [[1, .24, -2.12], [1, .24, -.3], [.97, .27, 1.3], [.8, .37, 2.05],
        [0, .48, 2.42], [-.8, .37, 2.05], [-.97, .27, 1.3], [-1, .24, -.3], [-1, .24, -2.12]];
    const out = [
        box(0, .01, -.15, 1.87, .52, 4.28, .22, INK),
        box(0, .245, -.18, 1.81, .12, 4, .05, 0xb6c5c1),
        P.tube(skin, .31, ORANGE, 18),
        P.tube(skin.map(([x, y, z]) => [x * 1.29, y, z * (z > 1 ? 1.106 : 1)]), .045, INK),
        box(0, .45, 1.58, 1.37, .36, .6, .08, WHITE),
        box(0, .44, -1.38, 1.55, .34, .48, .05, INK),
        box(0, .652, -1.38, 1.55, .14, .52, .06, 0xc0c6bd),
        box(0, .78, .55, .78, 1.02, .57, .07, WHITE),
        box(0, 1.17, .24, .69, .28, .13, .04, INK),
        P.box(.27, .145, .02, .16, 1.17, .17, 0x0ebba9),
        torus(0, 1.16, .03, .178, .018, INK, -.35),
        P.cyl(.055, .04, .2, 0, 1.16, .12, STEEL, 10, half),
        P.box(1.48, .38, .1, 0, .33, -1.92, WHITE),
        box(0, .55, -2.32, .56, .69, .73, .17, INK),
        P.box(.52, .1, .73, 0, .5, -2.32, ORANGE),
        P.cyl(.14, .085, .8, 0, -.04, -2.22, INK, 12),
        P.cyl(.012, .025, 1.3, -.38, 1.65, .8, STEEL),
        P.sphere(.055, -.38, 2.32, .8, WHITE),
        torus(.39, .64, 1.61, .23, .052, ORANGE, half),
        P.box(.08, .08, .56, .39, .65, 1.61, WHITE)
    ];
    for (const s of [-1, 1]) {
        out.push(P.sphere(.31, s, .24, -2.12, ORANGE, 1, 1, 1.4),
            P.tube([[s * .34, 1.23, .28], [s * .35, 1.63, .58], [s * .35, 1.28, .8]], .018, STEEL),
            P.tube([[s * .97, .54, -1.83], [s, .61, -1], [s, .55, -.25], [s, .61, .5], [s * .96, .58, 1.33]], .022, WHITE),
            P.sphere(.085, s * .95, .62, 1.25, s === 1 ? 0xdf1010 : 0x08ba69, 1, .68, 1));
        for (const z of [-1.82, -.23, 1.14]) out.push(P.cyl(.318, .318, .131, s * (z > 1 ? .98 : 1), z > 1 ? .27 : .24, z, INK, 18, half));
        for (const z of [-1.03, .55]) out.push(P.cyl(.312, .312, .19, s, .24, z, WHITE, 18, half));
    }
    return P.merge(out);
}

function jacket(color) {
    const parts = [box(0, 0, -.11, .402, .41, .115, .05, color)];
    for (const s of [-1, 1]) {
        parts.push(box(s * .108, 0, .115, .18, .43, .117, .04, color),
            box(s * .115, .146, 0, .135, .155, .27, .05, color),
            P.box(.11, .065, .015, s * .105, .13, .174, WHITE));
    }
    for (const y of [-.04, -.155]) for (const face of [-1, 1]) {
        parts.push(P.box(.4, .041, .026, 0, y, face * .172, INK));
    }
    return new THREE.Mesh(P.merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true }));
}

export class Bote {
    constructor(scene, cast) {
        this.root = new THREE.Group();
        this.root.name = 'Operação na baía';
        scene.add(this.root);
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58 });
        const boat = this.boat = new THREE.Mesh(hull(), mat);
        boat.castShadow = boat.receiveShadow = true;
        this.root.add(boat);
        const label = new THREE.Mesh(new THREE.PlaneGeometry(.44, .172),
            new THREE.MeshBasicMaterial({ map: signTexture(['ORLA 03'], { w: 256, h: 96, bg: '#182736', font: '900 48px Arial' }) }));
        label.position.set(0, .677, -2.69);
        label.rotation.y = Math.PI;
        boat.add(label);
        this.vest = jacket(ORANGE);
        this.crew = [0xffcc27, 0xfc4914].map((color, i) => {
            const avatar = cast?.get(i ? 'h6' : 'm1');
            const h = avatar ? createAvatarHuman(avatar) : person({ detail: 2, skin: i ? 0x905a40 : 0xc38962, female: !i, hair: i ? 0x777676 : 0x251814,
                top: 'tee', topColor: i ? 0x225b87 : 0x196657, bottom: 'shorts', bottomColor: INK, hat: i ? 'cap' : 'none' });
            h.object.frustumCulled = false;
            const vest = jacket(color);
            vest.position.y = .035;
            h.bones.chest.add(vest);
            this.root.add(h.object);
            return h;
        });
        const marker = P.merge([
            P.cyl(.375, .47, .68, 0, .13, 0, ORANGE, 16),
            P.cyl(.43, .446, .12, 0, .045, 0, WHITE, 16),
            P.cyl(.075, .128, 1.05, 0, .925, 0, INK),
            P.cyl(.19, .16, .24, 0, 1.48, 0, 0xffae13, 10)
        ]);
        this.buoys = new THREE.InstancedMesh(marker, mat, GATES.length);
        this.buoys.frustumCulled = false;
        this.root.add(this.buoys);
        this.pose = new THREE.Object3D();
        this.float = {};
        this.root.visible = false;
    }

    steer(app, b, crew, count, free) {
        const { player: p, time: t } = app;
        const { ocean } = app.world;
        this.root.visible = true;
        const f = this.float, tmp = this.pose;
        ocean.floatAt(b.x, b.z, t, b.yaw, 2.1, 1.04, f);
        const turn = b.steer * b.v / 15;
        const roll = f.roll * .7 + turn * .145;
        const pitch = f.pitch * .76 - .005 * b.v;
        this.boat.position.set(b.x, f.y, b.z);
        this.boat.rotation.set(pitch, b.yaw, roll, 'YXZ');
        b.y = f.y + .3;
        if (this.vest.parent !== p.human.bones.chest) p.human.bones.chest.add(this.vest);
        this.vest.position.y = .04;
        p.root.position.set(0, .318, -.48).applyQuaternion(this.boat.quaternion).add(this.boat.position);
        p.root.quaternion.copy(this.boat.quaternion);
        p.tilt.rotation.set(0, 0, 0);
        p.mesh.rotation.set(0, 0, 0);
        poseHuman(p.human, 'idle', t);
        const bones = p.human.bones;
        bones.spine.rotation.x = .17;
        bones.chest.rotation.z = -turn * .12;
        for (const side of ['L', 'R']) {
            bones['arm' + side].rotation.set(-.72 + (side === 'R' ? turn : -turn) * .2, 0, 0);
            bones['fore' + side].rotation.x = -.98;
        }
        for (let i = 0; i < GATES.length; i++) {
            const g = GATES[i];
            ocean.floatAt(g.x, g.z, t, 0, .3, .3, f);
            tmp.position.set(g.x, f.y, g.z);
            tmp.rotation.set(f.pitch, 0, f.roll);
            tmp.updateMatrix();
            this.buoys.setMatrixAt(i, tmp.matrix);
        }
        this.buoys.instanceMatrix.needsUpdate = true;
        this.crew.forEach((h, i) => {
            const q = crew[i];
            h.object.visible = !free;
            if (free) return;
            if (i < count) {
                poseHuman(h, 'sit', t + i);
                h.object.position.set(i ? .4 : -.4, .25, -1.35).applyQuaternion(this.boat.quaternion).add(this.boat.position);
                h.object.quaternion.copy(this.boat.quaternion);
            } else {
                const y = ocean.surfaceAt(q.x, q.z, t, 10);
                h.object.position.set(q.x, y - 1.12, q.z);
                h.object.rotation.set(0, Math.atan2(b.x - q.x, b.z - q.z), 0);
                poseHuman(h, 'wave', 2.6 * t + i);
            }
        });
    }

    hide() {
        this.root.visible = false;
        this.vest.removeFromParent();
    }
}
