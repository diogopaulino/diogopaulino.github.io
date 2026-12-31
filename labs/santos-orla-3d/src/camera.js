/**
 * Câmera: descida aérea → passeio (primeira ou terceira pessoa), mapa e drone.
 *
 * O rumo da vista é `player.look`, já suavizado por mira.js. `eyes` guarda a vista preferida a
 * pé e na bike; as duas começam em terceira pessoa.
 * Inclinação: em terceira pessoa a mão leva `pitch` só de 0,04 a 0,5 rad. Andando sem mexer na
 *   vista por 0,8 s ela volta devagar ao repouso (0,2 rad; λ = 1,2).
 *
 * Primeira pessoa: olho a 1,66 m da sola; balanço do passo de até 2 cm (some com movimento
 *   reduzido) e campo de visão vertical de 70°, +6° na disparada. Em retrato o ângulo abre até
 *   88° para não virar uma fresta: v = 2·atan(tan(h/2)/aspecto), h = 58°.
 * Terceira pessoa ("braço de mola", como nos jogos de mundo aberto):
 *   pivô = cabeça do visitante, suavizado (λ = 14) para absorver o balanço do passo;
 *   dir = (−sin ψ·cos p, sin p, −cos ψ·cos p);  pos = pivô + dir · braço
 *   braço = min(distância desejada, primeira colisão − 0,35 m):
 *     colisões em 2D (plano XZ) contra a fachada dos prédios (z = −29,6), e os
 *     obstáculos sólidos (círculos/retângulos, com altura opcional `h`);
 *   o braço encurta na hora (nunca atravessa parede) e volta a abrir devagar (λ = 3).
 *   A câmera nunca desce abaixo do chão (+0,35 m).
 * Dirigindo: braço de 6,2 m (13,5 m no ônibus) + 0,05 m por m/s, pivô a 1,5 m do piso e campo de
 *   visão de 60° + 14° até 40 m/s. Sem mexer na vista por 0,7 s ela volta para trás do carro, no
 *   rumo médio entre a carroceria e o movimento (λ = 1,2 + v/9), o que deixa a derrapagem à vista.
 *   `back` olha para trás. Em primeira pessoa a câmera fica no capô.
 * Nas ruas transversais o braço para onde o corredor da rua acaba (malha.js).
 * Troca de vista: 0,3 s, em volta do visitante. De modo (mapa/drone → passeio): 0,9 s.
 * Drone: spline Catmull-Rom fechada ao longo da orla, percorrida a ~13 m/s, olhando
 *   um ponto mais à frente na própria curva projetado no calçadão.
 * Visita: enquadramento de um ponto do catálogo; a câmera balança em volta do alvo num arco
 *   de até 12° ou 9 m (o que for menor), a partir da pose da foto.
 * Mapa: eixo longo da orla alinhado ao maior lado da tela.
 */
import * as THREE from 'three';
import { INTRO, ZONES, PLACES, WORLD_WEST, WORLD_EAST, worldGroundY as groundY, warpZ } from './config.js';
import { clamp, damp, lerp, smoothstep } from '../../shared/gfx/core.js';
import { streetGap } from './malha.js';

