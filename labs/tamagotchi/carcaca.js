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

// Coordenadas na foto de 1254 px. A intensidade comum aos canais é o
// reflexo. A diferença entre vermelho e azul mede a parte pigmentada.
// O verde separa as teclas e a alça amarelas da carcaça vermelha.
function paint({ data, width }, finish, front) {
  const scale = width / 1254;
  for (let i = Math.floor(300 * scale) * width * 4; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const y = Math.floor(i / 4 / width) / scale;
    const x = ((i / 4) % width) / scale;
    if (y < 418 && (x < 385 || x > 850)) continue; // Argola de metal.
    const light = Math.min(g, b);
    const pigment = r - light;
    const label = front && y > 1006 && y < 1072 && x > 300 && x < 865;
    if (!label && (pigment < 12 || b >= r || g >= r)) continue;
    const yellow = g - b > pigment * 0.38;
    const color = yellow ? (y < 410 ? finish.loop : finish.keys) : finish.body;
    if (!color) continue;
    // O plástico claro reflete mais luz. Impressão azul nas carcaças claras.
    const amount = yellow ? pigment : pigment * (1.55 - 0.45 * r / 255);
    const ink = label && finish.keys ? blue : null;
    for (let c = 0; c < 3; c++) {
      data[i + c] = light * (ink ? ink[c] : 1) + amount * color[c];
    }
  }
}

const faces = Array.from(shell.querySelectorAll('img.plastic'), image => {
  const canvas = document.createElement('canvas');
  canvas.hidden = true;
  canvas.className = 'plastic';
  canvas.setAttribute('aria-hidden', 'true');
  image.after(canvas);
  function render() {
    if (!image.naturalWidth) return;
    const finish = finishes[shell.dataset.color];
    if (finish) {
      const size = Math.max(720, Math.ceil(shell.clientWidth * devicePixelRatio));
      canvas.width = canvas.height = Math.min(image.naturalWidth, size);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      paint(pixels, finish, !!image.closest('.front'));
      ctx.putImageData(pixels, 0, 0);
    }
    image.hidden = !!finish;
    canvas.hidden = !finish;
  }
  image.addEventListener('load', render, { once: true });
  return render;
});

function select(color) {
  if (color === 'menta') color = 'turquesa';
  if (!Object.hasOwn(finishes, color)) color = 'vermelho';
  if (shell.dataset.color === color) return;
  shell.dataset.color = color;
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.color === color));
  for (const render of faces) render();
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
