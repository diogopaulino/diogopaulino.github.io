// Versões do modo leve (celular): texturas já no tamanho em que o lab as usa e pessoas sem o nível mais pesado.
// Uso: node low.mjs <labs/santos-1908/assets> <node_modules/meshoptimizer/index.js>
// Rode depois de surfaces.py, clouds.py, trees.py e pack.mjs. Python precisa de pillow.
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const [DIR, MO] = process.argv.slice(2)
const { MeshoptEncoder: E, MeshoptDecoder: D } = await import(pathToFileURL(path.resolve(MO)))
await Promise.all([E.ready, D.ready])

// ---------- texturas: metade do lado (1024 → 512) ----------
const half = (dir, files, q) => {
  mkdirSync(path.join(DIR, dir, '512'), { recursive: true })
  execFileSync('python3', ['-c', `import sys
from PIL import Image
d, q = sys.argv[1], int(sys.argv[2])
for f in sys.argv[3:]:
    i = Image.open(f'{d}/{f}')
    s = 512 / 1024 if i.width != 1152 else 512 / 1152
    i.resize((round(i.width * s), round(i.height * s)), Image.LANCZOS).save(f'{d}/512/{f}', quality=q, method=6, exact=i.mode == 'RGBA')`, path.join(DIR, dir), String(q), ...files])
}
half('', ['nuvens.webp', 'arvores_luz.webp'], 82)
half('tex', readdirSync(path.join(DIR, 'tex')).filter((f) => f.endsWith('.webp') && !f.endsWith('_r.webp')), 84)
half('people', readdirSync(path.join(DIR, 'people')).filter((f) => /^[a-z0-9]+\.webp$/.test(f)), 82)

// ---------- pessoas: sai o nível 0; o buffer de vértices tem os níveis simples primeiro, então basta cortar ----------
const buf = readFileSync(path.join(DIR, 'people/people.bin'))
const len = buf.readUInt32LE(0)
const head = JSON.parse(buf.subarray(4, 4 + len).toString('utf8'))
const at = ([o, n]) => new Uint8Array(buf.buffer, buf.byteOffset + 4 + len + o, n)
const chunks = []
let off = 0
const put = (u8) => { const p = [off, u8.length]; chunks.push(Buffer.from(u8)); off += u8.length; const r = (4 - (off % 4)) % 4; if (r) { chunks.push(Buffer.alloc(r)); off += r } return p }
for (const p of head.people) {
  const w = p.verts < 65536 ? 2 : 4
  const raw = new Uint8Array(p.verts * 24)
  D.decodeVertexBuffer(raw, p.verts, 24, at(p.vb))
  let top = 0
  const idx = p.lods.slice(1).map((l) => {
    const ib = new Uint8Array(l.n * w)
    D.decodeIndexBuffer(ib, l.n, w, at(l.ib))
    const ids = w === 2 ? new Uint16Array(ib.buffer) : new Uint32Array(ib.buffer)
    for (const i of ids) top = Math.max(top, i + 1)
    return ids
  })
  p.verts = top
  p.vb = put(E.encodeVertexBuffer(raw.subarray(0, top * 24), top, 24))
  const [mid, far] = idx.map((ids) => { const u = top < 65536 ? Uint16Array.from(ids) : Uint32Array.from(ids); return { n: u.length, ib: put(E.encodeIndexBuffer(new Uint8Array(u.buffer), u.length, u.BYTES_PER_ELEMENT)) } })
  p.lods = [mid, mid, far]
}
for (const k of ['quat', 'root']) head.clips[k] = put(at(head.clips[k]))
const json = Buffer.from(JSON.stringify(head))
const pad = Buffer.alloc((4 - (json.length % 4)) % 4, 32)
const size = Buffer.alloc(4)
size.writeUInt32LE(json.length + pad.length)
writeFileSync(path.join(DIR, 'people/512/people.bin'), Buffer.concat([size, json, pad, ...chunks]))
console.log('people.bin leve', ((off + json.length) / 1024).toFixed(0), 'KB')
