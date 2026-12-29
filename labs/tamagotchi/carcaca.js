import { stamp } from './estampa.js?v=2';
import { createKeys } from './teclas.js?v=1';

// A foto é a carcaça vermelha sem impressão. Nas demais cores, a mesma luz do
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
    if (pigment < 12 || b >= r) continue;
    // O verde excedente varia entre o vermelho da caixa e o amarelo das
    // teclas. Misturar na borda conserva a penumbra e o antialiasing da foto.
    const ratio = (g - b) / Math.max(1, pigment);
    const t = Math.min(1, Math.max(0, (ratio - 0.12) / 0.52));
    const yellow = t * t * (3 - 2 * t);
    const accent = y < 420 ? finish.loop : finish.keys;
    const amount = pigment * (1.55 - 0.45 * r / 255);
    for (let c = 0; c < 3; c++) {
      const body = light + amount * finish.body[c];
      const detail = accent ? light + pigment * accent[c] : data[i + c];
      data[i + c] = body + yellow * (detail - body);
    }
  }
}

// Sombras de contato, em pontos da foto: deslocamento, desvio e cor. Já entram
// na imagem. Como filtro CSS, o Safari borrava o aparelho inteiro a cada quadro.
export const shadows = [
  { x: 3.51, y: 5.27, blur: 3.76, color: [0x27, 0x17, 0x14, 0x5c] },
  { x: 11.29, y: 15.05, blur: 11.29, color: [0x30, 0x21, 0x14, 0x3b] }
];
function castShadows(ctx, size) {
  const copy = document.createElement('canvas');
  copy.width = copy.height = size;
  const buffer = copy.getContext('2d');
  const unit = size / 1254;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const { x, y, blur, color: [r, g, b, a] } of shadows) {
    buffer.clearRect(0, 0, size, size);
    buffer.drawImage(ctx.canvas, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.shadowColor = `rgba(${r}, ${g}, ${b}, ${a / 255})`;
    ctx.shadowBlur = 2 * blur * unit;
    ctx.shadowOffsetX = x * unit;
    ctx.shadowOffsetY = y * unit;
    ctx.drawImage(copy, 0, 0);
  }
  ctx.restore();
}

const keys = createKeys(() => ({
  ctx: faces[0].ctx,
  photo: faces[0].photo(),
  wall: finishes[shell.dataset.color]?.body || red
}));
export const pressKey = keys.press;
export const releaseKey = keys.release;

// Primeiro misturamos os pigmentos nos pontos da foto. Depois filtramos
// para a resolução da tela, em vez de descartar amostras de um canvas grande.
// A impressão é vetorial e entra só no fim, já na escala de cada tela.
const faces = Array.from(shell.querySelectorAll('img.plastic'), image => {
  const canvas = document.createElement('canvas');
  canvas.hidden = true;
  canvas.className = 'plastic';
  canvas.setAttribute('aria-hidden', 'true');
  image.after(canvas);
  const front = !!image.closest('.front');
  const ctx = canvas.getContext('2d');
  let photo;

  function compose(ctx, size) {
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(size / 1254, 0, 0, size / 1254, 0, 0);
    ctx.drawImage(photo, 0, 0, 1254, 1254);
    if (front) stamp(ctx, shell.dataset.color);
  }

  function resize() {
    if (canvas.hidden) return;
    const size = Math.min(2508, Math.round(shell.clientWidth * devicePixelRatio));
    if (!size) return;
    canvas.width = canvas.height = size;
    compose(ctx, size);
    castShadows(ctx, size);
    if (front) keys.refresh();
  }

  function render() {
    if (!image.naturalWidth) return;
    const finish = finishes[shell.dataset.color];
    photo = image;
    if (finish) {
      photo = document.createElement('canvas');
      photo.width = image.naturalWidth;
      photo.height = image.naturalHeight;
      const ctx = photo.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, photo.width, photo.height);
      paint(pixels, finish, front);
      ctx.putImageData(pixels, 0, 0);
    }
    canvas.hidden = false;
    image.hidden = true;
    resize();
  }

  function surface(size) {
    if (!photo) return null;
    const texture = document.createElement('canvas');
    texture.width = texture.height = size;
    compose(texture.getContext('2d'), size);
    return texture;
  }
  if (image.complete) render();
  else image.addEventListener('load', render, { once: true });
  return { render, resize, surface, ctx, photo: () => photo };
});

new ResizeObserver(() => faces.forEach(face => face.resize())).observe(shell);

export function surfaceFor(index, size) {
  return faces[index].surface(size);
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
