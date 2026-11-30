// Papillon - "The Peaches Job": a long mission.
// Corbeau's man at the airport gives you the job. Steal the plane, splash down beside Palm Island, swim in, take the package from the hut while
// the Peaches (rifles, tough) shoot at you, fly back and land on the runway. At night sneak into the army base and steal a military helicopter,
// fly the package to the roof of the tallest tower where Corbeau waits with his guards. He takes it like a mob boss, and you get the little
// fort island as a lair, with a black-and-gold helicopter parked on its roof.
import * as T from 'three';
import { G, AIRPORT, landHeight, addBox, solidAt, onRoad } from './world.js';
import { addMarker, markers, saveGame, storeCar, garageMenu } from './shops.js';
import { makeNPC, playAnim, crime } from './actors.js';
import { makeAttackHeli, newPlane, newBoat } from './craft.js';
import { angerGangs } from './gangs.js';

const PAY = 15000;
const ISL = { x: -400, z: -250 }, SPLASH = { x: -295, z: -250 };           // Palm Island, and the lagoon east of it where the plane sets down
const PKG = { x: -398.6, z: -251.2 };                                       // the package: on the table in the hut
const PAD = { x: 764, z: -227.5, y: 113 }, BOSS = { x: 774.4, z: -227.5 };    // the roof of the tallest tower
const GIVER = { x: -64, z: -463 };
const LAIR = { x: -560, z: 70 };                                            // the little fort island
const AB = AIRPORT;
let st = 'idle', hasPkg = false, beam = null, hud = null, goalM = null, pkgM = null, bossM = null, giver = null, boss = null, crate = null, bag = null;
let lair = null, wasDead = false, lines = [];
const drop = m => { if (!m) return; G.scene.remove(m.mesh, m.sprite); const i = markers.indexOf(m); if (i >= 0) markers.splice(i, 1); };
const M = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: .8 }, o || {}));
function box(g, w, h, d, mat, x, y, z) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; }
function setHud(s) { if (!hud) { hud = document.createElement('div'); hud.style.cssText = 'position:fixed;left:50%;top:110px;transform:translateX(-50%);max-width:86vw;text-align:center;padding:6px 14px;border-radius:14px;background:rgba(20,24,32,.72);color:#fff;font:600 14px system-ui,sans-serif;pointer-events:none;z-index:6;display:none'; document.body.appendChild(hud); } hud.textContent = s || ''; hud.style.display = s ? 'block' : 'none'; }
function setGoal(x, z, y, text, withRing) {
  drop(goalM); goalM = null;
  if (withRing) goalM = addMarker({ x, z, y: y || 0, car: true, type: 'goal', icon: '!', text, color: 0x35c46a, onEnter: () => { } });
  if (!beam) { beam = new T.Mesh(new T.CylinderGeometry(.7, .7, 160, 12, 1, true), new T.MeshBasicMaterial({ color: 0xffb02a, transparent: true, opacity: .32, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); G.scene.add(beam); }
  beam.position.set(x, (y || 0) + 80, z); beam.visible = true;
}
const radio = t => G.say('Corbeau on the phone: "' + t + '"', 7);
const stage = (t, c) => { if (G.banner) G.banner(t, c || '#f2c21a'); };
let t0 = 0, downs0 = 0, bigPeach = null, bigPaid = false, lights = [];
function noGoal() { drop(goalM); goalM = null; if (beam) beam.visible = false; }
const alivePlane = () => G.helis.find(h => h.plane && !h.dead);
const aliveWar = () => G.helis.filter(h => h.attack && !h.dead);

/* ---------- people ---------- */
function stand(n, x, z, y, yaw) { G.npcs.pop(); n.x = x; n.z = z; n.yaw = yaw; n.h.position.set(x, y, z); n.h.rotation.y = yaw; return n; }
function makeGiver() {
  const n = makeNPC('pm', { head: 'Suit_Head', body: 'Suit_Body', legs: 'Suit_Legs', feet: 'Suit_Feet', skin: 0xd9a066, hair: 0x15110d, top: 0x1c1c22, bottom: 0x1c1c22 }, GIVER.x, GIVER.z, -.6);
  giver = stand(n, GIVER.x, GIVER.z, landHeight(GIVER.x, GIVER.z), -.6);
  addMarker({ x: GIVER.x + .9, z: GIVER.z + .6, type: 'story', icon: '★', text: 'THE PEACHES JOB', color: 0xb3261e, onEnter: giverMenu });
}
// Corbeau: purple suit, fedora, dark glasses and a thick gold chain. He waits on the roof by the helipad.
function makeBoss() {
  const n = makeNPC('pm', { head: 'Suit_Head', body: 'Suit_Body', legs: 'Suit_Legs', feet: 'Suit_Feet', skin: 0x8d5524, hair: 0x101010, top: 0x7a1fa2, bottom: 0x7a1fa2 }, BOSS.x, BOSS.z, Math.PI / 2);
  boss = stand(n, BOSS.x, BOSS.z, PAD.y, -Math.PI / 2);
  const g = n.h, gold = M(0xd4a017, { metalness: .8, roughness: .25 }), blk = M(0x0c0c10, { roughness: .3 }), hat = M(0x1b0f24);
  box(g, .66, .035, .66, hat, 0, 1.56, 0); box(g, .36, .17, .36, hat, 0, 1.65, 0); box(g, .37, .045, .37, M(0xd4a017), 0, 1.59, 0);   // fedora with a gold band
  box(g, .3, .07, .06, blk, 0, 1.45, .13);                                                                                                      // dark glasses
  const chain = new T.Mesh(new T.TorusGeometry(.19, .028, 8, 18), gold); chain.rotation.x = Math.PI / 2 - .35; chain.position.set(0, 1.42, .07); g.add(chain);
  const med = new T.Mesh(new T.CylinderGeometry(.07, .07, .03, 12).rotateX(Math.PI / 2), gold); med.position.set(0, 1.12, .2); g.add(med);
  const ci = new T.Mesh(new T.CylinderGeometry(.018, .018, .16, 6).rotateZ(Math.PI / 2), M(0xcaa27a)); ci.position.set(.07, 1.34, .16); g.add(ci);     // cigar
  bossM = addMarker({ x: BOSS.x - 1, z: BOSS.z, y: PAD.y, type: 'story', icon: '★', text: 'CORBEAU', color: 0x7a1fa2, onEnter: handover });
  bossM.mesh.visible = false;
  // the red carpet from the pad to the boss
  const carpet = new T.Mesh(new T.BoxGeometry(6.6, .05, 1.8), M(0x9a1420)); carpet.position.set((PAD.x + BOSS.x) / 2, PAD.y + .03, PAD.z); G.scene.add(carpet);
  crate = new T.Group(); box(crate, .5, .3, .35, M(0xf28a1e), 0, 0, 0); box(crate, .52, .06, .1, M(0x2a2a2a), 0, 0, 0); crate.visible = false; n.h.add(crate); crate.position.set(0, 1.05, .42);
  // a helipad painted on the roof: dark disc, white ring and an H
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
  c.fillStyle = '#2c3036'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#fff'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke();
  c.fillStyle = '#fff'; c.fillRect(78, 66, 20, 124); c.fillRect(158, 66, 20, 124); c.fillRect(78, 117, 100, 20);
  const pad = new T.Mesh(new T.CircleGeometry(8.5, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv) })); pad.position.set(PAD.x, PAD.y + .05, PAD.z); G.scene.add(pad);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, l = new T.Mesh(new T.SphereGeometry(.16, 6, 4), new T.MeshBasicMaterial({ color: 0xff3030 })); l.position.set(PAD.x + Math.cos(a) * 8.9, PAD.y + .2, PAD.z + Math.sin(a) * 8.9); G.scene.add(l); }
}

