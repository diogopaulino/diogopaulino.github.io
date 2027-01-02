/**
 * Setores da orla: os 7,5 km são montados em trechos de 176 m, só em volta de quem olha.
 *
 * Regra de carga, por distância em setores entre o foco (alvo da câmera) e o trecho:
 *   d ≤ quality.sectors            monta (do mais perto para o mais longe)
 *   d > quality.sectors + 1        desmonta e devolve a memória
 * A folga de um setor entre montar e desmontar evita o vai e vem de quem anda na divisa.
 *
 * Cada trecho é montado em etapas (chão, mobiliário, jardim, marcos, prédios, fechamento)
 * e o trabalho é fatiado: por quadro roda-se uma etapa, ou mais de uma enquanto couber em
 * BUDGET ms. Quem anda nunca espera um trecho inteiro no mesmo quadro.
 *
 * Os geradores trabalham com [X_WEST, X_EAST] do setor (config.setRange). O que é
 * instanciado (árvores, halos) vai para os lotes globais de visibility.js; o resto fica num
 * grupo do setor, com uma fatia de chão e uma de mobiliário por material.
 */
import * as THREE from 'three';
import { SECTOR, SECTOR_ORIGIN, SECTOR_COUNT, setRange, sectorOf, warpZ } from './config.js';
import { createTerrain } from './terrain.js';
import { createGarden } from './garden.js';
import { createProps, createHalos } from './props.js';
import { LAMPS } from './lights.js';
import { DUSK } from './batch.js';
import { SolidMap, createSpace, DAY } from './space.js';
import { indexSurface } from './superficies.js';
import { furniture } from './quebra.js';

const BUDGET = 7;

