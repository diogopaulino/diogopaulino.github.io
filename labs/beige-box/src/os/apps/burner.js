/**
 * Queimador Turbo: grava as faixas escolhidas num CD-R.
 *
 * Tempo: a gravação anda a `x` vezes a duração da música. A velocidade é CAV: começa em 45%
 * do valor nominal no miolo do disco e chega a 100% na borda. O HD enche um buffer de 2 MB;
 * downloads, desfragmentação e música competem pelo HD. Buffer vazio pausa o laser
 * (proteção contra buffer underrun), em vez de estragar o disco.
 */
import { blob, clamp, hgrad, mmss, rect, rgrad, rrect, text, TITLE, vgrad } from '../gfx.js?v=1';
import { icon } from '../icons.js?v=1';
import { newText } from '../ui.js?v=1';
import { TRACKS } from '../../catalog.js?v=1';

const SPEEDS = [8, 24, 48];
const CAPACITY = 80 * 60;

export function openBurner(os) {
    return os.single('burner', () => {
        const S = { on: new Set(TRACKS.map((t) => t.id)), order: TRACKS.map((t) => t.id), sel: TRACKS[0].id, sp: 2, label: newText('Pra Ju (não é nada demais)'), eject: true, run: null, spin: 0, sc: {}, log: ['Queimador Turbo pronto.'] };
        S.label.maxLen = 28;
        const list = () => S.order.filter((id) => S.on.has(id));
        const secs = () => list().reduce((a, id) => a + TRACKS.find((t) => t.id === id).secs + 2, 0);
        const blank = () => os.disc?.kind === 'blank';
        const start = () => {
            if (!os.disc) return void os.alert({ title: 'Queimador Turbo', text: 'Insira um CD-R virgem na unidade D:.\nO pino com 50 fica em cima da estante.', icon: 'cdr', owner: win });
            if (!blank()) return void os.alert({ title: 'Queimador Turbo', text: `"${os.disc.label}" já está gravado, e gravar por cima não vai acontecer.\nUse um CD-R virgem.`, icon: 'error', owner: win });
            if (!list().length) return void os.alert({ title: 'Queimador Turbo', text: 'Escolha pelo menos uma faixa. O silêncio já vem gravado de fábrica.', icon: 'warn', owner: win });
            S.run = { ph: 0, t: 0, done: 0, total: secs(), buf: 0, x: 0, stall: false };
            S.log = ['Não esbarre na mesa. Não respire.'];
            win.dirty = true;
        };
        const log = (s) => {
            S.log.push(s);
            if (S.log.length > 4) S.log.shift();
        };
        const finish = () => {
            const disc = { id: 'gravado', label: S.label.v.trim() || 'MIX sem nome', kind: 'audio', tracks: list() };
            S.run = null;
            log(`Pronto! ${disc.tracks.length} faixas gravadas.`);
            os.disc = disc;
            os.fs.setDisc(disc);
            os.fsChanged();
            os.sound('win');
            os.hooks.burned?.(disc);
            os.alert({ title: 'Queimador Turbo', text: `Gravação concluída com sucesso!\nAgora escreva "${disc.label}" com caneta de CD e uma letra bonita.`, icon: 'cdaudio', owner: win, cb: () => S.eject && os.hooks.ejectCd?.() });
        };
        const win = os.wm.open({
            title: 'Queimador Turbo 6', icon: 'burner', fixed: true, cw: 620, ch: 440, x: 180, y: 80,
            onDisc(disc, old) {
                if (S.run && old?.kind === 'blank' && !disc) {
                    S.run = null;
                    log('Disco removido durante a gravação.');
                    os.alert({ title: 'Queimador Turbo', text: 'Você tirou o disco no meio da gravação.\nParabéns pelo novo porta-copo. (Este aqui, por milagre, ainda serve.)', icon: 'error', owner: win });
                }
                win.dirty = true;
            },
            canClose() {
                if (!S.run) return true;
                os.alert({ title: 'Queimador Turbo', text: 'Uma gravação está em andamento. Se fechar agora, o disco vira porta-copo.', icon: 'warn', owner: win });
                return false;
            },
            tick(dt) {
                const r = S.run;
                if (!r) return;
                win.dirty = true;
                r.t += dt;
                S.spin += dt * (4 + r.x * 0.6);
                os.cdLed(0.95);
                if (r.ph === 0) { // calibração do laser e lead-in
                    r.buf = clamp(r.buf + dt * 0.45, 0, 1);
                    if (!r.a && r.t > 0.9) {
                        r.a = 1;
                        log('Calibrando a potência do laser… ok');
                    }
                    if (r.t > 2.6) {
                        r.ph = 1;
                        log('Gravando lead-in.');
                    }
                    return;
                }
                if (r.ph === 1) {
                    const k = r.done / r.total;
                    const top = SPEEDS[S.sp] * (0.45 + 0.55 * k);
                    const busy = os.net.jobs.length * 0.18 + (os.player.playing ? 0.05 : 0) + (os.wm.wins.some((w) => w.single === 'defrag' && w.running) ? 0.5 : 0);
                    r.buf += dt * (0.62 - busy + (Math.random() - 0.5) * 0.9 - (r.stall ? 0 : (r.x / 48) * 0.6));
                    r.buf = clamp(r.buf, 0, 1);
                    os.disk(0.5);
                    if (r.buf <= 0.01 && !r.stall) {
                        r.stall = true;
                        log('Buffer vazio! Laser pausado até o HD alcançar.');
                    } else if (r.stall && r.buf > 0.45) {
                        r.stall = false;
                        log('Retomando de onde parou. Ufa.');
                    }
                    r.x += ((r.stall ? 0 : top) - r.x) * Math.min(1, dt * 3);
                    r.done += r.x * dt;
                    let acc = 0;
                    const l = list();
                    const i = l.findIndex((id) => (acc += TRACKS.find((t) => t.id === id).secs + 2) > r.done);
                    if (i >= 0 && i !== r.i) {
                        r.i = i;
                        log(`Faixa ${i + 1} de ${l.length}: ${TRACKS.find((t) => t.id === l[i]).title}`);
                    }
                    if (r.done >= r.total) {
                        r.ph = 2;
                        r.t = 0;
                        r.done = r.total;
                        log('Fechando a sessão. Agora é só torcer.');
                    }
                    return;
                }
                r.x = Math.max(0, r.x - dt * 20);
                if (r.t > 2.6) finish();
            },
            paint(ui, w, h) {
                const c = ui.c;
                rect(c, 0, 0, w, 54, hgrad(c, 0, w, '#3a0b04', '#c23a0c', '#ff9a2a'));
                icon(c, 'burner', 10, 9, 36);
                text(c, 'Queimador Turbo', 56, 9, { size: 20, bold: true, italic: true, fam: TITLE, color: '#fff', shadow: true });
                text(c, 'grava CD enquanto você torce', 57, 34, { size: 11, color: '#ffe2b8' });
                const run = S.run;
                // faixas
                text(c, 'Faixas do CD de áudio', 14, 64, { bold: true });
                const l = list();
                ui.scroller('l', 14, 82, 336, 178, S.sc, (iw) => {
                    S.order.forEach((id, i) => {
                        const t = TRACKS.find((k) => k.id === id);
                        const y = i * 29;
                        if (S.sel === id) rect(c, 0, y, iw, 29, '#dbe9ff');
                        else if (i % 2) rect(c, 0, y, iw, 29, '#faf6ee');
                        ui.hot(`t${id}`, 0, y, iw, 29, { down: () => { S.sel = id; }, dbl: () => os.player.play(id) });
                        ui.check(`k${id}`, 8, y + 8, S.on.has(id), '', (v) => (run ? 0 : v ? S.on.add(id) : S.on.delete(id)));
                        const n = l.indexOf(id);
                        text(c, n < 0 ? '–' : `${n + 1}.`, 42, y + 14.5, { mid: true, align: 'right', color: '#8a4a10', bold: true });
                        text(c, t.title, 50, y + 9, { mid: true, bold: true, max: iw - 100, color: n < 0 ? '#999' : '#000' });
                        text(c, t.artist, 50, y + 21, { mid: true, size: 10, color: '#777', max: iw - 100 });
                        text(c, mmss(t.secs), iw - 8, y + 14.5, { mid: true, align: 'right' });
                    });
                    return S.order.length * 29;
                });
                const mv = (d) => {
                    const i = S.order.indexOf(S.sel);
                    const j = i + d;
                    if (j < 0 || j >= S.order.length) return;
                    [S.order[i], S.order[j]] = [S.order[j], S.order[i]];
                };
                ui.button('up', 14, 266, 84, 23, 'Subir', () => mv(-1), { disabled: !!run });
                ui.button('dn', 102, 266, 84, 23, 'Descer', () => mv(1), { disabled: !!run });
                ui.button('pv', 266, 266, 84, 23, 'Ouvir', () => os.player.play(S.sel));
                // ocupação do disco
                const s = secs();
                rrect(c, 14, 297, 336, 16, 2, '#fff', '#a5a18c');
                rect(c, 15.5, 298.5, Math.max(2, (333 * s) / CAPACITY), 13, vgrad(c, 298, 312, '#ffc46a', '#e0660c'));
                text(c, `${mmss(s)} de 80:00 min`, 182, 305, { mid: true, align: 'center', size: 11 });
                // disco girando
                const cx = 486;
                const cy = 152;
                disc(c, cx, cy, 78, S.spin, run ? run.done / run.total : os.disc?.kind === 'audio' ? 1 : 0, os.disc ? (blank() || run ? 'cdr' : 'full') : null, run?.ph === 1 && !run.stall);
                text(c, os.disc ? os.disc.label : 'Unidade vazia', cx, 240, { align: 'center', bold: true, max: 236 });
                text(c, 'Título:', 366, 270, { mid: true });
                ui.field('lb', 414, 258, 192, 24, S.label);
                text(c, 'Velocidade:', 366, 302, { mid: true });
                ui.combo('sp', 446, 290, 74, 24, `${SPEEDS[S.sp]}x`, SPEEDS.map((x) => `${x}x`), (i) => { if (!run) S.sp = i; });
                ui.check('ej', 532, 296, S.eject, 'Ejetar', (v) => { S.eject = v; });
                // andamento
                const by = 324;
                rect(c, 0, by, w, h - by, '#f5f3ea');
                rect(c, 0, by, w, 1, '#d5d1bf');
                const bar = (y, k, a, b, lb, val) => {
                    text(c, lb, 14, y + 8, { mid: true });
                    rrect(c, 78, y, 272, 16, 2, '#fff', '#a5a18c');
                    rect(c, 79.5, y + 1.5, 269 * clamp(k, 0, 1), 13, vgrad(c, y, y + 16, a, b));
                    text(c, val, 214, y + 8, { mid: true, align: 'center', size: 11, bold: true });
                };
                const k = run ? (run.ph === 0 ? 0 : run.done / run.total) : 0;
                bar(by + 12, k, '#ffb45a', '#e0560c', 'Gravação', run ? `${Math.round(k * 100)}%` : '');
                bar(by + 36, run ? run.buf : 0, run?.stall ? '#ff9a8a' : '#9fd4ff', run?.stall ? '#d02a1a' : '#2f7ae0', 'Buffer', run ? `${Math.round(run.buf * 100)}%` : '');
                text(c, run ? `${run.x.toFixed(1).replace('.', ',')}x   (${Math.round(run.x * 150).toLocaleString('pt-BR')} KB/s)` : 'Parado', 78, by + 62, { size: 11, color: '#555' });
                rect(c, 366, by + 10, 240, 66, '#1c1206', '#6a5230');
                S.log.forEach((g, i) => text(c, g, 373, by + 15 + i * 14.5, { size: 10.5, color: i === S.log.length - 1 ? '#ffd27a' : '#a8813f', max: 228 }));
                ui.button('go', w - 236, h - 34, 116, 26, 'Queimar!', start, { def: true, bold: true, icon: 'burner', disabled: !!run });
                ui.button('cl', w - 112, h - 34, 98, 26, 'Fechar', () => win.close(), { disabled: !!run });
            }
        });
        return win;
    });
}

