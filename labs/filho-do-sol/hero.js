import * as THREE from 'three';

const PI = Math.PI,
  TAU = 2 * PI;
const {
  sin,
  cos,
  abs
} = Math;
const {
  clamp,
  lerp,
  smoothstep
} = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Uma amostra por acabamento. RGB da primeira textura modula o brilho próprio,
// G e B da segunda guardam a rugosidade e a fração metálica. Assim todas as
// peças rígidas ligadas a um mesmo osso usam uma única chamada de desenho.
function palette(solar) {
  const surfaces = [
    // albedo, rugosidade, metal, emissão
    [0x0b1220, .69, .11], // tecido flexível
    [solar ? 0x211b19 : 0x0c1b31, .41, .32], // malha
    [solar ? 0x49372d : 0x143351, .31, .51], // armadura
    [solar ? 0xd27c24 : 0xda993e, .28, .69], // latão
    [solar ? 0xffc44f : 0xffdc87, .21, .43], // borda polida
    [solar ? 0xf58418 : 0xffe4ae, .21, .15, solar ? 0xff7706 : 0xffad26],
    [solar ? 0x281309 : 0x924215, .15, .54], // vidro fumê
    [solar ? 0xff9f22 : 0xe79122, .12, .71], // vidro iluminado
    [solar ? 0x88320e : 0xb64312, .55, .22], // junta
    [solar ? 0x81553a : 0x244365, .32, .40], // chanfro
  ];

  function atlas(pixel) {
    const tex = new THREE.DataTexture(new Uint8Array(surfaces.flatMap(pixel)), surfaces.length, 1);
    tex.needsUpdate = true;
    return tex;
  }
  const orm = atlas(([, r, m]) => [255, Math.round(r * 255), Math.round(m * 255), 255]);
  const emission = atlas(([, , , e = 0]) => [(e >> 16) & 255, (e >> 8) & 255, e & 255, 255]);
  emission.colorSpace = THREE.SRGBColorSpace;
  // Microtrama determinística com os eixos da malha em metros. Os mipmaps
  // fundem as fibras à distância e evitam cintilação durante o voo.
  const weave = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < weave.length; i += 4) {
    const x = (i >> 2) % 256,
      y = i >> 10;
    const salt = (sin((x * 19 + y * 83) * .71) * 12750) % 1;
    const thread = sin((x + y) * PI / 3.2) * cos((x - y) * PI / 2);
    weave[i] = weave[i + 1] = weave[i + 2] = 221 + 17 * salt + 15 * thread;
    weave[i + 3] = 255;
  }
  const grain = new THREE.DataTexture(weave, 256, 256);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.channel = 1;
  grain.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({
    map: grain,
    roughnessMap: orm,
    metalnessMap: orm,
    roughness: 1,
    metalness: 1,
    vertexColors: true,
    emissiveMap: emission,
    emissive: 0xffffff,
    emissiveIntensity: 1.55,
    side: THREE.DoubleSide
  });
  return {
    material,
    colors: surfaces.map(([hex]) => new THREE.Color(hex))
  };
}

// Escultura por seções transversais. Ângulo zero no centro da frente (-Z).
// Cada anel define altura, dois raios, desvios longitudinal/lateral e as
// inclinações do corte no peito e nas faces externas das placas.
function sculpt(parent, paint) {
  const pos = [],
    color = [],
    uv = [],
    grain = [],
    idx = [];

  function vertex(m, x, y, z, k = 1) {
    const c = paint.colors[m];
    pos.push(x, y, z);
    color.push(c.r * k, c.g * k, c.b * k);
    uv.push((m + .5) / paint.colors.length, .5);
    grain.push((x + z) * 1.78 + y * .31, y * 1.94 + z * .63);
  }

  function shell(m, sections, n = 16, start = 0, arc = TAU, power = 1) {
    const count = arc === TAU ? n : n + 1;
    const base = pos.length / 3;
    const curve = v => Math.sign(v) * Math.pow(abs(v), power);
    sections.forEach(([h, w, d, z = 0, x = 0, tip = 0, slope = 0], j) => {
      for (let i = 0; i < count; i++) {
        const a = start + arc * i / n,
          c = curve(cos(a)),
          s = curve(sin(a));
        vertex(m, x + w * s, h + tip * Math.max(0, c) ** 2 + s * slope, z - d * c);
        if (j > 0 && i < n) {
          const p = base + (j - 1) * count + i,
            q = base + (j - 1) * count + (i + 1) % count;
          idx.push(p, p + count, q, q, p + count, q + count);
        }
      }
    });
  }

  // Ajunta tubulações, aros e ornamentos à mesma malha.
  function piece(m, geometry) {
    const {
      position
    } = geometry.attributes;
    const base = pos.length / 3;
    for (let i = 0; i < position.count; i++)
      vertex(m, position.getX(i), position.getY(i), position.getZ(i));
    for (const i of geometry.index.array) idx.push(base + i);
    geometry.dispose();
  }

  function cord(m, path, r = .005) {
    const spline = new THREE.CatmullRomCurve3(path.map(p => V(...p)));
    piece(m, new THREE.TubeGeometry(spline, path.length * 2, r, 6, false));
  }

  function ring(m, x, y, z, rad, r, axis = 'z') {
    const g = new THREE.TorusGeometry(rad, r, 6, 32);
    if (axis === 'x') g.rotateY(PI / 2);
    if (axis === 'y') g.rotateX(PI / 2);
    piece(m, g.translate(x, y, z));
  }

  function disc(m, x, y, z, rad, depth, axis = 'z', n = 32) {
    const g = new THREE.CylinderGeometry(rad, rad, depth, n);
    if (axis === 'x') g.rotateZ(PI / 2);
    if (axis === 'z') g.rotateX(PI / 2);
    piece(m, g.translate(x, y, z));
  }

  function finish(name) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(grain, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, paint.material);
    mesh.castShadow = true;
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
  return {
    shell,
    cord,
    ring,
    disc,
    finish
  };
}

