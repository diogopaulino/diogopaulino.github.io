import * as THREE from 'three';

const {
  sin,
  cos,
  PI
} = Math;
const TAU = 2 * PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];
const steel = 0x687c92,
  nickel = 0xb6c5c8,
  ink = 0x142337,
  white = 0xe3e5dd;
const brass = 0xd2973c,
  red = 0xe12e1d,
  glass = 0x144a75,
  amber = 0xffb226,
  cyan = 0x69ebff;

// Um lote de triângulos por tipo de acabamento. As normais e os chanfros
// das peças originais são mantidos, sem uma chamada de desenho por parafuso.
function workshop() {
  const batches = new Map();

  function add(geometry, color, finish = 'metal') {
    if (!batches.has(finish)) batches.set(finish, {
      p: [],
      n: [],
      c: [],
      index: []
    });
    const {
      p,
      n,
      c,
      index
    } = batches.get(finish), offset = p.length / 3;
    const {
      position,
      normal
    } = geometry.attributes;
    const colors = geometry.attributes.color;
    const tint = new THREE.Color(color);
    for (let i = 0; i < position.count; i++) {
      p.push(position.getX(i), position.getY(i), position.getZ(i));
      n.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      if (colors) tint.fromBufferAttribute(colors, i);
      c.push(tint.r, tint.g, tint.b);
    }
    if (geometry.index) {
      for (const i of geometry.index.array) index.push(offset + i);
    } else {
      for (let i = 0; i < position.count; i++) index.push(offset + i);
    }
    geometry.dispose();
  }

  function box(color, x, y, z, w, h, d, yaw = 0, finish = 'metal') {
    add(new THREE.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y, z), color, finish);
  }

  function drum(color, x, y, z, r1, r2, h, n = 24, finish = 'metal', axis = 'y') {
    const g = new THREE.CylinderGeometry(r2, r1, h, n);
    if (axis === 'x') g.rotateZ(-PI / 2);
    if (axis === 'z') g.rotateX(PI / 2);
    add(g.translate(x, y, z), color, finish);
  }

  function ring(color, x, y, z, r, t, axis = 'y', finish = 'metal') {
    const g = new THREE.TorusGeometry(r, t, 6, 32);
    if (axis === 'x') g.rotateY(PI / 2);
    if (axis === 'y') g.rotateX(PI / 2);
    add(g.translate(x, y, z), color, finish);
  }

  function rod(color, a, b, r, finish = 'metal') {
    const delta = V(...b).sub(V(...a));
    const middle = V(...a).addScaledVector(delta, .5);
    const g = new THREE.CylinderGeometry(r, r, delta.length(), 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), delta.normalize()));
    add(g.translate(middle.x, middle.y, middle.z), color, finish);
  }

  function ball(color, x, y, z, r, finish = 'metal') {
    add(new THREE.SphereGeometry(r, 12, 8).translate(x, y, z), color, finish);
  }

  function build(name) {
    const group = new THREE.Group();
    group.name = name;
    for (const [finish, {
        p,
        n,
        c,
        index
      }] of batches) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.setIndex(index);
      const settings = {
        metal: {
          metalness: .59,
          roughness: .37
        },
        glaze: {
          metalness: .66,
          roughness: .14
        },
        stone: {
          metalness: .05,
          roughness: .88
        },
      };
      const mat = finish === 'light' ?
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          side: THREE.DoubleSide,
          toneMapped: false
        }) :
        new THREE.MeshStandardMaterial({
          ...settings[finish],
          vertexColors: true,
          side: THREE.DoubleSide
        });
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = finish !== 'light';
      mesh.receiveShadow = finish !== 'light';
      group.add(mesh);
    }
    // O pivô corresponde ao centro da carga, mesmo com a sonda inclinada.
    const center = new THREE.Box3().setFromObject(group).getCenter(V());
    for (const mesh of group.children) mesh.geometry.translate(-center.x, -center.y, -center.z);
    return group;
  }
  return {
    add,
    box,
    drum,
    ring,
    rod,
    ball,
    build
  };
}

