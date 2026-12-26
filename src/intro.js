// ============================================================
//  Intro — the logo animation (CSS only), then the loading bar
//  Runs before three.js arrives, so it must not import anything heavy.
// ============================================================

import { t } from './i18n.js';

const MIN_TIME = 1900; // ms: long enough to see the logo land
const FILES = 62;      // scripts the game is made of, about
const FILES_SHARE = 0.25; // of the bar

const intro = document.getElementById('intro');
const fill = intro.querySelector('.load i'), label = intro.querySelector('.load b');

let shown = 0;
export function setProgress(done) {
  shown = Math.max(shown, done);
  fill.style.transform = `scaleX(${shown})`;
  label.textContent = `${t('loading')} ${Math.round(shown * 100)}%`;
}
setProgress(0);

// First the scripts arrive, then main.js takes over with the resources
const files = setInterval(() => {
  const loaded = performance.getEntriesByType('resource').filter(r => r.name.endsWith('.js')).length;
  setProgress(FILES_SHARE * Math.min(1, loaded / FILES));
}, 80);

// Runs the jobs one after the other, with a frame in between so that the bar moves
export async function loadAll(jobs) {
  clearInterval(files);
  for (const [i, job] of jobs.entries()) {
    try {
      await job();
    } catch (err) { // the game can start without it, and tries again when it is needed
      console.warn('Preload failed', err);
    }
    setProgress(FILES_SHARE + (1 - FILES_SHARE) * (i + 1) / jobs.length);
    await new Promise(resolve => setTimeout(resolve)); // not a frame: those stop in a hidden tab
  }
}

// Everything is ready; reveal() opens the menu
export async function endIntro(reveal) {
  await new Promise(resolve => setTimeout(resolve, Math.max(250, MIN_TIME - performance.now()))); // the full bar is seen
  reveal();
  intro.classList.add('done');
  setTimeout(() => intro.remove(), 500);
}

// Without this a failed download would leave the logo on screen forever
function fail() {
  if (intro.classList.contains('done') || intro.classList.contains('failed')) return;
  clearInterval(files);
  intro.classList.add('failed');
  const message = Object.assign(document.createElement('p'), { textContent: t('loadFailed') });
  const retry = Object.assign(document.createElement('button'), { className: 'chip', textContent: t('retry') });
  retry.addEventListener('click', () => location.reload());
  intro.append(message, retry);
}
document.getElementById('gameScript').addEventListener('error', fail); // a file is missing
window.addEventListener('error', fail);                                // it could not start (e.g. no WebGL)