function helmet(head, paint, enemy) {
  const {
    shell,
    ring,
    cord,
    disc,
    finish
  } = sculpt(head, paint);
  shell(1, [
    [.012, .018, .023, -.024], [.03, .074, .085, -.023], [.067, .102, .115, -.01],
    [.12, .121, .138], [.19, .124, .136], [.229, .114, .125], [.26, .091, .103],
    [.283, .065, .074], [.293, .032, .039], [.296, 0, 0]
  ], 24);
  // Queixeira em duas lâminas curvas.
  shell(2, [[.03, .068, .092, -.023, 0, -.009], [.061, .094, .118, -.012, 0, -.021],
    [.092, .105, .125, -.011, 0, -.038], [.105, .101, .124, -.011, 0, -.04]], 16, -1.68, 3.36, .88);
  shell(3, [[.061, .103, .127, -.014, 0, -.019], [.073, .106, .129, -.012, 0, -.022]], 16, -1.63, 3.26, .88);
  // Viseira envolvente, faixa de horizonte e sobrancelha laminada.
  const visor = (m, sections) => shell(m, sections, 24, -1.43, 2.86, .86);
  visor(0, [[.097, .113, .131, -.01, 0, -.035], [.14, .134, .149, -.005, 0, -.018],
    [.202, .13, .151, -.005], [.224, .119, .139, -.004]]);
  visor(6, [[.11, .12, .14, -.012, 0, -.033], [.132, .135, .151, -.01, 0, -.024],
    [.164, .138, .159, -.006, 0, -.01], [.195, .134, .157, -.006], [.217, .125, .148, -.006]]);
  visor(enemy ? 5 : 7, [[.131, .139, .156, -.007, 0, -.032], [.164, .14, .161, -.006, 0, -.01],
    [.185, .137, .16, -.006, 0, -.002], [.204, .13, .154, -.007]]);
  visor(4, [[.185, .138, .161, -.006, 0, -.002], [.19, .136, .16, -.006]]);
  visor(3, [[.209, .132, .153, -.008, 0, -.009], [.224, .122, .145, -.007, 0, -.009]]);
  for (const s of [-1, 1]) {
    const x = s * .126;
    disc(0, x, .141, .012, .055, .024, 'x');
    disc(2, x * 1.10, .141, .012, .043, .009, 'x', 8);
    ring(3, x * 1.132, .141, .012, .036, .005, 'x');
    disc(5, x * 1.158, .141, .012, .016, .007, 'x', 8);
    cord(3, [[s * .053, .21, -.141], [s * .063, .26, -.078], [s * .057, .283, 0],
      [s * .05, .253, .092], [s * .05, .201, .127], [s * .041, .102, .131]], .006);
    // Os cristais crescem em dois planos a partir dos conectores laterais.
    if (enemy) {
      shell(3, [
        [.147, .017, .024, .022, s * .132], [.208, .032, .043, .049, s * .15],
        [.254, .028, .036, .069, s * .161], [.263, .023, .032, .078, s * .166]
      ], 6);
      shell(5, [
        [.245, .018, .028, .064, s * .162], [.317, .032, .039, .088, s * .184],
        [.491, 0, 0, .161, s * .235]
      ], 5);
      shell(4, [
        [.201, .013, .021, .024, s * .14], [.281, .014, .018, .046, s * .191],
        [.352, 0, 0, .082, s * .224]
      ], 5);
      cord(3, [[s * .162, .246, .038], [s * .184, .316, .048], [s * .236, .49, .16]], .005);
      continue;
    }
    // Aletas varridas em direção à nuca.
    shell(3, [
      [.126, .009, .016, .019, s * .139], [.149, .012, .041, .031, s * .145],
      [.193, .013, .057, .07, s * .138], [.219, .009, .056, .114, s * .127],
      [.252, 0, 0, .19, s * .116]
    ], 6);
    cord(4, [[s * .146, .135, .023], [s * .15, .178, .059], [s * .135, .222, .125], [s * .116, .252, .19]], .004);
  }
  for (let i = 0; i < 3; i++) cord(i === 0 ? 5 : 9, [[-.026, .122 + i * .015, .134], [0, .115 + i * .015, .14], [.026, .122 +
    i * .015, .134]], .004);
  if (enemy) {
    // Máscara segmentada sobre os sensores solares, sem face humana.
    shell(1, [
      [.072, .01, .018, -.139], [.135, .024, .021, -.166],
      [.207, .028, .024, -.164], [.271, .018, .021, -.091], [.297, 0, 0, -.04]
    ], 5);
    cord(5, [[0, .107, -.171], [0, .17, -.19], [0, .21, -.189], [0, .266, -.119]], .006);
    for (const s of [-1, 1]) {
      cord(1, [[s * .048, .083, -.153], [s * .062, .143, -.163], [s * .084, .225, -.129]], .012);
      cord(3, [[s * .022, .106, -.17], [s * .069, .124, -.16], [s * .13, .144, -.088]], .009);
    }
  }
  finish('Elmo');
}

