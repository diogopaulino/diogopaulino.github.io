/**
 * Santos Orla 3D — laço principal.
 * Digital twin procedural navegável: descida aérea → passeio José Menino → Ponta da Praia.
 *
 * Pipeline: cena HDR (MSAA) → AO → neblina atmosférica → bloom → raios de sol → ACES.
 * Resolução adaptativa (qualidade "auto"): mede fps a cada 0,5 s e ajusta o pixel ratio
 *   fps < 42 → −0,1 até o piso da tela   ·   fps > 57 → +0,05 até o orçamento de pixels
 *
 * Guia da cidade (catalogo.js + guia.js): pontos com história, mapa, fichas e passeio guiado.
 * Objetivo (roteiro): descobrir os 8 marcos essenciais da orla. O alvo é o marco não visitado mais
 *   próximo (com histerese de 25 % para não alternar); seta no HUD (gfx/guide), farol de luz
 *   no mundo e toast + sino ao chegar a ≤ DISCOVER_RADIUS m. Progresso salvo no localStorage.
 *
 * Zero travas: loading com timeout (35 s) e erro com "tentar de novo"; perda de contexto
 *   WebGL vira aviso; aba oculta/foco perdido pausam e soltam teclas; pausa tem "voltar ao
 *   Gonzaga" (sai de qualquer enrosco) e "recomeçar roteiro"; a intro pode ser pulada.
 * dt do quadro limitado a 1/20 s (sem saltos de física após travadas).
 */

import * as THREE from 'three';
import { detail } from './lod.js';
import { createPipeline } from '../../shared/gfx/post.js';
import { configureAssets } from '../../shared/gfx/assets.js';
import { configureTextures } from '../../shared/gfx/textures.js';
import { pickTier, detectSoftwareGL, detectMobile, smoothstep } from '../../shared/gfx/core.js';
import { Guide } from '../../shared/gfx/guide.js';
import { sharpRatio, ratioFloor } from '../../shared/gfx/resolution.js';

import { canReach } from './space.js';
import { STORAGE_KEY, QUALITY, VIEW_MODES, LANDMARKS, DAY_STOPS, DISCOVER_RADIUS, LAND_Y, ZONES, worldGroundY, warpZ, unwarpZ, shoreline, hasSand, onIsland } from './config.js';
import { boatAt } from './palmas.js';
import { Clima } from './clima.js';
import { World, SPAWN } from './world.js';
import { DEBT } from './campanha.js';
import { goalLine } from './cartao.js';
import { Pedal, startX as RACE_START } from './pedal.js';
import { Player, loadHero, loadBather } from './player.js';
import { OrlaCamera } from './camera.js';
import { Input } from './input.js';
import { Aim } from './mira.js';
import { OrlaAudio } from './audio.js';
import { Assalto } from './assalto.js';
import { Falas } from './falas.js';
import { Comercio } from './comercio.js';
import { Rua } from './rua.js';
import { Embarque } from './embarque.js';
import { photographCrew } from './tripulacao.js';
import { FROTA, article } from './frota.js';
import { Esbarroes } from './esbarroes.js';
import { Luta } from './luta.js';
import { Radio } from './radio.js';
import { Manobras } from './manobras.js';
import { Nautica } from './nautica.js';
import { Treino } from './treino.js';
import { Balanco } from './balanco.js';
import { Barracas } from './lona.js';
import { Controles } from './controles.js';
import { Partidas } from './partidas.js';
import { Efeitos } from './efeitos.js';
import { Acao } from './acao.js';
import { Caderno } from './caderno.js';
import { Patrulha } from './patrulha.js';
import { Driver } from './volante.js';
import { Mapa } from './mapa.js';
import { Missions } from './missoes.js';
import { atSea } from './navegacao.js';
import { Radar } from './radar.js';
import { ASSENTO } from './assento.js';
import { UI } from './ui.js';
import { bindTaps, toSegment } from './toque.js';
import { CityGuide, viewOf } from './guia.js';
import { DUSK } from './batch.js';
import { trailStop } from './passaporte.js';
import { SPOTS, spotById, spotDistance } from './catalogo.js';

const MAX_DT = 1 / 20;
const LOAD_TIMEOUT = 35000;

const coarsePointer = () => matchMedia('(pointer: coarse)').matches;

function withTimeout(promise, ms, message) {
    let timer;
    return Promise.race([
        promise.finally(() => clearTimeout(timer)),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); })
    ]);
}

/** Farol de luz sobre o próximo ponto do roteiro: coluna aditiva + anel pulsante no chão. */
function createBeacon() {
    const group = new THREE.Group();
    group.name = 'beacon';
    const uniforms = { uTime: { value: 0 }, uFade: { value: 1 }, uColor: { value: new THREE.Color(1.15, 0.62, 0.16) } };
    const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 1.3, 90, 24, 1, true).translate(0, 45, 0),
        new THREE.ShaderMaterial({
            uniforms,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            vertexShader: /* glsl */ `
                varying vec2 vUv;
                varying float vRim;
                void main() {
                    vUv = uv;
                    vec4 mv = modelViewMatrix * vec4(position, 1.0);
                    vec3 n = normalize(normalMatrix * normal);
                    vRim = 1.0 - abs(dot(n, normalize(-mv.xyz)));
                    gl_Position = projectionMatrix * mv;
                }`,
            fragmentShader: /* glsl */ `
                uniform float uTime;
                uniform float uFade;
                uniform vec3 uColor;
                varying vec2 vUv;
                varying float vRim;
                void main() {
                    float h = vUv.y;
                    float a = pow(1.0 - h, 2.4) * 0.5 + 0.03;
                    a *= 0.78 + 0.22 * sin(h * 46.0 - uTime * 2.6);
                    a *= 0.55 + 0.45 * (1.0 - vRim);
                    gl_FragColor = vec4(uColor, a * uFade);
                }`
        })
    );
    beam.frustumCulled = false;
    const ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(1.6, 0.9, 0.25), transparent: true, opacity: 0.6, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.75, 48).rotateX(-Math.PI / 2), ringMat);
    ring.position.y = 0.06;
    const UP = new THREE.Vector3(0, 1, 0), slope = new THREE.Vector3();
    group.add(beam, ring);
    group.visible = false;
    return {
        group,
        /** `d`: metros do visitante. A coluna some entre 60 e 25 m, para não lavar a vista do lugar. */
        update(t, d, taxi, water) {
            const { x, z } = group.position;
            // O anel deita no caimento do chão. Plano, ele afundava na areia, que desce para o mar.
            const fall = (dx, dz) => water ? 0 : THREE.MathUtils.clamp((worldGroundY(x - dx, z - dz) - worldGroundY(x + dx, z + dz)) / 6, -0.12, 0.12);
            ring.quaternion.setFromUnitVectors(UP, slope.set(fall(3, 0), 1, fall(0, 3)).normalize());
            uniforms.uTime.value = t;
            uniforms.uFade.value = smoothstep(25, 60, d);
            beam.visible = uniforms.uFade.value > 0.01;
            const p = (t * 0.6) % 1;
            if (taxi) {
                // Área de parada de 16 m no sentido da via, visível mesmo de perto.
                ring.scale.set(3, 1, 1.55);
                ringMat.opacity = 0.7 + 0.2 * Math.sin(t * 4);
            } else {
                ring.scale.setScalar(0.6 + p * 1.6);
                ringMat.opacity = 0.7 * (1 - p);
            }
        }
    };
}

class App {
    constructor() {
        this.ui = new UI();
        this.canvas = document.getElementById('scene');
        this._tap = new THREE.Vector3();
        this.settings = this.loadSettings();
        this.visited = new Set((this.settings.visited || []).filter((id) => spotById(id)));
        this.state = 'loading';
        this.time = 0;
        this.mode = VIEW_MODES[this.settings.mode] ? this.settings.mode : 'tourist';
        this.paused = false;
        this.fpsAccum = 0;
        this.fpsFrames = 0;
        this.hudAccum = 0;
        this.input = new Input();
        this.audio = new OrlaAudio();
        this.player = null;
        this.pixelRatio = 1;
        this._landedOnce = false;
        this.pinned = null;
        this.target = null;
        this.guide = new Guide(document.getElementById('guide'));
        this.ui.setTour(this.visited);
    }

