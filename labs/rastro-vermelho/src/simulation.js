/** Deterministic world and riding rules. Distances are metres; time is seconds. */
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export function hash(x, z) {
    const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return n - Math.floor(n); // JS remainder is negative for negative coordinates.
}
export function noise(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    return lerp(lerp(hash(ix, iz), hash(ix + 1, iz), sx), lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), sx), sz) * 2 - 1;
}
export function fbm(x, z, octaves = 4) {
    let value = 0, amplitude = 0.5;
    for (let i = 0; i < octaves; i++) { value += noise(x, z) * amplitude; x *= 2.03; z *= 2.03; amplitude *= 0.5; }
    return value;
}
export const roadX = z => 24 * Math.sin(z * 0.007) + 12 * Math.sin(z * 0.021);
export const roadDistance = (x, z) => Math.abs(x - roadX(z));
const rawHeight = (x, z) => 8 + fbm(x * 0.004, z * 0.004) * 30 + fbm(x * 0.025, z * 0.025, 3) * 3;
export const LANDMARKS = [
    { name: 'Acampamento Aurora', z: 24, offset: -15, kind: 'camp', story: 'Uma carta. Seis destinos. Um último favor.', action: 'Aceitar a entrega', reward: 0 },
    { name: 'Correio de Santa Luz', z: 165, offset: 16, kind: 'town', story: 'A carta chegou. O carteiro precisa de ajuda na estrada.', action: 'Entregar a carta', reward: 25 },
    { name: 'Passagem dos Corvos', z: 340, offset: -10, kind: 'outpost', story: 'Bandidos tomaram a passagem. Abra caminho.', action: 'Inspecionar a passagem', reward: 40, enemies: 3 },
    { name: 'Rancho Boa Esperança', z: 530, offset: 18, kind: 'ranch', story: 'O rancho está isolado. Leve as provisões ao norte.', action: 'Recolher provisões', reward: 35 },
    { name: 'Mina do Sol Poente', z: 745, offset: -12, kind: 'mine', story: 'A última emboscada guarda a entrada da mina.', action: 'Entregar as provisões', reward: 60, enemies: 4 },
    { name: 'Refúgio da Fronteira', z: 970, offset: 12, kind: 'camp', story: 'O oeste se lembra de quem cumpre a palavra.', action: 'Concluir a jornada', reward: 100 }
].map((p, id) => ({ ...p, id, x: roadX(p.z) + p.offset }));
export function terrainHeight(x, z) {
    let y = rawHeight(x, z);
    // Blend a 6 m trail into the hills; flatten each settlement to avoid floating buildings.
    const trail = 1 - clamp((roadDistance(x, z) - 3) / 13, 0, 1);
    y = lerp(y, rawHeight(roadX(z), z), trail * trail * (3 - 2 * trail));
    for (const p of LANDMARKS) {
        const t = 1 - clamp((Math.hypot(x - p.x, z - p.z) - 15) / 16, 0, 1);
        if (t > 0) y = lerp(y, rawHeight(p.x, p.z), t * t * (3 - 2 * t));
    }
    return y;
}
export function biomeAt(x, z) {
    if (z > 630 && z < 865) return 'Cânion Encarnado';
    if (x < -100) return 'Serra do Corvo';
    if (z > 880) return 'Fronteira do Norte';
    return z > 420 ? 'Vale da Esperança' : 'Pradaria Dourada';
}
/** Obstáculos baixos atravessados na trilha: [z, tipo]. Ficam a mais de 40 m das emboscadas. */
export const JUMPS = [[82, 'log'], [120, 'fence'], [212, 'log'], [256, 'fence'], [294, 'log'], [392, 'log'], [436, 'fence'], [482, 'log'], [580, 'log'], [626, 'fence'], [668, 'log'], [700, 'log'], [796, 'fence'], [842, 'log'], [886, 'fence'], [930, 'log']]
    .map(([z, kind]) => ({ z, kind, x: roadX(z), yaw: Math.atan2(roadX(z + 1) - roadX(z - 1), 2), half: kind === 'log' ? 2.6 : 2.3, height: kind === 'log' ? 0.6 : 0.95 }));