/* ---------- the story steps ---------- */
function giverMenu() {
  if (G.inv.heist) { G.menu('Corbeau\'s man', '"The boss is very pleased with you. The fort is yours, and so is the helicopter. Enjoy."', [{ label: 'Leave', fn: () => true }]); return; }
  if (st !== 'idle') { G.menu('Corbeau\'s man', '"You are on the job. Do not come back until the package is on the roof."', [{ label: 'Give up the job', fn: () => { reset('you gave up'); return true; } }, { label: 'Keep going', fn: () => true }]); return; }
  G.menu('The Peaches Job  -  $' + PAY, '"Mr Corbeau wants a package from Palm Island. The Peaches are sitting on it, all of them with rifles. Take the plane over there, get it out of the hut, fly it back and land here. Tonight you steal an army helicopter and put the package on his roof. Bring a rifle and body armour, or do not bother."', [
    { label: 'Take the job', note: 'long mission. Very dangerous without a rifle and armour', fn: () => { begin(); return true; } },
    { label: 'Buy the gear first  $900', note: 'a rifle, 90 bullets and full body armour', fn: () => { if (G.money < 900) { G.say('You need $900', 3); return false; } G.money -= 900; if (G.onMoney) G.onMoney(-900); if (!G.inv.guns.includes('rifle')) G.inv.guns.push('rifle'); G.inv.ammo += 90; G.inv.armour = 100; G.weapon = 'rifle'; if (G.onWeapon) G.onWeapon(); if (G.onHealth) G.onHealth(); G.say('Rifle, 90 bullets and armour. Now take the job.', 4); return true; } },
    { label: 'Not now', fn: () => true }]);
}
function begin() {
  hasPkg = false; if (!alivePlane()) newPlane(AB.plane.x, AB.plane.z, Math.PI / 2);
  const pl = alivePlane(); st = 'plane'; chaseDone = false; t0 = G.time; downs0 = G.gangDowns || 0; bigPaid = false; setGoal(pl.x, pl.z, pl.y, 'PLANE', false); stage('THE PEACHES JOB'); G.say('Steal the plane by the runway (E to get in)', 6);
}
function reset(why) {
  st = 'idle'; hasPkg = false; chaseDone = false; endChase(); noGoal(); drop(pkgM); pkgM = null; setHud(''); if (crate) crate.visible = false; if (why) G.say('Mission failed: ' + why + '. Talk to Corbeau\'s man at the airport to try again.', 6);
}
function takePackage() {
  if (st !== 'pkg' || hasPkg) return; hasPkg = true; drop(pkgM); pkgM = null; if (bag) bag.visible = false; if (G.sfx) G.sfx.cash();
  st = 'back'; setGoal((AB.rx0 + AB.rx1) / 2, AB.rz, 0, 'LAND ON THE RUNWAY', true); stage('PACKAGE SECURED'); radio('You got it? Then get out of there and bring the plane home. Land on the runway.');
  angerGangs(ISL.x, ISL.z, 60);
}
const onRunway = r => r.x > AB.rx0 && r.x < AB.rx1 && Math.abs(r.z - AB.rz) < 18;
function nightFall() { const h = G.hour; if (h > 21 || h < 4.5) return; G.hour = 22; }
function handover() {
  if (st !== 'boss') { G.say(st === 'idle' ? '"I do not know you."' : '"Bring me what I asked for."', 3); return; }
  st = 'cut'; drop(bossM); bossM = null; const t0 = G.time;
  const say = (d, t) => lines.push({ at: t0 + d, fn: () => G.say(t, 5) });
  say(0, 'Corbeau looks you up and down: "So. You are the one who went into the Peaches\' nest."');
  lines.push({ at: t0 + 3, fn: () => { crate.visible = true; hasPkg = false; if (G.sfx) G.sfx.cash(); } });
  say(3.2, 'Corbeau takes the package. "Mmm. Beautiful. Nobody touches this. Nobody."');
  say(7, 'Corbeau: "You have style, my friend. Take the little island with the old fort. It is yours. And the helicopter... a gift."');
  lines.push({ at: t0 + 11, fn: finish });
}
function finish() {
  const secs = Math.round(G.time - t0), bonus = (bigPaid ? 3000 : 0) + (secs < 900 ? 2000 : 0), downs = (G.gangDowns || 0) - downs0, tot = PAY + bonus;
  G.inv.heist = true; G.money += tot; if (G.onMoney) G.onMoney(tot); if (G.banner) G.banner('MISSION PASSED', '#f2c21a'); if (G.sfx) G.sfx.cash();
  G.say('The Peaches Job: passed  +$' + tot + (bonus ? ' (bonus $' + bonus + (bigPaid ? ': Big Peach down' : '') + (secs < 900 ? (bigPaid ? ', ' : ': ') + 'fast job' : '') + ')' : '') + '.  Time ' + Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') + ', ' + downs + ' men down.  Your new lair: the fort island west of the harbour, helicopter on the roof.', 12);
  st = 'idle'; noGoal(); setHud(''); saveGame(); buildLair();
}

/* ---------- the Peaches chase: once you have the package and lift off the lagoon, Big Peach sends his orange gunship after your plane ---------- */
let chase = null, chaseCd = 0, chaseT = 0, chaseDone = false;
function startChase(px, pz, py) {
  const hl = makeAttackHeli(px - 160, pz - 120, 0); const k = G.helis.indexOf(hl); if (k >= 0) G.helis.splice(k, 1);   // a gunship you cannot steal
  hl.g.traverse(o => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0x4a5a2c) { o.material = o.material.clone(); o.material.color.setHex(0xf28a1e); } });
  hl.x = px - 160; hl.z = pz - 120; hl.y = Math.max(py + 25, 40); hl.h = 0; chase = hl; chaseT = 0; chaseCd = 2; chaseDone = true; stage('PEACHES GUNSHIP!', '#f28a1e'); radio('Big Peach sent a gunship after you! Keep low, keep moving, get that plane on the ground!');
}
function endChase(msg) { if (!chase) return; G.scene.remove(chase.g); chase = null; if (msg) G.say(msg, 4); }
function updateChase(dt) {
  const p = G.player, r = p.ride, plane = r && r.plane && !r.dead ? r : null;
  if (st !== 'back') { if (chase) endChase(); return; }
  if (!chase) { if (!chaseDone && hasPkg && plane && plane.air && Math.hypot(plane.x - ISL.x, plane.z - ISL.z) > 90) startChase(plane.x, plane.z, plane.y); return; }
  chaseT += dt; const c = chase, tx = plane ? plane.x - Math.cos(plane.h || 0) * 14 : c.x, tz = plane ? plane.z + Math.sin(plane.h || 0) * 14 : c.z, ty = plane ? plane.y + 4 : c.y;
  const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz) || 1, sp = Math.min(48, d * 1.4 + 8);
  c.x += dx / d * sp * dt; c.z += dz / d * sp * dt; c.y += (ty - c.y) * Math.min(1, dt * 1.2); c.h += (Math.atan2(-(p.z - c.z), p.x - c.x) - c.h) * Math.min(1, dt * 2); c.pitch = -.12; c.roll = 0;
  c.g.visible = true; c.g.position.set(c.x, c.y, c.z); c.g.rotation.set(0, c.h, c.pitch, 'YXZ'); c.rotor.rotation.y += 26 * dt; c.tail.rotation.z += 40 * dt;
  const dist = Math.hypot(c.x - (plane ? plane.x : p.x), c.z - (plane ? plane.z : p.z));
  if (plane && plane.air && dist < 70) { chaseCd -= dt; if (chaseCd <= 0) { chaseCd = 1.1 + Math.random() * .8; const hit = Math.random() < (dist < 30 ? .4 : .22);
    G.tracer(c.x, c.y + 1, c.z, plane.x + (hit ? 0 : (Math.random() - .5) * 6), plane.y + 1.5, plane.z + (hit ? 0 : (Math.random() - .5) * 6)); if (G.sfx) G.sfx.shot(true);
    if (hit) { if (plane.hp === undefined) plane.hp = 100; plane.hp -= 8 + Math.random() * 5; plane.copShot = G.time; if (G.shake) G.shake(.3); if (plane.hp > 0 && plane.hp < 50 && !plane.warned) { plane.warned = true; G.say('The plane is hit and smoking! Get it on the ground!', 4); } } } }
  if (!plane || !plane.air) { if (chaseT > 6 || (plane && !plane.air && onRunway(plane))) endChase('The Peaches gunship breaks off.'); }
  else if (chaseT > 75 || dist > 420) endChase('You lost the Peaches gunship.');
}
/* ---------- Big Peach: the boss of the island, a head taller, 220 health, shades and a gold chain, guarding the hut door ---------- */
function makeBig(m) {
  bigPeach = m; m.maxhp = m.hp = 220; m.hx = m.x = m.tx = -400; m.hz = m.z = m.tz = -246.4; m.p.h.scale.setScalar(1.14);
  const g = m.p.h, gold = M(0xd4a017, { metalness: .8, roughness: .25 });
  box(g, .3, .07, .06, M(0x0c0c10, { roughness: .3 }), 0, 1.45, .13);
  const chain = new T.Mesh(new T.TorusGeometry(.19, .028, 8, 18), gold); chain.rotation.x = Math.PI / 2 - .35; chain.position.set(0, 1.3, .07); g.add(chain);
}
// two sweeping searchlights on the army base: at night, if the beam finds you out in the open the whole base turns on you
function buildLights() {
  for (const [x, z, a0, sp] of [[-70, -588, 0, .55], [120, -588, 2.2, -.5]]) {
    const y = landHeight(x, z), pivot = new T.Group(); pivot.position.set(x, y + 9.5, z);
    const pole = new T.Mesh(new T.BoxGeometry(.7, 9.5, .7), M(0x4a4f56)); pole.position.set(x, y + 4.75, z); G.scene.add(pole);
    const lamp = new T.Mesh(new T.SphereGeometry(.6, 10, 8), new T.MeshBasicMaterial({ color: 0xfff6d0 })); pivot.add(lamp);
    const cone = new T.Mesh(new T.CylinderGeometry(7, .4, 60, 16, 1, true).rotateZ(-Math.PI / 2).translate(30, 0, 0), new T.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: .13, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    cone.rotation.z = -.34; pivot.add(cone); pivot.visible = false; G.scene.add(pivot); lights.push({ pivot, x, z, y: y + 9.5, a: a0, sp, pole });
  }
}
let spotCd = 0;
function updateLights(dt) {
  const night = G.hour > 20.5 || G.hour < 5.5, p = G.player; spotCd -= dt;
  for (const L of lights) {
    L.a += L.sp * dt; const near = Math.hypot(p.x - L.x, p.z - L.z) < 450; L.pivot.visible = night && near; if (!L.pivot.visible) continue;
    L.pivot.rotation.y = L.a;
    const px = p.ride ? p.ride.x : p.x, pz = p.ride ? p.ride.z : p.z, py = p.ride ? (p.ride.y || 0) : 0, dx = px - L.x, dz = pz - L.z, d = Math.hypot(dx, dz);
    if (spotCd > 0 || d < 4 || d > 36 || py > 12 || p.health <= 0) continue;
    let da = Math.atan2(-dz, dx) - L.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    if (Math.abs(da) < .24 && !G.inside) { spotCd = 9; angerGangs(px, pz, 90); crime(2, false); G.say('SEARCHLIGHT! They have spotted you!', 4); }
  }
}
/* ---------- the lair: the little fort on the island, and the helicopter that comes with it ---------- */
function buildLair() {
  if (lair) return; lair = new T.Group(); G.scene.add(lair);
  let y0 = -1e9; for (let dx = -10; dx <= 10; dx += 2.5) for (let dz = -10; dz <= 10; dz += 2.5) y0 = Math.max(y0, landHeight(LAIR.x + dx, LAIR.z + dz));
  const S = 9, top = y0 + 5.5, stone = M(0xcdb894), stone2 = M(0xb7a07a);
  const keep = new T.Mesh(new T.BoxGeometry(S * 2, top - y0 + 7, S * 2), stone); keep.position.set(LAIR.x, (top + y0 - 7) / 2, LAIR.z); lair.add(keep);
  const roof = new T.Mesh(new T.BoxGeometry(S * 2 + .4, .3, S * 2 + .4), stone2); roof.position.set(LAIR.x, top + .1, LAIR.z); lair.add(roof);
  for (let i = -4; i <= 4; i++) for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const b = new T.Mesh(new T.BoxGeometry(az ? 1.5 : .9, 1.2, az ? .9 : 1.5), stone); b.position.set(LAIR.x + (az ? i * 2.1 : ax * (S + .1)), top + .85, LAIR.z + (az ? az * (S + .1) : i * 2.1)); lair.add(b); }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const t = new T.Mesh(new T.CylinderGeometry(2.1, 2.3, 4.2, 12), stone2); t.position.set(LAIR.x + sx * S, top + 2, LAIR.z + sz * S); lair.add(t); const cap = new T.Mesh(new T.ConeGeometry(2.5, 1.8, 12), M(0x8a3a2a)); cap.position.set(LAIR.x + sx * S, top + 5.2, LAIR.z + sz * S); lair.add(cap); }
  const pole = new T.Mesh(new T.CylinderGeometry(.06, .06, 7, 6), M(0xe8e2d2)); pole.position.set(LAIR.x - S + 1.5, top + 3.8, LAIR.z); lair.add(pole);
  const flag = new T.Mesh(new T.PlaneGeometry(2.4, 1.5), new T.MeshBasicMaterial({ color: 0x15151a, side: T.DoubleSide })); flag.position.set(LAIR.x - S + 2.7, top + 6.4, LAIR.z); lair.add(flag);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#c9a227'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#15151a'; c.fillRect(6, 6, 116, 116); c.fillStyle = '#c9a227'; c.font = 'bold 90px sans-serif'; c.textAlign = 'center'; c.fillText('H', 64, 98);
  const pad = new T.Mesh(new T.CircleGeometry(5.2, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv) })); pad.position.set(LAIR.x + 2, top + .27, LAIR.z); lair.add(pad);
  addBox(LAIR.x - S, LAIR.z - S, LAIR.x + S, LAIR.z + S, top + .25);
  // a black and gold copy of the army helicopter, parked on the pad
  const hl = makeAttackHeli(LAIR.x + 2, LAIR.z, Math.PI / 2); hl.y = top + .27; hl.lair = true;
  hl.g.traverse(o => { if (o.isMesh && o.material && o.material.color) { const k = o.material.color.getHex(); if (k === 0x4a5a2c) { o.material = o.material.clone(); o.material.color.setHex(0x1b1d24); } else if (k === 0x2a3320) { o.material = o.material.clone(); o.material.color.setHex(0xc9a227); } } });
  hl.g.position.y = hl.y; lair.heli = hl; hl.attack = true;
  // E at the foot of the fort: up to the roof, and a menu for the lair
  addMarker({ x: LAIR.x, z: LAIR.z + S + 2.6, type: 'story', icon: '⌂', text: 'YOUR LAIR', color: 0xc9a227, onEnter: () => {
    G.menu('Your lair', 'The fort is yours.', [
      { label: 'Go up to the roof', fn: () => { const p = G.player; p.x = p.px = LAIR.x - 4; p.z = p.pz = LAIR.z + 3; p.y = top + .3; return true; } },
      { label: 'Save the game', fn: () => { saveGame(); G.say('Game saved', 2); return true; } },
      { label: 'Sleep until morning', fn: () => { G.hour = 7; saveGame(); G.say('You slept in the fort. It is morning.', 3); return true; } }]); } });
  lair.top = top; buildMainland();
}
// The lair's garage and pier on the mainland coast (the cars cannot cross the sea): store cars there (4 places), and a black-and-gold speedboat waits to take you over.
// A second boat is moored at the island's own jetty for the way back.
const GAR = { x: -178, z: -52 }, PIER = { x: -169, z: -44 }, ISLE_DOCK = { x: -474, z: 70 };
let boatA = null, boatB = null, boatT = 0;
function paintBoat(b) { b.g.traverse(o => { if (o.isMesh && o.material && o.material.color) { const k = o.material.color.getHex(); if (k === 0xf4f3ee) { o.material = o.material.clone(); o.material.color.setHex(0x1b1d24); } else if (k === 0x7a2a22) { o.material = o.material.clone(); o.material.color.setHex(0xc9a227); } } }); b.lair = true; return b; }
function buildMainland() {
  const gy = 0, g = new T.Group(); G.scene.add(g); lair.add(g);
  const wall = M(0x2a2d35), gold = M(0xc9a227), floorY = Math.max(gy, 0);
  box(g, 11, 4.6, 8, wall, GAR.x + 7, floorY + 2.3, GAR.z); box(g, 11.4, .3, 8.4, gold, GAR.x + 7, floorY + 4.75, GAR.z);
  box(g, .2, 3.6, 5.6, M(0x15161a), GAR.x + 12.55, floorY + 1.9, GAR.z); box(g, .3, .3, 5.8, gold, GAR.x + 12.6, floorY + 3.8, GAR.z);   // the roller door, in front
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = '#15151a'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#c9a227'; c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.fillText('THE LAIR', 128, 46);
  const sign = new T.Mesh(new T.PlaneGeometry(5, 1.25), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv) })); sign.position.set(GAR.x + 12.8, floorY + 4.1, GAR.z); sign.rotation.y = Math.PI / 2; g.add(sign);
  addBox(GAR.x + 1.5, GAR.z - 4, GAR.x + 12.5, GAR.z + 4, floorY + 4.6);
  // jetty: planks out over the water in front of the garage, mooring posts either side
  for (let i = 0; i < 8; i++) box(g, 4, .25, 2.2, M(0x8a6238), PIER.x, .55, PIER.z + 1 + i * 2.3);
  for (let i = 0; i < 4; i++) { box(g, .35, 1.4, .35, M(0x5a4228), PIER.x - 2.1, -.1, PIER.z + 2 + i * 4.6); box(g, .35, 1.4, .35, M(0x5a4228), PIER.x + 2.1, -.1, PIER.z + 2 + i * 4.6); }
  addMarker({ x: GAR.x + 18, z: GAR.z, car: true, type: 'garage', icon: 'P', id: 'lair', fx: GAR.x + 15, fz: GAR.z + 9, text: 'LAIR GARAGE', color: 0xc9a227, onEnter: storeCar });
  addMarker({ x: GAR.x + 15, z: GAR.z + 9, type: 'garage', icon: 'P', id: 'lair', cx: GAR.x + 19, cz: GAR.z, ch: Math.PI / 2, text: 'LAIR GARAGE', color: 0xc9a227, onEnter: garageMenu });
  addMarker({ x: PIER.x, z: PIER.z - 1.5, type: 'story', icon: '⚓', text: 'LAIR BOAT', color: 0xc9a227, onEnter: () => { G.say('Your speedboat is moored at the pier. Get in (E) and sail west to the fort island. The lair garage is right beside it.', 5); } });
}
function boats(dt) {
  boatT -= dt; if (boatT > 0) return; boatT = 6;
  for (const [ref, x, z, h] of [['A', PIER.x + 5.5, PIER.z + 8, Math.PI], ['B', ISLE_DOCK.x, ISLE_DOCK.z + 2, -Math.PI / 2]]) {
    const b = ref === 'A' ? boatA : boatB; if (b && G.boats.includes(b) && !(b.hp <= 0)) continue;
    if (Math.hypot(G.player.x - x, G.player.z - z) < 60) continue;       // do not pop one up in front of you
    const nb = paintBoat(newBoat(x, z, h)); if (ref === 'A') boatA = nb; else boatB = nb;
  }
}

