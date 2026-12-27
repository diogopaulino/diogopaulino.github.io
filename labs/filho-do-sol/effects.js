import * as T from 'three'
const V = (...v) => new T.Vector3(...v)
export function effects(scene) {
  const pool = []
  const soft = document.createElement('canvas')
  soft.width = soft.height = 64
  const ctx = soft.getContext('2d')
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  for (const [t, a] of [[0, 1], [.32, .63], [1, 0]]) gradient.addColorStop(t, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64)
  const feather = new T.CanvasTexture(soft)
  const shade = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({
    color: 0x050914,
    transparent: true,
    depthWrite: false,
    map: feather
  }))
  scene.add(shade)

  function ground(p, y, g, zone, sun) {
    const h = p.y - y
    shade.visible = g > 0 && h < 18
    shade.position.set(p.x, y + .08, p.z)
    shade.scale.setScalar(1.85 + h * .28)
    shade.material.opacity = (1 - h / 18) * (.32 + sun * .48)
  }
  // O relevo base permanece intacto. Cada impacto acrescenta uma marca
  // escura e uma borda de regolito. Limite de oito marcas por visita.
  const scars = Array.from({
    length: 8
  }, () => {
    const obj = new T.Mesh(new T.RingGeometry(.001, 1, 40, 4).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide
      }))
    const geo = obj.geometry
    const xyz = geo.getAttribute('position')
    const colors = []
    for (let i = 0; i < xyz.count; i++) {
      const j = Math.floor(i / 41)
      const h = [.001, .002, .025, .13, 0][j]
      xyz.setY(i, h * (.72 + Math.random() * .45))
      const c = [.045, .06, .115, .26, .13][j]
      colors.push(c, c, c * 1.1)
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    obj.visible = false;
    scene.add(obj)
    return obj
  })
  let last = 0

  function impact(p, y, speed) {
    const obj = scars[last++ % scars.length]
    obj.visible = true;
    obj.position.set(p.x, y + .04, p.z)
    obj.scale.setScalar(Math.min(6, 1 + speed * .08))
  }

  function clear() {
    shade.visible = laser.visible = ring.visible = cloud.visible = false;
    for (const x of scars) x.visible = false;
    for (const x of pool) {
      x.life = 0;
      x.obj.visible = false
    }
  }

  const mat = (color, opacity) => new T.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide
  })
  const ring = new T.Mesh(new T.TorusGeometry(1, .025, 8, 80), mat(0xffc15c, .92))
  const band = new T.Mesh(new T.TorusGeometry(1, .12, 8, 80), mat(0xff8f31, .24))
  ring.add(band)
  const lamp = new T.PointLight(0xff9229, 0, 18)
  const laser = new T.Mesh(new T.CylinderGeometry(.05, .08, 1, 8), mat(0xff7336, 1))
  laser.visible = false
  scene.add(ring, laser, lamp)
  const trailGeo = new T.BufferGeometry()
  const streak = new T.BufferAttribute(new Float32Array(120 * 6), 3)
  trailGeo.setAttribute('position', streak)
  const lines = new T.LineSegments(trailGeo, new T.LineBasicMaterial({
    color: 0xffcd82,
    transparent: true,
    opacity: .4,
    blending: T.AdditiveBlending,
    depthWrite: false
  }))
  lines.frustumCulled = false
  scene.add(lines)
  // Reutiliza os mesmos 12 lotes de faíscas. A gravidade local afeta
  // o arco da trajetória, sem criar corpos de colisão para cada partícula.
  for (let k = 0; k < 12; k++) {
    const geo = new T.BufferGeometry(),
      pos = new T.BufferAttribute(new Float32Array(54 * 3), 3)
    geo.setAttribute('position', pos)
    const obj = new T.Points(geo, new T.PointsMaterial({
      size: .19,
      map: feather,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending
    }))
    obj.frustumCulled = obj.visible = false
    scene.add(obj)
    pool.push({
      obj,
      pos,
      vectors: Array.from({
        length: 54
      }, () => V().randomDirection().multiplyScalar(2 + Math.random() * 9)),
      life: 0
    })
  }
  let cursor = 0

  function burst(p, color = 0xffbf5d, force = 1) {
    const puff = pool[cursor++ % pool.length]
    puff.obj.position.copy(p);
    puff.obj.visible = true
    puff.obj.material.color.setHex(color)
    puff.obj.material.size = .24 * force
    puff.life = 1;
    puff.force = force
  }

  function beam(from, to, color) {
    laser.visible = true
    laser.position.lerpVectors(from, to, .5)
    laser.scale.y = from.distanceTo(to)
    laser.quaternion.setFromUnitVectors(V(0, 1, 0), to.clone().sub(from).normalize())
    laser.material.color.setHex(color)
    lamp.color.setHex(color);
    lamp.position.copy(to);
    lamp.intensity = 18
  }
  // Ao materializar o vilão, partículas externas convergem para o corpo
  // em três fluxos curvos. A poeira desacelera e se apaga no fim da tomada.
  const dust = new T.BufferAttribute(new Float32Array(480 * 3), 3)
  const cloud = new T.Points(new T.BufferGeometry().setAttribute('position', dust),
    new T.PointsMaterial({map: feather, color: 0xffbb59, transparent: true, size: .085,
      depthWrite: false, blending: T.AdditiveBlending}))
  cloud.visible = cloud.frustumCulled = false
  scene.add(cloud)

  function coalesce(center, fraction, reduce) {
    const envelope = Math.sin(Math.PI * fraction)
    if (reduce || envelope < .01) return
    lamp.position.copy(center)
    lamp.position.z += 1.45
    lamp.position.y += .74
    lamp.color.setHex(0xffb244)
    lamp.intensity = 4 * envelope
    cloud.position.copy(center)
    cloud.visible = true
    cloud.material.opacity = .8 * envelope
    const phase = 2 * Math.PI * fraction
    for (let i = 0; i < dust.count; ++i) {
      const u = (fraction * 1.35 + i * .61803399) % 1
      const r = .17 + (1 - u) ** 2 * (2 + Math.cos(5.28 * i))
      const azimuth = phase + 2.094 * (i % 3) + u * 3 + .18 * Math.sin(i * 5.12)
      const y = Math.cos(i * 2.31) * (.86 + .42 * r)
      dust.setXYZ(i, r * Math.cos(azimuth), y, r * Math.sin(azimuth))
    }
    dust.needsUpdate = true
  }

  const seeds = Array.from({
    length: 120
  }, () => V().randomDirection().multiplyScalar(3 + Math.random() * 8))

  function update(dt, p, v, g, t, weather) {
    cloud.visible = laser.visible = false;
    lamp.intensity = 0
    for (const puff of pool)
      if (puff.life > 0) {
        puff.life = Math.max(0, puff.life - dt * 1.45)
        const age = 1 - puff.life
        puff.obj.material.opacity = puff.life
        puff.obj.visible = !!puff.life
        puff.vectors.forEach(({
          x,
          y,
          z
        }, i) => {
          const s = puff.force * age
          puff.pos.setXYZ(i, x * s, y * s - .5 * g * age * age, z * s)
        })
        puff.pos.needsUpdate = true
      }
    const storm = weather === 'storm',
      speed = v.length()
    lines.visible = storm || speed > 45
    if (!lines.visible) return
    lines.position.copy(p)
    const dir = storm ? V(.1, -1, 0) : v.clone().normalize()
    lines.material.opacity = storm ? 0.42 : .25
    lines.material.color.setHex(storm ? 0x97d8fc : 0xffcc79)
    seeds.forEach((s, i) => {
      const a = s.clone().addScaledVector(dir, ((t * (storm ? 16 : 55) + i) % 20) - 10)
      streak.setXYZ(i * 2, ...a)
      streak.setXYZ(i * 2 + 1, ...a.addScaledVector(dir, storm ? 0.65 : 2))
    })
    streak.needsUpdate = true
  }
  return {
    ring,
    burst,
    beam,
    update,
    ground,
    coalesce,
    impact,
    clear
  }
}
