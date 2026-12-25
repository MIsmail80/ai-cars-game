// Run with node tools/check-race.cjs. No browser or npm install needed.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
process.chdir(path.join(__dirname, '..'));
for (const file of [...fs.readdirSync('src').filter(f=>f.endsWith('.js')).map(f=>'src/'+f),'sound.js']) {
  const result = spawnSync(process.execPath,['--input-type=module','--check'],{input:fs.readFileSync(file)});
  assert.equal(result.status,0,file + ': ' + result.stderr);
}
const storage = new Map();
global.localStorage = {getItem:k=>storage.get(k) ?? null,setItem:(k,v)=>storage.set(k,v)};
// Run the real input handlers without loading Three.js or a browser.
function checkSteering(state, LANES) {
  const handlers = {};
  const target = { addEventListener(type, fn) { handlers[type] = fn; }, setPointerCapture() {} };
  const timers = new Map();
  let now = 0, id = 0;
  function advance(ms) {
    now += ms;
    for (const [key, task] of timers) {
      if (task.time <= now) {
        timers.delete(key);
        task.fn();
      }
    }
  }
  const input = fs.readFileSync('src/input.js','utf8')
    .replace(/^import .*;$/gm,'').replace(/^export /gm,'');
  require('node:vm').runInNewContext(input, {
    window: target, canvas: target, document: {getElementById: () => ({})},
    state, LANES, innerWidth: 800, Sound: {laneChange() {}},
    setTimeout(fn, ms) { timers.set(++id, {fn, time: now + ms}); return id; },
    clearTimeout(key) { timers.delete(key); },
  });
  for (const right of [true, false]) {
    const start = right ? 0 : 2, end = right ? 2 : 0;
    for (const code of [right ? 'ArrowRight' : 'ArrowLeft', right ? 'KeyD' : 'KeyA', 'pointer']) {
      const event = { code, button: 0, pointerId: 1, clientX: right ? 750 : 50, preventDefault() {} };
      const down = () => (code === 'pointer' ? handlers.pointerdown : handlers.keydown)(event);
      const up = () => (code === 'pointer' ? handlers.pointerup : handlers.keyup)(event);
      state.targetLane = start;
      down();
      assert.equal(state.targetLane, 1);
      advance(299);
      if (code !== 'pointer') handlers.keydown({...event, repeat: true});
      up();
      advance(500);
      assert.equal(state.targetLane, 1, 'short press');
      state.targetLane = start;
      down();
      advance(300);
      assert.equal(state.targetLane, end, 'long press');
      up();
      down();
      up();
      assert.equal(state.targetLane, end, 'road boundary');
      state.targetLane = start;
      down();
      if (code === 'pointer') handlers.pointercancel(event);
      else handlers.blur();
      advance(500);
      assert.equal(state.targetLane, 1, 'cancelled press');
    }
  }
  handlers.keydown({code:'Numpad4', key:'ArrowLeft', preventDefault() {}});
  assert.equal(state.targetLane, 0);
  handlers.keyup({code:'Numpad4', key:'ArrowLeft'});
  const tap = {code:'KeyD', preventDefault() {}};
  handlers.keydown(tap);
  handlers.keyup(tap);
  handlers.keydown(tap);
  handlers.keyup(tap);
  assert.equal(state.targetLane, 2, 'two rapid taps');
  console.log('Keyboard and pointer taps, holds, cancellation and lane limits passed');
}
function checkLanguages() {
  const picker = { addEventListener(type, fn) { this[type] = fn; } };
  const html = fs.readFileSync('index.html', 'utf8');
  const labels = [...html.matchAll(/data-(?:i18n|label|title)="(\w+)"/g)].map(match => match[1]);
  const document = { documentElement: {}, getElementById: () => picker, querySelectorAll: () => [] };
  const source = fs.readFileSync('src/i18n.js', 'utf8').replace(/^export /gm, '');
  function init() {
    const context = { document, localStorage };
    require('node:vm').runInNewContext(source, context);
    return context;
  }
  const { t, onLanguageChange } = init();
  function select(code) {
    picker.value = code;
    picker.change();
  }
  assert.equal(document.documentElement.dir, 'rtl');
  assert.equal(t('garage'), 'الجراج');
  assert.equal(t('anas'), 'تراك أنس 🧩 كنز المكعبات');
  assert.equal(t('maryam'), 'تراك مريم 🚀 صاروخ الحلوى');
  assert(!html.includes('data-track="candy"'));
  assert.equal(t('buy', { coins: 10 }), 'شراء مقابل 10 عملات');
  for (const key of labels) assert(t(key), key);
  select('en');
  assert.equal(document.documentElement.dir, 'ltr');
  assert.equal(t('garage'), 'Garage');
  assert.equal(t('anas'), 'Anas Track 🧩 Block Treasure');
  assert.equal(t('maryam'), 'Maryam Track 🚀 Candy Rocket');
  for (const key of labels) assert(t(key) && !/\p{Script=Arabic}/u.test(t(key)), key);
  assert.equal(localStorage.getItem('nrLanguage'), 'en');
  console.log('Arabic default, English labels and text direction passed');
  return { t, onLanguageChange, select, init };
}

