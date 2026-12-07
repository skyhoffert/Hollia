# Hollia protocol

How the browser pages (this repo) and the Hollia server talk. **Protocol version 1.**

The server is the source of truth for everything players share: where everyone is, inventories,
memory flags, minigames, the DM's controls. The pages draw what the server says and ask it to
change things. When a message changes, this file changes in the same commit (see "Changing the
protocol" at the end).

## Connection

- One WebSocket per page at `/ws` on the server: `wss://` when the page is https, `ws://` otherwise.
  The pages are hosted apart from the server (GitHub Pages), so they don't know where it is: the
  player types its address on the login page (`1.2.3.4:3001`, `example.org`, `wss://example.org/ws`;
  no path = `/ws`), or it comes in the link as `?server=...`. `Hollia.toWsUrl` in `client.js` turns it into the URL.
- Plain HTTP `GET /` on the server answers `Hollia server` (a reachability check); nothing else is served over HTTP.
- Every message is one JSON object with a string field `t` (its type). Anything else is ignored.
- Limits: 16 KB per message, 30 messages per second per connection (extra ones are dropped).
- The server pings every 30 s and drops connections that don't answer.
- **Requests and answers.** Messages that want an answer carry a `req` (any number the page picks);
  the answer is `<type>-result` with the same `req`. Anything the change caused (new inventory,
  flags, ...) is sent **before** the answer, so when the answer arrives the page is up to date.
- **Asset paths.** Sounds named by the server (`"sounds/x.ogg"`) are paths under the front end's
  root, not the server's.
- **Errors**: `error { code, message }`. `message` is player-facing text; `code` is one of:

  | code | when | the page should |
  |---|---|---|
  | `bad-json` | message wasn't JSON | (a bug) |
  | `slow-down` | too many failed logins from this IP (10 per 5 min) | show the message |
  | `not-joined` | a game message before `join` / `resume` | log in |
  | `bad-key` | key matches nobody (`join`), or not a DM key (`dm-login`) | show the message |
  | `bad-token` | saved session is unknown or expired | forget it, back to login |
  | `closed` | activity closed, or no access any more | forget the session, back to login |
  | `nothing-open` | personal key, but no activity open for them | wait and retry (login page: every 4 s) |
  | `bad-name` / `name-taken` | guest name invalid / in use | ask again |
  | `not-dm` | `dm` message without a DM login | DM page: back to its login |
  | `rejected` | a request that isn't allowed right now | show the message |
  | `server` | server bug | show the message |

## Logging in

Pages store things in `localStorage`: `hollia.session` (`{ token, name, activity, tool }`),
`hollia.key`, `hollia.guestName`, `hollia.dmKey`, `hollia.server` (the address as typed).

**Login page** (`index.html`, via `Hollia.login` in `client.js`): opens a socket just for this, sends

```
join { key, activity?, name?, bot? }
```

and gets one of:

| answer | meaning | next |
|---|---|---|
| `welcome {...}` | you're in (below) | save the session, go to `/tools/<activity.tool>/` |
| `choose { you: { name }, activities: [{ id, name }] }` | personal key, several activities open | `join` again with `activity` |
| `need-name { activity }` | a guest key (`activity` = its name) | `join` again with `name` (1-24 chars) |
| `dm-key {}` | the DM's key | save it as `hollia.dmKey`, go to `/dm/` |
| `error` | see the table above | |

`bot: true` marks a guest as a bot (simulated players): not logged, carries nothing.

**Tool pages** (`Hollia.connect`): open the socket and send `resume { token }` (the saved session).
Answer: `welcome`, or `error` `bad-token` / `closed`. On a dropped connection the page reconnects
(1 s, doubling to 8 s) and resumes again; every reconnect gets a fresh full `welcome`.

## welcome

The full state for this player, sent on every login, resume and DM reset of the activity.

```
welcome {
  protocol,                   the server's protocol version (see "Changing the protocol")
  token,                      session token (save it; resume with it)
  you: <player>,              yourself
  activity: { id, name, tool },
  players: [<player>],        everyone in the activity (yourself included)
  controls: <controls>,
  shared: <shared>,
  now,                        server clock (ms); pages keep the offset for timed things
  flags: [string],            your memory flags (world.* and character flags included)
  game: <game> | null,        a minigame you're in the middle of (refresh: carry on)
  items: <catalog>,           scenes and voyage tools: the item catalog
  inv: <inv>,                 scenes and voyage tools: your inventory
  place: <place>,             scenes and voyage tools: stashes and shop stock where you are (voyage: every
                              stash on the ship; it opens only at its place while that isn't broken)
  world: <world>              scenes, minigames and voyage tools: the whole world (see "The world")
}
```

### Shapes

- **`<player>`**: `{ id, name, color, bot, guest, online, hidden?, scene?, spot?, pos? }`. `scene` / `spot` /
  `pos` (where they are) are only there for players your character could see: you, anyone in your
  scene, anyone one exit away or in a view your scene shows (`remote`), and in a scene with
  positions only those on your position or one step from it. Everyone else's location stays secret.
  `hidden: true`: a character nobody else sees (the DM's own, roster `hidden`): only in its own list
  and `you` (and the DM page); left out of rounds and minigame casts; the voyage moves it instantly.
  Voyage tool: `{ ..., at, walk?, foot? }` for everyone (the deck is in plain view): `at` = the place
  they're at (or walked from), `walk: { to, leftAt, arriveAt, from? }` (server ms) while walking (`from: { x, y }` = where they changed course mid-walk, else they set off from `at`; arrived
  once the clock passes `arriveAt`), `foot` = walking-time multiplier for lost feet (absent = 1).
- **`<controls>`**: `{ move, interact, pack }`, each true while the DM has frozen it
  (`pack`: inventory hidden).
- **`<shared>`**: activity-wide state, everything optional:
  - `flags: { "world.<fact>": true }` (also in everyone's `flags` list)
  - `roam: { <roamerId>: { stage, until?, heldBy? } }`: `stage` = index in the roamer's route,
    `until` = server ms when it flies home, `heldBy` = player id it's waiting for
  - `roamStay: { <roamerId>: seconds }`: the DM's wait time per stop (overrides the world's `stay`)
  - `last: { <group>: sceneId }`: the last scene used in a remembering exclusive group (the spyglass)
  - `rounds: { <sceneId>: { n, endsAt, cast: [{ id, name }], answered: [playerId], log: [entry] } }`:
    timed rounds (the cave fight). `endsAt` = server ms or null. Log entries:
    `{ k: "round", n } | { k: "act", name, text } | { k: "idle", name } | { k: "dm", text }`
  - `mg: <mg>`: minigames tool only, the rounds (below)
  - `voyage: <voyage>`: voyage tool only, the ship (below)
- **`<catalog>`**: `{ <itemId>: { name, w, h, kind, custom?, spell?, price, desc, art, hold } }`.
  `art` = SVG markup in a `w*32` by `h*32` box. `hold`: which hands it takes.
- **`<inv>`**: `{ coins, hands: { left?, right? } | { both }, bag: [<item>], overflow: [<item>], attuned: [id], lost: ["left"|"right"], flags: [string] }`.
  `<item>` = `{ id, item, at?: [x, y], turned? }` (`item` = catalog id; `at` only in the 3x3 bag).
- **`<place>`**: `{ scene, stashes: { <stashId>: { name, coins, items: [<item>] } }, stock: { <shopId>: { <itemId>: n } }, wants?: { <shopId>: { <itemId>: n } }, resale?: { <shopId>: [{ id, item, price }] } }`.
  Stashes reachable from your scene right now; `stock` = limited shop items left; `wants` = how many
  more of an item a shop here will buy (shop `buyLimit`, shared by everyone; 0 = no more); `resale` = what
  players sold a shop here, for anyone to buy back at 2x what it paid (a DM reset clears it).
- **`<game>`**: one of
  - `{ try: <try> }`: a timing minigame in progress
  - `{ try: <try>, pending: { result, at } }`: lost, waiting for the DM's verdict
  - `{ shells: <shells> }`: a shell game in progress
- **`<try>`**: `{ id, game, flavor, level, plan: { speed, moves: [{ at, len }], tell, strike, end } }`.
  Times in ms from the start. `flavor` picks the page's drawing (`games/<flavor>.js`).
- **`<mg>`** (minigames tool): `{ game, stage, round, board, boards, retry, n }`
  - `game`: the game id the DM picked; `stage`: `"idle"` (waiting) | `"intro"` (that game's intro) |
    `"play"` (a round is on) | `"board"` (the board `board` names is up)
  - `round`: `{ id, game, kind: "practice"|"real", seed, startsAt, endsAt, settle, cast: [{ id, name, color }], scores: { <playerId>: { score, done?, dropped? } } }` or null.
    `startsAt` = end of the countdown, `endsAt` = time's up (server ms); `settle` = extra seconds of
    play after that before the score counts. `cast` = everyone online at Start; anyone else waits for
    the next round. `score` is the latest progress until `done`.
  - `boards`: `{ "<game>:<kind>": { game, kind, seed, at, scores: [{ id, name, color, score, dropped?, retried? }] } }`,
    the latest round of each game and kind (a DM reset clears them)
  - `retry`: `{ player, name, game, kind, seed, startsAt, endsAt, settle }` or null: one player replaying a saved board alone
- **`<voyage>`** (voyage tool): `{ status, seed, n, interval, ahead, wheel, turns, tally?, fixes?, calm?, jolt?, incidents, fight?, heldAt?, startedAt?, endedAt? }`
  - `fight`: `{ on: fightId | null, view: viewId | null, at: placeId | null, down: { enemyId: server ms } }`: the enemy group up (`world.fights`; none: the lookouts show the sea), which of its `views` shows, where (`at`: a place with `fight: true`; missing in old saves: the first such place without a station), and when the DM marked each enemy defeated (the page drops it away). A view with `block` stops everyone starting a walk; with `wall` too (a map x), only walks across that line
  - `status`: `"ready"` (not sailing yet: walk around, try the wheel) | `"sailing"` | `"held"` (old saves only:
    every time below is frozen at `heldAt`, and shifted by the time held on resume) | `"ended"` (closing slide)
  - `jolt`: how many times the DM hit the ship by hand (`{ hit: true }`); when it goes up, pages play `meta.sounds.hit` and lurch
  - `calm`: `true` while the DM holds: the next turn in `ahead` still comes, then no new ones (no new hazards); everything else carries on
  - `ahead`: `[{ n, lanes: [hazardId, hazardId, hazardId] (left, straight, right), turnAt }]`, the next two
    turns. Pages show the lanes only at the bow, from `turnAt - world.sea.show * 1000`.
  - `wheel`: `{ a, at, rate, mode: "held"|"free", by, past?, next? }` (free: nobody holding it, it wanders: a new `rate` every few seconds, at `next`, turning back before hard over; no lashing). Angle now = `clamp(a + rate * (now - at) / 1000, -1, 1)`
    (-1 hard left, 1 hard right; lane bands in `world.wheel.bands`). `by` = the player steering (`held`).
    `past`: `[{ a, at, rate }]` the wheel's earlier stretches (oldest first, the last few seconds). The ship's
    heading = the wheel's average over the last `world.wheel.average` s (default 3); the heading at the turn picks the lane.
  - `turns`: the last 40 `{ n, at, lanes, lane: "left"|"straight"|"right"|null, hazard, a (the heading), helm: [names], best }` (`best`: took the best lane on offer: clear beats mild beats the rest) (`lane` is always set now: a wheel between bands takes the nearest; `null` = a missed turn in an old save)
  - `fixes`: `{ placeId: { n, since, by: [playerId] } }`: something broken at that place (a mild hazard breaks one thing, a bad one two, each at a seeded place without one). Players there repair it: done `world.fixes.secs` (default 20) after `since` (server ms, when the current workers began; `null` while nobody's on it, the timer starts over). Done: it's gone from `fixes`
  - `tally`: `{ turns, best, mild, hit }` for the whole voyage: turns taken, how many took the best lane, hit a mild hazard, hit a bad one (neither clear nor mild)
  - `incidents`: `[{ at, n, kind, text, who: [names] }]`, for the DM (none made now; old saves may have missed turns)
- **`<shells>`**: `{ id, game, round, rounds, pot, stage: "pick"|"wait"|"won"|"over", pick: 0-2|null, canGoOn }`.

## The world

`welcome.world` is the activity's world file as JSON (functions dropped). The scenes engine draws
it; its full authoring format is `worlds/FORMAT.md` in the server repo. The page reads:

| key | used by | what |
|---|---|---|
| `meta` | engine | `viewBox`, `startScene`, `ambient`, `birds`, `moveSound`, `announceSound` |
| `scenes` | engine | every scene: art layers, hotspots (a hotspot with no `shape` is art only; `afterLayer: n` draws it right after that layer), exits, spots, positions, narration, sounds. A scene's `dm` (DM-only script and notes) is removed before sending |
| `dialogues` | engine | conversations (nodes, choices, conditions, actions) |
| `shops` | pack | what each shop sells and buys |
| `trades`, `heals` | engine | NPC trades and limb heals offered in dialogue |
| `roamers` | engine | roaming creatures (route, timings, lines) |
| `games` | game | minigames (kind, flavor, art, lines) |

A **minigames** world (`meta.tool: "minigames"`) is different: `{ meta: { name, countdown, ambient, sounds }, tiers: [{ min, name, say }], games: [{ id, name, limit, settle?, intro: { title, text, how }, practice, real, sounds }] }`.
The page loads `tools/minigames/games/<id>.js` for each game (the stand-in if there's none) and
gives it that round's `practice` or `real` settings. Format: `worlds/FORMAT.md` "Minigames worlds".

A **voyage** world (`meta.tool: "voyage"`): `{ meta: { name, start, ambient, sounds? }, places: { id: { name, station?, x, y } }, walk: { speed, lostFoot, bothFeet }, sea: { interval, show, first }, wheel: { bands, freeDrift, average?, fight, pull, grip, sens, turns, vague }, cargo: { sacks, pay, missSacks }, hazards: [{ id, name, look, weight, mild?, clear?, sacks?, say? }], fixes?: { secs, places? }, fights?: [{ id, name, enemies: [{ id, name, look }], views: [{ id, name, look, at?, block? }] }], ending: { title, text } }`; a place can have `fight: true` (the enemies can show there: a lookout, or a station place like the deck that shows the fight only while they're on it; a view's `at` moves them there) (`cargo` and `sacks` are used from step 3).
The page loads `tools/voyage/stations/<station>.js` for each station (a stand-in if there's none).
Format: `worlds/FORMAT.md` "Voyage worlds".

Everything in `world` reaches every player's browser: anything secret in it can be read with the
browser's dev tools.

## Player messages (page -> server)

All need a session (`join` / `resume` first).

| message | answer | what |
|---|---|---|
| `move { scene, spot?, pos?, req? }` | `move-result { req, scene, spot, pos, error? }` | go somewhere. `pos` alone (same scene) = one step in a scene with positions. The answer says where you actually are (maybe not where you asked, e.g. the spyglass's remembered view). Without `req` (bots): `error` + `moved` on refusal. |
| `leave {}` | `players` to everyone | leave the activity for good (bots, guests) |
| `flag { set?, unset? }` | `flags` (to everyone if a `world.*` flag changed) | remember / forget facts. Names `[A-Za-z0-9_.:-]{1,48}`. |
| `inv { op, req, ... }` | `inv-result { req, ok?, error?, say?, first? }` | inventory action, see below |
| `trade { id, req }` | `trade-result { req, ok?, say?, error? }` | an NPC trade (`world.trades.<id>`) |
| `heal { id, limb, req }` | `heal-result { req, ok?, say?, error? }` | an NPC heal (`world.heals.<id>`); `limb`: `left` `right` `leftFoot` `rightFoot` |
| `voyage { op: "go", to, req? }` | `voyage-result { req, ok?, error? }`, `players` + `shared` to everyone | voyage: walk to a place (not while held or ended). While walking it changes course from where you are now (turn around, or somewhere else): the new `walk` has `from: { x, y }`, the start point. Trip time = distance / `world.walk.speed` x `foot` x each broken place's `broken.walk` (the deck). Refused while the fight's view has `block` (the line is the error; walks under way finish); with `wall`, only a walk from one side of that map x to the other. Leaving the helm with the wheel held hands it to whoever's still there, or it goes `free` |
| (voyage and the DM's freezes) | | `controls.move` refuses `go` (walks under way finish); `controls.interact` refuses `wheel` and starting a `fix` (repairs under way carry on) |
| `voyage { op: "fix", on, req? }` | `voyage-result { req, ok?, error? }`, `shared` to everyone | voyage: start (`on: true`) or stop repairing the fix where you stand. Walking off or going offline stops too; the last one to stop resets its timer. Starting at the helm lets go of the wheel |
| `voyage { op: "wheel", a }` | `shared` to everyone | voyage, at the helm: the wheel's angle (-1..1), about once a second while steering (and on grab / let go; other pages ease toward it). Takes the wheel (`held`, `by` = you) |
| `roam { roamer, act?, req }` | `roam-result { req, ok?, say?, error? }` | a roamer. `act`: none = poke it on, `talk`, `feed`, `release` |
| `hold { spot, req }` | `hold-result { req, ok?, error? }` | claim a one-at-a-time hotspot in your scene |
| `hold { release: true }` | none | let go of everything you hold |
| `game { op, req, ... }` | `game-result { req, ... }` | minigames, see below |
| `answer { text }` | `shared` to everyone | your action for the running round (max 300 chars). Voyage: everyone aboard, wherever they stand (the round's key is `"ship"`) |
| `mg { op: "progress", round, score }` | none | minigames: your score so far (0-100), every couple of seconds while playing; it counts if you drop |
| `mg { op: "done", round, score, req? }` | `mg-result { req, ok?, error? }`, `shared` to everyone | minigames: finished. `score: null` = this page lost its game (a refresh): the latest progress counts, marked dropped. The last one in ends the round (the board is saved) |
| `mg { op: "done", retry: true, score, req? }` | same | minigames: your retry's score (replaces yours on that board) |
| `did { kind: "click", hotspot, label }` / `did { kind: "choice", dialogue, node, text }` | none | for the play log only |

### inv ops

| op | fields | what |
|---|---|---|
| `move` | `id, to` | `to`: `{ bag: [x, y], turned? }`, `{ bag: "auto" }`, `{ hand: "left"\|"right"\|"both" }`, `{ place: "stash:<id>" }`. The item can be in a stash you can reach. |
| `coins` | `amount, to \| from` | `"stash:<id>"` |
| `find` | `hotspot` | pick up what a hotspot here holds |
| `putback` | `id` | throw an item back on a pile here |
| `offer` | `offering` | toss coins into `world.offerings.<id>` |
| `buy` | `shop, item` or `shop, resale` | `resale`: an id from `place.resale`, something a player sold (anyone can buy it back) |
| `sell` | `shop, id` | a limited item goes back in the shop's `stock`; anything it doesn't always sell goes on its `resale` list |

`first: true` on the answer = the first time this find was picked up.

### game ops

| op | fields | answer fields |
|---|---|---|
| `start` | `game` | `try, say?` (timing) or `shells, say?` (shell game) |
| `done` | `id, result: "win"\|"early"\|"late"` | `say?`, plus `pending` if the DM decides what a loss costs |
| `pick` | `id, shell: 0-2` | `shells, say?` (stage "wait": the DM marks it) |
| `next` | `id` | `shells, say?` (another round, puts in the ante) |
| `take` | `id` | `shells, say?` (pays the pot out, over) |

Any answer can be `{ req, error }` instead. The page judges the timing itself (it's among friends).

## Server messages (server -> page)

Pushed whenever something changes, besides the answers above.

A minigames round ends when everyone in its cast is done (or dropped: their page closed), or
`settle` + a couple of seconds after `endsAt`, whichever is first; then `shared` has `stage: "board"`.

| message | what |
|---|---|
| `players { players: [<player>] }` | the full player list, on every change (visibility as in `welcome`) |
| `controls { controls }` | the DM froze / unfroze something |
| `flags { flags }` | your flag list changed |
| `inv { inv }` | your inventory changed |
| `place { place }` | stashes / stock where you are changed (or you moved) |
| `items { items: <catalog> }` | the DM made a new item: the whole catalog |
| `shared { shared, now }` | activity-wide state changed |
| `moved { scene, spot?, pos?, message? }` | you were moved (by the DM), or (no `req`) your move was refused. `spot`: where in the scene (a DM move to a station; same scene and position = just a new spot, no scene change) |
| `chance { scene, hit, say? }` | the roll for this visit to a scene with `chance` |
| `shells { shells, say, right? }` | the DM marked your shell pick, or called the game off |
| `game-verdict { text, choice }` | the DM settled your lost minigame; you're free again |
| `announce { text }` | a DM line for everyone (banner); `meta.announceSound` plays |
| `sound { src }` | play a clip (the DM's Hit button in a rounds scene) |
| `closed { message }` | you were removed (activity closed, access gone): forget the session, login page |
| `switch { activity, message }` | the DM is moving everyone to another activity: login page, which re-joins with `activity` |

## DM page

`/dm/` logs in on its own socket with the saved DM key:

```
dm-login { key }  ->  dm-welcome { protocol, you: { name } }, then dm-state, then dm-log
```

Then it sends `dm { do, activity?, ... }`. There's **no success answer**: the result shows in the
next `dm-state` (sent at most every 100 ms after any change). Failures come back as `error`
(`rejected`, `not-dm`).

| do | fields | what |
|---|---|---|
| `new-item` | `item: { name, w, h, desc?, color?, kind?, spell? }` | make a custom item (no `activity`). Also `dm-made-item { id, name }` to the DM, `items` to players. |
| `reset-characters` | | every character back to the starting kit (no `activity`) |
| `open` / `close` | | open or close the activity |
| `freeze` | `move?, interact?, pack?` (booleans) | freeze / unfreeze |
| `send-all` | `scene?` | open it and move every roster player into it, at its start; `scene` (`id`, `id@pos` or `id#spot`, as in the scenes `tool` move): there instead, and players already in it move there too |
| `reset` | | the activity back to its start (inventories kept) |
| `flags` | `player?, set?, unset?` | one player's flags; no `player` = `world.*` flags only |
| `round` | `scene, op: start\|end\|say\|clear, seconds?, text?, hit?` | run timed rounds; `hit` plays the scene's hit sound |
| `announce` | `text` | a line for everyone (max 300 chars) |
| `game` | `player, choice: off\|affliction\|hand\|foot, name?, hand?, foot?, announce?` | settle a lost minigame |
| `shells` | `player, right` or `player, end: true` | mark a shell pick, or call the game off (coins back) |
| `limb` | `player, limb: left\|right\|leftFoot\|rightFoot, back?` | take a hand/foot, or give it back |
| `tool` | `action: { pick \| intro \| start \| end \| retry \| idle }` | minigames: `{ pick: game }` choose the game; `{ intro: game? }` show its intro; `{ start: "practice"\|"real", game? }` a round for everyone online (countdown `meta.countdown` s, then the game's `limit`); `{ end: true }` time's up now (pages still send scores); `{ retry: playerId, board: "<game>:<kind>" }` that player replays the board's seed alone; `{ idle: true }` back to the waiting screen |
| `tool` | `action: { sail \| hold \| end \| reset \| break \| fixed \| hit \| interval \| fight \| view \| at \| down }` | voyage: `{ sail: true, seed? }` set sail (from ready: the first turn after `world.sea.first` s) or resume (after a hold: decision points again; none left: the first after `world.sea.first` s); `{ hold: true }` no new hazards (`calm`: the next turn still comes, nothing after it); `{ end: true }` the ship gives out (closing slide; only a reset undoes it); `{ break: placeId }` break something there by hand (any time but ended, before Set sail too; repaired the usual way); `{ fixed: placeId }` clear a fix (as if repaired); `{ hit: true }` a hit by hand (any time but ended): `jolt` goes up by one, pages play `meta.sounds.hit` and lurch, nothing breaks; `{ reset: true }` a fresh ship back at ready (new seed; turns, tally, fight cleared; players stay put); `{ interval: 10-300 }` seconds between turns, from the next one made; `{ fight: id \| null }` the enemy group up (its first view shows, at that view's `at` or the first lookout; clears `down`); `{ view: viewId }` switch what it shows (one of the current fight's views; one with `at` moves it there); `{ at: placeId }` move it to another place with `fight: true`; `{ down: enemyId, back? }` mark one of the current group's enemies defeated (or not) |
| `tool` | `action: { move: playerId\|"all", scene }` | scenes: move players (`scene` can be `"id@pos"`, or `"id#spot"` for a station: a scene with 2+ spots, listed per spot in `dm-state`'s `scenes`) |
| `tool` | `action: { stay: roamerId, seconds }` | scenes: how long a roamer waits at each stop, from its next hop (3-600; `seconds: null` = back to the world's) |
| `inv` | `action` | edit an inventory or stash: `{ player \| place, give \| remove \| coins \| kit \| attune \| restoreHand \| restore \| empty, ... }` |

Server -> DM page:

| message | what |
|---|---|
| `dm-state { now, roster, items, activities }` | everything, on every change. `roster: [{ id, name, dm, color }]`; each activity: `{ id, name, tool, content, open, only, guestKey, controls, worldFlags, rounds, answers, players, places, ... }`, players with `flags`, `game`, `gameLevels`, `gameCoins`, `inv`; scenes activities add `scenes`, `toggles`, `roundScenes`, `roamers: [{ id, name, stay, base }]` (a theater slide's `scenes` entry can carry `dm: { script, notes }`), `games`, `shellsAnte`, `gameAnnounce`, `afflictions`, `announcements`; minigames activities add `mgGames: [{ id, name, limit }]`, `mgTiers`, `mg` (the `<mg>` above); voyage activities add `voyage` (the `<voyage>` above or null), `vyPlaces: [{ id, name, station, fight }]`, `vyHazards: [{ id, name }]`, `vyBands`, `vyShow`, `vyAverage`, `vyFixSecs`, `vyFights: [{ id, name, enemies: [{ id, name }], views: [{ id, name, block }] }]`, `roundScenes` (one: `"ship"`, everyone aboard) (or `error` if the world failed to load). |
| `dm-log { entries }` | the last 500 play log entries, on login |
| `dm-log-entry { entry }` | each new log entry, live. Entries: `{ ts, ev, activity?, player?, name?, ... }` |

## Changing the protocol

- Any change to a message (new type, new or renamed field, changed meaning) updates this file in
  the same commit as the code.
- Bump the version when a change would break a page that's one version behind (a removed or
  renamed field, a changed meaning). Adding an optional field doesn't need a bump. The version
  lives in three places that must match: the top of this file, `PROTOCOL` in `client.js`, and
  `PROTOCOL` in the server (`server/activities.js`).
- **Mismatch handling.** The server sends its version in `welcome` and `dm-welcome`; pages compare
  (`Hollia.versionProblem` in `client.js`) and don't play on a mismatch:
  - server newer (the page is an old cached copy): "The game was updated. Refresh the page..."
    The login page shows it (code `outdated`); a tool page goes back to the login page, whose
    reload usually picks up the new files and logs straight back in.
  - server older or no version (not restarted yet): "The game is being updated. Try again in a
    minute." The login page keeps retrying every 4 s (code `updating`) until the server matches.
  - DM page: a toast and "Version mismatch" in its status; it keeps reconnecting.
- The front end (GitHub Pages) updates on push; the server updates when it restarts. Ship breaking
  changes to both together.
