// Editor de IR: camadas, microfone arrastável, equalizador, medição e exportação.

import { BODIES, BODY_DEFAULT, CABS, CAB_DEFAULT, MICS, SPEAKERS } from '../ir/model.js';
import { BANDS, EDIT, FACTORY, MAX_LAYERS, caixa, corpo, layer, project, render, source } from '../ir/project.js';
import { align, average, convolve, deconvolve, makeSweep, match, resample } from '../ir/tools.js';
import { readWav, writeWav } from '../ir/wav.js';
import * as library from '../ir/library.js';
import { LAYER_COLORS, NAMES, createGraph } from './graph.js';
import { $, $$, button, dialog, download, el, field, fill, fold, guard, icon, iconButton, pickFile, pt, segmented, select, slider, slug, toast } from './dom.js';
import { audio, boot, closeInput, decode, on, openInput, send, useIr } from '../audio.js';

const ART = new URL('../assets/ir/', import.meta.url), clone = v => structuredClone(v);
const hz = f => f < 1000 ? `${Math.round(f)} Hz` : `${pt(f / 1000, f < 9995 ? 2 : 1)} kHz`, dB = v => `${v > 0 ? '+' : ''}${pt(v)} dB`, pct = v => `${Math.round(v * 100)}%`;
const names = o => Object.entries(o).map(([id, v]) => [id, v.name]);
const DIST = [0, 100], toDist = t => DIST[1] * Math.pow(t, 2), fromDist = d => Math.sqrt(d / DIST[1]);