export function createSectors({ scene, quality, batch, pool, extras = [], onChange }) {
    const loaded = new Map();
    const broken = new Set(), damage = new Map();
    const reach = quality.sectors ?? 2;
    let job = null;
    let night = 0;
    const onHit = (...args) => space.onHit?.(...args);

    /** Sólidos do setor em coordenadas reais (o visitante anda no corte real). */
    const real = (b) => {
        if (b.r) return { x: b.x, z: warpZ(b.x, b.z), r: b.r };
        const cx = (b.x0 + b.x1) / 2;
        const shift = warpZ(cx, (b.z0 + b.z1) / 2) - (b.z0 + b.z1) / 2;
        return { x0: b.x0, x1: b.x1, z0: b.z0 + shift, z1: b.z1 + shift, h: b.h };
    };

    function* build(i) {
        const x0 = SECTOR_ORIGIN + i * SECTOR;
        const range = () => setRange(x0, x0 + SECTOR, i);
        const group = new THREE.Group();
        group.name = `setor:${i}`;
        range();
        const terrain = createTerrain(quality);
        yield;
        range();
        const props = createProps(quality, terrain, batch);
        yield;
        range();
        const garden = createGarden(quality, terrain);
        yield;
        const parts = [];
        for (const make of extras) {
            range();
            let part = make({ quality, terrain, batch, props, index: i });
            if (part?.next) for (;;) {
                const step = part.next();
                if (step.done) { part = step.value; break; }
                yield;
                range();
            }
            if (part) parts.push(part);
            yield;
        }
        range();
        terrain.seal();
        yield;
        const fixed = yield* batch.steps();
        range();
        const halos = createHalos(batch.halos.splice(0));
        const lamps = new THREE.Group();
        lamps.add(halos.root);
        halos.setNight(night);
        pool.take(garden.root, i, true);
        pool.take(props.root, i);
        pool.take(lamps, i);
        group.add(terrain.root, props.root, garden.root, fixed.root);
        for (const part of parts) {
            if (!part.root) continue;
            pool.take(part.root, i, !!part.vegetation);
            group.add(part.root);
        }
        fixed.setNight?.(night);
        props.setNight?.(night);
        for (const part of parts) part.setNight?.(night);
        scene.add(group);
        group.updateMatrixWorld(true);

        // obstáculos: `blockers` também seguram a câmera; `solids` só o visitante
        const blockers = [...props.solids.map(real)];
        for (const k of props.kiosks) for (const lx of [-3.1, 0, 3.1]) {
            blockers.push(real({ x: k.x + lx * Math.cos(k.ry), z: k.z - lx * Math.sin(k.ry), r: 1.95 }));
        }
        for (const p of props.postos) blockers.push(real({ x0: p.x - p.hx, x1: p.x + p.hx, z0: p.z - p.d / 2 - 0.4, z1: p.z + p.d / 2 + 0.4 }));
        const solids = [...garden.solids];
        for (const { x, z } of props.poles) {
            // A torre e o poste baixo da praia dividem a fileira, com passos distintos.
            const tower = z === LAMPS.flood.z && (x - LAMPS.flood.x0) % LAMPS.flood.step === 0;
            const h = tower ? LAMPS.flood.h : z === LAMPS.avenue.z ? 13 : 4.6;
            blockers.push({ x, z: warpZ(x, z), r: 0.14, h });
        }
        for (const part of parts) {
            blockers.push(...(part.blockers || []));
            solids.push(...(part.solids || []));
        }
        // o que barra um corpo: áreas declaradas + a geometria montada (space.js)
        yield;
        range();
        const space = new SolidMap(x0);
        // Guarde os limites de todas as peças antes de ocultar as que já
        // caíram no jogo salvo. Uma restauração pode repor esses índices.
        for (const mesh of fixed.root.children) indexSurface(mesh);
        const street = furniture(group, props, space, broken, damage, onHit);
        street.setNight(night);
        parts.push(street);
        for (const part of parts) part.occupy?.(space);
        yield;
        for (const b of [...blockers, ...solids]) space.fill(b);
        space.on(DAY, (s) => {
            for (const b of props.daySolids) s.fill(real(b));
        });
        const matter = [];
        for (const g of [fixed.root, terrain.root, ...parts.filter((p) => p.root && !p.vegetation).map((p) => p.root)]) {
            g.traverse((o) => { if (o.isMesh) matter.push(o); });
        }
        yield;
        const surfaces = [];
        for (const mesh of matter) {
            if (indexSurface(mesh)) surfaces.push(mesh);
            if (mesh.userData.ghost) continue;
            space.layer = mesh.userData.day ? DAY : 1;
            yield* space.scan(mesh);
        }
        setRange();
        // Malhas soltas do setor. O chão (muretas, meios-fios e paredes de canal, até ~3 m) só
        // entra no passe de sombra perto do quadrado da sombra; quem tem `userData.reach`
        // some além dessa distância (m) ao longo da orla.
        const casters = [];
        const ranged = [];
        terrain.root.traverse((o) => { if (o.isMesh && o.castShadow) casters.push(o); });
        group.traverse((o) => { if (o.isMesh && o.userData.reach) ranged.push(o); });
        loaded.set(i, { index: i, x0, street, group, surfaces, terrain, props, garden, fixed, halos, parts, blockers, solids, space, casters, ranged });
        onChange?.();
    }

    function unload(i) {
        const s = loaded.get(i);
        if (!s) return;
        loaded.delete(i);
        scene.remove(s.group);
        pool.drop(i);
        s.group.traverse((o) => {
            if (o.geometry && !o.userData.sharedGeometry) o.geometry.dispose();
        });
        for (const part of s.parts) part.dispose?.();
        s.fixed.release();
        onChange?.();
    }

    const space = createSpace(loaded);
    return {
        loaded,
        space,
        broken, damage,
        restoreFurniture(keys, impacts = []) {
            // Uma troca de partida também pode coincidir com a montagem parcial de um setor.
            if (job) {
                while (!job.steps.next().done);
                job = null;
            }
            broken.clear();
            damage.clear();
            for (const [key, hit] of impacts) damage.set(key, hit);
            for (const key of keys) broken.add(key);
            for (const s of loaded.values()) s.street.restore();
        },
        get busy() { return !!job; },
        /**
         * Monta o que falta em volta de x, de uma vez (carregamento e teleporte). `span` limita
         * quantos setores para cada lado: na partida só os vizinhos imediatos seguram a tela de
         * carregamento; os de fora entram fatiados nos primeiros quadros, por `update`.
         */
        *fill(x, span = reach) {
            const c = sectorOf(x);
            // o lote (batch) é um só: o trecho pela metade termina antes, senão as peças dele
            // sairiam no próximo a ser montado
            if (job) {
                while (!job.steps.next().done);
                job = null;
            }
            for (let d = 0; d <= Math.min(span, reach); d++) {
                for (const i of d ? [c - d, c + d] : [c]) {
                    if (i < 0 || i >= SECTOR_COUNT || loaded.has(i)) continue;
                    for (const _ of build(i));
                    yield i;
                }
            }
        },
        update(x) {
            const c = sectorOf(x);
            for (const i of [...loaded.keys()]) if (Math.abs(i - c) > reach + 1) unload(i);
            if (job && Math.abs(job.index - c) > reach + 1) {
                // o foco foi embora antes de o trecho ficar pronto: recomeça por perto
                while (!job.steps.next().done);
                job = null;
            }
            if (!job) {
                for (let d = 0; d <= reach && !job; d++) {
                    for (const i of d ? [c + d, c - d] : [c]) {
                        if (i < 0 || i >= SECTOR_COUNT || loaded.has(i)) continue;
                        job = { index: i, steps: build(i) };
                        break;
                    }
                }
            }
            if (!job) return;
            const t0 = performance.now();
            do {
                if (job.steps.next().done) {
                    job = null;
                    break;
                }
            } while (performance.now() - t0 < BUDGET);
        },
        setNight(k) {
            night = k;
            space.night = k > DUSK;
            for (const s of loaded.values()) {
                s.fixed.setNight?.(k);
                s.props.setNight?.(k);
                s.halos.setNight(k);
                for (const part of s.parts) part.setNight?.(k);
            }
        },
        tick(t, dt, ctx) {
            const cx = ctx.camera.position.x;
            const lift = 3 * Math.max(0, ctx.camera.position.y - 5);
            for (const s of loaded.values()) {
                s.fixed.update(t, dt, ctx);
                for (const part of s.parts) part.update?.(t, dt, ctx);
                const cast = Math.max(s.x0 - ctx.focus.x, ctx.focus.x - s.x0 - SECTOR, 0) < (ctx.shadow ?? 90) + 30;
                for (const m of s.casters) m.castShadow = cast;
                const far = Math.max(s.x0 - cx, cx - s.x0 - SECTOR, 0);
                for (const m of s.ranged) m.visible = far < m.userData.reach + lift;
            }
        },
        /** Listas agregadas dos setores vizinhos do foco: obstáculos e dados de cada gerador. */
        around(x, span = 1) {
            const c = sectorOf(x);
            const out = [];
            for (let i = c - span; i <= c + span; i++) if (loaded.has(i)) out.push(loaded.get(i));
            return out;
        }
    };
}
