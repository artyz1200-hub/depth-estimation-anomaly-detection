/* The deck: data, scenes, steps, keys, notes, print. Plain scripts, so it also works from file://. */
(function () {
  "use strict";
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const store = {}, scenes = [], makers = [], still = matchMedia("(prefers-reduced-motion: reduce)");
  let at = -1, step = 0, until = 0, timers = [];

  const D = window.DECK = {
    $, $$, scenes, store, scale: 1,
    data(name, v) { store[name] = v; },
    make(f) { makers.push(f); },
    get at() { return at; }, get step() { return step; },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), mix: (a, b, t) => a + (b - a) * t,
    ease: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,

    /* A running animation. finish() jumps to its end. */
    tween(ms, draw, done) {
      const t0 = performance.now(); let raf = 0, over = false;
      const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); draw(1); done && done(); };
      const tick = () => { if (over) return; const t = (performance.now() - t0) / ms; if (t >= 1) return end(); draw(Math.max(0, t)); raf = requestAnimationFrame(tick); };
      ms <= 0 ? end() : tick();
      return { finish: end, stop() { over = true; cancelAnimationFrame(raf); } };
    },
    /* Canvas in CSS pixels of the board, sharp at the real size on the screen */
    fit(c) {
      const w = c.offsetWidth, h = c.offsetHeight, k = D.clamp(D.scale * devicePixelRatio, .5, 2.5), W = Math.round(w * k), H = Math.round(h * k);
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const g = c.getContext("2d"); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
      if (D.printing) { g.fillStyle = "#cdd7d2"; g.fillRect(0, 0, w, h); }        // a PDF shows see-through pictures on white
      return { g, w, h, k };
    },
    get: p => p.split(".").reduce((o, k) => o[k], store.numbers),
    num: (v, f) => ({ int: () => v.toLocaleString("en-US"), "2": () => v.toFixed(2), "%": () => v.toFixed(0) + "%" })[f](),

    /* def: ms per step for CSS motion, show(step, {animate, entering, from}), finish(), leave(), draw(), key(k), drags(target) */
    scene(id, def) { scenes.push(Object.assign({ id, el: $("#s" + id), steps: 1, ms: [], show() {}, finish() {}, leave() {}, draw() {}, drags: () => false }, def)); },
    later(ms, f) { timers.push(setTimeout(f, ms)); },

    go(i, s, animate) {
      if (i < 0 || i >= scenes.length) return;
      const next = scenes[i], old = scenes[at], entering = old !== next, from = entering ? -1 : step;
      animate = !!animate && !still.matches;
      timers.forEach(clearTimeout); timers = [];
      if (old) old.finish();
      if (old && entering) { old.leave(); old.el.classList.remove("on"); }
      at = i; step = s = D.clamp(s, 0, next.steps - 1);
      next.el.classList.toggle("jump", !animate);
      if (animate && entering) { next.el.classList.add("before"); next.el.dataset.step = s; void next.el.offsetWidth; next.el.classList.remove("before"); }
      next.el.dataset.step = s; next.el.classList.add("on");
      until = animate ? performance.now() + (next.ms[s] || 0) : 0;
      next.show(s, { animate, entering, from });
      $$("#ruler a").forEach((a, k) => k === i ? a.setAttribute("aria-current", "step") : a.removeAttribute("aria-current"));
      $("#ruler").style.setProperty("--at", scenes.length > 1 ? (i + (s + 1) / next.steps * .5) / scenes.length : 0);
      const hash = `#${next.id}` + (next.steps > 1 ? `.${s}` : "");
      if (location.hash !== hash) history.replaceState(null, "", hash);
      notes();
    },
    settle() { const c = scenes[at]; until = 0; timers.forEach(clearTimeout); timers = []; c.el.classList.add("jump"); c.finish(); c.show(step, { animate: false, entering: false, from: step }); },
    next() {
      if (performance.now() < until) return D.settle();
      if (step < scenes[at].steps - 1) D.go(at, step + 1, true); else D.go(at + 1, 0, true);
    },
    prev() { if (step > 0) D.go(at, step - 1, true); else if (at > 0) D.go(at - 1, scenes[at - 1].steps - 1, false); },

    fromHash() {
      const m = /^#(\d+)(?:\.(\d+))?$/.exec(location.hash), i = m ? scenes.findIndex(s => s.id === +m[1]) : -1;
      if (i < 0) return D.go(0, 0, true);
      D.go(i, m[2] ? +m[2] : i ? 99 : 0, false);
    },
    resize() {
      const tall = innerHeight > innerWidth && !D.printing, W = tall ? 390 : 1920, H = tall ? 844 : 1080;
      document.body.classList.toggle("tall", tall);
      D.tall = tall; D.scale = D.printing ? 1 : Math.min(innerWidth / W, innerHeight / H);
      document.documentElement.style.setProperty("--k", D.scale);
      scenes.forEach((s, i) => { if (i === at || D.printing) s.draw(); });
    },
    async start() {
      $$("[data-n]").forEach(e => { const [p, f] = e.dataset.n.split("|"); e.textContent = D.num(D.get(p), f); });
      await document.fonts.ready;
      makers.forEach(f => f());
      const ruler = $("#ruler"), all = $("#overview");
      scenes.forEach((s, i) => {
        const name = s.el.getAttribute("aria-label"), a = document.createElement("a"), b = document.createElement("button");
        a.href = "#" + s.id; a.textContent = s.id; a.setAttribute("aria-label", `Scene ${s.id}: ${name}`); a.onclick = e => { e.preventDefault(); D.go(i, 0, true); }; ruler.append(a);
        b.type = "button"; const pic = document.createElement("img"); pic.alt = ""; pic.dataset.src = `img/thumbs/${String(s.id).padStart(2, "0")}.jpg`; b.append(pic, `${s.id}. ${name}`); b.onclick = () => { sheet(); D.go(i, 0, true); }; all.append(b);
      });
      D.resize(); D.fromHash();
      addEventListener("resize", D.resize); addEventListener("hashchange", D.fromHash); addEventListener("keydown", press); pointer(); printing();
      $("#ask").onclick = () => sheet("help"); $("#help").onclick = () => sheet(); $("#credits > button").onclick = $(".open-credits").onclick = () => sheet("credits");
      await Promise.all($$("#deck img").map(i => i.decode().catch(() => {})));
      scenes[at].draw(); D.ready = true;
    }
  };

  function sheet(id) {
    $$(".over").forEach(s => { s.hidden = s.id !== id || !s.hidden; });
    const o = $("#overview"); if (!o.hidden) { $$("img", o).forEach(i => { i.src = i.dataset.src; }); $$("button", o)[at].focus(); }
  }
  function press(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target, is = s => t.matches && t.matches(s), open = $(".over:not([hidden])"), k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === "Escape") { sheet(); t.blur && t.blur(); return; }
    if (k === "o") return sheet("overview");
    if (k === "?") return sheet("help");
    if (k === "c") return sheet("credits");
    if (open) {
      const b = $$("button", open), n = b[b.indexOf(document.activeElement) + ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[k] || 0)];
      if (/^Arrow/.test(k) && n) { e.preventDefault(); n.focus(); }
      return;
    }
    if (is("input[type=range], canvas[tabindex]") && /^(Arrow|Home|End)/.test(k)) { if (is("canvas")) { e.preventDefault(); scenes[at].key && scenes[at].key(k); } return; }
    if (k === " " && is("button, a")) return;
    if (["ArrowRight", "PageDown", " "].includes(k)) { e.preventDefault(); if (!e.repeat) D.next(); }
    else if (["ArrowLeft", "PageUp"].includes(k)) { e.preventDefault(); if (!e.repeat) D.prev(); }
    else if (k === "f") document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
    else if (k === "n") { $("#notes").hidden = !$("#notes").hidden; notes(); }
  }
  /* A click goes on, a drag does not. A swipe changes the scene, except where a drag has its own meaning. */
  function pointer() {
    let p = null;
    addEventListener("pointerdown", e => { p = e.isPrimary && e.button === 0 && !e.target.closest("a, button, input, .over, #notes") ? { x: e.clientX, y: e.clientY, t: e.target } : null; });
    addEventListener("pointercancel", () => { p = null; });
    addEventListener("pointerup", e => {
      setTimeout(() => { const a = document.activeElement; if (a && a.matches("input[type=range], #deck button, canvas")) a.blur(); });   // a clicker must move the talk, not the control
      if (!p || !e.isPrimary) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y, drags = scenes[at].drags(p.t); p = null;
      if (Math.hypot(dx, dy) < 8) return e.clientX < innerWidth * .12 ? D.prev() : D.next();
      if (!drags && e.pointerType === "touch" && Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) dx < 0 ? D.next() : D.prev();
    });
  }
  function notes() {
    const box = $("#notes"); if (box.hidden) return;
    const n = $(".note", scenes[at].el), h = document.createElement("b"), t = document.createElement("p");
    h.textContent = `${at + 1} of ${scenes.length}. About ${n.dataset.sec} s`; t.textContent = n.textContent; box.replaceChildren(h, t);
  }
  function printing() {
    addEventListener("beforeprint", () => {
      scenes[at].finish(); D.printing = true; document.body.classList.add("printing");
      scenes.forEach(s => { s.el.classList.add("jump"); s.el.dataset.step = s.steps - 1; s.show(s.steps - 1, { animate: false, entering: true, from: -1 }); });
      D.resize();
    });
    addEventListener("afterprint", () => { D.printing = false; document.body.classList.remove("printing"); const i = at, s = step; D.resize(); at = -1; scenes.forEach(x => x.el.classList.remove("on")); D.go(i, s, false); });
  }
})();
