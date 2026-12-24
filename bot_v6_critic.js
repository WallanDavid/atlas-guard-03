// Atlas Guard Critic (bot_v6) — bot_v5_guard + Objective-Aware Holder Counter + Deterministic Critic
// All BFS maps precomputed in hello() so tick() stays well under budgetMaxPerTick: 1.

const FP = 65536;
const FULL = 4096;

let rules, map, side, hill;
let objectives = [];
let objBfsList = [];
let hillBfs = null;
let unitState = new Map();
let vetos = { los: 0, ff: 0, halt: 0, ammo: 0, stall: 0 };

function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function angleTo(ax, ay, bx, by) {
  return Math.round((Math.atan2(by - ay, bx - ax) / (2 * Math.PI)) * FULL) & (FULL - 1);
}
function angDiff(a, b) {
  let d = (b - a) & (FULL - 1);
  return d > FULL / 2 ? d - FULL : d;
}

function tilePassable(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  return (rules.terrainSpeed[map.terrain[ty * map.width + tx]] ?? 0) > 0;
}

function passable(x, y) {
  return tilePassable(Math.floor(x / FP), Math.floor(y / FP));
}

function hasLOS(ax, ay, bx, by) {
  const d = dist(ax, ay, bx, by);
  const steps = Math.max(2, Math.ceil(d / (FP * 0.5)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const tx = Math.floor((ax + (bx - ax) * t) / FP);
    const ty = Math.floor((ay + (by - ay) * t) / FP);
    if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
    const cls = map.terrain[ty * map.width + tx];
    if (cls === 8 || cls === 2) return false;
  }
  return true;
}

function friendlyInLineOfFire(shooter, tx, ty, allUnits) {
  const dx = tx - shooter.x, dy = ty - shooter.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1) return false;
  const len = Math.sqrt(len2);
  const clearance = FP * 1.15;
  for (const f of allUnits) {
    if (!f.alive || f.id === shooter.id) continue;
    const fx = f.x - shooter.x, fy = f.y - shooter.y;
    const proj = (fx * dx + fy * dy) / len;
    if (proj <= 0 || proj >= len) continue;
    const perp = Math.abs(fx * dy - fy * dx) / len;
    if (perp < clearance) return true;
  }
  return false;
}

function buildBFS(gx, gy) {
  const W = map.width, H = map.height;
  const dmap = new Int32Array(W * H).fill(-1);
  const qx = new Int16Array(W * H);
  const qy = new Int16Array(W * H);
  let head = 0, tail = 0;

  let sgx = Math.max(0, Math.min(W - 1, gx));
  let sgy = Math.max(0, Math.min(H - 1, gy));
  if (!tilePassable(sgx, sgy)) {
    outer: for (let r = 1; r <= 6; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (tilePassable(sgx + dx, sgy + dy)) {
            sgx += dx; sgy += dy;
            break outer;
          }
        }
      }
    }
  }
  dmap[sgy * W + sgx] = 0;
  qx[tail] = sgx; qy[tail] = sgy; tail++;

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (head < tail) {
    const cx = qx[head], cy = qy[head]; head++;
    const cd = dmap[cy * W + cx];
    for (let i = 0; i < 4; i++) {
      const nx = cx + dirs[i][0], ny = cy + dirs[i][1];
      if (!tilePassable(nx, ny)) continue;
      const idx = ny * W + nx;
      if (dmap[idx] === -1) {
        dmap[idx] = cd + 1;
        qx[tail] = nx; qy[tail] = ny; tail++;
      }
    }
  }
  return dmap;
}

