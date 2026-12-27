import * as THREE from 'three'

// As coordenadas, as dimensões e as alturas de colisão são expressas em metros.
// Cada mapa é reprodutível: trocar de capítulo não desloca ruas, crateras ou montanhas.
const { sin, cos, PI, abs, max, min, hypot, floor, sqrt, exp } = Math
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const mix = (a, b, t) => a + (b - a) * t
const fade = t => t * t * (3 - 2 * t)
const smooth = (a, b, x) => fade(max(0, min(1, (x - a) / (b - a))))
const sides = [-1, 1]
const up = V(0, 1, 0)
const white = 0xffffff

function noise(x, z) {
  const a = floor(x), b = floor(z)
  const u = fade(x - a), v = fade(z - b)
  function sample(i, j) {
    let n = Math.imul(i, 0x4254a5) ^ Math.imul(j, 0x87d01)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return (n >>> 0) / 2147483648 - 1
  }
  return mix(mix(sample(a, b), sample(a+1, b), u), mix(sample(a, b+1), sample(a+1, b+1), u), v)
}

export function buildWorld(scene, zone, quality = 1) {
  const low = quality === 0
  const high = quality === 2 && !navigator.connection?.saveData
  const root = new THREE.Group()
  root.name = 'Paisagem · ' + zone
  scene.add(root)
  const geometries = new Set(), materials = new Set(), textures = new Set()
  const updates = [], obstacles = []
  let seed = 19017, time = 0
  let ground = () => 0, chill, shadeGround
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const choose = arr => arr[floor(random() * arr.length)]

  function texture(tex, srgb = true) {
    textures.add(tex)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = low ? 1 : high ? 8 : 4
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }
  function paint(w, h, render, srgb) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    render(canvas.getContext('2d'), w, h)
    return texture(new THREE.CanvasTexture(canvas), srgb)
  }
  function material(options = {}, Type = THREE.MeshStandardMaterial) {
    const mat = new Type(options)
    materials.add(mat)
    return mat
  }
  function pbr(folder, u, v, options) {
    const load = file => {
      const path = high ? file.replace('.webp', '.jpg') : '512/' + file
      const url = new URL('../shared/assets/tex/' + folder + '/' + path, import.meta.url)
      const img = texture(new THREE.TextureLoader().load(url.href), file === 'diff.webp')
      img.repeat.set(u, v)
      return img
    }
    return material({
      map: load('diff.webp'), normalMap: load('nor.jpg'),
      normalScale: new THREE.Vector2(.65, .65), ...options
    })
  }

  const metal = material({ metalness: .28, roughness: .52 })
  const light = material({}, THREE.MeshBasicMaterial)
  const box = new THREE.BoxGeometry()
  box.clearGroups()
  const tube = new THREE.CylinderGeometry(1, 1, 1, 12)
  const batches = new Map()
  function mesh(geometry, mat) {
    const object = new THREE.Mesh(geometry, mat)
    object.receiveShadow = true
    root.add(object)
    geometries.add(geometry)
    return object
  }
  // Agrupa detalhes estáticos pelo par malha/material. Cada lote consome uma chamada.
  function add(geometry, mat, x, y, z, w, h, d, color, yaw = 0) {
    const key = geometry.id + ':' + mat.id
    if (!batches.has(key)) batches.set(key, { geometry, mat, transforms: [], colors: [] })
    const { transforms, colors } = batches.get(key)
    const q = typeof yaw === 'number' ? new THREE.Quaternion().setFromAxisAngle(up, yaw) : yaw
    transforms.push(new THREE.Matrix4().compose(V(x, y, z), q, V(w, h, d)))
    colors.push(new THREE.Color(color))
  }
  function block(x, y, z, w, h, d, color, mat = metal, yaw = 0) {
    add(box, mat, x, y, z, w, h, d, color, yaw)
  }
  function beam(a, b, r, color, mat = metal, shape = tube) {
    const p = a.clone().lerp(b, .5), delta = b.clone().sub(a)
    const length = delta.length()
    add(shape, mat, p.x, p.y, p.z, r, length, r, color,
      new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()))
  }
  function solid(x, y, z, w, h, d) {
    obstacles.push(new THREE.Box3().setFromCenterAndSize(V(x, y, z), V(w, h, d)))
  }
  function flush() {
    for (const { geometry, mat, transforms, colors } of batches.values()) {
      const instances = new THREE.InstancedMesh(geometry, mat, transforms.length)
      transforms.forEach((m, i) => {
        instances.setMatrixAt(i, m)
        instances.setColorAt(i, colors[i])
      })
      instances.castShadow = !mat.isMeshBasicMaterial && transforms.length < 3500
      instances.receiveShadow = true
      geometries.add(geometry)
      root.add(instances)
    }
    batches.clear()
  }
  function glow(x, y, z, color, power, range) {
    const lamp = new THREE.PointLight(color, power, range)
    lamp.position.set(x, y, z)
    root.add(lamp)
  }

  if (zone === 'city') port()
  else if (zone === 'orbit' || zone === 'sun') orbital()
  else {
    landscape()
    installations()
  }
  flush()
  return {
    obstacles, chill,
    floor: (x, z) => ground(x, z),
    update(dt, playerPos, sun = 1, weather = 'clear', danger = null) {
      time += dt
      for (const fn of updates) fn(dt, playerPos, sun, weather, danger)
    },
    dispose() {
      scene.remove(root)
      root.traverse(obj => { if (obj.isInstancedMesh) obj.dispose() })
      for (const pool of [textures, materials, geometries]) {
        for (const item of pool) item.dispose()
        pool.clear()
      }
      root.clear()
      updates.length = 0
    }
  }

  function facade(style) {
    const glowMap = document.createElement('canvas')
    glowMap.width = 512
    glowMap.height = 1024
    const map = paint(512, 1024, ctx => {
      const warm = glowMap.getContext('2d')
      warm.fillStyle = '#000'
      warm.fillRect(0, 0, 512, 1024)
      const glass = style === 1
      ctx.fillStyle = ['#d6c7b4', '#384354', '#938786'][style]
      ctx.fillRect(0, 0, 512, 1024)
      const pane = glass ? 62 : 46
      for (let y = 0; y < 1024; y += 64) {
        const office = random() < .42
        for (let x = 0; x < 512; x += 64) {
          const left = x + 32 - pane / 2
          const height = glass ? 60 : 46
          const gradient = ctx.createLinearGradient(0, y, 0, y + height)
          gradient.addColorStop(0, '#1d2b39')
          gradient.addColorStop(.85, choose(['#607280', '#87a2b7', '#3d5168', '#4f6476']))
          gradient.addColorStop(1, '#252f3d')
          ctx.fillStyle = gradient
          ctx.fillRect(left, y + 2, pane, height)
          if (random() < (office ? .66 : .15)) {
            warm.fillStyle = choose(['#ffdd9a', '#c0e0ff', '#f3b269', '#fcb780'])
            warm.fillRect(left + 1, y + 5, pane - 2, height * (.4 + random() * .48))
            warm.fillStyle = '#312919'
            warm.fillRect(x + 31, y, 2, height)
            if (random() < .5) warm.fillRect(left, y + 9, pane, 4)
          }
          ctx.fillStyle = '#10152095'
          ctx.fillRect(x + 31, y + 2, 2, height)
          ctx.fillRect(left - 2, y + 2, pane + 4, 5)
          if (!glass) ctx.fillRect(left, y + 49, pane, 15)
        }
      }
    })
    const facadeMat = material({
      map, roughness: style === 1 ? .22 : .52, metalness: .18,
      emissiveMap: texture(new THREE.CanvasTexture(glowMap)),
      emissive: white, emissiveIntensity: .33
    })
    updates.push((dt, pos, sun) => { facadeMat.emissiveIntensity = 1.2 - sun * .91 })
    return facadeMat
  }

  function port() {
    const facades = [0, 1, 2].map(facade)
    const trims = [0xe5d1af, 0x7792a7, 0xad8b70]
    const tapered = new THREE.CylinderGeometry(.5, .71, 1, 4).rotateY(PI / 4)
    const accent = 0xffc477
    const asphalt = pbr('slate_floor_02', 70, 160, { color: 0x859198 })
    // O canal tem 62 m de largura e liga os dois braços do porto.
    ground = x => abs(x) < 31 ? 0 : 1.4
    for (const side of sides) {
      block(side * 356, -.1, 0, 650, 3, 1320, white, asphalt)
      block(side * 32, 1.4, 0, 2, .25, 1320, 0x9c9c9b)
      block(side * 40, 1.39, 0, 12, .1, 1320, 0x3d4147)
      for (let z = -448; z < 448; z += 8) {
        block(side * 40, 1.46, z, .13, .02, 4, 0xffcb71)
        if (z % 24 === 0) {
          block(side * 33, 4, z, .11, 5.3, .11, 0x384659)
          block(side * 33, 6.6, z, .31, .8, .31, 0xffe4b8, light)
          block(side * 33, 7.1, z, .43, .15, .43, 0x384659)
          block(side * 31, 1.2, z, .75, 2.6, .8, 0x726668)
        }
      }
      // Quadras recuadas com coroamentos, frisos verticais e andares técnicos.
      for (let row = 0; row < (low ? 7 : 10); row++) {
        for (let lot = -11; lot <= 11; lot++) {
          if (row < 2 && abs(lot) === 3) continue
          const z = lot * 57 + random() * 6, x = side * (65 + row * 54 + random() * 3)
          const w = 29 + random() * 9, d = 26 + random() * 17
          const near = abs(z) < 430 && row < 7
          const style = floor(random() * 3)
          const trim = trims[style]
          const floors = 1 + floor(random() * (row === 0 ? 2 : 4))
          const h = floors * (32 + random() * 18)
          const base = h / floors
          const color = choose([white, 0xd2dee6, 0xcac4b8, 0xbcbac3])
          block(x, 3, z, w + 2, 4.5, d + 2, trim)
          for (let n = 0; n < floors; n++) {
            block(x, 5 + (n + .5) * base, z, w, base, d, color, facades[style])
          }
          block(x, h + 5, z, w + 1, 1, d + 1, trim)
          if (!near) continue
          solid(x, (h + 5) / 2, z, w, h + 5, d)
          const y = h + 5
          if (low && row > 1) continue
          for (const edge of sides) {
            block(x + edge * w * .5, y + .7, z, .42, 1.5, d, trim)
            block(x, y + .7, z + edge * d * .5, w, 1.5, .42, trim)
            if (style === 1) continue
            for (const t of [-.49, -.25, .25, .49]) {
              block(x + edge * w * .5, y * .5, z + d * t, .86, y, .7, trim)
              block(x + t * w, y * .5, z + edge * d * .5, .7, y, .86, trim)
            }
          }
          for (const edge of sides) {
            block(x + edge * 8, y + 1, z + d * .35, 4, 2.2, 3, 0x536777)
            add(tube, metal, x + edge * 8, y + 2.2, z + d * .35, 1, .4, 1, 0x36414c)
          }
          block(x, y + 3, z, w * .55, 6, d * .44, trim)
          solid(x, y + 3, z, w * .55, 6, d * .44)
          if (style === 0 || (row === 0 && lot === -1)) {
            add(tapered, metal, x, y + 11, z, w * .55, 10, d * .48, 0x749893)
            block(x, y + 16, z, 7, 2, 7, trim)
            block(x, y + 17, z, 6.4, .55, 6.4, accent, light)
            add(tube, metal, x, y + 26, z, .45, 20, .45, 0xa49474)
            add(tube, light, x, y + 36, z, .56, .98, .56, 0xff5941)
            solid(x, y + 11, z, w * .42, 10, d * .35)
            solid(x, y + 26, z, 1, 20, 1)
          }
        }
      }
    }
    for (const z of [-185, 165]) bridge(z)
    for (const side of sides) {
      for (const z of [-100, -18, 87]) {
        const x = 28.6 * side
        block(x, .86, z, 5.1, .7, 17, 0x867059)
        solid(x, .81, z, 5, 1.3, 17)
        for (let n = -8; n <= 8; n++) {
          block(x, 1.27, z + n, 5.2, .18, .96, 0xa48868)
          if (n % 4) continue
          add(tube, metal, 26.4 * side, .95, z + n, .33, 2.2, .33, 0x443f38)
          add(tube, light, 26.4 * side, 1.9, z + n, .34, .18, .34, 0xffd06f)
        }
      }
    }
    traffic()
    promenade()
    river()
  }

  function bridge(z) {
    const steel = 0x657d8b, cable = 0xcfb799
    block(0, 3.2, z, 72, 1.2, 11, steel)
    solid(0, 3.2, z, 72, 1.5, 11)
    for (const side of sides) {
      const x = 24 * side
      for (const edge of sides) {
        const nz = z + 5 * edge
        block(x, 13, nz, 2.2, 26, 2, steel)
        solid(x, 13, nz, 2.2, 26, 2)
        block(x, 26, nz, 1.3, 1.3, 1.3, 0xffbe75, light)
        beam(V(x, 25, nz), V(41 * side, 1.4, nz), .15, cable)
        for (let j = 0; j < 12; j++) {
          const y = 8 + 17 * (j / 12) ** 2
          const next = 8 + 17 * ((j + 1) / 12) ** 2
          const p = V(side * j * 2, y, nz)
          beam(p, V(side * (j + 1) * 2, next, nz), .14, cable)
          beam(p, V(p.x, 3.8, nz), .043, steel)
          block(p.x, y + .15, nz, .19, .19, .19, 0xffd08f, light)
        }
      }
      block(x, 22, z, 2, 1.8, 11, steel)
      solid(x, 22, z, 2, 1.8, 11)
      const q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -side * .167)
      block(43 * side, 2.1, z, 14.5, 1, 11, steel, metal, q)
    }
  }

  function traffic() {
    const cars = [], matrix = new THREE.Matrix4()
    for (let i = 0; i < 50; i++) {
      const dir = i % 2 ? 1 : -1
      cars.push({
        x: (i % 4 > 1 ? 40 : -40) + dir * 2.6,
        z: i * 19 - 465, v: dir * (i % 4 > 1 ? 13 : 10),
        color: choose([0x729cba, 0xffb72b, 0xd6d8d9, 0xa02725, 0x233541])
      })
    }
    const tire = new THREE.CylinderGeometry(.34, .34, .21, low ? 6 : 10).rotateZ(PI / 2)
    geometries.add(tire)
    const wheels = new THREE.InstancedMesh(tire, metal, cars.length * 4)
    for (let i = 0; i < wheels.count; i++) wheels.setColorAt(i, new THREE.Color(0x1e1d26))
    const vehicles = new THREE.InstancedMesh(box, metal, cars.length * 2)
    const lamps = new THREE.InstancedMesh(box, light, cars.length * 2)
    for (const group of [vehicles, lamps, wheels]) {
      group.frustumCulled = false
      group.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      root.add(group)
    }
    cars.forEach((car, i) => {
      vehicles.setColorAt(i * 2, new THREE.Color(car.color))
      vehicles.setColorAt(i * 2 + 1, new THREE.Color(0x2f434e))
      lamps.setColorAt(i * 2, new THREE.Color(0xfff4ca))
      lamps.setColorAt(i * 2 + 1, new THREE.Color(0xff3311))
    })
    function move(dt) {
      cars.forEach((car, i) => {
        car.z = (car.z + 1500 + dt * car.v) % 1000 - 500
        const {x, z, v} = car
        vehicles.setMatrixAt(i * 2, matrix.makeScale(1.86, .76, 4.4).setPosition(x, 2, z))
        vehicles.setMatrixAt(i * 2 + 1, matrix.makeScale(1.59, .63, 2.5).setPosition(x, 2.5, z))
        matrix.identity()
        for (let n = 0; n < 4; n++) {
          wheels.setMatrixAt(i * 4 + n, matrix.setPosition(x + (n % 2 ? .85 : -.85), 1.78, z + (n > 1 ? 1.35 : -1.35)))
        }
        const front = Math.sign(v) * 2.2
        matrix.makeScale(1.61, .12, .09)
        lamps.setMatrixAt(i * 2, matrix.setPosition(x, 2.1, z + front))
        lamps.setMatrixAt(i * 2 + 1, matrix.setPosition(x, 2.1, z - front))
      })
      vehicles.instanceMatrix.needsUpdate = lamps.instanceMatrix.needsUpdate = wheels.instanceMatrix.needsUpdate = true
    }
    move(0)
    updates.push(move)
  }

  function promenade() {
    const shelters = [-164, -104, -44, 16, 76, 136]
    const people = []
    for (const side of sides) {
      for (const z of shelters) {
        block(32.5 * side, 4.46, z, 2.8, .25, 8, 0x316776)
        block(31.08 * side, 4.44, z, .08, .12, 7.9, 0xffde8f, light)
        solid(32.5 * side, 4.46, z, 2.8, .25, 8)
        for (const end of sides) block(33.5 * side, 2.9, z + end * 3.6, .17, 3, .17, 0x364756)
      }
      for (let i = 0; i < (low ? 16 : 32); i++) {
        const dir = i % 2 ? 1 : -1
        people.push({
          x: side * (32.12 + dir * .32), dir, z: -167 + (i + random()) * (low ? 19 : 9.5),
          h: .91 + random() * .17, pace: 1.08 + random() * .55, phase: random() * 6,
          skin: choose([0xe4ac86, 0x9d6140, 0xc7885b, 0xffc599, 0x71422f]),
          coat: choose([0xe05c30, 0x368979, 0xe9bc54, 0x3e5c83, 0xa74356, 0xdde1dd]),
          pants: choose([0x29405e, 0x3f3130, 0x31313c]), wait: 0, refuge: null
        })
      }
    }
    // Perfis de revolução compartilhados. Cada referência usa o eixo Y local de 0 a 1.
    const fabric = material({ roughness: .88 })
    function profile(points, copies) {
      const shape = new THREE.LatheGeometry(points.map(([y, r]) => new THREE.Vector2(r, y)), low ? 5 : 7)
      const part = new THREE.InstancedMesh(shape, fabric, people.length * copies)
      part.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      part.frustumCulled = false
      part.castShadow = high
      geometries.add(shape)
      root.add(part)
      return part
    }
    const jacket = profile([[0,0],[0,.91],[.23,.82],[.78,1],[.89,.92],[1,.39],[1,0]], 1)
    const head = profile([[0,0],[.17,.48],[.28,.56],[.48,.95],[.8,1],[.96,.62],[1,0]], 3)
    const limb = profile([[0,0],[.06,.87],[.28,1],[.82,.71],[1,.62],[1,0]], 8)
    const ends = profile([[0,0],[.12,.85],[.45,1],[.8,.84],[1,0]], 6)
    const m = new THREE.Matrix4(), scale = V(), color = new THREE.Color()
    function walk(dt, pos, sun, weather, danger) {
      people.forEach((p, i) => {
        const near = danger && hypot(p.x - danger.x, 2.5 - danger.y, p.z - danger.z) < 46
        if (near && p.refuge === null) {
          p.dir = p.z > danger.z ? 1 : -1
          const exit = p.dir > 0 ? shelters.find(z => z > p.z + 5) : shelters.findLast(z => z < p.z - 5)
          p.refuge = (exit ?? (p.dir > 0 ? 136 : -164)) + (i % 7 - 3) * .88
          p.dir = Math.sign(p.refuge - p.z) || p.dir
        }
        const fleeing = p.refuge !== null
        const distance = fleeing ? abs(p.refuge - p.z) : Infinity
        const step = min(distance, dt * (fleeing ? p.pace + 3 : p.pace))
        p.z += step * p.dir
        if (distance < .01) {
          p.wait = near ? 0 : p.wait + dt
          if (p.wait > 3) { p.refuge = null; p.wait = 0 }
        } else if (!fleeing && abs(p.z + 14) > 156) p.dir = -Math.sign(p.z)
        const h = p.h, dir = p.dir
        p.phase += step * PI / ((fleeing ? 1.32 : .67) * h)
        const amount = min(1, distance * 2)
        const lean = (fleeing ? .14 : .024) * amount
        const hip = .86 + .034 * cos(p.phase * 2) * amount
        // A distância percorrida dita a fase da passada e o balanço dos braços.
        function part(batch, index, x, y, z, dy, dz, rx, rz, tint) {
          m.makeRotationX(Math.atan2(dz * dir, dy)).scale(scale.set(rx*h, hypot(dy,dz)*h, rz*h))
          batch.setMatrixAt(index, m.setPosition(p.x + x*h, 1.525 + h*y, p.z + dir*z*h))
          if (!dt) batch.setColorAt(index, color.setHex(tint))
        }
        part(jacket, i, 0, hip-.05, 0, .64, lean, .216, .14, p.coat)
        part(head, 3*i, 0, hip+.52, lean, .37, .032, .099, .119, p.skin)
        part(head, 3*i+1, 0, hip+.77, lean-.019, .145, .035, .11, .128, 0x35271f)
        part(head, 3*i+2, 0, hip+.728, lean+.112, .054, .02, .018, .027, p.skin)
        for (const side of sides) {
          const j = 2*i + (side > 0 ? 1 : 0)
          part(ends, 4*people.length + j, side*.041, hip+.74, lean+.124, .022, 0, .02, .014, 0x2c2521)
          const swing = sin(p.phase) * side * amount
          const lift = max(0, cos(p.phase) * side) * amount
          const ankle = .085 + lift * (fleeing ? .32 : .13)
          const stride = (fleeing ? .49 : .33) * swing
          const knee = stride * .5 + lift * .24 + .04
          const mid = (hip + ankle) * .5
          part(limb, 4*j, side*.1, hip+.04, 0, mid-hip-.08, knee, .098, .109, p.pants)
          part(limb, 4*j+1, side*.1, mid, knee, ankle-mid, stride-knee, .076, .081, p.pants)
          part(ends, 2*j, side*.1, ankle-.085, stride+.05, .124, 0, .073, .139, 0x231e1d)
          const elbow = lean - swing * (fleeing ? .23 : .14)
          const arm = hip + .19 + swing*swing*.057
          part(limb, 4*j+2, side*.214, hip+.49, lean, arm-hip-.52, elbow-lean, .074, .083, p.coat)
          const reach = fleeing ? .227 : .077 - swing * .14, drop = fleeing ? -.08 : -.225
          part(limb, 4*j+3, side*.214, arm, elbow, drop, reach, .062, .065, p.coat)
          part(ends, 2*j+1, side*.214, arm+drop-.101, elbow+reach, .145, 0, .042, .051, p.skin)
        }
      })
      for (const part of [head, jacket, limb, ends]) part.instanceMatrix.needsUpdate = true
    }
    walk(0)
    updates.push(walk)
  }

  function river() {
    // Facetas móveis da água. A cor da reflexão tende ao horizonte com o ângulo de visão.
    const clock = { value: 0 }, day = { value: 1 }
    const waves = paint(256, 256, ctx => {
      const data = ctx.createImageData(256, 256)
      for (let i = 0; i < 65536; i++) {
        const x = i % 256, y = floor(i / 256)
        const r = noise(x / 9, y / 4) * .69 + .31 * noise(x / 3, y / 2)
        data.data[i * 4] = 128 + 127 * r
        data.data[i * 4 + 3] = 255
      }
      ctx.putImageData(data, 0, 0)
    }, false)
    const water = material({ color: 0x194659, metalness: .24, roughness: .23 })
    water.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { phase: clock, daylight: day, waves: { value: waves } })
      shader.fragmentShader = 'uniform float phase, daylight; uniform sampler2D waves;\n' + shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `vec2 p = vUv * vec2(75., 1600.);
        float ripple = texture2D(waves, (p+vec2(phase, -phase))/22.).r - .5;
        ripple += texture2D(waves, (p+vec2(-phase, phase))/42.).r - .5;
        normal = normalize(normal + mat3(viewMatrix) * vec3(.025*sin(phase+p.y), 0., ripple*.3));
        float rim = pow(1.-max(0.,dot(normal,normalize(vViewPosition))), 3.);
        float shore = smoothstep(16., 31., abs(p.x - 37.5));
        float sparkle = smoothstep(.31, .56, ripple) * shore;
        totalEmissiveRadiance += (.15 + .85*daylight) * rim * vec3(.32, .48, .67) * (1. - .8*shore)
           + vec3(1., .6, .2) * sparkle;`
      )
    }
    water.defines = { USE_UV: '' }
    const plane = mesh(new THREE.PlaneGeometry(75, 1600), water)
    plane.rotation.x = -PI / 2
    updates.push((dt, pos, sun, weather) => {
      clock.value += dt * (weather === 'storm' ? 2.6 : 1)
      day.value = sun
    })
  }
  function orbital() {
    const collector = zone === 'sun'
    const enamel = collector ? 0xc87532 : 0xe8e5df
    const seam = 0x384861, trim = 0x98abbf
    const neon = collector ? 0xffc831 : 0x6affff
    const facets = new THREE.CylinderGeometry(1, 1, 1, low ? 12 : 24)
    const panels = material({
      metalness: .32, roughness: .25, emissive: collector ? 0x2a0c02 : 0x030b25,
      map: paint(256, 512, ctx => {
        ctx.fillStyle = '#a6936c'
        ctx.fillRect(0, 0, 256, 512)
        for (let i = 0; i < 256; i += 32) {
          for (let j = 0; j < 512; j += 32) {
            ctx.fillStyle = collector ? choose(['#94451c', '#ba561c', '#bd783c'])
              : choose(['#415688', '#485a95', '#404579', '#263877'])
            ctx.fillRect(i + 1, j + 1, 30, 30)
            ctx.fillStyle = '#f0d39c55'
            for (let u = 5; u <= 28; u += 6) ctx.fillRect(i + u, j, 1, 32)
          }
        }
      })
    })
    const label = material({ map: paint(512, 96, ctx => {
      ctx.fillStyle = '#1e304c'
      ctx.fillRect(0, 0, 512, 96)
      ctx.font = 'bold 72px sans-serif'
      ctx.fillStyle = '#ffecbd'
      ctx.textAlign = 'center'
      ctx.fillText(collector ? 'H É L I O' : 'A U R O R A', 256, 73)
      ctx.fillStyle = '#ec632b'
      ctx.fillRect(0, 0, 10, 96)
      ctx.fillRect(502, 0, 10, 96)
    }) })

    // Módulos de acoplagem pressurizados. O eixo longo é o eixo Z.
    const axis = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), PI / 2)
    function portModule(x, y, z, r, length) {
      const h = length * .5
      function cylinder(offset, radius, depth, c, mat = metal) {
        add(facets, mat, x, y, z + offset, radius, depth, radius, c, axis)
      }
      cylinder(0, r, length, enamel)
      solid(x, y, z, r * 1.8, r * 1.8, length + 3.1)
      for (const side of sides) {
        cylinder(h * side, r * 1.04, .7, seam)
        cylinder((h + .48) * side, r * .92, .55, trim)
        cylinder((h + .94) * side, r * .79, .58, seam)
        cylinder((h + 1.3) * side, r * .61, .37, neon, light)
        cylinder((h + 1.52) * side, r * .57, .36, seam)
        cylinder((h + 1.7) * side, r * .41, .32, trim)
        cylinder((h + 1.89) * side, r * .34, .32, 0x132134)
        for (const t of [.35, .73]) cylinder(t * h * side, r * 1.04, .27, trim)
        block(x + r * side, y, z, .3, .84, length, 0x963b13)
        for (let i = -2; i <= 2; i++) {
          block(x + r * side * .99, y + .56, z + i * h * .32, .41, .45, h * .21, neon, light)
        }
      }
    }

    // Anéis de retenção em fatias: a caixa de colisão não bloqueia a passagem pelo centro.
    function wheel(x, y, z, radius) {
      const at = (i, r = radius, dz = 0) => V(x + cos(i * PI / 16) * r, y + sin(i * PI / 16) * r, z + dz)
      for (let i = 0; i < 32; i++) {
        const a = at(i), b = at(i + 1)
        beam(a, b, 2.65, i % 4 ? enamel : trim, metal, box)
        obstacles.push(new THREE.Box3().setFromPoints([a, b]).expandByScalar(1.36))
        for (const side of sides) {
          beam(at(i, radius - 2.6, side), at(i+1, radius - 2.6, side), .39, seam, metal, box)
          beam(at(i, radius - 2.6, side), at(i + 1, radius, side), .18, trim, metal, box)
        }
        beam(at(i, radius, 1.35), at(i+1, radius, 1.35), .25, neon, light, box)
        if (i % 4) continue
        portModule(a.x, a.y, z, 2.8, 7)
        if (collector) continue
        const inner = at(i, 8)
        beam(a, inner, 1.12, trim)
        for (let j = 0; j < 5; j++) {
          const p = at(i, 9 + (j + .5) * (radius - 9) / 5)
          solid(p.x, p.y, p.z, abs(cos(i * PI / 16)) * 7 + 2, abs(sin(i * PI / 16)) * 7 + 2, 2.2)
        }
      }
    }

    const z = -188, y = 48
    wheel(0, y, z, 42)
    if (collector) {
      wheel(0, y, -260, 34)
      wheel(0, y, -320, 28)
      plasma()
    } else {
      portModule(0, y, z, 10, 26)
      block(0, y + 12.5, z + 1, 22, 4.1, 2, white, label)
      solid(0, y + 12.5, z + 1, 22, 4.1, 2)
    }
    for (const side of sides) {
      // Treliças em X conectam os coletores ao cilindro central.
      for (let i = 0; i < 20; i++) {
        const x = (42 + i * 6) * side
        for (const edge of sides) {
          beam(V(x, y + 1.6 * edge, z), V(x + side * 6, y + 1.6 * edge, z), .34, enamel, metal, box)
          beam(V(x, y + 1.6 * edge, z), V(x + side * 6, y - 1.6 * edge, z), .23, trim, metal, box)
        }
      }
      solid(side * 102, y, z, 120, 3.4, 1)
      for (const i of [0, 1, 2, 3, 4, 5]) {
        const x = side * (76 + i * 15)
        for (const edge of sides) {
          const cy = y + edge * 21
          block(x, cy, z, 13, 36, .57, trim)
          block(x, cy, z, 12.5, 35.4, .75, white, panels)
          block(x, y + edge * 20, z, .3, 39, .88, seam)
          solid(x, cy, z, 13, 36, 1)
        }
      }
      // Espinha central e módulos próximos em perspectiva.
      const x = 53 * side, reach = side === 1 ? 213 : 129
      for (const edge of sides) {
        block(x + edge * 2, y, z + reach * .5, .65, .68, reach, trim)
        for (let i = 0; i < reach - 6; i += 6) {
          beam(V(x + edge * 2, y, z + i), V(x - edge * 2, y, z + i + 6), .29, enamel, metal, box)
        }
      }
      solid(x, y, z + reach * .5, 4.3, .86, reach)
      for (let i = 0; i <= reach; i += 60) {
        const nz = z + i
        portModule(x, y, nz, 5, 22)
        block(x, y + 5, nz, 14, 3, 5, trim)
        block(x, y + 5, nz + 2.56, 13, 2.55, .22, white, label)
        solid(x, y + 5, nz, 14, 3, 5)
        block(x, y + 13, nz, .4, 15, .4, trim)
        add(tube, light, x, y + 20.3, nz, .42, .8, .42, 0xff4320)
        block(x, y - 10, nz, 3, 20, 2, seam)
        solid(x, y - 10, nz, 3, 20, 2)
        portModule(x, y - 21, nz, 3.65, 13)
        for (const edge of sides) {
          const offset = edge * 12
          block(x + offset, y - 21, nz, 18, .73, 1, trim)
          block(x + offset, y - 21, nz - .68, 15, 9, .36, white, panels)
          solid(x + offset, y - 21, nz, 17, 9, 1.6)
        }
      }
    }
  }

  function plasma() {
    // O vento solar viaja pelo túnel em direção ao jogador.
    const n = low ? 430 : 950, radius = new Float32Array(n), phase = new Float32Array(n)
    const geometry = new THREE.BufferGeometry()
    const positions = new THREE.BufferAttribute(new Float32Array(n * 3), 3)
    const colors = new THREE.BufferAttribute(new Float32Array(n * 3), 3)
    for (let i = 0; i < n; i++) {
      radius[i] = 3 + random() * 15
      phase[i] = random() * Math.PI * 2
      colors.setXYZ(i, 1, .08 + random() * .65, .03)
    }
    geometry.setAttribute('position', positions)
    geometry.setAttribute('color', colors)
    const spark = paint(48, 48, ctx => {
      const gradient = ctx.createRadialGradient(24, 24, 0, 24, 24, 24)
      gradient.addColorStop(0, '#fff')
      gradient.addColorStop(.31, '#ffffffce')
      gradient.addColorStop(1, '#ffffff00')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 48, 48)
    })
    const particles = new THREE.Points(geometry, material({
      map: spark, vertexColors: true, size: 2.7, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false
    }, THREE.PointsMaterial))
    root.add(particles)
    particles.frustumCulled = false
    geometries.add(geometry)
    glow(0, 48, -185, 0xff6e21, 3800, 110)
    updates.push(() => {
      for (let i = 0; i < n; i++) {
        const t = (time * .18 + i / n) % 1
        const a = phase[i] + time * .9 + t * 4
        const r = radius[i] * (1 + t * t * t * 4)
        positions.setXYZ(i, r * cos(a), 48 + r * sin(a), -330 + t * 350)
      }
      positions.needsUpdate = true
    })
  }
  // Terreno por grade não uniforme. O centro concentra os triângulos perto da rota.
  function landscape() {
    const lunar = zone === 'moon', wall = zone === 'wall'
    const craters = []
    if (lunar) {
      for (let i = 0; i < 94; i++) {
        const d = 35 + random() * 475, a = 2 * PI * random()
        craters.push([cos(a) * d, sin(a) * d, 8 + random() ** 2 * 53])
      }
      craters.push([67, -30, 44], [-63, -89, 56], [-7, -235, 62])
    }
    function elevation(x, z) {
      const mountains = noise(x / 121, z / 119) * .54 + noise(x / 72, z / 56) * .27
        + noise(x / 25, z / 22) * .14 + noise(x / 9, z / 10) * .05
      const edge = max(abs(x) - 28, -z - 155, z - 95)
      const outer = smooth(0, 150, edge)
      if (wall) {
        const ridge = exp(-((x - path(z)) ** 2) / 260) * smooth(0, 12, edge)
        const hill = 13 + 5 * sin(z * .047) + 4 * cos(z * .093)
        return 1.3 + mountains + outer * (83 + 138 * mountains) + ridge * hill
      }
      if (lunar) {
        let y = 1.2 + mountains * (1.4 + 46 * outer) + 19 * outer
        for (const [cx, cz, radius] of craters) {
          if (abs(x - cx) > radius * 1.5 || abs(z - cz) > radius * 1.5) continue
          const t = hypot(x - cx, z - cz) / radius
          y += radius * (.14 * exp(-((t - .93) ** 2) * 28) - .23 * max(0, 1 - t * t))
        }
        return max(.07, y * smooth(-30, 30, edge) + .48 + .36 * noise(x / 7, z / 7))
      }
      // Cone erodido com cratera afundada. A drenagem segue as ravinas radiais.
      const r = hypot(x, z + 292)
      const a = Math.atan2(z + 292, x)
      const furrow = 12 * noise(cos(a) * 18, sin(a) * 18)
      const cone = 131 * (1 - smooth(22, 184, r)) - 27 * (1 - smooth(8, 28, r))
      return max(0, 1.15 + mountains * 2 + outer * (32 + 40 * mountains + furrow)
        + cone * smooth(0, 50, edge))
    }

    const n = low ? 132 : high ? 256 : 192, stride = n + 1
    const grid = new THREE.PlaneGeometry(1, 1, n, n).rotateX(-PI / 2)
    const { position, uv } = grid.attributes
    const tint = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3)
    const axis = Array.from({length: stride}, (_, i) => {
      const t = 2 * i / n - 1
      return 252 * t + 1100 * t ** 7
    })
    const tile = wall ? 21 : lunar ? 28 : 32
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const k = i + j * stride, x = axis[i], z = axis[j], y = elevation(x, z)
      position.setXYZ(k, x, y, z)
      uv.setXY(k, x / tile, -z / tile)
      const shade = .86 + .2 * noise(x / 21, z / 21) + .15 * noise(x / 7, z / 10)
      if (wall) {
        const f = smooth(.28, .87, abs(noise(x / 16, z / 23)))
        tint.setXYZ(k, (.81 + f * .4) * shade, (.98 + f * .16) * shade, (.69 + f * .24) * shade)
      } else if (lunar) tint.setXYZ(k, shade, shade, shade * 1.04)
      else tint.setXYZ(k, shade * .6, shade * .48, shade * .49)
    }
    grid.setAttribute('color', tint)
    grid.computeVertexNormals()
    const surface = pbr(wall ? 'aerial_grass_rock' : 'aerial_rocks_02', 1, 1, { vertexColors: true })
    mesh(grid, surface)
    if (lunar) {
      surface.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
          `#include <map_fragment>
          float rock = dot(diffuseColor.rgb, vec3(.26,.65,.09));
          diffuseColor.rgb = vec3(.035 + rock*.55) * vec3(.85,.9,1.02);`)
      }
    }

    // Interpolação baricêntrica nas mesmas duas faces da PlaneGeometry.
    function locate(x) {
      let lo = 0, hi = n
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1
        if (x < axis[mid]) hi = mid
        else lo = mid
      }
      return lo
    }
    ground = (x, z) => {
      const i = locate(x), j = locate(z), k = j * stride + i
      const u = (x - axis[i]) / (axis[i+1] - axis[i])
      const v = (z - axis[j]) / (axis[j+1] - axis[j])
      const h = index => position.getY(index)
      return u + v <= 1
        ? h(k) * (1 - u - v) + h(k+1) * u + h(k + stride) * v
        : h(k + stride + 1) * (u + v - 1) + h(k + 1) * (1 - v) + h(k + stride) * (1 - u)
    }
    // A oclusão de contato fica gravada nas cores dos vértices, também no perfil sem sombras.
    shadeGround = (x, z, radius, strength) => {
      const i0 = locate(x - radius), i1 = locate(x + radius)
      const j0 = locate(z - radius), j1 = locate(z + radius)
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = i + stride * j
        const d = hypot(x - axis[i], z - axis[j])
        if (d >= radius) continue
        const v = 1 - strength * (1 - smooth(.1, 1, d / radius))
        tint.setXYZ(k, tint.getX(k) * v, tint.getY(k) * v, tint.getZ(k) * v)
      }
    }
    if (wall) {
      ramparts()
      grove()
    } else {
      scree(lunar)
      if (!lunar) volcano(surface)
    }
  }

  function scree(lunar) {
    const stone = new THREE.IcosahedronGeometry(1, 0)
    const rockMat = material({ flatShading: true })
    for (let i = 0; i < (low ? 610 : 1650); i++) {
      const d = 310 * random() + 2, a = random() * 2 * PI
      const x = cos(a) * d, z = sin(a) * d
      const size = (.08 + 1.55 * random() ** 6) * (abs(x) < 35 ? .34 : 1)
      const color = lunar ? choose([0x676774, 0x52505a, 0x8a8791]) : choose([0x372b2a, 0x52413e])
      add(stone, rockMat, x, ground(x, z), z, size, size * .73, size * 1.5, color, a)
    }
  }

  function path(z) {
    return -54 - 8 * sin(z * .042) - 6 * cos(z * .022) + 92 * smooth(155, 231, -z)
  }
  function ramparts() {
    const granite = pbr('castle_brick_02_white', 1.7, 4)
    const bricks = pbr('castle_wall_slates', 1.2, 1)
    const slate = 0x73828c, stone = 0xbac1bf
    const roof = new THREE.CylinderGeometry(.37, .71, 1, 4).rotateY(PI / 4)
    const gable = pbr('roof_slates_02', 3, 1)
    const at = z => V(path(z), ground(path(z), z) + 7.2, z)
    for (let z = -380; z <= 372; z += 4) {
      const a = at(z), b = at(z + 4)
      const p = a.clone().lerp(b, .5), dir = b.clone().sub(a)
      shadeGround(p.x, p.z, 13, .39)
      const len = dir.length(), yaw = Math.atan2(dir.x, dir.z)
      const side = V(cos(yaw), 0, -sin(yaw))
      const slope = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-Math.asin(dir.y / len), yaw, 0, 'YXZ'))
      block(p.x, p.y - 7.3, p.z, 7.8, 14, len + 1.25, stone, granite, yaw)
      block(p.x, p.y - .13, p.z, 8, .55, len + .69, stone, bricks, slope)
      solid(p.x, p.y - 5, p.z, 8, 10, len)
      for (const edge of sides) {
        const rail = p.clone().addScaledVector(side, edge * 3.77)
        block(rail.x, p.y + .55, rail.z, .56, .91, len + .58, slate, bricks, slope)
        for (let n = 0; n < 3; n++) {
          const q = rail.clone().addScaledVector(dir, n / 3 - 1 / 3)
          block(q.x, q.y + 1.39, q.z, .68, .92, .96, stone, bricks, yaw)
          block(q.x, q.y + 1.89, q.z, .75, .17, 1.04, 0x555755, metal, yaw)
        }
      }
      if (z % 76) continue
      const y = p.y
      block(p.x, y - 7, p.z, 13, 16, 13, stone, granite)
      block(p.x, y + 1, p.z, 13.7, .76, 13.7, slate)
      block(p.x, y + 5, p.z, 11.8, 7.5, 11.8, stone, granite)
      solid(p.x, y - 2.5, p.z, 13, 25, 13)
      for (const edge of sides) {
        for (const t of [-3.45, 0, 3.45]) {
          // Recessos em arco, vergas e peitoris.
          for (const dirX of [true, false]) {
            const offset = edge * 5.92
            const x = p.x + (dirX ? offset : t), z = p.z + (dirX ? t : offset)
            block(x, y + 4.32, z, dirX ? .09 : 1.9, 3.15, dirX ? 1.9 : .09, 0x211e22)
            const cap = new THREE.Quaternion().setFromAxisAngle(dirX ? V(0,0,1) : V(1,0,0), PI / 2)
            add(tube, metal, x, y + 5.8, z, .95, .08, .95, 0x211e22, cap)
          }
        }
      }
      block(p.x, y + 8.6, p.z, 13.2, .47, 13.2, 0x754838)
      add(roof, gable, p.x, y + 10, p.z, 14, 2.7, 14, 0x88989d)
      block(p.x, y + 11.4, p.z, 9.5, .5, 1, slate)
    }
  }

  function grove() {
    // Copas em planos cruzados com teste de transparência sem ordenação.
    const tree = paint(128, 160, ctx => {
      ctx.fillStyle = '#534539'
      ctx.fillRect(60, 69, 8, 91)
      for (let j = 0; j < 380; j++) {
        const a = random() * 2 * PI, r = sqrt(random())
        const x = cos(a) * r * 49 + 64, y = sin(a) * r * 56 + 69
        const c = floor(240 - y * .8 - random() * 66)
        ctx.fillStyle = 'rgb(' + [c, c, c].join(',') + ')'
        ctx.beginPath()
        ctx.arc(x, y, random() * 10 + 1, 0, 2 * PI)
        ctx.fill()
      }
    })
    const leaf = material({ map: tree, alphaTest: .42, side: THREE.DoubleSide, color: 0xbed2bd }, THREE.MeshBasicMaterial)
    updates.push((dt, pos, sun) => leaf.color.setRGB(.12 + .45 * sun, .15 + .52 * sun, .14 + .36 * sun))
    const plane = new THREE.PlaneGeometry(1, 1).translate(0, .48, 0)
    for (let i = 0; i < (low ? 3600 : 8700); i++) {
      const x = random() * 880 - 440, z = random() * 860 - 430
      if (abs(x) < 28 || abs(x - path(z)) < 6) continue
      const y = ground(x, z), h = random() * 8 + 4
      const tint = choose([0x65883a, 0x367144, 0x8b9b47, 0x226149, 0xc4803e])
      const a = random() * PI
      shadeGround(x, z, h * .81, .64)
      for (const yaw of [a, a + PI / 2]) add(plane, leaf, x, y, z, h, h, h, tint, yaw)
    }
  }
  function volcano(basalt) {
    // A máscara estática define os leitos. A textura de crosta se desloca
    // sobre eles e a lista de áreas frias interrompe a emissão local.
    const rivers = paint(1024, 1024, ctx => {
      ctx.setTransform(2, 0, 0, 2, 512, 768)
      ctx.fillStyle = '#000'
      ctx.fillRect(-256, -384, 512, 512)
      ctx.strokeStyle = '#fff'
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.shadowBlur = 13
      ctx.shadowColor = '#aaa'
      function channel(points, width) {
        ctx.lineWidth = width
        ctx.beginPath()
        const route = new THREE.CatmullRomCurve3(points.map(([x,z]) => V(x, 0, z)))
        for (const p of route.getSpacedPoints(points.length * 9)) {
          ctx.lineTo(p.x + (random() - .5) * 3, p.z)
        }
        ctx.stroke()
      }
      ctx.fillStyle = 'white'
      ctx.beginPath()
      ctx.arc(0, -292, 18.5, 0, 2 * PI)
      ctx.fill()
      channel([[0,-292], [11,-263], [2,-235], [12,-176], [-6,-154], [-2,-134], [-10,-87], [1,-63], [-12,-25], [-8,-6], [6,5], [11,28]], 12)
      channel([[-8,-99], [14,-86], [21,-69], [17,-47], [25,-38], [18,-21], [6,5]], 6)
      channel([[12,-176], [30,-159], [35,-100], [70,-63], [77,4], [134,46]], 8)
      channel([[-1,-292], [-27,-259], [-29,-224], [-61,-190], [-42,-121], [-32,-114], [-41,-76], [-12,-25]], 8)
      channel([[0,-292], [-56,-269], [-88,-246], [-141,-234], [-195,-152]], 8)
      channel([[4,-292], [33,-290], [72,-248], [127,-224], [165,-156], [155,-72]], 10)
    }, false)
    rivers.flipY = false
    rivers.wrapS = rivers.wrapT = THREE.ClampToEdgeWrapping
    const crust = paint(256, 256, ctx => {
      const data = ctx.createImageData(256, 256)
      for (let i = 0; i < 256 ** 2; i++) {
        const x = i % 256, y = floor(i / 256)
        const v = noise(x / 16, y / 11) * .63 + noise(x / 5, y / 3) * .37
        data.data[i * 4] = 127 + v * 128
        data.data[i * 4 + 3] = 255
      }
      ctx.putImageData(data, 0, 0)
    }, false)
    const flow = { value: 0 }
    const cold = Array.from({length: 6}, () => new THREE.Vector2(900, 900))
    chill = (x, z) => {
      cold.unshift(new THREE.Vector2(x, z))
      cold.pop()
    }
    basalt.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { rivers: { value: rivers }, crust: { value: crust }, flow, cold: { value: cold } })
      shader.fragmentShader = `uniform sampler2D rivers, crust;
        uniform float flow;
        uniform vec2 cold[6];\n` + shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `vec2 pointXZ = vMapUv * vec2(32., -32.);
        float river = texture2D(rivers, (pointXZ + vec2(256., 384.)) / 512.).r;
        float frozen = 0.;
        for (int k = 0; k < 6; k++) {
          frozen = max(frozen, 1.-smoothstep(8., 24., distance(pointXZ, cold[k])));
        }
        float hot = texture2D(crust, (pointXZ - vec2(0., flow)) / 28.).r;
        hot += .24 * texture2D(crust, (pointXZ + vec2(flow, 0.)) / 7.).r;
        float pulse = .55 + .45*sin(flow*2.8);
        vec3 magma = mix(vec3(.34,.007,0.), vec3(4.,.51,.014), smoothstep(.49, .84, hot));
        totalEmissiveRadiance += river * mix(magma * (.74 + .41*pulse), vec3(.04,.24,.42), frozen);
        diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(.26,.65,.09))) * vec3(.59,.57,.66);
        diffuseColor.rgb *= mix(1., .11, smoothstep(.0,.25,river));`
      )
    }
    updates.push(dt => { flow.value += dt * 1.25 })

    const smoke = paint(128, 128, ctx => {
      const data = ctx.createImageData(128, 128)
      for (let i = 0; i < 128 ** 2; i++) {
        const x = i % 128, y = floor(i / 128)
        const r = hypot(x - 64, y - 64) / 63
        const n = .75 + noise(x / 23, y / 17) * .4 + noise(x / 6, y / 6) * .17
        data.data.set([255, 255, 255, 250 * n * (1 - smooth(.16, 1, r))], i * 4)
      }
      ctx.putImageData(data, 0, 0)
    })
    const clouds = material({map: smoke, size: 115, transparent: true, opacity: .79,
      vertexColors: true, depthWrite: false}, THREE.PointsMaterial)
    const plume = new THREE.BufferGeometry()
    const count = 33
    const pos = new THREE.BufferAttribute(new Float32Array(3 * count), 3)
    const colors = new THREE.BufferAttribute(new Float32Array(3 * count), 3)
    plume.setAttribute('position', pos)
    plume.setAttribute('color', colors)
    const column = new THREE.Points(plume, clouds)
    column.frustumCulled = false
    root.add(column)
    geometries.add(plume)
    glow(0, 174, -292, 0xff3305, 5100, 155)
    updates.push(() => {
      for (let i = 0; i < count; i++) {
        const t = (i / count + time * .04) % 1
        // O vento sopra para leste, em ângulo com as línguas de lava.
        pos.setXYZ(i, 265 * t * t + 17 * sin(i * 26), 141 + t * 165 + sin(i * 18) * 9,
          -292 - 72 * t + 12 * cos(i * 4.1))
        const c = .022 + .09 * t + .012 * sin(i)
        colors.setXYZ(i, c + 2 * exp(-t * 23), c * .87 + .11 * exp(-t * 18), c * .86)
      }
      pos.needsUpdate = colors.needsUpdate = true
    })
  }
  function installations() {
    // Os postos ficam fora da linha de aproximação aos objetivos.
    const alloy = 0xbab9b2, graphite = 0x465364
    const tower = new THREE.CylinderGeometry(.72, 1, 1, 18)
    const bowl = new THREE.LatheGeometry(
      Array.from({length: 9}, (_, i) => new THREE.Vector2(.125 * i, .42 * (i / 8) ** 2)), 32)
    const silver = material({ side: THREE.DoubleSide, roughness: .22, metalness: .38 })
    const eye = new THREE.SphereGeometry(1, 18, 8)
    function dish(x, z, h, r) {
      const y = ground(x, z)
      shadeGround(x, z, r * 1.25, .65)
      const mount = V(x, y + h, z)
      add(tower, metal, x, y + (h - 2) / 2, z, r * .44, h + 2, r * .44, graphite)
      solid(x, y + h * .5, z, r * .71, h, r * .71)
      for (let j = 0; j < 5; j++) {
        const radius = r * (.47 - j * .023)
        add(tube, metal, x, y + h * j * .2, z, radius, .35, radius, alloy)
      }
      add(eye, metal, x, y + h, z, 2.1, 2.1, 2.1, 0xc6782c)
      const aim = V(-.68 * Math.sign(x), .51, .52).normalize()
      const rotation = new THREE.Quaternion().setFromUnitVectors(up, aim)
      const center = mount.clone().addScaledVector(aim, 1.9)
      const feed = center.clone().addScaledVector(aim, r * .73)
      add(bowl, silver, center.x, center.y, center.z, r, r, r, alloy, rotation)
      solid(center.x, center.y, center.z, 1.75 * r, 1.71 * r, 1.72 * r)
      for (let i = 0; i < 16; i++) {
        const a = i * PI / 8
        const p = V(r * cos(a), r * .42, r * sin(a)).applyQuaternion(rotation).add(center)
        beam(mount, p, .09, graphite, metal, box)
        if (i % 4 === 0) beam(feed, p, .08, graphite, metal, box)
      }
      add(eye, light, feed.x, feed.y, feed.z, .41, .41, .41, 0x94e7ff)
    }
    if (zone === 'moon') {
      dish(42, -68, 13, 9)
      dish(-48, -83, 17, 12)
      const skin = material({metalness: .24, roughness: .3})
      // Base em módulos sobre sapatas apoiadas nas alturas efetivas do regolito.
      for (const x of [44, 52, 60]) {
        const z = -42, y = 12
        const q = new THREE.Quaternion().setFromAxisAngle(V(1,0,0), PI / 2)
        add(tube, skin, x, y, z, 3.6, 18, 3.6, alloy, q)
        solid(x, y, z, 7, 7, 18)
        for (const side of sides) {
          add(tube, metal, x, y, z + side * 9, 3.86, 1.2, 3.86, graphite, q)
          add(tube, skin, x, y, z + side * 9.7, 3.26, .38, 3.26, 0xd69435, q)
          add(tube, light, x, y, z + side * 10, 2, .38, 2, 0x95cbff, q)
          add(tube, metal, x, y, z + side * 10.2, 1.74, .34, 1.74, graphite, q)
          const pin = z + side * 7
          beam(V(x, ground(x, pin) - 2, pin), V(x, y - 2, pin), .7, graphite)
        }
      }
    } else if (zone === 'wall') {
      dish(35, -70, 16, 5)
      dish(51, -61, 10, 3)
    } else if (zone === 'etna') {
      dish(52, -130, 18, 9)
      // Vila nas encostas, telhas de barro e terracota.
      const roof = new THREE.CylinderGeometry(.11, .71, 1, 4).rotateY(PI / 4)
      const clay = pbr('clay_roof_tiles_02', 2.3, 1)
      const plaster = pbr('rough_plaster_03', 2, 2)
      for (let i = 0; i < 22; i++) {
        const x = (52 + i % 5 * 12) * (i < 11 ? 1 : -1)
        const z = -41 + i % 11 * 9
        const y = ground(x, z)
        const h = 5 + random() * 6
        const facade = choose([0xdbad86, 0xe9d2af, 0xeecfb1])
        shadeGround(x, z, 10, .69)
        block(x, y + h/2 - 12, z, 8, h + 24, 9, facade, plaster)
        block(x, y + h, z, 8.7, .26, 9.7, 0x61392a)
        block(x, y + h - 3.8, z, 8.3, .26, 9.3, 0x997456)
        block(x + 2, y + h + 1.7, z - 2.4, .83, 2.62, .83, 0x925848)
        block(x + 2, y + h + 3.15, z - 2.4, 1.09, .26, 1.09, 0x634439)
        block(x, y + 1.4, z + 4.61, 1.75, 3.2, .31, 0x473626)
        add(roof, clay, x, y + h + 1.2, z, 9, 2.4, 10, 0xbb7755)
        solid(x, y + (h+2)/2, z, 8, h + 2, 9)
        for (const side of sides) {
          for (const t of [-2, 2]) {
            const sill = y + h - 3.06
            const nx = x + side * 4.18, nz = z + side * 4.65
            block(x + t, sill, nz, 1.96, .2, .5, 0xdbc9af)
            block(nx, sill, z + t, .5, .2, 1.96, 0xdbc9af)
            block(x + t, sill + 1, nz, 1.4, 1.85, .18, 0x213444)
            block(nx, sill + 1, z + t, .14, 1.85, 1.46, 0xffce81, light)
            block(nx + side * .05, sill + 1, z + t, .17, 1.85, .11, 0x302821)
            block(nx + side * .05, sill + 1.25, z + t, .17, .12, 1.47, 0x302821)
            for (const offset of [-.92, .92]) {
              block(x + t + offset, sill + 1, nz, .4, 1.86, .15, 0x27403c)
              block(nx, sill + 1, z + t + offset, .15, 1.86, .4, 0x27403c)
            }
            if (h > 7) block(nx, sill - 1.6, z + t, .14, 1.62, 1.46, 0x253341)
          }
        }
      }
    }
  }
}
