/** Inimigo pesado que prepara um golpe radial contra o piso. */
import * as THREE from 'three';
import { GoblinAI, turnTo } from './actors.js?v=45';

const RADIUS = 2.65;
const WINDUP = 1.3;
const RECOVER = 1.8;
const BRIDGE = { minX: -9, maxX: 9, minZ: 60, maxZ: 74, chaseX: 4.5, chaseMinZ: 62, chaseMaxZ: 70 };

/**
 * Uma única superfície para os dois sinais. A borda fixa marca o alcance
 * desde o início. A onda de dentro encontra a borda no instante do impacto.
 * O aro azul junto aos pés dura exatamente a janela do contra-ataque.
 */
function groundSignal(world) {
    const material = new THREE.ShaderMaterial({
        uniforms: { progress: { value: 0 }, recovery: { value: false } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
            varying vec2 point;
            void main() {
                point = uv * 2.0 - 1.0;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`,
        fragmentShader: /* glsl */ `
            varying vec2 point;
            uniform float progress;
            uniform bool recovery;
            float line(float r, float target, float width) {
                return 1.0 - smoothstep(0.0, width, abs(r - target));
            }
            void main() {
                float r = length(point);
                vec3 glow;
                if (recovery) {
                    float flash = 1.0 - smoothstep(0.0, 0.16, progress);
                    glow = vec3(1.8, 0.58, 0.08) * flash * (0.22 + line(r, 0.96, 0.12));
                    glow += vec3(0.14, 0.8, 1.4) * line(r, 0.32 - 0.14 * progress, 0.04);
                } else {
                    float front = 0.97 * progress;
                    float inside = 1.0 - smoothstep(front, front + 0.025, r);
                    glow = vec3(1.0, 0.10, 0.01) * (0.10 + 0.27 * inside + line(r, 0.97, 0.045));
                    glow += vec3(1.65, 0.75, 0.14) * line(r, front, 0.038);
                }
                gl_FragColor = vec4(glow, 1.0);
                #include <colorspace_fragment>
            }`
    });
    const signal = new THREE.Mesh(new THREE.CircleGeometry(RADIUS, 64), material);
    signal.rotation.x = -Math.PI / 2;
    signal.visible = false;
    signal.userData.own = true;
    world.group.add(signal);
    world.disposers.push(() => material.dispose());
    return signal;
}

export class Duel extends GoblinAI {
    constructor(hero, x, z, world, { arena = BRIDGE, name = 'Orc', hp = 6, speed = 2.1 } = {}) {
        super(hero, x, z, { big: true, hp, speed, heightAt: world.heightAt });
        this.maxHp = this.hp;
        this.name = name;
        this.arena = arena;
        this.homeX = x;
        this.homeZ = z;
        this.active = false;
        this.r = 2;
        this.duration = 0;
        this.yaw = this.group.rotation.y = Math.PI;
        this.signal = groundSignal(world);
    }

    enter(mode, duration = 0) {
        this.mode = mode;
        this.t = 0;
        this.duration = duration;
        this.signal.visible = mode === 'windup' || mode === 'recover';
    }

    // Pulo sustentado dura cerca de 0,42 s. O aviso deixa margem para a aterrissagem.
    get jumpNow() {
        return this.mode === 'windup' && this.duration - this.t <= 0.36;
    }

    /** A preparação não pode ser interrompida. Após o impacto, cada acerto vale dois. */
    hit() {
        if (!this.alive) return false;
        this.hp = Math.max(0, this.hp - (this.mode === 'recover' ? 2 : 1));
        if (this.hp > 0) return false;
        this.alive = this.active = false;
        this.enter('dead');
        return true;
    }

    update(dt, player, world) {
        if (!this.alive) return super.update(dt, player, world);
        this.t += dt;
        const dx = player.x - this.x;
        const dz = player.z - this.z;
        const distance = Math.hypot(dx, dz);
        const { minX, maxX, minZ, maxZ, chaseX, chaseMinZ, chaseMaxZ } = this.arena;
        this.active = player.alive && player.x > minX && player.x < maxX && player.z >= minZ && player.z < maxZ;
        if (!this.active && this.mode !== 'idle') this.enter('idle');
        if (this.active && this.mode === 'idle') this.enter('chase');

        let event = null;
        const st = this.state;
        st.speed = 0;
        st.phase = undefined;
        st.mode = 'idle';
        if (this.mode === 'chase' && distance <= 2.2) this.enter('windup', WINDUP);
        if (this.mode === 'windup' && this.t >= WINDUP) {
            // Pulou 12 cm ou saiu do círculo? O golpe passa por baixo ou não alcança.
            const clearance = player.y - world.heightAt(player.x, player.z);
            if (distance <= RADIUS && clearance < 0.12) event = 'hit';
            this.enter('recover', RECOVER);
        } else if (this.mode === 'recover' && this.t >= RECOVER) {
            this.enter('chase');
        }

        if (this.mode === 'windup' || this.mode === 'recover') {
            const p = this.t / this.duration;
            const recovering = this.mode === 'recover';
            const uniforms = this.signal.material.uniforms;
            uniforms.progress.value = p;
            uniforms.recovery.value = recovering;
            this.signal.position.set(this.x, world.heightAt(this.x, this.z) + 0.025, this.z);
            // No rig, 0,3 arma o martelo, 0,5 termina o corte e 1 recompõe a guarda.
            st.mode = 'attack';
            st.phase = recovering ? 0.5 + 0.5 * p : 0.3 * p + 0.2 * Math.max(0, (p - 0.87) / 0.13);
            if (!recovering) this.yaw = turnTo(this.yaw, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt));
        } else {
            // Se o portador sair da arena, o inimigo volta ao posto.
            const tx = this.active ? THREE.MathUtils.clamp(player.x, -chaseX, chaseX) : this.homeX;
            const tz = this.active ? THREE.MathUtils.clamp(player.z, chaseMinZ, chaseMaxZ) : this.homeZ;
            const d = Math.hypot(tx - this.x, tz - this.z);
            let facing = this.active ? Math.atan2(dx, dz) : Math.PI;
            if (d > 0 && (!this.active || distance > 2.2)) {
                const fraction = Math.min(1, this.speed * dt / d);
                facing = Math.atan2(tx - this.x, tz - this.z);
                this.x += (tx - this.x) * fraction;
                this.z += (tz - this.z) * fraction;
                st.mode = 'run';
                st.speed = this.speed;
            }
            this.yaw = turnTo(this.yaw, facing, 1 - Math.exp(-8 * dt));
        }
        this.group.position.set(this.x, world.heightAt(this.x, this.z), this.z);
        this.group.rotation.y = this.yaw;
        this.hero.lookAt(this.active ? this.look.set(player.x, player.y + 0.9, player.z) : null);
        this.hero.update(dt, st);
        return event;
    }
}
