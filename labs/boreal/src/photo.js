/**
 * Modo foto: o mundo para e a câmera gira livre em torno dela.
 * Arrastar gira · roda ou pinça aproxima · lente 18°–80° · hora só nas cidades.
 */
import * as THREE from 'three';
import { clamp } from '../../shared/gfx/core.js';

const $ = (id) => document.getElementById(id);
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();

export class Photo {
    constructor(g) {
        this.g = g;
        this.a = this.e = 0;
        this.d = 7;
        const stage = $('stage'), fingers = new Map();
        const active = () => g.state === 'photo';
        let gap = 0;
        const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
        stage.addEventListener('pointerdown', (e) => {
            if (!active()) return;
            fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            try { stage.setPointerCapture(e.pointerId); } catch { /* toque já encerrado */ }
            if (fingers.size === 2) gap = spread();
        });
        stage.addEventListener('pointermove', (e) => {
            const f = fingers.get(e.pointerId);
            if (!f || !active()) return;
            const dx = e.clientX - f.x, dy = e.clientY - f.y;
            f.x = e.clientX;
            f.y = e.clientY;
            if (fingers.size === 1) {
                this.a -= dx * 0.006;
                this.e = clamp(this.e + dy * 0.005, -1.3, 1.4);
            } else if (fingers.size === 2) {
                const s = spread();
                this.zoom(gap / Math.max(1, s));
                gap = s;
            }
        });
        for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, (e) => fingers.delete(e.pointerId));
        stage.addEventListener('wheel', (e) => {
            if (!active()) return;
            e.preventDefault();
            this.zoom(Math.exp(e.deltaY * 0.001));
        }, { passive: false });
        $('photoHour').addEventListener('input', (e) => g.setHour(+e.target.value));
        $('photoSave').addEventListener('click', () => this.save());
        $('photoClose').addEventListener('click', () => this.close());
    }

    zoom(k) { this.d = clamp(this.d * k, 2.6, 90); }

    open() {
        const { g } = this;
        const { camera, flight } = g;
        this.back = g.state;
        this.hour = g.hour;
        this.fov = camera.fov;
        _p.subVectors(camera.position, flight.p);
        this.d = clamp(_p.length(), 3, 40);
        this.a = Math.atan2(_p.x, _p.z);
        this.e = Math.asin(clamp(_p.y / _p.length(), -1, 1));
        $('photoLens').value = 46;
        $('photoHourRow').hidden = !g.city;
        $('photoHour').value = g.hour ?? 12;
        g.ui('photo');
    }

    close() {
        const { g } = this;
        if (g.city) g.setHour(this.hour);
        g.setFov(this.fov);
        g.ui(this.back);
        if (this.back !== 'pause') g.pause(true);
    }

    frame() {
        const { g } = this;
        const { camera, flight, boreal } = g;
        const c = Math.cos(this.e);
        camera.position.set(flight.p.x + Math.sin(this.a) * c * this.d, flight.p.y + Math.sin(this.e) * this.d, flight.p.z + Math.cos(this.a) * c * this.d);
        g.city?.resolve(camera.position, 0.8, _n);
        camera.up.set(0, 1, 0);
        camera.lookAt(flight.p);
        g.setFov(+$('photoLens').value);
        boreal.portrait.position.copy(camera.position);
        boreal.portrait.position.y += 2;
        boreal.portrait.intensity = 10;
    }

    /** O quadro é lido logo após o desenho: o buffer não é preservado entre quadros. */
    save() {
        const { g } = this;
        this.frame();
        if (!g.stage.render(0)) return;
        $('scene').toBlob((blob) => {
            if (!blob) return;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `boreal-${g.data.id}.png`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }, 'image/png');
        g.audio.play('ring');
    }
}
