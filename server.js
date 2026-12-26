// Night Racer — Node.js server (no external dependencies)
// - Static file server for the game
// - Raw WebSocket (RFC 6455) endpoint at /ws for online races (rooms.js)
// Run:  tools\node-v22.12.0-win-x64\node.exe server.js
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { openGame } = require('./launch.js');
const rooms = require('./rooms.js');

const portArg = process.argv.indexOf('--port');
const PORT = portArg !== -1 ? Number(process.argv[portArg + 1])
  : (process.env.PORT ? Number(process.env.PORT) : 8000);
const PLAY = process.argv.includes('--play'); // also open the game window (play.bat)
const ROOT = __dirname;
// The only files players can fetch: the project folder holds private ones too (.git, photos)
const PUBLIC = /^\/(index\.html|style\.css|sound\.js|src\/\w+\.js|assets\/[\w/-]+\.(jpg|png|webp)|models\/\w+\.glb)$/;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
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
  let urlPath = req.url.split('?')[0];
  if (urlPath === '/') urlPath = '/index.html';
  if (!PUBLIC.test(urlPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404 - Not Found');
  }
  const filePath = path.join(ROOT, urlPath);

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
const clients = new Set(); // { socket, id, buffer, alive, budget, send() }
const MAX_MESSAGE = 4096;  // bytes
const MAX_RATE = 60;       // messages a second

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

  const client = { socket, id: crypto.randomUUID(), buffer: Buffer.alloc(0), alive: true, budget: MAX_RATE };
  client.send = message => sendFrame(client, 0x1, Buffer.from(JSON.stringify(message)));
  clients.add(client);
  console.log(`[ws] player connected (${clients.size} online)`);

  socket.on('data', (chunk) => {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    for (;;) {
      const frame = parseFrame(client);
      if (!frame) break;
      client.alive = true;
      if (--client.budget < 0) return destroyClient(client); // flooding
      if (frame.opcode === 0x8) { // close
        return destroyClient(client);
      }
      if (frame.opcode === 0x9) { // ping -> pong
        sendFrame(client, 0xA, frame.payload);
        continue;
      }
      if (frame.opcode === 0x1 && frame.payload.length) {
        rooms.receive(client, frame.payload.toString('utf8'));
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
  rooms.leave(client);
}

// Every second: refill the message budgets. Every 15: drop connections that went silent.
let seconds = 0;
setInterval(() => {
  const check = ++seconds % 15 === 0;
  for (const c of clients) {
    c.budget = MAX_RATE;
    if (!check) continue;
    if (!c.alive) { destroyClient(c); continue; }
    c.alive = false;
    sendFrame(c, 0x9, Buffer.alloc(0)); // ping: browsers answer by themselves
  }
}, 1000).unref();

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
    len = Number(buf.readBigUInt64BE(2));
    offset = 10;
  }
  if (len > MAX_MESSAGE) { destroyClient(client); return null; }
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
  if (client.socket.writable) client.socket.write(Buffer.concat([header, payload]));
}

// Is the port taken by this game's own server?
async function alreadyRunning() {
  try {
    const res = await fetch(`http://localhost:${PORT}/`, { signal: AbortSignal.timeout(3000) });
    return (await res.text()).includes('<title>Night Racer');
  } catch {
    return false;
  }
}

server.on('error', async (err) => {
  if (err.code === 'EADDRINUSE') {
    if (PLAY && await alreadyRunning()) {
      console.log('The server is already running, opening the game.');
      openGame(`http://localhost:${PORT}/`);
      return;
    }
    console.error(`Port ${PORT} is already in use — another server instance may be running.`);
    console.error(`Close it, or run with a different port:  serve-node.bat --port 8080`);
  } else {
    console.error(err);
  }
  process.exit(1);
});

server.listen(PORT, () => {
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
  if (PLAY) openGame(`http://localhost:${PORT}/`);
});