/**
 * Quimera — monte um personagem trocando cabeça, corpo e acessório.
 *
 * Interface: três linhas de setas, cada uma na altura da parte que troca. Tocar direto na
 * parte também passa para a próxima. Cor pinta as roupas. Arrastar gira. A combinação vive no hash da URL e no
 * localStorage.
 *
 * Enquadramento: corpo inteiro sempre na mesma escala; cabeçalho e botões descontam altura:
 *   distância = (altura enquadrada / 2) / tan(fov/2) / (altura útil / altura do canvas)
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SLOTS, SLOT_NAMES, STORAGE_KEY, START, COLOR_BY_ID, neighbor, nextColor, surprise, pieceName, mixTitle, parseHash, toHash } from './config.js?v=8';
import { StudioAudio } from './audio.js?v=83';

const $ = (sel) => document.querySelector(sel);
const QUERY = new URLSearchParams(location.search);
const DEBUG = QUERY.has('debug');   // ?debug=1 expõe window.__lab; ?tier=low|medium|high força a qualidade
const PREFS_KEY = 'quimera-prefs-v1';
const PHOTO = [1080, 1350];                                   // px; dobra quando a GPU aguenta
const FRAME = { lo: -0.1, hi: 2.26, wide: 1.12 };            // m enquadrados
const ROW_HEIGHT = { head: 1.68, body: 1.2, accessory: 0.7 };  // m: altura de cada linha de setas
const YAW = 0.3;                                              // rad: três quartos de frente
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;

function read(id) {
    try {
        return JSON.parse(localStorage.getItem(id));
    } catch {
        return null;
    }
}
function write(id, value) {
    try {
        localStorage.setItem(id, JSON.stringify(value));
    } catch { /* navegação privada: segue sem guardar */ }
}

class Quimera {
    constructor() {
        this.canvas = $('#scene');
        this.audio = new StudioAudio();
        this.audio.enabled = !read(PREFS_KEY)?.muted;
        this.ids = parseHash(location.hash) || parseHash(read(STORAGE_KEY)) || { ...START };
        this.slot = 'head';
        this.pointer = new THREE.Vector2();
        this.pointerSeen = -10;
        this.fit = { dist: 6, y: 1.04 };
        this.target = new THREE.Vector3();
        this.raycaster = new THREE.Raycaster();
        this._ui();
    }

    // ---------------------------------------------------------------- 3D

    async start() {
        try {
            await this._boot();
        } catch (err) {
            console.error('[quimera] falha ao iniciar', err);
            this._fail('Não deu para montar o estúdio. Confira a conexão.');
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
        const [{ Figure }, { createStudio }] = await Promise.all([import('./figure.js?v=3'), import('./studio.js?v=85')]);
        const studio = createStudio({ canvas: this.canvas, theme: window.LabTheme?.current() || 'dark', tier: QUERY.get('tier') || 'auto' });
        if (!studio) {
            this._fail('Seu navegador não liberou o 3D (WebGL). Tente outro navegador ou recarregue.');
            return;
        }
        this.stage = studio.stage;
        window.LabTheme?.onChange((t) => studio.setTheme(t));

        this.camera = this.stage.camera;
        this.camera.position.set(0, 1.5, 6);
        this.controls = new OrbitControls(this.camera, this.canvas);
        Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minPolarAngle: 1.05, maxPolarAngle: 1.56 });
        const figure = new Figure({ stage: this.stage, coverage: this.stage.pipeline.cfg.msaa > 0, reducedMotion: REDUCED_MOTION });
        figure.root.rotation.y = YAW;
        studio.scene.add(figure.root);