function checkImpacts(state, resetState, LANES, t) {
  const enemies = [], obstacles = [], collectibles = [], alerts = [];
  const source = fs.readFileSync('src/collisions.js','utf8')
    .replace(/^import .*;$/gm,'').replace(/^export /gm,'');
  const context = {
    state, enemies, obstacles, collectibles, LANES, t, nearMissEl: {}, retire() {},
    player: { position: { x: 0, z: 0 } }, vehicle: {},
    award: (message, coins) => alerts.push({ message, coins }),
    Sound: { noise() {}, nearMiss() {}, collect() {} },
  };
  require('node:vm').runInNewContext(source, context);
  const { checkCollisions, checkNearMiss, checkCollectibles } = context;
  resetState();
  context.hitBall();
  assert(state.health < 100 && state.speed < 45);
  assert(alerts.pop().message.includes('Ball'));
  const car = (z, previousZ, laneOffset = 0, speed = 25) => ({
    position: { z }, userData: { previousZ, laneOffset, previousLaneOffset: laneOffset, speed }
  });
  const pickup = type => {
    collectibles.push({ position: {x:0, z:0}, userData: {type} });
    assert(checkCollectibles());
    assert.equal(collectibles.length, 0);
    assert(!checkCollectibles(), 'pickup consumed once');
  };

  for (const sign of [-1, 1]) {
    resetState();
    enemies[0] = car(-2, -2.3);
    state.offset = sign * 2;
    checkNearMiss();
    state.offset = sign * 1.8;
    assert.equal(checkCollisions(sign * 2), false);
    assert.equal(state.targetLane, sign + 1);
    assert.equal(Math.sign(state.lateralVel), sign);
    assert(state.speed > 0 && state.speed < 45);
    const { speed, health } = state;
    assert(health < 100 && health > 0);
    state.offset = 0;
    assert.equal(checkCollisions(sign * 1.8), false);
    assert.equal(state.speed, speed);
    assert.equal(state.health, health, 'one penalty per contact');
    enemies[0].position.z = 4;
    checkNearMiss();
    assert.equal(state.nearMissCount, 0);
    enemies[0] = car(-3.4, -3.8);
    state.offset = sign * 1.6;
    checkCollisions(sign * 1.7);
    assert.match(alerts.at(-1).message, /Sideswipe/);
    const before = state.health;
    enemies.push(car(-3.4, -3.9, state.offset));
    assert.equal(checkCollisions(state.offset), false, 'rear hit during a scrape');
    assert(state.health < before, 'another car can deal damage');
    enemies.length = 0;
  }

  resetState();
  enemies.push(car(3.5, 3.7, 0, 50));
  assert.equal(checkCollisions(0), false, 'traffic coming up behind player');
  assert.match(alerts.at(-1).message, /Hit from behind/);
  assert(state.health < 100);
  enemies[0] = car(-3.5, -3.7);
  state.offset = 1.35;
  assert.equal(checkCollisions(1.15), false);
  assert.match(alerts.at(-1).message, /Rear-end/, 'crossed bumper before moving away');

  function rearImpact(speed, nitroActive = false, type = 'sedan') {
    resetState();
    Object.assign(state, { speed, nitroActive });
    enemies[0] = car(-3.5, -4);
    enemies[0].userData.type = type;
    assert.equal(checkCollisions(0), false);
    assert(state.running && state.health > 0 && state.health < 100);
    assert(state.speed >= 15 && state.speed < speed && state.impactTimer > 0 && state.lateralVel);
    assert(enemies[0].userData.speed > state.speed, 'traffic pulls away');
    return { damage: 100 - state.health, loss: 1 - state.speed / speed, recovery: state.impactTimer };
  }
  const gentle = rearImpact(35);
  const hard = rearImpact(75);
  assert(hard.damage > gentle.damage && hard.loss > gentle.loss && hard.recovery > gentle.recovery);
  assert(rearImpact(75, false, 'truck').damage > hard.damage);
  assert(rearImpact(75, true).damage > hard.damage);
  const hp = state.health;
  enemies[0].position.z = -5;
  checkCollisions(0);
  enemies[0].position.z = -3.5;
  checkCollisions(0);
  assert.equal(state.health, hp, 'brief re-contact is protected');
  state.elapsed += 2;
  enemies[0].position.z = -5;
  checkCollisions(0);
  enemies[0].position.z = -3.5;
  checkCollisions(0);
  assert(state.health < hp, 'new hit after separation');
  state.health = 1;
  enemies[0] = car(-3.5, -4);
  assert.equal(checkCollisions(0), true);
  assert.equal(state.health, 0);

  resetState();
  assert.equal(state.health, 100);
  assert.equal(state.impactTimer, 0);
  state.health = 48;
  pickup('repair');
  assert.equal(state.health, 73);
  pickup('repair');
  pickup('repair');
  assert.equal(state.health, 100);
  assert.match(alerts.at(-1).message, /\+2$/);
  pickup('repair');
  assert.equal(state.health, 100);
  assert.equal(state.score, 0);
  pickup('coin');
  assert.equal(alerts.at(-1).coins, 1);
  pickup('lightning');
  assert.equal(state.score, 75);

  resetState();
  enemies[0] = car(1, .5, 2.2);
  checkNearMiss();
  enemies[0].position.z = 4;
  checkNearMiss();
  checkNearMiss();
  assert.equal(state.nearMissCount, 1);
  assert.equal(state.score, 40);
  const cone = () => obstacles.push({position:{z:-1}, userData:{laneOffset:0, obstacleType:'cone'}});
  cone();
  state.speed = 15;
  assert.equal(checkCollisions(0), false);
  assert.equal(state.speed, 15);
  assert(state.health < 100 && state.health > 100 - gentle.damage);
  assert.equal(obstacles.length, 0);
  assert.match(alerts.at(-1).message, /Cone hit/);
  cone();
  state.health = 1;
  assert.equal(checkCollisions(0), true);
  assert.equal(state.health, 0);
  resetState();
  context.vehicle.motorcycle = true;
  enemies[0] = car(0, -.5, 1.4);
  checkCollisions(0);
  assert.equal(state.health, 100, 'motorcycle fits through a narrower gap');
  checkNearMiss();
  enemies[0].position.z = 3.2;
  checkNearMiss();
  assert.equal(state.nearMissCount, 1);
  enemies[0] = car(-2.8, -3.3);
  checkCollisions(0);
  assert.equal(state.health, 100);
  enemies[0] = car(-2.5, -2.8);
  checkCollisions(0);
  assert(state.health < 100, 'front wheel reaches traffic');
  resetState();
  console.log('Weighted hits, recovery, repeat contact, zero health, repairs and pickups passed');
}

