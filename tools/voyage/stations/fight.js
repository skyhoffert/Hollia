/* A lookout (a place with fight: true; also the deck while the enemies are on it): what the fight
   looks like from here. The DM picks the fight (shared.voyage.fight.on, world.fights), where it shows
   (fight.at: the port or starboard lookout, the deck) and switches its views (fight.view: each view's
   look is one drawing below). With no fight here it's the lookout, watching the sea off the side. The
   crew standing here are drawn on the deck. The fight itself is turn-based: the rounds box under the
   view, for everyone aboard (../scenes/rounds.js, server: "rounds" in server/activities.js). Nothing
   here is clickable.

   Looks (DM 2026-12-04, notes/week2-fights.md in the backend):
     faeries   side-on: six elemental faeries (dark and grim, never landing) bob over the rail
     bubbles   side-on: the Scylla is under the water, only bubbles
     onehead   side-on: one Scylla head out of the water (the first head not defeated)
     above     the Scylla looming over the ship, heads swaying and scowling down, tongues flicking
     kraken    side-on: the kraken out of the water, tentacles over the rail
     tentacle  top-down on the deck: a tentacle lies across it (the view blocks walking: view.block)
     sharks    side-on: the sharks of Sharkinia arrive (placeholder until the DM describes them)
     sharkinia side-on: Sharkinia on the horizon (Atlantis meets the Jetsons; a sight, no enemies)
   An enemy the DM marks defeated drops away and fades. */

