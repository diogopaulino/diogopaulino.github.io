/** deck — Convés dos Botes a pé: colisão extraída da malha do navio e câmera presa ao casco, que balança com o mar. */
import * as THREE from 'three';
import { at } from './history.js';

export const DECK_T = at(12, 17, 20);
const Y = 18.38;
const DOOR = 36.9;

export function createDeck(voyage, inside) {
    const portals = [
        { to: 'staircase', p: [7.5, Y, DOOR], r: 1, label: 'Entrada da 1ª classe · Grande Escadaria', spawn: [6.6, 2.9, -3.4, -1.4] },
        { to: 'bridge', p: [8.4, Y, 70], r: 1, label: 'Ponte de comando', spawn: null }
    ];
    const notes = [
        { p: [11.4, Y, DOOR + 22], r: 4, t: 'Botes salva-vidas', b: 'Vinte botes para 1.178 pessoas. Os turcos Welin aguentavam o triplo, mas a lei de 1894 não exigia mais.' },
        { p: [9, Y, 57], r: 5, t: 'Chaminés', b: 'Cada uma sobe 19 metros acima do convés. As três primeiras soltavam fumaça; a quarta servia só à ventilação.' }
    ];
    const ring = new THREE.RingGeometry(.3, .36, 40).rotateX(-Math.PI / 2);
    const dot = new THREE.CircleGeometry(.09, 24).rotateX(-Math.PI / 2);
    const marks = portals.map((portal) => {
        const [x, y, z] = portal.p;
        const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.15, .62), transparent: true, opacity: .55, depthWrite: false });
        const group = new THREE.Group();
        group.add(new THREE.Mesh(ring, mat), new THREE.Mesh(dot, mat));
        group.position.set(x, y + .03, z);
        group.visible = false;
        voyage.ship.group.add(group);
        return { group, mat, portal, x, y, z };
    });
    inside.setOutdoor({ id: 'deck', meta: { spawn: [9.4, Y, DOOR + 2, 0], portals, notes, lamps: [], expo: 1 }, col: voyage.ship.walkMesh(), marks });
    const m = new THREE.Matrix4();
    return {
        show(on) { for (const k of marks) k.group.visible = on; },
        /** Leva a câmera de quem anda (referencial do navio) para o mundo. */
        follow(from, to) {
            from.updateMatrixWorld();
            m.multiplyMatrices(voyage.ship.group.matrixWorld, from.matrixWorld).decompose(to.position, to.quaternion, to.scale);
        }
    };
}
