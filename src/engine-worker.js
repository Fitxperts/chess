/* Поток встроенного движка: {id, fen, depth, noise} → {id, move}. */
self.onmessage = function (e) {
  var d = e.data || {};
  var move = null;
  try {
    var m = builtinTimed(String(d.fen), Math.max(1, Math.min(4, d.depth | 0)), +d.noise || 0, 3000);
    if (m) move = { from: m.from, to: m.to, promotion: m.promotion || null, san: m.san };
  } catch (err) { move = null; }
  self.postMessage({ id: d.id, move: move });
};
