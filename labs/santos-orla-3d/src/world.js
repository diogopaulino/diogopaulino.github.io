/**
 * Montagem do digital twin: céu físico, sol/sombra, mar, terreno, cidade, cenário,
 * jardins, mobiliário, marcos, trânsito e vida — e a passagem das horas.
 *
 * Hora do dia: cada parada de DAY_STOPS tem uma hora solar; a troca anima a hora
 * (sempre para frente, ~3 s com easing), então o sol percorre o céu de verdade e
 * cor, neblina, exposição e luzes acompanham sem "cortes".
 *
 * A orla tem o tamanho real (7,5 km) e é montada por setores em volta do foco da câmera
 * (ver sectors.js). Na abertura só entram os trechos vizinhos do ponto de partida; o resto
 * chega aos poucos, enquanto se anda.
 */
import * as THREE from 'three';
import { addClouds } from './atmosphere.js';
import { breakSurf } from './surf.js';
import { updateWater } from './water.js';
import { createSky } from '../../shared/gfx/sky.js';
import { createOcean } from '../../shared/gfx/ocean.js';
import { createSunRig } from '../../shared/gfx/rig.js';
import { Clima, WeatherScene } from './clima.js';
import { updateWind } from '../../shared/gfx/flora.js';
import { lerp } from '../../shared/gfx/core.js';
import { DAY_STOPS, SEA_DEPTH_GLSL, SUN_DECLINATION, WALK, PLACES, warpZ, sectorOf } from './config.js';
import { updateTerrain } from './terrain.js';
import { loadGroundPhotos } from './ground.js';
import { loadFlora } from './flora.js';
import { prepareGarden } from './garden.js';
import { StaticBatch } from './batch.js';
import { lightScene, orlaProfile } from './lights.js';
import { createVisibility } from './visibility.js';
import { createSectors } from './sectors.js';
import { createFar } from './far.js';
import { createCity, citySector } from './city.js';
import { createTraffic } from './traffic.js';
import { createSignals, signalSector } from './signals.js';
import { avenueSector } from './avenida.js';
import { createLife } from './life.js';
import { landmarkSector } from './landmarks.js';
import { shopSector } from './shops.js';
import { createPalmas } from './palmas.js';
import { createHills } from './hills.js';
import { createScenery } from './scenery.js';
import { createWatersports } from './watersports.js';

/** Onde o visitante começa: no calçadão, de frente para a Praça das Bandeiras (Gonzaga). */
/** Malha do mar: célula fina perto da câmera para a frente da onda (≈ 1,8 m) ter três vértices. */
const SEA_GRID = {
    low: { n: 62, uniform: 30, cell: 1.5, growth: 1.2 },
    medium: { n: 92, uniform: 52, cell: 0.95, growth: 1.175 },
    high: { n: 126, uniform: 74, cell: 0.72, growth: 1.137 }
};

export const SPAWN = { x: PLACES.bandeiras.x + 4, z: warpZ(PLACES.bandeiras.x + 4, WALK.spawnZ), yaw: Math.PI / 2 };

// cede a vez ao navegador entre etapas (setTimeout: funciona mesmo com a aba em segundo plano)
const nextFrame = () => new Promise((r) => setTimeout(r, 0));

export class World {
    constructor(scene, renderer, quality) {
        this.scene = scene;
        this.renderer = renderer;
        this.quality = quality;
        this.parts = {};
        this.climate = new Clima();
        this.dayIndex = 1;
        this.hour = DAY_STOPS[1].hour;
        this.fromHour = this.hour;
        this.toHour = this.hour;
        this.fromStop = DAY_STOPS[1];
        this.toStop = DAY_STOPS[1];
        this.blend = 1;
        this.env = { exposure: 1, fog: 0.004, haze: 0.00016 };
        this.focus = new THREE.Vector3(SPAWN.x, 0, SPAWN.z);
        this._blockers = [];
        this._solids = [];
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
            await fn();
            this.timing[text] = Math.round(performance.now() - t0);
        };

