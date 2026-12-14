// Hintergrund-Thread: rechnet einen Berg, während die Seite weiterläuft.
import { raster } from './hoehen.js';

let pos = null;
self.onmessage = ({ data }) => {
  if (data.pos) { pos = data.pos; return; }
  const { auftrag, seed, oktaven, anzahl } = data;
  const h = new Float32Array(anzahl), n = new Float32Array(anzahl * 3);
  raster(pos, anzahl, seed, oktaven, h, n);
  self.postMessage({ auftrag, seed, h, n }, [h.buffer, n.buffer]);
};
