/**
 * Montagem do digital twin: céu físico, sol/sombra, mar, terreno, cidade, cenário,
 * jardins, mobiliário, marcos, trânsito e vida — e a passagem das horas.
 *
 * Hora do dia: cada parada de DAY_STOPS tem uma hora solar; a troca anima a hora
 * (sempre para frente, ~3 s com easing), então o sol percorre o céu de verdade e
 * cor, neblina, exposição e luzes acompanham sem "cortes".
 */
import * as THREE from 'three';
import { addClouds, detailSurf } from './atmosphere.js';
import { createSky } from '../../shared/gfx/sky.js';
import { createOcean } from '../../shared/gfx/ocean.js';
import { createSunRig } from '../../shared/gfx/rig.js';
import { updateWind } from '../../shared/gfx/flora.js';
import { lerp } from '../../shared/gfx/core.js';
import { DAY_STOPS, SEA_DEPTH_GLSL, SUN_DECLINATION } from './config.js';
import { createTerrain } from './terrain.js';
import { createCity } from './city.js';
import { createScenery } from './scenery.js';
import { createGarden } from './garden.js';
import { createHalos, createProps } from './props.js';
import { StaticBatch } from './batch.js';
import { lightScene } from './lights.js';
import { createLandmarks } from './landmarks.js';
import { createTraffic } from './traffic.js';
import { createVisibility } from './visibility.js';
import { createLife } from './life.js';

// cede a vez ao navegador entre etapas (setTimeout: funciona mesmo com a aba em segundo plano)
const nextFrame = () => new Promise((r) => setTimeout(r, 0));

export class World {
    constructor(scene, renderer, quality) {
        this.scene = scene;
        this.renderer = renderer;
        this.quality = quality;
        this.parts = {};
        this.dayIndex = 1;
        this.hour = DAY_STOPS[1].hour;
        this.fromHour = this.hour;
        this.toHour = this.hour;
        this.fromStop = DAY_STOPS[1];
        this.toStop = DAY_STOPS[1];
        this.blend = 1;
        this.env = { exposure: 1, fog: 0.004, haze: 0.00016 };
        this.focus = new THREE.Vector3();
        this.shadowFocus = new THREE.Vector3(1e6, 0, 0);
        this.shadowTick = 0;
    }

    async build(onProgress) {
        const q = this.quality;
        this.timing = {};
        const step = async (p, text, fn) => {
            onProgress?.(p, text);
            await nextFrame();
            const t0 = performance.now();
            fn();
            this.timing[text] = Math.round(performance.now() - t0);
        };

        await step(0.06, 'Abrindo o céu de Santos…', () => {
            this.sky = createSky({
                renderer: this.renderer,
                scene: this.scene,
                declination: SUN_DECLINATION,
                cloudCover: 0.4,
                ground: 0x5a5a4e,
                glow: 0x2a1c10,
                envIntensity: 1.0
            });
            this.sky.setHour(this.hour);
            addClouds(this.sky);
            this.rig = createSunRig(this.scene, this.sky, {
                shadows: q.shadows, mapSize: q.shadowMap, radius: q.shadowRadius, depth: 970
            });
            // preenchimento mínimo: evita sombras 100 % pretas quando o IBL é fraco (noite)
            this.fill = new THREE.HemisphereLight(0xbfd4ff, 0x54483a, 0.18);
            this.scene.add(this.fill);
        });

        await step(0.16, 'Ondas na baía…', () => {
            this.ocean = createOcean({
                tier: q.id,
                depthGLSL: SEA_DEPTH_GLSL,
                surf: true,
                surfAmp: 0.31,
                // cristas a cada ~18 m: k = 2π / (18 m · declive 0,029); ω ≈ 0,82 → ~2,35 m/s rumo à areia
                surfK: 12,
                surfSpeed: 0.82,
                surfDepth: 1.35,
                swash: 0.14,
                waveScale: 0.78,
                deep: 0x093444,
                shallow: 0x2f7b73,
                scatter: 0x39a089,
                deepDepth: 7.5,
                wakes: 2
            });
            this.surfSteps = detailSurf(this.ocean);
            this.scene.add(this.ocean.mesh);
        });

        await step(0.26, 'Calçadão, ciclovia e areia…', () => {
            this.parts.terrain = createTerrain(q);
            this.scene.add(this.parts.terrain.root);
        });

        await step(0.38, 'Erguendo a muralha de prédios…', () => {
            this.parts.city = createCity(q);
            this.scene.add(this.parts.city.root);
        });

        await step(0.5, 'Morros, Serra do Mar e navios na barra…', () => {
            this.parts.scenery = createScenery(q);
            this.scene.add(this.parts.scenery.root);
        });

        await step(0.6, 'Plantando os jardins…', () => {
            this.parts.garden = createGarden(q, this.parts.terrain);
            this.scene.add(this.parts.garden.root);
        });

        await step(0.7, 'Quiosques, postos e mobiliário…', () => {
            this.batch = new StaticBatch();
            this.parts.props = createProps(q, this.parts.terrain, this.batch);
            this.scene.add(this.parts.props.root);
        });

        await step(0.78, 'Marcos da cidade…', () => {
            this.parts.landmarks = createLandmarks(q, this.batch, this.parts.terrain.ground);
            this.parts.terrain.seal();
            this.parts.static = this.batch.build();
            this.parts.halos = createHalos(this.batch.halos);
            this.scene.add(this.parts.landmarks.root, this.parts.static.root, this.parts.halos.root);
        });

        await step(0.86, 'Trânsito na avenida…', () => {
            this.parts.traffic = createTraffic(q, this.parts.terrain);
            this.scene.add(this.parts.traffic.root);
        });

        await step(0.92, 'Gente na orla…', () => {
            this.parts.life = createLife(q, this.parts.terrain, this.parts.props);
            this.scene.add(this.parts.life.root);
        });

        lightScene(this.scene, [this.ocean.mesh]);
        this.cull = createVisibility(this.parts, q);
        this.setDay(this.dayIndex, true);
        this.sky.flush();
        onProgress?.(0.96, 'Pronto.');
    }