/** Face gravada do CD-R: a área queimada escurece do miolo para a borda. */
function disc(c, x, y, r, a, k, kind, laser) {
    if (!kind) {
        blob(c, x, y, r, r, '#d8d5c8', '#b0ab98', 1.5);
        blob(c, x, y, r * 0.14, r * 0.14, '#ece9d8', '#b0ab98');
        return;
    }
    blob(c, x + 2, y + 4, r, r, 'rgba(0,0,0,.18)');
    blob(c, x, y, r, r, kind === 'cdr' ? rgrad(c, x, y, r, '#c9e8c4', '#8fd0b4', '#5fb0a8') : rgrad(c, x, y, r, '#f0f4fa', '#c2ccdc', '#9aa6ba'), '#6f8a8a');
    const r0 = r * 0.3;
    if (k > 0) blob(c, x, y, r0 + (r * 0.96 - r0) * Math.sqrt(k), r0 + (r * 0.96 - r0) * Math.sqrt(k), 'rgba(20,90,80,.42)');
    // reflexos em leque
    const g = c.createConicGradient(a % 6.283, x, y);
    const cols = ['rgba(255,255,255,0)', 'rgba(255,255,255,.75)', 'rgba(255,120,190,.35)', 'rgba(120,220,255,.35)', 'rgba(255,255,255,0)'];
    for (let q = 0; q < 2; q++) cols.forEach((s, i) => g.addColorStop(q * 0.5 + i * 0.05, s));
    g.addColorStop(1, 'rgba(255,255,255,0)');
    blob(c, x, y, r - 1, r - 1, g);
    blob(c, x, y, r0, r0, 'rgba(255,255,255,.75)', 'rgba(0,60,60,.35)');
    blob(c, x, y, r * 0.13, r * 0.13, '#ece9d8', '#6f8a8a');
    if (laser) {
        const lr = r0 + (r * 0.96 - r0) * Math.sqrt(k);
        blob(c, x, y + lr, 7, 7, rgrad(c, x, y + lr, 7, '#fff', 'rgba(255,60,20,.9)', 'rgba(255,60,20,0)'));
    }
}
