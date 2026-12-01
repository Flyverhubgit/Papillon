// Papillon - "The Long Night": a mission for Prison Island, inspired by the book.
// An old convict, Dega, has a plan. At night: knock out a guard, climb the wall, find the canoe hidden in the reeds on the shore, row to the
// mainland while the island's searchlight sweeps the sea and the patrol boats hunt you. On land the search party (5 stars, they never lose you)
// hunts you until you reach the hide-out under the big road bridge and stay hidden there until they give up.
import * as T from 'three';
import { G, JAIL, landHeight, COAST, BRG } from './world.js';
import { addMarker, markers } from './shops.js';
import { makeNPC, playAnim } from './actors.js';
import { makeCanoe, newBoat, driveBoat } from './craft.js';

const PAY = 5000, HIDE = 12;
const DIR = { x: -.2, z: -.98 };   // the way the canoe lies from the island (north)
const WP = [{ x: JAIL.x + 5, z: JAIL.z - 125, t: 'ROW NORTH' }, { x: COAST + 12, z: JAIL.z - 100, t: 'LAND HERE' }];   // the way round the island to the mainland shore
let st = 'idle', cool = 0, hud = null, goalM = null, dega = null, canoe = null, canoeHome = null, hideT = 0, wpI = 0, koM = null;
let beam = null, spot = null, lightA = 0, seenCd = 0;
let hasPipe = false, pipeGround = null, pipeHand = null, notice = 0, baseYaw = null;
const PIPE = () => ({ x: JAIL.x - 12, z: JAIL.z });   // out in the open part of the yard, in plain sight of where you start
const drop = m => { if (!m) return; G.scene.remove(m.mesh, m.sprite); const i = markers.indexOf(m); if (i >= 0) markers.splice(i, 1); };
function setHud(s) { if (!hud) { hud = document.createElement('div'); hud.style.cssText = 'position:fixed;left:50%;top:70px;transform:translateX(-50%);padding:6px 14px;border-radius:999px;background:rgba(20,24,32,.72);color:#fff;font:600 14px system-ui,sans-serif;pointer-events:none;z-index:6;display:none'; document.body.appendChild(hud); } hud.textContent = s || ''; hud.style.display = s ? 'block' : 'none'; }
const stars = n => { if (G.stars < n) { G.stars = n; if (G.onStars) G.onStars(); } G.lostT = 0; };   // the search party never loses you
const guard = () => G.prisonGuards && G.prisonGuards[2];