function breastplate(chest, paint, enemy) {
  const {
    shell,
    ring,
    disc,
    cord,
    finish
  } = sculpt(chest, paint);
  shell(1, [
    [-.092, .05, .062, 0, 0, -.01], [-.052, .149, .105], [.001, .189, .126], [.07, .181, .119],
    [.139, .155, .108], [.185, .153, .107], [.225, .158, .112], [.294, .169, .119],
    [.365, .195, .14], [.432, .223, .151], [.499, .241, .152], [.557, .249, .143],
    [.591, .245, .128], [.617, .219, .118], [.65, .139, .089], [.683, .086, .073],
    [.719, .081, .076], [.766, .086, .075]
  ], 24);
  for (let i = 0; i < 4; i++) {
    const h = .18 + .054 * i,
      w = .159 + .006 * i + .012 * Math.max(0, i - 1),
      d = .117 + .007 * i;
    shell(i % 2 ? 2 : 1, [[h - .006, w - .009, d - .01, 0, 0, -.031], [h, w, d, 0, 0, -.029],
      [h + .012, w + .002, d + .003, 0, 0, -.029], [h + .054, w, d, 0, 0, -.029]], 20);
    shell(9, [[h, w + .001, d + .001, 0, 0, -.029], [h + .008, w + .003, d + .004, 0, 0, -.029]], 12, -1.11, 2.22);
  }
  // Cinto e articulações.
  shell(0, [[.053, .19, .124, 0, 0, -.019], [.065, .199, .131, 0, 0, -.019],
    [.123, .185, .123, 0, 0, -.021], [.14, .157, .11, 0, 0, -.018]], 20);
  for (let i = 0; i < 2; i++) {
    const h = .061 + .049 * i;
    shell(3, [[h, .201 - i * .013, .132 - i * .009, 0, 0, -.02], [h + .011, .2 - i * .013, .133 - i * .009, 0, 0, -.02]],
      20);
  }
  disc(3, 0, .07, -.131, .047, .019, 'z', 6);
  disc(0, 0, .07, -.142, .033, .006, 'z', 6);
  disc(5, 0, .07, -.146, .021, .007, 'z', 6);

  shell(2, [[.398, .189, .137, 0, 0, -.052], [.425, .223, .156, 0, 0, -.067],
    [.47, .234, .167, 0, 0, -.059], [.54, .249, .171, 0, 0, -.033],
    [.591, .246, .146], [.63, .201, .112], [.651, .142, .087]], 24);
  shell(3, [[.463, .235, .168, 0, 0, -.061], [.482, .241, .173, 0, 0, -.058]], 16, -1.61, 3.22);
  shell(9, [[.594, .246, .148, 0, 0, -.104], [.611, .231, .141, 0, 0, -.097]], 16, -1.6, 3.2);
  for (const s of [-1, 1]) {
    cord(3, [[s * .049, .524, -.17], [s * .182, .599, -.101], [s * .181, .638, -.024],
      [s * .178, .625, .091], [s * .123, .596, .135], [s * .066, .521, .172]], .015);
    cord(4, [[s * .05, .536, -.171], [s * .182, .613, -.094], [s * .18, .65, -.017],
      [s * .176, .64, .089], [s * .123, .601, .141], [s * .066, .528, .18]], .004);
    cord(3, [[s * .087, .117, -.109], [s * .13, .24, -.079], [s * .156, .343, -.101],
      [s * .139, .416, -.122]], .007);
    disc(3, s * .19, .606, .108, .044, .018, 'z', 8);
    disc(5, s * .19, .606, .122, .023, .012);
    if (enemy) {
      for (let i = 0; i < 3; i++) {
        const x = .27 - .056 * i;
        shell(i === 1 ? 3 : 2, [
          [.23, .015, .025, .143, s * .102], [.32, .041, .063, .198, s * x],
          [.518, .062, .082, .249, s * (x + .117)], [.69, .044, .072, .279, s * (x + .178)],
          [.962 + .158 * i, 0, 0, .399 + i * .12, s * (.71 - .123 * i)]
        ], 5);
        // Aresta incandescente dos coletores dorsais.
        const tip = [s * (.71 - .123 * i), .962 + .158 * i, .399 + i * .12];
        cord(5, [[s * (x + .106), .52, .171], [s * (x + .17), .686, .207], tip], .012);
        cord(5, [[s * (x + .106), .52, .322], [s * (x + .17), .686, .345], tip], .009);
      }
      cord(5, [[s * .122, .32, .141], [s * .313, .47, .186], [s * .442, .66, .237], [s * .575, .82, .322]], .013);
    }
  }
  for (let i = 0; i < 4; i++) ring(i === 0 ? 3 : 0, 0, .663 + .018 * i, 0, .112 - .009 * i, .013, 'y');
  // Placa peitoral e reator dorsal com coroa irradiada.
  for (const s of [-1, 1]) {
    const r = s < 0 ? 0.091 : .125;
    const h = s < 0 ? 0.493 : .464;
    disc(0, 0, h, .164 * s, r, .052, 'z', 12);
    ring(3, 0, h, .189 * s, r * .94, .012);
    disc(2, 0, h, .193 * s, r * .86, .011);
    ring(5, 0, h, .201 * s, r * .72, .006);
    for (let i = 0; i < 12; i++) {
      const a = TAU * i / 12;
      const p = k => [k * r * sin(a), h + k * r * cos(a), .206 * s];
      cord(i % 3 === 0 ? 4 : 3, [p(.4), p((i % 3 === 0 ? 0.95 : .64))], .005);
    }
    disc(3, 0, h, .202 * s, r * .595, .014);
    disc(5, 0, h, .211 * s, r * .505, .012);
    disc(4, 0, h, .219 * s, r * .22, .008, 'z', 6);
  }
  finish('Armadura e reator');
}

