// Distances are measured along the same scrolling axis as traffic and pickups.
export const lapLength = 2800;
export const word = 'ANAS';
const wrap = d => (d % lapLength + lapLength) % lapLength;
const bridges = [
  // foot, start and end of deck, foot, height
  [65, 185, 345, 465, 10],
  [740, 895, 1160, 1320, 16],
  [1560, 1660, 1800, 1900, 8],
  [2070, 2260, 2530, 2720, 20],
];

export function bridgeHeight(distance) {
  const d = wrap(distance);
  for (const [a,b,c,e,h] of bridges) {
    if (d < a || d > e) continue;
    const t = Math.min(1, (d-a)/(b-a), (e-d)/(e-c));
    return h*t*t*(3-2*t);
  }
  return 0;
}

export function anasCenter(d) {
  const a = d * 2 * Math.PI / lapLength;
  return 12*Math.sin(5*a) - 6*Math.sin(9*a) + 3.6*Math.sin(14*a);
}

// Only one target at a time. Between letters the player can take a speed
// strip or dodge a rolling ball. Lane indices run left to right.
export const events = [
  [135,'letter',0], [265,'boost',1], [415,'ball',1], [570,'letter',2],
  [715,'ball',2], [850,'boost',0], [990,'letter',1], [1130,'ball',0],
  [1260,'letter',2], [1400,'boost',1], [1540,'ball',1], [1670,'letter',0],
  [1810,'ball',0], [1940,'ball',2], [2080,'letter',1], [2210,'boost',2],
  [2340,'letter',0], [2460,'ball',1], [2590,'letter',2], [2720,'boost',0],
].map(([at,type,lane]) => ({at,type,lane}));

export function nextEvent(distance) {
  const start = Math.floor(distance/lapLength)*lapLength;
  const event = events.find(e => start+e.at > distance);
  const position = event ? start+event.at : start+lapLength+events[0].at;
  return {...(event || events[0]), position, ahead: position-distance};
}

// Run exactly once as the car reaches the front edge of a target, even
// when a high-speed physics step straddles it. Misses keep the next letter.
export function crossTarget(state, previousDistance, lanes) {
  const event = nextEvent(previousDistance + 2);
  if (event.position > state.distance + 2 || Math.abs(state.offset - lanes[event.lane]) > 1.9) return;
  if (event.type === 'letter') {
    state.letters++;
    if (state.letters === word.length) {
      state.letters = 0;
      state.score += 300;
      state.treasures++;
      state.treasureAt = state.elapsed;
      return 'treasure';
    }
    state.score += 75;
  } else if (event.type === 'ball') {
    state.ballHitAt = event.position;
  } else if (event.type === 'boost') {
    state.nitro = Math.min(state.nitroMax, state.nitro + 35);
    state.speed = Math.min(state.maxSpeed, state.speed + 18);
  }
  return event.type;
}
