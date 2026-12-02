/* Raise the Mast (world game "mast"): the mast snapped at the base. Rebuild it with a crane: a
   mast section hangs on a rope from a trolley on the crane's boom, turned at a random angle.
   New sections wait on a timber pile on the deck at the left: run the trolley back over the pile
   to hook the next one, and the rope reels it up.
   Hold Q / E (or A / D, or the arrow keys) to run the trolley left / right. It rolls freely on
   the boom: the ship's roll and the wind push it too, so keep correcting. The section swings on
   its rope as the trolley moves, and with the roll and the gusts. Drag left / right (anywhere) or
   the scroll wheel turns the section. Hold Space to lower it: it lets go the moment it touches the stack, the stump or the deck, with
   the swing it had. Sections land with real physics (Matter.js): overhang too far and it
   topples. A collapse doesn't end the round: keep building on what's left. Between sections the
   boom rises to clear the highest section anywhere (on the tower or fallen elsewhere).

   The deck's roll tilts gravity (and the view turns with it), so the tower leans as the ship
   rolls; lurches give it a shove. Gusts (for real) push the tower, harder the higher it is, and
   swing the hanging section. After time's up the tower settles for the world's `settle` seconds,
   then counts.

   Score: the height of the tower still standing on the stump (sections touching it, in a chain),
   as a % of the target height (target sections x one section's height).

   Settings (world games[mast].practice / .real): width (section width, 1 = 62 px), swing (how
   freely the hanging section swings: higher = less damping), roll (how much the deck rolls),
   gusts (how hard the wind gusts: 0 none, 1 the for-real wind; true = 1), target (sections), start (each section turns up at a random angle, up to
   this many degrees either way). Sounds by name: "thunk" (a section lands), "crash" (one falls
   into the sea). */

