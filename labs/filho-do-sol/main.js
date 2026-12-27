import {
  acts,
  bonus,
  zones
} from './story.js'
import {
  sound,
  air,
  fx
} from './audio.js'
const $ = id => document.getElementById(id)
const icons = {
  back: 'M20 12H4m7-7-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  full: 'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
  volume: 'M3 9h4l5-4v14l-5-4H3Zm13-1q4 4 0 8m3-11q7 7 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3Zm13 1 5 5m0-5-5 5',
  star: 'M2 13h20M6 13a6 6 0 1 1 12 0M4 16h16m-13 3h10M12 2v2M5 5l1 1m12 0 1-1',
  play: 'M6 3 21 12 6 21Z',
  pause: 'M7 5h3v14H7zm7 0h3v14h-3z',
  chapters: 'm3 5 5-2 8 3 5-2v15l-5 2-8-3-5 2ZM8 3v15m8-12v15',
  wing: 'M22 4 13 6l-4 6-7 1 4 3 3 5 3-6 3-2 3-3ZM3 8l6-1M5 5l6-1',
  cup: 'M7 4h10v5a5 5 0 0 1-10 0ZM7 6H2q0 6 6 6m9-6h5q0 6-6 6m-4 2v6m-4 0h8',
  settings: 'M10 2h4l.6 2.6 2 .9 2.4-1.3 2.5 3.6-2 2.1v4.2l2 2.1-2.5 3.6-2.4-1.3-2 .9L14 22h-4l-.6-2.6-2-.9L5 19.8l-2.5-3.6 2-2.1V9.9l-2-2.1L5 4.2l2.4 1.3 2-.9ZM15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 0 1 7.2 0',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  camera: 'M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  close: 'M5 5l14 14M19 5 5 19',
  check: 'M4 12l5 5 11-11'
}

function icon(k) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[k] +
    '" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="' + (['play', 'pause']
      .includes(k) ? 'currentColor' : 'none') + '"/></svg>'
}
document.querySelectorAll('[data-i]').forEach(n => n.innerHTML = icon(n.dataset.i))
for (let i = 0; i < 65; i++) {
  const b = document.createElement('b'),
    r = Math.random() * 2 + .5
  b.style.cssText = 'width:' + r + 'px;height:' + r + 'px;left:' + Math.random() * 99 + '%;top:' + Math.random() * 112 +
    '%;animation-delay:-' + Math.random() * 14 + 's;animation-duration:' + (6 + Math.random() * 9) + 's'
  $('embers').append(b)
}
let msg

function notice(s) {
  clearTimeout(msg);
  $('notice').textContent = s;
  msg = setTimeout(() => $('notice').textContent = '', 2200)
}

function read(key) {
  try {
    return JSON.parse(localStorage.getItem('sol.' + key))
  } catch {
    return null
  }
}

function write(key, obj) {
  try {
    localStorage.setItem('sol.' + key, JSON.stringify(obj))
  } catch {
    notice('Armazenamento indisponível')
  }
}
const defaults = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  up: 'Space',
  down: 'KeyC',
  turbo: 'ShiftLeft',
  act: 'KeyE',
  hit: 'KeyJ',
  guard: 'KeyK',
  dodge: 'KeyQ',
  heat: 'KeyF',
  ice: 'KeyR',
  scan: 'KeyX',
  echo: 'KeyH',
  photo: 'KeyP'
}
const labels = ['Avançar', 'Recuar', 'Esquerda', 'Direita', 'Subir', 'Descer', 'Turbo', 'Interagir / agarrar', 'Golpes',
  'Bloquear', 'Esquivar', 'Calor', 'Gelo', 'Raios X', 'Superaudição', 'Fotografia']
const config = {
  volume: .75,
  mute: false,
  quality: 1,
  sensitivity: 1,
  assist: true,
  subs: true,
  reduce: matchMedia('(prefers-reduced-motion:reduce)').matches,
  ...read('config')
}
config.keys = {
  ...defaults,
  ...config.keys
}
const keyName = k => config.keys[k].replace(/^Key|^Digit/, '').replace('Space', 'Espaço').replace('ShiftLeft', 'Shift')

let woke = false

function wake() {
  woke = true
  sound(!config.mute, config.volume)
}

