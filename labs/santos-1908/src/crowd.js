// Multidão realista: corpos anatômicos com roupa de época e movimento capturado.
//
// assets/people/people.bin guarda, para cada figura, a malha em três níveis de detalhe e o
// esqueleto; e os clipes de movimento como rotações por osso. No carregamento cada clipe é
// refeito com as proporções de cada figura (junta filha = junta mãe + R·osso) e vira uma
// textura: 23 ossos × 3 texels por linha, uma linha por quadro. O vértice lê dois quadros e
// mistura, então centenas de pessoas saem em poucas chamadas de desenho.
//
// Nada aqui guarda estado entre quadros: posição, clipe e tempo de cada pessoa são função do
// relógio do filme, o que mantém pausa, replay e saltos idênticos.
import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, DoubleSide, DynamicDrawUsage, FloatType, HalfFloatType,
  InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, MeshDepthMaterial, MeshStandardMaterial,
  NearestFilter, NoColorSpace, Quaternion, RGBADepthPacking, RGBAFormat, Sphere, SRGBColorSpace, Texture, Vector2, Vector3, Frustum,
} from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const DIR = new URL('../assets/people/', import.meta.url)
const BONES = ['Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck', 'Neck1', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']
const PARENT = [-1, 0, 1, 2, 3, 4, 5, 3, 7, 8, 9, 3, 11, 12, 13, 0, 15, 16, 17, 0, 19, 20, 21]
export const BONE = Object.fromEntries(BONES.map((b, i) => [b, i]))
const NB = BONES.length
// Osso → filho usado para medir a direção de repouso; só braços e pernas precisam alinhar com a pose em T.
// O braço fecha 11° a mais que na captura: o corpo do modelo tem o ombro mais largo que o do ator.
const ALIGN = { 8: [9, 1, -.2], 9: [10, 1, -.06], 12: [13, -1, -.2], 13: [14, -1, -.06], 15: [16, 0, -1], 16: [17, 0, -1], 19: [20, 0, -1], 20: [21, 0, -1] }

/** Baixa e decodifica as pessoas. `size` limita o lado do atlas de textura. */
export async function loadPeople(ctx) {
  // modo leve: atlas de 512 e malhas sem o nível mais pesado (tests/santos-1908/low.mjs)
  const low = ctx.tier === 'low' ? '512/' : ''
  const buf = await fetch(new URL(`${low}people.bin`, DIR)).then((r) => {
    if (!r.ok) throw new Error(`people.bin ${r.status}`)
    return r.arrayBuffer()
  })
  await MeshoptDecoder.ready
  const len = new DataView(buf).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)))
  const at = ([o, n]) => new Uint8Array(buf, 4 + len + o, n)
  const { clips } = head
  const quat = new Uint8Array(clips.frames * NB * 8), root = new Uint8Array(clips.frames * 8)
  MeshoptDecoder.decodeVertexBuffer(quat, clips.frames * NB, 8, at(clips.quat))
  MeshoptDecoder.decodeVertexBuffer(root, clips.frames, 8, at(clips.root))
  const lib = { clips: Object.fromEntries(clips.list.map((c) => [c.name, c])), quat: new Int16Array(quat.buffer), root: new Int16Array(root.buffer), types: {} }
  const size = low ? 512 : 1024
  await Promise.all(head.people.map(async (p) => {
    const n = p.verts
    const raw = new Uint8Array(n * 24)
    MeshoptDecoder.decodeVertexBuffer(raw, n, 24, at(p.vb))
    const dv = new DataView(raw.buffer)
    const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Uint16Array(n * 2), extra = new Uint8Array(n * 4)
    const jo = new Uint8Array(n * 4), we = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) {
      const o = i * 24
      for (let k = 0; k < 3; k++) {
        pos[i * 3 + k] = ((dv.getInt16(o + k * 2, true) + 32768) / 65535) * p.ext[k] + p.min[k]
        nor[i * 4 + k] = dv.getInt8(o + 8 + k)
      }
      extra[i * 4] = raw[o + 6]; extra[i * 4 + 1] = raw[o + 7]; extra[i * 4 + 2] = raw[o + 11]
      uv[i * 2] = dv.getUint16(o + 12, true); uv[i * 2 + 1] = dv.getUint16(o + 14, true)
      for (let k = 0; k < 4; k++) { jo[i * 4 + k] = raw[o + 16 + k]; we[i * 4 + k] = raw[o + 20 + k] }
    }
    const attrs = {
      position: new BufferAttribute(pos, 3), normal: new BufferAttribute(nor, 4, true), uv: new BufferAttribute(uv, 2, true),
      aExtra: new BufferAttribute(extra, 4), aJoint: new BufferAttribute(jo, 4), aWeight: new BufferAttribute(we, 4, true),
    }
    const lods = p.lods.map((l) => {
      const wide = n >= 65536
      const ib = new Uint8Array(l.n * (wide ? 4 : 2))
      MeshoptDecoder.decodeIndexBuffer(ib, l.n, wide ? 4 : 2, at(l.ib))
      const g = new BufferGeometry()
      for (const k in attrs) g.setAttribute(k, attrs[k])
      g.setIndex(new BufferAttribute(wide ? new Uint32Array(ib.buffer) : new Uint16Array(ib.buffer), 1))
      return g
    })
    const [map, normalMap] = await Promise.all([picture(`${low}${p.name}.webp`, size, true), low ? null : picture(`${p.name}_n.webp`, 512, false)])
    lib.types[p.name] = { ...p, lods, map, normalMap, rows: null, clips: {} }
  }))
  return lib
}

