/**
 * Skins clássicas do Winamp 2.x.
 *
 * Uma skin é um conjunto de folhas de sprites com nomes e medidas fixos. As
 * daqui são desenhadas pixel a pixel em canvas, no mesmo leiaute do formato
 * original, então um .wsz de verdade (zip com BMPs) troca as folhas sem que o
 * resto do player perceba.
 */

/* Medidas de cada folha no formato do Winamp 2.x. */
export const SHEETS = {
    main: [275, 116], titlebar: [344, 87], cbuttons: [136, 36], numbers: [108, 13],
    playpaus: [42, 9], monoster: [56, 24], volume: [68, 433], balance: [68, 433],
    posbar: [307, 10], shufrep: [92, 85], text: [155, 18], eqmain: [275, 315],
    eq_ex: [275, 56], pledit: [280, 186]
};

/* ==========================================================================
   1. CORES
   ========================================================================== */

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (rgb) => `rgb(${rgb.join()})`;

/* As 24 cores do visualizador: fundo, pontos, 16 do espectro (topo → base),
   5 do osciloscópio e a do pico. É a mesma ordem do viscolor.txt. */
const VIS_CLASSIC = [
    "#000000", "#182129", "#ef3110", "#ce2910", "#d65a00", "#d66600", "#d67300", "#c67b08",
    "#dea518", "#d6b521", "#bdde29", "#94de21", "#29ce10", "#32be10", "#39b510", "#319c08",
    "#299400", "#188408", "#ffffff", "#d6d6de", "#b5bdbd", "#a0aaaf", "#949ca5", "#969696"
];
const visRamp = (bg, dot, top, mid, base, scope) => [
    bg, dot,
    ...Array.from({ length: 16 }, (_, i) => css(i < 6
        ? mix(hexToRgb(top), hexToRgb(mid), i / 6)
        : mix(hexToRgb(mid), hexToRgb(base), (i - 6) / 9))),
    ...Array.from({ length: 5 }, (_, i) => css(mix(hexToRgb(scope), hexToRgb(base), i / 8))),
    scope
];

/* Cada tema tem três rampas do metal (fundo, filete claro, sombra) e, quando
   não é a skin base, rampas que recolorem os dourados e os botões pela
   luminância. */
export const THEMES = {
    classic: {
        bg: ["#13131d", "#39395a"], hi: ["#5b5b62", "#75758c"], lo: ["#0d0d14", "#28283f"],
        lcd: "#000000", dot: "#181829", text: "#00e800", digit: "#00f800", digitDot: "#182129",
        label: "#ffffff", scale: "#d4d4d9", db: "#d4a80c", led: "#00d600", ledOff: "#105a00",
        plText: { normal: "#00FF00", current: "#FFFFFF", normalbg: "#000000", selectedbg: "#0000C6" },
        vis: VIS_CLASSIC
    },
    green: {
        bg: ["#06120b", "#1f4a31"], hi: ["#2f5c42", "#64a884"], lo: ["#030a06", "#143322"],
        gold: ["#04140a", "#2fae5f", "#eafff0"], metal: ["#06150d", "#3f7d5b", "#d2ffe2"],
        lcd: "#010a04", dot: "#0d2416", text: "#59ff92", digit: "#59ff92", digitDot: "#12301e",
        label: "#d8ffe4", scale: "#b7e8c8", db: "#b6ff6a", led: "#b6ff6a", ledOff: "#23492f",
        plText: { normal: "#59FF92", current: "#FFFFFF", normalbg: "#010A04", selectedbg: "#14663A" },
        vis: visRamp("#010a04", "#0d2416", "#eaff9a", "#59ff92", "#0f7a3a", "#d8ffe4")
    },
    aqua: {
        bg: ["#a9b4c0", "#eef3f8"], hi: ["#e4ebf2", "#ffffff"], lo: ["#7c8996", "#b7c3cf"],
        gold: ["#0b2d57", "#4a9be8", "#f4fbff"], metal: ["#071a2e", "#a9bfd3", "#ffffff"],
        lcd: "#f3f8fc", dot: "#dbe6ef", text: "#17406d", digit: "#1b62ad", digitDot: "#d3e0eb",
        title: ["#17324d", "#8496a8"], label: "#17324d", scale: "#4a6078", db: "#1b62ad", led: "#2b8cf0", ledOff: "#8fa3b6",
        plText: { normal: "#17324D", current: "#0B62C4", normalbg: "#FFFFFF", selectedbg: "#B7D6F7" },
        vis: visRamp("#f3f8fc", "#dbe6ef", "#0b3d7a", "#2b8cf0", "#9fd0ff", "#17406d")
    },
    zelda: {
        bg: ["#2a1a08", "#84602a"], hi: ["#8a6c3c", "#d9b878"], lo: ["#160d04", "#56401b"],
        gold: ["#2b1c04", "#e0b23a", "#fff6cf"], metal: ["#2c1d08", "#a9854a", "#fff0c4"],
        lcd: "#0e1a08", dot: "#1f3012", text: "#ffd964", digit: "#ffd964", digitDot: "#263a17",
        label: "#ffeec2", scale: "#f0dcae", db: "#ffd964", led: "#7de04a", ledOff: "#31501f",
        plText: { normal: "#FFD964", current: "#FFFFFF", normalbg: "#0E1A08", selectedbg: "#3F6B22" },
        vis: visRamp("#0e1a08", "#1f3012", "#ff6b2b", "#ffd964", "#4f9b2a", "#fff6cf")
    }
};

const VOLUME_FRAMES = [
    "#18920b", "#34b215", "#5aba28", "#69da30", "#7ada30", "#81e230", "#92e230", "#a4e238", "#a4e238", "#bde238",
    "#c6da30", "#c6da30", "#c6da30", "#c6da30", "#e0da30", "#e0c930", "#e0c930", "#e0c930", "#e0b228", "#e09228",
    "#e09228", "#d97c1f", "#c6780f", "#e0721e", "#e05c1e", "#e04c1e", "#e02c15", "#e00e15"
];
const EQ_FRAMES = [
    "#2a9a16", "#2a9a16", "#5ab02c", "#71cd34", "#71cd34", "#89e230", "#89e230", "#a4e238", "#a4e238", "#c4db32",
    "#c4db32", "#c4db32", "#c4db32", "#c4db32", "#e0cd30", "#e0cd30", "#e0cd30", "#e0cd30", "#e0b228", "#e09228",
    "#e09228", "#dc771f", "#c6780f", "#dc771f", "#e0541e", "#e0541e", "#d3221b", "#d3221b"
];

/* ==========================================================================
   2. GLIFOS — tudo em ASCII, uma letra por tom
   ========================================================================== */

/* Fonte 5×6 do letreiro (text.bmp), 31 colunas por linha. */
const TEXT_ROWS = [
    'abcdefghijklmnopqrstuvwxyz"@   ',
    "0123456789….:()-'!_+\\/[]^&%,=$#",
    "ÅÖÄ?*"
];
const TEXT_GLYPHS = {
    a: ".##. #..# #### #..# #..# #..#", b: "###. #..# ###. #..# #..# ###.", c: ".##. #..# #... #... #..# .##.",
    d: "###. #..# #..# #..# #..# ###.", e: "#### #... ###. #... #... ####", f: "#### #... ###. #... #... #...",
    g: ".### #... #.## #..# #..# .##.", h: "#..# #..# #### #..# #..# #..#", i: ".### ..#. ..#. ..#. ..#. .###",
    j: "...# ...# ...# #..# #..# .##.", k: "#..# #.#. ##.. ##.. #.#. #..#", l: "#... #... #... #... #... ####",
    m: "#..# #### #### #..# #..# #..#", n: "#..# #..# ##.# #.## #..# #..#", o: ".##. #..# #..# #..# #..# .##.",
    p: "###. #..# #..# ###. #... #...", q: ".##. #..# #..# #..# #.## .###", r: "###. #..# ###. ##.. #.#. #..#",
    s: ".### #... .##. ...# ...# ###.", t: ".### ..#. ..#. ..#. ..#. ..#.", u: "#..# #..# #..# #..# #..# .##.",
    v: "#..# #..# #..# #..# .##. .##.", w: "#..# #..# #..# #### #### #..#", x: "#..# #..# .##. .##. #..# #..#",
    y: ".#.# .#.# .#.# ..#. ..#. ..#.", z: "#### ...# ..#. .#.. #... ####", '"': "#.#. #.#. .... .... .... ....",
    "@": ".##. #..# #.## #.## #... .##.", " ": "....",
    0: ".##. #..# #..# #..# #..# .##.", 1: "..#. .##. ..#. ..#. ..#. .###", 2: "###. ...# ..#. .#.. #... ####",
    3: "###. ...# .##. ...# ...# ###.", 4: "..## .#.# #..# #### ...# ...#", 5: "#### #... ###. ...# ...# ###.",
    6: ".##. #... ###. #..# #..# .##.", 7: "#### ...# ..#. ..#. .#.. .#..", 8: ".##. #..# .##. #..# #..# .##.",
    9: ".##. #..# #..# .### ...# .##.", "…": ".... .... .... .... .... #.#.", ".": ".... .... .... .... .... .#..",
    ":": ".... .##. .... .... .##. ....", "(": "..#. .#.. .#.. .#.. .#.. ..#.", ")": ".#.. ..#. ..#. ..#. ..#. .#..",
    "-": ".... .... .... .### .... ....", "'": ".#.. .#.. .... .... .... ....", "!": ".#.. .#.. .#.. .#.. .... .#..",
    "_": ".... .... .... .... .... ####", "+": ".... ..#. .### ..#. .... ....", "\\": "#... #... .#.. ..#. ...# ...#",
    "/": "...# ...# ..#. .#.. #... #...", "[": ".##. .#.. .#.. .#.. .#.. .##.", "]": ".##. ..#. ..#. ..#. ..#. .##.",
    "^": ".#.. #.#. .... .... .... ....", "&": ".#.. #.#. .#.. #.## #.#. .#.#", "%": "#..# ...# ..#. .#.. #... #..#",
    ",": ".... .... .... .... .#.. #...", "=": ".... .... .### .... .### ....", $: "..#. .### #.#. .### ..## .##.",
    "#": ".#.# #### .#.# .#.# #### .#.#", "Å": ".##. .##. #..# #### #..# #..#", "Ö": "#..# .##. #..# #..# #..# .##.",
    "Ä": "#..# .##. #..# #### #..# #..#", "?": ".##. #..# ..#. ..#. .... ..#.", "*": ".... #.#. .#.. ###. .#.. #.#."
};
/* Caracteres sem glifo próprio usam o mais parecido, como o Winamp fazia. */
const TEXT_ALIASES = {
    "“": '"', "”": '"', "‘": "'", "’": "'", "`": "'", "–": "-", "—": "-", "~": "-", "•": "*", "·": ".",
    ";": ":", "{": "(", "}": ")", "<": "(", ">": ")", "|": "!", "å": "Å", "ö": "Ö", "ä": "Ä"
};