function arm(shoulder, elbow, wrist, fingers, paint, enemy) {
  let b = sculpt(shoulder, paint);
  b.shell(1, [
    [-.367, .025, .031, .009], [-.338, .054, .068, .008], [-.31, .061, .065, .009],
    [-.251, .066, .077], [-.202, .076, .092, -.009], [-.144, .08, .098, -.006],
    [-.099, .083, .091], [-.043, .099, .104], [.01, .098, .099], [.078, .069, .066], [.099, 0, 0]
  ]);
  b.shell(2, [[-.09, .09, .09, 0, 0, 0, -.026], [-.051, .106, .112, 0, .003, 0, -.021],
    [.017, .115, .12, 0, .007, 0, -.01], [.066, .103, .107], [.093, .081, .091, 0, -.007],
    [.105, .053, .064, 0, -.015], [.111, 0, 0, 0, -.021]], 20);
  b.shell(3, [[-.067, .104, .109, 0, .003, 0, -.024], [-.055, .107, .112, 0, .003, 0, -.022]], 20);
  b.shell(2, [[-.245, .065, .083, 0, 0, 0, -.032], [-.155, .087, .107, 0, 0, 0, -.035],
    [-.092, .088, .094, 0, 0, 0, -.012]], 12, .76, 1.85);
  b.cord(3, [[.066, -.077, -.064], [.06, -.134, -.074], [.071, -.212, -.047], [.062, -.274, -.012]]);
  b.cord(3, [[.067, -.083, .069], [.076, -.167, .055], [.071, -.208, .04], [.061, -.277, .014]]);
  if (enemy) {
    // Aro de dissipação em torno das juntas dos braços.
    b.shell(2, [[-.054, .123, .122, 0, .022, 0, -.028],
      [.014, .148, .144, 0, .033, 0, .009], [.082, .11, .129, 0, .018, 0, .021],
      [.119, .079, .074, 0, .009], [.123, 0, 0]], 8);
    b.shell(5, [[.007, .152, .149, 0, .033, 0, .009],
      [.021, .149, .148, 0, .033, 0, .012]], 8);
    b.shell(3, [[.098, .104, .093, 0, .034], [.128, .061, .049, .016, .073],
      [.174, 0, 0, .042, .177]], 6);
  }
  b.finish('Ombreira');

  b = sculpt(elbow, paint);
  b.shell(0, [[-.307, .045, .047], [-.237, .047, .05], [-.137, .065, .075], [-.068, .07, .079],
    [-.026, .061, .064], [.017, .057, .059], [.066, .033, .035], [.07, 0, 0]]);
  b.shell(2, [[-.272, .052, .053], [-.238, .056, .062], [-.154, .069, .077],
    [-.097, .079, .088], [-.061, .077, .084, 0, 0, 0, .024], [-.034, .065, .069, 0, 0, 0, .03]], 16);
  b.shell(3, [[-.061, .079, .086, 0, 0, 0, .027], [-.045, .073, .082, 0, 0, 0, .033]], 16);
  b.cord(3, [[.078, -.043, .012], [.071, -.107, .038], [.045, -.173, .059], [.029, -.245, .05]], .006);
  b.cord(3, [[.078, -.043, -.012], [.071, -.107, -.038], [.045, -.173, -.059], [.029, -.245, -.05]], .006);
  for (let i = 0; i < 3; i++) b.ring(i === 1 ? 3 : 1, 0, -.244 - .016 * i, 0, .05, .008, 'y');
  b.disc(3, .076, -.1, 0, .034, .013, 'x', 6);
  b.disc(5, .084, -.1, 0, .02, .01, 'x', 6);
  if (enemy) b.shell(3, [[-.22, .012, .021, .064], [-.058, .018, .054, .097], [.164, 0, 0, .215]], 5);
  b.finish('Braçal');

  b = sculpt(wrist, paint);
  b.shell(0, [[-.119, .026, .052, 0, .003], [-.091, .039, .062], [-.046, .041, .062],
    [-.012, .042, .046], [.029, .039, .041]], 16, 0, TAU, .72);
  b.shell(2, [[-.094, .042, .053], [-.058, .048, .062], [-.017, .043, .052]], 12, .18, 2.77, .69);
  b.cord(1, [[0, -.041, -.039], [-.026, -.06, -.059], [-.044, -.093, -.044], [-.045, -.116, -.016]], .019);
  b.cord(3, [[-.013, -.039, -.058], [-.023, -.055, -.074], [-.04, -.078, -.069]], .005);
  b.finish('Luva');

  b = sculpt(fingers, paint);
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * .031,
      l = [.083, .096, .087, .064][i];
    b.shell(1, [[-l, .003, .003, z, -.018], [-l + .006, .014, .013, z, -.014],
      [-l * .61, .015, .014, z, -.004], [-.031, .017, .015, z], [-.008, .017, .015, z],
      [.012, .016, .015, z], [.021, 0, 0, z]], 10);
    b.shell(3, [[-.021, .019, .014, z], [-.009, .021, .016, z], [.006, .018, .016, z]], 8, .15, 2.86);
    if (enemy) b.shell(5, [[-l - .082, 0, 0, z, -.052], [-l + .012, .012, .012, z, -.017], [-l + .025, .012, .012, z, -
      .014]], 6);
  }
  b.finish('Falanges');
}