function updateSound() {
  $('audio').innerHTML = icon(config.mute ? 'mute' : 'volume')
  $('audio').ariaLabel = config.mute ? 'Ativar som' : 'Silenciar'
}
updateSound()
$('audio').onclick = () => {
  config.mute = !config.mute;
  write('config', config);
  updateSound();
  wake()
}
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen()
  } catch {
    notice('Tela cheia indisponível no navegador')
  }
}
let save = read('save')
if (!acts[save?.act]?.steps[save?.step]) save = null
let game, run, mode = 'home',
  backTo, bind, busy = false,
  choice = 0
const input = {
  held: new Set(),
  x: 0,
  y: 0,
  dx: 0,
  dy: 0,
  wheel: 0,
  pad: new Set(),
  touch: matchMedia('(pointer:coarse)').matches,
  has(k) {
    return this.held.has(k) || this.pad.has(k)
  },
  reset() {
    this.held.clear();
    this.pad.clear();
    this.x = this.y = this.dx = this.dy = this.wheel = 0;
    $('stick').firstChild.style.transform = ''
  }
}

function select(btn) {
  for (const n of $('menu').children) n.classList.toggle('chosen', n === btn)
}

function menu() {
  mode = 'home';
  air();
  input.reset();
  choice = 0;
  backTo = null;
  bind = null
  $('overlay').hidden = $('flight').hidden = $('hud').hidden = $('photo').hidden = true
  $('home').hidden = false
  const choices = [
  ['play', 'Nova campanha', () => save ? panel('Novo jogo', 'Recomeçar?',
      'O novo voo substituirá o ponto de salvamento atual.', [['Começar do início', () => brief(acts[0]), 'primary']],
      menu) : brief(acts[0])],
  ['chapters', 'Capítulos', chapters], ['wing', 'Modo livre', free], ['cup', 'Desafios', challenges], ['settings',
      'Configurações', () => settings(menu)]
 ]
  if (save && !save.end) choices.unshift(['play', 'Continuar', () => start(acts[save.act], save.step, 'story', save)])
  $('menu').replaceChildren()
  for (const [i, [k, label, fn]] of choices.entries()) {
    const btn = document.createElement('button')
    btn.className = 'row' + (i ? '' : ' chosen')
    btn.innerHTML = '<i>' + icon(k) + '</i>' + label + '<i class="next">' + icon('next') + '</i>'
    btn.onclick = () => {
      wake();
      fx('select');
      fn()
    }
    btn.onfocus = btn.onpointerenter = () => {
      select(btn);
      choice = i
    }
    $('menu').append(btn)
  }
}

function panel(tag, title, body, rows, back) {
  mode = 'panel';
  backTo = back;
  input.reset();
  air()
  $('hud').hidden = $('photo').hidden = true
  $('overlay').hidden = false
  $('overlay').scrollTop = 0
  $('panel').innerHTML = '<small>' + tag + '</small><h2>' + title + '</h2>' + (body ? '<p>' + body + '</p>' : '')
  for (const [label, action, style = 'entry', badge] of rows) {
    const el = document.createElement('button')
    el.className = style
    el.innerHTML = (badge ? '<b>' + badge + '</b>' : '') + '<span>' + label + '</span><i>' + icon('next') + '</i>'
    el.onclick = () => {
      fx('select');
      action()
    }
    $('panel').append(el)
  }
  if (back) {
    const el = document.createElement('button')
    el.className = 'back';
    el.innerHTML = icon('back') + 'Voltar';
    el.onclick = back
    $('panel').append(el)
  }
  document.activeElement?.blur()
}
const num = x => String(x).padStart(2, '0')

function chapters() {
  panel('Campanha · 70 objetivos', 'Capítulos', '', acts.map(a => [a.title, () => listSteps(a), 'entry', num(a.index + 1)]),
    menu)
}

function listSteps(a) {
  panel(zones[a.zone], a.title, a.story, a.steps.map((s, i) => [s.name, () => start(a, i, 'replay'), 'entry', num(i + 1)]),
    chapters)
}

function challenges() {
  panel('Missões bônus', 'Desafios', '', bonus.map(a => [a.title, () => brief(a, 'bonus'), 'entry', a.limit + ' s']), menu)
}

function brief(a, kind = 'story') {
  panel((kind === 'bonus' ? 'Desafio' : 'Ato ' + num(a.index + 1)) + '  /  ' + zones[a.zone], a.title, a.story,
 [['Iniciar voo', () => start(a, 0, kind), 'primary'], ['Ver controles', () => controls(() => brief(a, kind))]], kind ===
    'bonus' ? challenges : menu)
}
let freeZone = 'city',
  avatar = false,
  night = false,
  weather = 'clear'

