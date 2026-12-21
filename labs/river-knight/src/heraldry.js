import * as THREE from 'three';

// Mesmo desenho no estandarte do porto, no pano da vela e no relatório da viagem.
const CRESTS = [
    {
        id: 'falcon', name: 'Falcão', dye: '#87242a',
        mark: 'M0 95L-33 115L-22 53L-111 18L-71 15L-142 -30L-97 -24L-154 -88L-61 -60L-21 -13L-25 -59L0 -83L27 -76L41 -57L16 -62L17 -16L61 -60L154 -88L97 -24L142 -30L71 15L111 18L22 53L33 115Z'
    },
    {
        id: 'anchor', name: 'Âncora', dye: '#174464',
        mark: 'M-14 -60A34 34 0 1 1 14 -60L14 -32H76V-8H14V83Q57 80 87 34L63 25L124 -7L121 61L103 49Q71 106 0 126Q-71 106 -103 49L-121 61L-124 -7L-63 25L-87 34Q-57 80 -14 83V-8H-76V-32H-14ZM-13 -90A13 13 0 1 0 13 -90A13 13 0 1 0 -13 -90Z'
    },
    {
        id: 'star', name: 'Estrela', dye: '#1e5141',
        mark: 'M0 -154L22 -55L94 -97L52 -24L150 0L52 24L94 97L22 55L0 154L-22 55L-94 97L-52 24L-150 0L-52 -24L-94 -97L-22 -55ZM0 -44L-31 0L0 44L31 0Z'
    }
];

function tapestry({ dye, mark }) {
    const el = document.createElement('canvas');
    el.width = el.height = 512;
    const c = el.getContext('2d');
    c.fillStyle = dye;
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = '#edd5a2';
    for (const x of [14, 70, 430, 486]) c.fillRect(x, 0, 12, 512);
    for (const x of [48, 464]) {
        for (let y = 16; y < 512; y += 39) {
            c.save();
            c.translate(x, y);
            c.scale(1, 1.5);
            c.rotate(Math.PI / 4);
            c.fillRect(-7, -7, 14, 14);
            c.restore();
        }
    }
    c.save();
    c.translate(256, 256);
    c.lineWidth = 5;
    c.strokeStyle = '#e7af56';
    for (const r of [155, 166]) {
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([3, 7]);
    }
    c.fillStyle = '#fff2c3';
    c.shadowColor = '#251912b8';
    c.shadowOffsetY = 6;
    c.fill(new Path2D(mark), 'evenodd');
    c.restore();

    // Bainhas em ponto corrido sobre as oito faixas de linho. A granulação
    // segue a trama para a textura sobreviver à redução de escala.
    for (let x = 0; x < 512; x += 64) {
        const fold = c.createLinearGradient(x, 0, x + 64, 0);
        fold.addColorStop(0, '#1e0f0573');
        fold.addColorStop(.16, '#fff4db19');
        fold.addColorStop(1, '#391b121c');
        c.fillStyle = fold;
        c.fillRect(x, 0, 64, 512);
        c.fillStyle = '#ffeecc61';
        for (let y = 0; y < 512; y += 8) c.fillRect(x + 3, y, 1, 4);
    }
    for (let i = 0; i < 512; i += 2) {
        c.fillStyle = i % 4 ? '#12040118' : '#ffd79d18';
        c.fillRect(i, 0, 1, 512);
        c.fillRect(0, i, 512, 1);
    }
    return el;
}

export function equipSail(material, saved, save) {
    const wrap = document.getElementById('sails');
    const choices = CRESTS.map(crest => {
        const canvas = tapestry(crest);
        const button = document.createElement('button');
        button.type = 'button';
        button.append(canvas, crest.name);
        wrap.append(button);
        button.onclick = () => { set(crest.id); save(crest.id); };
        return { button, canvas, crest };
    });
    // Uma textura por barco. Atualiza o mesmo buffer ao escolher outra casa.
    const map = new THREE.CanvasTexture(choices[0].canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    material.map = map;
    const set = id => {
        const current = choices.find(c => c.crest.id === id) || choices[0];
        for (const item of choices) item.button.setAttribute('aria-pressed', String(item === current));
        map.image = current.canvas;
        map.needsUpdate = true;
        for (const flag of document.querySelectorAll('.voyage-flag')) {
            flag.getContext('2d').drawImage(current.canvas, 0, 0, flag.width, flag.height);
        }
    };
    set(saved);
}