    loadSettings() {
        const fallback = { quality: 'auto', volume: 65, muted: false, mode: 'tourist', day: 2, visited: [], onboarded: false, sens: 1, firstPerson: { foot: false, bike: false } };
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : null;
            if (!parsed || typeof parsed !== 'object') return fallback;
            if (!Array.isArray(parsed.postcards)) delete parsed.postcards;
            if (!Array.isArray(parsed.visited)) delete parsed.visited;
            if (!Number.isFinite(parsed.volume)) delete parsed.volume;
            if (!(parsed.sens >= 0.3 && parsed.sens <= 2.5)) delete parsed.sens;
            // `eyes` gravava primeira pessoa mesmo para quem nunca escolheu a vista
            delete parsed.eyes;
            parsed.firstPerson = { ...fallback.firstPerson, ...parsed.firstPerson };
            return { ...fallback, ...parsed };
        } catch {
            return fallback;
        }
    }

    saveSettings() {
        try {
            this.settings.visited = [...this.visited];
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
        } catch { /* modo privado */ }
    }

    async init() {
        const t0 = performance.now();
        this.timing = {};
        this.ui.setLoading(0.03, 'Preparando a orla…');
        try {
            this.renderer = new THREE.WebGLRenderer({
                canvas: this.canvas,
                antialias: false, // o AA vem do MSAA do alvo HDR
                powerPreference: 'high-performance',
                alpha: false,
                stencil: false
            });
        } catch {
            this.ui.showError('WebGL indisponível. Ative a aceleração de hardware ou tente outro navegador.');
            return;
        }
        this.canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            this.state = 'error';
            this.audio.suspend();
            this.ui.showError('A placa de vídeo reiniciou a cena (memória ou economia de energia). Toque em tentar de novo.');
        });

        const software = detectSoftwareGL(this.renderer);
        // O fundo do menu só precisa de um quadro ao entrar, mudar a luz ou girar
        // o aparelho em renderização por software ou com movimento reduzido.
        this.staticMenu = software || matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.menuDirty = true;
        const tier = software ? 'low' : pickTier(this.settings.quality);
        this.quality = QUALITY[tier];
        this.software = software;
        this.sizeCanvas(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = this.quality.shadows;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.info.autoReset = false;
        configureTextures(this.renderer);
        configureAssets(this.renderer, null, tier);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.35, this.quality.far);

        this.world = new World(this.scene, this.renderer, this.quality);
        this.world.climate = new Clima(this.settings.weather);
        this.world.dayIndex = Number.isInteger(this.settings.day) && DAY_STOPS[this.settings.day] ? this.settings.day : 1;
        this.world.hour = DAY_STOPS[this.world.dayIndex].hour;
        // o avatar do visitante baixa enquanto o mundo é montado
        const hero = loadHero();
        await withTimeout(
            this.world.build((p, text) => this.ui.setLoading(p * 0.9, text)),
            LOAD_TIMEOUT,
            'A orla demorou demais para montar neste aparelho. Tente de novo ou escolha a qualidade Performance.'
        );

        this.timing.build = Math.round(performance.now() - t0);
        this.post = createPipeline(this.renderer, { tier, sky: this.world.sky, software, smooth: true });
        Object.assign(this.post.params, {
            bloom: 0.052, ao: 0.68, aoRadius: 1.25, fogFalloff: 0.0115, fogBase: 0, rays: 0.19, fogSunGlow: 0.042,
            // resposta de foto: cor contida, sombra com um resto de céu, branco levemente quente
            saturation: 0.93, contrast: 1.0, vignette: 0.16, grain: 0.012
        });
        this.post.params.lift.setRGB(0.0022, 0.0028, 0.0038);
        this.post.params.gain.setRGB(1.015, 1.0, 0.975);

        this.outfit = await hero;
        this.player = new Player(this.scene, SPAWN, this.outfit);
        this.player.scenery = () => this.world.sectors.around(this.player.x).map((s) => s.group);
        // Os carros mostram um vulto ao volante até a foto da tripulação ficar pronta.
        this.world.parts.life?.ready.then(() => photographCrew(this.renderer, this.world.parts.life.cast, this.outfit, { high: 144, medium: 112 }[tier] ?? 80))
            .catch((error) => console.warn('Tripulação: sem fotos, os carros seguem com vultos.', error));
        this.world.parts.life?.ready.then(() => {
            const { traffic, life } = this.world.parts;
            traffic.riders.load(life.cast, tier === 'low' ? 2 : 1);
            traffic.batedores.load(life.cast);
        });
        this.player.blockers = this.world.playerSolids();
        this.player.space = this.world.sectors.space;
        this.player.space.onHit = (type, x, z, speed) => {
            this.world.parts.life?.impact?.(x, z, speed);
            if (type === 'carrinho' || type === 'reboque' || type === 'tenda') this.trade.alarm(x, z);
            const rx = x - this.player.x, rz = z - this.player.z;
            this.audio.furniture(type, speed, Math.hypot(rx, rz), (rz * Math.sin(this.player.look) - rx * Math.cos(this.player.look)) / 6);
        };
        if (this.world.parts.life) this.world.parts.life.onFishing = (kind, x, z) => {
            const rx = x - this.player.x, rz = z - this.player.z;
            this.audio.fishing(kind, Math.hypot(rx, rz), (rz * Math.sin(this.player.look) - rx * Math.cos(this.player.look)) / 5);
        };
        this.player.people = this.world.parts.life?.bodies ?? [];
        this.race = new Pedal(this.scene);
        this.race.record(this.settings.pedalBest);
        this.rig = new OrlaCamera(this.camera);
        this.rig.blockers = this.world.blockers();
        Object.assign(this.rig.eyes, this.settings.firstPerson);
        this.rig.update(0.016, this.player, window.innerWidth / window.innerHeight);
        this.beacon = createBeacon();
        this.scene.add(this.beacon.group);
        if (this.world.parts.traffic) {
            this.world.parts.traffic.onHonk = (x, z) => this.audio.honk(Math.hypot(x - this.player.x, z - this.player.z));
        }
        this.dayStop = DAY_STOPS[this.world.dayIndex];
        this.ui.setDay(this.dayStop);

        this.ui.setLoading(0.94, 'Compilando shaders…');
        this.world.update(0, 0.016, this.camera, this.rig.focus, this.quality.shadowRadius, this.player);
        // A cena é desenhada num alvo HDR linear. Compilar com o canvas ativo geraria a versão
        // sRGB de cada programa, que nunca é usada, e recompilaria tudo no primeiro quadro.
        const probe = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
        this.renderer.setRenderTarget(probe);
        const compiling = this.renderer.compileAsync(this.scene, this.camera);
        this.renderer.setRenderTarget(null);
        try {
            await withTimeout(compiling, 8000, 'compile');
        } catch { /* compila sob demanda */ }
        probe.dispose();
        this.timing.compiled = Math.round(performance.now() - t0);
        await new Promise((resolve) => setTimeout(resolve, 0));

        this.bindUI();
        this.input.bind();
        window.addEventListener('resize', () => { this._pendingResize = true; });
        this.onResize();

        // O primeiro quadro já usa a luz e a névoa do horário salvo. Evita
        // renderizar duas vezes o fundo quando o menu permanece estático.
        this.state = 'menu';
        this.frame(0.016);
        this.menuDirty = false;
        this.timing.ready = Math.round(performance.now() - t0);
        this.ui.hideLoading();
        this.ui.showMenu(true);
        this.city.openHash();
        requestAnimationFrame(this.loop);
    }

    hintText() {
        if (this.player.vehicle || this.mode !== 'tourist' || coarsePointer()) return '';
        return 'Setas ou WASD andam · arraste para olhar em volta · B pega a bike';
    }

    applyMode(mode) {
        if (!VIEW_MODES[mode]) return;
        if (this.patrol?.active && mode !== 'tourist') {
            this.ui.toast('Durante a busca, abra o mapa pelo radar.');
            return;
        }
        if (this.missions?.id && mode !== 'tourist') return;
        if (this.race.active && mode !== 'tourist') {
            this.race.stop(this.player);
            this.ui.toast('Pedal encerrado');
        }
        this.city.dropTour();
        this.mode = mode;
        this.settings.mode = mode;
        this.saveSettings();
        this.ui.setMode(mode);
        if (this.state === 'playing') {
            if (this.rig.phase !== 'intro') this.rig.setMode(mode);
            else this.rig.mode = mode;
            this.ui.setHint(this.hintText());
        }
    }

    cycleDay() {
        this.dayStop = this.world.cycleDay();
        this.settings.day = this.world.dayIndex;
        this.saveSettings();
        this.ui.setDay(this.dayStop);
    }

    /** O mapa conserva a pausa anterior quando o jogador apenas consulta a carta. */
    openMap(tasks = false) {
        const resume = this.state === 'playing' && !this.paused;
        if (resume) this.setPaused(true);
        this.mapa.open({
            player: this.player, pinned: this.pinned, target: this.goal(),
            missions: this.missions.list, goal: goalLine(this),
            onClose: () => { if (resume && !document.hidden) this.setPaused(false); },
            onMission: (m) => {
                if (this.paused) this.setPaused(false);
                this.missions.brief(m.id);
            },
            onGuide: () => this.city.showGuide(),
            onWaypoint: (point) => {
                if (this.paused) this.setPaused(false);
                if (this.missions.id === 'baia' && this.missions.baia.free) {
                    if (point && !atSea(point.x, point.z)) return this.ui.toast('Escolha um ponto dentro da área de navegação.');
                    this.pinned = this.target = point;
                    return this.ui.toast(point ? 'Destino marcado no mar' : 'Destino removido');
                }
                if (this.missions.id || this.driver.fare || this.race.active) {
                    return this.ui.toast('Encerre a atividade na pausa para trocar o destino.');
                }
                if (this.state === 'menu') this.start({ skipIntro: true });
                this.cancelTask();
                this.applyMode('tourist');
                this.pinned = this.target = point;
                this.ui.toast(point ? 'Destino · ' + point.name : 'Destino removido', 1600);
            }
        });
        if (tasks) this.mapa.tasks(true);
    }

    goal() {
        if (['placa', 'baia', 'retreta'].includes(this.missions.id)) return this.missions.target;
        return this.missions.target || this.driver.fare?.target || this.street?.target ||
            (this.mode === 'tourist' ? (this.driver.car ? this.pinned : this.target) : null);
    }

    cancelTask() {
        this.missions.stop();
        this.driver.cancelFare();
        this.race.stop(this.player);
    }

    startRace() {
        if (this.paused) this.setPaused(false);
        if (this.patrol.locked) return;
        if (this.state === 'menu') this.start({ skipIntro: true });
        this._landedOnce = true;
        this.applyMode('tourist');
        this.input.clear();
        this.ui.els.toast.hidden = true;
        this.ui.setHint('');
        this.input.runToggle = false;
        document.getElementById('runButton').setAttribute('aria-pressed', 'false');
        this.missions.stop();
        this.driver.exit(true);
        this.world.arrive(RACE_START);
        this.race.start(this.player);
        this.syncBikeUi();
        this.rig.pitch = 0.21;
        this.rig.zoom = 1;
        this.rig.phase = 'walk';
        this.rig.snap(this.player);
        this.pinned = null;
        this.target = null;
        this.canvas.focus?.({ preventScroll: true });
    }

    bikeAvailable() {
        return !this.player.sea.on && this.missions.id !== 'resgate' && this.missions.id !== 'pesca' && !this.player.vehicle &&
            this.state === 'playing' && this.rig.phase === 'walk' && !this.training.active;
    }

    toggleBike() {
        if (this.paused || !this.bikeAvailable()) return;
        if (this.race.active) this.race.stop(this.player);
        const msg = this.player.toggleBike();
        this.ui.setHint(coarsePointer() && this.player.riding ? 'Bike · empurre para pedalar, puxe para frear, arraste a tela para virar' : msg, 2800);
        this.syncBikeUi();
    }

    toggleSkate() {
        if (this.player.sea.on || this.missions.id === 'resgate' || this.player.vehicle || this.state !== 'playing' || this.paused || this.rig.phase !== 'walk' || this.boarding.active || this.training.active) return;
        if (this.race.active) this.race.stop(this.player);
        const msg = this.player.toggleSkate();
        this.ui.setHint(coarsePointer() && this.player.skate.on ? 'Skate · empurre para remar · Ollie pula · Manobra gira a tábua no ar' : msg, 3600);
        this.syncBikeUi();
    }

    /** Primeira ou terceira pessoa; a escolha vale à parte para o passo e para a bike. */
    toggleView() {
        if (this.missions.id === 'foto' || this.rig.phase !== 'walk') return;
        const inside = this.rig.toggleEyes(this.player);
        this.settings.firstPerson = { ...this.rig.eyes };
        this.saveSettings();
        this.ui.toast(inside ? (this.driver.car ? 'Vista do capô' : this.player.vehicle?.boat ? 'Vista da proa' : 'Primeira pessoa') : 'Terceira pessoa', 1200);
    }

    syncBikeUi() {
        const on = String(!!this.player?.riding && !this.player.skate.on && !this.player.sea.on);
        const run = document.getElementById('runButton');
        const stick = document.getElementById('moveStick');
        if (this.player.vehicle) {
            stick.querySelector('.stick-hint').textContent = 'dirigir';
            stick.setAttribute('aria-label', 'Arraste para os lados para virar');
            return;
        }
        const { riding, skate, sea } = this.player;
        stick.querySelector('.stick-hint').textContent = skate.on || sea.on ? 'remar' : riding ? 'pedalar' : 'andar';
        stick.setAttribute('aria-label', skate.on || sea.on ? 'Remar e virar' : riding ? 'Pedalar e virar' : 'Andar');
        this.ui.els.hud.dataset.ride = sea.on ? 'mar' : skate.on ? 'skate' : riding ? 'bike' : '';
        const jump = document.getElementById('jumpButton');
        jump.hidden = riding && !skate.on;
        jump.textContent = skate.on ? 'Ollie' : 'Pular';
        jump.setAttribute('aria-label', jump.textContent);
        if (this.training?.active) {
            jump.hidden = false;
            jump.textContent = 'Força';
            jump.setAttribute('aria-label', 'Fazer uma repetição');
        }
        document.getElementById('trickButton').hidden = !skate.on;
        document.getElementById('skateButton').setAttribute('aria-pressed', String(skate.on));
        document.getElementById('skateTouchButton').setAttribute('aria-pressed', String(skate.on));
        run.textContent = sea.on ? 'Remar forte' : riding ? 'Sprint' : 'Correr';
        run.setAttribute('aria-label', run.textContent);
        document.getElementById('bikeButton')?.setAttribute('aria-pressed', on);
        document.getElementById('bikeTouchButton')?.setAttribute('aria-pressed', on);
    }

    /** Saldo no alto da tela; a diferença sobe ao lado quando muda. */
    syncPurse() {
        const { cash } = this.driver;
        if (cash === this.shownCash) return;
        const [total, change, aim] = document.getElementById('purse').children;
        total.textContent = 'R$ ' + cash.toLocaleString('pt-BR');
        aim.textContent = this.settings.completed?.acerto || cash >= DEBT ? '' : 'meta R$ ' + DEBT.toLocaleString('pt-BR');
        const diff = cash - (this.shownCash ?? cash);
        this.shownCash = cash;
        change.classList.remove('on');
        if (!diff) return;
        change.textContent = (diff > 0 ? '+' : '−') + ' R$ ' + Math.abs(diff).toLocaleString('pt-BR');
        change.classList.toggle('out', diff < 0);
        void change.offsetWidth;
        change.classList.add('on');
    }

    /** Teleporte para um marco (menu "Roteiro", rótulo no mapa) ou para o início. */
    goTo(x, z, yaw, pitch = 0.2) {
        this.robbery.reset();
        this.brawl.reset();
        this.talk.reset();
        this.trade.reset();
        this.street.reset();
        this.effects.reset();
        this.actionKit.reset();
        this.caderno.hide();
        if (this.state === 'menu') this.start({ skipIntro: true });
        this.city.dropTour();
        this.race.stop(this.player);
        this.missions.stop();
        this.driver.exit(true);
        this.world.arrive(x, z);
        this.player.reset(x, z, yaw);
        if (this.player.riding && !this.player.canRide()) {
            this.player.toggleBike();
            this.syncBikeUi();
        }
        if (this.mode === 'map' || this.mode === 'cinematic') this.applyMode('tourist');
        else if (this.rig.phase === 'visit') this.rig.setMode(this.mode);
        this.rig.pitch = pitch;
        if (this.rig.phase === 'walk') this.rig.snap(this.player);
        this.ui.setHint('');
        this.pinned = null;
        this.target = null;
    }

    goToSpot(id) {
        if (this.patrol.locked) return;
        const spot = spotById(id);
        const go = () => {
            this.goTo(spot.x, spot.z, spot.face, spot.pitch);
            if (spot.via) this.ui.setHint('O barco de volta sai do trapiche', 4200);
        };
        // a ilha é montada na primeira visita: a tela escurece enquanto isso
        if (spot.via) this.cut(go);
        else go();
        this.canvas.focus({ preventScroll: true });
    }

    /** Escurece, faz a troca de lugar e clareia. */
    cut(fn) {
        const shell = this.canvas.closest('.game-shell');
        shell.classList.add('is-cut');
        clearTimeout(this._cut);
        this._cut = setTimeout(() => {
            fn();
            shell.classList.remove('is-cut');
        }, 280);
    }

    /** Travessia entre a Ponte Edgard Perdigão e a Ilha das Palmas; o destino marcado continua valendo. */
    sail({ to, toast }) {
        if (this.patrol.locked) return;
        const { pinned } = this;
        this.input.clear();
        this.cut(() => {
            this.goTo(to.x, to.z, to.yaw, 0.12);
            this.pinned = this.target = pinned;
            this.ui.toast(toast, 2400);
        });
    }

    /** Destino escolhido no guia: a seta e o farol apontam para ele até a chegada. */
    follow(id) {
        this.missions.stop();
        this.driver.cancelFare();
        if (this.state === 'menu') this.start({ skipIntro: true });
        this.race.stop(this.player);
        this.applyMode('tourist');
        this.input.clear();
        const spot = spotById(id);
        // a ilha só se alcança de barco: a seta leva até o embarque
        const boat = spot.via && !onIsland(this.player.z) ? spotById(spot.via) : null;
        this.pinned = this.target = boat || spot;
        if (boat) this.ui.toast(`${boat.short} · de lá sai o barco para a ilha`, 4200);
        else this.ui.toast('Destino · ' + spot.name, 2000);
        this.canvas.focus({ preventScroll: true });
    }

    /** Passeio guiado: a câmera enquadra o ponto e o visitante espera no lugar de chegada. */
    visitSpot(spot) {
        this.robbery.reset();
        this.street.reset();
        this.effects.reset();
        this.actionKit.reset();
        this.caderno.hide();
        if (this.state === 'menu') this.start({ skipIntro: true });
        this.race.stop(this.player);
        const view = viewOf(spot);
        // passeio aberto durante a descida: sem isto o pouso devolveria a câmera ao visitante
        this._landedOnce = true;
        this.missions.stop();
        this.driver.exit(true);
        this.world.arrive(view.eye[0], view.eye[2]);
        this.player.reset(spot.x, spot.z, spot.face);
        this.rig.visit(view);
        this.ui.setHint('');
        this.pinned = this.target = null;
        this.nearSpot = spot;
        this.see(spot);
    }

    bindUI() {
        const $ = (id) => document.getElementById(id);
        this.aim = new Aim(this);
        this.city = new CityGuide(this);
        this.driver = new Driver(this);
        this.radar = new Radar($('radar'));
        this.mapa = new Mapa($('streetMap'));
        this.patrol = new Patrulha(this);
        this.missions = new Missions(this);
        this.world.stalls = this.stalls = new Barracas(this);
        this.effects = new Efeitos(this);
        this.actionKit = new Acao(this);
        this.caderno = new Caderno(this);
        this.robbery = new Assalto(this);
        this.street = new Rua(this);
        this.boarding = new Embarque(this);
        this.bumps = new Esbarroes(this);
        this.brawl = new Luta(this);
        this.radio = new Radio(this);
        this.talk = new Falas(this);
        this.trade = new Comercio(this);
        this.tricks = new Manobras(this);
        this.nautica = new Nautica(this);
        this.training = new Treino(this);
        this.swing = new Balanco(this);
        this.player.afterPose = (dt) => {
            this.training.settle(dt);
            this.brawl.body(dt);
        };
        this.saves = new Partidas(this);
        $('pauseGoal').addEventListener('click', () => {
            const chapter = this.missions.next;
            this.setPaused(false);
            if (!this.missions.id && !this.patrol.active && chapter) this.missions.brief(chapter.mission);
        });
        $('walletJobs').addEventListener('click', () => {
            $('wallet').close();
            this.openMap(true);
        });
        for (const id of ['radar', 'mapButton', 'pauseMap']) $(id).addEventListener('click', () => this.openMap());
        $('missionsButton').addEventListener('click', () => this.openMap(true));
        $('cancelTask').addEventListener('click', () => {
            this.cancelTask();
            this.setPaused(false);
            this.ui.toast('Missão encerrada');
        });
        $('raceRetry').addEventListener('click', () => this.startRace());
        const settings = $('settingsSheet');
        const weather = $('weatherSelect');
        weather.value = this.world.climate.mode;
        weather.onchange = () => {
            // A abertura é uma imagem estática. Em jogo, a frente chega aos poucos.
            if (this.state === 'menu') this.world.climate = new Clima(weather.value);
            else this.world.climate.mode = weather.value;
            this.settings.weather = weather.value;
            this.saveSettings();
            this.menuDirty = true;
        };
        for (const id of ['settingsButton', 'pauseSettings']) $(id).addEventListener('click', () => {
            this.aim.clear();
            this.input.clear();
            if (this.state === 'playing' && !this.paused) {
                this.setPaused(true);
                settings.addEventListener('close', () => {
                    if (!document.hidden) this.setPaused(false);
                }, { once: true });
            }
            settings.showModal();
        });
        settings.querySelector('[data-close]').addEventListener('click', () => settings.close());
        settings.addEventListener('click', (e) => {
            if (e.target !== settings) return;
            const rect = settings.getBoundingClientRect();
            if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) settings.close();
        });
        document.querySelectorAll('[data-day]').forEach((button) => {
            button.addEventListener('click', () => {
                const index = Number(button.dataset.day);
                this.dayStop = this.world.setDay(index, true);
                this.menuDirty = true;
                this.settings.day = index;
                this.saveSettings();
                this.ui.setDay(this.dayStop);
            });
        });
        $('startButton').addEventListener('click', () => this.saves.current ? this.saves.load(this.saves.current) : this.start({
            opening: true,
            skipIntro: this.mode === 'map' || this.mode === 'cinematic' || matchMedia('(prefers-reduced-motion: reduce)').matches
        }));
        $('resumeButton')?.addEventListener('click', () => this.setPaused(false));
        $('pauseMenuButton')?.addEventListener('click', () => {
            this.setPaused(false);
            this.backToMenu();
        });
        $('respawnButton')?.addEventListener('click', () => {
            if (this.patrol.active) return this.patrol.surrender();
            this.setPaused(false);
            this.goTo(SPAWN.x, SPAWN.z, SPAWN.yaw);
        });
        $('resetTourButton')?.addEventListener('click', () => {
            this.visited.clear();
            this.saveSettings();
            this.ui.setTour(this.visited);
            this.pinned = null;
            this.target = null;
            this.ui.toast(`Guia zerado: ${SPOTS.length} pontos para descobrir`);
        });
        $('retryButton')?.addEventListener('click', () => location.reload());
        $('pauseButton')?.addEventListener('click', () => this.setPaused(!this.paused));
        $('soundButton')?.addEventListener('click', () => this.toggleMute());
        $('dayButton')?.addEventListener('click', () => this.cycleDay());
        $('viewButton').addEventListener('click', () => this.toggleView());
        $('jumpButton').addEventListener('click', () => this.input.tapJump());
        $('radioBoat').addEventListener('click', () => this.act());
        $('actionButton').addEventListener('click', () => this.act());
        $('bikeButton')?.addEventListener('click', () => this.toggleBike());
        $('bikeTouchButton')?.addEventListener('click', () => this.toggleBike());
        for (const id of ['skateButton', 'skateTouchButton']) $(id).addEventListener('click', () => this.toggleSkate());
        $('runButton')?.addEventListener('click', (e) => {
            this.input.runToggle = !this.input.runToggle;
            e.currentTarget.setAttribute('aria-pressed', String(this.input.runToggle));
        });
        $('skipIntroButton')?.addEventListener('click', () => this.rig.skipIntro());

        $('qualitySelect')?.addEventListener('change', (e) => {
            this.settings.quality = e.target.value;
            this.saveSettings();
            // o tier define geometria e alvos de render: recarrega para aplicar
            location.reload();
        });
        $('volumeSlider')?.addEventListener('input', (e) => {
            this.settings.volume = Number(e.target.value);
            this.audio.setVolume(this.settings.volume / 100);
            if (this.settings.muted === this.settings.volume > 0) this.toggleMute();
            const label = $('volumeValue');
            if (label) label.textContent = String(this.settings.volume);
            this.saveSettings();
        });

        const sens = $('sensSlider');
        const showSens = () => {
            sens.value = String(this.settings.sens);
            $('sensValue').textContent = this.settings.sens.toFixed(1).replace('.', ',');
        };
        showSens();
        sens.addEventListener('input', () => {
            this.settings.sens = Number(sens.value);
            showSens();
            this.saveSettings();
        });

        // Delegação no shell — chips do menu e do HUD
        document.querySelector('.game-shell')?.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-mode]');
            if (!btn || !btn.classList.contains('chip')) return;
            e.preventDefault();
            this.applyMode(btn.dataset.mode);
        });

        const touch = $('touchControls');
        if (touch) {
            const coarse = coarsePointer();
            touch.hidden = !coarse;
            touch.style.display = coarse ? '' : 'none';
            document.documentElement.classList.toggle('is-touch', coarse);
        }

        // rótulos na cena e no mapa: abrem a ficha do ponto
        $('worldLabels')?.addEventListener('click', (e) => {
            const label = e.target.closest('[data-id]');
            if (label && this.state === 'playing' && !this.paused) this.city.showSpot(label.dataset.id);
        });

        this.controles = new Controles(this);
        bindTaps($('hud'));
        bindTaps($('worldLabels'));
        this.canvas.addEventListener('wheel', (e) => {
            if (this.state !== 'playing' || this.rig.phase !== 'walk') return;
            e.preventDefault();
            this.rig.zoomBy(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0008));
        }, { passive: false });

        window.addEventListener('keydown', (e) => {
            const tag = e.target?.tagName;
            if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.repeat) return;
            if ($('saves').open || $('wallet').open || this.patrol.prison.active || this.missions.busy || this.mapa.isOpen || this.city.open || settings.open || e.metaKey || e.ctrlKey) return;
            if (e.code === 'KeyN' && !this.paused) return this.openMap();
            if (this.state !== 'playing') {
                if (e.code === 'KeyM') this.toggleMute();
                return;
            }
            if (this.rig.phase === 'intro' && !this.paused && (e.code === 'Space' || e.code === 'Enter')) {
                e.preventDefault();
                this.rig.skipIntro();
                return;
            }
            if (this.city.tour && !this.paused) {
                if (e.code === 'Escape') this.city.endTour();
                else if (e.code === 'ArrowLeft') this.city.tourStep(-1);
                else if (e.code === 'ArrowRight') this.city.tourStep(1);
                else if (e.code === 'Space') {
                    e.preventDefault();
                    this.city.toggleTour();
                } else if (e.code === 'KeyI') this.city.showSpot(this.nearSpot.id);
                else if (e.code === 'KeyL') this.cycleDay();
                else if (e.code === 'KeyP') this.setPaused(true);
                else if (e.code === 'KeyM') this.toggleMute();
                return;
            }
            if (e.code === 'KeyP' || e.code === 'Escape') this.setPaused(!this.paused);
            if (e.code === 'KeyM') this.toggleMute();
            if (this.paused) return;
            if (e.code === 'KeyG') this.city.showGuide();
            if (e.code === 'KeyI') {
                if (this.driver.car) this.nearSpot = this.findSpot();
                if (this.nearSpot) this.city.showSpot(this.nearSpot.id);
                else this.city.showGuide();
            }
            if (e.code === 'KeyT') {
                const ids = Object.keys(VIEW_MODES);
                this.applyMode(ids[(ids.indexOf(this.mode) + 1) % ids.length]);
            }
            if (e.code === 'KeyL') this.cycleDay();
            if (this.driver.car && this.rig.phase === 'walk') {
                if (e.code === 'KeyH') this.driver.honk();
                if (e.code === 'KeyX') this.driver.taxi();
            }
            if (e.code === 'KeyU') return e.shiftKey ? this.radio.toggle() : this.radio.next();
            if (e.code === 'KeyB') {
                if (this.player.skate.on) this.toggleSkate();
                this.toggleBike();
            }
            if (e.code === 'KeyZ') this.toggleSkate();
            if (e.code === 'KeyE') this.act();
            if (e.code === 'KeyV') this.toggleView();
        });

        // aba oculta / janela sem foco: pausa (e o Input já soltou as teclas)
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                if (this.state === 'playing') this.setPaused(true);
                this.audio.suspend();
            } else if (!this.paused && this.state === 'playing') this.audio.resume();
        });
        window.addEventListener('blur', () => {
            // no celular a janela perde o foco com a tela cheia e o seletor nativo; lá vale a aba oculta
            if (coarsePointer()) return;
            if (this.state === 'playing' && this.rig.phase === 'walk') this.setPaused(true);
        });

        const qs = $('qualitySelect');
        if (qs) qs.value = this.settings.quality;
        const vs = $('volumeSlider');
        if (vs) vs.value = String(this.settings.volume);
        const vv = $('volumeValue');
        if (vv) vv.textContent = String(this.settings.volume);
        this.ui.setMode(this.mode);
        this.updateMuteUi();
    }

    start({ skipIntro = false, opening = false } = {}) {
        this.opening = opening;
        if (!this.settings.muted) this.audio.init();
        this.audio.setEnabled(!this.settings.muted);
        this.audio.setVolume(this.settings.volume / 100);

        this.ui.showMenu(false);
        this.ui.els.toast.hidden = true;
        this.ui.showHud(true);
        this.state = 'playing';
        this.fpsAccum = this.fpsFrames = 0;
        this.paused = false;
        this.input.clear();
        this.rig.mode = this.mode;
        this.rig.pitch = 0.2;
        if (skipIntro) {
            this.rig.setMode(this.mode);
            if (this.rig.phase === 'walk' && this.rig.reducedMotion) this.rig.snap(this.player);
            this._landedOnce = true;
            this.onLanded();
        } else {
            this.rig.startIntro();
            this._landedOnce = false;
        }
        this.ui.setMode(this.mode);
        this.ui.setHint(skipIntro ? this.hintText() : '');
        this.syncBikeUi();
    }

    /** Primeira chegada ao chão pelo botão do menu: a abertura da história, uma vez por aparelho. */
    onLanded() {
        if (this.opening && !this.settings.intro && this.rig.phase === 'walk') {
            this.settings.intro = true;
            this.saveSettings();
            this.missions.card.intro();
        } else if (this.rig.phase === 'walk') this.ui.setHint(this.hintText());
    }

    backToMenu() {
        this.saves.auto();
        this.robbery.reset();
        this.street.reset();
        this.effects.reset();
        this.actionKit.reset();
        this.caderno.hide();
        this.missions.stop();
        this.driver.exit(true);
        this.menuDirty = true;
        this.state = 'menu';
        this.audio.suspend();
        this.rig.phase = 'menu';
        this.aim.clear();
        this.race.stop(this.player);
        this.city.dropTour();
        this.input.clear();
        this.guide.hide();
        this.beacon.group.visible = false;
        this.ui.showHud(false);
        this.ui.showMenu(true);
        this.saves.updateMenu();
    }

    setPaused(p) {
        if (p && this.state !== 'playing') return;
        if (p && !this.paused) this.saves.auto();
        this.paused = p;
        this.input.clear();
        this.aim.clear();
        document.getElementById('cancelTask').hidden = !(this.race.active || this.missions.id || this.driver.fare);
        document.getElementById('raceRetry').textContent = this.race.active ? 'Reiniciar pedal' : 'Pedal dos canais';
        if (p) {
            this.ui.setTour(this.visited);
            this.patrol.pauseOptions();
            this.pauseGoal();
            const bike = document.getElementById('pauseBike');
            bike.hidden = !coarsePointer() || !this.bikeAvailable() || this.player.skate.on;
            bike.querySelector('span').textContent = this.player.riding ? 'Descer da bike' : 'Bike compartilhada';
            const retry = document.getElementById('raceRetry');
            retry.hidden = !this.race.active;
            document.getElementById('moreOptions').open = false;
        }
        this.ui.showPause(p);
        if (!p) this.canvas.focus({ preventScroll: true });
        this.city.onPause(p);
        this.ui.els.hud.inert = p;
        this.ui.els.labels.inert = p;
        if (p) this.audio.suspend();
        else if (!this.settings.muted) this.audio.init();
        const btn = document.getElementById('pauseButton');
        btn?.setAttribute('aria-label', p ? 'Continuar' : 'Pausar');
    }

    /** Na pausa: a etapa atual, ou o próximo capítulo e quanto falta para o quiosque. */
    pauseGoal() {
        const { missions } = this, chapter = missions.next, goal = goalLine(this);
        const [small, name, text, bar] = document.getElementById('pauseGoal').children;
        const active = missions.list.find((m) => m.id === missions.id);
        small.textContent = active ? active.name : chapter ? 'Próximo capítulo' : 'História completa';
        name.textContent = active ? missions.text.textContent || active.name : chapter ? chapter.name : 'A orla é sua';
        text.textContent = goal.text;
        bar.style.setProperty('--k', goal.k);
        document.getElementById('pauseProgress').hidden = !this.patrol.active;
    }

    updateMuteUi() {
        const btn = document.getElementById('soundButton');
        if (!btn) return;
        btn.setAttribute('aria-pressed', this.settings.muted ? 'false' : 'true');
        btn.setAttribute('aria-label', this.settings.muted ? 'Ligar som' : 'Desligar som');
    }

    toggleMute() {
        this.settings.muted = !this.settings.muted;
        if (!this.settings.muted && !this.paused && this.state === 'playing') this.audio.init();
        this.audio.setEnabled(!this.settings.muted);
        this.saveSettings();
        this.updateMuteUi();
    }

    sizeCanvas(w, h) {
        // Em 4K/Retina, cada alvo HDR a 2× quadruplica a memória. No automático
        // limita o total de pixels, inclusive após girar ou trocar de monitor.
        const mobile = detectMobile() || coarsePointer();
        const auto = this.settings.quality === 'auto';
        const budget = mobile ? 1_350_000 : 2_560_000;
        const cap = mobile && auto ? 1.5 : 2;
        const desired = this.software || !auto ? this.quality.pixelRatio : Math.max(this.quality.pixelRatio, sharpRatio(w, h));
        const max = Math.min(devicePixelRatio || 1, cap, desired, auto ? Math.sqrt(budget / (w * h)) : Infinity);
        const floor = Math.min(max, Math.max(.75, ratioFloor(w, h, max)));
        const atMax = this.maxPixelRatio == null || this.pixelRatio === this.maxPixelRatio;
        this.maxPixelRatio = max;
        this.minPixelRatio = floor;
        this.pixelRatio = atMax ? max : Math.min(max, Math.max(floor, this.pixelRatio));
        // setPixelRatio() já executaria setSize() com o tamanho anterior.
        this.renderer.setDrawingBufferSize(w, h, this.pixelRatio);
    }

    onResize = () => {
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.sizeCanvas(w, h);
        this.post?.setSize();
    };

    adaptResolution(fps) {
        if (this.settings.quality !== 'auto') return;
        let next = this.pixelRatio;
        if (fps < 42) next = Math.max(this.minPixelRatio, next - 0.1);
        else if (fps > 57) next = Math.min(this.maxPixelRatio, next + 0.05);
        // resolução no piso e ainda lento: encurta o detalhe distante; com folga, devolve primeiro o detalhe
        if (fps < 42 && this.pixelRatio - next < 0.04) this.slow = Math.min(8, (this.slow || 0) + 1);
        else if (fps > 55) this.slow = Math.max(-8, (this.slow || 0) - 1);
        if (this.slow >= 3 && detail.k > 0.45) {
            detail.k = Math.max(0.45, detail.k - 0.12);
            this.slow = 0;
        } else if (this.slow <= -4 && detail.k < 1) {
            detail.k = Math.min(1, detail.k + 0.08);
            this.slow = 0;
        }
        this.world.shadowSkip = detail.k < 0.7 ? 1 : 0;
        if (detail.k < 1 && next > this.pixelRatio) return;
        if (Math.abs(next - this.pixelRatio) < 0.04) return;
        this.pixelRatio = next;
        // aplica no início do próximo quadro: redimensionar depois do render limpa o canvas
        // e o navegador mostraria um quadro preto
        this._pendingResize = true;
    }

    /** Teleporte de depuração: posiciona visitante e câmera sem transição. */
    tp(x, z, yaw = Math.PI / 2, pitch = 0.2) {
        if (this.state === 'menu') this.start({ skipIntro: true });
        this.race.stop(this.player);
        this.missions.stop();
        this.driver.exit(true);
        this.world.arrive(x, z);
        this.player.reset(x, z, yaw);
        this.rig.pitch = pitch;
        this.rig.snap(this.player);
        for (let i = 0; i < 3; i++) this.frame(0.016);
        return `${Math.round(this.fps || 0)} fps · ${this.renderer.info.render.calls} calls · ${this.renderer.info.render.triangles} tris · pr ${this.pixelRatio.toFixed(2)}`;
    }

    /** Custo médio por quadro (ms), independente de rAF: renderiza n vezes e espera a GPU. */
    bench(n = 30) {
        const gl = this.renderer.getContext();
        const t0 = performance.now();
        for (let i = 0; i < n; i++) {
            this.time += 0.016;
            this.world.update(this.time, 0.016, this.camera, this.rig.focus, this.quality.shadowRadius, this.player);
            this.renderer.info.reset();
            this.post.render(this.scene, this.camera, 0.016);
        }
        gl.finish();
        const ms = (performance.now() - t0) / n;
        return `${ms.toFixed(2)} ms/quadro (${Math.round(1000 / ms)} fps) · ${this.renderer.info.render.calls} calls · ${this.renderer.info.render.triangles} tris · pr ${this.pixelRatio.toFixed(2)} · ${this.quality.id}`;
    }

    /** Lugar livre para sentar a até 1,7 m: banco, cadeira de quiosque ou cadeira de praia. */
    findSeat() {
        const { player } = this;
        if (player.riding || player.seat) return null;
        const life = this.world.parts.life;
        let best = null;
        let bestD = 1.7;
        const offer = (x, y, zc, ry, kind, mode, name) => {
            const z = warpZ(x, zc);
            const d = Math.hypot(x - player.x, z - player.z);
            if (d >= bestD || life?.taken(x, z) || !canReach(player.space, player.x, player.z, x, z, .72)) return;
            bestD = d;
            best = { x, y, z, ry, kind, mode, name };
        };
        const places = onIsland(player.z) ? [this.world.parts.palmas] : this.world.sectors.around(player.x, 1).map((s) => s.props);
        for (const props of places) {
            for (const b of props.benches) {
                if (Math.abs(b.x - player.x) > 4) continue;
                for (const side of [-0.42, 0.42]) offer(b.x + side * Math.cos(b.ry || 0), b.y, unwarpZ(b.x, warpZ(b.x, b.z) - side * Math.sin(b.ry || 0)), b.ry || 0, ASSENTO.banco, 'sit', 'no banco');
            }
            for (const c of props.seats) offer(c.x, LAND_Y, c.z, c.ry || 0, ASSENTO.quiosque, 'drink', 'à mesa');
            if (this.world.sky.night <= DUSK) for (const c of props.chairs || []) offer(c.x, c.y, c.z, c.ry || 0, ASSENTO.praia, 'lounge', 'na cadeira de praia');
        }
        return best;
    }

    /** Toque curto na cena: senta no lugar tocado ou abre a história do que está sob o dedo. */
    tapScene(px, py) {
        if (this.actionKit.armed || this.brawl.busy || this.brawl.foes.size) return this.actionKit.fire();
        if (this.state !== 'playing' || this.paused || this.race.active) return;
        if (this.mode === 'map') {
            const id = this.ui.labelAt(px, py, 34);
            if (id) this.city.showSpot(id);
            return;
        }
        if (this.rig.phase === 'intro' || this.rig.phase === 'visit' || this.player.vehicle) return;
        const w = window.innerWidth;
        const h = window.innerHeight;
        const at = (x, y, z) => {
            const v = this._tap.set(x, y, z).project(this.camera);
            return v.z < 1 ? [(v.x + 1) * w / 2, (1 - v.y) * h / 2] : null;
        };
        const metre = h / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
        const place = this.player.seat || this.offer || this.nearCar;
        if (place) {
            const p = at(place.x, (place.y ?? LAND_Y) + 0.6, place.z);
            if (p && Math.hypot(p[0] - px, p[1] - py) < 64) return this.act();
        }
        let best = null;
        let bestK = 1;
        for (const spot of SPOTS) {
            const d = spotDistance(spot, this.camera.position.x, this.camera.position.z);
            if (d > (spot.step ? 240 : 90)) continue;
            const foot = at(spot.lx, LAND_Y, spot.lz);
            const head = at(spot.lx, spot.y, spot.lz);
            if (!foot || !head) continue;
            // meia largura do alvo: de 1,6 m (estátua) a 9 m (igreja), nunca menos de 26 px
            const half = Math.max(26, (Math.min(9, Math.max(1.6, spot.y * 0.22)) * metre) / Math.max(3, d));
            const k = toSegment(px, py, ...foot, ...head) / half;
            if (k < bestK) {
                bestK = k;
                best = spot;
            }
        }
        if (best) this.city.showSpot(best.id);
    }

    /** Ação do momento: sentar, levantar ou conhecer o lugar. */
    act() {
        if (this.state !== 'playing' || this.paused || this.rig.phase !== 'walk' || this.race.active) return;
        if (this.boarding.active || this.player.down || this.player.climb || this.brawl.held || this.patrol.prison.active) return;
        if (this.driver.car) return this.driver.exit();
        if (this.training.active) return this.training.stop();
        if (this.swing.active) return this.swing.stop();
        if (this.missions.id && (!this.missions.allowDriving || this.missions.action)) return this.missions.act();
        if (this.nautica.act() || this.robbery.act() || this.trade.act()) return;
        if (this.missions.here()) return this.missions.brief(this.missions.next.mission);
        const cyclist = this.findBike();
        if (cyclist && this.boarding.bike(cyclist)) return;

        // O jogador pode ter andado entre a oferta (5 Hz) e o toque.
        const car = this.findCar();
        if (car) {
            const alarm = car.police ? 'police' : car.movingTarget ? 'driver' : car.private ? 'alarm' : '';
            if (!this.boarding.enter(car, alarm)) this.ui.toast('A porta está bloqueada', 1500);
            this.actionT = 0;
            this.ui.setAction('');
            return;
        }
        if (this.ownBike()) return this.boarding.mount();
        if (this.missions.id) return;
        const gear = this.training.find();
        if (gear) return this.training.start(gear);
        const swing = this.swing.find();
        if (swing) return this.swing.start(swing);
        if (this.player.seat) this.player.stand();
        else if (this.offer) {
            const seat = this.findSeat();
            if (seat) this.player.sit(seat);
        } else if (this.boat) this.sail(this.boat);
        else if (this.talk.act()) this.actionT = 0;
        else if (this.nearSpot) this.city.showSpot(this.nearSpot.id);
    }

    loadSwimwear() {
        this.bather ||= loadBather().then((avatar) => { this.bather.avatar = avatar; }).catch(() => {});
    }

    /** A bike que o jogador deixou, a até 1,9 m. */
    ownBike() {
        const p = this.player;
        return !!p.parked && !p.riding && !p.seat && !p.air && Math.hypot(p.parked.x - p.x, p.parked.z - p.z) < 1.9;
    }

    findBike() {
        const p = this.player;
        if (p.seat || p.riding || p.air || p.vehicle || !p.canRide()) return null;
        return this.world.parts.life.nearBike(p.x, p.z);
    }

    findCar() {
        const p = this.player;
        if (p.seat || p.riding || p.air || p.vehicle) return null;
        return this.driver.traffic.nearbyCar(p.x, p.z);
    }

    /** Botão de ação e troca de roupa na beira do mar; 5 vezes por segundo. */
    updateActions(dt) {
        this.actionT = (this.actionT || 0) - dt;
        if (this.actionT > 0) return;
        this.actionT = this.missions.id ? 0.07 : 0.2;
        const { player } = this;
        const ready = this.rig.phase === 'walk' && !this.race.active && !player.vehicle && !this.boarding.active && !player.down && !this.brawl.held;
        const drivingAllowed = this.missions.allowDriving;
        this.nearCar = ready && drivingAllowed ? this.findCar() : null;
        this.offer = ready && !this.missions.id && !this.brawl?.foes.size ? this.findSeat() : null;
        this.boat = ready && !player.seat ? boatAt(player.x, player.z) : null;
        let action = '';
        if (ready) {
            if (this.missions.id) action = this.missions.action;
            else action = this.robbery.action;
            if (!action) action = this.nautica.action || this.trade.action;
            if (!action && this.missions.here()) action = 'Começar: ' + this.missions.next.name;
            const cyclist = !action && drivingAllowed && this.findBike();
            if (cyclist) action = cyclist.ev ? `Tomar ${article(FROTA[cyclist.ev])}` : 'Tomar a bike';
            if (!action && this.ownBike()) action = 'Subir na bike';
            if (!action && this.nearCar) {
                const c = this.nearCar;
                const type = FROTA[c.kind] ?? FROTA[1];
                action = c.police ? type.two ? 'Pegar moto da patrulha' : 'Pegar viatura' : c.kind === 3 ? 'Pegar ônibus' : c.movingTarget ? this.driver.traffic.isTaxi(c) ? 'Tomar o táxi' : `Tomar ${article(type)}` :
                    this.driver.traffic.isTaxi(c) ? 'Entrar no táxi' : c.private ? `Pegar ${type.name} com alarme` : `${type.two ? 'Subir' : 'Entrar'} n${article(type)}`;
            }
            if (!this.missions.id && !action) action = this.training.active ? 'Parar treino' : this.swing.active ? 'Descer' : this.training.find()?.spot.verb || (this.swing.find() ? 'Balançar' : '');
            if (!this.missions.id && !action) {
                action = player.seat ? 'Levantar' : this.offer ? `Sentar ${this.offer.name}` : this.boat?.label || this.talk.action;
            }
        }
        this.ui.setAction(action);

        if (player.vehicle?.boat) return;
        const sea = shoreline(player.x) - player.cz;
        if (!this.bather && sea < 60 && hasSand(player.x) && !onIsland(player.z)) {
            this.loadSwimwear();
        }
        if (player.wantsSwim && !player.bather && this.bather?.avatar) {
            player.wear(this.bather.avatar, true);
            this.ui.setHint('Roupa na areia. Pode entrar no mar', 2800);
        } else if (player.bather && !player.sea.on && this.outfit && player.cz < ZONES.sandTop + 3) {
            player.wear(this.outfit, false);
        }
    }

    /** Ponto do catálogo a até 22 m do visitante (sem alocar), ou null. */
    findSpot() {
        let best = null;
        let dist = 22;
        for (const spot of SPOTS) {
            const d = spotDistance(spot, this.player.x, this.player.z);
            if (d < dist) {
                dist = d;
                best = spot;
            }
        }
        return best;
    }

    /** Roteiro: descobre pontos por proximidade (um aviso por vez) e escolhe o próximo alvo. */
    updateTour(dt) {
        const px = this.player.x;
        const pz = this.player.z;
        this.discoverT = (this.discoverT || 0) - dt;
        if (this.discoverT <= 0) {
            const found = SPOTS.find((s) => !this.visited.has(s.id) && spotDistance(s, px, pz) <= DISCOVER_RADIUS);
            if (found) this.discover(found);
        }
        // O passaporte só avança depois do carimbo. Se dois lugares ficam
        // juntos, não apague a seta no intervalo entre os avisos do guia.
        if (this.pinned?.trail) {
            if (this.visited.has(this.pinned.id)) {
                this.pinned = trailStop(this, this.pinned.trail);
                if (!this.pinned) {
                    this.ui.toast('Roteiro completo! Receba o prêmio na carteira.', 4400);
                    this.audio.chime(true);
                }
            }
            this.target = this.pinned;
            return;
        }
        // Sem destino escolhido, a seta leva ao próximo capítulo da história.
        const chapter = !onIsland(pz) && !this.pinned && this.missions.next;
        if (chapter) {
            this.target = chapter;
            return;
        }
        // na ilha não há marco do roteiro por perto: a seta só aparece se houver destino escolhido
        if (onIsland(pz) && !this.pinned) {
            this.target = null;
            return;
        }
        let best = null;
        let bestD = Infinity;
        for (const lm of LANDMARKS) {
            const d = Math.hypot(lm.x - px, lm.z - pz);
            if (this.visited.has(lm.id)) continue;
            if (d < bestD) { bestD = d; best = lm; }
        }
        // O destino explícito vale até a chegada, mesmo que o usuário já o tenha visitado.
        if (this.pinned) {
            if (this.driver.car || Math.hypot(this.pinned.x - px, this.pinned.z - pz) > DISCOVER_RADIUS) {
                this.target = this.pinned;
                return;
            }
            this.pinned = this.target = null;
        }
        // histerese: só troca de alvo se o novo estiver 25 % mais perto
        if (this.target && !this.visited.has(this.target.id) && best && best !== this.target) {
            const cur = Math.hypot(this.target.x - px, this.target.z - pz);
            if (bestD > cur * 0.75) best = this.target;
        }
        this.target = best;
    }

    /** Marca o ponto como conhecido no guia. */
    see(spot) {
        if (this.visited.has(spot.id)) return;
        this.visited.add(spot.id);
        this.saveSettings();
        this.ui.setTour(this.visited);
    }

    discover(lm) {
        this.see(lm);
        this.discoverT = 2.6;
        if (this.missions.id || this.driver.car || this.patrol.active) return;
        const n = this.visited.size;
        const total = SPOTS.length;
        if (n >= total) {
            this.ui.toast(`Guia completo! Você conheceu os ${total} pontos da orla de Santos.`, 6000);
            this.audio.chime(true);
        } else if (lm.step && LANDMARKS.every((l) => this.visited.has(l.id))) {
            this.ui.toast(`Roteiro essencial completo! Guia da cidade: ${n}/${total}`, 6000);
            this.audio.chime(true);
        } else {
            this.ui.toast(`✓ ${lm.name} · ${n}/${total}`, 2400);
            this.audio.chime(false);
        }
        // vibração curta só em toque e após gesto (evita aviso do navegador)
        if (coarsePointer() && navigator.userActivation?.hasBeenActive) {
            try { navigator.vibrate?.(30); } catch { /* sem vibração */ }
        }
    }

    loop = (now) => {
        requestAnimationFrame(this.loop);
        if (document.hidden || this.state === 'error') {
            this._last = now;
            return;
        }
        // Na pausa o compositor conserva a última imagem. Só redesenha se a
        // orientação/tamanho mudar. Na abertura limita o voo de fundo a 30 Hz.
        if ((this.paused || this.missions.busy) && !this._pendingResize) {
            this._last = now;
            return;
        }
        if (this.state === 'menu') {
            if (this.staticMenu && !this.menuDirty && !this._pendingResize) {
                this._last = now;
                return;
            }
            if (now - this._last < 32) return;
            this.menuDirty = false;
        }
        const elapsed = Math.max(0, (now - (this._last || now)) / 1000);
        const dt = Math.min(MAX_DT, elapsed);
        this._last = now;
        if (this.state === 'loading') return;
        try {
            this.frame(dt, elapsed);
        } catch (err) {
            // um quadro ruim não derruba o lab: registra uma vez e segue
            if (!this._frameErr) console.error(err);
            this._frameErr = true;
        }
    };

    /** Um passo de simulação + render. */
    frame(dt, elapsed = dt) {
        if (this._pendingResize) {
            this._pendingResize = false;
            this.onResize();
        }
        const frozen = this.state === 'playing' && (this.paused || this.missions.busy);
        const step = frozen ? 0 : dt * this.patrol.prison.pace;
        this.stalls.update();
        this.time += step;

        const aspect = this.camera.aspect;
        let cam = { introProgress: 0, landed: false };
        if (this.state === 'menu') {
            this.rig.phase = 'menu';
            this.player.update(step, this.input, true);
            cam = this.rig.update(step, this.player, aspect);
            this.ui.syncLabels(this.camera, SPOTS, false);
        } else if (!frozen) {
            const input = this.input.poll(this.player.riding || !!this.player.vehicle, this.rig.inside);
            const locked = this.rig.phase !== 'walk';
            this.player.outside = !this.rig.inside;
            if (!locked) this.aim.update(step);
            if (this.player.vehicle?.boat) {
                if (!locked) this.missions.baia.step(step, input);
            } else if (this.boarding.active) {
                if (!locked) this.boarding.update(step);
            } else if (this.training.active) {
                if (!locked) this.training.update(step, input);
            } else if (this.driver.car) {
                this.driver.car.wetness = this.world.climate.wet;
                if (!locked) this.driver.update(step, this.brawl.out || this.patrol.prison.active ? { ...input, forward: 0, strafe: 0, jump: true } : input);
            } else {
                if (!locked) this.bumps.before(step);
                this.player.update(step, this.brawl.drive(input), locked);
                if (!locked) this.bumps.after();
            }
            this.tricks.update(step);
            this.nautica.update(step);
            if (!this.training.active) this.training.idle(step);
            if (this.race.active) {
                this.race.update(elapsed, this);
                if (!this.race.active) this.missions.list.find(m => m.id === 'pedal').done = true;
            }
            if (!locked) this.rig.tilt(-input.lookY * 1.1 * step);
            cam = this.rig.update(step, this.player, aspect);
            this.ui.setIntro(cam.introProgress, cam.landed);
            if (cam.landed && !this._landedOnce) {
                this._landedOnce = true;
                this.rig.setMode(this.mode);
                this.onLanded();
            }
            if (this.rig.phase !== 'visit' && !this.driver.car) this.nearSpot = this.findSpot();
            if (!this.driver.car) this.ui.updatePlace(this.player.x, this.player.z, this.nearSpot);
            this.camera.updateMatrixWorld();
            this.actionKit.update(step);
            this.effects.update(step);
            if (!locked) this.patrol.update(step);
            if (!locked && !this.paused) this.brawl.update(step);
            if (!locked && !this.paused) this.missions.update(step);
            if (!locked && !this.paused) this.street.update(step);
            this.trade.update(step);
            this.talk.update(step);
            this.ui.syncLabels(this.camera, SPOTS, ((!this.driver.car && !this.missions.id) || this.mode === 'map') && this.ui.showLabels && cam.landed && !this.race.active && this.rig.phase !== 'visit', this.player);
            if (cam.landed && !locked && !this.player.vehicle?.boat && !this.race.active && !this.patrol.active && !this.actionKit.armed) this.updateTour(step);
            this.caderno.update(step);
            if (this.rig.phase === 'visit') this.city.update(step);
            if (cam.landed) this.updateActions(step);
            const radarOn = this.rig.phase === 'walk' && !this.race.active;
            const missions = this.missions.id || this.driver.fare ? null : this.missions.list;
            this.radar.update(this.time, radarOn ? this.player : null, this.goal(), this.driver.traffic, !!this.player.vehicle, missions);
            if (radarOn && this.driver.car) this.driver.syncTurn(this.radar.path?.turn);
        }

        // objetivo: seta + farol
        this.player.mesh.visible = this.rig.phase !== 'visit';
        this.player.cloak(this.rig.phase === 'walk' && this.rig.within(this.player));
        const showGuide = !this.patrol.active && !this.missions.id && !this.driver.car && this.state === 'playing' && cam.landed && this.mode === 'tourist' && this.rig.phase === 'walk' && this.target;
        if (showGuide) {
            const t = this.target;
            const { x, z } = this.player;
            const { path, tx, tz } = this.radar;
            // A seta do roteiro segue o primeiro trecho à frente. Seu comprimento
            // representa a distância total restante, inclusive nas transversais.
            const next = tx === t.x && tz === t.z && path?.points.find(p => Math.hypot(p.x - x, p.z - z) > 4);
            const k = next ? path.length / Math.hypot(next.x - x, next.z - z) : 1;
            this.guide.update(this.camera, x, z, {
                x: next ? x + (next.x - x) * k : t.x, z: next ? z + (next.z - z) * k : t.z,
                name: t.name, near: DISCOVER_RADIUS * 0.6
            });
            this.ui.setGuide(!!t.mission);
        } else this.guide.hide();
        this.missions.point(this.camera);
        const t = this.goal();
        const drivingTask = !!this.driver.fare || this.missions.id === 'expresso';
        const beaconOn = this.state === 'playing' && cam.landed && t && this.missions.id !== 'foto' && !this.missions.crowded &&
            this.rig.phase !== 'visit' && ((!drivingTask && !this.missions.id) || this.rig.phase === 'walk');
        this.beacon.group.visible = !!beaconOn;
        if (beaconOn) {
            const y = this.player.vehicle?.boat ? this.world.ocean.surfaceAt(t.x, t.z, this.time, 10) : Math.max(0, worldGroundY(t.x, t.z));
            this.beacon.group.position.set(t.x, y, t.z);
            this.beacon.update(this.time, Math.hypot(t.x - this.camera.position.x, t.z - this.camera.position.z), drivingTask, t.water);
        }

        if (!frozen && this.state === 'playing') {
            this.radio.update(this.time);
            this.audio.update(this.player, this.camera, this.world.sky.night, this.world.parts, this.rig.phase === 'walk', this.patrol.state, this.world.climate.rain);
        }
        // Velocidade no HUD a 4 Hz
        this.hudAccum += step;
        if (this.hudAccum >= 0.25 && this.state === 'playing') {
            this.hudAccum = 0;
            this.syncPurse();
            if (!this.driver.car) this.ui.setSpeed(this.player.gait, this.player.speed);
        }

        // sombra: raio cresce com a altura da câmera (mapa/drone enxergam longe)
        const camH = this.camera.position.y - worldGroundY(this.camera.position.x, this.camera.position.z);
        // Aumenta o plano próximo em altitude para preservar a precisão da profundidade
        // (a neblina depende dela) e manter a serra contínua até o horizonte. O mapa tem os próprios planos.
        const near = Math.max(this.rig.nearFor(this.player), Math.min(4, camH * 0.055));
        if (this.rig.phase !== 'map' && Math.abs(this.camera.near - near) > 0.01) {
            this.camera.near = near;
            this.camera.updateProjectionMatrix();
        }
        const radius = Math.min(420, Math.max(this.quality.shadowRadius, camH * 3.6));
        this.world.update(this.time, step, this.camera, this.rig.focus, radius, this.player);
        // O bote fica longe do canal e reutiliza a esteira da balsa fora de vista.
        const vessel = this.player.vehicle;
        const { sea } = this.player;
        if (sea.on) this.world.ocean.setWake(1, this.player.x, this.player.z, this.player.yaw, Math.min(1, Math.abs(this.player.bv) / 6) * 0.4, 0.35, 7);
        else if (vessel?.boat) this.world.ocean.setWake(1, vessel.x, vessel.z, vessel.yaw + (vessel.v < 0 ? Math.PI : 0),
            Math.min(1, Math.abs(vessel.v) / 8) * .56, 1.1, 16);
        if (this.state === 'playing' && !frozen) {
            this.robbery.update(step);
            this.saves.update(step);
        }

        const p = this.post.params;
        const env = this.world.env;
        const rain = this.world.climate.rain;
        p.exposure = env.exposure * (1 + .075 * rain);
        p.rays = .19 * (1 - rain);
        p.saturation = .93 - .145 * rain;
        p.fogSunGlow = .042 * (1 - rain);
        // no mapa a câmera sobe a quilômetros: a névoa cede na proporção da altura
        const thin = this.rig.phase === 'map' ? Math.min(1, 240 / Math.max(240, camH)) : 1;
        p.fogDensity = (env.fog + rain * .0026) * thin;
        p.haze = (env.haze + rain * .00048) * thin;
        const drone = this.rig.phase === 'cinematic';
        p.dofRange = drone ? Math.max(30, this.rig.focusDist * 0.9) : 0;
        p.dofFocus = this.rig.focusDist;
        p.dofMax = 0.12;
        const light = this.world.warmth * (1 - rain);
        const night = this.world.sky.night;
        p.fogTint.setRGB(
            (0.45 + light * 0.38) * (1 - night * 0.35),
            (0.55 + light * 0.28) * (1 - night * 0.32),
            (0.67 + light * 0.36) * (1 - night * 0.25)
        );
        p.bloom = 0.048 + night * 0.068;

        this.renderer.info.reset();
        this.post.render(this.scene, this.camera, dt);
        this.missions.foto.afterRender();

        this.fpsAccum += elapsed;
        this.fpsFrames++;
        if (this.fpsAccum >= 0.5) {
            const fps = this.fpsFrames / this.fpsAccum;
            this.fps = fps;
            this.ui.setFps(Math.round(fps));
            if (this.state === 'playing' && !frozen) this.adaptResolution(fps);
            this.fpsAccum = 0;
            this.fpsFrames = 0;
        }
    }
}

const app = new App();
// gancho de depuração/teste (sem efeito para o visitante)
window.__orla = app;
app.init().catch((err) => {
    console.error(err);
    app.state = 'error';
    app.ui.showError(err?.message || 'Falha ao iniciar o laboratório.');
});
