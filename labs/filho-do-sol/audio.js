// O menu e as missões compartilham o tema. Efeitos reagem à velocidade e
// ao azimute relativo à câmera, no mesmo contexto desbloqueado pelo gesto.
const music = new Audio('assets/aurora.mp3')
music.loop = true
let ctx, master, wind, filter, noise, enabled

function source(type) {
  if (type === 'noise') {
    const s = ctx.createBufferSource()
    s.buffer = noise
    s.loop = true
    return s
  }
  const s = ctx.createOscillator()
  s.type = type
  return s
}
export function sound(on, volume) {
  enabled = on
  music.volume = volume
  if (!on) {
    music.pause();
    ctx?.suspend();
    return
  }
  music.play().catch(() => {})
  if (!ctx && window.AudioContext) {
    ctx = new AudioContext()
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    master = ctx.createGain()
    master.connect(ctx.destination)
    const n = source('noise')
    filter = ctx.createBiquadFilter()
    wind = ctx.createGain()
    wind.gain.value = 0
    n.connect(filter).connect(wind).connect(master)
    n.start()
  }
  if (ctx) {
    ctx.resume();
    master.gain.value = volume
  }
}
export function air(speed = 0, space = false) {
  if (!enabled || !ctx) return
  filter.frequency.setTargetAtTime(140 + speed * 5, ctx.currentTime, .14)
  wind.gain.setTargetAtTime(Math.min(.34, speed * .004) * (space ? 0.46 : 1), ctx.currentTime, .17)
}
const sounds = {
  select: ['sine', 640, 380, .09, .07],
  pulse: ['sine', 320, 960, .23, .13],
  heat: ['sawtooth', 240, 70, .32, .065],
  ice: ['noise', 3400, 1900, .48, .13],
  punch: ['noise', 460, 50, .32, .48],
  hit: ['triangle', 160, 25, .42, .3],
  boom: ['noise', 750, 42, .92, .7],
  dodge: ['noise', 490, 1600, .23, .2],
  echo: ['sine', 910, 860, .76, .11],
  scan: ['triangle', 560, 1200, .45, .085],
  guard: ['triangle', 270, 170, .21, .15],
  blast: ['sawtooth', 130, 440, .34, .06]
}
export function fx(key, pan = 0) {
  if (!enabled || !ctx) return
  const [type, from, to, duration, volume] = sounds[key] || sounds.pulse
  const s = source(type),
    gain = ctx.createGain(),
    p = ctx.createStereoPanner(),
    t = ctx.currentTime
  let node = s
  if (type === 'noise') {
    node = ctx.createBiquadFilter();
    s.connect(node)
  }
  node.frequency.setValueAtTime(from, t)
  node.frequency.exponentialRampToValueAtTime(to, t + duration)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(volume, t + .014)
  gain.gain.exponentialRampToValueAtTime(.0001, t + duration)
  p.pan.value = Math.max(-1, Math.min(1, pan))
  node.connect(gain).connect(p).connect(master)
  s.start(t)
  s.stop(t + duration)
}