function free(back = menu) {
  const refresh = () => free(back)
  panel('Exploração', 'Modo livre', '', [
 ['Iniciar voo', () => start({
      zone: freeZone,
      avatar,
      night,
      weather,
      steps: []
    }, 0, 'free'), 'primary'],
 ['Destino · ' + zones[freeZone], () => panel('Modo livre', 'Destino', '', Object.entries(zones).map(([k, v]) => [v, () => {
      freeZone = k;
      refresh()
    }]), refresh)],
 ['Piloto · ' + (avatar ? 'Filho do Sol  (vilão)' : 'Ícaro  (herói)'), () => {
      avatar = !avatar;
      refresh()
    }],
 ['Luz · ' + (night ? 'Noite' : 'Dia'), () => {
      night = !night;
      refresh()
    }],
 ['Clima · ' + (weather === 'clear' ? 'Limpo' : 'Tempestade'), () => {
      weather = weather === 'clear' ? 'storm' : 'clear';
      refresh()
    }]
 ], back)
}

function settings(back) {
  panel('Sistema', 'Configurações', '', [['Personalizar controles', () => controls(() => settings(back))]], back)
  const field = document.createElement('div')
  for (const [id, label, options] of [['quality', 'Gráficos', ['Leve', 'Equilibrado', 'Alto']], ['volume', 'Volume', 1], [
      'sensitivity', 'Sensibilidade', 2], ['assist', 'Assistência de voo'], ['subs', 'Legendas'], ['reduce',
      'Reduzir movimento']]) {
    const row = document.createElement('label')
    row.className = 'pref'
    row.textContent = label
    const el = document.createElement(Array.isArray(options) ? 'select' : 'input')
    if (Array.isArray(options)) options.forEach((v, i) => el.add(new Option(v, i)))
    else if (options) {
      el.type = 'range';
      el.min = id === 'volume' ? 0 : .2;
      el.max = options;
      el.step = .05
    } else {
      el.type = 'checkbox';
      el.checked = config[id]
    }
    el.value = config[id]
    el.oninput = () => {
      config[id] = options ? +el.value : el.checked;
      if (id === 'volume') {
        config.mute = false;
        updateSound();
        wake()
      }
      if (id === 'quality') game?.resize();
      write('config', config)
    }
    row.append(el);
    field.append(row)
  }
  $('panel').querySelector('.entry').before(field)
}

function controls(back) {
  panel('Teclado e mouse', 'Controles',
    'Arraste para girar a câmera. Clique numa tecla para trocar o comando. Esc pausa o jogo ou cancela a troca.', [[
      'Restaurar padrão', () => {
        bind = null;
        config.keys = {
          ...defaults
        };
        write('config', config);
        controls(back)
      }]], () => {
      bind = null;
      back()
    })
  const field = document.createElement('div')
  Object.keys(defaults).forEach((k, i) => {
    const row = document.createElement('div')
    row.className = 'pref';
    row.textContent = labels[i]
    const btn = document.createElement('button')
    btn.className = 'key';
    btn.textContent = keyName(k)
    btn.onclick = () => {
      bind?.();
      btn.textContent = '…';
      bind = code => {
        if (code && code !== 'Escape') {
          const prev = Object.keys(config.keys).find(key => config.keys[key] === code)
          if (prev) {
            config.keys[prev] = config.keys[k];
            field.querySelectorAll('button')[Object.keys(defaults).indexOf(prev)].textContent = keyName(prev)
          }
          config.keys[k] = code;
          write('config', config)
        }
        btn.textContent = keyName(k);
        bind = null
      }
    }
    row.append(btn);
    field.append(row)
  })
  $('panel').querySelector('.entry').before(field)
  field.insertAdjacentHTML('afterend',
    '<p>Controle padrão Xbox / PlayStation · Analógicos para voo e câmera. A / × interage, X / □ golpeia, B / ○ esquiva, Y / △ acelera. LB e RB controlam altitude. LT defende e RT dispara calor. Use o direcional para gelo, audição e raios X.</p>'
    )
}

function checkpoint(step, stats = {}, end = false) {
  if (run.kind !== 'story') return
  save = {
    act: run.a.index,
    step,
    stats,
    end
  }
  write('save', save)
}
async function start(a, step, kind, restore) {
  if (busy) return
  busy = true;
  wake()
  panel('Preparando voo', zones[a.zone], 'Carregando cenário…', [])
  try {
    const {
      createGame
    } = await import('./engine.js')
    game ??= createGame({
      input,
      config,
      keyName,
      checkpoint,
      finish,
      notice
    })
    run = {
      a,
      step,
      kind
    }
    game.load(a, step, kind, restore?.stats)
    $('home').hidden = true;
    $('flight').hidden = false
    game.resize()
    game.render()
    resume()
  } catch (e) {
    console.error(e);
    panel('Voo indisponível', 'Erro ao iniciar', 'Verifique se o navegador tem WebGL 2 e recarregue a página.', [[
      'Recarregar', () => location.reload()]], menu)
  } finally {
    busy = false
  }
}