    setDay(index, instant = false) {
        const stop = DAY_STOPS[index];
        this.dayIndex = index;
        this.fromStop = this.blend >= 1 ? this.toStop : { ...this.env, clouds: this.sky.uniforms.uCloudCover.value };
        this.toStop = stop;
        this.fromHour = this.hour;
        // sempre para frente no relógio
        let to = stop.hour;
        while (to < this.fromHour - 0.01) to += 24;
        this.toHour = to;
        this.blend = instant ? 1 : 0;
        if (instant) this.applyTime(1);
        return stop;
    }

    /** Obstáculos sólidos para o visitante (círculos {x,z,r} e retângulos {x0,x1,z0,z1}). */
    blockers() {
        const out = [...(this.parts.landmarks?.blockers || []), ...(this.parts.props?.solids || [])];
        for (const k of this.parts.props?.kiosks || []) out.push({ x: k.x, z: k.z, r: 2.75 });
        for (const p of this.parts.props?.postos || []) out.push({ x0: p.x - 3.9, x1: p.x + 3.9, z0: p.z - 2.4, z1: p.z + 2.4 });
        return out;
    }

    /**
     * Tudo que o visitante não atravessa: marcos/quiosques/postos + troncos de árvores
     * (r = 0,3 m) + carros estacionados e andando (retângulos atualizados pelo trânsito).
     * A câmera usa só blockers() — troncos e carros fariam o braço "piscar".
     */
    playerSolids() {
        const out = this.blockers();
        for (const t of this.parts.garden?.trees || []) out.push({ x: t.x, z: t.z, r: 0.3 });
        const props = this.parts.props;
        for (const b of props.benches) out.push({ x0: b.x - 0.9, x1: b.x + 0.9, z0: b.z - 0.27, z1: b.z + 0.27 });
        for (const b of [...props.bins, ...props.poles, ...props.beachSpots]) out.push({ x: b.x, z: b.z, r: 0.14 });
        for (const f of this.parts.traffic?.footprints || []) out.push(f);
        return out;
    }

    cycleDay() {
        return this.setDay((this.dayIndex + 1) % DAY_STOPS.length);
    }

