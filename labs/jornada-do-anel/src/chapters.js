/** A Jornada do Anel — cenários na ordem da campanha. */

import { buildBattle } from './ch-battle.js?v=36';
import { buildShire } from './ch-shire.js?v=36';
import { buildForest } from './ch-forest.js?v=36';
import { buildTown } from './ch-town.js?v=36';
import { buildRuins } from './ch-ruins.js?v=36';
import { buildVale } from './ch-vale.js?v=36';
import { buildPass } from './ch-pass.js?v=36';
import { buildLake } from './ch-lake.js?v=36';
import { buildMines } from './ch-mines.js?v=36';
import { buildGrove } from './ch-grove.js?v=36';
import { buildRiver } from './ch-river.js?v=36';
import { buildSummit } from './ch-summit.js?v=36';
import { buildAmbush } from './ch-ambush.js?v=36';

const BUILDERS = {
    battle: buildBattle,
    shire: buildShire,
    forest: buildForest,
    town: buildTown,
    ruins: buildRuins,
    vale: buildVale,
    pass: buildPass,
    lake: buildLake,
    mines: buildMines,
    grove: buildGrove,
    river: buildRiver,
    summit: buildSummit,
    ambush: buildAmbush
};

export function buildChapter(id, ctx) {
    return BUILDERS[id](ctx);
}
