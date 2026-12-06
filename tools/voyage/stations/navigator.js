/* The navigator, at the bow: looks ahead into the dark (A'sol) at the next turn's three lanes.
   Hazards are dim until they're close (the bow lantern) or lightning flashes. The navigator sees
   which lane the wheel points at right now, and calls it to the pilot (on Discord).
   Lanes show from sea.show seconds before their turn (the server sends them earlier; we don't draw them).
   With the bow broken (places.bow.broken.sight), only the last part of that, behind spray.
   Step 2 adds what blocks the view (the loose sail, spray to wipe, ducking). */

VY.register("navigator", {
  create(ctx) {
    const { W, H, world } = ctx;
    // Perspective: the lanes run from a vanishing point above the horizon and spread apart toward
    // the bow, so hazards separate as they come close. NEAR: where a hazard is at its turn.
    const HZ = 150, VPY = 0, BOT = 400, NEAR = 350, BOW = { x: W / 2, y: H };
    const OFF = { left: -400, straight: 0, right: 400 };      // lane offsets at y = BOT
    const spread = (y) => (y - VPY) / (BOT - VPY);
    const laneX = (lane, y) => W / 2 + OFF[lane] * spread(y);
    const show = (world.sea?.show ?? 25) * 1000;
    const hazard = (id) => world.hazards.find((h) => h.id === id) || { name: id, look: "clear" };
    // The wheel (-1..1) as an offset like the lanes': the middle of the left / right bands lines up with their lanes.
    const bands = world.wheel?.bands || {};
    const sideMid = ((bands.right?.[0] ?? 0.55) + (bands.right?.[1] ?? 1)) / 2;
    // A point on a lane: d = 1 at the horizon, 0 at its turn.
    const at = (lane, d) => {
      const s = 1 - d, y = HZ + (NEAR - HZ) * s * s;
      return { x: laneX(lane, y), y, s };
    };

    const LOOKS = {
      clear(g, s) { g.strokeStyle = "rgba(200, 220, 255, .5)"; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 0, s * 0.8, s * 0.12, 0, 0, Math.PI * 2); g.stroke(); },
      swell(g, s) {
        g.fillStyle = "#24364f"; g.beginPath(); g.moveTo(-s * 1.4, 0); g.quadraticCurveTo(-s * 0.4, -s * 1.3, s * 0.3, -s * 0.9);
        g.quadraticCurveTo(s * 0.9, -s * 0.6, s * 1.4, 0); g.closePath(); g.fill();
        g.strokeStyle = "#dfe9f5"; g.lineWidth = Math.max(1.5, s * 0.08); g.beginPath(); g.moveTo(-s * 0.6, -s * 0.95); g.quadraticCurveTo(0, -s * 1.15, s * 0.45, -s * 0.85); g.stroke();
      },
      iceberg(g, s) {
        g.fillStyle = "#cfe3f2"; g.beginPath(); g.moveTo(-s, 0); g.lineTo(-s * 0.5, -s * 0.9); g.lineTo(-s * 0.1, -s * 0.7); g.lineTo(s * 0.25, -s * 1.5);
        g.lineTo(s * 0.7, -s * 0.6); g.lineTo(s, 0); g.closePath(); g.fill();
        g.fillStyle = "#8fb0c8"; g.beginPath(); g.moveTo(s * 0.25, -s * 1.5); g.lineTo(s * 0.7, -s * 0.6); g.lineTo(s, 0); g.lineTo(s * 0.2, 0); g.closePath(); g.fill();
      },
      creature(g, s, t) {
        const bob = Math.sin(t * 2) * s * 0.08;
        g.fillStyle = "#1b2a2a"; g.beginPath(); g.ellipse(0, bob, s * 1.2, s * 0.45, 0, Math.PI, 0); g.fill();
        g.beginPath(); g.moveTo(s * 0.1, -s * 0.4 + bob); g.lineTo(s * 0.45, -s * 1.1 + bob); g.lineTo(s * 0.6, -s * 0.35 + bob); g.fill();
        g.fillStyle = "#e8d27a"; g.beginPath(); g.arc(-s * 0.75, -s * 0.15 + bob, Math.max(1.5, s * 0.07), 0, Math.PI * 2); g.fill();
      },
      whirlpool(g, s, t) {
        g.strokeStyle = "#9fb8d0"; g.lineWidth = Math.max(1.2, s * 0.06);
        g.beginPath();
        for (let i = 0; i <= 60; i++) { const a = i * 0.35 - t * 2, r = s * 1.3 * (1 - i / 64); const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.3; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      },
      spout(g, s, t) {
        g.fillStyle = "rgba(170, 190, 210, .85)"; g.beginPath();
        const sw = Math.sin(t * 3) * s * 0.15;
        g.moveTo(-s * 0.35, 0); g.quadraticCurveTo(-s * 0.15 + sw, -s * 1.5, -s * 0.5 + sw, -s * 3); g.lineTo(s * 0.5 + sw, -s * 3);
        g.quadraticCurveTo(s * 0.15 + sw, -s * 1.5, s * 0.35, 0); g.closePath(); g.fill();
        g.fillStyle = "rgba(220, 230, 240, .6)"; g.beginPath(); g.ellipse(0, 0, s * 0.9, s * 0.2, 0, 0, Math.PI * 2); g.fill();
      },
      fish(g, s, t) {
        g.fillStyle = "#d6dde6";
        for (let i = 0; i < 7; i++) {
          const ph = (t * 1.6 + i * 0.37) % 1, x = (i - 3) * s * 0.35, y = -Math.sin(ph * Math.PI) * s * 0.9;
          g.save(); g.translate(x, y); g.rotate((ph - 0.5) * 2); g.beginPath(); g.ellipse(0, 0, s * 0.16, s * 0.06, 0, 0, Math.PI * 2); g.fill(); g.restore();
        }
      },
    };

    // The bow turns toward the heading: this many radians at a side lane (~20 deg), about a point this far below the screen.
    const BOW_TURN = 0.35, BOW_PIVOT = 140;
    let shownA = null; // the bow's angle, easing toward the ship's heading
    return {
      frame(g, dt) {
        const v = ctx.v, t = ctx.now, ts = t / 1000, fl = VY.flash(v.seed || 1, t);
        // Sky: the A'sol dark, the eclipsed sun, lightning.
        const sky = g.createLinearGradient(0, 0, 0, HZ);
        sky.addColorStop(0, "#030209"); sky.addColorStop(1, "#0b0d1c");
        g.fillStyle = sky; g.fillRect(0, 0, W, HZ);
        g.strokeStyle = "rgba(220, 210, 255, .18)"; g.lineWidth = 3; g.beginPath(); g.arc(800, 55, 27, 0, Math.PI * 2); g.stroke();
        g.fillStyle = "#000"; g.beginPath(); g.arc(800, 55, 24, 0, Math.PI * 2); g.fill();
        // Sea: rough swells rolling in.
        VY.waves(g, { top: HZ, bottom: H, t, rows: 12, gap: 16, w: 40, h: 6, dur: 4.5, opacity: 0.32 });
        // Hazards on the lanes now in sight: far ones first.
        const labels = []; // drawn last, over the bow
        // The bow broken (places.bow.broken.sight): spray and wreckage, hazards only show up close.
        const sight = VY.brokenOf(world, v, ctx.place)?.sight ?? 1;
        const seen = (v.ahead || []).filter((dp) => v.status !== "ready" && t >= dp.turnAt - show * sight && t < dp.turnAt);
        for (const dp of [...seen].reverse()) {
          const d = (dp.turnAt - t) / show;
          dp.lanes.forEach((id, i) => {
            const p = at(VY.LANES[i], d), h = hazard(id), size = 10 + 62 * p.s * p.s;
            const alpha = Math.min(1, 0.16 + 0.55 * p.s * p.s + fl);
            g.save(); g.globalAlpha = alpha; g.translate(p.x, p.y);
            (LOOKS[h.look] || LOOKS.clear)(g, size, ts);
            g.restore();
            if (alpha > 0.5) labels.push({ text: h.name, x: p.x, y: p.y + 6 + size * 0.25, fs: Math.round(11 + 6 * p.s), alpha });
          });
        }
        // Where the ship points: the wheel's last few seconds (world.wheel.average), what picks the lane.
        // The pilot's page sends the angle about once a second: ease toward it instead of jumping.
        const target = VY.headingAt(v.wheel, t, world.wheel?.average ?? 3);
        shownA = shownA == null ? target : shownA + (target - shownA) * Math.min(1, (dt || 0) * 3);
        const a = shownA, lane = VY.laneOf(world.wheel?.bands, a);
        // The bow turns with it (drawn below): BOW_TURN radians at the middle of the left / right band.
        const turn = Math.max(-1.4, Math.min(1.4, a / sideMid)) * BOW_TURN;
        // Broken bow: a wall of spray over the far water (where hazards would show early), drifting.
        if (sight < 1) {
          const edge = HZ + (NEAR - HZ) * (1 - sight) * (1 - sight); // where a hazard comes into view
          const fog = g.createLinearGradient(0, HZ - 30, 0, edge + 40);
          fog.addColorStop(0, "rgba(150, 165, 185, .55)"); fog.addColorStop(0.75, "rgba(120, 135, 155, .45)"); fog.addColorStop(1, "rgba(120, 135, 155, 0)");
          g.fillStyle = fog; g.fillRect(0, HZ - 30, W, edge + 70 - HZ);
          g.fillStyle = "rgba(210, 222, 235, .22)";
          for (let i = 0; i < 26; i++) {
            const x = ((i * 137 + ts * (30 + (i % 5) * 12)) % (W + 120)) - 60, y = HZ - 20 + ((i * 53) % Math.max(20, edge - HZ + 30));
            g.beginPath(); g.ellipse(x, y, 40 + (i % 4) * 18, 9 + (i % 3) * 4, 0, 0, Math.PI * 2); g.fill();
          }
        }
        // Lightning lights the whole sky.
        if (fl > 0) { g.fillStyle = `rgba(200, 200, 255, ${fl * 0.25})`; g.fillRect(0, 0, W, H); }
        // The bow and its lantern, turned toward the heading about a pivot below the screen (the sides
        // run on past the bottom edge so no gap shows when it swings).
        const PIV = BOW_PIVOT, tipD = 78 + PIV, k = 170 / 78;
        const lx = BOW.x + Math.sin(turn) * (tipD - 18), ly = H + PIV - Math.cos(turn) * (tipD - 18);
        const glow = g.createRadialGradient(lx, ly, 5, lx, ly, 200);
        glow.addColorStop(0, "rgba(255, 200, 120, .22)"); glow.addColorStop(1, "rgba(255, 200, 120, 0)");
        g.fillStyle = glow; g.fillRect(0, 0, W, H);
        g.save(); g.translate(BOW.x, H + PIV); g.rotate(turn);
        const ext = tipD + 120; // how far down the sides run past the tip
        g.fillStyle = "#2a1d14"; g.beginPath(); g.moveTo(-k * ext, -tipD + ext); g.lineTo(0, -tipD); g.lineTo(k * ext, -tipD + ext); g.closePath(); g.fill();
        g.strokeStyle = "#5a3f2a"; g.lineWidth = 5; g.beginPath(); g.moveTo(-k * ext, -tipD + ext); g.lineTo(0, -tipD); g.lineTo(k * ext, -tipD + ext); g.stroke();
        g.fillStyle = "#ffd28a"; g.fillRect(-6, -tipD + 6, 12, 16);
        g.restore();
        // Hazard names, on a dark backing (some drawings spread below their base line; the bow covers the straight lane's).
        for (const L of labels) {
          g.font = `600 ${L.fs}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "top";
          const tw = g.measureText(L.text).width;
          g.fillStyle = `rgba(6, 8, 16, ${L.alpha * 0.75})`; g.beginPath(); g.roundRect(L.x - tw / 2 - 5, L.y - 2, tw + 10, L.fs + 5, 5); g.fill();
          g.fillStyle = `rgba(233, 226, 208, ${L.alpha})`; g.fillText(L.text, L.x, L.y);
        }
        // Text: the wheel, the next turn.
        g.textAlign = "left"; g.textBaseline = "top"; g.font = "600 16px system-ui, sans-serif";
        g.fillStyle = v.wheel.mode !== "free" ? "#f6c27a" : "#ff9f7b";
        g.fillText(`Heading: ${{ left: "turning left", straight: "straight ahead", right: "turning right" }[lane]}${v.wheel.mode === "free" ? " (nobody's steering)" : ""}`, 16, 14);
        g.textAlign = "right"; g.fillStyle = "#cfe8fa";
        const next = seen[0];
        g.fillText(v.status === "ready" ? "Not sailing yet." : next ? `Turn in ${Math.max(0, Math.ceil((next.turnAt - t) / 1000))} s` : sight < 1 ? "Spray over the bow: can't see far!" : "Nothing in sight yet…", W - 16, 14);
      },
    };
  },
});
