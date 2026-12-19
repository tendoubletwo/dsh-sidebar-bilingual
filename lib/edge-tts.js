// Edge Read Aloud client.
//
// The Sec-MS-GEC v2 token calculation is a JavaScript port of the DRM/token
// logic in edge-tts 7.4.2 (GPL-3.0, https://github.com/rany2/edge-tts).
// Only the token and the small speech protocol client live here.
import WebSocket from "../vendor/ws/wrapper.mjs";
import { randomUUID } from "node:crypto";

const U32 = 0xffffffff;
const TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const SEC_MS_GEC_VERSION = "2-143.0.3650.75";

const SHA256_INITIAL = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
const SHA256_STATE = [0xfd9fbea2,0x91243ce7,0xbe499094,0xcd2e1e0a,0x6c006f49,0x04bd35ab,0xfeb0a7e4,0x03effbd2];
const SHA256_SCHEDULE = [0xeb24bf9e,0x1558691f,0xa0c09ee2,0x0cfa32ba,0xa622ee8c,0xd1dd9491,0xc0dd25a0,0xf9e70ab6,0xf0c31573,0x7058ce4e,0x7188e606,0x00e5ab33,0xd258b060,0x72766564];
const SHA256_ROUND_CONSTANTS = [
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
];
const SHA256_ADJUSTMENT = 0xc9dc06a7;
const SHA256_BLOCK_CONSTANTS = SHA256_ROUND_CONSTANTS.slice();
SHA256_BLOCK_CONSTANTS[14] = SHA256_ADJUSTMENT;
const SHA256_SIGMA0_ADJUSTMENT = 0x059c0b80;
const SHA256_SIGMA1_ADJUSTMENT = 0x000b92c0;
const CS64_COEFFICIENTS = [
  [0xe82e91b1,0xb32700d0],[0x44de24c6,0x88dff51d],[0x3beb65bc,0x29514038],[0xc89c5933,0xb328cbdf],
  [0x8d1ec211,0xd405b4d5],[0x314ef5d5,0x26e55f3c],[0xe92491b1,0x607801c6],[0xf0a5b9d5,0x82b2c1fb],
  [0x06064cf3,0xfa51a3da],[0xda79fa60,0x207cc464],[0xbed20560,0x3c3c74f3],[0x89f9c9f8,0xd2d14b61],
  [0x35fa38c6,0xbb04a2c1],[0xcb49e3c6,0xc5626167]
];
const CS64_FACTOR = 0x82893933;
const CS64_ADJUSTMENT0 = 0xf2f90b1a;
const CS64_ADJUSTMENT1 = 0x0b1a0000;

const u = (v) => v >>> 0;
const mul = (a, b) => Math.imul(a, b) >>> 0;
const rol16 = (v) => (((v << 16) | (v >>> 16)) >>> 0);
const rotr = (x, n) => (((x >>> n) | (x << (32 - n))) >>> 0);
const add = (...values) => {
  let sum = 0;
  for (const value of values) sum = (sum + value) >>> 0;
  return sum;
};

