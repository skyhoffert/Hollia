/* Secure the Seed Bags (world game "seeds"): the hold got thrown around. Stack the seed sacks on
   the pallet so they survive the storm.

   The goal: secure. The pallet only has a short lip (about half a sack high) and there are more
   sacks than fit in one layer, so most of them sit on other sacks: how they're stacked matters.
   When time runs out the storm hits (one big lurch, seeded side), the sacks settle for the
   world's `settle` seconds, then every sack still on the pallet counts, at any height. Sacks that
   slid off don't (DM 2026-12-02: no "turned over" rule, round sacks roll and that read as a fault).

   Sacks come mixed (seeded, the same for everyone): regular lumpy ones, long ones, round ones
   that roll, and small heavy ones.

   Placing: the next sack is in your hand and follows the mouse (it touches nothing while held).
   A ghost shows where it lands if dropped straight down from there; click to set it down there.
   Scroll wheel or Q / E turns it. It won't wait: after `hold` seconds it drops by itself where
   the ghost is (a ring round it counts down). Real physics (Matter.js) once it's down: sacks
   slide, settle and tip, and the ship lurches every few seconds (gravity tilts, the view turns
   with it). The round runs to time even when every sack is down.

   Score: 100 x (sacks secure / all sacks). A sack is secure when its centre is over the pallet
   (between the lips). Sacks outlined red don't count right now.

   Settings (world games[seeds].practice / .real): bags, lumpy (0 round, 1 lumpy), lurch (how hard
   the ship lurches, and the storm), hold (seconds a sack waits in hand before it drops itself).
   Sounds by name: "thud" (a sack lands). */

