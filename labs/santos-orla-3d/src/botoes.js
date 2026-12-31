/**
 * Botões de toque: ícones, posição escolhida pelo jogador e volante por setas.
 *
 * Posição: cada botão guarda o deslocamento em fração da tela, separado para retrato e paisagem
 *   (`settings.botoes.p|l[id] = [dx, dy]`), aplicado como `translate`. O editor arrasta cópias, para não
 *   disparar nada do jogo; ao salvar, a diferença vira deslocamento, preso às bordas com 6 px de folga.
 * Volante: analógico (o stick) ou duas setas, que valem direção cheia enquanto apertadas.
 */
const $ = (id) => document.getElementById(id);
const FOOT = ['fireButton', 'runButton', 'jumpButton', 'enterCar', 'bikeTouchButton'];
const WHEEL = ['gasPedal', 'brakePedal', 'handBrake', 'driveFire', 'exitCar', 'hornButton', 'radioButton', 'steerLeft', 'steerRight'];

const ICONS = {
    fist: '<path d="M6.5 11V7.8a1.6 1.6 0 0 1 3.2 0V6.4a1.6 1.6 0 0 1 3.2 0v.5a1.6 1.6 0 0 1 3.2 0v1a1.6 1.6 0 0 1 3.2 0V14c0 4-2.6 6.5-6.3 6.500S7.3 18.8 5.8 16.300L4.3 13.700c-.8-1.5 1-2.7 2.2-1.500l1.7 1.700M9.7 7.500V11m3.2-4v4m3.2-3.500V11"/>',
    aim: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.500v5m0 9v5M2.5 12h5m9 0h5"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>',
    run: '<circle cx="15" cy="4.3" r="1.9"/><path d="m6 10.5 3.5-3 4 1.2-2.7 5 3.7 2.8-1.2 5M10.8 13.7 9 17.500H4.500M13.5 8.700l2.3 2.8 3.2-.5"/>',
    jump: '<path d="M12 15V4m0 0L7.5 8.500M12 4l4.5 4.500M5 20h14"/>',
    car: '<path d="M4 16.500V12l2-5.500h12l2 5.500v4.500zM4 12h16M6 16.500V19m12-2.500V19"/><path d="M7 14.300h1.500m7 0H17"/>',
    exit: '<path d="M13 4H5v16h8M10 12h11m0 0-3.5-3.500M21 12l-3.5 3.5"/>',
    bike: '<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="m5.5 16 4-7h6l3 7M9.5 9l2.5 7H5.500M14 6h3"/>',
    gas: '<path d="M8.5 3h7l1.5 15a2 2 0 0 1-2 2.200H9A2 2 0 0 1 7 18zM9.5 7.500h5m-5.3 4h5.600m-5.9 4h6.2"/>',
    brake: '<rect x="4" y="6" width="16" height="10" rx="2"/><path d="M8 9v4m4-4v4m4-4v4M12 16v4"/>',
    hand: '<circle cx="12" cy="12" r="6.5"/><path d="M12 8.500V13m0 2.300v.2M3.5 6.500a10 10 0 0 0 0 11m17-11a10 10 0 0 1 0 11"/>',
    horn: '<path d="M4 10v4h3l7 4V6l-7 4zM17.5 9a4.5 4.5 0 0 1 0 6m2.5-8.500a8 8 0 0 1 0 11"/>',
    radio: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    left: '<path d="M15 5 7 12l8 7"/>',
    right: '<path d="m9 5 8 7-8 7"/>'
};

export function setIcon(el, name) {
    if (el.dataset.icon === name) return;
    el.dataset.icon = name;
    const old = el.querySelector('svg');
    const t = document.createElement('template');
    t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
    if (old) old.replaceWith(t.content);
    else el.prepend(t.content);
}