// ---- the searchlight tower: a beam that circles round the prison and lights up the sea (at night) ----
function buildLight() {
  const J = JAIL, tx = J.x - 24, tz = J.z - 20, ty = landHeight(tx, tz) + 12.6;
  const pivot = new T.Group(); pivot.position.set(tx, ty, tz); const hold = new T.Group(); hold.rotation.z = -.07; pivot.add(hold);
  const lamp = new T.Mesh(new T.SphereGeometry(.7, 12, 8), new T.MeshBasicMaterial({ color: 0xfff6d0 })); hold.add(lamp);
  const cone = new T.Mesh(new T.CylinderGeometry(15, .5, 150, 20, 1, true).rotateZ(-Math.PI / 2).translate(75, 0, 0), new T.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: .13, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
  hold.add(cone);
  spot = new T.SpotLight(0xfff2cc, 900, 230, .11, .55, 1.4); spot.castShadow = false; spot.target.position.set(110, 0, 0); hold.add(spot, spot.target);
  pivot.visible = false; G.scene.add(pivot); beam = { pivot, hold, tx, tz };
}
function updateLight(dt) {
  if (!beam) return; const p = G.player, px = p.car ? p.car.x : p.ride ? p.ride.x : p.x, pz = p.car ? p.car.z : p.ride ? p.ride.z : p.z, d = Math.hypot(px - beam.tx, pz - beam.tz);
  const night = G.hour >= 19 || G.hour < 6, on = night && d < 700 && !G.inside;
  beam.pivot.visible = on; if (!on) return;
  lightA += dt * .42; beam.pivot.rotation.y = lightA;   // a full turn about every 15 seconds
  // caught in the beam, out on the water or outside the yard: you are spotted
  seenCd -= dt;
  if (st === 'canoe' || st === 'row') {
    const a = Math.atan2(-(pz - beam.tz), px - beam.tx), da = Math.abs(Math.atan2(Math.sin(a - lightA), Math.cos(a - lightA)));   // the beam turns about the y axis, so +x turns towards -z
    if (d < 150 && d > 25 && da < Math.atan(14 / Math.max(d, 25)) * .9 + .02 && seenCd <= 0) { seenCd = 7; alert++; stars(heat()); G.say('SPOTTED by the searchlight!', 3); alertChase(); }
  }
}

// ---- the canoe, hidden in the reeds on the north shore ----
// ---- the chase: the wall guards shoot at you on the run to the canoe, and two patrol launches hunt the canoe across the sea ----
let wallT = 0, towerCd = 0, boardT = 0, chasers = [], chasing = false, alert = 0, cleanRun = false;
const heat = () => 0,   // no game police on the water: the prison alarm is its own system (boats search after 90 s)
   huntStars = () => alert === 0 ? 1 : alert === 1 ? 3 : 5;   // every mistake raises the alert: silent = no stars at all
function towerFire(dt, px, pz) {
  towerCd -= dt; if (towerCd > 0 || G.inside) return;
  let best = null, bd = 1e9; for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = JAIL.x + sx * 25, z = JAIL.z + sz * 21, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = { x, z }; } }
  if (!best || bd > 80) return; towerCd = .8 + Math.random() * .5; const hit = Math.random() < (bd < 30 ? .3 : .15), y = landHeight(best.x, best.z) + 11;
  G.tracer(best.x, y, best.z, px + (hit ? 0 : (Math.random() - .5) * 4), 1.2, pz + (hit ? 0 : (Math.random() - .5) * 4)); if (G.sfx) G.sfx.shot(true); if (hit) G.hurt(7);
}
let alarmT = 0, wantN = 0, searchT = 0;
const searchR = () => Math.min(450, 60 + searchT / 30 * 50);   // the search area grows 50 m every 30 s
function alertChase() {   // a mistake: the guards raise the alarm. Boats launch after 1.5 min and search for a SWIMMING man; they do not know about the canoe
  wantN = Math.min(3, alert); if (alarmT <= 0) alarmT = 90;
  G.say(alert === 1 ? 'Alarm! Guards think a prisoner is swimming. Boats launch soon. Stay far out and quiet.' : alert === 2 ? 'Second alarm. More boats will search the water. Keep away from the island!' : 'Full alarm! Three boats will sweep the bay. Almost hopeless.', 6);
}
function tickAlarm(dt) {
  if (alarmT <= 0) return; alarmT -= dt; if (alarmT > 0) return; chasing = true; G.say('Patrol boats are out, searching the water for a swimmer.', 4);
  for (const [ang, r] of [[.3, 75], [-.4, 85], [1.2, 80]]) { if (chasers.length >= wantN) break; const x = JAIL.x + Math.cos(ang) * r * 1.3, z = JAIL.z + Math.sin(ang) * r; if (landHeight(x, z) > .2) continue;
    const b = newBoat(x, z, 0, 0, true); b.chase = true; b.hp = 60; b.h = ang; chasers.push({ b, cd: 1.5, lost: 0, mode: 'search', wx: x, wz: z }); }
}
function updateChasers(dt) {
  searchT += dt;
  const pl = G.player, tx = pl.ride ? pl.ride.x : pl.x, tz = pl.ride ? pl.ride.z : pl.z, inBoat = pl.ride === canoe;
  for (let i = chasers.length - 1; i >= 0; i--) { const c = chasers[i], b = c.b, d0 = Math.hypot(tx - b.x, tz - b.z); if (c.mode === 'search') { if (Math.hypot(c.wx - b.x, c.wz - b.z) < 14) { const a = Math.random() * 6.283, r = 30 + Math.random() * Math.max(20, searchR()); c.wx = JAIL.x + Math.cos(a) * r * 1.2; c.wz = JAIL.z + Math.sin(a) * r; if (landHeight(c.wx, c.wz) > .2) { c.wx = b.x; c.wz = b.z; } } if (d0 < 38 && inBoat) { c.mode = 'chase'; G.say('A patrol boat saw your canoe! Break away!', 3); } }
    const gx = c.mode === 'search' ? c.wx : tx, gz = c.mode === 'search' ? c.wz : tz, dx = gx - b.x, dz = gz - b.z, d = c.mode === 'search' ? d0 : Math.hypot(dx, dz) || 1, dd = Math.hypot(dx, dz) || 1; let df = Math.atan2(-dz, dx) - b.h; while (df > Math.PI) df -= 6.283; while (df < -Math.PI) df += 6.283;
    driveBoat(b, dd > 12 ? (c.mode === 'search' ? .6 : 1) : .2, -Math.max(-1, Math.min(1, df * 2)), dt); const cap = [4.6, 5.0, 5.9, 6.9][Math.min(3, alert)] + (d > 60 ? .8 : 0); if (b.v > cap) { b.vx *= cap / b.v; b.vz *= cap / b.v; b.v = cap; }
    c.lost = c.mode === 'chase' && d > 130 ? c.lost + dt : 0;
    if (c.lost > 8) { c.b.chase = false; G.scene.remove(b.g); const k = G.boats.indexOf(b); if (k >= 0) G.boats.splice(k, 1); chasers.splice(i, 1); if (!chasers.length) { chasing = false; G.say('You shook the patrol boats off. Stay quiet now.', 4); } continue; }
    c.cd -= dt; if (c.mode === 'chase' && d < 48 && c.cd <= 0 && inBoat) { c.cd = 1 + Math.random() * .6; const hit = Math.random() < (d < 22 ? .42 : .22); G.tracer(b.x, 1.4, b.z, tx + (hit ? 0 : (Math.random() - .5) * 5), 1, tz + (hit ? 0 : (Math.random() - .5) * 5)); if (G.sfx) G.sfx.shot(true); if (hit) G.hurt(8); }
    if (c.mode === 'chase' && d < 5 && inBoat) { G.say('Rammed by the patrol boat! Keep rowing!', 2); canoe.vx *= .4; canoe.vz *= .4; G.hurt(5); b.vx *= -.3; b.vz *= -.3; } }
}
function endChase() { for (const c of chasers) { c.b.chase = false; c.b.hp = 0; c.b.g.visible = false; const i = G.boats.indexOf(c.b); if (i >= 0) G.boats.splice(i, 1); G.scene.remove(c.b.g); } chasers = []; chasing = false; }
function hideCanoe(cx, cz) {
  const gm = new T.MeshStandardMaterial({ color: 0x4f7a34, roughness: 1 }), gm2 = new T.MeshStandardMaterial({ color: 0x6b8f3c, roughness: 1 }), dry = new T.MeshStandardMaterial({ color: 0x9c8a4a, roughness: 1 });
  const clump = (x, z, s) => { const g = new T.Group(); for (let i = 0; i < 9; i++) { const h = (1.3 + Math.random() * 1.0) * s, m = new T.Mesh(new T.ConeGeometry(.06 * s, h, 4), Math.random() < .3 ? dry : (Math.random() < .5 ? gm : gm2)); m.position.set((Math.random() - .5) * .8 * s, h / 2 - .1, (Math.random() - .5) * .8 * s); m.rotation.set((Math.random() - .5) * .25, 0, (Math.random() - .5) * .25); g.add(m); } g.position.set(x, -.9, z); G.scene.add(g); };
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + Math.random() * .3, r = 2.1 + Math.random() * 1.4; clump(cx + Math.cos(a) * r * 1.5, cz + Math.sin(a) * r, 1 + Math.random() * .5); }   // a ring of reeds all round the canoe
  const net = new T.Mesh(new T.BoxGeometry(2.4, .06, 1.2), new T.MeshStandardMaterial({ color: 0x3f5a2a, roughness: 1 })); net.position.set(cx - .1, -.42, cz); net.rotation.z = .08; G.scene.add(net);   // branches thrown over the canoe
}

