/** labels — nomes na cena, presos a pontos do mundo; em tela estreita, um por vez. */
import * as THREE from 'three';
import { clamp } from '../../shared/gfx/core.js';
import { kasatoPose } from './config.js';
import { LABELS } from './story.js';

export function createLabels(root, camera) {
    const tags = LABELS.map((l) => {
        const e = document.createElement('p');
        const name = document.createElement('span');
        name.textContent = l.text;
        e.append(name);
        e.hidden = true;
        root.append(e);
        return { ...l, e, w: 0 };
    });
    const used = [];
    const v = new THREE.Vector3();
    const pose = {};
    const anchor = (l, t) => {
        if (!l.ship) return v.fromArray(l.fn ? l.fn(t) : l.at);
        kasatoPose(t, pose);
        const [x, y, z] = l.ship;
        const c = Math.cos(pose.heading);
        const s = Math.sin(pose.heading);
        return v.set(pose.x + x * c + z * s, y, pose.z - x * s + z * c);
    };
    return {
        update(t, on) {
            const w = root.clientWidth;
            const h = root.clientHeight;
            const most = w < 600 ? 1 : 3;
            let shown = 0;
            used.length = 0;
            for (const l of tags) {
                const fade = on ? clamp(Math.min(t - l.t0, l.t1 - t) / 0.5, 0, 1) : 0;
                let ok = fade > 0 && shown < most;
                if (ok) {
                    anchor(l, t).project(camera);
                    const x = (v.x * 0.5 + 0.5) * w;
                    const y = (0.5 - v.y * 0.5) * h;
                    ok = v.z < 1 && x > 24 && x < w - 24 && y > 88 && y < h * 0.8;
                    if (ok) {
                        l.e.hidden = false;
                        l.w ||= l.e.offsetWidth;
                        const cx = clamp(x, l.w / 2 + 8, w - l.w / 2 - 8);
                        // nome que cairia sobre outro sobe para a linha de cima
                        let up = 0;
                        for (const o of used) if (Math.abs(o.x - cx) < (o.w + l.w) / 2 + 10 && Math.abs(o.y - (y - up)) < 30) up = y - o.y + 30;
                        used.push({ x: cx, y: y - up, w: l.w });
                        l.e.style.transform = `translate(${cx.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
                        l.e.style.setProperty('--up', `${up.toFixed(1)}px`);
                        l.e.style.setProperty('--dx', `${(x - cx).toFixed(1)}px`);
                        l.e.style.opacity = fade;
                        shown++;
                    }
                }
                if (!ok && !l.e.hidden) l.e.hidden = true;
            }
        }
    };
}
