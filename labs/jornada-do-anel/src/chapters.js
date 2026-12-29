/** A Jornada do Anel — cenários na ordem da campanha. */

import { buildCove } from './ch-cove.js?v=41';
import { buildBattle } from './ch-battle.js?v=41';
import { buildShire } from './ch-shire.js?v=41';
import { buildForest } from './ch-forest.js?v=41';
import { buildTown } from './ch-town.js?v=41';
import { buildRuins } from './ch-ruins.js?v=41';
import { buildVale } from './ch-vale.js?v=41';
import { buildPass } from './ch-pass.js?v=41';
import { buildLake } from './ch-lake.js?v=41';
import { buildMines } from './ch-mines.js?v=41';
import { buildGrove } from './ch-grove.js?v=41';
import { buildRiver } from './ch-river.js?v=41';
import { buildSummit } from './ch-summit.js?v=41';
import { buildAmbush } from './ch-ambush.js?v=41';

const BUILDERS = {
    cove: buildCove,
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
