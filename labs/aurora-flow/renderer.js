/**
 * Um quadro, na ordem:
 *   1. curvas → textura 192×6 (18 KB, o único dado que sai da CPU)
 *   2. raios verticais → textura 2048×6
 *   3. cortinas + meteoro, somados em HDR numa fração da tela
 *   4. halo em 1/4 desse buffer, com mipmaps
 *   5. céu: gradiente + cortinas + halo, na mesma fração da tela
 *   6. composição em resolução cheia: céu, relevo pronto, água e neblina
 *   7. estrelas como pontos, já apagadas atrás do relevo e da aurora
 * O relevo é traçado uma vez, em fatias, e depois custa duas leituras de textura.
 */
import { CURTAINS, POINTS } from './curtains.js?v=9';
import {
    BAKE_FS, BLUR_FS, CURTAIN_FS, CURTAIN_VS, HEIGHT_FS, METEOR_FS, METEOR_VS,
    PANO, PEAK_FS, RAY_FS, SCENE_FS, SCREEN_VS, SKY_FS, STAR_FS, STAR_VS
} from './shaders.js?v=9';

// Do melhor ao mais leve: fração dos pixels da tela por eixo, fração da aurora
// sobre ela e lâminas por cortina.
export const QUALITY = [
    { scale: 1, aurora: 0.5, shells: 2 },
    { scale: 0.75, aurora: 0.48, shells: 2 },
    { scale: 0.56, aurora: 0.5, shells: 1 },
    { scale: 0.42, aurora: 0.5, shells: 1 }
];
const SEGMENTS = (POINTS - 1) * 2;
const RAY_MAP = 2048;
const SLICES = 12;
const PEAK_ROWS = 64;
const STARS = 2400;
const MOON = [-0.66, 0.5, -0.56];

