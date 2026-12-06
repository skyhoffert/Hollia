/* The pilot, at the helm: hold the wheel where the navigator calls it. The sea shoves it and a slow
   current pulls it one way, then another, so it wanders if left alone (never stuck hard over: soft
   walls near the ends, DM 2026-12-06). Click and drag the wheel sideways to steer. The pilot doesn't
   see exactly where the ship points: the wheel turns many times (hard to read) and the compass
   wanders. There's no lashing it: let go (or walk off) and it drifts (walked off: the server's
   wander, setDrift in Hollia-backend/server/tools/voyage.js).

   Whoever grabbed it last drives it: this page runs the wheel and sends its angle about once a
   second (voyage { op: "wheel", a }; also on grab and let go); everyone else eases toward the
   server's angle, so it glides rather than jumps (close enough, DM 2026-12-04). Settings: world.wheel. */

VY.register("pilot", {
  create(ctx) {
    const { W, H, world } = ctx;
    const S = { fight: 0.6, pull: 0.5, grip: 1.5, sens: 0.0035, turns: 1.5, vague: 0.3, freeDrift: 0.08, ...world.wheel };
    const C = { x: W / 2, y: 285 }, R = 120;
    const seed = ctx.v.seed || 1;
    const sea = VY.noise((seed ^ 0x51ed) >>> 0), wander = VY.noise((seed ^ 0x77a1) >>> 0);
    const slow = VY.noise((seed ^ 0x3c09) >>> 0), current = (ts) => slow(ts * 0.15); // -1..1, turns every ~10-20 s
    const EDGE = 0.8, WALL = 3;
    const inWheel = (x, y) => Math.hypot(x - C.x, y - C.y) < R + 42;
    let a = VY.angleAt(ctx.v.wheel, ctx.now), hand = null, drive = false, grabAt = 0, lastSend = 0;

    function send(force) {
      const n = performance.now();
      if (force || n - lastSend >= 1000) {
        lastSend = n;
        ctx.send({ op: "wheel", a: Math.round(a * 1000) / 1000 });
      }
    }
    const nameOf = (id) => ctx.players.find((p) => p.id === id)?.name || "Someone";

    return {
      frame(g, dt) {
        // live: the wheel can be steered (not while the DM pauses the action: ctx.frozen).
        const v = ctx.v, w = v.wheel, t = ctx.now, ts = t / 1000, live = (v.status === "ready" || v.status === "sailing") && !ctx.frozen;
        const inp = ctx.input;
        for (const e of inp.take()) {
          if (!live) continue;
          if (e.type === "down" && e.button === 0) {
            if (inWheel(e.x, e.y)) {
              if (!drive) a = VY.angleAt(w, t);
              hand = { h: a, x: e.x }; drive = true; grabAt = performance.now(); send(true);
            }
          }
          if (e.type === "up" && e.button === 0 && hand) { hand = null; send(true); }
        }
        // Someone else took it: this page stops driving.
        if (drive && !hand && performance.now() - grabAt > 800 && (w.mode !== "held" || (w.by && w.by !== ctx.me))) drive = false;
        if (!live) hand = null;

        if (drive && live) {
          // A slow current pulls it one way, then another (DM 2026-12-06: no running off to hard over);
          // near hard over it's pushed back (soft walls past EDGE).
          const over = Math.max(0, Math.abs(a) - EDGE) * Math.sign(a) * WALL;
          if (hand) {
            hand.h = VY.clamp(hand.h + (inp.x - hand.x) * S.sens, -1.3, 1.3); hand.x = inp.x;
            a += (S.grip * (hand.h - a) + S.fight * sea(ts) + S.pull * current(ts) - over) * dt;
          } else a += (S.freeDrift * 2 * current(ts) + 0.3 * S.fight * sea(ts) - over) * dt; // let go: a slow wander
          a = VY.clamp(a, -1, 1);
          send(false);
        } else a += (VY.angleAt(w, t) - a) * Math.min(1, dt * 3); // ease toward the server's angle
        ctx.canvas.style.cursor = hand ? "grabbing" : inWheel(inp.x, inp.y) ? "grab" : "";

        // The stern at night: dark sea behind the rail, lightning.
        const fl = VY.flash(seed, t);
        g.fillStyle = "#05070d"; g.fillRect(0, 0, W, 150);
        VY.waves(g, { top: 52, bottom: 150, t, rows: 6, gap: 15, w: 40, h: 5, dur: 4.5, opacity: 0.3 });
        g.fillStyle = "#1c140e"; g.fillRect(0, 150, W, H - 150);
        g.strokeStyle = "rgba(0, 0, 0, .35)"; g.lineWidth = 2;
        for (let i = 0; i < 9; i++) { const y = 150 + i * i * 4 + i * 6; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
        g.fillStyle = "#3a2a1e"; g.fillRect(0, 138, W, 16);
        for (let x = 20; x < W; x += 60) g.fillRect(x, 100, 8, 40);
        g.fillRect(0, 96, W, 8);
        if (fl > 0) { g.fillStyle = `rgba(200, 200, 255, ${fl * 0.3})`; g.fillRect(0, 0, W, H); }
        const glow = g.createRadialGradient(C.x, C.y - 40, 10, C.x, C.y - 40, 330);
        glow.addColorStop(0, "rgba(255, 200, 120, .16)"); glow.addColorStop(1, "rgba(255, 200, 120, 0)");
        g.fillStyle = glow; g.fillRect(0, 0, W, H);

        // The wheel: turns S.turns times from straight to hard over.
        g.save(); g.translate(C.x, C.y); g.rotate(a * S.turns * Math.PI * 2);
        g.strokeStyle = "#6b4c33"; g.lineCap = "round";
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4, cx = Math.sin(ang), cy = -Math.cos(ang);
          g.lineWidth = 9; g.beginPath(); g.moveTo(cx * 22, cy * 22); g.lineTo(cx * (R + 26), cy * (R + 26)); g.stroke();
          g.fillStyle = i === 0 ? "#c9a24a" : "#7a573a"; g.beginPath(); g.arc(cx * (R + 32), cy * (R + 32), 10, 0, Math.PI * 2); g.fill();
        }
        g.lineWidth = 16; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = "#4a3322"; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, R - 9, 0, Math.PI * 2); g.stroke();
        g.fillStyle = "#c9a24a"; g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#6b4c33"; g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.fill();
        g.restore();

        // The compass: rough at best.
        const K = { x: 150, y: 95 }, needle = VY.clamp(a + S.vague * wander(ts * 1.3), -1.15, 1.15) * 1.35;
        g.fillStyle = "rgba(10, 8, 18, .8)"; g.beginPath(); g.arc(K.x, K.y, 70, Math.PI, 0); g.closePath(); g.fill();
        g.strokeStyle = "#8a7a60"; g.lineWidth = 2; g.stroke();
        g.fillStyle = "#d8ccb0"; g.font = "600 14px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        [["L", -1.05], ["S", 0], ["R", 1.05]].forEach(([s, an]) => g.fillText(s, K.x + Math.sin(an) * 54, K.y - Math.cos(an) * 54));
        g.strokeStyle = "#ff8a6b"; g.lineWidth = 3; g.beginPath(); g.moveTo(K.x, K.y); g.lineTo(K.x + Math.sin(needle) * 44, K.y - Math.cos(needle) * 44); g.stroke();
        g.fillStyle = "#9a8f7a"; g.font = "12px system-ui, sans-serif"; g.fillText("Compass (rough)", K.x, K.y + 14);

        // What's going on with the wheel.
        const say = drive ? (hand ? "Holding the wheel. It fights you: keep correcting." : "You let go and it's drifting! Grab it before it wanders off course.")
          : w.mode === "held" ? `${nameOf(w.by)} has the wheel.`
          : "Nobody's steering: it's drifting off course! Grab it.";
        g.textAlign = "left"; g.textBaseline = "middle"; g.font = "600 16px system-ui, sans-serif";
        g.fillStyle = drive && !hand || w.mode === "free" ? "#ff9f7b" : "#e9e2d0";
        g.fillText(say, 20, H - 38);
      },
      stop() { ctx.canvas.style.cursor = ""; },
    };
  },
});