/** Posição (coluna, linha) do caractere na folha text.bmp. */
export function textCell(char) {
    const candidates = [char, TEXT_ALIASES[char], char.toLowerCase(),
        char.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), " "];
    for (const candidate of candidates) {
        if (!candidate) continue;
        const row = TEXT_ROWS.findIndex((line) => line.includes(candidate[0]));
        if (row >= 0) return [TEXT_ROWS[row].indexOf(candidate[0]), row];
    }
    return [30, 0];
}

/* Capitulares do título: @ cheio, # quase, + meio, : leve. */
const TITLE_GLYPHS = {
    W: "@@.#@.+# *@.@@*+. .@+@@+@. .@@#@@@. .@@++@#. .+@..@+.", I: "#@ #@ #@ #@ #@ #@",
    N: "#@..+@ #@#.+@ #@@++@ ###@@@ ##.@@@ ##.+@@", A: "..@@+. .:@@#. .+@#@. .@++@: :@##@# +#..#@",
    M: ".@@#.+@@ .@@@.@@@ .@@#@#@@ :@+@@+#@ :@+#@.#@ :@+:@.#@", P: "+@@@@. +@:.@# +@:+@+ +@@#+. +@:... +@:...",
    E: "#@@@# #@... #@#+. #@:.. #@::: #@@@@", Q: ".+@@@. :@+.#@ +@:+@@ +@:+@@ :@+.#@ .+@@@+ ...+#+",
    U: "@#.+@ @#.+@ @#.+@ @#.+@ @@:@@ +@@@+", L: "@#.. @#.. @#.. @#.. @@:: @@@@",
    Z: "@@@@@ .:+@# .:@@. .#@+. @@::: @@@@@", R: "+@@@@: +@:.@# +@++@+ +@+@@. +@:#@: +@:.@+",
    Y: "@#..#@ +@++@: .@@@+ ..@@.. ..#@.. ..#@..", S: "+@@#. @#.+. #@@#: :+@@# +::@# #@@#.",
    T: "@@@@# .+@:. .+@:. .+@:. .+@:. .+@:.", H: "#@.:@+ #@.:@+ #@##@+ #@++@+ #@.:@+ #@.:@+",
    "'": "@: @: +. .. .. ..", "!": "@+ @+ @: #. .. @:", "“": "#+:@ #.@: .... .... .... ....",
    "”": ".@:@ .#+# .... .... .... ....", " ": "... ... ... ... ... ..."
};
const TITLE_KERNING = { NA: 0, AM: 0, "P ": 1, " E": 0, " P": 0, EQ: 0, LA: 1, AY: 0, LL: 1, LY: 0, TH: 0, "T ": 0, "Y ": 0, "S ": 0, "E ": 0, "A'": 0 };
const TITLE_LEVELS = { "@": 1, "#": 0.84, "*": 0.7, "+": 0.52, ":": 0.22 };

/* Letras dos botões, 5 linhas. */
const BUTTON_GLYPHS = {
    A: ".##. #..# #### #..# #..#", B: "##. #.# ##. #.# ##.", C: ".## #.. #.. #.. .##", D: "###. #..# #..# #..# ###.",
    E: "### #.. ### #.. ###", F: "### #.. ### #.. #..", H: "#..# #..# #### #..# #..#", I: "### .#. .#. .#. ###",
    i: "# . # # #", L: "#.. #.. #.. #.. ###", M: "#...# ##.## #.#.# #...# #...#", N: "#..# ##.# #.## #..# #..#",
    O: ".##. #..# #..# #..# .##.", P: "###. #..# ###. #... #...", R: "##. #.# ##. #.# #.#",
    S: "### #.. ### ..# ###", T: "### .#. .#. .#. .#.", U: "#..# #..# #..# #..# .##.", V: "#.# #.# #.# #.# .#.",
    W: "#...# #...# #.#.# ##.## #...#", Z: "### ..# .#. #.. ###", " ": ".. .. .. .. ..",
    e: ".## #.. ### #.. .##", q: ".##. #..# #..# #.#. .#.#", p: "### #.# ### #.. #.."
};

/* Marcadores do equalizador, 6 linhas. */
const SCALE_GLYPHS = {
    0: ".###. #...# #...# #...# #...# .###.", 1: "# # # # # #", 2: "### ..# .## #.. #.. ###", 3: "### ..# ### ..# ..# ###",
    4: "#..# #..# #..# #### ...# ...#", 6: ".### #... ###. #..# #..# .##.", 7: "### ..# ..# .#. .#. #..",
    K: "#..# #..# #.#. ##.. #.#. #..#", P: "##. #.# #.# ##. #.. #..", R: "##. #.# #.# ##. #.# #.#",
    E: "### #.. ##. #.. #.. ###", A: "### #.# #.# ### #.# #.#", M: "###### #.##.# #....# #....# #....# #....#",
    "+": "... .#. ### .#. ... ...", "-": "... ... ### ... ... ...", d: "..# ..# ### #.# #.# ###", b: "#.. #.. ### #.# #.# ###",
    " ": ". . . . . .",
    k: "#... #... #..# #.#. ##.. #.#. #..#", H: "#..# #..# #### #..# #..# #..#"
};

const DIGIT_SEGMENTS = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];

/* ==========================================================================
   3. PINCEL
   ========================================================================== */

/* Brilho do metal escovado: um halo inclinado que atravessa a janela.
   L(x, y) = ½ + ½·cos(π · (x − (185 − 0,4·y)) / 195), limitado a meia onda. */
const glow = (x, y) => 0.5 + 0.5 * Math.cos(Math.PI * Math.max(-1, Math.min(1, (x - 185 + 0.4 * y) / 195)));

function createPainter(theme, name) {
    const [width, height] = SHEETS[name];
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext("2d");
    const ramps = {};
    for (const key of ["bg", "hi", "lo"]) ramps[key] = theme[key].map(hexToRgb);
    for (const key of ["gold", "metal"]) if (theme[key]) ramps[key] = theme[key].map(hexToRgb);

    const tone = (hex, ramp) => {
        if (!ramps[ramp]) return hex;
        const [r, gr, b] = hexToRgb(hex);
        const l = (0.3 * r + 0.59 * gr + 0.11 * b) / 255;
        const [dark, mid, light] = ramps[ramp];
        return css(l < 0.5 ? mix(dark, mid, l * 2) : mix(mid, light, l * 2 - 1));
    };
    const gold = (hex) => tone(hex, "gold");
    const metal = (hex) => tone(hex, "metal");
    const shade = (kind, level) => css(mix(ramps[kind][0], ramps[kind][1], level));

    const rect = (x, y, w, h, color) => {
        g.fillStyle = color;
        g.fillRect(x, y, w, h);
    };
    /* Área de metal: `level(x, y)` devolve o brilho 0–1 de cada pixel. */
    const metalArea = (x, y, w, h, kind, level) => {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) rect(x + i, y + j, 1, 1, shade(kind, level(i, j)));
    };
    /* Mapa ASCII de linhas separadas por espaço; `colors` traduz cada letra. */
    const stamp = (rows, x, y, colors) => {
        const lines = typeof rows === "string" ? rows.split(" ") : rows;
        lines.forEach((line, j) => {
            for (let i = 0; i < line.length; i++) {
                const color = typeof colors === "string" ? (line[i] === "#" ? colors : null) : colors[line[i]];
                if (color) rect(x + i, y + j, 1, 1, color);
            }
        });
        return lines[0].length;
    };
    const write = (text, x, y, color, font = BUTTON_GLYPHS, gap = 1) => {
        for (const char of text) x += stamp(font[char], x, y, color) + gap;
        return x;
    };
    const writeTitle = (text, x, y, color) => {
        const colors = Object.fromEntries(Object.entries(TITLE_LEVELS)
            .map(([key, alpha]) => [key, `rgba(${hexToRgb(color).join()},${alpha})`]));
        [...text].forEach((char, i) => {
            x += stamp(TITLE_GLYPHS[char], x, y, colors) + (TITLE_KERNING[text.slice(i, i + 2)] ?? 1);
        });
    };
    return { canvas, g, theme, rect, metalArea, stamp, write, writeTitle, gold, metal, shade };
}

