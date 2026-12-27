/** HUD em DOM: objetivo, barras, marcadores projetados, mira, legendas e avisos. */
import * as THREE from 'three';

const _p = new THREE.Vector3();
const $ = (id) => document.getElementById(id);
const MARKS = 12;

export class Hud {
    constructor() {
        this.cache = new Map();
        this.marks = Array.from({ length: MARKS }, () => {
            const el = document.createElement('div');
            el.className = 'mark';
            el.innerHTML = '<i></i><span><b></b><small></small></span>';
            el.hidden = true;
            $('marks').append(el);
            return { el, i: el.firstChild, b: el.querySelector('b'), s: el.querySelector('small') };
        });
        this.queue = [];
        this.lineT = 0;
        this.dim = 1;
    }

    set(id, text) {
        if (this.cache.get(id) === text) return;
        this.cache.set(id, text);
        $(id).textContent = text;
    }

    style(id, prop, v) {
        const k = id + prop;
        if (this.cache.get(k) === v) return;
        this.cache.set(k, v);
        $(id).style.setProperty(prop, v);
    }

    show(id, on) {
        const k = id + '#';
        if (this.cache.get(k) === on) return;
        this.cache.set(k, on);
        $(id).hidden = !on;
    }

    say(lines) { this.queue.push(...lines); }

    mute() {
        this.queue.length = 0;
        this.lineT = 0;
        $('subtitle').hidden = true;
    }

    /** Tempo de leitura: 1,4 s + 52 ms por caractere. */
    lines(dt, onLine) {
        this.lineT -= dt;
        if (this.lineT > 0) return;
        const next = this.queue.shift();
        const box = $('subtitle');
        box.hidden = !next;
        if (!next) return;
        $('speaker').textContent = next[0];
        box.dataset.who = next[0];
        $('line').textContent = next[1];
        this.lineT = 1.4 + next[1].length * 0.052;
        onLine?.();
    }

    flash(k = 1) {
        const f = $('flash');
        f.getAnimations().forEach((a) => a.cancel());
        f.animate([{ opacity: 0.75 * k * this.dim }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    }

    update(dt, g) {
        const { flight, mission, combat, camera } = g;
        const goal = mission.goal;
        this.set('goalText', goal.text);
        this.set('goalCount', goal.total ? `${goal.value}/${goal.total}` : '');
        this.show('timer', goal.time !== undefined);
        if (goal.time !== undefined) {
            const s = Math.max(0, Math.ceil(goal.time));
            this.set('timer', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
            $('timer').toggleAttribute('data-low', s <= 20);
        }
        this.show('goalBar', !!goal.bar);
        if (goal.bar) {
            this.set('goalBarName', goal.bar.label);
            this.style('goalFill', '--v', goal.bar.value.toFixed(3));
        }
        this.show('goalBar2', !!goal.extra);
        if (goal.extra) {
            this.set('goalBarName2', goal.extra.label);
            this.style('goalFill2', '--v', goal.extra.value.toFixed(3));
        }
        this.style('healthFill', '--v', (flight.health / 100).toFixed(3));
        this.style('energyFill', '--v', (flight.energy / 100).toFixed(3));
        $('healthFill').toggleAttribute('data-low', flight.health < 35);
        this.set('speed', String(Math.round(flight.v.length() * 3.6)));
        this.set('height', g.city ? `${Math.max(0, Math.round(flight.p.y))} m` : '408 km');

        const w = innerWidth, h = innerHeight;
        // margem do anel de setas: fora do alcance dos botões e do objetivo
        const cx = w / 2, cy = h / 2, rx = w / 2 - (w < 600 ? 34 : 70), ry = h / 2 - (h < 520 ? 62 : 130);
        for (let i = 0; i < MARKS; i++) {
            const m = this.marks[i], q = mission.marks[i];
            if (!q) { if (!m.el.hidden) m.el.hidden = true; continue; }
            const dist = q.p.distanceTo(flight.p);
            _p.copy(q.p).project(camera);
            const behind = _p.z > 1;
            let x = _p.x * w / 2 * (behind ? -1 : 1), y = -_p.y * h / 2 * (behind ? -1 : 1);
            const out = behind || Math.abs(x) > rx || Math.abs(y) > ry;
            if (out) {
                if (behind && Math.hypot(x, y) < 1) y = 1;
                const k = 1 / Math.max(Math.abs(x) / rx, Math.abs(y) / ry, 1e-4);
                x *= k; y *= k;
            }
            m.el.hidden = false;
            m.el.dataset.kind = q.kind;
            m.el.toggleAttribute('data-out', out);
            m.el.style.transform = `translate(${(cx + x).toFixed(1)}px, ${(cy + y).toFixed(1)}px)`;
            m.i.style.transform = out ? `rotate(${(Math.atan2(y, x) * 57.3).toFixed(0)}deg)` : '';
            if (m.label !== q.label) m.b.textContent = m.label = q.label;
            const d = dist >= 1000 ? `${(dist / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(dist / 5) * 5} m`;
            if (m.dist !== d) m.s.textContent = m.dist = d;
        }
        const lock = combat.lock;
        this.show('lock', !!lock);
        if (lock) {
            _p.copy(lock.p).project(camera);
            $('lock').style.transform = `translate(${(cx + _p.x * w / 2).toFixed(1)}px, ${(cy - _p.y * h / 2).toFixed(1)}px)`;
        }
        // mira: 90 m à frente, no rumo real do voo
        _p.copy(flight.p).addScaledVector(flight.fwd, 90).project(camera);
        $('reticle').style.transform = `translate(${(cx + _p.x * w / 2).toFixed(1)}px, ${(cy - _p.y * h / 2).toFixed(1)}px)`;
    }
}
