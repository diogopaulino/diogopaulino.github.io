// Síntese original. Um segundo de ruído por contexto, compartilhado entre passos.
// A banda define a textura do piso. A envoltória separa ataque do calcanhar e
// atrito da sola. Uma ressonância curta dá corpo aos pisos rígidos.
const materials = {
    grass: { hz: 520, q: 0.8, decay: 0.085, level: 0.105 },
    leaf:  { hz: 2700, q: 0.6, decay: 0.112, level: 0.044 },
    wood:  { hz: 1150, q: 1.5, decay: 0.068, level: 0.080, pitch: 166 },
    stone: { hz: 1830, q: 1.9, decay: 0.044, level: 0.073, pitch: 290 }
};
const buffers = new WeakMap();

export function playFootfall(ctx, output, surface, force = 1) {
    if (!ctx || (ctx.state !== 'running' && !ctx.startRendering)) return;
    let noise = buffers.get(ctx);
    if (!noise) {
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
        buffers.set(ctx, noise);
    }
    const m = materials[surface] ?? materials.grass;
    const now = ctx.currentTime;
    const variation = 0.91 + Math.random() * 0.18;
    const end = now + m.decay * variation;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = m.hz * variation;
    filter.Q.value = m.q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(m.level * force, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    env.connect(output);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.connect(filter).connect(env);
    src.start(now, Math.random() * 0.8, end - now);
    if (m.pitch) {
        const body = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0.18;
        body.frequency.setValueAtTime(m.pitch * variation, now);
        body.frequency.exponentialRampToValueAtTime(m.pitch * 0.6, end);
        body.connect(gain).connect(env);
        body.start(now);
        body.stop(end);
    }
}
