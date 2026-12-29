// Contorno da borracha e do encaixe, no espaço da foto de 1254 px. A forma é a
// média de quatro aparelhos fotografados de frente. A caixa delimita a área
// redesenhada a cada quadro.
const shapes = {
  LEFT: {
    box: [177, 791, 267, 923],
    cap: 'M256.2 857.9C256.2 860.6 256.3 863.2 256.2 865.9C256.1 868.9 255.9 871.9 255.8 874.9C255.5 885.8 255.9 896.6 253.9 907.4C253.6 908.9 253.7 910.4 252.7 911.6C250.5 914.5 245.5 914.2 242.5 913.2C228.3 908.3 192.3 875.2 188.1 860.9C187.7 859.6 187.6 858.2 187.6 856.9C187.9 851.6 193.6 845.2 196.9 841.2C206 830.5 215.3 822 226.3 813.4C230.9 809.8 237.7 804.8 243.2 802.7C247.3 801.2 253.2 800.4 256 804.6C256.7 805.5 257 806.7 257.2 807.8C257.3 809.9 257.2 812.3 257.2 814.4C257.1 819.4 256.9 824.4 256.7 829.4C256.4 838.9 256.5 848.4 256.2 857.9Z',
    hole: 'M249.1 799.4C245.9 799.6 242.5 800.8 239.6 802.3C234.3 805 229.4 808.6 224.7 812.3C214 820.4 204.3 829.5 195.7 839.8C191.5 844.7 185.4 851.4 185.7 858.3C186.4 873.9 226.5 908.6 240.6 915C243.8 916.4 247.3 917.2 250.8 917C253.9 916.7 257.3 915.6 258.6 912.5C259.1 911.4 259.2 909.7 259.4 908.5C261.4 897.9 261 886.9 261.3 876.1C261.4 872.4 261.7 868.8 261.7 865.1C261.9 856.6 261.9 848.1 262 839.6C262.1 836.4 262.1 833.2 262.2 830.1C262.4 825.3 263.5 809.8 262 806.1C260.1 801.2 254.1 799 249.1 799.4Z'
  },
  RIGHT: {
    box: [909, 791, 999, 923],
    cap: 'M920.7 856.7C920.6 847.6 920.6 838.3 920.3 829.2C920.1 824.2 919.9 819.2 919.8 814.2C919.8 812.2 919.6 809.6 919.9 807.7C920 806.6 920.4 805.4 921.1 804.5C923.9 800.5 929.5 801.2 933.5 802.6C939.1 804.7 946.1 809.8 950.8 813.5C961.6 821.8 971.1 830.5 979.9 841C983.4 845.2 989.4 851.8 989.4 857.6C989.4 872.1 947.9 908.8 934.4 913.2C931.4 914.2 926.8 914.5 924.5 911.9C921.3 908.2 921.3 881.4 921.2 875.3C921.2 872.5 920.9 869.6 920.8 866.8C920.7 863.4 920.8 860.1 920.7 856.7Z',
    hole: 'M925.6 799.4C921.2 799.8 916.5 802 914.9 806.4C913.4 810.3 914.8 826.6 914.8 831.8C915 843 915 854.2 915.3 865.4C915.4 868.9 915.6 872.4 915.7 875.9C915.9 882.7 915.8 889.5 916.2 896.4C916.5 900.9 917 904.8 917.7 909.3C917.9 910.4 918 911.7 918.5 912.7C920.2 916.2 924.4 917.1 927.9 917C931.2 916.9 934.2 916.1 937.1 914.7C951.8 907.6 986 877 990.7 861.5C991.2 860.1 991.3 858.5 991.3 857C991 851 985.2 844.4 981.5 839.9C972.6 829.4 963.1 820.5 952.2 812.1C947.5 808.5 942.1 804.5 936.7 801.9C933.4 800.3 929.3 799 925.6 799.4Z'
  },
  ESC: {
    box: [395, 1018, 506, 1098],
    cap: 'M495.9 1058.5C492.7 1065.7 484 1074.1 477.4 1078.4C476.1 1079.3 474.8 1079.9 473.5 1080.6C472.1 1081.4 471 1082.4 469.7 1083C468.6 1083.6 467.5 1083.9 466.4 1084.3C458.2 1087.7 447.4 1090.2 438.6 1087.8C434.3 1086.6 430.4 1083.9 427 1081C416.3 1071.8 409.5 1060.8 406.6 1046.9C405.6 1042.6 405 1036.8 406.9 1032.7C408.4 1029.7 410.9 1028.3 414.2 1028.2C416.9 1028.2 420.8 1029.3 423.5 1029.9C430.2 1031.5 436.7 1033.5 443.3 1035.3C445.7 1035.9 448.2 1036.4 450.6 1037C455.4 1038.3 460.3 1039.8 465.1 1041.1C471.8 1042.8 478.2 1044.6 484.8 1046.7C488 1047.7 491.3 1048.3 494 1050.4C496.7 1052.6 497.3 1055.4 495.9 1058.5Z',
    hole: 'M413.9 1026.1C411 1026.2 408.7 1027 406.7 1029.1C400.5 1035.4 403.5 1047.1 405.7 1054.4C406.9 1058.3 407.8 1061 409.7 1064.6C415 1074.6 426.3 1087.5 437.4 1091C440 1091.8 444.5 1092.2 447.3 1092.2C454.9 1092 463.6 1089.6 470.5 1086.4C471.9 1085.7 473 1084.8 474.3 1084C477 1082.3 479.3 1081.3 481.9 1079.3C487.6 1075 497.4 1065.2 499 1058.2C499.5 1055.8 499.2 1053.5 497.9 1051.4C496.5 1049.1 494.2 1047.7 491.7 1046.6C489.8 1045.8 487.9 1045.4 485.9 1044.8C482.5 1043.8 479.3 1042.7 475.9 1041.8C465.3 1038.8 454.7 1036 444 1033.2C437.4 1031.5 430.9 1029.5 424.2 1027.9C421.1 1027.1 417 1026 413.9 1026.1Z'
  },
  ENTER: {
    box: [531, 1037, 645, 1109],
    cap: 'M628.2 1073.7C627.1 1075.4 626.2 1077.2 624.9 1078.8C623.8 1080.2 622.4 1081.4 621.1 1082.7C616.6 1087.2 613.1 1090.5 607.6 1093.7C605.2 1095 602.6 1096.5 600 1097.4C598.8 1097.8 597.7 1098 596.6 1098.3C593.7 1099.1 591.3 1099.9 588.3 1099.9C585.4 1099.8 583.2 1099.1 580.4 1098.3C579.3 1098 578.2 1097.8 577.1 1097.4C569.2 1094.7 562 1088.9 556.3 1083.1C554.7 1081.5 553.1 1080.1 551.8 1078.4C548.7 1074.3 546.3 1069.5 544.3 1064.9C542.7 1061.1 540.7 1055.7 543 1051.9C544.1 1050 545.7 1049.1 547.8 1048.7C550.8 1048 555.1 1048.1 558.2 1048.1C565.7 1047.9 573.3 1047.9 580.7 1047.9C591.1 1047.9 601.4 1047.9 611.7 1048C616.8 1048 623.3 1047.8 628.2 1048.5C630.1 1048.8 631.8 1049.3 633.1 1050.7C638.3 1056.1 631.4 1068.6 628.2 1073.7Z',
    hole: 'M560.9 1045.9C556.8 1045.9 548 1045.7 544.5 1047.5C533.7 1053.1 542.5 1069.3 546.9 1076.4C548.1 1078.3 549.1 1080.2 550.6 1081.8C551.8 1083.2 553.2 1084.5 554.4 1085.8C560.7 1092.1 567.2 1097.3 575.7 1100.5C577.1 1101.1 578.5 1101.3 580 1101.7C582.9 1102.6 585.7 1103.4 588.8 1103.3C591.9 1103.3 594.3 1102.5 597.2 1101.7C598.4 1101.3 599.7 1101.1 601 1100.6C605.9 1098.9 612.5 1094.9 616.5 1091.5C619.5 1089.1 624.5 1084.3 626.8 1081.3C628.1 1079.8 629.1 1078 630.1 1076.3C634.6 1069.2 643.3 1052.9 632.3 1047.4C631.1 1046.8 629.4 1046.5 628 1046.3C620.9 1045.5 612.7 1045.9 605.4 1045.8C590.6 1045.6 575.7 1045.6 560.9 1045.9Z'
  },
  CLOCK: {
    box: [670, 1018, 781, 1098],
    cap: 'M680.6 1056.9C679.8 1053.8 681.4 1051.4 683.9 1049.8C686.6 1048.1 689.4 1047.6 692.4 1046.7C701.4 1043.8 710.2 1041.6 719.3 1039.1C721.8 1038.4 724.1 1037.6 726.6 1037C729.9 1036.1 733.3 1035.4 736.7 1034.4C743.3 1032.6 749.9 1030.6 756.6 1029.2C759.1 1028.6 762 1028 764.5 1028.4C768.2 1029 770.1 1031.7 770.9 1035.2C772.2 1040.7 770.6 1047.1 768.9 1052.4C768.4 1054 768.1 1055.6 767.5 1057.2C766.1 1060.8 764.4 1063.6 762.3 1066.9C758.1 1073.1 755.6 1076.2 749.8 1081.1C746.5 1083.9 742.5 1086.8 738.3 1087.9C729.2 1090.2 718.9 1087.7 710.4 1084.3C709.3 1083.8 708.2 1083.5 707.2 1083C705.8 1082.3 704.7 1081.3 703.4 1080.5C700.9 1079.1 698.9 1078.1 696.6 1076.3C694.2 1074.5 692.4 1072.6 690.3 1070.6C686.9 1067.5 681.6 1061.4 680.6 1056.9Z',
    hole: 'M762.1 1026.1C759.2 1026.2 755.6 1027.2 752.8 1027.9C746.1 1029.5 739.6 1031.5 733 1033.2C722.3 1036 711.7 1038.8 701.1 1041.8C697.6 1042.7 694.5 1043.8 691.1 1044.8C689.1 1045.4 687.2 1045.8 685.3 1046.6C683 1047.6 680.4 1049.2 679.1 1051.4C677.9 1053.3 677.5 1056 678 1058.2C679.6 1065.3 689.7 1075.3 695.5 1079.6C698 1081.4 700.2 1082.4 702.7 1084C704 1084.8 705.1 1085.7 706.5 1086.4C713.8 1089.8 723.7 1092.4 731.7 1092.2C733.9 1092.1 737.5 1091.7 739.6 1091C750.7 1087.5 761.9 1074.7 767.3 1064.6C769.2 1061 770.1 1058.3 771.3 1054.4C773.5 1047 776.6 1034.8 770 1028.8C767.7 1026.7 765.2 1026 762.1 1026.1Z'
  }
};
const paths = {};
for (const [code, { box, cap, hole }] of Object.entries(shapes)) {
  const outside = new Path2D('M-99-99H1353V1353H-99Z');
  outside.addPath(new Path2D(hole));
  paths[code] = { box, cap: new Path2D(cap), outside };
}

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Curso da tecla: x" = w²·(alvo - x) - 2·z·w·x'. A descida quase não oscila.
// Na volta, a borracha passa um pouco do repouso antes de assentar.
const down = { w: 62, z: .9 };
const up = { w: 46, z: .56 };
const hold = 60;