        // troca feita durante o carregamento: veste a última escolha
        while (toHash({ ...figure.ids }) !== toHash(this.ids)) await figure.wear(this.ids);
        this.figure = figure;
        this._gestures();
        this.layout();
        new ResizeObserver(() => this.layout()).observe(this.canvas);
        await Promise.race([this.stage.renderer.compileAsync(studio.scene, this.camera).catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
        this.stage.start((dt, t) => this.update(dt, t));
        $('#loading').classList.add('is-done');
        document.body.classList.add('is-ready');
        if (DEBUG) window.__lab = this;
        this._prefetch();
    }

    /** Com o palco ocioso, baixa as vizinhas de cada peça: a próxima seta responde na hora. */
    _prefetch() {
        if (navigator.connection?.saveData) return;
        clearTimeout(this.prefetchTimer);
        this.prefetchTimer = setTimeout(async () => {
            const now = toHash(this.ids);
            for (const dir of [1, -1]) {
                for (const slot of SLOTS) {
                    if (toHash(this.ids) !== now) return;
                    await this.figure.piece(slot, neighbor(this.ids[slot], dir)).catch(() => {});
                }
            }
        }, 600);
    }

    layout() {
        const W = this.canvas.clientWidth;
        const H = this.canvas.clientHeight;
        if (W < 2 || H < 2 || !this.controls) return;
        const css = getComputedStyle(this.canvas);
        const top = parseFloat(css.scrollMarginTop) || 0;
        const bottom = parseFloat(css.scrollMarginBottom) || 0;
        const { lo, hi, wide } = FRAME;
        const tan = Math.tan((this.camera.fov * Math.PI) / 360);
        const dist = Math.max((hi - lo) / 2 / tan / ((H - top - bottom) / H), wide / 2 / tan / (W / H));
        this.fit = { dist, y: (lo + hi) / 2 };
        this.controls.minDistance = dist * 0.45;
        this.controls.maxDistance = dist * 1.15;
        const { target } = this.controls;
        const off = this.camera.position.clone().sub(target).setLength(dist);
        target.set(0, this.fit.y, 0);
        this.camera.position.copy(target).add(off);
        this.camera.aspect = W / H;
        this.camera.setViewOffset(W, H, 0, (bottom - top) / 2, W, H);
        // m → px no plano do personagem
        const scale = H / 2 / tan / dist;
        for (const slot of SLOTS) {
            const y = top + (H - top - bottom) / 2 - (ROW_HEIGHT[slot] - this.fit.y) * scale;
            $(`[data-row="${slot}"]`).style.top = `${Math.round(y)}px`;
        }
    }

    update(dt, t) {
        this.controls.update();
        if (performance.now() / 1000 - this.pointerSeen < 4) {
            this.raycaster.setFromCamera(this.pointer, this.camera);
            const { origin, direction } = this.raycaster.ray;
            this.target.copy(origin).addScaledVector(direction, this.fit.dist * 0.7);
        } else this.target.copy(this.camera.position);
        this.figure.update(dt, t, this.target);
    }

    _gestures() {
        const ndc = (e) => {
            const r = this.canvas.getBoundingClientRect();
            this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
        };
        let down = null;
        this.canvas.addEventListener('pointerdown', (e) => { down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; });
        this.canvas.addEventListener('pointercancel', () => { down = null; });
        this.canvas.addEventListener('pointerup', (e) => {
            const tap = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 400;
            down = null;
            if (!tap) return;
            ndc(e);
            this.raycaster.setFromCamera(this.pointer, this.camera);
            const slot = this.raycaster.intersectObject(this.figure.root, true)[0]?.object.userData.slot;
            if (slot) this.step(slot, 1);
        });
        window.addEventListener('pointermove', (e) => {
            if (e.pointerType === 'touch') return;
            ndc(e);
            this.pointerSeen = performance.now() / 1000;
        });
    }

    // ---------------------------------------------------------------- combinação

    async apply(ids) {
        if (toHash(ids) === toHash(this.ids)) return;
        const changed = SLOTS.filter((s) => ids[s] !== this.ids[s]);
        this.ids = { ...ids };
        this.sync();
        if (!this.figure) return;
        clearTimeout(this.wait);
        this.wait = setTimeout(() => {
            for (const s of SLOTS) $(`[data-row="${s}"]`).classList.toggle('is-loading', this.ids[s] !== this.figure.ids[s]);
        }, 160);
        try {
            if (!await this.figure.wear(this.ids)) return;
            this.audio.resume();
            this.audio.pluck(changed.length ? SLOTS.indexOf(changed[0]) : 1);
            history.replaceState(null, '', `#${toHash(this.ids)}`);
            write(STORAGE_KEY, toHash(this.ids));
            this._prefetch();
        } catch {
            if (toHash(this.ids) !== toHash(ids)) return;
            this.ids = { ...this.figure.ids };
            this.sync();
            this.toast('A peça não carregou. Tente de novo.');
        }
        clearTimeout(this.wait);
        document.querySelectorAll('.row').forEach((r) => r.classList.remove('is-loading'));
    }

    step(slot, dir) {
        this.slot = slot;
        this.apply({ ...this.ids, [slot]: neighbor(this.ids[slot], dir) });
    }

    paint() {
        this.apply({ ...this.ids, color: nextColor(this.ids.color) });
    }

    // ---------------------------------------------------------------- interface

    _ui() {
        document.querySelectorAll('[data-row]').forEach((row) => row.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-dir]');
            if (btn) this.step(row.dataset.row, Number(btn.dataset.dir));
        }));
        $('#randomBtn').addEventListener('click', () => this.apply(surprise(this.ids)));
        $('#colorBtn').addEventListener('click', () => this.paint());
        $('#photoBtn').addEventListener('click', () => this.photo());
        $('#muteBtn').addEventListener('click', () => this.toggleMute());
        const credits = $('#credits');
        $('#creditsBtn').addEventListener('click', () => credits.showModal());
        credits.addEventListener('click', (e) => { if (e.target === credits) credits.close(); });
        window.addEventListener('hashchange', () => {
            const ids = parseHash(location.hash);
            if (ids) this.apply(ids);
        });
        window.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || credits.open) return;
            const k = e.key.toLowerCase();
            const i = SLOTS.indexOf(this.slot);
            if (k === 'arrowleft' || k === 'arrowright') this.step(this.slot, k === 'arrowleft' ? -1 : 1);
            else if (k === 'arrowup' || k === 'arrowdown') this.slot = SLOTS[Math.min(2, Math.max(0, i + (k === 'arrowup' ? -1 : 1)))];
            else if (k === 'r') this.apply(surprise(this.ids));
            else if (k === 'c') this.paint();
            else if (k === 'p') this.photo();
            else if (k === 'm') this.toggleMute();
            else return;
            e.preventDefault();
            document.querySelectorAll('.row').forEach((r) => r.classList.toggle('is-active', r.dataset.row === this.slot));
        });
        document.addEventListener('visibilitychange', () => this.audio.setSuspended(document.hidden));
        const wake = () => this.audio.resume();
        window.addEventListener('pointerdown', wake, { once: true });
        window.addEventListener('keydown', wake, { once: true });
        this.sync();
    }

    sync() {
        for (const slot of SLOTS) $(`[data-row="${slot}"] .name`).textContent = pieceName(slot, this.ids[slot]);
        const { name, hex } = COLOR_BY_ID[this.ids.color];
        $('#mix').textContent = `${SLOTS.map((s) => `${SLOT_NAMES[s]}: ${pieceName(s, this.ids[s])}`).join('. ')}. Cor: ${name}`;
        $('#colorBtn').style.setProperty('--swatch', hex === null ? '' : `#${hex.toString(16).padStart(6, '0')}`);
        $('#muteBtn').setAttribute('aria-pressed', String(this.audio.enabled));
    }

    toggleMute() {
        this.audio.setEnabled(!this.audio.enabled);
        write(PREFS_KEY, { muted: !this.audio.enabled });
        this.sync();
    }

    toast(text) {
        const el = $('#toast');
        el.textContent = text;
        el.dataset.show = 'true';
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => { el.dataset.show = 'false'; }, 2600);
    }

    // ---------------------------------------------------------------- foto

    /** Renderiza um quadro w×h no próprio canvas e devolve a tela ao normal. */
    _shoot(w, h, use) {
        this.figure.settle();
        const { renderer, scene, pipeline, pixelRatio } = this.stage;
        const cam = this.camera;
        const keep = { p: cam.position.clone(), q: cam.quaternion.clone() };
        const { lo, hi, wide } = FRAME;
        const tan = Math.tan((cam.fov * Math.PI) / 360);
        const dist = Math.max((hi - lo) / 2 / tan, wide / 2 / tan / (w / h)) * 1.05;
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
        this.layout();
        this.stage.render(0);
        return out;
    }

    async photo() {
        if (!this.figure) return;
        const k = this.stage.tier === 'low' ? 1 : 2;
        const blob = await this._shoot(...PHOTO.map((v) => v * k), (canvas) => new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); }));
        if (!blob) {
            this.toast('Não deu para gerar a foto');
            return;
        }
        const file = new File([blob], `quimera-${toHash(this.ids)}.png`, { type: 'image/png' });
        // no celular, a folha do sistema salva em Fotos ou manda direto para uma conversa
        if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
            try {
                await navigator.share({ files: [file], title: mixTitle(this.ids) });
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
}

function boot() {
    window.LabShell?.init();
    new Quimera().start();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
