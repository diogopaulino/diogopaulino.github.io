import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
const [npm, out] = process.argv.slice(2)
const { feature } = createRequire(npm + '/x.js')('topojson-client')
const topo = JSON.parse(readFileSync(npm + '/world-atlas/land-110m.json'))
const land = feature(topo, topo.objects.land)
const polys = (land.features || [land]).flatMap(f => f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
let d = '', n = 0
for (const poly of polys) for (const ring of poly) {
  if (ring.every(p => p[1] < -58)) continue
  let last = null, s = '', turn = 0, prev = ring[0][0], wraps = false
  for (const [raw, lat] of ring) {
    if (raw - prev > 180) turn -= 360, wraps = true; else if (raw - prev < -180) turn += 360, wraps = true
    prev = raw
    const lon = raw + turn
    const x = Math.round(lon * 5), y = Math.round(-lat * 5)
    if (!last) s += `M${x} ${y}`
    else {
      const dx = x - last[0], dy = y - last[1]
      if (!dx && !dy) continue
      s += `l${dx}${dy < 0 ? '' : ' '}${dy}`
    }
    last = [x, y]; n++
  }
  d += s + 'z'
  // anel que cruza os 180°: uma cópia do outro lado do mapa
  if (wraps) for (const k of [-1800, 1800]) d += s.replace(/^M(-?\d+)/, (_, x) => `M${+x + k}`) + 'z'
}
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-900 -420 1800 700"><path fill="#6d5237" stroke="#c89f66" stroke-width="1.2" stroke-linejoin="round" d="${d}"/></svg>\n`)
console.log(n, d.length)