function checkModelPaint(modelPaint) {
  const material = name => ({name, color: {}, clone() { return {...this}; }});
  const panel = (name, mat, size) => ({
    isMesh: true, name, material: mat, scale: {x:1, y:1, z:1},
    geometry: { boundingBox: { min: {x:0, y:0, z:0}, max: {x:size, y:size, z:size} } }
  });
  const shared = material('Plastic');
  const body = panel('Panel', shared, 5);
  const wheel = panel('Wheel1', shared, 8);
  const glass = panel('Glass', material('Window'), 10);
  const detail = panel('Badge', material('Silver'), 1);
  const model = { traverse: fn => [wheel, glass, detail, body].forEach(fn) };
  const [auto] = modelPaint(model, {});
  assert.equal(body.material, auto);
  assert.notEqual(auto, shared);
  assert.equal(wheel.material, shared);
  assert.equal(glass.material.name, 'Window');
  const finish = material('Paint');
  const trim = material('Chrome');
  body.material = [trim, finish];
  const [named] = modelPaint(model, {});
  assert.equal(body.material[1], named);
  assert.notEqual(named, finish);
  assert.equal(body.material[0], trim);
  console.log('Automatic body selection, shared and multiple materials passed');
}

async function checkGarage(vehicles, language, createPaint, palette) {
  const dom = {};
  const swatches = [-1, ...palette.keys()].map(idx => ({
    dataset: {idx}, classList: {toggle() {}}, setAttribute(key, value) {this[key] = value;}
  }));
  const document = {
    querySelectorAll: () => swatches,
    querySelector: key => dom[key] ??= {
      style: {setProperty() {}}, firstElementChild: {}, setAttribute(key, value) {this[key] = value;}
    }
  };
  localStorage.setItem('nightRacerCarColor', 2);
  localStorage.setItem('nightRacerCarGloss', 1);
  const color = {hex: 0x123456, clone() {return {...this};}, setHex(hex) {this.hex = hex;}, copy(c) {this.hex = c.hex;}};
  let body;

  const profile = {coins: 15, car: 0, owned: [0], levels: [1,0,0,0]};
  localStorage.setItem('nrGarage', JSON.stringify(profile));
  const saved = () => JSON.parse(localStorage.getItem('nrGarage'));
  const garage = fs.readFileSync('src/garage.js','utf8')
    .replace(/^import .*;$/gm,'').replace(/^export /gm,'');
  const state = {};
  require('node:vm').runInNewContext(garage, {
    document, localStorage, state, vehicles, ...language, window: {addEventListener() {}},
    showVehicle: entry => {
      body = {color: color.clone()};
      return {paint: createPaint(entry.id, [body], palette)};
    },
  });
  await Promise.resolve();
  assert.equal(dom['#startBtn'].disabled, false);
  assert.equal(body.color.hex, palette[2], 'preserve previous Toyota paint');
  assert.equal(body.roughness, .24);
  for (const [car, name] of [[3, 'Pop Moto'], [4, 'Bolt 77'], [5, 'Flash 54'], [6, 'Shadow']]) {
    await dom['#next'].onclick();
    assert.equal(dom['#modelName'].textContent, name);
    assert.equal(dom['#startBtn'].hidden, false);
    assert.equal(dom['#startBtn'].disabled, false);
    assert.equal(dom['#buyBtn'].hidden, true);
    assert.equal(body.color.hex, color.hex, name + ' factory paint');
    assert.equal(swatches[0]['aria-pressed'], 'true');
    swatches[car].onclick();
    assert.equal(body.color.hex, palette[car - 1]);
    dom['#glossToggle'].onclick();
    assert.equal(body.roughness, .24);
    swatches[0].onclick();
    assert.equal(body.color.hex, color.hex);
    swatches[car].onclick();
    assert.deepEqual(saved(), {...profile, car}, name + ' selected without spending coins');
  }
  await dom['#next'].onclick();
  assert.equal(dom['#startBtn'].hidden, true);
  assert.deepEqual(saved(), {...profile, car:6}, 'preview does not spend or equip');
  assert.equal(dom['#buyBtn'].disabled, false);
  dom['#buyBtn'].onclick();
  await Promise.resolve();
  assert.equal(dom['#startBtn'].disabled, false);
  assert.deepEqual(saved(), {...profile, car:1, coins:5, owned:[0,1]});
  assert.equal(state.accel, 27, 'engine upgrade and Sprint bonus');
  await dom['#next'].onclick();
  assert.equal(dom['#buyBtn'].disabled, true);
  assert.equal(saved().car, 1);
  assert.equal(dom['#buyBtn'].firstElementChild.textContent, 'Buy for 20 coins');
  assert.equal(dom['#vehicleStatus'].textContent, 'You need 15 more coins');
  language.select('ar');
  assert.equal(dom['#vehicleStatus'].textContent, 'العملات المطلوبة لإتمام الشراء · 15');
  assert.equal(dom['#wallet'].textContent, 'رصيد العملات · 5');
  assert.equal(saved().car, 1);
  language.select('en');
  assert.equal(language.init().t('garage'), 'Garage', 'saved language on reload');
  await dom['#next'].onclick();
  assert.equal(saved().car, 0, 'wrap to Toyota');
  assert.equal(body.color.hex, palette[2]);
  for (const id of [3,4,5,6]) {
    await dom['#next'].onclick();
    assert.equal(body.color.hex, palette[id - 1]);
    assert.equal(swatches[id]['aria-pressed'], 'true');
    assert.equal(dom['#glossToggle']['aria-pressed'], 'true');
  }
  console.log('Garage preview, individual paint and gloss, unlock and wraparound passed');
}
function checkCandyPath({candyPoint, period, runs, ramp}) {
  assert(period > 880);
  assert.equal(runs.length, 4);
  const near = (a,b) => assert(Math.abs(a-b) < 1e-5, a+' != '+b);
  const depth = runs.reduce((sum,r) => sum+r.length, 0);
  let jumps = 0, previous = candyPoint(-1);
  for (let d=0; d<=period; d++) {
    const p = candyPoint(d), next = candyPoint(d+period);
    near(p.x,next.x);
    near(p.y,next.y);
    near(p.z-depth,next.z);
    assert(Math.hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z)<1.25, 'path discontinuity at '+d);
    if (p.airborne && !previous.airborne) jumps++;
    previous = p;
  }
  assert.equal(jumps,3);
  for (const run of runs) {
    const top = candyPoint(run.start+run.length+run.loop/2);
    near(top.angle, Math.PI);
    near(top.y,run.loop/Math.PI);
    if (!run.gap) continue;
    const [start,end] = run.gap.map(s=>s+run.start);
    const peak = candyPoint((start+end)/2);
    assert(peak.airborne && peak.y > candyPoint(start).y);
    near(peak.angle,0);
    for (const edge of [start-ramp,start,end,end+ramp]) {
      const before = candyPoint(edge-1e-6), after = candyPoint(edge+1e-6);
      near(before.y,after.y);
      near(before.angle,after.angle);
    }
    for (let d=start-ramp; d<=end+ramp; d++) {
      assert(candyPoint(d).launchZone);
      assert.equal(candyPoint(d).airborne,d>start && d<end);
    }
  }
  console.log('Candy Rocket loops, jumps, obstacle exclusion zones and continuous repeat passed');
}