function sigma0(value) {
  const v = u(value);
  return ((v >>> 7) ^ (v << 25) ^ (v >>> 18) ^ (v << 14) ^ (v >>> 3)) >>> 0;
}
function sigma1(value) {
  const v = u(value);
  return ((v >>> 17) ^ (v << 15) ^ (v >>> 19) ^ (v << 13) ^ (v >>> 10)) >>> 0;
}
function expandSha256Schedule(words, firstWord = 16) {
  for (let index = firstWord; index < 64; index++) {
    const x = words[index - 2];
    const y = words[index - 15];
    const s1 = (x >>> 17) ^ (x << 15) ^ (x >>> 19) ^ (x << 13) ^ (x >>> 10);
    const s0 = (y >>> 7) ^ (y << 25) ^ (y >>> 18) ^ (y << 14) ^ (y >>> 3);
    words.push((s1 + words[index - 7] + s0 + words[index - 16]) >>> 0);
  }
}
function sha256Rounds(state, words, firstRound = 0) {
  let [a, b, c, d, e, f, g, h] = state.map(u);
  const constants = firstRound === 14 ? SHA256_BLOCK_CONSTANTS : SHA256_ROUND_CONSTANTS;
  for (let index = firstRound; index < 64; index++) {
    const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
    const ch = (g ^ (e & (f ^ g))) >>> 0;
    const t1 = (h + S1 + ch + constants[index] + words[index]) >>> 0;
    const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
    const maj = ((a & b) | (c & (a | b))) >>> 0;
    const t2 = (S0 + maj) >>> 0;
    h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
  }
  return [a, b, c, d, e, f, g, h];
}
function sha256Init(data) {
  const words = new Array(14).fill(0);
  words.push(data.readUIntBE(0, 3));
  words.push(data.readUInt32BE(3));
  for (let index = 16; index < 30; index++) {
    let value = SHA256_SCHEDULE[index - 16];
    if (index - 2 >= 14) {
      let s = sigma1(words[index - 2]);
      if (index === 16) s = (s ^ SHA256_SIGMA1_ADJUSTMENT) >>> 0;
      value = (value + s) >>> 0;
    }
    if (index - 7 >= 14) value = (value + words[index - 7]) >>> 0;
    if (index - 15 >= 14) {
      let s = sigma0(words[index - 15]);
      if (index === 29) s = (s ^ SHA256_SIGMA0_ADJUSTMENT) >>> 0;
      value = (value + s) >>> 0;
    }
    words.push(value >>> 0);
  }
  words.push((sigma1(words[28]) + words[23] + sigma0(words[15]) + words[14] + SHA256_ADJUSTMENT - SHA256_ROUND_CONSTANTS[14]) >>> 0);
  expandSha256Schedule(words, 31);
  const working = sha256Rounds(SHA256_STATE, words, 14);
  return SHA256_INITIAL.map((initial, index) => (initial + working[index]) >>> 0);
}
function sha256Digest(data) {
  if (data.length < 7) throw new Error("token salt too short");
  const length = 57 + data.length;
  const zeroCount = ((55 - length) % 64 + 64) % 64;
  const lenBytes = Buffer.alloc(8);
  lenBytes.writeBigUInt64BE(BigInt(length * 8));
  const padded = Buffer.concat([
    data.subarray(7),
    Buffer.from([0x80]),
    Buffer.alloc(zeroCount),
    lenBytes
  ]);
  let state = sha256Init(data.subarray(0, 7));
  for (let offset = 0; offset < padded.length; offset += 64) {
    const words = [];
    for (let i = 0; i < 16; i++) words.push(padded.readUInt32BE(offset + i * 4));
    expandSha256Schedule(words);
    const working = sha256Rounds(state, words);
    state = state.map((v, i) => (v + working[i]) >>> 0);
  }
  const out = Buffer.alloc(32);
  state.forEach((v, i) => out.writeUInt32BE(v, i * 4));
  return out;
}
function wordsLe4Even(data) {
  const zeroCount = (4 - (data.length % 4)) % 4;
  const padded = Buffer.concat([data, Buffer.alloc(zeroCount)]);
  const words = [];
  for (let offset = 0; offset < padded.length; offset += 4) words.push(padded.readUInt32LE(offset));
  if (words.length % 2) words.push(0);
  return words;
}
function cs64Digest(data, digest) {
  let keyA = (digest.readUInt32LE(0) | 1) >>> 0;
  let keyB = (digest.readUInt32LE(4) | 1) >>> 0;
  const factors = [mul(keyA, CS64_FACTOR), mul(keyB, CS64_FACTOR)];
  const terms = CS64_COEFFICIENTS.map((pair, index) => mul(pair[0], factors[index % 2]));
  const offsets = CS64_COEFFICIENTS.map((pair) => pair[1] >>> 0);
  const words = wordsLe4Even(Buffer.concat([Buffer.from([0]), data]));
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    let term = mul(word, index % 2 === 0 ? keyA : keyB);
    let offset = mul(rol16(word), index % 2 === 0 ? 0xef0569fb : 0xc31713db);
    if (index === 0) {
      term = (term + mul(CS64_ADJUSTMENT0, factors[0])) >>> 0;
      offset = (offset + CS64_ADJUSTMENT1) >>> 0;
    }
    terms.push(term);
    offsets.push(offset);
  }
  let swapLast = 0, swapAcc = 0, state = 0, acc = 0;
  for (let index = 0; index < terms.length; index += 2) {
    const x = terms[index], y = terms[index + 1];
    let t = rol16((offsets[index] + x) >>> 0);
    let q = mul(t, 0x76f50f34);
    swapAcc = (swapAcc + ((mul(rol16(q), 0xc3efea97) + q) >>> 0)) >>> 0;
    t = rol16((offsets[index + 1] + y) >>> 0);
    q = mul(t, 0x1881ce3c);
    swapLast = (mul(rol16(q), 0x35bd1ec9) + q) >>> 0;
    swapAcc = (swapAcc + swapLast) >>> 0;
    state = (mul(state, keyA) + x) >>> 0;
    state = mul(rol16(state), 0xcf98b111);
    state = mul(rol16(state), 0x87085b9f);
    state = mul(rol16(state), 0x12ceb96d);
    state = mul(rol16(state), 0x257e1d83);
    acc = (acc + state) >>> 0;
    t = (mul(state, keyB) + y) >>> 0;
    t = mul(rol16(t), 0xa27416f5);
    t = mul(rol16(t), 0xd38396ff);
    state = mul(rol16(mul(rol16(t), 0x7c932b89)), 0xbfa49f69);
    acc = (acc + state) >>> 0;
  }
  return [(swapLast ^ state) >>> 0, (swapAcc ^ acc) >>> 0];
}
export function generateSecMsGecV2(unixTimestamp) {
  let ticks = Number.isFinite(unixTimestamp) ? unixTimestamp : Date.now() / 1000;
  ticks += 11644473600;
  ticks -= ticks % 300;
  ticks *= 1e9 / 100;
  const data = Buffer.from(Math.round(ticks).toString() + TRUSTED_CLIENT_TOKEN, "ascii");
  const digest = sha256Digest(data);
  const [cs64a, cs64b] = cs64Digest(data, digest);
  const cs = Buffer.alloc(8);
  cs.writeUInt32LE(cs64a, 0);
  cs.writeUInt32LE(cs64b, 4);
  return cs.toString("hex").toUpperCase() + "-" + digest.toString("hex").toUpperCase();
}