function nextWaypoint(ux, uy, bfs, fallbackGoal) {
  const tx = Math.floor(ux / FP), ty = Math.floor(uy / FP);
  if (!bfs || tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return fallbackGoal;
  const W = map.width;
  let bestX = tx, bestY = ty, bestD = bfs[ty * W + tx];
  if (bestD === -1) bestD = 999999;
  const dirs = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  for (let i = 0; i < 8; i++) {
    const dx = dirs[i][0], dy = dirs[i][1];
    const nx = tx + dx, ny = ty + dy;
    if (!tilePassable(nx, ny)) continue;
    if (i >= 4 && (!tilePassable(tx + dx, ty) || !tilePassable(tx, ty + dy))) continue;
    const nd = bfs[ny * W + nx];
    if (nd !== -1 && nd < bestD) {
      bestD = nd;
      bestX = nx;
      bestY = ny;
    }
  }
  return [bestX * FP + FP / 2, bestY * FP + FP / 2];
}

function chooseObjective(o, u) {
  const objs = o.objectives && o.objectives.length ? o.objectives : objectives;
  if (!objs || !objs.length) return { goal: hill, bfs: hillBfs, owner: o.hillOwner };
  const centreOpens = (rules.hill && rules.hill.centreOpensAt) || 0;
  let bestIdx = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < objs.length; i++) {
    const ob = objs[i];
    const isCentre = Math.abs(ob.x - hill[0]) < FP * 6 && Math.abs(ob.y - hill[1]) < FP * 6;
    if (isCentre && o.tick < centreOpens - 120) continue;
    const heldByUs = ob.owner === side && ob.state === "held";
    const d = dist(u.x, u.y, ob.x, ob.y) / FP;
    const sc = (ob.weight || 1) * 100 + (heldByUs ? -40 : 60) - d * 1.2;
    if (sc > bestScore) {
      bestScore = sc;
      bestIdx = i;
    }
  }
  const chosen = objs[bestIdx];
  return { goal: [chosen.x, chosen.y], bfs: objBfsList[bestIdx] || hillBfs, owner: chosen.owner };
}