function pod({
  box,
  drum,
  ring,
  rod,
  ball
}) {
  drum(white, 0, 0, 0, .422, .422, 1.44, 32, 'stone', 'x');
  for (const s of sides) {
    // Cintas estanques, rebites e alças das duas portas de escape.
    for (const [x, r, w, tint] of [[.498, .43, .024, steel], [.598, .434, .145, red], [.711, .439, .044, ink], [.738, .434,
        .035, nickel]]) {
      drum(tint, s * x, 0, 0, r, r, w, 32, 'metal', 'x');
    }
    drum(white, s * .831, 0, 0, .359 + s * .07, .359 - s * .07, .166, 32, 'stone', 'x');
    drum(steel, s * .926, 0, 0, .277, .277, .042, 20, 'metal', 'x');
    drum(red, s * .951, 0, 0, .22, .22, .036, 20, 'metal', 'x');
    ring(nickel, s * .959, 0, 0, .164, .016, 'x');
    rod(ink, [s * .978, 0, -.112], [s * .978, 0, .112], .023);
    for (let k = 0; k < 10; k++) {
      const a = TAU * k / 10;
      drum(ink, s * .946, .247 * sin(a), .247 * cos(a), .014, .014, .015, 6, 'metal', 'x');
    }
    // Vigias de inspeção opostas, com aro de pressão.
    drum(ink, -.124, 0, s * .398, .257, .257, .081, 32, 'metal', 'z');
    ring(nickel, -.124, 0, s * .435, .223, .02, 'z');
    drum(glass, -.124, 0, s * .443, .207, .207, .018, 32, 'glaze', 'z');
    ring(cyan, -.124, 0, s * .454, .188, .006, 'z', 'light');
    for (let i = 0; i < 3; i++) box(i === 0 ? red : ink, .204 + i * .082, 0, s * .423, .041, .226 - i * .03, .019);
    rod(nickel, [s * .381, .38, 0], [s * .381, .542, 0], .031);
    ball(amber, s * .603, .426, 0, .051, 'light');
    rod(ink, [-.668, -.413, .155 * s], [.668, -.413, .155 * s], .039);
  }
  rod(red, [-.382, .542, 0], [.382, .542, 0], .033);
  rod(steel, [-.604, .39, -.161], [.604, .39, -.161], .027);
  rod(steel, [-.604, .39, .161], [.604, .39, .161], .027);
}

function lighthouse({
  drum,
  ring,
  box,
  ball,
  rod
}) {
  const stone = 0xcdb896,
    patina = 0x357574;
  // Farol octogonal de 22 m. Sapata de arenito, nervuras de cobre,
  // galeria externa, vidros da lanterna e coroa escalonada.
  for (const [h, w, r, tint] of [
    [-10.65, .7, 3.23, ink], [-10.1, .4, 3.19, patina], [-9.83, .16, 3.06, brass],
    [-9.36, .84, 2.93, stone], [-8.88, .17, 2.98, brass], [-8.57, .43, 2.76, patina],
    [-8.26, .16, 2.78, nickel], [4.5, .19, 1.88, brass], [4.87, .58, 2.12, patina],
    [5.21, .14, 2.35, brass], [5.45, .38, 2.49, ink], [5.74, .21, 2.52, stone],
    [6.06, .46, 1.65, patina], [6.41, .24, 1.74, brass], [8.64, .18, 1.78, brass],
    [8.87, .31, 1.89, patina], [9.09, .15, 1.81, brass], [9.38, .44, 1.55, patina],
    [9.69, .19, 1.27, brass], [9.9, .3, 1.01, patina], [10.2, .31, .74, brass],
  ]) drum(tint, 0, h, 0, r, r, w, 8, tint === stone ? 'stone' : 'metal');
  drum(stone, 0, -1.84, 0, 2.59, 1.81, 12.84, 8, 'stone');
  drum(0xfff1a6, 0, 7.52, 0, 1.34, 1.34, 2.1, 24, 'light');
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8,
      b = a + PI / 8,
      x = sin(a),
      z = cos(a);
    rod(patina, [2.58 * x, -8.25, 2.58 * z], [1.81 * x, 4.5, 1.81 * z], .146);
    rod(brass, [2.706 * x, -8.25, 2.706 * z], [1.92 * x, 4.5, 1.92 * z], .045);
    for (let j = 0; j < 3; j++) {
      const h = -5.8 + j * 3.86;
      const r = 2.27 - .056 * (h + 6);
      const wx = sin(b),
        wz = cos(b);
      box(ink, wx * r, h, wz * r, .88, 2.91, .18, b);
      for (const s of sides) {
        box(brass, wx * r + s * wz * .465, h, wz * r - s * wx * .465, .09, 3.17, .256, b);
        box(amber, wx * (r + .112) + s * wz * .181, h, wz * (r + .112) - s * wx * .181, .253, 2.56, .041, b, 'light');
      }
      box(patina, wx * r, h - 1.42, wz * r, 1.18, .204, .47, b);
    }
    drum(ink, x * 1.47, 7.54, z * 1.47, .094, .094, 2.06, 8);
    drum(brass, x * 1.46, 7.54, z * 1.46, .13, .13, 1.23, 8);
    for (const theta of [a, b]) drum(patina, sin(theta) * 2.28, 6.24, cos(theta) * 2.28, .038, .038, 1.03, 8);
    ball(amber, x * 2.28, 6.8, z * 2.28, .122, 'light');
  }
  for (const h of [6.27, 6.74]) ring(brass, 0, h, 0, 2.28, .051);
  for (let i = 0; i < 4; i++) ring(i === 2 ? white : amber, 0, 6.86 + i * .42, 0, 1.365, .061, 'light');
  drum(patina, 0, 10.45, 0, .612, .19, .32, 8);
  ring(brass, 0, 10.68, 0, .245, .074, 'z');
}

