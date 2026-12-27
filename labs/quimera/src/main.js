/**
 * Quimera — ateliê 3D de mix-and-match.
 * Interface, câmera e persistência (hash + localStorage).
 *
 * Interface: cinco abas (Kits, Cabeça, Corpo, Acessório, Salvos). Cada aba é uma lista de
 * combinações prontas para aplicar (`options()`): tocar numa miniatura, usar as setas ou tocar
 * no personagem percorrem a mesma lista. O painel funciona desde o primeiro quadro; o 3D chega
 * depois e veste a combinação que já estiver escolhida.
 *
 * Enquadramento: o canvas ocupa só a área livre da tela. A aba Cabeça aproxima do busto; as
 * outras mostram o corpo inteiro. O cabeçalho e a legenda descontam altura útil:
 *   distância = (altura enquadrada / 2) / tan(fov/2) / (altura útil / altura do canvas)
 *
 * Plataforma: gira devagar no corpo inteiro, para 6 s depois de cada arraste e fica parada no
 * busto e com movimento reduzido.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { KITS, KIT_BY_ID, STORAGE_KEY, wrapIndex, randomIds, mixTitle, parseHash, toHash } from './config.js?v=5';
import { StudioAudio } from './audio.js?v=83';

const $ = (sel) => document.querySelector(sel);
const QUERY = new URLSearchParams(location.search);
const DEBUG = QUERY.has('debug');   // ?debug=1 expõe window.__lab; ?tier=low|medium|high força a qualidade
const PREFS_KEY = 'quimera-prefs-v1';
const SAVED_KEY = 'quimera-collection-v1';
const THUMBS_KEY = 'quimera-thumbs-v1';
const MAX_SAVED = 24;
const HISTORY_MAX = 40;
const LOAD_TIMEOUT = 6000;          // ms: passado o prazo, abre com as texturas que chegaram
const WARMUP_TIMEOUT = 8000;        // ms: compilação de shaders; depois disso compila sob demanda
const DRAG_REST = 6;                // s sem giro automático depois de arrastar
const PHOTO = [1080, 1350];
const ORIGINAL = { head: 'pirate', body: 'sailor', accessory: 'astronaut' };
const SLOTS = ['head', 'body', 'accessory'];
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Tira com as 14 miniaturas da aba, na ordem de KITS (gerada por thumbs.js). */
const sheet = (tab) => new URL(`../assets/pecas-${tab}.webp?v=1`, import.meta.url).href;
const same = (a, b) => toHash(a) === toHash(b);
const withTimeout = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => setTimeout(r, ms))]);

function read(key) {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch {
        return null;
    }
}
function write(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch {
        return false;
    }
}

class Quimera {
    constructor() {
        this.canvas = $('#scene');
        this.audio = new StudioAudio();
        this.audio.enabled = !read(PREFS_KEY)?.muted;
        this.ids = parseHash(location.hash) || this._stored() || { ...ORIGINAL };
        this.history = [];
        const saved = read(SAVED_KEY);
        this.saved = (Array.isArray(saved) ? saved : []).map(parseHash).filter(Boolean).slice(0, MAX_SAVED);
        this.savedThumbs = read(THUMBS_KEY) || {};
        this.tab = 'kit';
        this.pointer = new THREE.Vector2();
        this.pointerSeen = -10;
        this.yawTarget = 0;
        this.yawHold = 0;
        this.rest = 0;
        this.refit = 0;
        this.fit = { dist: 6, y: 1.1 };
        this._off = new THREE.Vector3();
        this._look = new THREE.Vector3();
        this._ui();
        this._keys();
    }

    _stored() {
        const s = read(STORAGE_KEY);
        return s && SLOTS.every((k) => KIT_BY_ID[s[k]]) ? s : null;
    }

    // ---------------------------------------------------------------- 3D

    async start() {
        try {
            await this._boot();
        } catch (err) {
            console.error('[quimera] falha ao iniciar', err);
            this._fail('Não deu para montar o ateliê neste aparelho.');
        }
    }

    _fail(msg) {
        $('#loadingText').textContent = msg;
        $('#loading').classList.add('is-failed');
        const btn = $('#reloadBtn');
        btn.hidden = false;
        btn.onclick = () => location.reload();
    }

