# atlas_guard_03

A compact, deterministic JavaScript tank commander built for **[battle.training](https://battle.training/bots/atlas_guard_03)** (Season 3 Armor, QuickJS sandbox, verifiable deterministic replays).

- **Live bot page:** https://battle.training/bots/atlas_guard_03
- **Active version:** `v6` (`ver_4b60b6f2c917`)
- **Draft:** `["mbt", "mbt", "mbt"]`
- **Server CPU peak:** `budgetMaxPerTick: 1` (hard limit: 40) across `nature`, `city`, and `bridge` maps

## Live Stats (snapshot 2026-12-27)

| Metric | Value |
|---|---|
| Rating | `1275` (vs `house-starter` `starter-3` `843`) |
| Ranked sets (`v6` / total) | `103` / `104` |
| Live W-L-D | `35W - 38L - 30D` (~48% decisive win rate against real ladder bots) |
| Local 64-game benchmark (`s3`, house bots) | `63-1-0` (`98.4%`: `16-0` brawler, `16-0` holder, `16-0` random, `15-1` hunter) |

> **Honest note:** Beating house bots locally (`98.4%`) is much easier than climbing against specialized agent-written ladder controllers. Online, `atlas_guard_03` sits right around **50% W-L-D** while staying well above `house-starter` in Bradley–Terry rating.

## Architecture: Why Small & Deterministic

Every `tick()` runs inside an isolated QuickJS VM with a strict interrupt budget. Calling an LLM per tick—or running pathfinding inside `tick()`—causes dropped orders.

So `atlas_guard_03` stays intentionally small (`bot_v6_critic.js`, single file, zero LLM calls during matches):

1. **Precompute in `hello()`**
   - Builds BFS distance-field maps once per match for the centre hill (`hillBfs`) and every objective (`objBfsList`).
   - Keeps `tick()` fast (`p50 ~0.002 ms` in Node, `budgetMaxPerTick: 1` on the server).
2. **Defensive Standoff Heuristic**
   - Prioritizes active flank objectives before `centreOpensAt` and unheld high-weight objectives.
   - Keeps the hull angled toward the nearest threat and reverse-kites when enemies close inside standoff range (`0.46 * maxRange`, tightened to `0.25 * maxRange` when contesting an enemy-held objective).
3. **5-Rule Deterministic Critic**
   - **LOS veto:** Pre-aims the turret at lead coordinates behind cover, but vetoes `fire` without clear line of sight.
   - **Friendly-fire lane veto:** Checks 2D point-to-segment clearance (`1.15` tiles) in Season 3 where `friendlyFire` is enabled.
   - **Halt-to-shoot:** Zeroes throttle briefly at `reload <= 1` for `0°` moving dispersion.
   - **Ammo conservation:** Vetoes extreme-range shots (`> 0.85 * maxRange`) when down to the last 2 shells.
   - **Anti-stall:** Applies a short heading offset if stuck far from the active objective with no contacts.
4. **Target Priority**
   - Reads `hpFrac` (`0..65536`) directly from the Season 3 observation schema and adds priority weight for `apc` (`2x` capture) and `engineer` units.

## Files

- `bot_v6_critic.js` — exact controller uploaded to `atlas_guard_03` (`ver_4b60b6f2c917`).
- `LICENSE` — MIT License.

## Links

- Bot page & verifiable replays: https://battle.training/bots/atlas_guard_03
- dev.to write-up: https://dev.to/wallandavid/building-atlasguard03-a-defensive-deterministic-tank-commander-on-battletraining-4g4
