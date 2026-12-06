/* The crew quarters (a place with stash: the crew's storage crate, the same campaign crate as the
   harbor's crew quarters). Barebones: a dim cabin and the crate; click it (or the button) to open
   it in the inventory panel under the map. Broken (shared.voyage.fixes): wreckage pins the lid shut
   until it's repaired (the server refuses too). The DM's Hide inventory keeps it shut as well.

   ctx extras from the page: stash (the stash id), openStash(), packHidden (getter). */

VY.register("crate", {
  create(ctx) {
    const { W, H, world } = ctx;
    const pl = world.places[ctx.place];
    const CRATE = { x: W / 2 - 110, y: 190, w: 220, h: 130 };
    const btn = VY.button(W / 2 - 90, 330, 180, 36);
    const shut = () => (VY.brokenOf(world, ctx.v, ctx.place) ? "Wreckage pins the lid shut. Repair it first."
      : ctx.packHidden ? "Your things are put away for now." : null);
    const hitCrate = (x, y) => x >= CRATE.x && x <= CRATE.x + CRATE.w && y >= CRATE.y - 20 && y <= CRATE.y + CRATE.h;
    let msg = null;

    return {
      frame(g) {
        const t = ctx.now, broken = !!VY.brokenOf(world, ctx.v, ctx.place);
        for (const e of ctx.input.take()) {
          if (e.type !== "down" || e.button !== 0 || !(btn.hit(e.x, e.y) || hitCrate(e.x, e.y))) continue;
          const why = shut();
          if (why) msg = { text: why, until: Date.now() + 2500 };
          else ctx.openStash();
        }
        // The cabin rolls with the ship.
        g.save(); g.translate(W / 2, H / 2); g.rotate(VY.rollOf(ctx.v.seed || 1, t)); g.translate(-W / 2, -H / 2);
        g.fillStyle = "#1d150f"; g.fillRect(-40, -40, W + 80, H + 80);
        g.strokeStyle = "rgba(0, 0, 0, .35)"; g.lineWidth = 2;
        for (let y = -40; y < H + 40; y += 26) { g.beginPath(); g.moveTo(-40, y); g.lineTo(W + 40, y); g.stroke(); }
        // Floor, a hanging lantern.
        g.fillStyle = "#2a1d14"; g.fillRect(-40, 300, W + 80, H);
        g.strokeStyle = "#5a3f2a"; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, 60); g.stroke();
        const glow = g.createRadialGradient(W / 2, 70, 4, W / 2, 70, 300);
        glow.addColorStop(0, "rgba(255, 200, 120, .25)"); glow.addColorStop(1, "rgba(255, 200, 120, 0)");
        g.fillStyle = glow; g.fillRect(-40, -40, W + 80, H + 80);
        g.fillStyle = "#ffd28a"; g.fillRect(W / 2 - 7, 60, 14, 18);
        // The crate.
        const { x, y, w, h } = CRATE;
        g.fillStyle = "#6b4a2b"; g.fillRect(x, y, w, h);
        g.strokeStyle = "#3a2716"; g.lineWidth = 4; g.strokeRect(x, y, w, h);
        g.lineWidth = 3;
        for (const k of [1, 2]) { g.beginPath(); g.moveTo(x, y + (h * k) / 3); g.lineTo(x + w, y + (h * k) / 3); g.stroke(); }
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h); g.stroke();
        g.fillStyle = "#7d5733"; g.fillRect(x - 8, y - 16, w + 16, 18); g.strokeRect(x - 8, y - 16, w + 16, 18);
        if (broken) {
          // A fallen beam across the lid, splinters.
          g.save(); g.translate(W / 2, y - 14); g.rotate(-0.18);
          g.fillStyle = "#4a3320"; g.fillRect(-190, -14, 380, 28); g.strokeStyle = "#24170d"; g.strokeRect(-190, -14, 380, 28);
          g.restore();
          g.strokeStyle = "#c9a77a"; g.lineWidth = 2;
          for (let i = 0; i < 6; i++) { const sx = x + 20 + i * 36; g.beginPath(); g.moveTo(sx, y + h + 6); g.lineTo(sx + 10, y + h + 14 + (i % 2) * 6); g.stroke(); }
        }
        g.restore();
        VY.crew(g, ctx, t, H - 22);
        if (!shut()) btn.draw(g, `Open the ${(pl.stashName || "crate").toLowerCase()}`, false);
        else VY.caption(g, shut(), 348);
        if (msg && Date.now() < msg.until) VY.caption(g, msg.text, 150);
      },
    };
  },
});
