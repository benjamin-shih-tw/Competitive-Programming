import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import fs from 'fs/promises';
import fsSync from 'fs';
import os from 'os';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const PORT = Number(process.env.PORT) || 3001;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.join(ROOT_DIR, 'data');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
const SECRET_FILE = path.join(DATA_DIR, 'secret.key');

function loadOrCreateSecret() {
  try {
    const existing = fsSync.readFileSync(SECRET_FILE, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // create below
  }
  const secret = crypto.randomBytes(32).toString('hex');
  try {
    fsSync.mkdirSync(DATA_DIR, { recursive: true });
    fsSync.writeFileSync(SECRET_FILE, secret, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // fallback to in-memory secret
  }
  return secret;
}

const SERVER_SECRET = process.env.IDE_SECRET || loadOrCreateSecret();

function signTeacherToken(roomId) {
  return crypto
    .createHmac('sha256', SERVER_SECRET)
    .update(String(roomId))
    .digest('base64url')
    .slice(0, 24);
}

function verifyTeacherToken(roomId, token) {
  if (!roomId || typeof token !== 'string' || !token) return false;
  const expected = signTeacherToken(roomId);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(token, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function loadAccounts() {
  try {
    const raw = await fs.readFile(ACCOUNTS_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function saveAccounts(accounts) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2), 'utf8');
}

const DEFAULT_CPP_CODE = `#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    long long a, b;
    if (cin >> a >> b) {
        cout << a + b << "\\n";
    }
    return 0;
}
`;

const DEFAULT_NOTES = `# 課堂共編筆記

這裡可以讓老師與學生同步記錄：
- 題目重點與時間複雜度分析
- 演算法步驟 / 虛擬碼
- 常見錯誤提醒
`;

const DEFAULT_TEST_CASES = [
  { id: 'tc-1', name: '範例 1', input: '3 5\n', expectedOutput: '8\n', createdByRole: 'teacher' },
  { id: 'tc-2', name: '範例 2', input: '100 -25\n', expectedOutput: '75\n', createdByRole: 'teacher' }
];

// --- Yjs Room Management ---
const MSG_SYNC = 0;
const MSG_AWARENESS = 1;

/** @type {Map<string, { doc: Y.Doc, awareness: awarenessProtocol.Awareness, conns: Map<import('ws').WebSocket, Set<number>> }>} */
const rooms = new Map();

function getOrCreateRoom(roomName, initialCode) {
  let room = rooms.get(roomName);
  if (room) return room;

  const doc = new Y.Doc();
  const awareness = new awarenessProtocol.Awareness(doc);
  const conns = new Map();

  // Seed default content once per room
  doc.transact(() => {
    const filesArray = doc.getArray('files');
    filesArray.insert(0, [
      { id: 'main', name: 'main.cpp', createdByRole: 'teacher', locked: false }
    ]);
    doc.getText('file:main').insert(
      0,
      typeof initialCode === 'string' && initialCode.length > 0 ? initialCode : DEFAULT_CPP_CODE
    );
    const notesList = doc.getArray('notesList');
    notesList.insert(0, [
      { id: 'note-1', title: '課堂筆記 1', createdByRole: 'teacher', locked: false }
    ]);
    doc.getText('note:note-1').insert(0, DEFAULT_NOTES);
    const tcArray = doc.getArray('testcases');
    tcArray.insert(0, DEFAULT_TEST_CASES);
    doc.getArray('annotations');
    doc.getArray('questions');
    const meta = doc.getMap('meta');
    meta.set('compilerFlags', '-std=c++20 -O2 -Wall -Wextra');
  });

  doc.on('update', (update, origin) => {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    const message = encoding.toUint8Array(encoder);
    for (const [conn] of conns) {
      if (conn !== origin && conn.readyState === conn.OPEN) {
        conn.send(message);
      }
    }
  });

  awareness.on('update', ({ added, updated, removed }, origin) => {
    const changedClients = added.concat(updated, removed);
    const connControlledIDs = conns.get(origin);
    if (connControlledIDs) {
      for (const clientID of added) connControlledIDs.add(clientID);
      for (const clientID of removed) connControlledIDs.delete(clientID);
    }
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(awareness, changedClients)
    );
    const message = encoding.toUint8Array(encoder);
    for (const [conn] of conns) {
      if (conn.readyState === conn.OPEN) {
        conn.send(message);
      }
    }
  });

  room = { doc, awareness, conns };
  rooms.set(roomName, room);
  return room;
}

function setupYjsConnection(conn, roomName) {
  conn.binaryType = 'arraybuffer';
  const room = getOrCreateRoom(roomName);
  room.conns.set(conn, new Set());

  // Send initial sync step 1
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MSG_SYNC);
  syncProtocol.writeSyncStep1(encoder, room.doc);
  conn.send(encoding.toUint8Array(encoder));

  // Send existing awareness states
  const awarenessStates = room.awareness.getStates();
  if (awarenessStates.size > 0) {
    const awEncoder = encoding.createEncoder();
    encoding.writeVarUint(awEncoder, MSG_AWARENESS);
    encoding.writeVarUint8Array(
      awEncoder,
      awarenessProtocol.encodeAwarenessUpdate(room.awareness, Array.from(awarenessStates.keys()))
    );
    conn.send(encoding.toUint8Array(awEncoder));
  }

  conn.on('message', (data) => {
    try {
      const buf = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data);
      const decoder = decoding.createDecoder(buf);
      const messageType = decoding.readVarUint(decoder);

      if (messageType === MSG_SYNC) {
        const respEncoder = encoding.createEncoder();
        encoding.writeVarUint(respEncoder, MSG_SYNC);
        syncProtocol.readSyncMessage(decoder, respEncoder, room.doc, conn);
        if (encoding.length(respEncoder) > 1) {
          conn.send(encoding.toUint8Array(respEncoder));
        }
      } else if (messageType === MSG_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(
          room.awareness,
          decoding.readVarUint8Array(decoder),
          conn
        );
      }
    } catch (err) {
      console.error('Yjs message error:', err);
    }
  });

  conn.on('close', () => {
    const controlledIDs = room.conns.get(conn);
    room.conns.delete(conn);
    if (controlledIDs && controlledIDs.size > 0) {
      awarenessProtocol.removeAwarenessStates(room.awareness, Array.from(controlledIDs), null);
    }
  });
}

// --- C++ Compiler & Runner ---
const SAFE_FLAG_REGEX = /^-(std=c\+\+(11|14|17|20|23|2b)|O[0-3s]|Wall|Wextra|Wshadow|Wconversion|Werror|pedantic|g)$/;

function sanitizeCompilerFlags(rawFlags) {
  if (typeof rawFlags !== 'string') return ['-std=c++20', '-O2', '-Wall', '-Wextra'];
  const tokens = rawFlags.trim().split(/\s+/).filter(Boolean);
  const safe = tokens.filter((t) => SAFE_FLAG_REGEX.test(t));
  return safe.length > 0 ? safe : ['-std=c++20', '-O2'];
}

function runProcess(cmd, args, { input = '', timeoutMs = 3000, cwd } = {}) {
  return new Promise((resolve) => {
    const start = performance.now();
    const child = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const MAX_OUTPUT = 1024 * 256; // 256 KB cap

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_OUTPUT) {
        stdout += chunk.toString('utf8').slice(0, MAX_OUTPUT - stdout.length);
      }
    });

    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_OUTPUT) {
        stderr += chunk.toString('utf8').slice(0, MAX_OUTPUT - stderr.length);
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        exitCode: -1,
        stdout,
        stderr: stderr || err.message,
        timedOut: false,
        timeMs: Math.round(performance.now() - start)
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        exitCode: code ?? -1,
        stdout,
        stderr,
        timedOut,
        timeMs: Math.round(performance.now() - start)
      });
    });

    if (input) {
      child.stdin.write(input);
    }
    child.stdin.end();
  });
}

