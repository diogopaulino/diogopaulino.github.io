(() => {
  'use strict';

  // Identificador histórico, mantido para recuperar partidas existentes.
  const STORAGE_KEY = 'dinkie-dino-researched-v1';
  const HOUR_MS = 60 * 60 * 1000;
  const ALERT_REPEAT_MS = 4 * 60 * 1000;
  const IDEAL_TEMP = 25;
  const GRID_W = 38;
  const GRID_H = 24;
  const CELL = 6;

  const LEFT_ICONS = ['drink', 'food', 'light', 'discipline', 'stats'];
  const RIGHT_ICONS = ['play', 'study', 'bath', 'ac', 'medicine'];
  const ALL_ICONS = LEFT_ICONS.concat(RIGHT_ICONS);
  const GRADES = ['E+', 'D+', 'C+', 'B+', 'A+'];
  const RPS = ['rock', 'scissors', 'paper'];

  const canvas = document.getElementById('petCanvas');
  const ctx = canvas.getContext('2d');
  const shell = document.getElementById('tamaShell');
  const lcd = document.getElementById('lcd');
  const soundState = document.getElementById('soundState');
  const resetButton = document.getElementById('resetButton');
  const iconElements = Object.fromEntries(ALL_ICONS.map((id) => [id, document.querySelector(`[data-icon="${id}"]`)]));
  const guideText = document.getElementById('guideText');
  const guideAction = document.getElementById('guideAction');

  function rows(source) {
    return source.trim().split('\n').map((row) => row.trim());
  }

  // Pixel art original para o LCD. @ marca o olho e m a boca. Cada perfil
  // tem duas bases com apoios diferentes das patas e contrapeso da cauda.
  function dino(offset, head, standing, stepping) {
    const face = rows(head);
    const poses = [rows(standing), rows(stepping)];
    const width = Math.max(offset + matrixSize(face).width, ...poses.map(p => matrixSize(p).width));
    function feature(marker) {
      const y = face.findIndex(line => line.includes(marker));
      return { x: offset + face[y].indexOf(marker), y };
    }
    return { face, offset, poses, width, eye: feature('@'), mouth: feature('m') };
  }

  const chick = `
      ...######.
      ..#......#
      .#........##.
      #.@.........#
      #.........#.#
      #.....m.....#
      .#..........#
      ..#........#
      ..#...#####
  `;
  const young = `
      ..#######.
      .#.......##
      #..........##
      #..@.........#
      #..........#.#
      #......m.....#
      .#...........#
      ..#.........#
      ..#....#####
  `;
  const grown = `
      ...#######.
      ..#.......##
      .#..........###
      #...@..........#
      #............#.#
      #.......m......#
      .#.............#
      ..#...........#
      ...#....######
  `;
  const hatchling = dino(4, chick, `
      #.....#....##
      ##...#......#
      #.###..#....#
      .#......##..#
      ..###......#
      .....##.###
      ....#..#...#
      ....####.###
  `, `
      ......#...##.
      .....#......#
      ##..#..#....#
      #.##....##..#
      .#.........#
      ..####..#####
      .....#.#..###
      .....###....
  `);

  function small(crest) {
    return dino(5, crest + young, `
      ......#.....##
      ....##.......##
      #...##...#....#
      ##.#..#...##..#
      #.##..#......#
      .#.........##
      ..####...###
      .....#..#...#
      .....####.###
    `, `
      ......#.....##
      ....##.......#
      ....##...#....#
      ...#..#...##..#
      ###...#......#
      #...........#
      .####...######
      ....#..#...###
      ....####
    `);
  }

  // A crista de três pontas acompanha as pintas e, mais tarde, os dentes.
  function predator(crest, face) {
    return dino(6, crest + face, `
      ....##..#....##
      ..#.####......###
      #.###..#..#....##
      ##.#...#...##...#
      #....#.........#
      .###........###
      ....####..###
      ......#..#...#
      ......####.###
    `, `
      ....##..#....##
      ....####......#
      ..#.##.#..#....#
      ..###..#...##..##
      ###..#.........##
      #.............#
      .#####..#######
      .....#..#...###
      .....####
    `);
  }

  // O pescoço se alonga e duas folhinhas nascem na cabeça.
  function herbivore(crest, face) {
    return dino(7, crest + face, `
      .........#...#
      .........#...#
      ......###....###
      #..###..#.......#
      ###..#....##..#.#
      .#..............#
      ..###..##...##..#
      .....#.######.#.#
      .....###.##.#####
    `, `
      .........#...#
      .........#...#
      ......###....###
      ...###..#.......#
      ..#..#....##..#.#
      ##..............#
      .###..##..##..#.#
      ....#.####..#####
      ....###.##..##
    `);
  }

  // Coroa larga, focinho com chifre e cauda em clava.
  function horned(crest, face) {
    return dino(7, crest + face, `
      ...##.##.#....#
      .#.######......##
      ###.#..#....#....#
      .###............##
      ..#...#...#......#
      ...#.............#
      ....##...####..##
      .....#..###.#..##
      .....####...####.
    `, `
      ...##.##.#....#
      ...######......##
      ...##..#....#....#
      .##.............##
      ###...#...#......#
      .###.............#
      ....#..#####..###
      ....#..#..##..#.#
      ....####...######
    `);
  }

  const SPRITES = {
    common: [hatchling, small('...##.##')],
    meat: [
      small('..#.##.##\n..#######'),
      predator('..#.##.##\n..#######', young),
      predator('..##.##.##\n..########', grown),
      predator('...#.##.#.##\n...#########', `
        ..##########
        .#..........###
        #..............##
        #...@...........#
        #.............#.#
        #.......m.......#
        .#..............#
        ..#..........#.#
        ..#....########
      `)
    ],
    vegetable: [
      small('....##...#\n.....####'),
      herbivore('....##...#\n.....####', young),
      herbivore('...##...##\n....#####', `
        ..######.
        .#......##
        #..@......##
        #..........#
        #.....m....#
        .#.........#
        ..#.......#
        ..#...####
        ..#...#
      `),
      herbivore('...##...###\n....#####', `
        ..######.
        .#......###
        #..@.......#
        #........#.#
        .#....m....#
        ..#........#
        ..#.......#
        ..#...####
        ..#...#
      `)
    ],
    pasta: [
      small('..##....##\n.#..####..#'),
      horned('..##....##\n.#..####..#', young),
      horned('..###..##..##\n.#...##..##..#', `
        #..#######....#
        #.#.......#..##
        .#.........####
        #...@..........#
        #............#.#
        #.......m......#
        .#.............#
        ..#...........#
        ..#....#######
      `),
      horned('...###..##..##\n..#...##..##..#', `
        ##.########....#
        #.#........#..##
        .#..........####
        #...@...........#
        #.............#.#
        #.......m.......#
        .#..............#
        ..#............#
        ..#....########
      `)
    ]
  };

  const EYES = {
    awake: ['.##', '#.#', '###'],
    happy: ['...', '.#.', '#.#'],
    blink: ['...', '...', '###'],
    sad: ['#..', '.##', '.#.']
  };
  const SMILE = ['#..#', '.##.'];
  const FROWN = ['.##.', '#..#'];
  const OPEN_MOUTH = ['####', '.##.'];
  const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  const CRACK = ['#....#....#...#', '.#..#.#..#.#.#.', '..##...##...#..'];
  const EGG = rows(`
    .....#####.....
    ...##.....##...
    ..#.........#..
    .#..##.......#.
    .#..##...#...#.
    #............#.
    #.............#
    #.............#
    #.............#
    #.........##..#
    #..#......##..#
    .#...........#.
    ..##.......##..
    ....#######....
  `);

  // Miniaturas das seis refeições para caberem ao lado do adulto.
  const BITES = {
    burger: ['..####..', '.#.#..#.', '#......#', '########', '########', '#......#', '.######.'],
    chicken: ['..###...', '.#####.#', '#######.', '#.####.#', '.####...'],
    noodles: ['..#.#.#.', '########', '.#.#.#..', '#......#', '.######.', '..####..'],
    icecream: ['..###..', '.#.##..', '.#####.', '#######', '.#...#.', '..#.#..', '...#...'],
    carrot: ['#.#.#', '.###.', '#####', '.###.', '.###.', '..#..'],
    apple: ['...#.##', '...###.', '.##.##.', '#.....#', '#.....#', '.#...#.', '..###..']
  };
  const BOOK = rows(`
    ###....###
    #..####..#
    #...##...#
    #...##...#
    #...##...#
    #...##...#
    ####..####
    ....##....
  `);
  const BUBBLE = ['.##.', '#..#', '#..#', '.##.'];
  const SNOW = ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'];
  const SUN = ['...#...', '.#...#.', '..###..', '#.###.#', '..###..', '.#...#.', '...#...'];
  const AID = ['..###..', '..###..', '#######', '#######', '#######', '..###..', '..###..'];
  const WINGS = [
    ['#.....', '###...', '#..##.', '.#...#', '..##..', '..#..#', '...##.'],
    ['...##.', '..#..#', '.#...#', '#..##.', '#.#...', '##....']
  ];
  const MEMORIAL = rows(`
    .....######.....
    ...##......##...
    ..#..........#..
    ..#..........#..
    ..#..........#..
    ..#..........#..
    ..#..........#..
    ..#..........#..
    ..#..........#..
    ..#..........#..
    ..#..........#..
    .##############.
    #..............#
    ################
  `);

  const FOOD_SPRITES = {
    burger: rows(`
      ...###########...
      ..#....#......#..
      .#...#....#....#.
      .#.............#.
      #################
      #################
      #################
      .#.............#.
      .#.............#.
      ..#############..
    `),
    chicken: rows(`
      ...#######........
      ..#.......#.......
      .#.........#......
      #....#.....#...##.
      #.......#...#.#..#
      #..#........###..#
      #.....#.....#...#.
      #.#.........###..#
      #......#....#.#..#
      .#.........#...##.
      ..#.......#.......
      ...#######........
    `),
    noodles: rows(`
      ....#..#..#......
      ....#..#..#......
      ...#..#..#.......
      #################
      ...#..#..#.......
      #################
      ...#..#..#.......
      ....#..#..#......
      .#############...
      .##.........##...
      ..##.......##....
      ...##.....##.....
      ....#######......
    `),
    icecream: rows(`
      ....######....
      ...#......#...
      ..#..#.....#..
      .#..#.......#.
      .#....#.....#.
      #..#.........#
      #............#
      .############.
      .#..........#.
      .##........##.
      ..#........#..
      ...##....##...
      ....#....#....
      ....######....
    `),
    carrot: rows(`
      ....###...
      ##..###.##
      ###.##..##
      .###.#.#..
      ...####...
      ..#....#..
      .#......#.
      .#...####.
      .#......#.
      .#....###.
      .###....#.
      ..#....#..
      ...#..#...
      ....##....
    `),
    apple: rows(`
      ......#.####..
      ......#######.
      ......#.####..
      ......#.......
      ...########...
      .##........##.
      ##..........##
      #............#
      #............#
      #............#
      #............#
      .#..........#.
      ..##......##..
      ...########...
    `)
  };

  const FOODS = [
    { id: 'burger', group: 'meat' },
    { id: 'chicken', group: 'meat' },
    { id: 'noodles', group: 'pasta' },
    { id: 'icecream', group: 'treat' },
    { id: 'carrot', group: 'vegetable' },
    { id: 'apple', group: 'vegetable' }
  ];

  const HANDS = {
    rock: rows(`
      ..##...
      .#..##.
      ##....#
      .....##
      ......#
      .....##
      ......#
      .....##
      ##....#
      ..####.
    `),
    scissors: rows(`
      ..##......
      .#..#.....
      ##...#####
      .........#
      .....####.
      .........#
      .....#####
      .....#....
      ##...#....
      .####.....
    `),
    paper: rows(`
      ..##.....
      .#..####.
      ##......#
      .....####
      ........#
      .....####
      ........#
      .....####
      ##......#
      ..######.
    `)
  };

  const FONT = {
    '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'],
    '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
    'A': ['010', '101', '111', '101', '101'], 'B': ['110', '101', '110', '101', '110'],
    'C': ['111', '100', '100', '100', '111'], 'D': ['110', '101', '101', '101', '110'],
    'E': ['111', '100', '110', '100', '111'], 'F': ['111', '100', '110', '100', '100'],
    'H': ['101', '101', '111', '101', '101'], 'K': ['101', '101', '110', '101', '101'],
    'G': ['111', '100', '101', '101', '111'], 'I': ['111', '010', '010', '010', '111'],
    'L': ['100', '100', '100', '100', '111'], 'M': ['101', '111', '111', '101', '101'],
    'N': ['101', '111', '111', '111', '101'], 'O': ['111', '101', '101', '101', '111'],
    'P': ['111', '101', '111', '100', '100'], 'R': ['110', '101', '110', '101', '101'],
    'S': ['111', '100', '111', '001', '111'], 'T': ['111', '010', '010', '010', '010'],
    'U': ['101', '101', '101', '101', '111'], 'V': ['101', '101', '101', '101', '010'],
    'Z': ['111', '001', '010', '100', '111'],
    '+': ['000', '010', '111', '010', '000'], '-': ['000', '000', '111', '000', '000'],
    ':': ['0', '1', '0', '1', '0'], ' ': ['0', '0', '0', '0', '0']
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function freshState() {
    return {
      version: 1,
      initialized: false,
      clockOffset: 0,
      birthAt: null,
      stage: 0,
      branch: null,
      food: 0,
      drink: 0,
      mood: 3,
      education: 0,
      weight: 1,
      temperature: IDEAL_TEMP,
      acOn: false,
      lightsOn: true,
      dirty: false,
      sick: false,
      sickSince: null,
      // Momento (relógio do jogo) em que o dono VIU o Dino doente — ver processHour.
      sickSeenAt: null,
      alive: true,
      ending: null,
      foodBias: { meat: 0, vegetable: 0, pasta: 0 },
      lastFoodGroup: 'pasta',
      lastEducationHour: null,
      lastProcessedHour: null,
      lastAlertAt: 0,
      soundOn: true,
      careGood: 0,
      careBad: 0,
      wakeCount: 0,
      endingWake: null,
      seed: Math.floor(Date.now() % 2147483647)
    };
  }

  function loadState() {
    const initial = freshState();
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved?.version !== initial.version) return initial;
      // Recupera os campos válidos da memória antiga sem carregar índices
      // inválidos para as tabelas de sprites, comidas e notas.
      for (const [key, fallback] of Object.entries(initial)) {
        const value = saved[key];
        if (typeof fallback === 'boolean' && typeof value === 'boolean') initial[key] = value;
        if (typeof fallback === 'number' && Number.isSafeInteger(value)) initial[key] = value;
      }
      for (const key of ['birthAt', 'sickSince', 'sickSeenAt', 'lastEducationHour', 'lastProcessedHour', 'endingWake']) {
        if (Number.isSafeInteger(saved[key])) initial[key] = saved[key];
      }
      for (const group of Object.keys(initial.foodBias)) {
        const count = saved.foodBias?.[group];
        if (Number.isSafeInteger(count) && count >= 0) initial.foodBias[group] = count;
        if (saved.branch === group) initial.branch = group;
        if (saved.lastFoodGroup === group) initial.lastFoodGroup = group;
      }
      if (['angel', 'devil', 'grave'].includes(saved.ending)) initial.ending = saved.ending;
      if (Math.abs(initial.clockOffset) > 25 * HOUR_MS) initial.clockOffset = 0;
      initial.stage = clamp(initial.stage, 0, 5);
      initial.weight = clamp(initial.weight, 1, 99);
      initial.temperature = clamp(initial.temperature, 10, 40);
      initial.food = clamp(initial.food, 0, 8);
      initial.drink = clamp(initial.drink, 0, 4);
      initial.mood = clamp(initial.mood, 0, 5);
      initial.education = clamp(initial.education, 0, GRADES.length - 1);
    } catch (error) {
      /* O jogo também funciona se o navegador bloquear o armazenamento. */
    }
    return initial;
  }

  let state = loadState();
  let lastSave = JSON.stringify(state);
  let uiMode = state.initialized ? 'idle' : 'clock_wait';
  let selectedSide = null;
  let selectedIndex = -1;
  let statsPage = 0;
  let foodChoice = 0;
  let clockField = 'hour';
  let clockHour = state.initialized ? gameDate().getHours() : 12;
  let clockMinute = state.initialized ? gameDate().getMinutes() : 0;
  let animation = null;
  let rps = null;
  let frame = 0;
  const lcdGrid = document.createElement('canvas');
  lcdGrid.width = canvas.width;
  lcdGrid.height = canvas.height;
  const gridContext = lcdGrid.getContext('2d');
  gridContext.fillStyle = 'rgba(17, 29, 19, 0.055)';
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      gridContext.fillRect(x * CELL + 0.5, y * CELL + 0.5, CELL - 1, CELL - 1);
    }
  }
  let walkX = 8;
  let walkDirection = 1;
  let audioContext = null;
  /* Áudio só depois do primeiro gesto: o alerta de “precisa de atenção” roda
     num timer e, antes disso, criava um AudioContext bloqueado (aviso no
     console e nenhum som). */
  let audioUnlocked = false;
  let welcomeBack = null;

  function saveState() {
    try {
      // visibilitychange e pagehide podem ocorrer juntos. Uma aba antiga
      // sem alterações não deve sobrescrever os cuidados feitos em outra.
      const snapshot = JSON.stringify(state);
      if (snapshot === lastSave) return;
      localStorage.setItem(STORAGE_KEY, snapshot);
      lastSave = snapshot;
    } catch (error) {
      /* Sem armazenamento persistente, o Dino segue ativo nesta aba. */
    }
  }

  function gameDate(realTimestamp = Date.now()) {
    return new Date(realTimestamp + state.clockOffset);
  }

  function gameTimestamp(realTimestamp = Date.now()) {
    return realTimestamp + state.clockOffset;
  }

  function hourIndex(realTimestamp = Date.now()) {
    // O índice representa a hora local mesmo em fusos de meia hora ou 45 min.
    // processHour usa new Date(index * HOUR_MS) para recuperar essa mesma hora.
    const date = gameDate(realTimestamp);
    date.setMinutes(0, 0, 0);
    return Math.ceil(date.getTime() / HOUR_MS);
  }

  function isSleeping() {
    const hour = gameDate().getHours();
    return hour >= 21 || hour < 9;
  }

  function displayDay() {
    if (state.ending) return 13;
    return [1, 2, 3, 5, 7, 9][state.stage] || 1;
  }

  function randomAt(value) {
    let n = (value ^ state.seed) >>> 0;
    n = Math.imul(n ^ (n >>> 16), 2246822507);
    n = Math.imul(n ^ (n >>> 13), 3266489909);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function ensureAudio() {
    if (!state.soundOn || !audioUnlocked) return null;
    if (!audioContext) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      try { audioContext = new AudioCtor(); } catch (error) { return null; }
    }
    if (audioContext.state === 'suspended') audioContext.resume()?.catch?.(() => {});
    return audioContext;
  }

  function tone(frequency, duration = 0.055, delay = 0, volume = 0.035) {
    const audio = ensureAudio();
    if (!audio) return;
    const start = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.01);
  }

  const sound = {
    key: () => tone(1350, 0.035),
    enter: () => { tone(950, 0.045); tone(1350, 0.06, 0.05); },
    cancel: () => { tone(750, 0.05); tone(480, 0.07, 0.055); },
    alert: () => { tone(2050, 0.075, 0, 0.05); tone(2050, 0.075, 0.16, 0.05); },
    happy: () => { [880, 1100, 1320, 1760].forEach((note, index) => tone(note, 0.065, index * 0.07)); },
    sad: () => { tone(560, 0.09); tone(380, 0.14, 0.1); },
    death: () => { [420, 330, 250, 190].forEach((note, index) => tone(note, 0.18, index * 0.18, 0.045)); }
  };

  function updateSoundLabel() {
    soundState.textContent = state.soundOn ? 'Som ligado' : 'Som desligado';
    document.getElementById('soundToggle')?.setAttribute('aria-pressed', String(state.soundOn));
  }

  function toggleSound() {
    audioUnlocked = true;
    state.soundOn = !state.soundOn;
    updateSoundLabel();
    if (state.soundOn) sound.enter();
    saveState();
  }

  function updateIconSelection(activeId = null) {
    for (const id of ALL_ICONS) {
      iconElements[id].classList.toggle('selected', id === currentIcon());
      iconElements[id].classList.toggle('active', id === activeId);
    }
  }

  function currentIcon() {
    if (!selectedSide || selectedIndex < 0) return null;
    const list = selectedSide === 'left' ? LEFT_ICONS : RIGHT_ICONS;
    return list[selectedIndex] || null;
  }

  function beginAnimation(type, duration, onDone, data = {}) {
    // O cuidado já foi aplicado. Um fechamento durante a animação não pode
    // perder a ação nem executá-la de novo quando a página voltar.
    saveState();
    animation = { type, startedAt: performance.now(), duration, onDone, data };
    uiMode = 'animation';
    updateIconSelection(type === 'eat' ? 'food' : type === 'pet' ? 'discipline' : type);
  }

  function finishAnimation() {
    if (!animation) return;
    const done = animation.onDone;
    animation = null;
    uiMode = 'idle';
    updateIconSelection();
    updateGuide();
    if (done) done();
  }

  function chooseBranch() {
    const values = state.foodBias;
    const greatest = Math.max(values.meat, values.vegetable, values.pasta);
    const tied = ['meat', 'vegetable', 'pasta'].filter((key) => values[key] === greatest);
    return tied.includes(state.lastFoodGroup) ? state.lastFoodGroup : tied[0];
  }

  // Quantidade mínima de manhãs para cada transição de fase.
  const EVOLUTION_DAYS = [2, 3, 5, 7, 9];

  function checkEvolution() {
    if (!state.alive || state.ending || state.stage >= 5) return;
    if (state.wakeCount < EVOLUTION_DAYS[state.stage]) return;
    // O ganho de peso da manhã pode levar o filhote de 15 para 16 kg.
    if (state.stage === 0 && state.weight < 15) return;
    state.stage += 1;
    if (state.stage === 2 && !state.branch) state.branch = chooseBranch();
    sound.happy();
  }

  function processHour(index) {
    if (!state.initialized || !state.alive) return;
    const date = new Date(index * HOUR_MS);
    const hour = date.getHours();
    const hourStart = date.setMinutes(0, 0, 0);

    if (state.ending === 'angel' || state.ending === 'devil') {
      if (hour === 9) {
        state.wakeCount += 1;
        if (state.endingWake !== null && state.wakeCount > state.endingWake) {
          state.alive = false;
          state.ending = 'grave';
          sound.death();
        }
      }
      return;
    }
    if (state.ending === 'grave') return;

    const temperatureStep = Math.floor(randomAt(index) * 9);
    state.temperature = clamp(state.temperature + (state.acOn ? -temperatureStep : temperatureStep), 10, 40);

    if (hour === 9) {
      state.wakeCount += 1;
      state.lightsOn = true;
      if (state.food === 8 && state.drink === 4) state.weight = clamp(state.weight + 1, 1, 99);
      checkEvolution();
      if (state.wakeCount >= 13 && state.stage === 5) {
        state.ending = randomAt(index + 71) < 0.5 ? 'angel' : 'devil';
        state.endingWake = state.wakeCount;
        state.careGood += 1;
        sound.happy();
      }
    }

    if (hour >= 10 && hour <= 15) {
      if (state.food === 8 && state.drink === 4) state.weight = clamp(state.weight + 1, 1, 99);
      const early = state.stage === 0;
      state.food = clamp(state.food - (early ? 4 : 2), 0, 8);
      state.drink = clamp(state.drink - (early ? 2 : 1), 0, 4);
      if (hour === 10 || hour === 12 || hour === 14) state.mood = clamp(state.mood - 1, 0, 5);
    }

    if (hour === 21 && state.lightsOn) state.careBad += 1;
    if (state.food === 0 || state.drink === 0) state.careBad += 1;
    else state.careGood += 1;

    if (!state.dirty && hour >= 10 && hour <= 20 && randomAt(index + 137) < 0.075) state.dirty = true;

    const unsafeTemperature = state.temperature > 30 || state.temperature < 20;
    const asleepAtThisHour = hour >= 21 || hour < 9;
    const neglected = state.food === 0 || state.drink === 0 || (asleepAtThisHour && state.lightsOn);
    if (!state.sick && (unsafeTemperature || neglected) && randomAt(index + 251) < 0.24) {
      state.sick = true;
      state.sickSince = hourStart;
      state.lastAlertAt = 0; // maybeAlert sinaliza uma vez após a atualização.
    }

    /* Justiça com quem fechou a aba: a doença só mata 6 h depois de o dono
       tê-la VISTO (sickSeenAt, gravado quando a página está visível). Doença
       que começou com a aba fechada fica esperando: ao voltar, o relógio dos
       6 h começa a contar e o guia manda dar remédio. Fome, sede, sujeira e
       temperatura continuam correndo em tempo real enquanto você está fora. */
    checkSickness(hourStart);
  }

  function checkSickness(now) {
    if (!state.alive || state.ending || !state.sick || state.sickSeenAt === null) return;
    if (now - state.sickSeenAt < 6 * HOUR_MS) return;
    state.alive = false;
    state.ending = 'grave';
    sound.death();
  }

  function catchUp() {
    if (!state.initialized || !state.alive) return;
    const current = hourIndex();
    const previous = state.lastProcessedHour;
    const elapsed = Math.max(0, current - (previous ?? current));
    // A retomada sempre termina na hora atual. Um intervalo muito longo
    // nunca deixa o pet dias atrasado, processando lotes a cada 30 segundos.
    const maximumCatchUp = 24 * 30;
    for (let i = Math.min(elapsed, maximumCatchUp); i > 0 && state.alive; i--) {
      processHour(current - i + 1);
    }
    state.lastProcessedHour = current;
    checkSickness(gameTimestamp());
    // A aba pode ter sido fechada no cardápio ou durante uma partida.
    if (state.ending || (isSleeping() && ['food', 'rps'].includes(uiMode))) {
      uiMode = 'idle';
      rps = null;
      animation = null;
      selectedSide = null;
      selectedIndex = -1;
      updateIconSelection();
    }
    // Ficou fora 3 h ou mais: o guia dá as boas-vindas e resume o que mudou.
    if (elapsed >= 3 && state.alive && !state.ending) {
      welcomeBack = { hours: elapsed, until: Date.now() + 9000 };
    }
    if (current !== previous || !state.alive) saveState();
  }

  /** Página visível com o Dino doente = o dono viu. Daqui a 6 h sem remédio, ele morre. */
  function markSickSeen() {
    if (!state.sick || !state.alive || state.ending || state.sickSeenAt !== null) return;
    if (document.hidden || controlsBlocked() || uiMode !== 'idle') return;
    state.sickSeenAt = gameTimestamp();
    saveState();
  }

  function needsAttention() {
    return state.alive && !state.ending && (
      state.food === 0 || state.drink === 0 || state.mood === 0 || state.dirty || state.sick ||
      state.temperature > 30 || state.temperature < 20
    );
  }

  function maybeAlert() {
    if (!state.initialized || !state.soundOn || !audioUnlocked || !needsAttention()) return;
    if (isSleeping() && !state.lightsOn && !state.sick) return;
    const now = Date.now();
    if (now - state.lastAlertAt >= ALERT_REPEAT_MS) {
      state.lastAlertAt = now;
      sound.alert();
      saveState();
    }
  }

  function canEat(food) {
    if (state.stage < 2 || !state.branch || food.group === 'treat') return true;
    if (state.branch === 'pasta') return food.group === 'pasta';
    if (state.branch === 'meat') return food.group === 'meat' || food.group === 'pasta';
    return food.group === 'vegetable' || food.group === 'pasta';
  }

  function improveEducation() {
    const hour = hourIndex();
    if (state.lastEducationHour === hour) return;
    state.education = clamp(state.education + 1, 0, 4);
    state.lastEducationHour = hour;
  }

  function executeAction(id) {
    selectedIndex = -1;
    selectedSide = null;
    updateIconSelection();
    if (!state.alive || state.ending) {
      sound.cancel();
      return;
    }
    const sleeping = isSleeping();
    if (sleeping && !['light', 'stats', 'ac', 'medicine'].includes(id)) {
      beginAnimation('refuse', 1050, () => sound.cancel());
      return;
    }

    if (id === 'drink') {
      state.drink = clamp(state.drink + 1, 0, 4);
      beginAnimation('drink', 1500, sound.enter);
      return;
    }
    if (id === 'food') {
      uiMode = 'food';
      foodChoice = 0;
      sound.enter();
      return;
    }
    if (id === 'light') {
      state.lightsOn = !state.lightsOn;
      sound.enter();
      saveState();
      return;
    }
    if (id === 'discipline' || id === 'study') {
      improveEducation();
      beginAnimation(id === 'discipline' ? 'pet' : 'study', 1600, sound.happy);
      return;
    }
    if (id === 'stats') {
      statsPage = 0;
      uiMode = 'stats';
      sound.enter();
      return;
    }
    if (id === 'play') {
      rps = { round: 0, dinoWins: 0, playerWins: 0, choice: 0, reveal: null, revealUntil: 0 };
      uiMode = 'rps';
      sound.enter();
      return;
    }
    if (id === 'bath') {
      state.dirty = false;
      beginAnimation('bath', 1700, sound.happy);
      return;
    }
    if (id === 'ac') {
      state.acOn = !state.acOn;
      beginAnimation('ac', 1100, sound.enter, { on: state.acOn });
      return;
    }
    if (id === 'medicine') {
      if (!state.sick) {
        beginAnimation('refuse', 1050, () => sound.cancel());
        return;
      }
      state.sick = false;
      state.sickSince = null;
      state.sickSeenAt = null;
      state.mood = 0;
      state.food = 0;
      state.drink = 0;
      state.education = 0;
      beginAnimation('medicine', 1650, sound.enter);
    }
  }

  function confirmFood() {
    const food = FOODS[foodChoice];
    if (isSleeping() || !canEat(food)) {
      beginAnimation('refuse', 1100, () => sound.cancel());
      return;
    }
    state.food = clamp(state.food + 1, 0, 8);
    if (food.group === 'treat') state.mood = clamp(state.mood + 1, 0, 5);
    else {
      state.foodBias[food.group] += 1;
      state.lastFoodGroup = food.group;
    }
    beginAnimation('eat', 1550, sound.enter, { food });
  }

  function beats(first, second) {
    return (first === 'rock' && second === 'scissors') ||
      (first === 'scissors' && second === 'paper') ||
      (first === 'paper' && second === 'rock');
  }

  function playRpsRound() {
    if (!rps || rps.reveal) return;
    const player = RPS[rps.choice];
    const dino = RPS[Math.floor(randomAt(hourIndex() + rps.round * 31 + frame) * 3)];
    const dinoWon = beats(dino, player);
    if (dinoWon) {
      rps.dinoWins += 1;
      state.mood = clamp(state.mood + 1, 0, 5);
      saveState();
      sound.happy();
    } else {
      if (player !== dino) rps.playerWins += 1;
      sound.key();
    }
    rps.reveal = { player, dino, dinoWon };
    rps.round += 1;
    rps.revealUntil = performance.now() + (rps.round === 5 ? 2200 : 950);
  }

  function finishRpsReveal() {
    if (!rps || !rps.reveal || performance.now() < rps.revealUntil) return;
    rps.reveal = null;
    if (rps.round >= 5) {
      uiMode = 'idle';
      rps = null;
      updateIconSelection();
    }
  }

  function applyClock(useLocalTime = false) {
    const realNow = new Date();
    const target = new Date(realNow);
    if (!useLocalTime) target.setHours(clockHour, clockMinute, 0, 0);
    const firstBoot = !state.initialized;
    const previousOffset = state.clockOffset;
    const previousHour = hourIndex(realNow.getTime());
    state.clockOffset = target.getTime() - realNow.getTime();
    state.lastProcessedHour = hourIndex(realNow.getTime());
    if (firstBoot) {
      state.initialized = true;
      state.birthAt = target.getTime();
      beginAnimation('hatch', 1450, sound.happy);
    } else {
      // Acertar a hora não deve adiantar a doença nem reiniciar a educação.
      for (const key of ['birthAt', 'sickSince', 'sickSeenAt']) {
        if (state[key] !== null) state[key] += state.clockOffset - previousOffset;
      }
      if (state.lastEducationHour !== null) state.lastEducationHour += state.lastProcessedHour - previousHour;
      uiMode = 'idle';
      saveState();
    }
    sound.enter();
  }

  function handleButton(code) {
    audioUnlocked = true;
    ensureAudio();
    if (animation) return;
    if (restore.hidden === false && state.initialized && (!state.alive || state.ending) && code === 'ENTER') {
      resetDevice();
      return;
    }

    if (uiMode === 'clock_wait') {
      if (code === 'ENTER') {
        clockField = 'hour';
        uiMode = 'clock_set';
        sound.enter();
      }
      return;
    }

    if (uiMode === 'clock_set') {
      if (code === 'LEFT') {
        if (clockField === 'hour') clockHour = (clockHour + 1) % 24;
        else clockMinute = (clockMinute + 1) % 60;
        sound.key();
      } else if (code === 'RIGHT') {
        clockField = clockField === 'hour' ? 'minute' : 'hour';
        sound.key();
      } else if (code === 'ENTER') {
        if (clockField === 'hour') {
          clockField = 'minute';
          sound.key();
        } else {
          applyClock();
        }
      } else if (code === 'ESC') {
        uiMode = state.initialized ? 'idle' : 'clock_wait';
        sound.cancel();
      }
      return;
    }

    if (uiMode === 'clock') {
      if (code === 'CLOCK' || code === 'ESC' || code === 'ENTER') {
        uiMode = 'idle';
        sound.cancel();
      }
      return;
    }

    if (uiMode === 'stats') {
      if (code === 'LEFT' || code === 'RIGHT') {
        statsPage = (statsPage + (code === 'RIGHT' ? 1 : 5)) % 6;
        sound.key();
      } else if (code === 'ESC' || code === 'ENTER' || code === 'CLOCK') {
        uiMode = 'idle';
        sound.cancel();
      }
      return;
    }

    if (uiMode === 'food') {
      if (code === 'LEFT' || code === 'RIGHT') {
        foodChoice = (foodChoice + (code === 'RIGHT' ? 1 : FOODS.length - 1)) % FOODS.length;
        sound.key();
      } else if (code === 'ENTER') {
        confirmFood();
      } else if (code === 'ESC') {
        uiMode = 'idle';
        sound.cancel();
      }
      return;
    }

    if (uiMode === 'rps') {
      if (code === 'ESC') {
        uiMode = 'idle';
        rps = null;
        sound.cancel();
      } else if (!rps.reveal && (code === 'LEFT' || code === 'RIGHT')) {
        rps.choice = (rps.choice + (code === 'RIGHT' ? 1 : 2)) % 3;
        sound.key();
      } else if (!rps.reveal && code === 'ENTER') {
        playRpsRound();
      }
      return;
    }

    if (code === 'CLOCK') {
      uiMode = 'clock';
      selectedSide = null;
      selectedIndex = -1;
      updateIconSelection();
      sound.enter();
      return;
    }
    if (code === 'ESC') {
      selectedSide = null;
      selectedIndex = -1;
      updateIconSelection();
      sound.cancel();
      return;
    }
    if (code === 'LEFT' || code === 'RIGHT') {
      const side = code === 'LEFT' ? 'left' : 'right';
      if (selectedSide !== side) {
        selectedSide = side;
        selectedIndex = 0;
      } else {
        selectedIndex = (selectedIndex + 1) % 5;
      }
      updateIconSelection();
      sound.key();
      return;
    }
    if (code === 'ENTER' && currentIcon()) {
      executeAction(currentIcon());
    }
  }

  const heldButtons = new Set();
  const consumedButtons = new Set();
  let soundComboTimer = null;
  let clockComboTimer = null;
  let clockRepeatTimer = null;

  function controlsBlocked() {
    return shell.classList.contains('flipped') || !!document.querySelector('dialog[open]');
  }

  // Um toque avança uma unidade. Segurar evita até 59 toques nos minutos.
  function repeatClock() {
    if (uiMode !== 'clock_set' || !heldButtons.has('LEFT') || heldButtons.size !== 1 || controlsBlocked()) return;
    consumedButtons.add('LEFT');
    handleButton('LEFT');
    refreshDisplay();
    clockRepeatTimer = setTimeout(repeatClock, 130);
  }

  function pressButton(element, code) {
    audioUnlocked = true;
    ensureAudio();
    element.classList.add('pressed');
    shell.classList.add('is-pressing');
    heldButtons.add(code);
    try { navigator.vibrate?.(8); } catch { /* vibração indisponível */ }

    clearTimeout(clockRepeatTimer);
    if (code === 'LEFT' && uiMode === 'clock_set' && heldButtons.size === 1) {
      clockRepeatTimer = setTimeout(repeatClock, 470);
    }

    if (heldButtons.has('LEFT') && heldButtons.has('RIGHT') && !soundComboTimer) {
      soundComboTimer = setTimeout(() => {
        if (controlsBlocked()) return;
        consumedButtons.add('LEFT');
        consumedButtons.add('RIGHT');
        toggleSound();
      }, 3000);
    }

    if (heldButtons.has('ESC') && heldButtons.has('ENTER') && !clockComboTimer && state.initialized && ['idle', 'clock'].includes(uiMode)) {
      clockComboTimer = setTimeout(() => {
        if (controlsBlocked()) return;
        const now = gameDate();
        clockHour = now.getHours();
        clockMinute = now.getMinutes();
        clockField = 'hour';
        uiMode = 'clock_set';
        selectedSide = null;
        selectedIndex = -1;
        updateIconSelection();
        consumedButtons.add('ESC');
        consumedButtons.add('ENTER');
        sound.enter();
        refreshDisplay();
      }, 420);
    }
  }

  function releaseButton(element, code, cancelled = false) {
    if (!heldButtons.has(code)) return;
    element.classList.remove('pressed');
    heldButtons.delete(code);
    if (code === 'LEFT') clearTimeout(clockRepeatTimer);
    if (!shell.querySelector('.pressed')) shell.classList.remove('is-pressing');

    if (!(heldButtons.has('LEFT') && heldButtons.has('RIGHT'))) {
      clearTimeout(soundComboTimer);
      soundComboTimer = null;
    }
    if (!(heldButtons.has('ESC') && heldButtons.has('ENTER'))) {
      clearTimeout(clockComboTimer);
      clockComboTimer = null;
    }

    if (consumedButtons.has(code)) {
      consumedButtons.delete(code);
      return;
    }
    if (!cancelled && !controlsBlocked()) {
      handleButton(code);
      // Resposta imediata no LCD (o timer de 430ms deixava o toque “atrasado”).
      refreshDisplay();
    }
  }

  // O último contato executa o toque. Cancelar um contato não pode soltar
  // outro dedo nem disparar um comando quando o usuário mudou de janela.
  const buttons = new Map();
  const sources = new Map();
  function own(code, source) {
    const element = buttons.get(code);
    if (!element || sources.has(source) || controlsBlocked()) return;
    sources.set(source, code);
    if (!heldButtons.has(code)) pressButton(element, code);
  }
  function free(source, cancelled = false) {
    const code = sources.get(source);
    if (!code) return;
    sources.delete(source);
    for (const value of sources.values()) if (value === code) return;
    releaseButton(buttons.get(code), code, cancelled);
  }
  function cancelAll() {
    sources.clear();
    for (const code of heldButtons) releaseButton(buttons.get(code), code, true);
  }
  document.querySelectorAll('[data-btn]').forEach(element => {
    const code = element.dataset.btn;
    buttons.set(code, element);
    element.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      try { element.setPointerCapture(event.pointerId); } catch { /* gesto já encerrado */ }
      own(code, event.pointerId);
    });
    element.addEventListener('pointerup', event => free(event.pointerId));
    for (const type of ['pointercancel', 'lostpointercapture']) {
      element.addEventListener(type, event => free(event.pointerId, true));
    }
    element.addEventListener('pointerleave', event => {
      if (!element.hasPointerCapture(event.pointerId)) free(event.pointerId, true);
    });
    element.addEventListener('click', event => {
      if (event.detail === 0 && !heldButtons.has(code) && !controlsBlocked()) {
        handleButton(code);
        refreshDisplay();
      }
    });
  });

  const shortcuts = { ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', Escape: 'ESC', Enter: 'ENTER', c: 'CLOCK', C: 'CLOCK' };
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey || controlsBlocked()) return;
    if (event.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    if (event.key === 'Enter' && event.target.closest?.('button,a,summary')) return;
    const code = shortcuts[event.key];
    if (!code) return;
    event.preventDefault();
    own(code, event.code || code);
  });
  document.addEventListener('keyup', event => {
    // O foco ou os modificadores podem ter mudado desde a pressão.
    const source = event.code || shortcuts[event.key];
    if (!sources.has(source)) return;
    event.preventDefault();
    free(source, event.ctrlKey || event.metaKey || event.altKey);
  });
  window.addEventListener('blur', cancelAll);
  window.addEventListener('pagehide', cancelAll);

  const face = shell.querySelector('.front');
  const back = shell.querySelector('.back');
  const flip = document.getElementById('flipDevice');
  const confirmReset = document.getElementById('confirmReset');
  const caseButtons = document.querySelectorAll('.shell-picker button');
  const caseKey = 'dinokun:cor'; // Preserva a preferência das versões anteriores.
  const finishes = {
    amarelo: ['assets/amarelo.webp', 'assets/verso-amarelo.webp'],
    menta: ['assets/menta.webp', 'assets/verso-menta.webp'],
    'lilás': ['assets/lilas.webp', 'assets/verso-lilas.webp']
  };

  // Cada face é um render do mesmo modelo. A frente usa a textura das teclas
  // separadamente. Só buscamos os outros acabamentos quando o usuário escolhe.
  function changeCase(color) {
    if (!Object.hasOwn(finishes, color)) return;
    shell.dataset.color = color;
    const [frontSrc, backSrc] = finishes[color];
    face.querySelector('.plastic').src = frontSrc;
    back.querySelector('.plastic').src = backSrc;
    for (const b of caseButtons) b.setAttribute('aria-pressed', String(b.dataset.color === color));
  }
  let initialColor = 'amarelo';
  try {
    const saved = localStorage.getItem(caseKey);
    if (Object.hasOwn(finishes, saved)) initialColor = saved;
  } catch { /* Sem armazenamento. */ }
  changeCase(initialColor);
  for (const button of caseButtons) button.addEventListener('click', () => {
    changeCase(button.dataset.color);
    try { localStorage.setItem(caseKey, button.dataset.color); } catch { /* Só nesta visita. */ }
  });

  let turnTimer;
  function turnDevice(reversed) {
    cancelAll();
    if (shell.classList.contains('flipped') !== reversed) {
      shell.classList.add('turning');
      clearTimeout(turnTimer);
      turnTimer = setTimeout(() => shell.classList.remove('turning'), 560);
    }
    shell.classList.toggle('flipped', reversed);
    face.inert = reversed;
    back.inert = !reversed;
    document.getElementById('guide').hidden = reversed;
    document.getElementById('backGuide').hidden = !reversed;
    flip.setAttribute('aria-pressed', String(reversed));
    flip.querySelector('span').textContent = reversed ? 'Voltar' : 'Virar';
    if (!reversed) refreshDisplay();
  }

  flip.addEventListener('click', () => turnDevice(back.inert));
  document.getElementById('soundToggle').addEventListener('click', toggleSound);
  document.getElementById('openManual').addEventListener('click', () => {
    cancelAll();
    document.getElementById('manual').showModal();
  });

  // A rotação do chaveiro altera o reflexo sobre o visor. No toque
  // mantemos a frente imóvel para apertar dois botões simultaneamente.
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = shell.parentElement;
  stage.addEventListener('pointermove', event => {
    if (motion.matches || event.pointerType !== 'mouse' || event.buttons) return;
    const box = stage.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .5;
    shell.style.setProperty('--pitch', (-y * 8).toFixed(2) + 'deg');
    shell.style.setProperty('--yaw', (x * 9).toFixed(2) + 'deg');
    shell.style.setProperty('--glint', (x * 48 + 21).toFixed(1) + '%');
  });
  stage.addEventListener('pointerleave', () => {
    for (const key of ['--pitch', '--yaw', '--glint']) shell.style.removeProperty(key);
  });

  // Modo chaveiro. Não depende da API de tela cheia e conserva o relógio,
  // a partida em andamento e o acesso a todos os comandos pelas cinco teclas.
  const isolate = document.getElementById('isolate');
  const restore = document.getElementById('restore');
  function setPocketMode(on) {
    cancelAll();
    if (!back.inert) turnDevice(false);
    document.body.classList.toggle('pocket', on);
    restore.hidden = !on;
    lcd.inert = on;
    if (on) {
      isolate.blur();
      window.scrollTo(0, 0);
    } else {
      isolate.focus({ preventScroll: true });
    }
  }
  isolate.addEventListener('click', () => setPocketMode(true));
  restore.addEventListener('click', () => setPocketMode(false));
  document.addEventListener('pointerdown', event => {
    if (!restore.hidden && !stage.contains(event.target) && !restore.contains(event.target)) setPocketMode(false);
  });
  document.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.key.toLowerCase() !== 'v') return;
    if (!document.querySelector('dialog[open]')) setPocketMode(restore.hidden);
  });

  function resetDevice() {
    cancelAll();
    const soundOn = state.soundOn;
    state = freshState();
    state.soundOn = soundOn;
    welcomeBack = null;
    walkX = 8;
    walkDirection = 1;
    uiMode = 'clock_wait';
    selectedSide = null;
    selectedIndex = -1;
    clockHour = 12;
    clockMinute = 0;
    clockField = 'hour';
    animation = null;
    rps = null;
    updateIconSelection();
    updateSoundLabel();
    saveState();
    sound.enter();
    turnDevice(false);
    buttons.get('ENTER').focus({preventScroll: true});
  }

  resetButton.addEventListener('click', () => {
    audioUnlocked = true;
    cancelAll();
    if (!state.initialized || state.ending || !state.alive) return resetDevice();
    sound.cancel();
    confirmReset.showModal();
  });
  document.getElementById('keepPet').addEventListener('click', () => confirmReset.close());
  document.getElementById('newPet').addEventListener('click', () => {
    confirmReset.close();
    resetDevice();
  });

  // No LCD cada símbolo mede poucos milímetros. A coluna abre uma lista com
  // nomes e alvos de toque grandes, além da seleção pelas duas teclas físicas.
  const menu = document.getElementById('careMenu');
  const actionNames = {
    drink: 'Dar água', food: 'Escolher comida', light: 'Luz', discipline: 'Dar carinho',
    stats: 'Ver estado', play: 'Pedra, papel e tesoura', study: 'Estudar',
    bath: 'Dar banho', ac: 'Ar-condicionado', medicine: 'Dar remédio'
  };
  function actionName(id) {
    if (id === 'light') return state.lightsOn ? 'Apagar a luz' : 'Acender a luz';
    if (id === 'ac') return state.acOn ? 'Desligar o ar' : 'Ligar o ar';
    return actionNames[id];
  }

  for (const column of lcd.querySelectorAll('.lcd-icons')) {
    column.addEventListener('click', () => {
      if (controlsBlocked() || animation || !state.initialized || uiMode === 'clock_set') return;
      cancelAll();
      const choices = column.classList.contains('lcd-icons-left') ? LEFT_ICONS : RIGHT_ICONS;
      const list = menu.querySelector('.care-list');
      list.replaceChildren();
      for (const id of choices) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.choice = id;
        button.append(iconElements[id].firstElementChild.cloneNode(true), actionName(id));
        button.addEventListener('click', () => {
          menu.close();
          chooseIcon(id);
        });
        list.append(button);
      }
      menu.showModal();
    });
  }

  function chooseIcon(id) {
    if (controlsBlocked() || animation || !state.initialized || uiMode === 'clock_set') return;
    audioUnlocked = true;
    ensureAudio();
    uiMode = 'idle';
    rps = null;
    executeAction(id);
    refreshDisplay();
  }

  const care = document.getElementById('care');
  const careButtons = [...care.querySelectorAll('button')];
  for (const button of careButtons) button.addEventListener('click', () => chooseIcon(button.dataset.care));
  const meals = ['Hambúrguer', 'Frango', 'Macarrão', 'Sorvete', 'Cenoura', 'Maçã'];
  const hands = { rock: 'pedra', paper: 'papel', scissors: 'tesoura' };
  const NEED_ICON = { sick: 'medicine', food: 'food', drink: 'drink', dirty: 'bath', hot: 'ac', cold: 'ac', sad: 'play' };
  let guideKey = '';

  function guideState() {
    if (uiMode === 'clock_wait') {
      return { key: 'clock_wait', text: 'Aperte ENTER para ajustar o relógio.', action: 'start' };
    }
    if (uiMode === 'clock_set') {
      return { key: 'clock_set', text: 'Segure ◀ para avançar. ▶ alterna hora e minuto. ENTER confirma.', action: 'now' };
    }
    if (uiMode === 'clock') return { key: 'clock', text: 'Esse é o relógio. Aperte Clock ou Esc para voltar ao Dino.' };
    if (animation) {
      const activity = { hatch: 'O ovo está chocando', drink: 'Bebendo água', eat: 'Hora de comer', pet: 'Recebendo carinho', bath: 'No banho', study: 'Estudando', ac: 'Ajustando o ar', medicine: 'Tomando o remédio', refuse: isSleeping() ? 'Ele está dormindo' : 'Ele recusou' };
      return { key: 'activity', text: (activity[animation.type] || 'Um instante') + '…' };
    }
    if (uiMode === 'food') {
      const command = canEat(FOODS[foodChoice]) ? 'Enter para servir.' : 'Ele prefere outro prato.';
      return { key: 'food', text: `${meals[foodChoice]} · ◀ ▶ troca o prato. ${command}` };
    }
    if (uiMode === 'rps') {
      const reveal = rps.reveal;
      const result = reveal && (reveal.player === reveal.dino ? 'Empate!' : reveal.dinoWon ? 'O Dino ganhou!' : 'Você ganhou!');
      if (reveal && rps.round === 5) {
        return { key: 'score', text: 'Placar final · Você ' + rps.playerWins + ' × ' + rps.dinoWins + ' Dino' };
      }
      const text = reveal ? `${result} Você jogou ${hands[reveal.player]} e ele jogou ${hands[reveal.dino]}.`
        : `Rodada ${rps.round + 1}/5 · Sua escolha é ${hands[RPS[rps.choice]]}. ◀ ▶ troca · Enter joga.`;
      return { key: 'rps', text };
    }
    if (uiMode === 'stats') {
      const pages = ['Humor', 'Estudo', 'Peso', 'Comida', 'Água', 'Temperatura'];
      return { key: 'stats', text: pages[statsPage] + ' · ' + (statsPage + 1) + '/6 · ◀ ▶ muda a página. ESC volta.' };
    }
    if (!state.initialized) return { key: 'none', text: 'Aperte Enter para começar.' };
    if (!state.alive || state.ending === 'grave') {
      return { key: 'grave', text: 'O Dino virou estrelinha. Que tal chocar um ovo novo?', action: 'egg' };
    }
    if (state.ending === 'angel' || state.ending === 'devil') {
      return { key: 'ending', text: 'O Dino cresceu e partiu em aventura! Quer começar outro?', action: 'egg' };
    }
    if (state.sick) return { key: 'sick', text: 'O Dino ficou doente e precisa de remédio.', need: 'sick' };
    if (!state.lightsOn && !isSleeping()) return { key: 'dark', text: 'O Dino já acordou. Acenda a luz.', need: 'light' };
    if (isSleeping()) {
      return state.lightsOn
        ? { key: 'sleep-light', text: 'O Dino dorme das 21h às 9h. Apague a luz.', need: 'light' }
        : { key: 'sleep', text: 'Zzz… O Dino dorme até as 9h. Volte de manhã!' };
    }
    if (welcomeBack && Date.now() < welcomeBack.until) {
      const h = welcomeBack.hours;
      const away = h >= 48 ? `${Math.round(h / 24)} dias` : `${h} h`;
      const need = state.food === 0 ? 'food' : state.drink === 0 ? 'drink' : undefined;
      return { key: 'welcome', text: `Depois de ${away}, o Dino sentiu sua falta!`, need };
    }
    if (state.food === 0) return { key: 'food0', text: 'O Dino está com fome. Escolha um prato.', need: 'food' };
    if (state.drink === 0) return { key: 'drink0', text: 'O Dino está com sede.', need: 'drink' };
    if (state.dirty) return { key: 'dirty', text: 'Hora do banho. O Dino fez sujeira.', need: 'dirty' };
    if (state.temperature > 30 && !state.acOn) return { key: 'hot', text: `Está calor (${Math.round(state.temperature)}°C)! Ligue o ar-condicionado.`, need: 'hot' };
    if (state.temperature < 20 && state.acOn) return { key: 'cold', text: `Está frio (${Math.round(state.temperature)}°C)! Desligue o ar-condicionado.`, need: 'cold' };
    if (state.temperature > 30 || state.temperature < 20) {
      return { key: 'climate', text: `O ar está ${state.acOn ? 'ligado' : 'desligado'}. A temperatura muda a cada hora.` };
    }
    if (state.mood === 0) return { key: 'sad', text: 'Ele está triste. Brinque de pedra, papel e tesoura!', need: 'sad' };
    return { key: 'ok', text: 'Tudo certo! Toque nos ícones da tela para cuidar do Dino.' };
  }

  function updateGuide() {
    const id = currentIcon();
    const g = uiMode === 'idle' && id && state.alive && !state.ending && !animation
      ? {key: 'selection', text: actionName(id) + ' · ENTER confirma. ESC volta.'}
      : guideState();
    const key = [g.key, g.text, state.food, state.drink, state.mood, state.temperature, uiMode].join('|');
    if (key === guideKey) return;
    guideKey = key;
    for (const column of lcd.querySelectorAll('.lcd-icons')) {
      column.disabled = !state.initialized || !!animation || !state.alive || !!state.ending || uiMode === 'clock_set';
    }
    guideText.textContent = g.text;
    care.hidden = !state.initialized || !state.alive || !!state.ending || !['idle', 'animation'].includes(uiMode);
    if (!care.hidden) {
      const levels = [[state.food, 8], [state.drink, 4], [state.mood, 5], [state.temperature, 0]];
      careButtons.forEach((button, i) => {
        const [value, max] = levels[i];
        button.disabled = !!animation;
        button.style.setProperty('--level', (max ? value / max * 100 : 100) + '%');
        button.querySelector('small').textContent = max ? `${i === 2 ? 'Humor ' : ''}${value}/${max}` : `${Math.round(value)} °C`;
      });
    }
    guideAction.hidden = !g.action && !g.need;
    if (g.need) guideAction.textContent = ({ light: state.lightsOn ? 'Apagar a luz' : 'Acender a luz', sick: 'Dar remédio', food: 'Ver pratos', drink: 'Dar água', dirty: 'Dar banho', hot: 'Ajustar o ar', cold: 'Ajustar o ar', sad: 'Brincar' })[g.need];
    if (g.action === 'start') guideAction.textContent = 'Chocar às 12h';
    if (g.action === 'now') guideAction.textContent = 'Usar hora local';
    if (g.action === 'egg') guideAction.textContent = 'Chocar ovo novo';
    guideAction.dataset.action = g.action || g.need || '';
    const needIcon = g.need === 'light' ? 'light' : NEED_ICON[g.need];
    for (const id of ALL_ICONS) iconElements[id].classList.toggle('needs', id === needIcon);
  }

  guideAction.addEventListener('click', () => {
    audioUnlocked = true;
    if (guideAction.dataset.action === 'start') {
      clockHour = 12;
      clockMinute = 0;
      applyClock();
    } else if (guideAction.dataset.action === 'now') {
      applyClock(true);
    } else if (guideAction.dataset.action === 'egg') {
      resetDevice();
    } else {
      const need = guideAction.dataset.action;
      chooseIcon(NEED_ICON[need] || need);
    }
    refreshDisplay();
  });

  let cachedInk = '#17231b';
  function syncInkColor() {
    cachedInk = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#17231b';
  }
  syncInkColor();
  if (window.LabTheme) {
    LabTheme.onChange(syncInkColor);
  } else {
    new MutationObserver(syncInkColor).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style', 'class']
    });
  }

  function pixel(x, y, width = 1, height = 1) {
    const pxX = Math.round(x * CELL);
    const pxY = Math.round(y * CELL);
    const pxW = Math.round(width * CELL);
    const pxH = Math.round(height * CELL);
    const shadowOffset = Math.max(0.9, CELL * 0.15);
    ctx.fillStyle = 'rgba(17, 29, 19, 0.16)';
    ctx.fillRect(pxX + shadowOffset, pxY + shadowOffset, pxW, pxH);
    ctx.fillStyle = cachedInk;
    ctx.fillRect(pxX, pxY, pxW, pxH);
  }

  function drawDirt() {
    // Classic pixel-art dirt/poop coil in bottom-right corner (up to x: 38, y: 20..22)
    const baseX = 31;
    const baseY = 18;
    pixel(baseX + 2, baseY, 2, 1);
    pixel(baseX + 1, baseY + 1, 4, 1);
    pixel(baseX, baseY + 2, 6, 1);
    pixel(baseX, baseY + 3, 6, 1);
    // Animated stink waves rising above
    const waveShift = frame % 2;
    pixel(baseX + 1 + waveShift, baseY - 2, 1, 1);
    pixel(baseX + 2 - waveShift, baseY - 3, 1, 1);
    pixel(baseX + 4 + waveShift, baseY - 2, 1, 1);
    pixel(baseX + 5 - waveShift, baseY - 4, 1, 1);
  }

  function drawMatrix(matrix, x, y, flip = false) {
    const width = Math.max(...matrix.map((line) => line.length));
    matrix.forEach((line, row) => {
      for (let column = 0; column < line.length; column += 1) {
        if (line[column] !== '#') continue;
        pixel(x + (flip ? width - column - 1 : column), y + row);
      }
    });
  }

  function matrixSize(matrix) {
    return { width: Math.max(...matrix.map((line) => line.length)), height: matrix.length };
  }

  function drawCentered(matrix, centerX = GRID_W / 2, centerY = GRID_H / 2, flip = false) {
    const size = matrixSize(matrix);
    drawMatrix(matrix, Math.round(centerX - size.width / 2), Math.round(centerY - size.height / 2), flip);
  }

  function textWidth(text, scale = 1) {
    return Array.from(text).reduce((total, character, index) => {
      const glyph = FONT[character] || FONT[' '];
      return total + glyph[0].length * scale + (index < text.length - 1 ? scale : 0);
    }, 0);
  }

  function drawText(text, x, y, scale = 1, centered = false) {
    const value = String(text).toUpperCase();
    let cursor = centered ? x - Math.floor(textWidth(value, scale) / 2) : x;
    for (const character of value) {
      const glyph = FONT[character] || FONT[' '];
      glyph.forEach((line, row) => {
        for (let column = 0; column < line.length; column += 1) {
          if (line[column] === '1') pixel(cursor + column * scale, y + row * scale, scale, scale);
        }
      });
      cursor += glyph[0].length * scale + scale;
    }
  }

  function getDinoFrames() {
    if (state.stage < 2) return SPRITES.common[state.stage];
    return SPRITES[state.branch || 'pasta'][state.stage - 2];
  }

  function drawFace(profile, x, y, flip, mood) {
    const { face, offset, eye, mouth, width } = profile;
    const lips = mood === 'sad' ? FROWN : mood === 'bite' ? OPEN_MOUTH : SMILE;
    const stamp = (matrix, dx, dy) => {
      const start = flip ? width - dx - matrixSize(matrix).width : dx;
      drawMatrix(matrix, x + start, y + dy, flip);
    };
    stamp(face, offset, 0);
    stamp(EYES[mood] || EYES.awake, eye.x, eye.y);
    stamp(lips, mouth.x, mouth.y);
  }

  function drawDinoAt(x, floorY, flip, step, mood, profile = getDinoFrames()) {
    const body = profile.poses[step];
    const neckY = floorY - body.length;
    drawFace(profile, x, neckY - profile.face.length, flip, mood);
    const dx = flip ? profile.width - matrixSize(body).width : 0;
    drawMatrix(body, x + dx, neckY, flip);
  }

  function sparkle(x, y, bright) {
    pixel(x, y);
    if (bright) {
      pixel(x - 1, y); pixel(x + 1, y);
      pixel(x, y - 1); pixel(x, y + 1);
    }
  }

  function peeking(y) {
    const bob = frame % 2;
    drawFace(hatchling, 8 + bob, y, false, frame % 9 === 0 ? 'blink' : 'awake');
    drawMatrix(CRACK, 11, y + 9);
    sparkle(7, y + 6, bob);
    sparkle(30, y + 3, !bob);
  }

  function drawClock(setting = false) {
    const now = setting ? null : gameDate();
    const hour = setting ? clockHour : now.getHours();
    const minute = setting ? clockMinute : now.getMinutes();
    const display = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    if (uiMode === 'clock_wait') {
      peeking(0);
      drawText(display, GRID_W / 2, 13, 2, true);
      return;
    }
    drawText(display, GRID_W / 2, 7, 2, true);
    // O sublinhado pulsa no campo editável. Os números continuam legíveis.
    if (setting) pixel(clockField === 'hour' ? 2 : 22, 19, 14, 1 + frame % 2);
  }

  function drawMoodFace(level) {
    const eyeY = level <= 1 ? 7 : 6;
    pixel(10, 4, 18, 1); pixel(8, 5, 2, 2); pixel(28, 5, 2, 2);
    pixel(7, 7, 1, 10); pixel(30, 7, 1, 10); pixel(9, 17, 2, 2); pixel(27, 17, 2, 2); pixel(11, 19, 16, 1);
    if (level === 0) {
      pixel(12, eyeY, 1, 1); pixel(14, eyeY + 1, 1, 1); pixel(23, eyeY + 1, 1, 1); pixel(25, eyeY, 1, 1);
      pixel(14, 15, 1, 1); pixel(15, 14, 8, 1); pixel(23, 15, 1, 1);
    } else if (level === 1) {
      pixel(12, eyeY, 2, 1); pixel(24, eyeY, 2, 1); pixel(14, 14, 10, 1); pixel(13, 15, 1, 1); pixel(24, 15, 1, 1);
    } else if (level === 2) {
      pixel(12, eyeY, 2, 1); pixel(24, eyeY, 2, 1); pixel(14, 15, 10, 1);
    } else {
      pixel(12, eyeY, 2, 2); pixel(24, eyeY, 2, 2);
      const lift = level - 3;
      pixel(14 - lift, 13, 1, 1); pixel(15 - lift, 14, 8 + lift * 2, 1); pixel(23 + lift, 13, 1, 1);
    }
  }

  function drawPlates() {
    for (let index = 0; index < 4; index += 1) {
      const x = 8 + (index % 2) * 14;
      const y = 5 + Math.floor(index / 2) * 10;
      pixel(x, y + 5, 10, 1); pixel(x + 1, y + 6, 8, 1); pixel(x + 2, y + 7, 6, 1);
      const plateFill = clamp(state.food - index * 2, 0, 2);
      if (plateFill > 0) pixel(x + 3, y + 3, 4, 2);
      if (plateFill > 1) pixel(x + 2, y + 2, 6, 1);
    }
  }

  function drawGlasses() {
    for (let index = 0; index < 4; index += 1) {
      const x = 9 + (index % 2) * 13;
      const y = 4 + Math.floor(index / 2) * 10;
      pixel(x, y, 8, 1); pixel(x, y + 1, 1, 7); pixel(x + 7, y + 1, 1, 7); pixel(x + 1, y + 8, 6, 1);
      if (index < state.drink) pixel(x + 1, y + 3, 6, 5);
    }
  }

  function drawStats() {
    if (statsPage === 0) drawMoodFace(state.mood);
    if (statsPage === 1) {
      drawMatrix(BOOK, 5, 8);
      drawText(GRADES[state.education], 26, 7, 2, true);
    }
    if (statsPage === 2) {
      drawFace(getDinoFrames(), 1 - getDinoFrames().offset, 6, false, 'awake');
      drawText(`${state.weight}KG`, 28, 3, 1, true);
      drawText(String(displayDay()), 28, 11, 2, true);
    }
    if (statsPage === 3) drawPlates();
    if (statsPage === 4) drawGlasses();
    if (statsPage === 5) {
      drawText(`${Math.round(state.temperature)}C`, 20, 7, 2, true);
      pixel(3, 5, 1, 14); pixel(2, 18, 3, 3); pixel(4, 6, 2, 1);
      if (state.acOn) drawMatrix(SNOW, 30, 1);
    }
  }

  function drawFoodPicker() {
    const sprite = FOOD_SPRITES[FOODS[foodChoice].id];
    drawCentered(sprite, GRID_W / 2, GRID_H / 2);
    pixel(2, 11, 3, 1); pixel(2, 10, 1, 3);
    pixel(33, 11, 3, 1); pixel(35, 10, 1, 3);
    for (let index = 0; index < FOODS.length; index += 1) pixel(13 + index * 2, 22, index === foodChoice ? 2 : 1, 1);
  }

  function drawRps() {
    if (!rps) return;
    for (let index = 0; index < 5; index += 1) {
      pixel(4 + index * 6, 2, 4, 1);
      if (index < rps.dinoWins) pixel(5 + index * 6, 3, 2, 2);
    }
    if (rps.reveal) {
      drawMatrix(HANDS[rps.reveal.player], 3, 9);
      drawMatrix(HANDS[rps.reveal.dino], 25, 9, true);
      pixel(18, 11, 2, 7); pixel(15, 14, 8, 1);
    } else {
      drawMatrix(HANDS[RPS[rps.choice]], 3, 9);
      const dino = getDinoFrames();
      drawFace(dino, 36 - dino.width + dino.offset, 8, true, frame % 6 ? 'awake' : 'blink');
    }
  }

  function drawAnimation(progress) {
    const { type, data } = animation;
    const phase = Math.min(3, Math.floor(progress * 4));
    const step = phase % 2;
    const width = getDinoFrames().width;
    const centered = Math.round((GRID_W - width) / 2);

    if (type === 'hatch') {
      if (phase < 2) {
        drawMatrix(EGG, 11 + phase, 8);
        if (phase) drawMatrix(CRACK, 12, 14);
      } else if (phase === 2) {
        peeking(7);
        drawMatrix(EGG.slice(-3), 11, 19);
      } else {
        drawDinoAt(centered, 20, false, 1, 'happy');
        sparkle(5, 8, true); sparkle(32, 5, true);
      }
      return;
    }

    if (type === 'bath') {
      drawDinoAt(centered, 21 + step, false, 0, step ? 'happy' : 'blink');
      drawMatrix(BUBBLE, 2, 14 - phase * 3);
      drawMatrix(BUBBLE, 32, 12 - phase * 3);
      sparkle(4, 4 + phase * 3, step);
      sparkle(33, 18 - phase, !step);
      for (let x = 2; x < 36; x += 2) pixel(x, 21 + (x / 2 + step) % 2, 2);
      return;
    }

    // Reserva um lado do visor para os objetos, até nos estágios mais largos.
    const x = Math.floor((26 - width) / 2);
    const end = phase === 3;
    if (type === 'eat' || type === 'drink') {
      const mealX = 27;
      drawDinoAt(mealX - width - Math.abs(phase - 2), 22 - step, false,
        step, end ? 'happy' : step ? 'bite' : 'awake');
      if (type === 'drink') {
        pixel(29, 8, 1, 11); pixel(36, 8, 1, 11); pixel(30, 19, 6);
        if (!end) pixel(30, 12 + phase * 2, 6, 6 - phase * 2);
        pixel(26, 8, 5); pixel(31, 9, 1, 4);
      } else if (!end) {
        const bite = BITES[data.food.id];
        drawMatrix(bite.slice(phase * 2), mealX + 1, 14 - bite.length + phase * 2);
        if (phase) { pixel(28, 16); pixel(31, 18); }
      }
      if (end) sparkle(31, 5, true);
    } else if (type === 'study') {
      drawDinoAt(x, 22 + step, false, 0, end ? 'happy' : 'awake');
      drawMatrix(BOOK, 27, 13);
      pixel(step ? 28 : 34, 15, 2, 3);
      if (end) sparkle(32, 7, true);
    } else if (type === 'ac') {
      drawDinoAt(x, 22, false, step, 'awake');
      drawMatrix(data.on ? SNOW : SUN, 29, 4 + step);
      pixel(27 + step, 14, 6); pixel(29 - step, 17, 6);
    } else if (type === 'medicine') {
      drawDinoAt(x, 22 - step, false, 0, end ? 'happy' : 'sad');
      drawMatrix(AID, 28, 11 - 2 * phase);
      if (end) sparkle(32, 16, true);
    } else if (type === 'pet') {
      drawDinoAt(x, 22 - step, false, step, 'happy');
      drawMatrix(HEART, 28, 13 - 3 * phase);
      sparkle(34, 6 + phase * 3, step);
    } else if (type === 'refuse') {
      drawDinoAt(x + step, 22, true, 0, 'sad');
      for (let i = 0; i < 7; i++) {
        pixel(28 + i, 7 + i + step);
        if (i !== 3) pixel(34 - i, 7 + i + step);
      }
    }
  }

  function drawEnding() {
    const bob = frame % 2;
    if (!state.alive || state.ending === 'grave') {
      drawMatrix(MEMORIAL, 11, 8);
      drawMatrix(HEART, 16, 11);
      sparkle(7, 7, bob); sparkle(30, 5, !bob);
      return;
    }
    const angel = state.ending === 'angel';
    drawDinoAt(9, 22 - bob, false, bob, angel ? 'happy' : 'awake', hatchling);
    if (angel) {
      pixel(16, 1 - bob, 7); pixel(15, 2 - bob); pixel(23, 2 - bob); pixel(16, 3 - bob, 7);
    } else {
      drawMatrix(['#......#', '##....##', '###..###'], 15, 2 - bob);
    }
    drawMatrix(WINGS[bob], 4, 8 + bob * 3);
    drawMatrix(WINGS[bob], 26, 8 + bob * 3, true);
  }

  function render(timestamp, advance) {
    // Atualizar o LCD após uma tecla não deve acelerar a caminhada nem o piscar.
    if (advance) frame += 1;
    finishRpsReveal();
    updateGuide();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const screenOff = state.initialized && !state.lightsOn;
    lcd.classList.toggle('screen-off', screenOff);

    if (!screenOff || uiMode === 'clock_wait' || uiMode === 'clock_set') {
      ctx.drawImage(lcdGrid, 0, 0);
    }
    ctx.fillStyle = cachedInk;

    if (uiMode === 'clock_wait' || uiMode === 'clock_set') {
      lcd.classList.remove('screen-off');
      drawClock(true);
      return;
    }
    if (uiMode === 'clock') { drawClock(false); return; }
    if (uiMode === 'stats') { drawStats(); return; }
    if (uiMode === 'food') { drawFoodPicker(); return; }
    if (uiMode === 'rps') { drawRps(); return; }

    if (animation) {
      const progress = clamp((timestamp - animation.startedAt) / animation.duration, 0, 1);
      drawAnimation(progress);
      if (progress >= 1) finishAnimation();
      return;
    }

    if (!state.initialized) return;
    if (!state.alive || state.ending) {
      drawEnding();
      return;
    }
    if (screenOff) return;
    if (state.dirty) drawDirt();

    const width = getDinoFrames().width;
    const rest = Math.floor((28 - width) / 2);
    const bob = frame % 2;
    if (isSleeping()) {
      drawDinoAt(rest, 22 + bob, false, 0, 'blink');
      drawText('Z', 28, 7 - bob);
      drawText('Z', 33, 3 - bob);
      return;
    }

    const cold = state.temperature < 20;
    if (state.sick || cold || state.temperature > 30) {
      drawDinoAt(rest + (cold ? bob : 0), 22, false, 0, 'sad');
      drawMatrix(state.sick ? AID : cold ? SNOW : SUN, 29, 4 + bob);
      return;
    }

    // Há espaço para mudar de direção mesmo se crescer ao acordar ou
    // surgir sujeira no canto. Alterna passos, uma pausa e uma piscada.
    const right = (state.dirty ? 29 : 36) - width;
    const moving = frame % 10 < 7;
    if (advance && moving) walkX += walkDirection;
    walkX = clamp(walkX, 2, right);
    if (walkX >= right) walkDirection = -1;
    if (walkX <= 2) walkDirection = 1;
    const pose = moving ? bob : 0;
    const mood = frame % 10 === 8 ? 'blink' : state.mood === 0 ? 'sad' : 'awake';
    drawDinoAt(walkX, 22 - pose, walkDirection < 0, pose, mood);
  }

  updateSoundLabel();
  updateIconSelection();
  const syncPet = () => {
    catchUp();
    markSickSeen();
    maybeAlert();
  };
  syncPet();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { syncPet(); refreshDisplay(); }
    else { cancelAll(); saveState(); }
  });
  window.addEventListener('pagehide', saveState);
  function refreshDisplay() {
    render(performance.now(), false);
  }
  function tickDisplay() {
    render(performance.now(), true);
  }
  tickDisplay();
  if (window.LabRuntime) {
    LabRuntime.createInterval(tickDisplay, 430).start();
    LabRuntime.createInterval(syncPet, 30 * 1000).start();
  } else {
    setInterval(() => { if (!document.hidden) tickDisplay(); }, 430);
    setInterval(() => {
      if (document.hidden) return;
      syncPet();
    }, 30 * 1000);
  }
})();
