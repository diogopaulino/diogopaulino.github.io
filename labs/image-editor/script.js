/* =========================================================
   Image Editor — edição não destrutiva no navegador
   ---------------------------------------------------------
   O documento é só um objeto de parâmetros (state). A imagem original
   nunca é alterada: toda renderização recompõe a partir dela. Por isso o
   histórico de até 300 passos custa bytes, não megapixels.

   Ajustes (equivalentes fotográficos):
     exposição  e ∈ [−100,100] → brightness(2^(e/100))  (±1 stop)
     contraste  c ∈ [−100,100] → contrast(1 + 0,8·c/100)
     saturação  s ∈ [−100,100] → saturate(1 + s/100)
     matiz      h ∈ [−180,180] → hue-rotate(h°)
     temperatura t             → camada laranja/azul em soft-light, α = |t|/100·0,45
     nitidez    n ∈ [0,100]    → convolução 3×3 (máscara de nitidez),
                                 k = n/100: [0 −k 0; −k 1+4k −k; 0 −k 0]
     vinheta    v ∈ [0,100]    → gradiente radial preto, α = 0,7·v/100
     desfoque   b px           → blur(b·escala) (proporcional à resolução)
   Intensidade do filtro: o quadro filtrado é desenhado por cima do quadro
   sem filtro com globalAlpha = intensidade.
   Corte: retângulo normalizado (0..1) no espaço JÁ girado/espelhado;
   girar/espelhar transforma o retângulo junto, então o corte acompanha.
   Prévia: no máximo 1600 px no lado maior (fluida ao arrastar); exportar
   recompõe na resolução original pelo MESMO pipeline (o que se vê é o que
   se salva), limitado a 16,7 MP (teto de canvas do Safari iOS).
   ========================================================= */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const editor = $('#editor');
const fileInput = $('#fileInput');
const uploadPlaceholder = $('#uploadPlaceholder');
const uploadError = $('#uploadError');
const previewArea = $('#previewArea');
const stage = $('#stage');
const canvas = $('#canvas');
// Tela visível fica na GPU (filtros CSS rápidos). Efeitos por pixel rodam numa
// tela de CPU (willReadFrequently) e o resultado é copiado para a visível.
const ctx = canvas.getContext('2d');
const cpuCanvas = document.createElement('canvas');
const cpuCtx = cpuCanvas.getContext('2d', { willReadFrequently: true });
const controlsArea = $('#controlsArea');
const filtersFilmstrip = $('#filtersFilmstrip');
const loadingVeil = $('#loadingVeil');
const dimsBadge = $('#imageDimensionsBadge');
const compareFlag = $('#compareFlag');
const toastEl = $('#toast');
const cropOverlay = $('#cropOverlay');
const cropRectEl = $('#cropRect');

const MAX_PREVIEW_DIM = 1600;
const MAX_EXPORT_AREA = 16777216;
const THUMB_SIZE = 140;
const HISTORY_LIMIT = 300;

const ADJUST_KEYS = ['exposure', 'contrast', 'saturation', 'warmth', 'hue', 'sharpen', 'vignette', 'blur'];
const sliderEls = Object.fromEntries(ADJUST_KEYS.concat('intensity').map((k) => [k, document.getElementById(k)]));

const FULL_CROP = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });
const defaultState = () => ({
    exposure: 0,
    contrast: 0,
    saturation: 0,
    warmth: 0,
    hue: 0,
    sharpen: 0,
    vignette: 0,
    blur: 0,
    filter: 'none',
    intensity: 100,
    rotate: 0,
    flipH: 1,
    flipV: 1,
    crop: { ...FULL_CROP }
});
const clone = (s) => ({ ...s, crop: { ...s.crop } });
const sameState = (a, b) => JSON.stringify(a) === JSON.stringify(b);

let originalImage = null;
let exportBase = 'imagem';
let previewScale = 1;
let state = defaultState();
let committed = clone(state);
const past = [];
const future = [];
let isComparing = false;
let rafPending = false;
let interactive = false; // arrastando um controle: prévia em meia resolução se pesada
let cropMode = false;
let pendingCrop = { ...FULL_CROP };
let aspect = 'free';
const view = { zoom: 1, x: 0, y: 0, fit: 1, disp: 1 };
const filterButtons = {};

/* ---------------------------------------------------------------------------
   Pixel-level effects (operate directly on ImageData for looks a plain CSS
   filter can't produce: duotone mapping, posterization, RGB-shift glitch,
   edge-detected sketch, and mosaic pixelation).
--------------------------------------------------------------------------- */

function duotonePixel(imageData) {
    const d = imageData.data;
    const shadow = [24, 22, 60];
    const highlight = [255, 120, 150];
    for (let i = 0; i < d.length; i += 4) {
        const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
        d[i] = shadow[0] + (highlight[0] - shadow[0]) * lum;
        d[i + 1] = shadow[1] + (highlight[1] - shadow[1]) * lum;
        d[i + 2] = shadow[2] + (highlight[2] - shadow[2]) * lum;
    }
}

function posterizePixel(imageData) {
    const d = imageData.data;
    const levels = 4;
    const step = 255 / (levels - 1);
    for (let i = 0; i < d.length; i += 4) {
        d[i] = Math.round(Math.round(d[i] / step) * step);
        d[i + 1] = Math.round(Math.round(d[i + 1] / step) * step);
        d[i + 2] = Math.round(Math.round(d[i + 2] / step) * step);
    }
}

function glitchPixel(imageData) {
    const { data, width, height } = imageData;
    const src = data.slice();
    const bandHeight = Math.max(3, Math.round(height / 45));

    for (let bandStart = 0; bandStart < height; bandStart += bandHeight) {
        const bandIndex = Math.floor(bandStart / bandHeight);
        const wobble = Math.sin(bandIndex * 12.9898) * 43758.5453;
        const rand = wobble - Math.floor(wobble);
        const shift = Math.round((rand - 0.5) * (width * 0.04));
        const bandEnd = Math.min(height, bandStart + bandHeight);

        for (let y = bandStart; y < bandEnd; y++) {
            const darken = (y % 3 === 0) ? 0.85 : 1;
            const row = y * width;
            for (let x = 0; x < width; x++) {
                const idx = (row + x) * 4;
                const rx = Math.min(width - 1, Math.max(0, x - shift));
                const bx = Math.min(width - 1, Math.max(0, x + shift));
                data[idx] = src[(row + rx) * 4] * darken;
                data[idx + 1] = src[idx + 1] * darken;
                data[idx + 2] = src[(row + bx) * 4 + 2] * darken;
            }
        }
    }
}

function sketchPixel(imageData) {
    const { data, width, height } = imageData;
    const gray = new Float32Array(width * height);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        gray[p] = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    }

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const p = y * width + x;
            let gx = 0;
            let gy = 0;
            if (x > 0 && x < width - 1 && y > 0 && y < height - 1) {
                const tl = gray[p - width - 1], t = gray[p - width], tr = gray[p - width + 1];
                const l = gray[p - 1], r = gray[p + 1];
                const bl = gray[p + width - 1], b = gray[p + width], br = gray[p + width + 1];
                gx = (tr + 2 * r + br) - (tl + 2 * l + bl);
                gy = (bl + 2 * b + br) - (tl + 2 * t + tr);
            }
            const edge = Math.sqrt(gx * gx + gy * gy);
            const value = Math.max(0, Math.min(255, 255 - edge * 1.2));
            const idx = p * 4;
            data[idx] = data[idx + 1] = data[idx + 2] = value;
        }
    }
}

