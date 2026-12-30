/** Elenco das ruínas e da margem de Amon Hen. */
import * as THREE from 'three';
import { createDetailedHero } from './cast-detail.js?v=45';
import { Batch, slab, trs, turned } from './build.js?v=41';

export function makeBoromir(detail = 2) {
    return createDetailedHero({
        armorScan: 'viking', preset: 'guard', detail, height: 1.85, beard: 'stubble', hairStyle: 'long', hair: 0x65452b,
        tabard: 0x58312c, cape: 'long', capeColor: 0x4a262a, hat: 'none',
        trimColor: 0xaca087, top: 'mail', armor: 'leather', fabricTex: 'fabric_pattern_07'
    });
}

export function makeUruk(world, i, captain = false) {
    const hero = createDetailedHero({
        armorScan: 'viking', warpaint: captain, preset: 'orc', detail: captain ? 2 : world.low ? 1 : 2, seed: 37 + i,
        height: captain ? 2.06 : [1.77, 1.88, 1.83][i % 3], build: captain ? .78 : .43,
        skin: captain ? 0x8a665b : [0x71685e, 0x7c6258, 0x746451][i % 3],
        eyeColor: 0xba9557, lipColor: 0x4a3029, hair: 0x251c17,
        hat: captain || i % 3 === 1 ? 'none' : 'helm', hairStyle: captain ? 'long' : i % 2 ? 'wild' : 'braids',
        top: 'mail', sleeves: 'short', armor: captain ? 'half' : 'leather',
        armorColor: captain ? 0x66635a : 0x584e45, topColor: 0x4c4036,
        hardTex: 'rusty_metal_02', fabricTex: 'fabric_pattern_07', shoes: 'tall',
        shoeColor: 0x453628, bottomColor: 0x45382f, gloves: captain ? 'gauntlet' : 'leather',
        face: { noseW: captain ? 1.12 : .96, tusks: -.45, jaw: .94, earOut: .59, freckles: 1 },
        proportions: { neck: .91, shoulders: captain ? 1.1 : .97, head: 1.03 }
    });
    return hero;
}

/** Espada de gume largo em lâmina martelada, pomo de ferro e empunhadura
 * enrolada. O canal central escurecido destaca o fio durante a preparação. */
export function armCaptain(hero, world) {
    const shape = new THREE.Shape();
    shape.moveTo(-.065, .12);
    shape.lineTo(-.101, .53);
    shape.quadraticCurveTo(-.117, .76, -.036, .94);
    shape.lineTo(.071, 1.06);
    shape.lineTo(.103, .87);
    shape.quadraticCurveTo(.084, .66, .065, .47);
    shape.lineTo(.062, .12);
    shape.closePath();
    const fuller = new THREE.Shape();
    fuller.moveTo(-.027, .17);
    fuller.lineTo(-.045, .55);
    fuller.quadraticCurveTo(-.046, .73, .002, .87);
    fuller.quadraticCurveTo(.035, .72, .029, .56);
    fuller.lineTo(.025, .17);
    fuller.closePath();
    const blade = new Batch();
    blade.add('iron', slab(shape, .031, .009), null, 0xc2bdb0, .52);
    for (const side of [-1, 1]) {
        blade.add('iron', slab(fuller, .006, .002), trs(0, 0, side * .016), 0x837d70, .45);
    }
    const guard = new THREE.Shape();
    guard.moveTo(-.165, .087);
    guard.quadraticCurveTo(-.107, .115, 0, .096);
    guard.quadraticCurveTo(.107, .115, .165, .087);
    guard.quadraticCurveTo(.11, .041, 0, .056);
    guard.quadraticCurveTo(-.11, .041, -.165, .087);
    blade.add('iron', slab(guard, .054, .014), null, 0x8c7b67, .22);
    blade.add('woodDark', turned([[.034, -.15], [.034, -.1], [.042, -.047], [.037, .05]], 16), null, 0x594634, .38);
    for (let i = 0; i < 6; i++) {
        blade.add('woodDark', new THREE.TorusGeometry(.036, .004, 4, 14),
            trs(0, -.123 + .028 * i, 0, 0, 1, Math.PI / 2, .22), 0x8d7e5c, .16);
    }
    blade.add('iron', turned([[.008, -.23], [.048, -.207], [.049, -.179], [.035, -.148]], 14), null, 0x8c7b67, .24);
    const weapon = blade.build({ name: 'Espada do capitão' });
    hero.attach('handR', weapon, { rotation: [0, Math.PI / 2, -.31], order: 'ZYX' });
    world.disposers.push(() => weapon.traverse(mesh => mesh.geometry?.dispose()));
    world.pending.push(hero.equip({ handL: { item: 'shield', load: { height: .97 } } }));
}

/** Cal atravessando a testa e a têmpora. A máscara é pintada nos vértices
 * de pele da geometria articulada, então se move junto com a expressão. */