export const EDGE_DEUTSCH_VOICES = {
  tanja: "de-DE-TanjaNeural",
  christoph: "de-DE-ChristophNeural"
};
export const EDGE_ENGLISH_VOICES = {
  ava: "en-US-AvaNeural",
  andrew: "en-US-AndrewNeural"
};

function fullVoiceName(voice) {
  const match = /^([a-z]{2,})-([A-Z]{2,})-(.+Neural)$/.exec(voice);
  if (!match) return voice;
  let lang = match[1], region = match[2], name = match[3];
  if (name.includes("-")) {
    region = `${region}-${name.slice(0, name.indexOf("-"))}`;
    name = name.slice(name.indexOf("-") + 1);
  }
  return `Microsoft Server Speech Text to Speech Voice (${lang}-${region}, ${name})`;
}
const xmlEscape = (value) => String(value)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const dateUtc = () => new Date().toUTCString().replace("GMT", "GMT+0000 (Coordinated Universal Time)");

export function synthesizeEdge({ text, voice = "de-DE-TanjaNeural", rate = "+0%", timeoutMs = 30000, signal } = {}) {
  const clean = String(text == null ? "" : text).replace(/\u0000/g, "").trim();
  if (!clean) return Promise.reject(new Error("empty-text"));
  const voiceLang = /^([a-z]{2,}-[A-Z]{2,})-/.exec(String(voice));
  const ssmlLang = voiceLang ? voiceLang[1] : "en-US";
  const sec = generateSecMsGecV2();
  const connectionId = randomUUID().replace(/-/g, "");
  const url = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1"
    + `?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}`
    + `&ConnectionId=${connectionId}`
    + `&Sec-MS-GEC=${encodeURIComponent(sec)}`
    + `&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;
  const options = {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
      "Accept-Encoding": "gzip, deflate, br, zstd",
      "Accept-Language": "en-US,en;q=0.9",
      "Pragma": "no-cache",
      "Cache-Control": "no-cache",
      "Origin": "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
      "Cookie": `muid=${randomUUID().replace(/-/g, "").toUpperCase()};`
    }
  };
  return new Promise((resolve, reject) => {
    const chunks = [];
    let settled = false;
    const ws = new WebSocket(url, options);
    const finish = (error, audio) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch {}
      if (error) reject(error);
      else resolve({ audio, voice, rate, sec: sec.slice(0, 24) });
    };
    const timer = setTimeout(() => finish(new Error("tts-timeout")), timeoutMs);
    if (signal) {
      if (signal.aborted) return finish(new Error("tts-aborted"));
      signal.addEventListener("abort", () => finish(new Error("tts-aborted")), { once: true });
    }
    ws.on("unexpected-response", (_req, res) => finish(new Error(`tts-http-${res.statusCode}`)));
    ws.on("open", () => {
      const ts = dateUtc();
      ws.send(`X-Timestamp:${ts}\r\nContent-Type: application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n`
        + '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},'
        + '"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n');
      const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${ssmlLang}'><voice name='${fullVoiceName(voice)}'><prosody pitch='+0Hz' rate='${rate}' volume='+0%'>${xmlEscape(clean)}</prosody></voice></speak>`;
      ws.send(`X-RequestId:${randomUUID().replace(/-/g, "")}\r\nContent-Type: application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n${ssml}`);
    });
    ws.on("message", (data, isBinary) => {
      if (!isBinary) {
        const message = Buffer.isBuffer(data) ? data.toString("utf8") : Buffer.from(data).toString("utf8");
        if (message.includes("Path:turn.end")) {
          const audio = Buffer.concat(chunks);
          if (!audio.length) finish(new Error("tts-empty-audio"));
          else finish(null, audio);
        }
        return;
      }
      const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
      if (buffer.length < 2) return;
      const headerLen = buffer.readUInt16BE(0);
      const header = buffer.subarray(2, 2 + headerLen).toString("latin1");
      if (/Path:audio/i.test(header)) {
        const payload = buffer.subarray(2 + headerLen);
        if (payload.length) chunks.push(payload);
      }
    });
    ws.on("error", (error) => finish(new Error(`tts-error-${(error && error.message) || error}`)));
    ws.on("close", (code, reason) => {
      if (!settled) finish(new Error(`tts-closed-${code}-${reason ? reason.toString() : ""}`));
    });
  });
}