function pixelateMosaic(imageData) {
    const { data, width, height } = imageData;
    const blockSize = Math.max(4, Math.round(Math.min(width, height) / 45));

    for (let by = 0; by < height; by += blockSize) {
        for (let bx = 0; bx < width; bx += blockSize) {
            let r = 0, g = 0, b = 0, a = 0, count = 0;
            const yEnd = Math.min(height, by + blockSize);
            const xEnd = Math.min(width, bx + blockSize);
            for (let y = by; y < yEnd; y++) {
                for (let x = bx; x < xEnd; x++) {
                    const idx = (y * width + x) * 4;
                    r += data[idx]; g += data[idx + 1]; b += data[idx + 2]; a += data[idx + 3];
                    count++;
                }
            }
            r /= count; g /= count; b /= count; a /= count;
            for (let y = by; y < yEnd; y++) {
                for (let x = bx; x < xEnd; x++) {
                    const idx = (y * width + x) * 4;
                    data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = a;
                }
            }
        }
    }
}

/** Máscara de nitidez 3×3 (cruz). Lê de uma cópia para não reusar pixels já afiados. */
function sharpenPixel(imageData, amount) {
    const { data, width, height } = imageData;
    const src = new Uint8ClampedArray(data);
    const k = amount;
    const c = 1 + 4 * k;
    const row = width * 4;
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const i = y * row + x * 4;
            for (let ch = 0; ch < 3; ch++) {
                const j = i + ch;
                data[j] = c * src[j] - k * (src[j - 4] + src[j + 4] + src[j - row] + src[j + row]);
            }
        }
    }
}

/* ---------------------------------------------------------------------------
   Overlays. `frameOverlay` runs *inside* the rotated/flipped canvas space
   (so borders/stamps travel with the photo, like a real print). `postOverlay`
   runs after the transform is restored, in plain top-left canvas space (so
   vignettes always stay centered on the final view regardless of rotation).
--------------------------------------------------------------------------- */