function checkAnas({lapLength, bridgeHeight, anasCenter, nextEvent, crossTarget, events}, state, reset, lanes) {
  assert.equal(lapLength, 2800);
  let climbs = 0;
  for (let d=0; d<lapLength; d++) {
    if (!bridgeHeight(d) && bridgeHeight(d+1)) climbs++;
    for (const f of [bridgeHeight, anasCenter]) {
      assert(Math.abs(f(d)-f(d-lapLength)) < 1e-7);
      assert(Math.abs(f(d+1)-f(d)) < .4);
    }
  }
  assert.equal(climbs, 4);
  assert.equal(nextEvent(lapLength-1).ahead, events[0].at+1);
  reset();
  const hit = (at, offset, step=1.4) => {
    state.distance = at-2;
    state.offset = offset;
    return crossTarget(state, state.distance-step, lanes);
  };
  assert.equal(hit(events[0].at, 0), undefined, 'missed letter');
  assert.equal(state.letters, 0);
  for (const e of events) {
    const lane = lanes[e.lane];
    const expected = e.type === 'letter' && state.letters === 3 ? 'treasure' : e.type;
    if (e.type === 'ball') assert.equal(hit(e.at,lanes[(e.lane+1)%3]),undefined);
    if (e.type === 'boost') { state.nitro = 80; state.speed = 84; }
    assert.equal(hit(e.at,lane), expected);
    if (e.type === 'boost') {
      assert.equal(state.nitro,100);
      assert.equal(state.speed,state.maxSpeed);
    }
    assert.equal(hit(e.at+1.4,lane), undefined, 'no duplicate');
  }
  assert.equal(state.treasures,2);
  assert.equal(state.score,1050);
  assert.equal(hit(lapLength+events[0].at+.3,lanes[0]),'letter');
  reset();
  assert.equal(state.letters+state.treasures,0);
  console.log('Block Treasure bridges, repeat, rolling balls, pickups, boosts and reset passed');
}

