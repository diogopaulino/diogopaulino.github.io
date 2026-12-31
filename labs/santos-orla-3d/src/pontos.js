/**
 * Pontos de venda na areia, nas mãos da turma do Brandão, e as brigas de bando.
 * Os três pontos são inventados: nenhum indica um lugar real de Santos.
 *
 * Situação de cada ponto, em `flags.ponto0..2`: vazia (da turma), `meu` ou `fechado`.
 *   Da turma: três homens na areia, um armado. Partem para cima se alguém chega a 12 m de arma na mão ou bate em um.
 *   Vencidos, a mochila cai (R$ 180) e se escolhe: chamar a Guarda e fechar (R$ 120 e ficha limpa), assumir, ou só
 *   levar o dinheiro (a turma volta em 4 min).
 *   Meu: junta R$ 30 por minuto de jogo, até R$ 600, para buscar no isopor. A cada 4 a 6 min a turma tenta tomar de
 *   volta: 110 s para chegar e vencer, ou o ponto se perde.
 * Bando (`Gang`): sem arma soca, armado para a 12 m e atira a cada 0,9 a 1,8 s com visada, como a Guarda.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, paint } from './armas.js';
import { driveY } from './malha.js';
import { warpZ } from './config.js';

const POINTS = [[-2230, 74, 'Ponto da Barraca Preta'], [-560, 70, 'Ponto da Maré'], [1040, 66, 'Ponto do Isopor']];
const WARN = ['Tá olhando o quê? Circula.', 'Aqui não é lugar de turista, não.', 'Perdeu alguma coisa, campeão?'];
const KINDS = ['h7', 'h1', 'h3', 'h2'];

export class Gang {
    /** `n` homens em volta de (x, z), os primeiros `guns` armados. `boss`: vida do primeiro. */
    constructor(game, n, { x, z }, { guns = 1, hostile = false, boss = 0 } = {}) {
        this.game = game;
        this.hostile = hostile;
        this.list = [];
        const { life } = game;
        for (let i = 0; i < n * 3 && this.list.length < n && life; i++) {
            const a = (i * 2.4) % 6.28;
            const px = x + Math.sin(a) * (2 + i * 0.35);
            const pz = z + Math.cos(a) * (2 + i * 0.35);
            if (game.space.solid(px, pz, 0.35)) continue;
            const who = 52000 + Math.floor(Math.random() * 900);
            const p = life.actors.cast({ roster: life.casting([KINDS[i % KINDS.length], 'h1']), who }, px, pz, a + Math.PI, 'stand', { temper: 'briguento' }, true);
            if (!p) break;
            const k = this.list.length;
            Object.assign(p, { keep: true, role: 'crew', armed: k < guns, face: { x, z }, shot: 0.8 + Math.random() });
            if (!k && boss) p.hp = p.full = boss;
            this.list.push(p);
        }
        if (hostile) this.wake();
    }

    get down() { return this.list.every((a) => !a.on || a.dead); }
    get left() { return this.list.filter((a) => a.on && !a.dead).length; }
    /** O mais perto do visitante ainda de pé. */
    get front() {
        const { player } = this.game;
        return this.list.filter((a) => a.on && !a.dead).sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0];
    }

    wake() {
        this.hostile = true;
        const { actors } = this.game.life;
        const { player } = this.game;
        for (const a of this.list) if (a.on && !a.dead && a.state !== 'down' && a.state !== 'rise') this.charge(a, actors, player);
        if (this.front) this.game.speech.say(this.front, 'Pega! Não deixa sair daqui!');
    }

    charge(a, actors, player) {
        a.gun = a.armed;
        a.hold = a.armed ? 12 : 0;
        a.after = null;
        actors.set(a, a.armed ? 'chase' : 'fight', { prey: player, pace: 4.4 });
    }

    update(dt) {
        const { game } = this;
        const { player, life, police, arms } = game;
        if (!this.hostile) {
            if (this.list.some((a) => a.on && (a.hp < (a.full || 100) || a.state === 'rob' || a.state === 'fight' || a.state === 'down'))) this.wake();
            return;
        }
        for (const a of this.list) {
            if (!a.on || a.dead) continue;
            if (a.state === 'angry' || a.state === 'flee' || a.state === 'leave' || a.state === 'stand' || a.state === 'rob' || (a.armed && a.state === 'fight')) this.charge(a, life.actors, player);
            if (!a.armed || a.state !== 'chase' || game.fallen || game.held || (a.shot -= dt) > 0) continue;
            a.shot = 0.9 + Math.random() * 0.9;
            if (police.sees(a.x, a.z, player.x, player.z, 32)) arms.copShot(a.x + Math.sin(a.yaw) * 0.7, a.y + 1.42, a.z + Math.cos(a.yaw) * 0.7);
        }
    }

    release(walk = false) {
        for (const a of this.list) {
            if (!a.on || a.dead) continue;
            a.keep = a.gun = false;
            a.role = '';
            if (walk) this.game.life.actors.set(a, 'leave');
            else this.game.life.actors.release(a);
        }
        this.list = [];
    }
}