/* Botão em relevo (18 linhas de luz e sombra do Winamp base). */
function raised(p, x, y, w, h) {
    const { rect, metal } = p;
    rect(x, y, w, h, metal("#4a5a6b"));
    rect(x, y, w - 1, h - 1, metal("#7b8494"));
    rect(x, y, w - 2, h - 2, metal("#adb5c6"));
    rect(x + 1, y + 1, w - 4, h - 4, metal("#efffff"));
    rect(x + 2, y + 2, w - 5, h - 5, metal("#bdced6"));
    rect(x + 1, y + h - 3, 1, 1, metal("#efffff"));
    for (const [i, j, color] of [
        [w - 1, 0, "#8494a5"], [w - 1, 1, "#526373"], [w - 2, 2, "#8494a5"], [w - 2, 1, "#adb5c6"],
        [0, h - 1, "#8494a5"], [1, h - 1, "#526373"], [1, h - 2, "#adb5c6"], [0, h - 2, "#adb5c6"], [2, h - 2, "#8494a5"]
    ]) rect(x + i, y + j, 1, 1, metal(color));
}

function pressed(p, x, y, w, h) {
    const { rect, metal } = p;
    rect(x, y, w, h, metal("#080810"));
    rect(x + 2, y + 2, w - 3, h - 3, metal("#7b8c9c"));
    rect(x + 3, y + 3, w - 5, 1, metal("#adbdc6"));
    rect(x + 3, y + 3, 1, h - 4, metal("#adbdc6"));
    rect(x + 2, y + 2, 1, 1, metal("#637b84"));
    rect(x + w - 3, y + 2, 1, 1, metal("#637b84"));
    rect(x + 2, y + h - 2, 1, 1, metal("#526b73"));
}

/* LED quadrado dos botões de liga/desliga. */
function led(p, x, y, on, down, size = 3) {
    const { rect, metal, theme } = p;
    rect(x, y, size + 2, 4, metal(down ? "#080810" : "#4a5a6b"));
    rect(x + 1, y + 1, size + 1, 3, metal(down ? "#8f9fa8" : "#d5def2"));
    rect(x + 1, y + 1, size, 2, on ? theme.led : theme.ledOff);
}

const titleInk = ({ theme }, active) => (theme.title || ["#ffffff", "#a9a8b6"])[active ? 0 : 1];

/* Trilho duplo dourado da barra de título. */
function goldBar(p, x, y, w, active, open = "") {
    const { rect, gold } = p;
    const left = open.includes("l") ? 0 : 1;
    const right = open.includes("r") ? 0 : 1;
    rect(x - left, y - 1, w + left + right, 7, active ? "rgba(20,21,22,.72)" : "rgba(20,21,22,.6)");
    const rows = active
        ? ["#ecce7a", "#ffffff", "#45413c", "#a3946a", "#ecce7a"]
        : ["#867549", "#95959c", "#2c2a2a", "#645b44", "#867549"];
    rows.forEach((color, j) => rect(x, y + j, w, 1, gold(color)));
    if (left) for (const j of [0, 4]) rect(x, y + j, 1, 1, gold(active ? "#a3946a" : "#645b44"));
    if (right) for (const j of [0, 4]) rect(x + w - 1, y + j, 1, 1, gold(active ? "#a3946a" : "#645b44"));
}

/* Ícones 9×9 da barra de título. */
const ICONS = {
    option: "......... ..k...... .krk..... krrk..... kzzkkzzzk ....krrk. ....krk.. .....k... .........",
    minimize: "......... ..nnnnn.. .nuuuuun. .xqpppqx. .pABBBAp. .EEFFFEE. .IJJJJJK. ..NLLLN.. .........",
    shade: "......... ..IIIII.. .IJJJJJI. .ppppppp. .upppppu. .uupppuu. .nuuuuun. ..nnnnn.. .........",
    unshade: "......... ..nnnnn.. .nuKIIKn. .uuIIIIu. .uJIIIIu. .uJJJJuu. .nEJJEun. ..nnnnn.. .........",
    close: ".pqrrrqp. .qvpqpvq. .rpwywpr. .rqyCyqr. .rpwywpr. .qvpqpvq. .pqrrrqp. ......... .........",
    closeDown: ".pqrrrqp. .qrpqprq. .rprqrpr. .rqqCqqr. .rprqrpr. .qrpqprq. .pqrrrqp. ......... ........."
};
const ICON_TONES = {
    k: "#ecce7a", r: "#34302c", z: "#9a875d", n: "#45413c", u: "#524a3d", x: "#5a573a", q: "#685935", p: "#6b5d43",
    A: "#736c52", B: "#887749", E: "#9c9175", F: "#bfb97e", I: "#aabab1", J: "#cee1ce", K: "#8fa5a6", N: "#c0c1c6",
    L: "#bbd6d9", v: "#b48763", w: "#a3946a", y: "#916e4a", C: "#ffffff"
};
/* Janela sem foco: o latão escurece e o reflexo vira aço azulado. */
const ICON_TONES_OFF = {
    k: "#9a7433", r: "#0c0c0c", z: "#867549", n: "#1e110a", u: "#241b09", x: "#352d10", q: "#352d10", p: "#6b5d43",
    A: "#42361b", B: "#513e1b", E: "#625a45", F: "#86774d", I: "#73939a", J: "#89959a", K: "#5a7278", N: "#70818f",
    L: "#73939a", v: "#685935", w: "#524a3d", y: "#513e1b", C: "#685935"
};
function icon(p, name, x, y, state = "on") {
    const tones = state === "off" ? ICON_TONES_OFF : ICON_TONES;
    const colors = Object.fromEntries(Object.entries(tones).map(([key, hex]) => [key, p.gold(hex)]));
    if (state === "off" && name === "shade") for (const key of ["p", "u"]) colors[key] = p.gold("#352d10");
    if (state === "down") {
        p.rect(x, y, 9, 9, p.gold("#a3946a"));
        for (const key of ["I", "J", "K", "L", "N"]) colors[key] = p.gold("#c2b161");
    }
    const shape = state === "down" && name === "close" ? "closeDown" : name;
    p.stamp(ICONS[shape], x, name === "close" ? y + 1 : y, colors);
}

/* Moldura das janelas: filete externo, sulco e filete interno. */
function frame(p, x, y, w, h) {
    const { rect, shade, metalArea } = p;
    const at = (dx, dy) => (i, j) => glow(i + dx, j + dy);
    metalArea(x, y, w, h, "bg", at(0, 0));
    metalArea(x, y, w, 1, "lo", at(0, 0));
    metalArea(x, y, 1, h, "lo", at(0, 0));
    metalArea(x + w - 1, y + 1, 1, h - 1, "lo", at(w - 1, 1));
    metalArea(x, y + h - 1, w, 1, "lo", at(0, h - 1));
    metalArea(x + 1, y + 1, w - 2, 1, "hi", at(1, 1));
    metalArea(x + 1, y + 1, 1, h - 2, "hi", at(1, 1));
    if (h < 20) return;
    metalArea(x + 4, y + 12, w - 8, 2, "lo", at(4, 12));
    metalArea(x + 4, y + 12, 2, h - 16, "lo", at(4, 12));
    metalArea(x + w - 6, y + 12, 2, h - 16, "lo", at(w - 6, 12));
    metalArea(x + 5, y + h - 6, w - 9, 2, "lo", at(5, h - 6));
    metalArea(x + w - 4, y + 12, 1, h - 16, "hi", at(w - 4, 12));
    metalArea(x + 5, y + h - 4, w - 8, 1, "hi", at(5, h - 4));
    metalArea(x + 6, y + 14, w - 12, 1, "hi", at(6, 14));
    metalArea(x + 6, y + 14, 1, h - 20, "hi", at(6, 14));
    rect(x + w - 1, y, 1, 1, shade("lo", 0.4));
}

/* Rebaixo (visor, letreiro): sombra em cima e à esquerda, luz embaixo e à direita. */
function inset(p, x, y, w, h, fill, ox = 0, oy = 0) {
    p.metalArea(x, y, w, 1, "lo", (i) => glow(ox + x + i, oy + y));
    p.metalArea(x, y, 1, h, "lo", (_, j) => glow(ox + x, oy + y + j));
    p.metalArea(x + w - 1, y + 1, 1, h - 1, "hi", (_, j) => glow(ox + x + w, oy + y + j));
    p.metalArea(x + 1, y + h - 1, w - 1, 1, "hi", (i) => glow(ox + x + i, oy + y + h));
    if (fill) p.rect(x + 1, y + 1, w - 2, h - 2, fill);
}

