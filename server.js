// Night Racer — Node.js server (no external dependencies)
// - Static file server for the game
// - Raw WebSocket (RFC 6455) endpoint at /ws for LAN multiplayer
// Run:  tools\node-v22.12.0-win-x64\node.exe server.js
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');

const portArg = process.argv.indexOf('--port');
const PORT = portArg !== -1 ? Number(process.argv[portArg + 1])
  : (process.env.PORT ? Number(process.env.PORT) : 8000);
const ROOT = __dirname;
const play = process.argv.includes('--play');
const instance = crypto.createHash('sha256').update(ROOT).digest('hex');

function openGame(port) {
  const { spawn } = require('node:child_process');
  const url = 'http://127.0.0.1:' + port + '/';
  const env = process.env;
  const roots = [env.LOCALAPPDATA, env.ProgramFiles, env['ProgramFiles(x86)']].filter(Boolean);
  const browser = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']
    .flatMap(exe => roots.map(root => path.join(root, exe))).find(exe => fs.existsSync(exe));
  console.log('Opening Night Racer at ' + url);
  // A dedicated profile prevents a running Chrome session from ignoring GPU flags.
  const args = browser ? [
    '--user-data-dir=' + path.join(env.LOCALAPPDATA, 'NightRacer', path.basename(browser)),
    '--no-first-run', '--no-default-browser-check', '--force-high-performance-gpu',
    '--force_high_performance_gpu', '--start-maximized', '--app=' + url
  ] : [url];
  const child = spawn(browser || 'explorer.exe', args, { detached: true, stdio: 'ignore' });
  child.on('error', err => console.error('Browser launch failed:', err.message, url));
  child.unref();
}


const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.zip': 'application/zip',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

// ---------- Static file server ----------
const server = http.createServer((req, res) => {
  if (req.url === '/__night_racer') {
    res.end(instance);
    return;
  }
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';

  const filePath = path.join(ROOT, urlPath);
  // Prevent path traversal outside the project folder
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 - Not Found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

// ---------- Minimal WebSocket (RFC 6455) ----------
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const clients = new Set(); // { socket, id, buffer }

server.on('upgrade', (req, socket) => {
  if (req.url.split('?')[0] !== '/ws' ||
      (req.headers.upgrade || '').toLowerCase() !== 'websocket') {
    socket.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }

  const accept = crypto.createHash('sha1')
    .update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );
  socket.setNoDelay(true);

  const client = { socket, id: crypto.randomUUID(), buffer: Buffer.alloc(0) };
  clients.add(client);
  console.log(`[ws] player connected (${clients.size} online)`);
  broadcast(JSON.stringify({ type: 'welcome', id: client.id }));

  socket.on('data', (chunk) => {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    for (;;) {
      const frame = parseFrame(client);
      if (!frame) break;
      if (frame.opcode === 0x8) { // close
        return destroyClient(client);
      }
      if (frame.opcode === 0x9) { // ping -> pong
        sendFrame(client, 0xA, frame.payload);
        continue;
      }
      if (frame.opcode === 0x1 && frame.payload.length) {
        // Relay player state to everyone else
        broadcast(frame.payload.toString('utf8'), client);
      }
    }
  });
  socket.on('error', () => destroyClient(client));
  socket.on('close', () => destroyClient(client));
});

function destroyClient(client) {
  if (!clients.has(client)) return;
  clients.delete(client);
  client.socket.destroy();
  console.log(`[ws] player disconnected (${clients.size} online)`);
  broadcast(JSON.stringify({ type: 'leave', id: client.id }));
}

function parseFrame(client) {
  const buf = client.buffer;
  if (buf.length < 2) return null;
  const fin = (buf[0] & 0x80) !== 0;
  const opcode = buf[0] & 0x0F;
  const masked = (buf[1] & 0x80) !== 0;
  let len = buf[1] & 0x7F;
  let offset = 2;

  if (len === 126) {
    if (buf.length < 4) return null;
    len = buf.readUInt16BE(2);
    offset = 4;
  } else if (len === 127) {
    if (buf.length < 10) return null;
    const big = buf.readBigUInt64BE(2);
    if (big > 1048576n) { destroyClient(client); return null; } // 1MB cap
    len = Number(big);
    offset = 10;
  }
  if (!masked) { destroyClient(client); return null; } // clients must mask
  if (buf.length < offset + 4 + len) return null;

  const mask = buf.subarray(offset, offset + 4);
  const payload = Buffer.from(buf.subarray(offset + 4, offset + 4 + len));
  for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
  client.buffer = buf.subarray(offset + 4 + len);
  return fin ? { opcode, payload } : null; // fragmentation not needed for small messages
}

function sendFrame(client, opcode, payload) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  client.socket.write(Buffer.concat([header, payload]));
}

function broadcast(message, except) {
  const payload = Buffer.from(message, 'utf8');
  for (const c of clients) {
    if (c === except) continue;
    try { sendFrame(c, 0x1, payload); } catch { destroyClient(c); }
  }
}

server.on('error', async (err) => {
  if (play && err.code === 'EADDRINUSE') {
    try {
      const response = await fetch('http://127.0.0.1:' + PORT + '/__night_racer', {
        redirect: 'error', signal: AbortSignal.timeout(1200)
      });
      if (await response.text() === instance) return openGame(PORT);
    } catch { /* Different service on the preferred port. */ }
    server.listen(0, '127.0.0.1');
    return;
  }
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use — another server instance may be running.`);
    console.error(`Close it, or run with a different port:  serve-node.bat --port 8080`);
  } else {
    console.error(err);
  }
  process.exit(1);
});

server.on('listening', () => {
  if (play) return openGame(server.address().port);
  console.log(`Night Racer server running:`);
  console.log(`  Local:   http://localhost:${PORT}`);
  for (const iface of Object.values(os.networkInterfaces())) {
    for (const net of iface || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`  LAN:     http://${net.address}:${PORT}  (share with other players)`);
      }
    }
  }
  console.log(`  WebSocket: ws://<host>:${PORT}/ws`);
});
server.listen(PORT, play ? '127.0.0.1' : undefined);