/** Isopor, mochila, caixotes e guarda-sol escuro. */
function stall() {
    const parts = [
        box(0.62, 0.34, 0.4, 0, 0.17, 0, 0xe9ecec), box(0.66, 0.07, 0.44, 0, 0.375, 0, 0xd5dadb), box(0.5, 0.012, 0.02, 0, 0.345, 0.212, 0x9fa6a8),
        box(0.42, 0.3, 0.42, 0.95, 0.15, 0.3, 0x24507a), box(0.36, 0.02, 0.36, 0.95, 0.3, 0.3, 0x16324d), box(0.42, 0.3, 0.42, -0.9, 0.15, 0.45, 0x8a2b22), box(0.36, 0.02, 0.36, -0.9, 0.3, 0.45, 0x551a14),
        paint(new THREE.SphereGeometry(0.24, 14, 10).scale(1, 1.25, 0.7).translate(-0.62, 0.26, -0.25), 0x17191c), paint(new THREE.TorusGeometry(0.13, 0.018, 6, 14).translate(-0.62, 0.44, -0.4), 0x0c0d0f),
        paint(new THREE.CylinderGeometry(0.02, 0.02, 2.3, 8).translate(0.35, 1.1, -0.5), 0xb9bdbf), paint(new THREE.ConeGeometry(1.35, 0.42, 10, 1, true).translate(0.35, 2.2, -0.5), 0x15171a),
        paint(new THREE.ConeGeometry(1.34, 0.4, 10, 1, true).scale(-1, 1, 1).translate(0.35, 2.19, -0.5), 0x2b2e33)
    ];
    return mergeGeometries(parts);
}

export class Turf {
    constructor(game) {
        this.game = game;
        this.root = new THREE.Group();
        const geometry = stall();
        const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
        this.points = POINTS.map(([x, zc, name], i) => {
            const z = warpZ(x, zc);
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(x, driveY(x, z), z);
            mesh.castShadow = mesh.receiveShadow = true;
            this.root.add(mesh);
            return { i, x, z, name, mesh, gang: null, won: false, back: 0, told: 0 };
        });
        this.raid = null;
        this.next = 260;
    }

    get flags() { return this.game.missions.flags; }
    state(p) { return this.flags[`ponto${p.i}`] || ''; }

    claim(p, state) {
        this.flags[`ponto${p.i}`] = state;
        if (state === 'meu') this.flags[`caixa${p.i}`] = 0;
        p.won = false;
        this.game.save();
    }

    /** Desmonta os bandos (missão começando, teleporte longe). */
    clear() {
        for (const p of this.points) {
            p.gang?.release();
            p.gang = null;
        }
    }

    decide(p) {
        const { game } = this;
        game.panel.choose(`${p.name} está sem dono.`, ['Chamar a Guarda e fechar', 'Assumir o ponto', 'Só levar o dinheiro'], (n) => {
            if (n === 0) {
                this.claim(p, 'fechado');
                game.police.clear();
                game.earn(120, 'Recompensa');
                game.panel.help('Ponto fechado. A praia agradece.', 4000);
            } else if (n === 1) {
                this.claim(p, 'meu');
                game.panel.help('Agora rende para você. Volte para buscar o caixa, e a turma vai tentar tomar de volta.', 6500);
            } else {
                p.won = false;
                p.back = game.time + 240;
            }
        });
    }

