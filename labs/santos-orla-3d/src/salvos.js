/**
 * Jogos salvos: um automático e três do jogador, no próprio aparelho (localStorage).
 *
 * Automático: a cada 20 s jogando, ao pausar, ao sair da aba, ao fechar e ao voltar ao menu. Não grava caído, em
 *   conversa nem com a Guarda atrás (guardaria uma situação da qual não se sai); vale o último bom.
 * Conteúdo: lugar, rumo, carro (modelo, cor, estrago), vida, dinheiro, armas, capítulos, escolhas, postais, hora
 *   do dia e tempo jogado. No meio de uma missão, guarda também o estágio: ao carregar, ele recomeça.
 * Foto: 240 × 135 do último quadro, só nos do jogador e ao pausar; fora disso o automático reaproveita a anterior.
 */
import { BEACHES } from './config.js';
import { beachAt } from './utils.js';
import { STORY } from './historia.js';

const KEY = 'santos-orla-3d-jogos';
const SLOTS = ['auto', '1', '2', '3'];
const EVERY = 20;
const $ = (id) => document.getElementById(id);
const real = (n) => `R$ ${Math.round(n).toLocaleString('pt-BR')}`;

export class Saves {
    constructor(app) {
        this.app = app;
        this.left = EVERY;
        this.played = 0;
        this.all = this.read();
        this.sheet = $('savesSheet');
        for (const id of ['savesButton', 'pauseSaves']) $(id).addEventListener('click', () => this.open());
        this.sheet.querySelector('[data-close]').addEventListener('click', () => this.sheet.close());
        $('newGame').addEventListener('click', () => this.fresh());
        window.addEventListener('pagehide', () => this.auto());
        this.label();
    }

    read() {
        try {
            const all = JSON.parse(localStorage.getItem(KEY)) || {};
            return Object.fromEntries(SLOTS.filter((s) => this.valid(all[s])).map((s) => [s, all[s]]));
        } catch {
            return {};
        }
    }

    valid(d) { return !!d && Number.isFinite(d.x) && Number.isFinite(d.z) && Number.isFinite(d.money) && Array.isArray(d.done); }

    write() {
        try {
            localStorage.setItem(KEY, JSON.stringify(this.all));
            return true;
        } catch {
            // sem espaço: as fotos saem primeiro
            for (const s of SLOTS) if (this.all[s]) delete this.all[s].photo;
            try {
                localStorage.setItem(KEY, JSON.stringify(this.all));
                return true;
            } catch {
                return false;
            }
        }
    }

    get can() {
        const { game } = this.app;
        return game.active && !game.fallen && !game.held && !game.police.level && !game.missions.lost;
    }

    photo() {
        const { app } = this;
        const c = document.createElement('canvas');
        c.width = 240;
        c.height = 135;
        const { width, height } = app.canvas;
        const k = Math.min(width / 16, height / 9);
        // o buffer da cena só vale na mesma tarefa em que ela é desenhada
        app.post.render(app.scene, app.camera, 0);
        c.getContext('2d').drawImage(app.canvas, (width - k * 16) / 2, (height - k * 9) / 2, k * 16, k * 9, 0, 0, 240, 135);
        return c.toDataURL('image/jpeg', 0.72);
    }

    snap(photo) {
        const { app } = this;
        const { game, player } = app;
        const { active } = game.missions;
        // no meio da missão vale o começo do estágio, que é onde ela pode recomeçar
        const at = active?.save || { x: player.x, z: player.z, look: player.look, car: game.car && { kind: game.car.kind, tint: game.car.tint.getHex(), yaw: game.car.v.yaw } };
        return {
            x: at.x, z: at.z, look: at.look, car: at.car || null, wear: !at.car || active ? 0 : game.car.v.damage,
            health: Math.round(game.health), money: Math.round(game.money), done: [...game.missions.done], flags: { ...game.missions.flags },
            arms: game.arms.stock.map((s) => ({ ...s })), lore: [...game.lore.found], day: app.world.dayIndex,
            mission: active ? { id: active.m.id, stage: active.m.fresh ? 0 : active.stage, data: Object.fromEntries(Object.entries(active.data).filter(([, v]) => typeof v !== 'object')) } : null,
            at: Date.now(), played: Math.round(this.played), photo: photo || this.all.auto?.photo
        };
    }

