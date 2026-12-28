// Leitura dos bancos de gravações (.bank): cabeçalho JSON seguido dos MP3.

export function unpack(buffer) {
    const size = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
    head.notes.forEach((n, i) => { n.i = i; n.mp3 = buffer.slice(4 + size + n.o, 4 + size + n.o + n.l); });
    return head;
}

// Cada decodificador de MP3 atrasa o som de um jeito. A âncora gravada no banco
// marca onde o ataque está no original; a diferença vira o ponto de partida.
export function anchor(note, x, fs) {
    let top = 0;
    const span = Math.min(x.length, Math.round(fs * .12));
    for (let i = 0; i < span; i++) top = Math.max(top, Math.abs(x[i]));
    let i = 0;
    while (i < span && Math.abs(x[i]) <= top * .2) i++;
    const shift = i / fs - note.a;
    note.at = Math.max(0, shift * fs);
    if (note.ls !== undefined) { note.ls += shift; note.le += shift; }
    return note;
}

export async function loadBank(url, context, progress = () => { }) {
    const answer = await fetch(url);
    if (!answer.ok) throw new Error('Não foi possível baixar as gravações do instrumento.');
    const total = Number(answer.headers.get('content-length')) || 3e6, reader = answer.body.getReader(), chunks = [];
    let got = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); got += value.length;
        progress(Math.min(.8, got / total * .8));
    }
    const all = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) { all.set(c, o); o += c.length; }
    const head = unpack(all.buffer), data = new Array(head.notes.length);
    let ready = 0;
    await Promise.all(head.notes.map(async n => {
        const audio = await context.decodeAudioData(n.mp3);
        delete n.mp3;
        data[n.i] = audio.getChannelData(0).slice();
        anchor(n, data[n.i], context.sampleRate);
        progress(.8 + .2 * ++ready / head.notes.length);
    }));
    return { ...head, data };
}