function resume() {
  $('overlay').hidden = $('photo').hidden = true;
  $('hud').hidden = false
  mode = 'play';
  backTo = null;
  input.reset();
  document.activeElement?.blur();
  last = performance.now()
}

function restart() {
  start(run.a, run.kind === 'bonus' ? 0 : game.index, run.kind, run.kind === 'story' ? {
    stats: {
      rescued: game.rescued
    }
  } : null)
}

function finish(ok, stats) {
  const {
    kind,
    a
  } = run
  if (!ok) {
    panel('Missão interrompida', 'Sinal perdido', 'A missão perdeu tempo ou integridade demais. Tente novamente.', [[
      'Tentar de novo', restart, 'primary'], ['Menu principal', menu]]);
    return
  }
  const next = acts[a.index + 1]
  if (kind === 'story' && next) {
    save = {
      act: a.index + 1,
      step: 0,
      stats: {
        rescued: stats.rescued
      }
    }
    write('save', save)
    panel('Ato concluído', a.title, 'Pessoas salvas até aqui · ' + stats.rescued, [['Próximo ato', () => brief(next),
      'primary'], ['Menu principal', menu]])
  } else {
    if (kind === 'story') checkpoint(game.index, stats, true)
    panel(kind === 'bonus' ? 'Desafio concluído' : 'Fim do voo', kind === 'story' ? 'Uma nova manhã' : 'Missão cumprida',
      kind === 'story' ?
      'A Aurora volta a transmitir. Pela primeira vez, o Filho do Sol vê as luzes das cidades sem precisar tomá-las para si. Ícaro desliga o rádio e observa o nascer do Sol.' :
      'Pessoas salvas · ' + stats.rescued, [['Menu principal', menu, 'primary'], ['Voar livremente', free]])
  }
}

function pause() {
  if (mode === 'photo') game.photo(false)
  const rows = [['Retomar voo', resume, 'primary'], ['Modo fotografia', photo]]
  if (run.kind === 'free') {
    rows.push(['Viajar ou mudar clima', () => free(pause)], ['Duelo', () => {
      game.event('fight');
      resume()
    }], ['Resgate', () => {
      game.event('rescue');
      resume()
    }])
  } else rows.push(['Reiniciar ' + (run.kind === 'bonus' ? 'desafio' : 'objetivo'), restart])
  rows.push(['Configurações', () => settings(pause)], ['Menu principal', menu])
  panel(zones[run.a.zone], 'Pausa', '', rows)
}

function photo() {
  mode = 'photo';
  input.reset();
  air();
  game.photo(true)
  $('overlay').hidden = $('hud').hidden = true;
  $('photo').hidden = false
  notice('Arraste para girar · Role para aproximar')
}
$('capture').onclick = () => {
  game.render();
  const link = document.createElement('a');
  link.href = $('flight').toDataURL('image/png');
  link.download = 'filho-do-sol.png';
  link.click()
}
$('leavePhoto').onclick = pause
$('pause').onclick = pause