    auto(photo = false) {
        this.left = EVERY;
        if (!this.can) return;
        this.all.auto = this.snap(photo && this.photo());
        this.write();
        this.label();
    }

    update(dt) {
        this.played += dt;
        if ((this.left -= dt) <= 0) this.auto();
    }

    label() { $('startLabel').textContent = this.all.auto ? 'Continuar' : 'Jogar'; }

    /** Botão principal do menu: de onde parou, se houver. */
    resume() {
        if (!this.all.auto) return false;
        this.load('auto');
        return true;
    }

    load(slot) {
        const d = this.all[slot];
        if (!d) return;
        const { app } = this;
        const { game } = app;
        if (this.sheet.open) this.sheet.close();
        if (app.paused) app.setPaused(false);
        if (app.state === 'menu') app.start({ skipIntro: true });
        app.city.dropTour();
        app.race.stop(app.player);
        app.applyMode('tourist');
        app._landedOnce = true;
        game.missions.clean();
        game.adopt(d);
        this.played = d.played || 0;
        if (Number.isInteger(d.day) && d.day !== app.world.dayIndex) app.setHour(d.day);
        game.restore({ x: d.x, z: d.z, look: d.look, car: d.car });
        if (game.car && d.wear) game.car.v.damage = d.wear;
        app.rig.phase = 'walk';
        app.rig.snap(app.player);
        const m = d.mission && STORY.find((s) => s.id === d.mission.id);
        if (m && m.stages[d.mission.stage]) {
            game.missions.start(m, d.mission.stage, d.mission.data);
        }
        this.left = EVERY;
        this.write();
        app.canvas.focus?.({ preventScroll: true });
    }

    fresh() {
        const { app } = this;
        this.sheet.close();
        app.game.reset();
        this.played = 0;
        delete this.all.auto;
        this.write();
        this.label();
        app.freshStart();
    }

    save(slot) {
        if (!this.can) return;
        this.all[slot] = this.snap(this.photo());
        const ok = this.write();
        this.draw();
        $('savesNote').textContent = ok ? 'Jogo salvo.' : 'O navegador recusou a gravação: sem espaço ou em modo privado.';
    }

    open() {
        this.sheet.showModal();
        this.draw();
        const playing = this.app.state === 'playing';
        $('savesNote').textContent = playing && !this.can ? 'Para salvar, termine a conversa ou despiste a Guarda.' : 'Tudo fica guardado neste aparelho.';
    }

    draw() {
        const playing = this.app.state === 'playing';
        const button = (text, kind, act, off) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = kind;
            b.textContent = text;
            b.disabled = !!off;
            b.addEventListener('click', act);
            return b;
        };
        $('savesList').replaceChildren(...SLOTS.map((slot) => {
            const d = this.all[slot];
            const li = document.createElement('li');
            li.className = 'save';
            const img = document.createElement(d?.photo ? 'img' : 'i');
            if (d?.photo) Object.assign(img, { src: d.photo, alt: '', width: 240, height: 135 });
            const text = document.createElement('div');
            const b = document.createElement('b');
            const p = document.createElement('p');
            if (d) {
                const m = d.mission && STORY.find((s) => s.id === d.mission.id);
                const next = m || STORY.find((s) => s.chapter && !d.done.includes(s.id));
                b.textContent = next ? `${next.chapter ? `${next.chapter}. ` : next.line ? `${next.line}: ` : ''}${next.title}` : 'História completa';
                const min = Math.floor((d.played || 0) / 60);
                p.textContent = [slot === 'auto' && 'Automático', beachAt(d.x, BEACHES)?.name, real(d.money), min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`,
                    new Date(d.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })].filter(Boolean).join(' · ');
            } else {
                b.textContent = slot === 'auto' ? 'Automático' : `Espaço ${slot}`;
                p.textContent = 'Vazio';
            }
            text.append(b, p);
            const row = document.createElement('div');
            row.className = 'save-row';
            if (d) row.append(button('Carregar', 'primary-button', () => this.load(slot)));
            if (slot !== 'auto' && playing) row.append(button(d ? 'Substituir' : 'Salvar aqui', 'ghost-button', () => this.save(slot), !this.can));
            if (slot !== 'auto' && d && !playing) row.append(button('Apagar', 'ghost-button', () => {
                delete this.all[slot];
                this.write();
                this.draw();
            }));
            li.append(img, text, row);
            return li;
        }));
    }
}