async function picture(file, size, color) {
  const blob = await fetch(new URL(file, DIR)).then((r) => { if (!r.ok) throw new Error(`${file} ${r.status}`); return r.blob() })
  const opt = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }
  let img = await createImageBitmap(blob, opt)
  if (img.width > size) img = await createImageBitmap(img, { ...opt, resizeWidth: size, resizeHeight: size, resizeQuality: 'high' })
  const t = new Texture(img)
  t.flipY = false
  t.colorSpace = color ? SRGBColorSpace : NoColorSpace
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

const V = () => new Vector3()

/** Refaz um clipe com o esqueleto de uma figura: matrizes 3×4 que levam a pose de repouso à pose do quadro. */
function solve(lib, type, clip) {
  const { joints: J, min } = type
  const rest = type.fix ??= (() => {
    const q = []
    const a = V(), b = V()
    for (let i = 0; i < NB; i++) {
      q[i] = new Quaternion()
      const f = ALIGN[i]
      if (!f) continue
      a.set(J[f[0]][0] - J[i][0], J[f[0]][1] - J[i][1], J[f[0]][2] - J[i][2]).normalize()
      q[i].setFromUnitVectors(a, b.set(f[1], f[2], 0).normalize())
    }
    q[10].copy(q[9]); q[14].copy(q[13])
    return q
  })()
  const d = (i, j) => Math.hypot(J[i][0] - J[j][0], J[i][1] - J[j][1], J[i][2] - J[j][2])
  const leg = d(15, 16) + d(16, 17)
  // Pontos da sola usados para manter o pé de apoio no chão (altura do tornozelo na pose de repouso).
  const sole = [[17, 0, -J[17][1] + min[1], -.045], [18, 0, -J[18][1] + min[1], .0], [18, 0, -J[18][1] + min[1] + .004, .055], [21, 0, -J[21][1] + min[1], -.045], [22, 0, -J[22][1] + min[1], .0], [22, 0, -J[22][1] + min[1] + .004, .055]]
  const out = new Float32Array(clip.n * NB * 12)
  const q = new Quaternion(), p = Array.from({ length: NB }, V), rq = Array.from({ length: NB }, () => new Quaternion()), v = V(), m = new Matrix4()
  for (let f = 0; f < clip.n; f++) {
    const o = (clip.start + f) * NB * 4, r = (clip.start + f) * 4
    let low = 9
    for (let i = 0; i < NB; i++) {
      q.set(lib.quat[o + i * 4], lib.quat[o + i * 4 + 1], lib.quat[o + i * 4 + 2], lib.quat[o + i * 4 + 3]).normalize()
      rq[i].copy(q).multiply(rest[i])
      const a = PARENT[i]
      if (a < 0) p[i].set(lib.root[r] / 8192 * leg, lib.root[r + 1] / 8192 * leg, lib.root[r + 2] / 8192 * leg)
      else p[i].set(J[i][0] - J[a][0], J[i][1] - J[a][1], J[i][2] - J[a][2]).applyQuaternion(rq[a]).add(p[a])
    }
    if (clip.ground) {
      for (const [b, x, y, z] of sole) low = Math.min(low, v.set(x, y, z).applyQuaternion(rq[b]).add(p[b]).y)
    } else low = 0
    for (let i = 0; i < NB; i++) {
      m.makeRotationFromQuaternion(rq[i])
      v.set(-J[i][0], -J[i][1], -J[i][2]).applyQuaternion(rq[i]).add(p[i])
      const e = m.elements, k = (f * NB + i) * 12
      out[k] = e[0]; out[k + 1] = e[4]; out[k + 2] = e[8]; out[k + 3] = v.x
      out[k + 4] = e[1]; out[k + 5] = e[5]; out[k + 6] = e[9]; out[k + 7] = v.y - low
      out[k + 8] = e[2]; out[k + 9] = e[6]; out[k + 10] = e[10]; out[k + 11] = v.z
    }
  }
  return out
}

