/** Três cartões-postais do José Menino. As miras apontam para as peças em
 * escala real, abaixo dos rótulos do guia. O álbum usa o quadro que o jogador
 * enquadrou, sem o HUD e sem fazer uma segunda renderização da cidade. */
import { spotById } from './catalogo.js';

function subject(id, name, y, min, max, radius) {
    const { lx, lz } = spotById(id);
    return { id, name, x: lx, z: lz, y, min, max, radius };
}

const start = spotById('descobrimento');
export const FOTO = {
    id: 'foto', name: 'Postais do José Menino', x: start.x, z: start.z,
    description: 'Fotografe três esculturas nos jardins do José Menino.',
    shots: [
        subject('descobrimento', 'Velas do Descobrimento', 6.5, 8, 19, 3.6),
        subject('surfista', 'Monumento ao Surfista', 4.5, 8, 16, 6.6),
        subject('pioneiro', 'Pioneiro do Surfe', 4.9, 5, 14, 2.1)
    ]
};

// Desvios da mira em frações do lado menor da tela. O quadrado tem 24vmin.
export function photoHint(target, distance, speed, dx, dy, behind) {
    if (behind || Math.abs(dx) > 0.12) return dx < 0 ? 'Arraste para a esquerda' : 'Arraste para a direita';
    if (Math.abs(dy) > 0.12) return dy < 0 ? 'Arraste para cima' : 'Arraste para baixo';
    if (distance > target.max) return `Aproxime-se até ${target.max} m`;
    if (distance < target.min) return 'Dê alguns passos para trás';
    if (speed > 1) return 'Pare para fotografar';
    return '';
}

function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
}

/** Uma tira vertical ao jogar em paisagem, um tríptico no celular em pé.
 * Menos de 2 megapixels ao todo, mesmo com tela Retina. */
function album(portrait) {
    const canvas = document.createElement('canvas');
    const w = portrait ? 460 : 960;
    const h = portrait ? 820 : 540;
    canvas.width = portrait ? 3 * w + 96 : w + 48;
    canvas.height = portrait ? 980 : 1900;
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff8e9';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#132b33';
    g.font = 'bold 40px Georgia, serif';
    g.fillText(FOTO.name, 24, 59);
    g.font = 'bold 20px system-ui';
    g.fillText('SANTOS   /   SP', canvas.width - 200, 56);
    return {
        canvas,
        add(i, source) {
            const x = portrait ? 24 + i * (w + 24) : 24;
            const y = portrait ? 88 : 88 + i * (h + 60);
            const scale = Math.min(source.width / w, source.height / h);
            const sw = w * scale;
            const sh = h * scale;
            g.drawImage(source, (source.width - sw) / 2, (source.height - sh) / 2, sw, sh, x, y, w, h);
            g.fillText(`0${i + 1}   /   ${FOTO.shots[i].name}`, x, y + h + 33);
        }
    };
}

export class Foto {
    constructor(app, onComplete) {
        this.app = app;
        this.onComplete = onComplete;
        this.point = app.camera.position.clone();
    }

    get target() { return this.active ? FOTO.shots[this.index] : null; }
    get action() { return 'Fotografar'; }

    start() {
        this.stop();
        this.dismissDownload?.();
        const { rig, ui } = this.app;
        this.app.goTo(FOTO.x, FOTO.z, 0.3, -0.04);
        this.previous = rig.eyes;
        rig.eyes = { ...rig.eyes, foot: true, bike: true };
        rig.snap(this.app.player);
        this.index = 0;
        this.active = true;
        this.panel = document.createElement('div');
        this.panel.className = 'photo-kit';
        this.panel.innerHTML = `
            <div class="photo-info">
                <div class="photo-count mono"></div>
                <div><strong></strong><span role="status"></span></div>
            </div>
            <div class="photo-focus" aria-hidden="true"><i></i></div>`;
        this.counter = this.panel.querySelector('.photo-count');
        this.name = this.panel.querySelector('strong');
        this.hint = this.panel.querySelector('span');
        this.arrow = this.panel.querySelector('i');
        ui.els.hud.append(this.panel);
    }