function booster({
  add,
  drum,
  ring,
  box
}) {
  const lathe = (tint, profile) => add(new THREE.LatheGeometry(
    profile.map(([z, r]) => new THREE.Vector2(r, z)), 32
  ).rotateX(PI / 2), tint);
  lathe(white, [[-2, .002], [-1.86, .118], [-1.58, .245], [-1.26, .318], [-.98, .339], [1.21, .339], [1.34, .263], [1.36,
    0]]);
  for (const [z, r, w, tint] of [[-1.24, .325, .072, red], [-.84, .346, .24, red], [-.68, .35, .039, ink],
    [-.36, .35, .034, nickel], [.5, .351, .104, steel], [.63, .348, .03, ink], [.98, .35, .31, red], [1.22, .347, .055, ink]
      ]) {
    drum(tint, 0, 0, z, r, r, w, 32, 'metal', 'z');
  }
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2,
      x = sin(a),
      y = cos(a);
    const foil = new THREE.Shape();
    foil.moveTo(.289, .451);
    foil.lineTo(.707, 1.362);
    foil.lineTo(.713, 1.586);
    foil.lineTo(.264, 1.21);
    foil.closePath();
    add(new THREE.ExtrudeGeometry(foil, {
        depth: .048,
        bevelEnabled: false
      })
      .translate(0, 0, -.024).rotateX(PI / 2).rotateZ(PI / 2 - a), i % 2 ? red : ink);
    box(steel, x * .338, y * .338, .044, .06, .06, .774);
    box(cyan, x * .362, y * .362, -.067, .031, .031, .246, 0, 'light');
  }
  lathe(ink, [[1.291, .253], [1.422, .179], [1.509, .159], [1.787, .278], [1.796, .254], [1.577, .157]]);
  ring(brass, 0, 0, 1.769, .273, .018, 'z');
  drum(cyan, 0, 0, 1.735, .171, .226, .114, 32, 'light', 'z');
  drum(0x9affff, 0, 0, 1.887, .192, .031, .218, 32, 'light', 'z');
}

function dish(b, y, r, gold) {
  const {
    add,
    rod,
    ring,
    drum
  } = b;
  const curve = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    curve.push(new THREE.Vector2(r * t, y + r * .30 * t * t));
  }
  add(new THREE.LatheGeometry(curve, 32), gold ? 0xedb343 : nickel, 'glaze');
  ring(gold ? amber : ink, 0, y + r * .3, 0, r, .024 * r, 'y', gold ? 'light' : 'metal');
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4,
      x = sin(a),
      z = cos(a);
    rod(steel, [0, y - .08 * r, 0], [x * r * .61, y + .093 * r, z * r * .61], .018 * r);
    rod(steel, [x * r * .61, y + .093 * r, z * r * .61], [r * x, y + .292 * r, r * z], .015 * r);
    if (i % 2 === 0) rod(gold ? brass : steel, [r * x, y + .3 * r, r * z], [0, y + .847 * r, 0], .016 * r);
  }
  drum(ink, 0, y + .855 * r, 0, .127 * r, .127 * r, .201 * r, 10);
  drum(gold ? amber : cyan, 0, y + .969 * r, 0, .098 * r, .098 * r, .054 * r, 10, 'light');
}