export function createKeys(scene) {
  const keys = {}, still = {};
  let request, last;
  for (const code of Object.keys(paths)) keys[code] = { depth: 0, speed: 0, target: 0, held: false, since: 0 };

  // Guarde a área em repouso ponto a ponto. Assim a volta da tecla não altera
  // nenhum pixel do plástico nem das letras vizinhas.
  function redraw(code, depth) {
    const { ctx, photo, wall } = scene();
    if (!photo) return;
    const unit = ctx.canvas.width / 1254;
    const { box } = paths[code];
    const [left, top] = [box[0], box[1]].map(value => Math.floor(value * unit));
    if (!still[code]) {
      const copy = still[code] = document.createElement('canvas');
      copy.width = Math.ceil(box[2] * unit) - left;
      copy.height = Math.ceil(box[3] * unit) - top;
      copy.getContext('2d').drawImage(ctx.canvas, -left, -top);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(left, top, still[code].width, still[code].height);
    ctx.drawImage(still[code], left, top);
    ctx.setTransform(unit, 0, 0, unit, 0, 0);
    if (depth) drawKey(ctx, photo, code, depth, wall);
    ctx.restore();
  }

  function step(now) {
    const elapsed = Math.min(34, now - (last ?? now - 16));
    last = now;
    let moving = false;
    for (const [code, key] of Object.entries(keys)) {
      if (!key.target && !key.depth && !key.speed) continue;
      // Até um toque mais curto que um quadro chega ao fundo antes de voltar.
      if (key.target && !key.held && key.depth > .96 && now - key.since > hold) key.target = 0;
      if (reduceMotion.matches) {
        key.depth = key.target;
        key.speed = 0;
      } else {
        const { w, z } = key.target ? down : up;
        for (let i = 0; i < 12; i++) {
          const dt = elapsed / 12000;
          key.speed += (w * w * (key.target - key.depth) - 2 * z * w * key.speed) * dt;
          key.depth += key.speed * dt;
        }
      }
      if (Math.abs(key.target - key.depth) < .004 && Math.abs(key.speed) < .4) {
        key.depth = key.target;
        key.speed = 0;
      }
      redraw(code, key.depth);
      moving ||= key.depth !== key.target || (key.target && !key.held);
    }
    request = moving ? requestAnimationFrame(step) : 0;
    if (!moving) last = undefined;
  }
  function wake() { request ||= requestAnimationFrame(step); }

  return {
    press(code) {
      Object.assign(keys[code], { target: 1, held: true, since: performance.now() });
      wake();
    },
    release(code) {
      keys[code].held = false;
      wake();
    },
    // A caixa acabou de ser redesenhada: as cópias antigas não valem mais.
    refresh() {
      for (const [code, key] of Object.entries(keys)) {
        delete still[code];
        if (key.depth) redraw(code, key.depth);
      }
    }
  };
}

// Ao afundar, a borracha perde luz, recebe a sombra da borda de cima e deixa
// aparecer a parede de baixo do encaixe. O contexto está na escala da foto.
function drawKey(ctx, photo, code, depth, [r, g, b]) {
  const { box, cap, outside } = paths[code];
  const x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2;
  const { a: unit } = ctx.getTransform();
  const pressed = Math.max(0, depth);
  const well = ctx.createLinearGradient(x - 14, y - 40, x + 14, y + 44);
  for (const [stop, light] of [[0, 8], [.55, 20], [1, 92]]) {
    well.addColorStop(stop, `rgb(${r * light + 3} ${g * light + 2} ${b * light + 2})`);
  }
  ctx.fillStyle = ctx.strokeStyle = well;
  ctx.lineWidth = 2.6;
  ctx.fill(cap);
  ctx.stroke(cap);
  ctx.translate(x, y + .8 * pressed);
  ctx.scale(1 - .055 * depth, 1 - .055 * depth);
  ctx.translate(-x, -y);
  ctx.clip(cap);
  ctx.drawImage(photo, 0, 0, 1254, 1254);
  ctx.fillStyle = `rgb(52 16 0 / ${.17 * pressed})`;
  ctx.fill(cap);
  // O desenho fica fora do recorte: só a sombra projetada entra na tecla.
  ctx.shadowColor = `rgb(24 5 0 / ${.82 * pressed})`;
  ctx.shadowBlur = 11 * pressed * unit;
  ctx.shadowOffsetX = 3.4 * pressed * unit;
  ctx.shadowOffsetY = 7 * pressed * unit;
  ctx.fillStyle = '#000';
  ctx.fill(outside, 'evenodd');
}