MG.register("mast", {
  create(ctx) {
    const { W, H, rng, motion, input, set } = ctx;
    const { Engine, Bodies, Body, Composite, Events, Query } = Matter;
    const SW = 62 * (set.width ?? 1), SH = 46, TARGET = (set.target ?? 10) * SH;
    const SWING = set.swing ?? 1, ROLL = set.roll ?? 1, TAU = Math.PI * 2;
    const GUST = set.gusts === true ? 1 : Number(set.gusts) || 0;
    const DY = 520, ST = DY - 70, CX = W / 2; // deck top, stump top, centre line (world coordinates)
    const G = 1200, L0 = 110, LOWER = 170, DAMP = 0.8 / SWING; // gravity (px/s^2, as Matter's), rope, lowering speed
    const BOOM = { l: CX - 330, r: CX + 300 }, TROLLEY = { l: CX - 280, r: CX + 280 };
    const PILE = { x: CX - 255, reach: 28 }, REEL = 520; // where new sections wait; reel-up speed (px/s)
    const gusts = [];
    if (GUST) for (let t = rng.range(5, 8); t < 600; t += rng.range(5, 9)) gusts.push({ t, dir: rng() < 0.5 ? -1 : 1, dur: rng.range(1, 1.6) });
    const grains = Array.from({ length: 64 }, () => rng()); // each section's look
    const sr = MG.rng(ctx.seed ^ 0x7f4a7c15); // starting angles (own generator: the layout above doesn't shift)
    const starts = Array.from({ length: 64 }, () => (sr.range(-1, 1) * (set.start ?? 0) * Math.PI) / 180);

    /* ---------- the world ---------- */
    const engine = Engine.create({ positionIterations: 12, velocityIterations: 10 });
    engine.gravity.scale = 0.0012;
    const deck = Bodies.rectangle(CX, DY + 40, 880, 80, { isStatic: true, friction: 1 });
    const stump = Bodies.rectangle(CX, DY - 35, SW + 14, 70, { isStatic: true, friction: 1 });
    Composite.add(engine.world, [deck, stump]);
    const sections = []; // { body, look, born }
    let held = null, drag = null, drive = 0, nextAt = 0, made = 0, lost = 0, m = motion(0), tilt = 0, gust = 0, camY = 0, acc = 0;
    let height = 0, top = ST, now = 0, ended = false;
    // The crane: trolley x / speed; the boom's height; rope length and swing.
    let tx = PILE.x, tv = 0, boomY = ST - 240, boomTo = boomY;
    let L = L0, phi = 0, dphi = 0, lowering = false;
    const probe = Bodies.rectangle(0, 0, SW, SH, { isStatic: true, isSensor: true }); // the hanging section's outline (not in the world)

    // Thunk when a section first lands on something.
    Events.on(engine, "collisionStart", (e) => {
      for (const p of e.pairs) for (const b of [p.bodyA, p.bodyB]) {
        const s = sections.find((s) => s.body === b);
        if (s && !s.landed) { s.landed = true; ctx.sound("thunk"); }
      }
    });

    // The tower: sections joined to the stump through touching sections.
    function measure() {
      const near = new Map();
      for (const p of engine.pairs.list) {
        if (!p.isActive) continue;
        const a = p.bodyA.parent, b = p.bodyB.parent;
        (near.get(a) || near.set(a, []).get(a)).push(b);
        (near.get(b) || near.set(b, []).get(b)).push(a);
      }
      const seen = new Set([stump]), todo = [stump];
      let t = ST;
      while (todo.length) for (const b of near.get(todo.pop()) || []) {
        if (b.isStatic || seen.has(b)) continue;
        seen.add(b); todo.push(b);
        t = Math.min(t, b.bounds.min.y);
      }
      top = t; height = ST - t;
    }

    const hang = () => ({ x: tx + L * Math.sin(phi), y: boomY + L * Math.cos(phi) });

    // Hook the next section off the pile (the trolley is over it): the rope reels it up to L0.
    function spawn() {
      made++;
      held = { look: made, a: starts[made % starts.length], reeling: true };
      L = Math.max(L0, DY - 30 - boomY); phi = tilt; dphi = 0;
    }
    const ready = () => held == null && now >= nextAt && !ended;
    // Is the hanging section touching anything?
    function touching() {
      Body.setPosition(probe, hang()); Body.setAngle(probe, held.a);
      return Query.collides(probe, [deck, stump, ...sections.map((s) => s.body)]).length > 0;
    }
    // Back it up out of the overlap and let go, keeping its motion.
    function release(ldot) {
      for (let k = 0; k < 40 && touching(); k++) L -= 1;
      const p = hang();
      const vx = tv + ldot * Math.sin(phi) + L * dphi * Math.cos(phi), vy = ldot * Math.cos(phi) - L * dphi * Math.sin(phi);
      const b = Bodies.rectangle(p.x, p.y, SW, SH, { friction: 0.9, frictionStatic: 1.2, restitution: 0, density: 0.002, slop: 0.02 });
      Body.setAngle(b, held.a);
      Body.setVelocity(b, { x: vx / 60, y: vy / 60 }); // Matter: px per 1/60 s
      Composite.add(engine.world, b);
      sections.push({ body: b, look: held.look });
      held = null; nextAt = now + 0.8;
    }

    // One 1/120 s step of the crane: the trolley rolls on the boom, driven by the keys (drive -1 /
    // 0 / 1), slowed by friction, and pushed downhill by the ship's tilt and along by the wind;
    // the section swings as a pendulum from it; Space pays out rope.
    const DRIVE = 900, FRICTION = 3, DOWNHILL = 2, WIND = 1.5; // px/s^2; 1/s; x gravity's pull along the boom; x the gust's push
    function crane(h) {
      const ta = DRIVE * drive - FRICTION * tv + DOWNHILL * G * Math.sin(tilt) + WIND * GUST * gust * 0.12 * G;
      tv += ta * h; tx += tv * h;
      if (tx < TROLLEY.l || tx > TROLLEY.r) { tx = Math.max(TROLLEY.l, Math.min(TROLLEY.r, tx)); tv = 0; }
      if (!held) return;
      if (held.reeling && L <= L0) { held.reeling = false; L = L0; }
      const ldot = held.reeling ? -REEL : lowering ? LOWER : 0;
      L += ldot * h;
      const push = GUST * gust * 0.12 * G; // a gust shoves the section sideways
      const dd = (-G * Math.sin(phi - tilt) - ta * Math.cos(phi) + push * Math.cos(phi)) / L - ((2 * ldot) / L + DAMP) * dphi;
      dphi += dd * h; phi += dphi * h;
      if (ldot > 0 && touching()) release(ldot);
    }

    function step(dt, t) {
      // Roll and lurch tilt gravity; a gust pushes, more the higher up.
      tilt = ROLL * (m.roll + m.dir * m.lurch * 0.04);
      engine.gravity.x = Math.sin(tilt); engine.gravity.y = Math.cos(tilt);
      gust = 0;
      for (const G of gusts) if (t >= G.t && t < G.t + G.dur) gust = G.dir * Math.sin((Math.PI * (t - G.t)) / G.dur);
      acc += dt;
      while (acc >= 1 / 120) {
        acc -= 1 / 120;
        crane(1 / 120);
        if (gust) for (const s of sections) {
          const b = s.body, up = Math.max(0, ST - b.position.y) / 400;
          Body.applyForce(b, b.position, { x: GUST * gust * 0.12 * engine.gravity.scale * b.mass * up, y: 0 });
        }
        Engine.update(engine, 1000 / 120);
      }
      for (let i = sections.length - 1; i >= 0; i--) if (sections[i].body.position.y > DY + 400) { // into the sea
        Composite.remove(engine.world, sections[i].body); sections.splice(i, 1); lost++; ctx.sound("crash");
      }
      measure();
    }

    /* ---------- art ---------- */
    function timber(g, look, w, h) {
      const k = grains[look % grains.length];
      const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0);
      gr.addColorStop(0, "#7a5530"); gr.addColorStop(0.45, "#a67845"); gr.addColorStop(1, "#6e4a29");
      g.fillStyle = gr; g.fillRect(-w / 2, -h / 2, w, h);
      g.strokeStyle = "rgba(60, 34, 14, .45)"; g.lineWidth = 1;
      for (let i = 1; i < 4; i++) { const x = -w / 2 + (w * i) / 4 + (k - 0.5) * 6; g.beginPath(); g.moveTo(x, -h / 2); g.quadraticCurveTo(x + (k - 0.5) * 10, 0, x, h / 2); g.stroke(); }
      g.fillStyle = "#3d3a36"; g.fillRect(-w / 2, -h / 2, w, 5); g.fillRect(-w / 2, h / 2 - 5, w, 5); // iron bands
      g.strokeStyle = "#3a2410"; g.lineWidth = 2; g.strokeRect(-w / 2, -h / 2, w, h);
    }
    function sky(g, t) {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, "#38414d"); gr.addColorStop(1, "#59626a");
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(200, 210, 220, .07)";
      for (let i = 0; i < 4; i++) { const x = ((i * 300 + t * (30 + i * 12)) % (W + 400)) - 200; g.beginPath(); g.ellipse(x, 70 + i * 90, 200, 30, 0, 0, TAU); g.fill(); }
    }

    return {
      update(dt, t) {
        now = t; m = motion(t);
        if (ready() && Math.abs(tx - PILE.x) < PILE.reach) spawn();
        for (const e of input.take()) {
          if (e.type === "down" && e.button === 0) drag = { x: e.x, a: held?.a, look: held?.look };
          else if (e.type === "up" && e.button === 0) drag = null;
          else if (e.type === "wheel" && held) held.a += e.dy * 0.1;
        }
        // Drag left / right turns the section (from where the drag started; a new section starts over).
        if (drag && held) {
          if (drag.look !== held.look) drag = { x: input.x, a: held.a, look: held.look };
          held.a = drag.a + (input.x - drag.x) * 0.01;
        }
        const k = input.keys;
        drive = ended ? 0 : (k.has("e") || k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("q") || k.has("a") || k.has("arrowleft") ? 1 : 0);
        lowering = !!held && !held.reeling && input.keys.has(" ") && !ended;
        boomY += (boomTo - boomY) * Math.min(1, dt * 3);
        step(dt, t);
        // The highest section anywhere (on the tower or not): the boom clears it, the view keeps it in.
        const high = sections.reduce((y, s) => Math.min(y, s.body.bounds.min.y), ST);
        if (!held) boomTo = high - 240; // between sections the boom rises to clear it
        const want = Math.min(0, high - 330);
        camY += (want - camY) * Math.min(1, dt * 2.5);
        ctx.canvas.style.cursor = drag ? "ew-resize" : "default";
      },
      end() { ended = true; held = null; drag = null; drive = 0; lowering = false; },

      draw(g, t) {
        sky(g, t);
        g.save();
        g.translate(CX, DY - camY); g.rotate(tilt); g.translate(-CX, -DY);
        // The sea and the far horizon, under and beyond the deck.
        g.fillStyle = "#24414c"; g.fillRect(-300, DY - 30 + 40 * Math.sin(t * 0.7), W + 600, 900);
        g.fillStyle = "#1a2f38"; g.fillRect(-300, DY + 90, W + 600, 900);
        // Deck and rail.
        g.fillStyle = "#5a3f27"; g.fillRect(CX - 440, DY, 880, 80);
        g.strokeStyle = "rgba(0, 0, 0, .3)"; g.lineWidth = 2;
        for (let x = CX - 440; x < CX + 440; x += 55) { g.beginPath(); g.moveTo(x, DY); g.lineTo(x, DY + 80); g.stroke(); }
        g.fillStyle = "#3f2b1a"; g.fillRect(CX - 446, DY - 26, 12, 26); g.fillRect(CX + 434, DY - 26, 12, 26); g.fillRect(CX - 446, DY - 30, 892, 7);
        // The stump: the old mast, snapped.
        g.fillStyle = "#4d3420"; g.fillRect(CX - (SW + 14) / 2, ST, SW + 14, 70);
        g.fillStyle = "#c49660"; g.beginPath(); g.moveTo(CX - (SW + 14) / 2, ST);
        for (let i = 0; i <= 6; i++) g.lineTo(CX - (SW + 14) / 2 + ((SW + 14) * i) / 6, ST + (i % 2 ? 9 : 2));
        g.lineTo(CX + (SW + 14) / 2, ST); g.closePath(); g.fill();
        // Target height.
        const ty = ST - TARGET;
        g.setLineDash([10, 8]); g.strokeStyle = "rgba(246, 194, 122, .7)"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(CX - 300, ty); g.lineTo(CX + 300, ty); g.stroke(); g.setLineDash([]);
        g.fillStyle = "#f6c27a"; g.font = "14px system-ui, sans-serif"; g.textAlign = "left"; g.textBaseline = "bottom";
        g.fillText("Target", CX + 306, ty + 6);
        // Sections.
        for (const s of sections) { g.save(); g.translate(s.body.position.x, s.body.position.y); g.rotate(s.body.angle); timber(g, s.look, SW, SH); g.restore(); }
        // The pile of new sections, lying on the deck by the crane.
        for (let i = 0; i < 3; i++) {
          g.save(); g.translate(PILE.x + (i - 1) * 8, DY - 12 - i * 18); g.rotate(Math.PI / 2);
          timber(g, made + 1 + i, 22, 84); g.restore();
        }
        // The crane: post from the deck, the boom, the trolley, the rope and the hanging section.
        g.fillStyle = "#3a2716"; g.fillRect(BOOM.l - 10, boomY - 10, 20, DY - boomY + 10);
        g.fillRect(BOOM.l - 10, boomY - 10, BOOM.r - BOOM.l + 10, 16);
        g.strokeStyle = "#3a2716"; g.lineWidth = 5; g.beginPath(); g.moveTo(BOOM.l, boomY + 70); g.lineTo(BOOM.l + 70, boomY + 6); g.stroke(); // brace
        g.fillStyle = "#2a2420"; g.fillRect(tx - 16, boomY - 4, 32, 14);
        g.fillStyle = "#6f757c"; for (const k of [-9, 9]) { g.beginPath(); g.arc(tx + k, boomY - 4, 4, 0, TAU); g.fill(); }
        if (held) {
          const p = hang();
          g.strokeStyle = "#cdb88a"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(tx, boomY + 10); g.lineTo(p.x, p.y); g.stroke();
          g.setLineDash([4, 6]); g.strokeStyle = "rgba(255, 255, 255, .18)"; g.lineWidth = 1; // straight down from it
          g.beginPath(); g.moveTo(p.x, p.y + SH / 2); g.lineTo(p.x, DY); g.stroke(); g.setLineDash([]);
          g.save(); g.translate(p.x, p.y); g.rotate(held.a); timber(g, held.look, SW, SH); g.restore();
          g.fillStyle = "#2a2a2e"; g.beginPath(); g.arc(p.x, p.y, 5, 0, TAU); g.fill(); // the hook
        } else if (!ended) {
          g.strokeStyle = "#cdb88a"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(tx, boomY + 10); g.lineTo(tx, boomY + 50); g.stroke();
          if (ready()) { // go back for the next one: a marker over the pile, at the boom
            const k = 0.5 + 0.5 * Math.sin(t * 6), y = boomY + 36 + 6 * k;
            g.fillStyle = `rgba(246, 194, 122, ${0.6 + 0.4 * k})`;
            g.beginPath(); g.moveTo(PILE.x - 14, y); g.lineTo(PILE.x + 14, y); g.lineTo(PILE.x, y + 18); g.closePath(); g.fill();
            g.font = "14px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "top";
            g.fillText("Next section", PILE.x, y + 22);
          }
        }
        g.restore();
        if (gust) { // wind streaks
          g.strokeStyle = `rgba(230, 236, 240, ${0.35 * Math.abs(gust)})`; g.lineWidth = 2;
          for (let i = 0; i < 14; i++) {
            const y = 40 + ((i * 97) % 420), x = (((i * 211 + t * 900 * Math.sign(gust)) % (W + 200)) + W + 200) % (W + 200) - 100;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x - 70 * Math.sign(gust), y); g.stroke();
          }
        }
        g.fillStyle = "rgba(10, 8, 18, .6)"; g.fillRect(0, H - 34, W, 34);
        g.font = "15px system-ui, sans-serif"; g.textBaseline = "middle"; g.fillStyle = "#f4ead2";
        g.textAlign = "left"; g.fillText(`Height: ${Math.floor((100 * height) / TARGET)}%`, 16, H - 17);
        g.textAlign = "right"; g.fillText(`Lost overboard: ${lost}`, W - 16, H - 17);
        g.textAlign = "center"; g.fillStyle = "#b9ad95";
        g.fillText("Q/E: move the crane (back left for a new section) · drag or wheel: turn · hold Space: lower", W / 2, H - 17);
      },

      score() { return (100 * Math.min(height, TARGET)) / TARGET; },
    };
  },
});