function transmitter(b, type) {
  const {
    drum,
    box,
    rod,
    ring,
    ball
  } = b;
  if (type === 'repair') {
    drum(steel, 0, -1.38, 0, .865, .702, .182, 8);
    drum(ink, 0, -1.245, 0, .635, .635, .151, 8);
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2,
        x = sin(a),
        z = cos(a),
        b = a + PI / 2;
      rod(brass, [x * .5, -1.25, z * .5], [x * .188, .17, z * .188], .051);
      rod(nickel, [x * .5, -1.219, z * .5], [sin(b) * .184, .18, cos(b) * .184], .032);
    }
    drum(steel, 0, .182, 0, .35, .35, .241, 12);
    drum(brass, 0, .338, 0, .42, .42, .127, 12);
    ring(cyan, 0, .364, 0, .414, .028, 'y', 'light');
    dish(b, .42, 1.08, false);
    return;
  }
  const eclipse = type === 'eclipse',
    echo = type === 'echo';
  drum(brass, 0, -.076, 0, .399, .399, .742, 8);
  for (const s of sides) {
    drum(steel, 0, s * .398 - .076, 0, .421, .421, .094, 8);
    rod(white, [s * .211, 0, 0], [s * 1.595, 0, 0], .075);
    // Aletas fotovoltaicas e filetes condutores nos dois lados.
    box(steel, s * 1.088, 0, 0, .988, .787, .056);
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 4; j++) {
        const x = s * (.721 + i * .184),
          y = -.272 + j * .182;
        box((i + j) % 3 ? 0x133969 : 0x205987, x, y, 0, .166, .164, .079, 0, 'glaze');
      }
    }
    box(white, s * 1.06, .385, 0, 1.026, .028, .09);
    box(white, s * 1.06, -.385, 0, 1.026, .028, .09);
    ball(red, s * 1.595, 0, 0, .074, 'light');
    drum(ink, 0, -.055, s * .366, .285, .285, .109, 16, 'metal', 'z');
    drum(echo ? 0x173957 : glass, 0, -.055, s * .425, .228, .228, .033, 16, 'glaze', 'z');
    ring(echo ? amber : cyan, 0, -.055, s * .439, .187, .024, 'z', 'light');
  }
  drum(ink, 0, -.566, 0, .221, .308, .141, 16);
  if (echo) {
    for (const s of sides) {
      rod(nickel, [s * .102, .285, 0], [s * .369, 1.09, 0], .032);
      ball(amber, s * .369, 1.09, 0, .066, 'light');
    }
    for (let i = 0; i < 3; i++) ring(brass, 0, .48 + i * .181, 0, .399 + i * .079, .022);
  } else dish(b, .384, eclipse ? 1.23 : .478, eclipse);
}

function load(b, zone) {
  const {
    drum,
    ring,
    rod,
    box,
    add
  } = b;
  if (zone === 'moon') {
    drum(brass, 0, 0, 0, 1, 1, .246, 32);
    for (const s of sides) {
      drum(glass, 0, s * .133, 0, .888, .888, .044, 32, 'glaze');
      ring(cyan, 0, s * .152, 0, .781, .024, 'y', 'light');
      ring(steel, 0, s * .152, 0, .571, .025);
      ring(amber, 0, s * .177, 0, .362, .021, 'y', 'light');
      drum(brass, 0, s * .142, 0, .204, .204, .139, 12);
    }
  } else {
    const rock = zone === 'etna' ? 0x444350 : 0x908475;
    // Granito com quinas lascadas e superfície irregular.
    const g = new THREE.BoxGeometry(1.97, 1.216, 1.332, 18, 11, 12);
    const p = g.attributes.position;
    const point = V();
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i);
      const {
        x,
        y,
        z
      } = point;
      point.multiplyScalar(.986 + .014 * sin(57 * x + 25 * y - 82 * z) + .013 * cos(63 * z - 26 * y + 45 * x));
      if (point.length() > 1.19) point.setLength(1.19 + .022 * sin(19 * x + 17 * y));
      p.setXYZ(i, point.x, point.y, point.z);
    }
    g.computeVertexNormals();
    add(g, rock, 'stone');
    for (const s of sides) {
      const x = .542 * s;
      for (const t of sides) {
        box(brass, x, .628 * t, 0, .148, .051, 1.373);
        box(brass, x, 0, t * .684, .148, 1.281, .047);
        box(ink, x, .063, t * .72, .214, .193, .061);
        box(nickel, x, .061, t * .761, .131, .091, .026);
      }
      rod(ink, [x, .637, 0], [0, .924, 0], .041);
    }
    ring(brass, 0, 1.012, 0, .116, .038, 'z');
  }
}

