// Reduz props fotogramétricos (Poly Haven, CC0) de labs/shared/assets/models para uso instanciado no cais.
// Uso: node props.mjs <labs/shared/assets/models> <saida props.bin> <pasta do pacote meshoptimizer>
// Saída: [u32 tamanho][JSON][vértices f32×8: posição, normal, uv][índices u16]. Base em y = 0, centro em x/z.
import fs from 'node:fs'
import path from 'node:path'
const [dir, out, mo] = process.argv.slice(2)
const { MeshoptSimplifier } = await import(path.resolve(mo))
await MeshoptSimplifier.ready
const WANT = { wine_barrel_01: 1100, wooden_crate_01: 420, wicker_basket_01: 1200, wooden_bucket_01: 600 }
const head = [], parts = []
let at = 0
const push = (b) => { const o = at; parts.push(b); at += b.length; const p = (4 - at % 4) % 4; if (p) { parts.push(Buffer.alloc(p)); at += p } return o }
for (const [name, tris] of Object.entries(WANT)) {
  const g = JSON.parse(fs.readFileSync(`${dir}/${name}/${name}.gltf`))
  const bin = fs.readFileSync(`${dir}/${name}/${g.buffers[0].uri}`)
  const read = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType]
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
    return new T(bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + a.count * n * T.BYTES_PER_ELEMENT))
  }
  const V = [], I = []
  const quat = (q, [x, y, z]) => { const [a, b, c, w] = q; const tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx] }
  for (const node of g.nodes) {
    if (node.mesh == null) continue
    const T = node.translation ?? [0, 0, 0], R = node.rotation ?? [0, 0, 0, 1], S = node.scale ?? [1, 1, 1]
    for (const pr of g.meshes[node.mesh].primitives) {
      const p = read(pr.attributes.POSITION), nn = read(pr.attributes.NORMAL), uv = read(pr.attributes.TEXCOORD_0), base = V.length / 8
      for (let i = 0; i < p.length / 3; i++) {
        const q = quat(R, [p[i * 3] * S[0], p[i * 3 + 1] * S[1], p[i * 3 + 2] * S[2]]), m = quat(R, [nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]])
        V.push(q[0] + T[0], q[1] + T[1], q[2] + T[2], ...m, uv[i * 2], uv[i * 2 + 1])
      }
      for (const k of read(pr.indices)) I.push(base + k)
    }
  }
  const f = new Float32Array(V), lo = [9, 9, 9], hi = [-9, -9, -9]
  for (let i = 0; i < f.length; i += 8) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], f[i + k]); hi[k] = Math.max(hi[k], f[i + k]) }
  for (let i = 0; i < f.length; i += 8) { f[i] -= (lo[0] + hi[0]) / 2; f[i + 1] -= lo[1]; f[i + 2] -= (lo[2] + hi[2]) / 2 }
  const attr = new Float32Array(f.length / 8 * 5)
  for (let i = 0; i < f.length / 8; i++) attr.set(f.subarray(i * 8 + 3, i * 8 + 8), i * 5)
  let [idx, err] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(I), f, 8, attr, 5, [.4, .4, .4, .6, .6], null, tris * 3, .2, ['Prune'])
  if (idx.length > tris * 3 * 1.4) [idx, err] = MeshoptSimplifier.simplifySloppy(new Uint32Array(I), f, 8, null, tris * 3, .1)
  const map = new Map(), vv = [], ii = []
  for (const k of idx) { if (!map.has(k)) { map.set(k, map.size); vv.push(...f.subarray(k * 8, k * 8 + 8)) } ii.push(map.get(k)) }
  head.push({ name, n: map.size, m: ii.length, v: push(Buffer.from(new Float32Array(vv).buffer)), i: push(Buffer.from(new Uint16Array(ii).buffer)), size: hi.map((h, k) => +(h - lo[k]).toFixed(3)) })
  console.log(name, I.length / 3, '→', idx.length / 3, 'erro', err.toFixed(4), head.at(-1).size)
}
let j = Buffer.from(JSON.stringify(head))
while (j.length % 4) j = Buffer.concat([j, Buffer.from(' ')])
const n = Buffer.alloc(4)
n.writeUInt32LE(j.length)
fs.writeFileSync(out, Buffer.concat([n, j, ...parts]))
