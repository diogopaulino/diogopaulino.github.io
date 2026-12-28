/** lamp — lampião a gás de rua: poste de ferro fundido, travessa do acendedor e lanterna de quatro vidros. */
import { Batch, bar, lathe, P } from './kit.js';

export function gasLamp(mats) {
    const post = new Batch(mats);
    post.add('iron', lathe([[0.24, 0], [0.24, 0.12], [0.17, 0.2], [0.15, 0.7], [0.1, 0.82], [0.075, 1], [0.06, 3], [0.1, 3.06], [0.05, 3.14], [0.05, 3.35], [0.13, 3.5]], 10), 0x2e4238);
    for (const s of [-1, 1]) post.add('iron', bar(P(0, 2.95, 0), P(s * 0.32, 2.95, 0), 0.018, 5), 0x2e4238);
    for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        post.add('iron', bar(P(Math.cos(a) * 0.13, 3.5, Math.sin(a) * 0.13), P(Math.cos(a) * 0.24, 4.02, Math.sin(a) * 0.24), 0.012, 4), 0x24332c);
    }
    post.add('iron', lathe([[0.26, 4.02], [0.27, 4.05], [0.12, 4.28], [0.05, 4.32], [0.05, 4.4], [0, 4.44]], 4), 0x24332c);
    post.add('glass', lathe([[0.115, 3.51], [0.225, 4.01]], 4), 0xaeb4ae);
    post.add('glow', lathe([[0, 3.55], [0.03, 3.58], [0.035, 3.72], [0, 3.8]], 6), 0xffffff);
    return post;
}
