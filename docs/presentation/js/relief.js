/* A photo that lies flat like a print, then every patch rises as high as its distance from the nearest good patch. */
(function () {
  "use strict";
  const D = window.DECK, N = 16, SEEN = 224 / 256, EDGE = (1 - SEEN) / 2, HIGH = .4;
  const BLUE = [27, 79, 156], PALE = [226, 226, 218], RED = [190, 36, 32];
  const ramp = v => { const [a, b, t] = v < .5 ? [BLUE, PALE, v * 2] : [PALE, RED, v * 2 - 1]; return a.map((x, i) => D.mix(x, b[i], t)); };
  const css = (c, k = 1) => `rgb(${c.map(x => Math.round(x * k)).join(",")})`;

  D.relief = function (canvas, img, part) {
    // view: turn and tilt in degrees (90 = from above), lift 0..1, gate 0..1 or null, line = opacity of the true outline
    const v = { turn: 0, tilt: 90, lift: 0, gate: null, line: 0, plain: 0, size: 1, x: .5, y: .5 };
    function draw() {
      const { g, w, h, k } = D.fit(canvas), S = v.size * Math.min(w, h), a = v.turn * Math.PI / 180, b = v.tilt * Math.PI / 180;
      const ca = Math.cos(a), sa = Math.sin(a), sb = Math.sin(b), cb = Math.cos(b), cx = w * v.x, cy = h * v.y;
      const P = (x, y, z) => { x -= .5; y -= .5; return [cx + S * (x * ca - y * sa), cy + S * ((x * sa + y * ca) * sb - z * cb)]; };
      const path = p => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); };
      const top = (x0, y0, x1, y1, z, pad) => {                    // a piece of the photo, laid into the picture
        const [ox, oy] = P(x0, y0, z), [ux, uy] = P(x1, y0, z), [vx, vy] = P(x0, y1, z), W = img.naturalWidth, H = img.naturalHeight;
        g.save(); g.transform(ux - ox, uy - oy, vx - ox, vy - oy, ox, oy);
        g.drawImage(img, x0 * W, y0 * H, (x1 - x0) * W, (y1 - y0) * H, -pad, -pad, 1 + 2 * pad, 1 + 2 * pad); g.restore();
      };
      // paper border and its shadow
      const m = .035, sheet = [P(-m, -m, 0), P(1 + m, -m, 0), P(1 + m, 1 + m, 0), P(-m, 1 + m, 0)];
      g.save(); g.shadowColor = "rgba(20,24,26,.35)"; g.shadowBlur = 30 * k; g.shadowOffsetY = 14 * k; path(sheet); g.closePath(); g.fillStyle = "#fbfbf8"; g.fill(); g.restore();
      rel.at = P; top(0, 0, 1, 1, 0, 0);
      if (v.plain > 0) { path([P(0, 0, 0), P(1, 0, 0), P(1, 1, 0), P(0, 1, 0)]); g.fillStyle = `rgba(200,206,203,${v.plain})`; g.fill(); }
      const cells = [];
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const x = c - 7.5, y = r - 7.5; cells.push([x * sa + y * ca, r, c]); }
      cells.sort((p, q) => p[0] - q[0]);
      const gate = v.gate === null ? Infinity : v.gate * HIGH, s = SEEN / N;
      const block = (r, c, lo, hi, red) => {
        const x0 = EDGE + c * s, y0 = EDGE + r * s, x1 = x0 + s, y1 = y0 + s, heat = part.heat[r][c];
        const wall = (p, q, shade) => { path([P(...p, lo), P(...q, lo), P(...q, hi), P(...p, hi)]); g.closePath(); g.fillStyle = css(red ? RED : ramp(heat), shade); g.fill(); g.strokeStyle = "rgba(20,24,26,.28)"; g.lineWidth = 1; g.stroke(); };
        if (sa > 0) wall([x1, y0], [x1, y1], .8); else if (sa < 0) wall([x0, y0], [x0, y1], .8);
        if (ca > 0) wall([x0, y1], [x1, y1], 1);
        return [x0, y0, x1, y1];
      };
      const cap = (q, z, red) => {
        top(...q, z, .012); path([P(q[0], q[1], z), P(q[2], q[1], z), P(q[2], q[3], z), P(q[0], q[3], z)]); g.closePath();
        if (v.plain > 0) { g.globalAlpha = v.plain; g.fillStyle = css(ramp(part.heat[Math.round((q[1] - EDGE) / s)][Math.round((q[0] - EDGE) / s)])); g.fill(); g.globalAlpha = 1; }
        if (red) { g.fillStyle = "rgba(190,36,32,.62)"; g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 2; } else { g.strokeStyle = `rgba(20,24,26,${.3 * v.lift})`; g.lineWidth = 1; }
        g.stroke();
      };
      if (v.lift > 0) for (const [, r, c] of cells) {
        const z = part.heat[r][c] * HIGH * v.lift; if (z < .002 && !v.plain) continue;
        const q = block(r, c, 0, Math.min(z, gate), false); if (z <= gate) cap(q, z, false);
      }
      if (v.gate !== null) {                                       // the gate: a sheet of glass, and what sticks through it
        const o = -.02, e = 1.02, glass = [P(o, o, gate), P(e, o, gate), P(e, e, gate), P(o, e, gate)];
        path(glass); g.closePath(); g.fillStyle = "rgba(235,242,240,.5)"; g.fill(); g.strokeStyle = "#14181a"; g.lineWidth = 3; g.stroke();
        for (const [, r, c] of cells) { const z = part.heat[r][c] * HIGH * v.lift; if (z > gate) cap(block(r, c, gate, z, true), z, true); }
        for (const [x, y] of [[o, o], [e, o], [e, e], [o, e]]) { if ((x - .5) * sa + (y - .5) * ca < 0) continue; path([P(x, y, 0), P(x, y, gate)]); g.strokeStyle = "#14181a"; g.lineWidth = 3; g.stroke(); }
      }
      if (v.line > 0) for (const l of part.outline) {              // the outline people drew, on the glass
        const q = l.map(([x, y]) => P(x, y, v.gate === null ? 0 : gate));
        g.globalAlpha = v.line; g.lineJoin = "round"; path(q); g.closePath(); g.strokeStyle = "#14181a"; g.lineWidth = D.tall ? 5 : 9; g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = D.tall ? 2.5 : 5; g.stroke(); g.globalAlpha = 1;
      }
    }
    const count = t => { let all = 0, hit = 0; part.heat.forEach((row, r) => row.forEach((x, c) => { if (x > t) { all++; hit += part.touch[r][c]; } })); return { all, hit }; };
    let peak = { v: -1 }; part.heat.forEach((row, r) => row.forEach((x, c) => { if (x > peak.v) peak = { v: x, x: EDGE + (c + .5) * SEEN / N, y: EDGE + (r + .5) * SEEN / N }; }));
    const rel = { v, draw, count, peak, HIGH }; return rel;
  };
})();
