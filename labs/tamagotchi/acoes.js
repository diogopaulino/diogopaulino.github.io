// Desenhos próprios para os 19 × 16 segmentos. O cardápio ocupa a tela
// inteira. A orientação do prato não depende do sentido da caminhada.
// Fotos das ações: https://yuba-tarian.hatenablog.com/entry/2024/06/26/ラクラクダイノくんを育てたい！
export const dishes = {
  burger: [
    '.....#######.....',
    '...##.......##...',
    '..#...#...#...#..',
    '.#..#...#....#.#.',
    '.#.............#.',
    '..#############..',
    '.#..##.#..##...#.',
    '#.##..#.##..###.#',
    '.###############.',
    '.#.............#.',
    '..#...........#..',
    '...###########...'
  ],
  chicken: [
    '...#####.......',
    '..#.....##.....',
    '.#..##....#....',
    '#..#.......#...',
    '#.#........#...',
    '#..........#...',
    '#.........#....',
    '.#........#..#.',
    '..##.....#.##.#',
    '....#####.#...#',
    '..........#..#.',
    '...........##..'
  ],
  apple: [
    '......#..####.',
    '.......##..#..',
    '.......####...',
    '..#####..###..',
    '.#.....##...#.',
    '#...##.......#',
    '#..#.........#',
    '#.#..........#',
    '#............#',
    '.#..........#.',
    '.#..........#.',
    '..#........#..',
    '...###..###...',
    '......##......'
  ],
  carrot: [
    '..........##..#',
    '........#.#..#.',
    '.........##.#.#',
    '......###.##.#.',
    '.....#...#.##.#',
    '....#.##..#..#.',
    '...#.......#...',
    '...###....#....',
    '..#.....##.....',
    '..#.##.#.......',
    '.#...##........',
    '.#.##..........',
    '#.#............',
    '##.............'
  ],
  icecream: [
    '.....###.....',
    '....#...#....',
    '...#.....#...',
    '...#..###....',
    '..#.##....#..',
    '.#.......#.#.',
    '#...#####...#',
    '#############',
    '.#..#...#..#.',
    '..#..#.#..#..',
    '...#..#..#...',
    '....##.##....',
    '.....#.#.....',
    '......#......'
  ],
  noodles: [
    '......##########',
    '.....#.#........',
    '.....###########',
    '.....#.#.#......',
    '......#.#.#.....',
    '.....#.#.#......',
    '...##.#.#.###...',
    '.##..#.#.#...##.',
    '################',
    '.#............#.',
    '..##........##..',
    '....########....',
    '.....#....#.....',
    '.....######.....'
  ]
};

const palm = ['..###..', '.#...##', '#.##...', '#...###', '.#.#...', '..#####'];
const syringe = ['.#####.', '...#...', '...#...', '#######', '.#...#.', '.###.#.', '.#...#.', '.#####.', '..###..', '..#....', '.#.....'];
const shower = ['#######..', '......#..', '....#####', '...######'];
const cap = ['....#####....', '..##.....##..', '##.........##', '..#########.#', '..#.......#.#'];
const book = [
  '.#####...#####.',
  '#.....#.#.....#',
  '#..##..#..##..#',
  '#......#......#',
  '#.###..#..###.#',
  '#......#......#',
  '.######.######.',
  '.......#.......'
];
const zzz = ['#####', '...#.', '..#..', '.#...', '#####'];
const angry = ['.#.#.', '##.##', '.....', '##.##', '.#.#.'];
const faces = {
  smile: ['#..#', '.##.'], frown: ['.##.', '#..#'],
  bite: ['.##.', '####', '.##.'], chew: ['###'], gasp: ['###', '###']
};