function checkDrivers({ drivers, loadDriver, selectedSuit }, t) {
  assert.deepEqual(drivers.map(d => d.id), ['anas', 'maryam']);
  assert.equal(loadDriver().driver, 'anas');
  for (const driver of drivers) {
    assert(t(driver.name));
    assert.equal(new Set(driver.suits.map(s => s.id)).size, 3);
    for (const suit of driver.suits) {
      assert(t(suit.id));
      assert(fs.existsSync(suit.image), suit.image);
      const profile = loadDriver();
      profile.driver = driver.id;
      profile.outfits[driver.id] = suit.id;
      localStorage.setItem('nrDriver', JSON.stringify(profile));
      assert.equal(selectedSuit(loadDriver()), suit);
    }
  }
  assert.equal(selectedSuit(loadDriver(), 'anas').id, 'checker');
  assert.equal(selectedSuit(loadDriver(), 'maryam').id, 'wings');
  localStorage.setItem('nrDriver', '{"driver":"unknown","outfits":{"anas":"star","maryam":"wave"}}');
  assert.equal(selectedSuit(loadDriver()).id, 'bolt');
  assert.equal(selectedSuit(loadDriver(), 'maryam').id, 'wave');
  localStorage.setItem('nrDriver', '{');
  assert.equal(loadDriver().driver, 'anas');
  storage.delete('nrDriver');
  console.log('Driver images, independent suit choices and saved data recovery passed');
}

