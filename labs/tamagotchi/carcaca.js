// A versão vermelha usa diretamente a foto. Nas demais, a mesma luz do
// plástico vale para as duas faces. O LCD e o metal mantêm as cores de origem.
const key = 'dinokun:cor';
const shell = document.getElementById('tamaShell');
const buttons = document.querySelectorAll('.shell-picker button');
const blue = [0.16, 0.23, 0.75];
const red = [0.94, 0.04, 0.06];
const teal = [0.02, 0.84, 0.78];
const finishes = {
  amarelo: { body: [1, 0.81, 0.02], loop: blue, keys: red },
  turquesa: { body: teal, loop: blue, keys: null },
  branco: { body: [0.99, 0.98, 0.94], loop: teal, keys: red }
};

// Na foto de 1254 px, a alça amarela começa abaixo do elo de metal.
// O verso inverte o lado da corrente e desloca o centro da alça.
function paint({ data, width }, finish, front) {
  const loopX = front ? 607 : 644;
  for (let i = 308 * width * 4; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const y = Math.floor(i / 4 / width);
    const x = (i / 4) % width;
    if (y < 430 && Math.abs(x - loopX) > 215) continue;
    if (y < 356) {
      // O elo cruza a alça na diagonal e reflete o vermelho da caixa.
      const offset = front ? x - loopX : loopX - x;
      if (offset > y - (front ? 285 : 281) || g - b < 30) continue;
    }
    const light = Math.min(g, b);
    const pigment = Math.max(0, r - light);
    const label = front && finish.keys && y > 1006 && y < 1072 && x > 300 && x < 865;
    if (!label && (pigment < 12 || b >= r || g >= r)) continue;
    // O verde excedente varia entre o vermelho da caixa e o amarelo das
    // teclas. Misturar na borda conserva a penumbra e o antialiasing da foto.
    const ratio = (g - b) / Math.max(1, pigment);
    const t = Math.min(1, Math.max(0, (ratio - 0.12) / 0.52));
    const yellow = t * t * (3 - 2 * t);
    const accent = y < 420 ? finish.loop : finish.keys;
    const amount = pigment * (1.55 - 0.45 * r / 255);
    // Só a impressão branca recebe azul nas carcaças claras.
    const ink = label ? Math.max(0, light - 36) * 255 / (255 - 36) : 0;
    for (let c = 0; c < 3; c++) {
      const body = light + amount * finish.body[c] - ink * (1 - blue[c]);
      const detail = accent ? light + pigment * accent[c] : data[i + c];
      data[i + c] = body + yellow * (detail - body);
    }
  }
}

// Primeiro misturamos os pigmentos nos pontos da foto. Depois filtramos
// para a resolução da tela, em vez de descartar amostras de um canvas grande.
const faces = Array.from(shell.querySelectorAll('img.plastic'), image => {
  const canvas = document.createElement('canvas');
  canvas.hidden = true;
  canvas.className = 'plastic';
  canvas.setAttribute('aria-hidden', 'true');
  image.after(canvas);
  let original;

  function resize() {
    if (!original) return;
    const size = Math.min(original.width, Math.round(shell.clientWidth * devicePixelRatio));
    if (!size) return;
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(original, 0, 0, size, size);
  }

  function render() {
    if (!image.naturalWidth) return;
    const finish = finishes[shell.dataset.color];
    if (finish) {
      original ??= document.createElement('canvas');
      original.width = image.naturalWidth;
      original.height = image.naturalHeight;
      const ctx = original.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, original.width, original.height);
      paint(pixels, finish, !!image.closest('.front'));
      ctx.putImageData(pixels, 0, 0);
      resize();
    } else {
      original = null;
    }
    image.hidden = !!finish;
    canvas.hidden = !finish;
  }
  image.addEventListener('load', render, { once: true });
  return { render, resize, surface: () => original || image };
});

new ResizeObserver(() => faces.forEach(face => face.resize())).observe(shell);

export function surfaceFor(index) {
  return faces[index].surface();
}

function select(color) {
  if (color === 'menta') color = 'turquesa';
  if (!Object.hasOwn(finishes, color)) color = 'vermelho';
  if (shell.dataset.color === color) return;
  shell.dataset.color = color;
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.color === color));
  for (const face of faces) face.render();
}

try {
  select(localStorage.getItem(key));
} catch { /* A partida continua disponível em memória. */ }

window.addEventListener('storage', event => {
  if (event.key === key || event.key === null) select(event.newValue);
});

for (const button of buttons) button.addEventListener('click', () => {
  const color = button.dataset.color;
  if (shell.dataset.color === color) return;
  select(color);
  try { localStorage.setItem(key, color); }
  catch { document.getElementById('saveStatus').hidden = false; }
});

// Os contornos seguem a borracha, não a área retangular usada para o toque.
// As coordenadas estão no espaço da foto, antes de qualquer redução por CSS.
const rubber = {
  LEFT: 'M206 869L262 821Q280 807 283 830L280 939Q279 963 260 951L205 900Q193 885 206 869Z',
  RIGHT: 'M895 840Q896 815 915 830L966 878Q981 894 966 910L919 954Q895 971 895 946Z',
  ESC: 'M388 1083L473 1086Q486 1087 482 1100Q471 1145 429 1144Q388 1144 377 1101Q372 1083 388 1083Z',
  ENTER: 'M535 1094H621Q636 1094 631 1109Q622 1155 577 1156Q533 1155 523 1109Q520 1094 535 1094Z',
  CLOCK: 'M684 1088L770 1085Q784 1084 781 1099Q772 1147 728 1147Q687 1147 673 1103Q670 1089 684 1088Z'
};

// O fundo do encaixe fica parado. A tecla desce, perde um pouco do reflexo
// e recebe a sombra da borda superior. Só recortamos a tecla acionada.
export function sinkKey(button) {
  const surface = surfaceFor(0);
  if (surface instanceof HTMLImageElement && !surface.naturalWidth) return;
  let tile = button.querySelector('canvas');
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = tile.height = 180;
    tile.style.width = tile.style.height = 180 / 1254 * 100 + 'cqw';
    tile.setAttribute('aria-hidden', 'true');
    button.append(tile);
  }
  if (tile.dataset.color !== shell.dataset.color) {
    const style = getComputedStyle(button);
    const x = Number(style.getPropertyValue('--x'));
    const y = Number(style.getPropertyValue('--y'));
    const ctx = tile.getContext('2d');
    const outline = new Path2D(rubber[button.dataset.btn]);
    ctx.clearRect(0, 0, 180, 180);
    ctx.save();
    ctx.translate(90 - x, 90 - y);
    ctx.fillStyle = '#260f0b';
    ctx.fill(outline);
    ctx.clip(outline);
    ctx.translate(x, y + 5);
    ctx.scale(.94, .94);
    ctx.translate(-x, -y);
    ctx.clip(outline);
    ctx.drawImage(surface, 0, 0);
    const radius = button.classList.contains('side-key') ? 76 : 34;
    const shade = ctx.createLinearGradient(x, y - radius, x, y + radius);
    shade.addColorStop(0, '#190b03a8');
    shade.addColorStop(.38, '#32120a23');
    shade.addColorStop(1, '#3518084d');
    ctx.fillStyle = shade;
    ctx.fill(outline);
    ctx.restore();
    tile.dataset.color = shell.dataset.color;
  }
  // Até um clique mais curto que um quadro mostra o curso completo.
  tile.getAnimations().forEach(animation => animation.cancel());
  tile.animate([{ opacity: 0 }, { opacity: 1, offset: .24 }, { opacity: 1, offset: .47 }, {}], 180);
}
