import { sinkKey } from './carcaca.js?v=2';
import { prepareRotation, rotateShell } from './giro.js';

(() => {
  'use strict';

  // Identificador histórico, mantido para recuperar partidas existentes.
  const STORAGE_KEY = 'dinkie-dino-researched-v1';
  const HOUR_MS = 60 * 60 * 1000;
  const ALERT_REPEAT_MS = 4 * 60 * 1000;
  const IDEAL_TEMP = 25;
  const GRID_W = 19;
  const GRID_H = 16;
  const CELL = 12;

  const LEFT_ICONS = ['drink', 'food', 'light', 'discipline', 'stats'];
  const RIGHT_ICONS = ['play', 'study', 'bath', 'ac', 'medicine'];
  const ALL_ICONS = LEFT_ICONS.concat(RIGHT_ICONS);
  const GRADES = ['E+', 'D+', 'C+', 'B+', 'A+'];
  const RPS = ['rock', 'scissors', 'paper'];
  // O primeiro dia é o do nascimento. Cada número marca a estreia da nova fase.
  const STAGE_DAYS = [1, 2, 3, 5, 7, 9];
  const FAREWELL_DAY = 13;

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

  // Pinagem de referência do LCD (19 colunas e dois blocos de 8 linhas)
  // https://forum.arduino.cc/uploads/short-url/9Q8pZjRlsISJWYAA7sgeOB9zamj.pdf
  // Desenhos próprios na matriz física de 19 × 16. Cada # é um segmento,
  // @ recebe o olho. A boca mede 3 × 2, de frente (m) ou perfil (s).
  function dino(head, rest, step) {
    const top = rows(head);
    const poses = [rows(rest), rows(step)];
    const width = Math.max(...[...top, ...poses.flat()].map(line => line.length));
    return { top, poses, width };
  }

  // Dias 1 e 2. O filhote se desloca aos pulinhos, ainda sem patas.
  const hatchling = dino(`
    ....###....
    ..##...##..
    .#.......#.
    #.@....@..#
    #.........#
    #.........#
    #...m.....#
    #.........#
  `, `
    .##.....##.
    ...#####...
  `, `
    .#.......#.
    ..#######..
  `);
  const baby = dino(`
    .....#.#....
    ...######...
    ..#......#..
    .#........#.
    .#.@....@.#.
    #..........#
    #..........#
    #....m.....#
    #..........#
  `, `
    .#..#.....#.
    ..##....##..
    ....####....
  `, `
    #..#......#.
    .##......#..
    ...######...
  `);

  // Dia 3, a primeira cauda. Nos dias 5, 7 e 9 crescem patas, crista e focinho.
  const tail = [`
    #.#.....#.
    .#...#...#
    ..#.....#.
    ...#####..
  `, `
    ..#.....#.
    ##...#...#
    .#......#.
    ..######..
  `];
  const steps = [`
    #.#....#.#
    .#..#....#
    ..#.....#.
    ...#.###..
    ...##..##.
  `, `
    ..#....#.#
    ##..#....#
    .#......#.
    ..###.#.##
    .....##...
  `];

  const SPRITES = {
    common: [hatchling, baby],
    // Crista dentada e duas patinhas curtas na frente.
    meat: [
      dino(`
        .....#.#...
        ....#####..
        ...#.....#.
        ..#.@.....#
        ..#...s...#
        ..#.......#
        ..#.......#
      `, ...tail),
      dino(`
        ....#.#.#...
        ....######..
        ...#......#.
        ...#.@.....#
        ...#...s...#
        ..#........#
        ..#........#
        ..#....####.
      `, ...steps),
      dino(`
        ...#.#.#.#...
        ...#######...
        ..#.......##.
        ..#..@......#
        ...#....s...#
        ..#.........#
        ..#.........#
        ..#....#####.
      `, `
        .#.#....#.#..
        #.#..#..##...
        .#....#..#...
        ..#.....#....
        ...#.###.#...
        ...###.###...
      `, `
        .#.#....#.#..
        ..#..#...##..
        ##....#..#...
        .##.....#....
        ...###.#.##..
        .....###.....
      `),
      dino(`
        ...#.#.#.#...
        ..#########..
        ..#........#.
        .##..@......#
        ..#.....s...#
        .##.........#
        ..#.........#
        .#.....#####.
        ..#.#....#...
      `, `
        #.#....#.##..
        .#..#..##....
        .#...#...#...
        ..##....#....
        ....#.##.#...
        ....###.###..
      `, `
        ..#....#..#..
        ##..#...##...
        .#...#...#...
        ..##.....##..
        ....##.#.##..
        ......##.....
      `)
    ],
    // O broto cresce em duas folhas e o pescoço fica longo.
    vegetable: [
      dino(`
        ....##..#..
        ......##...
        ....#####..
        ...#.....#.
        ..#.@.....#
        ..#...s...#
        ..#.......#
        ..#.......#
      `, ...tail),
      dino(`
        ....##..##..
        ......##....
        .....#####..
        ....#.....#.
        ...#.@.....#
        ...#...s...#
        ...#.......#
        ...#......#.
        ..#....####.
      `, ...steps),
      dino(`
        .....##...##.
        .......###...
        ......#####..
        .....#.....#.
        ....#.@.....#
        ....#...s...#
        .....#......#
        .....#......#
        ...##...####.
      `, `
        #.#..#..#....
        .#.......#...
        .#..#..#.#...
        ..#.....#....
        ..#.####.#...
        ..##....##...
      `, `
        ..#..#..#....
        ##.......#...
        .#..#..#.#...
        ..#.....#....
        .##.###.##...
        ...##.##.....
      `),
      dino(`
        .....##...###
        ......####...
        ......#####..
        .....#.....#.
        ....#.@.....#
        ....#...s...#
        .....#......#
        .....#......#
        .....#..####.
        ....##..#....
      `, `
        #.##.#...#...
        .#.....#..#..
        .#..#.....#..
        ..#.####.##..
        ..###..###...
      `, `
        ..##.#...#...
        ##.....#..#..
        .#..#.....#..
        .##.###.#.#..
        ...##.##..#..
      `)
    ],
    // Gola em leque, chifre no nariz e uma clava na ponta da cauda.
    pasta: [
      dino(`
        ...##..##..
        ..#..##..#.
        ..#......#.
        ..#.@....##
        .#....s...#
        ..#.......#
        ..#.......#
      `, ...tail),
      dino(`
        ...##..##...
        ..#..##..#..
        ..#......#..
        ...#.@...##.
        ..#....s...#
        ..#........#
        ..#........#
        ..#....####.
      `, ...steps),
      dino(`
        ...##.##.##..
        ..#..#..#..#.
        ..#.......#..
        ...#..@...#.#
        ..#.....s...#
        ..#.........#
        ..#.........#
        ..#.....####.
      `, `
        ##.#....#....
        ##...#...#...
        .#.......#...
        ..#.....#....
        ..#.####.#...
        ..###..###...
      `, `
        ...#....#....
        ##...#...#...
        ##.......#...
        .##.....#....
        .##.###.##...
        ...##.##.....
      `),
      dino(`
        ...##.##.##..
        ..#..#..#..#.
        .#..#...#..#.
        ..#.......#..
        ..#...@..##.#
        .#......s...#
        ..#.........#
        ..#.........#
        .#......####.
      `, `
        ##.#.....#...
        ##...#....#..
        .#........#..
        ..#..#...#...
        ..#.#####.#..
        ..###...###..
      `, `
        ...#.....#...
        ##...#....#..
        ##........#..
        .##..#...#...
        .##.####.##..
        ...##..##....
      `)
    ]
  };

  const EYES = {
    wide: ['##', '##'],
    awake: ['.#', '##'],
    happy: ['##', '..'],
    blink: ['..', '##'],
    sad: ['#.', '.#']
  };
  const SMILE = ['#.#', '.#.'];
  const SIDE_SMILE = ['..#', '##.'];
  const FROWN = ['.#.', '#.#'];
  const OPEN_MOUTH = ['###', '###'];
  const HEART = ['.#.#.', '#####', '.###.', '..#..'];
  const SUN = ['#...#', '..#..', '.###.', '..#..', '#...#'];
  const SNOW = ['#.#.#', '.###.', '#####', '.###.', '#.#.#'];
  const AID = ['..#..', '..#..', '#####', '..#..', '..#..'];
  const BOOK = ['##.##', '#.#.#', '#.#.#', '##.##', '..#..'];
  const BUBBLE = ['.#.', '#.#', '.#.'];
  const WINGS = [
    ['#...', '###.', '#..#', '.##.', '..##'],
    ['..##', '.#.#', '#.#.', '##..']
  ];
  const EGG = rows(`
    ....###....
    ...#...#...
    ..#.....#..
    .#..##...#.
    .#..##...#.
    #.........#
    #.........#
    #......#..#
    #..#......#
    .#.......#.
    ..##...##..
    ....###....
  `);
  const PEEK = rows(`
    ......##.....
    .....####....
    ...##....##..
    ..#........#.
    .#.@.....@..#
    #...........#
    #...........#
    #....m......#
    .#.........#.
  `);
  const SHELL = rows(`
    #...#...#...#
    ##.#.#.#.#.##
    #.#...#...#.#
    .#.......#.#.
    ..##.....##..
    ....#####....
  `);
  const MEMORIAL = rows(`
    ...#####...
    ..#.....#..
    .#.......#.
    .#.......#.
    .#.......#.
    .#.......#.
    .#.......#.
    .#.......#.
    .#.......#.
    ###########
    #.........#
    ###########
  `);

  // No cardápio cada prato ocupa até 11 colunas. Ao comer,
  // a miniatura de cinco colunas cabe até ao lado do adulto.
  const BITES = {
    burger: ['.###.', '#...#', '#####', '.###.'],
    chicken: ['.##..', '####.', '###..', '...#.', '....#'],
    noodles: ['.#.#.', '#.#..', '#####', '#...#', '.###.'],
    icecream: ['.###.', '#####', '.#.#.', '..#..'],
    carrot: ['#.#.#', '.###.', '.###.', '..#..'],
    apple: ['..##.', '##.##', '#####', '.###.']
  };
  const FOOD_SPRITES = {
    burger: rows(`
      ...#####...
      .##.....##.
      .#..#.#..#.
      #.#......##
      ###########
      #...#.....#
      ###########
      .#.......#.
      ..#######..
    `),
    chicken: rows(`
      ..####.....
      .#....#....
      #..#...#...
      #.#....#...
      #......#...
      .#....#.##.
      ..####.#..#
      .......#.#.
      ........#..
    `),
    noodles: rows(`
      ...#..#....
      ..#..#.....
      ...#..#....
      ...........
      ###########
      .#.......#.
      .#..#.#..#.
      ..#.....#..
      ...#####...
      ....###....
    `),
    icecream: rows(`
      ...###...
      ..#...#..
      .#.#...#.
      #.......#
      #########
      .#.....#.
      ..#.#.#..
      ..##.##..
      ...#.#...
      ....#....
    `),
    carrot: rows(`
      ......#..#
      .....##.#.
      ......##.#
      ....##..##
      ...#..#...
      ..#....#..
      ..##..#...
      .#...#....
      .#..#.....
      #.##......
      ##........
    `),
    apple: rows(`
      .....#.###.
      .....####..
      .....#.....
      ..###.###..
      .#.......#.
      #..#......#
      #.#.......#
      #.........#
      .#.......#.
      ..###.###..
    `)
  };

  // Cada tigela do LCD vale duas porções. O sorvete só melhora o humor.
  const FOODS = [
    { id: 'burger', group: 'meat', portions: 1 },
    { id: 'chicken', group: 'meat', portions: 2 },
    { id: 'noodles', group: 'pasta', portions: 1 },
    { id: 'icecream', group: 'treat', portions: 0 },
    { id: 'carrot', group: 'vegetable', portions: 2 },
    { id: 'apple', group: 'vegetable', portions: 1 }
  ];

  const HANDS = {
    rock: ['..####.', '.#..#.#', '#....##', '#.....#', '#....##', '.#####.'],
    scissors: ['..#...#', '..#..#.', '...##..', '#######', '#....#.', '#...##.', '.###...'],
    paper: ['..#.#..', '.#####.', '.#####.', '.#####.', '######.', '.#####.', '..###..']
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
      wakeCount: 1,
      endingWake: null,
      seed: Math.floor(Date.now() % 2147483647)
    };
  }

  const saveStatus = document.getElementById('saveStatus');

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
      initial.stage = clamp(initial.stage, 0, STAGE_DAYS.length - 1);
      // Partidas antigas começavam no dia zero e podiam acumular manhãs
      // à espera de 15 kg. Conserve a fase sem cobrar esses dias de uma vez.
      if (!initial.ending) {
        const next = STAGE_DAYS[initial.stage + 1] ?? FAREWELL_DAY;
        initial.wakeCount = clamp(initial.wakeCount, STAGE_DAYS[initial.stage], next - 1);
      }
      initial.weight = clamp(initial.weight, 1, 99);
      initial.temperature = clamp(initial.temperature, 10, 40);
      initial.food = clamp(initial.food, 0, 8);
      initial.drink = clamp(initial.drink, 0, 4);
      initial.mood = clamp(initial.mood, 0, 5);
      initial.education = clamp(initial.education, 0, GRADES.length - 1);
    } catch (error) {
      if (!(error instanceof SyntaxError)) saveStatus.hidden = false;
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
      gridContext.fillRect(x * CELL, y * CELL, CELL - 1, CELL - 1);
    }
  }
  let walkX = 4;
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
      saveStatus.hidden = true;
    } catch (error) {
      saveStatus.hidden = false;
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
    return state.ending ? FAREWELL_DAY : state.wakeCount;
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

  function tone(frequency, duration = 0.055, delay = 0, volume = 0.018) {
    const audio = ensureAudio();
    if (!audio) return;
    const start = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.002);
    gain.gain.setValueAtTime(volume, start + duration - 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.01);
  }

  // Bipe curto do piezo. Na gravação de André Vieira (youtu.be/uu73JD_NgrQ)
  // há picos em ~4 e ~12 kHz por cerca de 60 ms. A onda quadrada já inclui
  // o terceiro harmônico. Os avisos e as melodias são interpretações.
  const keyBeep = () => tone(4000, 0.06);
  const sound = {
    key: keyBeep,
    enter: keyBeep,
    cancel: keyBeep,
    alert: () => { tone(4000, 0.075); tone(4000, 0.075, 0.16); },
    happy: () => { [2000, 2520, 3000, 4000].forEach((note, index) => tone(note, 0.065, index * 0.08)); },
    sad: () => { tone(3170, 0.09); tone(2000, 0.14, 0.1); },
    death: () => { [2000, 1585, 1335, 1000].forEach((note, index) => tone(note, 0.18, index * 0.2)); }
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

  function growOnWaking(index) {
    // Uma doença ainda não vista com os dois medidores vazios interrompe
    // o crescimento. A ausência não pode consumir a vida toda antes do remédio.
    if (state.sick && state.sickSeenAt === null && !state.food && !state.drink) return;
    state.wakeCount += 1;
    if (state.wakeCount === FAREWELL_DAY) {
      state.ending = randomAt(index + 71) < 0.5 ? 'angel' : 'devil';
      state.endingWake = state.wakeCount;
      state.careGood += 1;
    } else if (state.wakeCount === STAGE_DAYS[state.stage + 1]) {
      state.stage += 1;
      // A dieta dos dois primeiros dias define a espécie ao acordar no terceiro.
      if (state.stage === 2 && !state.branch) state.branch = chooseBranch();
    } else return;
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

    // Com água e comida completas, ganha 1 kg a cada hora acordado.
    // A primeira refeição é consumida às 10h e a última às 20h.
    if (hour >= 9 && hour < 21 && state.food === 8 && state.drink === 4) {
      state.weight = clamp(state.weight + 1, 1, 99);
    }
    if (hour === 9) {
      state.lightsOn = true;
      growOnWaking(index);
    } else if (hour >= 10 && hour < 21) {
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
    // O tricerátops também aceita frutas e legumes. Todos comem macarrão.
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
    state.food = clamp(state.food + food.portions, 0, 8);
    if (food.group === 'treat') state.mood = clamp(state.mood + 1, 0, 5);
    else if (!state.branch) {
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
    shell.focus({ preventScroll: true });
    audioUnlocked = true;
    ensureAudio();
    element.classList.add('pressed');
    sinkKey(element);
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
        sinkKey(element);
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
  function turnDevice(reversed) {
    cancelAll();
    if (face.inert !== reversed) rotateShell(shell, reversed);
    shell.classList.toggle('flipped', reversed);
    face.inert = reversed;
    back.inert = !reversed;
    document.getElementById('guide').hidden = reversed;
    document.getElementById('backGuide').hidden = !reversed;
    flip.setAttribute('aria-pressed', String(reversed));
    flip.querySelector('span').textContent = reversed ? 'Voltar' : 'Virar';
    if (!reversed) refreshDisplay();
  }

  // Inicia o contexto gráfico quando o usuário chega ao controle de giro.
  flip.addEventListener('pointerenter', () => prepareRotation(shell), { once: true });
  flip.addEventListener('focus', () => prepareRotation(shell), { once: true });
  flip.addEventListener('click', () => turnDevice(back.inert));
  document.getElementById('soundToggle').addEventListener('click', toggleSound);
  document.getElementById('openManual').addEventListener('click', () => {
    cancelAll();
    document.getElementById('manual').showModal();
  });

  const stage = shell.parentElement;
  const sizeToggle = document.getElementById('sizeToggle');
  function setSize(small) {
    document.body.classList.toggle('original-size', small);
    sizeToggle.setAttribute('aria-pressed', String(small));
    sizeToggle.querySelector('span').textContent = small ? 'Ampliar' : '1:1';
    sizeToggle.title = small ? 'Ampliar chaveiro' : 'Tamanho aproximado do original';
  }
  try { setSize(localStorage.getItem('dinokun:escala') === '1:1'); }
  catch { /* A escala continua disponível nesta sessão. */ }
  sizeToggle.addEventListener('click', () => {
    const small = !document.body.classList.contains('original-size');
    setSize(small);
    try { localStorage.setItem('dinokun:escala', small ? '1:1' : 'auto'); }
    catch { saveStatus.hidden = false; }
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

  function showPet() {
    cancelAll();
    welcomeBack = null;
    walkX = 4;
    walkDirection = 1;
    uiMode = state.initialized ? 'idle' : 'clock_wait';
    selectedSide = null;
    selectedIndex = -1;
    clockHour = 12;
    clockMinute = 0;
    clockField = 'hour';
    animation = null;
    rps = null;
    updateIconSelection();
    updateSoundLabel();
  }

  // Outra aba pode ter alimentado o mesmo Dino, trocado o som ou reiniciado
  // o aparelho. Antes do próximo comando, passe a usar a partida mais recente.
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    const latest = loadState();
    const snapshot = JSON.stringify(latest);
    if (snapshot === lastSave) return;
    state = latest;
    lastSave = snapshot;
    confirmReset.close();
    menu.close();
    showPet();
    refreshDisplay();
  });

  function resetDevice() {
    state = { ...freshState(), soundOn: state.soundOn };
    showPet();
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
    shell.focus({ preventScroll: true });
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

  // Uma célula física por ponto, sem ampliar letras nem deslocar meios tons.
  function pixel(x, y, width = 1, height = 1) {
    for (let row = y; row < y + height; row++) {
      for (let col = x; col < x + width; col++) {
        ctx.fillRect(col * CELL, row * CELL, CELL - 1, CELL - 1);
      }
    }
  }

  function drawMatrix(matrix, x, y, flip = false, width = matrix[0].length, mood = 'awake', dot = pixel) {
    matrix.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) {
        const mark = line[col];
        if (mark === '.') continue;
        const px = x + (flip ? width - 1 - col : col);
        if (mark === '#') dot(px, y + row);
        if (mark === '@') drawMatrix(EYES[mood] || EYES.awake, px - Number(flip), y + row, flip, 2, mood, dot);
        if (mark === 'm' || mark === 's') {
          const smile = mark === 's' ? SIDE_SMILE : SMILE;
          const lips = mood === 'sad' ? FROWN : mood === 'bite' ? OPEN_MOUTH : smile;
          drawMatrix(lips, px - (flip ? 2 : 0), y + row, flip, 3, mood, dot);
        }
      }
    });
  }

  // A fonte de 3 × 5 deixa um intervalo de uma coluna entre dígitos.
  // Com o separador de um ponto, HH:MM ocupa 17 das 19 colunas.
  function drawText(text, y, center = 9) {
    const glyphs = Array.from(text, char => FONT[char]);
    const width = glyphs.reduce((sum, glyph) => sum + glyph[0].length + 1, -1);
    let x = center - Math.floor(width / 2);
    for (const glyph of glyphs) {
      glyph.forEach((line, row) => {
        for (let col = 0; col < line.length; col++) {
          if (line[col] === '1') pixel(x + col, y + row);
        }
      });
      x += glyph[0].length + 1;
    }
  }

  function getDinoFrames() {
    if (state.stage < 2) return SPRITES.common[state.stage];
    return SPRITES[state.branch || 'pasta'][state.stage - 2];
  }

  function drawDinoAt(x, floorY, flip, step, mood, profile = getDinoFrames()) {
    const base = profile.poses[step];
    const waist = floorY - base.length;
    const young = profile === hatchling || profile === baby;
    const expression = young && mood === 'awake' ? 'wide' : mood;
    drawMatrix(profile.top, x, waist - profile.top.length, flip, profile.width, expression);
    drawMatrix(base, x, waist, flip, profile.width);
  }

  // A cartela no manual usa as mesmas poses do LCD sem avançar a partida.
  document.getElementById('growth').addEventListener('toggle', event => {
    const chart = event.target.querySelector('.growth-chart');
    for (const [branch, name, meals] of [
      ['meat', 'Tiranossauro', 'Hambúrguer ou frango'],
      ['vegetable', 'Brontossauro', 'Cenoura ou maçã'],
      ['pasta', 'Tricerátops', 'Macarrão']
    ]) {
      const heading = document.createElement('h3');
      const food = document.createElement('span');
      food.textContent = meals;
      heading.append(name, food);
      chart.append(heading);
      [...SPRITES.common, ...SPRITES[branch]].forEach(({ top, poses, width }, i) => {
        const frame = document.createElement('figure');
        const label = document.createElement('figcaption');
        label.textContent = 'Dia ' + STAGE_DAYS[i];
        const image = document.createElement('canvas');
        image.width = GRID_W;
        image.height = GRID_H;
        const ink = image.getContext('2d');
        ink.fillStyle = '#1b3359';
        const sprite = top.concat(poses[0]);
        drawMatrix(sprite, Math.floor((GRID_W - width) / 2), GRID_H - sprite.length,
          false, width, 'awake', (x, y) => ink.fillRect(x, y, 1, 1));
        frame.append(image, label);
        chart.append(frame);
      });
    }
  }, { once: true });

  function sparkle(x, y, bright) {
    pixel(x, y);
    if (bright) {
      pixel(x - 1, y); pixel(x + 1, y);
      pixel(x, y - 1); pixel(x, y + 1);
    }
  }

  function peeking() {
    const bob = Math.floor(frame / 2) % 2;
    const eyes = frame % 10 === 0 ? 'blink' : frame % 5 ? 'wide' : 'awake';
    drawMatrix(PEEK, 2, bob, false, 13, eyes);
    if (!bob) { pixel(3, 9); pixel(13, 9); }
    drawMatrix(SHELL, 2, 10);
    drawMatrix(HEART, 14, 1 - bob);
    sparkle(1, 2, !bob);
    sparkle(17, 10, bob);
  }

  function drawClock(setting = false) {
    const now = setting ? null : gameDate();
    const hour = setting ? clockHour : now.getHours();
    const minute = setting ? clockMinute : now.getMinutes();
    drawText(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, 5);
    // Só o sublinhado pulsa. Todos os algarismos seguem acesos durante o ajuste.
    if (setting) pixel(clockField === 'hour' ? 1 : 11, 11, 7, 1 + frame % 2);
  }

  function drawMoodFace(level) {
    drawMatrix(['...#####...', '.##.....##.', '#.........#', '#.@....@..#', '#.........#',
      '#...m.....#', '.#.......#.', '..#######..'], 4, 1, false, 11,
      level < 2 ? 'sad' : level === 5 ? 'happy' : 'awake');
    for (let i = 0; i < 5; i++) {
      pixel(3 + i * 3, 13, 2);
      if (i < level) pixel(3 + i * 3, 11, 2, 2);
    }
  }

  function drawPlates() {
    for (let i = 0; i < 4; i++) {
      const x = 1 + i % 2 * 10;
      const y = 1 + Math.floor(i / 2) * 8;
      drawMatrix(['#######', '.#...#.', '..###..'], x, y + 3);
      const fill = state.food - i * 2;
      if (fill > 0) pixel(x + 2, y + 2, 3);
      if (fill > 1) { pixel(x + 1, y + 1, 5); pixel(x + 2, y, 3); }
    }
  }

  function drawGlasses() {
    for (let i = 0; i < 4; i++) {
      const x = 2 + i % 2 * 10;
      const y = 1 + Math.floor(i / 2) * 8;
      pixel(x, y, 1, 5); pixel(x + 4, y, 1, 5); pixel(x + 1, y + 5, 3);
      if (i < state.drink) pixel(x + 1, y + 2, 3, 3);
    }
  }

  function drawStats() {
    if (statsPage === 0) drawMoodFace(state.mood);
    if (statsPage === 1) {
      drawMatrix(['###.###', '#..#..#', '#..#..#', '#..#..#', '#..#..#', '###.###', '...#...'], 1, 4);
      drawText(GRADES[state.education], 5, 14);
    }
    if (statsPage === 2) {
      drawText(`${state.weight}KG`, 2);
      drawText(`${displayDay()}D`, 9);
    }
    if (statsPage === 3) drawPlates();
    if (statsPage === 4) drawGlasses();
    if (statsPage === 5) {
      drawText(`${Math.round(state.temperature)}C`, 7, 12);
      pixel(3, 3, 1, 8); pixel(2, 11, 3, 3); pixel(5, 4); pixel(5, 7);
      if (state.acOn) drawMatrix(SNOW, 10, 0);
    }
  }

  function drawFoodPicker() {
    const dish = FOOD_SPRITES[FOODS[foodChoice].id];
    drawMatrix(dish, Math.floor((GRID_W - dish[0].length) / 2), Math.floor((13 - dish.length) / 2));
    const arrow = ['.#', '#.', '.#'];
    drawMatrix(arrow, 0, 5);
    drawMatrix(arrow, 17, 5, true);
    for (let i = 0; i < FOODS.length; i++) {
      pixel(2 + i * 3, 14);
      if (i === foodChoice) pixel(1 + i * 3, 13, 3);
    }
  }

  function drawRps() {
    if (!rps) return;
    drawText(`${rps.playerWins}:${rps.dinoWins}`, 0);
    if (rps.reveal) {
      drawMatrix(HANDS[rps.reveal.player], 1, 7);
      drawMatrix(HANDS[rps.reveal.dino], 11, 7, true);
    } else {
      drawMatrix(HANDS[RPS[rps.choice]], 1, 7);
      drawMatrix(['.####..', '#....#.', '#.@..##', '#.....#', '#..#..#', '.#..##.', '..##...'],
        11, 7, true, 7, frame % 7 ? 'awake' : 'blink');
    }
  }

  function drawAnimation(progress) {
    const { type, data } = animation;
    const phase = Math.min(3, Math.floor(progress * 4));
    const step = phase % 2;
    const width = getDinoFrames().width;
    const centered = Math.floor((GRID_W - width) / 2);
    const end = phase === 3;
    if (type === 'hatch') {
      if (phase < 2) {
        drawMatrix(EGG, 4 + phase, 2);
        if (phase) drawMatrix(['#...#...#', '.#.#.#.#.', '..#...#..'], 6, 6);
      } else if (phase === 2) {
        peeking();
      } else {
        drawDinoAt(4, 13, false, 1, 'happy', hatchling);
        sparkle(1, 6, true); sparkle(17, 4, true);
      }
      return;
    }

    if (type === 'bath') {
      drawDinoAt(centered, 15 + step, false, 0, step ? 'happy' : 'blink');
      drawMatrix(BUBBLE, 0, 10 - phase * 3);
      drawMatrix(BUBBLE, 16, 7 - phase * 2);
      return;
    }

    // O adulto ocupa no máximo 13 colunas. Uma coluna livre o separa
    // das cinco destinadas a objetos, símbolos e refeições.
    const x = 13 - width;
    if (type === 'eat' || type === 'drink') {
      drawDinoAt(x, 15 + step, false, step, end ? 'happy' : step ? 'bite' : 'awake');
      if (end) {
        sparkle(16, 5, true);
      } else if (type === 'drink') {
        pixel(14, 6, 1, 6); pixel(18, 6, 1, 6); pixel(15, 12, 3);
        pixel(15, 7 + phase * 2, 3, 5 - phase * 2);
        pixel(13, 4, 4); pixel(16, 5, 1, 2);
      } else {
        const bite = BITES[data.food.id];
        drawMatrix(bite.slice(phase), 14, 10 - bite.length + phase);
        if (phase) pixel(15 + phase, 11 + phase);
      }
    } else if (type === 'study') {
      drawDinoAt(x, 15 + step, false, 0, end ? 'happy' : 'awake');
      drawMatrix(BOOK, 14, 9);
      pixel(step ? 15 : 17, 11);
      if (end) sparkle(16, 5, true);
    } else if (type === 'ac') {
      drawDinoAt(x, 15, false, step, 'awake');
      drawMatrix(data.on ? SNOW : SUN, 14, 2 + step);
      pixel(14 + step, 10, 4); pixel(15 - step, 12, 4);
    } else if (type === 'medicine') {
      drawDinoAt(x, 15 + step, false, 0, end ? 'happy' : 'sad');
      drawMatrix(AID, 14, 8 - 2 * phase);
      if (end) sparkle(16, 11, true);
    } else if (type === 'pet') {
      drawDinoAt(x, 15 + step, false, step, 'happy');
      drawMatrix(HEART, 14, 10 - 3 * phase);
    } else if (type === 'refuse') {
      drawDinoAt(x, 15 + step, true, 0, 'sad');
      drawMatrix(['#...#', '.#.#.', '..#..', '.#.#.', '#...#'], 14, 4 + step);
    }
  }

  function drawEnding() {
    const bob = frame % 2;
    if (!state.alive || state.ending === 'grave') {
      drawMatrix(MEMORIAL, 4, 3);
      drawMatrix(HEART, 7, 6);
      sparkle(2, 6, bob); sparkle(16, 4, !bob);
      return;
    }
    const angel = state.ending === 'angel';
    drawDinoAt(4, 14 - bob, false, bob, angel ? 'happy' : 'awake', hatchling);
    if (angel) {
      drawMatrix(['.#####.', '#.....#', '.#####.'], 6, 1 - bob);
    } else {
      drawMatrix(['#.....#', '##...##', '.##.##.'], 6, 2 - bob);
    }
    drawMatrix(WINGS[bob], 0, 6 + bob * 3);
    drawMatrix(WINGS[bob], 15, 6 + bob * 3, true);
  }

  function render(timestamp, advance) {
    // Atualizar o LCD após uma tecla não deve acelerar a caminhada nem o piscar.
    if (advance) frame += 1;
    finishRpsReveal();
    updateGuide();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const screenOff = state.initialized && state.alive && !state.ending && !state.lightsOn && uiMode === 'idle';
    lcd.classList.toggle('screen-off', screenOff);
    if (screenOff) return;
    ctx.drawImage(lcdGrid, 0, 0);
    ctx.fillStyle = cachedInk;
    if (uiMode === 'clock_wait') { peeking(); return; }
    if (uiMode === 'clock_set') { drawClock(true); return; }
    if (uiMode === 'clock') { drawClock(); return; }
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
    if (!state.alive || state.ending) { drawEnding(); return; }

    const width = getDinoFrames().width;
    const rest = 13 - width;
    const bob = frame % 2;
    if (state.dirty) {
      drawMatrix(['..#..', '.###.', '#####'], 14, 12);
      pixel(15 + bob, 10); pixel(17 - bob, 9);
    }
    if (isSleeping()) {
      drawDinoAt(rest, 15 + bob, false, 0, 'blink');
      drawText('Z', 2 - bob, 16);
      return;
    }

    const cold = state.temperature < 20;
    if (state.sick || cold || state.temperature > 30) {
      drawDinoAt(rest, 15 + (cold ? bob : 0), false, 0, 'sad');
      drawMatrix(state.sick ? AID : cold ? SNOW : SUN, 14, 1 + bob);
      return;
    }

    // Reserva a lateral quando há sujeira, inclusive se o Dino crescer.
    const right = (state.dirty ? 13 : GRID_W) - width;
    const moving = frame % 10 < 7;
    if (advance && moving) walkX += walkDirection;
    walkX = clamp(walkX, 0, right);
    if (walkX >= right) walkDirection = -1;
    if (walkX <= 0) walkDirection = 1;
    const pose = moving ? bob : 0;
    const mood = frame % 10 === 8 ? 'blink' : state.mood === 0 ? 'sad' : 'awake';
    const floor = state.stage < 2 ? 13 : 15;
    drawDinoAt(walkX, floor + pose, walkDirection < 0, pose, mood);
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
