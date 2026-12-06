/* The deck hand, at the mast and rigging: looking up the mast at the patched sail straining in the
   wind, the shrouds and ratlines either side, clouds racing past. Nothing to do yet (step 2 of the
   build gives this station its job: notes/week2-voyage-build.md in the backend); it shows the scene
   so a player standing here still sees where they are. */

VY.register("deckhand", {
  create(ctx) {
    const { W, H } = ctx;
    const MX = W / 2;
    return {
      frame(g) {
        const v = ctx.v, t = ctx.now, ts = t / 1000, seed = v.seed || 1, fl = VY.flash(seed, t);
        const roll = VY.rollOf(seed, t);
        // Sky and racing clouds.
        const sky = g.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, "#020107"); sky.addColorStop(1, "#11142a");
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        for (let i = 0; i < 7; i++) {
          const x = ((i * 233 + ts * (18 + (i % 3) * 9)) % (W + 400)) - 200, y = 30 + (i * 47) % 200;
          g.fillStyle = `rgba(40, 44, 70, ${0.35 + (i % 3) * 0.12})`;
          g.beginPath(); g.ellipse(x, y, 120 + (i % 4) * 30, 22 + (i % 3) * 6, 0, 0, Math.PI * 2); g.fill();
        }
        g.save(); g.translate(MX, H); g.rotate(roll * 3); g.translate(-MX, -H);
        // Shrouds and ratlines: rope ladders from the masthead down to the sides.
        g.strokeStyle = "#5b4632"; g.lineWidth = 3;
        for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
          g.beginPath(); g.moveTo(MX + s * 6, 20); g.lineTo(MX + s * (300 + k * 50), H + 10); g.stroke();
        }
        g.lineWidth = 1.5; g.strokeStyle = "rgba(91, 70, 50, .8)";
        for (const s of [-1, 1]) for (let y = 70; y < H; y += 26) {
          const f = (y - 20) / (H - 10);
          g.beginPath(); g.moveTo(MX + s * (6 + 294 * f), y); g.lineTo(MX + s * (6 + 394 * f), y); g.stroke();
        }
        // The yard and the sail, billowing (and patched from the repairs).
        const gust = 0.5 + 0.5 * Math.sin(ts * 1.7) * Math.sin(ts * 0.43 + 1);
        g.fillStyle = "#3a2a1e"; g.fillRect(MX - 260, 58, 520, 12);
        g.fillStyle = "#cbbd9c";
        g.beginPath(); g.moveTo(MX - 250, 70);
        g.quadraticCurveTo(MX, 70 + 30 + gust * 40, MX + 250, 70);
        g.lineTo(MX + 220, 300); g.quadraticCurveTo(MX, 300 + 25 + gust * 50, MX - 220, 300); g.closePath(); g.fill();
        g.strokeStyle = "rgba(90, 70, 50, .5)"; g.lineWidth = 1.5;
        for (let i = 1; i < 5; i++) { const x = MX - 250 + i * 100; g.beginPath(); g.moveTo(x, 70 + Math.sin(i) * 4); g.quadraticCurveTo(x + (x - MX) * 0.05, 190 + gust * 30, x - (x - MX) * 0.12, 300 + 12); g.stroke(); }
        g.fillStyle = "#a99572"; g.fillRect(MX + 60, 140, 60, 44); g.fillRect(MX - 150, 210, 48, 38);
        g.strokeStyle = "#6b5638"; g.setLineDash([4, 4]); g.strokeRect(MX + 60, 140, 60, 44); g.strokeRect(MX - 150, 210, 48, 38); g.setLineDash([]);
        // The mast.
        g.fillStyle = "#4a3322"; g.fillRect(MX - 14, 0, 28, H);
        g.fillStyle = "rgba(0, 0, 0, .25)"; g.fillRect(MX + 4, 0, 10, H);
        // A loose line flapping.
        g.strokeStyle = "#7a6045"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(MX + 250, 70);
        g.bezierCurveTo(MX + 300 + Math.sin(ts * 5) * 30, 150, MX + 280 + Math.sin(ts * 5 + 1) * 40, 220, MX + 330 + Math.sin(ts * 5 + 2) * 50, 270); g.stroke();
        g.restore();
        if (fl > 0) { g.fillStyle = `rgba(200, 200, 255, ${fl * 0.25})`; g.fillRect(0, 0, W, H); }
        VY.crew(g, ctx, t);
        VY.caption(g, "The rigging creaks and the sail strains.");
      },
    };
  },
});