VY.register("fight", {
  create(ctx) {
    const { W, H } = ctx;
    const RAIL = 330, HZ = 250, FADE = 1.6;
    const ELEMENT = { fire: "#ff6a2a", water: "#3fa0ff", wind: "#a8f0e0", earth: "#c99a5a", poison: "#7fe040", light: "#fff0a0" };
    const SCALE = "#1f2c2a", SCALE2 = "#30433f", EYE = "#ff4a3a";
    const KRAK = "#24352f", KRAK2 = "#4d6b5c";
    const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`; };

    /* ---------- pieces ---------- */
    function label(g, text, x, y) {
      g.font = "600 13px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "top";
      const tw = g.measureText(text).width;
      g.fillStyle = "rgba(6, 8, 16, .72)"; g.beginPath(); g.roundRect(x - tw / 2 - 5, y - 2, tw + 10, 18, 5); g.fill();
      g.fillStyle = "#e9e2d0"; g.fillText(text, x, y);
    }
    function sideSky(g, ts) {
      const sky = g.createLinearGradient(0, 0, 0, HZ);
      sky.addColorStop(0, "#030209"); sky.addColorStop(1, "#0d1022");
      g.fillStyle = sky; g.fillRect(0, 0, W, HZ);
      g.strokeStyle = "rgba(220, 210, 255, .18)"; g.lineWidth = 3; g.beginPath(); g.arc(840, 60, 25, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#000"; g.beginPath(); g.arc(840, 60, 22, 0, Math.PI * 2); g.fill();
      VY.waves(g, { top: HZ, bottom: H, t: ts * 1000, rows: 7, gap: 15, w: 40, h: 6, dur: 4.5, opacity: 0.35 });
    }
    function railDeck(g) {
      g.fillStyle = "#3a2a1e"; g.fillRect(0, RAIL, W, 12);
      for (let x = 14; x < W; x += 56) g.fillRect(x, RAIL + 12, 9, 34);
      g.fillStyle = "#2a1d14"; g.fillRect(0, RAIL + 46, W, H - RAIL - 46);
      g.strokeStyle = "rgba(0, 0, 0, .3)"; g.lineWidth = 1.5;
      for (let y = RAIL + 58; y < H; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    }
    const crew = (g, t, y) => VY.crew(g, ctx, t, y);
    // Defeated: falls (or sinks) and fades. -> null (not defeated) | seconds since | false (long gone)
    const goneOf = (down, id, t) => (down[id] ? ((t - down[id]) / 1000 > FADE ? false : (t - down[id]) / 1000) : null);
    function fall(g, gone, dist = 220) {
      if (gone == null) return;
      g.translate(0, gone * gone * dist / 1.6); g.globalAlpha *= Math.max(0, 1 - gone / FADE);
    }

    function faerie(g, x, y, color, t, ph) {
      // Glow, four fast-flapping wings, dark slender body, head with spiky dark hair, glowing eyes, an orb, dust.
      const glow = g.createRadialGradient(x, y, 2, x, y, 60);
      glow.addColorStop(0, rgba(color, 0.28)); glow.addColorStop(1, rgba(color, 0));
      g.fillStyle = glow; g.fillRect(x - 60, y - 60, 120, 120);
      const flap = 0.3 + 0.7 * Math.abs(Math.sin(t * 26 + ph));
      g.fillStyle = rgba(color, 0.18); g.strokeStyle = rgba(color, 0.55); g.lineWidth = 1.2;
      for (const s of [-1, 1]) {
        g.beginPath(); g.ellipse(x + s * 16 * flap, y - 10, 18 * flap, 9, s * -0.6, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(x + s * 11 * flap, y + 6, 11 * flap, 6, s * 0.5, 0, Math.PI * 2); g.fill(); g.stroke();
      }
      g.strokeStyle = "#141018"; g.lineWidth = 2.2; g.lineCap = "round";
      g.beginPath(); g.moveTo(x - 2, y + 14); g.lineTo(x - 5 + Math.sin(t * 3 + ph) * 2, y + 30); g.moveTo(x + 2, y + 14); g.lineTo(x + 4 + Math.sin(t * 3 + ph + 1) * 2, y + 29); g.stroke();
      g.fillStyle = "#141018";
      g.beginPath(); g.ellipse(x, y + 2, 5.5, 14, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x, y - 17, 7, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(x - 7, y - 19); g.lineTo(x - 10, y - 30); g.lineTo(x - 3, y - 23); g.lineTo(x, y - 33); g.lineTo(x + 3, y - 23); g.lineTo(x + 10, y - 30); g.lineTo(x + 7, y - 19); g.fill();
      g.fillStyle = color;
      g.beginPath(); g.arc(x - 2.6, y - 17, 1.6, 0, Math.PI * 2); g.arc(x + 2.6, y - 17, 1.6, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + 10, y + 3 + Math.sin(t * 4 + ph) * 2, 3.5, 0, Math.PI * 2); g.fill();
      for (let i = 0; i < 6; i++) {
        const f = ((t * 0.7 + i / 6 + ph) % 1);
        g.fillStyle = rgba(color, 0.7 * (1 - f));
        g.beginPath(); g.arc(x + Math.sin(i * 2.1 + ph) * 8, y + 22 + f * 40, 1.6, 0, Math.PI * 2); g.fill();
      }
    }

    // A Scylla neck: a thick curve from (x0, y0) to the head at (x1, y1), with a paler belly line.
    function neck(g, x0, y0, x1, y1, w, bend) {
      const cx = (x0 + x1) / 2 + bend, cy = (y0 + y1) / 2;
      g.lineCap = "round";
      g.strokeStyle = SCALE; g.lineWidth = w;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
      g.strokeStyle = SCALE2; g.lineWidth = w * 0.35;
      g.beginPath(); g.moveTo(x0 + w * 0.15, y0); g.quadraticCurveTo(cx + w * 0.15, cy, x1 + w * 0.1, y1); g.stroke();
    }
    // A Scylla head facing the viewer, scowling; now and then the forked tongue flicks out.
    function head(g, x, y, s, ts, ph) {
      g.save(); g.translate(x, y); g.scale(s, s);
      g.fillStyle = SCALE;
      for (const k of [-1, 1]) for (const [a, b, c] of [[[8, -24], [20, -38], [16, -20]], [[18, -16], [32, -26], [24, -8]]]) {
        g.beginPath(); g.moveTo(k * a[0], a[1]); g.lineTo(k * b[0], b[1]); g.lineTo(k * c[0], c[1]); g.fill();
      }
      g.beginPath();
      g.moveTo(0, -28); g.quadraticCurveTo(26, -26, 26, -4); g.quadraticCurveTo(24, 14, 11, 28);
      g.quadraticCurveTo(0, 34, -11, 28); g.quadraticCurveTo(-24, 14, -26, -4); g.quadraticCurveTo(-26, -26, 0, -28);
      g.fill(); g.strokeStyle = "#0c1312"; g.lineWidth = 2; g.stroke();
      g.strokeStyle = SCALE2; g.lineWidth = 1.2;
      for (const [cx, cy] of [[0, -22], [-7, -18], [7, -18], [0, -14]]) { g.beginPath(); g.moveTo(cx - 3.5, cy - 2); g.lineTo(cx, cy + 1.5); g.lineTo(cx + 3.5, cy - 2); g.stroke(); }
      const eg = g.createRadialGradient(0, -5, 2, 0, -5, 30);
      eg.addColorStop(0, "rgba(255, 74, 58, .25)"); eg.addColorStop(1, "rgba(255, 74, 58, 0)");
      g.fillStyle = eg; g.fillRect(-30, -35, 60, 60);
      g.fillStyle = EYE;
      for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * 12, -5, 5.5, 3.6, k * 0.35, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = "#000";
      for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * 12, -5, 1.2, 3.2, 0, 0, Math.PI * 2); g.fill(); }
      // Brows down toward the middle: a scowl.
      g.strokeStyle = "#0c1312"; g.lineWidth = 3.5; g.lineCap = "round";
      for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 21, -15); g.lineTo(k * 5, -8); g.stroke(); }
      g.fillStyle = "#0c1312";
      for (const k of [-1, 1]) { g.beginPath(); g.arc(k * 4, 21, 1.6, 0, Math.PI * 2); g.fill(); }
      g.lineWidth = 2; g.beginPath(); g.moveTo(-13, 12); g.quadraticCurveTo(0, 8, 13, 12); g.stroke();
      const flick = Math.sin(ts * 1.7 + ph * 2.3);
      if (flick > 0.82) {
        const k = (flick - 0.82) / 0.18, len = 8 + 22 * k;
        g.strokeStyle = "#c0303a"; g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(0, 30); g.lineTo(0, 30 + len); g.lineTo(-5, 36 + len); g.moveTo(0, 30 + len); g.lineTo(5, 36 + len); g.stroke();
      }
      g.restore();
    }

    function tentacle(g, x0, y0, len, ts, ph, w, color = KRAK) {
      g.strokeStyle = color; g.lineWidth = w; g.lineCap = "round";
      const a = Math.sin(ts * 1.3 + ph);
      g.beginPath(); g.moveTo(x0, y0);
      g.bezierCurveTo(x0 + a * 30, y0 - len * 0.4, x0 + 40 + a * 40, y0 - len * 0.8, x0 + 20 + a * 60, y0 - len);
      g.stroke();
    }
    function kraken(g, x, y, ts) {
      for (let i = 0; i < 8; i++) tentacle(g, 30 + i * 128, RAIL + 20, 150 + (i % 3) * 55, ts * 0.8, i * 1.7, 24 - (i % 2) * 7);
      g.fillStyle = KRAK;
      g.beginPath(); g.ellipse(x, y + 10, 270, 160, 0, Math.PI, 0); g.fill();
      g.fillStyle = "rgba(77, 107, 92, .35)";
      for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(x - 200 + ((i * 97) % 400), y - 30 - ((i * 53) % 110), 5 + (i % 4) * 3, 0, Math.PI * 2); g.fill(); }
      const blink = Math.sin(ts * 0.5) > 0.97 ? 0.2 : 1;
      g.fillStyle = "#d9a441";
      for (const k of [-1, 1]) { g.beginPath(); g.ellipse(x + k * 95, y - 55, 18, 11 * blink, k * 0.15, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = "#000";
      for (const k of [-1, 1]) { g.beginPath(); g.ellipse(x + k * 95, y - 55, 4, 10 * blink, 0, 0, Math.PI * 2); g.fill(); }
    }

    /* ---------- the views ---------- */
    const VIEWS = {
      lookout(g, t, ts) {
        sideSky(g, ts);
        g.fillStyle = "#9a8f7a"; g.font = "italic 22px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("Nothing out there. Yet.", W / 2, 150);
        railDeck(g); crew(g, t);
      },
      faeries(g, t, ts, F, down) {
        sideSky(g, ts);
        const n = F.enemies.length;
        F.enemies.forEach((e, i) => {
          const gone = goneOf(down, e.id, t);
          if (gone === false) return;
          const ph = i * 1.37;
          const x = (n === 1 ? W / 2 : 110 + i * ((W - 220) / (n - 1))) + Math.sin(ts * 0.7 + ph) * 26;
          const y = 150 + (i % 2) * 55 + Math.sin(ts * 1.6 + ph) * 14;
          g.save(); fall(g, gone); faerie(g, x, y, ELEMENT[e.look] || "#cccccc", ts, ph); g.restore();
          if (gone == null) label(g, e.name, x, y + 40);
        });
        railDeck(g); crew(g, t);
      },
      bubbles(g, t, ts) {
        sideSky(g, ts);
        // Something big under the surface, and bubbles breaking at three spots.
        g.fillStyle = "rgba(0, 0, 0, .35)";
        g.beginPath(); g.ellipse(480 + Math.sin(ts * 0.3) * 160, RAIL - 12, 210, 22, 0, 0, Math.PI * 2); g.fill();
        const spots = [250, 500, 720];
        spots.forEach((cx, k) => {
          const r = ((ts * 0.6 + k * 0.37) % 1);
          g.strokeStyle = `rgba(170, 200, 230, ${0.35 * (1 - r)})`; g.lineWidth = 1.5;
          g.beginPath(); g.ellipse(cx, RAIL - 30, 10 + r * 50, 3 + r * 8, 0, 0, Math.PI * 2); g.stroke();
        });
        for (let i = 0; i < 36; i++) {
          const cx = spots[i % 3] + Math.sin(i * 12.9) * 26, f = ((ts * 0.8 + i * 0.137) % 1);
          g.strokeStyle = `rgba(190, 220, 245, ${0.75 * (1 - f)})`; g.lineWidth = 1.3;
          g.beginPath(); g.arc(cx + Math.sin(ts * 3 + i) * 3, RAIL - 4 - f * 72, 2 + (i * 7) % 5, 0, Math.PI * 2); g.stroke();
        }
        railDeck(g); crew(g, t);
      },
      onehead(g, t, ts, F, down) {
        sideSky(g, ts);
        // The first head not defeated rises; one just defeated drops away behind it.
        let shown = false;
        F.enemies.forEach((e, i) => {
          const gone = goneOf(down, e.id, t);
          if (gone === false || (gone == null && shown)) return;
          if (gone == null) shown = true;
          const sway = Math.sin(ts * 0.9 + i) * 40, x = W * 0.52 + sway, y = 125 + Math.sin(ts * 1.3 + i) * 10;
          g.save(); fall(g, gone, 260);
          neck(g, W * 0.48, RAIL + 10, x, y + 30, 44, -90 + sway * 0.5);
          head(g, x, y, 1.6, ts, i);
          g.restore();
          if (gone == null) label(g, e.name, x, y - 85);
        });
        // Ripples where the neck leaves the water.
        g.strokeStyle = "rgba(170, 200, 230, .25)"; g.lineWidth = 1.5;
        for (let k = 0; k < 3; k++) { const r = ((ts * 0.5 + k / 3) % 1); g.beginPath(); g.ellipse(W * 0.48, RAIL - 8, 30 + r * 90, 4 + r * 9, 0, 0, Math.PI * 2); g.stroke(); }
        railDeck(g); crew(g, t);
      },
      above(g, t, ts, F, down) {
        // Looking up: the monster arches over the ship, its heads hanging down at the crew.
        const sky = g.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, "#020107"); sky.addColorStop(1, "#0f1226");
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
        const lift = Math.sin(ts * 0.6) * 6;
        g.fillStyle = SCALE;
        g.beginPath(); g.ellipse(W / 2, -70 + lift, 560, 150, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = SCALE2; g.lineWidth = 2;
        for (let i = 0; i < 18; i++) { const x = 40 + i * 50; g.beginPath(); g.arc(x, 40 + lift - Math.abs(x - W / 2) * 0.12, 16, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
        const n = F.enemies.length;
        F.enemies.forEach((e, i) => {
          const gone = goneOf(down, e.id, t);
          if (gone === false) return;
          const ph = i * 2.1, bx = n === 1 ? W / 2 : 180 + i * ((W - 360) / (n - 1));
          const x = bx + Math.sin(ts * 1.1 + ph) * 34, y = (i === 1 ? 225 : 195) + Math.cos(ts * 0.8 + ph) * 16 + lift;
          g.save(); fall(g, gone, 300);
          neck(g, bx + (i - 1) * 40, 40 + lift, x, y - 20, 46, Math.sin(ts * 0.7 + ph) * 60);
          head(g, x, y, 1.8, ts, ph);
          g.restore();
          if (gone == null) label(g, e.name, x, y + 72);
        });
        railDeck(g); crew(g, t);
      },
      kraken(g, t, ts, F, down) {
        sideSky(g, ts);
        const e = F.enemies[0], gone = e ? goneOf(down, e.id, t) : false;
        if (gone !== false) {
          g.save(); fall(g, gone, 160); kraken(g, W / 2, RAIL - 20 + Math.sin(ts * 0.7) * 6, ts); g.restore();
        }
        railDeck(g);
        // Two tentacles curl over the rail in front.
        if (gone !== false) {
          g.save(); fall(g, gone, 160);
          tentacle(g, 120, RAIL + 60, 120, ts * 0.9, 0.5, 20, KRAK2);
          tentacle(g, 820, RAIL + 60, 110, ts * 0.9, 2.4, 18, KRAK2);
          g.restore();
          if (gone == null) label(g, e.name, W / 2, 70);
        }
        crew(g, t);
      },
      tentacle(g, t, ts, F, down) {
        // Top-down on the deck: planks, the rails at top and bottom, the tentacle lying across.
        g.fillStyle = "#2a1d14"; g.fillRect(0, 0, W, H);
        g.strokeStyle = "rgba(0, 0, 0, .3)"; g.lineWidth = 1.5;
        for (let x = 0; x < W; x += 38) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
        for (let x = 0; x < W; x += 38) for (let y = ((x / 38) % 3) * 70; y < H; y += 210) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 38, y); g.stroke(); }
        g.fillStyle = "#3a2a1e"; g.fillRect(0, 0, W, 22); g.fillRect(0, H - 22, W, 22);
        const e = F.enemies[0], gone = e ? goneOf(down, e.id, t) : false;
        if (gone !== false) {
          const wv = Math.sin(ts * 0.9) * 30, slide = gone ? gone * gone * 300 : 0;
          const P = [[W * 0.28 + slide, -60], [W * 0.62 + wv + slide, H * 0.3], [W * 0.3 - wv + slide, H * 0.72], [W * 0.66 + slide, H + 60]];
          const at = (u) => { const v = 1 - u; return [0, 1].map((k) => v * v * v * P[0][k] + 3 * v * v * u * P[1][k] + 3 * v * u * u * P[2][k] + u * u * u * P[3][k]); };
          const wOf = (u) => 74 - u * 30;
          g.save(); if (gone) g.globalAlpha = Math.max(0, 1 - gone / FADE);
          for (const [dx, col] of [[14, "rgba(0, 0, 0, .35)"], [0, KRAK]]) {
            g.fillStyle = col;
            for (let i = 0; i <= 90; i++) { const u = i / 90, [x, y] = at(u); g.beginPath(); g.arc(x + dx, y + dx, wOf(u) / 2, 0, Math.PI * 2); g.fill(); }
          }
          // The underside and its suckers, along one edge.
          for (let i = 2; i < 90; i += 4) {
            const u = i / 90, [x, y] = at(u), [x2, y2] = at(u + 0.01), len = Math.hypot(x2 - x, y2 - y) || 1;
            const nx = -(y2 - y) / len, ny = (x2 - x) / len, r = wOf(u) * 0.14, off = wOf(u) * 0.28;
            g.fillStyle = "#c9b39a"; g.beginPath(); g.arc(x + nx * off, y + ny * off, r, 0, Math.PI * 2); g.fill();
            g.fillStyle = "#6e5a4a"; g.beginPath(); g.arc(x + nx * off, y + ny * off, r * 0.45, 0, Math.PI * 2); g.fill();
          }
          g.restore();
          if (gone == null) label(g, `${e.name}'s tentacle`, at(0.5)[0], at(0.5)[1] - 70);
        }
        crew(g, t, H - 44);
      },
      sharkinia(g, t, ts) {
        // Sharkinia on the horizon (DM 2026-12-05: Atlantis meets the Jetsons, home of the Sharkin): a
        // glowing glass dome on the sea, saucer-topped towers on slim stalks, ring walls and arches at
        // the waterline, a gold fin spire, little flying pods. It glows in the A'sol dark.
        sideSky(g, ts);
        const CX = W / 2, BASE = HZ + 8, TEAL = "120, 230, 230", GOLD = "#f2c46a";
        const halo = g.createRadialGradient(CX, BASE - 40, 20, CX, BASE - 40, 420);
        halo.addColorStop(0, `rgba(${TEAL}, .22)`); halo.addColorStop(1, `rgba(${TEAL}, 0)`);
        g.fillStyle = halo; g.fillRect(0, 0, W, RAIL);
        const blink = (i) => 0.55 + 0.45 * Math.sin(ts * (0.8 + (i % 5) * 0.3) + i * 1.7);
        // Towers: [x, height, saucer width, extra]. Stalk, saucer (rim lights), a small dome on top.
        const TOWERS = [[250, 120, 70, "ring"], [318, 175, 54, "dome"], [395, 210, 64, ""], [565, 225, 72, "ring"], [642, 160, 58, "dome"], [712, 110, 66, ""]];
        TOWERS.forEach(([x, h, sw, extra], i) => {
          const top = BASE - h;
          g.fillStyle = "#16303a"; g.beginPath(); g.moveTo(x - 7, BASE); g.lineTo(x - 3, top); g.lineTo(x + 3, top); g.lineTo(x + 7, BASE); g.closePath(); g.fill();
          g.fillStyle = "#1d4a55"; g.beginPath(); g.ellipse(x, top, sw / 2, sw / 7, 0, 0, Math.PI * 2); g.fill();
          g.strokeStyle = `rgba(${TEAL}, .55)`; g.lineWidth = 1.5; g.stroke();
          g.fillStyle = `rgba(${TEAL}, .35)`; g.beginPath(); g.ellipse(x, top - sw / 9, sw / 4, sw / 6, 0, Math.PI, 0); g.fill();
          for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(255, 220, 140, ${0.9 * blink(i * 5 + k)})`; g.beginPath(); g.arc(x - sw * 0.36 + k * sw * 0.18, top + 1, 1.8, 0, Math.PI * 2); g.fill(); }
          if (extra === "ring") { g.strokeStyle = `rgba(${TEAL}, .5)`; g.lineWidth = 2; g.beginPath(); g.ellipse(x, top + h * 0.4, sw * 0.32, sw * 0.08, 0, 0, Math.PI * 2); g.stroke(); }
          if (extra === "dome") { g.fillStyle = GOLD; g.beginPath(); g.arc(x, top - sw / 6 - 4, 3, 0, Math.PI * 2); g.fill(); }
          // Windows down the stalk.
          for (let y = top + 18; y < BASE - 10; y += 16) { g.fillStyle = `rgba(${TEAL}, ${0.5 * blink(i + y)})`; g.fillRect(x - 1.5, y, 3, 5); }
        });
        // The great dome, sea glass with a lattice, towers faint inside.
        g.save();
        g.beginPath(); g.ellipse(CX, BASE, 150, 120, 0, Math.PI, 0); g.closePath(); g.clip();
        const dg = g.createLinearGradient(0, BASE - 120, 0, BASE);
        dg.addColorStop(0, `rgba(${TEAL}, .32)`); dg.addColorStop(1, "rgba(40, 120, 140, .5)");
        g.fillStyle = dg; g.fillRect(CX - 150, BASE - 120, 300, 120);
        g.fillStyle = "rgba(20, 60, 70, .6)";
        for (const [x, h] of [[-80, 60], [-40, 85], [0, 100], [45, 75], [85, 55]]) { g.fillRect(CX + x - 6, BASE - h, 12, h); g.beginPath(); g.ellipse(CX + x, BASE - h, 16, 4, 0, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = `rgba(${TEAL}, .35)`; g.lineWidth = 1;
        for (let k = -4; k <= 4; k++) { g.beginPath(); g.ellipse(CX, BASE, Math.abs(k) * 37, 120, 0, Math.PI, 0); g.stroke(); }
        for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(CX - 150, BASE - k * 26); g.lineTo(CX + 150, BASE - k * 26); g.stroke(); }
        g.restore();
        g.strokeStyle = `rgba(${TEAL}, .8)`; g.lineWidth = 2; g.beginPath(); g.ellipse(CX, BASE, 150, 120, 0, Math.PI, 0); g.stroke();
        // The fin spire on top: a gold shark fin on a slim mast, a beacon pulsing.
        g.fillStyle = "#2c6470"; g.fillRect(CX - 3, BASE - 176, 6, 58);
        g.strokeStyle = `rgba(${TEAL}, .6)`; g.lineWidth = 1; g.strokeRect(CX - 3, BASE - 176, 6, 58);
        g.fillStyle = GOLD; g.beginPath(); g.moveTo(CX - 16, BASE - 172); g.quadraticCurveTo(CX - 4, BASE - 200, CX + 14, BASE - 215); g.quadraticCurveTo(CX + 8, BASE - 190, CX + 16, BASE - 172); g.closePath(); g.fill();
        const pulse = 0.5 + 0.5 * Math.sin(ts * 2);
        const bg2 = g.createRadialGradient(CX + 14, BASE - 215, 1, CX + 14, BASE - 215, 26);
        bg2.addColorStop(0, `rgba(255, 230, 160, ${0.8 * pulse})`); bg2.addColorStop(1, "rgba(255, 230, 160, 0)");
        g.fillStyle = bg2; g.fillRect(CX - 12, BASE - 241, 52, 52);
        // Ring walls with arches at the waterline (the near half of the rings).
        for (const [rx, ry, col] of [[330, 22, "#1a3540"], [250, 16, "#22424c"]]) {
          g.fillStyle = col; g.beginPath(); g.ellipse(CX, BASE + 4, rx, ry, 0, 0, Math.PI); g.lineTo(CX - rx, BASE + 4 - 12); g.ellipse(CX, BASE + 4 - 12, rx, ry, 0, Math.PI, 0, true); g.closePath(); g.fill();
          for (let k = 0; k < 13; k++) {
            const a = Math.PI * (k + 0.5) / 13, ax = CX - Math.cos(a) * rx, ay = BASE + 4 + Math.sin(a) * ry - 6;
            g.fillStyle = `rgba(${TEAL}, ${0.55 * blink(k + rx)})`; g.beginPath(); g.ellipse(ax, ay, 3.5, 4, 0, Math.PI, 0); g.fill();
          }
        }
        // Flying pods: little saucers gliding between the towers, a light trail behind.
        for (let i = 0; i < 4; i++) {
          const f = ((ts * (0.05 + i * 0.012) + i * 0.27) % 1), dir = i % 2 ? 1 : -1;
          const x = dir > 0 ? 220 + f * 520 : 740 - f * 520, y = BASE - 150 - (i % 3) * 28 + Math.sin(ts * 1.5 + i) * 4;
          g.strokeStyle = `rgba(${TEAL}, .35)`; g.lineWidth = 2; g.beginPath(); g.moveTo(x - dir * 34, y + 1); g.lineTo(x - dir * 8, y); g.stroke();
          g.fillStyle = "#2c6470"; g.beginPath(); g.ellipse(x, y, 9, 3, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = `rgba(${TEAL}, .7)`; g.beginPath(); g.ellipse(x, y - 2, 4, 3, 0, Math.PI, 0); g.fill();
        }
        // The city's lights on the water, shimmering, and bubbles from what's below the surface.
        for (let k = 0; k < 24; k++) {
          const x = CX - 300 + k * 26 + Math.sin(ts * 1.2 + k) * 6, y = BASE + 24 + (k % 4) * 10, w = 10 + (k % 3) * 8;
          g.fillStyle = `rgba(${k % 5 ? TEAL : "255, 210, 140"}, ${0.18 * blink(k)})`; g.fillRect(x, y, w, 2);
        }
        for (let i = 0; i < 14; i++) {
          const f = ((ts * 0.35 + i * 0.137) % 1), x = CX - 260 + ((i * 89) % 520);
          g.strokeStyle = `rgba(${TEAL}, ${0.5 * (1 - f)})`; g.lineWidth = 1;
          g.beginPath(); g.arc(x + Math.sin(ts * 2 + i) * 3, RAIL - 6 - f * 40, 1.5 + (i % 3), 0, Math.PI * 2); g.stroke();
        }
        railDeck(g); crew(g, t);
      },
      sharks(g, t, ts) {
        sideSky(g, ts);
        // Placeholder: magical fins circling in the water, glowing.
        for (let i = 0; i < 7; i++) {
          const sp = 40 + (i % 3) * 25, dir = i % 2 ? 1 : -1;
          const x = ((i * 157 + dir * ts * sp) % (W + 200) + W + 200) % (W + 200) - 100, y = HZ + 22 + (i % 4) * 16;
          g.strokeStyle = "rgba(120, 220, 255, .35)"; g.lineWidth = 2;
          g.beginPath(); g.moveTo(x - dir * 56, y + 4); g.lineTo(x - dir * 16, y + 2); g.stroke();
          g.fillStyle = "#3d4a57";
          g.beginPath(); g.moveTo(x + 16 * dir, y); g.quadraticCurveTo(x + 6 * dir, y - 28, x - 8 * dir, y - 34); g.quadraticCurveTo(x - 6 * dir, y - 14, x - 16 * dir, y); g.closePath(); g.fill();
          g.strokeStyle = "rgba(140, 230, 255, .8)"; g.lineWidth = 1.5; g.stroke();
        }
        railDeck(g); crew(g, t);
      },
    };

    return {
      frame(g) {
        const v = ctx.v, t = ctx.now, ts = t / 1000, fl = VY.flash(v.seed || 1, t);
        const now = VY.fightNow(ctx.world, v), { view, down, block } = now;
        const F = now.at === ctx.place ? now.fight : null; // the enemies are elsewhere: just the sea
        const draw = (F && view && VIEWS[view.look]) || VIEWS.lookout;
        g.save(); draw(g, t, ts, F ? { ...F, enemies: F.enemies || [] } : null, down); g.restore();
        if (fl > 0) { g.fillStyle = `rgba(200, 200, 255, ${fl * 0.22})`; g.fillRect(0, 0, W, H); }
        if (block) {
          g.fillStyle = "rgba(10, 8, 18, .8)"; g.fillRect(0, H - 160, W, 40);
          g.fillStyle = "#ff9f7b"; g.font = "600 17px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(block, W / 2, H - 140);
        }
      },
    };
  },
});
