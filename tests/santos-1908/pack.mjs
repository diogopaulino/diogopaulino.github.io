// Simplifica cada pessoa em 3 níveis e compacta tudo em um único binário.
//
//   node pack.mjs <pasta bruta> <labs/santos-1908/assets/people> [meshoptimizer/index.js]
//
// people.bin: [u32 tamanho do JSON][JSON][fluxos meshopt]. Vértice de 24 bytes:
// posição i16×3, oclusão u8, zona u8, normal i8×3, rugosidade u8, uv u16×2, ossos u8×4, pesos u8×4.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const [RAW, OUT, LIB = 'meshoptimizer'] = process.argv.slice(2)
const { MeshoptEncoder: E, MeshoptSimplifier: S } = await import(LIB)
await E.ready
await S.ready
mkdirSync(OUT, { recursive: true })
// Triângulos por nível: perto da câmera, plano médio e multidão ao fundo.
const LODS = [8000, 2800, 800]

const files = readdirSync(RAW).filter((f) => f.endsWith('.json') && f !== 'clips.json')
const order = JSON.parse(readFileSync(path.join(RAW, 'order.txt'), 'utf8'))
files.sort((a, b) => order.indexOf(a.slice(0, -5)) - order.indexOf(b.slice(0, -5)))
const chunks = []
let off = 0
const put = (u8) => { const o = off; chunks.push(u8); const pad = (4 - (u8.length % 4)) % 4; if (pad) chunks.push(new Uint8Array(pad)); off += u8.length + pad; return [o, u8.length] }
const people = []
for (const f of files) {
  const m = JSON.parse(readFileSync(path.join(RAW, f), 'utf8'))
  const buf = readFileSync(path.join(RAW, `${m.name}.raw`))
  let at = 0
  const take = (T, n) => { const a = new T(buf.buffer.slice(buf.byteOffset + at, buf.byteOffset + at + n * T.BYTES_PER_ELEMENT)); at += n * T.BYTES_PER_ELEMENT; return a }
  const n = m.verts
  const pos = take(Float32Array, n * 3), nrm = take(Float32Array, n * 3), uv = take(Float32Array, n * 2)
  const jo = take(Uint8Array, n * 4), we = take(Float32Array, n * 4), ao = take(Float32Array, n)
  const zone = take(Uint8Array, n), rough = take(Float32Array, n), part = take(Uint8Array, n), idx = take(Uint32Array, m.tris * 3)
  // O contorno do chapéu e a pele aparecem mais que o miolo da roupa.
  const weight = (p) => (m.keys[p].startsWith('hat') ? 6 : m.keys[p] === 'skirt' ? 3 : m.keys[p] === 'body' ? 1.2 : 1)
  const attrs = new Float32Array(n * 5)
  for (let i = 0; i < n; i++) attrs.set([nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5)
  const lods = []
  const groups = new Map()
  for (let i = 0; i < idx.length; i += 3) { const p = part[idx[i]]; if (!groups.has(p)) groups.set(p, []); groups.get(p).push(idx[i], idx[i + 1], idx[i + 2]) }
  LODS.forEach((want, l) => {
    const total = [...groups].reduce((a, [p, g]) => a + g.length / 3 * weight(p), 0)
    let out = []
    for (const [p, g] of groups) {
      const tris = g.length / 3
      const t = Math.max(l === 2 ? 12 : 40, Math.round(want * tris * weight(p) / total))
      const src = Uint32Array.from(g)
      if (tris <= t) { out.push(...src); continue }
      let r = S.simplifyWithAttributes(src, pos, 3, attrs, 5, [.35, .35, .35, .25, .25], null, t * 3, l === 2 ? .2 : .06, l === 2 ? ['Prune'] : [])[0]
      if (l === 2 && r.length > t * 3 * 1.35) r = S.simplifySloppy(r, pos, 3, null, t * 3, .3)[0]
      out.push(...r)
    }
    lods.push(Uint32Array.from(out))
  })
  const used = new Set()
  lods.forEach((l) => l.forEach((i) => used.add(i)))
  // níveis simples primeiro no buffer, para o fundo da cena ler pouca memória
  const remap = new Int32Array(n).fill(-1)
  let nv = 0
  for (const l of [...lods].reverse()) for (const i of l) if (remap[i] < 0) remap[i] = nv++
  const vb = new ArrayBuffer(nv * 24), dv = new DataView(vb)
  const ext = m.max.map((v, k) => (v - m.min[k]) || 1)
  for (let i = 0; i < n; i++) {
    const o = remap[i] * 24
    if (o < 0) continue
    for (let k = 0; k < 3; k++) dv.setInt16(o + k * 2, Math.round(((pos[i * 3 + k] - m.min[k]) / ext[k]) * 65535) - 32768, true)
    dv.setUint8(o + 6, Math.round(ao[i] * 255))
    dv.setUint8(o + 7, zone[i])
    for (let k = 0; k < 3; k++) dv.setInt8(o + 8 + k, Math.round(nrm[i * 3 + k] * 127))
    dv.setUint8(o + 11, Math.round(rough[i] * 255))
    for (let k = 0; k < 2; k++) dv.setUint16(o + 12 + k * 2, Math.round(Math.min(1, Math.max(0, uv[i * 2 + k])) * 65535), true)
    let sum = 0
    const w = [0, 1, 2, 3].map((k) => Math.round(we[i * 4 + k] * 255))
    sum = w.reduce((a, b) => a + b, 0)
    w[0] += 255 - sum
    for (let k = 0; k < 4; k++) { dv.setUint8(o + 16 + k, w[k] ? jo[i * 4 + k] : 0); dv.setUint8(o + 20 + k, w[k]) }
  }
  const rec = { name: m.name, height: +m.height.toFixed(3), min: m.min.map((v) => +v.toFixed(5)), ext: ext.map((v) => +v.toFixed(5)), joints: m.joints, verts: nv, vb: put(E.encodeVertexBuffer(new Uint8Array(vb), nv, 24)), lods: [] }
  for (const l of lods) {
    const r = Uint32Array.from(l, (i) => remap[i])
    const small = nv < 65536
    rec.lods.push({ n: r.length, ib: put(E.encodeIndexBuffer(new Uint8Array((small ? Uint16Array.from(r) : r).buffer), r.length, small ? 2 : 4)) })
  }
  people.push(rec)
  console.log(m.name, nv, 'v', rec.lods.map((l) => l.n / 3).join(' / '), 't')
  for (const [src, dst, q] of [[`${m.name}.png`, `${m.name}.webp`, 80], [`${m.name}_n.png`, `${m.name}_n.webp`, 60]])
    execFileSync('python3', ['-c', 'import sys;from PIL import Image;i=Image.open(sys.argv[1]);s=int(sys.argv[4]);i.resize((s,s),Image.LANCZOS).save(sys.argv[2],quality=int(sys.argv[3]),method=6,alpha_quality=60)', path.join(RAW, src), path.join(OUT, dst), String(q), dst.endsWith('_n.webp') ? '512' : '1024'])
}
const clips = JSON.parse(readFileSync(path.join(RAW, 'clips.json'), 'utf8'))
const cb = readFileSync(path.join(RAW, 'clips.raw'))
const n = clips.frames * clips.bones
const quat = put(E.encodeVertexBuffer(new Uint8Array(cb.buffer, cb.byteOffset, n * 8), n, 8))
const root = put(E.encodeVertexBuffer(new Uint8Array(cb.buffer, cb.byteOffset + n * 8, clips.frames * 8), clips.frames, 8))
const head = Buffer.from(JSON.stringify({ people, clips: { ...clips, quat, root } }))
const len = Buffer.alloc(4)
const pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32)
len.writeUInt32LE(head.length + pad.length)
writeFileSync(path.join(OUT, 'people.bin'), Buffer.concat([len, head, pad, ...chunks]))
console.log('people.bin', ((off + head.length) / 1024).toFixed(0), 'KB')