    applyTime(k) {
        const e = k * k * (3 - 2 * k);
        this.hour = lerp(this.fromHour, this.toHour, e);
        this.sky.setHour(this.hour);
        this.sky.setClouds(lerp(this.fromStop.clouds ?? 0.4, this.toStop.clouds, e));
        this.env.exposure = lerp(this.fromStop.exposure, this.toStop.exposure, e);
        this.env.fog = lerp(this.fromStop.fog, this.toStop.fog, e);
        this.env.haze = lerp(this.fromStop.haze, this.toStop.haze, e);
        const night = this.sky.night;
        for (const part of Object.values(this.parts)) part.setNight?.(night);
        this.fill.color.setRGB(
            lerp(0.79, 0.48, night),
            lerp(0.87, 0.69, night),
            1.0
        );
        this.fill.groundColor.setRGB(
            lerp(0.43, 0.15, night),
            lerp(0.37, 0.14, night),
            lerp(0.30, 0.20, night)
        );
        this.fill.intensity = 0.48 - night * 0.22;
        const lowSun = 1 - THREE.MathUtils.smoothstep(this.sky.sunDir.y, 0.03, 0.42);
        this.fill.intensity += lowSun * (1 - night) * 0.52;
        this.warmth = lowSun * (1 - night);
        this.scene.environmentIntensity = lerp(0.92 + this.warmth * 0.28, 0.58, night);
        // Ajusta a espuma à luz ambiente para não brilhar branca demais à noite
        if (this.ocean?.uniforms?.uFoamTint) {
            const ft = this.ocean.uniforms.uFoamTint.value;
            const dayFoam = 0.97;
            const warmR = dayFoam + this.warmth * 0.06;
            const warmG = dayFoam - this.warmth * 0.03;
            const warmB = dayFoam - this.warmth * 0.11;
            ft.setRGB(
                lerp(warmR, 0.34, night),
                lerp(warmG, 0.40, night),
                lerp(warmB, 0.50, night)
            );
        }
    }

    /**
     * O mapa de sombra é refeito a cada `shadowEvery` quadros. A matriz da luz só muda
     * junto com o mapa, então não há descolamento: o atraso máximo de quem se move é de
     * um ou dois quadros. Teleporte e mudança de hora forçam o recálculo.
     */
    scheduleShadow(focus) {
        const map = this.renderer.shadowMap;
        map.autoUpdate = false;
        const jumped = this.shadowFocus.distanceToSquared(focus) > 4;
        if (this.shadowTick++ % this.quality.shadowEvery && !jumped && this.blend >= 1) return;
        this.shadowFocus.copy(focus);
        map.needsUpdate = true;
    }

    /**
     * @param {number} t tempo do mundo (s)
     * @param {THREE.Camera} camera
     * @param {THREE.Vector3} focus centro da sombra
     * @param {number} shadowRadius meio-lado da sombra (m)
     */
    update(t, dt, camera, focus, shadowRadius, player) {
        if (this.blend < 1) {
            this.blend = Math.min(1, this.blend + dt / 3.2);
            this.applyTime(this.blend);
            if (this.blend >= 1) this.hour %= 24;
        }
        this.sky.update(t, dt);
        this.rig.update(focus, shadowRadius);
        this.cull(camera, focus, shadowRadius);
        this.scheduleShadow(focus);
        const sun = this.rig.sun;
        sun.color.g *= 1 - this.warmth * 0.21;
        sun.color.b *= 1 - this.warmth * 0.45;
        sun.intensity *= 1 + this.warmth * 0.24;
        // Bias adaptativo conforme a inclinação da luz e o raio da cascata ortográfica:
        // elimina as listras horizontais (shadow acne) em lajes e pavimentos no pôr do sol e à noite.
        const elev = Math.max(0.06, Math.abs(this.sky.lightDir.y));
        const slopeK = Math.min(3.2, 0.38 / elev);
        const texel = (2 * shadowRadius) / this.quality.shadowMap;
        sun.shadow.bias = -0.00022 * slopeK - texel * 0.00045;
        sun.shadow.normalBias = 0.032 + texel * (0.42 + 0.18 * slopeK);
        updateWind(t, 0.8 + Math.sin(t * 0.13) * 0.35);
        this.ocean.update(t, camera, this.sky.daylight);
        this.surfSteps(t, player);
        const ctx = { t, dt, camera, player, ocean: this.ocean, sky: this.sky, night: this.sky.night };
        const transit = this.parts.scenery?.update(t, dt, this.ocean, this.sky.night);
        if (transit) this.ocean.setWake(0, transit.x, transit.z - 115, Math.PI, 0.42, 17, 235);
        const ferryWake = this.parts.landmarks?.ferryWake;
        if (ferryWake) this.ocean.setWake(1, ferryWake.x, ferryWake.z, ferryWake.dir, ferryWake.strength, 7.2, 58);
        this.parts.terrain?.update(t);
        this.parts.garden?.update?.(t, dt, ctx);
        this.parts.props?.update?.(t, dt, ctx);
        this.parts.landmarks?.update?.(t, dt, ctx);
        this.parts.static?.update(t, dt, ctx);
        this.parts.traffic?.update?.(t, dt, ctx);
        this.parts.life?.update?.(t, dt, ctx);
    }
}