    update() {
        const target = this.target;
        if (!target) return;
        const { camera, player, rig } = this.app;
        const distance = Math.hypot(target.x - player.x, target.z - player.z);
        const p = this.point.set(target.x, target.y, target.z).applyMatrix4(camera.matrixWorldInverse);
        const behind = p.z >= -camera.near;
        if (!behind) p.applyMatrix4(camera.projectionMatrix);
        const dx = behind ? Math.sign(p.x) || 1 : p.x * Math.max(1, camera.aspect) * 0.5;
        const dy = behind ? 0 : -p.y * Math.max(1, 1 / camera.aspect) * 0.5;
        let advice = photoHint(target, distance, player.speed, dx, dy, behind);
        if (!advice) {
            // A peça tem volume próprio (fonte, pedestal). Ignorar só a última
            // parte do raio e rejeitar obstáculos mais próximos do fotógrafo.
            const c = camera.position;
            p.set(target.x, target.y, target.z).sub(c);
            const reach = p.length() - target.radius;
            if (rig._clearance(c.x, c.y, c.z, p.normalize(), reach) < reach - 0.01) advice = 'Procure um ângulo livre';
        }
        this.panel.classList.toggle('in-focus', !advice);
        this.arrow.hidden = !behind && Math.max(Math.abs(dx), Math.abs(dy)) <= 0.12;
        if (!this.arrow.hidden) this.arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad) translateX(16vmin)`;
        setText(this.counter, `${this.index + 1}/3`);
        setText(this.name, target.name);
        setText(this.hint, `${Math.round(distance)} m · ${advice || 'Foto no ponto'}`);
        this.advice = advice;
    }

    act() {
        if (!this.target || this.pending) return;
        if (this.advice) return this.app.ui.toast(this.advice, 1500);
        this.pending = true;
    }

    /** O WebGL descarta o quadro depois de exibi-lo. Copiar só no disparo, no
     * mesmo ciclo que post.render(), sem preserveDrawingBuffer nem leitura contínua. */
    afterRender() {
        if (!this.pending) return;
        this.pending = false;
        const { canvas, rig, ui, audio, paused } = this.app;
        if (paused || rig.phase !== 'walk' || !this.target || this.advice !== '') return;
        this.album ??= album(canvas.height > canvas.width);
        this.album.add(this.index++, canvas);
        if (!rig.reducedMotion) {
            const flash = document.createElement('div');
            flash.className = 'photo-flash';
            ui.els.hud.append(flash);
            flash.animate([{ opacity: 0.35 }, { opacity: 0 }], 210).onfinish = () => flash.remove();
        }
        if (this.index === FOTO.shots.length) {
            this.offerDownload(this.album.canvas);
            this.onComplete();
        } else {
            audio.chime(false);
            this.update();
        }
    }

    archive() {
        if (!this.album || !this.index) return null;
        // Codifica só após um novo disparo, nunca a cada quadro ou pausa.
        if (this.saved?.index !== this.index) this.saved = {
            index: this.index, jpg: this.album.canvas.toDataURL('image/jpeg', .81)
        };
        return this.saved;
    }

    restore(image, index) {
        this.index = index;
        this.album = album(image.width > image.height);
        this.album.canvas.getContext('2d').drawImage(image, 0, 0);
    }

    offerDownload(canvas) {
        const link = document.createElement('a');
        link.className = 'photo-download';
        link.download = 'santos-jose-menino.jpg';
        link.textContent = 'Baixar os três postais';
        link.href = '#';
        const dismiss = () => {
            clearTimeout(timer);
            link.remove();
            this.dismissDownload = null;
        };
        const timer = setTimeout(dismiss, 30000);
        this.dismissDownload = dismiss;
        // Só codificar o JPEG se o jogador pedir o arquivo.
        link.onclick = () => {
            link.href = canvas.toDataURL('image/jpeg', 0.92);
            setTimeout(dismiss, 0);
        };
        this.app.ui.els.hud.append(link);
    }

    stop() {
        if (!this.active) return;
        this.active = this.pending = false;
        this.advice = null;
        this.saved = this.album = null;
        this.panel.remove();
        this.app.rig.eyes = this.previous;
    }
}
