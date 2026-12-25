// Distance along the race stays linear, even where a loop doubles back in Z.
// Each run ends with a full vertical loop, shifting across to the next run.
export const runs = [
  { length: 304, loop: 224, turns: [[76,0],[150,14],[248,14],[296,0]],
    hills: [[76,72,5]], gap: [192,232] },
  { length: 360, loop: 268, turns: [[32,0],[105,-18],[184,9],[268,-15],[336,0]],
    hills: [[36,86,7],[128,68,4],[218,102,10]] },
  { length: 248, loop: 196, turns: [[28,0],[96,13],[164,13],[228,0]],
    hills: [], gap: [104,156] },
  { length: 400, loop: 252, turns: [[24,0],[94,-17],[166,5],[232,-9],[312,-9],[380,0]],
    hills: [[32,64,4],[96,76,6]], gap: [240,304] }
];

export const ramp = 28;
let distance = -56, depth = 0;
for (const run of runs) {
  run.start = distance;
  run.depth = depth;
  distance += run.length + run.loop;
  depth += run.length;
}
export const period = distance - runs[0].start;
const tau = 2 * Math.PI;
const ease = t => t*t*(3-2*t);

function bend(turns, s) {
  for (let i = 1; i < turns.length; i++) {
    const [end, to] = turns[i];
    if (s > end) continue;
    const [start, from] = turns[i-1];
    return from + (to-from)*ease(Math.max(0, (s-start)/(end-start)));
  }
  return 0;
}

export function candyPoint(d) {
  const cycle = Math.floor((d - runs[0].start) / period);
  const local = d - cycle * period;
  const index = runs.findLastIndex(run => local >= run.start);
  const run = runs[index];
  const s = local - run.start;
  const side = index % 2 ? -1 : 1;
  const z = -cycle * depth - run.depth;
  const section = cycle * runs.length + index;
  if (s >= run.length) {
    const t = (s-run.length) / run.loop;
    const angle = tau*t, radius = run.loop/tau;
    return { section, x: side*(24*ease(t)-12), y: radius*(1-Math.cos(angle)),
      z: z-run.length-radius*Math.sin(angle), angle, frameAngle: angle };
  }

  let y = 0, slope = 0, airborne = false, launchZone = false;
  for (const [start, width, height] of run.hills) {
    if (s < start || s > start + width) continue;
    const phase = tau*(s-start)/width;
    y = height*(1-Math.cos(phase))/2;
    slope = Math.PI*height*Math.sin(phase)/width;
  }
  if (run.gap) {
    const [takeoff, landing] = run.gap;
    launchZone = s >= takeoff-ramp && s <= landing+ramp;
    airborne = s > takeoff && s < landing;
    // Match the parabola and its derivative to both ramp lips. Using distance
    // keeps the landing reachable even if a child brakes during the jump.
    const grade = .44;
    if (airborne) {
      const t = (s-takeoff)/(landing-takeoff);
      y = grade*(ramp/2 + (landing-takeoff)*t*(1-t));
      slope = grade*(1-2*t);
    } else if (launchZone) {
      const t = 1 - Math.min(Math.abs(s-takeoff), Math.abs(s-landing))/ramp;
      y = grade*ramp*t*t/2;
      slope = (s <= takeoff ? 1 : -1)*grade*t;
    }
  }
  return { section, x: -12*side + bend(run.turns,s), y, z: z-s,
    angle: Math.atan(slope), frameAngle: 0, airborne, launchZone };
}
