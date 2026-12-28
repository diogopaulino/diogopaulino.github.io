/**
 * Leme compartilhado pela tempestade e pela fuga: raia segura, estrelas no mar e física do navio.
 *
 * Raia: pontos [z, x] com z decrescente; entre dois pontos x = x0 + (x1 − x0)·smoothstep(u).
 * Leme s ∈ [−1, 1]: s += entrada·giro·dt; deriva lateral = deriva·s (m/s).
 *   Aventura  solto, volta ao centro com e^(−0,6·dt); encostar na rocha recomeça o trecho.
 *   Fácil     solto, segue a raia: s → (x'(z)·avanço + 1,1·(x_raia − x)) / deriva (λ = 2,4/s).
 *             Encostar na rocha só empurra o casco para o lado mais livre.
 */
import { clamp, damp } from '../utils/math.js?v=50';

/** Proa: metros à frente da origem do navio em que as estrelas são recolhidas. */
const BOW = 9;
const STAR_REACH = 4.2;
const MAX_STRAY = 12;
/** Câmera ao leme: de cima, para ver a rota por sobre a proa. */
export const HELM_VIEW = { distance: 19, height: 5, pitch: 0.46 };
/** Opacidade das velas ao leme. */
export const HELM_SAIL = 0.16;
/** A seta do lado certo pisca quando a raia, AHEAD m à frente, está a mais de HINT m do navio. */
const AHEAD = 13;
const HINT = 1.5;

export function laneX(lane, z) {
    if (z >= lane[0][0]) return lane[0][1];
    for (let i = 1; i < lane.length; i++) {
        const [z1, x1] = lane[i];
        if (z < z1) continue;
        const [z0, x0] = lane[i - 1];
        const u = (z0 - z) / (z0 - z1);
        return x0 + (x1 - x0) * u * u * (3 - 2 * u);
    }
    return lane[lane.length - 1][1];
}

/** Estrelas ao longo da raia, para seguir com o navio. */
export function layStars(level, lane, from, to, step = 5.5) {
    const count = Math.floor((from - to) / step) + 1;
    level.game.stars.layLane(count, (i) => {
        const z = from - i * step;
        return { x: laneX(lane, z), y: 6.4, z };
    }, (s) => level.shipZ - BOW < s.z && Math.abs(s.x - level.shipX) < STAR_REACH);
}

/** Avança o navio um passo. Devolve true se bateu (só no modo Aventura). */
export function sail(level, dt, { lane, speed, drift, turn, rocks, radius }) {
    const g = level.game;
    const easy = g.mode.easy;
    const push = g.input.move.x;
    level.steer += push * dt * turn * (easy ? 1.9 : 1);
    if (Math.abs(push) < 0.1) {
        if (easy) {
            const slope = (laneX(lane, level.shipZ - 1) - laneX(lane, level.shipZ + 1)) / 2;
            const want = (slope * speed + 1.1 * (laneX(lane, level.shipZ) - level.shipX)) / drift;
            level.steer = damp(level.steer, clamp(want, -1, 1), 2.4, dt);
        } else {
            level.steer *= Math.exp(-dt * 0.6);
        }
    }
    level.steer = clamp(level.steer, -1, 1);
    level.shipX += level.steer * drift * dt;
    level.shipZ -= speed * dt;
    if (easy) {
        const x = laneX(lane, level.shipZ);
        level.shipX = clamp(level.shipX, x - MAX_STRAY, x + MAX_STRAY);
    }
    const off = laneX(lane, level.shipZ - AHEAD) - level.shipX;
    g.hud.helmHint(easy && Math.abs(off) > HINT ? Math.sign(off) : 0);
    level.bumpT = Math.max(0, (level.bumpT || 0) - dt);

    for (const rock of rocks) {
        const dx = level.shipX - rock.position.x;
        const dz = level.shipZ - rock.position.z;
        if (Math.hypot(dx, dz) >= radius) continue;
        if (!easy) return true;
        const side = Math.sign(dx || laneX(lane, level.shipZ) - rock.position.x) || 1;
        level.shipX = rock.position.x + side * Math.sqrt(radius * radius - dz * dz);
        level.steer = side * 0.5;
        if (!level.bumpT) {
            g.audio.play('impact');
            g.cameraRig.addShake(0.22, 0.4);
            g.hud.showToast('Opa! Raspou na pedra. Siga as estrelas!', 2.4);
        }
        level.bumpT = 1.2;
    }
    level.group.position.set(level.shipX, 0, level.shipZ);
    return false;
}