function reset() {
  alert = 0; alarmT = 0; wantN = 0; searchT = 0; cleanRun = false; endChase(); wallT = 0; boardT = 0; drop(goalM); goalM = null; drop(koM); koM = null; st = 'idle'; hideT = 0; wpI = 0; setHud(''); dropPipe(); notice = 0;
  const g = guard(); if (g && g.down > 0) g.down = .5; if (g && baseYaw !== null) { g.yaw = baseYaw; baseYaw = null; }
  if (canoe) { if (G.player.ride === canoe) G.player.ride = null; canoe.x = canoeHome.x; canoe.z = canoeHome.z; canoe.h = 0; canoe.vx = canoe.vz = canoe.v = 0; }
}
function fail(why) { if (st === 'idle') return; reset(); cool = 30; G.say('Escape failed: ' + why + '. Dega will help you try again.', 6); }
function win() {
  reset(); cool = 600; G.money += PAY; if (G.onMoney) G.onMoney(PAY); if (G.sfx && G.sfx.cash) G.sfx.cash(); G.jailed = false; G.stars = 0; G.lostT = 0; if (G.onStars) G.onStars();
  if (cleanRun) { G.money += 3000; if (G.onMoney) G.onMoney(3000); }
  G.say('The search party gives up. YOU ARE FREE. A man like Papillon always finds a way. +$' + PAY + (cleanRun ? '  +$3000 for a silent escape: nobody ever saw you' : ''), 10);
}

