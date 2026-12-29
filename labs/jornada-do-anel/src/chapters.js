/** A Jornada do Anel — cenários na ordem da campanha. */

import { buildBattle } from './ch-battle.js?v=43';
import { buildShire } from './ch-shire.js?v=43';
import { buildForest } from './ch-forest.js?v=43';
import { buildTown } from './ch-town.js?v=43';
import { buildRuins } from './ch-ruins.js?v=43';
import { buildFord } from './ch-ford.js?v=43';
import { buildVale } from './ch-vale.js?v=43';
import { buildPass } from './ch-pass.js?v=43';
import { buildLake } from './ch-lake.js?v=43';
import { buildBalin } from './ch-balin.js?v=43';
import { buildMines } from './ch-mines.js?v=43';
import { buildBridge } from './ch-bridge.js?v=43';
import { buildGrove } from './ch-grove.js?v=43';
import { buildRiver } from './ch-river.js?v=43';
import { buildSummit } from './ch-summit.js?v=43';
import { buildAmbush } from './ch-ambush.js?v=43';
import { buildLurtz } from './ch-lurtz.js?v=43';

const BUILDERS = {
    battle: buildBattle,
    shire: buildShire,
    forest: buildForest,
    town: buildTown,
    ruins: buildRuins,
    ford: buildFord,
    vale: buildVale,
    pass: buildPass,
    lake: buildLake,
    balin: buildBalin,
    mines: buildMines,
    bridge: buildBridge,
    grove: buildGrove,
    river: buildRiver,
    summit: buildSummit,
    ambush: buildAmbush,
    lurtz: buildLurtz
};

export function buildChapter(id, ctx) {
    return BUILDERS[id](ctx);
}
