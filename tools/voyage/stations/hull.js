/* The hull hand, below decks: the curved ribs of the hull in lantern light, the patched planks from
   the repairs, drips from above and bilge water sloshing with the roll. Nothing to do yet (step 2 of
   the build gives this station its job, leaks: notes/week2-voyage-build.md in the backend). */

VY.register("hull", {
  create(ctx) {
    const { W, H } = ctx;
    const drips = [140, 330, 610, 820];
    return {
      frame(g) {
        const v = ctx.v, t = ctx.now, ts = t / 1000, seed = v.seed || 1;
        const roll = VY.rollOf(seed, t);
        g.save(); g.translate(W / 2, H / 2); g.rotate(roll); g.translate(-W / 2, -H / 2);
        // The hull from inside: a dark curve of planks, ribs arching over.
        g.fillStyle = "#120c08"; g.fillRect(-40, -40, W + 80, H + 80);
        g.fillStyle = "#1e140d";
        g.beginPath(); g.moveTo(-40, H + 40); g.quadraticCurveTo(-40, -60, W / 2, -60); g.quadraticCurveTo(W + 40, -60, W + 40, H + 40); g.closePath(); g.fill();
        g.strokeStyle = "rgba(0, 0, 0, .4)"; g.lineWidth = 2;
        for (let i = 1; i < 9; i++) {
          const k = i / 9;
          g.beginPath(); g.moveTo(-40 + k * 200, H + 40); g.quadraticCurveTo(-40 + k * 260, -60 + k * 200, W / 2, -60 + k * 210);
          g.quadraticCurveTo(W + 40 - k * 260, -60 + k * 200, W + 40 - k * 200, H + 40); g.stroke();
        }
        g.strokeStyle = "#3a281a"; g.lineWidth = 16;
        for (const x of [120, 330, 630, 840]) { g.beginPath(); g.moveTo(x, H + 40); g.quadraticCurveTo(x + (W / 2 - x) * 0.25, 60, W / 2 + (x - W / 2) * 0.4, -60); g.stroke(); }
        // Patches from the repairs.
        g.fillStyle = "#5a4330"; g.fillRect(250, 250, 70, 40); g.fillRect(660, 190, 56, 34);
        g.fillStyle = "#b8a080"; for (const [x, y] of [[254, 254], [312, 254], [254, 282], [312, 282], [664, 194], [708, 194], [664, 216], [708, 216]]) { g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill(); }
        // The lantern.
        const sw = -roll * 9 + Math.sin(ts * 0.9) * 0.05, lx = W / 2 + Math.sin(sw) * 60, ly = Math.cos(sw) * 60;
        const glow = g.createRadialGradient(lx, ly, 8, lx, ly, 380);
        glow.addColorStop(0, "rgba(255, 190, 100, .28)"); glow.addColorStop(1, "rgba(255, 190, 100, 0)");
        g.fillStyle = glow; g.fillRect(-40, -40, W + 80, H + 80);
        g.strokeStyle = "#555"; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(lx, ly - 12); g.stroke();
        g.fillStyle = "#3b2a1a"; g.fillRect(lx - 9, ly - 14, 18, 26);
        g.fillStyle = "#ffcf7a"; g.fillRect(lx - 6, ly - 10, 12, 18);
        g.restore();
        // Drips from the deck above.
        drips.forEach((x, i) => {
          const f = ((ts * 0.7 + i * 0.29) % 1);
          g.fillStyle = `rgba(160, 190, 220, ${0.8 * (1 - f * 0.5)})`;
          g.beginPath(); g.ellipse(x, 30 + f * (H - 110), 2.2, 4, 0, 0, Math.PI * 2); g.fill();
        });
        // Bilge water sloshing with the roll.
        const tilt = roll * 900;
        g.fillStyle = "rgba(40, 60, 80, .55)";
        g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 20) g.lineTo(x, H - 64 + ((x - W / 2) / W) * tilt + Math.sin(x / 50 + ts * 2) * 3);
        g.lineTo(W, H); g.closePath(); g.fill();
        g.strokeStyle = "rgba(170, 200, 230, .25)"; g.lineWidth = 1.5;
        g.beginPath(); for (let x = 0; x <= W; x += 20) { const y = H - 64 + ((x - W / 2) / W) * tilt + Math.sin(x / 50 + ts * 2) * 3; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
        VY.crew(g, ctx, t, H - 40);
        VY.caption(g, "Timbers groan and water drips from above.", 40);
      },
    };
  },
});