function leg(hip, knee, ankle, paint) {
  let b = sculpt(hip, paint);
  b.shell(1, [
    [-.478, .049, .053], [-.443, .065, .075], [-.394, .068, .076], [-.343, .072, .094, -.002],
    [-.29, .084, .106, -.008, .004], [-.222, .093, .114, -.009, .008], [-.153, .097, .119, -.005, .007],
    [-.084, .099, .121, .007, .002], [-.011, .092, .123, .008, -.005], [.051, .079, .101, .011, -.006],
    [.066, .042, .055, .014, -.02]
  ], 20);
  b.shell(2, [[-.206, .103, .123, -.008, .005, 0, -.056], [-.131, .108, .128, .001, .004, 0, -.043],
    [-.062, .112, .131, .012, 0, 0, -.026], [-.008, .11, .13, .011, 0, 0, -.019],
    [.028, .096, .125, .009]], 12, .23, 2.65);
  b.shell(3, [[-.209, .105, .125, -.008, .005, 0, -.056], [-.195, .106, .126, -.006, .005, 0, -.056]], 12, .23, 2.65);
  b.cord(3, [[.096, .004, -.038], [.064, -.055, -.101], [.053, -.115, -.111], [.068, -.182, -.108], [.097, -.244, -.058]]);
  b.cord(9, [[.109, -.016, .014], [.091, -.089, .081], [.087, -.134, .079], [.08, -.234, .064], [.063, -.324, .054], [.044, -
    .392, .054]]);
  b.finish('Coxa');

  b = sculpt(knee, paint);
  b.shell(0, [[-.471, .043, .049], [-.372, .042, .047], [-.29, .051, .065, .012], [-.207, .07, .088, .022],
    [-.145, .075, .099, .024], [-.094, .072, .094, .014], [-.027, .061, .071], [.028, .065, .078], [.064, .047, .062]], 16);
  b.shell(2, [[-.421, .062, .071], [-.377, .06, .069], [-.338, .053, .062], [-.27, .066, .084, .011],
    [-.183, .084, .109, .019], [-.128, .086, .112, .017], [-.086, .075, .097, .012, 0, -.049], [-.063, .065, .083, .011, 0, -
      .04]]);
  b.shell(3, [[-.111, .09, .116, .016, 0, -.059], [-.09, .087, .115, .015, 0, -.055]], 20);
  b.shell(2, [[-.112, .051, .084, -.014, 0, -.017], [-.063, .07, .092, -.012, 0, -.022],
    [.001, .082, .097, -.01], [.05, .073, .09, -.009, 0, .018], [.069, .064, .076, -.009, 0, .021]], 16, -1.62, 3.24, .86);
  b.shell(3, [[.046, .075, .092, -.011, 0, .017], [.057, .073, .09, -.009, 0, .021]], 16, -1.61, 3.22, .86);
  b.cord(3, [[.065, -.12, -.054], [.08, -.185, -.02], [.061, -.282, -.023], [.039, -.382, -.045]]);
  b.cord(9, [[.028, -.131, .127], [.031, -.21, .113], [.02, -.285, .089], [.011, -.38, .063]], .007);
  b.shell(3, [[-.403, .065, .073], [-.388, .065, .073]]);
  b.finish('Greva');

  b = sculpt(ankle, paint);
  b.shell(1, [[-.108, .058, .149, -.058], [-.092, .072, .163, -.06], [-.067, .074, .161, -.061],
    [-.044, .067, .15, -.06], [-.021, .065, .105, -.017], [.006, .061, .081, -.003], [.047, .059, .072]], 16, 0, TAU, .68);
  b.shell(0, [[-.11, 0, 0, -.058], [-.11, .067, .155, -.058], [-.092, .075, .165, -.06],
    [-.082, .075, .164, -.061]], 16, 0, TAU, .68);
  b.shell(3, [[-.082, .075, .164, -.061], [-.073, .075, .163, -.061]], 16, 0, TAU, .68);
  b.shell(2, [[-.073, .076, .163, -.06], [-.05, .075, .158, -.059], [-.029, .069, .144, -.051]], 10, -1.31, 2.62, .59);
  b.disc(0, 0, -.113, -.135, .056, .008, 'y');
  b.disc(5, 0, -.118, -.135, .039, .004, 'y');
  b.disc(3, 0, -.112, .028, .053, .007, 'y', 6);
  b.disc(5, 0, -.118, .028, .032, .004, 'y');
  b.finish('Bota orbital');
}

