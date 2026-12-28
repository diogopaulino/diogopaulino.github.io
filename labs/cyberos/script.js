/**
 * CyberOS v4: um computador dos anos 80 com um cofre trancado.
 *
 * Módulos (todos neste arquivo, sem build):
 *  - Missão: quatro passos que ligam os programas. O firewall pode cair antes.
 *    ler recado.txt → decifrar a senha → derrubar o firewall → abrir o cofre
 *  - Janelas: a primeira abre sozinha; a segunda divide a tela com ela; a
 *    terceira fecha a mais antiga. Nada nasce sobreposto. Quem quiser arrasta,
 *    redimensiona, encosta na borda para encaixar ou maximiza com duplo clique.
 *  - Modo compacto (celular, landscape curto): cada programa ocupa a tela toda
 *    e o dock vira barra de abas.
 *  - Programas: Terminal, Firewall (memória), Oráculo (galeria de labs), Cifra.
 */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Minúsculas e sem acento, para comparar o que a pessoa digita. */
  const plain = (str) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const desktop = $('#desktop');
  const dock = $('#dock');
  const home = $('#home');
  const snapPreview = $('#snapPreview');

  /* ─── Persistência ─── */
  const STORAGE_KEY = 'labs:cyberos:v3';
  const saved = (() => {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  })();
  const returning = Boolean(saved.phosphor);
  const state = {
    phosphor: saved.phosphor,
    sound: saved.sound !== false,
    best: Number(saved.best) || 0,
    done: Array.isArray(saved.done) ? saved.done : [],
    blue: saved.blue === true
  };

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* navegação privada / cota cheia: segue sem salvar */
    }
  }

  /* ─── Áudio (Web Audio, só após gesto; falhas são silenciosas) ─── */
  let actx = null;
  /** Bip curto com envelope exponencial (sem cliques). */
  function beep(freq, ms = 90, type = 'triangle', gain = 0.035) {
    if (!state.sound) return;
    try {
      actx ??= new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume().catch(() => {});
      const t = actx.currentTime;
      const osc = actx.createOscillator();
      const g = actx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      osc.connect(g).connect(actx.destination);
      osc.start(t);
      osc.stop(t + ms / 1000 + 0.02);
    } catch {
      /* áudio nunca derruba o app */
    }
  }
  const arpeggio = (notes, gap = 110) => notes.forEach((f, i) => setTimeout(() => beep(f, 140), i * gap));
  const sfx = {
    open: () => arpeggio([660, 990], 45),
    close: () => arpeggio([520, 330], 45),
    ok: () => arpeggio([659, 880]),
    win: () => arpeggio([523, 659, 784, 1047]),
    err: () => beep(140, 180, 'sawtooth', 0.03)
  };

  /* ════════════════════════════════════════════════════════════════════
     Missão
     ════════════════════════════════════════════════════════════════════ */
  const PASSWORD = 'FOSFORO';
  // César +3 de “A senha do cofre é FOSFORO”.
  const SECRET = 'D vhqkd gr friuh é IRVIRUR';

  const STEPS = [
    { id: 'read', app: 'terminal', text: 'Leia recado.txt no Terminal.', go: () => (cwd !== HOME || !$('.term-output .is-hint')) && runCommand('cd ~') },
    { id: 'decode', app: 'cipher', text: 'Na Cifra, toque em Decifrar.', go: () => loadCipher(SECRET) },
    { id: 'firewall', app: 'firewall', text: 'Derrube o firewall do cofre.', go: () => {} },
    { id: 'vault', app: 'terminal', text: `Abra a pasta cofre. Senha: ${PASSWORD}`, go: () => runCommand('cofre') }
  ];
  const isDone = (id) => state.done.includes(id);
  const nextStep = () => STEPS.find((s) => !isDone(s.id));

  function completeStep(id) {
    if (isDone(id)) return;
    // Quem abre o cofre já sabe tudo: fecha os passos que pulou.
    state.done = id === 'vault' ? STEPS.map((s) => s.id) : [...state.done, id];
    persist();
    if (id === 'vault') sfx.win();
    else sfx.ok();
    syncMission();
    const bar = $('#missionBar');
    bar.classList.remove('is-new');
    void bar.offsetWidth;
    bar.classList.add('is-new');
  }

  function syncMission() {
    const step = nextStep();
    const top = topWindow();
    $$('#missionSteps li').forEach((li, i) => {
      const done = isDone(STEPS[i].id);
      li.classList.toggle('is-done', done);
      li.classList.toggle('is-next', STEPS[i] === step);
      li.firstElementChild.textContent = done ? 'Feito: ' : '';
    });
    $('#mission').classList.toggle('is-complete', !step);
    $('#mission h3').textContent = step ? 'Missão: abrir o cofre' : 'Missão cumprida: cofre aberto';
    $('#missionStart').textContent = !step ? 'Jogar de novo' : state.done.length ? 'Continuar' : 'Começar';

    $('#missionBar').hidden = !step || !top;
    if (!step) return;
    $('#missionCount').textContent = `Missão ${STEPS.indexOf(step) + 1}/${STEPS.length}`;
    $('#missionText').textContent = step.text;
    $('#missionGo').setAttribute('aria-label', `Abrir ${$('.win-title', wins.get(step.app).el).textContent}`);
    // Já no programa certo, o botão só fica se a Cifra ainda não tem o recado.
    $('#missionGo').hidden = top?.name === step.app && (step.id !== 'decode' || cipherIn.value === SECRET);
  }

  function goToStep() {
    const step = nextStep();
    openWindow(step.app);
    step.go();
  }

  function restartMission() {
    state.done = [];
    persist();
    cwd = HOME;
    resetTerminal();
    cipherMode = 'encode';
    cipherIn.value = '';
    runCipher();
  }

  $('#missionGo').addEventListener('click', goToStep);
  $('#missionStart').addEventListener('click', () => (nextStep() ? goToStep() : restartMission()));

  /* ════════════════════════════════════════════════════════════════════
     Janelas
     ════════════════════════════════════════════════════════════════════ */
  const TITLE_H = 44; // altura da barra de título (px), para nunca esconder a alça
  const MIN_W = 320;
  const MIN_H = 260;
  const SNAP_EDGE = 14; // px da borda que disparam o encaixe
  const compactQuery = window.matchMedia('(max-width: 820px), (max-height: 540px)');
  let compact = compactQuery.matches;
  let zCounter = 20;

  // Posições prontas, em frações da área útil.
  const SLOTS = {
    solo: { x: 0.01, y: 0.03, w: 0.62, h: 0.94 },
    left: { x: 0.01, y: 0.03, w: 0.485, h: 0.94 },
    right: { x: 0.505, y: 0.03, w: 0.485, h: 0.94 },
    max: { x: 0, y: 0, w: 1, h: 1 }
  };

  /** @type {Map<string, {name:string, el:HTMLElement, open:boolean, slot:string|null, before:string|null, rect:object, z:number}>} */
  const wins = new Map();

  const openWindows = () => [...wins.values()].filter((w) => w.open).sort((a, b) => b.z - a.z);
  const topWindow = () => openWindows()[0];

  /** Área útil do desktop em px (descontando o dock, que fica sempre por cima). */
  function workArea() {
    const deskRect = desktop.getBoundingClientRect();
    const left = Math.round(dock.getBoundingClientRect().right - deskRect.left + 8);
    return { left, top: 0, width: Math.max(120, deskRect.width - left), height: deskRect.height };
  }

  /**
   * Converte frações em px e garante que a janela fica alcançável: respeita o
   * tamanho mínimo, nunca passa da área útil, a barra de título fica dentro na
   * vertical e pelo menos 96px dela continuam visíveis na horizontal.
   */
  function toPx(rect, area) {
    const w = clamp(rect.w * area.width, Math.min(MIN_W, area.width), area.width);
    const h = clamp(rect.h * area.height, Math.min(MIN_H, area.height), area.height);
    const x = clamp(area.left + rect.x * area.width, area.left - (w - 96), area.left + area.width - 96);
    const y = clamp(area.top + rect.y * area.height, area.top, area.top + area.height - TITLE_H);
    return { x, y, w, h };
  }

  function toFrac(px, area) {
    return {
      x: (px.x - area.left) / area.width,
      y: (px.y - area.top) / area.height,
      w: px.w / area.width,
      h: px.h / area.height
    };
  }

  function place(el, px) {
    el.style.left = `${Math.round(px.x)}px`;
    el.style.top = `${Math.round(px.y)}px`;
    el.style.width = `${Math.round(px.w)}px`;
    el.style.height = `${Math.round(px.h)}px`;
  }

  /** Escreve a geometria no DOM. No modo compacto o CSS manda (tela cheia). */
  function layoutAll() {
    const area = compact ? null : workArea();
    for (const w of openWindows()) {
      if (compact) w.el.removeAttribute('style');
      else place(w.el, toPx(w.slot ? SLOTS[w.slot] : w.rect, area));
      w.el.style.zIndex = String(w.z);
    }
  }

  function setCurrent(btn, on) {
    if (on) btn.setAttribute('aria-current', 'true');
    else btn.removeAttribute('aria-current');
  }

  /** Atualiza dock, foco, missão e posições depois de qualquer mudança. */
  function refresh() {
    const top = topWindow();
    for (const w of wins.values()) {
      const isMax = w.slot === 'max';
      w.el.classList.toggle('is-focused', w === top);
      w.el.classList.toggle('is-maximized', isMax);
      const maxBtn = $('.win-max', w.el);
      maxBtn.title = isMax ? 'Restaurar' : 'Maximizar';
      maxBtn.setAttribute('aria-label', maxBtn.title);
      maxBtn.textContent = isMax ? '❐' : '□';
      const btn = $(`[data-open="${w.name}"]`, dock);
      btn.classList.toggle('is-open', w.open);
      setCurrent(btn, w === top);
    }
    setCurrent($('#homeBtn'), !top);
    home.inert = Boolean(top);
    syncMission();
    layoutAll();
  }

  function focusWindow(w) {
    if (w.z !== zCounter) w.z = ++zCounter;
    refresh();
  }

  function openWindow(name) {
    const w = wins.get(name);
    if (!w.open) {
      const [prev, ...older] = openWindows();
      older.forEach(hide);
      if (prev) prev.slot = 'left';
      w.slot = prev ? 'right' : 'solo';
      w.open = true;
      w.el.hidden = false;
      sfx.open();
    }
    focusWindow(w);
    void w.el.offsetWidth; // fixa o estilo inicial antes de animar a entrada
    w.el.classList.add('is-open');
    // Celular: não abrir o teclado virtual só porque o programa abriu.
    if (compact) w.el.focus({ preventScroll: true });
    else $('[data-autofocus]', w.el).focus({ preventScroll: true });
  }

  function hide(w) {
    w.open = false;
    w.el.classList.remove('is-open');
    setTimeout(() => {
      if (!w.open) w.el.hidden = true;
    }, 200);
    if (w.name === 'firewall') stopBreach();
  }

  function closeWindow(name) {
    const w = wins.get(name);
    if (!w.open) return;
    hide(w);
    sfx.close();
    const other = topWindow();
    if (other?.slot === 'left' || other?.slot === 'right') other.slot = 'solo';
    refresh();
    (other ? other.el : home).focus({ preventScroll: true });
  }

  function goHome() {
    if (!topWindow()) return;
    openWindows().forEach(hide);
    sfx.close();
    refresh();
    home.focus({ preventScroll: true });
  }

  function toggleMaximize(w) {
    if (compact) return;
    if (w.slot === 'max') w.slot = w.before;
    else {
      w.before = w.slot;
      w.slot = 'max';
    }
    focusWindow(w);
  }

  const HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

  $$('.window').forEach((el) => {
    const name = el.dataset.window;
    const bar = $('.win-titlebar', el);
    const w = { name, el, open: false, slot: 'solo', before: 'solo', rect: SLOTS.solo, z: 10 };
    wins.set(name, w);
    el.tabIndex = -1;
    bar.insertAdjacentHTML('beforeend', `
      <button type="button" class="win-btn win-max"></button>
      <button type="button" class="win-btn win-close" title="Fechar" aria-label="Fechar">×</button>`);
    $('.win-max', bar).addEventListener('click', () => toggleMaximize(w));
    $('.win-close', bar).addEventListener('click', () => closeWindow(name));
    for (const dir of HANDLES) {
      const h = document.createElement('div');
      h.className = `win-resize win-resize-${dir}`;
      h.addEventListener('pointerdown', (e) => startGesture(e, w, dir));
      el.append(h);
    }

    const raise = () => {
      if (w.open && w !== topWindow()) focusWindow(w);
    };
    el.addEventListener('pointerdown', raise, true);
    el.addEventListener('focusin', raise);

    // Duplo clique detectado nos pointerdowns (o dblclick nativo some quando o
    // pointerdown chama preventDefault para iniciar o arraste).
    let lastDown = -1000;
    bar.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || e.button !== 0) return;
      const double = e.timeStamp - lastDown < 380;
      lastDown = double ? -1000 : e.timeStamp;
      if (double) toggleMaximize(w);
      else startGesture(e, w, 'move');
    });
  });

  /* ─── Arrastar / redimensionar (Pointer Events + rAF) ─── */
  let gesture = null;
  let gestureRaf = 0;

  function startGesture(e, w, mode) {
    if (compact || e.button !== 0) return;
    e.preventDefault();
    const area = workArea();
    gesture = {
      w,
      mode,
      area,
      desk: desktop.getBoundingClientRect(),
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      start: toPx(w.slot ? SLOTS[w.slot] : w.rect, area),
      moved: false,
      snap: null
    };
    document.body.classList.add('is-gesture');
    // Ouvintes na window: o arraste nunca fica “preso” se o ponteiro sair da barra.
    window.addEventListener('pointermove', onGestureMove);
    window.addEventListener('pointerup', endGesture);
    window.addEventListener('pointercancel', endGesture);
    window.addEventListener('blur', endGesture);
  }

  function onGestureMove(e) {
    if (e.pointerId !== gesture.pointerId) return;
    gesture.lastX = e.clientX;
    gesture.lastY = e.clientY;
    if (!gestureRaf) gestureRaf = requestAnimationFrame(applyGesture);
  }

  function applyGesture() {
    gestureRaf = 0;
    const g = gesture;
    if (!g) return;
    const { w, area, start, mode } = g;
    const dx = g.lastX - g.startX;
    const dy = g.lastY - g.startY;
    if (!g.moved && Math.hypot(dx, dy) < 4) return;

    if (mode === 'move') {
      // Arrastar uma janela maximizada a “desprende”, com o ponteiro na mesma
      // proporção da barra de título.
      if (!g.moved && w.slot === 'max') {
        const size = toPx(SLOTS.solo, area);
        const ratio = (g.startX - g.desk.left - start.x) / start.w;
        start.x = g.startX - g.desk.left - ratio * size.w;
        start.w = size.w;
        start.h = size.h;
      }
      w.rect = toFrac({ ...start, x: start.x + dx, y: start.y + dy }, area);

      // Encaixe: ponteiro na borda esquerda/direita → metade; no topo → maximizar.
      const px = g.lastX - g.desk.left;
      const py = g.lastY - g.desk.top;
      if (py <= SNAP_EDGE) g.snap = 'max';
      else if (px <= area.left + SNAP_EDGE) g.snap = 'left';
      else if (px >= area.left + area.width - SNAP_EDGE) g.snap = 'right';
      else g.snap = null;
      snapPreview.classList.toggle('is-visible', Boolean(g.snap));
      if (g.snap) place(snapPreview, toPx(SLOTS[g.snap], area));
    } else {
      // Redimensionar pela alça: cada letra da direção move uma borda.
      let { x, y, w: width, h: height } = start;
      const right = x + width;
      const bottom = y + height;
      if (mode.includes('e')) width = clamp(width + dx, MIN_W, area.left + area.width - x);
      if (mode.includes('s')) height = clamp(height + dy, MIN_H, area.top + area.height - y);
      if (mode.includes('w')) {
        x = clamp(x + dx, area.left, right - MIN_W);
        width = right - x;
      }
      if (mode.includes('n')) {
        y = clamp(y + dy, area.top, bottom - MIN_H);
        height = bottom - y;
      }
      w.rect = toFrac({ x, y, w: width, h: height }, area);
    }
    g.moved = true;
    w.slot = null;
    layoutAll();
  }

  function endGesture(e) {
    if (!gesture || (e?.pointerId !== undefined && e.pointerId !== gesture.pointerId)) return;
    window.removeEventListener('pointermove', onGestureMove);
    window.removeEventListener('pointerup', endGesture);
    window.removeEventListener('pointercancel', endGesture);
    window.removeEventListener('blur', endGesture);
    if (gestureRaf) {
      cancelAnimationFrame(gestureRaf);
      applyGesture();
    }
    const { w, snap } = gesture;
    gesture = null;
    document.body.classList.remove('is-gesture');
    snapPreview.classList.remove('is-visible');
    if (snap && e?.type === 'pointerup') {
      w.before = 'solo';
      w.slot = snap;
    }
    refresh();
  }

  $$('[data-open]').forEach((btn) => btn.addEventListener('click', () => openWindow(btn.dataset.open)));
  $('#homeBtn').addEventListener('click', goHome);

  function syncCompact() {
    endGesture();
    compact = compactQuery.matches;
    document.body.classList.toggle('is-compact', compact);
    refresh();
  }
  compactQuery.addEventListener('change', syncCompact);

  // Reposiciona tudo quando a área muda (resize, rotação, barra do navegador).
  new ResizeObserver(() => {
    if (!gesture) layoutAll();
  }).observe(desktop);

  /* ─── Cor da tela, som e relógio ─── */
  const COLORS = { green: 'verde', amber: 'âmbar', blue: 'azul' };
  const THEME_COLORS = { green: '#050806', amber: '#080604', blue: '#04070a' };

  function setPhosphor(mode) {
    if (!Object.hasOwn(COLORS, mode) || (mode === 'blue' && !state.blue)) mode = 'green';
    state.phosphor = document.body.dataset.phosphor = mode;
    $('meta[name="theme-color"]').content = THEME_COLORS[mode];
    const btn = $('#colorBtn');
    if (!btn) return;
    btn.title = `Cor da tela: ${COLORS[mode]}`;
    btn.setAttribute('aria-label', btn.title);
  }

  function cycleColor() {
    const list = Object.keys(COLORS).filter((c) => c !== 'blue' || state.blue);
    setPhosphor(list[(list.indexOf(state.phosphor) + 1) % list.length]);
    persist();
  }

  function tickClock() {
    const clock = $('#clock');
    if (clock) clock.textContent = new Date().toTimeString().slice(0, 5);
  }

  function syncHeader() {
    setPhosphor(state.phosphor);
    $('#soundBtn')?.setAttribute('aria-pressed', String(state.sound));
    tickClock();
  }

  // O header compartilhado monta os botões; a delegação independe da ordem.
  document.addEventListener('click', (e) => {
    if (e.target.closest('#colorBtn')) cycleColor();
    else if (e.target.closest('#soundBtn')) {
      state.sound = !state.sound;
      syncHeader();
      sfx.open();
      persist();
    }
  });
  window.LabRuntime?.createInterval(tickClock, 5000).start();

  /* ════════════════════════════════════════════════════════════════════
     Terminal
     ════════════════════════════════════════════════════════════════════ */
  const HOME = '/home/guest';
  const VAULT = `${HOME}/cofre`;

  // Arquivo tem `body`; pasta é um objeto vazio.
  const FS = {
    '/': {},
    '/home': {},
    [HOME]: {},
    [`${HOME}/recado.txt`]: {
      body: `Peguei isto na rede às 3h14. Parece cifra de César:

  ${SECRET}

Deve ser a senha do cofre.`,
      action: ['decifrar', 'Decifrar a mensagem'],
      step: 'read'
    },
    [`${HOME}/sobre.txt`]: {
      body: `Diogo Paulino, Tech Manager.
Design & Code lover. Quase 20 anos no mundo tech.

“Construindo experiências digitais simples com design, código, música e um pouco de IA :)”`,
      link: ['/', 'Abrir o site']
    },
    [`${HOME}/habilidades.md`]: {
      body: `# Habilidades
- Frontend: HTML5, CSS, JS moderno, Canvas, Web Audio
- Produto e liderança técnica
- Design systems e microinterações
- Experimentos retrô, arcade e arte generativa
- IA como copiloto criativo (não como muleta)`
    },
    [`${HOME}/projetos`]: {},
    [`${HOME}/projetos/matrix.txt`]: {
      body: 'Matrix: chuva digital com katakana espelhado, brilho de CRT e modo cinema.',
      link: ['/labs/matrix/', 'Abrir Matrix']
    },
    [`${HOME}/projetos/rock-kombat.txt`]: {
      body: 'Rock Kombat: luta com lendas do rock, combos, especiais e duelo local.',
      link: ['/labs/rock-kombat/', 'Abrir Rock Kombat']
    },
    [`${HOME}/projetos/piano.txt`]: {
      body: 'Piano: quatro oitavas sintetizadas no navegador, com pedal de sustain.',
      link: ['/labs/piano/', 'Abrir Piano']
    },
    [`${HOME}/projetos/pulsar.txt`]: {
      body: 'Pulsar: instrumento musical. Você desenha uma constelação e um feixe de luz toca cada nota no ritmo.',
      link: ['/labs/pulsar/', 'Abrir Pulsar']
    },
    [`${HOME}/projetos/neon-invaders.txt`]: {
      body: 'Neon Invaders: arcade cyberpunk com partículas e brilho. Inspirou a estética do CyberOS.',
      link: ['/labs/space-shooter/', 'Abrir Neon Invaders']
    },
    [VAULT]: {},
    [`${VAULT}/para-recrutadores.txt`]: {
      body: `CONFIDENCIAL
Se você chegou até aqui, já passou no primeiro filtro. :)

Procuro times que valorizem craft, curiosidade e produtos com alma, não só métricas.`,
      link: ['/', 'Falar com o Diogo']
    },
    [`${VAULT}/segredos.log`]: {
      body: `[ok] home: clique várias vezes no avatar
[ok] matrix: a tecla H liga o modo cinema
[ok] cyberos: tente neofetch, sudo e cor
[ok] cifra: mande uma mensagem em ROT13 a um amigo`
    }
  };
  const isDir = (path) => Boolean(FS[path]) && !FS[path].body;

  const MAX_LINES = 400;
  const termOutput = $('#termOutput');
  const termInput = $('#termInput');
  const termPrompt = $('#termPrompt');
  const history = [];
  const bootedAt = Date.now();
  let cwd = HOME;
  let histIndex = 0;
  let histDraft = '';
  let askingPassword = false;

  function normalizePath(input = '~') {
    const path = input.replace(/^~/, HOME);
    const stack = [];
    for (const p of (path.startsWith('/') ? path : `${cwd}/${path}`).split('/')) {
      if (p === '..') stack.pop();
      else if (p && p !== '.') stack.push(p);
    }
    return '/' + stack.join('/');
  }

  const joinPath = (dir, name) => (dir === '/' ? `/${name}` : `${dir}/${name}`);
  const shortPath = (path) => (path === HOME || path.startsWith(`${HOME}/`) ? `~${path.slice(HOME.length)}` : path);
  const isLocked = (path) => !isDone('vault') && (path === VAULT || path.startsWith(`${VAULT}/`));

  function listDir(path) {
    const prefix = joinPath(path, '');
    return Object.keys(FS)
      .filter((key) => key !== path && key.startsWith(prefix) && !key.slice(prefix.length).includes('/'))
      .map((key) => key.slice(prefix.length));
  }

  function syncPrompt() {
    termPrompt.textContent = askingPassword ? 'Senha:' : `${shortPath(cwd)} $`;
    termInput.placeholder = askingPassword ? '' : 'comando';
    $('#termUp').hidden = cwd === HOME || cwd === '/';
  }

  function append(el) {
    termOutput.append(el);
    while (termOutput.childElementCount > MAX_LINES) termOutput.firstElementChild.remove();
    termOutput.scrollTop = termOutput.scrollHeight;
  }

  function print(text, cls = '') {
    const line = document.createElement('div');
    line.className = `line ${cls}`;
    line.textContent = text;
    append(line);
  }

  function cmdButton(cmd, label, cls = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cls;
    btn.dataset.cmd = cmd;
    btn.textContent = label;
    return btn;
  }

  function printRow(...items) {
    const row = document.createElement('div');
    row.className = 'term-row';
    row.append(...items);
    append(row);
  }

  function makeLink([href, label]) {
    const a = document.createElement('a');
    a.className = 'go-link';
    a.href = href;
    a.textContent = label;
    return a;
  }

  function cmdLs(target = '.') {
    const path = normalizePath(target);
    if (isLocked(path)) return cmdVault();
    if (!FS[path]) return print(`Não achei “${target}”.`, 'is-error');
    if (!isDir(path)) return print(target);
    printRow(...listDir(path).map((name) => {
      const full = joinPath(path, name);
      const dir = isDir(full);
      const btn = cmdButton(`${dir ? 'cd' : 'cat'} ${shortPath(full)}`, dir ? `${name}/` : name, dir ? 'is-dir' : '');
      const { step } = FS[full];
      if (full === VAULT ? nextStep()?.id === 'vault' : step && !isDone(step)) btn.classList.add('is-hint');
      return btn;
    }));
  }

  function cmdCd(target) {
    const path = normalizePath(target);
    if (isLocked(path)) return cmdVault();
    if (!FS[path]) return print(`Não achei a pasta “${target}”.`, 'is-error');
    if (!isDir(path)) return cmdCat(target);
    cwd = path;
    syncPrompt();
    cmdLs();
  }

  function cmdCat(target) {
    if (!target) return print('Diga qual arquivo. Exemplo: cat sobre.txt', 'is-error');
    const path = normalizePath(target);
    if (isLocked(path)) return cmdVault();
    const node = FS[path];
    if (!node) return print(`Não achei o arquivo “${target}”.`, 'is-error');
    if (isDir(path)) return cmdCd(target);
    print(node.body);
    if (node.action) printRow(cmdButton(...node.action, 'is-action'));
    if (node.link) printRow(makeLink(node.link));
    if (node.step) completeStep(node.step);
  }

  function askPassword() {
    askingPassword = true;
    syncPrompt();
  }

  /** Cofre: exige o firewall derrubado e a senha. Sem senha, passa a perguntar. */
  function cmdVault(password = '') {
    if (isDone('vault')) return cmdCd(VAULT);
    if (!isDone('firewall')) {
      print('O firewall bloqueia o cofre. Derrube-o primeiro.', 'is-error');
      return printRow(cmdButton('abrir firewall', 'Abrir o Firewall', 'is-action'));
    }
    if (!password) {
      print('Cofre trancado. Digite a senha.', 'is-warn');
      return askPassword();
    }
    if (!plain(password).includes(plain(PASSWORD))) {
      sfx.err();
      print('Senha errada. A resposta está em recado.txt.', 'is-error');
      return askPassword();
    }
    askingPassword = false;
    state.blue = true;
    setPhosphor('blue');
    completeStep('vault');
    print('Cofre aberto. Você ganhou a tela azul: o botão de cor fica no topo.', 'is-warn');
    cmdCd(VAULT);
  }

  const HELP = [
    ['ls', 'mostra os arquivos'],
    ['cat ~/sobre.txt', 'lê um arquivo'],
    ['cd ~/projetos', 'entra numa pasta'],
    ['cd ..', 'volta uma pasta'],
    ['abrir firewall', 'abre um programa'],
    ['cor', 'troca a cor da tela'],
    ['limpar', 'apaga a tela']
  ];

  function cmdHelp() {
    const list = document.createElement('div');
    list.className = 'term-help';
    for (const [cmd, about] of HELP) {
      const text = document.createElement('span');
      text.textContent = about;
      list.append(cmdButton(cmd, cmd), text);
    }
    append(list);
    print('Outros: cofre, decifrar, oraculo, neofetch, history, whoami, date, echo e sudo.');
  }

  function cmdNeofetch() {
    const s = Math.floor((Date.now() - bootedAt) / 1000);
    print(`visitante@cyberos
Sistema   CyberOS 4
Tela      fósforo ${COLORS[state.phosphor]}
Ligado    há ${s >= 60 ? `${Math.floor(s / 60)} min ` : ''}${s % 60} s
Missão    ${state.done.length} de ${STEPS.length}
Recorde   ${state.best} pontos no Firewall`);
  }

  function cmdColor(name) {
    if (!name) cycleColor();
    else {
      const mode = Object.keys(COLORS).find((c) => [c, plain(COLORS[c])].includes(plain(name)));
      if (!mode) return print('Cores: verde, ambar e azul.', 'is-error');
      if (mode === 'blue' && !state.blue) return print('A tela azul está no cofre.', 'is-error');
      setPhosphor(mode);
      persist();
    }
    print(`Tela ${COLORS[state.phosphor]}.`);
  }

  const APPS = {
    terminal: 'terminal', firewall: 'firewall', hack: 'firewall', oraculo: 'oracle', oracle: 'oracle',
    cifra: 'cipher', cipher: 'cipher'
  };

  const COMMANDS = {
    ajuda: cmdHelp,
    ls: cmdLs,
    cd: cmdCd,
    cat: cmdCat,
    cofre: (...words) => cmdVault(words.join(' ')),
    decifrar: () => {
      openWindow('cipher');
      loadCipher(SECRET);
    },
    abrir(name = '') {
      const app = APPS[plain(name)];
      if (app) openWindow(app);
      else if (name && FS[normalizePath(name)]) cmdCd(name);
      else print('Abra terminal, firewall, oraculo, cifra ou um arquivo.', 'is-error');
    },
    fechar(name = 'terminal') {
      const app = APPS[plain(name)];
      if (app) closeWindow(app);
      else print('Feche terminal, firewall, oraculo ou cifra.', 'is-error');
    },
    oraculo(...words) {
      openWindow('oracle');
      askOracle(words.join(' '));
    },
    cor: cmdColor,
    limpar: () => termOutput.replaceChildren(),
    neofetch: cmdNeofetch,
    pwd: () => print(cwd),
    whoami: () => print('visitante, nível de acesso: curioso'),
    date: () => print(new Date().toLocaleString('pt-BR')),
    echo: (...words) => print(words.join(' ')),
    history: () => history.forEach((h, i) => print(`${String(i + 1).padStart(3)}  ${h}`)),
    sudo: () => print('Boa tentativa. Este incidente será relatado.', 'is-error'),
    reiniciar: () => location.reload()
  };
  const ALIASES = {
    help: 'ajuda', '?': 'ajuda', dir: 'ls', ll: 'ls', type: 'cat', ler: 'cat', open: 'abrir', run: 'abrir', start: 'abrir',
    close: 'fechar', exit: 'fechar', logout: 'fechar', oracle: 'oraculo', theme: 'cor', clear: 'limpar', cls: 'limpar',
    fetch: 'neofetch', reboot: 'reiniciar', historico: 'history'
  };

  function runCommand(raw) {
    const line = raw.trim();
    if (!line) return;
    askingPassword = false;
    syncPrompt();
    if (history.at(-1) !== line) history.push(line);
    if (history.length > 100) history.shift();
    histIndex = history.length;
    print(`${termPrompt.textContent} ${line}`, 'is-cmd');

    const [word, ...args] = line.replace(/"/g, '').split(/\s+/);
    const key = plain(word);
    const name = Object.hasOwn(ALIASES, key) ? ALIASES[key] : key;
    if (name === 'ls') cmdLs(...args.filter((a) => !a.startsWith('-')));
    else if (Object.hasOwn(COMMANDS, name)) COMMANDS[name](...args);
    else if (Object.hasOwn(APPS, name)) openWindow(APPS[name]);
    else if (word && FS[normalizePath(word)]) cmdCd(word); // digitou só o nome do arquivo ou da pasta
    else {
      sfx.err();
      print(`Não conheço “${word}”.`, 'is-error');
      printRow(cmdButton('ajuda', 'Ver comandos', 'is-action'));
    }
  }

  $('.terminal-body').addEventListener('click', (e) => {
    const action = e.target.closest('[data-cmd]');
    if (action) runCommand(action.dataset.cmd);
    if (compact || e.target.closest('a') || String(window.getSelection())) return;
    // O comando pode ter levado a outro programa: só devolve o foco se ainda é a vez dele.
    if (topWindow()?.name === 'terminal') termInput.focus({ preventScroll: true });
  });

  $('#termForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const { value } = termInput;
    termInput.value = '';
    if (!askingPassword || !value.trim()) return runCommand(value);
    print(`Senha: ${value}`, 'is-cmd');
    if (plain(value) !== 'cancelar') return cmdVault(value);
    askingPassword = false;
    syncPrompt();
  });

  /* Tab: completa o comando na 1ª palavra; programas e caminhos nas seguintes. */
  function autocomplete() {
    const parts = termInput.value.split(' ');
    const word = parts.pop();
    const cut = word.lastIndexOf('/') + 1;
    const dir = normalizePath(word.slice(0, cut) || '.');
    const files = isLocked(dir) ? [] : listDir(dir).map((n) => word.slice(0, cut) + n + (isDir(joinPath(dir, n)) ? '/' : ''));
    let names = [];
    if (!parts.length) names = Object.keys(COMMANDS);
    else if (/^(abrir|open|run|start|fechar|close)$/.test(parts[0])) names = ['terminal', 'firewall', 'oraculo', 'cifra'];
    const matches = [...names, ...files].filter((m) => m.startsWith(word));
    if (!matches.length) return;
    let common = matches[0];
    while (!matches.every((m) => m.startsWith(common))) common = common.slice(0, -1);
    termInput.value = [...parts, common].join(' ') + (matches.length === 1 && !common.endsWith('/') ? ' ' : '');
    if (matches.length > 1) print(matches.join('  '));
  }

  termInput.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const key = e.key.toLowerCase();
    // Edição de linha do terminal. O trecho à direita do cursor é preservado.
    if (e.ctrlKey && !e.metaKey && !e.altKey && ['u', 'k'].includes(e.key)) {
      e.preventDefault();
      let a = termInput.selectionStart;
      let b = termInput.selectionEnd;
      if (a === b) {
        if (key === 'u') a = 0;
        else b = termInput.value.length;
      }
      termInput.setRangeText('', a, b, 'end');
      histIndex = history.length;
      histDraft = termInput.value;
    } else if (key === 'tab' && !e.shiftKey && termInput.value) {
      e.preventDefault();
      autocomplete();
    } else if (e.ctrlKey && key === 'l') {
      e.preventDefault();
      termOutput.replaceChildren();
    } else if (e.ctrlKey && key === 'c' && termInput.selectionStart === termInput.selectionEnd) {
      // Ctrl+C sem seleção cancela a linha (com seleção, copia normalmente).
      e.preventDefault();
      print(`${termPrompt.textContent} ${termInput.value}^C`, 'is-cmd');
      termInput.value = histDraft = '';
      histIndex = history.length;
      askingPassword = false;
      syncPrompt();
    } else if (key === 'arrowup' && history.length) {
      e.preventDefault();
      if (histIndex === history.length) histDraft = termInput.value;
      histIndex = Math.max(0, histIndex - 1);
      termInput.value = history[histIndex];
    } else if (key === 'arrowdown' && histIndex < history.length) {
      e.preventDefault();
      histIndex++;
      termInput.value = history[histIndex] ?? histDraft;
    }
  });

  function resetTerminal() {
    askingPassword = false;
    termOutput.replaceChildren();
    syncPrompt();
    print('Toque num arquivo para ler ou digite um comando.');
    cmdLs();
  }

  /* ════════════════════════════════════════════════════════════════════
     Firewall: memória de sequência
     Regras:
      - A camada N mostra N+1 nós (2 na primeira, 6 na quinta e última).
      - Dois nós seguidos nunca são iguais, para cada luz ser distinguível.
      - Errar custa 1 das 3 vidas e a mesma sequência toca outra vez.
      - “Ver de novo” repete a sequência sem custo, mas o relógio não para.
      - Cada luz dura max(300, 600 − 40·N) ms.
      - Pontos por camada = 100·N + bônus de rapidez, max(0, (0,8·nós − s)·20).
     ════════════════════════════════════════════════════════════════════ */
  const NODES = 9;
  const LAYERS = 5;
  const NODE_FREQ = [262, 294, 330, 349, 392, 440, 494, 523, 587];
  const NEW_GAME = { seq: [], pos: 0, level: 1, points: 0, lives: 3 };
  const FW_RULE = 'Veja a sequência acender e repita na mesma ordem.';
  const fwGrid = $('#fwGrid');
  const fwReplay = $('#fwReplay');
  const fw = { ...NEW_GAME, turnStart: 0, phase: 'idle' };
  let fwRun = 0; // invalida esperas antigas quando a partida muda

  for (let i = 0; i < NODES; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fw-node';
    btn.textContent = String(i + 1);
    btn.setAttribute('aria-label', `Nó ${i + 1}`);
    fwGrid.append(btn);
  }

  function setPhase(phase, message) {
    fw.phase = fwGrid.dataset.phase = phase;
    fwReplay.disabled = phase !== 'turn';
    $('#fwStatus').textContent = message;
    syncBreach();
  }

  function syncBreach() {
    $('#fwLayer').textContent = `${fw.level}/${LAYERS}`;
    $('#fwLives').textContent = String(fw.lives);
    $('#fwScore').textContent = String(fw.points);
    $('#fwBest').textContent = String(state.best);
    $('#fwDots').replaceChildren(...fw.seq.map((_, i) => {
      const dot = document.createElement('i');
      dot.classList.toggle('is-on', i < fw.pos);
      return dot;
    }));
  }

  function showCover(text, button) {
    $('#fwCoverText').textContent = text;
    $('#fwStart').textContent = button;
    $('#fwCover').hidden = false;
  }

  function flash(idx, cls, ms) {
    const node = fwGrid.children[idx];
    node.classList.add(cls);
    setTimeout(() => node.classList.remove(cls), ms);
  }

  function growSequence() {
    let next;
    do next = Math.floor(Math.random() * NODES); while (next === fw.seq.at(-1));
    fw.seq = [...fw.seq, next];
  }

  async function playSequence({ keepClock = false } = {}) {
    const run = ++fwRun;
    fw.pos = 0;
    setPhase('watch', 'Observe…');
    const light = Math.max(300, 600 - 40 * fw.level);
    await sleep(600);
    for (const idx of fw.seq) {
      if (run !== fwRun) return;
      flash(idx, 'is-lit', light);
      beep(NODE_FREQ[idx], 240, 'triangle', 0.05);
      await sleep(light + 150);
    }
    if (run !== fwRun) return;
    if (!keepClock) fw.turnStart = performance.now();
    setPhase('turn', 'Sua vez. Repita na mesma ordem.');
  }

  function startBreach() {
    Object.assign(fw, NEW_GAME);
    growSequence();
    growSequence();
    $('#fwCover').hidden = true;
    fwGrid.focus({ preventScroll: true });
    playSequence();
  }

  function endBreach(won) {
    fwRun++;
    const record = fw.points > state.best;
    if (record) {
      state.best = fw.points;
      persist();
    }
    setPhase('idle', won ? 'Firewall derrubado.' : 'O firewall resistiu.');
    showCover(`${fw.points} pontos${record ? ', novo recorde' : ''}`, won ? 'Jogar de novo' : 'Tentar de novo');
    if (!won) return;
    sfx.win();
    completeStep('firewall');
  }

  /** Fechar a janela encerra a partida: nada toca em segundo plano. */
  function stopBreach() {
    if (fw.phase === 'idle') return;
    fwRun++;
    Object.assign(fw, NEW_GAME);
    setPhase('idle', FW_RULE);
    showCover('5 camadas, 3 vidas', 'Começar');
  }

  async function pressNode(idx) {
    if (fw.phase !== 'turn') return;
    if (idx !== fw.seq[fw.pos]) {
      sfx.err();
      flash(idx, 'is-bad', 500);
      fw.lives--;
      if (!fw.lives) return endBreach(false);
      const run = ++fwRun;
      setPhase('between', `Não era o ${idx + 1}. ${fw.lives === 1 ? 'Resta 1 vida' : `Restam ${fw.lives} vidas`}.`);
      await sleep(1300);
      if (run === fwRun) playSequence();
      return;
    }

    flash(idx, 'is-lit', 160);
    beep(NODE_FREQ[idx], 160, 'triangle', 0.05);
    fw.pos++;
    if (fw.pos < fw.seq.length) return syncBreach();

    const secs = (performance.now() - fw.turnStart) / 1000;
    const bonus = Math.max(0, Math.round((fw.seq.length * 0.8 - secs) * 20));
    fw.points += fw.level * 100 + bonus;
    if (fw.level === LAYERS) return endBreach(true);
    const run = ++fwRun;
    setPhase('between', `Camada ${fw.level} derrubada${bonus ? `, +${bonus} de rapidez` : ''}.`);
    await sleep(1100);
    if (run !== fwRun) return;
    fw.level++;
    growSequence();
    playSequence();
  }

  const nodeIndex = (e) => [...fwGrid.children].indexOf(e.target.closest('.fw-node'));
  fwGrid.addEventListener('pointerdown', (e) => {
    const idx = nodeIndex(e);
    if (idx < 0 || e.button !== 0) return;
    e.preventDefault(); // resposta imediata no toque, sem esperar o click
    pressNode(idx);
  });
  // O clique sintético do toque cairia em “Tentar de novo”, que abre embaixo do dedo.
  fwGrid.addEventListener('touchend', (e) => {
    if (e.cancelable) e.preventDefault();
  });
  fwGrid.addEventListener('click', (e) => {
    // Teclado (Enter/Espaço) gera click com detail 0.
    const idx = nodeIndex(e);
    if (idx >= 0 && e.detail === 0) pressNode(idx);
  });
  $('#fwStart').addEventListener('click', startBreach);
  fwReplay.addEventListener('click', () => playSequence({ keepClock: true }));

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || topWindow()?.name !== 'firewall') return;
    if (/^[1-9]$/.test(e.key)) pressNode(Number(e.key) - 1);
  });

  // A sequência toca por tempo: se a aba sumir no meio, mostra de novo na volta.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && fw.phase === 'watch') playSequence();
  });

  /* ════════════════════════════════════════════════════════════════════
     Oráculo: responde com base nos cards da galeria, sempre atual
     ════════════════════════════════════════════════════════════════════ */
  const oracleLog = $('#oracleLog');
  const oracleInput = $('#oracleInput');

  let labsRequest = null;
  function loadLabs() {
    labsRequest ??= fetch('/labs/')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
      .then((html) => $$('.project-card', new DOMParser().parseFromString(html, 'text/html')).map((card) => {
        const name = $('h3', card).textContent;
        const text = $('p', card).textContent;
        const tags = $$('.tag', card).map((t) => plain(t.textContent));
        return {
          url: card.getAttribute('href'),
          name,
          text,
          tags,
          groups: card.dataset.groups.split(','),
          search: plain(`${name} ${text} ${tags.join(' ')}`)
        };
      }).filter((lab) => lab.url !== '/labs/cyberos/'))
      .catch(() => {
        labsRequest = null; // tenta de novo na próxima pergunta
        return [];
      });
    return labsRequest;
  }

  const HINTS = {
    read: 'Abra o Terminal e toque em recado.txt.',
    decode: 'No recado, cada letra andou três casas no alfabeto. Abra a mensagem na Cifra e toque em Decifrar.',
    firewall: 'Diga os números em voz alta enquanto acendem. “Ver de novo” repete a sequência sem gastar vida.',
    vault: `No Terminal, toque em cofre/ e digite ${PASSWORD}.`
  };

  // A primeira entrada cujo termo aparece na pergunta responde.
  const TOPICS = [
    [/dica|missao|cofre|senha|ajuda/, () => HINTS[nextStep()?.id] ?? 'Você já abriu o cofre. Os arquivos estão em cofre/, no Terminal.'],
    [/recrut|vaga|contrat/, () => 'Leia sobre.txt e habilidades.md no Terminal. O contato do Diogo está no site.', ['/', 'Abrir o site']],
    [/quem|diogo|autor/, () => 'Diogo Paulino, Tech Manager e Design & Code lover há quase 20 anos. Os labs são o playground dele.', ['/', 'Abrir o site']],
    [/stack|tecnologia|feito|constru|codigo/, () => 'Os labs são HTML, CSS e JavaScript, sem etapa de build. O que você vê é o próprio código-fonte.'],
    [/cyberos|janela|este lab/, () => 'São quatro programas e um cofre. Arraste uma janela até a borda para encaixar ou dê dois cliques no título para maximizar.'],
    [/segredo|easter|curios/, () => 'Na home, clique várias vezes no avatar. No Terminal, tente sudo.']
  ];
  const GROUPS = [
    [/music|instrument|tocar/, 'music'],
    [/3d|mundo/, '3d'],
    [/ferrament|util|trabalh|produtiv/, 'tools'],
    [/jog|game/, 'game'],
    [/arte|criativ|bonit|relax/, 'creative'],
    [/suger|sugir|sugest|surpre|qualquer|aleator/, '']
  ];
  const STOPWORDS = new Set(['sobre', 'para', 'como', 'jogo', 'jogos', 'algo', 'algum', 'alguma', 'quero', 'sugira', 'mostre',
    'gosto', 'melhor', 'abrir', 'lab', 'labs', 'canvas']);

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const toWords = (str) => str.split(/[^a-z0-9]+/).filter((w) => w && !STOPWORDS.has(w));

  /** Lab citado na pergunta: o nome inteiro vale mais que palavras soltas. */
  function findLab(labs, question) {
    const asked = toWords(question);
    let best = null;
    let bestScore = 0;
    for (const lab of labs) {
      const parts = toWords(plain(lab.name)).filter((p) => p.length > 1);
      const hits = parts.filter((p) => asked.includes(p));
      const score = hits.length === parts.length ? 10 + hits.length : hits.filter((p) => p.length > 3).length;
      if (score > bestScore) [best, bestScore] = [lab, score];
    }
    return best;
  }

  function answer(question, labs) {
    const named = findLab(labs, question);
    if (named) return { text: `${named.name}. ${named.text}`, link: [named.url, `Abrir ${named.name}`] };

    const topic = TOPICS.find(([re]) => re.test(question));
    if (topic) return { text: topic[1](), link: topic[2] };

    const asked = toWords(question);
    // Seis letras bastam como radical: “calculadora” encontra “Calculator”. O nome vem antes do texto do card.
    const roots = asked.filter((w) => w.length > 4).map((w) => w.slice(0, 6));
    let options = labs.filter((lab) => roots.some((root) => plain(lab.name).includes(root)));
    if (!options.length) options = labs.filter((lab) => asked.some((w) => lab.tags.includes(w)) || roots.some((root) => lab.search.includes(root)));
    const group = GROUPS.find(([re]) => re.test(question));
    if (!options.length && group) options = labs.filter((lab) => !group[1] || lab.groups.includes(group[1]));
    if (options.length) {
      const lab = pick(options);
      return { text: `Experimente ${lab.name}. ${lab.text}`, link: [lab.url, `Abrir ${lab.name}`] };
    }
    if (!labs.length) return { text: 'Não consegui consultar a galeria agora. Tente de novo em instantes.', link: ['/labs/', 'Ver a galeria'] };
    return { text: 'Isso eu não sei. Diga o nome de um lab ou peça um jogo, algo com música ou algo em 3D.' };
  }

  function appendOracle(text, who, link) {
    const el = document.createElement('div');
    el.className = `oracle-msg is-${who}`;
    el.textContent = text;
    if (link) el.append(makeLink(link));
    oracleLog.append(el);
    while (oracleLog.childElementCount > 120) oracleLog.firstElementChild.remove();
    oracleLog.scrollTop = oracleLog.scrollHeight;
    return el;
  }

  async function askOracle(raw) {
    const question = raw.trim();
    if (!question) return;
    appendOracle(question, 'user');
    const typing = appendOracle('…', 'bot');
    const [labs] = await Promise.all([loadLabs(), sleep(350)]);
    typing.remove();
    const { text, link } = answer(plain(question), labs);
    appendOracle(text, 'bot', link);
    beep(880, 50, 'triangle', 0.02);
  }

  $('#oracleForm').addEventListener('submit', (e) => {
    e.preventDefault();
    askOracle(oracleInput.value);
    oracleInput.value = '';
  });
  $$('[data-ask]').forEach((chip) => chip.addEventListener('click', () => askOracle(chip.dataset.ask)));
  appendOracle('Conheço todos os labs do Diogo. Diga o nome de um ou peça uma sugestão.', 'bot');

  /* ════════════════════════════════════════════════════════════════════
     Cifra: processa ao vivo enquanto digita
     ════════════════════════════════════════════════════════════════════ */
  const ABOUT = {
    caesar: 'Troca cada letra pela terceira seguinte: A vira D.',
    rot13: 'Anda 13 letras. Aplicar duas vezes devolve o original.',
    atbash: 'Espelha o alfabeto: A vira Z, B vira Y.',
    xor: 'Embaralha os bytes com a chave “Cyber” e mostra em hexadecimal.',
    base64: 'Não esconde nada: só reescreve o texto em 64 símbolos.'
  };
  const cipherIn = $('#cipherIn');
  const cipherOut = $('#cipherOut');
  const cipherAlgo = $('#cipherAlgo');
  let cipherMode = 'encode';

  function mapAlpha(str, fn) {
    return str.replace(/[A-Za-z]/g, (ch) => {
      const base = ch <= 'Z' ? 65 : 97;
      return String.fromCharCode(fn(ch.charCodeAt(0) - base) + base);
    });
  }
  const mapUnits = (str, fn) => Array.from({ length: str.length }, (_, i) => fn(str.charCodeAt(i), i)).join('');
  const caesar = (str, shift) => mapAlpha(str, (n) => (n + shift + 26) % 26);
  const toBinary = (text) => Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join('');
  const fromBinary = (bin) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  const xorCipher = (str, key = 'Cyber') => mapUnits(str, (code, i) => String.fromCharCode(code ^ key.charCodeAt(i % key.length)));
  const toHex = (str) => mapUnits(str, (code) => code.toString(16).padStart(2, '0'));

  function fromHex(hex) {
    const clean = hex.replace(/\s+/g, '');
    if (!/^[0-9a-fA-F]*$/.test(clean) || clean.length % 2) throw new Error('hex inválido');
    return clean.replace(/../g, (pair) => String.fromCharCode(parseInt(pair, 16)));
  }

  const CIPHERS = {
    caesar: (input, enc) => caesar(input, enc ? 3 : -3),
    rot13: (input) => caesar(input, 13),
    atbash: (input) => mapAlpha(input, (n) => 25 - n),
    xor(input, enc) {
      // Mantém o hex legado para Latin-1. O prefixo identifica bytes UTF-8.
      if (enc) return /[^\u0000-ÿ]/.test(input) ? `u8:${toHex(xorCipher(toBinary(input)))}` : toHex(xorCipher(input));
      return input.startsWith('u8:') ? fromBinary(xorCipher(fromHex(input.slice(3)))) : xorCipher(fromHex(input));
    },
    base64: (input, enc) => (enc ? btoa(toBinary(input)) : fromBinary(atob(input.trim())))
  };

  function runCipher() {
    const enc = cipherMode === 'encode';
    $('#cipherAbout').textContent = ABOUT[cipherAlgo.value];
    $('#cipherInLabel').textContent = enc ? 'Sua mensagem' : 'Mensagem cifrada';
    $('#cipherOutLabel').textContent = enc ? 'Mensagem cifrada' : 'Mensagem decifrada';
    $$('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === cipherMode)));
    let ok = true;
    try {
      cipherOut.value = CIPHERS[cipherAlgo.value](cipherIn.value, enc);
    } catch {
      ok = false;
      cipherOut.value = 'Este texto não parece cifrado com este método.';
    }
    cipherOut.classList.toggle('is-error', !ok);
    $('#cipherCopy').disabled = $('#cipherSwap').disabled = !ok || !cipherOut.value;
    if (ok && !enc && cipherOut.value.includes(PASSWORD)) completeStep('decode');
    syncMission();
  }

  /** Traz o recado ainda cifrado: quem joga é que toca em Decifrar. */
  function loadCipher(text) {
    cipherAlgo.value = 'caesar';
    cipherMode = 'encode';
    cipherIn.value = text;
    runCipher();
  }

  cipherIn.addEventListener('input', runCipher);
  cipherAlgo.addEventListener('change', runCipher);
  $$('[data-mode]').forEach((btn) => btn.addEventListener('click', () => {
    cipherMode = btn.dataset.mode;
    runCipher();
  }));
  $('#cipherSwap').addEventListener('click', () => {
    cipherIn.value = cipherOut.value;
    cipherMode = cipherMode === 'encode' ? 'decode' : 'encode';
    runCipher();
  });
  $('#cipherClear').addEventListener('click', () => {
    cipherIn.value = '';
    runCipher();
    cipherIn.focus({ preventScroll: true });
  });
  $('#cipherCopy').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(cipherOut.value);
      btn.textContent = 'Copiado';
    } catch {
      cipherOut.select();
      btn.textContent = 'Selecionado';
    }
    setTimeout(() => {
      btn.textContent = 'Copiar';
    }, 1400);
  });

  /* ════════════════════════════════════════════════════════════════════
     Boot
     ════════════════════════════════════════════════════════════════════ */
  const BOOT_LINES = [
    'CYBEROS 4',
    '',
    'Memória ............ ok',
    'Programas .......... 4',
    'Cofre .............. trancado'
  ];

  // Projeção ortográfica de uma esfera de raio 140 inclinada em 22°.
  // Só as amostras na frente da esfera (z ≥ 0) formam os traços.
  function buildGlobe() {
    let d = '';
    function curve(parallel, angle) {
      let visible = false;
      for (let i = -180; i <= 180; i += 3) {
        const lon = (parallel ? i : angle) * Math.PI / 180;
        const lat = (parallel ? angle : i / 2) * Math.PI / 180;
        const x = 140 * Math.cos(lat) * Math.sin(lon);
        const y = 140 * Math.sin(lat);
        const z = 140 * Math.cos(lat) * Math.cos(lon);
        const front = y * .375 + z * .927 > 0;
        if (front) d += (visible ? 'L' : 'M') + (210 + x).toFixed(1) + ' ' + (210 - y * .927 + z * .375).toFixed(1);
        visible = front;
      }
    }
    for (let angle = -80; angle <= 80; angle += 10) curve(true, angle);
    for (let angle = -180; angle < 180; angle += 12) curve(false, angle);
    $('#globe').setAttribute('d', d);
  }

  const bootScreen = $('#bootScreen');
  let booted = false;

  function finishBoot() {
    if (booted) return;
    booted = true;
    bootScreen.classList.add('is-done');
    setTimeout(() => {
      bootScreen.hidden = true;
    }, 400);
    $('#crtFrame').hidden = false;
    syncHeader();
    buildGlobe();
    resetTerminal();
    runCipher();
    setPhase('idle', FW_RULE);
    syncCompact();
    persist();
  }

  async function boot() {
    for (const line of BOOT_LINES) {
      if (booted) return;
      $('#bootLog').textContent += `${line}\n`;
      await sleep(170);
    }
    await sleep(350);
    finishBoot();
  }

  bootScreen.addEventListener('click', finishBoot);
  document.addEventListener('keydown', (e) => {
    if (booted || !['Escape', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    finishBoot();
  });

  // Quem já conhece o sistema entra direto.
  if (returning || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    bootScreen.hidden = true;
    finishBoot();
  } else boot();
})();
