// Host half of dsh-sidebar-bilingual.
//
// DSH desktop exposes authenticated web-server resources through a custom
// protocol and only admits GET/HEAD for resources. The sidebar therefore asks
// this endpoint for synthesized audio with a GET query carrying the selection.
// DSH authentication protects the endpoint; no credentials leave the renderer.
import { streamEdgePooled, warmEdgeConnection, disposeEdgeConnections, EDGE_DEUTSCH_VOICES, EDGE_ENGLISH_VOICES } from "./edge-tts.js";
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export const name = "dsh-sidebar-bilingual";
export const inject = ["webServer"];

const TTS_PATH = "/api/sidebar-bilingual/tts";
const STUDY_PATH = "/api/sidebar-bilingual/study";
const MAX_TEXT = 3000;

function json(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

const VOICES = [
  { id: "tanja", keys: ["tanja", "female"], voice: EDGE_DEUTSCH_VOICES.tanja, label: "Tanja · 自然女声（德语）", language: "German (Germany)" },
  { id: "christoph", keys: ["christoph", "male"], voice: EDGE_DEUTSCH_VOICES.christoph, label: "Christoph · 自然男声（德语）", language: "German (Germany)" },
  { id: "ava", keys: ["ava", "english-female"], voice: EDGE_ENGLISH_VOICES.ava, label: "Ava · 自然女声（英语）", language: "English (United States)" },
  { id: "andrew", keys: ["andrew", "english-male"], voice: EDGE_ENGLISH_VOICES.andrew, label: "Andrew · 自然男声（英语）", language: "English (United States)" }
];

function pickVoice(input) {
  const value = String(input || "tanja").toLowerCase();
  return VOICES.find((entry) =>
    entry.keys.includes(value) || entry.voice.toLowerCase() === value || entry.id === value
  ) || null;
}

// Recently spoken clips stay in the local DSH process for instant replays.
// This is memory-only: it is not written to disk and disappears on restart.
const AUDIO_CACHE = new Map();
const AUDIO_CACHE_MAX_ENTRIES = 16;
const AUDIO_CACHE_MAX_BYTES = 16 * 1024 * 1024;
const AUDIO_CACHE_MAX_CLIP = 4 * 1024 * 1024;
let audioCacheBytes = 0;

function rememberAudio(key, audio) {
  if (audio.length > AUDIO_CACHE_MAX_CLIP) return;
  const previous = AUDIO_CACHE.get(key);
  if (previous) {
    AUDIO_CACHE.delete(key);
    audioCacheBytes -= previous.length;
  }
  AUDIO_CACHE.set(key, audio);
  audioCacheBytes += audio.length;
  while (AUDIO_CACHE.size > AUDIO_CACHE_MAX_ENTRIES || audioCacheBytes > AUDIO_CACHE_MAX_BYTES) {
    const oldest = AUDIO_CACHE.keys().next().value;
    const removed = AUDIO_CACHE.get(oldest);
    AUDIO_CACHE.delete(oldest);
    audioCacheBytes -= removed ? removed.length : 0;
  }
}

function touchAudio(key) {
  const audio = AUDIO_CACHE.get(key);
  if (!audio) return null;
  AUDIO_CACHE.delete(key);
  AUDIO_CACHE.set(key, audio);
  return audio;
}

export function apply(ctx) {
  // Study folders are real directories: DSH Workspaces are backed by folders on
  // disk. Keep them in a dedicated local area rather than modifying a project.
  ctx.effect(function () {
    return ctx.webServer.register({
      kind: "exact",
      path: STUDY_PATH,
      auth: "required",
      resource: async function (request) {
        let url;
        try { url = new URL(request.url, "http://dsh.local"); }
        catch { return json(400, { ok: false, error: "bad-url" }); }
        const raw = String(url.searchParams.get("folder") || "").normalize("NFC");
        const label = raw.replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_").replace(/^[. ]+|[. ]+$/g, "").trim().slice(0, 48);
        if (!label) return json(400, { ok: false, error: "empty-folder" });
        try {
          const root = join(homedir(), ".dsh", "sidebar-bilingual-study");
          const target = join(root, label);
          await mkdir(root, { recursive: true });
          await mkdir(target, { recursive: true });
          return json(200, { ok: true, path: target, title: label });
        } catch (error) {
          return json(500, { ok: false, error: String((error && error.message) || error).slice(0, 160) });
        }
      }
    });
  }, "dsh-sidebar-bilingual:study-folder");

  // Connections are warmed lazily when the selection menu opens; holding them
  // only sends the speech.config greeting and never sends the selection.
  ctx.effect(function () {
    return function () { disposeEdgeConnections(); };
  }, "dsh-sidebar-bilingual:tts-connections");
  ctx.effect(function () {
    return ctx.webServer.register({
      kind: "exact",
      path: TTS_PATH,
      auth: "required",
      resource: async function (request) {
        let url;
        try { url = new URL(request.url, "http://dsh.local"); }
        catch { return json(400, { ok: false, error: "bad-url" }); }
        const query = url.searchParams;
        const rawText = query.get("text");
        // JSON health check / discovery: GET without a text parameter.
        // The sidebar calls it when a fresh selection menu appears, so by the
        // time a voice item is clicked the WebSocket handshake is finished.
        if (rawText === null) {
          warmEdgeConnection();
          return json(200, {
            ok: true,
            provider: "edge-read-aloud",
            voices: VOICES.map((entry) => ({ id: entry.id, voice: entry.voice, label: entry.label, language: entry.language })),
            maxChars: MAX_TEXT,
            notice: "朗读时，所选文本会发送给 Microsoft Edge 在线语音服务。"
          });
        }
        const text = rawText.replace(/\u0000/g, "").trim();
        if (!text) return json(400, { ok: false, error: "empty-text" });
        if (text.length > MAX_TEXT) {
          return json(413, { ok: false, error: "text-too-long", maxChars: MAX_TEXT });
        }
        const voice = pickVoice(query.get("voice"));
        if (!voice) return json(400, { ok: false, error: "unsupported-voice" });
        const slow = query.get("slow") === "1" || query.get("slow") === "true";
        const rate = slow ? "-20%" : "+0%";
        const cacheKey = `${voice.id}|${slow ? "slow" : "normal"}|${text}`;
        const cached = touchAudio(cacheKey);
        if (cached) {
          return new Response(cached, {
            status: 200,
            headers: {
              "content-type": "audio/mpeg",
              "content-length": String(cached.length),
              "cache-control": "no-store",
              "x-tts-provider": "edge-read-aloud",
              "x-tts-mode": "cache",
              "x-tts-cache": "hit",
              "x-tts-voice": voice.voice,
              "x-tts-voice-id": voice.id,
              "x-tts-rate": rate
            }
          });
        }
        try {
          const aborter = new AbortController();
          if (request.signal) request.signal.addEventListener("abort", () => aborter.abort(), { once: true });
          const source = streamEdgePooled({
            text, voice: voice.voice, rate, timeoutMs: 30000, signal: aborter.signal
          });
          const reader = source.getReader();
          const chunks = [];
          let total = 0;
          // Pass each audio chunk through immediately. A completed clip is
          // also retained for repeat playback (for example, replaying a
          // vocabulary term or the same sentence).
          const body = new ReadableStream({
            async pull(controller) {
              try {
                const { done, value } = await reader.read();
                if (done) {
                  if (total > 0) rememberAudio(cacheKey, Buffer.concat(chunks, total));
                  controller.close();
                  return;
                }
                const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
                chunks.push(Buffer.from(chunk));
                total += chunk.length;
                controller.enqueue(chunk);
              } catch (error) {
                try { await reader.cancel(error); } catch {}
                controller.error(error);
              }
            },
            cancel(reason) {
              try { return reader.cancel(reason); } catch {}
            }
          });
          return new Response(body, {
            status: 200,
            headers: {
              "content-type": "audio/mpeg",
              "cache-control": "no-store",
              "x-tts-provider": "edge-read-aloud",
              "x-tts-mode": "stream",
              "x-tts-cache": "miss",
              "x-tts-voice": voice.voice,
              "x-tts-voice-id": voice.id,
              "x-tts-rate": rate
            }
          });
        } catch (error) {
          const message = String((error && error.message) || error || "tts-failed").slice(0, 160);
          return json(502, { ok: false, error: "tts-failed", detail: message });
        }
      }
    });
  }, "dsh-sidebar-bilingual:tts-route");
}