// Tecido ancorado sob os fechos das ombreiras. A coluna central resolve peso,
// arrasto e inércia em passos fixos de Verlet. As dobras laterais de cada
// seção seguem ondas defasadas para manter o custo constante no celular.
function solarMantle(chest) {
  const cols = 44,
    rows = 30,
    ds = 1.264 / rows,
    step = 1 / 90;
  const g = new THREE.PlaneGeometry(1, 1, cols, rows);
  const p = g.attributes.position;
  p.setUsage(THREE.DynamicDrawUsage);
  const tints = [];
  const texels = new Uint8Array(512 * 512 * 4);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const a = Math.min(x, 511 - x),
        b = Math.min(a, y);
      // Bainha dupla e raios bordados. O fio muda de direção em cada
      // ponta para refletir a luz das dobras sem precisar de um decalque.
      const ray = Math.max(0, 1 - abs(x - 255.5) / 236);
      const border = 16 + 37 * ray + 44 * Math.max(0, 1 - abs(x - 255.5) / 64);
      const trim = b <= 3 || abs(b - 10) < 1.4 || abs(y - border) < 1.6 ||
        abs(y - border - 6) < 1 || (y < border && abs((a + y * .52) % 19 - 9) < 1.45);
      const sheen = .928 + .04 * cos(x * .131 + y * .013) + .032 * sin(x * .239 - y * .025);
      const weave = .927 + .045 * sin(x * 1.31 + y * 1.43) + .026 * cos(y * 1.65 - x * 1.68);
      const i = 4 * (512 * y + x);
      texels[i] = (trim ? 252 : 247) * weave * sheen;
      texels[i + 1] = (trim ? 185 : 64 + 43 * a / 256) * weave * sheen;
      texels[i + 2] = (trim ? 78 : 12) * weave;
      texels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(texels, 512, 512);
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols * 2 - 1,
        v = j / rows;
      const shade = (.67 + .33 * sin(u * PI * 3.15 + v * 1.5)) * (.47 + .53 * smoothstep(v, 0, .32));
      tints.push(shade, shade, shade);
    }
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3));
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xfff2de,
    roughness: .65,
    metalness: .015,
    sheen: .54,
    sheenColor: 0xff9239,
    sheenRoughness: .54,
    emissive: 0x381000,
    emissiveMap: map,
    map,
    side: THREE.DoubleSide,
    vertexColors: true
  });
  const cloth = new THREE.Mesh(g, material);
  cloth.name = 'Manto solar';
  cloth.castShadow = true;
  cloth.frustumCulled = false;
  chest.add(cloth);
  const spine = Array.from({
    length: rows + 1
  }, (_, i) => V(0, .608 - ds * i, .156 + i * .006));
  const previous = spine.map(point => point.clone());
  const temp = V(),
    delta = V();
  let accumulated = 0,
    phase = 0,
    tension = 0,
    pressure = 0;
  return (dt, fly, bank, speed, pitch, recoil) => {
    const target = smoothstep(speed, 12, 85) * fly;
    // O tecido responde com atraso à aceleração e às curvas.
    const rate = 1 - Math.exp(-dt * 6);
    tension = lerp(tension, target, rate);
    pressure = lerp(pressure, bank, rate);
    accumulated += Math.min(.075, dt);
    while (accumulated >= step) {
      accumulated -= step;
      phase += (3.5 + fly * 6 + Math.min(5, speed * .05)) * step;
      for (let j = 1; j <= rows; j++) {
        const v = j / rows,
          node = spine[j];
        temp.copy(node);
        delta.subVectors(node, previous[j]).multiplyScalar(.951 - fly * .024);
        previous[j].copy(temp);
        node.add(delta);
        // Projeção da gravidade no referencial do peito e pressão do vento
        // proporcional a v², com limite para estabilidade no voo supersônico.
        const wind = Math.min(47, speed * speed * .057);
        node.x += (-pressure * (8 + fly * 17) + 1.9 * sin(phase * .59 - 4 * v) + 5 * tension) * step * step;
        node.y -= (9.81 * cos(pitch) + wind + fly * 9 + recoil * 12) * step * step;
        node.z += (9.81 * sin(pitch) + 1.45 + fly * 11 + recoil * 18 + 18 * (target - tension) + (2 + fly * 11 - tension *
          5) * sin(phase - v * 9)) * step * step;
      }
      // Conserva o comprimento dos elos e exclui o volume do dorso e das botas.
      for (let k = 0; k < 5; k++) {
        for (let j = 1; j <= rows; j++) {
          const a = spine[j - 1],
            b = spine[j];
          delta.subVectors(b, a);
          delta.multiplyScalar((1 - ds / Math.max(.0001, delta.length())) * (j === 1 ? 1 : .5));
          if (j > 1) a.add(delta);
          b.sub(delta);
          b.z = Math.max(.157 + .088 * smoothstep(j, 5, 17), b.z);
          b.x = clamp(b.x, -j * .024, j * .024);
        }
      }
      // Limite unilateral de tração. Impede o alongamento residual junto
      // ao pescoço ao reverter uma curva em poucos quadros.
      for (let j = 1; j <= rows; j++) {
        const a = spine[j - 1],
          b = spine[j];
        delta.subVectors(b, a);
        if (delta.lengthSq() > ds * ds * 1.08) b.copy(a).add(delta.setLength(ds * 1.04));
      }
    }
    for (let j = 0; j <= rows; j++) {
      const v = j / rows,
        node = spine[j],
        spread = .213 + (.22 + .055 * fly - .096 * tension) * v ** .77;
      for (let i = 0; i <= cols; i++) {
        const u = i / cols * 2 - 1,
          edge = abs(u);
        const flutter = sin(phase - v * 10 + u * 3.2) * (1 - .31 * tension);
        const fold = sin(PI * u * 3.16 + 1.1 * v + flutter * .75 * v) +
          .23 * sin(PI * u * 7.1 - 2.2 * v + flutter);
        const drop = (.026 + .062 * fly) * (1 - edge) * v ** 3;
        const x = node.x + u * spread * (1 + .066 * v * flutter);
        const y = node.y - drop + .028 * v * flutter + .021 * edge ** 3 * v * sin(phase * 1.3 - v * 7);
        let z = node.z + (.023 + .052 * v) * fold + .06 * v * flutter + pressure * u * v * .125 + (.126 - .072 * tension) *
          v * fly * (1 + sin(
            phase * .68 - v * 5 + u)) * .51;
        // A parte superior fica sob o reator e junto às fivelas.
        const anchor = .176 - (.096 - .043 * smoothstep(v, .015, .061)) * u * u;
        const free = smoothstep(v, .219 - .095 * edge, .34 - .105 * edge);
        z = lerp(anchor, Math.max(.162 + .117 * smoothstep(v, .41, .83), z), free);
        p.setXYZ(j * (cols + 1) + i, x, y, z);
      }
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
  };
}

