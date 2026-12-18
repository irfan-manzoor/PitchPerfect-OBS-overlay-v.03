import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import type { IncomingMessage } from 'http';
import type { Duplex } from 'stream';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) return envPort;
  return 3000;
}

const PORT = resolveServerPort();
const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('400')) {
    return {
      status: 400,
      message: 'Gemini API key appears invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Please check your key in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded. Please try again shortly or upgrade your key in Settings > Secrets.',
    };
  }
  return {
    status: 502,
    message: msg || 'Failed to reach Gemini API.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const ai = getAiClient();
    res.json({
      ok: true,
      aiConfigured: Boolean(ai),
      model: MODEL_NAME,
    });
  });

  app.post('/api/ai/commentary', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable AI broadcast commentary.',
      });
      return;
    }

    const body = req.body ?? {};
    if (!body.ballSummary || !body.battingTeam || !body.bowlingTeam) {
      res.status(400).json({ error: 'Missing required match delivery context.' });
      return;
    }

    try {
      const prompt = [
        'Generate one punchy live cricket TV broadcast commentary call for the delivery below.',
        'Strict grounding rules: Use ONLY the player names, scores, overs, and match facts provided here. Do not invent stats, records, or events.',
        JSON.stringify(body),
      ].join('\n');

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an international cricket television broadcaster. Deliver vivid, concise, factual commentary (1–2 crisp sentences, max 35 words for the main line, plus a 2–5 word broadcast tag headline). Never invent numbers or players not in the JSON context.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: 'Short 2-5 word broadcast cue (e.g., "MASSIVE MAXIMUM!", "TIMBER! HUGE BREAKTHROUGH").',
              },
              line: {
                type: Type.STRING,
                description: '1-2 crisp broadcast commentary sentences grounded strictly in the provided ball & match stats.',
              },
              momentType: {
                type: Type.STRING,
                description: 'Moment label: boundary, wicket, milestone, final_over, pressure, or standard.',
              },
            },
            required: ['headline', 'line', 'momentType'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/post-match', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate AI match editorials.',
      });
      return;
    }

    const body = req.body ?? {};
    if (!body.title || !body.innings1) {
      res.status(400).json({ error: 'Missing required match scorecard summary.' });
      return;
    }

    try {
      const prompt = [
        'Write a crisp Post-Match Editorial Summary and select the Player of the Match from these verified match statistics.',
        'Strict grounding rules: Every figure, player name, and outcome MUST match the JSON payload below.',
        JSON.stringify(body),
      ].join('\n');

      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          systemInstruction:
            'You are a senior cricket journalist writing an authoritative post-match report. Produce a compelling headline, 2–3 tight editorial paragraphs, 3 decisive turning-point bullets, and one Player of the Match selection strictly grounded in the match statistics provided.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: 'Punchy newspaper/broadcast headline summarizing the match outcome.',
              },
              summaryParagraphs: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 crisp editorial paragraphs covering both innings and the decisive phase.',
              },
              keyMoments: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 concise factual turning-point bullets from the match.',
              },
              playerOfTheMatch: {
                type: Type.OBJECT,
                properties: {
                  playerName: { type: Type.STRING },
                  teamShortCode: { type: Type.STRING },
                  performanceLine: {
                    type: Type.STRING,
                    description: 'Exact statistical line, e.g. "68* (39) & 2 catches".',
                  },
                  rationale: {
                    type: Type.STRING,
                    description: '1-2 sentences explaining why this player had the highest match impact.',
                  },
                },
                required: ['playerName', 'teamShortCode', 'performanceLine', 'rationale'],
              },
            },
            required: ['headline', 'summaryParagraphs', 'keyMoments', 'playerOfTheMatch'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const isDev = process.env.NODE_ENV !== 'production';
  let viteInstance: { close: () => Promise<void>; middlewares: express.RequestHandler } | null = null;
  let viteReadyPromise: Promise<void> | null = null;

  if (isDev) {
    const hmrEnabled = process.env.DISABLE_HMR !== 'true';
    const disabledHmrViteClient = [
      'import "/@vite/env";',
      'const sheetsMap = new Map();',
      'const linkSheetsMap = new Map();',
      'if ("document" in globalThis) {',
      '  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {',
      '    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);',
      '  });',
      '  document.querySelectorAll(\'link[rel="stylesheet"][data-vite-dev-id]\').forEach((el) => {',
      '    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);',
      '  });',
      '}',
      'let lastInsertedStyle;',
      'function updateStyle(id, content) {',
      '  if (linkSheetsMap.has(id)) return;',
      '  let style = sheetsMap.get(id);',
      '  if (!style) {',
      '    style = document.createElement("style");',
      '    style.setAttribute("type", "text/css");',
      '    style.setAttribute("data-vite-dev-id", id);',
      '    style.textContent = content;',
      '    if (!lastInsertedStyle) {',
      '      document.head.appendChild(style);',
      '      setTimeout(() => { lastInsertedStyle = undefined; }, 0);',
      '    } else {',
      '      lastInsertedStyle.insertAdjacentElement("afterend", style);',
      '    }',
      '    lastInsertedStyle = style;',
      '  } else if (style.textContent !== content) {',
      '    style.textContent = content;',
      '  }',
      '  sheetsMap.set(id, style);',
      '}',
      'function removeStyle(id) {',
      '  if (linkSheetsMap.has(id)) {',
      '    document.querySelectorAll(`link[rel="stylesheet"][data-vite-dev-id="${CSS.escape(id)}"]`).forEach((el) => el.remove());',
      '    linkSheetsMap.delete(id);',
      '  }',
      '  const style = sheetsMap.get(id);',
      '  if (style) {',
      '    document.head.removeChild(style);',
      '    sheetsMap.delete(id);',
      '  }',
      '}',
      'const noop = () => {};',
      'function createHotContext() {',
      '  return {',
      '    data: {},',
      '    accept: noop,',
      '    acceptExports: noop,',
      '    dispose: noop,',
      '    prune: noop,',
      '    decline: noop,',
      '    invalidate: noop,',
      '    on: noop,',
      '    off: noop,',
      '    send: noop,',
      '  };',
      '}',
      'function injectQuery(url, queryToInject) {',
      '  if (url[0] !== "." && url[0] !== "/") return url;',
      '  const pathname = url.replace(/[?#].*$/, "");',
      '  const { search, hash } = new URL(url, "http://vite.dev");',
      '  return `${pathname}?${queryToInject}${search ? "&" + search.slice(1) : ""}${hash || ""}`;',
      '}',
      'class ErrorOverlay extends (typeof HTMLElement !== "undefined" ? HTMLElement : Object) {}',
      'export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };',
    ].join('\n');

    viteReadyPromise = (async () => {
      const { createServer } = await import('vite');
      const vite = await createServer({
        server: {
          middlewareMode: true,
          hmr: hmrEnabled,
          ws: hmrEnabled ? undefined : false,
        },
        appType: 'spa',
      });
      viteInstance = vite;
    })();

    app.use((req, res, next) => {
      if (!hmrEnabled && req.method === 'GET' && req.path === '/@vite/client') {
        res.status(200).type('application/javascript; charset=utf-8').setHeader('Cache-Control', 'no-store');
        res.send(disabledHmrViteClient);
        return;
      }
      if (viteInstance) {
        viteInstance.middlewares(req, res, next);
        return;
      }
      viteReadyPromise!
        .then(() => {
          if (viteInstance) {
            viteInstance.middlewares(req, res, next);
          } else {
            next();
          }
        })
        .catch(next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`OverLog server running on http://0.0.0.0:${PORT}`);
  });

  // Built-in free WebSocket Broadcast Relay for OBS Studio Browser Sources (/ws/broadcast?channel=...)
  interface BroadcastClient {
    socket: Duplex;
    channel: string;
  }
  const broadcastRooms = new Map<string, Set<BroadcastClient>>();
  const latestBroadcastByChannel = new Map<string, string>();

  const encodeWsFrame = (opcode: number, data: Buffer): Buffer => {
    const len = data.length;
    let header: Buffer;
    if (len < 126) {
      header = Buffer.allocUnsafe(2);
      header[0] = 0x80 | opcode;
      header[1] = len;
    } else if (len < 65536) {
      header = Buffer.allocUnsafe(4);
      header[0] = 0x80 | opcode;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.allocUnsafe(10);
      header[0] = 0x80 | opcode;
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    return Buffer.concat([header, data]);
  };

  const sendWsText = (socket: Duplex, text: string) => {
    if (socket.destroyed || !socket.writable) return;
    try {
      socket.write(encodeWsFrame(0x1, Buffer.from(text, 'utf8')));
    } catch {
      // Ignore write failures on closing sockets
    }
  };

  const broadcastRoomStatus = (channel: string) => {
    const room = broadcastRooms.get(channel);
    const count = room ? room.size : 0;
    const msg = JSON.stringify({
      type: 'relay:status',
      channel,
      peers: count,
    });
    room?.forEach((c) => sendWsText(c.socket, msg));
  };

  httpServer.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const urlStr = req.url ?? '/';
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(urlStr, 'http://localhost');
    } catch {
      socket.destroy();
      return;
    }

    if (parsedUrl.pathname !== '/ws/broadcast') {
      return;
    }

    const wsKey = req.headers['sec-websocket-key'];
    if (typeof wsKey !== 'string' || !wsKey) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(`${wsKey}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');

    const responseHeaders = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey}`,
      '\r\n',
    ].join('\r\n');

    socket.write(responseHeaders);
    if ('setNoDelay' in socket && typeof (socket as { setNoDelay?: (noDelay?: boolean) => void }).setNoDelay === 'function') {
      (socket as { setNoDelay: (noDelay?: boolean) => void }).setNoDelay(true);
    }

    const initialRoom = (
      parsedUrl.searchParams.get('room') ||
      parsedUrl.searchParams.get('channel') ||
      'live'
    ).slice(0, 80);
    const client: BroadcastClient = { socket, channel: initialRoom };

    const joinRoom = (nextRoomRaw: string) => {
      const nextRoom = (nextRoomRaw || 'live').trim().slice(0, 80) || 'live';
      if (client.channel === nextRoom && broadcastRooms.get(nextRoom)?.has(client)) {
        return;
      }
      const oldRoom = broadcastRooms.get(client.channel);
      if (oldRoom) {
        oldRoom.delete(client);
        if (oldRoom.size === 0) {
          broadcastRooms.delete(client.channel);
        } else {
          broadcastRoomStatus(client.channel);
        }
      }
      client.channel = nextRoom;
      let targetRoom = broadcastRooms.get(nextRoom);
      if (!targetRoom) {
        targetRoom = new Set();
        broadcastRooms.set(nextRoom, targetRoom);
      }
      targetRoom.add(client);
    };

    let room = broadcastRooms.get(initialRoom);
    if (!room) {
      room = new Set();
      broadcastRooms.set(initialRoom, room);
    }
    room.add(client);

    // Immediately send latest cached state in initial room if present
    const cached = latestBroadcastByChannel.get(initialRoom);
    if (cached) {
      sendWsText(socket, cached);
    }
    broadcastRoomStatus(initialRoom);

    let buffer: Buffer = head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0);
    let fragmentedChunks: Buffer[] = [];
    let fragmentedOpcode = 0;

    const cleanup = () => {
      const targetRoom = broadcastRooms.get(client.channel);
      if (targetRoom) {
        targetRoom.delete(client);
        if (targetRoom.size === 0) {
          broadcastRooms.delete(client.channel);
        } else {
          broadcastRoomStatus(client.channel);
        }
      }
    };

    const handleIncomingMessage = (text: string) => {
      let targetRoom = client.channel;
      try {
        const parsed = JSON.parse(text) as {
          type?: string;
          room?: string;
          payload?: unknown;
        };
        if (parsed?.type === 'broadcast:ping') {
          sendWsText(socket, JSON.stringify({ type: 'broadcast:pong' }));
          return;
        }
        if (parsed?.type === 'hello') {
          if (typeof parsed.room === 'string' && parsed.room.trim()) {
            joinRoom(parsed.room);
          }
          const snapshot = latestBroadcastByChannel.get(client.channel);
          if (snapshot) {
            sendWsText(socket, snapshot);
          }
          broadcastRoomStatus(client.channel);
          return;
        }
        if (parsed?.type === 'broadcast:request_sync') {
          const reqRoom =
            typeof parsed.room === 'string' && parsed.room.trim()
              ? parsed.room.trim().slice(0, 80)
              : client.channel;
          const snapshot = latestBroadcastByChannel.get(reqRoom);
          if (snapshot) sendWsText(socket, snapshot);
          return;
        }
        if (
          (parsed?.type === 'state' || parsed?.type === 'broadcast:state') &&
          parsed.payload
        ) {
          if (typeof parsed.room === 'string' && parsed.room.trim()) {
            targetRoom = parsed.room.trim().slice(0, 80);
            joinRoom(targetRoom);
          }
          latestBroadcastByChannel.set(targetRoom, text);
        } else if (
          parsed &&
          typeof parsed === 'object' &&
          'config' in parsed &&
          'events' in parsed
        ) {
          const wrapped = JSON.stringify({
            type: 'state',
            room: targetRoom,
            payload: parsed,
          });
          latestBroadcastByChannel.set(targetRoom, wrapped);
          const peers = broadcastRooms.get(targetRoom);
          peers?.forEach((peer) => {
            if (peer !== client) sendWsText(peer.socket, wrapped);
          });
          return;
        }
      } catch {
        // Relay raw JSON text to peers even if unstructured
      }

      const peers = broadcastRooms.get(targetRoom);
      peers?.forEach((peer) => {
        if (peer !== client) {
          sendWsText(peer.socket, text);
        }
      });
    };

    socket.on('data', (chunk: Buffer) => {
      buffer = buffer.length === 0 ? chunk : Buffer.concat([buffer, chunk]);
      // Cap per-connection buffer at 4MB
      if (buffer.length > 4 * 1024 * 1024) {
        socket.destroy();
        return;
      }

      while (buffer.length >= 2) {
        const firstByte = buffer[0];
        const secondByte = buffer[1];
        const fin = (firstByte & 0x80) !== 0;
        const opcode = firstByte & 0x0f;
        const masked = (secondByte & 0x80) !== 0;
        let payloadLen = secondByte & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (buffer.length < 4) return;
          payloadLen = buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buffer.length < 10) return;
          const bigLen = buffer.readBigUInt64BE(2);
          if (bigLen > BigInt(4 * 1024 * 1024)) {
            socket.destroy();
            return;
          }
          payloadLen = Number(bigLen);
          offset = 10;
        }

        const maskSize = masked ? 4 : 0;
        if (buffer.length < offset + maskSize + payloadLen) return;

        const maskKey = masked ? buffer.subarray(offset, offset + 4) : null;
        const rawPayload = buffer.subarray(
          offset + maskSize,
          offset + maskSize + payloadLen
        );
        buffer = buffer.subarray(offset + maskSize + payloadLen);

        const decoded = Buffer.allocUnsafe(payloadLen);
        if (maskKey) {
          for (let i = 0; i < payloadLen; i++) {
            decoded[i] = rawPayload[i] ^ maskKey[i % 4];
          }
        } else {
          rawPayload.copy(decoded);
        }

        if (opcode === 0x8) {
          // Close frame
          try {
            socket.write(encodeWsFrame(0x8, Buffer.alloc(0)));
          } catch {
            // Ignore
          }
          socket.end();
          return;
        }

        if (opcode === 0x9) {
          // Ping -> Pong
          try {
            socket.write(encodeWsFrame(0xa, decoded));
          } catch {
            // Ignore
          }
          continue;
        }

        if (opcode === 0xa) {
          // Pong
          continue;
        }

        if (opcode === 0x1 || opcode === 0x2) {
          fragmentedOpcode = opcode;
          fragmentedChunks = [decoded];
        } else if (opcode === 0x0 && fragmentedOpcode !== 0) {
          fragmentedChunks.push(decoded);
        }

        if (fin && (fragmentedOpcode === 0x1 || opcode === 0x1)) {
          const fullText = Buffer.concat(fragmentedChunks).toString('utf8');
          fragmentedChunks = [];
          fragmentedOpcode = 0;
          handleIncomingMessage(fullText);
        } else if (fin) {
          fragmentedChunks = [];
          fragmentedOpcode = 0;
        }
      }
    });

    socket.on('close', cleanup);
    socket.on('error', cleanup);
    socket.on('end', cleanup);
  });

  if (viteReadyPromise) {
    viteReadyPromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
      process.exit(1);
    });
  }

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      if (viteInstance) {
        await viteInstance.close();
      }
    } catch {
      // Ignore close errors during shutdown
    }
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };

  process.on('SIGTERM', () => {
    void shutdown();
  });
  process.on('SIGINT', () => {
    void shutdown();
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