MG.register("seeds", {
  create(ctx) {
    const { W, H, rng, motion, input, set } = ctx;
    const { Engine, Bodies, Body, Composite, Events, Query } = Matter;
    const N = set.bags ?? 20, LUMPY = set.lumpy ?? 1, LURCH = set.lurch ?? 1, HOLD = set.hold ?? 3, TAU = Math.PI * 2;
    const FLOOR = 540, WL = 230, WR = 730, LIP = 28, LW = 16; // the pallet (between the lips), world coordinates
    const TOP = 40; // sacks are let down from here
    const STORM = rng() < 0.5 ? -1 : 1;

    // Each sack's shape (convex hull of a lumpy outline, so the physics stays simple and stable).
    function hull(pts) {
      pts = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
      const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x), lo = [], up = [];
      for (const p of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of pts.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
      return lo.slice(0, -1).concat(up.slice(0, -1));
    }
    // Kinds: size range, how lumpy, physics (rolls: low friction), and look.
    const KINDS = {
      sack:  { w: [74, 96], h: [46, 60], lump: 1, opt: { friction: 0.8, frictionStatic: 1, density: 0.0015 }, rgb: [186, 156, 104] },
      long:  { w: [130, 150], h: [36, 44], lump: 0.6, opt: { friction: 0.8, frictionStatic: 1, density: 0.0015 }, rgb: [176, 150, 98] },
      round: { w: [54, 62], h: [54, 62], lump: 0.15, opt: { friction: 0.25, frictionStatic: 0.35, density: 0.0015 }, rgb: [150, 122, 82] },
      heavy: { w: [54, 62], h: [36, 44], lump: 0.5, opt: { friction: 0.9, frictionStatic: 1.1, density: 0.0045 }, rgb: [132, 128, 116] },
    };
    const shapes = Array.from({ length: N }, () => {
      const r = rng(), kind = r < 0.5 ? "sack" : r < 0.7 ? "long" : r < 0.85 ? "round" : "heavy", K = KINDS[kind];
      const w = rng.range(...K.w), h = rng.range(...K.h), pts = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU, k = 1 + LUMPY * K.lump * rng.range(-0.2, 0.2);
        pts.push({ x: (Math.cos(a) * w * k) / 2, y: (Math.sin(a) * h * k) / 2 + (kind !== "round" && Math.sin(a) > 0 ? 3 : 0) }); // a flatter, fuller bottom
      }
      return { kind, pts: hull(pts), tint: rng.range(-12, 12), w };
    });

    /* ---------- the world ---------- */
    const engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
    engine.gravity.scale = 0.0012;
    const wall = (x, y, w, h) => Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.8 });
    const statics = [
      wall(W / 2, FLOOR + 30, W + 200, 60),                                   // the hold's floor (the pallet and beyond)
      wall(WL - LW / 2, FLOOR - LIP / 2, LW, LIP), wall(WR + LW / 2, FLOOR - LIP / 2, LW, LIP), // the pallet's lips
      wall(-30, H / 2, 60, H * 2), wall(W + 30, H / 2, 60, H * 2),           // the ship's sides
    ];
    Composite.add(engine.world, statics);
    const bags = []; // { body, shape, landed }
    let cur = null, next = 0, nextAt = 0.3, m = motion(0), tilt = 0, acc = 0, stormAt = null, now = 0, ghost = null;

    Events.on(engine, "collisionStart", (e) => {
      for (const p of e.pairs) for (const b of [p.bodyA, p.bodyB]) {
        const s = bags.find((s) => s.body === b.parent);
        if (s && !s.landed) { s.landed = true; ctx.sound("thud"); }
      }
    });

    // The sack in hand: a body kept out of the world (it only measures where it would land).
    function spawn() {
      const shape = shapes[next++];
      const body = Bodies.fromVertices(W / 2, TOP, [shape.pts.map((p) => ({ ...p }))], { ...KINDS[shape.kind].opt, restitution: 0.05, slop: 0.03 });
      cur = { body, shape, born: now, at: { x: W / 2, y: TOP } };
    }
    const solid = () => statics.concat(bags.map((b) => b.body));
    // Where the sack in hand lands if let down straight from the top at x: its y, or null (no room).
    function landing(x) {
      const b = cur.body, all = solid();
      const at = (y) => { Body.setPosition(b, { x, y }); return Query.collides(b, all).length > 0; };
      if (at(TOP)) return null;
      let y = TOP;
      while (y < FLOOR && !at(y + 6)) y += 6;
      while (y < FLOOR && !at(y + 1)) y += 1;
      return y;
    }
    function place() {
      if (!cur) return;
      if (!ghost) { cur = null; nextAt = now + 0.25; return; } // no room anywhere under it: lost
      const b = cur.body;
      Body.setPosition(b, ghost); Body.setVelocity(b, { x: 0, y: 0 }); Body.setAngularVelocity(b, 0);
      Composite.add(engine.world, b);
      bags.push({ body: b, shape: cur.shape });
      cur = null; ghost = null; nextAt = now + 0.25;
    }
    const turn = (d) => cur && Body.setAngle(cur.body, cur.body.angle + d * 0.2);

    // Secure: over the pallet (between the lips), at any height.
    const secure = (s) => { const p = s.body.position; return p.x > WL && p.x < WR && p.y < FLOOR; };
    const counted = () => bags.filter(secure).length;

    const lamp = MG.swing();
    // The hold is drawn turned with the ship: turn the mouse back into its coordinates.
    const toWorld = (p) => {
      const c = Math.cos(-tilt), sn = Math.sin(-tilt), x = p.x - W / 2, y = p.y - FLOOR;
      return { x: W / 2 + x * c - y * sn, y: FLOOR + x * sn + y * c };
    };
    function step(dt, t) {
      tilt = (m.roll * 1.2 + m.dir * m.lurch * 0.3) * LURCH;
      if (stormAt != null) { const k = (t - stormAt) / 1.6; if (k < 1) tilt += STORM * 0.45 * LURCH * Math.sin(Math.PI * k); }
      engine.gravity.x = Math.sin(tilt); engine.gravity.y = Math.cos(tilt);
      acc += dt;
      while (acc >= 1 / 120) { acc -= 1 / 120; Engine.update(engine, 1000 / 120); }
    }

    /* ---------- art ---------- */
    const art = MG.rng(ctx.seed ^ 0x2545f491);
    const backdrop = document.createElement("canvas");
    backdrop.width = W + 200; backdrop.height = H + 200;
    {
      const g = backdrop.getContext("2d");
      for (let x = 0, i = 0; x < W + 200; x += 52, i++) { // the hold's back wall: upright boards
        g.fillStyle = i % 2 ? "#3c2a1b" : "#43301f"; g.fillRect(x, 0, 52, H + 200);
        g.fillStyle = "rgba(0, 0, 0, .35)"; g.fillRect(x, 0, 2, H + 200);
        g.strokeStyle = "rgba(20, 10, 4, .3)"; g.lineWidth = 1;
        for (let k = 0; k < 2; k++) { const gx = x + 14 + k * 20 + art.range(-3, 3); g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx + art.range(-4, 4), H + 200); g.stroke(); }
      }
      g.fillStyle = "#2b1d12"; for (const y of [140, 380]) g.fillRect(0, y, W + 200, 22); // cross beams
    }
    const outline = (g, v) => { // round the corners: curve through the midpoints
      g.beginPath();
      for (let i = 0; i <= v.length; i++) {
        const a = v[i % v.length], b = v[(i + 1) % v.length], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        i ? g.quadraticCurveTo(a.x, a.y, mx, my) : g.moveTo(mx, my);
      }
      g.closePath();
    };
    function sack(g, body, shape, { alpha = 1, bad = false } = {}) {
      const v = body.vertices, c = shape.tint, [r, gr, b] = KINDS[shape.kind].rgb;
      g.save(); g.globalAlpha = alpha;
      outline(g, v);
      g.fillStyle = `rgb(${r + c | 0}, ${gr + c | 0}, ${b + c | 0})`; g.fill();
      g.strokeStyle = bad ? "#ff6b6b" : "#5e4628"; g.lineWidth = bad ? 3 : 2; g.stroke();
      const p = body.position, hw = shape.w / 2;
      g.translate(p.x, p.y); g.rotate(body.angle);
      if (shape.kind === "round") { // a drawstring pouch: lines from the top knot
        g.strokeStyle = "rgba(70, 50, 26, .5)"; g.lineWidth = 1.5;
        for (const k of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(0, -hw + 6); g.quadraticCurveTo(k * hw, 0, k * hw * 0.8, hw * 0.8); g.stroke(); }
        g.fillStyle = "#6e5232"; g.beginPath(); g.arc(0, -hw + 5, 4, 0, TAU); g.fill();
      } else if (shape.kind === "heavy") { // stone seed: dense, bound with cord
        g.fillStyle = "rgba(40, 36, 30, .35)"; g.fillRect(-hw * 0.7, -6, hw * 1.4, 12);
        g.strokeStyle = "#4a3a24"; g.lineWidth = 2;
        for (const x of [-hw * 0.45, hw * 0.45]) { g.beginPath(); g.moveTo(x, -20); g.lineTo(x, 20); g.stroke(); }
      } else {
        g.strokeStyle = "rgba(90, 64, 34, .5)"; g.setLineDash([4, 4]); g.lineWidth = 1.5; // the seam
        g.beginPath(); g.moveTo(-hw * 0.55, 4); g.quadraticCurveTo(0, 10, hw * 0.55, 4); g.stroke(); g.setLineDash([]);
        g.fillStyle = "rgba(90, 64, 34, .35)"; g.fillRect(-12, -7, 24, 10); // the farm's stamp
        g.fillStyle = "#8a6a3c"; g.beginPath(); g.ellipse(shape.kind === "long" ? -hw + 8 : 0, shape.kind === "long" ? 0 : -19, 6, 4.5, 0, 0, TAU); g.fill(); // the tied neck
      }
      g.restore();
    }

    return {
      update(dt, t) {
        now = t; m = motion(t);
        for (const e of input.take()) {
          if (e.type === "down" && e.button === 0) place();
          else if (e.type === "wheel") turn(e.dy);
          else if (e.type === "key" && (e.key === "q" || e.key === "e")) turn(e.key === "q" ? -1 : 1);
        }
        if (!cur && next < N && t >= nextAt && stormAt == null) spawn();
        step(dt, t);
        if (cur) {
          const ms = toWorld(input), x = Math.max(50, Math.min(W - 50, ms.x)), y = landing(x);
          ghost = y == null ? null : { x, y };
          cur.at = { x, y: Math.min(ms.y, y ?? ms.y) }; // drawn in hand at the mouse, never below where it lands
          if (t - cur.born >= HOLD) place(); // it won't wait
        }
        lamp.step(dt, -tilt * 1.4 + 0.05 * Math.sin(t * 1.3));
        ctx.canvas.style.cursor = cur ? (ghost ? "pointer" : "not-allowed") : "default";
      },
      end(t) { // the storm check
        cur = null; ghost = null;
        stormAt = t;
      },

      draw(g, t) {
        g.fillStyle = "#1c140d"; g.fillRect(0, 0, W, H);
        g.save();
        g.translate(W / 2, FLOOR); g.rotate(tilt); g.translate(-W / 2, -FLOOR);
        g.drawImage(backdrop, -100, -100);
        // The hold's floor, the pallet and its lips.
        g.fillStyle = "#3e2b1b"; g.fillRect(-100, FLOOR, W + 200, 200);
        g.fillStyle = "rgba(0, 0, 0, .3)"; for (let x = -100; x < W + 100; x += 70) g.fillRect(x, FLOOR, 2, 200);
        g.fillStyle = "#7a5a38"; g.fillRect(WL - LW, FLOOR, WR - WL + 2 * LW, 10);
        g.fillStyle = "rgba(0, 0, 0, .25)"; for (let x = WL; x < WR; x += 50) g.fillRect(x, FLOOR, 2, 10);
        for (const x of [WL - LW, WR]) {
          g.fillStyle = "#6a4a2c"; g.fillRect(x, FLOOR - LIP, LW, LIP);
          g.fillStyle = "#2a2a2e"; g.beginPath(); g.arc(x + LW / 2, FLOOR - LIP / 2, 3, 0, TAU); g.fill();
        }
        g.fillStyle = "rgba(246, 194, 122, .06)"; g.fillRect(WL, 40, WR - WL, FLOOR - 40); // over the pallet: counts
        g.setLineDash([8, 8]); g.strokeStyle = "rgba(246, 194, 122, .25)"; g.lineWidth = 2;
        for (const x of [WL, WR]) { g.beginPath(); g.moveTo(x, FLOOR - LIP); g.lineTo(x, 60); g.stroke(); }
        g.setLineDash([]);
        for (const s of bags) sack(g, s.body, s.shape, { bad: !secure(s) });
        if (cur) {
          const b = cur.body;
          if (ghost) { // where it lands: a pale ghost
            Body.setPosition(b, ghost); sack(g, b, cur.shape, { alpha: 0.35 });
            g.strokeStyle = "rgba(246, 194, 122, .5)"; g.lineWidth = 2; outline(g, b.vertices); g.stroke();
          }
          Body.setPosition(b, cur.at);
          if (ghost && ghost.y - cur.at.y > 30) {
            g.setLineDash([4, 6]); g.strokeStyle = "rgba(255, 255, 255, .2)"; g.lineWidth = 1;
            g.beginPath(); g.moveTo(cur.at.x, cur.at.y + 20); g.lineTo(ghost.x, ghost.y - 20); g.stroke(); g.setLineDash([]);
          }
          sack(g, b, cur.shape, { alpha: ghost ? 0.9 : 0.5 });
          // It won't wait: a ring counting down.
          const left = Math.max(0, 1 - (t - cur.born) / HOLD);
          g.strokeStyle = left > 0.34 ? "rgba(246, 194, 122, .9)" : "#ff6b6b"; g.lineWidth = 4;
          g.beginPath(); g.arc(cur.at.x, cur.at.y, cur.shape.w / 2 + 14, -Math.PI / 2, -Math.PI / 2 + TAU * left); g.stroke();
        }
        g.restore();
        MG.lantern(g, W / 2 + 60, lamp.a);
        // The goal, always in view.
        g.fillStyle = "rgba(10, 8, 18, .55)"; g.fillRect(0, 8, W, 26);
        g.font = "14px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#f4ead2";
        g.fillText("Goal: stack the sacks on the pallet. When time runs out the storm hits: sacks still on it count.", W / 2, 21);
        const banner = (text) => {
          g.fillStyle = "rgba(10, 8, 18, .55)"; g.fillRect(0, 70, W, 50);
          g.fillStyle = "#f6c27a"; g.font = "600 28px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(text, W / 2, 95);
        };
        if (stormAt != null && t - stormAt < 1.6) banner("The storm hits!");
        else if (stormAt == null && next >= N && !cur) banner("All sacks down: brace for the storm!");
        g.fillStyle = "rgba(10, 8, 18, .6)"; g.fillRect(0, H - 34, W, 34);
        g.font = "15px system-ui, sans-serif"; g.textBaseline = "middle"; g.fillStyle = "#f4ead2";
        g.textAlign = "left"; g.fillText(`Sacks left: ${N - next + (cur ? 1 : 0)}`, 16, H - 17);
        g.textAlign = "right"; g.fillText(`Secure: ${counted()}/${N}`, W - 16, H - 17);
        g.textAlign = "center"; g.fillStyle = "#b9ad95";
        g.fillText("Aim with the mouse · click: set it down at the ghost · wheel or Q/E: turn", W / 2, H - 17);
      },

      score() { return (100 * counted()) / N; },
    };
  },
});