/**
 * Streaming variant: enqueues MP3 bytes as soon as Edge emits the first audio
 * frame, instead of buffering the whole utterance before playback can start.
 * The stream errors (never hangs) on timeout, abort, an empty turn or a
 * WebSocket failure, so an <audio> element can reject it and callers can fall
 * back to the offline voice.
 */
export function streamEdge({ text, voice = "de-DE-TanjaNeural", rate = "+0%", timeoutMs = 30000, signal } = {}) {
  const clean = String(text == null ? "" : text).replace(/\u0000/g, "").trim();
  if (!clean) throw new Error("empty-text");
  const voiceLang = /^([a-z]{2,}-[A-Z]{2,})-/.exec(String(voice));
  const ssmlLang = voiceLang ? voiceLang[1] : "en-US";
  const sec = generateSecMsGecV2();
  const connectionId = randomUUID().replace(/-/g, "");
  const url = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1"
    + `?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}`
    + `&ConnectionId=${connectionId}`
    + `&Sec-MS-GEC=${encodeURIComponent(sec)}`
    + `&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;
  const options = {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
      "Accept-Encoding": "gzip, deflate, br, zstd",
      "Accept-Language": "en-US,en;q=0.9",
      "Pragma": "no-cache",
      "Cache-Control": "no-cache",
      "Origin": "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
      "Cookie": `muid=${randomUUID().replace(/-/g, "").toUpperCase()};`
    }
  };
  let ws = null;
  let timer = null;
  let settled = false;
  let totalBytes = 0;
  return new ReadableStream({
    start(controller) {
      const finish = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { if (ws) ws.close(); } catch {}
        if (error) {
          try { controller.error(error); } catch {}
        } else {
          try { controller.close(); } catch {}
        }
      };
      timer = setTimeout(() => finish(new Error("tts-timeout")), timeoutMs);
      if (signal) {
        if (signal.aborted) return finish(new Error("tts-aborted"));
        signal.addEventListener("abort", () => finish(new Error("tts-aborted")), { once: true });
      }
      ws = new WebSocket(url, options);
      ws.on("unexpected-response", (_req, res) => finish(new Error(`tts-http-${res.statusCode}`)));
      ws.on("open", () => {
        const ts = dateUtc();
        ws.send(`X-Timestamp:${ts}\r\nContent-Type: application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n`
          + '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},'
          + '"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n');
        const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${ssmlLang}'><voice name='${fullVoiceName(voice)}'><prosody pitch='+0Hz' rate='${rate}' volume='+0%'>${xmlEscape(clean)}</prosody></voice></speak>`;
        ws.send(`X-RequestId:${randomUUID().replace(/-/g, "")}\r\nContent-Type: application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n${ssml}`);
      });
      ws.on("message", (data, isBinary) => {
        if (settled) return;
        if (!isBinary) {
          const message = Buffer.isBuffer(data) ? data.toString("utf8") : Buffer.from(data).toString("utf8");
          if (message.includes("Path:turn.end")) {
            if (!totalBytes) finish(new Error("tts-empty-audio"));
            else finish(null);
          }
          return;
        }
        const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
        if (buffer.length < 2) return;
        const headerLen = buffer.readUInt16BE(0);
        const header = buffer.subarray(2, 2 + headerLen).toString("latin1");
        if (!/Path:audio/i.test(header)) return;
        const payload = buffer.subarray(2 + headerLen);
        if (!payload.length) return;
        totalBytes += payload.length;
        try { controller.enqueue(payload); } catch { finish(new Error("tts-stream-closed")); }
      });
      ws.on("error", (error) => finish(new Error(`tts-error-${(error && error.message) || error}`)));
      ws.on("close", (code, reason) => {
        if (!settled) finish(new Error(`tts-closed-${code}-${reason ? reason.toString() : ""}`));
      });
    },
    cancel() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { if (ws) ws.close(); } catch {}
    }
  });
}