function lcdDots(p, x, y, w, h) {
    p.rect(x, y, w, h, p.theme.lcd);
    for (let j = y + (y % 2); j < y + h; j += 2) for (let i = x + (x % 2); i < x + w; i += 2) p.rect(i, j, 1, 1, p.theme.dot);
}

/* Eixos pontilhados do visualizador. */
function visAxes(p, x, top, base, right) {
    const { rect, theme } = p;
    const [light, dark] = theme.gold ? [theme.text, theme.db] : ["#5e95ea", "#006ab2"];
    for (let j = base, i = 0; j >= top; j -= 2, i++) rect(x, j, 1, 1, i % 2 ? dark : light);
    for (let k = x, i = 0; k <= right; k += 2, i++) rect(k, base, 1, 1, i % 2 ? dark : light);
}

/* ==========================================================================
   4. FOLHAS
   ========================================================================== */

/* Raio da Nullsoft, canto inferior direito. */
const BOLT = [
    "........kkkk......", ".......kwwwwk..kk.", "......kwwwwk..kyok", ".....kwwwwk.kkgyk.", "....kwwwwkkkyygok.",
    "...kwwwk.kgyygok..", "..kwwwk.kygggyokk.", ".kwwwk.kgyyygookwk", "kwwwk.kyggygook.wk", "kwwk.kyyygook.kwwk",
    ".kwkkygyook..kwwk.", "..kkyyook.k.kwwk..", "...kygok.kkkwwk...", "..kyok.kk.kwwk....", ".kyok.k..kwwwk....",
    ".kok..kwwwwwk.....", "..k....kwwwk......", "........kkk......."
];