// Compor primeiro em memória deixa o livro e as mãos cobrirem o corpo sem
// acender um ponto duas vezes. Um ponto aqui é sempre uma célula do LCD.
export function createScenes(dot) {
  const cells = new Uint8Array(19 * 16);
  function point(x, y, on = true) {
    if (x >= 0 && x < 19 && y >= 0 && y < 16) cells[y * 19 + x] = Number(on);
  }
  function stamp(lines, x, y, opaque = false) {
    lines.forEach((line, row) => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '#') point(x + i, y + row);
        else if (opaque) point(x + i, y + row, false);
      }
    });
  }
  function show() {
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) dot(i % 19, Math.floor(i / 19));
    }
    cells.fill(0);
  }

  // Localizar os olhos na própria matriz mantém as feições no focinho em
  // todas as espécies. A cauda sempre conserva a orientação da cartela.
  function pose(sprite, x, bottom, eyes, mouth, dirty = false) {
    // O filhote ergue o rosto para abrir a boca, sem esticar seus pixels.
    if (sprite.length === 7 && (mouth && mouth !== 'chew' || eyes === 'cross')) {
      sprite = [...sprite.slice(0, 5), '#......#', '#......#', ...sprite.slice(5)];
    }
    const top = bottom - sprite.length;
    const eyeRow = sprite.findIndex(row => row.includes('o'));
    const y = top + eyeRow;
    const left = x + sprite[eyeRow].indexOf('o');
    const right = x + sprite[eyeRow].lastIndexOf('o');
    sprite.forEach((row, j) => {
      const start = row.indexOf('#'), end = row.lastIndexOf('#');
      for (let i = 0; i < row.length; i++) {
        if (row[i] === '#' || (dirty && i > start && i < end)) point(i + x, top + j);
      }
    });
    for (const eye of [left, right]) {
      if (eyes === 'cross') {
        stamp(['#.#', '.#.', '#.#'], eye - 1, y - 1);
      } else {
        point(eye, y, !dirty);
        if (eyes === 'closed') point(eye + (eye === left ? -1 : 1), y, !dirty);
        if (eyes === 'joy') {
          point(eye - 1, y + 1);
          point(eye + 1, y + 1);
        }
      }
    }
    if (mouth) {
      const shape = faces[mouth];
      const row = Math.min(y + 2, bottom - shape.length - 1);
      stamp(shape, Math.round((left + right - shape[0].length + 1) / 2), row);
    }
    return { right, y };
  }
  function center(image) {
    stamp(image, Math.floor((19 - image[0].length) / 2), Math.floor((16 - image.length) / 2));
  }

  // A mordida avança pela direita. A tela apaga por um quadro antes da
  // reação. Na massa, os fios sobem da tigela para os hashis.
  // https://www.youtube.com/watch?v=AVIj7ptJVk0&t=431s
  function meal(sprite, food, phase) {
    const x = Math.floor((19 - sprite[0].length) / 2);
    if (phase > 5) {
      const open = phase === 7;
      const { y } = pose(sprite, x, open ? 16 : 15, open ? 'joy' : 'open', open ? 'bite' : 'chew');
      if (open) {
        for (const side of [-1, 1]) {
          const dx = Math.min(8, 10 - x);
          const dy = x < 2 ? 2 : y;
          point(9 + side * dx, dy - 1);
          point(9 + side * (dx + 1), dy - 2);
          point(9 + side * (dx + 1), dy + 1);
        }
      }
      return;
    }
    if (phase === 5) return;
    const image = dishes[food];
    const eaten = phase;
    if (food === 'icecream') {
      const start = eaten * 2;
      if (start < 7) stamp(image.slice(start, 7), 3, 1 + start);
      stamp(image.slice(7), 3, 8);
      if (eaten) {
        point(2, start);
        point(16, start - 1);
      }
      return;
    }
    if (food === 'noodles') {
      stamp(image.slice(0, 3), 1, 1 - Math.min(1, eaten));
      const first = 6 + eaten;
      for (let i = 0; i < 3; i++) {
        for (let y = 4; y <= 8 - eaten; y++) point(first + i * 2 + (y + phase) % 2, y);
      }
      stamp(image.slice(6), 1, 7);
      return;
    }
    center(image);
    if (!eaten) return;
    const tip = 18 - eaten * 4;
    for (let y = 0; y < 16; y++) {
      const edge = tip + [1, 0, -1, 0][(y + eaten) % 4];
      for (let x = edge; x < 19; x++) point(x, y, false);
    }
    point(tip + 2, 4 - eaten % 2);
    point(tip + 4, 6);
    point(tip + 1, 9);
  }

  function activity(sprite, type, phase, data) {
    const width = sprite[0].length;
    const x = Math.floor((19 - width) / 2);
    const step = phase % 2;
    const end = phase === 7;
    if (type === 'eat') {
      meal(sprite, data.food.id, phase);
    } else if (type === 'drink') {
      // A cauda fica atrás do copo. O adulto olha para a direita para
      // manter o focinho no alto mesmo quando ocupa as 19 colunas.
      const drinking = width > 12 ? sprite.map(row => [...row].reverse().join('')) : sprite;
      const { y, right } = pose(drinking, 19 - width, sprite.length, step ? 'closed' : 'open', 'chew');
      const straw = right - 2;
      for (let i = 0; i <= straw - 5; i++) point(straw - i, y + 2 + Math.round(i * (7 - y) / (straw - 5)));
      stamp(['#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '.#######.'], 0, 9, true);
      for (let row = 0; row < 5 - Math.floor(phase / 2); row++) stamp(['#######'], 1, 14 - row);
      stamp(['#', '#', '#'], 5, 9);
      point(2, 7 - step);
      point(4, 5 - step);
    } else if (type === 'refuse') {
      // Seco e curto, só vira o rosto para os dois lados.
      const n = Math.floor(phase / 2) % 2;
      pose(sprite, x ? x + (n ? -1 : 1) : 0, 16, n ? 'closed' : 'open', 'frown');
    } else if (type === 'study') {
      pose(sprite, x, 16, 'open');
      stamp(['.#.........#.', '#..##...##..#', '#...........#', step ? '#....###....#' : '#.....#.....#'], 3, 4, true);
      stamp(cap, 3, 0, true);
      stamp(book, 2, 8, true);
      if (step) stamp(['.#.', '#.#', '#.#', '#.#', '.#.'], 8, 7, true);
    } else if (type === 'pet') {
      const face = pose(sprite, Math.min(2, x), 15, step ? 'joy' : 'closed', 'smile');
      const handX = Math.min(12, face.right + 2 + (step ? 0 : 2));
      stamp(palm, handX, Math.max(2, face.y - 5 + 3 * step), true);
      for (let i = handX + palm[0].length; i < 19; i++) {
        point(i, face.y - 4 + 3 * step);
        point(i, face.y + 3 * step);
      }
    } else if (type === 'bath') {
      pose(sprite, x, 16, 'closed', phase > 4 ? 'smile' : null, phase < 2);
      stamp(shower, 0, 0, true);
      for (let i = 0; i < 5; i++) {
        const y = (phase * 2 + i * 3) % 9;
        const dx = i * 4 + 1;
        if (y < 5 || dx < x || dx >= x + width) point(dx, 4 + y);
      }
      stamp([step ? '.##..##..##..##..##' : '#..##..##..##..##..', '###################'], 0, 14, true);
    } else if (type === 'medicine') {
      const jab = phase >= 2 && phase < 6;
      pose(sprite, Math.min(x, 2), 16, 'closed', jab ? 'frown' : 'smile');
      if (!end) stamp(syringe, jab ? Math.min(12, width + 1) : 12, jab ? 2 : 0, true);
      if (jab) stamp(['#..#', '.#.#', '..#.'], 4, step, true);
    } else if (type === 'ac') {
      pose(sprite, x, 16, step ? 'closed' : 'open', end ? 'smile' : null);
      stamp(['###############', '#..........##.#', '#.###########.#', '###############'], 2, 0, true);
      if (data.on) {
        for (const dx of [4, 9, 14]) stamp(['.#', '#.', '.#'], dx, 4 + step);
      }
    }
    show();
  }

  function condition(sprite, status, frame, dark) {
    const x = Math.floor((19 - sprite[0].length) / 2);
    const step = frame % 2;
    if (status === 'win') {
      pose(sprite, x, 16, 'joy', 'bite');
      for (const dx of [0, 15]) stamp(['#..#', '.#..', '....', '##..'], dx, step);
    } else if (status === 'sleep') {
      // Repouso junto à base. A cabeça se abaixa e o Z sobe lentamente.
      const rest = sprite.filter((row, i) => row.includes('o') || i === 0 || i === sprite.length - 1 || i % 2);
      pose(rest, Math.min(x, 3), 16, 'closed');
      stamp(zzz, 14, 2 - Math.floor(frame / 3) % 3);
    } else if (status === 'sick') {
      pose(sprite, x, 16, 'cross');
      for (const dx of [3, 8, 13]) stamp(['.#', '#.', '.#'], dx + step, 0);
    } else if (status === 'cold') {
      pose(sprite, x + (x ? step : 0), 16, 'closed', 'chew');
      for (const dx of [0, 17]) stamp(['#.', '.#', '#.', '.#'], dx, 4 + step);
    } else if (status === 'hot') {
      pose(sprite, x, 15 + step, 'open', step ? 'bite' : 'frown');
      stamp(angry, 14, step);
    } else if (status === 'sulk') {
      pose(sprite, x, 16, 'closed', 'chew');
      stamp(['..#.', '.#..', '#.##', '..#.'], 15, step);
    } else if (status === 'dirty') {
      pose(sprite, x, 15 + step, 'open', null, dark);
    }
    show();
  }

  return { activity, condition };
}
