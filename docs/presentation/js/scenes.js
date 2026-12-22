(function () {
  "use strict";
  const D = window.DECK, { $, $$ } = D;

  /* A pencil ring around a box, in percent of the photo */
  function ring(path, x, y, r, seed) {
    let d = ""; for (let i = 0; i <= 120; i++) { const a = -2 + i / 120 * 6.9, k = r * (1 + .07 * Math.sin(a * 1.7 + seed) + i * .00044); d += `${i ? "L" : "M"}${(100 * (x + k * Math.cos(a))).toFixed(2)} ${(100 * (y + k * .94 * Math.sin(a))).toFixed(2)}`; }
    path.setAttribute("d", d);
  }
  function around(path, part, pad, seed) {
    const p = part.outline[0], xs = p.map(q => q[0]), ys = p.map(q => q[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
    ring(path, (a + b) / 2, (c + d) / 2, Math.max(b - a, d - c) / 2 + pad, seed);
  }
  /* Drag and arrow keys turn a relief */
  function turning(canvas, on, turn) {
    let p = null;
    canvas.addEventListener("pointerdown", e => { p = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", e => { if (!p || !on()) return; turn(-(e.clientX - p[0]) * .3, (e.clientY - p[1]) * .25); p = [e.clientX, e.clientY]; });
    canvas.addEventListener("pointerup", () => { p = null; }); canvas.addEventListener("pointercancel", () => { p = null; });
    return k => { if (on()) turn({ ArrowLeft: 6, ArrowRight: -6 }[k] || 0, { ArrowUp: -4, ArrowDown: 4 }[k] || 0); };
  }

  /* 1 and 13. The part on the bench */
  D.make(() => {
    around($("#s1 .ring path"), D.store.parts.transistor_1, .055, 0);
    ring($("#s13 .ring path"), .5, .5, .4, 2);
    for (const [id, steps] of [[1, 3], [13, 2]]) {
      const el = $("#s" + id), you = $(".you .mark", el);
      $$(".stamp", el).forEach(b => {
        b.onclick = () => {
          you.textContent = b.dataset.say; you.className = "mark ink " + b.dataset.ink;
          void you.offsetWidth; you.classList.add("hit"); if (D.step === 0) D.later(900, () => D.go(D.at, 1, true));
        };
      });
      D.scene(id, { steps, ms: [900, 1300, 700] });
    }
  });

  /* 2. Nine parts. The transistor of scene 1 shrinks into its place. */
  D.make(() => {
    const el = $("#s2"), box = $(".cards", el), names = ["leather_good", "bottle_2", "transistor_1", "leather_2", "bottle_good", "transistor_good", "leather_1", "bottle_1", "transistor_2"], cards = [];
    names.forEach((n, i) => {
      const b = document.createElement("button"), bad = D.store.parts[n].outline.length > 0;
      b.type = "button"; b.className = "pick"; b.style.setProperty("--i", i); b.setAttribute("aria-pressed", "false"); b.setAttribute("aria-label", `Part ${i + 1}, ${n.split("_")[0]}. Mark as broken`);
      b.innerHTML = `<img src="img/${n}.jpg" alt=""><svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><path pathLength="100"/></svg><svg class="cross" viewBox="0 0 100 100" aria-hidden="true"><path class="halo" d="M18 22L84 80M80 18L20 84"/><path d="M18 22L84 80M80 18L20 84"/></svg><span class="ink ${bad ? "no" : "ok"}">${bad ? "Broken" : "Good"}</span>`;
      if (bad) around($(".ring path", b), D.store.parts[n], .04, i);
      b.onclick = () => { if (D.step) return; b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "true" ? "false" : "true"); score(); };
      b.bad = bad; box.append(b); cards.push(b);
    });
    function score() {
      const on = cards.filter(b => b.getAttribute("aria-pressed") === "true"), hit = on.filter(b => b.bad).length, wrong = on.length - hit;
      $(".score", el).textContent = !on.length ? "Three were good. Did you stop any of them?" : `You found ${hit} of 6${wrong ? ` and stopped ${wrong} good ${wrong > 1 ? "parts" : "part"}` : ""}.`;
    }
    const seat = i => D.tall ? [i % 3 * 117, 200 + (i / 3 | 0) * 134, .5] : [i % 5 * 352, 200 + (i / 5 | 0) * 392, .5];
    function place(start) {
      cards.forEach((b, i) => {
        const [x, y] = seat(i), tilt = [-2, 1.5, -1, 2, -1.5, 1.2, -1.8, 1, -1][i], w = D.tall ? 108 : 330;
        const from = i === 2 ? (D.tall ? `translate(${30 - 24 + 111}px, ${168 + 111}px) scale(${330 / w})` : `translate(${130 - 90 + 255}px, ${96 + 255}px) scale(${840 / w}) rotate(-2deg)`) : `translate(${D.tall ? 420 : 1900}px, ${y}px) rotate(12deg)`;
        b.style.zIndex = i === 2 && start ? 2 : 1; b.style.transitionDelay = start ? "0s" : `${i === 2 ? 0 : 200 + i * 60}ms`;
        b.style.transform = start ? from : `translate(${x}px, ${y}px) rotate(${tilt}deg)`;
      });
    }
    score();
    D.scene(2, { steps: 2, ms: [1500, 1500], draw: () => place(false), show(s, { animate, entering }) { if (animate && entering && s === 0) { el.classList.add("jump"); place(true); void el.offsetWidth; el.classList.remove("jump"); } place(false); } });
  });

  /* 3. 667 slips fall into three groups, the tray stays empty */
  D.make(() => {
    const el = $("#s3"), canvas = $("canvas", el), C = D.store.numbers.categories, groups = [[C.leather.train, "#8a5a45"], [C.bottle.train, "#59646b"], [C.transistor.train, "#b97a62"]];
    let run = null, t = 0;
    const rnd = n => { const x = Math.sin(n * 91.7 + 3.1) * 43758.5; return x - Math.floor(x); };
    function draw() {
      const { g } = D.fit(canvas), tall = D.tall, cols = 16, s = tall ? 6.6 : 25, x0 = tall ? [24, 142, 260] : [90, 530, 970], y0 = tall ? 316 : 440;
      let k = 0;
      groups.forEach(([n, colour], i) => {
        for (let j = 0; j < n; j++, k++) {
          const p = D.clamp(t * 1.5 - k / 667 * .5, 0, 1); if (p <= 0) continue;
          const e = 1 - Math.pow(1 - p, 3), x = x0[i] + (j % cols + .5) * s, y = y0 + ((j / cols | 0) + .5) * s, a = (rnd(k) - .5) * .5;
          g.save(); g.globalAlpha = Math.min(1, p * 4); g.translate(x + (1 - e) * (rnd(k + 9) - .5) * s * 14, y - (1 - e) * s * 26); g.rotate(a + (1 - e) * 4 * (rnd(k + 5) - .5));
          g.fillStyle = "#fbfbf8"; g.fillRect(-s * .45, -s * .45, s * .9, s * .9); g.fillStyle = colour; g.fillRect(-s * .33, -s * .33, s * .66, s * .66); g.restore();
        }
      });
    }
    D.scene(3, { steps: 2, ms: [400, 1900], draw, finish: () => run && run.finish(), show(s, { animate, from }) { if (!animate && from === s) return draw(); if (run) run.stop(); run = D.tween(animate && s ? 1900 : 0, x => { t = s ? x : 0; draw(); }); } });
  });

  /* 4. Threads between squares */
  D.make(() => {
    const el = $("#s4"), canvas = $("canvas", el), heat = D.store.parts.leather_1.heat, E = 1 / 16, P = 7 / 8 / 16;
    const all = []; heat.forEach((row, r) => row.forEach((v, c) => all.push({ v, r, c })));
    const far = (list, d) => { const out = []; for (const a of list) if (out.every(b => Math.hypot(a.r - b.r, a.c - b.c) > d)) out.push(a); return out; };
    const calm = far(all.slice().sort((a, b) => a.v - b.v), 4).slice(0, 9), odd = all.filter(a => a.v > .7).sort((a, b) => b.v - a.v).slice(0, 8);
    let run = null, a = 0, b = 0, c = 0;
    const photo = q => { const e = $(q, el), pad = D.tall ? 8 : 20; return [e.offsetLeft + pad, e.offsetTop + pad, e.offsetWidth - 2 * pad]; };
    function draw() {
      const { g } = D.fit(canvas), [x, y, w] = photo(".new"), [X, Y, W] = photo(".old"), s = P * w, k = D.tall ? .5 : 1;
      if (D.printing) for (const q of [".new", ".old"]) { const [u, v, z] = photo(q); g.fillStyle = "#fbfbf8"; g.fillRect(u - 20, v - 20, z + 40, z + 40); g.drawImage($(q + " img", el), u, v, z, z); }
      const sq = q => [x + (E + q.c * P) * w, y + (E + q.r * P) * w];
      g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 1.5 * k; g.beginPath();
      for (let i = 0; i <= 16; i++) { const m = i * s, n = 16 * s * D.clamp(a * 1.6 - i / 16 * .6, 0, 1); g.moveTo(x + E * w + m, y + E * w); g.lineTo(x + E * w + m, y + E * w + n); g.moveTo(x + E * w, y + E * w + m); g.lineTo(x + E * w + n, y + E * w + m); } g.stroke();
      g.lineCap = "round";
      const curve = (p, q, t, colour) => {                         // a string with a dark edge, drawn up to t
        const n = 40, at = u => D.tall ? [D.mix(p[0], q[0], u) + 26 * Math.sin(Math.PI * u), D.mix(p[1], q[1], u)] : [D.mix(p[0], q[0], u), D.mix(p[1], q[1], u) + 70 * Math.sin(Math.PI * u)];
        for (const [col, lw] of [["#fff", 9], [colour, 5]]) { g.strokeStyle = col; g.lineWidth = lw * k; g.beginPath(); for (let i = 0; i <= n * t; i++) { const [u, v] = at(i / n); i ? g.lineTo(u, v) : g.moveTo(u, v); } g.stroke(); }
        return at(t);
      };
      const mark = (u, v, z, colour) => { g.strokeStyle = "#fff"; g.lineWidth = 8 * k; g.strokeRect(u, v, z, z); g.strokeStyle = colour; g.lineWidth = 4 * k; g.strokeRect(u, v, z, z); };
      calm.forEach((q, i) => {
        const t = D.clamp(b * 1.8 - i * .1, 0, 1); if (t <= 0) return; g.globalAlpha = 1 - .72 * c;
        const [u, v] = sq(q), o = { r: (q.r * 7 + i * 5) % 15, c: (q.c * 5 + i * 3) % 15 }, U = X + (E + o.c * P) * W, V = Y + (E + o.r * P) * W;
        curve([u + s / 2, v + s / 2], [U + s / 2, V + s / 2], t, "#1b4f9c"); mark(u, v, s, "#1b4f9c"); if (t === 1) mark(U, V, s, "#1b4f9c"); g.globalAlpha = 1;
      });
      odd.forEach((q, i) => {
        const t = D.clamp(c * 1.5 - i * .06, 0, 1); if (t <= 0) return; const [u, v] = sq(q), h = i / (odd.length - 1) - .5;
        if (i % 2 === 0) { const p = D.tall ? [u + s / 2 + h * 150, y + w + 44 + 20 * Math.abs(h)] : [x + w + 150 - 60 * Math.abs(h), v + h * 200], z = curve([u + s / 2, v + s / 2], p, t, "#ad1f1b"); g.fillStyle = "#ad1f1b"; g.beginPath(); g.arc(z[0], z[1], 9 * k, 0, 7); g.fill(); }
        mark(u, v, s, "#ad1f1b");
      });
    }
    D.scene(4, { steps: 3, ms: [1100, 2000, 1400], draw, finish: () => run && run.finish(), show(s, { animate, from }) {
      if (!animate && from === s) return draw(); if (run) run.stop();
      const A = a, B = b, C = c, entering = from < 0; run = D.tween(animate ? [1100, 2000, 1400][s] : 0, t => { a = entering && s === 0 ? t : 1; b = D.mix(entering ? 0 : B, s > 0 ? 1 : 0, t); c = D.mix(entering ? 0 : C, s > 1 ? 1 : 0, t); draw(); });
    } });
  });

  /* 5. The bottle: what does not fit stands up */
  D.make(() => {
    const el = $("#s5"), canvas = $("canvas", el), gate = $("input", el), say = $(".caught", el), rel = D.relief(canvas, $("img.src", el), D.store.parts.bottle_1), v = rel.v;
    let run = null, user = false;
    const place = () => { v.size = D.mix(D.tall ? .72 : .7, D.tall ? .6 : D.mix(.74, .66, v.line), v.lift); v.x = .5; };
    const looks = [
      { turn: -3, tilt: 90, lift: 0, line: 0, y: .5, open: 1 },
      { turn: -34, tilt: 42, lift: 1, line: 0, y: .61, open: 1 },
      { turn: -24, tilt: 62, lift: 1, line: 1, y: .55, open: .7 }];
    const text = () => { const c = rel.count(+gate.value / 100); say.innerHTML = `<b>${c.all}</b> of 256 squares caught. <b>${c.hit}</b> of them touch the real defect.`; gate.setAttribute("aria-valuetext", say.textContent); };
    const draw = () => { place(); rel.draw(); };
    function show(s, { animate, entering, from }) {
      if (run) run.stop();
      if (!animate && from === s && s === 2) return draw();
      const to = looks[s];
      if (entering && animate) Object.assign(v, looks[0], { gate: null });
      const a = { ...v, gate: v.gate === null ? 1.05 : v.gate }; user = false;
      const set = t => {
        const e = D.ease(t);
        for (const k of ["turn", "tilt", "lift", "line", "y"]) v[k] = D.mix(a[k], to[k], k === "line" ? D.clamp(t * 3 - 2, 0, 1) : e);
        if (s === 2 && !user) { v.gate = D.mix(a.gate, to.open, e); gate.value = Math.round(100 * v.gate); text(); } else if (s < 2) v.gate = null;
        draw();
      };
      run = D.tween(animate ? [0, 2200, 1800][s] : 0, set);
    }
    gate.oninput = () => { user = true; v.gate = +gate.value / 100; if (run) run.finish(); v.gate = +gate.value / 100; text(); draw(); };
    const turn = (dx, dy) => { if (D.step === 0) return; if (run) run.finish(); v.turn = D.clamp(v.turn + dx, -80, 80); v.tilt = D.clamp(v.tilt + dy, 22, 88); draw(); };
    const key = turning(canvas, () => D.step > 0, turn);
    D.scene(5, { steps: 3, ms: [700, 2200, 1800], show, draw, finish: () => run && run.finish(), drags: t => t === canvas && D.step > 0, key });
  });

  /* 6. Rulers from a coin flip (50%) to always (100%) */
  D.make(() => {
    const el = $("#s6"), C = D.store.numbers.categories;
    for (const k in C) el.style.setProperty("--" + k, (C[k].percent - 50) / 50);
    D.scene(6, { steps: 2, ms: [400, 1200] });
  });

  /* 7. The transistor of scene 1, seen by the machine */
  D.make(() => {
    const el = $("#s7"), canvas = $("canvas", el), part = D.store.parts.transistor_1, rel = D.relief(canvas, $("#s1 .part img"), part), v = rel.v, pins = [$(".peak", el), $(".real", el)];
    const o = part.outline[0], low = o.reduce((a, b) => b[1] > a[1] ? b : a);
    let run = null;
    const looks = [{ turn: 2, tilt: 90, lift: 0, line: 0, y: .5 }, { turn: 24, tilt: 50, lift: 1, line: 1, y: .56 }];
    function draw() {
      v.size = D.mix(.8, D.tall ? .66 : .75, v.lift); v.x = D.mix(.5, .52, v.lift); rel.draw();
      const spots = [rel.at(rel.peak.x, rel.peak.y, rel.peak.v * rel.HIGH * v.lift), rel.at(low[0], low[1], 0)], up = D.tall ? 34 : 64;
      pins.forEach((p, i) => { const x = canvas.offsetLeft + spots[i][0], y = canvas.offsetTop + spots[i][1]; p.style.transform = i ? `translate(${x}px, ${y + 14}px) translateX(-50%)` : `translate(${x}px, ${y - up}px) translateX(-50%)`; });
    }
    function show(s, { animate, entering, from }) {
      if (run) run.stop(); if (!animate && from === s) return draw();
      if (entering && animate) Object.assign(v, looks[0]);
      const a = { ...v }; run = D.tween(animate ? [0, 2200][s] : 0, t => { for (const k in looks[s]) v[k] = D.mix(a[k], looks[s][k], k === "line" ? D.clamp(t * 3 - 2, 0, 1) : D.ease(t)); draw(); });
    }
    const key = turning(canvas, () => D.step > 0, (dx, dy) => { run.finish(); v.turn = D.clamp(v.turn + dx, -80, 80); v.tilt = D.clamp(v.tilt + dy, 22, 88); draw(); });
    D.scene(7, { steps: 2, ms: [500, 2200], show, draw, finish: () => run && run.finish(), drags: t => t === canvas && D.step > 0, key });
  });

  /* 8. A good and a broken transistor. First only the maps, then the photos come back. */
  D.make(() => {
    const el = $("#s8"), P = D.store.parts, rels = [["transistor_good", ".a", 5], ["transistor_2", ".b", 8]].map(([n, q, i]) => D.relief($(q, el), $$("#s2 .pick img")[i], P[n]));
    let run = null, t = 0, up = 1;
    const draw = () => rels.forEach((r, i) => { Object.assign(r.v, { turn: D.mix(-30, i ? -14 : -14, D.ease(t)), tilt: D.mix(40, 58, D.ease(t)), lift: up, plain: 1 - t, line: D.clamp(t * 3 - 2, 0, 1), size: D.tall ? .76 : .78, x: .5, y: D.mix(.58, .54, t) }); r.draw(); });
    function show(s, { animate, entering, from }) {
      if (run) run.stop(); if (!animate && from === s) return draw();
      const a = entering ? 0 : t; run = D.tween(animate ? 1400 : 0, x => { t = D.mix(a, s, x); up = entering && s === 0 ? D.ease(x) : 1; draw(); });
    }
    D.scene(8, { steps: 2, ms: [1400, 1400], show, draw, finish: () => run && run.finish() });
  });

  D.make(() => D.scene(9, { steps: 2, ms: [500, 1200] }));

  /* 10. The report about depth, and the photo it was made from */
  D.make(() => {
    const el = $("#s10"), canvas = $("canvas", el), lamp = $("input", el), out = $(".gain", el), black = D.store.depth[3];
    let run = null;
    const gain = () => Math.pow(255, lamp.value / 100);
    const draw = () => {
      const { g, w, h } = D.fit(canvas), G = gain(), s = w / black.w; g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
      for (const [x, y, r, gg, b] of black.specks) { g.fillStyle = `rgb(${r * G | 0},${gg * G | 0},${b * G | 0})`; g.fillRect(x * s, y * s, Math.ceil(s), Math.ceil(s)); }
      out.textContent = `×${Math.round(G)}`; lamp.setAttribute("aria-valuetext", `${Math.round(G)} times brighter`);
      el.style.setProperty("--light", +el.dataset.step === 2 ? lamp.value / 100 : 0);
    };
    function show(s, { animate, from }) {
      if (run) run.stop();
      if (!animate && from === s) return draw();
      if (s < 2) { lamp.value = 0; return draw(); }
      run = D.tween(animate ? 2600 : 0, t => { lamp.value = 100 * D.ease(t); draw(); });
    }
    lamp.oninput = () => { if (run) run.stop(); run = null; draw(); };
    D.scene(10, { steps: 3, ms: [900, 1100, 3300], show, draw, finish: () => run && run.finish() });
  });
  /* 11. One pixel goes through our line, and through the fixed one */
  D.make(() => {
    const el = $("#s11"), slider = $("input", el), chips = $$(".chip", el);
    const set = () => {
      const x = +slider.value / 100, v = [x, Math.floor(x), Math.round(x * 255)], grey = [Math.round(x * 255), Math.floor(x), Math.round(x * 255)];
      chips.forEach((c, i) => { $("i", c).style.background = `rgb(${grey[i]},${grey[i]},${grey[i]})`; $("b", c).textContent = i ? v[i] : x.toFixed(2); });
      slider.setAttribute("aria-valuetext", `${x.toFixed(2)} in the file, ${v[1]} after our line, ${v[2]} after the fix`);
    };
    slider.oninput = set; set();
    D.scene(11, { steps: 2, ms: [300, 300] });
  });
  D.make(() => D.scene(12, { steps: 2, ms: [800, 300] }));

  D.make(() => D.scenes.sort((a, b) => a.id - b.id));
  D.start();
})();