const SKIN_GLSL = /* glsl */`
uniform sampler2D uBones;
attribute vec4 aExtra; attribute vec4 aJoint; attribute vec4 aWeight;
attribute vec4 iAnim; attribute vec3 iTint;
mat4 boneAt(int j, int row) {
  vec4 a = texelFetch(uBones, ivec2(j * 3, row), 0), b = texelFetch(uBones, ivec2(j * 3 + 1, row), 0), c = texelFetch(uBones, ivec2(j * 3 + 2, row), 0);
  return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.);
}
mat4 poseAt(int row) {
  mat4 m = boneAt(int(aJoint.x), row) * aWeight.x;
  if (aWeight.y > 0.) m += boneAt(int(aJoint.y), row) * aWeight.y;
  if (aWeight.z > 0.) m += boneAt(int(aJoint.z), row) * aWeight.z;
  if (aWeight.w > 0.) m += boneAt(int(aJoint.w), row) * aWeight.w;
  return m;
}
mat4 pose() {
  mat4 a = poseAt(int(iAnim.x));
  if (iAnim.z < .004) return a;
  return a * (1. - iAnim.z) + poseAt(int(iAnim.y)) * iAnim.z;
}
vec3 unpackTint(float f) { return vec3(mod(floor(f / 65536.), 256.), mod(floor(f / 256.), 256.), mod(f, 256.)) / 127.5; }
`

function skinned(material, bones, color) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uBones = bones
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${SKIN_GLSL}${color ? 'varying vec3 vTint; varying vec3 vSurf;' : ''}`)
      .replace('#include <begin_vertex>', `mat4 bm = pose();
        vec3 transformed = (bm * vec4(position, 1.)).xyz;
        ${color ? 'float zn = aExtra.y; vTint = zn < .5 ? vec3(1.) : unpackTint(zn < 1.5 ? iTint.x : zn < 2.5 ? iTint.y : iTint.z); vSurf = vec3(aExtra.x / 255., aExtra.z / 255., zn < .5 ? 1. : 0.);' : ''}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = mat3(pose()) * normal.xyz;')
    if (!color) return
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying vec3 vSurf;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTint * mix(.62, 1., vSurf.x);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.y;')
      // A dobra da roupa e a sombra do chapéu escurecem a luz ambiente; o sol fica com o mapa de sombra.
      .replace('#include <aomap_fragment>', `float occ = vSurf.x * vSurf.x * .8 + .2;
        reflectedLight.indirectDiffuse *= occ;
        reflectedLight.indirectSpecular *= occ * .7;`)
  }
}

