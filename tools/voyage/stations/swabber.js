/* The swabber, on the open deck: the rough sea over the rail, spray now and then washing across
   the planks into shining puddles, a mop and bucket by the hatch. Nothing to do yet (step 2 of the
   build gives this station its job: notes/week2-voyage-build.md in the backend). */

VY.register("swabber", {
  create(ctx) {
    const { W, H } = ctx;
    const RAIL = 200;
    const puddles = [[180, 330, 70], [430, 390, 95], [700, 310, 60], [840, 380, 80]];
    return {
      frame(g) {
        const v = ctx.v, t = ctx.now, ts = t / 1000, seed = v.seed || 1, fl = VY.flash(seed, t);
        const roll = VY.rollOf(seed, t);
        // Sky and sea beyond the rail, tilting with the roll.
        g.save(); g.translate(W / 2, RAIL); g.rotate(-roll * 2); g.translate(-W / 2, -RAIL);
        const sky = g.createLinearGradient(0, -40, 0, 120);
        sky.addColorStop(0, "#030209"); sky.addColorStop(1, "#0d1022");
        g.fillStyle = sky; g.fillRect(-60, -60, W + 120, 180);
        VY.waves(g, { top: 110, bottom: RAIL + 60, t, rows: 7, gap: 15, w: 40, h: 7, dur: 4, opacity: 0.38, x0: -60, x1: W + 60 });
        g.restore();
        // The rail and the deck.
        g.fillStyle = "#3a2a1e"; g.fillRect(0, RAIL, W, 12);
        for (let x = 14; x < W; x += 56) g.fillRect(x, RAIL + 12, 9, 30);
        const deck = g.createLinearGradient(0, RAIL + 42, 0, H);
        deck.addColorStop(0, "#2a1d14"); deck.addColorStop(1, "#38281b");
        g.fillStyle = deck; g.fillRect(0, RAIL + 42, W, H - RAIL - 42);
        g.strokeStyle = "rgba(0, 0, 0, .3)"; g.lineWidth = 1.5;
        for (let i = 0; i < 12; i++) { const y = RAIL + 50 + i * i * 1.6 + i * 6; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
        // Puddles, shimmering.
        for (const [x, y, r] of puddles) {
          g.fillStyle = "rgba(80, 115, 160, .16)";
          g.beginPath(); g.ellipse(x + roll * 300, y, r, r * 0.22, 0, 0, Math.PI * 2); g.fill();
          g.strokeStyle = `rgba(200, 220, 245, ${0.15 + 0.1 * Math.sin(ts * 2 + x)})`; g.lineWidth = 1.2;
          g.beginPath(); g.ellipse(x + roll * 300, y, r * 0.6, r * 0.1, 0, 0, Math.PI * 2); g.stroke();
        }
        // Spray over the rail every few seconds, washing down across the deck.
        const SP = 7, k = Math.floor(ts / SP), f = (ts % SP) / 1.6;
        if (f < 1) {
          const sx = 120 + ((k * 389) % (W - 240));
          for (let i = 0; i < 40; i++) {
            const a = (i / 40) * Math.PI - Math.PI, sp = 140 + (i * 37) % 120;
            const x = sx + Math.cos(a) * sp * f * 1.4, y = RAIL - Math.sin(-a) * sp * f + 260 * f * f;
            g.fillStyle = `rgba(190, 215, 240, ${0.7 * (1 - f)})`;
            g.beginPath(); g.arc(x, y, 2 + (i % 3), 0, Math.PI * 2); g.fill();
          }
          g.fillStyle = `rgba(150, 180, 215, ${0.25 * (1 - f)})`;
          g.beginPath(); g.ellipse(sx, RAIL + 60 + f * 120, 60 + f * 220, 10 + f * 30, 0, 0, Math.PI * 2); g.fill();
        }
        // Mop and bucket by the hatch.
        g.fillStyle = "#3b2a1c"; g.fillRect(560, 250, 160, 70);
        g.strokeStyle = "#1c130d"; g.lineWidth = 3; g.strokeRect(560, 250, 160, 70);
        g.fillStyle = "#6a5a48"; g.beginPath(); g.moveTo(760, 330); g.lineTo(800, 330); g.lineTo(794, 370); g.lineTo(766, 370); g.closePath(); g.fill();
        g.strokeStyle = "#8a7a62"; g.lineWidth = 2; g.beginPath(); g.ellipse(780, 330, 20, 5, 0, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = "#7a5c3a"; g.lineWidth = 5; g.beginPath(); g.moveTo(812, 380); g.lineTo(870, 230); g.stroke();
        g.fillStyle = "#cfc4ae"; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(806 + i * 3 - 9, 388, 3, 12, 0.3 - i * 0.1, 0, Math.PI * 2); g.fill(); }
        if (fl > 0) { g.fillStyle = `rgba(200, 200, 255, ${fl * 0.25})`; g.fillRect(0, 0, W, H); }
        VY.crew(g, ctx, t);
        VY.caption(g, "Seawater washes across the planks.", 40);
      },
    };
  },
});
