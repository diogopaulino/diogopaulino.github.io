/**
 * Regras de jogo da patrulha da orla, independentes da câmera e do relógio
 * do navegador. Os valores de velocidade, multa e duração são fictícios.
 * A central recebe apenas avistamentos e denúncias, nunca a posição oculta.
 */
import { canReach } from './space.js';

const FINE = [0, 20, 45, 85, 140, 210];
const SEARCH = [0, 12, 15, 18, 22, 26];
// Segundos entre a denúncia e a saída das viaturas. Uma ronda que flagra a cena responde em 1,5 s.
const REPLY = [0, 8, 7, 6, 5, 4];
const SPOTTED = 1.5;
// Quem fica a menos de 20 m da última posição conhecida ainda está à vista de quem ligou: a busca esfria a 1/4 do ritmo.
const NEARBY = 20;
const LINGER = 0.25;
/**
 * Gravidade somada na mesma busca. A primeira infração vale as estrelas dela; depois, cada uma
 * soma HEAT[estrelas] e a busca sobe no máximo uma estrela por vez, ao passar de HEAT[nível]:
 *   nível 2 com 2 pontos · 3 com 4 · 4 com 8 · 5 com 14 e SIEGE segundos resistindo no nível 4
 * Atropelar vale 2 pontos e atacar a patrulha, 4.
 */
const HEAT = [0, 1, 2, 4, 8, 14];
const SIEGE = 30;
/** O helicóptero só decola na última estrela. */
export const HELI = 5;
const MINOR = 3;             // teto de estrelas de quem só cometeu infração leve
const CUFF = 2;              // s de contato a pé até a detenção
const TICKET = 8;            // R$ do sinal vermelho flagrado só pela câmera
const APPROACH = [0, 3.6, 3.3, 3, 2.7, 2.5];
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;

// Quem desembarcou conta como agente a pé, sem deixar um segundo
// observador na viatura. A mesma regra vale para carros sem condutor.
const watching = c => !c.off && !c.deployed && c.crew !== 0 && !((c.dead | c.wound) & 1);

// A malha de ocupação também contém bancos, canteiros e postes baixos.
// Só uma barreira contínua por dois metros interrompe a linha de visão.
export function openSight(a, b, space, distance) {
    if (!space || distance < 6) return true;
    const n = Math.ceil(distance);
    let blocked = 0;
    for (let i = 2; i < n - 1; i++) {
        const k = i / n;
        if (space.solid(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, 0.08)) {
            if (++blocked >= 3) return false;
        } else blocked = 0;
    }
    return true;
}

export class Ocorrencia {
    constructor() {
        this.patrols = [];
        this.officers = [];
        this.heli = null;
        this.clear();
    }

    clear() {
        this.level = this.duration = this.progress = this.radius = 0;
        this.x = this.z = this.search = this.radio = this.hold = 0;
        this.dir = 1;
        this.seen = false;
        this.reason = this.status = this.source = '';
        this.speeding = this.run = this.crashLock = this.lightLock = this.speedLock = 0;
        this.scan = this.last = this.reply = this.pace = 0;
        this.reports = this.heat = this.siege = 0;
        this.ticket = null;
    }

    locate(p) {
        this.x = p.x;
        this.z = p.z;
        this.dir = p.vehicle?.dir ?? (p.vx < 0 ? -1 : 1);
        this.pace = Math.abs(p.vehicle ? p.vehicle.v : p.speed || 0);
    }

    // O mesmo tipo de chamado em menos de 6 s confirma a ocorrência em vez de somar de novo.
    // Uma sequência de atropelamentos ou de tiros sobe uma estrela por vez.
    report(p, reason, stars, source) {
        this.locate(p);
        // Infração leve (uma estrela) também não soma logo depois de outra nem passa de três: quatro e
        // cinco estrelas ficam para atropelamento, tiro em gente e ataque à patrulha.
        const recent = this.level && this.duration - this.last < (stars > 1 ? 6 : 9);
        const same = recent && (reason === this.reason || stars < 2) || stars < 2 && this.level >= MINOR;
        if (!same) this.last = this.duration;
        const quiet = !this.level;
        if (!same) this.escalate(stars);
        this.reason = reason;
        this.source = source;
        this.search = this.progress = this.scan = 0;
        this.reply = quiet ? REPLY[this.level] : Math.min(this.reply, REPLY[this.level]);
        this.radio = Math.max(4, this.reply);
        this.radius = 45 + 15 * this.level;
        this.status = this.seen ? 'Perseguição' : 'Rádio';
        this.reports++;
    }

    escalate(stars) {
        this.heat += HEAT[stars];
        let next = Math.max(stars, this.level);
        if (this.level && next === this.level && next < 5 && this.heat >= HEAT[next + 1] && (next < 4 || this.siege >= SIEGE)) next++;
        this.level = next;
        this.heat = Math.max(this.heat, HEAT[next]);
    }

    // Só vale o que uma patrulha alcança com os olhos. À noite o alcance
    // diminui longe da pista. A equipe aérea faz varreduras com intervalos.
    sight(p, night) {
        const car = p.vehicle;
        for (const u of this.patrols) {
            if (!watching(u)) continue;
            const ahead = u.hunt ? (p.x - u.x) * Math.sin(u.yaw) + (p.z - u.z) * Math.cos(u.yaw) >= 0 : (p.x - u.x) * u.dir >= 0;
            const range = car ? (ahead ? 84 : 32) : (ahead ? 44 : 24) - 8 * night;
            const d = d2(u, p);
            if (d < range * range && (car || openSight(u, p, p.space, Math.sqrt(d)))) return true;
        }
        for (const u of this.officers) {
            const d = d2(u, p);
            if (u.ready && d < 28 * 28 && openSight(u, p, p.space, Math.sqrt(d))) return true;
        }
        const h = this.heli;
        return !!h?.ready && this.level >= HELI && this.duration % 24 < 15 && d2(h, p) < (car ? 54 : 31) ** 2;
    }