export function createRenderer(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    // Sem alvo de renderização em ponto flutuante não há HDR nem mapa de alturas.
    const hdr = () => gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    if (!gl || !hdr()) return null;

    let programs, noise, curve, profile, rays, height, peak, land, aurora, halo, haloSwap, sky;
    let slice = 0;
    let span = 0;
    let tier = 0;
    const lens = [0.8, 0.56];

    function compile(vertex, fragment) {
        const program = gl.createProgram();
        const defines = `#define CURTAINS ${CURTAINS}\n#define POINTS ${POINTS}\n#define PEAK_ROWS ${PEAK_ROWS}.\n`;
        for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source.replace('precision highp float;', defines + 'precision highp float;'));
            gl.compileShader(shader);
            gl.attachShader(program, shader);
            gl.deleteShader(shader);
        }
        gl.linkProgram(program);
        return { program, uniforms: null };
    }

    // Consultar o resultado só no primeiro uso deixa o driver compilar em paralelo.
    function use(name) {
        const entry = programs[name];
        if (!entry.uniforms) {
            if (!gl.getProgramParameter(entry.program, gl.LINK_STATUS) && !gl.isContextLost()) {
                const logs = gl.getAttachedShaders(entry.program).map(shader => gl.getShaderInfoLog(shader));
                throw new Error(`${name}: ${logs.join(' ') || gl.getProgramInfoLog(entry.program)}`);
            }
            entry.uniforms = {};
            const count = gl.getProgramParameter(entry.program, gl.ACTIVE_UNIFORMS) || 0;
            for (let i = 0; i < count; i++) {
                const label = gl.getActiveUniform(entry.program, i).name;
                entry.uniforms[label.replace('[0]', '')] = gl.getUniformLocation(entry.program, label);
            }
        }
        gl.useProgram(entry.program);
        return entry.uniforms;
    }

    function texture(width, height, format, { filter = gl.LINEAR, min = filter, wrap = gl.CLAMP_TO_EDGE, levels = 1 } = {}) {
        const id = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, id);
        gl.texStorage2D(gl.TEXTURE_2D, levels, format, width, height);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
        return id;
    }

    function target(width, height, formats, options) {
        const textures = formats.map(format => texture(width, height, format, options));
        const id = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, id);
        textures.forEach((map, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, map, 0));
        gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
        return { id, width, height, textures };
    }

    function discard(item) {
        if (!item) return;
        item.textures.forEach(map => gl.deleteTexture(map));
        gl.deleteFramebuffer(item.id);
    }

    function bind(unit, map, location) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, map);
        gl.uniform1i(location, unit);
    }

    function into(item) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, item ? item.id : null);
        gl.viewport(0, 0, item ? item.width : canvas.width, item ? item.height : canvas.height);
    }

    const screen = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

    /* Ruído liso e periódico, 4 canais. Uma leitura substitui dezenas de contas por pixel. */
    function noiseMap() {
        const size = 256;
        const cells = 32;
        const lattice = new Uint8Array(cells * cells * 4);
        for (let i = 0, seed = 11; i < lattice.length; i++) {
            seed = Math.imul(seed, 1664525) + 1013904223 | 0;
            lattice[i] = seed >>> 24;
        }
        const pixels = new Uint8Array(size * size * 4);
        const ease = Float32Array.from({ length: size / cells }, (_, i) => {
            const t = i * cells / size;
            return t * t * (3 - 2 * t);
        });
        const each = size / cells;
        for (let y = 0; y < size; y++) {
            const row = (y / each | 0) * cells;
            const next = ((y / each | 0) + 1) % cells * cells;
            const v = ease[y % each];
            for (let x = 0; x < size; x++) {
                const a = x / each | 0;
                const b = (a + 1) % cells;
                const u = ease[x % each];
                for (let c = 0; c < 4; c++) {
                    const top = lattice[(row + a) * 4 + c] * (1 - u) + lattice[(row + b) * 4 + c] * u;
                    const low = lattice[(next + a) * 4 + c] * (1 - u) + lattice[(next + b) * 4 + c] * u;
                    pixels[(y * size + x) * 4 + c] = top * (1 - v) + low * v;
                }
            }
        }
        const map = texture(size, size, gl.RGBA8, { min: gl.LINEAR_MIPMAP_LINEAR, wrap: gl.REPEAT, levels: 9 });
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        gl.generateMipmap(gl.TEXTURE_2D);
        return map;
    }

    /* Emissão por altitude (linhas: altura do raio de 0 a 1; 1 = 100 km):
         R  O  630,0 nm   só acima de ~180 km, onde o ar não apaga o estado excitado
         G  O  557,7 nm   borda nítida a ~100 km, some depressa com a altitude
         B  N₂⁺ 427,8 nm  franja sob a borda, de elétrons mais velozes
         A  cauda verde   os raios longos */
    function profileMap() {
        const [width, rows, span] = [256, 32, 3.1];
        const step = (lo, hi, v) => {
            const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
            return t * t * (3 - 2 * t);
        };
        const data = new Float32Array(width * rows * 4);
        for (let y = 0; y < rows; y++) {
            const tall = (y + 0.5) / rows;
            for (let x = 0; x < width; x++) {
                const h = ((x + 0.5) / width) ** 2 * span - 0.14;
                const rise = step(-0.035, 0.045, h);
                const above = Math.max(h, 0);
                data.set([
                    step(0.25, 1.2, h) * Math.exp(-Math.max(h - 1.2, 0) * 1.4) * tall * 0.8,
                    1.5 * rise * Math.exp(-above / (0.05 + tall * 0.24)),
                    Math.exp(-(((h + 0.01) / 0.031) ** 2)),
                    rise * Math.exp(-above / (0.14 + tall * 0.7))
                ], (y * width + x) * 4);
            }
        }
        const map = texture(width, rows, gl.RGBA16F);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, rows, gl.RGBA, gl.FLOAT, data);
        return map;
    }

    function build() {
        hdr(); // um contexto restaurado volta sem extensões
        gl.bindVertexArray(gl.createVertexArray());
        gl.clearColor(0, 0, 0, 1);
        programs = {
            height: compile(SCREEN_VS, HEIGHT_FS),
            peak: compile(SCREEN_VS, PEAK_FS),
            bake: compile(SCREEN_VS, BAKE_FS),
            ray: compile(SCREEN_VS, RAY_FS),
            curtain: compile(CURTAIN_VS, CURTAIN_FS),
            meteor: compile(METEOR_VS, METEOR_FS),
            blur: compile(SCREEN_VS, BLUR_FS),
            sky: compile(SCREEN_VS, SKY_FS),
            scene: compile(SCREEN_VS, SCENE_FS),
            star: compile(STAR_VS, STAR_FS)
        };
        noise = noiseMap();
        curve = texture(POINTS, CURTAINS, gl.RGBA32F, { filter: gl.NEAREST });
        profile = profileMap();
        rays = target(RAY_MAP, CURTAINS, [gl.RGBA8], { min: gl.LINEAR_MIPMAP_NEAREST, levels: 6 });
        height = peak = land = aurora = halo = haloSwap = sky = null;
        span = 0;
    }

    function resize(level = tier) {
        tier = level;
        const { scale, aurora: share } = QUALITY[tier];
        const ratio = window.LabRuntime.canvasRatio(2) * scale;
        setSize(Math.max(1, Math.round(canvas.clientWidth * ratio)), Math.max(1, Math.round(canvas.clientHeight * ratio)), share);
    }

    function setSize(width, tall, scale) {
        const aspect = width / tall;
        lens[1] = aspect < 1 ? 0.64 : 0.55;
        lens[0] = lens[1] * aspect;
        if (canvas.width !== width || canvas.height !== tall || !aurora) {
            canvas.width = width;
            canvas.height = tall;
        }
        const w = Math.max(8, Math.round(width * scale));
        const h = Math.max(8, Math.round(tall * scale));
        if (!aurora || aurora.width !== w || aurora.height !== h) {
            [aurora, halo, haloSwap, sky].forEach(discard);
            aurora = target(w, h, [gl.RGBA16F]);
            sky = target(w, h, [gl.RGBA16F]);
            const small = [Math.ceil(w / 4), Math.ceil(h / 4)];
            const levels = Math.floor(Math.log2(Math.max(...small))) + 1;
            halo = target(...small, [gl.RGBA16F], { min: gl.LINEAR_MIPMAP_LINEAR, levels });
            haloSwap = target(...small, [gl.RGBA16F]);
        }
        // O panorama só é refeito se a janela mostrar mais fiorde do que ele tem.
        if (lens[0] * 1.02 > span) {
            span = Math.max(0.42, lens[0] * 1.12);
            const wide = Math.min(2048, Math.round(innerWidth * Math.min(devicePixelRatio || 1, 2) * 1.12));
            const high = Math.min(1400, Math.round(wide * (PANO.top - PANO.bottom) / (2 * span)));
            discard(land);
            land = target(wide, high, [gl.RGBA8, gl.RGBA8], { wrap: gl.MIRRORED_REPEAT });
            slice = 0;
        }
    }

    /* Uma fatia por quadro: a página abre sem travar a GPU de celulares. */
    function bake() {
        if (slice === 0) {
            [height, peak].forEach(discard);
            height = target(land.width, 1024, [gl.R16F]);
            peak = target(land.width, PEAK_ROWS, [gl.R16F], { filter: gl.NEAREST });
            into(height);
            gl.uniform1f(use('height').uSpan, span);
            screen();
            into(peak);
            bind(0, height.textures[0], use('peak').uHeight);
            screen();
        }
        into(land);
        const u = use('bake');
        gl.uniform1f(u.uSpan, span);
        gl.uniform2f(u.uTexel, 1 / land.width, (PANO.top - PANO.bottom) / land.height);
        gl.uniform3fv(u.uMoonDir, MOON);
        bind(0, height.textures[0], u.uHeight);
        bind(1, peak.textures[0], u.uPeak);
        const from = Math.floor(land.height * slice / SLICES);
        const to = Math.floor(land.height * (slice + 1) / SLICES);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, from, land.width, to - from);
        screen();
        gl.disable(gl.SCISSOR_TEST);
        if (++slice === SLICES) {
            [height, peak].forEach(discard);
            height = peak = null;
        }
    }

    function camera(u, tilt) {
        gl.uniform2fv(u.uTilt, tilt);
        gl.uniform2fv(u.uLens, lens);
    }

    function drawAurora({ look, tilt, curtains, meteor }) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, curve);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, POINTS, CURTAINS, gl.RGBA, gl.FLOAT, curtains.points);

        into(rays);
        const r = use('ray');
        bind(1, noise, r.uNoise);
        gl.uniform1fv(r.uLength, curtains.lengths);
        gl.uniform1f(r.uClock, curtains.clock);
        gl.uniform1f(r.uRays, look.rays);
        screen();
        bind(1, rays.textures[0], r.uNoise);
        gl.generateMipmap(gl.TEXTURE_2D);

        into(aurora);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        const { shells } = QUALITY[tier];
        const u = use('curtain');
        camera(u, tilt);
        bind(0, curve, u.uCurve);
        bind(1, rays.textures[0], u.uRay);
        bind(2, profile, u.uProfile);
        gl.uniform1fv(u.uLength, curtains.lengths);
        gl.uniform1i(u.uShells, shells);
        gl.uniform1f(u.uGain, look.gain / shells);
        gl.uniform3fv(u.uGreen, look.green);
        gl.uniform3fv(u.uRed, look.red);
        gl.uniform3fv(u.uViolet, look.violet);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, SEGMENTS * shells * curtains.active);
        if (meteor) {
            const m = use('meteor');
            camera(m, tilt);
            gl.uniform3fv(m.uHead, meteor.head);
            gl.uniform3fv(m.uTail, meteor.tail);
            gl.uniform1f(m.uLife, meteor.life);
            gl.uniform1f(m.uWidth, 2 / aurora.height);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        gl.disable(gl.BLEND);
    }

    function drawHalo() {
        const u = use('blur');
        const pass = (from, to, x, y) => {
            into(to);
            bind(0, from.textures[0], u.uImage);
            gl.uniform2f(u.uStep, x / from.width, y / from.height);
            screen();
        };
        pass(aurora, haloSwap, 1.6, 0);
        pass(haloSwap, halo, 0, 1);
        pass(halo, haloSwap, 2.4, 0);
        pass(haloSwap, halo, 0, 2.4);
        gl.bindTexture(gl.TEXTURE_2D, halo.textures[0]);
        gl.generateMipmap(gl.TEXTURE_2D);
    }

    function drawScene({ look, tilt, time, rings }) {
        into(sky);
        const h = use('sky');
        camera(h, tilt);
        bind(2, aurora.textures[0], h.uAurora);
        bind(3, halo.textures[0], h.uGlow);
        gl.uniform3fv(h.uTop, look.top);
        gl.uniform3fv(h.uLow, look.low);
        gl.uniform3fv(h.uDusk, look.dusk);
        screen();

        into(null);
        const u = use('scene');
        camera(u, tilt);
        bind(0, land.textures[0], u.uLand);
        bind(1, land.textures[1], u.uMask);
        bind(2, sky.textures[0], u.uSky);
        bind(3, halo.textures[0], u.uGlow);
        bind(4, noise, u.uNoise);
        gl.uniform1f(u.uSpan, span);
        gl.uniform1f(u.uTime, time);
        gl.uniform1f(u.uWind, look.chop);
        gl.uniform1f(u.uExposure, look.exposure);
        gl.uniform3fv(u.uLow, look.low);
        gl.uniform3fv(u.uMoon, look.moon);
        gl.uniform3fv(u.uAir, look.air);
        gl.uniform4fv(u.uRings, rings);
        screen();

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        const s = use('star');
        camera(s, tilt);
        bind(0, land.textures[0], s.uLand);
        bind(2, sky.textures[0], s.uSky);
        gl.uniform1f(s.uSpan, span);
        gl.uniform1f(s.uTime, time);
        gl.uniform1f(s.uPixel, canvas.height / (canvas.clientHeight || canvas.height));
        gl.uniform1f(s.uStars, look.stars);
        gl.uniform1f(s.uCalm, look.twinkle);
        gl.drawArraysInstanced(gl.POINTS, 0, STARS, 2);
        gl.disable(gl.BLEND);
    }

    build();
    resize();

    return {
        lens,
        resize,
        restore() { build(); resize(); },
        get ready() { return slice >= SLICES; },
        get tier() { return tier; },
        draw(frame) {
            if (gl.isContextLost()) return;
            if (slice < SLICES) return bake();
            drawAurora(frame);
            drawHalo();
            drawScene(frame);
        }
    };
}