// Voo do drone: ida baixa sobre o jardim e a areia, volta alta pelo mar. Um ponto a cada
// ~470 m; [x, altura, z no corte canônico] e o z real sai de warpZ (a orla muda de largura).
const DRONE_POINTS = [];
{
    const out = [[34, 150], [16, 84], [11, 58], [20, 96], [9, 50], [26, 20], [46, 112], [15, 44], [9, 60], [22, 96], [14, 62]];
    const n = 16;
    for (let k = 0; k <= n; k++) {
        const x = WORLD_WEST + 260 + ((WORLD_EAST - WORLD_WEST - 520) * k) / n;
        const [y, z] = out[k % out.length];
        DRONE_POINTS.push([x, y, warpZ(x, z)]);
    }
    for (let k = n; k >= 0; k -= 2) {
        const x = WORLD_WEST + 260 + ((WORLD_EAST - WORLD_WEST - 520) * k) / n;
        DRONE_POINTS.push([x, 70 + 40 * Math.sin(k), warpZ(x, 250) + 60]);
    }
}
const FACADE_Z = ZONES.buildFront + 0.4; // corte canônico; o recuo real sai de warpZ
const ARM_MARGIN = 0.35;
const ARM_MIN = 0.6;
const EYE = 1.66;
const REST = 0.2;
const TILT = { inside: [-1.25, 1.5], outside: [0.04, 0.5] };
const TAN_H = Math.tan((58 * Math.PI) / 360);
const DEG = 180 / Math.PI;
const how = (player) => (player.car ? 'car' : player.riding ? 'bike' : 'foot');
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class OrlaCamera {
    constructor(camera) {
        this.camera = camera;
        this.baseNear = camera.near;
        this.baseFar = camera.far;
        this.mode = 'tourist';
        this.phase = 'menu'; // menu | intro | walk | map | cinematic | visit
        this.introT = 0;
        this.pitch = REST;   // + = para baixo
        this.calm = 0;       // s sem inclinar a vista
        this.aim = false;    // mirando: a câmera encosta no ombro direito
        this.aimK = 0;
        this.idle = 9;       // s sem girar a vista
        this.dist = 4.6;
        this.eyes = { foot: false, bike: false, car: false }; // primeira pessoa?
        this.back = false;   // olhando para trás no carro
        this.shake = 0;      // tranco de batida (m)
        this.zoom = 1;       // roda do mouse / pinça: 0,6–1,8 × distância
        this.arm = 4.6;
        this.pivot = new THREE.Vector3();
        this.look = new THREE.Vector3();
        this.pos = new THREE.Vector3();
        this.focus = new THREE.Vector3(); // centro da sombra / foco de DoF
        this.focusDist = 8;
        this.droneT = 0;
        this.curve = new THREE.CatmullRomCurve3(DRONE_POINTS.map((p) => new THREE.Vector3(...p)), true, 'catmullrom', 0.5);
        this.curveLen = this.curve.getLength();
        this._a = new THREE.Vector3();
        this._b = new THREE.Vector3();
        this._dir = new THREE.Vector3();
        this.fromPos = new THREE.Vector3();
        this.fromLook = new THREE.Vector3();
        this.fromQuat = new THREE.Quaternion();
        this.toQuat = new THREE.Quaternion();
        this.swapT = 1;      // troca de vista em curso (0 → 1)
        this.inside = false;
        this.blendT = 1;
        this.menuT = 0;
        this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.blockers = [];
        this.walkReady = false;
    }

    startIntro() {
        this._skip = false;
        this.inside = this.eyes.foot;
        this.phase = 'intro';
        this.introT = 0;
        this.fromPos.copy(this.camera.position);
        this.fromLook.copy(this.look);
        this.fromFov = this.camera.fov;
    }

    /** Pula a descida aérea (toque/tecla): termina com uma mistura curta. */
    skipIntro() {
        if (this.phase === 'intro') this._skip = true;
    }

    setFov(fov) {
        if (Math.abs(this.camera.fov - fov) > 0.01) {
            this.camera.fov = fov;
            this.camera.updateProjectionMatrix();
        }
    }

    /** Planos de corte: os do passeio valem em toda fase, menos no mapa (câmera a quilômetros). */
    setRange(near = this.baseNear, far = this.baseFar) {
        const cam = this.camera;
        if (Math.abs(cam.near - near) > 1e-3 || Math.abs(cam.far - far) > 0.5) {
            cam.near = near;
            cam.far = far;
            cam.updateProjectionMatrix();
        }
    }

    setMode(mode) {
        const wasWalk = this.phase === 'walk';
        if (mode !== this.mode) this.pitch = REST;
        this.mode = mode;
        if (mode === 'map') this.phase = 'map';
        else if (mode === 'cinematic') {
            // o drone decola do trecho da ida mais perto de onde o visitante está
            if (this.phase !== 'cinematic') {
                let best = Infinity;
                for (let k = 0; k < 160; k++) {
                    const t = (k / 160) * 0.62;
                    const d = Math.abs(this.curve.getPointAt(t, this._a).x - this.focus.x);
                    if (d < best) {
                        best = d;
                        this.droneT = t;
                    }
                }
            }
            this.phase = 'cinematic';
        }
        else {
            this.phase = 'walk';
            if (!wasWalk && !this.reducedMotion) this._beginBlend();
            else this.walkReady = false;
        }
    }

    /** Enquadra um ponto do catálogo: view = { eye, at, fov } em coordenadas do mundo. */
    visit(view) {
        this.view = view;
        this.viewT = 0;
        this.viewShift = [0, 0];
        this.phase = 'visit';
    }

    _beginBlend() {
        this.fromPos.copy(this.camera.position);
        this.fromLook.copy(this.look);
        this.blendT = 0;
        this.walkReady = false;
    }

    /** Inclina a vista `a` rad (+ = para baixo). */
    tilt(a) {
        if (this.phase !== 'walk') return;
        const [lo, hi] = TILT[this.inside ? 'inside' : 'outside'];
        // a chegada a um marco pode começar fora da faixa: daí só se volta para ela, sem salto
        this.pitch = clamp(this.pitch + a, Math.min(lo, this.pitch), Math.max(hi, this.pitch));
        if (Math.abs(a) > 1e-4) this.calm = 0;
    }

    /** Alterna primeira e terceira pessoa para a situação atual (a pé ou de bike). */
    toggleEyes(player) {
        const k = how(player);
        this.eyes[k] = !this.eyes[k];
        return this.eyes[k];
    }

    /** Roda do mouse: aproxima e afasta. Trocar de vista é só no botão ou no V. */
    zoomBy(f) {
        if (!this.inside) this.zoom = clamp(this.zoom * f, 0.6, 1.8);
    }

    /** A câmera está dentro da cabeça? Na bike o corpo fica à vista enquanto se olha para a frente. */
    within(player) {
        if (player.car || (this.inside ? this.swapT < 0.5 : this.swapT > 0.35)) return false;
        return !player.riding || Math.cos(player.look - player.yaw) < 0.25;
    }

    /**
     * Plano próximo do passeio. Encostado numa parede, a quina da tela em primeira pessoa fica a
     * near·√(1 + tan²35° + (aspecto·tan 35°)²) do olho e não pode passar do raio do corpo.
     */
    nearFor(player) {
        const tight = this.phase === 'walk' && this.inside && (player.riding || player.space?.solid(player.x, player.z, 0.95));
        return tight ? 0.16 : this.baseNear;
    }

    /** Distância livre (m, ao longo de dir) do pivô até a 1ª colisão, até `max`. */
    _clearance(px, py, pz, dir, max) {
        const ch = Math.hypot(dir.x, dir.z);
        if (ch < 1e-4) return max;
        const hx = dir.x / ch;
        const hz = dir.z / ch;
        let tH = max * ch; // distância horizontal
        // fachada contínua dos prédios
        const facade = warpZ(px, FACADE_Z);
        if (pz + hz * tH < facade) {
            const from = pz < facade ? 0 : (pz - facade) / -hz;
            for (let t = Math.max(0.6, from); t < tH; t += 0.6) {
                if (streetGap(px + hx * t, pz + hz * t) < 1.9) continue;
                tH = Math.max(from, t - 0.6);
                break;
            }
        }
        for (let i = 0; i < this.blockers.length; i++) {
            const b = this.blockers[i];
            let t = Infinity;
            if (b.r) {
                const r = b.r + 0.2;
                const ox = px - b.x;
                const oz = pz - b.z;
                const bq = ox * hx + oz * hz;
                const c = ox * ox + oz * oz - r * r;
                if (c < 0) continue; // pivô dentro (visitante encostado): ignora
                const disc = bq * bq - c;
                if (disc < 0) continue;
                t = -bq - Math.sqrt(disc);
            } else {
                const x0 = b.x0 - 0.2;
                const x1 = b.x1 + 0.2;
                const z0 = b.z0 - 0.2;
                const z1 = b.z1 + 0.2;
                if (px > x0 && px < x1 && pz > z0 && pz < z1) continue;
                const ix = Math.abs(hx) > 1e-6 ? 1 / hx : 1e6;
                const iz = Math.abs(hz) > 1e-6 ? 1 / hz : 1e6;
                const tx0 = (x0 - px) * ix;
                const tx1 = (x1 - px) * ix;
                const tz0 = (z0 - pz) * iz;
                const tz1 = (z1 - pz) * iz;
                const tmin = Math.max(Math.min(tx0, tx1), Math.min(tz0, tz1));
                const tmax = Math.min(Math.max(tx0, tx1), Math.max(tz0, tz1));
                if (tmax < 0 || tmin > tmax) continue;
                t = tmin;
            }
            if (t < 0 || t >= tH) continue;
            // passa por cima de obstáculos baixos (fontes, bancos)
            if (b.h !== undefined && py + (dir.y / ch) * t > groundY(b.x ?? b.x0, b.z ?? b.z0) + b.h) continue;
            tH = t;
        }
        return tH / ch;
    }

    /**
     * Pose ideal do passeio (sem suavização). Escreve em out/lookOut e devolve o braço.
     * @param {boolean} smooth usa o pivô suavizado (estado) em vez do alvo
     */
    _walkPose(player, out, lookOut, smooth = false) {
        const { car } = player;
        const riding = !!player.riding;
        const yaw = player.look + (this.back ? Math.PI : 0);
        if (car && this.inside) {
            const { v } = car;
            const bus = car.kind === 3;
            const nose = v.spec.L / 2 - (bus ? -0.25 : 1.15);
            out.set(v.x + Math.sin(v.yaw) * nose, v.y + v.spec.H * (bus ? 0.6 : 0.86), v.z + Math.cos(v.yaw) * nose);
            const p = this.pitch - 0.16 - v.pitch;
            lookOut.set(out.x + Math.sin(yaw) * Math.cos(p), out.y - Math.sin(p), out.z + Math.cos(yaw) * Math.cos(p));
            return 0;
        }
        if (this.inside) {
            const still = this.reducedMotion ? 0 : 1;
            const swing = riding || player.air || player.vault ? 0 : still * Math.min(1, player.speed / 3);
            const seat = player.seated || 0;
            // sentado, o olho desce e recua com o corpo
            const h = riding ? 1.7 - 0.09 * player.foot : lerp(EYE, 1.2, seat);
            const lean = riding ? Math.sin(player.lean) * 1.5 : 0;
            const ahead = riding ? 0.2 : 0.02;
            const side = lean + 0.012 * Math.sin(player.phase) * swing;
            const px = seat ? player.root.position.x : player.x;
            const pz = seat ? player.root.position.z : player.z;
            const ry = riding ? player.yaw : yaw;
            out.set(px + Math.sin(ry) * ahead + Math.cos(ry) * side, player.y + h - 0.02 * Math.abs(Math.sin(player.phase)) * swing - (this.reducedMotion ? 0 : player.dip),
                pz + Math.cos(ry) * ahead - Math.sin(ry) * side);
            const p = this.pitch - 0.14;
            lookOut.set(out.x + Math.sin(yaw) * Math.cos(p), out.y - Math.sin(p), out.z + Math.cos(yaw) * Math.cos(p));
            return 0;
        }
        const d = (car ? (car.kind === 3 ? 13.5 : 6.2) + (this.reducedMotion ? 0 : car.v.speed * 0.05) : this.dist * (riding ? 1.12 : 1)) * this.zoom * (1 - 0.56 * this.aimK);
        const px = smooth ? this.pivot.x : player.x;
        const py = smooth ? this.pivot.y : player.y + this._head(player);
        const pz = smooth ? this.pivot.z : player.z;
        const cp = Math.cos(this.pitch);
        const sp = Math.sin(this.pitch);
        // na chegada a um marco a vista aponta para cima: tira o visitante da frente da fachada
        const side = -0.76 * smoothstep(0.02, 0.28, -this.pitch) * (1 - this.aimK) - 0.62 * this.aimK * Math.min(1, this.camera.aspect * 0.95);
        const ox = px + Math.cos(yaw) * side;
        const oz = pz - Math.sin(yaw) * side;
        this._dir.set(-Math.sin(yaw) * cp, sp + 0.25 / Math.max(d, 1), -Math.cos(yaw) * cp).normalize();
        const free = Math.max(ARM_MIN, this._clearance(ox, py, oz, this._dir, d + ARM_MARGIN) - ARM_MARGIN);
        const want = Math.min(d, free);
        let arm = want;
        if (smooth) {
            // encurta na hora; abre devagar
            this.arm = want < this.arm ? want : damp(this.arm, want, 3, this._dt || 0.016);
            arm = this.arm;
        }
        out.set(ox + this._dir.x * arm, py + this._dir.y * arm, oz + this._dir.z * arm);
        const floor = groundY(out.x, out.z) + 0.35;
        if (out.y < floor) out.y = floor;
        // olha um pouco à frente do visitante
        lookOut.set(ox + Math.sin(yaw) * 2.2, py + 0.055 - sp * 0.5, oz + Math.cos(yaw) * 2.2);
        return arm;
    }

    /** Altura do pivô sobre o piso (m). */
    _head(player) {
        return player.car ? (player.car.kind === 3 ? 3 : 1.5) : player.riding ? 1.78 : 1.62;
    }

    /** Compatível com a API antiga (intro e teleporte de depuração). */
    _walkTarget(player, out, lookOut) {
        return this._walkPose(player, out, lookOut, false);
    }

    /** Coloca a câmera de caminhada exatamente no visitante (teleporte, fim da intro). */
    snap(player) {
        this.rode = how(player);
        this.inside = this.eyes[this.rode];
        this.pivot.set(player.x, player.y + this._head(player), player.z);
        this.arm = this._walkPose(player, this.pos, this.look, false);
        this.camera.position.copy(this.pos);
        this.camera.lookAt(this.look);
        this.walkReady = true;
        this.blendT = this.swapT = 1;
        this.fovAt = 0;
    }

    /** Campo de visão vertical do passeio (graus), com o empurrão da velocidade. */
    _walkFov(player, aspect, dt) {
        const base = (this.inside ? 70 : player.car || player.riding ? 60 : 58) - 12 * this.aimK;
        const cap = this.inside ? 88 : 72;
        const rush = this.reducedMotion ? 0 : player.car ? 14 * smoothstep(8, 40, player.speed) : player.riding ? 8 * smoothstep(5, 13.5, player.speed) : 6 * smoothstep(6.8, 9.6, player.speed);
        const want = Math.max(base, Math.min(cap, 2 * Math.atan(TAN_H / aspect) * DEG)) + rush;
        this.fovAt = this.fovAt ? damp(this.fovAt, want, 7, dt) : want;
        return this.fovAt;
    }

    update(dt, player, aspect = 1.6) {
        const cam = this.camera;
        this._dt = dt;
        this.aimK = damp(this.aimK, this.aim ? 1 : 0, 11, dt);
        // o corte é o mesmo na rua e no alto: 16 km guardam o relevo inteiro da baía
        if (this.phase !== 'map') this.setRange(this.camera.near, this.baseFar);
        if (this.phase === 'menu') {
            if (!this.reducedMotion) this.menuT += dt;
            // Travelling paralelo à praia. A enseada ocupa o centro também em retrato.
            const t = this.menuT * 0.056;
            const narrow = 1 - smoothstep(0.5, 1.55, aspect);
            this.setFov(43 + 11 * narrow);
            const mx = PLACES.bandeiras.x + 240;
            this.pos.set(mx + Math.sin(t) * 22, 53 + 6 * Math.cos(t) + narrow * 18, warpZ(mx, 172) + 10 * Math.sin(t * 0.65));
            this.look.set(this.pos.x - 248, 17 - narrow * 13, warpZ(mx - 248, 110) - narrow * 6);
            cam.position.copy(this.pos);
            cam.lookAt(this.look);
            this.focus.set(this.pos.x - 108, 2, warpZ(mx - 108, 52));
            this.focusDist = this.pos.distanceTo(this.look);
            this.walkReady = false;
            return { introProgress: 0, landed: false };
        }

        if (this.phase === 'intro' && this._skip) {
            this._skip = false;
            this.phase = this.mode === 'map' ? 'map' : this.mode === 'cinematic' ? 'cinematic' : 'walk';
            if (this.phase === 'walk') this._beginBlend();
            return { introProgress: 1, landed: true };
        }

        if (this.phase === 'intro') {
            this.introT += dt;
            const u = clamp(this.introT / INTRO.duration, 0, 1);
            const e = u * u * (3 - 2 * u);
            this._walkTarget(player, this._a, this._b);
            // Continua do enquadramento do menu, sobe sobre a baía e alinha a
            // aproximação final com o visitante, sem atravessar as copas.
            const arc = 4 * e * (1 - e);
            this.pos.lerpVectors(this.fromPos, this._a, e);
            this.pos.x -= 100 * arc;
            this.pos.y += 70 * arc;
            this.pos.z += 42 * arc;
            this.look.lerpVectors(this.fromLook, this._b, e);
            cam.position.copy(this.pos);
            cam.lookAt(this.look);
            this.setFov(lerp(this.fromFov, 58, e));
            this.focus.set(this.look.x, 2, this.look.z);
            this.focusDist = this.pos.distanceTo(this.look);
            if (u >= 1) {
                this.phase = this.mode === 'map' ? 'map' : this.mode === 'cinematic' ? 'cinematic' : 'walk';
                if (this.phase === 'walk') this.snap(player);
            }
            return { introProgress: u, landed: u >= 1 };
        }

        if (this.phase === 'map') {
            // A franja útil mede 2h·tan(fov/2). Reserva as bordas para
            // os rótulos do roteiro e gira a costa em retrato.
            this.setFov(40);
            const portrait = aspect < 1;
            const length = WORLD_EAST - WORLD_WEST;
            const span = portrait ? length * 1.06 : (length * 1.04) / aspect;
            const h = Math.max(450, span / (2 * Math.tan(Math.PI / 9)));
            const cx = (WORLD_WEST + WORLD_EAST) / 2;
            this.setRange(h * 0.25, h * 1.5);
            this.pos.set(cx, h, 60 + h * 0.08);
            this.look.set(cx, 0, 60);
            cam.position.copy(this.pos);
            cam.lookAt(this.look);
            if (portrait) cam.rotateZ(-Math.PI / 2);
            // o detalhe continua montado em volta do visitante, para a volta ao passeio
            this.focus.set(player.x, 2, player.z);
            this.focusDist = h;
            this.walkReady = false;
            return { introProgress: 1, landed: true };
        }

        if (this.phase === 'visit') {
            const { eye, at, fov } = this.view;
            if (!this.reducedMotion) this.viewT += dt;
            const dx = eye[0] - at[0];
            const dz = eye[2] - at[2];
            const swing = Math.min(0.21, 9 / Math.hypot(dx, dz)) * Math.sin(this.viewT * 0.22);
            const c = Math.cos(swing);
            const s = Math.sin(swing);
            this.pos.set(at[0] + dx * c - dz * s, eye[1] + 0.25 * (1 - Math.cos(this.viewT * 0.17)), at[2] + dx * s + dz * c);
            this.look.set(at[0], at[1], at[2]);
            // em retrato abre o ângulo para o assunto não sair pelas laterais
            this.setFov(Math.min(78, fov * (1 + 0.55 * (1 - smoothstep(0.5, 1.4, aspect)))));
            cam.position.copy(this.pos);
            cam.lookAt(this.look);
            // gira a câmera para o alvo cair no meio da área que o painel deixa livre (NDC)
            const half = Math.tan(cam.fov * Math.PI / 360);
            cam.rotateY(Math.atan(half * aspect * this.viewShift[0]));
            cam.rotateX(-Math.atan(half * this.viewShift[1]));
            this.focus.copy(this.look);
            this.focusDist = this.pos.distanceTo(this.look);
            this.walkReady = false;
            return { introProgress: 1, landed: true };
        }

        if (this.phase === 'cinematic') {
            this.setFov(48);
            this.droneT = (this.droneT + (dt * 22) / this.curveLen) % 1;
            this.curve.getPointAt(this.droneT, this._a);
            this.curve.getPointAt((this.droneT + 60 / this.curveLen) % 1, this._b);
            this._b.y = 6 + smoothstep(60, 320, this._a.z) * 16;
            this._b.z = lerp(this._b.z, warpZ(this._b.x, 14), 0.62);
            // vindo do mapa (quilômetros acima) o drone não desce em rampa: já começa na rota
            const k = this.pos.distanceToSquared(this._a) > 1500 * 1500 ? 1 : 1 - Math.exp(-2.2 * dt);
            this.pos.lerp(this._a, k);
            this.look.lerp(this._b, k);
            cam.position.copy(this.pos);
            cam.lookAt(this.look);
            this.focus.copy(this.look).setY(2);
            this.focusDist = this.pos.distanceTo(this.look);
            this.walkReady = false;
            return { introProgress: 1, landed: true };
        }

        // passeio
        if (!this.walkReady) {
            const keepFrom = this.blendT < 1;
            const fp = this._a.copy(this.fromPos);
            const fl = this._b.copy(this.fromLook);
            this.snap(player);
            if (keepFrom) {
                this.fromPos.copy(fp);
                this.fromLook.copy(fl);
                this.blendT = 0;
            }
        }
        const inside = this.eyes[how(player)];
        const at = this._a.set(player.x, player.y, player.z);
        if (inside !== this.inside || this.rode !== how(player)) {
            // troca de vista: parte de onde a câmera está, em volta do visitante
            this.fromPos.copy(cam.position).sub(at);
            this.fromQuat.copy(cam.quaternion);
            this.swapT = this.blendT < 1 ? 1 : 0;
            this.inside = inside;
            this.rode = how(player);
            this.pitch = clamp(this.pitch, ...TILT[inside ? 'inside' : 'outside']);
        }
        this.calm += dt;
        this.idle += dt;
        if (this.calm > 0.8 && player.speed > 1) this.pitch = damp(this.pitch, player.car ? 0.17 : REST, 1.2, dt);
        if (player.car && this.idle > 0.7 && player.speed > 1.5) {
            const { v } = player.car;
            const drift = v.u > 3 ? wrap(Math.atan2(v.vx, v.vz) - v.yaw) * 0.5 : 0;
            player.look += wrap(v.yaw + drift - player.look) * (1 - Math.exp(-(1.2 + player.speed / 9) * dt));
        }
        this.setFov(this._walkFov(player, aspect, dt));
        const head = player.y + this._head(player);
        const kp = player.car ? 1 : 1 - Math.exp(-14 * dt);
        this.pivot.x += (player.x - this.pivot.x) * kp;
        this.pivot.y += (head - this.pivot.y) * (1 - Math.exp(-8 * dt));
        this.pivot.z += (player.z - this.pivot.z) * kp;
        this._walkPose(player, this.pos, this.look, true);

        if (this.blendT < 1) {
            this.blendT = Math.min(1, this.blendT + dt / 0.9);
            const e = this.blendT * this.blendT * (3 - 2 * this.blendT);
            cam.position.lerpVectors(this.fromPos, this.pos, e);
            this._b.lerpVectors(this.fromLook, this.look, e);
            cam.lookAt(this._b);
        } else {
            cam.position.copy(this.pos);
            cam.lookAt(this.look);
            if (this.inside && player.riding && !this.reducedMotion) cam.rotateZ(player.lean * 0.4 * Math.cos(player.look - player.yaw));
            if (this.swapT < 1) {
                this.swapT = Math.min(1, this.swapT + dt / 0.3);
                const e = this.swapT * this.swapT * (3 - 2 * this.swapT);
                this.toQuat.copy(cam.quaternion);
                cam.position.lerpVectors(this._b.copy(this.fromPos).add(at), this.pos, e);
                cam.quaternion.copy(this.fromQuat).slerp(this.toQuat, e);
            }
        }
        if (this.shake > 0.002 && !this.reducedMotion) {
            cam.position.x += (Math.random() - 0.5) * this.shake;
            cam.position.y += (Math.random() - 0.5) * this.shake;
            this.shake *= Math.exp(-7 * dt);
        }
        this.focus.set(player.x, player.y, player.z);
        this.focusDist = cam.position.distanceTo(this.focus);
        return { introProgress: 1, landed: true };
    }
}
