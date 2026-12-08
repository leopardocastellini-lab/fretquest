// Minimal static file server (no dependencies).
//
//   node server.js           → http://127.0.0.1:8765 for this PC only
//   node server.js --phone   → also https://<this PC's address>:8443 on your home network, so a phone
//                              on the same Wi-Fi can use it. Phones only allow the mic and camera on
//                              https, so this uses a certificate made on this PC (kept in .certs/).
import http from 'node:http';
import https from 'node:https';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PHONE = process.argv.includes('--phone') || process.env.PHONE === '1';
const PORT = Number(process.env.PORT) || 8765;
const HTTPS_PORT = Number(process.env.HTTPS_PORT) || 8443;
const PHONE_HOST = process.env.PHONE_HOST || '0.0.0.0'; // all network interfaces
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};

/** This PC's addresses on the local network, home-router ranges first. */
function lanAddresses() {
  const real = [], virtual = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    // Virtual adapters (WSL, Hyper-V, VMs, Bluetooth) aren't reachable from a phone
    const isVirtual = /vEthernet|WSL|Hyper-V|VirtualBox|VMware|Loopback|Bluetooth|docker/i.test(name);
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      (isVirtual ? virtual : real).push(a.address);
    }
  }
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
  return (real.length ? real : virtual).sort((a, b) => rank(a) - rank(b));
}

async function handler(req, res) {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path === '/__lan.json') {
      const urls = PHONE ? lanAddresses().map((ip) => `https://${ip}:${HTTPS_PORT}/`) : [];
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({ phone: PHONE, urls }));
      return;
    }
    // Never serve hidden files or folders (the certificate's private key lives in .certs/)
    if (path.split('/').some((seg) => seg.startsWith('.'))) { res.writeHead(404).end('Not found'); return; }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) { res.writeHead(403).end('Forbidden'); return; }
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
}

/** Loads the local certificate, creating it with OpenSSL the first time. */
function certificate() {
  const dir = join(ROOT, '.certs');
  const keyFile = join(dir, 'key.pem'), certFile = join(dir, 'cert.pem');
  if (!existsSync(keyFile) || !existsSync(certFile)) {
    mkdirSync(dir, { recursive: true });
    const san = ['DNS:localhost', 'IP:127.0.0.1', ...lanAddresses().map((ip) => `IP:${ip}`)].join(',');
    const args = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', keyFile, '-out', certFile, '-days', '825',
      '-subj', '/CN=FretQuest on this PC', '-addext', `subjectAltName=${san}`];
    const candidates = ['openssl', 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe', 'C:\\Program Files\\Git\\mingw64\\bin\\openssl.exe'];
    const ok = candidates.some((bin) => { try { execFileSync(bin, args, { stdio: 'ignore' }); return true; } catch { return false; } });
    if (!ok) {
      console.log('\n  Could not create a certificate: OpenSSL was not found.\n  Install Git for Windows (it includes OpenSSL) and run this again.\n');
      process.exit(1);
    }
  }
  return { key: readFileSync(keyFile), cert: readFileSync(certFile) };
}

http.createServer(handler).on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    if (PHONE) {
      console.log(`\n  Port ${PORT} is busy: another FretQuest window is open. Close it so this PC's page can show the phone QR code.`);
      return;
    }
    console.log(`\n  Port ${PORT} is already in use — FretQuest is probably already running.\n  Open http://127.0.0.1:${PORT} in your browser, or close the other window first.\n`);
    process.exit(0);
  }
  throw e;
}).listen(PORT, '127.0.0.1', () => {
  console.log(`\n  FretQuest is running → http://127.0.0.1:${PORT}`);
  if (!PHONE) console.log('  (press Ctrl+C to stop)\n');
});

if (PHONE) {
  https.createServer(certificate(), handler).on('error', (e) => {
    console.log(`\n  Could not start the phone server on port ${HTTPS_PORT}: ${e.message}\n`);
  }).listen(HTTPS_PORT, PHONE_HOST, () => {
    const urls = lanAddresses().map((ip) => `https://${ip}:${HTTPS_PORT}`);
    console.log('\n  On your phone (same Wi-Fi), open:');
    for (const u of urls) console.log(`     ${u}`);
    console.log('\n  The phone will warn that the connection is not private: the certificate was made on this PC.');
    console.log('  Choose "Advanced → Proceed" (Android) or "Show Details → visit this website" (iPhone).');
    console.log('  If Windows asks whether Node.js may use the network, allow it on private networks.');
    console.log('\n  (press Ctrl+C to stop)\n');
  });
}
