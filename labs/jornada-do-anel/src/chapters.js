/** A Jornada do Anel — despacho dos cinco capítulos. */

import { buildShire } from './ch-shire.js?v=35';
import { buildForest } from './ch-forest.js?v=35';
import { buildVale } from './ch-vale.js?v=35';
import { buildMines } from './ch-mines.js?v=35';
import { buildSummit } from './ch-summit.js?v=35';

const BUILDERS = { shire: buildShire, forest: buildForest, vale: buildVale, mines: buildMines, summit: buildSummit };

export function buildChapter(id, ctx) {
    return (BUILDERS[id] || buildShire)(ctx);
}