        await step(0.06, 'Abrindo o céu de Santos…', () => {
            this.sky = createSky({
                renderer: this.renderer,
                scene: this.scene,
                declination: SUN_DECLINATION,
                cloudCover: 0.4,
                // tom do mar na bruma: é o que aparece além do corte de distância, na linha do horizonte
                ground: 0x4a5b60,
                glow: 0x2a1c10,
                // rosa azulado do lado oposto ao sol baixo, que o modelo de céu sozinho deixa quase preto
                horizon: 0xa08c9c,
                envIntensity: 1.0
            });
            this.sky.setHour(this.hour);
            addClouds(this.sky);
            this.weatherScene = new WeatherScene(this.scene, q, this.sky);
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
                grid: SEA_GRID[q.id],
                swash: 0,
                waveScale: 0.78,
                deep: 0x1b3936,
                shallow: 0x646c4e,
                scatter: 0x7c8c5e,
                deepDepth: 7.5,
                wakes: 2
            });
            this.surfSteps = breakSurf(this.ocean);
            this.scene.add(this.ocean.mesh);
        });

        // o mar lê a linha d'água real do mesmo corte que posiciona os postes (lights.js)
        this.ocean.uniforms.uOrlaProfile = orlaProfile;

        await step(0.19, 'Pedra portuguesa, asfalto e areia…', () => Promise.all([loadGroundPhotos(q.id === 'low'), loadFlora(q.id === 'low')]));

        await step(0.22, 'Mudas, bancos e quiosques…', () => {
            this.batch = new StaticBatch();
            this.pool = createVisibility(q);
            this.scene.add(this.pool.root);
            prepareGarden(q);
        });

        this.sectors = createSectors({
            scene: this.scene, quality: q, batch: this.batch, pool: this.pool,
            extras: this.sectorParts(), onChange: () => { this.stale = true; }
        });
        {
            const t0 = performance.now();
            // só o setor do visitante e os dois vizinhos (528 m de orla) antes do primeiro quadro
            const span = Math.min(1, q.sectors);
            const total = span * 2 + 1;
            let n = 0;
            for (const _ of this.sectors.fill(this.focus.x, span)) {
                onProgress?.(0.22 + (0.5 * ++n) / total, 'Calçadão, jardins e areia…');
                await nextFrame();
            }
            this.timing['Calçadão, jardins e areia…'] = Math.round(performance.now() - t0);
        }

        for (const [p, text, name, make] of this.globalParts()) {
            await step(p, text, () => {
                const part = make();
                if (!part) return;
                this.parts[name] = part;
                if (part.root) this.scene.add(part.root);
            });
        }

        this.refresh();
        this.setDay(this.dayIndex, true);
        this.sky.flush();
        onProgress?.(0.96, 'Pronto.');
    }

    /**
     * Geradores chamados uma vez por setor, depois do chão, do mobiliário e do jardim, com
     * [X_WEST, X_EAST] já no trecho: ({ quality, terrain, batch, props, index }) => parte ou null.
     * A parte pode ter root (vai para a cena com o setor), vegetation, blockers e solids (em
     * coordenadas reais), update(t, dt, ctx), setNight(k) e dispose().
     */
    sectorParts() {
        return [citySector, shopSector, landmarkSector, signalSector, avenueSector];
    }

    /**
     * Camadas que cobrem a orla inteira ou seguem o foco: [progresso, texto, nome, fábrica].
     * A parte fica em this.parts[nome] e recebe update(t, dt, ctx) e setNight(k); ctx traz
     * { camera, player, focus, world, ocean, sky, night }. blockers (câmera + visitante) e
     * footprints (só o visitante) entram na colisão, em coordenadas reais.
     */
    globalParts() {
        return [
            [0.74, 'Quadras e ruas da cidade…', 'far', () => createFar(this.quality)],
            [0.8, 'Erguendo a muralha de prédios…', 'city', () => createCity(this.quality)],
            [0.83, 'Morros, ilhas e o Guarujá…', 'hills', () => createHills(this.quality)],
            [0.85, 'Ilha das Palmas…', 'palmas', () => createPalmas(this.quality, this.parts.hills.palmas)],
            [0.86, 'Navios no canal do porto…', 'scenery', () => createScenery(this.quality)],
            [0.88, 'Caiaques, pranchas e surfistas…', 'watersports', () => createWatersports(this.quality)],
            [0.885, 'Semáforos…', 'signals', () => createSignals()],
            [0.89, 'Trânsito da avenida…', 'traffic', () => createTraffic(this.quality)],
            [0.92, 'Gente, cães e ciclistas…', 'life', () => createLife(this.quality)]
        ];
    }

    /** Refaz as listas de colisão e ilumina os materiais dos setores que acabaram de entrar. */
    refresh() {
        this.stale = false;
        lightScene(this.scene, [this.ocean.mesh]);
        const near = this.sectors.around(this.focus.x, 1);
        this._blockers.length = 0;
        this._solids.length = 0;
        for (const s of near) for (const b of s.blockers) this._blockers.push(b);
        // quiosques por perto, em coordenadas reais (o som ambiente procura o mais próximo)
        this.parts.kiosks = near.flatMap((s) => s.props.kiosks.map((k) => ({ x: k.x, z: warpZ(k.x, k.z) })));
        for (const part of Object.values(this.parts)) for (const b of part.blockers || []) this._blockers.push(b);
        for (const part of Object.values(this.parts)) for (const f of part.footprints || []) this._solids.push(f);
        this.solidsAt = this.sectors.around(this.focus.x, 0)[0]?.index ?? -1;
        // trecho contínuo de setores montados em volta do foco: a camada distante apaga ali o que eles já têm
        const loaded = this.sectors.loaded;
        let first = sectorOf(this.focus.x);
        let last = first;
        if (!loaded.has(first)) last = first - 1;
        else {
            while (loaded.has(first - 1)) first--;
            while (loaded.has(last + 1)) last++;
        }
        for (const part of Object.values(this.parts)) part.setHole?.(first, last);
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

    /**
     * Obstáculos sólidos para a câmera (círculos {x,z,r} e retângulos {x0,x1,z0,z1}), em
     * coordenadas reais. A lista é sempre a mesma: muda de conteúdo quando um setor entra ou sai.
     */
    blockers() {
        return this._blockers;
    }

    /**
     * O que se mexe e o visitante não atravessa: carros estacionados e andando (retângulos
     * atualizados pelo trânsito). O que é fixo está no mapa de ocupação de cada setor
     * (space.js). A câmera usa só blockers(): troncos e carros fariam o braço "piscar".
     */
    playerSolids() {
        return this._solids;
    }

    /** Monta agora os setores em volta de x (teleporte): sem isso o visitante cairia no vazio. */
    arrive(x, z = 0) {
        this.focus.x = x;
        for (const _ of this.sectors.fill(x));
        const { palmas } = this.parts;
        if (palmas?.ensure(this, x, z)) {
            this.sectors.space.island = palmas.space;
            palmas.setNight(this.sky.night);
        }
        this.refresh();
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
        this.sectors?.setNight(night);
        this.pool?.setNight(night);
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
        if (this.shadowTick++ % (this.quality.shadowEvery + (this.shadowSkip || 0)) && !jumped && this.blend >= 1) return;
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
        this.climate.advance(dt, player?.vehicle?.squall || 0);
        this.weatherScene.update(this.climate, camera, this.sky.night);
        this.sky.update(t, dt);
        this.rig.update(focus, shadowRadius);
        this.focus.copy(focus);
        this.sectors.update(focus.x);
        if (this.stale || this.sectors.around(focus.x, 0)[0]?.index !== this.solidsAt) this.refresh();
        this.pool.cull(camera, focus, shadowRadius);
        this.scheduleShadow(focus);
        const sun = this.rig.sun;
        sun.color.g *= 1 - this.warmth * 0.21;
        sun.color.b *= 1 - this.warmth * 0.45;
        sun.intensity *= (1 + this.warmth * 0.24) * (1 - this.climate.rain * .88);
        // Bias adaptativo conforme a inclinação da luz e o raio da cascata ortográfica:
        // elimina as listras horizontais (shadow acne) em lajes e pavimentos no pôr do sol e à noite.
        const elev = Math.max(0.06, Math.abs(this.sky.lightDir.y));
        const slopeK = Math.min(3.2, 0.38 / elev);
        const texel = (2 * shadowRadius) / this.quality.shadowMap;
        sun.shadow.bias = -0.00022 * slopeK - texel * 0.00045;
        sun.shadow.normalBias = 0.032 + texel * (0.42 + 0.18 * slopeK);
        updateWind(t, 0.8 + Math.sin(t * 0.13) * 0.35 + this.climate.rain * .75);
        this.ocean.update(t, camera, this.sky.daylight);
        // no modo Mapa a câmera vê além da malha do mar: ela cresce com a altitude
        const reach = Math.min(4, Math.max(1, camera.position.y / 900));
        this.ocean.mesh.scale.set(reach, 1, reach);
        this.surfSteps(t, player);
        const ctx = { t, dt, camera, player, rain: this.climate.rain, wet: this.climate.wet, focus: this.focus, shadow: shadowRadius, world: this, ocean: this.ocean, sky: this.sky, night: this.sky.night };
        updateTerrain(t);
        updateWater(t, { camera, sky: this.sky, height: this.renderer.domElement.height });
        this.sectors.tick(t, dt, ctx);
        // as esteiras do navio e da balsa saem de scenery.js, pelo `ctx.ocean`
        for (const part of Object.values(this.parts)) part.update?.(t, dt, ctx);
    }
}
