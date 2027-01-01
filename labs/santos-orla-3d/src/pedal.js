import { transact } from './caderno.js';
/**
 * Contra-relógio opcional entre os canais 1 e 6. A distância é a do modelo.
 * A roda dianteira cruza cada faixa uma única vez. Errar o arco soma 3 s,
 * sem interromper a volta. O relógio só anda após a largada e fora da pausa.
 */
import * as THREE from 'three';
import { CANALS, LAND_Y, warpZ } from './config.js';

// z dos arcos no corte canônico (a ciclovia vai de 3,6 a 6,6 m); a posição real sai de warpZ
export const startX = CANALS[0].x;
const gates = CANALS.slice(1, 6).map((c, i) => ({ x: c.x, z: i % 2 ? 4.42 : 5.78, name: c.name }));
const LENGTH = (gates.at(-1).x - startX) / 1000;
function format(seconds) {
    const tenths = Math.round(seconds * 10);
    return Math.floor(tenths / 600) + ':' + ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
}

export class Pedal {
    constructor(scene) {
        this.panel = document.getElementById('racePanel');
        this.hud = document.getElementById('hud');
        this.title = document.getElementById('raceTitle');
        this.clock = document.getElementById('raceClock');
        this.meter = document.getElementById('raceMeter');
        this.best = document.getElementById('raceBest');
        this.gate = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({ color: 0xffca62 });
        const bar = (x, y, z, w, h, d) => {
            const piece = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
            piece.position.set(x, y, z);
            this.gate.add(piece);
        };
        for (const side of [-1, 1]) bar(0, 1.25, 0.58 * side, 0.07, 2.5, 0.056);
        bar(0, 2.5, 0, 0.08, 0.08, 1.22);
        bar(0, 0, 0, 0.65, 0.022, 1.16);
        this.gate.visible = this.active = false;
        scene.add(this.gate);
    }

    record(best) {
        this.best.textContent = best ? 'Melhor tempo · ' + format(best) : LENGTH.toFixed(1).replace('.', ',') + ' km · Contra-relógio';
    }

    start(player) {
        player.reset(startX, warpZ(startX, 5.78), Math.PI / 2);
        if (player.skate.on) player.toggleSkate();
        if (!player.riding) player.toggleBike();
        this.gate.visible = this.active = player.onCourse = true;
        this.panel.hidden = false;
        this.hud.classList.add('racing');
        this.elapsed = this.faults = this.next = 0;
        this.feedbackUntil = 0;
        this.showGate();
        this.title.textContent = matchMedia('(pointer: coarse)').matches ? 'Empurre o controle para pedalar' : '↑ pedala · Shift acelera · ← → viram';
        this.clock.textContent = '0:00.0';
        this.meter.style.transform = 'scaleX(0)';
    }

    showGate() {
        const gate = gates[this.next];
        this.gate.position.set(gate.x, LAND_Y, warpZ(gate.x, gate.z));
    }

    stop(player) {
        this.gate.visible = this.active = player.onCourse = false;
        this.hud.classList.remove('racing');
        this.panel.hidden = true;
    }

    update(dt, app) {
        const p = app.player;
        if (!this.elapsed && p.speed < 0.01) return;
        this.elapsed += dt;
        const front = p.x + 0.53;
        const gate = gates[this.next];
        if (front >= gate.x) {
            const hit = Math.abs(p.cz - gate.z) <= 0.58;
            if (!hit) this.faults++;
            this.next++;
            if (this.next === gates.length) {
                this.stop(p);
                const result = this.elapsed + 3 * this.faults;
                this.won = true;
                const pb = !app.settings.pedalBest || result < app.settings.pedalBest;
                if (pb) {
                    app.settings.pedalBest = result;
                    app.saveSettings();
                    this.record(result);
                }
                const prize = 15 * (gates.length - this.faults);
                transact(app, 'Pedal dos canais', prize);
                app.ui.toast((pb ? 'Novo recorde' : 'Chegada') + ' · ' + format(result) +
                    (this.faults ? ' (inclui +' + this.faults * 3 + ' s)' : ' · 5 de 5 arcos') + ' · + R$ ' + prize, 6000);
                app.audio.chime(true);
                return;
            }
            this.showGate();
            this.feedbackUntil = this.elapsed + 1.4;
            this.title.textContent = gate.name + (hit ? ' · Acertou!' : ' · +3 s');
            if (hit) app.audio.chime();
        }
        if (this.elapsed >= this.feedbackUntil) {
            const next = gates[this.next];
            const label = next.name + ' · ' + Math.ceil(next.x - front) + ' m · ' + (next.z > 5 ? 'Direita' : 'Esquerda');
            if (this.title.textContent !== label) this.title.textContent = label;
        }
        const time = format(this.elapsed + 3 * this.faults);
        if (this.clock.textContent !== time) this.clock.textContent = time;
        this.meter.style.transform = 'scaleX(' + Math.max(0, (p.x - startX) / (gates.at(-1).x - startX)) + ')';
    }
}