export function createIrLab({ root, state, commit, offline }) {
    const cache = new Map();
    let work = clone(FACTORY['4x12-verde']), chosen = 0, saved = null, before = null, comparing = false, current = null, mark = '', band = 1, own = [];
    const rate = () => audio.context?.sampleRate || 48000;

    const canvas = el('canvas', { class: 'graph', role: 'img', 'aria-label': 'Resposta de frequência da IR' });
    const graph = createGraph({ canvas, analyser: () => audio.analyser, changed: (i, value) => { band = i; if (value) quick(); paintBand(); }, done: () => remember() });
    const tabs = el('div', { class: 'layer-tabs', role: 'tablist', 'aria-label': 'Microfones da IR' }), editor = el('div', { class: 'layer-editor' }), bandBox = el('div', { class: 'band-box' }), finish = el('div', { class: 'finish' });
    const chooser = select([], '', v => {
        const [kind, id] = v.split(':'), mine = own.find(o => o.id === id);
        if (kind === 'fabrica') { state().ir = { factory: id }; commit(true); open(FACTORY[id], { factory: id }); } else if (mine) { state().ir = { project: clone(mine.project) }; commit(true); open(mine.project, { id }); }
    }, { 'aria-label': 'Caixa ou IR' });
    const compare = button('Ouvir original', { 'aria-pressed': 'false', title: 'Compara com a IR de antes de editar', onclick: () => { comparing = !comparing; showCompare(); play(); } });
    const power = button('Caixa ligada', { onclick: () => { state().cab.on = !state().cab.on; commit(true); sync(); } });
    const save = button('Salvar', { onclick: () => storing() }, 'check'), erase = iconButton('trash', 'Apagar esta IR', { onclick: guard(async () => { const id = saved.id; await library.removeProject(id); own = own.filter(o => o.id !== id); saved = null; buttons(); chips(); toast('IR apagada deste navegador.'); }) });
    const hint = el('p', { class: 'note' }, 'Arraste os pontos para equalizar.');

    root.append(
        el('div', { class: 'ir-top' }, el('div', { class: 'row grow' }, chooser, erase, save, compare), el('div', { class: 'row' }, power,
            button('Exportar', { onclick: () => exporting() }, 'save'), button('Criar IR', { onclick: () => creating() }, 'plus'))),
        el('div', { class: 'ir-grid' },
            el('section', { class: 'card', 'aria-label': 'Microfones' }, tabs, editor),
            el('section', { class: 'card', 'aria-label': 'Som da caixa' }, canvas, hint,
                fold('eq', 'Equalizador em números', bandBox),
                fold('acabamento', 'Duração, fase e gráficos', el('div', { class: 'row between' }, segmented('Gráfico', [['freq', 'Frequência'], ['tempo', 'Impulso'], ['cascata', 'Cascata']], 'freq', v => { graph.view(v); hint.hidden = v !== 'freq'; }), el('span', { class: 'ir-info' })), finish))));

    function creating() {
        const tool = (name, title, text, act) => el('button', { type: 'button', class: 'tool', onclick: () => { box.close(); act(); } }, icon(name, 24), el('strong', {}, title), el('span', {}, text));
        const box = dialog('Criar uma IR', el('div', { class: 'tools' },
            tool('upload', 'Abrir WAV', 'Use IRs que você já tem. Também dá para soltar o arquivo na tela da caixa.', guard(() => importing())),
            tool('mic', 'Medir uma caixa', 'Toca uma varredura no seu amplificador e grava com o microfone.', capturing),
            tool('target', 'Copiar um timbre', 'Compara com uma gravação sua e cria a IR que falta.', matching)));
    }

    // ——— Cálculo e reprodução ———
    function compute() {
        const fs = rate(), full = render(work, fs, library.files, cache);
        const layers = work.layers.length > 1 ? work.layers.map((l, i) => ({ x: render({ ...project('', [{ ...l, mute: false, solo: false, pan: 0 }]), edit: { ...EDIT, length: 170 } }, fs, library.files, cache).left, color: LAYER_COLORS[i], dim: l.mute })) : [];
        return { ir: full, layers, bands: work.bands, ref: before && mark !== JSON.stringify(before) ? render(before, fs, library.files, cache) : null };
    }
    function play() { if (comparing && before) useIr(render(before, rate(), library.files, cache)); else if (current) useIr(current.ir); }
    function refresh() {
        try { current = compute(); } catch (e) { toast(e.message, 'erro'); return; }
        graph.set(current); play();
        $('.ir-info', root).textContent = work.layers.length ? `${pt(current.ir.left.length / rate() * 1000, 0)} ms · ${current.ir.left.length} amostras${current.ir.right ? ' · estéreo' : ''}` : 'som direto';
    }
    let queued = false;
    const quick = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; refresh(); }); } };
    function remember() {
        const now = JSON.stringify(work);
        if (now === mark) return;
        mark = now; saved = null;
        state().ir = { project: clone(work) }; commit(true); buttons(); chips(); quick();
    }
    const edited = () => !!before && mark !== JSON.stringify(before);
    function showCompare() { compare.setAttribute('aria-pressed', String(comparing)); compare.lastChild.textContent = comparing ? 'Ouvindo original' : 'Ouvir original'; }
    function buttons() {
        compare.hidden = !edited(); save.hidden = !!saved && !edited(); erase.hidden = !saved?.id;
        if (compare.hidden) comparing = false;
        showCompare();
    }

    // Abre uma IR (de fábrica, da biblioteca ou de um timbre salvo).
    function open(next, ref = {}) {
        work = clone(next); before = clone(next); saved = ref; chosen = 0; mark = JSON.stringify(work); comparing = false; band = 1;
        paint();
    }
    function sync() {
        power.lastChild.textContent = state().cab.on ? 'Caixa ligada' : 'Caixa desligada'; power.setAttribute('aria-pressed', String(state().cab.on)); root.classList.toggle('off', !state().cab.on);
    }
    function paint() { layersUi(); paintBand(); finishing(); buttons(); chips(); sync(); refresh(); }

    const GROUPS = [['Guitarra', /x12/], ['Baixo', /8x10|4x10|1x15/], ['Violão', /corpo/], ['Outra', /direto/]];
    function chips() {
        const value = saved?.factory ? `fabrica:${saved.factory}` : saved?.id ? `sua:${saved.id}` : '';
        chooser.fill([...(value ? [] : [['', `${work.name} (${edited() ? 'editada' : 'não salva'})`]]), ...(own.length ? [{ group: 'Suas IRs', items: own.map(o => [`sua:${o.id}`, o.project.name]) }] : []),
            ...GROUPS.map(([group, test]) => ({ group, items: Object.entries(FACTORY).filter(([id]) => test.test(id)).map(([id, p]) => [`fabrica:${id}`, p.name]) }))], value);
    }
    function storing() {
        const name = el('input', { value: Object.values(FACTORY).some(p => p.name === work.name) ? `${work.name} minha` : work.name, maxLength: 40 });
        const box = dialog('Salvar IR', el('form', { onsubmit: guard(async e => {
            e.preventDefault();
            work.name = name.value.trim() || 'Minha IR';
            const same = own.find(o => o.project.name === work.name), item = { id: same?.id || library.newId(), project: clone(work) };
            await library.saveProject(item);
            own = same ? own.map(o => o === same ? item : o) : [...own, item];
            mark = JSON.stringify(work); before = clone(work); saved = { id: item.id }; state().ir = { project: clone(work) }; commit(true);
            buttons(); chips(); quick(); box.close(); toast(`“${work.name}” guardada neste navegador.`);
        }) }, field('Nome', name), el('button', { class: 'btn main', type: 'submit' }, icon('check'), el('span', {}, 'Salvar'))));
        name.select();
    }

    // ——— Camadas ———
    const label = l => l.src.kind === 'caixa' ? MICS[l.src.mic || CAB_DEFAULT.mic].name : l.src.kind === 'corpo' ? BODIES[l.src.body || BODY_DEFAULT.body].name : l.src.name || 'Arquivo';
    function add(l) {
        if (work.layers.length >= MAX_LAYERS) return toast(`O limite é de ${MAX_LAYERS} microfones.`, 'erro');
        work.layers.push(l); chosen = work.layers.length - 1; layersUi(); remember();
    }
    function layersUi() {
        fill(tabs, ...work.layers.map((l, i) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(i === chosen), class: l.mute ? 'muted' : '', style: { '--c': LAYER_COLORS[i] }, onclick: () => { chosen = i; layersUi(); } }, el('b', {}, 'ABCD'[i]), el('span', {}, label(l)))),
            work.layers.length < MAX_LAYERS && el('button', { type: 'button', class: 'add', title: 'Somar outro microfone', 'aria-label': 'Somar outro microfone', onclick: () => { const base = work.layers[chosen]; add(layer(base && base.src.kind !== 'arquivo' ? { ...base.src, mic: base.src.mic === 'fita' ? 'd57' : 'fita' } : caixa({}), { gain: work.layers.length ? -3 : 0 })); } }, icon('plus', 18)));
        const l = work.layers[chosen];
        if (!l) { fill(editor, el('p', { class: 'empty' }, 'Sem caixa: o som sai direto do pré. Toque em + para colocar uma caixa com microfone.')); return; }
        const set = (o, k) => v => { o[k] = v; quick(); }, S = (text, o, k, base, extra = {}) => slider({ label: text, value: o[k] ?? base[k], reset: base[k], input: set(o, k), done: remember, format: pct, ...extra });
        const kind = segmented('Origem', [['caixa', 'Caixa'], ['corpo', 'Violão'], ['arquivo', 'Arquivo']], l.src.kind, guard(async v => {
            if (v === 'arquivo') { const [f] = await pickFile('audio/*,.wav'); if (f) l.src = await reading(f); else { layersUi(); return; } } else l.src = v === 'caixa' ? caixa({}) : corpo({});
            layersUi(); remember();
        }));
        const swap = (k, base) => v => { l.src[k] = v; layersUi(); remember(); };
        let form, more;
        if (l.src.kind === 'caixa') {
            const s = l.src, base = CAB_DEFAULT, get = k => s[k] ?? base[k];
            const sliders = { pos: S('Posição', s, 'pos', base, { format: v => v < .06 ? 'centro' : v > .94 ? 'borda' : pct(v) }), dist: slider({ label: 'Distância', value: fromDist(get('dist')), step: .005, reset: fromDist(base.dist), format: t => `${pt(toDist(t), toDist(t) < 10 ? 1 : 0)} cm`, input: t => { s.dist = toDist(t); quick(); }, done: remember }), angle: S('Ângulo', s, 'angle', base, { max: 60, step: 1, format: v => `${v}°` }) };
            form = [placing(s, sliders), el('div', { class: 'fields' }, field('Caixa', select(names(CABS), get('cab'), v => { s.cab = v; s.speaker = CABS[v].speaker; layersUi(); remember(); })), field('Microfone', select(names(MICS), get('mic'), swap('mic'))))];
            more = [el('div', { class: 'fields' }, field('Falante', select(names(SPEAKERS), get('speaker'), swap('speaker'))), field('Traseira', select([['0', 'Fechada'], ['1', 'Aberta']], get('open') ? '1' : '0', v => { s.open = v === '1'; remember(); }))),
                el('div', { class: 'sliders' }, sliders.pos, sliders.dist, sliders.angle, S('Sala', s, 'room', base), S('Tamanho da sala', s, 'size', base), S('Peso da caixa', s, 'thump', base), S('Uso do falante', s, 'age', base, { format: v => v < .1 ? 'novo' : v > .8 ? 'surrado' : pct(v) }))];
        } else if (l.src.kind === 'corpo') {
            const s = l.src, base = BODY_DEFAULT;
            form = [el('div', { class: 'body-pick' }, Object.entries(BODIES).map(([id, b]) => el('button', { type: 'button', 'aria-pressed': String((s.body ?? base.body) === id), onclick: () => { s.body = id; layersUi(); remember(); } }, el('img', { src: new URL(`corpo-${id}.webp`, ART).href, alt: '', loading: 'lazy' }), b.name))),
                el('div', { class: 'sliders' }, S('Corpo', s, 'amount', base), S('Sala', s, 'room', base))];
            more = [field('Microfone', select(names(MICS), s.mic ?? base.mic, swap('mic'))),
                el('div', { class: 'sliders' }, S('Tira o rastilho', s, 'piezo', base), S('Ar', s, 'air', base), S('Tamanho da sala', s, 'size', base))];
        } else form = [el('div', { class: 'file-card' }, icon('wave', 26), el('div', {}, el('strong', {}, l.src.name), el('small', {}, library.files.has(l.src.id) ? `${library.files.get(l.src.id).fs / 1000} kHz · ${library.files.get(l.src.id).channels.length > 1 ? 'estéreo' : 'mono'}`.replace('.', ',') : 'não encontrado neste navegador')), button('Trocar', { onclick: guard(async () => { const [f] = await pickFile('audio/*,.wav'); if (f) { l.src = await reading(f); layersUi(); remember(); } }) }))];
        const flag = (k, text) => button(text, { 'aria-pressed': String(!!l[k]), onclick: () => { l[k] = !l[k]; layersUi(); remember(); } }), many = work.layers.length > 1;
        fill(editor, ...form, fold('microfone', 'Mais ajustes', el('div', { class: 'field' }, el('span', {}, 'Origem do som'), kind), ...(more || []), el('h3', { class: 'sub' }, 'Mistura'), el('div', { class: 'sliders' },
            slider({ label: 'Volume', value: l.gain, min: -30, max: 12, step: .5, reset: 0, format: dB, input: set(l, 'gain'), done: remember }), slider({ label: 'Lado', value: l.pan, min: -1, reset: 0, format: v => Math.abs(v) < .02 ? 'centro' : `${Math.round(Math.abs(v) * 100)} ${v < 0 ? 'E' : 'D'}`, input: set(l, 'pan'), done: remember }), slider({ label: 'Atraso', value: l.delay, max: 20, step: .01, reset: 0, format: v => `${pt(v, 2)} ms`, input: set(l, 'delay'), done: remember })),
            el('div', { class: 'row' }, flag('invert', 'Ø Inverter'), many && flag('solo', 'Solo'), many && flag('mute', 'Mudo'), many && button('Alinhar fase', { title: 'Alinha esta camada com a primeira que soa', onclick: aligning }, 'swap'), iconButton('copy', 'Duplicar', { disabled: work.layers.length >= MAX_LAYERS, onclick: () => add(clone(l)) }), iconButton('trash', 'Remover', { onclick: () => { work.layers.splice(chosen, 1); chosen = Math.max(0, chosen - 1); layersUi(); remember(); } }))));
    }
    function aligning() {
        const l = work.layers[chosen], base = work.layers.find(x => x !== l && !x.mute); if (!base) return;
        const fs = rate(), one = s => source(s, fs, library.files)[0], { shift, invert } = align(one(base.src), one(l.src), Math.round(fs * .012));
        let ms = base.delay + shift / fs * 1000;
        if (ms < 0) { base.delay -= ms; ms = 0; }
        l.delay = Math.round(ms * 100) / 100; l.invert = invert !== base.invert; layersUi(); remember(); toast(`Alinhada: ${pt(l.delay, 2)} ms${l.invert ? ', polaridade invertida' : ''}.`);
    }

    // Falante em corte com o microfone na mão: posição, distância e ângulo num só gesto.
    function placing(s, sliders) {
        const get = k => s[k] ?? CAB_DEFAULT[k], bass = /baixo|neo/.test(get('speaker')), mic = el('div', { class: 'mic', tabIndex: 0, role: 'group', 'aria-label': 'Microfone. Setas movem, Q e E giram.' }, el('img', { src: new URL(`mic-${get('mic')}.webp`, ART).href, alt: '', draggable: false }));
        const turn = el('button', { type: 'button', class: 'turn', 'aria-label': 'Girar microfone' }, icon('reset', 16)), box = el('div', { class: 'placing' }, el('img', { class: 'cone', src: new URL(`falante-${bass ? 'baixo' : 'guitarra'}.webp`, ART).href, alt: 'Falante em corte, visto de cima', draggable: false }), el('i', { class: 'beam' }), mic, turn);
        let side = 1;
        const put = () => { box.style.setProperty('--pos', get('pos') * side); box.style.setProperty('--dist', fromDist(get('dist'))); box.style.setProperty('--angle', `${get('angle') * side}deg`); };
        for (const [k, node] of Object.entries(sliders)) $('input', node).addEventListener('input', put, { capture: false });
        const update = () => { put(); sliders.pos.set(get('pos')); sliders.dist.set(fromDist(get('dist'))); sliders.angle.set(get('angle')); quick(); };
        const dragging = (node, act) => {
            let on = null;
            node.addEventListener('pointerdown', e => { e.preventDefault(); node.setPointerCapture(e.pointerId); const r = box.getBoundingClientRect(); on = { r, x: e.clientX, y: e.clientY, pos: get('pos') * side, dist: fromDist(get('dist')), angle: get('angle') }; });
            node.addEventListener('pointermove', e => { if (on) { act(e, on); update(); } });
            const stop = () => { if (on) { on = null; remember(); } };
            node.addEventListener('pointerup', stop); node.addEventListener('pointercancel', stop);
        };
        dragging(mic, (e, o) => { const p = Math.max(-1, Math.min(1, o.pos + (e.clientY - o.y) / (o.r.height * .36))); side = p < 0 ? -1 : 1; s.pos = Math.abs(p); s.dist = toDist(Math.max(.05, Math.min(1, o.dist + (e.clientX - o.x) / (o.r.width * .42)))); });
        dragging(turn, (e, o) => { s.angle = Math.round(Math.max(0, Math.min(60, o.angle + (e.clientY - o.y) * .6))); });
        mic.addEventListener('keydown', e => {
            const m = { ArrowUp: ['pos', -.05], ArrowDown: ['pos', .05], ArrowLeft: ['dist', -.03], ArrowRight: ['dist', .03], q: ['angle', -5], e: ['angle', 5] }[e.key]; if (!m) return;
            e.preventDefault(); e.stopPropagation();
            if (m[0] === 'dist') s.dist = toDist(Math.max(.05, Math.min(1, fromDist(get('dist')) + m[1]))); else s[m[0]] = Math.max(0, Math.min(m[0] === 'angle' ? 60 : 1, get(m[0]) + m[1]));
            update(); remember();
        });
        put();
        return box;
    }

    // ——— Equalizador e acabamento ———
    function paintBand() {
        const b = work.bands[band], cut = b.type === 'hp' || b.type === 'lp', S = (text, k, o) => slider({ label: text, input: v => { b[k] = o.to ? o.to(v) : v; b.on = true; toggle.setAttribute('aria-pressed', 'true'); graph.pick(band); quick(); }, done: remember, ...o });
        const toggle = button(`${band + 1}. ${NAMES[band]}`, { 'aria-pressed': String(b.on), title: 'Ligar ou desligar esta banda', onclick: () => { b.on = !b.on; paintBand(); remember(); } });
        fill(bandBox, el('div', { class: 'row' }, ...work.bands.map((x, i) => el('button', { type: 'button', class: `dot ${x.on && (Math.abs(x.gain) > .05 || i === 0 || i === 5) ? 'on' : ''}`, 'aria-pressed': String(i === band), 'aria-label': `Banda ${i + 1}: ${NAMES[i]}`, onclick: () => { band = i; graph.pick(i); paintBand(); } }, i + 1)), toggle, iconButton('reset', 'Zerar equalizador', { onclick: () => { work.bands = clone(BANDS); paintBand(); remember(); } })),
            el('div', { class: 'sliders' }, S('Frequência', 'freq', { value: Math.log(b.freq / 25) / Math.log(720), step: .002, reset: Math.log(BANDS[band].freq / 25) / Math.log(720), to: t => Math.round(25 * Math.pow(720, t)), format: t => hz(25 * Math.pow(720, t)) }), !cut && S('Ganho', 'gain', { value: b.gain, min: -18, max: 18, step: .5, reset: 0, format: dB }), S('Largura (Q)', 'q', { value: b.q, min: .3, max: 8, step: .05, reset: BANDS[band].q, format: v => pt(v, 2) })));
    }
    function finishing() {
        const e = work.edit, S = (text, k, o) => slider({ label: text, value: e[k], reset: EDIT[k], input: v => { e[k] = v; quick(); }, done: remember, ...o });
        fill(finish, el('h3', { class: 'sub' }, 'Acabamento'), el('div', { class: 'sliders' },
            S('Corte no início', 'start', { max: 5, step: .02, format: v => `${pt(v, 2)} ms` }), S('Duração', 'length', { min: 5, max: 170, step: 1, format: v => `${v} ms` }), S('Fade no fim', 'fade', { min: .03, max: 1, format: pct }), S('Tamanho do gabinete', 'size', { min: 70, max: 140, step: 1, format: v => `${v}%` }), S('Suavizar', 'smooth', { max: 1, step: .02, format: v => v < .01 ? 'não' : `${pt(v, 2)} oit.` }), S('Volume da IR', 'gain', { min: -12, max: 12, step: .5, format: dB })),
            el('div', { class: 'row' }, button('Fase mínima', { 'aria-pressed': String(e.minimum), title: 'Mesmo timbre, sem atraso no começo. Facilita misturar IRs de origens diferentes.', onclick: ev => { e.minimum = !e.minimum; ev.currentTarget.setAttribute('aria-pressed', String(e.minimum)); remember(); } })));
    }

    // ——— Arquivos ———
    async function reading(file) {
        let fs, channels;
        try { ({ fs, channels } = readWav(await file.arrayBuffer())); } catch { const b = await decode(file); fs = b.sampleRate; channels = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)); }
        if (channels[0].length > fs * 6) throw new Error('Esse áudio é longo demais para uma IR. Para copiar o timbre dele, use “Copiar um timbre”.');
        const kept = await library.addFile(file.name.replace(/\.\w+$/, ''), fs, channels.map(c => c.slice(0, Math.round(fs * 1))));
        return { kind: 'arquivo', id: kept.id, name: kept.name };
    }
    async function importing(list) {
        const all = list || await pickFile('audio/*,.wav', true); if (!all.length) return;
        const srcs = []; for (const f of all.slice(0, MAX_LAYERS)) srcs.push(await reading(f));
        const p = project(srcs[0].name.slice(0, 40), srcs.map(s => layer(s)), { length: 170, fade: .2 });
        state().ir = { project: clone(p) }; commit(true); open(p); toast(srcs.length > 1 ? `${srcs.length} IRs abertas em camadas.` : 'IR aberta.');
    }
    root.addEventListener('dragover', e => { if ([...e.dataTransfer.items].some(i => i.kind === 'file')) { e.preventDefault(); root.classList.add('dropping'); } });
    root.addEventListener('dragleave', e => { if (!root.contains(e.relatedTarget)) root.classList.remove('dropping'); });
    root.addEventListener('drop', guard(async e => { e.preventDefault(); root.classList.remove('dropping'); await importing([...e.dataTransfer.files]); }));

    function exporting() {
        if (!work.layers.length) return toast('Não há IR para exportar: a caixa está vazia.', 'erro');
        const o = { fs: 48000, bits: 24, size: 2048, peak: true }, opt = (list, k) => select(list, String(o[k]), v => { o[k] = +v; });
        const box = dialog('Exportar IR', el('div', {}, el('p', {}, 'WAV pronto para pedaleiras, plugins e carregadores de IR.'), el('div', { class: 'fields' },
            field('Taxa', opt([['44100', '44,1 kHz'], ['48000', '48 kHz'], ['88200', '88,2 kHz'], ['96000', '96 kHz']], 'fs')), field('Resolução', opt([['16', '16 bits'], ['24', '24 bits'], ['32', '32 bits float']], 'bits')),
            field('Tamanho', opt([['512', '512 amostras'], ['1024', '1024 amostras'], ['2048', '2048 amostras'], ['4096', '4096 amostras'], ['8192', '8192 amostras'], ['0', 'Duração do editor']], 'size'))),
            button('Baixar WAV', { class: 'btn main', onclick: guard(async () => {
                const p = clone(work); if (o.size) p.edit.length = Math.min(p.edit.length, o.size / o.fs * 1000);
                const { left, right } = render(p, o.fs, library.files), all = right ? [left, right] : [left]; let top = 0;
                for (const c of all) for (const v of c) top = Math.max(top, Math.abs(v));
                const out = all.map(c => { const x = new Float32Array(o.size || c.length); for (let i = 0; i < Math.min(x.length, c.length); i++) x[i] = c[i] * .97 / top; return x; });
                download(new Blob([writeWav(out, o.fs, o.bits)], { type: 'audio/wav' }), `${slug(work.name)}-${o.fs / 1000}k-${o.bits}bit.wav`); box.close(); toast('IR exportada.');
            }) }, 'save')));
    }

    // ——— Medição por varredura ———
    function finishMeasure(take, sweep, fs) {
        const { ir, quality } = deconvolve(take, sweep, fs, Math.round(fs * .17));
        return { ir, quality, note: quality > 45 ? 'Captura limpa.' : quality > 28 ? 'Dá para usar. Um volume um pouco maior deixaria menos ruído.' : 'Muito ruído. Aumente o volume, aproxime o microfone e meça de novo.' };
    }
    async function useMeasured(ir, fs, title) { const f = await library.addFile(title, fs, [ir]); const p = project(title, [layer({ kind: 'arquivo', id: f.id, name: title })], { length: 120 }); state().ir = { project: clone(p) }; commit(true); open(p); }
    function capturing() {
        const status = el('p', { class: 'note', role: 'status' }, ''), SECONDS = 6;
        const go = button('Medir agora', { class: 'btn main', onclick: guard(async () => {
            go.disabled = true;
            try {
                await boot(); await openInput(); const fs = rate(), sweep = makeSweep(fs, SECONDS).map(v => v * .7);
                status.textContent = 'Medindo. Fique em silêncio por alguns segundos…';
                const take = await new Promise(done => { once = done; send({ type: 'sweep', data: sweep, tail: fs, channel: 0 }); });
                const r = finishMeasure(take, sweep, fs); status.textContent = `${r.note} Pico ${pt(r.quality, 0)} dB acima do ruído.`;
                if (r.quality > 15) { await useMeasured(r.ir, fs, 'Minha caixa'); toast('Caixa medida e aberta no editor.'); }
            } catch (e) { status.textContent = e.message; } finally { closeInput(); send({ type: 'live', on: false, channel: 0, gain: 0, hum: 0 }); go.disabled = false; state().live = false; }
        }) }, 'mic');
        dialog('Medir uma caixa', el('div', {}, el('ol', { class: 'steps' }, el('li', {}, 'Ligue a saída do computador na entrada de potência do amplificador (return do loop), com volume baixo.'), el('li', {}, 'Ponha o microfone na frente do falante e escolha a entrada dele no sistema.'), el('li', {}, 'Comece baixo: a varredura vai de 25 Hz a 20 kHz e é alta.')), go, status,
            el('h3', { class: 'sub' }, 'Ou meça com outro programa'), el('p', {}, 'Baixe a varredura, toque-a na caixa pelo seu gravador e traga de volta o que o microfone captou.'), el('div', { class: 'row' },
                button('Baixar varredura', { onclick: () => download(new Blob([writeWav([makeSweep(48000, SECONDS)], 48000, 24)], { type: 'audio/wav' }), 'varredura-48k.wav') }, 'save'),
                button('Abrir gravação', { onclick: guard(async () => { const [f] = await pickFile('audio/*,.wav'); if (!f) return; const b = await decode(f), x = resample(b.getChannelData(0), 48000 / b.sampleRate), r = finishMeasure(x, makeSweep(48000, SECONDS), 48000); status.textContent = `${r.note} Pico ${pt(r.quality, 0)} dB acima do ruído.`; if (r.quality > 15) await useMeasured(r.ir, 48000, 'Minha caixa'); }) }, 'upload'))));
    }
    let once = null; on('varredura', m => { once?.(m.take); once = null; });

    // ——— Casamento de timbre ———
    function matching() {
        const o = { amount: 1, detail: 1 / 3, use: 'atual' }, status = el('p', { class: 'note', role: 'status' }, 'Quanto mais isolado o instrumento, melhor. Bateria e voz entram na conta e estragam o resultado.');
        let ref = null; const pickRef = button('Escolher gravação de referência', { onclick: guard(async () => { const [f] = await pickFile('audio/*'); if (!f) return; const b = await decode(f), x = new Float32Array(b.length); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += d[i] / b.numberOfChannels; } ref = { x, fs: b.sampleRate, name: f.name.replace(/\.\w+$/, '') }; pickRef.lastChild.textContent = f.name; go.disabled = false; }) }, 'upload');
        const go = button('Criar IR', { class: 'btn main', disabled: true, onclick: guard(async () => {
            go.disabled = true; status.textContent = 'Tocando a frase no seu timbre e comparando…'; await new Promise(r => setTimeout(r, 60));
            try {
                const fs = rate(), dry = await offline(7), target = Math.abs(ref.fs - fs) > 1 ? resample(ref.x.subarray(0, ref.fs * 40), fs / ref.fs) : ref.x.subarray(0, fs * 60);
                const ir = match(average(dry), average(target), fs, { amount: o.amount, octave: o.detail, limit: 20 });
                await useMeasured(ir.slice(0, Math.round(fs * .1)), fs, `Timbre de ${ref.name}`.slice(0, 40)); box.close(); toast('IR criada a partir da gravação.');
            } catch (e) { status.textContent = e.message; } finally { go.disabled = false; }
        }) }, 'target');
        const box = dialog('Copiar um timbre', el('div', {}, el('p', {}, 'O lab toca a frase escolhida com seus pedais e amplificador, sem caixa, mede a diferença para a gravação e transforma essa diferença numa IR.'), pickRef, el('div', { class: 'sliders' }, slider({ label: 'Intensidade', value: 1, reset: 1, format: pct, input: v => { o.amount = v; } }), slider({ label: 'Detalhe', value: .33, min: .08, max: 1, reset: .33, format: v => `${pt(v, 2)} oit.`, input: v => { o.detail = v; } })), go, status));
    }

    return {
        // Ao desfazer dentro da mesma IR, a original continua valendo para a comparação.
        load(ir, same) {
            const base = same && ir.project?.name === work.name ? before : null;
            open(ir.project || FACTORY[ir.factory] || FACTORY['4x12-verde'], ir.factory ? { factory: ir.factory } : null);
            if (base) { before = base; buttons(); refresh(); }
        },
        async start() { await library.loadFiles().catch(() => { }); own = await library.projects().catch(() => []); const mine = saved ? null : own.find(o => JSON.stringify(o.project) === mark); if (mine) saved = { id: mine.id }; buttons(); chips(); if (work.layers.some(l => l.src.kind === 'arquivo')) refresh(); },
        refresh, sync, visible: graph.visible
    };
}
