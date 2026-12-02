/* Patch the Sail (world game "sail"): a long tear down the canvas, flapping in the wind. Stitch
   points along the tear light up one at a time, top to bottom: click each one as it lights. The
   sail billows and the view shakes, so the points keep moving.

   Each stitch scores half accuracy (1 anywhere in the inner 40% of the point, down to 0.5 at its
   edge) and half speed (1 if clicked within 0.6x the round's time per stitch of lighting up, at
   least 0.9 s; down to 0 at 2x it). A click that misses the lit point is a bad stitch: it counts as one more
   0-accuracy stitch and the point stays lit. Unstitched points at the end score 0. The round
   always runs to time: all stitched, it says so and waits.
   Score: 50 x accuracy (sum over stitches / (stitches + misses)) + 50 x speed (sum / stitches).

   Settings (world games[sail].practice / .real): stitches, size (point size, 1 = 30 px radius),
   shake (the view shaking), billow (the canvas bulging in the wind).
   Sounds by name: "stitch" (a good stitch), "miss" (a bad one). */

MG.register("sail", {
  create(ctx) {
    const { W, H, rng, motion, input, set } = ctx;
    const N = set.stitches ?? 20, R = 30 * (set.size ?? 1);
    const shake = set.shake ?? 1, billow = set.billow ?? 1;
    const PAR = (ctx.limit || 30) / N; // seconds per stitch the round allows
    const TAU = Math.PI * 2;

    /* ---------- the sail and the tear (seeded: the same for everyone) ---------- */
    const S = { l: 150, r: W - 150, t: 60, b: H - 70 }; // the sail's edges, before billowing
    const tx = W / 2 + rng.range(-90, 90), tw = rng.range(40, 80), tf = rng.range(0.008, 0.014), tp = rng.range(0, TAU);
    const tearX = (y) => tx + tw * Math.sin(y * tf + tp);
    const tear = []; // jagged line from near the top to near the bottom
    for (let y = S.t + 40; y <= S.b - 30; y += 12) tear.push({ x: tearX(y) + rng.range(-6, 6), y, w: rng.range(5, 13) });
    const stitches = Array.from({ length: N }, (_, i) => {
      const y = S.t + 60 + ((S.b - S.t - 110) * (i + 0.5)) / N;
      return { x: tearX(y), y, acc: null, at: null };
    });
    const ph = Array.from({ length: 6 }, () => rng.range(0, TAU));

    let cur = 0, litAt = 0, misses = 0, m = motion(0), now = 0;
    const pops = [], bad = [];

    // The wind's push at a point of the sail, and where that point is on screen right now.
    const disp = (x, y, t) => {
      const k = Math.sin(Math.PI * Math.min(1, Math.max(0, (y - S.t) / (S.b - S.t)))); // edges are lashed
      return {
        x: billow * k * (12 * Math.sin(1.7 * t + y * 0.011 + ph[0]) + 7 * Math.sin(2.9 * t + x * 0.017 + ph[1])),
        y: billow * k * 6 * Math.sin(2.1 * t + x * 0.013 + ph[2]),
      };
    };
    // The view: mostly big slow sways (a few seconds each, uneven so it doesn't repeat), the ship's
    // motion, and only a faint fast tremor.
    const view = (t) => ({
      x: shake * (m.x * 1.2 + 26 * Math.sin(0.8 * t + ph[3]) + 13 * Math.sin(1.9 * t + ph[4]) + 1 * Math.sin(29 * t + ph[4])),
      y: shake * (m.y * 1.2 + 16 * Math.sin(1.1 * t + ph[5]) + 9 * Math.sin(2.4 * t + ph[3]) + 0.8 * Math.sin(33 * t + ph[5])),
      a: shake * (m.roll * 1.5 + 0.035 * Math.sin(0.6 * t + ph[4] + ph[5])),
    });
    const at = (p, t, v = view(t)) => {
      const d = disp(p.x, p.y, t), x = p.x + d.x - W / 2, y = p.y + d.y - H / 2, c = Math.cos(v.a), s = Math.sin(v.a);
      return { x: W / 2 + x * c - y * s + v.x, y: H / 2 + x * s + y * c + v.y };
    };

    const FAST = Math.max(0.9, PAR * 0.6), SLOW = Math.max(FAST + 0.5, PAR * 2);
    const speed = (dt) => Math.max(0, Math.min(1, 1 - (dt - FAST) / (SLOW - FAST)));
    const aim = (d) => (d <= 0.4 * R ? 1 : 1 - (0.5 * (d - 0.4 * R)) / (0.6 * R));
    const score = () => {
      const acc = stitches.reduce((a, s) => a + (s.acc ?? 0), 0) / (N + misses);
      const spd = stitches.reduce((a, s) => a + (s.at == null ? 0 : s.spd), 0) / N;
      return 50 * acc + 50 * spd;
    };

    /* ---------- art ---------- */
    function sky(g, t) {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, "#3d4652"); gr.addColorStop(1, "#1f262f");
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(190, 200, 210, .08)"; // scudding cloud
      for (let i = 0; i < 5; i++) {
        const x = ((i * 260 + t * (40 + i * 9)) % (W + 400)) - 200, y = 60 + i * 110;
        g.beginPath(); g.ellipse(x, y, 180, 34, 0, 0, TAU); g.fill();
      }
    }

    // The canvas as a grid of small quads, each corner pushed by the wind.
    function sail(g, t, v) {
      const cols = 12, rows = 10, P = [];
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
        const x = S.l + ((S.r - S.l) * i) / cols, y = S.t + ((S.b - S.t) * j) / rows;
        P.push(at({ x, y }, t, v));
      }
      const p = (i, j) => P[j * (cols + 1) + i];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1);
        const shade = 0.08 * ((b.x - a.x) / ((S.r - S.l) / cols) - 1); // stretched = lit, bunched = shadowed
        g.fillStyle = `rgb(${226 + 120 * shade | 0}, ${214 + 120 * shade | 0}, ${184 + 110 * shade | 0})`;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.closePath(); g.fill();
        g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.stroke(); // hide the seams between quads
      }
      g.strokeStyle = "rgba(120, 100, 70, .45)"; g.lineWidth = 1.5; // panel seams
      for (let j = 1; j < rows; j += 2) { g.beginPath(); for (let i = 0; i <= cols; i++) (i ? g.lineTo(p(i, j).x, p(i, j).y) : g.moveTo(p(i, j).x, p(i, j).y)); g.stroke(); }
      g.strokeStyle = "#8a7552"; g.lineWidth = 6; // bolt rope round the edge
      g.beginPath();
      for (let i = 0; i <= cols; i++) g.lineTo(p(i, 0).x, p(i, 0).y);
      for (let j = 0; j <= rows; j++) g.lineTo(p(cols, j).x, p(cols, j).y);
      for (let i = cols; i >= 0; i--) g.lineTo(p(i, rows).x, p(i, rows).y);
      for (let j = rows; j >= 0; j--) g.lineTo(p(0, j).x, p(0, j).y);
      g.closePath(); g.stroke();
      // The yard it hangs from.
      const y0 = p(0, 0), y1 = p(cols, 0);
      g.strokeStyle = "#4a3320"; g.lineWidth = 14; g.lineCap = "round";
      g.beginPath(); g.moveTo(y0.x - 40, y0.y - 10); g.lineTo(y1.x + 40, y1.y - 10); g.stroke(); g.lineCap = "butt";
    }

    // The tear: open (sky through it) where not stitched yet, a closed seam where it is.
    function rip(g, t, v) {
      const closedTo = cur ? stitches[cur - 1].y + (cur >= N ? 999 : 0) : -1;
      const L = [], Rr = [];
      for (const p of tear) {
        const open = p.y > closedTo ? 1 : 0.12;
        L.push(at({ x: p.x - p.w * open, y: p.y }, t, v)); Rr.push(at({ x: p.x + p.w * open, y: p.y }, t, v));
      }
      g.fillStyle = "#1a2129";
      g.beginPath(); L.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
      for (let i = Rr.length - 1; i >= 0; i--) g.lineTo(Rr[i].x, Rr[i].y);
      g.closePath(); g.fill();
      g.strokeStyle = "rgba(240, 232, 210, .9)"; g.lineWidth = 1.5; // frayed threads at the edges
      for (let i = 0; i < L.length; i += 2) {
        if (tear[i].y <= closedTo) continue;
        const a = L[i], b = Rr[i];
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(a.x + 6, a.y + 4); g.moveTo(b.x, b.y); g.lineTo(b.x - 6, b.y + 3); g.stroke();
      }
    }

    function thread(g, t, v) {
      if (!cur) return;
      g.strokeStyle = "#6e3b1f"; g.lineWidth = 2.5; g.beginPath();
      for (let i = 0; i < cur; i++) { // a zigzag across the seam through each stitch
        const s = stitches[i], a = at({ x: s.x - 11, y: s.y - 5 }, t, v), b = at({ x: s.x + 11, y: s.y + 5 }, t, v);
        i ? g.lineTo(a.x, a.y) : g.moveTo(a.x, a.y); g.lineTo(b.x, b.y);
      }
      g.stroke();
      for (let i = 0; i < cur; i++) { const p = at(stitches[i], t, v); g.fillStyle = "#4a2612"; g.beginPath(); g.arc(p.x, p.y, 3, 0, TAU); g.fill(); }
    }

    return {
      update(dt, t) {
        now = t; m = motion(t);
        for (const e of input.take()) {
          if (e.type !== "down" || e.button !== 0 || cur >= N) continue;
          const s = stitches[cur], p = at(s, t), d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d <= R) {
            s.acc = aim(d); s.at = t; s.spd = speed(t - litAt);
            pops.push({ ...p, t }); cur++; litAt = t; ctx.sound("stitch");
          } else { misses++; bad.push({ x: e.x, y: e.y, t }); ctx.sound("miss"); }
        }
        while (pops.length && t - pops[0].t > 0.4) pops.shift();
        while (bad.length && t - bad[0].t > 0.5) bad.shift();
        ctx.canvas.style.cursor = "crosshair";
      },

      draw(g, t) {
        const v = view(t);
        sky(g, t);
        sail(g, t, v);
        rip(g, t, v);
        thread(g, t, v);
        if (cur < N) {
          const p = at(stitches[cur], t, v), pulse = 1 + 0.06 * Math.sin(t * 9);
          g.beginPath(); g.arc(p.x, p.y, R * pulse, 0, TAU);
          g.fillStyle = "rgba(246, 194, 122, .3)"; g.fill();
          g.strokeStyle = "#f6c27a"; g.lineWidth = 2.5; g.stroke();
          g.beginPath(); g.arc(p.x, p.y, Math.max(3, R * 0.14), 0, TAU); g.fillStyle = "#f6c27a"; g.fill();
          for (let i = cur + 1; i < Math.min(N, cur + 3); i++) { // the next ones, faint
            const q = at(stitches[i], t, v);
            g.beginPath(); g.arc(q.x, q.y, 4, 0, TAU); g.fillStyle = "rgba(246, 194, 122, .45)"; g.fill();
          }
        }
        for (const f of pops) {
          const k = (t - f.t) / 0.4;
          g.strokeStyle = `rgba(255, 244, 214, ${1 - k})`; g.lineWidth = 3;
          g.beginPath(); g.arc(f.x, f.y, 6 + 28 * k, 0, TAU); g.stroke();
        }
        for (const b of bad) {
          const k = (t - b.t) / 0.5;
          g.strokeStyle = `rgba(255, 107, 107, ${1 - k})`; g.lineWidth = 3;
          g.beginPath(); g.moveTo(b.x - 8, b.y - 8); g.lineTo(b.x + 8, b.y + 8); g.moveTo(b.x + 8, b.y - 8); g.lineTo(b.x - 8, b.y + 8); g.stroke();
        }
        g.fillStyle = "rgba(10, 8, 18, .6)"; g.fillRect(0, H - 34, W, 34);
        g.font = "15px system-ui, sans-serif"; g.textBaseline = "middle"; g.fillStyle = "#f4ead2";
        g.textAlign = "left"; g.fillText(`Stitches: ${cur}/${N}`, 16, H - 17);
        g.textAlign = "right"; g.fillText(`Misses: ${misses}`, W - 16, H - 17);
        g.textAlign = "center"; g.fillStyle = "#b9ad95";
        g.fillText("Click each glowing point as it lights up · close to the center, and quick", W / 2, H - 17);
        if (cur >= N) {
          g.fillStyle = "rgba(10, 8, 18, .6)"; g.fillRect(0, 40, W, 50);
          g.fillStyle = "#f6c27a"; g.font = "600 26px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText("Sail patched!", W / 2, 65);
        }
      },

      score, // no done(): all stitched, it says so and the round runs to time
    };
  },
});