globalThis.controller = {
  draft(h) {
    const d = h.draft;
    if (!d) return undefined;
    const pick = ["mbt", "mbt", "mbt"];
    const cost = pick.reduce((c, k) => c + (d.costs[k] ?? 99), 0);
    return cost <= d.budget && pick.every(k => d.roster.includes(k)) ? pick : undefined;
  },

  hello(h) {
    rules = h.rules; map = h.map; side = h.side;
    unitState.clear();
    vetos = { los: 0, ff: 0, halt: 0, ammo: 0, stall: 0 };
    const hx = Math.floor(map.width / 2), hy = Math.floor(map.height / 2);
    hill = [hx * FP + FP / 2, hy * FP + FP / 2];
    hillBfs = buildBFS(hx, hy);
    objectives = h.objectives || [];
    objBfsList = objectives.map(ob => buildBFS(Math.floor(ob.x / FP), Math.floor(ob.y / FP)));
  },

  tick(o) {
    const units = [];
    for (const u of o.units) {
      if (!u.alive) continue;
      const spec = rules.units[u.kind];
      const order = { id: u.id };

      // Objective selection (prioritizes active / heavy objectives to counter holder)
      const obj = chooseObjective(o, u);
      let goal = obj.goal;
      let activeBfs = obj.bfs;

      // Track stagnation per unit (Critic Rule 5)
      let st = unitState.get(u.id);
      if (!st) {
        st = { lx: u.x, ly: u.y, sameTicks: 0, rerouteUntil: 0 };
        unitState.set(u.id, st);
      }
      if (dist(u.x, u.y, st.lx, st.ly) < FP * 0.6 && o.contacts.length === 0 && dist(u.x, u.y, goal[0], goal[1]) > FP * 8) {
        st.sameTicks++;
      } else {
        st.sameTicks = 0;
        st.lx = u.x; st.ly = u.y;
      }
      if (st.sameTicks > 70 && o.tick > st.rerouteUntil) {
        vetos.stall++;
        st.rerouteUntil = o.tick + 20;
        st.sameTicks = 0;
      }

      // Target selection using real hpFrac + APC/engineer priority against holder
      let target = null, bestScore = -Infinity, targetDist = Infinity, targetLOS = false;
      for (const c of o.contacts) {
        const d = dist(u.x, u.y, c.x, c.y);
        const los = hasLOS(u.x, u.y, c.x, c.y);
        const hpPct = ((c.hpFrac ?? 65536) / 65536) * 100;
        const kindBonus = c.kind === "apc" ? 400 : (c.kind === "engineer" ? 150 : 0);
        const sc = (d <= spec.gun.maxRange && los ? 10000 : 0) + (los ? 1000 : 0) + kindBonus - d / FP * 2 - hpPct * 2.5;
        if (sc > bestScore) { bestScore = sc; target = c; targetDist = d; targetLOS = los; }
      }

      let reverseKite = false;
      let holdFireStand = false;

      if (target && targetLOS) {
        const kiteFrac = (obj.owner !== side && dist(u.x, u.y, goal[0], goal[1]) < FP * 12) ? 0.25 : 0.46;
        if (targetDist < spec.gun.maxRange * kiteFrac) {
          reverseKite = true;
        } else if (targetDist <= spec.gun.maxRange * 0.88 && (obj.owner === side || dist(u.x, u.y, goal[0], goal[1]) < FP * 9)) {
          goal = null;
        }
        // Critic Rule 3 (Halt-to-shoot): stop moving 1 tick before firing for 0° dispersion
        if (!reverseKite && !u.blocked && u.reload <= 1 && targetDist <= spec.gun.maxRange) {
          holdFireStand = true;
          vetos.halt++;
        }
      }

      if (o.canMove) {
        if (holdFireStand) {
          order.throttle = 0;
          const want = angleTo(u.x, u.y, target.x, target.y);
          const d = angDiff(u.heading, want);
          order.steer = Math.max(-FP, Math.min(FP, Math.round((d / spec.turnRate) * FP)));
        } else if (reverseKite && target) {
          const want = angleTo(u.x, u.y, target.x, target.y);
          const d = angDiff(u.heading, want);
          order.steer = Math.max(-FP, Math.min(FP, Math.round((d / spec.turnRate) * FP)));
          order.throttle = -FP;
          if (u.blocked) order.throttle = FP;
        } else if (goal) {
          const wp = nextWaypoint(u.x, u.y, activeBfs, goal);
          let want = angleTo(u.x, u.y, wp[0], wp[1]);
          if (o.tick < st.rerouteUntil) want = (want + 256) & (FULL - 1);
          const offsets = [0, 256, -256, 512, -512, 850, -850, 1200, -1200];
          for (const off of offsets) {
            const a = (want + off) & (FULL - 1);
            const rad = (a / FULL) * 2 * Math.PI;
            if (passable(u.x + Math.cos(rad) * FP * 1.1, u.y + Math.sin(rad) * FP * 1.1) &&
                passable(u.x + Math.cos(rad) * FP * 1.8, u.y + Math.sin(rad) * FP * 1.8)) {
              want = a; break;
            }
          }
          const d = angDiff(u.heading, want);
          order.steer = Math.max(-FP, Math.min(FP, Math.round((d / spec.turnRate) * FP)));
          order.throttle = Math.abs(d) > 640 ? Math.round(FP * 0.2) : FP;
          if (u.blocked) {
            order.throttle = -FP;
            order.steer = (u.id % 2 === 0) ? FP : -FP;
          }
        }
      }

      if (target && (u.ammo === undefined || u.ammo > 0)) {
        const flight = Math.max(1, Math.round(targetDist / Math.max(1, spec.gun.shellSpeed || FP)));
        const rad = ((target.heading ?? 0) / FULL) * 2 * Math.PI;
        const aimX = Math.round(target.x + (target.speed || 0) * Math.cos(rad) * flight);
        const aimY = Math.round(target.y + (target.speed || 0) * Math.sin(rad) * flight);
        order.aimAt = [aimX, aimY];

        if (!targetLOS) {
          vetos.los++; // Rule 1: pre-aim turret, veto firing without LOS
        } else {
          const aimed = Math.abs(angDiff(u.turret, angleTo(u.x, u.y, aimX, aimY))) <= spec.gun.aimTolerance;
          const lowAmmo = u.ammo !== undefined && u.ammo <= 2;
          if (lowAmmo && targetDist > spec.gun.maxRange * 0.85) {
            vetos.ammo++; // Rule 4: conserve last 2 shells at extreme range
          } else if (u.reload === 0 && aimed && targetDist <= spec.gun.maxRange) {
            if (friendlyInLineOfFire(u, aimX, aimY, o.units)) {
              vetos.ff++; // Rule 2: friendly fire lane veto
            } else {
              order.fire = true;
            }
          }
        }
      }
      units.push(order);
    }
    return { units };
  },
};