function vignetteOverlay(strength) {
    return (context, w, h) => {
        const grad = context.createRadialGradient(
            w / 2, h / 2, Math.min(w, h) * 0.25,
            w / 2, h / 2, Math.max(w, h) * 0.72
        );
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${strength})`);
        context.save();
        context.fillStyle = grad;
        context.fillRect(0, 0, w, h);
        context.restore();
    };
}

function whiteWashOverlay(strength) {
    return (context, w, h) => {
        context.save();
        context.fillStyle = `rgba(255,255,255,${strength})`;
        context.fillRect(0, 0, w, h);
        context.restore();
    };
}

function retro80sFrame(context, w, h) {
    const borderSize = Math.min(w, h) * 0.05;
    context.lineWidth = borderSize;
    context.strokeStyle = '#f0f0f0';
    context.strokeRect((-w / 2) + (borderSize / 2), (-h / 2) + (borderSize / 2), w - borderSize, h - borderSize);

    const fontSize = Math.min(w, h) * 0.05;
    context.font = `bold ${fontSize}px "Courier New", monospace`;
    context.fillStyle = '#ff9933';
    context.shadowColor = '#ff3300';
    context.shadowBlur = 5;

    const date = "'87 5 24";
    const padding = borderSize * 1.5;
    context.textAlign = 'right';
    context.textBaseline = 'bottom';
    context.fillText(date, (w / 2) - padding, (h / 2) - padding);
}

/* ---------------------------------------------------------------------------
   Filter registry. `css` feeds ctx.filter alongside the live adjustments
   (cheap, GPU-accelerated). `pixel` and the overlays are extra passes for
   looks CSS filters can't express.
--------------------------------------------------------------------------- */
const FILTER_DEFS = {
    none: { label: 'Original', css: '' },
    mono: { label: 'Mono', css: 'grayscale(100%)' },
    noir: { label: 'Noir', css: 'grayscale(100%) contrast(150%) brightness(92%)', postOverlay: vignetteOverlay(0.55) },
    sepia: { label: 'Sépia', css: 'sepia(100%)' },
    invert: { label: 'Invertido', css: 'invert(100%)' },
    fade: { label: 'Fade', css: 'contrast(88%) saturate(82%) brightness(108%)', postOverlay: whiteWashOverlay(0.12) },
    vintage: { label: 'Vintage', css: 'sepia(50%) contrast(120%) brightness(90%)' },
    kodachrome: { label: 'Kodachrome', css: 'sepia(30%) contrast(120%) saturate(130%)' },
    technicolor: { label: 'Technicolor', css: 'contrast(150%) saturate(150%) hue-rotate(-10deg)' },
    polaroid: { label: 'Polaroid', css: 'sepia(20%) brightness(110%) contrast(90%) saturate(80%)' },
    retro80s: { label: 'Retrô 80s', css: 'sepia(40%) contrast(120%) brightness(110%) saturate(150%)', frameOverlay: retro80sFrame },
    clarendon: { label: 'Clarendon', css: 'contrast(120%) saturate(125%) brightness(105%)' },
    gingham: { label: 'Gingham', css: 'brightness(105%) sepia(20%) hue-rotate(-8deg) saturate(90%)' },
    lofi: { label: 'Lo-Fi', css: 'saturate(180%) contrast(150%)' },
    vignette: { label: 'Vinheta', css: 'saturate(110%)', postOverlay: vignetteOverlay(0.45) },
    duotone: { label: 'Duotone', pixel: duotonePixel },
    popart: { label: 'Pop Art', css: 'saturate(200%) contrast(120%)', pixel: posterizePixel },
    glitch: { label: 'Glitch', css: 'contrast(110%) saturate(130%)', pixel: glitchPixel },
    sketch: { label: 'Esboço', pixel: sketchPixel },
    pixelart: { label: 'Pixel Art', pixel: pixelateMosaic }
};

/* ---------------------------------------------------------------------------
   Pipeline de renderização (independente de resolução via `scale`).
--------------------------------------------------------------------------- */
function orientedSize(img, scale, rotate) {
    const r = (rotate * Math.PI) / 180;
    const s = Math.abs(Math.sin(r));
    const c = Math.abs(Math.cos(r));
    const iw = img.width * scale;
    const ih = img.height * scale;
    return { W: Math.max(1, Math.round(iw * c + ih * s)), H: Math.max(1, Math.round(iw * s + ih * c)), iw, ih };
}

function adjustmentCss(o) {
    const parts = [];
    if (o.exposure) parts.push(`brightness(${Math.pow(2, o.exposure / 100).toFixed(4)})`);
    if (o.contrast) parts.push(`contrast(${(1 + (0.8 * o.contrast) / 100).toFixed(4)})`);
    if (o.saturation) parts.push(`saturate(${(1 + o.saturation / 100).toFixed(4)})`);
    if (o.hue) parts.push(`hue-rotate(${o.hue}deg)`);
    if (o.blur > 0) parts.push(`blur(${(o.blur * o.scale).toFixed(2)}px)`);
    return parts.join(' ');
}

/* O Safari do iPhone não aplica filtros CSS no canvas (WebKit 198416). Lá a mesma
   lista roda por pixel, com as matrizes da especificação Filter Effects do W3C. */
const NATIVE_FILTER = 'filter' in CanvasRenderingContext2D.prototype;
const filterCanvas = document.createElement('canvas');

function colorMatrix(name, v) {
    if (name === 'hue-rotate') {
        const c = Math.cos((v * Math.PI) / 180);
        const s = Math.sin((v * Math.PI) / 180);
        return [
            0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
            0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
            0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072
        ];
    }
    if (name === 'sepia') {
        const k = 1 - v;
        return [
            0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k,
            0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k,
            0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k
        ];
    }
    const k = name === 'grayscale' ? 1 - v : v;
    return [
        0.213 + 0.787 * k, 0.715 - 0.715 * k, 0.072 - 0.072 * k,
        0.213 - 0.213 * k, 0.715 + 0.285 * k, 0.072 - 0.072 * k,
        0.213 - 0.213 * k, 0.715 - 0.715 * k, 0.072 + 0.928 * k
    ];
}

/** Desfoque gaussiano por três médias móveis de d px, d = σ·3·√(2π)/4. */
function blurPixels({ data, width, height }, sigma) {
    const d = Math.floor((sigma * 3 * Math.sqrt(2 * Math.PI)) / 4 + 0.5);
    if (d < 2) return;
    // Alfa multiplicado antes: a cor de um pixel transparente não vaza para o vizinho.
    const buf = new Float32Array(data.length);
    for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3] / 255;
        buf[i] = data[i] * a;
        buf[i + 1] = data[i + 1] * a;
        buf[i + 2] = data[i + 2] * a;
        buf[i + 3] = data[i + 3];
    }
    // A margem guarda o que uma passada espalha para fora: a seguinte ainda precisa dele.
    const pad = d * 2;
    let line = new Float32Array(Math.max(width, height) + pad * 2);
    let next = line.slice();
    const half = d >> 1;
    // Com d par, duas passadas deslocam meio pixel para lados opostos e a terceira usa d + 1.
    const passes = d % 2 ? [[d, half], [d, half], [d, half]] : [[d, half], [d, half - 1], [d + 1, half]];
    const run = (start, step, n) => {
        const end = n + pad * 2;
        line.fill(0, 0, end);
        for (let i = 0; i < n; i++) line[i + pad] = buf[start + i * step];
        for (const [size, back] of passes) {
            const ahead = size - back - 1;
            let sum = 0;
            for (let i = 0; i < ahead; i++) sum += line[i];
            for (let i = 0; i < end; i++) {
                if (i + ahead < end) sum += line[i + ahead];
                if (i > back) sum -= line[i - back - 1];
                next[i] = sum / size;
            }
            [line, next] = [next, line];
        }
        for (let i = 0; i < n; i++) buf[start + i * step] = line[i + pad];
    };
    for (let ch = 0; ch < 4; ch++) {
        for (let y = 0; y < height; y++) run(y * width * 4 + ch, 4, width);
        for (let x = 0; x < width; x++) run(x * 4 + ch, width * 4, height);
    }
    for (let i = 0; i < data.length; i += 4) {
        const a = buf[i + 3] / 255;
        for (let ch = 0; ch < 3; ch++) data[i + ch] = a > 0 ? buf[i + ch] / a : 0;
        data[i + 3] = buf[i + 3];
    }
}

function filteredCopy(image, w, h, css) {
    const k = Math.min(1, Math.sqrt(MAX_EXPORT_AREA / (w * h)));
    filterCanvas.width = Math.max(1, Math.round(w * k));
    filterCanvas.height = Math.max(1, Math.round(h * k));
    const g = filterCanvas.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, 0, 0, filterCanvas.width, filterCanvas.height);
    const pixels = g.getImageData(0, 0, filterCanvas.width, filterCanvas.height);
    const d = pixels.data;
    for (const [, name, number, unit] of css.matchAll(/([a-z-]+)\((-?[\d.]+)(%|px|deg)?\)/g)) {
        const v = unit === '%' ? number / 100 : Number(number);
        if (name === 'blur') {
            blurPixels(pixels, v * k);
        } else if (['brightness', 'contrast', 'invert'].includes(name)) {
            const lut = Uint8ClampedArray.from({ length: 256 }, (_, i) => (name === 'brightness' ? i * v
                : name === 'contrast' ? (i - 127.5) * v + 127.5
                    : i + (255 - 2 * i) * v));
            for (let i = 0; i < d.length; i += 4) {
                d[i] = lut[d[i]];
                d[i + 1] = lut[d[i + 1]];
                d[i + 2] = lut[d[i + 2]];
            }
        } else {
            const [a, b, c, e, f, l, m, n, o] = colorMatrix(name, v);
            for (let i = 0; i < d.length; i += 4) {
                const r = d[i], gr = d[i + 1], bl = d[i + 2];
                d[i] = a * r + b * gr + c * bl;
                d[i + 1] = e * r + f * gr + l * bl;
                d[i + 2] = m * r + n * gr + o * bl;
            }
        }
    }
    g.putImageData(pixels, 0, 0);
    return filterCanvas;
}

let scratch = null;
function scratchCanvas() {
    if (!scratch) scratch = document.createElement('canvas');
    return scratch;
}

function composeFrame(context, canvasEl, image, o) {
    const def = FILTER_DEFS[o.filter] || FILTER_DEFS.none;

    // Intensidade < 100%: quadro sem filtro + quadro filtrado por cima.
    if (o.filter !== 'none' && o.intensity < 100) {
        composeFrame(context, canvasEl, image, { ...o, filter: 'none' });
        if (o.intensity === 0) return;
        const tmp = o.tmpCanvas || scratchCanvas();
        composeFrame(tmp.getContext('2d', { willReadFrequently: true }), tmp, image, { ...o, intensity: 100, tmpCanvas: null });
        context.save();
        context.globalAlpha = o.intensity / 100;
        context.drawImage(tmp, 0, 0);
        context.restore();
        return;
    }

    const { W, H, iw, ih } = orientedSize(image, o.scale, o.rotate);
    const crop = o.ignoreCrop ? FULL_CROP : o.crop;
    const cx = Math.round(crop.x * W);
    const cy = Math.round(crop.y * H);
    const cw = Math.max(1, Math.round(crop.w * W));
    const ch = Math.max(1, Math.round(crop.h * H));

    if (canvasEl.width !== cw) canvasEl.width = cw;
    if (canvasEl.height !== ch) canvasEl.height = ch;
    context.clearRect(0, 0, cw, ch);
    if (o.background) {
        context.fillStyle = o.background;
        context.fillRect(0, 0, cw, ch);
    }

    context.save();
    context.translate(-cx + W / 2, -cy + H / 2);
    context.rotate((o.rotate * Math.PI) / 180);
    context.scale(o.flipH, o.flipV);
    const css = `${adjustmentCss(o)} ${def.css || ''}`.trim();
    context.filter = css || 'none';
    context.imageSmoothingQuality = 'high';
    context.drawImage(css && !NATIVE_FILTER ? filteredCopy(image, iw, ih, css) : image, -iw / 2, -ih / 2, iw, ih);
    context.filter = 'none';
    if (def.frameOverlay) def.frameOverlay(context, iw, ih);
    context.restore();

    if (o.warmth) {
        const a = (Math.abs(o.warmth) / 100) * 0.45;
        context.save();
        context.globalCompositeOperation = 'soft-light';
        context.fillStyle = o.warmth > 0 ? `rgba(255,138,36,${a})` : `rgba(36,128,255,${a})`;
        context.fillRect(0, 0, cw, ch);
        context.restore();
    }

    const needsPixels = def.pixel || o.sharpen > 0;
    if (needsPixels) {
        const imgData = context.getImageData(0, 0, cw, ch);
        if (def.pixel) def.pixel(imgData);
        if (o.sharpen > 0) sharpenPixel(imgData, o.sharpen / 100);
        context.putImageData(imgData, 0, 0);
    }

    if (def.postOverlay) def.postOverlay(context, cw, ch);
    if (o.vignette > 0) vignetteOverlay((0.7 * o.vignette) / 100)(context, cw, ch);
}

function renderOptions(overrides = {}) {
    return { ...state, crop: { ...state.crop }, scale: previewScale, ...overrides };
}

function isHeavy(o = state) {
    const def = FILTER_DEFS[o.filter];
    return o.sharpen > 0 || !!(def && def.pixel) || (!NATIVE_FILTER && !!(adjustmentCss(o) || (def && def.css)));
}

// A leitura de pixels ocorre numa cópia de no máximo 192 × 192.
// Não force sincronização da imagem toda enquanto um controle é arrastado.
const sample = document.createElement('canvas');
const readback = sample.getContext('2d', { willReadFrequently: true });
const histogram = $('#histogram').getContext('2d');
const bins = Array.from({ length: 4 }, () => new Float32Array(256));
let tonalWeight = 0;

function measureTones() {
    const scale = Math.min(1, 192 / Math.max(canvas.width, canvas.height));
    sample.width = Math.max(1, Math.round(canvas.width * scale));
    sample.height = Math.max(1, Math.round(canvas.height * scale));
    readback.drawImage(canvas, 0, 0, sample.width, sample.height);
    const pixels = readback.getImageData(0, 0, sample.width, sample.height).data;
    for (const bin of bins) bin.fill(0);
    let sum = 0;
    tonalWeight = 0;
    for (let i = 0; i < pixels.length; i += 4) {
        // A transparência não deve tornar o histograma artificialmente escuro.
        const weight = pixels[i + 3] / 255;
        const tone = Math.round(.2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2]);
        for (let c = 0; c < 3; c++) bins[c][pixels[i + c]] += weight;
        bins[3][tone] += weight;
        sum += tone * weight;
        tonalWeight += weight;
    }
    const { width, height } = histogram.canvas;
    histogram.clearRect(0, 0, width, height);
    histogram.globalCompositeOperation = 'lighter';
    const max = Math.log1p(Math.max(1, ...bins[0], ...bins[1], ...bins[2]));
    for (const [channel, color] of ['#fa5140aa', '#32db79aa', '#3a82faaa'].entries()) {
        histogram.fillStyle = color;
        histogram.beginPath();
        histogram.moveTo(0, height);
        for (let x = 0; x < 256; x++) {
            histogram.lineTo(x * 2, height - Math.log1p(bins[channel][x]) / max * (height - 4));
        }
        histogram.lineTo(width, height);
        histogram.fill();
    }
    $('#balance').disabled = !tonalWeight;
    $('#tone-mean').textContent = tonalWeight ? 'Média ' + Math.round(sum / tonalWeight) : 'Transparente';
}

function percentile(fraction) {
    let target = fraction * tonalWeight;
    for (let t = 0; t < 255; t++) if ((target -= bins[3][t]) <= 0) return t;
    return 255;
}

$('#balance').addEventListener('click', () => {
    if (!originalImage || isComparing || cropMode) return;
    render();
    if (!tonalWeight) return;
    const low = percentile(.02), high = percentile(.98);
    const middle = percentile(.5);
    // Ajuste conservador. Evite estourar a cauda clara ou ampliar
    // excessivamente o contraste de uma foto já equilibrada.
    const gain = Math.min(1.32, 249 / Math.max(1, high), 124 / Math.max(1, middle));
    state.exposure = Math.round(Math.max(-100, Math.min(100,
        state.exposure + 100 * Math.log2(Math.max(.8, gain)))));
    state.contrast = Math.round(Math.min(100, state.contrast + Math.max(0, Math.min(24, (207 - (high - low)) / 3))));
    commit();
    syncControls();
    scheduleRender();
});

function render() {
    if (!originalImage) return;
    try {
        const base = isComparing
            ? renderOptions({ exposure: 0, contrast: 0, saturation: 0, warmth: 0, hue: 0, sharpen: 0, vignette: 0, blur: 0, filter: 'none' })
            : renderOptions();
        // Arrastando controle com efeito pesado: meia resolução para manter 60 fps.
        if (interactive && isHeavy()) base.scale = previewScale * 0.5;
        if (cropMode) base.ignoreCrop = true;
        if (isHeavy(base)) {
            composeFrame(cpuCtx, cpuCanvas, originalImage, base);
            if (canvas.width !== cpuCanvas.width) canvas.width = cpuCanvas.width;
            if (canvas.height !== cpuCanvas.height) canvas.height = cpuCanvas.height;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(cpuCanvas, 0, 0);
        } else {
            composeFrame(ctx, canvas, originalImage, base);
        }
        layout();
        if (!interactive && !cropMode && !isComparing) measureTones();
    } catch (err) {
        console.warn('Falha ao renderizar:', err);
    }
}

function scheduleRender() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
        rafPending = false;
        render();
    });
}

/* ---------------------------------------------------------------------------
   Layout da prévia (encaixe + zoom + pan). A tela de desenho é posicionada
   à mão dentro do palco; o overlay de corte usa a mesma caixa.
--------------------------------------------------------------------------- */
function stageBox() {
    return { w: stage.clientWidth || 1, h: stage.clientHeight || 1 };
}

function layout() {
    if (!originalImage) return;
    const { w: aw, h: ah } = stageBox();
    const pad = 16;
    // Escala da tela de desenho em relação à prévia "cheia" (meia resolução ao arrastar).
    const full = orientedSize(originalImage, previewScale, state.rotate);
    const crop = cropMode ? FULL_CROP : state.crop;
    const logicalW = full.W * crop.w;
    const logicalH = full.H * crop.h;
    // Encaixe: cabe no palco, sem ampliar além de 100% do original.
    view.fit = Math.min((aw - pad * 2) / logicalW, (ah - pad * 2) / logicalH, 1 / previewScale);
    if (cropMode) {
        view.zoom = 1;
        view.x = 0;
        view.y = 0;
    }
    view.disp = view.fit * view.zoom;
    const dw = logicalW * view.disp;
    const dh = logicalH * view.disp;
    const maxX = Math.max(0, (dw - aw) / 2 + pad);
    const maxY = Math.max(0, (dh - ah) / 2 + pad);
    view.x = Math.max(-maxX, Math.min(maxX, view.x));
    view.y = Math.max(-maxY, Math.min(maxY, view.y));
    const left = (aw - dw) / 2 + view.x;
    const top = (ah - dh) / 2 + view.y;
    canvas.style.width = `${dw}px`;
    canvas.style.height = `${dh}px`;
    canvas.style.transform = `translate(${left}px, ${top}px)`;
    stage.classList.toggle('is-zoomed', view.zoom > 1.001);
    $('#zoomLabel').textContent = `${Math.round(view.disp * previewScale * 100)}%`;
    if (cropMode) positionCropOverlay(left, top, dw, dh);
}

function setZoom(z, clientX, clientY) {
    if (!originalImage || cropMode) return;
    const old = view.zoom;
    // Zoom máximo: 8× o pixel original.
    const maxZoom = Math.max(1, 8 / (view.fit * previewScale));
    const next = Math.max(1, Math.min(maxZoom, z));
    if (Math.abs(next - old) < 1e-4) return;
    const rect = stage.getBoundingClientRect();
    const px = (clientX ?? rect.left + rect.width / 2) - rect.left - rect.width / 2;
    const py = (clientY ?? rect.top + rect.height / 2) - rect.top - rect.height / 2;
    view.x = px - ((px - view.x) * next) / old;
    view.y = py - ((py - view.y) * next) / old;
    view.zoom = next;
    layout();
}

function zoomTo100() {
    if (!originalImage) return;
    setZoom(1 / (view.fit * previewScale));
}

function zoomFit() {
    view.zoom = 1;
    view.x = 0;
    view.y = 0;
    layout();
}

/* ---------------------------------------------------------------------------
   Histórico (desfazer/refazer)
--------------------------------------------------------------------------- */
function commit() {
    if (sameState(state, committed)) return;
    past.push(clone(committed));
    if (past.length > HISTORY_LIMIT) past.shift();
    future.length = 0;
    committed = clone(state);
    updateHistoryButtons();
}

function undo() {
    if (cropMode) cancelCrop();
    if (!sameState(state, committed)) {
        state = clone(committed);
    } else {
        if (!past.length) return;
        future.push(clone(committed));
        committed = past.pop();
        state = clone(committed);
    }
    afterHistoryJump();
}

function redo() {
    if (!future.length) return;
    if (cropMode) cancelCrop();
    past.push(clone(committed));
    committed = future.pop();
    state = clone(committed);
    afterHistoryJump();
}

function afterHistoryJump() {
    syncControls();
    updateHistoryButtons();
    updateDimensionsBadge();
    generateThumbnails();
    // Desfazer com a aba Corte aberta: o recorte continua lá para ajustar.
    if ($('#crop-tab').classList.contains('active')) enterCrop();
    scheduleRender();
}

function updateHistoryButtons() {
    $('#undoBtn').disabled = !past.length && sameState(state, committed);
    $('#redoBtn').disabled = !future.length;
}

/* ---------------------------------------------------------------------------
   Controles
--------------------------------------------------------------------------- */
function formatValue(key, v) {
    if (key === 'hue') return `${v}°`;
    if (key === 'blur') return `${v}px`;
    if (key === 'intensity') return `${v}%`;
    if (v > 0 && ['exposure', 'contrast', 'saturation', 'warmth'].includes(key)) return `+${v}`;
    return String(v);
}

function syncControls() {
    Object.entries(sliderEls).forEach(([key, input]) => {
        if (!input) return;
        input.value = String(state[key]);
        const out = input.closest('.slider-group').querySelector('.value');
        out.textContent = formatValue(key, state[key]);
        const group = input.closest('.slider-group');
        const changed = Number(state[key]) !== Number(input.dataset.default);
        group.classList.toggle('is-changed', changed);
        group.querySelector('.reset-one').hidden = !changed;
        // Trilha preenchida a partir do zero (controles bipolares) ou do mínimo.
        const min = Number(input.min);
        const max = Number(input.max);
        const zero = min < 0 ? 0 : min;
        const a = ((Math.min(zero, state[key]) - min) / (max - min)) * 100;
        const b = ((Math.max(zero, state[key]) - min) / (max - min)) * 100;
        input.style.setProperty('--fill-a', `${a}%`);
        input.style.setProperty('--fill-b', `${b}%`);
    });
    Object.entries(filterButtons).forEach(([id, btn]) => {
        const on = id === state.filter;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-pressed', String(on));
    });
    $('#intensityGroup').classList.toggle('is-disabled', state.filter === 'none');
    sliderEls.intensity.disabled = state.filter === 'none';
}

Object.entries(sliderEls).forEach(([key, input]) => {
    if (!input) return;
    input.addEventListener('input', () => {
        state[key] = Number(input.value);
        interactive = true;
        syncControls();
        updateHistoryButtons();
        scheduleRender();
    });
    const finish = () => {
        if (!interactive) return;
        interactive = false;
        commit();
        scheduleRender();
    };
    input.addEventListener('change', finish);
    input.addEventListener('pointerup', finish);
    input.addEventListener('keyup', finish);
    input.addEventListener('blur', finish);
    const reset = () => {
        state[key] = Number(input.dataset.default);
        syncControls();
        commit();
        scheduleRender();
    };
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'reset-one';
    undo.textContent = '↺';
    undo.title = 'Restaurar ' + input.labels[0].textContent.toLowerCase();
    undo.setAttribute('aria-label', undo.title);
    undo.addEventListener('click', () => {
        reset();
        input.focus({ preventScroll: true });
    });
    input.closest('.slider-group').querySelector('.slider-header').append(undo);
    input.addEventListener('dblclick', reset);
    input.closest('.slider-group').querySelector('.slider-header').addEventListener('dblclick', reset);
});

/* Tira de filtros com miniaturas da própria foto. */
function buildFiltersUI() {
    filtersFilmstrip.textContent = '';
    Object.entries(FILTER_DEFS).forEach(([id, def]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'filter-thumb';
        btn.dataset.filter = id;
        btn.setAttribute('aria-pressed', id === 'none' ? 'true' : 'false');
        btn.innerHTML = '<canvas class="thumb-img" aria-hidden="true"></canvas><span class="thumb-label"></span>';
        btn.querySelector('.thumb-label').textContent = def.label;
        btn.addEventListener('click', () => {
            if (state.filter === id) return;
            state.filter = id;
            if (id !== 'none' && state.intensity === 0) state.intensity = 100;
            syncControls();
            commit();
            scheduleRender();
        });
        filtersFilmstrip.appendChild(btn);
        filterButtons[id] = btn;
    });
}

let thumbsTimer = 0;
function generateThumbnails() {
    if (!originalImage) return;
    clearTimeout(thumbsTimer);
    // Fora do caminho crítico: a prévia principal responde primeiro.
    thumbsTimer = setTimeout(() => {
        if (!originalImage) return;
        const scale = THUMB_SIZE / Math.max(originalImage.width, originalImage.height);
        Object.keys(FILTER_DEFS).forEach((id) => {
            const thumbCanvas = filterButtons[id].querySelector('.thumb-img');
            const thumbCtx = thumbCanvas.getContext('2d', { willReadFrequently: !!FILTER_DEFS[id].pixel });
            try {
                composeFrame(thumbCtx, thumbCanvas, originalImage, {
                    ...defaultState(),
                    rotate: state.rotate,
                    flipH: state.flipH,
                    flipV: state.flipV,
                    crop: state.crop,
                    filter: id,
                    scale,
                    tmpCanvas: document.createElement('canvas')
                });
            } catch {
                /* miniatura opcional */
            }
        });
    }, 60);
}

/* Abas */
const tabs = $$('.tab-btn');
function selectTab(tab) {
    if (cropMode && tab !== 'crop') applyCrop();
    tabs.forEach((b) => {
        const on = b.dataset.tab === tab;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
    });
    $$('.tab-content').forEach((c) => c.classList.toggle('active', c.id === `${tab}-tab`));
    if (tab === 'crop') enterCrop();
}
tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab.dataset.tab));
    tab.addEventListener('keydown', (e) => {
        const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        const target = tabs[(next + tabs.length) % tabs.length];
        selectTab(target.dataset.tab);
        target.focus();
    });
});

/* ---------------------------------------------------------------------------
   Girar / espelhar (o corte acompanha a transformação)
--------------------------------------------------------------------------- */
function rotateCrop(c, dir) {
    // dir = +1 horário, −1 anti-horário (retângulo normalizado no espaço orientado).
    return dir > 0
        ? { x: 1 - (c.y + c.h), y: c.x, w: c.h, h: c.w }
        : { x: c.y, y: 1 - (c.x + c.w), w: c.h, h: c.w };
}

function transformRect(c, kind) {
    if (kind === 'rotR') return rotateCrop(c, 1);
    if (kind === 'rotL') return rotateCrop(c, -1);
    if (kind === 'flipH') return { ...c, x: 1 - c.x - c.w };
    return { ...c, y: 1 - c.y - c.h };
}

function transform(kind) {
    if (!originalImage) return;
    if (kind === 'rotL' || kind === 'rotR') {
        state.rotate = (((state.rotate + (kind === 'rotR' ? 90 : -90)) % 360) + 360) % 360;
    } else if (kind === 'flipH') {
        // Espelhar no espaço da tela: inverte o eixo que hoje está na horizontal.
        if (state.rotate % 180 === 0) state.flipH *= -1;
        else state.flipV *= -1;
    } else {
        if (state.rotate % 180 === 0) state.flipV *= -1;
        else state.flipH *= -1;
    }
    // O corte (aplicado e o pendente) gira/espelha junto com a foto.
    state.crop = transformRect(state.crop, kind);
    if (cropMode) {
        pendingCrop = transformRect(pendingCrop, kind);
        // Girar troca largura por altura: a proporção travada continua valendo.
        const a = aspectValue();
        if (a) pendingCrop = fitAspect(pendingCrop, a);
    }
    commit();
    updateDimensionsBadge();
    generateThumbnails();
    scheduleRender();
}

$('#rotateLeft').addEventListener('click', () => transform('rotL'));
$('#rotateRight').addEventListener('click', () => transform('rotR'));
$('#flipHorizontal').addEventListener('click', () => transform('flipH'));
$('#flipVertical').addEventListener('click', () => transform('flipV'));

/* ---------------------------------------------------------------------------
   Corte
--------------------------------------------------------------------------- */
function imageAspect() {
    const { W, H } = orientedSize(originalImage, 1, state.rotate);
    return W / H;
}

function aspectValue() {
    if (aspect === 'free') return null;
    if (aspect === 'original') return imageAspect();
    return Number(aspect);
}

/** Maior retângulo com a proporção `a` (em pixels) centrado no atual. */
function fitAspect(rect, a) {
    const ia = imageAspect();
    // Em coordenadas normalizadas: w/h = a / ia.
    const na = a / ia;
    let w = rect.w;
    let h = w / na;
    if (h > rect.h) {
        h = rect.h;
        w = h * na;
    }
    // Se o retângulo atual for pequeno demais, usa a imagem toda como base.
    if ((w < 0.05 || h < 0.05) && rect !== FULL_CROP) return fitAspect(FULL_CROP, a);
    return { x: rect.x + (rect.w - w) / 2, y: rect.y + (rect.h - h) / 2, w, h };
}

function enterCrop() {
    if (!originalImage || cropMode) return;
    cropMode = true;
    pendingCrop = { ...state.crop };
    editor.classList.add('is-cropping');
    cropOverlay.hidden = false;
    scheduleRender();
}

function exitCrop() {
    cropMode = false;
    editor.classList.remove('is-cropping');
    cropOverlay.hidden = true;
    scheduleRender();
}

function applyCrop() {
    if (!cropMode) return;
    state.crop = { ...pendingCrop };
    commit();
    exitCrop();
    updateDimensionsBadge();
    generateThumbnails();
}

function cancelCrop() {
    if (!cropMode) return;
    pendingCrop = { ...state.crop };
    exitCrop();
    updateDimensionsBadge();
}

function positionCropOverlay(left, top, dw, dh) {
    cropOverlay.style.transform = `translate(${left}px, ${top}px)`;
    cropOverlay.style.width = `${dw}px`;
    cropOverlay.style.height = `${dh}px`;
    const c = pendingCrop;
    cropRectEl.style.left = `${c.x * 100}%`;
    cropRectEl.style.top = `${c.y * 100}%`;
    cropRectEl.style.width = `${c.w * 100}%`;
    cropRectEl.style.height = `${c.h * 100}%`;
    cropOverlay.dataset.locked = aspect === 'free' ? 'false' : 'true';
    const { W, H } = orientedSize(originalImage, 1, state.rotate);
    dimsBadge.textContent = `${Math.round(c.w * W)} × ${Math.round(c.h * H)} px`;
    dimsBadge.hidden = false;
}

$$('#aspectChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
        aspect = chip.dataset.aspect;
        $$('#aspectChips .chip').forEach((c) => c.setAttribute('aria-checked', String(c === chip)));
        if (!originalImage) return;
        if (!cropMode) enterCrop();
        const a = aspectValue();
        if (a) pendingCrop = fitAspect(pendingCrop, a);
        scheduleRender();
    });
});

$('#cropApplyBtn').addEventListener('click', () => {
    applyCrop();
    selectTab('adjust');
    tabs[0].focus({ preventScroll: true });
    toast('Corte aplicado');
});
// Depois do clique com ponteiro, Enter aplica o corte em vez de repetir o botão.
$('#controlsArea').addEventListener('click', (e) => {
    if (cropMode && e.detail && e.target.closest('button')) document.activeElement.blur();
});
$('#cropResetBtn').addEventListener('click', () => {
    if (!cropMode) enterCrop();
    aspect = 'free';
    $$('#aspectChips .chip').forEach((c) => c.setAttribute('aria-checked', String(c.dataset.aspect === 'free')));
    pendingCrop = { ...FULL_CROP };
    scheduleRender();
});

// Arrastar o retângulo (mover) ou as alças (redimensionar, com proporção travada).
let cropDrag = null;
const MIN_CROP = 0.04;

cropOverlay.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.crop-handle');
    const inside = e.target.closest('#cropRect');
    if (!handle && !inside) return;
    e.preventDefault();
    e.stopPropagation();
    cropOverlay.setPointerCapture(e.pointerId);
    const rect = cropOverlay.getBoundingClientRect();
    cropDrag = {
        id: e.pointerId,
        mode: handle ? handle.dataset.h : 'move',
        sx: e.clientX,
        sy: e.clientY,
        start: { ...pendingCrop },
        bw: rect.width,
        bh: rect.height
    };
});

cropOverlay.addEventListener('pointermove', (e) => {
    if (!cropDrag || e.pointerId !== cropDrag.id) return;
    const dx = (e.clientX - cropDrag.sx) / cropDrag.bw;
    const dy = (e.clientY - cropDrag.sy) / cropDrag.bh;
    const s = cropDrag.start;
    let { x, y, w, h } = s;
    const m = cropDrag.mode;
    if (m === 'move') {
        x = Math.max(0, Math.min(1 - w, s.x + dx));
        y = Math.max(0, Math.min(1 - h, s.y + dy));
    } else {
        let left = s.x;
        let top = s.y;
        let right = s.x + s.w;
        let bottom = s.y + s.h;
        if (m.includes('w')) left = Math.max(0, Math.min(right - MIN_CROP, s.x + dx));
        if (m.includes('e')) right = Math.min(1, Math.max(left + MIN_CROP, right + dx));
        if (m.includes('n')) top = Math.max(0, Math.min(bottom - MIN_CROP, s.y + dy));
        if (m.includes('s')) bottom = Math.min(1, Math.max(top + MIN_CROP, bottom + dy));
        x = left;
        y = top;
        w = right - left;
        h = bottom - top;
        const a = aspectValue();
        if (a && m.length === 2) {
            // Canto com proporção travada: a largura manda, a altura segue;
            // se estourar a borda, a altura manda.
            const na = a / imageAspect();
            const anchorX = m.includes('w') ? s.x + s.w : s.x;
            const anchorY = m.includes('n') ? s.y + s.h : s.y;
            h = w / na;
            const maxH = m.includes('n') ? anchorY : 1 - anchorY;
            if (h > maxH) {
                h = maxH;
                w = h * na;
            }
            x = m.includes('w') ? anchorX - w : anchorX;
            y = m.includes('n') ? anchorY - h : anchorY;
        }
    }
    pendingCrop = { x, y, w, h };
    layout();
});

const endCropDrag = (e) => {
    if (cropDrag && e.pointerId === cropDrag.id) cropDrag = null;
};
cropOverlay.addEventListener('pointerup', endCropDrag);
cropOverlay.addEventListener('pointercancel', endCropDrag);

/* ---------------------------------------------------------------------------
   Zoom e pan na prévia (roda, pinça, arrastar, duplo clique)
--------------------------------------------------------------------------- */
const pointers = new Map();
let gesture = null;

stage.addEventListener('pointerdown', (e) => {
    if (!originalImage || cropMode) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { stage.setPointerCapture(e.pointerId); } catch { /* ok */ }
    if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        gesture = { kind: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.zoom };
    } else if (view.zoom > 1.001) {
        gesture = { kind: 'pan', x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    }
});
stage.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesture) return;
    if (gesture.kind === 'pinch' && pointers.size >= 2) {
        const [a, b] = Array.from(pointers.values());
        setZoom(gesture.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, gesture.dist)), (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (gesture.kind === 'pan') {
        view.x = gesture.vx + (e.clientX - gesture.x);
        view.y = gesture.vy + (e.clientY - gesture.y);
        layout();
    }
});
const endStagePointer = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2 && gesture && gesture.kind === 'pinch') gesture = null;
    if (!pointers.size) gesture = null;
};
stage.addEventListener('pointerup', endStagePointer);
stage.addEventListener('pointercancel', endStagePointer);
stage.addEventListener('wheel', (e) => {
    if (!originalImage || cropMode) return;
    e.preventDefault();
    setZoom(view.zoom * Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY);
}, { passive: false });
stage.addEventListener('dblclick', (e) => {
    if (!originalImage || cropMode) return;
    if (view.zoom > 1.001) zoomFit();
    else setZoom(Math.max(2, 1 / (view.fit * previewScale)), e.clientX, e.clientY);
});

$('#zoomInBtn').addEventListener('click', () => setZoom(view.zoom * 1.25));
$('#zoomOutBtn').addEventListener('click', () => setZoom(view.zoom / 1.25));
$('#zoomLabel').addEventListener('click', () => (view.zoom > 1.001 ? zoomFit() : zoomTo100()));

let resizeTimer = 0;
const ro = new ResizeObserver(() => {
    cancelAnimationFrame(resizeTimer);
    resizeTimer = requestAnimationFrame(layout);
});
ro.observe(stage);

/* ---------------------------------------------------------------------------
   Comparar com o original (segurar)
--------------------------------------------------------------------------- */
function setComparing(on) {
    if (!originalImage || isComparing === on) return;
    isComparing = on;
    compareFlag.hidden = !on;
    $('#compareBtn').classList.toggle('is-active', on);
    scheduleRender();
}
const compareBtn = $('#compareBtn');
compareBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    setComparing(true);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((evt) => compareBtn.addEventListener(evt, () => setComparing(false)));
compareBtn.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setComparing(true);
    }
});
compareBtn.addEventListener('keyup', () => setComparing(false));
compareBtn.addEventListener('contextmenu', (e) => e.preventDefault());

/* ---------------------------------------------------------------------------
   Abrir imagem
--------------------------------------------------------------------------- */
function showError(msg) {
    uploadError.textContent = msg;
    uploadError.hidden = !msg;
}

function setLoading(on) {
    loadingVeil.hidden = !on;
}

function handleFile(file) {
    if (!file) return;
    const looksImage = (file.type && file.type.startsWith('image/')) || /\.(jpe?g|png|webp|avif|gif|bmp|svg|heic)$/i.test(file.name || '');
    if (!looksImage) {
        showError('Esse arquivo não é uma imagem.');
        toast('Esse arquivo não é uma imagem');
        return;
    }
    loadImageFromURL(URL.createObjectURL(file), true, file.name);
}

let imageLoadId = 0;
function loadImageFromURL(url, revoke = false, fileName = 'imagem') {
    const id = ++imageLoadId;
    const img = new Image();
    img.decoding = 'async';
    setLoading(true);
    showError('');
    // Nada de carregamento infinito: 20 s e desiste com mensagem.
    const timer = setTimeout(() => {
        img.onload = img.onerror = null;
        if (revoke) URL.revokeObjectURL(url);
        if (id !== imageLoadId) return;
        imageLoadId++;
        setLoading(false);
        showError('A imagem demorou demais para abrir. Tente outra.');
    }, 20000);
    img.onload = () => {
        clearTimeout(timer);
        if (revoke) URL.revokeObjectURL(url);
        if (id !== imageLoadId) return;
        setLoading(false);
        if (!img.naturalWidth || !img.naturalHeight) {
            showError('Não foi possível ler essa imagem.');
            return;
        }
        exportBase = fileName.replace(/\.[^.]+$/, '').trim() || 'imagem';
        onImageReady(img);
    };
    img.onerror = () => {
        clearTimeout(timer);
        if (revoke) URL.revokeObjectURL(url);
        if (id !== imageLoadId) return;
        setLoading(false);
        showError('Não foi possível abrir essa imagem (formato não suportado?).');
    };
    img.src = url;
}

function onImageReady(img) {
    originalImage = img;
    previewScale = Math.min(1, MAX_PREVIEW_DIM / Math.max(img.width, img.height));
    state = defaultState();
    committed = clone(state);
    past.length = 0;
    future.length = 0;
    aspect = 'free';
    $$('#aspectChips .chip').forEach((c) => c.setAttribute('aria-checked', String(c.dataset.aspect === 'free')));
    view.zoom = 1;
    view.x = 0;
    view.y = 0;
    editor.dataset.state = 'ready';
    controlsArea.inert = false;
    if (cropMode) exitCrop();
    selectTab('adjust');
    syncControls();
    updateHistoryButtons();
    updateDimensionsBadge();
    generateThumbnails();
    render();
}

function showUploadState() {
    imageLoadId++;
    if (cropMode) exitCrop();
    originalImage = null;
    editor.dataset.state = 'empty';
    controlsArea.inert = true;
    setLoading(false);
    updateDimensionsBadge();
}

function updateDimensionsBadge() {
    if (!originalImage) {
        dimsBadge.hidden = true;
        return;
    }
    const { W, H } = orientedSize(originalImage, 1, state.rotate);
    dimsBadge.textContent = `${Math.round(state.crop.w * W)} × ${Math.round(state.crop.h * H)} px`;
    dimsBadge.hidden = false;
}

$('#uploadBtn').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
    handleFile(fileInput.files[0]);
    fileInput.value = '';
});
const sampleSets = $$('[data-gallery]');
sampleSets.forEach(button => button.addEventListener('click', () => {
    for (const option of sampleSets) {
        option.setAttribute('aria-pressed', String(option === button));
        document.getElementById(option.dataset.gallery).hidden = option !== button;
    }
}));
$$('.sample-item').forEach(button => button.addEventListener('click', () => {
    const src = button.dataset.sample;
    loadImageFromURL(src, false, src.split('/').pop());
}));

['dragover', 'dragenter'].forEach((evt) => {
    previewArea.addEventListener(evt, (e) => {
        e.preventDefault();
        previewArea.classList.add('drag-active');
    });
});
['dragleave', 'dragend'].forEach((evt) => {
    previewArea.addEventListener(evt, (e) => {
        if (evt === 'dragleave' && previewArea.contains(e.relatedTarget)) return;
        previewArea.classList.remove('drag-active');
    });
});
previewArea.addEventListener('drop', (e) => {
    e.preventDefault();
    previewArea.classList.remove('drag-active');
    const file = e.dataTransfer && e.dataTransfer.files[0];
    if (file) handleFile(file);
});
// Soltar fora da prévia não pode navegar para a imagem e perder as edições.
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
    e.preventDefault();
    if (previewArea.contains(e.target)) return;
    const file = e.dataTransfer && e.dataTransfer.files[0];
    if (file) handleFile(file);
});

window.addEventListener('paste', (e) => {
    const items = e.clipboardData ? Array.from(e.clipboardData.items) : [];
    const item = items.find((i) => i.type.startsWith('image/'));
    if (!item) return;
    const file = item.getAsFile();
    if (file) {
        e.preventDefault();
        handleFile(file);
    }
});

/* ---------------------------------------------------------------------------
   Ações
--------------------------------------------------------------------------- */
let toastTimer = 0;
function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
}

function resetEditor() {
    if (!originalImage) return;
    if (cropMode) {
        exitCrop();
        selectTab('adjust');
    }
    state = defaultState();
    commit();
    syncControls();
    updateDimensionsBadge();
    generateThumbnails();
    scheduleRender();
    toast('Edições redefinidas — Ctrl+Z desfaz');
}

/** Recompõe na resolução original (limitada a 16,7 MP). */
function exportCanvas(background) {
    const out = document.createElement('canvas');
    const octx = out.getContext('2d', { willReadFrequently: true });
    const { W, H } = orientedSize(originalImage, 1, state.rotate);
    const area = W * state.crop.w * H * state.crop.h;
    const scale = area > MAX_EXPORT_AREA ? Math.sqrt(MAX_EXPORT_AREA / area) : 1;
    composeFrame(octx, out, originalImage, renderOptions({ scale, background, tmpCanvas: document.createElement('canvas') }));
    return { canvas: out, scaled: scale < 1 };
}

async function saveImage() {
    const btn = $('#saveBtn');
    if (!originalImage || btn.disabled) return;
    if (cropMode) selectTab('adjust');
    const mime = $('#exportFormatSelect').value;
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[mime] || 'png';
    const quality = mime === 'image/png' ? undefined : Number($('#exportQualitySelect').value);
    const label = btn.querySelector('span');
    btn.disabled = true;
    label.textContent = 'Gerando…';
    // Cede um quadro para o "Gerando…" aparecer antes do trabalho pesado.
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    try {
        const { canvas: out, scaled } = exportCanvas(mime === 'image/jpeg' ? '#ffffff' : null);
        const { saveCanvas } = await import('../shared/save-canvas.js');
        await saveCanvas(out, `${exportBase}-editada.${ext}`, mime, quality);
        toast(scaled ? 'Baixada (reduzida a 16,7 MP, limite do navegador)' : `Baixada: ${out.width} × ${out.height} px`);
    } catch {
        toast('Falha ao salvar. Tente PNG ou JPG.');
    } finally {
        btn.disabled = false;
        label.textContent = 'Baixar';
    }
}

async function copyImage() {
    if (!originalImage) return;
    if (!navigator.clipboard || !window.ClipboardItem) {
        toast('Seu navegador não copia imagens — use Baixar');
        return;
    }
    if (cropMode) selectTab('adjust');
    try {
        const { canvas: out } = exportCanvas(null);
        // O Safari só aceita write() dentro do toque: o PNG entra como promessa.
        const png = new Promise((resolve, reject) => {
            out.toBlob((blob) => blob ? resolve(blob) : reject(new Error('blob')), 'image/png');
        });
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
        toast('Imagem copiada');
    } catch {
        toast('Não foi possível copiar');
    }
}

// Sem codificador WebP (Safari), toBlob devolve PNG com a extensão errada.
if (!document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp')) {
    $('#exportFormatSelect option[value="image/webp"]').remove();
}

$('#resetBtn').addEventListener('click', resetEditor);
$('#changeImageBtn').addEventListener('click', showUploadState);
$('#saveBtn').addEventListener('click', saveImage);
$('#copyBtn').addEventListener('click', copyImage);
$('#undoBtn').addEventListener('click', undo);
$('#redoBtn').addEventListener('click', redo);

/* ---------------------------------------------------------------------------
   Atalhos
--------------------------------------------------------------------------- */
document.addEventListener('keydown', (e) => {
    const t = e.target;
    const typing = t && ((t.tagName === 'INPUT' && t.type !== 'range') || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (typing) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod) {
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
        else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
        else if (k === 's') { e.preventDefault(); saveImage(); }
        else if (k === 'o') { e.preventDefault(); fileInput.click(); }
        else if (k === 'c' && originalImage && !String(window.getSelection() || '')) { e.preventDefault(); copyImage(); }
        return;
    }
    if (e.altKey || !originalImage) return;
    const onRange = t && t.type === 'range';
    if (cropMode && e.key === 'Enter' && !t?.closest?.('button, a')) {
        e.preventDefault();
        $('#cropApplyBtn').click();
        return;
    }
    if (cropMode && e.key === 'Escape') {
        e.preventDefault();
        cancelCrop();
        selectTab('adjust');
        tabs[0].focus({ preventScroll: true });
        return;
    }
    if (e.key === '\\' && !e.repeat) { setComparing(true); return; }
    if (onRange) return;
    if (k === 'r') { e.preventDefault(); transform(e.shiftKey ? 'rotL' : 'rotR'); }
    else if (k === 'h') { e.preventDefault(); transform('flipH'); }
    else if (k === 'v') { e.preventDefault(); transform('flipV'); }
    else if (k === 'c') { e.preventDefault(); selectTab('crop'); }
    else if (e.key === '0') { e.preventDefault(); zoomFit(); }
    else if (e.key === '1') { e.preventDefault(); zoomTo100(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(view.zoom * 1.25); }
    else if (e.key === '-') { e.preventDefault(); setZoom(view.zoom / 1.25); }
});
document.addEventListener('keyup', (e) => {
    if (e.key === '\\') setComparing(false);
});
window.addEventListener('blur', () => setComparing(false));

// Sair com edições na tela pede confirmação do navegador.
window.addEventListener('beforeunload', (e) => {
    if (originalImage && past.length) {
        e.preventDefault();
        e.returnValue = '';
    }
});

/* Início */
buildFiltersUI();
syncControls();
updateHistoryButtons();
