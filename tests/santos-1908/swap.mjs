// Troca só os movimentos dentro de people.bin (e da versão leve), sem refazer as malhas.
// Uso: node swap.mjs <pasta bruta com clips.json e clips.raw> <labs/santos-1908/assets/people> <node_modules/meshoptimizer/index.js>
// Figuras citadas depois do terceiro argumento saem do arquivo e do elenco.
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const [RAW, DIR, MO, ...DROP] = process.argv.slice(2)
const { MeshoptEncoder: E } = await import(pathToFileURL(path.resolve(MO)))
await E.ready
const clips = JSON.parse(readFileSync(path.join(RAW, 'clips.json'), 'utf8'))
const cb = readFileSync(path.join(RAW, 'clips.raw'))
const n = clips.frames * clips.bones
const quat = E.encodeVertexBuffer(new Uint8Array(cb.buffer, cb.byteOffset, n * 8), n, 8)
const root = E.encodeVertexBuffer(new Uint8Array(cb.buffer, cb.byteOffset + n * 8, clips.frames * 8), clips.frames, 8)

for (const file of ['people.bin', '512/people.bin']) {
  const buf = readFileSync(path.join(DIR, file))
  const len = buf.readUInt32LE(0)
  const head = JSON.parse(buf.subarray(4, 4 + len).toString('utf8'))
  const chunks = []
  let off = 0
  const put = (u8) => { const p = [off, u8.length]; chunks.push(Buffer.from(u8)); off += u8.length; const r = (4 - (off % 4)) % 4; if (r) { chunks.push(Buffer.alloc(r)); off += r } return p }
  const keep = ([o, size]) => put(buf.subarray(4 + len + o, 4 + len + o + size))
  head.people = head.people.filter((p) => !DROP.includes(p.name))
  for (const p of head.people) {
    p.vb = keep(p.vb)
    const seen = new Map()
    for (const l of p.lods) { const k = l.ib[0]; if (!seen.has(k)) seen.set(k, keep(l.ib)); l.ib = seen.get(k) }
  }
  head.clips = { ...clips, quat: put(quat), root: put(root) }
  const json = Buffer.from(JSON.stringify(head))
  const pad = Buffer.alloc((4 - (json.length % 4)) % 4, 32)
  const size = Buffer.alloc(4)
  size.writeUInt32LE(json.length + pad.length)
  writeFileSync(path.join(DIR, file), Buffer.concat([size, json, pad, ...chunks]))
  console.log(file, ((off + json.length) / 1024).toFixed(0), 'KB')
}
for (const d of DROP) for (const f of [`${d}.webp`, `${d}_n.webp`, `512/${d}.webp`]) rmSync(path.join(DIR, f), { force: true })