export function freshPlayer() {
    return { x: roadX(24), z: 20, yaw: 0, yawRate: 0, speed: 0, hop: 0, vy: 0, air: false, sprinting: false, distance: 0, stamina: 100, health: 100, focus: 100, ammo: 6, reload: 0, cooldown: 0, cruise: false, tired: false, money: 0, kills: 0, phase: 0 };
}
/** Montaria — cavalo de lida com resposta de jogo. Unidades: m, s, rad.
 *
 * RÉDEA (reins): a direção apontada vale em relação à câmera, que segue o cavalo. Apontar para o
 *   lado vira e segue naquele rumo; para trás (±25°) freia e, parado, recua. Rédea reta mantém o
 *   rumo do próprio cavalo, então um toque curto na lateral corrige a direção sem voltar depois.
 *   Entre 0° e 45° o desvio cresce com o quadrado do ângulo: o polegar trêmulo não faz zigue-zague.
 * Andaduras (m/s): passo 1,7 · trote 4 · galope curto 8 · galope 12 · disparada 17
 *   (≈ 6 · 14 · 29 · 43 · 61 km/h; um puro-sangue sem carga chega a ~70 km/h).
 * Aceleração por potência: a ≤ min(8, 66/v) → parado a galope em ~1,8 s. Freio 15 m/s², solto 7,5.
 *   Valores acima dos de um cavalo real, de propósito: a resposta vem antes da inércia.
 *   Esporar soma um arranque instantâneo de 2,5 m/s, inclusive parado.
 * Rampa: subida tira até 45 % do alvo e parte da aceleração; descida devolve até 12 %.
 * Curva: ω persegue o erro de rumo (7/s), limitado por min(3,4 rad/s, 18/|v|) e com inércia
 *   τ = 0,09 s. Curva fechada (> 35°) baixa o alvo em até 50 % para o cavalo girar no lugar certo.
 * Salto: v₀ = 7 m/s, g = 17 m/s² → 0,82 s no ar e 1,44 m de altura, medidos a partir do chão sob o
 *   cavalo: ladeira acima ou abaixo, o alcance é o mesmo. No ar não há tração e a rédea
 *   vale 35 %. Obstáculo com `height` menor que o vão livre é transposto. O cavalo salta SOZINHO
 *   quando há um obstáculo baixo no caminho (0,36 s antes) e o cavaleiro está tocando adiante.
 * Desvio: a mais de 3 m/s ele contorna árvores e pedras à frente (até 0,7 rad, horizonte de 0,8 s).
 * Colisão: círculos (raio + 0,65 m) com deslize pela tangente; de frente freia 9 m/s².
 *   `impact` (0–1) informa o choque para câmera e som.
 * Fôlego: −15/s em disparada, +16/s abaixo de 5 m/s, +7/s a galope, +10 por obstáculo saltado.
 *   Exaustão com histerese: a espora volta com 25 %.
 * Passo fixo interno ≤ 1/60 s, então o resultado não muda com a taxa de quadros.
 */