async function compileCpp(code, compilerFlags) {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cpp-ide-'));
  const srcPath = path.join(workDir, 'main.cpp');
  const binPath = path.join(workDir, 'main');
  await fs.writeFile(srcPath, code, 'utf8');

  const flags = sanitizeCompilerFlags(compilerFlags);
  const compileRes = await runProcess('g++', [...flags, srcPath, '-o', binPath], {
    timeoutMs: 10000,
    cwd: workDir
  });

  return {
    workDir,
    binPath,
    ok: compileRes.exitCode === 0 && !compileRes.timedOut,
    stderr: compileRes.timedOut ? 'Compilation timed out (10s).' : compileRes.stderr,
    timeMs: compileRes.timeMs
  };
}

function normalizeOutput(str) {
  return String(str ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trimEnd();
}

// --- Express App ---
const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

app.get('/api/accounts/:accountId', async (req, res) => {
  const accountId = String(req.params.accountId || '').trim().toLowerCase();
  if (!accountId) return res.status(400).json({ error: 'accountId is required' });
  const accounts = await loadAccounts();
  const profile = accounts[accountId] || {
    accountId,
    customTemplate: DEFAULT_CPP_CODE
  };
  res.json(profile);
});

app.put('/api/accounts/:accountId', async (req, res) => {
  const accountId = String(req.params.accountId || '').trim().toLowerCase();
  if (!accountId) return res.status(400).json({ error: 'accountId is required' });
  const accounts = await loadAccounts();
  const existing = accounts[accountId] || { accountId };
  const updated = {
    ...existing,
    ...req.body,
    accountId,
    updatedAt: Date.now()
  };
  accounts[accountId] = updated;
  await saveAccounts(accounts);
  res.json(updated);
});

app.post('/api/rooms', (req, res) => {
  let { roomId, initialCode } = req.body || {};
  if (!roomId || typeof roomId !== 'string') {
    roomId = crypto.randomBytes(4).toString('hex');
  }
  getOrCreateRoom(roomId, initialCode);
  res.json({ ok: true, roomId, teacherToken: signTeacherToken(roomId) });
});

app.get('/api/rooms/:roomId/role', (req, res) => {
  const roomId = String(req.params.roomId || '');
  const token = String(req.query.t || '');
  const isTeacher = verifyTeacherToken(roomId, token);
  res.json({ role: isTeacher ? 'teacher' : 'student' });
});

app.post('/api/run', async (req, res) => {
  const { code = '', input = '', compilerFlags = '', timeoutMs = 3000 } = req.body || {};
  const clampedTimeout = Math.min(Math.max(Number(timeoutMs) || 3000, 500), 10000);

  let workDir = null;
  try {
    const compiled = await compileCpp(code, compilerFlags);
    workDir = compiled.workDir;

    if (!compiled.ok) {
      return res.json({
        compile: { ok: false, stderr: compiled.stderr, timeMs: compiled.timeMs },
        execute: null
      });
    }

    const execRes = await runProcess(compiled.binPath, [], {
      input,
      timeoutMs: clampedTimeout,
      cwd: workDir
    });

    let verdict = 'AC';
    if (execRes.timedOut) verdict = 'TLE';
    else if (execRes.exitCode !== 0) verdict = 'RE';

    res.json({
      compile: { ok: true, stderr: compiled.stderr, timeMs: compiled.timeMs },
      execute: {
        verdict,
        stdout: execRes.stdout,
        stderr: execRes.stderr,
        exitCode: execRes.exitCode,
        timeMs: execRes.timeMs
      }
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Server error' });
  } finally {
    if (workDir) {
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }
});

app.post('/api/test', async (req, res) => {
  const { code = '', testCases = [], compilerFlags = '', timeoutMs = 3000 } = req.body || {};
  const clampedTimeout = Math.min(Math.max(Number(timeoutMs) || 3000, 500), 10000);

  let workDir = null;
  try {
    const compiled = await compileCpp(code, compilerFlags);
    workDir = compiled.workDir;

    if (!compiled.ok) {
      return res.json({
        compile: { ok: false, stderr: compiled.stderr, timeMs: compiled.timeMs },
        results: []
      });
    }

    const results = [];
    for (const tc of testCases) {
      const execRes = await runProcess(compiled.binPath, [], {
        input: tc.input ?? '',
        timeoutMs: clampedTimeout,
        cwd: workDir
      });

      let verdict = 'AC';
      if (execRes.timedOut) {
        verdict = 'TLE';
      } else if (execRes.exitCode !== 0) {
        verdict = 'RE';
      } else if (normalizeOutput(execRes.stdout) !== normalizeOutput(tc.expectedOutput)) {
        verdict = 'WA';
      }

      results.push({
        id: tc.id,
        name: tc.name,
        verdict,
        stdout: execRes.stdout,
        stderr: execRes.stderr,
        expectedOutput: tc.expectedOutput ?? '',
        exitCode: execRes.exitCode,
        timeMs: execRes.timeMs
      });
    }

    res.json({
      compile: { ok: true, stderr: compiled.stderr, timeMs: compiled.timeMs },
      results
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Server error' });
  } finally {
    if (workDir) {
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }
});

if (IS_PROD) {
  const distDir = path.join(ROOT_DIR, 'dist');
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url || '/', `http://${request.headers.host}`);
  if (url.pathname.startsWith('/yjs/')) {
    const roomName = decodeURIComponent(url.pathname.slice('/yjs/'.length)) || 'default';
    wss.handleUpgrade(request, socket, head, (ws) => {
      setupYjsConnection(ws, roomName);
    });
  } else {
    socket.destroy();
  }
});

server.listen(PORT, () => {
  console.log(`C++ Collab IDE server listening on http://localhost:${PORT}`);
});