const DRAW = {
    main(p) {
        const { rect, theme, stamp } = p;
        frame(p, 0, 0, 275, 116);
        inset(p, 11, 22, 93, 43, theme.lcd);
        lcdDots(p, 12, 23, 91, 41);
        visAxes(p, 22, 42, 60, 100);
        for (const y of [30, 34]) rect(72, y, 3, 1, theme.digit);
        inset(p, 108, 23, 159, 14, theme.lcd);
        inset(p, 108, 40, 20, 12, theme.lcd);
        inset(p, 153, 40, 15, 12, theme.lcd);
        stamp("#... #... #... #..# #.#. ##.. #.#. #..#".split(" ").slice(1), 131, 43, theme.label);
        stamp("#... #... ###. #..# #..# ###. ....", 135, 43, theme.label);
        stamp(".... ###. #..# #..# ###. #... #...", 140, 44, theme.label);
        stamp(".... .## #.. .#. ..# ##.", 145, 43, theme.label);
        stamp(SCALE_GLYPHS.k.split(" ").slice(1), 171, 43, theme.label);
        stamp(SCALE_GLYPHS.H.split(" ").slice(1), 175, 44, theme.label);
        stamp("#### ..#. .#.. ####", 180, 45, theme.label);
        seekGroove(p, 16, 72);
        stamp(BOLT, 249, 89, {
            k: p.gold("#383632"), w: p.metal("#adafb5"), y: p.gold("#a78e56"), g: p.gold("#a68531"), o: p.gold("#a7641f")
        });
    },

    titlebar(p) {
        const { rect, stamp, metalArea, gold, theme } = p;
        const bar = (y, active, kind) => {
            metalArea(27, y, 275, 14, "bg", (i, j) => glow(i, j));
            metalArea(27, y, 275, 1, "lo", (i) => glow(i, 0));
            metalArea(27, y, 1, 14, "lo", (_, j) => glow(0, j));
            metalArea(301, y, 1, 14, "lo", (_, j) => glow(274, j));
            metalArea(28, y + 1, 273, 1, "hi", (i) => glow(i, 1));
            metalArea(28, y + 1, 1, 13, "hi", (_, j) => glow(1, j));
            const state = active ? "on" : "off";
            const ink = titleInk(p, active);
            icon(p, "option", 33, y + 3, state);
            icon(p, "minimize", 271, y + 3, state);
            icon(p, kind === "shade" ? "unshade" : "shade", 281, y + 3, state);
            icon(p, "close", 291, y + 3, state);
            if (kind === "shade") {
                metalArea(28, y + 12, 273, 1, "hi", (i) => glow(i, 12));
                metalArea(27, y + 13, 275, 1, "lo", (i) => glow(i, 13));
                p.writeTitle("WINAMP", 47, y + 5, ink);
                goldBar(p, 91, y + 5, 98, active);
                rect(105, y + 4, 40, 7, theme.lcd);
                rect(152, y + 4, 33, 7, theme.lcd);
                for (const j of [6, 8]) rect(171, y + j, 2, 1, theme.digit);
                miniTransport(p, 196, y + 4, active);
                inset(p, 253, y + 4, 17, 7, null, -27, 0);
                return;
            }
            metalArea(31, y + 12, 267, 2, "lo", (i, j) => glow(i + 4, j + 12));
            metalArea(298, y + 12, 1, 2, "hi", (_, j) => glow(271, j + 12));
            if (kind === "llama") {
                goldBar(p, 47, y + 5, 22, active);
                p.writeTitle("“IT REALLY WHIPS THE LLAMA'S ASS!”", 72, y + 5, ink);
                goldBar(p, 256, y + 5, 12, active);
            } else {
                goldBar(p, 47, y + 4, 93, active);
                p.writeTitle("WINAMP", 145, y + 5, ink);
                goldBar(p, 189, y + 4, 80, active);
            }
        };
        metalArea(0, 0, 27, 36, "bg", (i, j) => glow((i % 9) + (i < 9 ? 6 : 250), (j % 9) + 3));
        bar(0, true);
        bar(15, false);
        bar(29, true, "shade");
        bar(42, false, "shade");
        bar(57, true, "llama");
        bar(72, false, "llama");
        icon(p, "option", 0, 0);
        icon(p, "option", 0, 9, "down");
        icon(p, "minimize", 9, 0);
        icon(p, "minimize", 9, 9, "down");
        icon(p, "close", 18, 0);
        icon(p, "close", 18, 9, "down");
        icon(p, "shade", 0, 18);
        icon(p, "shade", 9, 18, "down");
        icon(p, "unshade", 0, 27);
        icon(p, "unshade", 9, 27, "down");
        /* Barra de posição do modo compacto e seus três cursores. */
        metalArea(0, 36, 17, 7, "bg", () => 0.8);
        metalArea(0, 36, 16, 1, "lo", () => 0.1);
        metalArea(0, 36, 1, 7, "lo", () => 0.1);
        metalArea(16, 36, 1, 7, "hi", () => 0.6);
        metalArea(0, 42, 17, 1, "hi", () => 0.6);
        for (const x of [17, 20, 23]) shadeThumb(p, x, 36);
        /* OAIDV: apagado, desativado e cada letra acesa. */
        for (const x of [304, 312]) {
            lcdDots(p, x + 1, 0, 7, 42);
            metalArea(x, 0, 1, 43, "lo", () => 0.1);
            metalArea(x + 3, 42, 5, 1, "hi", () => 0.1);
        }
        const LETTERS = { O: ".##. #..# #..# #..# #..# .##.", A: ".##. #..# #..# #### #..# #..#", I: "### .#. .#. .#. .#. ###",
            D: "###. #..# #..# #..# #..# ###.", V: "#..# #..# #..# #..# #### .##." };
        const dim = theme.gold ? css(mix(hexToRgb(theme.dot), hexToRgb(theme.text), 0.35)) : "#333c49";
        const lit = theme.gold ? theme.text : "#70818f";
        [["O", 3, 304, 47, 8], ["A", 11, 312, 55, 7], ["I", 19, 320, 62, 7], ["D", 27, 328, 69, 8], ["V", 34, 336, 77, 7]]
            .forEach(([letter, y, x, sy, h]) => {
                const dx = letter === "I" ? 4 : 3;
                stamp(LETTERS[letter], 304 + dx, y, dim);
                lcdDots(p, x + 1, sy, 7, h);
                metalArea(x, sy, 1, h, "lo", () => 0.1);
                stamp(LETTERS[letter], x + dx, sy, lit);
            });
    },

    cbuttons(p) {
        const { stamp, metal, metalArea } = p;
        const shapes = [
            ["ddd.....dd dfl....dfl dfl...dffl dfl..dfffl dfl.dffffl dfl.lffffl dfl..lfffl dfl...lffl dfl....lfl lll.....ll", 6],
            ["dd........ dfdd...... dfffdd.... dfffffdd.. dfffffffdd dfffffffll dfffffll.. dfffll.... dfll...... ll........", 6],
            [`dddd...dddd ${"dffl...dffl ".repeat(8)}llll...llll`, 5],
            [`ddddddddddd ${"dfffffffffl ".repeat(8)}lllllllllll`, 6],
            ["dd.....ddd dfd....dfl dffd...dfl dfffd..dfl dffffd.dfl dffffl.dfl dfffl..dfl dffl...dfl dfl....dfl ll.....lll", 6]
        ];
        const up = { d: metal("#4a5a6b"), f: metal("#97a8b9"), l: metal("#efffff") };
        const down = { d: metal("#080810"), f: metal("#4a5a6b"), l: metal("#adbdc6") };
        metalArea(0, 0, 114, 18, "bg", (i, j) => glow(i + 16, j + 88));
        metalArea(114, 0, 22, 16, "bg", (i, j) => glow(i + 136, j + 89));
        shapes.forEach(([shape, dx], i) => {
            raised(p, i * 23, 0, 22, 17);
            stamp(shape, i * 23 + dx, 4, up);
            pressed(p, i * 23, 18, i === 4 ? 22 : 23, 18);
            stamp(shape, i * 23 + dx + 2, 24, down);
        });
        const eject = ".....d..... ....dfd.... ...dfffd... ..dfffffd.. .dfffffffd. .lllllllll. ........... ddddddddddd dfffffffffl lllllllllll";
        raised(p, 114, 0, 22, 15);
        stamp(eject, 119, 3, up);
        pressed(p, 114, 16, 22, 16);
        stamp(eject, 121, 20, down);
    },

    numbers(p) {
        const { rect, theme } = p;
        for (let n = 0; n < 12; n++) {
            const x = n * 9;
            rect(x, 0, 9, 13, theme.lcd);
            for (let j = 0; j < 13; j += 2) for (let i = 0; i < 9; i += 2) rect(x + i, j, 1, 1, theme.digitDot);
            if (n === 11) rect(x + 2, 6, 5, 1, theme.digit);
            const on = DIGIT_SEGMENTS[n] || "";
            const has = (s) => on.includes(s);
            if (has("a")) rect(x + 1, 0, 7, 1, theme.digit);
            if (has("g")) rect(x + 1, 6, 7, 1, theme.digit);
            if (has("d")) rect(x + 1, 12, 7, 1, theme.digit);
            if (has("f")) rect(x, 1, 1, 5, theme.digit);
            if (has("e")) rect(x, 7, 1, 5, theme.digit);
            if (has("b")) rect(x + 8, 1, 1, 5, theme.digit);
            if (has("c")) rect(x + 8, 7, 1, 5, theme.digit);
            if (has("f") && has("e") && !has("g")) rect(x, 6, 1, 1, theme.digit);
            if (has("b") && has("c") && !(has("g") && has("a") && has("e"))) rect(x + 8, 6, 1, 1, theme.digit);
            if (n === 1 || n === 4) rect(x + 8, 0, 1, 13, theme.digit);
            if (n === 7) { rect(x, 0, 1, 1, theme.digit); rect(x + 8, 12, 1, 1, theme.digit); }
            if (n === 4) rect(x, 0, 1, 1, theme.digit);
        }
    },

    playpaus(p) {
        const { rect, stamp, theme } = p;
        lcdDots(p, 0, 0, 27, 9);
        stamp("#..... ##.... ###... ####.. ##### ####.. ###... ##.... #.....", 4, 0, theme.digit);
        stamp(Array(5).fill("###...###"), 9, 2, theme.digit);
        rect(20, 2, 5, 5, theme.digit);
        /* Indicador de trabalho: verde com o som saindo, vermelho carregando. */
        rect(36, 0, 6, 9, theme.lcd);
        for (const [x, y, color, lit] of [[36, 0, "#00f800", 1], [39, 0, "#00f800", 0], [36, 6, "#ff2833", 0], [39, 6, "#ff2833", 1]]) {
            rect(x, y, 3, 3, css(mix(hexToRgb(theme.lcd), hexToRgb(color), lit ? 1 : 0.28)));
        }
    },

    monoster(p) {
        const { metalArea, write, theme, rect } = p;
        const font = {
            m: "##### #.#.# #.#.# #.#.#", o: "+##+ #..# #..# +##+", n: "###+ #..# #..# #..#", s: "+## ##+ .+# ##+",
            t: "### .#. .#. .##", e: "+##+ #+## #++. +##+", r: "#+# #+. #.. #.."
        };
        metalArea(0, 0, 29, 24, "bg", (i, j) => glow(i + 239, (j % 12) + 41));
        metalArea(29, 0, 27, 24, "bg", (i, j) => glow(i + 212, (j % 12) + 41));
        const word = (text, x, y, lit) => {
            const rgb = lit ? hexToRgb(theme.digit) : mix(hexToRgb(theme.bg[1]), hexToRgb(theme.scale), 0.62);
            const width = [...text].reduce((sum, char) => sum + font[char].split(" ")[0].length, 0);
            /* Aceso, a palavra espalha um halo de 3 px no metal. */
            if (lit) for (let j = -3; j < 7; j++) for (let i = -3; i < width + 3; i++) {
                const away = Math.hypot(Math.max(0, -i, i - width + 1), Math.max(0, -j, j - 3));
                rect(x + i, y + j, 1, 1, `rgba(${rgb.join()},${(0.42 * Math.max(0, 1 - away / 4)).toFixed(3)})`);
            }
            if (text === "stereo") rect(x + 4, y - 1, 1, 1, css(rgb));
            write(text, x, y, { "#": css(rgb), "+": `rgba(${rgb.join()},.6)` }, font, 0);
        };
        word("stereo", 3, 4, true);
        word("stereo", 3, 16, false);
        word("mono", 34, 4, true);
        word("mono", 34, 16, false);
    },

    volume(p) { levelSheet(p, 0, 68, 107); },
    balance(p) { levelSheet(p, 9, 38, 177); },

    posbar(p) {
        const { rect, gold } = p;
        seekGroove(p, 0, 0, 16, 72);
        for (const [x, light, face, line, dark] of [
            [248, "#dbcb9e", "#c5b27e", "#f5f0dc", "#836930"], [278, "#b0985e", "#a1864b", "#d8c593", "#614610"]
        ]) {
            rect(x, 0, 29, 10, gold(dark));
            rect(x, 0, 28, 9, gold(light));
            rect(x + 2, 1, 25, 7, gold("#8d753a"));
            rect(x + 3, 2, 23, 6, gold(face));
            rect(x + 3, 3, 22, 1, gold(line));
            rect(x + 3, 4, 22, 1, gold("#755b22"));
            rect(x + 3, 6, 22, 1, gold(line));
            rect(x + 28, 0, 1, 10, gold("#200c00"));
            rect(x, 9, 29, 1, gold("#200c00"));
        }
    },

    shufrep(p) {
        const { stamp, write, metalArea, metal, rect } = p;
        const arrow = ".#######. ........# ##......# ##......# #.######.";
        metalArea(0, 0, 75, 60, "bg", (i, j) => glow(i < 28 ? i + 210 : i + 136, (j % 15) + 89));
        metalArea(0, 61, 46, 24, "bg", (i, j) => glow(i + 219, (j % 12) + 58));
        rect(46, 61, 46, 24, metal("#080810"));
        for (const on of [0, 1]) {
            const y = on * 30;
            const ink = metal("#2f374d");
            raised(p, 1, y + 1, 27, 13);
            led(p, 5, y + 4, on, false);
            stamp(arrow, 12, y + 5, ink);
            raised(p, 29, y + 1, 45, 13);
            led(p, 33, y + 4, on, false);
            write("SHUFFLE", 40, y + 5, ink);
            pressed(p, 0, y + 15, 28, 15);
            led(p, 6, y + 20, on, true);
            stamp(arrow, 13, y + 21, metal("#080810"));
            pressed(p, 28, y + 15, 47, 15);
            led(p, 34, y + 20, on, true);
            write("SHUFFLE", 41, y + 21, "#000000");
            const row = 61 + on * 12;
            for (const [x, text] of [[0, "eq"], [23, "pL"]]) {
                raised(p, x, row, 22, 11);
                led(p, x + 4, row + 3, on, false, 2);
                write(text, x + 10, row + 3, ink);
                pressed(p, x + 46, row, 23, 12);
                led(p, x + 52, row + 5, on, true, 2);
                write(text, x + 58, row + 5, "#000000");
            }
        }
    },

    text(p) {
        const { rect, stamp, theme } = p;
        rect(0, 0, 155, 18, theme.lcd);
        TEXT_ROWS.forEach((row, y) => [...row].forEach((char, x) => stamp(TEXT_GLYPHS[char], x * 5, y * 6, theme.text)));
    },

    eqmain(p) {
        const { rect, metalArea, stamp, write, writeTitle, shade, metal, theme } = p;
        /* Luz própria atrás do preamp e das dez bandas. */
        const spot = (x, y) => {
            const edge = (v, a, b, soft) => Math.max(0, Math.min(1, (v - a) / soft, (b - v) / soft));
            const smooth = (t) => t * t * (3 - 2 * t);
            const rows = smooth(edge(y, 24, 114, 16));
            return Math.max(smooth(edge(x, 11, 44, 12)), smooth(edge(x, 64, 262, 18))) * rows * 0.96;
        };
        const lit = (x, y) => Math.max(glow(x, y), spot(x, y));
        frame(p, 0, 0, 275, 116);
        metalArea(7, 15, 262, 95, "bg", (i, j) => lit(i + 7, j + 15));
        rect(86, 26, 113, 1, shade("hi", 0.75));
        for (let i = 0; i < 10; i++) metalArea(88 + i * 12, 17, 1, 19, "hi", () => 0.75);
        for (const y of [39, 68, 98]) {
            rect(16, y, 5, 1, theme.scale);
            rect(35, y, 6, 1, theme.scale);
            for (let i = 0; i < 11; i++) rect(73 + i * 18, y, i === 10 ? 5 : 7, 1, theme.scale);
        }
        const dash = (text, x, y) => write(text, x, y, theme.db, SCALE_GLYPHS, 0);
        stamp(SCALE_GLYPHS["+"], 45, 37, theme.db);
        dash("1", 50, 37); dash("2", 53, 37); dash("d", 58, 37); dash("b", 62, 37);
        stamp(SCALE_GLYPHS["+"], 46, 66, theme.db);
        stamp(".##. #..# #..# #..# #..# .##.", 51, 66, theme.db); dash("d", 57, 66); dash("b", 61, 66);
        stamp(SCALE_GLYPHS["-"], 45, 96, theme.db);
        dash("1", 50, 96); dash("2", 53, 96); dash("d", 58, 96); dash("b", 62, 96);
        write("PREAMP", 18, 103, theme.scale, SCALE_GLYPHS);
        [["60", 81], ["170", 99], ["310", 117], ["600", 133], ["1K", 155], ["3K", 172], ["6K", 190], ["12K", 208], ["14K", 226], ["16K", 244]]
            .forEach(([text, x]) => write(text, x, 102, theme.scale, { ...SCALE_GLYPHS, 0: ".##. #..# #..# #..# #..# .##." }));

        metalArea(0, 116, 9, 9, "bg", () => 0.45);
        icon(p, "close", 0, 116);
        icon(p, "close", 0, 125, "down");

        const toggle = (x, w, text, dx) => {
            for (const on of [0, 1]) {
                const ox = on * 59;
                rect(x + ox, 119, w, 12, metal("#080810"));
                raised(p, x + ox, 119, text === "ON" ? w - 1 : w, 12);
                led(p, x + ox + 3, 122, on, false);
                write(text, x + ox + dx, 122, metal("#2f374d"));
                pressed(p, x + 118 + ox, 119, w, 12);
                led(p, x + 118 + ox + 5, 124, on, true);
                write(text, x + 118 + ox + dx + 2, 124, "#000000");
            }
        };
        toggle(10, 26, "ON", 10);
        toggle(36, 32, "AUTO", 10);

        for (const [y, active] of [[134, true], [149, false]]) {
            metalArea(0, y, 275, 14, "bg", (i, j) => glow(i, j));
            metalArea(0, y, 275, 1, "lo", (i) => glow(i, 0));
            metalArea(0, y, 1, 14, "lo", (_, j) => glow(0, j));
            metalArea(274, y, 1, 14, "lo", (_, j) => glow(274, j));
            metalArea(1, y + 1, 273, 1, "hi", (i) => glow(i, 1));
            metalArea(1, y + 1, 1, 13, "hi", (_, j) => glow(1, j));
            metalArea(4, y + 12, 267, 2, "lo", (i, j) => glow(i + 4, j + 12));
            metalArea(271, y + 12, 1, 2, "hi", (_, j) => glow(271, j + 12));
            goldBar(p, 7, y + 5, 83, active);
            writeTitle("WINAMP EQUALIZER", 95, y + 5, titleInk(p, active));
            goldBar(p, 193, y + 5, 59, active);
            icon(p, "shade", 254, y + 3, active ? "on" : "off");
            icon(p, "close", 264, y + 3, active ? "on" : "off");
        }

        /* Cursor das bandas, solto e pressionado. */
        for (const [y, face, light, dark, line] of [
            [164, "#adbdc6", "#dde6e9", "#4a5a6b", "#080810"], [176, "#080810", "#dde6e9", "#4a5a6b", "#f9feff"]
        ]) {
            rect(0, y, 11, 11, metal("#080810"));
            rect(1, y + 1, 9, 9, metal(dark));
            rect(1, y + 1, 8, 8, metal(light));
            rect(2, y + 2, 7, 7, metal(y === 164 ? "#7b8494" : "#080810"));
            rect(2, y + 2, 6, 6, metal(face));
            for (const j of [4, 6]) rect(4, y + j, 3, 1, metal(line));
        }

        /* 28 trilhos (14 × 2), do verde ao vermelho. */
        EQ_FRAMES.forEach((color, i) => {
            const x = 13 + (i % 14) * 15;
            const y = 164 + Math.floor(i / 14) * 65;
            const rgb = hexToRgb(color);
            const fade = css(mix(rgb, [24, 24, 24], 0.55));
            metalArea(x, y, 14, 63, "bg", (_, j) => 0.75 + 0.2 * Math.sin((j / 62) * Math.PI));
            rect(x + 3, y + 1, 1, 60, shade("lo", 0));
            rect(x + 4, y, 4, 1, shade("lo", 0));
            rect(x + 4, y + 1, 4, 60, color);
            rect(x + 4, y + 1, 4, 1, css(mix(rgb, [24, 24, 24], 0.75)));
            rect(x + 4, y + 2, 4, 1, fade);
            rect(x + 4, y + 60, 1, 1, fade);
            rect(x + 8, y + 2, 1, 59, "#9393a5");
            rect(x + 5, y + 61, 4, 1, "#9393a5");
        });

        raised(p, 224, 164, 44, 12);
        write("PRESETS", 228, 167, metal("#2f374d"), { ...BUTTON_GLYPHS, R: "###. #..# ###. #.#. #..#" });
        pressed(p, 224, 176, 44, 12);
        write("PRESETS", 230, 181, "#000000", { ...BUTTON_GLYPHS, R: "###. #..# ###. #.#. #..#" });

        metalArea(0, 294, 113, 19, "bg", (i, j) => lit(i + 86, j + 17));
        for (let i = 0; i < 10; i++) metalArea(2 + i * 12, 294, 1, 19, "hi", () => 0.75);
        rect(0, 314, 113, 1, theme.gold ? theme.scale : "#bacbdd");
        /* Cor da curva por altura: vermelho em +12 dB, verde em −12 dB. */
        for (let j = 0; j < 19; j++) rect(115, 294 + j, 1, 1, EQ_FRAMES[Math.round((1 - j / 18) * 27)]);
    },

    eq_ex(p) {
        const { metalArea } = p;
        for (const [y, active] of [[0, true], [15, false]]) {
            metalArea(0, y, 275, 14, "bg", (i, j) => glow(i, j));
            metalArea(0, y, 275, 1, "lo", (i) => glow(i, 0));
            metalArea(0, y, 1, 14, "lo", (_, j) => glow(0, j));
            metalArea(274, y, 1, 14, "lo", (_, j) => glow(274, j));
            metalArea(1, y + 1, 273, 1, "hi", (i) => glow(i, 1));
            metalArea(1, y + 1, 1, 12, "hi", (_, j) => glow(1, j));
            metalArea(1, y + 12, 273, 1, "hi", (i) => glow(i, 12));
            metalArea(0, y + 13, 275, 1, "lo", (i) => glow(i, 13));
            goldBar(p, 7, y + 5, 51, active);
            inset(p, 61, y + 4, 97, 7, null, 0, -y);
            inset(p, 164, y + 4, 43, 7, null, 0, -y);
            goldBar(p, 210, y + 5, 42, active);
            icon(p, "unshade", 254, y + 3, active ? "on" : "off");
            icon(p, "close", 264, y + 3, active ? "on" : "off");
        }
        for (const x of [1, 4, 7, 11, 14, 17]) shadeThumb(p, x, 30);
        icon(p, "shade", 1, 38, "down");
        icon(p, "unshade", 1, 47, "down");
        metalArea(11, 38, 9, 9, "bg", () => 0.5);
        icon(p, "close", 11, 38);
        icon(p, "close", 11, 47, "down");
    },

    pledit(p) {
        const { rect, metalArea, stamp, write, writeTitle, shade, metal, gold, theme } = p;
        const flat = shade("bg", 0.98);
        const deep = shade("bg", 0.58);
        const line = shade("hi", 0.95);
        const groove = shade("lo", 0.62);
        for (const [y, active] of [[0, true], [21, false]]) {
            /* As quatro peças do topo, 25 + 100 + 25 (repete) + 25. */
            const level = (x, w) => (i) => {
                if (x === 26) return 0.58 + 0.42 * Math.pow(Math.abs(i - 48) / 52, 1.4);
                if (x === 0) return 0.25 + 0.75 * (i / w);
                return x === 153 ? 1 - 0.75 * (i / w) : 1;
            };
            for (const [x, w] of [[0, 25], [26, 100], [127, 25], [153, 25]]) {
                const at = level(x, w);
                metalArea(x, y, w, 20, "bg", at);
                metalArea(x, y, w, 1, "lo", at);
                metalArea(x, y + 1, w, 1, "hi", at);
                metalArea(x, y + 12, w, 2, "lo", at);
                metalArea(x, y + 14, w, 1, "hi", at);
                metalArea(x, y + 19, w, 1, "lo", at);
            }
            for (const [x, dir] of [[0, 1], [177, -1]]) {
                const mirror = (i) => x + dir * i;
                rect(mirror(0), y, 1, 20, shade("lo", 0.4));
                for (let j = 2; j < 20; j++) {
                    rect(mirror(1), y + j, 1, 1, j < 12 || dir > 0 ? shade("hi", 0.3) : shade("bg", 0.4));
                    rect(mirror(2), y + j, 2, 1, shade("bg", 0.5));
                    if (dir < 0) rect(mirror(3), y + j, 1, 1, j < 12 ? shade("bg", 0.5) : shade("hi", 0.4));
                }
                rect(dir > 0 ? 4 : 172, y + 12, 2, 8, shade("lo", 0.55));
                rect(dir > 0 ? 6 : 171, y + 14, 1, 6, dir > 0 ? shade("hi", 0.4) : shade("bg", 0.5));
            }
            goldBar(p, 7, y + 5, 18, active, "r");
            goldBar(p, 26, y + 5, 3, active, "l");
            goldBar(p, 123, y + 5, 3, active, "r");
            goldBar(p, 127, y + 5, 25, active, "lr");
            goldBar(p, 153, y + 5, 2, active, "l");
            writeTitle("WINAMP PLAYLIST", 33, y + 5, titleInk(p, active));
            icon(p, "shade", 157, y + 3, active ? "on" : "off");
            icon(p, "close", 167, y + 3, active ? "on" : "off");
        }

        /* Laterais (repetem a cada 29 px). */
        rect(0, 42, 12, 29, deep);
        rect(31, 42, 20, 29, deep);
        for (const x of [0, 4, 5, 10, 31 + 5, 31 + 19]) rect(x, 42, 1, 29, groove);
        for (const x of [1, 6, 32, 31 + 12, 31 + 16]) rect(x, 42, 1, 29, shade("hi", 0.5));
        rect(11, 42, 1, 29, theme.plText.normalbg);
        rect(31, 42, 1, 29, theme.plText.normalbg);

        /* Rodapé: parte esquerda, central (repete) e direita. */
        const foot = (x, y, w, from) => {
            metalArea(x, y, w, 38, "bg", (i, j) => {
                const u = from + i;
                const side = Math.min(1, Math.min(u, 275 - u) / 110);
                return Math.max(0.05, 0.05 + 0.95 * Math.pow(Math.max(0, side), 0.8) - (j > 30 ? 0.05 : 0));
            });
            metalArea(x, y, w, 1, "hi", () => 0.75);
            metalArea(x, y + 32, w, 2, "lo", (i) => 0.2 + 0.8 * Math.min(1, Math.min(from + i, 275 - from - i) / 110));
            metalArea(x, y + 34, w, 1, "hi", (i) => 0.3 + 0.7 * Math.min(1, Math.min(from + i, 275 - from - i) / 110));
            metalArea(x, y + 37, w, 1, "lo", (i) => 0.2 + 0.8 * Math.min(1, Math.min(from + i, 275 - from - i) / 110));
        };
        foot(0, 72, 125, 0);
        foot(126, 72, 150, 125);
        rect(179, 0, 100, 38, flat);
        for (const [y, color] of [[0, line], [32, groove], [33, groove], [34, line], [37, groove]]) rect(179, y, 101, 1, color);
        lcdDots(p, 205, 7, 74, 24);
        rect(205, 7, 74, 1, groove);
        rect(205, 31, 75, 1, line);
        rect(279, 8, 1, 24, line);
        visAxes(p, 206, 11, 29, 278);
        for (const [x, y, w, h, color] of [
            [0, 72, 1, 38, shade("lo", 0.4)], [1, 72, 1, 37, shade("hi", 0.15)], [4, 72, 2, 34, shade("lo", 0.2)], [6, 72, 1, 32, shade("hi", 0.15)],
            [275, 72, 1, 38, shade("lo", 0.4)], [272, 72, 1, 35, shade("hi", 0.3)], [270, 72, 2, 34, shade("lo", 0.2)],
            [0, 72, 1, 38, shade("lo", 0.4)], [2, 72, 2, 37, shade("bg", 0.3)], [273, 72, 2, 37, shade("bg", 0.3)]
        ]) rect(x, y, w, h, color);
        rect(2, 72, 9, 1, shade("bg", 0.3));
        rect(6, 72, 1, 1, shade("hi", 0.15));
        rect(258, 72, 11, 1, shade("bg", 0.15));

        const font = { ...BUTTON_GLYPHS, U: "#.# #.# #.# #.# ###", O: "### #.# #.# #.# ###", P: "### #.# ### #.. #..", M: "#...# ##.## #.#.# #...# #...#" };
        const menuButton = (x, y, lines, down) => {
            (down ? pressed : raised)(p, x, y, 22, 18);
            const ink = down ? "#000000" : metal("#2f374d");
            lines.forEach((text, i) => {
                const width = [...text].reduce((sum, char) => sum + font[char].split(" ")[0].length + 1, -1);
                const top = lines.length === 1 ? 6 : 3 + i * 6;
                write(text, x + Math.floor((21 - width) / 2) + (down ? 2 : 0), y + top + (down ? 2 : 0), ink, font);
            });
        };
        const tab = (x, y, h) => {
            rect(x, y, 3, h, metal("#8192a5"));
            rect(x + 1, y, 1, h, metal("#edffff"));
            rect(x + 2, y, 1, h, metal("#46505d"));
        };
        [["ADD", 14], ["REM", 43], ["SEL", 72], ["MiSC", 101]].forEach(([text, x]) => {
            tab(x - 3, 80, 18);
            menuButton(x, 80, [text]);
        });
        tab(126 + 103, 80, 18);
        menuButton(126 + 106, 80, ["LIST", "OPTS"]);
        inset(p, 130, 79, 94, 12, theme.lcd, 0, 0);
        inset(p, 188, 93, 36, 10, theme.lcd, 0, 0);
        for (const j of [96, 99]) rect(209, j, 2, 1, theme.digit);
        miniTransport(p, 132, 95, true);
        stamp("...##... ..####.. .######. ########", 261, 74, shade("hi", 0.6));
        stamp("######## .######. ..####.. ...##...", 261, 80, shade("hi", 0.6));
        for (let j = 0; j < 13; j++) for (let i = 0; i < 13; i++) {
            if (i + j >= 12 && (i + j) % 2 === 0) rect(257 + i, 91 + j, 1, 1, shade("hi", 0.25));
        }

        /* Botões do modo pressionado, alça de rolagem e versão compacta. */
        icon(p, "close", 52, 42, "down");
        icon(p, "shade", 62, 42, "down");
        icon(p, "unshade", 150, 42, "down");
        for (const [x, light, face, dark, core] of [
            [52, "#daca9c", "#f2f2f4", "#8d7138", "#f4eac6"], [61, "#b0995e", "#c3ae75", "#6c5118", "#a1864b"]
        ]) {
            rect(x, 53, 8, 18, gold("#090202"));
            rect(x, 53, 7, 17, gold("#755c22"));
            rect(x, 53, 6, 16, gold(light));
            rect(x + 1, 54, 5, 15, gold(dark));
            rect(x + 2, 55, 3, 13, gold(core));
            rect(x + 2, 56, 1, 11, gold("#755c22"));
            rect(x + 5, 55, 1, 13, gold(face));
            rect(x + 1, 68, 5, 1, gold(face));
        }
        for (const [y, active] of [[42, true], [57, false]]) {
            const parts = active ? [[72, 25, true], [99, 50, true]] : [[99, 50, false], [72, 25, false]];
            for (const [x, w] of parts) {
                rect(x, y, w, 14, deep);
                rect(x, y, w, 1, groove);
                rect(x, y + 13, w, 1, groove);
                rect(x, y + 1, w, 1, shade("hi", 0.5));
                rect(x + (x === 72 ? (active ? 4 : 0) : 0), y + 3, x === 72 ? (active ? 21 : 25) : 21, 9, theme.plText.normalbg);
            }
            rect(148, y, 1, 14, groove);
            if (active) {
                rect(72, y, 1, 14, groove);
                rect(73, y + 1, 1, 12, shade("hi", 0.5));
            }
            const bars = gold(active ? "#ffffff" : "#798a9e");
            [[120, 4, 7], [122, 5, 5], [124, 6, 3], [126, 7, 1]].forEach(([x, dy, h]) => rect(x, y + dy, 1, h, bars));
            icon(p, "unshade", 128, y + 3, active ? "on" : "off");
            icon(p, "close", 138, y + 3, active ? "on" : "off");
        }

        /* Submenus que abrem para cima. */
        const menus = [
            [0, 48, [["ADD", "URL"], ["ADD", "DIR"], ["ADD", "FILE"]]],
            [54, 100, [["REM", "ALL"], ["CROP"], ["REM", "SEL"], ["REM", "MiSC"]]],
            [104, 150, [["INV", "SEL"], ["SEL", "ZERO"], ["SEL", "ALL"]]],
            [154, 200, [["SORT", "LIST"], ["FILE", "INF"], ["MiSC", "OPTS"]]],
            [204, 250, [["NEW", "LIST"], ["SAVE", "LIST"], ["LOAD", "LIST"]]]
        ];
        for (const [x, barX, items] of menus) {
            tab(barX, 111, items.length * 18);
            items.forEach((lines, i) => {
                menuButton(x, 111 + i * 19, lines);
                menuButton(x + 23, 111 + i * 19, lines, true);
            });
        }
    }
};

