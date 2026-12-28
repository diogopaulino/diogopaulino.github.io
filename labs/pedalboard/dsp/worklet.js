import { Engine } from './engine.js';

registerProcessor('pedalboard', class extends AudioWorkletProcessor {
    constructor() {
        super();
        this.engine = new Engine(sampleRate, m => this.port.postMessage(m));
        this.port.onmessage = e => this.engine.handle(e.data);
        this.spare = new Float32Array(128);
        this.busy = 0; this.blocks = 0; this.since = Date.now();
    }
    process(inputs, outputs) {
        const start = Date.now(), [l, r] = outputs[0];
        this.engine.process(inputs[0], l, r || this.spare);
        this.busy += Date.now() - start;
        // Uso do processador: tempo gasto sobre o tempo de áudio produzido.
        if (++this.blocks === 750) {
            this.port.postMessage({ type: 'carga', value: this.busy / (750 * 128 / sampleRate * 1000) });
            this.busy = this.blocks = 0;
        }
        return true;
    }
});