const pack = (c) => (Math.min(255, Math.round(c.r * 127.5)) * 65536) + (Math.min(255, Math.round(c.g * 127.5)) * 256) + Math.min(255, Math.round(c.b * 127.5))
const WHITE = new Color(1, 1, 1)

export class Crowd {
  constructor(ctx, lib) {
    this.ctx = ctx
    this.lib = lib
    this.people = []
    this.meshes = {}
    // Altura na tela (fração do quadro) que separa os três níveis.
    this.cut = { low: [.42, .16], medium: [.4, .12], high: [.28, .075] }[ctx.tier]
  }

  /** Pessoa nova. `clips` lista os movimentos que ela pode fazer. */
  add(type, clips, { tint = [WHITE, WHITE, WHITE], scale = 1, phase = 0 } = {}) {
    const t = this.lib.types[type]
    if (!t) throw new Error(`figura ${type}`)
    for (const c of clips) { if (!this.lib.clips[c]) throw new Error(`clipe ${c}`); t.clips[c] ??= -1 }
    const p = { type: t, clip: clips[0], time: 0, clipB: null, timeB: 0, mix: 0, visible: true, x: 0, y: 0, z: 0, yaw: 0, scale, phase, parent: null, tint: tint.map(pack), m: new Matrix4(), r0: 0, r1: 0, f: 0 }
    this.people.push(p)
    return p
  }

  /** Velocidade de chão do clipe para esta pessoa, em m/s: o passo não desliza. */
  pace(p, clip) {
    const J = p.type.joints
    const d = (i, j) => Math.hypot(J[i][0] - J[j][0], J[i][1] - J[j][1], J[i][2] - J[j][2])
    return this.lib.clips[clip].speed * (d(15, 16) + d(16, 17)) * p.scale
  }