// ---- the steel pipe: lies in the yard; you carry it in your right hand ----
function pipeMesh(r) { return new T.Mesh(new T.CylinderGeometry(r, r, 1, 8), new T.MeshStandardMaterial({ color: 0xc4cad2, metalness: .1, roughness: .5, emissive: 0x20242a })); }
function dropPipe() {
  hasPipe = false;
  if (pipeGround) { if (pipeGround.userData.beam) G.scene.remove(pipeGround.userData.beam); G.scene.remove(pipeGround); pipeGround = null; }
  if (pipeHand && pipeHand.parent) pipeHand.parent.remove(pipeHand); pipeHand = null;
}
function grabPipe() {
  if (st !== 'pipe') return; drop(goalM); goalM = null;
  if (pipeGround) { if (pipeGround.userData.beam) G.scene.remove(pipeGround.userData.beam); G.scene.remove(pipeGround); pipeGround = null; }
  hasPipe = true; st = 'guard';
  const hand = G.player.h && (G.player.h.getObjectByName('WristR') || G.player.h.getObjectByName('mixamorigRightHand'));
  if (hand) { const ws = new T.Vector3(); hand.getWorldScale(ws); pipeHand = pipeMesh(.025); pipeHand.scale.set(1 / (ws.x || 1), .75 / (ws.y || 1), 1 / (ws.z || 1)); pipeHand.position.set(0, .06 / (ws.y || 1), 0); pipeHand.rotation.x = Math.PI / 2; hand.add(pipeHand); }   // the hand bone is scaled (x/z about 95), so the pipe cancels each axis
  setHud('Creep up BEHIND the guard and hit him with the pipe. If he sees you, or you hit him from the front, it is over.');
  G.say('You have a steel pipe. Stay out of his sight, come up from behind and swing (punch). Quietly.', 7);
}
function start() {
  if (G.hour < 21 && G.hour > 5) G.hour = 22;   // it has to be night
  st = 'pipe'; G.jailed = true; hasPipe = false; notice = 0;
  const P = PIPE(), y = landHeight(P.x, P.z);
  pipeGround = pipeMesh(.07); pipeGround.scale.y = 1.3; pipeGround.rotation.z = Math.PI / 2; pipeGround.rotation.y = .6; pipeGround.position.set(P.x, y + .08, P.z); G.scene.add(pipeGround);
  { const bm = new T.Mesh(new T.CylinderGeometry(.4, .4, 30, 12, 1, true), new T.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: .35, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide })); bm.position.set(P.x, y + 15, P.z); G.scene.add(bm); pipeGround.userData.beam = bm; }   // a tall orange light so you can see where it lies
  goalM = addMarker({ x: P.x, z: P.z, y, type: 'goal', icon: '!', text: 'STEEL PIPE', color: 0xd9731f, onEnter: grabPipe });
  setHud('1) Find the steel pipe in the yard (orange mark)  2) Sneak up behind the guard by the wall  3) Hit him with the pipe');
}
// the guard by the wall keeps watch: he sweeps his eyes over the yard, and if he sees you for too long the plan is dead
function watch(dt) {
  if (st === 'pipe' && !hasPipe) { pipeHudT = (pipeHudT || 0) - dt; if (pipeHudT <= 0 && notice === 0) { pipeHudT = .5; const P = PIPE(), p0 = G.player, dx = P.x - p0.x, dz = P.z - p0.z; setHud('Find the steel pipe: ' + Math.round(Math.hypot(dx, dz)) + ' m to the ' + (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'east' : 'west') : (dz > 0 ? 'south' : 'north')) + ' (orange light)'); } }
  const g = guard(); if (!g || g.down > 0) return; const p = G.player;
  if (baseYaw === null) baseYaw = g.yaw;
  g.yaw = baseYaw + Math.sin(performance.now() / 1000 * .55) * .9;
  const dx = p.x - g.x, dz = p.z - g.z, d = Math.hypot(dx, dz) || 1, fx = Math.sin(g.yaw), fz = Math.cos(g.yaw);
  const sees = d < 12 && (fx * dx + fz * dz) > d * .5;
  if (sees) { notice += dt * (d < 5 ? 2.2 : 1); setHud('HE IS LOOKING AT YOU! Get out of his sight!'); }
  else if (notice > 0) { notice = Math.max(0, notice - dt * .6); if (notice === 0) setHud(st === 'pipe' ? 'Find the steel pipe in the yard (orange mark)' : 'Creep up BEHIND the guard and hit him with the pipe.'); }
  if (notice > 1.3) fail('the guard saw you');
}
G.onPunch = (x, z, reach) => {
  if (st !== 'guard' && st !== 'pipe') return; const g = guard(); if (!g || g.down > 0 || Math.hypot(g.x - x, g.z - z) > reach + .9) return;
  if (!hasPipe) { fail('you hit the guard with bare hands and he raised the alarm'); return; }
  const behind = (Math.sin(g.yaw) * (x - g.x) + Math.cos(g.yaw) * (z - g.z)) < 0;   // am I on his back side?
  if (behind) knockOut(); else fail('he turned round and saw you coming');
};
function knockOut() {
  if (st !== 'guard') return; const g = guard(); if (!g) return;
  if (G.sfx && G.sfx.punch) G.sfx.punch(); notice = 0;
  g.down = 900; playAnim(g.n, 'Death', true, 1.2); drop(koM); koM = null; st = 'wall';
  const wx = JAIL.x - 22.5, wz = JAIL.z - 1;
  goalM = addMarker({ x: wx, z: wz, y: landHeight(wx, wz), type: 'goal', icon: '!', text: 'LADDER: WALK INTO IT', color: 0xd9731f, onEnter: climb });
  setHud('Guard out cold. Walk to the ladder on the west wall of the yard and climb it');
  G.say('He is out cold, and you have his keys. Now the ladder on the west wall. Quick, before the shift changes.', 7);
}
let climbT = -1, pipeHudT = 0;
function buildLadder() {   // a wooden ladder leaning on the inside of the west wall: the way over
  const wood = new T.MeshStandardMaterial({ color: 0x8a6a3c, roughness: .9 }), x = JAIL.x - 23.44, z = JAIL.z - 1, y0 = landHeight(x, z), H = 5.9, g = new T.Group();
  for (const dz of [-.32, .32]) { const r = new T.Mesh(new T.BoxGeometry(.09, H, .09), wood); r.position.set(.2, H / 2, dz); r.rotation.z = -.07; r.position.x = .4065 - .07 * H / 2 + .0; g.add(r); }
  for (let i = 0; i < 12; i++) { const rg = new T.Mesh(new T.BoxGeometry(.06, .06, .64), wood); rg.position.set(.4065 - (.4 + i * .45) * .07, .4 + i * .45, 0); g.add(rg); }
  g.position.set(x, y0, z); G.scene.add(g);
}
function climb() {
  if (st !== 'wall') return; drop(goalM); goalM = null; dropPipe(); st = 'climb'; climbT = 0;
  const p = G.player; p.x = p.px = JAIL.x - 22.7; p.z = p.pz = JAIL.z - 1; p.yaw = -Math.PI / 2; setHud('Climbing...');
}
function climbing(dt) {
  const p = G.player, y0 = landHeight(JAIL.x - 23, JAIL.z - 1); climbT += dt; const t = climbT / 2.2;
  if (t < .65) { const k = t / .65; p.x = p.px = JAIL.x - 23.44 + .4065 - .07 * 5.9 * k + .4; p.z = p.pz = JAIL.z - 1; p.y = y0 + 5.9 * k; }
  else if (t < 1) { const k = (t - .65) / .35; p.x = p.px = JAIL.x - 23.2 - 5.3 * k; p.z = p.pz = JAIL.z - 1; p.y = y0 + 5.9 - (5.9 - (landHeight(JAIL.x - 28.5, JAIL.z - 1) - y0 + 1)) * k * k; }
  else { climbT = -1; overWall(); return; }
  p.vy = 0;
}
function overWall() {
  const p = G.player;
  p.x = p.px = JAIL.x - 28.5; p.z = p.pz = JAIL.z - 1; p.y = landHeight(p.x, p.z) + 1; p.vy = 0; p.isle = true; p.swim = false; stars(heat());
  wallT = 0; towerCd = 1.5; st = 'canoe'; goalM = addMarker({ x: canoeHome.x, z: canoeHome.z, y: 0, type: 'goal', icon: '!', text: 'HIDDEN CANOE', color: 0xc8a050, onEnter: board });
  setHud('ALARM! Run north round the island to the canoe hidden in the reeds on the shore!');
  G.say('Over the wall! The alarm is ringing, the guards are shooting. The canoe is hidden in the reeds on the north shore: RUN! Stay out of the searchlight.', 8);
}
function board() {
  if (st !== 'canoe') return; const p = G.player; drop(goalM); goalM = null;
  p.ride = canoe; p.swim = false; p.isle = false; canoe.vx = canoe.vz = canoe.v = 0; canoe.h = 0; st = 'row'; wpI = 0; boardT = 0; stars(heat());
  G.say('In the canoe. Row (W) and steer (A/D). Round the north of the island, then east to the mainland. Keep out of the searchlight!', 8); nextWp();
}
function nextWp() { drop(goalM); const w = WP[wpI]; goalM = addMarker({ x: w.x, z: w.z, y: 0, type: 'goal', icon: '!', text: w.t, color: 0x3a7bd5, onEnter: () => {} }); setHud(wpI === 0 ? 'Row north round the island, away from the guards and the searchlight' : 'Row east to the mainland shore'); }
function talk() {
  if (st === 'guard') { G.say('"The guard by the wall. Find the steel pipe in the yard, then creep up behind him. Quietly."', 4); return true; }
  if (st !== 'idle') { G.say('"Go! Do not talk to me, the guards are watching!"', 3); return true; }
  if (cool > 0) { G.say('"Not now. The guards are watching. Come back later."', 3); return true; }
  G.menu('Dega', '"Psst, Papillon. Tonight we leave. You find a steel pipe, knock out the guard by the wall from behind, and climb over. A canoe is hidden in the reeds on the north shore. Row to the mainland, but when the alarm rings EVERYONE hunts you: guards, a searchlight, boats, helicopters, and they will not stop until you are hidden. I know a hide-out: under the big road bridge. Are you in?"  Pays $' + PAY, [
    { label: 'Yes, tonight', note: 'it becomes night. Find a pipe, then the guard', fn: () => { start(); G.say('"Good. Follow the orange arrow to the steel pipe in the yard. Grab the steel pipe, then creep up behind him and swing. If he sees you, it is over."', 8); return true; } },
    { label: 'No', fn: () => { G.say('"A pity. I will be here if you change your mind."', 3); return true; } }]);
  return true;
}
export function setupEscape() {
  const J = JAIL;
  let r = 30; while (r < 140 && landHeight(J.x + DIR.x * r, J.z + DIR.z * r) > .3) r += 1;   // the north shore of the island
  canoeHome = { x: J.x + DIR.x * (r + 12), z: J.z + DIR.z * (r + 12) }; canoe = makeCanoe(canoeHome.x, canoeHome.z, 0); hideCanoe(canoeHome.x, canoeHome.z);
  buildLight(); buildLadder();
  const dx = J.x - 5, dz = J.z + 7; dega = makeNPC('pm', { head: 'Casual_Head', body: 'Casual_Body', legs: 'Casual_Legs', feet: 'Casual_Feet', skin: 0xc68642, hair: 0x8a8a8a, top: 0xd9731f, bottom: 0xd9731f }, dx, dz, Math.PI / 2);
  dega.h.position.y = landHeight(dx, dz); dega.far = true;
  addMarker({ x: dx + .9, z: dz, y: landHeight(dx, dz), type: 'story', icon: '★', text: 'DEGA', color: 0xd9731f, onEnter: talk });
  const ob = G.onBusted; G.onBusted = () => { if (st !== 'idle') fail('you were arrested'); if (ob) ob(); };
  G.onJailed = () => { if (st === 'idle' && cool <= 0) G.say('An old convict in the yard waves you over: "Psst, newcomer." (DEGA is marked on your map)', 7); };
  G.escapeDBG = { get pipeHand() { return pipeHand; }, grabPipe, get alarmT() { return alarmT; }, get chasing() { return chasing; }, get alert() { return alert; }, mistake() { alert++; stars(heat()); alertChase(); }, get chasers() { return chasers; }, get wallT() { return wallT; }, get st() { return st; }, set st(v) { st = v; }, get notice() { return notice; }, reset, start, knockOut, climb, board, talk, canoe, canoeHome, WP, beam, get hideT() { return hideT; }, get lightA() { return lightA; } };
}
// on-screen arrow: points at the current goal, relative to where the camera looks
let arrowEl = null;
function updateArrow() {
  const t = st === 'idle' ? null : (goalM || (st === 'guard' ? guard() : null));
  if (!t) { if (arrowEl) arrowEl.style.display = 'none'; return; }
  if (!arrowEl) {
    arrowEl = document.createElement('div');
    arrowEl.style.cssText = 'position:fixed;left:50%;top:112px;transform:translateX(-50%);text-align:center;color:#fff;font:700 13px system-ui,sans-serif;pointer-events:none;z-index:6;text-shadow:0 1px 3px #000';
    arrowEl.innerHTML = '<svg width="54" height="54" viewBox="-27 -27 54 54"><g id="escArrowG"><path d="M0,-22 L16,14 L0,6 L-16,14 Z" fill="#ffb02e" stroke="#000" stroke-width="2.5" stroke-linejoin="round"/></g></svg><div id="escArrowD"></div>';
    document.body.appendChild(arrowEl);
  }
  const pl = G.player, px = pl.car ? pl.car.x : pl.ride ? pl.ride.x : pl.x, pz = pl.car ? pl.car.z : pl.ride ? pl.ride.z : pl.z;
  const f = new T.Vector3(); G.camera.getWorldDirection(f);
  const ang = Math.atan2(t.x - px, t.z - pz) - Math.atan2(f.x, f.z);   // world bearing minus camera bearing
  arrowEl.style.display = 'block';
  arrowEl.querySelector('#escArrowG').setAttribute('transform', 'rotate(' + (-ang * 180 / Math.PI).toFixed(1) + ')');
  arrowEl.querySelector('#escArrowD').textContent = Math.round(Math.hypot(t.x - px, t.z - pz)) + ' m';
}
export function updateEscape(dt) {
  if (cool > 0) cool -= dt;
  updateLight(dt);
  updateArrow();
  if (st === 'idle') return;
  if (st === 'pipe' || st === 'guard') watch(dt);
  if (st === 'climb') { climbing(dt); return; }
  const pl = G.player; if (pl.health <= 0) { fail('you died'); return; }
  const px = pl.car ? pl.car.x : pl.ride ? pl.ride.x : pl.x, pz = pl.car ? pl.car.z : pl.ride ? pl.ride.z : pl.z;
  if (st === 'canoe') { wallT += dt; if (alert > 0) { towerFire(dt, px, pz); tickAlarm(dt); if (chasing) updateChasers(dt); } }
  if (st === 'canoe') { stars(heat()); if (pl.swim && Math.hypot(px - canoeHome.x, pz - canoeHome.z) < 14) board(); return; }   // swam out to it: in you get
  if (st === 'row') {
    stars(heat()); boardT += dt; tickAlarm(dt); if (chasing) updateChasers(dt);
    if (pl.ride !== canoe) { if (px > COAST) fail('you left the canoe'); else pl.ride = canoe; }
    const w = WP[wpI]; if (w && Math.hypot(canoe.x - w.x, canoe.z - w.z) < 16) { wpI++; if (wpI < WP.length) nextWp(); }
    if (wpI >= WP.length || canoe.x > COAST - 6) {   // landed: out of the canoe and running
      drop(goalM); goalM = null; pl.ride = null; pl.swim = false; pl.x = pl.px = COAST + 4; pl.z = pl.pz = canoe.z; pl.y = 0; st = 'hunt'; cleanRun = alert === 0; alarmT = 0; endChase(); stars(huntStars());
      G.say('You are ashore. The search party is everywhere: helicopters, patrol cars, roadblocks. Steal a car and get to the hide-out under the big road bridge!', 9);
      goalM = addMarker({ x: BRG.x, z: BRG.z, y: 0, type: 'goal', icon: '!', text: 'HIDE-OUT', color: 0x3ac86a, onEnter: () => {} });
    }
    return;
  }
  if (st === 'hunt' || st === 'hide') {
    const near = Math.hypot(px - BRG.x, pz - BRG.z) < 12 && Math.abs(pz - BRG.z) < 9 && !pl.ride;
    if (near) { if (st === 'hunt') { st = 'hide'; hideT = 0; } hideT += dt; setHud('Stay hidden under the bridge... ' + Math.max(0, Math.ceil(HIDE - hideT)) + ' s'); if (G.stars > 0 && hideT > HIDE * .5) { G.stars = Math.min(G.stars, 2); if (G.onStars) G.onStars(); } if (hideT >= HIDE) win(); }
    else { if (st === 'hide') { st = 'hunt'; hideT = 0; } stars(huntStars()); setHud('The search party is hunting you. Get to the hide-out under the big road bridge!'); }
  }
}