function seekGroove(p, x, y, ox = 0, oy = 0) {
    const dim = (i, j) => glow(ox + x + i, oy + y + j);
    p.metalArea(x, y, 249, 10, "lo", (i, j) => dim(i, j) * 0.55);
    p.metalArea(x + 2, y + 2, 246, 7, "bg", (i, j) => dim(i, j) * 0.72 + 0.06);
    p.metalArea(x + 2, y + 9, 247, 1, "hi", dim);
    p.metalArea(x + 248, y, 1, 10, "hi", dim);
}

function shadeThumb(p, x, y) {
    p.rect(x, y, 3, 7, p.gold("#ecce7a"));
    p.rect(x + 2, y, 1, 7, p.gold("#a3946a"));
    p.rect(x, y, 1, 1, p.gold("#a3946a"));
    p.rect(x, y + 6, 1, 1, p.gold("#a3946a"));
    p.rect(x + 2, y, 1, 1, p.gold("#45413c"));
    p.rect(x + 2, y + 6, 1, 1, p.gold("#45413c"));
}

/* Transporte em miniatura (modo compacto e rodapé da playlist): miolo claro
   com contorno dourado, como as letras do título. */
function miniTransport(p, x, y, active) {
    const main = p.gold(active ? "#ffffff" : "#a3946a");
    const edge = p.gold(active ? "#ecce7a" : "#867549");
    const colors = { "#": main, "+": edge, "-": p.gold(active ? "#8b7742" : "#4c4330") };
    [
        ["-....- +-.-+# +-+##+ +-###+ +-+##+ +-.-+# -....-", 0, 0], ["--..... ++--... ##++-.. ####++- ##++-.. ++--... --.....", 9, 0],
        ["--..-- +#..#+ +#..#+ +#..#+ +#..#+ +#..#+ --..--", 19, 0],
        ["------- -+++++- -+###+- -+###+- -+###+- -+++++- -------", 28, 0],
        ["-....- #+-.-+ +##+-+ +###-+ +##+-+ #+-.-+ -....-", 38, 0], ["...+... ..+#+.. .+###+. +++++++ ------- +#####+", 47, 1]
    ].forEach(([shape, dx, dy]) => p.stamp(shape, x + dx, y + dy, colors));
}