export const HORSE = { gallop: 12, sprint: 17, cruise: 9, back: 1.6, accel: 8, power: 66, brake: 15, coast: 7.5, yawRate: 3.4, lateral: 18, yawTau: 0.09, radius: 0.65, jump: 7, gravity: 17, leap: 6.5, surge: 2.5 };
const STEP = 1 / 60, LOW = 1.05;
/** Rédea (x = direita, z = frente, na tela) → intenção de montaria. `looking`: o jogador está girando a câmera. */
export function reins(x, z, yaw, view, looking = false) {
    const drive = Math.min(1, Math.hypot(x, z));
    if (drive < 0.12) return { heading: null, drive: 0, brake: 0 };
    const angle = Math.atan2(x, z), size = Math.abs(angle);
    if (size > 2.7) return { heading: null, drive: 0, brake: drive };
    const offset = size < Math.PI / 4 ? angle * size / (Math.PI / 4) : angle;
    return { heading: yaw + angleDelta(yaw, view) * (looking ? 1 : clamp(size / 0.5, 0, 1)) + offset, drive, brake: 0 };
}
/** Marcha automática: rumo que acompanha a estrada até o destino, ou null na chegada. */
export function trailHeading(p, target) {
    const gap = target.z - p.z, near = Math.hypot(target.x - p.x, gap);
    if (near < 10) return null;
    if (near < 24) return Math.atan2(target.x - p.x, gap);
    const z = p.z + Math.sign(gap) * Math.min(16, Math.abs(gap));
    return Math.atan2(roadX(z) - p.x, z - p.z);
}
/** Lê os obstáculos à frente: `low` pede salto, `turn` é o desvio (rad) para contornar os altos. */
function scout(p, colliders) {
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), v = Math.max(p.speed, 1), out = { low: false, turn: 0 };
    let nearest = Infinity;
    for (let i = 0; i < colliders.length; i++) {
        const o = colliders[i], dx = o.x - p.x, dz = o.z - p.z, ahead = dx * sy + dz * cy;
        if (ahead <= 0 || o.radius > 8) continue;
        const side = dx * cy - dz * sy, r = o.radius + HORSE.radius;
        if (o.height < LOW) { if (Math.abs(side) < r && ahead < r + v * 0.36) out.low = true; continue; }
        const clear = r + 0.35 - Math.abs(side);
        if (clear <= 0 || ahead > r + v * 0.8 || ahead > nearest) continue;
        nearest = ahead;
        out.turn = -(Math.sign(side) || 1) * Math.min(0.7, Math.atan2(clear, Math.max(ahead - r * 0.5, 0.6)));
    }
    return out;
}
/** input: { heading, drive, brake, sprint, jump }. Devolve os eventos do passo para câmera, som e poeira. */
export function stepRiding(p, input, dt, colliders = []) {
    const drive = input.sprint && !input.brake ? Math.max(input.drive || 0, 1) : clamp(input.drive || 0, 0, 1), brake = clamp(input.brake || 0, 0, 1);
    if (p.stamina <= 1) p.tired = true;
    if (p.stamina >= 25) p.tired = false;
    const sprint = !!input.sprint && !p.tired && !brake;
    const result = { obstacle: false, grade: 0, impact: 0, jumped: false, landed: 0, cleared: false, surged: false, skid: 0 };
    if (!Number.isFinite(p.yawRate)) p.yawRate = 0;
    if (dt > 0 && sprint && !p.sprinting && !p.air) { p.speed = Math.min(HORSE.sprint, p.speed + HORSE.surge); result.surged = true; }
    if (dt > 0) p.sprinting = sprint;
    const steps = dt > 0 ? Math.max(1, Math.ceil(dt / STEP - 1e-6)) : 0, h = steps ? dt / steps : 0;
    for (let i = 0; i < steps; i++) {
        const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), y = terrainHeight(p.x, p.z);
        const grade = (terrainHeight(p.x + sy * 2, p.z + cy * 2) - y) / 2, sinT = grade / Math.sqrt(1 + grade * grade);
        result.grade = grade;
        const ahead = drive > 0.3 && !p.air ? scout(p, colliders) : null;
        if (!p.air && ((input.jump && i === 0) || ahead?.low)) {
            p.air = true; p.vy = HORSE.jump; p.hop = 0; result.jumped = true;
            if (drive > 0.3) p.speed = Math.max(p.speed, HORSE.leap);
        }
        // guinada: persegue o rumo pedido, limitada pela aderência lateral
        const v = Math.abs(p.speed), limit = Math.min(HORSE.yawRate, HORSE.lateral / Math.max(v, 0.1)) * (p.air ? 0.35 : 1);
        const error = input.heading == null || brake ? 0 : angleDelta(p.yaw, input.heading + (v > 3 && ahead ? ahead.turn : 0));
        p.yawRate += (clamp(error * 7, -limit, limit) - p.yawRate) * (1 - Math.exp(-h / HORSE.yawTau));
        p.yaw += p.yawRate * h;
        if (!p.air) {
            let target = brake ? (p.speed < 0.3 ? -HORSE.back * brake : 0) : sprint ? HORSE.sprint : HORSE.gallop * drive;
            if (target > 0) target *= clamp(grade > 0 ? 1 - grade * 0.35 : 1 - grade * 0.3, 0.55, 1.12) * (1 - 0.5 * clamp((Math.abs(error) - 0.6) / 1.4, 0, 1));
            const gap = target - p.speed;
            if (gap >= 0) p.speed += Math.min(gap * 5, Math.max(1.5, Math.min(HORSE.accel, HORSE.power / Math.max(v, 1)) - 9.81 * Math.max(0, sinT) * 0.3)) * h;
            else p.speed += Math.max(gap * 6, -(brake ? HORSE.brake : HORSE.coast)) * h;
            if (brake && p.speed > 4) result.skid = Math.max(result.skid, clamp(p.speed / HORSE.gallop, 0, 1));
            if (Math.abs(p.speed) < 0.04 && Math.abs(target) < 0.04) p.speed = 0;
        }
        // movimento + colisão com deslize
        const vx = Math.sin(p.yaw) * p.speed, vz = Math.cos(p.yaw) * p.speed;
        let nx = p.x + vx * h, nz = p.z + vz * h, hit = false;
        for (let k = 0; k < colliders.length; k++) {
            const o = colliders[k], dx = nx - o.x, dz = nz - o.z, r = o.radius + HORSE.radius, d2 = dx * dx + dz * dz;
            if (d2 >= r * r) continue;
            if (o.height < p.hop + 0.15) { p.over = true; continue; }
            hit = true;
            const d = Math.sqrt(d2) || 1e-3, ux = dx / d, uz = dz / d, vn = vx * ux + vz * uz;
            nx = o.x + ux * r; nz = o.z + uz * r;
            if (vn < 0 && v > 1e-3) {
                const head = clamp(-vn / Math.max(v, 1e-3), 0, 1);
                result.impact = Math.max(result.impact, head * clamp(v / HORSE.gallop, 0, 1));
                p.speed -= Math.sign(p.speed) * Math.min(Math.abs(p.speed), 9 * head * h);
            }
        }
        result.obstacle = result.obstacle || hit;
        const ground = terrainHeight(nx, nz);
        if (!p.air && Math.abs(ground - y) > Math.max(0.6, v * h * 0.9)) { p.speed -= p.speed * (1 - Math.exp(-16 * h)); result.obstacle = true; }
        else {
            p.distance += Math.hypot(nx - p.x, nz - p.z); p.x = nx; p.z = nz;
            if (p.air) {
                p.vy -= HORSE.gravity * h; p.hop += p.vy * h;
                if (p.hop <= 0 && p.vy < 0) {
                    result.landed = clamp(-p.vy / 9, 0.3, 1); p.air = false; p.hop = 0; p.vy = 0;
                    if (p.over) { result.cleared = true; p.over = false; p.stamina = Math.min(100, p.stamina + 10); }
                } else p.hop = Math.max(0, p.hop);
            }
        }
        const speed = Math.abs(p.speed);
        p.stamina = clamp(p.stamina + (sprint && speed > 10 ? -15 : speed < 5 ? 16 : 7) * h, 0, 100);
        p.phase += speed * h;
    }
    p.cooldown = Math.max(0, p.cooldown - dt);
    if (p.reload > 0) { p.reload = Math.max(0, p.reload - dt); if (p.reload === 0) p.ammo = 6; }
    return result;
}
export function worldClock(elapsed) {
    const minutes = (16 * 60 + elapsed * 1.5) % 1440;
    return { hour: minutes / 60, label: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}` };
}
const SETTINGS_KEY = 'rastro-vermelho:babylon';
export const SETTINGS_DEFAULT = { quality: 'auto', volume: 70, muted: false, best: 0, reducedMotion: false, sensitivity: 1 };
/* Duas falhas reais aqui: o modo privado do Safari estoura na gravação, e um
   valor corrompido derrubava o lab já no construtor, antes de qualquer tela. */
export function loadSettings(storage) {
    try {
        const raw = JSON.parse(storage.getItem(SETTINGS_KEY) || '{}') || {};
        return { quality: ['auto', 'low', 'medium', 'high'].includes(raw.quality) ? raw.quality : 'auto', volume: Number.isFinite(raw.volume) ? clamp(raw.volume, 0, 100) : 70, best: Number.isFinite(raw.best) ? Math.max(0, raw.best) : 0, muted: raw.muted === true, reducedMotion: raw.reducedMotion === true, sensitivity: Number.isFinite(raw.sensitivity) ? clamp(raw.sensitivity, 0.4, 2) : 1 };
    } catch { return { ...SETTINGS_DEFAULT }; }
}
export function saveSettings(storage, settings) { try { storage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* armazenamento indisponível */ } }
export function loadJourney(storage) {
    try {
        const s = JSON.parse(storage.getItem('rastro-vermelho:journey:v1'));
        if (!s || !Number.isInteger(s.stage) || s.stage < 0 || s.stage > LANDMARKS.length) return null;
        // Resume from the last safe checkpoint, never from a saved combat coordinate.
        return { stage: s.stage, money: clamp(Number(s.money) || 0, 0, 100000), distance: clamp(Number(s.distance) || 0, 0, 1e8), kills: clamp(Number(s.kills) || 0, 0, 100000) };
    } catch { return null; }
}
export function saveJourney(storage, stage, p) { try { storage.setItem('rastro-vermelho:journey:v1', JSON.stringify({ stage, money: p.money, distance: p.distance, kills: p.kills })); } catch { /* A jornada continua sem armazenamento. */ } }