async function check() {
  const source = fs.readFileSync('src/state.js','utf8');
  const {state,resetState,saveBest} = await import('data:text/javascript,'+encodeURIComponent(source));
  assert(saveBest(104.2,25));
  assert.equal(state.bestTime,25);
  assert(!saveBest(104.5,27));
  assert.equal(state.bestTime,27);
  Object.assign(state,{offset:4.2,baseCruise:71,boostTap:.5,combo:4,nitro:20,paused:true,region:3});
  resetState();
  assert.deepEqual([state.offset,state.speed,state.boostTap,state.combo,state.nitro,state.paused,state.region],[0,45,0,0,100,false,3]);
  console.log('Module syntax, best records and race reset passed');
  const load = file => import('data:text/javascript,' + encodeURIComponent(fs.readFileSync(file,'utf8')));
  const { LANES, CAR_COLORS } = await load('src/config.js');
  checkAnas(await load('src/anasPath.js'),state,resetState,LANES);
  checkCandyPath(await load('src/candyPath.js'));
  checkSteering(state, LANES);
  const { vehicles } = await load('src/vehicles.js');
  assert.equal(new Set(vehicles.map(v => v.id)).size, vehicles.length);
  for (const entry of vehicles) {
    if (!entry.file) continue;
    const glb = fs.readFileSync(entry.file);
    assert.equal(glb.toString('ascii', 0, 4), 'glTF', entry.file);
    assert.equal(glb.readUInt32LE(8), glb.length, entry.file);
    const model = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    const wheels = model.nodes.filter(node => model.meshes[node.mesh] && /^Wheel\d+$/i.test(node.name));
    assert.equal(wheels.length, entry.motorcycle ? 2 : 4, entry.name + ' wheel count');
  }
  console.log('Vehicle ids, GLB files and wheel counts passed');
  const language = checkLanguages();
  checkDrivers(await load('src/drivers.js'), language.t);
  checkImpacts(state, resetState, LANES, language.t);
  const { modelPaint, createPaint } = await load('src/paint.js');
  checkModelPaint(modelPaint);
  await checkGarage(vehicles, language, createPaint, CAR_COLORS);
}
check().catch(err=>{ console.error(err);process.exitCode=1; });