/* 28 quadros do trilho colorido + cursor, comuns a volume e balanço. */
function levelSheet(p, x, w, ox) {
    const { rect, metalArea, metal, shade, theme } = p;
    VOLUME_FRAMES.forEach((color, frameIndex) => {
        const y = frameIndex * 15;
        const rgb = hexToRgb(color);
        metalArea(x, y, w, 15, "bg", (i, j) => glow(ox + i, 57 + Math.min(j, 12)));
        /* Trilho arredondado: sombra em cima, cor em 4 tons, luz embaixo. */
        const right = w === 68 ? 65 : 38;
        const light = theme.gold ? shade("hi", 0.9) : "#8a8a9d";
        const base = shade("bg", 0.9);
        rect(x + 2, y + 3, right - 4, 1, shade("lo", 0.3));
        rect(x, y + 4, 1, 4, shade("lo", 0.45));
        [0.45, 0.12, 0, -0.07].forEach((t, j) => {
            const tint = t < 0 ? mix(rgb, [255, 255, 255], -t) : mix(rgb, [16, 16, 24], t);
            rect(x + 1, y + 4 + j, right - 2, 1, css(tint));
            if (j === 0 || j === 3) for (const i of [1, right - 2]) rect(x + i, y + 4 + j, 1, 1, css(mix(tint, [57, 57, 90], 0.65)));
        });
        rect(x + 2, y + 8, right - 4, 1, light);
        rect(x + 1, y + 8, 1, 1, base);
        rect(x + right - 1, y + 5, 1, 3, light);
        rect(x + right - 2, y + 7, 1, 1, light);
    });
    for (const [tx, face, low] of [[15, "#adbcc4", "#7b8494"], [0, "#000000", "#4a5a6b"]]) {
        rect(tx, 422, 14, 11, metal("#0b0f16"));
        rect(tx + 1, 423, 12, 9, metal("#4a5a6b"));
        rect(tx + 1, 423, 11, 8, metal(low));
        rect(tx + 1, 423, 11, 1, metal("#dae7ea"));
        rect(tx + 1, 423, 1, 8, metal("#dae7ea"));
        rect(tx + 2, 424, 9, 7, metal(face));
        for (const dx of [4, 6, 8]) rect(tx + dx, 425, 1, 4, tx ? metal("#0b0f16") : metal("#ffffff"));
    }
}