    async _boot() {
        const [{ Character }, { createStudio, PLINTH_TOP }, { setSculptTier }, { preload }] = await Promise.all([
            import('./character.js?v=83'), import('./studio.js?v=83'), import('./sculpt.js'), import('../../shared/gfx/assets.js')
        ]);
        // o gerente conta os downloads: o palco abre quando chega o que a combinação inicial usa
        const manager = new THREE.LoadingManager();
        const idle = new Promise((resolve) => { manager.onLoad = resolve; });
        const theme = window.LabTheme?.current() || 'dark';
        const studio = createStudio({ canvas: this.canvas, theme, tier: QUERY.get('tier') || 'auto', loadingManager: manager });
        if (!studio) {
            this._fail('Seu navegador não liberou o 3D (WebGL). Tente outro navegador ou recarregue.');
            return;
        }
        this.studio = studio;
        this.stage = studio.stage;
        this.plinth = PLINTH_TOP;
        setSculptTier(this.stage.tier);
        window.LabTheme?.onChange((t) => studio.setTheme(t));

        this.camera = this.stage.camera;
        this.camera.position.set(1.4, 1.5, 5.6);
        this.controls = new OrbitControls(this.camera, this.canvas);
        Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minPolarAngle: 0.75, maxPolarAngle: 1.6 });
        this.controls.target.set(0, 1.1, 0);
        // o gesto da pessoa sempre tem prioridade sobre a apresentação da peça
        this.controls.addEventListener('start', () => {
            this.yawHold = 0;
            this.refit = 0;
            this.character.spin = 0;
            this.rest = Infinity;
        });
        this.controls.addEventListener('end', () => { this.rest = DRAG_REST; });

        const character = new Character({
            parent: studio.turntable, detail: this.stage.tier === 'low' ? 1 : 2,
            onBurst: (x, y, z, r, n) => studio.burst(x, y, z, r, n)
        });
        character.root.position.y = PLINTH_TOP;
        character.setMix(this.ids, { instant: true });
        this.character = character;
        this._present(true);
        this.layout(true);
        this._canvasEvents();
        await withTimeout(idle, LOAD_TIMEOUT);
        await withTimeout(this.stage.warmup(), WARMUP_TIMEOUT);
        let failed = false;
        this.stage.start((dt, t) => {
            // um erro num quadro não pode congelar o ateliê: registra uma vez e segue
            try {
                this.update(dt, t);
            } catch (err) {
                if (!failed) console.error('[quimera] erro no quadro', err);
                failed = true;
            }
        });
        $('#loading').classList.add('is-done');
        // com o personagem na tela, busca o enfeite do fundo e o que as outras peças usam
        studio.loadDial();
        for (const tab of ['kit', ...SLOTS]) new Image().src = sheet(tab);
        preload({ textures: ['brown_leather', 'rusty_metal_02', 'fabric_pattern_07', 'denim_fabric', 'dark_wooden_planks'] });
        // espada, escudo, machado e lanterna somam 1,5 MB: só para quem abre a aba Acessório
        this.loadProps = () => {
            this.loadProps = null;
            preload({ models: ['kite_shield', 'antique_estoc', 'wooden_axe', 'wooden_lantern_01'] });
        };
        if (this.tab === 'accessory') this.loadProps();
        if (DEBUG) window.__lab = this;
    }

    _canvasEvents() {
        // depois do observador do palco, que já ajustou o tamanho do desenho
        new ResizeObserver(() => this.layout(true)).observe(this.canvas);
        let down = null;
        this.canvas.addEventListener('pointerdown', (e) => {
            down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
        });
        this.canvas.addEventListener('pointercancel', () => { down = null; });
        this.canvas.addEventListener('pointerup', (e) => {
            if (!down) return;
            const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
            const held = performance.now() - down.t;
            down = null;
            if (moved < 8 && held < 400) this._pick(e);
        });
        this.canvas.addEventListener('wheel', () => { this.refit = 0; }, { passive: true });
        window.addEventListener('pointermove', (e) => {
            if (e.pointerType === 'touch') return;
            this._ndc(e);
            this.pointerSeen = performance.now() / 1000;
        });
        this.raycaster = new THREE.Raycaster();
    }

    _ndc(e) {
        const r = this.canvas.getBoundingClientRect();
        this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    }

    /** Toque no personagem: abre a aba da parte tocada; se já está aberta, passa para a próxima peça. */
    _pick(e) {
        this._ndc(e);
        this.raycaster.setFromCamera(this.pointer, this.camera);
        for (const hit of this.raycaster.intersectObject(this.character.root, true)) {
            const slot = this.character.slotOf(hit);
            if (!slot) continue;
            if (this.tab === slot) this.step(1);
            else this.setTab(slot);
            return;
        }
    }

    /** Distância e altura da câmera para caber na área útil do canvas. */
    layout(snap) {
        if (!this.character) return;
        const W = this.canvas.clientWidth;
        const H = this.canvas.clientHeight;
        if (W < 2 || H < 2) return;
        const bare = document.body.classList.contains('ui-hidden');
        const top = bare ? 0 : Math.min(58, H * 0.14);
        const bottom = bare ? 0 : Math.min(46, H * 0.1);
        const { lo, hi, wide } = this._frame();
        const tan = Math.tan((this.camera.fov * Math.PI) / 360);
        this.fit.dist = Math.max((hi - lo) / 2 / tan / ((H - top - bottom) / H), wide / 2 / tan / (W / H));
        this.fit.y = (lo + hi) / 2;
        this.controls.minDistance = this.fit.dist * 0.45;
        this.controls.maxDistance = this.fit.dist * 1.5;
        this.camera.setViewOffset(W, H, 0, (bottom - top) / 2, W, H);
        this.refit = snap ? 0 : 1.4;
        if (snap) this._moveCamera(1);
    }

    /** Faixa vertical (m) e largura mínima do enquadramento atual. */
    _frame(bust = this.tab === 'head') {
        const { top, eyeHeight } = this.character;
        const hi = this.plinth + top + 0.06;
        return bust ? { lo: this.plinth + eyeHeight - 0.34, hi, wide: 0.72 } : { lo: 0.02, hi, wide: 1.36 };
    }

    _moveCamera(k) {
        const { target } = this.controls;
        const off = this._off.copy(this.camera.position).sub(target);
        target.y += (this.fit.y - target.y) * k;
        off.setLength(off.length() + (this.fit.dist - off.length()) * k);
        this.camera.position.copy(target).add(off);
    }

    /**
     * Vira a plataforma para mostrar o que mudou, a partir de onde a câmera está: 3/4 de frente
     * (0,45 rad) ou, para mochila, jato e katana, 3/4 de costas (2,35 rad).
     */
    _present(snap) {
        const cam = this.camera.position;
        const back = this.tab === 'accessory' && this.character.fig.view === 'back';
        this.yawTarget = Math.atan2(cam.x, cam.z) + (back ? 2.35 : this.tab === 'head' ? -0.3 : -0.45);
        this.yawHold = 2.4;
        this.rest = 0;
        if (snap) this.studio.turntable.rotation.y = this.yawTarget;
    }

    update(dt, t) {
        const c = this.character;
        const table = this.studio.turntable.rotation;
        const bust = this.tab === 'head';
        if (this.yawHold > 0) {
            if (!bust) this.yawHold -= dt;
            const d = Math.atan2(Math.sin(this.yawTarget - table.y), Math.cos(this.yawTarget - table.y));
            table.y += d * (1 - Math.exp(-5 * dt));
        } else {
            this.rest -= dt;
            const auto = !REDUCED_MOTION && !bust && this.rest <= 0 ? 0.24 : 0;
            table.y += (auto + c.spin) * dt;
        }
        if (this.refit > 0) {
            this.refit -= dt;
            this._moveCamera(1 - Math.exp(-5 * dt));
        }
        this.controls.update();

        // olhar: segue o cursor por 4 s depois do último movimento; senão, a câmera
        if (performance.now() / 1000 - this.pointerSeen < 4) {
            this.raycaster.setFromCamera(this.pointer, this.camera);
            this._look.copy(this.raycaster.ray.origin).addScaledVector(this.raycaster.ray.direction, this.fit.dist * 0.72);
        } else this._look.copy(this.camera.position);
        c.lookAt(this._look);
        c.update(dt, t);
        this.studio.update(dt, t, !REDUCED_MOTION);
        this.studio.setFocus(this.camera.position.distanceTo(this.controls.target));
    }

    // ---------------------------------------------------------------- combinação

    /** Combinações da aba aberta, na ordem das miniaturas. */
    options() {
        if (this.tab === 'saved') return this.saved;
        if (this.tab === 'kit') return KITS.map(({ id }) => ({ head: id, body: id, accessory: id }));
        return KITS.map(({ id }) => ({ ...this.ids, [this.tab]: id }));
    }

    apply(ids, { record = true } = {}) {
        if (same(ids, this.ids)) return;
        if (record) {
            this.history.push(this.ids);
            if (this.history.length > HISTORY_MAX) this.history.shift();
        }
        this.ids = { ...ids };
        history.replaceState(null, '', `#${toHash(ids)}`);
        write(STORAGE_KEY, this.ids);
        this.sync();
        this.audio.resume();
        this.audio.pluck(Math.max(0, SLOTS.indexOf(this.tab)));
        if (!this.character) return;
        this.character.setMix(this.ids);
        this._present(false);
        this.layout(false);
    }

    step(dir) {
        const list = this.options();
        if (!list.length) return;
        const i = list.findIndex((o) => same(o, this.ids));
        this.apply(list[i < 0 ? (dir > 0 ? 0 : list.length - 1) : wrapIndex(i + dir, list.length)]);
    }

    surprise() {
        let ids = randomIds();
        while (same(ids, this.ids)) ids = randomIds();
        if (this.tab === 'saved') this.setTab('kit');
        this.apply(ids);
    }

    undo() {
        const prev = this.history.pop();
        if (prev) this.apply(prev, { record: false });
    }

    toggleSaved() {
        const i = this.saved.findIndex((o) => same(o, this.ids));
        const id = toHash(this.ids);
        if (i >= 0) {
            this.saved.splice(i, 1);
            delete this.savedThumbs[id];
            this.toast('Removida dos salvos');
        } else {
            if (this.saved.length >= MAX_SAVED) {
                this.toast(`Limite de ${MAX_SAVED} salvos. Remova um para guardar outro.`);
                return;
            }
            this.saved.unshift({ ...this.ids });
            if (this.character) this.savedThumbs[id] = this._thumb();
            this.toast('Guardada em Salvos');
        }
        const ok = write(SAVED_KEY, this.saved.map(toHash));
        write(THUMBS_KEY, this.savedThumbs);
        if (!ok) this.toast('Guardada só até fechar a página');
        if (this.tab === 'saved') this._tiles();
        this.sync();
    }

    // ---------------------------------------------------------------- interface

    _ui() {
        document.querySelectorAll('[data-tab]').forEach((btn) => btn.addEventListener('click', () => this.setTab(btn.dataset.tab)));
        $('#tiles').addEventListener('click', (e) => {
            const tile = e.target.closest('.tile');
            if (tile) this.apply(this.options()[tile.dataset.i]);
        });
        const on = (id, fn) => $(id).addEventListener('click', () => fn.call(this));
        on('#randomBtn', this.surprise);
        on('#undoBtn', this.undo);
        on('#saveBtn', this.toggleSaved);
        on('#photoBtn', this.photo);
        on('#shareBtn', this.share);
        on('#muteBtn', this.toggleMute);

        window.addEventListener('hashchange', () => {
            const ids = parseHash(location.hash);
            if (ids) this.apply(ids);
        });
        document.addEventListener('visibilitychange', () => this.audio.setSuspended(document.hidden));
        const wake = () => this.audio.resume();
        window.addEventListener('pointerdown', wake, { once: true });
        window.addEventListener('keydown', wake, { once: true });
        this.setTab(this.tab);
    }

    setTab(tab) {
        this.tab = tab;
        document.querySelectorAll('[data-tab]').forEach((btn) => {
            const open = btn.dataset.tab === tab;
            btn.setAttribute('aria-selected', String(open));
            btn.tabIndex = open ? 0 : -1;
        });
        $('#tiles').setAttribute('aria-labelledby', `tab-${tab}`);
        this._tiles();
        this.sync();
        if (tab === 'accessory') this.loadProps?.();
        if (!this.character) return;
        this._present(false);
        this.layout(false);
    }

    _tiles() {
        const saved = this.tab === 'saved';
        const box = document.createElement('div');
        if (saved && !this.saved.length) {
            box.className = 'empty';
            box.textContent = 'Nada guardado ainda. Toque no coração para salvar a combinação atual.';
        } else {
            box.setAttribute('role', 'radiogroup');
            box.setAttribute('aria-labelledby', `tab-${this.tab}`);
            box.style.setProperty('--sheet', `url(${sheet(saved ? 'head' : this.tab)})`);
        }
        this.options().forEach((ids, i) => {
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'tile';
            tile.dataset.i = i;
            tile.setAttribute('role', 'radio');
            const picture = saved && this.savedThumbs[toHash(ids)];
            const thumb = document.createElement(picture ? 'img' : 'i');
            thumb.className = 'thumb';
            if (picture) {
                thumb.src = picture;
                thumb.alt = '';
            } else thumb.style.setProperty('--i', saved ? KITS.indexOf(KIT_BY_ID[ids.head]) : i);
            const label = document.createElement('span');
            label.textContent = saved ? KIT_BY_ID[ids.head].name : KITS[i].name;
            if (saved) tile.setAttribute('aria-label', mixTitle(ids));
            tile.append(thumb, label);
            box.append(tile);
        });
        $('#tiles').replaceChildren(box);
    }

    sync() {
        $('#mixTitle').textContent = mixTitle(this.ids);
        $('#undoBtn').disabled = !this.history.length;
        const kept = this.saved.some((o) => same(o, this.ids));
        $('#saveBtn').setAttribute('aria-pressed', String(kept));
        $('#muteBtn')?.setAttribute('aria-pressed', String(this.audio.enabled));
        this.studio?.setMixColor(toHash(this.ids), KIT_BY_ID[this.ids.body].colors.accent);

        const options = this.options();
        const tiles = [...document.querySelectorAll('.tile')];
        const current = options.findIndex((o) => same(o, this.ids));
        const focused = document.activeElement?.classList.contains('tile');
        tiles.forEach((tile, i) => {
            tile.setAttribute('aria-checked', String(i === current));
            tile.tabIndex = i === Math.max(0, current) ? 0 : -1;
        });
        if (current < 0) return;
        const tile = tiles[current];
        if (focused) tile.focus({ preventScroll: true });
        const list = $('#tiles');
        const a = tile.getBoundingClientRect();
        const b = list.getBoundingClientRect();
        list.scrollBy({
            left: a.left + a.width / 2 - b.left - b.width / 2,
            top: a.top < b.top || a.bottom > b.bottom ? a.top + a.height / 2 - b.top - b.height / 2 : 0,
            behavior: REDUCED_MOTION ? 'auto' : 'smooth'
        });
    }

    _keys() {
        const actions = {
            r: this.surprise, u: this.undo, g: this.toggleSaved, p: this.photo, l: this.share, m: this.toggleMute, h: this.toggleUi, f: this.toggleFullscreen
        };
        window.addEventListener('keydown', (e) => {
            const k = e.key.toLowerCase();
            if ((e.ctrlKey || e.metaKey) && k === 'z') {
                e.preventDefault();
                this.undo();
                return;
            }
            // Ctrl+R, ⌘+L… são do navegador
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const dir = { arrowleft: -1, arrowup: -1, arrowright: 1, arrowdown: 1 }[k];
            const tabs = [...document.querySelectorAll('[data-tab]')];
            if (dir) {
                e.preventDefault();
                const at = tabs.indexOf(document.activeElement);
                if (at < 0) this.step(dir);
                else {
                    const next = tabs[wrapIndex(at + dir, tabs.length)];
                    next.focus();
                    this.setTab(next.dataset.tab);
                }
            } else if (tabs[k - 1]) this.setTab(tabs[k - 1].dataset.tab);
            else if (!e.repeat) actions[k]?.call(this);
        });
    }

    toggleMute() {
        // liga antes de retomar: resume() só abre o drone com o som já habilitado
        this.audio.setEnabled(!this.audio.enabled);
        this.audio.resume();
        write(PREFS_KEY, { muted: !this.audio.enabled });
        this.sync();
    }

    toggleUi() {
        document.body.classList.toggle('ui-hidden');
    }

    toggleFullscreen() {
        // iOS Safari não tem Fullscreen API para páginas: promessa rejeitada não pode vazar
        if (!document.fullscreenElement) document.documentElement.requestFullscreen?.()?.catch?.(() => {});
        else document.exitFullscreen?.()?.catch?.(() => {});
    }

    toast(text, ms = 2200) {
        const el = $('#toast');
        el.textContent = text;
        el.dataset.show = 'true';
        clearTimeout(this._toastT);
        this._toastT = setTimeout(() => { el.dataset.show = 'false'; }, ms);
    }

    // ---------------------------------------------------------------- foto e link

    /**
     * Desenha um quadro w × h centrado no personagem, entrega o canvas a `use` e devolve o palco
     * ao tamanho da tela. Tudo na mesma tarefa: a pessoa não vê a troca e o buffer do WebGL
     * ainda está intacto (sem preserveDrawingBuffer).
     */
    _shoot(w, h, bust, use) {
        this.character.finishSweep();   // sem isto, a foto pega a troca de peça pela metade
        const { renderer, scene, pipeline, pixelRatio } = this.stage;
        const cam = this.camera;
        const keep = { p: cam.position.clone(), q: cam.quaternion.clone() };
        const { lo, hi, wide } = this._frame(bust);
        const tan = Math.tan((cam.fov * Math.PI) / 360);
        const dist = Math.max((hi - lo) / 2 / tan, wide / 2 / tan / (w / h)) * 1.06;
        const center = new THREE.Vector3(0, (lo + hi) / 2, 0);
        cam.position.sub(this.controls.target).setLength(dist).add(center);
        cam.lookAt(center);
        cam.clearViewOffset();
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        renderer.setDrawingBufferSize(w, h, 1);
        pipeline.setSize();
        pipeline.render(scene, cam, 0);
        const out = use(this.canvas);
        renderer.setDrawingBufferSize(this.canvas.clientWidth, this.canvas.clientHeight, pixelRatio);
        pipeline.setSize();
        cam.position.copy(keep.p);
        cam.quaternion.copy(keep.q);
        this.layout(false);
        this.stage.render(0);
        return out;
    }

    /** Miniatura quadrada para a aba Salvos (≈ 6 KB em JPEG). */
    _thumb() {
        return this._shoot(320, 320, false, (canvas) => {
            const small = document.createElement('canvas');
            small.width = small.height = 160;
            small.getContext('2d').drawImage(canvas, 0, 0, 160, 160);
            return small.toDataURL('image/jpeg', 0.8);
        });
    }

    async photo() {
        if (!this.character) return;
        const blob = await this._shoot(...PHOTO, false, (canvas) => new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); }));
        if (!blob) {
            this.toast('Não deu para gerar a foto');
            return;
        }
        const file = new File([blob], `quimera-${toHash(this.ids)}.png`, { type: 'image/png' });
        // no celular, a folha do sistema salva em Fotos ou manda direto para uma conversa
        if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
            try {
                await navigator.share({ files: [file] });
                return;
            } catch (err) {
                if (err.name === 'AbortError') return;
            }
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
        this.toast('Foto salva');
    }

    async share() {
        const url = `${location.origin}${location.pathname}#${toHash(this.ids)}`;
        try {
            if (navigator.share && matchMedia('(pointer: coarse)').matches) {
                await navigator.share({ title: `Quimera: ${mixTitle(this.ids)}`, url });
                return;
            }
            await navigator.clipboard.writeText(url);
            this.toast('Link copiado');
        } catch (err) {
            // sem permissão de área de transferência: mostra o link para copiar à mão
            if (err?.name !== 'AbortError') this.toast(url, 6000);
        }
    }
}

function boot() {
    window.LabShell?.init();
    new Quimera().start();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
