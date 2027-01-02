/**
 * As duas fachadas municipais vistas do jardim. Fotos e identificação:
 * https://www.turismosantos.com.br/pt-br/content/cine-arte-posto-4
 * https://www.turismosantos.com.br/pt-br/content/gibiteca-municipal-marcel-rodrigues-paes
 *
 * A pegada e o rumo são os dos postos existentes. Proporções de portas, marquise,
 * corrimão e paginação da pedra estimadas pelas fotos. O brasão é simplificado.
 * A identificação permanece mesmo quando uma sala está em obras.
 */
import { seeded } from '../../shared/gfx/core.js';
import { fragile, lit, steel, surf } from './batch.js';

const red = 0x9f2733, cream = 0xedeae3, green = 0x007650;
const opening = .94, doorX = .16;

export function culturalEntrance(P, { id, w, d }) {
    const library = id === 5;
    const parts = [], hw = w / 2;
    // Eixo local na fachada (jardim = −Z). A faixa vermelha do salvamento
    // dá lugar à alvenaria clara de um lado e a juntas de pedra do outro.
    const edge = doorX - opening - .17, wide = hw + edge - .18;
    parts.push(
        P.box(hw + edge, 3.1, .1, (-hw + edge) / 2, 1.69, -.085, cream),
        P.box(hw - doorX - opening, 3.1, .1, (hw + doorX + opening) / 2, 1.69, -.085, cream),
        P.box(wide, 3.08, .04, -hw + .1 + wide / 2, 1.69, -.155, 0x686868),
        P.box(2.34, .16, 1.1, doorX, 2.69, -.49, red),
        P.box(2.28, .06, 1.07, doorX, 2.585, -.49, cream),
        P.box(2.26, .89, .09, doorX, 3.2, -.96, cream),
        steel(P.cyl(.106, .1, .04, doorX, 2.525, -.65, 0x52514c, 12)),
        fragile(lit(P.cyl(.09, .084, .023, doorX, 2.50, -.65, 0xffe3a7, 12), 7), 'lamp')
    );
    // Pedra cinza irregular em fiadas de alturas alternadas.
    const rand = seeded(5600 + id);
    for (let row = 0; row < 12; row++) {
        let x = -hw + .1;
        const height = 3.08 / 12;
        while (x < edge - .1) {
            const left = edge - .08 - x;
            const length = left < 1 ? left : .41 + .42 * rand();
            const grey = 116 + Math.floor(rand() * 30);
            parts.push(surf(P.box(length - .014, height - .012, .039 + .029 * rand(),
                x + length / 2, .15 + (row + .5) * height, -.182, 0x010101 * grey + 0x000103), .94));
            x += length;
        }
    }
    // Duas folhas de vidro e puxadores independentes. Um friso verde
    // atravessa as duas, como no acesso da Gibiteca.
    parts.push(P.box(opening * 2 + .08, 2.42, .02, doorX, 1.35, -.044, 0x0d181b));
    for (const s of [-1, 1]) {
        const x = doorX + s * opening / 2;
        parts.push(
            surf(P.box(opening - .018, 2.34, .029, x, 1.35, -.083, 0x172b30), .05, 60 / 255),
            P.box(opening - .012, .08, .014, x, 1.05, -.105, green),
            steel(P.box(.026, 2.4, .042, doorX + s * opening, 1.35, -.106, 0x8b928f)),
            steel(P.tube([[doorX + s * .086, .94, -.111], [doorX + s * .086, .96, -.18],
                [doorX + s * .086, 1.29, -.18], [doorX + s * .086, 1.31, -.111]], .016, 0xc4c8c7))
        );
    }
    parts.push(P.box(2.1, .046, .32, doorX, .163, -.16, 0xbcb8af),
        P.box(2.1, .04, .033, doorX, .162, -.33, 0xf9c749));
    // As placas de inauguração são só relevos, sem inscrições inventadas.
    for (let i = 0; i < (library ? 4 : 3); i++) {
        const x = doorX + 1.37 + (library ? i % 2 : i) * .455;
        const y = library ? 1.93 - Math.floor(i / 2) * .45 : 1.74;
        parts.push(steel(P.box(.37, .3, .05, x, y, -.16, i % 2 ? 0x9f9c80 : 0xc2baa0), .55));
        for (let j = 0; j < 4; j++) parts.push(P.box(j ? .24 : .115, .011, .009, x, y + .06 - j * .036, -.19, 0x48443c));
    }
    // Corrimãos com retornos curvos na largura da base já reservada.
    for (const s of [1, -1]) {
        const near = doorX + 1.02 * s, far = near + 1.37 * s;
        for (const x of [near, far]) parts.push(P.cyl(.025, .025, .78, x, .53, -.32, red));
        for (const y of [.38, .61]) parts.push(P.cyl(.019, .019, 1.37, (near + far) / 2, y, -.32, red, 7, 0, Math.PI / 2));
        parts.push(P.tube([[near, .84, -.32], [near, .98, -.32], [near + .08 * s, 1.01, -.32],
            [far - .08 * s, 1.01, -.32], [far, .98, -.32], [far, .84, -.32]], .031, red));
    }
    return parts.map(g => g.translate(0, 0, -d / 2));
}

/** No atlas do setor em uso, sem material ou chamada de desenho próprios. */
export function culturalSign(batch, { id, d }) {
    const library = id === 5;
    return batch.sign(384, 150, 2.26, .89, (g, w, h) => {
        g.fillStyle = '#fafaf7';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#006747';
        g.beginPath();
        g.moveTo(115, h);
        g.quadraticCurveTo(126, h - 24, 150, h - 24);
        g.lineTo(w, h - 24);
        g.lineTo(w, h);
        g.fill();
        g.font = '700 29px Arial, sans-serif';
        g.fillText('Santos', 67, 97);
        g.textAlign = 'left';
        g.font = '700 36px Arial, sans-serif';
        g.fillText(library ? 'Gibiteca' : 'Cine Arte', 151, 52);
        g.font = (library ? '500 22px' : '700 28px') + ' Arial, sans-serif';
        g.fillText(library ? 'Marcel Rodrigues Paes' : 'Posto 4', 152, 88, 219);
        // Escudo em esmalte verde, bordadura vermelha e coroa mural.
        g.fillStyle = '#8c9286';
        for (let i = 0; i < 5; i++) g.fillRect(50 + i * 7, 22, 5, 9);
        g.fillRect(51, 30, 31, 5);
        g.fillStyle = '#a52125';
        g.beginPath();
        g.moveTo(50, 36);
        g.lineTo(84, 36);
        g.lineTo(84, 54);
        g.quadraticCurveTo(84, 68, 67, 72);
        g.quadraticCurveTo(50, 68, 50, 54);
        g.fill();
        g.fillStyle = '#007544';
        g.fillRect(56, 40, 22, 19);
        g.textAlign = 'center';
        g.fillStyle = '#f4d495';
        g.font = '700 22px Georgia, serif';
        g.fillText('S', 67, 53);
    }, { glow: .82, key: 'cultura:' + id }).rotateY(Math.PI).translate(doorX, 3.2, -d / 2 - 1.013);
}
