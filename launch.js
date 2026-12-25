// Night Racer — opens the game in its own browser window on the strongest GPU.
// Browsers on Windows ignore WebGL's powerPreference on laptops with two GPUs, but
// honour this switch. It only counts when the browser process starts, hence the
// separate profile: an already open Chrome/Edge would swallow it.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PROFILE = path.join(process.env.LOCALAPPDATA || os.homedir(), 'NightRacer', 'browser');

function findBrowser() {
  const roots = [process.env.LOCALAPPDATA, process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean);
  const apps = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'];
  return apps.flatMap(app => roots.map(root => path.join(root, app))).find(file => fs.existsSync(file));
}

function openGame(url) {
  const browser = process.platform === 'win32' && findBrowser();
  if (!browser) {
    console.log(`Chrome or Edge was not found. Open the game yourself: ${url}`);
    return;
  }
  spawn(browser, [
    `--app=${url}`,
    '--force_high_performance_gpu',
    `--user-data-dir=${PROFILE}`,
    '--start-maximized',
    '--no-first-run',
    '--no-default-browser-check',
  ], { detached: true, stdio: 'ignore' })
    .on('error', err => console.error(`Could not open the browser (${err.message}). Open the game yourself: ${url}`))
    .unref();
}

module.exports = { openGame };
