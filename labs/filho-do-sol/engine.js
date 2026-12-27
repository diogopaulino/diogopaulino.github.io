import * as T from 'three'
import {
  buildWorld
} from './world.js'
import {
  createHero
} from './hero.js'
import {
  makeProp
} from './props.js'
import {
  sky
} from './sky.js'
import {
  effects
} from './effects.js'
import {
  air,
  fx
} from './audio.js'
import {
  zones
} from './story.js'

const V = (...v) => new T.Vector3(...v)
const {
  sin,
  cos,
  atan2,
  abs,
  max,
  min,
  round,
  PI
} = Math
const {
  clamp,
  lerp
} = T.MathUtils
const $ = id => document.getElementById(id)
const actions = {
  echo: 'echo',
  scan: 'scan',
  ice: 'ice',
  heat: 'heat',
  repair: 'act',
  lift: 'act',
  rescue: 'act',
  rocket: 'act',
  cargo: 'act',
  eclipse: 'act'
}
const names = {
  echo: 'Ouvir',
  scan: 'Raio X',
  ice: 'Gelo',
  heat: 'Calor',
  act: 'Ação',
  hit: 'Golpe',
  guard: 'Guarda'
}
const ranges = {
  echo: 52,
  scan: 33,
  ice: 36,
  heat: 42,
  repair: 7,
  lift: 6,
  rescue: 6,
  rocket: 9,
  cargo: 7,
  eclipse: 14,
  fly: 5,
  birth: 22
}
const lengths = {
  ice: 1.8,
  heat: 1.5,
  repair: 2.2,
  eclipse: 5,
  scan: 1.2,
  echo: 1.1
}
const vec = (yaw, pitch = 0) => V(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch))
const angle = (a, b) => atan2(sin(b - a), cos(b - a))
const smooth = (speed, dt) => 1 - Math.exp(-speed * dt)

