// Copia o visor para um canvas durante o giro. A cena recebe o LCD como
// textura e o aparelho inteiro sai em um só quadro. Antes, o visor era um
// elemento por cima do WebGL e o Safari podia mostrar os dois desencontrados.
const width = 504, height = 338;
const lcd = document.getElementById('lcd');
const matrix = document.getElementById('petCanvas');
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });

// Só as formas usadas no visor: path, circle, ellipse e use.
function trace(shape, inherited) {
  const style = getComputedStyle(shape);
  const move = shape.transform.baseVal.consolidate()?.matrix;
  ctx.save();
  if (move) ctx.transform(move.a, move.b, move.c, move.d, move.e, move.f);
  if (shape instanceof SVGUseElement) {
    ctx.translate(shape.x.baseVal.value, shape.y.baseVal.value);
    for (const part of lcd.querySelector(shape.href.baseVal).children) trace(part, style.fill);
  } else {
    let path;
    if (shape instanceof SVGPathElement) path = new Path2D(shape.getAttribute('d'));
    else {
      const { cx, cy, r, rx = r, ry = r } = shape;
      path = new Path2D();
      path.ellipse(cx.baseVal.value, cy.baseVal.value, rx.baseVal.value, ry.baseVal.value, 0, 0, 2 * Math.PI);
    }
    const fill = inherited || style.fill;
    if (fill !== 'none') {
      ctx.fillStyle = fill;
      ctx.fill(path, style.fillRule);
    }
    if (style.stroke !== 'none') {
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = parseFloat(style.strokeWidth);
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

function shapes(svg) {
  return svg.querySelectorAll(':scope > :is(path, circle, ellipse, use), :scope > g > use');
}

// Brilho do acrílico e sombra da moldura, com os mesmos valores do SVG.
function glass(scale) {
  const [glare, shade] = lcd.querySelectorAll('.lcd-glass > path');
  ctx.save();
  ctx.scale(width, height);
  const light = ctx.createLinearGradient(0, 0, 1, .72);
  for (const stop of lcd.querySelectorAll('#lcdGlare stop')) {
    const { stopColor, stopOpacity } = getComputedStyle(stop);
    light.addColorStop(stop.offset.baseVal, stopColor.replace(/rgb\((.+)\)/, `rgba($1, ${stopOpacity})`));
  }
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 1, 1);
  ctx.restore();
  // A moldura fica fora do canvas e só a sombra dela cai sobre o visor.
  const away = 2 * width;
  ctx.save();
  ctx.shadowColor = '#0c1d24c7';
  ctx.shadowBlur = 12 * scale;
  ctx.shadowOffsetX = away * scale;
  ctx.translate(-336 - away, -573);
  ctx.translate(5, 12);
  ctx.fill(new Path2D(shade.getAttribute('d')), 'evenodd');
  ctx.restore();
}

// A área começa e termina em pontos inteiros da cena. Em repouso, cada ponto do
// LCD cai no mesmo pixel do visor da página e a troca não muda a nitidez.
export function drawScreen(scene) {
  const area = scene.getBoundingClientRect();
  const box = lcd.getBoundingClientRect();
  const density = scene.width / area.width;
  const x = (box.left - area.left) * density, y = (box.top - area.top) * density;
  const left = Math.floor(x), top = Math.floor(y);
  const right = Math.ceil(x + box.width * density), bottom = Math.ceil(y + box.height * density);
  canvas.width = 2 * (right - left);
  canvas.height = 2 * (bottom - top);
  const scale = 2 * density * box.width / width;
  const unit = width / box.width;
  const place = element => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return [(left - box.left) * unit, (top - box.top) * unit, width * unit, height * unit];
  };
  ctx.setTransform(scale, 0, 0, scale, 2 * (x - left), 2 * (y - top));

  const outline = getComputedStyle(lcd).clipPath.match(/[\d.]+(?=%)/g);
  if (outline) {
    ctx.beginPath();
    for (let i = 0; i < outline.length; i += 2) ctx.lineTo(outline[i] / 100 * width, outline[i + 1] / 100 * height);
    ctx.clip();
  }

  ctx.save();
  ctx.translate(-336, -573);
  for (const shape of shapes(lcd.querySelector('.lcd-print'))) {
    if (lcd.classList.contains('screen-off') && shape.matches('.printed-eyes')) continue;
    trace(shape);
  }
  ctx.restore();

  const night = getComputedStyle(matrix.parentElement).backgroundColor;
  ctx.fillStyle = night;
  ctx.fillRect(...place(matrix.parentElement));
  ctx.save();
  const cells = matrix.getBoundingClientRect();
  if (Math.abs(matrix.width - cells.width * density) < 1.01) {
    const snap = (value, start) => 2 * (Math.round(value * density) - start);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(matrix, snap(cells.left - area.left, left), snap(cells.top - area.top, top), 2 * matrix.width, 2 * matrix.height);
  } else ctx.drawImage(matrix, ...place(matrix));
  ctx.restore();

  for (const svg of lcd.querySelectorAll('.lcd-icon svg')) {
    const [x, y, size] = place(svg);
    ctx.save();
    ctx.globalAlpha = getComputedStyle(svg).opacity;
    ctx.translate(x, y);
    ctx.scale(size / 60, size / 60);
    for (const shape of shapes(svg)) trace(shape);
    ctx.restore();
  }
  // Setas da base: a esquerda em 58,5 e a direita em 445,5 pontos.
  ctx.globalAlpha = lcd.classList.contains('browsing') ? 1 : .03;
  ctx.fillStyle = getComputedStyle(lcd).color;
  for (const [x, side] of [[58.5, 1], [445.5, -1]]) {
    ctx.beginPath();
    ctx.moveTo(x - 15.5 * side, 315.5);
    ctx.lineTo(x + 15.5 * side, 305);
    ctx.lineTo(x + 15.5 * side, 326);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  glass(scale);
  return { canvas, frame: [left, top, right, bottom] };
}