// The expensive part of an Edge Read Aloud request is the TLS + WebSocket
// handshake (about 900 ms on this machine). A connection can carry several
// synthesis turns, so keep a small number of finished connections warm and
// reuse them for the next click. Nothing from the selected text is sent while
// a connection is being warmed: only the protocol's speech.config message.
const EDGE_IDLE_LINKS = [];
const EDGE_IDLE_LIMIT = 2;
const EDGE_IDLE_TTL_MS = 60000;
const EDGE_OPEN_TIMEOUT_MS = 10000;
let edgePrewarmPromise = null;

function edgeSocketUrl(sec) {
  return "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1"
    + `?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}`
    + `&ConnectionId=${randomUUID().replace(/-/g, "")}`
    + `&Sec-MS-GEC=${encodeURIComponent(sec)}`
    + `&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;
}

function edgeSocketOptions() {
  return {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
      "Accept-Encoding": "gzip, deflate, br, zstd",
      "Accept-Language": "en-US,en;q=0.9",
      "Pragma": "no-cache",
      "Cache-Control": "no-cache",
      "Origin": "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
      "Cookie": `muid=${randomUUID().replace(/-/g, "").toUpperCase()};`
    }
  };
}

function forgetIdleLink(link) {
  const index = EDGE_IDLE_LINKS.indexOf(link);
  if (index >= 0) EDGE_IDLE_LINKS.splice(index, 1);
  if (link.idleTimer) {
    clearTimeout(link.idleTimer);
    link.idleTimer = null;
  }
}

function recycleEdgeLink(link) {
  if (link.closed || link.ws.readyState !== WebSocket.OPEN) return;
  if (EDGE_IDLE_LINKS.includes(link)) return;
  if (EDGE_IDLE_LINKS.length >= EDGE_IDLE_LIMIT) {
    link.closed = true;
    try { link.ws.close(); } catch {}
    return;
  }
  link.idleTimer = setTimeout(() => {
    link.idleTimer = null;
    forgetIdleLink(link);
    link.closed = true;
    try { link.ws.close(); } catch {}
  }, EDGE_IDLE_TTL_MS);
  if (link.idleTimer && typeof link.idleTimer.unref === "function") link.idleTimer.unref();
  EDGE_IDLE_LINKS.push(link);
}

function createEdgeLink() {
  return new Promise((resolve, reject) => {
    const link = { ws: null, closed: false, opening: true, turn: null, idleTimer: null };
    const ws = new WebSocket(edgeSocketUrl(generateSecMsGecV2()), edgeSocketOptions());
    link.ws = ws;
    let settled = false;
    const openTimer = setTimeout(() => failOpen(new Error("tts-open-timeout")), EDGE_OPEN_TIMEOUT_MS);
    if (openTimer && typeof openTimer.unref === "function") openTimer.unref();
    const failOpen = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(openTimer);
      link.closed = true;
      try { ws.close(); } catch {}
      reject(error);
    };
    ws.on("unexpected-response", (_req, res) => failOpen(new Error(`tts-http-${res.statusCode}`)));
    ws.on("open", () => {
      if (settled) {
        try { ws.close(); } catch {}
        return;
      }
      settled = true;
      clearTimeout(openTimer);
      link.opening = false;
      const ts = dateUtc();
      ws.send(`X-Timestamp:${ts}\r\nContent-Type: application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n`
        + '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},'
        + '"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n');
      resolve(link);
    });
    ws.on("message", (data, isBinary) => {
      const turn = link.turn;
      if (!turn) return;
      if (!isBinary) {
        const message = Buffer.isBuffer(data) ? data.toString("utf8") : Buffer.from(data).toString("utf8");
        if (message.includes("Path:turn.end")) {
          link.turn = null;
          if (!turn.totalBytes) turn.fail(new Error("tts-empty-audio"));
          else turn.finish();
        }
        return;
      }
      const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
      if (buffer.length < 2) return;
      const headerLen = buffer.readUInt16BE(0);
      const header = buffer.subarray(2, 2 + headerLen).toString("latin1");
      if (!/Path:audio/i.test(header)) return;
      const payload = buffer.subarray(2 + headerLen);
      if (payload.length) turn.onAudio(payload);
    });
    ws.on("error", (error) => {
      if (!settled) {
        failOpen(new Error(`tts-error-${(error && error.message) || error}`));
      } else if (!link.closed) {
        terminateEdgeLink(link, new Error(`tts-error-${(error && error.message) || error}`));
      }
    });
    ws.on("close", (code, reason) => {
      const error = new Error(`tts-closed-${code}-${reason ? reason.toString() : ""}`);
      if (!settled) failOpen(error);
      else if (!link.closed) terminateEdgeLink(link, error);
    });
  });
}

function terminateEdgeLink(link, error) {
  if (link.closed) return;
  link.closed = true;
  forgetIdleLink(link);
  const turn = link.turn;
  link.turn = null;
  if (turn) turn.fail(error);
  try { link.ws.close(); } catch {}
}

async function acquireEdgeLink() {
  while (EDGE_IDLE_LINKS.length) {
    const link = EDGE_IDLE_LINKS.pop();
    if (link.idleTimer) {
      clearTimeout(link.idleTimer);
      link.idleTimer = null;
    }
    if (!link.closed && link.ws.readyState === WebSocket.OPEN) return link;
    link.closed = true;
    try { link.ws.close(); } catch {}
  }
  // If a pre-warm is still in flight, share that very attempt instead of
  // opening a second connection. It puts the ready link into the idle list.
  if (edgePrewarmPromise) {
    try { await edgePrewarmPromise; } catch {}
    while (EDGE_IDLE_LINKS.length) {
      const link = EDGE_IDLE_LINKS.pop();
      if (link.idleTimer) {
        clearTimeout(link.idleTimer);
        link.idleTimer = null;
      }
      if (!link.closed && link.ws.readyState === WebSocket.OPEN) return link;
    }
  }
  return createEdgeLink();
}

function warmEdgeConnectionRaw() {
  if (EDGE_IDLE_LINKS.length) return Promise.resolve(EDGE_IDLE_LINKS[0]);
  if (edgePrewarmPromise) return edgePrewarmPromise;
  const pending = createEdgeLink().then((link) => {
    recycleEdgeLink(link);
    return link;
  });
  edgePrewarmPromise = pending;
  pending.then(
    () => { if (edgePrewarmPromise === pending) edgePrewarmPromise = null; },
    () => { if (edgePrewarmPromise === pending) edgePrewarmPromise = null; }
  );
  return pending;
}

/** Open / keep one authenticated Edge connection ready. Resolves to a boolean. */
export function warmEdgeConnection() {
  try {
    return warmEdgeConnectionRaw().then(() => true, () => false);
  } catch {
    return Promise.resolve(false);
  }
}

/** Close warmed sockets when the host plugin is unloaded. */
export function disposeEdgeConnections() {
  for (const link of EDGE_IDLE_LINKS.splice(0)) {
    link.closed = true;
    if (link.idleTimer) {
      clearTimeout(link.idleTimer);
      link.idleTimer = null;
    }
    try { link.ws.close(); } catch {}
  }
  const pending = edgePrewarmPromise;
  edgePrewarmPromise = null;
  if (pending) {
    pending.then((link) => {
      if (!link || link.closed) return;
      link.closed = true;
      try { link.ws.close(); } catch {}
    }, () => {});
  }
}

/**
 * Low-latency streaming variant that reuses a warmed WebSocket connection.
 * The first spoken sentence of a page usually takes the handshake cost; the
 * following sentence clicks only pay for synthesis (about 300-450 ms).
 */
export function streamEdgePooled({ text, voice = "de-DE-TanjaNeural", rate = "+0%", timeoutMs = 30000, signal } = {}) {
  const clean = String(text == null ? "" : text).replace(/\u0000/g, "").trim();
  if (!clean) throw new Error("empty-text");
  const voiceLang = /^([a-z]{2,}-[A-Z]{2,})-/.exec(String(voice));
  const ssmlLang = voiceLang ? voiceLang[1] : "en-US";
  let turnState = null;
  return new ReadableStream({
    start(controller) {
      const state = {
        settled: false,
        link: null,
        timer: null,
        abortHandler: null,
        totalBytes: 0,
        fail: null,
        finish: null,
        onAudio: null
      };
      const cleanup = () => {
        if (state.timer) {
          clearTimeout(state.timer);
          state.timer = null;
        }
        if (signal && state.abortHandler) {
          try { signal.removeEventListener("abort", state.abortHandler); } catch {}
          state.abortHandler = null;
        }
      };
      state.fail = (error) => {
        if (state.settled) return;
        state.settled = true;
        cleanup();
        const link = state.link;
        if (link && link.turn === state) link.turn = null;
        if (link && !link.closed) terminateEdgeLink(link, error);
        try { controller.error(error); } catch {}
      };
      state.finish = () => {
        if (state.settled) return;
        state.settled = true;
        cleanup();
        const link = state.link;
        if (link && link.turn === state) link.turn = null;
        if (link) recycleEdgeLink(link);
        try { controller.close(); } catch {}
      };
      state.onAudio = (payload) => {
        if (state.settled) return;
        state.totalBytes += payload.length;
        try { controller.enqueue(payload); } catch { state.fail(new Error("tts-stream-closed")); }
      };
      state.cancel = () => {
        if (state.settled) return;
        state.settled = true;
        cleanup();
        const link = state.link;
        if (link && link.turn === state) link.turn = null;
        if (link && !link.closed) terminateEdgeLink(link, new Error("tts-cancelled"));
      };
      turnState = state;
      state.timer = setTimeout(() => state.fail(new Error("tts-timeout")), timeoutMs);
      if (state.timer && typeof state.timer.unref === "function") state.timer.unref();
      if (signal) {
        if (signal.aborted) {
          state.fail(new Error("tts-aborted"));
          return;
        }
        state.abortHandler = () => state.fail(new Error("tts-aborted"));
        signal.addEventListener("abort", state.abortHandler, { once: true });
      }
      (async () => {
        let link;
        try {
          link = await acquireEdgeLink();
        } catch (error) {
          state.fail(error);
          return;
        }
        if (state.settled) {
          if (!link.closed) terminateEdgeLink(link, new Error("tts-cancelled"));
          return;
        }
        if (link.closed || link.ws.readyState !== WebSocket.OPEN) {
          state.fail(new Error("tts-connection-closed"));
          return;
        }
        state.link = link;
        link.turn = state;
        try {
          const ts = dateUtc();
          const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${ssmlLang}'><voice name='${fullVoiceName(voice)}'><prosody pitch='+0Hz' rate='${rate}' volume='+0%'>${xmlEscape(clean)}</prosody></voice></speak>`;
          link.ws.send(`X-RequestId:${randomUUID().replace(/-/g, "")}\r\nContent-Type: application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n${ssml}`);
        } catch (error) {
          state.fail(new Error(`tts-send-${(error && error.message) || error}`));
        }
      })();
    },
    cancel() {
      if (turnState) turnState.cancel();
    }
  });
}