export function createGame({
  input,
  config,
  keyName,
  checkpoint,
  finish,
  notice
}) {
  const renderer = new T.WebGLRenderer({
    canvas: $('flight'),
    antialias: true,
    powerPreference: 'high-performance'
  })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.type = T.PCFShadowMap
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const software = debug && /swiftshader|llvmpipe/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, .06, 3400)
  const backdrop = sky(scene, renderer),
    vfx = effects(scene)
  const shield = new T.Mesh(new T.IcosahedronGeometry(1.55, 2), new T.MeshBasicMaterial({
    color: 0xffbf55,
    opacity: .31,
    wireframe: true,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending
  }))
  shield.visible = false;
  scene.add(shield)
  const heroes = [createHero(), createHero(true)]
  scene.add(...heroes.map(h => h.root))
  const p = V(),
    v = V(),
    target = V(),
    origin = V(),
    knock = V()
  const held = k => input.has(k)
  let world, mission, kind, zone, hero, enemy, index, goal, prop, stats
  let duelFrame, yaw, pitch, bank, manual, zoom, photoMode, time, elapsed, age, progress, carrying, tilt, cover, sun, gravity
  let guard, dodge, hurt, cooldown, blast, combo, action, actTime, lock, scan, energy, foe, clock, nextEvent, ending
  const buttons = [...$('pad').children]

  function resize() {
    renderer.setPixelRatio(min(devicePixelRatio, (software ? [.47, .68, 1] : [.7, 1.15, 1.8])[config.quality]))
    renderer.setSize(innerWidth, innerHeight, false)
    const shadows = config.quality === 2
    if (renderer.shadowMap.enabled !== shadows) {
      renderer.shadowMap.enabled = shadows
      // Sem recompilar, os materiais seguem lendo o último mapa de sombras.
      scene.traverse(o => {
        for (const m of [o.material].flat()) if (m) m.needsUpdate = true
      })
    }
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  const height = (x, z) => world.floor(x, z)

  function point([x, y, z]) {
    return V(x, height(x, z) + y, z)
  }

  function load(a, step, type, restore) {
    mission = a;
    kind = type;
    zone = a.zone
    world?.dispose();
    vfx.clear();
    world = buildWorld(scene, zone, config.quality)
    gravity = zone === 'moon' ? 1.62 : ['orbit', 'sun'].includes(zone) ? 0 : 9.81
    hero = heroes[+!!a.avatar];
    enemy = heroes[+!a.avatar]
    hero.root.visible = true;
    hero.root.scale.setScalar(1)
    p.copy(point([0, 24, 70]));
    v.set(0, 0, 0)
    duelFrame = yaw = bank = manual = time = elapsed = combo = guard = dodge = hurt = cooldown = blast = actTime = scan = ending = 0
    pitch = -.055;
    zoom = 1;
    photoMode = false
    stats = {
      hp: 100,
      integrity: 100,
      rescued: 0,
      ...restore
    }
    energy = 100;
    clock = a.limit;
    nextEvent = 18
    if (kind === 'free') setGoal(null)
    else {
      if (step > 0) {
        const prev = a.steps[step - 1]
        p.copy(point(prev.dest || prev.pos));
        p.y += 2
        const next = point(a.steps[step].pos).sub(p)
        yaw = atan2(next.x, -next.z)
        for (const past of a.steps.slice(0, step))
          if (past.type === 'ice') world.chill?.(past.pos[0], past.pos[2])
      }
      setGoal(a.steps[step], step)
    }
    update(0)
  }

  function clearProp() {
    if (!prop) return
    prop.removeFromParent()
    prop.traverse(o => {
      o.geometry?.dispose();
      o.material?.dispose()
    })
    prop = null
  }

  function setGoal(g, i = 0) {
    clearProp()
    goal = g;
    index = i;
    age = progress = tilt = 0;
    carrying = false;
    lock = 0
    action = '';
    actTime = 0
    cover = mission.steps.slice(0, i).some(s => s.type === 'eclipse') ? 1 : 0
    shield.visible = enemy.root.visible = false
    const type = g?.type
    if (g) {
      target.copy(point(g.pos))
      origin.copy(target)
      if (type === 'fight' || type === 'birth') {
        enemy.root.visible = true;
        enemy.root.position.copy(target)
        enemy.root.scale.setScalar(type === 'birth' ? 0.001 : 1)
        foe = {
          hp: 100,
          power: cover ? 18 : 78,
          timer: 3,
          stun: 0,
          hit: 0,
          seq: 0,
          frozen: 0,
          shield: false,
          broken: false,
          ward: 1,
          awake: false
        }
        knock.set(0, 0, 0)
      } else if (type !== 'fly') {
        prop = makeProp(type, zone)
        scene.add(prop);
        prop.position.copy(target)
        if (type === 'cargo') target.y += 11
      }
      checkpoint(i, {
        ...stats
      })
    }
    $('goal').textContent = g?.name || 'Voo livre'
    $('subtitle').textContent = config.subs && g?.line || ''
    $('marker').hidden = !g
    $('boss').textContent = ''
    $('pad').querySelectorAll('button').forEach(btn => {
      const k = btn.dataset.key
      btn.hidden = kind !== 'free' && !['up', 'down', 'turbo', ...(type === 'fight' ? ['hit', 'guard', 'dodge', 'heat',
        'ice', 'act'] : [actions[type]])].includes(k)
    })
  }
  // A cerca de 300 m a viagem livre muda de referencial. O céu e o chão
  // são recarregados, sem acumular dois terrenos na memória da GPU.
  function travel(dest, ascending) {
    world.dispose();
    vfx.clear()
    zone = dest
    world = buildWorld(scene, zone, config.quality)
    p.set(0, ascending ? 12 : 235, 70)
    gravity = zone === 'moon' ? 1.62 : zone === 'orbit' ? 0 : 9.81
    v.set(0, ascending ? 12 : -15, 0)
    pitch = ascending ? 0.08 : -.32
    yaw = manual = 0
    nextEvent = elapsed + 22
    notice(zones[zone])
    $('flight').classList.remove('transit')
    if (!config.reduce) requestAnimationFrame(() => $('flight').classList.add('transit'))
  }

  function event(type) {
    const x = Math.random() * 36 - 18,
      z = Math.random() * 136 - 108
    setGoal({
      type,
      pos: [x, 14 + Math.random() * 12, z],
      dest: [-x, 8, z + 57],
      name: type === 'fight' ? 'Duelo livre' : 'Resgate de emergência'
    })
  }

  function done() {
    if (lock) return
    lock = .68
    if (goal.type === 'ice') world.chill?.(target.x, target.z)
    if (goal.type === 'rescue') stats.rescued += 3
    fx('pulse')
    vfx.burst(target, goal.type === 'ice' ? 0x6bdaff : 0xffce71, 1.4)
    stats.hp = min(100, stats.hp + 9)
    v.multiplyScalar(.22)
    $('guide').textContent = 'Objetivo concluído'
  }

  function advance() {
    if (kind === 'free') {
      setGoal(null);
      nextEvent = elapsed + 30;
      return
    }
    if (index + 1 < mission.steps.length) {
      setGoal(mission.steps[index + 1], index + 1);
      return
    }
    if (kind === 'story' && mission.index === 5) {
      ending = 6;
      zone = 'orbit';
      world.dispose();
      vfx.clear();
      world = buildWorld(scene, zone, config.quality)
      p.set(0, 105, 75);
      v.set(0, 0, -23);
      cover = 0;
      goal = null;
      clearProp()
      return
    }
    finish(true, stats)
  }

  function pose(name, duration) {
    action = name;
    actTime = duration
  }

  function damage(hp) {
    if (hurt > 0 || dodge > 0) return
    if (held('guard')) {
      if (guard < .48 && goal?.type === 'fight') {
        foe.stun = 2;
        foe.hp -= 17;
        vfx.burst(target);
        fx('guard')
      }
      hp *= .1
    }
    stats.hp -= hp;
    hurt = .6
    fx('hit');
    vfx.burst(p, 0xff6c34)
  }

  function rotate(dt) {
    const mouse = input.dx || input.dy
    if (mouse) {
      yaw += input.dx * .004 * config.sensitivity
      pitch = clamp(pitch - input.dy * .004 * config.sensitivity, -1.28, 1.28)
      manual = photoMode ? 10 : 2.4
    }
    zoom = clamp(zoom + input.wheel * .13, .45, 3.6)
    input.dx = input.dy = input.wheel = 0
    manual = max(0, manual - dt)
    if (!manual && !photoMode) {
      if (goal && config.assist && !lock && !ending) {
        const to = target.clone().sub(p)
        if (to.length() > 3) {
          yaw += angle(yaw, atan2(to.x, -to.z)) * smooth(5, dt)
          pitch = lerp(pitch, clamp(atan2(to.y, Math.hypot(to.x, to.z)), -1.05, 1.05), smooth(4, dt))
        }
      } else if (config.assist) pitch *= Math.exp(-dt * 3)
    }
  }
  // A velocidade converge exponencialmente ao comando, com inércia maior na
  // Lua. Em voo assistido a distância regula a frenagem antes do encaixe.
  function flight(dt) {
    if (lock) {
      v.multiplyScalar(Math.exp(-8 * dt));
      return false
    }
    const f = clamp(+held('forward') - held('back') + input.y, -1, 1)
    const side = clamp(+held('right') - held('left') + input.x, -1, 1)
    const lift = +held('up') - held('down')
    const ground = gravity > 0 && p.y <= height(p.x, p.z) + 1.04
    if (goal?.type === 'birth' && progress > 0) {
      v.set(0, 0, 0);
      return false
    }
    const walk = ground && lift <= 0 && !held('turbo') && (!goal || !config.assist || !f)
    const auto = config.assist && goal && !manual && f > 0 && !lift && abs(side) < .28 && !lock
    const forward = auto ? target.clone().sub(p).normalize() : vec(yaw, walk ? 0 : pitch)
    const dir = forward.multiplyScalar(f).addScaledVector(vec(yaw + PI / 2), side)
    dir.y += lift
    if (walk) dir.y = 0
    let top = walk ? 5 : carrying ? (goal.type === 'cargo' ? 14 : 24) : held('turbo') && energy > 4 ? 365 : 36
    const remaining = target.distanceTo(p)
    if (auto) {
      const gap = carrying ? 1.4 : ({
        fight: 2.6,
        birth: 13,
        ice: 11,
        heat: 11,
        echo: 7,
        scan: 7,
        eclipse: 9
      } [goal.type] || 2.65)
      top = min(top, max(0, remaining - gap) * 2.3)
    }
    if (held('guard')) top *= .43
    if (mission.avatar) top *= .64 + .36 * sun
    if (held('dodge') && dodge <= -.65 && energy > 10) {
      dodge = .25;
      energy -= 10;
      fx('dodge');
      v.addScaledVector(vec(yaw + PI / 2), side < 0 ? -58 : 58)
    }
    const old = v.length()
    if (dodge <= 0) v.lerp(dir.clampLength(0, 1).multiplyScalar(top), smooth(auto && remaining < 24 ? 13 : zone === 'moon' ?
      2.6 : carrying ? 3.8 : 6, dt))
    if (old < 343 && v.length() >= 343) {
      fx('boom');
      vfx.burst(p, 0xa3eeff, 2)
    }
    if (top > 100 && v.length() > 40) energy -= dt * 20
    bank = lerp(bank, clamp(side + v.dot(vec(yaw + PI / 2)) * .015, -1, 1), smooth(6, dt))
    // Subpassos limitados a 0,7 m evitam atravessar obstáculos em turbo.
    const n = max(1, Math.ceil(v.length() * dt / .7))
    for (let j = 0; j < n; j++) {
      const prev = p.clone()
      p.addScaledVector(v, dt / n)
      if (world.obstacles.some(box => box.distanceToPoint(p) < .64)) {
        p.copy(prev)
        if (v.length() > 26) {
          damage(7);
          stats.integrity -= 4;
          fx('boom')
        }
        v.multiplyScalar(-.14);
        break
      }
      const minY = height(p.x, p.z) + (carrying && goal.type === 'cargo' ? 23 : 1.03)
      if (p.y < minY) {
        if (v.y < -15) {
          fx('boom');
          vfx.burst(p, 0xc2b39d, 1.5)
          if (zone === 'moon') vfx.impact(p, height(p.x, p.z), -v.y)
        }
        p.y = minY;
        v.y = max(v.y, 0)
      }
      p.clamp(V(-360, -200, -360), V(360, 350, 360))
    }
    return walk
  }

  function powers(dt) {
    const type = goal?.type
    const to = target.clone().sub(p),
      dist = to.length()
    const ranged = held('heat') ? 'heat' : held('ice') ? 'ice' : null
    let active = ''
    const pan = to.clone().normalize().dot(vec(yaw + PI / 2))
    if (prop) prop.traverse(o => {
      if (!o.material) return
      const reveal = held('scan')
      o.material.depthTest = !reveal
      o.material.wireframe = reveal
      o.renderOrder = reveal ? 4 : 0
    })
    if (ranged && energy > 1) {
      active = ranged
      energy -= dt * 7
      const end = goal && dist < 50 ? target : p.clone().addScaledVector(vec(yaw, pitch), 44)
      vfx.beam(p.clone().add(V(0, .66, 0)), end, ranged === 'heat' ? 0xff6025 : 0x71faff)
      if (blast <= 0) {
        fx(ranged);
        blast = .32;
        vfx.burst(end, ranged === 'ice' ? 0x9fedff : 0xff7b46, .6)
      }
      if (type === 'fight' && dist < 50) {
        if (ranged === 'ice') {
          foe.power -= dt * 28;
          foe.frozen = .65;
          foe.ward -= dt * 1.25
        } else if (foe.shield) foe.power += dt * 12
        else {
          foe.hp -= dt * (foe.frozen ? 42 : 14);
          foe.power += dt * 9
        }
      }
    }
    for (const k of ['echo', 'scan'])
      if (held(k)) {
        active = k
        if (scan <= 0) {
          scan = .82;
          fx(k, pan);
          vfx.burst(p, 0x7ce4ff);
          if (goal && k === 'echo') vfx.burst(target, 0x90eeff, 1.5)
        }
      }
    const grab = held('act') && type === 'fight'
    if ((held('hit') || grab) && cooldown <= 0 && dodge <= 0) {
      combo = combo % 3 + 1
      const kick = combo === 3
      pose(grab ? 'grab' : kick ? 'kick' : 'punch', .35)
      cooldown = grab ? 0.94 : kick ? 0.55 : .37
      fx('punch')
      if (type === 'fight' && dist < (grab ? 5 : 7)) {
        if (foe.shield) {
          if (grab) {
            foe.ward -= .55;
            vfx.burst(target, 0x91caff)
          } else {
            fx('guard');
            v.addScaledVector(to.normalize(), -12)
          }
          return active
        }
        foe.hp -= grab ? 23 : kick ? 25 : 15;
        foe.hit = .3;
        foe.stun = grab ? 1.25 : .45
        knock.copy(to).normalize().multiplyScalar(grab ? 44 : kick ? 23 : 6)
        knock.y += grab ? -22 : 3
        vfx.burst(target, 0xffc86a);
        fx('hit', pan)
      }
    }
    return active
  }
  // O Filho do Sol conserva a carga ao recuar. Gelo, eclipse e contra-ataque
  // interrompem o ciclo ofensivo. Os ataques à rede usam a integridade local.
  function combat(dt, dist) {
    foe.awake ||= dist < 52 || foe.hp < 100
    foe.frozen = max(0, foe.frozen - dt);
    foe.hit -= dt;
    foe.stun -= dt
    foe.power = clamp(foe.power + (sun * 13 - 6) * dt, 0, 100)
    // Escudo na metade do duelo. É possível quebrá-lo com gelo ou agarrões.
    if (!foe.broken && foe.hp <= 56 && sun > .3) {
      foe.shield = true
      if (foe.ward <= 0 || foe.power < 9) {
        foe.shield = false;
        foe.broken = true;
        foe.stun = 1.6;
        foe.timer = 2
        vfx.burst(target, 0xa9ebff, 1.5);
        fx('boom')
      }
    }
    shield.visible = foe.shield
    if (foe.shield) {
      shield.position.copy(target);
      shield.rotation.y = time
      shield.material.opacity = .13 + .17 * foe.ward
      foe.timer -= dt
      if (foe.timer <= 0) {
        stats.integrity -= 8;
        foe.timer = 4;
        fx('blast')
      }
    }
    if (foe.hp <= 0 && !foe.shield) {
      done();
      return
    }
    const power = clamp(foe.power / 100, 0, 1)
    if (foe.awake) {
      if (!foe.shield) foe.timer -= dt
      if (foe.stun <= 0 && !foe.shield) {
        const diff = p.clone().sub(target).normalize()
        const approach = dist > 3 ? 1 : 0
        target.addScaledVector(diff, approach * (foe.frozen ? 2 : 7 + power * 11) * dt)
        if (dist > 7) target.x += dt * 5 * sin(time * 2.3)
        if (foe.power > 70 && dist > 20) foe.hp = min(100, foe.hp + dt * 1.6)
        if (foe.timer <= 0) {
          foe.seq++
          if (foe.seq % 3 === 0 && dist > 9) {
            stats.integrity -= 14;
            notice((mission.avatar ? 'Ícaro' : 'O Filho do Sol') + ' atingiu a rede')
          } else if (dist < 5) {
            damage(11 + power * 7);
            pose('hurt', .18)
          } else if (dist < 65) {
            fx('blast');
            damage(7 + power * 6)
          }
          foe.timer = 3.2 - power * 1.55;
          foe.power = max(0, foe.power - 10)
        }
        if (foe.seq && foe.timer > 3.01 - power * 1.55 && dist >= 5 && dist < 65) vfx.beam(target, p, 0xffaa32)
      }
    }
    target.addScaledVector(knock, dt);
    knock.multiplyScalar(Math.exp(-3 * dt))
    target.x = clamp(target.x, -24, 24);
    target.z = clamp(target.z, -146, 94)
    if (target.y < height(target.x, target.z) + 1.05) {
      if (knock.y < -3) {
        vfx.burst(target, 0xd3b08f, 1.7)
        if (zone === 'moon') vfx.impact(target, height(target.x, target.z), -knock.y)
      }
      target.y = height(target.x, target.z) + 1.05;
      knock.y = 0
    }
    enemy.root.position.copy(target)
    enemy.root.rotation.y = -atan2(p.x - target.x, target.z - p.z)
    enemy.update(dt, {
      time,
      solar: power,
      action: foe.shield ? 'guard' : foe.hit > 0 ? 'hurt' : foe.timer < .4 ? 'punch' : foe.stun > 0 ? 'guard' : '',
      speed: knock.length()
    })
    $('boss').textContent = (mission.avatar ? 'Ícaro' : 'Filho do Sol') + '  ' + round(max(0, foe.hp)) + '% · Luz ' + round(foe
      .power) + '%'
  }

  function objective(dt, active) {
    const type = goal.type,
      dist = p.distanceTo(target)
    const close = dist < ranges[type]
    const key = actions[type]
    const pressing = key === 'act' ? held('act') : active === key
    let tip = ''
    const label = k => input.gamepad ? ({
      hit: 'X / □',
      guard: 'LT / L2',
      heat: 'RT / R2',
      ice: '↑',
      scan: '←',
      echo: '↓',
      act: 'A / ×'
    })[k] + ' · ' + names[k] : input.touch ? names[k] : keyName(k) + ' · ' + names[k]
    if (type === 'fight') {
      combat(dt, dist)
      tip = foe.shield ? 'Escudo · Use ' + label('ice') + ' ou agarre com ' + label('act') : foe.timer < .55 ?
        'Bloqueie agora!' : label('hit') + '   /   ' + label('guard') + '   /   ' + label('heat')
    } else if (type === 'fly') {
      tip = config.assist ? 'Avance até o anel dourado' : 'Atravesse o anel dourado'
      if (close) done()
    } else if (type === 'birth') {
      if (close || progress > 0) {
        progress = min(1, progress + dt / 4.5)
        // Entrada do vilão em contraluz. O movimento desacelera até
        // o visor estar de frente para a câmera, no eixo da estrela.
        const reveal = T.MathUtils.smoothstep(progress, .04, .84)
        vfx.coalesce(target, progress, config.reduce)
        enemy.root.scale.setScalar(.05 + .95 * reveal)
        enemy.root.rotation.y = PI + atan2(.25, 1) - (config.reduce ? 0 : PI * (1 - reveal))
        enemy.update(dt, {
          time,
          solar: reveal,
          action: progress < .63 ? 'guard' : ''
        })
        if (blast <= 0) {
          vfx.burst(target, 0xffa725, 1.6 - progress);
          blast = .16;
          fx('blast')
        }
        if (progress === 1) done()
      }
      tip = progress ? 'O Filho do Sol desperta' : 'Aproxime-se do núcleo'
    } else if (carrying) {
      const tower = type === 'cargo'
      if (tower) {
        tilt = clamp(tilt + dt * (sin(time * .94) * .38 + bank * .95 - tilt * .66), -.95, .95)
        if (abs(tilt) > .67) stats.integrity -= dt * 6
      }
      prop.position.copy(p).addScaledVector(vec(yaw), tower ? 1.4 : 1.17)
      if (tower) prop.position.addScaledVector(vec(yaw + PI / 2), sin(tilt) * 11)
      prop.position.y -= tower ? cos(tilt) * 11 : .25
      prop.rotation.set(0, -yaw, tilt)
      tip = tower ? 'Inclinação ' + round(tilt * 57) + '° · Use os lados para equilibrar' : 'Leve a carga ao sinal azul'
      if (close && abs(tilt) < .37) done()
    } else {
      if (type === 'rocket') {
        target.x = origin.x + sin(age * 1.8) * 9;
        target.y = origin.y + sin(age) * 6;
        target.z = origin.z + cos(age) * 15
        prop.position.copy(target)
        prop.rotation.y = -atan2(16 * cos(age * 1.8), 15 * sin(age))
        if (active === 'heat' && dist < 36) done()
      }
      if (type === 'cargo') {
        prop.position.y = max(12, origin.y - age * 1.7)
        target.y = prop.position.y + 11
        if (prop.position.y <= 12) stats.integrity -= dt * 6
      }
      if (close && pressing) {
        progress = min(1, progress + dt / (lengths[type] || .34))
        if (key === 'act') pose('grab', .2)
        if (type === 'eclipse') cover = progress
        if (progress >= 1) {
          if (goal.dest) {
            carrying = true;
            target.copy(point(goal.dest));
            if (type === 'cargo') target.y += 11
            progress = 0;
            fx('guard');
            v.multiplyScalar(.12)
          } else done()
        }
      }
      tip = (close ? 'Segure ' : 'Aproxime-se · ') + label(key) + (progress ? ' · ' + round(progress * 100) + '%' : '')
    }
    for (const b of buttons) b.classList.toggle('active', b.dataset.key === key && close && !carrying)
    if (!lock) $('guide').textContent = tip
  }

  function hud() {
    const dist = p.distanceTo(target)
    const type = goal?.type
    const marker = $('marker')
    if (goal) {
      const s = target.clone().project(camera)
      const behind = target.clone().sub(camera.position).dot(camera.getWorldDirection(V())) < 0
      let x = clamp(s.x, -.87, .87),
        y = clamp(s.y, -.66, .61)
      if (behind) x = s.x >= 0 ? -.87 : .87
      const off = behind || x !== s.x || y !== s.y
      marker.style.transform = 'translate(' + round((1 + x) * innerWidth / 2) + 'px,' + round((1 - y) * innerHeight / 2) +
        'px)'
      marker.firstChild.style.visibility = dist < 10 && !off ? 'hidden' : 'visible'
      marker.lastChild.textContent = (off ? (x < 0 ? '◀ ' : '▶ ') : '') + round(dist) + ' m'
      marker.hidden = dist < 4 || !!lock || progress > 0 && ['birth', 'eclipse'].includes(type)
      vfx.ring.position.copy(target)
      vfx.ring.lookAt(p)
      const radius = type === 'fly' ? 5 : carrying ? 4 : type === 'cargo' ? 3 : 2.3
      vfx.ring.scale.setScalar(radius * (1 + .035 * sin(time * 3)))
      const color = carrying ? 0x41e8ff : type === 'fight' ? 0xff8332 : 0xffb13f
      vfx.ring.material.color.setHex(color);
      vfx.ring.children[0].material.color.setHex(color)
    } else $('guide').textContent = zone === 'orbit' ? 'Desça para voltar à superfície' : zone === 'sun' ?
      'Pause para viajar ou convocar um duelo' : 'Suba até 310 m para entrar em órbita'
    vfx.ring.visible = !!goal && !lock && type !== 'fight' && type !== 'birth' && !(type === 'eclipse' && progress) && (
      dist > 3 || type === 'fly')
    $('location').textContent = zones[zone] + (kind === 'free' ? '' : '  /  ' + (index + 1) + ' de ' + mission.steps
      .length) + (clock ? '  ·  ' + Math.ceil(clock) + ' s' : '')
    $('charge').value = energy;
    $('charge').nextElementSibling.textContent = round(energy) + '%'
    $('health').textContent = 'Traje ' + round(stats.hp) + '% · Rede ' + round(stats.integrity) + '% · Salvos ' + stats
      .rescued
    $('speed').textContent = round(v.length() * 3.6)
    $('height').textContent = round(p.y - height(p.x, p.z))
    $('tips').textContent = input.gamepad ? 'Analógicos · Voo e câmera   /   LB e RB · Altitude' : [keyName('forward') +
      ' Voar', keyName('up') + ' Subir', keyName('down') + ' Descer', keyName('turbo') + ' Turbo', 'Esc Pausa'].join(
      '   ·   ')
    if (age > 4.5) $('subtitle').textContent = ''
  }

  function view(dt) {
    const speed = v.length()
    const boost = config.reduce ? 0 : min(1, speed / 95)
    const looking = vec(yaw, pitch)
    const distance = (innerWidth < 640 ? 6.1 : 4.95) + boost * 1.4 + (goal?.type === 'cargo' && carrying ? 10 : 0)
    const focus = p.clone().add(V(0, photoMode ? 0 : .43, 0))
    camera.position.copy(focus).addScaledVector(looking, -distance * zoom)
    if (!photoMode) {
      camera.position.y += .92
      camera.position.addScaledVector(vec(yaw + PI / 2), .57)
    }
    // Nos duelos a câmera abre para o lado, mantendo os dois corpos
    // visíveis quando a distância cai. A mira manual assume a prioridade.
    const duel = goal?.type === 'fight' && !manual && config.assist && !config.reduce
    const framing = duel ? 1 - T.MathUtils.smoothstep(p.distanceTo(target), 3, 12) : 0
    duelFrame = lerp(duelFrame, framing, smooth(4.8, dt))
    if (!photoMode && duelFrame > .001) {
      const lateral = vec(yaw + PI / 2)
      const offset = distance * (camera.aspect < .8 ? .46 : .78)
      camera.position.addScaledVector(lateral, duelFrame * offset * zoom)
      camera.position.addScaledVector(looking, duelFrame * distance * .32 * zoom)
    }
    const ray = new T.Ray(focus, camera.position.clone().sub(focus).normalize())
    for (const box of world.obstacles) {
      const hit = ray.intersectBox(box, V())
      if (hit && hit.distanceTo(focus) < camera.position.distanceTo(focus)) camera.position.copy(hit).addScaledVector(ray
        .direction, -.25)
    }
    camera.position.y = max(height(camera.position.x, camera.position.z) + .32, camera.position.y)
    if (!photoMode && goal?.type === 'cargo' && carrying) {
      camera.position.y += 3.5
      focus.y -= 4
    }
    if (!photoMode) {
      focus.addScaledVector(looking, 6 - 4.7 * duelFrame)
      focus.y -= .3 * duelFrame
    }
    camera.lookAt(focus)
    const birth = goal?.type === 'birth',
      eclipse = goal?.type === 'eclipse'
    if (!photoMode && progress > 0 && (birth || eclipse) && !manual) {
      // Contra-luz, no mesmo eixo da estrela usado em sky.js.
      const axis = V(zone === 'sun' ? -.25 : -.48, .24, -1).normalize()
      const aim = target.clone()
      if (eclipse) aim.y += 3.6
      const d = birth ? 5.8 - 3.25 * T.MathUtils.smoothstep(progress, .05, .95) : 10
      const vantage = aim.clone().addScaledVector(axis, -d)
      if (birth && !config.reduce) vantage.x += 1.05 * sin(PI * progress)
      if (birth) vantage.y -= .22 * progress
      const t = config.reduce ? 1 : min(1, progress * 5)
      const oldView = camera.quaternion.clone()
      camera.position.lerp(vantage, t);
      camera.lookAt(aim)
      camera.quaternion.slerp(oldView, 1 - t)
    }
    if (!config.reduce && !photoMode) camera.rotateZ(-bank * .058 + (hurt > 0 ? sin(time * 56) * hurt * .024 : 0))
    const revealShot = birth && progress > 0 && !manual
    const fov = photoMode ? 50 : revealShot ? 52 : 56 + boost * 19
    camera.fov = lerp(camera.fov, fov, smooth(5, dt))
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld()
    backdrop(zone, camera, p, sun, cover, time, mission.weather === 'storm')
  }

  function update(dt) {
    rotate(dt)
    if (photoMode) {
      view(dt);
      return
    }
    time += dt;
    age += dt;
    elapsed += dt
    sun = (mission.night ? 0.08 : mission.weather === 'storm' ? 0.63 : 1) * (1 - .97 * cover)
    if (ending) {
      $('hud').hidden = true
      vfx.ring.visible = false
      vfx.update(dt, p, v, gravity, time, 'clear')
      world.update(dt, p, sun, 'clear')
      ending -= dt;
      p.addScaledVector(v, dt);
      yaw = PI * (1 - ending / 6);
      pitch = -.09
      hero.root.position.copy(p);
      hero.root.rotation.y = 0
      hero.update(dt, {
        time,
        speed: 23
      })
      view(dt)
      if (ending <= 0) finish(true, stats)
      return
    }
    if (lock > 0) {
      lock -= dt
      if (lock <= 0) {
        lock = 0;
        advance();
        return
      }
    }
    if (kind === 'free' && !goal && elapsed > nextEvent && p.y < 100 && Math.abs(p.z) < 145 && Math.abs(p.x) < 35) event(
      'rescue')
    if (clock !== undefined) {
      clock -= dt;
      if (clock <= 0) return finish(false, stats)
    }
    cooldown -= dt;
    actTime -= dt;
    blast -= dt;
    scan -= dt;
    dodge -= dt;
    hurt -= dt
    guard = held('guard') ? guard + dt : 0
    energy = clamp(energy + (held('turbo') || held('heat') || held('ice') ? 0 : 3 + sun * 11) * dt, 0, 100)
    const walk = flight(dt)
    if (kind === 'free' && !goal) {
      if (zone !== 'orbit' && zone !== 'sun' && p.y > 310) travel('orbit', true)
      else if (zone === 'orbit' && p.y < 2 && v.y <= 0) travel(['orbit', 'sun'].includes(mission.zone) ? 'city' : mission
        .zone, false)
    }
    vfx.update(dt, p, v, gravity, time, mission.weather)
    const active = lock ? '' : powers(dt)
    if (goal && !lock) objective(dt, active)
    if (stats.hp <= 0 || stats.integrity <= 0) return finish(false, stats)
    hero.root.position.copy(p);
    hero.root.rotation.y = -yaw
    hero.update(dt, {
      time,
      solar: sun * energy / 100,
      speed: v.length(),
      climb: v.y / max(1, v.length()),
      bank,
      grounded: walk,
      action: dodge > 0 ? 'dodge' : guard ? 'guard' : hurt > .3 ? 'hurt' : carrying ? 'carry' : actTime > 0 ? action :
        active
    })
    const danger = ['fight', 'rocket', 'cargo', 'ice'].includes(goal?.type) ? target : null
    world.update(dt, p, sun, mission.weather || 'clear', danger)
    vfx.ground(p, height(p.x, p.z), gravity, zone, sun)
    air(v.length(), !gravity)
    view(dt);
    hud()
  }
  return {
    load,
    resize,
    update,
    event,
    get rescued() {
      return stats.rescued
    },
    get index() {
      return index
    },
    render() {
      renderer.render(scene, camera)
    },
    photo(on) {
      photoMode = on;
      zoom = 1;
      manual = 0
    }
  }
}
