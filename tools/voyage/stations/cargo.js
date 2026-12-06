/* The cargo hand, in the hold: stacks of seed sacks under a swinging lantern, creaking as the ship
   rolls. Nothing to do yet (step 2 of the build gives this station its job; step 3 counts the sacks
   lost: notes/week2-voyage-build.md in the backend). The count shown is the load the ship set out
   with (world.cargo.sacks). */

VY.register("cargo", {
  create(ctx) {
    const { W, H, world } = ctx;
    // Sack piles (front to back is the order drawn: back rows first), fixed so everyone sees the same.
    const sacks = [];
    for (const [cx, rows] of [[200, 5], [480, 4], [760, 5]])
      for (let r = rows - 1; r >= 0; r--) for (let i = 0; i <= r; i++) {
        const n = r + 1, x = cx + (i - (n - 1) / 2) * 52, y = 360 - (rows - 1 - r) * 34;
        sacks.push({ x, y, tint: (i * 7 + r * 3) % 4, loose: r === 0 });
      }
    function sack(g, x, y, tint) {
      const c = ["#b49a6a", "#a98f60", "#bba37a", "#9f8658"][tint];
      g.fillStyle = "rgba(0, 0, 0, .35)"; g.beginPath(); g.ellipse(x + 3, y + 20, 28, 7, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = c;
      g.beginPath(); g.moveTo(x - 26, y + 18); g.quadraticCurveTo(x - 32, y - 6, x - 12, y - 18); g.lineTo(x + 12, y - 18);
      g.quadraticCurveTo(x + 32, y - 6, x + 26, y + 18); g.closePath(); g.fill();
      g.strokeStyle = "rgba(60, 45, 25, .55)"; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = "#7a6440"; g.fillRect(x - 6, y - 24, 12, 7);
      g.strokeStyle = "rgba(60, 45, 25, .35)"; g.beginPath(); g.moveTo(x - 14, y - 2); g.lineTo(x + 14, y - 2); g.stroke();
    }
    return {
      frame(g) {
        const v = ctx.v, t = ctx.now, ts = t / 1000, seed = v.seed || 1;
        const roll = VY.rollOf(seed, t);
        g.save(); g.translate(W / 2, H / 2); g.rotate(roll); g.translate(-W / 2, -H / 2);
        // Planked walls and the deck beams overhead.
        g.fillStyle = "#1c130d"; g.fillRect(-40, -40, W + 80, H + 80);
        g.strokeStyle = "rgba(0, 0, 0, .35)"; g.lineWidth = 2;
        for (let y = -40; y < H + 40; y += 22) { g.beginPath(); g.moveTo(-40, y); g.lineTo(W + 40, y); g.stroke(); }
        g.fillStyle = "#2c1f15";
        for (let x = 40; x < W; x += 180) g.fillRect(x, -40, 26, H + 80);
        g.fillStyle = "#33241a"; g.fillRect(-40, -40, W + 80, 46);
        g.fillStyle = "#24180f"; g.fillRect(-40, 392, W + 80, 90);
        // The lantern, swinging against the roll, and its light.
        const sw = -roll * 9 + Math.sin(ts * 1.1) * 0.05, lx = W / 2 + Math.sin(sw) * 70, ly = 6 + Math.cos(sw) * 70;
        const glow = g.createRadialGradient(lx, ly, 10, lx, ly, 420);
        glow.addColorStop(0, "rgba(255, 196, 110, .32)"); glow.addColorStop(1, "rgba(255, 196, 110, 0)");
        g.fillStyle = glow; g.fillRect(-40, -40, W + 80, H + 80);
        g.strokeStyle = "#555"; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2, 6); g.lineTo(lx, ly - 12); g.stroke();
        g.fillStyle = "#3b2a1a"; g.fillRect(lx - 9, ly - 14, 18, 26);
        g.fillStyle = "#ffcf7a"; g.fillRect(lx - 6, ly - 10, 12, 18);
        // The sacks; the top ones shift a little with the roll.
        for (const s of sacks) sack(g, s.x + (s.loose ? roll * 120 : 0), s.y, s.tint);
        g.restore();
        VY.crew(g, ctx, t, H - 30);
        g.textAlign = "left"; g.textBaseline = "top"; g.font = "600 16px system-ui, sans-serif"; g.fillStyle = "#f6c27a";
        if (world.cargo?.sacks) g.fillText(`Seed aboard: ${world.cargo.sacks} sacks (the load you set out with)`, 16, 14);
        VY.caption(g, "The sacks creak against their ropes.", 150);
      },
    };
  },
});