/* ---------- setup and the per-frame update ---------- */
export function setupHeist() {
  G.onRoadDBG = onRoad;
  makeGiver(); makeBoss(); bag = new T.Mesh(new T.BoxGeometry(.5, .3, .35), M(0xf28a1e, { emissive: 0xf28a1e, emissiveIntensity: .5 })); bag.visible = false; G.scene.add(bag);
  G.heistInfo = () => (st === 'idle' ? null : { name: 'The Peaches Job', pay: PAY, text: hudText(), marks: [] });
  G.heistDBG = { get st() { return st; }, set st(v) { st = v; }, get hasPkg() { return hasPkg; }, set hasPkg(v) { hasPkg = v; }, begin, takePackage, handover, finish, buildLair, get lair() { return lair; }, get chase() { return chase; }, get chaseDone() { return chaseDone; }, get boss() { return boss; }, PAD, BOSS, LAIR, ISL, SPLASH, PKG, reset };
}
function hudText() {
  const p = G.player, r = p.ride, inPlane = r && r.plane, inWar = r && r.heli && !r.plane;
  switch (st) {
    case 'plane': return 'Steal the plane at the airport (E to get in)';
    case 'fly': return inPlane ? 'Fly west to Palm Island. Set the plane down on the water at the green ring (W throttle, hold Space to lift off), then swim ashore (F)' : 'Get back into the plane';
    case 'pkg': return 'The package is in the hut on Palm Island. The Peaches are armed. Take it (E)';
    case 'back': return inPlane ? 'Fly the package back and land on the airport runway' : 'Get back in the plane (it is on the water by Palm Island)';
    case 'base': return G.hour > 21 || G.hour < 5 ? 'Night: sneak into the army base and steal a military helicopter. Keep out of sight' : 'Steal a military helicopter from the army base';
    case 'deliver': return inWar ? 'Fly the package to the helipad on the roof of the tallest tower' : 'Get back in a helicopter';
    case 'boss': return 'Deal with the guards on the roof, then give Corbeau the package (E)';
    default: return '';
  }
}
export function updateHeist(dt) {
  const t = G.time; if (bigPeach && bigPeach.state === 'down' && st !== 'idle' && !bigPaid) { bigPaid = true; stage('BIG PEACH DOWN', '#f28a1e'); G.say('Big Peach is down: +$3000 bonus when you finish', 4); }
  if (G.inv && G.inv.heist && !lair) buildLair();
  if (!bigPeach) { const m = G.gang.find(g => g.g.name === 'The Peaches'); if (m) makeBig(m); }
  if (!lights.length) buildLights();
  updateChase(dt);
  if (lair) boats(dt);
  if (lair) for (const h of G.helis) {   // the lair pad is a repair bay: any helicopter that sits on it is fixed up
    if (h.dead || h.air || !(h.hp < 100) || Math.hypot(h.x - (LAIR.x + 2), h.z - LAIR.z) > 7 || Math.abs(h.y - lair.top) > 2) continue;
    h.hp = Math.min(100, h.hp + dt * 12); h.warned = false; if (h.hp >= 100 && G.say) G.say('Helicopter fully repaired by your crew', 3);
  }
  updateLights(dt);
  while (lines.length && lines[0].at <= t) lines.shift().fn();
  const p = G.player, near = (o, d) => Math.hypot(p.x - o.x, p.z - o.z) < d;
  for (const n of [giver, boss]) if (n) { const o = n === boss ? PAD : GIVER; n.h.visible = near(o, 260); if (n.h.visible) { playAnim(n, 'Idle'); n.mixer.update(dt); } }
  if (boss && boss.h.visible && (st === 'boss' || st === 'cut')) boss.h.rotation.y += (Math.atan2(p.x - BOSS.x, p.z - BOSS.z) - boss.h.rotation.y) * Math.min(1, dt * 4);
  if (beam && beam.visible) beam.material.opacity = .26 + Math.sin(t * 4) * .08;
  if (bag && bag.visible) { bag.rotation.y += dt; bag.position.y = bag.userData.y + Math.sin(t * 3) * .08; }
  if (st === 'idle') return setHud('');
  if (p.health <= 0) { if (!wasDead) { wasDead = true; if (st === 'base' || st === 'deliver' || st === 'boss') { st = 'base'; setGoal(30, -573, 0, 'MILITARY HELICOPTER', false); G.say('You were taken out. The job goes on: get a helicopter from the army base.', 6); } else reset('you were killed'); } return; }
  wasDead = false;
  const r = p.ride, inPlane = r && r.plane, inWar = r && r.heli && !r.plane, hx = r ? r.x : p.x, hz = r ? r.z : p.z;
  setHud(hudText());
  if (st === 'plane') {
    const pl = alivePlane(); if (pl) { setGoal(pl.x, pl.z, pl.y, 'PLANE', false); } else newPlane(AB.plane.x, AB.plane.z, Math.PI / 2);
    if (inPlane) { st = 'fly'; setGoal(SPLASH.x, SPLASH.z, 0, 'SET DOWN ON THE WATER HERE', true); radio('Good. Now fly west to Palm Island. Put it down in the lagoon, the Peaches have the beach covered.'); stage('PLANE STOLEN'); }
  } else if (st === 'fly') {
    if (inPlane && !r.air && r.v < 5 && Math.hypot(r.x - SPLASH.x, r.z - SPLASH.z) < 45) { st = 'pkg'; hasPkg = false; this_pkg(); }
    else if (!r && Math.hypot(p.x - ISL.x, p.z - ISL.z) < 75 && !p.car) { st = 'pkg'; this_pkg(); }
    else if (!inPlane) { const pl = alivePlane(); if (pl && !r) setGoal(pl.x, pl.z, pl.y, 'PLANE', false); }
  } else if (st === 'back') {
    const pl = alivePlane();
    if (!inPlane) { if (pl) setGoal(pl.x, pl.z, pl.y, 'PLANE', false); else { newPlane(SPLASH.x, SPLASH.z, 0); } }
    else setGoal((AB.rx0 + AB.rx1) / 2, AB.rz, 0, 'LAND ON THE RUNWAY', true);
    if (inPlane && !r.air && r.v < 5 && onRunway(r)) {
      st = 'base'; nightFall(); setGoal(30, -573, 0, 'MILITARY HELICOPTER', false);
      stage('NIGHT FALLS', '#9ab0ff'); radio('The plane is too slow for the roof. Go next door to the army base and take a helicopter. Watch the searchlights.'); saveGame();
    }
  } else if (st === 'base') {
    const w = aliveWar().filter(h => !h.lair).sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz))[0]; if (w) setGoal(w.x, w.z, w.y, 'MILITARY HELICOPTER', false);
    if (inWar && r.attack) { st = 'deliver'; crime(3, false); angerGangs(r.x, r.z, 120); setGoal(PAD.x, PAD.z, PAD.y, 'LAND ON THE ROOF HERE', true); stage('HELICOPTER STOLEN', '#ff6a4a'); radio('Now the roof of my tower, the tallest in town. My guards are nervous, so do not wave. Land on the H.'); }
  } else if (st === 'deliver') {
    if (inWar && !r.air && r.y > 100 && Math.hypot(r.x - PAD.x, r.z - PAD.z) < 14) { st = 'boss'; noGoal(); if (bossM) bossM.mesh.visible = false; stage('THE ROOF'); G.say('Corbeau is waiting by the red carpet. His guards are twitchy.', 6); }
    else if (!inWar) { const w = aliveWar()[0]; if (w && !r) setGoal(w.x, w.z, w.y, 'HELICOPTER', false); } else setGoal(PAD.x, PAD.z, PAD.y, 'LAND ON THE ROOF HERE', true);
  } else if (st === 'boss') {
    if (bossM && boss) { /* the boss marker is the E point beside him */ }
  }
}
function this_pkg() {
  noGoal(); const y = landHeight(ISL.x, ISL.z) - .3;
  setGoal(PKG.x, PKG.z, y + .8, 'THE PACKAGE', false);
  if (!pkgM) pkgM = addMarker({ x: PKG.x, z: PKG.z + .8, y: y, type: 'story', icon: '▣', text: 'PACKAGE', color: 0xf28a1e, onEnter: takePackage });
  bag.position.set(PKG.x + .0, y + .9, PKG.z); bag.userData.y = y + .95; bag.visible = true;
  stage('PALM ISLAND', '#f28a1e'); radio('Big Peach keeps it in the hut. He has eight men with rifles. Be quick, and do not get greedy.');
}
