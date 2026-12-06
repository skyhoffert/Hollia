/* Shared pieces for the voyage page and its stations (server: Hollia-backend/server/tools/voyage.js,
   which explains the ship's state). The ship is computed from values-at-a-time on the server clock,
   the same way the server does it: VY.angleAt, VY.hereOf, VY.posOf.

   A station is one file, stations/<station>.js (station = the world's places[].station), that registers:

     VY.register("pilot", {
       create(ctx) -> {
         frame(g, dt)   draw (and update) one frame on the station canvas, VY.W x VY.H
         stop?()        the player left the station
       }
     })

   ctx: { W, H, world, me (my id), v (getter: shared.voyage), now (getter: the ship's clock, server ms,
          frozen while held), players (getter), send(msg) (voyage ops, t filled in), input (MG.input on
          the station canvas, from ../minigames/kit.js), canvas, sound(name) }
   Stations without a file show the stand-in (the page's own). Desktop only: mouse and keyboard. */

window.VY = (() => {
  const W = 960, H = 440;
  const stations = {};
  const register = (id, def) => (stations[id] = def);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const LANES = ["left", "straight", "right"];

  // The ship's clock (server ms): frozen while held, stopped once it's over.
  const shipNow = (v, serverNow) => (v?.status === "held" ? v.heldAt : v?.status === "ended" ? v.endedAt : serverNow);
  const angleAt = (w, t) => clamp(w.a + (w.rate || 0) * (t - w.at) / 1000, -1, 1);
  // The band the wheel is in, or the nearest: always a lane (no steering between lanes, DM 2026-12-05).
  // Same as the server's laneOf (Hollia-backend/server/tools/voyage.js).
  const laneOf = (bands, a) => {
    const off = (l) => (bands?.[l] ? Math.max(bands[l][0] - a, 0, a - bands[l][1]) : Infinity);
    return LANES.reduce((best, l) => (off(l) < off(best) ? l : best), "straight");
  };

  // The ship's heading at t: the wheel's average over the last `secs` s (wheel.past, then the wheel
  // now). Same as the server's headingAt (Hollia-backend/server/tools/voyage.js).
  const headingAt = (w, t, secs) => {
    const segs = [...(w.past || []), w], N = 60, span = Math.max(0, secs) * 1000;
    if (!span) return angleAt(w, t);
    let sum = 0;
    for (let k = 0; k < N; k++) {
      const s = t - span + (span * (k + 0.5)) / N;
      let seg = segs[0];
      for (const x of segs) if (x.at <= s) seg = x;
      sum += angleAt(seg, s);
    }
    return sum / N;
  };

  // Where a player is at time t: a place id, or null while walking.
  const hereOf = (p, t) => (!p.walk ? p.at : t >= p.walk.arriveAt ? p.walk.to : null);
  // Their spot on the deck map at time t (map units), and how far along a walk (0-1).
  function posOf(world, p, t) {
    // walk.from: where they changed their mind mid-walk (else they set off from the place they were at).
    const A = p.walk?.from || world.places[p.at] || world.places[world.meta.start];
    if (!p.walk || t >= p.walk.arriveAt) { const B = world.places[p.walk?.to] || A; return { x: B.x, y: B.y, f: 1 }; }
    const B = world.places[p.walk.to], f = clamp((t - p.walk.leftAt) / Math.max(1, p.walk.arriveAt - p.walk.leftAt), 0, 1);
    return { x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f, f };
  }
  // from: a place id or a point { x, y } (mid-walk). v: the ship (broken places slow every trip).
  const tripSecs = (world, from, to, foot = 1, v = null) => {
    const A = typeof from === "string" ? world.places[from] : from, B = world.places[to];
    return (Math.hypot(B.x - A.x, B.y - A.y) / (world.walk?.speed || 40)) * foot * slowOf(world, v);
  };
  // Broken places with broken.walk (the deck): every trip takes that much longer. Same as the server's slowOf.
  const slowOf = (world, v) => Object.keys(v?.fixes || {}).reduce((m, id) => m * (world.places[id]?.broken?.walk || 1), 1);
  // Is this place broken now, and what does that do (world.places[id].broken)?
  const brokenOf = (world, v, id) => (v?.fixes?.[id] ? world.places[id]?.broken || {} : null);

  // A smooth wander in [-1, 1] from t (seconds): the same for everyone with the same seed.
  function noise(seed) {
    const r = MG.rng(seed);
    const w = [0, 1, 2].map((i) => ({ f: r.range(0.15, 0.45) * (i + 1), p: r.range(0, 6.283), a: 1 / (i + 1) }));
    const sum = w.reduce((s, x) => s + x.a, 0);
    return (t) => w.reduce((s, x) => s + Math.sin(t * x.f * 6.283 + x.p) * x.a, 0) / sum;
  }

  // Lightning over the whole sea, from the voyage seed and the server clock: 0 (dark) to 1 (the flash).
  // One chance every 6 s; about two in three slots get a flash, some with a flicker after it.
  function flash(seed, t) {
    const SLOT = 6000, k = Math.floor(t / SLOT);
    let out = 0;
    for (const s of [k, k - 1]) {
      const r = MG.rng((seed ^ Math.imul(s + 1, 0x27d4eb2d)) >>> 0);
      if (r() < 0.35) continue;
      const at = s * SLOT + r() * 4500, dur = 140 + r() * 160;
      const hit = (start) => (t >= start && t < start + dur ? 1 - (t - start) / dur : 0);
      out = Math.max(out, hit(at), r() < 0.5 ? 0.6 * hit(at + dur + 90) : 0);
    }
    return out;
  }

  // The sea: dark water with drifting wave lines, the same look as the scene pages' waves (WAVES in
  // the backend's worlds/lib/art.js): simple sine lines sliding side to side, rows gap px apart, every
  // other row drifting the other way. The bottom row is nearest: fastest and brightest; each row up
  // (further off) a little slower and fainter. w = wavelength, h = wave
  // height, dur = seconds to slide two wavelengths. o: { top, bottom (filled dark; bottom null: no
  // fill), y (first row; default top + gap / 2), rows, gap, w, h, dur, color, opacity, width, x0, x1, t (ms) }
  function waves(g, o) {
    const { top, bottom, t, rows = 4, gap = 14, w = 40, h = 5, dur = 7, color = "201, 214, 226", opacity = 0.3, width = 1.5, x0 = 0, x1 = W } = o;
    if (bottom != null) { g.fillStyle = "#070b16"; g.fillRect(x0, top, x1 - x0, bottom - top); }
    const y0 = o.y ?? top + gap / 2, ts = t / 1000;
    g.lineWidth = width;
    for (let i = 0; i < rows; i++) {
      const far = rows - 1 - i; // 0 = the bottom row, nearest
      const ww = w + i * 6, d = dur + far * 1.3, dir = i % 2 ? -1 : 1, y = y0 + gap * i;
      const off = (((ts / d) * ww * 2 * dir) % (ww * 2) + ww * 2) % (ww * 2);
      g.strokeStyle = `rgba(${color}, ${Math.max(0.03, opacity * (1 - far * 0.06))})`;
      g.beginPath();
      for (let x = x0 - ww * 2 + off; x < x1 + ww; x += ww) {
        g.moveTo(x, y); g.quadraticCurveTo(x + ww / 4, y - h, x + ww / 2, y); g.quadraticCurveTo(x + ww * 3 / 4, y + h, x + ww, y);
      }
      g.stroke();
    }
  }

  // The crew standing at this station (ctx.place), drawn side-on at height y; me with a white ring.
  function crew(g, ctx, t, y = H - 30) {
    const here = ctx.players.filter((p) => p.online && hereOf(p, t) === ctx.place);
    here.forEach((p, i) => {
      const x = (W / (here.length + 1)) * (i + 1);
      g.fillStyle = p.color || "#ccc";
      g.beginPath(); g.ellipse(x, y, 13, 18, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x, y - 26, 9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = p.id === ctx.me ? "#fff" : "rgba(0, 0, 0, .5)"; g.lineWidth = p.id === ctx.me ? 2.5 : 1.5;
      g.beginPath(); g.arc(x, y - 26, 9, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#e9e2d0"; g.font = "12px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "bottom";
      g.fillText(p.name, x, y - 38);
    });
  }
  // A line across the bottom of a station (what's going on here).
  function caption(g, text, y = H - 96) {
    g.font = "italic 17px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle";
    const tw = g.measureText(text).width;
    g.fillStyle = "rgba(8, 6, 14, .72)"; g.beginPath(); g.roundRect(W / 2 - tw / 2 - 16, y - 16, tw + 32, 32, 8); g.fill();
    g.fillStyle = "#d8ccb0"; g.fillText(text, W / 2, y);
  }
  // How far the ship rolls now (radians, small): the same for everyone, for scenes inside the ship.
  const rollOf = (seed, t) => { const n = (rollOf.n ||= {})[seed] ||= noise((seed ^ 0x3c6ef372) >>> 0); return n(t / 1000 * 0.6) * 0.035; };

  // A text button drawn on a canvas: { x, y, w, h } -> draw(g, label, on?) and hit(x, y).
  function button(x, y, w, h) {
    return {
      x, y, w, h,
      hit: (px, py) => px >= x && px <= x + w && py >= y && py <= y + h,
      draw(g, label, on) {
        g.fillStyle = on ? "#f6c27a" : "rgba(47, 39, 69, .9)";
        g.strokeStyle = on ? "#f6c27a" : "#6a5c8a"; g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill(); g.stroke();
        g.fillStyle = on ? "#2a1a10" : "#e9e2d0"; g.font = "600 15px system-ui, sans-serif";
        g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, x + w / 2, y + h / 2 + 1);
      },
    };
  }

  // The fight up (world.fights), what it shows now (one of its views; none: the lookouts show the
  // sea), where (at: a place with fight: true; old saves: the first lookout, same as the server's
  // lookoutOf), and the line when that view stops everyone walking (view.block; same as the server).
  function fightNow(world, v) {
    const fight = (world.fights || []).find((f) => f.id === v?.fight?.on) || null;
    const view = fight?.views?.find((x) => x.id === v.fight.view) || null;
    const ids = Object.keys(world.places || {}).filter((id) => world.places[id].fight);
    const at = fight ? v.fight.at || ids.find((id) => !world.places[id].station) || ids[0] || null : null;
    return { fight, view, at, down: v?.fight?.down || {}, block: view?.block || null, wall: view?.block ? view.wall ?? null : null };
  }
  // A walk from a point to a place that the fight view stops: across its wall (the kraken's
  // tentacle), or any walk when it blocks with no wall. Same as the server's blocked.
  const blocked = (fn, from, to) => !!fn.block && (fn.wall == null || (from.x < fn.wall) !== (to.x < fn.wall));

  return { W, H, LANES, stations, register, clamp, shipNow, angleAt, headingAt, laneOf, hereOf, posOf, tripSecs, slowOf, brokenOf, noise, flash, button, fightNow, blocked, waves, crew, caption, rollOf };
})();