  /** Depois de criar todo mundo: monta texturas de pose e as malhas instanciadas. */
  build() {
    const { scene } = this.ctx
    const count = {}
    for (const p of this.people) count[p.type.name] = (count[p.type.name] ?? 0) + 1
    for (const name in count) {
      const t = this.lib.types[name]
      const list = Object.keys(t.clips)
      let rows = 0
      for (const c of list) { t.clips[c] = rows; rows += this.lib.clips[c].n }
      const full = new Float32Array(rows * NB * 12)
      for (const c of list) full.set(solve(this.lib, t, this.lib.clips[c]), t.clips[c] * NB * 12)
      t.rows = full
      const half = this.ctx.renderer.capabilities.isWebGL2
      const data = half ? Uint16Array.from(full, DataUtils.toHalfFloat) : full
      const tex = new DataTexture(data, NB * 3, rows, RGBAFormat, half ? HalfFloatType : FloatType)
      tex.minFilter = tex.magFilter = NearestFilter
      tex.needsUpdate = true
      const bones = { value: tex }
      const mat = new MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, alphaTest: .45, side: DoubleSide, envMapIntensity: .9 })
      if (t.normalMap) mat.normalScale = new Vector2(.9, .9)
      skinned(mat, bones, true)
      const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: t.map, alphaTest: .45, side: DoubleSide })
      skinned(depth, bones, false)
      this.meshes[name] = t.lods.map((g, l) => {
        const geo = g.clone()
        geo.setAttribute('iAnim', new InstancedBufferAttribute(new Float32Array(count[name] * 4), 4).setUsage(DynamicDrawUsage))
        geo.setAttribute('iTint', new InstancedBufferAttribute(new Float32Array(count[name] * 3), 3).setUsage(DynamicDrawUsage))
        const m = new InstancedMesh(geo, mat, count[name])
        m.instanceMatrix.setUsage(DynamicDrawUsage)
        m.customDepthMaterial = depth
        m.frustumCulled = false
        m.castShadow = true
        m.receiveShadow = l < 2 || this.ctx.tier === 'high'
        m.count = 0
        m.name = `gente-${name}-${l}`
        scene.add(m)
        return m
      })
    }
    return this
  }

  row(p, clip, time) {
    const c = this.lib.clips[clip]
    const f = ((time * c.fps) % c.n + c.n) % c.n
    const i = Math.floor(f)
    return [p.type.clips[clip] + i, p.type.clips[clip] + (i + 1) % c.n, f - i]
  }

  /** Quadros e matriz de mundo da pessoa neste instante. */
  pose(p) {
    if (p.clipB && p.mix > 0) {
      p.r0 = this.row(p, p.clip, p.time)[0]
      p.r1 = this.row(p, p.clipB, p.timeB)[0]
      p.f = p.mix
    } else [p.r0, p.r1, p.f] = this.row(p, p.clip, p.time)
    const c = Math.cos(p.yaw) * p.scale, s = Math.sin(p.yaw) * p.scale
    p.m.set(c, 0, s, p.x, 0, p.scale, 0, p.y, -s, 0, c, p.z, 0, 0, 0, 1)
    if (p.parent) p.m.premultiply(p.parent)
  }

  /** Matriz de mundo que leva um ponto da pose de repouso, preso ao osso, à pose atual. */
  bone(p, b, out) {
    const a = p.type.rows, i = (p.r0 * NB + b) * 12, j = (p.r1 * NB + b) * 12, f = p.f, g = 1 - f
    const k = (n) => a[i + n] * g + a[j + n] * f
    out.set(k(0), k(1), k(2), k(3), k(4), k(5), k(6), k(7), k(8), k(9), k(10), k(11), 0, 0, 0, 1)
    return out.premultiply(p.m)
  }

  /** Distribui as pessoas visíveis entre os níveis de detalhe e envia as instâncias. */
  update(camera) {
    const view = VIEW.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    FR.setFromProjectionMatrix(view)
    const tan = Math.tan(camera.fov * Math.PI / 360)
    for (const k in this.meshes) for (const m of this.meshes[k]) m.count = 0
    for (const p of this.people) {
      if (!p.visible) continue
      this.pose(p)
      const e = p.m.elements
      BALL.center.set(e[12], e[13] + .9, e[14])
      const dist = BALL.center.distanceTo(camera.position)
      // Fora do quadro só importa quem pode lançar sombra para dentro dele.
      BALL.radius = dist < 45 ? 4 : 1.4
      if (!FR.intersectsSphere(BALL)) continue
      const size = p.type.height * p.scale / (2 * dist * tan)
      if (size < .004) continue
      const m = this.meshes[p.type.name][size > this.cut[0] ? 0 : size > this.cut[1] ? 1 : 2]
      const i = m.count++
      m.instanceMatrix.array.set(e, i * 16)
      const an = m.geometry.attributes.iAnim.array, ti = m.geometry.attributes.iTint.array
      an[i * 4] = p.r0; an[i * 4 + 1] = p.r1; an[i * 4 + 2] = p.f
      ti[i * 3] = p.tint[0]; ti[i * 3 + 1] = p.tint[1]; ti[i * 3 + 2] = p.tint[2]
    }
    for (const k in this.meshes) for (const m of this.meshes[k]) {
      m.visible = m.count > 0
      if (!m.visible) continue
      for (const a of [m.instanceMatrix, m.geometry.attributes.iAnim, m.geometry.attributes.iTint]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, m.count * a.itemSize)
        a.needsUpdate = true
      }
    }
  }
}

const VIEW = new Matrix4(), FR = new Frustum(), BALL = new Sphere()