export class Buttons {
    constructor(app) {
        this.app = app;
        const { settings } = app;
        settings.botoes ||= {};
        for (const [id, icon] of Object.entries({
            fireButton: 'fist', runButton: 'run', jumpButton: 'jump', enterCar: 'car', bikeTouchButton: 'bike', gasPedal: 'gas', brakePedal: 'brake',
            handBrake: 'hand', driveFire: 'aim', exitCar: 'exit', hornButton: 'horn', radioButton: 'radio', steerLeft: 'left', steerRight: 'right'
        })) setIcon($(id), icon);
        this.sheet = $('layoutSheet');
        $('layoutButton').addEventListener('click', () => this.open());
        $('layoutSave').addEventListener('click', () => this.save());
        $('layoutReset').addEventListener('click', () => {
            settings.botoes[this.side] = {};
            app.saveSettings();
            this.apply();
            this.lay();
        });
        $('layoutFoot').addEventListener('click', () => this.show(false));
        $('layoutCar').addEventListener('click', () => this.show(true));
        const steer = $('steerSelect');
        steer.value = settings.volante === 'setas' ? 'setas' : 'analogico';
        steer.addEventListener('change', () => {
            settings.volante = steer.value;
            app.saveSettings();
            this.apply();
        });
        window.addEventListener('resize', () => {
            this.apply();
            if (this.sheet.open) this.lay();
        });
        this.apply();
    }

    get side() { return innerWidth > innerHeight ? 'l' : 'p'; }

    apply() {
        const at = this.app.settings.botoes[this.side] || {};
        for (const id of [...FOOT, ...WHEEL]) {
            const [x, y] = at[id] || [0, 0];
            $(id).style.setProperty('--dx', `${Math.round(x * innerWidth)}px`);
            $(id).style.setProperty('--dy', `${Math.round(y * innerHeight)}px`);
        }
        document.documentElement.classList.toggle('steer-keys', this.app.settings.volante === 'setas');
    }

    open() {
        $('settingsSheet').close();
        this.sheet.showModal();
        this.show(!!this.app.game.car);
    }

    show(driving) {
        this.driving = driving;
        $('layoutFoot').setAttribute('aria-pressed', String(!driving));
        $('layoutCar').setAttribute('aria-pressed', String(driving));
        this.lay();
    }

    /** Copia os botões do conjunto atual para o editor, onde eles estão na tela. */
    lay() {
        const root = document.documentElement;
        const was = root.classList.contains('is-driving');
        const { hud } = this.app.ui.els;
        const hidden = [hud, $('gameHud'), $('enterCar'), $('bikeTouchButton'), $('jumpButton'), $('touchControls')].map((el) => [el, el.hidden]);
        root.classList.toggle('is-driving', this.driving);
        for (const [el] of hidden) el.hidden = false;
        const boxes = (this.driving ? WHEEL : FOOT).map((id) => [id, $(id).getBoundingClientRect(), getComputedStyle($(id)).borderRadius]).filter((b) => b[1].width);
        root.classList.toggle('is-driving', was);
        for (const [el, v] of hidden) el.hidden = v;
        this.copies = boxes.map(([id, r, radius]) => {
            const el = document.createElement('div');
            el.className = 'layout-key';
            el.append($(id).querySelector('svg').cloneNode(true));
            Object.assign(el.style, { width: `${r.width}px`, height: `${r.height}px`, borderRadius: radius });
            const c = { id, el, r, x: r.left, y: r.top };
            const put = () => { el.style.transform = `translate(${c.x}px, ${c.y}px)`; };
            put();
            el.addEventListener('pointerdown', (e) => {
                el.setPointerCapture(e.pointerId);
                const ox = e.clientX - c.x;
                const oy = e.clientY - c.y;
                const move = (ev) => {
                    c.x = Math.max(6, Math.min(innerWidth - r.width - 6, ev.clientX - ox));
                    c.y = Math.max(6, Math.min(innerHeight - r.height - 6, ev.clientY - oy));
                    put();
                };
                el.addEventListener('pointermove', move);
                el.addEventListener('lostpointercapture', () => el.removeEventListener('pointermove', move), { once: true });
            });
            return c;
        });
        $('layoutStage').replaceChildren(...this.copies.map((c) => c.el));
    }

    save() {
        const { settings } = this.app;
        const at = settings.botoes[this.side] ||= {};
        for (const { id, r, x, y } of this.copies) {
            const [px, py] = at[id] || [0, 0];
            at[id] = [px + (x - r.left) / innerWidth, py + (y - r.top) / innerHeight];
        }
        this.app.saveSettings();
        this.apply();
        this.sheet.close();
    }
}
