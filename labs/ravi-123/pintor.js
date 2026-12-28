/* ==========================================================================
   Ravi 1·2·3 — pintor de cenários (Web Worker)
   --------------------------------------------------------------------------
   Recebe os nomes dos cenários e devolve os pixels de cada um, sem ocupar a
   linha de execução que anima o jogo.
   ========================================================================== */

import { paint } from './places.js';

onmessage = ({ data }) => {
  for (const name of data) {
    const { w, h, d } = paint(name);
    postMessage({ name, w, h, d }, [d.buffer]);
  }
};