// Halos locais dos coletores e do núcleo. São somados com teste de
// profundidade, sem iluminar a tela inteira quando a entidade se aproxima.
function collectors(chest, paint) {
  const positions = [0, .493, -.245, 0, .464, .258];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) positions.push(s * (.71 - .123 * i), .962 + .158 * i, .399 + i * .12);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const i = 4 * (y * 64 + x);
      const u = (x - 31.5) / 32,
        v = (y - 31.5) / 32;
      const radius = Math.hypot(u, v);
      const glow = Math.pow(Math.max(0, 1 - radius), 3);
      const glint = Math.exp(-v * v * 970) * Math.max(0, 1 - Math.abs(u));
      pixels[i] = 255;
      pixels[i + 1] = 174;
      pixels[i + 2] = 62;
      pixels[i + 3] = Math.min(255, 255 * glow + 104 * glint);
    }
  const map = new THREE.DataTexture(pixels, 64, 64);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  const sparks = new THREE.PointsMaterial({
    map,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const lights = new THREE.Points(g, sparks);
  lights.name = 'Coroa dos coletores';
  chest.add(lights);
  const cold = new THREE.Color(0x5d718a),
    hot = new THREE.Color(0xffe3aa);
  return (solar, time, burst) => {
    const light = clamp(solar, 0, 1);
    const pulse = .92 + .08 * sin(time * 6);
    sparks.opacity = light * pulse;
    sparks.size = .37 + .58 * light + .17 * burst;
    paint.material.color.copy(cold).lerp(hot, light);
    paint.material.emissiveIntensity = .012 + light * (2.9 * pulse + burst * 1.7);
  };
}

function joint(parent, name, x = 0, y = 0, z = 0) {
  const bone = new THREE.Group();
  bone.name = name;
  parent.add(bone);
  bone.position.set(x, y, z);
  return bone;
}

export function createHero(enemy = false) {
  const paint = palette(enemy);
  const root = new THREE.Group();
  root.name = enemy ? 'Filho do Sol' : 'Ícaro';
  const pose = joint(root, 'Centro');
  const chest = joint(pose, 'Tronco');
  const neck = joint(chest, 'Cervical', 0, .685, 0);
  helmet(neck, paint, enemy);
  breastplate(chest, paint, enemy);
  const cape = enemy ? null : solarMantle(chest);
  const solarGlow = enemy ? collectors(chest, paint) : null;

  const limbs = [-1, 1].map(s => {
    const upper = joint(chest, 'Clavícula', s * .244, .561, 0);
    upper.scale.x = s;
    const shoulder = joint(upper, 'Ombro');
    const elbow = joint(shoulder, 'Cotovelo', 0, -.322, 0);
    const wrist = joint(elbow, 'Pulso', 0, -.294, 0);
    const fingers = joint(wrist, 'Dedos', .013, -.097, 0);
    arm(shoulder, elbow, wrist, fingers, paint, enemy);
    const lower = joint(pose, 'Pelve', s * .095, .018, 0);
    lower.scale.x = s;
    const hip = joint(lower, 'Quadril');
    const knee = joint(hip, 'Joelho', 0, -.45, 0);
    const ankle = joint(knee, 'Tornozelo', 0, -.447, 0);
    leg(hip, knee, ankle, paint);
    const sole = ankle.children[0].geometry.attributes.position.array;
    return {
      s,
      shoulder,
      elbow,
      wrist,
      fingers,
      hip,
      knee,
      ankle,
      sole,
      chain: [pose, lower, hip, knee, ankle]
    };
  });
  // Projeta a vertical no referencial local das botas. A altura do menor
  // vértice das duas solas corrige o apoio no plano de chão do personagem.
  const vertical = V(),
    inv = new THREE.Quaternion();

  function floorContact() {
    let lowest = Infinity;
    for (const {
        chain,
        sole
      }
      of limbs) {
      vertical.set(0, 1, 0);
      let h = 0;
      for (const joint of chain) {
        if (joint !== pose) h += vertical.dot(joint.position);
        vertical.applyQuaternion(inv.copy(joint.quaternion).invert()).multiply(joint.scale);
      }
      for (let i = 0; i < sole.length; i += 3) {
        const y = h + vertical.x * sole[i] + vertical.y * sole[i + 1] + vertical.z * sole[i + 2];
        lowest = Math.min(lowest, y);
      }
    }
    pose.position.y = lerp(pose.position.y, -1 - lowest, 1 - hover);
  }

  let fly = 0,
    hover = 0,
    stride = 0,
    walk = 0,
    pitch = 0,
    roll = 0,
    direction = 0;
  let previousAction = '',
    age = 0,
    activeSide = 1,
    initialized = false;
  const weights = {
    punch: 0,
    kick: 0,
    guard: 0,
    carry: 0,
    heat: 0,
    ice: 0,
    dodge: 0,
    hurt: 0,
    grab: 0
  };

  function update(dt, state) {
    const {
      time = 0, speed = 0, grounded = false, action = '', bank = 0, climb = 0, solar = 1
    } = state;
    if (action !== previousAction) {
      if (action === 'punch' || action === 'kick') activeSide *= -1;
      previousAction = action;
      age = 0;
    }
    const ease = rate => initialized ? 1 - Math.exp(-rate * dt) : 1;
    age += dt;
    for (const key in weights) {
      const rate = (key === 'punch' || key === 'kick' || key === 'hurt') ? 32 : 14;
      weights[key] = lerp(weights[key], action === key ? 1 : 0, ease(action === key ? rate : 14));
    }
    const {
      guard,
      carry,
      heat,
      ice,
      dodge,
      hurt,
      grab
    } = weights;
    const punch = weights.punch * (1 - .77 * smoothstep(age, .115, .28));
    const kick = weights.kick * (1 - .7 * smoothstep(age, .15, .35));
    const combat = clamp(guard + carry + grab + punch + kick + hurt, 0, 1);
    const air = grounded ? 0 : 1;
    fly = lerp(fly, air * smoothstep(speed, 3, 19) * (1 - combat * .8), ease(9));
    hover = lerp(hover, air, ease(9));
    walk = lerp(walk, (1 - air) * smoothstep(speed, 0, 2.6), ease(16));
    stride += dt * Math.min(14, speed * 3.75);
    // A diagonal do tronco mantém o horizonte no campo da viseira e torna
    // legível a silhueta na câmera de perseguição acima das costas.
    const sprint = smoothstep(speed, 14, 80);
    const elevation = Math.asin(clamp(climb, -.96, .96));
    pitch = lerp(pitch, (-1.195 - .238 * sprint + elevation * .82) * fly, ease(11));
    direction = lerp(direction, clamp(bank, -1, 1), ease(9));
    roll = lerp(roll, (.136 + .085 * sprint + .037 * sin(time * 1.9)) * fly - direction * (.23 + fly * .65) - dodge * .95 * Math
      .sign(direction || 1), ease(9));
    const breathe = sin(time * 2.46);
    pose.position.y = hover * (.034 * sin(time * 2.2) + .025 * fly) - walk * (.004 + .105 * sin(stride) ** 2);
    pose.rotation.set(pitch + .26 * hurt + .2 * kick, 0, roll, 'ZXY');
    chest.rotation.set(.017 * breathe + .087 * fly - .045 * carry - .17 * guard - .18 * punch - .15 * walk,
      .44 * punch * activeSide - .24 * kick * activeSide + .17 * walk * sin(stride) + direction * .18,
      .03 * walk * sin(stride) - .14 * hurt);
    // Mantém o visor na trajetória sem forçar a cervical durante o mergulho.
    const gaze = clamp(-pitch + (elevation - .095) * fly, 0, 1.285);
    neck.rotation.set(gaze - .025 * breathe + .12 * walk + .12 * guard - .16 * hurt + .1 * heat,
      -direction * .32 - chest.rotation.y * .76 + .1 * sin(time * .86) * (1 - fly), -.25 * roll);
    for (const j of limbs) {
      const {
        s,
        shoulder,
        elbow,
        wrist,
        fingers,
        hip,
        knee,
        ankle
      } = j;
      const lead = s === 1 ? 1 : 0,
        strikeSide = activeSide === s;
      const step = sin(stride) * s,
        lift = Math.max(0, cos(stride) * s);
      const tuck = hover * (1 - fly) * (s > 0 ? 0.08 : .29);
      const hit = punch * (strikeSide ? 1 : 0);
      const snap = kick * (strikeSide ? 1 : 0);
      const ready = guard + punch * (strikeSide ? 0 : .84);
      // Assimetria na arrancada. Em alta velocidade um braço abre caminho
      // e o outro atua como estabilizador lateral.
      const reach = fly * (enemy ? 0.08 : lead ? 1 : 0);
      shoulder.rotation.set(
        -.145 + .04 * s * breathe - .44 * walk * step + (2.73 + .15 * sprint) * reach - .11 * (fly - reach) +
        1.72 * hit + .86 * ready + .54 * ice + 1.36 * grab + 1.01 * carry - .47 * hurt - .31 * kick,
        .09 * fly - .12 * reach + .15 * ready + .35 * carry + .17 * grab,
        .219 + .105 * hover + .13 * enemy + (.125 - .065 * sprint) * fly - (.67 - .13 * sprint) * reach - .24 * hit - .16 *
        ready + .36 * ice + .67 * dodge +
        .39 * hurt - .2 * carry - .19 * grab,
        'ZXY'
      );
      elbow.rotation.x = .268 + .07 * hover + .23 * walk - .27 * reach + .18 * (1 - lead) * fly - .24 * hit + 1.25 * ready +
        .52 * carry + .24 * grab + .32 * ice + .37 * kick;
      wrist.rotation.set(.035 - .24 * carry, .1 + .38 * guard, .06 + .24 * grab);
      fingers.rotation.z = -clamp(.59 + .63 * fly + .67 * punch + .68 * ready - .46 * grab - .34 * carry - .61 * ice, .12,
        1.26);
      const legTrail = hover * (1 - fly) * (.038 * sin(time * 2.08 + s * .43)) +
        fly * ((1 - lead) * .195 + .047 * sin(time * 2.1 + s) - .035 * sprint);
      hip.rotation.set(.021 + .51 * walk * step + .31 * lift * walk + tuck + legTrail + 1.55 * snap + .18 * guard,
        -.1 * walk, .079 + .12 * hover - .15 * fly + .08 * dodge + .13 * hurt);
      knee.rotation.x = -.047 - .73 * lift * walk - 1.64 * tuck - (.47 - .12 * sprint) * fly * (1 - lead) - .21 * guard - .1 *
        snap;
      ankle.rotation.set(.025 - .68 * hover - .17 * fly - .49 * walk * step + .44 * lift * walk + .44 * tuck + .65 * snap, -
        .14, .03);
    }
    if (grounded) floorContact();
    if (solarGlow) solarGlow(solar, time, heat + ice + punch);
    else paint.material.emissiveIntensity = 1.29 + .19 * sin(time * 4) + 1.65 * (heat + ice) + .69 * fly;
    if (cape) cape(dt, fly, direction, speed, pitch, hurt);
    initialized = true;
  }
  update(0, {});
  return {
    root,
    update
  };
}
