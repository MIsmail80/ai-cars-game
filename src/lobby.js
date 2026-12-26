// ============================================================
//  Lobby — the online screen: create a room or join one, and wait for the start
// ============================================================

import { screenEl, onScreen, openScreen } from './menu.js';
import { room, me, setName, enterRoom, leaveRoom, sendStart, sendTrack, onNet, profileOf } from './net.js';
import { TRACKS, trackIdx } from './tracks.js';
import { CHARACTERS, driverOf } from './characters.js';
import { CAR_MODELS } from './config.js';
import { carChoice } from './player.js';
import { portrait } from './dressingRoom.js';
import { t, onLangChange } from './i18n.js';
import { state } from './state.js';

const $ = id => document.getElementById(id);
const screen = screenEl('online');
const nameInput = $('playerName'), codeInput = $('roomCode'), message = $('netMessage');
nameInput.value = me.name;

let busy = false;
function say(key) { message.textContent = key ? t(key) : ''; }

function refresh() {
  const inside = !!room.code, host = inside && room.host === room.you;
  $('netEnter').classList.toggle('hidden', inside);
  $('netRoom').classList.toggle('hidden', !inside);
  $('createRoom').disabled = $('joinRoom').disabled = busy;
  if (!inside) return;
  $('roomTitle').textContent = room.code;
  $('roomTrack').textContent = t(`track_${(TRACKS[room.track] ?? TRACKS[0]).id}`);
  $('roomPlayers').replaceChildren(...room.players.map((p) => {
    const { driver, outfit, car } = profileOf(p);
    const row = document.createElement('li');
    const name = Object.assign(document.createElement('b'), { textContent: p.name, dir: 'auto' });
    const info = Object.assign(document.createElement('span'), { textContent: CAR_MODELS[car].brand });
    row.append(Object.assign(new Image(), { src: portrait(driver, outfit, 'face'), alt: t(`driver_${CHARACTERS[driver].id}`) }), name, info);
    if (p.id === room.host) row.append(Object.assign(document.createElement('em'), { textContent: t('host') }));
    row.classList.toggle('me', p.id === room.you);
    return row;
  }));
  const start = $('startRace');
  start.classList.toggle('hidden', !host);
  start.disabled = room.racing || room.players.length < 2;
  say(room.racing ? 'stillRacing' : room.players.length < 2 ? 'waitPlayers' : host ? '' : 'waitHost');
}

async function enter(code) {
  if (busy) return;
  setName(nameInput.value);
  if (!me.name) setName(t(`driver_${driverOf(0).driver.id}`));
  nameInput.value = me.name;
  busy = true;
  say('connecting');
  refresh();
  const { model, color, gloss } = carChoice(0), { driver, outfit } = driverOf(0);
  await enterRoom(code, { car: model, color, gloss, driver: driver.index, outfit });
}
$('createRoom').addEventListener('click', () => enter(null));
$('joinRoom').addEventListener('click', () => {
  const code = codeInput.value.trim().toUpperCase();
  if (code.length === 4) enter(code);
  else { say('noRoom'); codeInput.focus(); }
});
for (const form of screen.querySelectorAll('form')) form.addEventListener('submit', e => e.preventDefault());

$('startRace').addEventListener('click', sendStart);
$('shareRoom').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}?room=${room.code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Night Racer', url });
    else {
      await navigator.clipboard.writeText(url);
      $('shareRoom').textContent = t('copied');
      setTimeout(() => { $('shareRoom').textContent = t('copyLink'); }, 1500);
    }
  } catch { /* closed the share sheet, or no permission: the code is on screen anyway */ }
});

// A link from a friend: its room code
export const invited = new URLSearchParams(location.search).get('room');
if (invited) codeInput.value = invited.slice(0, 4).toUpperCase();

// Leaving the screen for anything but the race leaves the room
onScreen('online', () => { say(''); refresh(); }, () => { if (!state.running) leave(); });
let starting = false;
function leave() {
  if (starting) return;
  leaveRoom();
  busy = false;
}

export function listen({ start, finish }) {
  onNet((event, data) => {
    busy = false;
    if (event === 'start') {
      starting = true;
      start(data);
      starting = false;
    } else if (event === 'finish') finish();
    else if (event === 'room') {
      if (room.host === room.you && room.players.length === 1 && room.track !== trackIdx) sendTrack(trackIdx); // the host's own choice of track
      refresh();
      finish();
    } else {
      refresh();
      say({ offline: 'offline', closed: 'offline', noRoom: 'noRoom', full: 'roomFull', busy: 'offline' }[data ?? event]);
      if (event === 'closed') finish();
    }
  });
}
onLangChange(refresh);
export const backToLobby = () => openScreen('online');