function navigate(key) {
  if (bind || busy) return
  if (['Escape', 'Backspace'].includes(key)) {
    backTo?.();
    return
  }
  const menuOpen = mode === 'home',
    buttons = menuOpen ? [...$('menu').children] : [...$('panel').querySelectorAll('button, input, select')]
  if (!buttons.length) return
  if (!menuOpen) choice = buttons.indexOf(document.activeElement)
  if (key === 'Enter') {
    buttons[Math.max(0, choice)]?.click();
    return
  }
  choice = (choice + (key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length
  buttons[choice].focus();
  fx('select')
}
addEventListener('keydown', e => {
  if (bind) {
    e.preventDefault();
    bind(e.code);
    return
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return
  // F5, F11 e afins seguem com o navegador, a menos que sejam um comando do jogo.
  if (/^F\d/.test(e.code) && !Object.values(config.keys).includes(e.code)) return
  if (mode === 'play' || mode === 'photo') {
    e.preventDefault()
    if (e.repeat) return
    if (e.key === 'Escape') return pause()
    const k = Object.keys(config.keys).find(k => config.keys[k] === e.code)
    if (k === 'photo') return mode === 'photo' ? pause() : photo()
    if (k) input.held.add(k)
  } else if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Backspace'].includes(e.key)) {
    if (e.key !== 'Escape' && e.target.matches('select,input') || e.key === 'Enter' && e.target.matches('a,button'))
      return
    e.preventDefault()
    if (!e.repeat) navigate(e.key)
  }
})
addEventListener('keyup', e => {
  for (const [k, v] of Object.entries(config.keys))
    if (v === e.code) input.held.delete(k)
})
addEventListener('blur', () => {
  input.reset();
  if (mode === 'play') pause()
})
document.addEventListener('visibilitychange', () => {
  if (woke) sound(!document.hidden && !config.mute, config.volume)
})
// movementX/Y não existe no toque em iOS antes do 17 e Chrome Android antes do 144.
const drags = new Map()
$('flight').onpointerdown = e => {
  $('flight').setPointerCapture(e.pointerId);
  drags.set(e.pointerId, e)
}
$('flight').onpointermove = e => {
  const old = drags.get(e.pointerId)
  if (!old) return
  input.dx += e.clientX - old.clientX;
  input.dy += e.clientY - old.clientY
  drags.set(e.pointerId, e)
}
$('flight').onlostpointercapture = e => drags.delete(e.pointerId)
$('flight').onwheel = e => input.wheel += Math.sign(e.deltaY)
const stick = $('stick')

function moveStick(e) {
  const r = stick.getBoundingClientRect()
  const x = (e.clientX - r.x - r.width / 2) * 2 / r.width,
    y = (e.clientY - r.y - r.height / 2) * 2 / r.height
  const scale = Math.max(1, Math.hypot(x, y))
  input.x = x / scale;
  input.y = -y / scale
  stick.firstChild.style.transform = 'translate(' + input.x * 85 + '%,' + (-input.y * 85) + '%)'
}
stick.onpointerdown = e => {
  stick.setPointerCapture(e.pointerId);
  moveStick(e)
}
stick.onpointermove = e => {
  if (stick.hasPointerCapture(e.pointerId)) moveStick(e)
}
stick.onlostpointercapture = () => {
  input.x = input.y = 0;
  stick.firstChild.style.transform = ''
}
for (const [key, label] of Object.entries({
    turbo: 'Turbo',
    up: '↑',
    down: '↓',
    guard: 'Guarda',
    hit: 'Golpe',
    act: 'Ação',
    dodge: 'Desvio',
    heat: 'Calor',
    ice: 'Gelo',
    scan: 'Raio X',
    echo: 'Ouvir'
  })) {
  const b = document.createElement('button');
  b.textContent = label;
  b.dataset.key = key
  b.onpointerdown = e => {
    b.setPointerCapture(e.pointerId);
    input.held.add(key)
  }
  b.onlostpointercapture = () => input.held.delete(key)
  $('pad').append(b)
}
let prior = []

function pad(dt) {
  const p = navigator.getGamepads?.().find(v => v?.connected)
  input.gamepad = !!p
  if (!p) {
    if (prior.length) {
      input.reset();
      prior = []
    }
    return
  }
  const buttons = p.buttons.map(v => v.pressed)
  const tap = i => buttons[i] && !prior[i]
  if (mode === 'play' || mode === 'photo') {
    const axis = n => Math.abs(p.axes[n]) > .17 ? p.axes[n] : 0
    input.x = axis(0);
    input.y = -axis(1)
    input.dx += axis(2) * dt * 450;
    input.dy += axis(3) * dt * 450
    input.pad.clear();
    ['act', 'dodge', 'hit', 'turbo', 'down', 'up', 'guard', 'heat', null, null, null, null, 'ice', 'echo', 'scan', 'act']
    .forEach((k, i) => {
      if (buttons[i]) input.pad.add(k)
    })
    if (tap(9)) pause()
  } else {
    if (tap(12)) navigate('ArrowUp')
    if (tap(13)) navigate('ArrowDown')
    if (tap(0) || tap(9)) navigate('Enter')
    if (tap(1)) navigate('Escape')
  }
  prior = buttons
}
let last = performance.now()

function frame(now) {
  const dt = Math.max(0, Math.min(.08, (now - last) * .001))
  last = now
  pad(dt)
  if (mode === 'play' || mode === 'photo') {
    game.update(dt);
    game.render()
  }
  requestAnimationFrame(frame)
}
menu()
requestAnimationFrame(frame)