function wreck({
  add,
  rod,
  ring,
  drum,
  ball
}) {
  // Motor de rastreio com carenagem rompida e feixes de cabos expostos.
  const sleeve = (color, r, w, z, arc, begin) => {
    const g = new THREE.CylinderGeometry(r, r * .94, w, 32, 1, true, begin, arc);
    add(g.rotateX(PI / 2).translate(0, 0, z), color);
  };
  sleeve(steel, 1.04, 1.44, 0, PI * 1.53, .54);
  sleeve(ink, .94, 1.62, 0, PI * 1.49, .72);
  sleeve(red, 1.075, .164, .578, PI * 1.51, .574);
  ring(ink, 0, 0, -.72, .962, .071, 'z');
  ring(nickel, 0, 0, .767, 1.02, .053, 'z');
  drum(ink, 0, 0, 0, .912, .96, .189, 24, 'metal', 'z');
  drum(steel, 0, 0, .412, .371, .183, 1.049, 20, 'metal', 'z');
  ring(red, 0, 0, .882, .204, .036, 'z');
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12,
      x = sin(a),
      y = cos(a);
    add(new THREE.BoxGeometry(.101, .674, .319).rotateY(.65).translate(0, .624, .41).rotateZ(-a), i % 2 ? steel : nickel);
    if (i < 3) continue;
    rod(brass, [x * .993, y * .993, -.681], [x * 1.067, y * 1.067, .61], .044);
  }
  for (let i = 0; i < 5; i++) {
    const p = [.28 * i - .38, 1.13, .201 * i - .791];
    const q = [p[0] - .24, 1.38 + .131 * sin(i), p[2] + .19];
    rod(i % 2 ? red : ink, [p[0], .61, p[2]], p, .069);
    rod(i % 2 ? red : ink, p, q, .063);
    ball(amber, ...q, .066, 'light');
  }
}

function plasma({
  add
}) {
  // Sucessivas frequências de turbulência afastam as placas de escória.
  // O centro de cada fissura emite mais luz do que a rocha exposta.
  const g = new THREE.IcosahedronGeometry(1, 23);
  const p = g.attributes.position,
    point = V(),
    color = new THREE.Color(),
    colors = [];
  const stops = [0x170e13, 0x36161d, 0x9e1c09, 0xec3607, 0xff7311, 0xffbd24, 0xfff4ac].map(c => new THREE.Color(c));
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i);
    const {
      x,
      y,
      z
    } = point;
    const flow = sin(x * 5 + sin(z * 4 + y * 3)) + cos(y * 7 + cos(z * 5 + x * 4)) + .65 * sin(z * 9 - x * 2);
    const cracks = .32 * sin(x * 23 - y * 9 + flow * 3) + .17 * cos(y * 28 + z * 12 + x * 14);
    const heat = Math.pow(Math.max(0, 1 - Math.abs(flow + cracks) * .64), 2.3);
    const t = THREE.MathUtils.clamp((.11 + .071 * cracks + heat * .93) * 6, 0, 5.999);
    const j = Math.floor(t);
    color.copy(stops[j]).lerp(stops[j + 1], t - j);
    colors.push(color.r, color.g, color.b);
    point.multiplyScalar(1.809 + .098 * flow + .166 * cracks - .102 * heat + .113 * cos(x * 4 + y * 3 + z * 4));
    p.setXYZ(i, point.x, point.y * .826, point.z);
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  add(g, white, 'light');
}

export function makeProp(type, zone = '') {
  const b = workshop();
  switch (type) {
    case 'rescue':
      pod(b);
      break;
    case 'cargo':
      lighthouse(b);
      break;
    case 'rocket':
      booster(b);
      break;
    case 'lift':
      load(b, zone);
      break;
    case 'heat':
      wreck(b);
      break;
    case 'ice':
      plasma(b);
      break;
    case 'scan':
    case 'echo':
    case 'repair':
    case 'eclipse':
      transmitter(b, type);
      break;
  }
  return b.build(type);
}
