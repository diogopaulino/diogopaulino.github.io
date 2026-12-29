import * as art from './telas.js?v=1';

// O brinquedo troca de quadro uma vez por segundo. Quadros medidos nos vídeos
// de https://store.steampowered.com/app/4152370/Remagotchi/
export const BEAT = 1000;
const GRID_W = 19;
const GRID_H = 16;

// Compor primeiro em memória deixa a mão e a seringa cobrirem o corpo sem
// acender um ponto duas vezes. Um ponto aqui é sempre uma célula do LCD.
export function createScenes(dot) {
  const cells = new Uint8Array(GRID_W * GRID_H);
  function point(x, y, on = true) {
    if (x >= 0 && x < GRID_W && y >= 0 && y < GRID_H) cells[y * GRID_W + x] = Number(on);
  }
  function points(list, dx = 0, dy = 0) {
    for (const [x, y] of list) point(x + dx, y + dy);
  }
  function stamp(lines, x, y, opaque = false) {
    lines.forEach((line, row) => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '#' || line[i] === 'o') point(x + i, y + row);
        else if (opaque) point(x + i, y + row, false);
      }
    });
  }
  function put(image, dx = 0, dy = 0, opaque = false) {
    stamp(image.rows, image.x + dx, image.y + dy, opaque);
  }
  function show() {
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) dot(i % GRID_W, Math.floor(i / GRID_W));
    }
    cells.fill(0);
  }

  // Um dino abaixado perde uma linha do corpo e mantém os pés no lugar.
  function dip(sprite) {
    const eyes = sprite.findIndex(row => row.includes('o'));
    return sprite.filter((row, i) => i !== eyes + 1);
  }

  // Chão do recém-nascido, dos redondos e dos que já têm patas.
  const floor = stage => stage === 0 ? 13 : stage < 3 ? 15 : 16;
  const middle = sprite => Math.floor((GRID_W - sprite[0].length) / 2);

  // Dois quadros por fase: baixo e alto.
  function gait({ stage, branch, sprite }) {
    if (stage === 0) return [art.baby.low, sprite];
    if (stage === 1) return [art.child.low, sprite];
    if (stage === 2) return [art.youth.low, sprite];
    const known = art.strides[branch]?.[stage - 2];
    if (!known) return [dip(sprite), sprite];
    return known.map(step => step || sprite);
  }

  function crest({ stage, branch }, x, y) {
    if (stage === 2) points(art.crests[branch], x, y);
  }

  // A cabeça suja apaga os contornos e deixa só os olhos claros. Quem já tem
  // patas escurece da cabeça ao pescoço.
  function smear(sprite, x, y, whole) {
    const eyes = sprite.findIndex(row => row.includes('o'));
    sprite.forEach((row, j) => {
      const below = j - eyes;
      const start = row.indexOf('#');
      let end = row.lastIndexOf('#');
      if (!whole) {
        if (below > 4) return;
        if (below > 2) end = [...row].findIndex((mark, i) => mark === '#' && i > start + 3) - 2 * (below - 2);
      }
      for (let i = start; i <= end; i++) point(x + i, y + j, row[i] !== 'o');
    });
  }

  function body(pet, high, dx = 0, dirty = false) {
    const sprite = gait(pet)[Number(high)];
    const x = middle(sprite) + dx;
    const y = floor(pet.stage) - sprite.length;
    stamp(sprite, x, y);
    if (!high) crest(pet, x + 1, y);
    if (dirty) smear(sprite, x, y, pet.stage < 3);
  }

  // Rosto dos níveis 4 a 6. As fotos cobrem o tiranossauro bravo. Os demais
  // seguem os traços vistos nos níveis menores.
  const mouths = {
    laugh: ['#####', '.###.'], shout: ['.###.', '#####', '#####'], flat: ['###'], smile: ['#...#', '.###.']
  };
  function face(sprite, x, y, eyes, mouth) {
    const line = sprite.findIndex(row => row.includes('o'));
    const left = sprite[line].indexOf('o');
    const right = sprite[line].lastIndexOf('o');
    stamp(sprite, x, y);
    if (eyes === 'dash') {
      point(x + left - 1, y + line);
      point(x + right + 1, y + line);
    } else if (eyes === 'cross') {
      for (const eye of [left, right]) points([[-1, 0], [1, 0], [0, -1], [0, 1]], x + eye, y + line);
    }
    if (!mouth) return;
    const shape = mouths[mouth];
    stamp(shape, x + Math.round((left + right + 1 - shape[0].length) / 2), y + line + 2);
  }
  function grown(pet, eyes, mouth, dx = 0) {
    const sprite = pet.sprite;
    face(sprite, middle(sprite) + dx, GRID_H - sprite.length, eyes, mouth);
  }

  const shapes = [art.baby, art.child, art.youth];
  // Altura e coluna em que a marca da espécie encosta no corpo do nível 3.
  const crestAt = { joy: [1, 2], sulk: [1, 5], hot: [0, 2], cold: [3, 4] };
  function mood(pet, name) {
    const { stage } = pet;
    if (stage > 2) {
      const looks = { joy: ['open', 'laugh'], sulk: ['dash', 'flat'], hot: ['dash', 'shout'], cold: ['dash', 'flat'] };
      if (name === 'hot' && stage === 5 && pet.branch === 'meat') return put(art.roar);
      grown(pet, ...looks[name]);
      if (name === 'joy') points([[13, 0], [14, 1], [17, 1], [16, 2], [18, 5], [17, 5]]);
      if (name === 'cold') points([[14, 1], [15, 2], [16, 1], [17, 2]]);
    } else if (name === 'sulk' && !stage) {
      stamp(art.baby.sulk, 5, 6);
    } else {
      put(shapes[stage][name]);
      if (stage === 2) crest(pet, ...crestAt[name]);
    }
    if (name === 'cold' && !stage) points([[3, 6], [2, 7], [15, 6], [16, 7]]);
    if (name === 'sulk') points(stage ? art.marks.cloud : art.marks.cloudSmall);
    if (name === 'hot') put(art.marks.anger);
  }

  const chevron = [[0, 0], [1, 1], [0, 2]];
  function ill(pet, step) {
    const { stage } = pet;
    if (stage > 2) {
      grown(pet, step ? 'cross' : 'dash');
      for (const dx of [14, 17]) {
        for (const [x, y] of chevron) point(dx + (step ? 1 - x : x), y);
      }
      return;
    }
    const small = stage === 0;
    // O filhote se ergue uma linha quando os olhos viram cruz.
    const [left, top] = small ? [4, 10 - step] : [3, 9];
    stamp(small ? (step ? art.sick.smallHigh : art.sick.small) : art.sick.large, left, top);
    const line = small ? 13 - step : 12;
    if (stage === 2) {
      crest(pet, left, top);
      point(14, 13, false);
      point(14, 14, false);
      points([[15, 13], [16, 14], [14, 15], [15, 15]]);
    }
    for (const eye of small ? [7, 9] : [6, 11]) {
      if (step) points([[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]], eye, line);
    }
    if (!step) {
      const dashes = small ? [6, 7, 9, 10] : [5, 6, 7, 10, 11, 12];
      for (const x of dashes) point(x, line);
    }
    const y = small ? 5 - 2 * step : 4;
    for (const dx of small ? [6, 10] : [5, 10]) {
      for (const [x, row] of chevron) point(dx + (step ? 1 - x : x), y + row);
    }
  }

  // O Z sai de perto da cabeça e sobe para o canto.
  function snore({ stage }, step) {
    if (stage > 2) return stamp(art.marks.zee, step ? 15 : 14, step ? 0 : 1);
    if (stage || !step) return stamp(art.marks.zee, stage && !step ? 13 : 11, 3);
    stamp(art.marks.zee, 14, 1);
    points([[12, 7], [11, 8]]);
  }
  const resting = ({ stage }, step) => (stage ? art.child : art.baby)[step ? 'sleepB' : 'sleepA'];

  function asleep(pet, step) {
    if (pet.stage > 2) {
      const sprite = step ? dip(pet.sprite) : pet.sprite;
      face(sprite, 0, GRID_H - sprite.length, 'dash');
    } else {
      const pose = resting(pet, step);
      put(pose);
      crest(pet, step ? 0 : 1, pose.y);
    }
    snore(pet, step);
  }

  // Com a luz apagada só os olhos, o focinho e o Z ficam claros.
  function dark(pet, step) {
    if (pet.stage > 2) {
      const sprite = step ? dip(pet.sprite) : pet.sprite;
      const line = sprite.findIndex(row => row.includes('o'));
      const left = sprite[line].indexOf('o');
      const right = sprite[line].lastIndexOf('o');
      for (const eye of [left - 1, left, right, right + 1]) point(eye, GRID_H - sprite.length + line);
    } else {
      const { x, y, rows } = resting(pet, step);
      rows.forEach((row, j) => {
        for (let i = row.indexOf('#') + 1; i < row.lastIndexOf('#'); i++) {
          if (j && j < rows.length - 1 && row[i] === '#' && row[0] === '#') point(x + i, y + j);
        }
      });
    }
    snore(pet, step);
    show();
  }

  function idle(pet, beat) {
    // Cinco tempos. Abaixa, pula para um lado, abaixa, pula para o outro.
    const step = beat % 5;
    const wide = pet.sprite[0].length > 17;
    body(pet, step % 2 || step === 4, [0, wide ? 0 : -1, 0, 1, 0][step]);
    show();
  }

  function condition(pet, status, beat) {
    const step = beat % 2;
    if (status === 'sleep') asleep(pet, step);
    else if (status === 'sick') ill(pet, step);
    else if (step) body(pet, true);
    else if (status === 'dirty') body(pet, pet.stage === 0 || pet.stage > 2, 0, true);
    else mood(pet, status);
    show();
  }

  function farewell(kind, beat) {
    stamp(kind === 'vampire' && beat % 2 ? art.vampireDown : art.endings[kind], 0, 0);
    show();
  }

  const frame = (ms, draw) => [ms, () => { draw(); show(); }];
  const react = (pet, name) => [0, 1, 0, 1].map(on => frame(BEAT, () => on ? mood(pet, name) : body(pet, true)));

  function drink(pet) {
    const bubbles = [[], [[7, 2], [3, 3]], [[7, 2], [3, 3]], [[1, 1], [7, 1]], [[1, 1], [7, 1]], [[0, 0], [7, 0]], [[0, 0], [7, 0]]];
    return bubbles.map((air, i) => frame(i ? BEAT : BEAT / 2, () => {
      const gulp = i % 2;
      if (pet.stage === 0) {
        stamp(gulp ? art.baby.gulp : art.baby.sip, 10, gulp ? 1 : 2);
      } else {
        const sprite = gait(pet)[gulp];
        stamp(sprite, 10, gulp ? 1 : 12 - Math.min(12, sprite.length));
        if (gulp) {
          const line = sprite.findIndex(row => row.includes('o'));
          point(10 + sprite[line].indexOf('o') + 1, line + 3);
        }
      }
      put(art.cup, 0, 0, true);
      for (let y = 9 + i; y < 15; y++) for (let x = 2; x < 7; x++) if (y < 14 || (x > 2 && x < 6)) point(x, y);
      put(art.straw);
      points(air);
    }));
  }

  function eat(pet, { food }) {
    const [dish, first, second] = art.dishes[food.id];
    const plate = image => frame(BEAT, () => image && put(image));
    return [first, second, null, dish, first, second, null].map(plate).concat(react(pet, 'joy'));
  }

  function bathe(pet, { dirty }) {
    const scene = (black, step) => frame(BEAT, () => {
      if (pet.stage > 2) {
        const sprite = pet.sprite;
        const y = GRID_H - sprite.length;
        face(sprite, 9, y, 'open', black ? null : 'smile');
        if (black) smear(sprite, 9, y, false);
      } else if (black) {
        put(art.dirtyBath);
      } else if (pet.stage) {
        put(art.cleanBath);
      } else {
        stamp(art.baby.gulp, 10, 9);
      }
      stamp(art.shower.rows, 0, 1);
      points(art.splashes[step]);
    });
    return [scene(dirty, 0), scene(dirty, 1), scene(dirty, 0), scene(false, 1), scene(false, 0), scene(false, 1)]
      .concat(react(pet, 'joy'));
  }

  function caress(pet) {
    const touch = near => frame(BEAT, () => {
      if (!near) {
        const sprite = pet.sprite;
        stamp(sprite, pet.stage ? 0 : 1, 15 - Math.min(15, sprite.length));
      } else if (pet.stage === 0) {
        stamp(art.baby.sip, 1, 9);
        points([[4, 13], [5, 13]]);
      } else if (pet.stage < 3) {
        put(art.youth.pet);
        if (pet.stage === 2) crest(pet, 0, 4);
      } else {
        face(pet.sprite, 0, GRID_H - pet.sprite.length, 'open', 'smile');
      }
      stamp(art.palm, near ? 10 : 12, 3, true);
    });
    return [touch(true), touch(false), touch(true), touch(false)].concat(react(pet, 'joy'));
  }

  function inject(pet) {
    return [0, 1, 2, 3].map(step => frame(BEAT, () => {
      if (pet.stage === 0) {
        stamp(art.sick.small, 3, 10);
        points([[5, 13], [6, 13], [8, 13], [9, 13]]);
      } else if (pet.stage < 3) {
        stamp(art.sick.large, 0, 9);
        points([[2, 12], [3, 12], [4, 12], [7, 12], [8, 12], [9, 12]]);
        crest(pet, 0, 9);
      } else {
        face(pet.sprite, -1, GRID_H - pet.sprite.length, 'dash');
      }
      put(art.syringe, 0, 0, true);
      for (let i = 0; i <= step; i++) point(16, 6 + i, false);
      point(13, 9 + step % 2);
    })).concat(react(pet, 'joy'));
  }

  function learn(pet) {
    return [0, 1, 0, 1, 0, 1].map(step => frame(BEAT, () => {
      put(art.desk);
      if (step) points([[9, 8], [16, 5]]);
      else {
        for (let x = 7; x < 12; x++) points([[x, 6], [x, 7]]);
        points([[18, 3], [17, 4]]);
      }
    })).concat(react(pet, 'joy'));
  }

  function refuse(pet) {
    return [-1, 1, -1, 1].map(dx => frame(BEAT / 2, () => {
      if (pet.stage === 0) stamp(art.baby.sulk, 5 + dx, 6);
      else if (pet.stage < 3) put(shapes[pet.stage].sulk, dx);
      else grown(pet, 'dash', 'flat', pet.sprite[0].length > 17 ? 0 : dx);
      if (pet.stage === 2) crest(pet, 1 + dx, 5);
    }));
  }

  function duel(pet, { player, dino, dinoWon }) {
    const paw = () => stamp(art.paws[dino], 12, 2);
    return [
      frame(BEAT / 2, paw),
      frame(BEAT, () => { paw(); put(art.hands[player]); })
    ].concat(react(pet, dinoWon ? 'joy' : 'sulk'));
  }

  function hatch() {
    return art.EGG_SHOW.map(([ms, image]) => frame(ms, () => {
      if (!image) return;
      if (image.rows) return put(image);
      const [left, top, width, height] = image.fill || [0, 0, GRID_W, GRID_H];
      for (let y = top; y < top + height; y++) {
        for (let x = left; x < left + width; x++) if (image.fill || (x + y) % 2 === image.checker) point(x, y);
      }
    }));
  }

  const plays = {
    hatch, drink, eat, study: learn, pet: caress, bath: bathe, medicine: inject, refuse, duel,
    cheer: pet => pet.stage ? react(pet, 'joy') :
      ['relief', 'joy', 'relief', 'joy'].map(name => frame(BEAT, () => mood(pet, name))),
    hearts: () => [frame(BEAT, () => put(art.hearts))]
  };
  function timeline(type, pet, data) {
    return plays[type](pet, data);
  }

  function draw(image) {
    put(image);
    show();
  }

  return { idle, condition, dark, farewell, timeline, draw };
}