    /** Ação de E perto do isopor. */
    action() {
        const { player, missions } = this.game;
        if (missions.active) return null;
        const p = this.points.find((q) => Math.hypot(q.x - player.x, q.z - player.z) < 3.2);
        if (!p) return null;
        if (p.won) return { label: 'Abrir o isopor', act: () => this.decide(p) };
        const cash = Math.floor(this.flags[`caixa${p.i}`] || 0);
        if (this.state(p) !== 'meu' || p.gang || cash < 10) return null;
        return { label: `Pegar o caixa · R$ ${cash}`, act: () => {
            this.flags[`caixa${p.i}`] = 0;
            this.game.earn(cash, p.name);
        } };
    }

    blips(all) {
        const { player, missions } = this.game;
        if (missions.active) return [];
        return this.points.filter((p) => this.state(p) !== 'fechado' && (all || this.raid?.p === p || Math.hypot(p.x - player.x, p.z - player.z) < 320)).map((p) => ({
            x: p.x, z: p.z, kind: this.state(p) === 'meu' ? 'dominio' : 'ponto', pin: this.raid?.p === p, name: p.name,
            note: this.state(p) === 'meu' ? `Seu · R$ ${Math.floor(this.flags[`caixa${p.i}`] || 0)} no caixa` : 'Turma do Brandão'
        }));
    }

    update(dt) {
        const { game } = this;
        const { player, missions, police, arms, time } = game;
        for (const p of this.points) p.mesh.visible = this.state(p) !== 'fechado' && Math.hypot(p.x - game.camera.position.x, p.z - game.camera.position.z) < 160;
        if (!game.life) return;
        if (missions.active) {
            this.clear();
            this.raid = null;
            return;
        }
        for (const p of this.points) {
            const d = Math.hypot(p.x - player.x, p.z - player.z);
            const state = this.state(p);
            if (state === 'meu') this.flags[`caixa${p.i}`] = Math.min(600, (this.flags[`caixa${p.i}`] || 0) + dt / 2);
            const raided = this.raid?.p === p;
            if (!p.gang && d < 95 && !p.won && time > p.back && (state === '' || raided)) p.gang = new Gang(game, 3, p, { guns: raided ? 2 : 1, hostile: raided });
            if (!p.gang) continue;
            if (d > 130 && !raided) {
                p.gang.release();
                p.gang = null;
                continue;
            }
            p.gang.update(dt);
            if (!p.gang.hostile) {
                if (d < 12 && arms.armed && !player.car) p.gang.wake();
                else if (d < 9 && time > p.told && p.gang.front) {
                    p.told = time + 14;
                    game.speech.say(p.gang.front, WARN[Math.floor(Math.random() * WARN.length)]);
                }
            }
            if (!p.gang.list.length || !p.gang.down) continue;
            p.gang = null;
            if (raided) {
                this.raid = null;
                game.panel.goal('');
                game.panel.timer('');
                game.earn(150, 'Ponto defendido');
            } else {
                p.won = true;
                arms.leave('grana', p.x + 1.4, p.z + 0.8, 180);
                game.panel.help('Turma no chão. Veja o que tem no *isopor*.'.replaceAll('*', '|'), 5000);
            }
        }
        this.raids(dt);
    }

    raids(dt) {
        const { game, raid } = this;
        if (raid) {
            raid.left -= dt;
            game.panel.goal('Estão tomando o seu *ponto*. Expulse a turma.');
            game.panel.timer(`0${Math.floor(Math.max(0, raid.left) / 60)}:${String(Math.floor(Math.max(0, raid.left) % 60)).padStart(2, '0')}`.slice(1), raid.left < 20);
            if (raid.left > 0) return;
            const { p } = raid;
            this.raid = null;
            p.gang?.release(true);
            p.gang = null;
            this.claim(p, '');
            game.panel.goal('');
            game.panel.timer('');
            game.panel.help(`Você perdeu o ${p.name}.`, 4000);
            return;
        }
        const mine = this.points.filter((p) => this.state(p) === 'meu');
        if (!mine.length || game.police.level || game.street.theft || (this.next -= dt) > 0) return;
        this.next = 240 + Math.random() * 120;
        const p = mine[Math.floor(Math.random() * mine.length)];
        this.raid = { p, left: 110 };
        game.sound.click();
    }
}
