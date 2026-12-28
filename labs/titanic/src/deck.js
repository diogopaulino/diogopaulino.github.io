/**
 * deck — o navio por fora, a pé: do castelo de proa ao tombadilho.
 *
 * A colisão sai da malha do navio e a câmera fica presa ao casco, que balança com o mar. Tudo no referencial do navio:
 * x positivo a bombordo, y sobre a linha d'água, z = MID − s, com s em metros a partir da proa. yaw 0 olha para a proa.
 */
import * as THREE from 'three';
import { at } from './history.js?v=7';
import { MID } from './ship.js?v=7';

export const DECK_T = at(12, 17, 20);
const Y = 18.38;
const A = 15.5;
const Z = (s) => MID - s;
const DOOR = 97.6;

/** Áreas externas que têm entrada própria no menu: [x, y, s, yaw] de chegada. */
export const OUTDOOR = {
    deck: [9.4, Y, 95.6, 0],
    bow: [2.6, 15, 17.5, .12],
    well: [5.4, 10.5, 47, .4],
    promenade: [12, A, 128, 0],
    aftwell: [-6.4, 10.5, 229, 2.8],
    stern: [-2.9, 13.9, 243.5, 2.95]
};
/** Área em que a pessoa está, pela posição. */
export function areaAt(x, y, z) {
    const s = MID - z;
    if (s < 39.5) return 'bow';
    if (s < 56.5) return y < 12.5 ? 'well' : 'bow';
    if (s > 236.5) return 'stern';
    if (s > 219.5) return 'aftwell';
    return y > 17.4 ? 'deck' : 'promenade';
}

const PORTALS = [
    { to: 'staircase', p: [7.5, Y, DOOR], label: 'Entrada da 1ª classe · Grande Escadaria', spawn: [6.6, 2.9, -3.4, -1.4] },
    { to: 'bridge', p: [8.4, Y, 64.5], label: 'Ponte de comando' },
    { to: 'promenade', p: [11.4, Y, 113], label: 'Escada · Passeio do Convés A' },
    { to: 'deck', p: [11.2, A, 113], label: 'Escada · Convés dos Botes', spawn: [11.2, Y, Z(116), 3.1] },
    { to: 'well', p: [11.6, A, 61.5], label: 'Escada · Poço de proa' },
    { to: 'promenade', p: [9.6, 10.4, 54.6], label: 'Escada · Convés A', spawn: [12, A, Z(65), 3.1] },
    { to: 'bow', p: [8.6, 10.5, 41.4], label: 'Escada · Castelo de proa', spawn: [6, 13.6, Z(36.5), .3] },
    { to: 'well', p: [7.4, 13.7, 37.4], label: 'Escada · Poço de proa', spawn: [7.6, 10.5, Z(44), 3] },
    { to: 'third', p: [-6.4, 10.4, 54.4], label: 'Escotilha · Cabines da 3ª classe' },
    { to: 'aftwell', p: [10.6, A, 206], label: 'Escada · Poço de ré' },
    { to: 'promenade', p: [9.6, 10.4, 222.4], label: 'Escada · Convés A', spawn: [10.6, A, Z(202), 0] },
    { to: 'stern', p: [8.4, 10.4, 235], label: 'Escada · Tombadilho', spawn: [6, 13.6, Z(241), 3.1] },
    { to: 'aftwell', p: [7.6, 13.5, 239.4], label: 'Escada · Poço de ré', spawn: [7.6, 10.5, Z(232), 0] }
];
const NOTES = [
    { p: [11.4, Y, 75.6], r: 4, t: 'Botes salva-vidas', b: 'Vinte botes para 1.178 pessoas. Os turcos Welin aguentavam mais fileiras, mas a lei de 1894 não exigia.' },
    { p: [9, Y, 77.5], r: 5, t: 'Chaminés', b: 'As três primeiras soltavam fumaça. A quarta servia só à ventilação.' },
    { p: [0, 14.8, 12], r: 6, t: 'A ponta da proa', b: 'Área de manobra da tripulação, com âncoras, correntes e cabrestantes.' },
    { p: [0, 10.5, 47.5], r: 6, t: 'Gelo no convés', b: 'Pedaços do iceberg caíram neste poço, na raspada das 23:40. Alguns passageiros brincaram com eles.' },
    { p: [12, A, 90], r: 6, t: 'Passeio coberto', b: 'Passeio da primeira classe. A metade da frente era fechada por janelas, diferença mais visível entre o Titanic e o Olympic.' },
    { p: [0, 10.5, 228], r: 6, t: 'Ao ar livre, na terceira classe', b: 'Os poços de proa e de ré eram o espaço aberto de quem viajava na terceira classe.' },
    { p: [0, 13.9, 254], r: 7, t: 'Quem viu o iceberg passar', b: 'George Rowe estava de serviço aqui na popa e viu o iceberg passar rente ao navio.' }
];

export function createDeck(voyage, inside) {
    const ring = new THREE.RingGeometry(.3, .36, 40).rotateX(-Math.PI / 2);
    const dot = new THREE.CircleGeometry(.09, 24).rotateX(-Math.PI / 2);
    const col = voyage.ship.walkMesh();
    /** Assenta um ponto no piso da malha, que tem a curvatura do casco. */
    const settle = ([x, y, s]) => [x, col.cast(x, y + 1.2, Z(s), 0, -1, 0, 3)?.y ?? y, Z(s)];
    const portals = PORTALS.map((p) => ({ r: 1, spawn: null, ...p, p: settle(p.p) }));
    const notes = NOTES.map((n) => ({ ...n, p: settle(n.p) }));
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
    const start = OUTDOOR.deck;
    inside.setOutdoor({ id: 'deck', meta: { spawn: [start[0], start[1], Z(start[2]), start[3]], portals, notes, lamps: [], expo: 1 }, col, marks });
    const m = new THREE.Matrix4();
    const feet = new THREE.Vector3();
    return {
        show(on) { for (const k of marks) k.group.visible = on; },
        spawn(id) { const [x, y, s, yaw] = OUTDOOR[id]; return [x, y, Z(s), yaw]; },
        /** Quanto o mar já cobriu os pés de quem está em (x, y, z), em metros; negativo se ainda está seco. */
        flooded(x, y, z) { feet.set(x, y, z).applyMatrix4(voyage.ship.group.matrixWorld); return voyage.sea.heightAt(feet.x, feet.z) - feet.y; },
        /** Leva a câmera de quem anda (referencial do navio) para o mundo. */
        follow(from, to) {
            from.updateMatrixWorld();
            m.multiplyMatrices(voyage.ship.group.matrixWorld, from.matrixWorld).decompose(to.position, to.quaternion, to.scale);
        }
    };
}
