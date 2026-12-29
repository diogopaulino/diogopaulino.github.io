import { BEAT, createScenes } from './acoes.js?v=1';
import { bowls, dishes, endings, glasses, hands, moodFace, moods, portrait, rows, scholar, thermometer } from './telas.js?v=1';
import { configureAlerts } from './avisos.js';
import { HOUR_MS, WAKE, SLEEP, awakeTime, careDeadline, checkHealth, moveCareClock } from './ritmo.js';
import { pressKey, releaseKey } from './carcaca.js?v=5';
import { prepareRotation, refreshScreen, rotateShell } from './giro.js?v=6';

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

  const LEFT_ICONS = ['drink', 'food', 'light', 'discipline', 'stats'];
  const RIGHT_ICONS = ['play', 'study', 'bath', 'ac', 'medicine'];
  const ALL_ICONS = LEFT_ICONS.concat(RIGHT_ICONS);
  const GRADES = ['E+', 'D+', 'C+', 'B+', 'A+'];
  const RPS = ['paper', 'scissors', 'rock'];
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

  // Letras pequenas de 3 × 5 da tela de estado e dos segundos.
  const FONT = {
    '0': ['111', '101', '101', '101', '111'], '1': ['001', '001', '001', '001', '001'],
    '2': ['111', '001', '111', '100', '111'], '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '001', '001', '001'],
    '8': ['111', '101', '111', '101', '111'], '9': ['111', '101', '111', '001', '111'],
    'C': ['111', '100', '100', '100', '111'], 'k': ['100', '101', '110', '101', '101'],
    'g': ['000', '000', '111', '101', '111', '001', '111']
  };
  // Hora em algarismos vazados de 4 × 7, um segmento por lado.
  const SEGMENTS = {
    '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
    '5': 'afgcd', '6': 'afgcde', '7': 'abc', '8': 'abcdefg', '9': 'abcfg'
  };
  const PERIOD = {
    AM: rows(`
      ###.##.##
      #.#.#.#.#
      ###.#.#.#
      #.#.#...#
    `),
    PM: rows(`
      ###.##.##
      #.#.#.#.#
      ###.#.#.#
      #...#...#
    `)
  };
  // Notas e chave da luz em letras de 4 × 6.
  const LETTERS = {
    A: ['.##.', '#..#', '#..#', '####', '#..#', '#..#'], B: ['###.', '#..#', '###.', '#..#', '#..#', '###.'],
    C: ['.##.', '#..#', '#...', '#...', '#..#', '.##.'], D: ['###.', '#..#', '#..#', '#..#', '#..#', '###.'],
    E: ['####', '#...', '###.', '#...', '#...', '####'], F: ['####', '#...', '###.', '#...', '#...', '#...'],
    N: ['#..#', '##.#', '##.#', '#.##', '#.##', '#..#'], O: ['.##.', '#..#', '#..#', '#..#', '#..#', '.##.']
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
  let clockTouched = 0;
  let clockHour = state.initialized ? gameDate().getHours() : 0;
  let clockMinute = state.initialized ? gameDate().getMinutes() : 0;
  let animation = null;
  let rps = null;
  let lever = null;
  let frame = 0;
  // Cada célula começa e termina em um ponto inteiro da tela, com vão
  // constante. Assim a matriz fica nítida em qualquer densidade de pixels.
  let columns, lines, gap, unit;
  function fitMatrix(width, height) {
    canvas.width = width;
    canvas.height = height;
    const edges = (count, size) => Array.from({ length: count + 1 }, (_, i) => Math.round(i * size / count));
    // O canvas vai até a borda da área clara para a sombra das células caber.
    // A grade ocupa 326,41 × 268,02 dos 335,89 × 277,55 pontos dele.
    columns = edges(GRID_W, width * 326.41 / 335.89);
    lines = edges(GRID_H, height * 268.02 / 277.55);
    unit = width / 335.89;
    gap = Math.max(1, Math.round(columns[GRID_W] / GRID_W * 0.13));
  }
  fitMatrix(canvas.width, canvas.height);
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

  // Estalo da cúpula de borracha: ruído bem curto e grave ao descer, mais leve
  // e agudo na volta. É a parte mecânica, separada do bipe do piezo.
  function tap(frequency, volume) {
    const audio = ensureAudio();
    if (!audio) return;
    const length = Math.round(audio.sampleRate * 0.022);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * Math.exp(-7 * i / length);
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    source.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 0.9;
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start();
  }

  // Bipe curto do piezo. Na gravação de André Vieira (youtu.be/uu73JD_NgrQ)
  // há picos em ~4 e ~12 kHz por cerca de 60 ms. A onda quadrada já inclui
  // o terceiro harmônico. Os avisos e as melodias são interpretações.
  const keyBeep = () => tone(4000, 0.06);
  const sound = {
    press: () => tap(950, 0.11),
    release: () => tap(1700, 0.045),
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
    // As duas setas da base acendem com um símbolo escolhido e nos menus. Nas
    // fotos, o taco e a bola ficam acesos do começo ao fim do jogo, e as páginas
    // de estado não têm ícone nem seta.
    const bare = uiMode === 'stats';
    const chosen = bare ? null : currentIcon();
    lcd.classList.toggle('browsing', ['food', 'switch'].includes(uiMode) || !!chosen);
    for (const id of ALL_ICONS) {
      iconElements[id].classList.toggle('selected', id === chosen);
      iconElements[id].classList.toggle('active', !bare && id === activeId);
    }
  }

  function clearSelection() {
    selectedSide = null;
    selectedIndex = -1;
    updateIconSelection();
  }

  function currentIcon() {
    if (!selectedSide || selectedIndex < 0) return null;
    const list = selectedSide === 'left' ? LEFT_ICONS : RIGHT_ICONS;
    return list[selectedIndex] || null;
  }

  // Cada animação é uma lista de quadros com duração própria. Ao fim, o visor
  // volta ao Dino ou ao menu indicado em next.
  function beginAnimation(type, onDone, { next = 'idle', icon = type, ...data } = {}) {
    checkHealth(state, gameTimestamp());
    // O cuidado já foi aplicado. Um fechamento durante a animação não pode
    // perder a ação nem executá-la de novo quando a página voltar.
    saveState();
    const frames = scenes.timeline(type, pet(), data);
    let end = 0;
    const marks = frames.map(([ms]) => end += ms);
    animation = { type, startedAt: performance.now(), duration: end, frames, marks, onDone, next, icon };
    uiMode = 'animation';
    updateIconSelection(icon);
  }

  function finishAnimation() {
    if (!animation) return;
    const { onDone: done, next, icon } = animation;
    const back = next !== 'idle' && !isSleeping() && !state.ending;
    animation = null;
    uiMode = back ? next : 'idle';
    if (!back) rps = null;
    updateIconSelection(back ? icon : null);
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
    if (state.ending || (isSleeping() && (uiMode === 'food' || rps))) {
      if (state.ending) menu.close();
      uiMode = 'idle';
      rps = null;
      animation = null;
      clearSelection();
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
      beginAnimation('refuse', sound.cancel, { icon: id });
      return;
    }

    if (id !== 'play' && id !== 'stats') state.gamesInRow = 0;
    if (id === 'drink') {
      if (state.drink === 4) return beginAnimation('refuse', sound.cancel, { icon: id });
      state.drink += 1;
      beginAnimation('drink', sound.enter);
      return;
    }
    if (id === 'food') {
      uiMode = 'food';
      updateIconSelection('food');
      foodChoice = 0;
      sound.enter();
      return;
    }
    if (id === 'light' || id === 'ac') {
      // As duas chaves abrem a mesma tela e já marcam a troca.
      lever = { id, on: !(id === 'light' ? state.lightsOn : state.acOn), touched: performance.now() };
      uiMode = 'switch';
      updateIconSelection(id);
      sound.enter();
      return;
    }
    if (id === 'discipline' || id === 'study') {
      improveEducation();
      beginAnimation(id === 'discipline' ? 'pet' : 'study', sound.happy, { icon: id });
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
      rps = { round: 0, dinoWins: 0, playerWins: 0, choice: 0, last: null };
      sound.enter();
      beginAnimation('hearts', null, { icon: 'play', next: 'rps' });
      return;
    }
    if (id === 'bath') {
      const dirty = state.dirty;
      state.dirty = false;
      beginAnimation('bath', sound.happy, { dirty });
      return;
    }
    if (id === 'medicine') {
      if (!state.sick) {
        beginAnimation('refuse', sound.cancel, { icon: id });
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
      beginAnimation('medicine', sound.enter);
    }
  }

  function confirmSwitch() {
    const { id, on } = lever;
    const need = careState().need;
    if (id === 'light') {
      state.lightsOn = on;
      if (isSleeping() && !on) state.missedBedtime = false;
    } else {
      state.acOn = on;
    }
    lever = null;
    uiMode = 'idle';
    updateIconSelection();
    sound.enter();
    saveState();
    // O Dino comemora quando a temperatura estava incomodando.
    if (['hot', 'cold'].includes(need) && !careState().need) beginAnimation('cheer', sound.happy, { icon: 'ac' });
  }

  function confirmFood() {
    const food = FOODS[foodChoice];
    if (isSleeping() || !canEat(food)) {
      beginAnimation('refuse', sound.cancel, { icon: 'food', next: 'food' });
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
    beginAnimation('eat', sound.enter, { food, icon: 'food', next: 'food' });
  }

  function beats(first, second) {
    return (first === 'rock' && second === 'scissors') ||
      (first === 'scissors' && second === 'paper') ||
      (first === 'paper' && second === 'rock');
  }

  function playRpsRound() {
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
    rps.last = { player, dino, dinoWon };
    rps.round += 1;
    if (rps.round === 5 && ++state.gamesInRow === GAMES_PER_GRADE) {
      state.gamesInRow = 0;
      state.education = Math.max(0, state.education - 1);
    }
    beginAnimation('duel', null, { ...rps.last, icon: 'play', next: rps.round < 5 ? 'rps' : 'idle' });
  }

  function applyClock(useLocalTime = false) {
    const realNow = new Date();
    const target = new Date(realNow);
    if (!useLocalTime) target.setHours(clockHour, clockMinute, 0, 0);
    const previousOffset = state.clockOffset;
    state.clockOffset = target.getTime() - realNow.getTime();
    if (state.initialized) {
      state.lastProcessedHour = hourIndex(realNow.getTime());
      moveCareClock(state, realNow.getTime() + previousOffset, target.getTime());
      if (state.birthAt !== null) state.birthAt += state.clockOffset - previousOffset;
      saveState();
    }
    // Com o ovo ainda fechado, o relógio anda e espera a tecla CLOCK.
    uiMode = 'clock';
    clockShownAt = -Infinity;
    sound.enter();
  }

  function hatchEgg() {
    const now = Date.now();
    state.initialized = true;
    state.birthAt = gameTimestamp(now);
    state.lastProcessedHour = hourIndex(now);
    beginAnimation('hatch', sound.happy);
  }

  function openClock() {
    clockField = 'hour';
    clockTouched = performance.now();
    uiMode = 'clock_set';
  }

  function handleButton(code) {
    audioUnlocked = true;
    ensureAudio();
    if (animation) {
      // Atalhos do site: ESC encerra a cena e as setas já fazem a próxima
      // escolha. O nascimento só é interrompido por ESC.
      const arrow = (code === 'LEFT' || code === 'RIGHT') && animation.type !== 'hatch';
      if (code === 'ESC' || arrow) finishAnimation();
      if (!arrow) return;
    }
    catchUp();
    if (state.ending || !state.alive) {
      if (!restore.hidden && state.ending === 'grave' && code === 'ENTER') resetDevice();
      return;
    }

    if (uiMode === 'clock_wait') {
      if (code === 'ENTER') {
        openClock();
        sound.enter();
      }
      return;
    }

    if (uiMode === 'clock_set') {
      clockTouched = performance.now();
      if (code === 'LEFT') {
        if (clockField === 'hour') clockHour = (clockHour + 1) % 24;
        else clockMinute = (clockMinute + 1) % 60;
        sound.key();
      } else if (code === 'RIGHT') {
        clockField = clockField === 'hour' ? 'minute' : 'hour';
        sound.key();
      } else if (code === 'ENTER') {
        applyClock();
      } else if (code === 'ESC') {
        uiMode = state.initialized ? 'idle' : 'clock_wait';
        sound.cancel();
      }
      return;
    }

    if (uiMode === 'clock' && !state.initialized) {
      if (code === 'CLOCK') {
        hatchEgg();
      } else if (code === 'ENTER') {
        openClock();
        sound.enter();
      }
      return;
    }

    if (uiMode === 'clock') {
      uiMode = 'idle';
      if (code !== 'LEFT' && code !== 'RIGHT') {
        sound.cancel();
        return;
      }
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
      } else if (code === 'LEFT' || code === 'RIGHT') {
        rps.choice = (rps.choice + (code === 'RIGHT' ? 1 : 2)) % 3;
        sound.key();
      } else if (code === 'ENTER') {
        playRpsRound();
      }
      return;
    }

    if (uiMode === 'switch') {
      if (code === 'LEFT' || code === 'RIGHT') {
        lever.on = code === 'LEFT';
        lever.touched = performance.now();
        sound.key();
      } else if (code === 'ENTER') {
        confirmSwitch();
      } else if (code === 'ESC') {
        lever = null;
        uiMode = 'idle';
        updateIconSelection();
        sound.cancel();
      }
      return;
    }

    if (code === 'CLOCK') {
      uiMode = 'clock';
      clockShownAt = performance.now();
      clearSelection();
      sound.enter();
      return;
    }
    if (code === 'ESC') {
      clearSelection();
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
  let soundComboTimer = null;
  let clockComboTimer = null;
  let clockRepeatTimer = null;

  function controlsBlocked() {
    return shell.classList.contains('flipped') || !!document.querySelector('dialog[open]');
  }

  // Um toque avança uma unidade. Segurar evita até 59 toques nos minutos.
  function repeatClock() {
    if (uiMode !== 'clock_set' || !heldButtons.has('LEFT') || heldButtons.size !== 1 || controlsBlocked()) return;
    handleButton('LEFT');
    refreshDisplay();
    clockRepeatTimer = setTimeout(repeatClock, 130);
  }

  function pressButton(code) {
    shell.focus({ preventScroll: true });
    audioUnlocked = true;
    ensureAudio();
    buttons.get(code).classList.add('pressed');
    pressKey(code);
    sound.press();
    heldButtons.add(code);
    try { navigator.vibrate?.(8); } catch { /* vibração indisponível */ }

    // Como no brinquedo, a tecla responde ao fechar o contato, não ao soltar.
    handleButton(code);
    refreshDisplay();

    clearTimeout(clockRepeatTimer);
    if (code === 'LEFT' && uiMode === 'clock_set' && heldButtons.size === 1) {
      clockRepeatTimer = setTimeout(repeatClock, 470);
    }

    if (heldButtons.has('LEFT') && heldButtons.has('RIGHT') && !soundComboTimer) {
      soundComboTimer = setTimeout(() => {
        if (controlsBlocked()) return;
        clearSelection();
        toggleSound();
        refreshDisplay();
      }, 3000);
    }

    if (heldButtons.has('ESC') && heldButtons.has('ENTER') && !clockComboTimer && state.initialized && ['idle', 'clock'].includes(uiMode)) {
      clockComboTimer = setTimeout(() => {
        if (controlsBlocked() || state.ending) return;
        const now = gameDate();
        clockHour = now.getHours();
        clockMinute = now.getMinutes();
        openClock();
        clearSelection();
        sound.enter();
        refreshDisplay();
      }, 420);
    }
  }

  function releaseButton(code) {
    if (!heldButtons.has(code)) return;
    // No iPhone, só o fim do toque libera o áudio.
    ensureAudio();
    buttons.get(code).classList.remove('pressed');
    releaseKey(code);
    sound.release();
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
  }

  // O primeiro contato aperta a tecla e o último solta. Cancelar um contato
  // não pode soltar outro dedo.
  const buttons = new Map();
  const sources = new Map();
  function own(code, source) {
    const element = buttons.get(code);
    if (!element || sources.has(source) || controlsBlocked()) return;
    sources.set(source, code);
    if (!heldButtons.has(code)) pressButton(code);
  }
  function free(source) {
    const code = sources.get(source);
    if (!code) return;
    sources.delete(source);
    for (const value of sources.values()) if (value === code) return;
    releaseButton(code);
  }
  function cancelAll() {
    sources.clear();
    for (const code of heldButtons) releaseButton(code);
  }
  document.querySelectorAll('[data-btn]').forEach(element => {
    const code = element.dataset.btn;
    let touchedAt = -Infinity;
    buttons.set(code, element);
    element.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      touchedAt = event.timeStamp;
      // Um gesto do sistema pode engolir o fim de um toque e deixar a tecla
      // presa. Se este é o único dedo na tela, os anteriores já saíram.
      if (event.isPrimary) {
        for (const source of [...sources.keys()]) if (typeof source === 'number') free(source);
      }
      try { element.setPointerCapture(event.pointerId); } catch { /* gesto já encerrado */ }
      own(code, event.pointerId);
    });
    element.addEventListener('pointerup', event => free(event.pointerId));
    for (const type of ['pointercancel', 'lostpointercapture']) {
      element.addEventListener(type, event => free(event.pointerId));
    }
    element.addEventListener('pointerleave', event => {
      if (!element.hasPointerCapture(event.pointerId)) free(event.pointerId);
    });
    element.addEventListener('click', event => {
      // Clique sem toque: teclado e leitor de tela.
      if (event.detail === 0 && event.timeStamp - touchedAt > 700 && !heldButtons.has(code) && !controlsBlocked()) {
        pressKey(code);
        releaseKey(code);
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
    free(source);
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
    uiMode = state.initialized ? 'idle' : 'clock_wait';
    selectedSide = null;
    selectedIndex = -1;
    clockHour = 0;
    clockMinute = 0;
    clockField = 'hour';
    animation = null;
    rps = null;
    lever = null;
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
  const handNames = { rock: 'pedra', paper: 'papel', scissors: 'tesoura' };
  const NEED_ICON = { sulk: 'food', sick: 'medicine', food: 'food', drink: 'drink', dirty: 'bath', hot: 'ac', cold: 'ac', sad: 'play' };
  let guideKey = '';

  function guideState() {
    if (uiMode === 'clock_wait') {
      return { key: 'clock_wait', text: 'Aperte ENTER para ajustar o relógio.', action: 'start' };
    }
    if (uiMode === 'clock_set') {
      return { key: 'clock_set', text: 'Segure ◀ para avançar. ▶ alterna hora e minuto. ENTER confirma.', action: 'now' };
    }
    if (uiMode === 'clock' && !state.initialized) {
      return { key: 'clock_ready', text: 'Relógio certo! Aperte CLOCK para o ovo aparecer.', action: 'hatch' };
    }
    if (uiMode === 'clock') return { key: 'clock', text: 'Esse é o relógio. Aperte Clock ou Esc para voltar ao Dino.' };
    if (animation) {
      const activity = { hatch: 'O ovo está chocando', hearts: 'Pedra, papel e tesoura', cheer: 'O Dino gostou', drink: 'Bebendo água', eat: 'Hora de comer', pet: 'Recebendo carinho', bath: 'No banho', study: 'Estudando', medicine: 'Tomando o remédio', refuse: isSleeping() ? 'Ele está dormindo' : 'Ele recusou' };
      if (animation.type === 'duel') return duelState();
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
      return { key: 'rps', text: `Rodada ${rps.round + 1}/5 · Sua escolha é ${handNames[RPS[rps.choice]]}. ◀ ▶ troca · Enter joga.` };
    }
    if (uiMode === 'switch') {
      const target = lever.id === 'light' ? 'a luz' : 'o ar';
      return { key: 'switch', text: `${lever.on ? 'ON liga' : 'OFF desliga'} ${target}. ◀ ON · OFF ▶ · ENTER confirma.`, action: 'confirm' };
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

  function duelState() {
    const { player, dino, dinoWon } = rps.last;
    if (performance.now() - animation.startedAt < animation.marks[1]) {
      return { key: 'duel', text: `Você jogou ${handNames[player]} e ele jogou ${handNames[dino]}.` };
    }
    if (rps.round === 5) {
      return { key: 'score', text: 'Placar final · Você ' + rps.playerWins + ' × ' + rps.dinoWins + ' Dino' };
    }
    return { key: 'duel', text: player === dino ? 'Empate, ponto seu!' : dinoWon ? 'O Dino ganhou!' : 'Você ganhou!' };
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
    if (g.action === 'hatch') guideAction.textContent = 'Chocar agora';
    if (g.action === 'confirm') guideAction.textContent = 'Confirmar';
    if (g.action === 'egg') guideAction.textContent = 'Chocar ovo novo';
    guideAction.dataset.action = g.action || g.need || '';
    const needIcon = g.need === 'light' ? 'light' : NEED_ICON[g.need];
    for (const id of ALL_ICONS) iconElements[id].classList.toggle('needs', id === needIcon);
  }

  guideAction.addEventListener('click', () => {
    audioUnlocked = true;
    if (['start', 'now'].includes(guideAction.dataset.action)) {
      catchUp();
      if (!state.ending) {
        applyClock(true);
        if (!state.initialized) hatchEgg();
        else uiMode = 'idle';
      }
    } else if (guideAction.dataset.action === 'hatch') {
      handleButton('CLOCK');
    } else if (['serve', 'confirm'].includes(guideAction.dataset.action)) {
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
        ctx.fillRect(columns[col], lines[row], columns[col + 1] - columns[col] - gap, lines[row + 1] - lines[row] - gap);
      }
    }
  }

  function drawMatrix(matrix, x, y, dot = pixel) {
    matrix.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) if (line[col] !== '.') dot(x + col, y + row);
    });
  }

  function drawText(text, x, y, font = FONT) {
    for (const char of text) {
      const glyph = font[char];
      drawMatrix(glyph.map(line => line.replaceAll('0', '.')), x, y);
      x += glyph[0].length + 1;
    }
  }

  function getDino() {
    if (state.stage < 2) return SPRITES.common[state.stage];
    return SPRITES[state.branch || 'pasta'][state.stage - 2];
  }

  function pet() {
    return { stage: state.stage, branch: state.branch || 'pasta', sprite: getDino() };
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
        (x, y) => ink.fillRect(x, y, 1, 1));
      figure.append(image);
      parent.append(figure);
    }
    for (const line of chart.querySelectorAll('[data-path]')) {
      const branch = line.dataset.path;
      const first = branch === 'common' ? 1 : 3;
      SPRITES[branch].forEach((sprite, i) => tile(line, sprite, 'Nível ' + (first + i)));
    }
    const farewell = chart.querySelector('.endings');
    tile(farewell, endings.angel, 'Anjo');
    tile(farewell, endings.vampire, 'Vampiro');
    tile(farewell, endings.grave, 'Lápide');
  }, { once: true });

  function drawDigit(digit, x, y) {
    const on = SEGMENTS[digit];
    if (on.includes('a')) pixel(x, y, 4);
    if (on.includes('g')) pixel(x, y + 3, 4);
    if (on.includes('d')) pixel(x, y + 6, 4);
    if (on.includes('f')) pixel(x, y, 1, 4);
    if (on.includes('b')) pixel(x + 3, y, 1, 4);
    if (on.includes('e')) pixel(x, y + 3, 1, 4);
    if (on.includes('c')) pixel(x + 3, y + 3, 1, 4);
  }

  // Hora sem zero à esquerda, AM ou PM embaixo e os segundos no canto.
  // https://www.youtube.com/watch?v=p_CR5zgw4U0
  function drawClock(setting = false) {
    const now = setting ? null : gameDate();
    const hour = setting ? clockHour : now.getHours();
    const minute = String(setting ? clockMinute : now.getMinutes()).padStart(2, '0');
    const second = String(setting ? 0 : now.getSeconds()).padStart(2, '0');
    // O relógio entra da direita em quatro passos inteiros do LCD.
    const offset = setting || reducedMotion.matches ? 0 :
      Math.max(0, 4 - Math.floor((performance.now() - clockShownAt) / 70)) * 4;
    // O campo em ajuste pisca. A cada toque ele volta aceso.
    const lit = uiMode !== 'clock_set' || Math.floor((performance.now() - clockTouched) / 500) % 2 === 0;
    const shown = hour === 12 ? 12 : hour % 12;
    if (lit || clockField !== 'hour') {
      if (shown > 9) pixel(1 + offset, 1, 1, 7);
      drawDigit(shown % 10, 3 + offset, 1);
    }
    pixel(8 + offset, 3);
    pixel(8 + offset, 5);
    if (lit || clockField !== 'minute') {
      drawDigit(minute[0], 10 + offset, 1);
      drawDigit(minute[1], 15 + offset, 1);
    }
    drawMatrix(PERIOD[hour < 12 ? 'AM' : 'PM'], offset, 11);
    drawText(second, 12 + offset, 11);
  }

  function drawStats() {
    if (statsPage === 0) {
      const [features, extra] = moods[state.mood];
      drawMatrix(moodFace.rows, moodFace.x, moodFace.y);
      drawMatrix(features.rows, features.x, features.y);
      for (const [x, y] of extra) pixel(x, y);
    }
    if (statsPage === 1) {
      drawMatrix(scholar.rows, scholar.x, scholar.y);
      drawMatrix(LETTERS[GRADES[state.education][0]], 11, 8);
      pixel(16, 11, 3);
      pixel(17, 10, 1, 3);
    }
    if (statsPage === 2) {
      drawText(String(state.weight).padStart(2), 4, 2, { ...FONT, ' ': ['000'] });
      drawText('kg', 12, 2);
      drawMatrix(portrait.rows, portrait.x, portrait.y);
      drawText(String(displayDay()).padStart(2), 12, 11, { ...FONT, ' ': ['000'] });
    }
    if (statsPage === 3) {
      for (let i = 0; i < 4; i++) {
        const fill = clamp(state.food - i * 2, 0, 2);
        drawMatrix(bowls[['empty', 'half', 'full'][fill]], 1 + i % 2 * 9, 2 + Math.floor(i / 2) * 8);
      }
    }
    if (statsPage === 4) {
      for (let i = 0; i < 4; i++) {
        drawMatrix(glasses[i < state.drink ? 'full' : 'empty'], 2 + i % 2 * 8, 1 + Math.floor(i / 2) * 8);
      }
    }
    if (statsPage === 5) {
      // O mercúrio é fixo. As fotos de 25 e 40 graus têm o mesmo desenho.
      drawMatrix(thermometer.rows, thermometer.x, thermometer.y);
      drawText(String(state.temperature), 8, 3);
      pixel(15, 1);
      drawText('C', 16, 3);
    }
  }

  // O manual pede a escolha em ◀ ▶ e a confirmação em ENTER. ON fica à esquerda
  // e OFF à direita. Sem foto desta tela, a escolha pisca como a hora em ajuste.
  function drawSwitch() {
    const lit = Math.floor((performance.now() - lever.touched) / 500) % 2 === 0;
    if (lit || !lever.on) drawText('ON', 0, 1, LETTERS);
    if (lit || lever.on) drawText('OFF', 5, 9, LETTERS);
  }

  function render(timestamp, advance) {
    // Atualizar o LCD após uma tecla não deve acelerar o passo do Dino.
    if (advance) frame += 1;
    refreshScreen();
    if (animation && timestamp - animation.startedAt >= animation.duration) finishAnimation();
    updateGuide();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const screenOff = state.initialized && state.alive && !state.ending && !state.lightsOn && uiMode === 'idle';
    lcd.classList.toggle('screen-off', screenOff);
    if (screenOff) {
      ctx.fillStyle = cachedInk;
      pixel(0, 0, GRID_W, GRID_H);
      if (isSleeping()) {
        ctx.fillStyle = '#9eab8b';
        scenes.dark(pet(), frame % 2);
      }
      return;
    }
    ctx.fillStyle = 'rgba(17, 29, 19, 0.055)';
    pixel(0, 0, GRID_W, GRID_H);
    ctx.fillStyle = cachedInk;
    if (uiMode === 'clock_wait' || uiMode === 'clock_set') { drawClock(true); return; }
    if (uiMode === 'clock') { drawClock(); return; }
    if (uiMode === 'stats') { drawStats(); return; }
    if (uiMode === 'food') { scenes.draw(dishes[FOODS[foodChoice].id][0]); return; }
    if (uiMode === 'rps') { scenes.draw(hands[RPS[rps.choice]]); return; }
    if (uiMode === 'switch') { drawSwitch(); return; }

    if (animation) {
      const elapsed = timestamp - animation.startedAt;
      const step = animation.marks.findIndex(end => elapsed < end);
      animation.frames.at(step)[1]();
      return;
    }

    if (!state.initialized) return;
    if (!state.alive || state.ending) {
      scenes.farewell(state.ending || 'grave', frame);
      return;
    }

    const condition = isSleeping() ? 'sleep' : state.sick ? 'sick'
      : state.temperature < 20 && state.acOn ? 'cold' : state.temperature > 30 && !state.acOn ? 'hot'
      : state.dirty ? 'dirty' : state.lowMoodHours === SULK_HOURS ? 'sulk' : null;
    if (condition) scenes.condition(pet(), condition, frame);
    else scenes.idle(pet(), frame);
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
    let delay = BEAT;
    if (uiMode === 'clock') {
      delay = !reducedMotion.matches && performance.now() - clockShownAt < 280
        ? 70 : 1000 - gameDate().getMilliseconds();
    } else if (uiMode === 'clock_set') {
      delay = 500 - (performance.now() - clockTouched) % 500;
    } else if (uiMode === 'switch') {
      delay = 500 - (performance.now() - lever.touched) % 500;
    } else if (animation) {
      const elapsed = performance.now() - animation.startedAt;
      delay = Math.max(1, Math.ceil((animation.marks.find(end => elapsed < end) ?? elapsed) - elapsed));
    }
    displayTimer = setTimeout(tickDisplay, delay);
  }
  // Sombra do cristal líquido no fundo do visor. Fica no canvas porque o filtro
  // CSS saía irregular no Safari. O desenho passa fora da área e só a sombra cai.
  function castInk() {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.shadowColor = '#17303a52';
    ctx.shadowBlur = 3.2 * unit;
    ctx.shadowOffsetX = 2 * canvas.width + 2 * unit;
    ctx.shadowOffsetY = 2.5 * unit;
    ctx.drawImage(canvas, -2 * canvas.width, 0);
    ctx.restore();
  }
  function refreshDisplay(advance = false) {
    render(performance.now(), advance);
    castInk();
    scheduleDisplay();
  }
  function tickDisplay() {
    refreshDisplay(true);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { syncPet(); refreshDisplay(); }
    else { clearTimeout(displayTimer); cancelAll(); syncPet(); saveState(); }
  });
  window.addEventListener('pagehide', saveState);
  tickDisplay();
  // O navegador informa o tamanho exato em pontos físicos. Onde esse dado não
  // existe (Safari) ou ignora a densidade da tela, arredonde as bordas como ele.
  const matrixSize = new ResizeObserver(([entry]) => {
    const [exact] = entry.devicePixelContentBoxSize || [];
    const { left, top, right, bottom } = canvas.getBoundingClientRect();
    const span = (start, end) => Math.round(end * devicePixelRatio) - Math.round(start * devicePixelRatio);
    let width = span(left, right), height = span(top, bottom);
    if (exact && Math.abs(exact.inlineSize - width) < 2) [width, height] = [exact.inlineSize, exact.blockSize];
    if (!width || !height || (width === canvas.width && height === canvas.height)) return;
    fitMatrix(width, height);
    refreshDisplay();
  });
  try { matrixSize.observe(canvas, { box: 'device-pixel-content-box' }); }
  catch { matrixSize.observe(canvas); }
  // O visor para em segundo plano. Só há trabalho em abas ocultas se
  // o dono pediu avisos. A retomada sempre usa a hora, não o número de ticks.
  setInterval(() => {
    if (!document.hidden || bell.getAttribute('aria-pressed') === 'true') syncPet();
  }, 30 * 1000);
})();
