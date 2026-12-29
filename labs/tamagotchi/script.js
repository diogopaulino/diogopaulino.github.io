import { createScenes, dishes } from './acoes.js';
import { configureAlerts } from './avisos.js';
import { HOUR_MS, WAKE, SLEEP, awakeTime, careDeadline, checkHealth, moveCareClock } from './ritmo.js';
import { sinkKey } from './carcaca.js?v=2';
import { prepareRotation, rotateShell } from './giro.js?v=3';

(() => {
  'use strict';

  // Identificador histórico, mantido para recuperar partidas existentes.
  const STORAGE_KEY = 'dinkie-dino-researched-v1';
  const ALERT_REPEAT_MS = 4 * 60 * 1000;
  const IDEAL_TEMP = 25;
  // O relato de Wolfnanaki descreve mau humor prolongado e perda de uma
  // nota ao jogar demais. Os dois limiares são aproximações para este lab.
  const SULK_HOURS = 3;
  const GAMES_PER_GRADE = 3;
  const GRID_W = 19;
  const GRID_H = 16;
  const CELL = 12;

  const LEFT_ICONS = ['drink', 'food', 'light', 'discipline', 'stats'];
  const RIGHT_ICONS = ['play', 'study', 'bath', 'ac', 'medicine'];
  const ALL_ICONS = LEFT_ICONS.concat(RIGHT_ICONS);
  const GRADES = ['E+', 'D+', 'C+', 'B+', 'A+'];
  const RPS = ['rock', 'scissors', 'paper'];
  // Idade de evolução mostrada pelo brinquedo. Esperar o peso não soma dias.
  const STAGE_DAYS = [1, 2, 3, 5, 7, 9];
  const FIRST_GROWTH_KG = 15;
  const MAX_KG = 99;
  // Dois dias como adulto, depois 24 h de despedida. A espera pelo peso
  // mínimo pode prolongar a duração real da partida.
  const FAREWELL_DAY = STAGE_DAYS.at(-1) + 2;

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
  // Matrizes da cartela de evolução do Dinokun (TK-910).
  // Cada bloco 2 × 2 da cartela vira um segmento no LCD. O olho (o)
  // acende como # e fecha só na pose de sono ou ao piscar.
  const SPRITES = {
    common: [
      rows(`
        ..####..
        .#....#.
        #......#
        #.o..o.#
        #......#
        #......#
        .######.
      `),
      rows(`
        ...######...
        ..#......#..
        .#........#.
        #..........#
        #..........#
        #...o..o...#
        #..........#
        #..........#
        #..........#
        .#........#.
        ..########..
      `)
    ],
    meat: [
      rows(`
        .....##.......
        ...######.....
        ..#......#....
        .#........#...
        #..........#..
        #..........#..
        #..o...o...#..
        #..........#..
        #..........##.
        #...........##
        .#...........#
        ..###########.
      `),
      rows(`
        ....###......
        ..#######....
        .#.......#...
        #.........#..
        #.........#..
        #..o..o...#..
        #..........##
        #...........#
        #...........#
        .#.........#.
        ..#..##..##..
        ...##..##....
      `),
      rows(`
        ....###.......
        ..######......
        .#.....##.....
        #.......##....
        #.o..o...#....
        #........##...
        #.........#...
        #.........##..
        .#..........##
        ##.....#.....#
        .#..........#.
        .#.........#..
        #..##..####...
        .##..###......
      `),
      rows(`
        ....###.........
        ..######........
        .#.....##.......
        .#......##......
        #..o.o...##.....
        #........##.....
        #.........##....
        .##........##...
        ..#...#.....##..
        ###..##......###
        ..#............#
        ..#...#......##.
        .##..##...####..
        .#...#...##.....
        ..###.####......
      `)
    ],
    vegetable: [
      rows(`
        ...######.....
        ..#......#....
        .#........#...
        #..........#..
        #..........#..
        #..o...o...#..
        #..........#..
        #..........##.
        #...........##
        .#...........#
        ..###########.
      `),
      rows(`
        ...######......
        ..#......#.....
        .#........#....
        #..........#...
        #..........#...
        #..o...o...#...
        #...........###
        #.............#
        #............##
        .#..........##.
        .#..####..###..
        ..##....##.....
      `),
      rows(`
        ..#####.......
        .#.....#......
        #.......#.....
        #.o..o..#.....
        #.......#.....
        #.......#.....
        .##.....##....
        ..#......##...
        .#........##..
        .#.........###
        .#...........#
        .#..#..#..####
        ..##.##.###...
      `),
      rows(`
        ..####...........
        .#....#..........
        #......#.........
        #.o.o..#.........
        #......#.........
        #......#.........
        .###...#.........
        ...#...#.........
        ...#....##.......
        ..#......###.....
        .##........##....
        .#..........##...
        .#...........###.
        .#..#..........##
        .#..#..##..######
        ..##.###.###.....
      `)
    ],
    pasta: [
      rows(`
        ...######.....
        #.#......#....
        ##........#...
        #..........#..
        #..........#..
        #..o...o...#..
        #..........#..
        #..........##.
        #...........#.
        .#...........#
        ..############
      `),
      rows(`
        ...######......
        #.#......#.....
        ##........#....
        #..........#...
        #..........#...
        #..o...o...#...
        #...........###
        #.............#
        #............##
        .#..........##.
        .#..####..###..
        ..##....##.....
      `),
      rows(`
        #..#####.........
        ###....##........
        ##......##.......
        #........##......
        #..o.o....#......
        #.........#......
        #.........##.....
        #..........##....
        .#..........##...
        ..#..........##..
        ..#............#.
        ..#.............#
        ..#..#..##...###.
        ...##.##..###....
      `),
      rows(`
        #...#####..........
        ##.#######.........
        ####....###........
        ###......###.......
        ##........##.......
        #..o.o....##.......
        #.........####.....
        #.........##.##....
        .#.......##...##...
        ..##....##.....##..
        ...#####........##.
        ...#.............##
        ..##..#....#......#
        ..#..#...##...####.
        ...##.###..###.....
      `)
    ]
  };
  const ENDINGS = {
    angel: rows(`
      ........##.........
      ..#...######..#....
      .....#......#......
      .#..#..#..#..#..#..
      ....#........#.....
      ....#.#....#.#.....
      .##.#.######.#.###.
      #..##.######.##...#
      #...#..####..#....#
      .#...#......#....#.
      ..#...#######...#..
      ...#..#.....#..#...
      ....###......####..
      ......#.........#..
      .......#.......#...
      ........#######....
    `),
    vampire: rows(`
      ..#............#...
      ...###......###....
      ....##########.....
      .....#......#......
      ##..#.##..##.#...##
      ###.#........#.####
      #####.######.######
      #####.#.##.#.######
      #####.#.##.#.######
      #.###..####..####.#
      ..#.##......###.#..
      ....###.....##.....
      ......#.......##...
      ......#........#...
      .......#......#....
      ........######.....
    `),
    grave: rows(`
      ...#####......##..
      ..#.....#.....##..
      .#.......#..######
      ..#.....#...######
      ...#####......##..
      ..............##..
      ..#######.....##..
      .#.......#....##..
      #.........#.......
      #.........###.....
      #..#...#..#..#....
      #.###.###.#...#...
      #..#...#..#....##.
      .#.......#.......#
      ..#######.######..
    `)
  };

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
  const SHELL = rows(`
    #...#...#...#
    ##.#.#.#.#.##
    #.#...#...#.#
    .#.......#.#.
    ..##.....##..
    ....#####....
  `);
  // O lado direito avança no cardápio. Cada tigela vale duas porções.
  // A ordem vem de https://aurelio.net/tamagotchi/ e das fotos do Dinokun.
  const FOODS = [
    { id: 'burger', name: 'Hambúrguer', group: 'meat', portions: 1 },
    { id: 'chicken', name: 'Frango', group: 'meat', portions: 2 },
    { id: 'apple', name: 'Maçã', group: 'vegetable', portions: 1 },
    { id: 'carrot', name: 'Cenoura', group: 'vegetable', portions: 2 },
    { id: 'icecream', name: 'Sorvete', group: 'treat', portions: 0 },
    { id: 'noodles', name: 'Macarrão', group: 'pasta', portions: 1 }
  ];
  const scenes = createScenes(pixel);

  const HANDS = {
    rock: ['..####.', '.#..#.#', '#....##', '#.....#', '#....##', '.#####.'],
    scissors: ['..#...#', '..#..#.', '...##..', '#######', '#....#.', '#...##.', '.###...'],
    paper: ['..#.#..', '#.#.#.#', '#.#.#.#', '#.....#', '#.....#', '.#...#.', '..###..']
  };

  const PAWS = {
    rock: ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..'],
    scissors: ['.#...#.', '##..##.', '.####..', '.#####.', '#######', '.#####.', '..###..'],
    paper: ['...#.#.', '.#.#.#.', '.#.#.##', '.######', '#######', '.#####.', '..###..']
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
      mood: 0,
      lowMoodHours: 0,
      gamesInRow: 0,
      education: 0,
      weight: 1,
      stageWeight: 1,
      temperature: IDEAL_TEMP,
      acOn: false,
      lightsOn: true,
      dirty: false,
      sick: false,
      foodEmptyAt: null,
      drinkEmptyAt: null,
      sickAt: null,
      missedBedtime: false,
      alive: true,
      ending: null,
      foodBias: { meat: 0, vegetable: 0, pasta: 0 },
      lastFoodGroup: 'pasta',
      lastProcessedHour: null,
      lastAlertAt: 0,
      soundOn: true,
      careGood: 0,
      careBad: 0,
      wakeCount: 1,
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
      for (const key of ['birthAt', 'foodEmptyAt', 'drinkEmptyAt', 'sickAt', 'lastProcessedHour']) {
        if (Number.isSafeInteger(saved[key])) initial[key] = saved[key];
      }
      if (initial.sick && initial.sickAt === null && Number.isSafeInteger(saved.sickSince)) {
        initial.sickAt = awakeTime(saved.sickSince);
      }
      for (const group of Object.keys(initial.foodBias)) {
        const count = saved.foodBias?.[group];
        if (Number.isSafeInteger(count) && count >= 0) initial.foodBias[group] = count;
        if (saved.branch === group) initial.branch = group;
        if (saved.lastFoodGroup === group) initial.lastFoodGroup = group;
      }
      if (['angel', 'vampire', 'grave'].includes(saved.ending)) initial.ending = saved.ending;
      if (saved.ending === 'devil') initial.ending = 'vampire';
      if (Math.abs(initial.clockOffset) > 25 * HOUR_MS) initial.clockOffset = 0;
      initial.stage = clamp(initial.stage, 0, STAGE_DAYS.length - 1);
      // Partidas antigas começavam no dia zero e podiam acumular manhãs
      // à espera de 15 kg. Conserve a fase sem cobrar esses dias de uma vez.
      if (!initial.ending) {
        const next = STAGE_DAYS[initial.stage + 1] ?? FAREWELL_DAY;
        initial.wakeCount = clamp(initial.wakeCount, STAGE_DAYS[initial.stage], next - 1);
      }
      initial.weight = clamp(initial.weight, 1, MAX_KG);
      initial.stageWeight = Number.isSafeInteger(saved.stageWeight)
        ? clamp(saved.stageWeight, 1, initial.weight) : initial.weight;
      initial.temperature = clamp(initial.temperature, 10, 40);
      initial.food = clamp(initial.food, 0, 8);
      initial.drink = clamp(initial.drink, 0, 4);
      initial.mood = clamp(initial.mood, 0, 5);
      initial.lowMoodHours = clamp(initial.lowMoodHours, 0, SULK_HOURS);
      initial.gamesInRow = clamp(initial.gamesInRow, 0, GAMES_PER_GRADE - 1);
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
  let clockShownAt = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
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
  let walkX = centerDino();
  let walkDirection = -1;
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
    return hour >= SLEEP || hour < WAKE;
  }

  function displayDay() {
    return state.ending ? FAREWELL_DAY : STAGE_DAYS[state.stage];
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
    if (document.hidden) return;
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
    lcd.classList.toggle('browsing', ['food', 'stats', 'rps'].includes(uiMode));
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
    checkHealth(state, gameTimestamp());
    // O cuidado já foi aplicado. Um fechamento durante a animação não pode
    // perder a ação nem executá-la de novo quando a página voltar.
    saveState();
    animation = { type, startedAt: performance.now(), duration, onDone, data };
    uiMode = 'animation';
    updateIconSelection(data.icon || (type === 'eat' ? 'food' : type === 'pet' ? 'discipline' : type));
  }

  function finishAnimation() {
    if (!animation) return;
    // Outra porção com ENTER, mesmo prato selecionado. ESC encerra a refeição.
    const { onDone: done, type, data } = animation;
    const serving = (type === 'eat' || data.icon === 'food') && !isSleeping() && !state.ending;
    animation = null;
    uiMode = serving ? 'food' : 'idle';
    updateIconSelection(serving ? 'food' : null);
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
    // https://tasvideos.org/HomePages/MUGG/DinkieDino#EvolutionLevel
    // O relato só quantifica o primeiro salto. Para os seguintes, combinamos
    // a duração mínima de cada fase com ganho de peso desde a última troca.
    // Ao atingir o limite do visor, basta cumprir a duração.
    const nextDay = STAGE_DAYS[state.stage + 1];
    if (state.wakeCount + 1 === nextDay) {
      const target = state.stage === 0 ? FIRST_GROWTH_KG : Math.min(MAX_KG, state.stageWeight + 1);
      if (state.weight < target) return;
    }
    state.wakeCount += 1;
    if (state.wakeCount === FAREWELL_DAY) {
      // Não há relação confirmada entre a dieta e o final.
      state.ending = randomAt(index + 71) < 0.5 ? 'angel' : 'vampire';
      state.careGood += 1;
    } else if (state.wakeCount === nextDay) {
      state.stage += 1;
      state.stageWeight = state.weight;
      // A dieta dos dois primeiros níveis define a espécie no terceiro.
      if (state.stage === 2 && !state.branch) state.branch = chooseBranch();
      walkX = centerDino();
      walkDirection = -1;
    } else return;
    sound.happy();
  }

  function processHour(index) {
    const date = new Date(index * HOUR_MS);
    const hour = date.getHours();
    const hourStart = date.setMinutes(0, 0, 0);
    if (state.ending) {
      // A despedida dura até o próximo despertar, inclusive em partidas antigas.
      if (hour === WAKE && state.ending !== 'grave') {
        state.wakeCount += 1;
        state.alive = false;
        state.ending = 'grave';
      }
      return;
    }
    if (hour === SLEEP) {
      state.missedBedtime = state.lightsOn;
      if (state.lightsOn) state.careBad += 1;
      return;
    }
    if (hour < WAKE || hour > SLEEP) return;

    // A noite não consome comida nem água. O quilo ganho às 9h já
    // entra na verificação dos 15 kg, antes da primeira refeição às 10h.
    const badNight = hour === WAKE && state.lightsOn && state.missedBedtime;
    if (state.food === 8 && state.drink === 4) {
      state.weight = clamp(state.weight + 1, 1, MAX_KG);
    }
    if (hour === WAKE) {
      state.lightsOn = true;
      state.missedBedtime = false;
      if (!state.sick) growOnWaking(index);
      if (state.ending) return;
    } else {
      const servings = state.stage === 0 ? 2 : 1;
      state.food = Math.max(0, state.food - servings * 2);
      state.drink = Math.max(0, state.drink - servings);
      if (hour === 10 || hour === 12 || hour === 14) state.mood = Math.max(0, state.mood - 1);
      if (state.lowMoodHours < SULK_HOURS) {
        state.lowMoodHours = state.mood <= 2 ? state.lowMoodHours + 1 : 0;
      }
      if (!state.dirty && randomAt(index + 137) < .075) state.dirty = true;
    }

    if (!state.food || !state.drink) state.careBad += 1;
    else state.careGood += 1;

    const step = Math.floor(randomAt(index) * 9);
    state.temperature = clamp(state.temperature + (state.acOn ? -step : step), 10, 40);
    // A temperatura ideal é 25 °C. Aumenta o risco se o ar continuar
    // no sentido errado, se faltar banho ou se a luz ficar acesa à noite.
    const climate = state.acOn ? state.temperature < 20 : state.temperature > 30;
    const risk = (climate ? .12 : 0) + (state.dirty ? .12 : 0) + (badNight ? .24 : 0);
    checkHealth(state, hourStart, randomAt(index + 251) < risk);
  }

  function catchUp() {
    if (!state.initialized || !state.alive) return;
    const now = gameTimestamp();
    const current = hourIndex();
    const previous = state.lastProcessedHour;
    const elapsed = Math.max(0, current - (previous ?? current));
    // Uma ausência longa começa na primeira hora perdida. Sem nenhuma
    // intervenção, bastam dois ciclos diários para chegar à despedida ou
    // à falta de cuidados. A margem evita laços enormes após trocar a data.
    const start = current - elapsed;
    const first = new Date(start * HOUR_MS).setMinutes(0, 0, 0);
    let changed = elapsed && checkHealth(state, first);
    for (let i = 1; i <= Math.min(elapsed, 72) && state.alive; i++) {
      const index = start + i;
      checkHealth(state, new Date(index * HOUR_MS).setMinutes(0, 0, 0));
      if (state.alive) processHour(index);
    }
    state.lastProcessedHour = current;
    changed = checkHealth(state, now) || changed;
    if (!state.alive && !document.hidden) sound.death();
    if (elapsed === 1 && gameDate().getHours() === SLEEP && !state.ending) sound.sad();

    // A aba pode ter sido fechada no cardápio ou durante uma partida.
    if (state.ending || (isSleeping() && ['food', 'rps'].includes(uiMode))) {
      if (state.ending) menu.close();
      uiMode = 'idle';
      rps = null;
      animation = null;
      selectedSide = null;
      selectedIndex = -1;
      updateIconSelection();
    }
    if (elapsed >= 3 && state.alive && !state.ending) {
      welcomeBack = { hours: elapsed, until: Date.now() + 9000 };
    }
    if (changed || current !== previous) saveState();
  }

  function maybeAlert() {
    const need = state.initialized && state.alive && !state.ending ? careState() : null;
    // Um único motivo para o guia, o bip e a notificação de sistema.
    const quiet = isSleeping() && need?.need !== 'light';
    const key = quiet ? null : need?.need;
    notify(key, need?.text);
    if (!key || document.hidden || !state.soundOn || !audioUnlocked) return;
    const now = Date.now();
    if (now - state.lastAlertAt >= ALERT_REPEAT_MS) {
      state.lastAlertAt = now;
      sound.alert();
      saveState();
    }
  }

  function canEat(food) {
    if (food.group === 'treat') return state.mood < 5 || state.lowMoodHours === SULK_HOURS;
    if (state.food >= 8) return false;
    if (state.stage < 2 || !state.branch) return true;
    // O tricerátops também aceita frutas e legumes. Todos comem macarrão.
    if (state.branch === 'meat') return food.group === 'meat' || food.group === 'pasta';
    return food.group === 'vegetable' || food.group === 'pasta';
  }

  function improveEducation() {
    state.education = clamp(state.education + 1, 0, 4);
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
      beginAnimation('refuse', 1050, sound.cancel, { icon: id });
      return;
    }

    if (id !== 'play' && id !== 'stats') state.gamesInRow = 0;
    if (id === 'drink') {
      if (state.drink === 4) return beginAnimation('refuse', 1050, sound.cancel, { icon: id });
      state.drink += 1;
      beginAnimation('drink', 1500, sound.enter);
      return;
    }
    if (id === 'food') {
      uiMode = 'food';
      updateIconSelection('food');
      foodChoice = 0;
      sound.enter();
      return;
    }
    if (id === 'light') {
      state.lightsOn = !state.lightsOn;
      if (sleeping && !state.lightsOn) state.missedBedtime = false;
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
      updateIconSelection('stats');
      sound.enter();
      return;
    }
    if (id === 'play') {
      rps = { round: 0, dinoWins: 0, playerWins: 0, choice: 0, reveal: null, revealUntil: 0 };
      uiMode = 'rps';
      updateIconSelection('play');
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
        beginAnimation('refuse', 1050, sound.cancel, { icon: id });
        return;
      }
      state.sick = false;
      state.sickAt = null;
      state.foodEmptyAt = null;
      state.drinkEmptyAt = null;
      state.mood = 0;
      state.lowMoodHours = 0;
      state.food = 0;
      state.drink = 0;
      state.education = 0;
      beginAnimation('medicine', 1650, sound.enter);
    }
  }

  function confirmFood() {
    const food = FOODS[foodChoice];
    if (isSleeping() || !canEat(food)) {
      beginAnimation('refuse', 1100, sound.cancel, { icon: 'food' });
      return;
    }
    state.food = clamp(state.food + food.portions, 0, 8);
    if (food.group === 'treat') {
      state.mood = clamp(state.mood + 1, 0, 5);
      state.lowMoodHours = 0;
    } else if (!state.branch) {
      state.foodBias[food.group] += 1;
      state.lastFoodGroup = food.group;
    }
    beginAnimation('eat', 1760, sound.enter, { food });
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
      if (state.mood > 2 && state.lowMoodHours < SULK_HOURS) state.lowMoodHours = 0;
      sound.happy();
    } else {
      // Como no chaveiro, o empate conta para o jogador.
      rps.playerWins += 1;
      sound.key();
    }
    rps.reveal = { player, dino, dinoWon };
    rps.round += 1;
    rps.revealUntil = performance.now() + (rps.round === 5 ? 2200 : 1250);
    if (rps.round === 5 && ++state.gamesInRow === GAMES_PER_GRADE) {
      state.gamesInRow = 0;
      state.education = Math.max(0, state.education - 1);
    }
    saveState();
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
    state.clockOffset = target.getTime() - realNow.getTime();
    state.lastProcessedHour = hourIndex(realNow.getTime());
    if (firstBoot) {
      state.initialized = true;
      state.birthAt = target.getTime();
      beginAnimation('hatch', 1450, sound.happy);
    } else {
      moveCareClock(state, realNow.getTime() + previousOffset, target.getTime());
      if (state.birthAt !== null) state.birthAt += state.clockOffset - previousOffset;
      uiMode = 'idle';
      saveState();
    }
    sound.enter();
  }

  function handleButton(code) {
    audioUnlocked = true;
    ensureAudio();
    if (animation) return;
    catchUp();
    if (state.ending || !state.alive) {
      if (!restore.hidden && state.ending === 'grave' && code === 'ENTER') resetDevice();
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
        updateIconSelection();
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
        updateIconSelection();
        sound.cancel();
      }
      return;
    }

    if (uiMode === 'rps') {
      if (code === 'ESC') {
        uiMode = 'idle';
        updateIconSelection();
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
      clockShownAt = performance.now();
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
        if (controlsBlocked() || state.ending) return;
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
  const backPhoto = back.querySelector('img');
  const confirmReset = document.getElementById('confirmReset');
  function turnDevice(reversed) {
    // Sem a foto do verso, só a sombra da caixa ficaria na mesa.
    if (reversed && !backPhoto.complete) {
      backPhoto.addEventListener('load', () => turnDevice(true), { once: true });
      return;
    }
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
    catchUp();
    document.getElementById('manual').showModal();
    updateTimeline();
  });
  const timeline = document.getElementById('timeline');
  timeline.addEventListener('toggle', updateTimeline);
  function updateTimeline() {
    if (!timeline.open || !timeline.closest('dialog').open) return;
    const today = document.getElementById('today');
    if (!state.initialized) {
      today.textContent = 'Ao chocar o ovo, você acompanha aqui a hora do Dino e o próximo cuidado.';
      return;
    }
    const now = gameDate();
    const clock = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const remaining = Math.ceil((careDeadline(state) - awakeTime(now.getTime())) / 60000);
    let next;
    if (state.ending) next = state.alive ? 'Despedida até as 9h.' : 'A partida terminou.';
    else if (Number.isFinite(remaining)) {
      const need = state.sick ? 'Remédio' : state.foodEmptyAt === state.drinkEmptyAt ? 'Comida e água'
        : needsWaterFirst() ? 'Água' : 'Comida';
      const hours = Math.floor(remaining / 60);
      const minutes = remaining % 60;
      const duration = [hours && hours + 'h', minutes && minutes + ' min'].filter(Boolean).join(' ');
      next = `${need} em até ${duration}.`;
      if (isSleeping()) next += ' Contagem pausada até as 9h.';
    } else if (isSleeping()) next = 'Acorda às 9h.';
    else if (now.getHours() === 20) next = 'Hora de dormir às 21h.';
    else next = `Próximo consumo às ${now.getHours() + 1}h.`;
    today.textContent = `${clock} · Nível ${state.stage + 1} · ${state.weight} kg — ${next}`;
  }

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
    walkX = centerDino();
    walkDirection = -1;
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
    updateTimeline();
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
    if (!state.initialized || !state.alive) return resetDevice();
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
    catchUp();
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
  const hands = { rock: 'pedra', paper: 'papel', scissors: 'tesoura' };
  const NEED_ICON = { sulk: 'food', sick: 'medicine', food: 'food', drink: 'drink', dirty: 'bath', hot: 'ac', cold: 'ac', sad: 'play' };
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
      const food = FOODS[foodChoice];
      const portion = ['+1 de humor', '½ tigela', '1 tigela'][food.portions];
      const label = canEat(food) ? portion : food.group === 'treat' ? 'Humor no máximo'
        : state.food >= 8 ? 'Já está cheio' : 'Prefere outro prato';
      return { key: 'food', action: 'serve', text: `${food.name} · ${label} · ◀ ▶ troca · ESC sai` };
    }
    if (uiMode === 'rps') {
      const reveal = rps.reveal;
      const result = reveal && (reveal.player === reveal.dino ? 'Empate, ponto seu!' : reveal.dinoWon ? 'O Dino ganhou!' : 'Você ganhou!');
      if (reveal && rps.round === 5) {
        return { key: 'score', text: 'Placar final · Você ' + rps.playerWins + ' × ' + rps.dinoWins + ' Dino' };
      }
      const text = reveal ? `${result} Você jogou ${hands[reveal.player]} e ele jogou ${hands[reveal.dino]}.`
        : `Rodada ${rps.round + 1}/5 · Sua escolha é ${hands[RPS[rps.choice]]}. ◀ ▶ troca · Enter joga.`;
      return { key: 'rps', text };
    }
    if (uiMode === 'stats') {
      const pages = ['Humor', 'Estudo', `Peso · Nível ${state.stage + 1}`, 'Comida', 'Água', 'Temperatura'];
      return { key: 'stats', text: pages[statsPage] + ' · ' + (statsPage + 1) + '/6 · ◀ ▶ muda a página. ESC volta.' };
    }
    if (!state.initialized) return { key: 'none', text: 'Aperte Enter para começar.' };
    if (!state.alive || state.ending === 'grave') {
      return { key: 'grave', text: 'O Dino virou estrelinha. Que tal chocar um ovo novo?', action: 'egg' };
    }
    if (state.ending) {
      const form = state.ending === 'angel' ? 'anjo' : 'vampiro';
      return { key: 'ending', text: `O Dino virou ${form}. A despedida termina às 9h.` };
    }
    const care = careState();
    if (care.need || isSleeping()) return care;
    if (welcomeBack && Date.now() < welcomeBack.until) {
      const h = welcomeBack.hours;
      const away = h >= 48 ? Math.round(h / 24) + ' dias' : h + ' h';
      return { key: 'welcome', text: `Depois de ${away}, o Dino sentiu sua falta!` };
    }
    return care;
  }

  function needsWaterFirst() {
    return state.drink === 0 && (state.food > 0 || state.drinkEmptyAt < state.foodEmptyAt);
  }

  function careState() {
    if (state.sick) return { key: 'sick', text: 'O Dino está doente. Dê remédio.', need: 'sick' };
    if (!state.lightsOn && !isSleeping()) return { key: 'dark', text: 'O Dino já acordou. Acenda a luz.', need: 'light' };
    if (isSleeping()) {
      return state.lightsOn
        ? { key: 'sleep-light', text: 'O Dino dorme das 21h às 9h. Apague a luz.', need: 'light' }
        : { key: 'sleep', text: 'Zzz… O Dino dorme até as 9h. Volte de manhã!' };
    }
    if (needsWaterFirst()) return { key: 'drink0', text: 'O Dino está com sede.', need: 'drink' };
    if (state.food === 0) return { key: 'food0', text: 'O Dino está com fome. Escolha um prato.', need: 'food' };
    if (state.dirty) return { key: 'dirty', text: 'Hora do banho. O Dino fez sujeira.', need: 'dirty' };
    if (state.temperature > 30 && !state.acOn) return { key: 'hot', text: `Está calor (${Math.round(state.temperature)}°C)! Ligue o ar-condicionado.`, need: 'hot' };
    if (state.temperature < 20 && state.acOn) return { key: 'cold', text: `Está frio (${Math.round(state.temperature)}°C)! Desligue o ar-condicionado.`, need: 'cold' };
    if (state.temperature > 30 || state.temperature < 20) {
      return { key: 'climate', text: `O ar está ${state.acOn ? 'ligado' : 'desligado'}. A temperatura muda a cada hora.` };
    }
    if (state.lowMoodHours === SULK_HOURS) return { key: 'sulk', text: 'O Dino está de mau humor. Ofereça um sorvete.', need: 'sulk' };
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
    care.hidden = !state.initialized || !state.alive || !!state.ending || !['idle', 'food', 'animation'].includes(uiMode);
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
    if (g.need) guideAction.textContent = ({ light: state.lightsOn ? 'Apagar a luz' : 'Acender a luz', sick: 'Dar remédio', food: 'Ver pratos', drink: 'Dar água', dirty: 'Dar banho', hot: 'Ajustar o ar', cold: 'Ajustar o ar', sad: 'Brincar', sulk: 'Ver sorvete' })[g.need];
    if (g.action === 'serve') guideAction.textContent = 'Servir';
    if (g.action === 'start') guideAction.textContent = 'Chocar agora';
    if (g.action === 'now') guideAction.textContent = 'Usar hora local';
    if (g.action === 'egg') guideAction.textContent = 'Chocar ovo novo';
    guideAction.dataset.action = g.action || g.need || '';
    const needIcon = g.need === 'light' ? 'light' : NEED_ICON[g.need];
    for (const id of ALL_ICONS) iconElements[id].classList.toggle('needs', id === needIcon);
  }

  guideAction.addEventListener('click', () => {
    audioUnlocked = true;
    if (['start', 'now'].includes(guideAction.dataset.action)) {
      catchUp();
      if (!state.ending) applyClock(true);
    } else if (guideAction.dataset.action === 'serve') {
      handleButton('ENTER');
    } else if (guideAction.dataset.action === 'egg') {
      resetDevice();
    } else {
      const need = guideAction.dataset.action;
      chooseIcon(NEED_ICON[need] || need);
      if (need === 'sulk' && uiMode === 'food') foodChoice = FOODS.findIndex(food => food.group === 'treat');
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
        if (mark === '#' || mark === 'o') dot(px, y + row);
        if (mark === 'o' && mood === 'blink') dot(px + (flip ? -1 : 1), y + row);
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
          if (line[col] === '1' && x + col < GRID_W) pixel(x + col, y + row);
        }
      });
      x += glyph[0].length + 1;
    }
  }

  function getDino() {
    if (state.stage < 2) return SPRITES.common[state.stage];
    return SPRITES[state.branch || 'pasta'][state.stage - 2];
  }

  function centerDino() {
    return Math.floor((GRID_W - getDino()[0].length) / 2);
  }

  function drawDinoAt(x, floorY, flip = false, mood = 'awake') {
    const sprite = getDino();
    // O adulto de 16 linhas já ocupa toda a altura do LCD.
    drawMatrix(sprite, x, Math.max(0, floorY - sprite.length), flip, sprite[0].length, mood);
  }

  // Manual e visor compartilham os mesmos pontos, sem ajustar cada desenho
  // ao tamanho da moldura. As formas pequenas mantêm a escala do filhote.
  document.getElementById('growth').addEventListener('toggle', event => {
    const chart = event.target.querySelector('.growth-chart');
    function tile(parent, sprite, label) {
      const figure = document.createElement('figure');
      const image = document.createElement('canvas');
      image.width = GRID_W;
      image.height = GRID_H;
      image.setAttribute('role', 'img');
      image.setAttribute('aria-label', label);
      const ink = image.getContext('2d');
      ink.fillStyle = '#1b3359';
      const width = sprite[0].length;
      drawMatrix(sprite, Math.floor((GRID_W - width) / 2), Math.floor((GRID_H - sprite.length) / 2),
        false, width, 'awake', (x, y) => ink.fillRect(x, y, 1, 1));
      figure.append(image);
      parent.append(figure);
    }
    for (const line of chart.querySelectorAll('[data-path]')) {
      const branch = line.dataset.path;
      const first = branch === 'common' ? 1 : 3;
      SPRITES[branch].forEach((sprite, i) => tile(line, sprite, 'Nível ' + (first + i)));
    }
    const endings = chart.querySelector('.endings');
    tile(endings, ENDINGS.angel, 'Anjo');
    tile(endings, ENDINGS.vampire, 'Vampiro');
    tile(endings, ENDINGS.grave, 'Lápide');
  }, { once: true });

  function sparkle(x, y, bright) {
    pixel(x, y);
    if (bright) {
      pixel(x - 1, y); pixel(x + 1, y);
      pixel(x, y - 1); pixel(x, y + 1);
    }
  }

  function drawClock(setting = false) {
    const now = setting ? null : gameDate();
    const hour = setting ? clockHour : now.getHours();
    const minute = setting ? clockMinute : now.getMinutes();
    const two = value => String(value).padStart(2, '0');
    // O relógio entra da direita em quatro passos inteiros do LCD.
    const offset = setting || reducedMotion.matches ? 0 :
      Math.max(0, 4 - Math.floor((performance.now() - clockShownAt) / 70)) * 4;
    drawText(two(hour % 12 || 12) + ':' + two(minute), 1, 9 + offset);
    drawText(hour < 12 ? 'AM' : 'PM', 10, 4 + offset);
    drawText(two(setting ? 0 : now.getSeconds()), 10, 14 + offset);
    // Só o sublinhado pulsa. Todos os algarismos seguem acesos durante o ajuste.
    if (setting) pixel(clockField === 'hour' ? 1 : 11, 7, 7, 1 + frame % 2);
  }

  // Seis expressões de humor, sem barra extra no LCD.
  const mouths = [
    ['.#####.', '#.....#', '#.....#'],
    ['..###..', '.#...#.'],
    ['.......', '.#####.'],
    ['.#...#.', '..###..'],
    ['#.....#', '.#####.'],
    ['#######', '.#####.', '..###..']
  ];
  function drawMoodFace(level) {
    drawMatrix(['....#######....', '..##.......##..', '.#...........#.',
      '#.............#', '#.............#', '#.............#', '#.............#',
      '#.............#', '#.............#', '#.............#', '.#...........#.',
      '..##.......##..', '....#######....'], 2, 1);
    const eye = level < 2 ? ['#..', '.##'] : level < 4 ? ['.#.', '.#.'] : ['.#.', '#.#'];
    drawMatrix(eye, 5, 5);
    drawMatrix(eye, 11, 5, true);
    drawMatrix(mouths[level], 6, 8);
    if (level === 0) { pixel(4, 7); pixel(14, 7); }
    if (level === 5) { sparkle(1, 2, true); sparkle(17, 12, true); }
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
      drawMatrix(['....###....', '..##...##..', '###########', '..#.....#.#', '.#.......#.',
        '.#..#.#..#.', '.#.......#.', '..#..#..#..', '...#####...'], 0, 1);
      drawText(GRADES[state.education], 10, 14);
    }
    if (statsPage === 2) {
      drawText(state.weight + 'KG', 1, 11);
      drawMatrix(SPRITES.common[0], 0, 8);
      drawText(String(displayDay()), 10, 14);
    }
    if (statsPage === 3) drawPlates();
    if (statsPage === 4) drawGlasses();
    if (statsPage === 5) {
      drawMatrix(['..###..', '..#.#.#', '..#.#..', '..#.#.#', '..#.#..', '..#.#.#',
        '..#.#..', '..#.#.#', '..#.#..', '.#...#.', '#.###.#', '#.###.#', '.#...#.', '..###..'], 0, 1);
      const level = Math.round((state.temperature - 10) / 30 * 7);
      pixel(3, 10 - level, 1, level + 1);
      drawText(String(state.temperature), 2, 11);
      pixel(15, 1);
      drawText('C', 2, 17);
      if (state.acOn) drawMatrix(['#.#.#', '.###.', '#####', '.###.', '#.#.#'], 11, 9);
    }
  }

  function drawFoodPicker() {
    const dish = dishes[FOODS[foodChoice].id];
    drawMatrix(dish, Math.floor((GRID_W - dish[0].length) / 2), Math.floor((GRID_H - dish.length) / 2));
  }

  function drawRps() {
    if (!rps) return;
    // A mão do jogador é vazada. A pata do Dino só aparece na revelação.
    if (rps.reveal && performance.now() > rps.revealUntil - (rps.round === 5 ? 1400 : 550)) {
      scenes.condition(getDino(), rps.reveal.dinoWon ? 'win' : 'sulk', frame);
      return;
    }
    drawMatrix(HANDS[RPS[rps.choice]], 1, 5);
    if (rps.reveal) drawMatrix(PAWS[rps.reveal.dino], 11, 5, true);
  }

  function drawAnimation(progress) {
    const { type, data } = animation;
    if (type === 'hatch') {
      const phase = Math.min(3, Math.floor(progress * 4));
      const centered = centerDino();
      if (phase < 2) {
        drawMatrix(EGG, 4 + phase, 2);
        if (phase) drawMatrix(['#...#...#', '.#.#.#.#.', '..#...#..'], 6, 6);
      } else if (phase === 2) {
        drawDinoAt(centered, 10);
        drawMatrix(SHELL, 3, 10);
      } else {
        drawDinoAt(centered, 12);
        sparkle(1, 6, true); sparkle(17, 4, true);
      }
      return;
    }

    scenes.activity(getDino(), type, Math.min(7, Math.floor(progress * 8)), data);
  }

  function render(timestamp, advance) {
    // Atualizar o LCD após uma tecla não deve acelerar a caminhada nem o piscar.
    if (advance) frame += 1;
    if (animation && timestamp - animation.startedAt >= animation.duration) finishAnimation();
    finishRpsReveal();
    updateGuide();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const screenOff = state.initialized && state.alive && !state.ending && !state.lightsOn && uiMode === 'idle';
    lcd.classList.toggle('screen-off', screenOff);
    if (screenOff) {
      ctx.fillStyle = cachedInk;
      pixel(0, 0, GRID_W, GRID_H);
      if (isSleeping()) {
        ctx.fillStyle = '#9eab8b';
        scenes.condition(getDino(), 'sleep', frame);
      }
      return;
    }
    ctx.drawImage(lcdGrid, 0, 0);
    ctx.fillStyle = cachedInk;
    if (uiMode === 'clock_wait') {
      drawDinoAt(centerDino(), 14 + frame % 2);
      return;
    }
    if (uiMode === 'clock_set') { drawClock(true); return; }
    if (uiMode === 'clock') { drawClock(); return; }
    if (uiMode === 'stats') { drawStats(); return; }
    if (uiMode === 'food') { drawFoodPicker(); return; }
    if (uiMode === 'rps') { drawRps(); return; }

    if (animation) {
      const progress = clamp((timestamp - animation.startedAt) / animation.duration, 0, 1);
      drawAnimation(progress);
      return;
    }

    if (!state.initialized) return;
    if (!state.alive || state.ending) {
      const last = ENDINGS[state.ending || 'grave'];
      drawMatrix(last, 0, GRID_H - last.length);
      return;
    }

    const width = getDino()[0].length;
    const bob = frame % 2;
    const condition = isSleeping() ? 'sleep' : state.sick ? 'sick'
      : state.temperature < 20 ? 'cold' : state.temperature > 30 ? 'hot'
      : state.dirty ? 'dirty' : state.lowMoodHours === SULK_HOURS ? 'sulk' : null;
    if (condition) {
      scenes.condition(getDino(), condition, frame, frame % 4 < 2);
      return;
    }
    const right = GRID_W - width;
    const moving = frame % 10 < 7;
    if (advance && moving) walkX += walkDirection;
    walkX = clamp(walkX, 0, right);
    if (walkX >= right) walkDirection = -1;
    else if (walkX <= 0) walkDirection = 1;
    const floor = state.stage < 2 ? 14 : 15;
    drawDinoAt(walkX, floor + (moving ? bob : 0), walkDirection > 0, frame % 10 === 8 ? 'blink' : 'awake');
  }

  updateSoundLabel();
  updateIconSelection();
  const bell = document.getElementById('notifyToggle');
  const notify = configureAlerts(bell, document.getElementById('notifyStatus'));
  const syncPet = () => {
    catchUp();
    maybeAlert();
    updateTimeline();
  };
  syncPet();
  // Um único timer. Acorde no próximo quadro do gesto e use a cadência
  // mais lenta do LCD em repouso. Uma aba oculta não desenha o aparelho.
  let displayTimer;
  function scheduleDisplay() {
    clearTimeout(displayTimer);
    if (document.hidden) return;
    let delay = 430;
    if (uiMode === 'clock') {
      delay = !reducedMotion.matches && performance.now() - clockShownAt < 280
        ? 70 : 1000 - gameDate().getMilliseconds();
    } else if (animation) {
      const step = animation.duration / (animation.type === 'hatch' ? 4 : 8);
      const elapsed = performance.now() - animation.startedAt;
      delay = Math.max(1, Math.ceil(step - elapsed % step));
    }
    displayTimer = setTimeout(tickDisplay, delay);
  }
  function refreshDisplay() {
    render(performance.now(), false);
    scheduleDisplay();
  }
  function tickDisplay() {
    render(performance.now(), true);
    scheduleDisplay();
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { syncPet(); refreshDisplay(); }
    else { clearTimeout(displayTimer); cancelAll(); syncPet(); saveState(); }
  });
  window.addEventListener('pagehide', saveState);
  tickDisplay();
  // O visor para em segundo plano. Só há trabalho em abas ocultas se
  // o dono pediu avisos. A retomada sempre usa a hora, não o número de ticks.
  setInterval(() => {
    if (!document.hidden || bell.getAttribute('aria-pressed') === 'true') syncPet();
  }, 30 * 1000);
})();
