// Leitura e escrita de WAV: 16, 24 e 32 bits, inteiro ou ponto flutuante.

export function readWav(buffer) {
    const v = new DataView(buffer), tag = o => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
    if (v.byteLength < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Este arquivo não é um WAV.');
    let fmt = null, data = null;
    for (let o = 12; o + 8 <= v.byteLength;) {
        const id = tag(o), size = v.getUint32(o + 4, true);
        if (id === 'fmt ') fmt = { kind: v.getUint16(o + 8, true), channels: v.getUint16(o + 10, true), fs: v.getUint32(o + 12, true), bits: v.getUint16(o + 22, true), sub: size >= 26 ? v.getUint16(o + 32, true) : 0 };
        else if (id === 'data') data = { at: o + 8, size: Math.min(size, v.byteLength - o - 8) };
        o += 8 + size + (size & 1);
    }
    if (!fmt || !data) throw new Error('WAV sem áudio.');
    const kind = fmt.kind === 65534 ? fmt.sub : fmt.kind, float = kind === 3, bytes = fmt.bits / 8, n = Math.floor(data.size / bytes / fmt.channels);
    if (!(float ? [32, 64] : [8, 16, 24, 32]).includes(fmt.bits) || (kind !== 1 && !float) || !n) throw new Error('Formato de WAV não suportado.');
    const read = float ? (bytes === 8 ? o => v.getFloat64(o, true) : o => v.getFloat32(o, true))
        : bytes === 1 ? o => (v.getUint8(o) - 128) / 128
            : bytes === 2 ? o => v.getInt16(o, true) / 32768
                : bytes === 3 ? o => (v.getUint16(o, true) | v.getInt8(o + 2) << 16) / 8388608
                    : o => v.getInt32(o, true) / 2147483648;
    const channels = Array.from({ length: fmt.channels }, (_, c) => Float32Array.from({ length: n }, (_, i) => read(data.at + (i * fmt.channels + c) * bytes)));
    return { fs: fmt.fs, channels, bits: fmt.bits };
}

export function writeWav(channels, fs, bits = 24) {
    const n = channels[0].length, c = channels.length, bytes = bits / 8, size = n * c * bytes;
    const buffer = new ArrayBuffer(44 + size), v = new DataView(buffer);
    const text = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    text(0, 'RIFF'); v.setUint32(4, 36 + size, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true);
    v.setUint16(20, bits === 32 ? 3 : 1, true); v.setUint16(22, c, true); v.setUint32(24, fs, true);
    v.setUint32(28, fs * c * bytes, true); v.setUint16(32, c * bytes, true); v.setUint16(34, bits, true);
    text(36, 'data'); v.setUint32(40, size, true);
    for (let i = 0, o = 44; i < n; i++) {
        for (let k = 0; k < c; k++, o += bytes) {
            const raw = channels[k][i], x = Math.max(-1, Math.min(1, raw));
            if (bits === 32) v.setFloat32(o, raw, true);
            else if (bits === 16) v.setInt16(o, Math.round(x * 32767), true);
            else { const q = Math.round(x * 8388607); v.setUint16(o, q & 0xffff, true); v.setInt8(o + 2, q >> 16); }
        }
    }
    return buffer;
}