    // Uma colisão presenciada por outro motorista ou por alguém na calçada
    // pode gerar um chamado mesmo fora do campo de visão das viaturas.
    witness(p, world) {
        if (this.seen || this.sight(p, world.night)) return 'Patrulha';
        for (const c of world.cars) {
            if (watching(c) && !c.police && d2(c, p) < 36 * 36) return 'Motorista';
        }
        for (const w of world.walkers) {
            const pos = w.h?.object?.position;
            if (pos && !w.fall && !w.gone && w.h.object.visible && d2(pos, p) < 24 * 24) return 'Pedestre';
        }
        return '';
    }

    driving(dt, p, world, red) {
        const c = p.vehicle;
        this.speeding = c.v * 3.6 > 80 ? this.speeding + dt : 0;
        // Uma sequência de subpassos no mesmo contato não multiplica multas.
        if (c.victimImpact) {
            const police = c.victimImpact === 'officer';
            this.crashLock = 2;
            this.report(p, police ? 'Agente atingido' : c.victimImpact === 'bike' ? 'Colisão com bicicleta' : 'Atropelamento',
                police ? 3 : 2, police ? 'Patrulha' : this.witness(p, world) || 'Denúncia');
        } else if (c.policeImpact > 4 && this.crashLock <= 0) {
            this.crashLock = 4;
            // Em fuga, o contato com as viaturas é inevitável: pesa menos que bater numa ronda.
            this.report(p, 'Colisão com viatura', this.level ? 1 : 2, 'Patrulha');
        } else if (c.faultImpact > 7 && this.crashLock <= 0) {
            this.crashLock = 2;
            // Quebrar guarda-sol ou lixeira chama a patrulha, mas não sobe uma busca já séria.
            const source = (c.onRoad || this.level < 2) && this.witness(p, world);
            if (source) this.report(p, c.onRoad ? 'Colisão na avenida' : 'Dano ao patrimônio', c.faultImpact >= 14 ? 2 : 1, source);
        } else if (red && this.lightLock <= 0 && c.v > 1) {
            this.lightLock = 2.5;
            // A câmera só multa. Perseguição é para quem fura na frente da ronda.
            if (this.seen || this.sight(p, world.night)) this.report(p, 'Sinal vermelho', 1, 'Patrulha');
            else if (!this.level) this.ticket = { reason: 'Sinal vermelho', value: TICKET };
        } else if (this.speeding >= 2.5 && this.speedLock <= 0) {
            this.speedLock = 2;
            if (this.seen || this.sight(p, world.night)) {
                this.speedLock = 14;
                this.report(p, 'Excesso de velocidade', 1, 'Patrulha');
            }
        }
    }

    // A abordagem precisa de contato em solo. Um helicóptero sozinho pode
    // localizar, mas nunca deter. Arrancar interrompe a contagem.
    contact(p) {
        if (p.vehicle) {
            if (Math.abs(p.vehicle.v) > 1.2) return false;
            return this.officers.some(u => u.ready && d2(p, u) < 3.2 ** 2 && canReach(p.space, u.x, u.z, p.x, p.z)) ||
                this.patrols.some(u => watching(u) && Math.abs(u.v) < 4 && (u.hunt ? d2(p, u) < 9 ** 2 && canReach(p.space, u.x, u.z, p.x, p.z) :
                u.dir === p.vehicle.dir && d2(p, u) < 13 ** 2 && Math.abs(u.z - p.z) < 6.5));
        }
        return this.officers.some(u => u.ready && d2(u, p) < 2.25 ** 2 &&
            canReach(p.space, u.x, u.z, p.x, p.z));
    }

    update(dt, p, night = 0) {
        if (dt <= 0) return;
        this.crashLock -= dt;
        this.speedLock -= dt;
        this.lightLock -= dt;
        if (!this.level) return;
        this.duration += dt;
        if (this.level === 4) this.siege += dt;
        this.scan -= dt;
        if (this.scan <= 0) {
            this.seen = this.sight(p, night);
            this.scan = 0.1;
        }
        this.radio = Math.max(0, this.radio - dt);
        this.reply = Math.max(0, this.reply - dt);
        if (this.seen) {
            this.locate(p);
            this.reply = Math.min(this.reply, SPOTTED);
            this.radio = this.search = 0;
            this.radius = 45 + 15 * this.level;
            this.status = 'Perseguição';
            this.progress = 0;
            const contact = this.contact(p);
            if (contact) {
                this.hold += dt;
                this.status = 'Abordagem';
                this.progress = Math.min(1, this.hold / (p.vehicle ? APPROACH[this.level] : CUFF));
                if (this.progress >= 1) return 'caught';
            } else {
                this.hold = 0;
                if (p.speed > 4) this.run += dt;
                if (this.run >= 32 && this.level < 4) {
                    this.run = 0;
                    this.report(p, 'Fuga prolongada', 1, 'Patrulha');
                }
            }
        } else {
            this.hold = 0;
            this.status = this.radio > 0 ? 'Rádio' : 'Buscas';
            if (!this.radio) this.search += d2(p, this) < NEARBY * NEARBY ? dt * LINGER : dt;
            this.radius = 45 + 15 * this.level + Math.min(70, this.search * 4);
            this.progress = Math.min(1, this.search / SEARCH[this.level]);
            if (this.progress >= 1) return 'escaped';
        }
    }

    fine(cash, voluntary) {
        return Math.min(Math.max(0, Math.floor(cash)), Math.ceil(FINE[this.level] * (voluntary ? 0.5 : 1)));
    }
}
