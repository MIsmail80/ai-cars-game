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
global.localStorage = {getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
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
}
check().catch(err=>{ console.error(err);process.exitCode=1; });