/* ==========================================================================
   5. MONTAGEM
   ========================================================================== */

const cache = new Map();

export function paintSkin(key) {
    if (cache.has(key)) return cache.get(key);
    const theme = THEMES[key] || THEMES.classic;
    const sheets = {};
    for (const name of Object.keys(SHEETS)) {
        const painter = createPainter(theme, name);
        DRAW[name](painter);
        sheets[name] = painter.canvas;
    }
    const skin = { sheets, vis: theme.vis, playlist: theme.plText };
    cache.set(key, skin);
    return skin;
}

/* ==========================================================================
   6. SKINS DE VERDADE (.wsz)
   ========================================================================== */

const MAX_SKIN_BYTES = 24 * 1024 * 1024;
const MAX_ENTRY_BYTES = 8 * 1024 * 1024;

/* Lê uma entrada do zip com teto de tamanho, para um arquivo malicioso não
   inflar sem limite. Métodos: 0 (guardado) e 8 (deflate). */
async function inflate(bytes, method) {
    if (method === 0) return bytes;
    if (method !== 8) return null;
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > MAX_ENTRY_BYTES) {
            reader.cancel();
            return null;
        }
        chunks.push(value);
    }
    return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/* Zip pelo diretório central: nome em minúsculas e sem pasta → leitor dos
   bytes. As skins antigas misturam pastas e maiúsculas. */
function zipEntries(buffer) {
    const view = new DataView(buffer);
    let end = buffer.byteLength - 22;
    const floor = Math.max(0, end - 65535);
    while (end >= floor && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < floor) throw new Error("O arquivo não é um .wsz válido.");
    const entries = new Map();
    let at = view.getUint32(end + 16, true);
    for (let i = view.getUint16(end + 10, true); i > 0; i--) {
        if (view.getUint32(at, true) !== 0x02014b50) break;
        const method = view.getUint16(at + 10, true);
        const size = view.getUint32(at + 20, true);
        const nameLength = view.getUint16(at + 28, true);
        const local = view.getUint32(at + 42, true);
        const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength)).split(/[\\/]/).pop().toLowerCase();
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        entries.set(name, () => inflate(new Uint8Array(buffer, start, size), method));
        at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return entries;
}

/** Abre um .wsz. O que faltar na skin vem da base, como no Winamp. */
export async function readWsz(file) {
    if (file.size > MAX_SKIN_BYTES) throw new Error("Essa skin é grande demais.");
    if (!("DecompressionStream" in window)) throw new Error("Este navegador não abre arquivos .wsz.");
    const entries = zipEntries(await file.arrayBuffer());
    const base = paintSkin("classic");
    const image = async (name) => {
        const bytes = await entries.get(`${name}.bmp`)?.();
        if (!bytes) return null;
        try {
            return await createImageBitmap(new Blob([bytes], { type: "image/bmp" }));
        } catch (error) {
            return null;
        }
    };
    const text = async (name) => {
        const bytes = await entries.get(name)?.();
        return bytes ? new TextDecoder("windows-1252").decode(bytes) : "";
    };

    const sheets = { ...base.sheets };
    let found = 0;
    for (const [name, [width, height]] of Object.entries(SHEETS)) {
        const extended = name === "numbers" ? await image("nums_ex") : null;
        const bitmap = extended || await image(name) || (name === "balance" ? await image("volume") : null);
        if (!bitmap) continue;
        found++;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const g = canvas.getContext("2d");
        g.drawImage(bitmap, 0, 0);
        if (name === "numbers" && !extended) {
            /* Sem nums_ex, o sinal de menos é o traço do meio do algarismo 2. */
            g.drawImage(bitmap, 90, 0, 9, 13, 99, 0, 9, 13);
            g.drawImage(bitmap, 20, 6, 5, 1, 101, 6, 5, 1);
        }
        sheets[name] = canvas;
    }
    if (!found) throw new Error("Não achei imagens de skin nesse arquivo.");

    const vis = [...base.vis];
    (await text("viscolor.txt")).split(/\r?\n/).slice(0, 24).forEach((line, i) => {
        const rgb = line.match(/^\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/);
        if (rgb) vis[i] = css(rgb.slice(1).map((v) => Math.min(255, Number(v))));
    });
    const playlist = { ...base.playlist };
    for (const [, field, hex] of (await text("pledit.txt")).matchAll(/^\s*(normal|current|normalbg|selectedbg)\s*=\s*#?([0-9a-f]{6})\b/gim)) {
        playlist[field.toLowerCase()] = `#${hex}`;
    }
    return { sheets, vis, playlist };
}
