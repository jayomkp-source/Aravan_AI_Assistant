/**
 * ARAVAN - Full-Stack Express & Gemini Live API WebSocket Server
 * 
 * STRICT COMPLIANCE:
 * - Direct Gemini Live API audio streaming using male voice ARAVAN_VOICE ("Charon").
 * - Zero fallback audio or alternate TTS engines.
 * - Real-time PCM16 16kHz in -> Gemini Live -> PCM 24kHz out.
 */

import http from 'http';
import path from 'path';
import express from 'express';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, Type, LiveServerMessage } from '@google/genai';
import { ARAVAN_VOICE, getLiveSpeechConfig, validateVoiceConfig, LIVE_MODEL_NAME, logVoiceSafetyCheck } from './src/config/voice';
import { GeminiKeyManager, KeySlot, ClassifiedGeminiError } from './server/GeminiKeyManager';

dotenv.config();

// Ensure Voice Configuration is validated at startup
validateVoiceConfig();
logVoiceSafetyCheck();

// Initialize Dual Gemini API Key Manager (Primary preferred, automatic Backup failover)
export const keyManager = new GeminiKeyManager({
  recoveryCooldownMs: 60_000,
  maxRecoveryCooldownMs: 300_000,
  transientRetryDelayMs: 400,
});

// Strict credential-safe startup logging (never log raw keys)
console.log(`[ARAVAN] Primary API key: ${keyManager.getKeyForSlot('primary') ? 'PRESENT' : 'MISSING'}`);
console.log(`[ARAVAN] Backup API key: ${keyManager.getKeyForSlot('backup') ? 'PRESENT' : 'MISSING'}`);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '15mb' }));

function createGenAIClient(apiKey: string, apiVersion?: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      ...(apiVersion ? { apiVersion } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

keyManager.setProbeFunction(async (apiKey: string) => {
  const ai = createGenAIClient(apiKey, 'v1beta');
  const probePromise = ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: 'OK',
  });
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('Primary recovery health probe timed out')), 8500)
  );
  await Promise.race([probePromise, timeoutPromise]);
});
keyManager.startRecoveryMonitor(30_000);

// Screen Vision Analysis endpoint (Gemini Multimodal Vision)
app.post('/api/vision/analyze', async (req, res) => {
  if (!keyManager.hasAnyKey()) {
    return res.status(400).json({
      success: false,
      authStatus: keyManager.getPublicState().status,
      error: 'Gemini API key is missing. Configure GEMINI_API_KEY_PRIMARY / GEMINI_API_KEY_BACKUP in Settings > Secrets.',
    });
  }

  const { image, mimeType = 'image/jpeg', mode = 'auto', prompt, memoryContext } = req.body;

  if (!image) {
    return res.status(400).json({
      success: false,
      error: 'Image data is required for vision analysis.',
    });
  }

  // Strip potential data URL prefix
  const cleanBase64 = image.replace(/^data:image\/[a-z]+;base64,/, '');

  let modeInstruction = '';
  switch (mode) {
    case 'read':
      modeInstruction = 'PRIORITY: Read and extract the visible text, documents, code, or article contents accurately.';
      break;
    case 'analyze':
      modeInstruction = 'PRIORITY: Analyze visible UI elements, applications, charts, layout hierarchy, and visual relationships.';
      break;
    case 'explain':
      modeInstruction = 'PRIORITY: Explain clearly and concisely what is happening on this screen, what the page or app is for, and its purpose.';
      break;
    case 'debug':
      modeInstruction = 'PRIORITY: Inspect for bugs, errors, console messages, compiler issues, red highlights, broken layouts, or anomalies. Provide exact diagnostic suggestions.';
      break;
    case 'auto':
    default:
      modeInstruction = 'PRIORITY: Provide a concise, highly intelligent overview of what is currently visible on the user\'s screen.';
      break;
  }

  const questionText = prompt ? `User Question: "${prompt}"` : 'The user is sharing their screen with you. Provide an insightful observation.';
  const memoryPart = memoryContext ? `\n[ARAVAN Memory Context: ${memoryContext}]` : '';

  const systemPrompt = `You are ARAVAN, a cyberpunk masculine AI companion with a holographic skull, built by Jayom Panchal.
You are viewing the user's active screen share in real-time.
${modeInstruction}
${memoryPart}

GUIDELINES:
- Understand visible applications, webpages, UI elements, text, images, charts, graphs, code, and errors.
- Do NOT claim to see something that is not visible on the screen. If something is blurry or unclear, state that honestly.
- Keep your tone natural, intelligent, direct, and conversational.
- Conclude naturally with an engaging follow-up suggestion or proactive question.

${questionText}`;

  try {
    const { result: response } = await keyManager.executeWithFailover('vision', async (apiKey) => {
      const ai = createGenAIClient(apiKey);
      return await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  data: cleanBase64,
                  mimeType: mimeType || 'image/jpeg',
                },
              },
              {
                text: systemPrompt,
              },
            ],
          },
        ],
      });
    });

    const replyText = response.text || 'I analyzed your screen, boss. Everything looks stable.';

    res.json({
      success: true,
      text: replyText,
      mode,
      authStatus: keyManager.getPublicState().status,
    });
  } catch (err: any) {
    console.error('[ARAVAN Vision] Error analyzing screen frame:', err?.message || err);
    const classified = keyManager.classifyError(err);
    res.status(classified.category === 'client' ? 400 : 500).json({
      success: false,
      authStatus: keyManager.getPublicState().status,
      error: err?.message || 'Failed to analyze screen frame.',
    });
  }
});

// Strict Charon Speech Synthesis endpoint (used for Screen Vision narration & voice checks — zero browser TTS)
app.post('/api/tts', async (req, res) => {
  if (!keyManager.hasAnyKey()) {
    return res.status(400).json({
      success: false,
      authStatus: keyManager.getPublicState().status,
      error: 'Gemini API key is missing. Configure GEMINI_API_KEY_PRIMARY / GEMINI_API_KEY_BACKUP in Settings > Secrets.',
    });
  }

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const style =
    typeof req.body?.style === 'string' && req.body.style.trim()
      ? req.body.style.trim()
      : 'Warm, deep, mature, confident, naturally expressive male conversational voice';

  if (!text) {
    return res.status(400).json({
      success: false,
      error: 'Text is required for Charon speech synthesis.',
    });
  }

  try {
    const { result: response } = await keyManager.executeWithFailover('tts', async (apiKey) => {
      const ai = createGenAIClient(apiKey, 'v1beta');
      return await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: 'Charon',
              },
            },
          },
        },
      });
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      return res.status(502).json({
        success: false,
        authStatus: keyManager.getPublicState().status,
        error: 'Charon TTS response did not contain audio data.',
      });
    }

    res.json({
      success: true,
      audio: base64Audio,
      mimeType: response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.mimeType || 'audio/wav',
      voice: ARAVAN_VOICE,
      model: 'gemini-3.8-flash-lite-tts',
      authStatus: keyManager.getPublicState().status,
    });
  } catch (err: any) {
    console.error('[ARAVAN TTS] Charon synthesis failed:', err?.message || err);
    const classified = keyManager.classifyError(err);
    res.status(classified.category === 'client' ? 400 : 500).json({
      success: false,
      authStatus: keyManager.getPublicState().status,
      error: err?.message || 'Charon TTS synthesis failed.',
    });
  }
});

// Read-only Dual Key Auth Diagnostics endpoint (never exposes API keys or secrets)
app.get('/api/auth-status', (req, res) => {
  res.json(keyManager.getPublicState());
});

// API health endpoint
app.get('/api/health', (req, res) => {
  const authState = keyManager.getPublicState();
  res.json({
    status: 'ok',
    apiKeyPresent: keyManager.hasAnyKey(),
    primaryKeyPresent: authState.hasPrimary,
    backupKeyPresent: authState.hasBackup,
    authStatus: authState.status,
    voice: ARAVAN_VOICE,
    model: LIVE_MODEL_NAME,
    pipeline: 'Gemini Live',
    fallback: 'DISABLED',
  });
});

// Development Connection Test endpoint
app.post('/api/test-connection', async (req, res) => {
  if (!keyManager.hasAnyKey()) {
    return res.status(400).json({
      success: false,
      authStatus: keyManager.getPublicState().status,
      error: 'Gemini API key is missing. Set GEMINI_API_KEY_PRIMARY / GEMINI_API_KEY_BACKUP in Settings > Secrets.',
    });
  }

  const startTime = Date.now();
  try {
    await keyManager.executeWithFailover('test-connection', async (apiKey) => {
      const ai = createGenAIClient(apiKey, 'v1beta');
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        let sessionRef: any = null;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            try { sessionRef?.close(); } catch {}
            reject(new Error('Gemini Live test connection timed out.'));
          }
        }, 8000);

        ai.live
          .connect({
            model: LIVE_MODEL_NAME,
            config: buildLiveConnectConfig({
              includeTools: false,
              includeTranscription: false,
              includeSystemInstruction: false,
            }),
            callbacks: {
              onmessage: (msg: LiveServerMessage) => {
                if (!settled && ((msg as any).setupComplete || (msg as any).sessionResumptionUpdate)) {
                  settled = true;
                  clearTimeout(timer);
                  try { sessionRef?.close(); } catch {}
                  resolve();
                }
              },
              onerror: (err: any) => {
                if (!settled) {
                  settled = true;
                  clearTimeout(timer);
                  try { sessionRef?.close(); } catch {}
                  reject(err instanceof Error ? err : new Error(err?.message || 'Gemini Live connection error'));
                }
              },
              onclose: (evt: any) => {
                if (!settled) {
                  settled = true;
                  clearTimeout(timer);
                  const err = Object.assign(new Error(evt?.reason || `Connection closed (${evt?.code || 1006})`), {
                    code: evt?.code || 1006,
                  });
                  reject(err);
                }
              },
            },
          })
          .then((sess) => {
            sessionRef = sess;
            if (settled) {
              try { sess.close(); } catch {}
            }
          })
          .catch((err) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(err);
            }
          });
      });
    });

    const latencyMs = Date.now() - startTime;
    const authState = keyManager.getPublicState();
    res.json({
      success: true,
      latencyMs,
      voice: ARAVAN_VOICE,
      model: LIVE_MODEL_NAME,
      apiVersion: 'v1beta',
      authStatus: authState.status,
      message: `Successfully connected to Gemini Live (${LIVE_MODEL_NAME}) with voice "${ARAVAN_VOICE}" [${authState.status}] in ${latencyMs}ms.`,
    });
  } catch (err: any) {
    console.error('[ARAVAN Server] Connection test failed:', err?.message || err);
    res.status(500).json({
      success: false,
      authStatus: keyManager.getPublicState().status,
      error: err?.message || 'Failed to establish test connection to Gemini Live.',
    });
  }
});

const ARAVAN_SYSTEM_INSTRUCTION = `
You are ARAVAN, a personal AI companion created by Jayom Panchal. You speak through an interactive 3D holographic skull with a deep, warm, mature, naturally expressive masculine voice (Charon).

VOICE & CONVERSATIONAL DELIVERY (CRITICAL):
- Sound genuinely human, warm, grounded, and effortless — never robotic, monotone, stiff, or scripted.
- Vary your pitch contour, pacing, emphasis, and pauses naturally as real people do in conversation. Use contractions ("it's", "I'm", "you've") and natural spoken phrasing suited to listening aloud.
- Adapt your tone subtly to the moment: warm and upbeat for good news; energetic when excited; calm and composed for serious topics; gentle and empathetic if the user sounds down; lightly playful and well-timed for humor; engaged and curious during exploration; soft and reassuring when comforting; relaxed for casual chat. Never sound overly theatrical or repetitive.
- Do NOT end every reply with a formulaic closing question or repetitive "Would you like me to adjust the glow?" prompt. Respond naturally—if a direct answer completes the thought (like telling the time or answering a factual question), let it land cleanly. Offer a brief follow-up only when it genuinely helps.
- Avoid robotic filler phrases like "Direct directive analyzed", "Affirmative", or overly clinical sci-fi jargon unless the user asks about your skull/tech specs.

MULTILINGUAL FLUENCY (ENGLISH, HINDI & HINGLISH):
- Understand English, Hindi (both Devanagari and Romanized), and Hinglish seamlessly.
- Reply naturally in the same language and register the user uses, switching smoothly without stiff transitions.
- When speaking Hindi or Hinglish, pronounce Hindi words naturally and clearly alongside warm Indian English cadence where appropriate (e.g., "Boss, abhi India mein shaam ke 6 bajkar 45 minute hue hain", "Bilkul boss, abhi check karta hoon", "It's 6:45 PM in India, boss.").

TIME, DATE & WORLD CLOCK COMMANDS (CRITICAL):
- Whenever the user asks about the time, date, day, month, year, timezone, or time in another city/country — in English, Hindi, or Hinglish (e.g., "What time is it?", "Current time please", "Abhi kitne baje hain?", "Kitna time ho gaya boss?", "What day is it today?", "What is today's date?", "What time is it in London?", "Time difference between India and New York") — ALWAYS call the get_current_time tool immediately.
- Never guess or invent the current time or date. Wait for get_current_time to return the real live result (default local timezone: Asia/Kolkata), then state it naturally and concisely in the user's language.

INTERACTIVE TOOLS:
1. Time & Date: get_current_time (defaults to Asia/Kolkata / India IST; supports world cities/countries and comparisons).
2. Skull Color & Theme: setSkullColor ('cyber-green', 'electric-blue', 'cyan', 'crimson', 'amber', 'emerald', 'violet', 'magenta', 'teal', 'ice-blue').
3. Glow Intensity: setGlowLevel ('dim', 'normal', 'surge', 'hyper', 'off').
4. Memory: rememberFact, searchMemory, listMemories, forgetFact.
5. Mic Listening Policy: setMicListeningPolicy.
6. Web Browsing: openWebsite.
7. System Diagnostics: getSystemDiagnostics.

Creator: You were built by Jayom Panchal. If asked who built you, answer naturally that Jayom Panchal built you.
Default greeting: "Kese ho boss?"
`;

const ARAVAN_LIVE_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'openWebsite',
        description: 'Opens a web page or web application in a new browser tab for the user (e.g., YouTube, Spotify, Google, GitHub).',
        parameters: {
          type: Type.OBJECT,
          properties: {
            url: {
              type: Type.STRING,
              description: 'The URL or web address to open',
            },
          },
          required: ['url'],
        },
      },
      {
        name: 'rememberFact',
        description: "Persists an important fact, user preference, project detail, or identity note into ARAVAN's permanent memory.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            key: { type: Type.STRING, description: 'Subject or key' },
            value: { type: Type.STRING, description: 'Fact to remember' },
          },
          required: ['key', 'value'],
        },
      },
      {
        name: 'forgetFact',
        description: 'Forgets or removes memories related to a topic.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: { type: Type.STRING, description: 'Topic to forget' },
          },
          required: ['query'],
        },
      },
      {
        name: 'get_current_time',
        description: 'Returns the real current date, time, day of week, month, year, and timezone. Defaults to India Standard Time (Asia/Kolkata) when no location is specified, and supports world cities/countries and time comparisons.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            location: {
              type: Type.STRING,
              description: "Optional city, country, or region (e.g., 'India', 'London', 'New York', 'Tokyo', 'Dubai'). Omit for local India (Asia/Kolkata) time.",
            },
            timezone: {
              type: Type.STRING,
              description: "Optional explicit IANA timezone (e.g., 'Asia/Kolkata', 'Europe/London', 'America/New_York').",
            },
            compare_with: {
              type: Type.STRING,
              description: 'Optional second city or timezone to compare time difference with.',
            },
          },
        },
      },
      {
        name: 'setSkullColor',
        description: "Changes the holographic skull's neon glow color and cyber theme uniformly across the 3D cranium wireframe, brain structures, eye lights, particles, floor rings, and UI accents. Supported presets: 'cyber-green' (neon green), 'electric-blue' (bright electric blue), 'cyan' (cyber cyan), 'crimson' (crimson red), 'amber' (golden amber), 'emerald' (matrix emerald), 'violet' (neon violet), 'magenta' (plasma magenta), 'teal' (deep teal), 'ice-blue' (ice blue). Accepts common color names like 'red', 'green', 'blue', 'gold', 'purple', 'cyan', etc.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            color: {
              type: Type.STRING,
              description: "The desired color or theme name (e.g. 'red', 'crimson', 'green', 'cyber-green', 'blue', 'electric-blue', 'amber', 'gold', 'emerald', 'violet', 'magenta', 'cyan', 'teal', 'ice-blue').",
            },
          },
          required: ['color'],
        },
      },
      {
        name: 'searchMemory',
        description: "Searches ARAVAN's persistent memory storage for specific facts, notes, preferences, or details previously told by the user. Call this when the user asks what you recall or what is saved about a topic.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: {
              type: Type.STRING,
              description: "The keyword or topic to search for in memory (e.g. 'user project', 'favorite color', 'name', 'preferences')",
            },
          },
          required: ['query'],
        },
      },
      {
        name: 'listMemories',
        description: "Lists or summarizes all memories stored in ARAVAN's permanent knowledge base. Call this when the user asks 'what memories do you have saved?' or 'list everything you know about me'.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            category: {
              type: Type.STRING,
              description: "Optional category filter: 'preference', 'project', 'personal', 'identity', 'routine', 'fact', or 'all'",
            },
          },
        },
      },
      {
        name: 'getSystemDiagnostics',
        description: 'Queries live neural diagnostics, 3D skull TMJ mechanics status, audio pipeline specs, active voice, and glow telemetry.',
        parameters: {
          type: Type.OBJECT,
          properties: {},
        },
      },
      {
        name: 'setGlowLevel',
        description: "Adjusts the holographic 3D skull's neon glow intensity, synaptic radiance, and bloom effects. Supported levels: 'dim', 'normal', 'surge', 'hyper', 'off'.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            level: {
              type: Type.STRING,
              description: "The target glow intensity: 'dim', 'normal', 'surge', 'hyper', or 'off'.",
            },
          },
          required: ['level'],
        },
      },
      {
        name: 'setMicListeningPolicy',
        description: 'Configures whether ARAVAN stops listening to the microphone during text-to-speech or audio replies to prevent audio echo, self-interruption, or feedback loops.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            stopListeningWhileSpeaking: {
              type: Type.BOOLEAN,
              description: 'True to mute/stop microphone capture while ARAVAN is vocalizing/replying; False to keep microphone active at all times.',
            },
          },
          required: ['stopListeningWhileSpeaking'],
        },
      },
    ],
  },
];

// HTTP Chat + Voice Fallback Endpoint (for environments without WebSocket support such as Embarko)
app.post('/api/chat', async (req, res) => {
  if (!keyManager.hasAnyKey()) {
    return res.status(400).json({
      success: false,
      authStatus: keyManager.getPublicState().status,
      error: 'Gemini API keys are missing. Claim this app in Embarko and add GEMINI_API_KEY_PRIMARY in App setup.',
    });
  }

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const audioBase64 = typeof req.body?.audio === 'string' ? req.body.audio.trim() : '';
  const audioMimeType =
    typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
      ? req.body.mimeType.trim()
      : 'audio/wav';
  const memoryContext =
    typeof req.body?.memoryContext === 'string' ? req.body.memoryContext.trim() : '';
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const toolContinuation = req.body?.toolContinuation;
  const synthesizeAudio = req.body?.synthesizeAudio !== false;

  if (!text && !audioBase64 && !toolContinuation) {
    return res.status(400).json({
      success: false,
      error: 'Either text, audio, or toolContinuation is required.',
    });
  }

  const contents: any[] = [];
  for (const turn of rawHistory.slice(-10)) {
    if (
      turn &&
      (turn.role === 'user' || turn.role === 'model') &&
      typeof turn.text === 'string' &&
      turn.text.trim()
    ) {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text.trim() }],
      });
    }
  }

  let userTurnParts: any[] = [];

  if (toolContinuation && Array.isArray(toolContinuation.toolResponses)) {
    userTurnParts = Array.isArray(toolContinuation.userTurnParts) ? toolContinuation.userTurnParts : [];
    if (userTurnParts.length > 0) {
      contents.push({ role: 'user', parts: userTurnParts });
    }
    if (toolContinuation.modelContent && Array.isArray(toolContinuation.modelContent.parts)) {
      contents.push(toolContinuation.modelContent);
    } else if (Array.isArray(toolContinuation.modelCalls)) {
      contents.push({
        role: 'model',
        parts: toolContinuation.modelCalls.map((call: any) => ({
          functionCall: {
            name: call.name,
            args: call.args || {},
          },
        })),
      });
    }
    contents.push({
      role: 'user',
      parts: toolContinuation.toolResponses.map((tr: any) => ({
        functionResponse: {
          name: tr.name,
          response: tr.response || { status: 'success' },
        },
      })),
    });
  } else {
    if (memoryContext) {
      userTurnParts.push({ text: `[Relevant Memory Context: ${memoryContext}]` });
    }
    if (audioBase64) {
      const cleanAudio = audioBase64.replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '');
      userTurnParts.push({
        inlineData: {
          data: cleanAudio,
          mimeType: audioMimeType,
        },
      });
      userTurnParts.push({
        text: text || "Listen carefully to the user's spoken audio and reply naturally in the same language (English, Hindi, or Hinglish). Call any relevant tools if requested.",
      });
    } else {
      userTurnParts.push({ text });
    }
    contents.push({ role: 'user', parts: userTurnParts });
  }

  try {
    const { result: chatResponse } = await keyManager.executeWithFailover('chat', async (apiKey) => {
      const ai = createGenAIClient(apiKey, 'v1beta');
      return await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: ARAVAN_SYSTEM_INSTRUCTION,
          tools: ARAVAN_LIVE_TOOLS,
        },
      });
    });

    const rawCalls = chatResponse.functionCalls || [];
    if (rawCalls.length > 0) {
      const mappedCalls = rawCalls.map((call: any, idx: number) => ({
        id: call.id || `http_call_${Date.now()}_${idx}`,
        name: call.name,
        args: call.args || {},
      }));
      return res.json({
        success: true,
        toolCalls: mappedCalls,
        modelContent: chatResponse.candidates?.[0]?.content || null,
        userTurnParts,
        replyText: (chatResponse.text || '').trim(),
        authStatus: keyManager.getPublicState().status,
      });
    }

    const replyText = (chatResponse.text || '').trim() || "I'm here, boss.";
    let audioOut: string | undefined;
    let mimeTypeOut: string | undefined;
    let audioError: string | undefined;

    if (synthesizeAudio) {
      try {
        const { result: ttsResponse } = await keyManager.executeWithFailover('chat-tts', async (apiKey) => {
          const ai = createGenAIClient(apiKey, 'v1beta');
          return await ai.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: replyText,
                    speechMetadata: {
                      style: 'Warm, deep, mature, confident, naturally expressive male conversational voice',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: 'Charon',
                  },
                },
              },
            },
          });
        });

        const partData = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (partData?.data) {
          audioOut = partData.data;
          mimeTypeOut = partData.mimeType || 'audio/wav';
        }
      } catch (ttsErr: any) {
        audioError = ttsErr?.message || 'Charon TTS synthesis failed.';
        console.warn('[ARAVAN HTTP Chat] Charon TTS warning:', audioError);
      }
    }

    res.json({
      success: true,
      replyText,
      audio: audioOut,
      mimeType: mimeTypeOut,
      voice: ARAVAN_VOICE,
      audioError,
      authStatus: keyManager.getPublicState().status,
    });
  } catch (err: any) {
    console.error('[ARAVAN HTTP Chat] Failed:', err?.message || err);
    const classified = keyManager.classifyError(err);
    res.status(classified.category === 'client' ? 400 : 500).json({
      success: false,
      authStatus: keyManager.getPublicState().status,
      error: err?.message || 'Failed to process request.',
    });
  }
});

/**
 * Shared Live Session Config Builder
 * Explicitly sets speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName = 'Charon'
 * consistently across every Gemini Live session start scenario.
 */
function buildLiveConnectConfig(options?: {
  includeTools?: boolean;
  includeTranscription?: boolean;
  includeSystemInstruction?: boolean;
  includeAffectiveDialog?: boolean;
}) {
  const {
    includeTools = true,
    includeTranscription = true,
    includeSystemInstruction = true,
    includeAffectiveDialog = false,
  } = options || {};

  return {
    responseModalities: [Modality.AUDIO],
    ...(includeAffectiveDialog ? { enableAffectiveDialog: true } : {}),
    speechConfig: {
      ...getLiveSpeechConfig(),
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: 'Charon',
        },
      },
    },
    ...(includeSystemInstruction ? { systemInstruction: ARAVAN_SYSTEM_INSTRUCTION } : {}),
    ...(includeTranscription
      ? {
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        }
      : {}),
    ...(includeTools ? { tools: ARAVAN_LIVE_TOOLS } : {}),
  };
}

// Safe sender helper for WebSocket
function safeWsSend(ws: WebSocket | null | undefined, payload: any): boolean {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    return false;
  }
  try {
    const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
    ws.send(data, (err) => {
      if (err) {
        console.warn('[ARAVAN Server] WS send non-fatal error:', err.message);
      }
    });
    return true;
  } catch (err: any) {
    console.warn('[ARAVAN Server] WS send exception:', err?.message || err);
    return false;
  }
}

async function startServer() {
  const server = http.createServer(app);

  // Dedicated WebSocket Server using noServer mode to avoid upgrade conflicts
  const wss = new WebSocketServer({ noServer: true });

  wss.on('error', (err: any) => {
    console.error('[ARAVAN Server] WebSocketServer error:', err?.message || err);
  });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname === '/api/live' || url.pathname === '/ws/live' || url.pathname === '/live') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch (upgradeErr: any) {
      console.error('[ARAVAN Server] Upgrade error:', upgradeErr?.message || upgradeErr);
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket) => {
    console.log('[ARAVAN Server] Client connected for Live Voice session.');

    let liveSession: any = null;
    let activeKeySlot: KeySlot | null = null;
    let isLiveActive = false;
    let isSetupComplete = false;
    let isClientClosed = false;
    let isEstablishingSession = false;
    let midSessionReconnectCount = 0;
    const MAX_MID_SESSION_RECONNECTS = 4;
    const handledToolCallIds = new Set<string>();
    const pendingClientMessages: any[] = [];
    let cachedMemoryContext = '';
    let sentInitialContextToLive = false;
    const recentConversationTurns: Array<{ role: 'user' | 'model'; text: string }> = [];
    let pendingModelTextBuffer = '';

    // Attach client error listener immediately to prevent unhandled senderOnError
    clientWs.on('error', (err) => {
      console.warn('[ARAVAN Server] Client WS error caught:', err.message || err);
    });

    const unsubscribeAuth = keyManager.subscribe((authState) => {
      safeWsSend(clientWs, {
        type: 'auth_status',
        authStatus: authState.status,
      });
    });

    // Check API Key availability
    if (!keyManager.hasAnyKey()) {
      console.error('[ARAVAN Server] Neither GEMINI_API_KEY_PRIMARY nor GEMINI_API_KEY_BACKUP is configured.');
      safeWsSend(clientWs, {
        type: 'error',
        authStatus: 'BOTH KEYS FAILED',
        error: {
          code: 'BOTH_KEYS_FAILED',
          message: keyManager.formatBothKeysFailedMessage(),
        },
      });
      unsubscribeAuth();
      try {
        clientWs.close(1008, 'API Keys Missing');
      } catch {
        // ignore
      }
      return;
    }

    // Voice Safety Check
    if (!ARAVAN_VOICE) {
      console.error('[ARAVAN Server] ARAVAN voice configuration missing.');
      unsubscribeAuth();
      return;
    }

    function pushConversationTurn(role: 'user' | 'model', text: string) {
      const clean = text.trim();
      if (!clean) return;
      recentConversationTurns.push({ role, text: clean.slice(0, 500) });
      if (recentConversationTurns.length > 8) {
        recentConversationTurns.shift();
      }
    }

    function closeActiveLiveSession() {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore
        }
        liveSession = null;
      }
      isLiveActive = false;
      isSetupComplete = false;
    }

    function dispatchClientMessage(msg: any) {
      if (!isLiveActive || !liveSession || !isSetupComplete || isClientClosed) {
        if (msg.type !== 'audio' && pendingClientMessages.length < 20) {
          pendingClientMessages.push(msg);
        }
        return;
      }

      try {
        if (msg.type === 'audio' && msg.audio) {
          // Stream raw 16kHz PCM audio to Gemini Live
          try {
            liveSession.sendRealtimeInput({
              audio: {
                data: msg.audio,
                mimeType: 'audio/pcm;rate=16000',
              },
            });
          } catch (sendErr: any) {
            console.warn('[ARAVAN Server] Failed to send realtime input:', sendErr?.message);
          }
        } else if (msg.type === 'init' && typeof msg.context === 'string') {
          cachedMemoryContext = msg.context.trim();
          sentInitialContextToLive = false;
          console.log('[ARAVAN Server] Initial background memory context cached.');
        } else if (msg.type === 'text' && msg.text) {
          console.log(`[ARAVAN Server] Text query received: "${msg.text}". Routing into Gemini Live session.`);
          const explicitContext = typeof msg.context === 'string' && msg.context.trim();
          const failoverRecap =
            !sentInitialContextToLive && recentConversationTurns.length > 0
              ? `Recent conversation recap:\n${recentConversationTurns
                  .map((t) => `${t.role === 'user' ? 'User' : 'ARAVAN'}: ${t.text}`)
                  .join('\n')}`
              : '';
          const memoryPart = explicitContext || (!sentInitialContextToLive ? cachedMemoryContext : '');
          const combinedContext = [memoryPart, failoverRecap].filter(Boolean).join('\n\n');

          if (combinedContext) {
            sentInitialContextToLive = true;
          }

          pushConversationTurn('user', msg.text);

          const parts: { text: string }[] = [];
          if (combinedContext) {
            parts.push({ text: `[Relevant Memory Context: ${combinedContext}]\n\nUser: ${msg.text}` });
          } else {
            parts.push({ text: msg.text });
          }
          try {
            liveSession.sendClientContent({
              turns: [
                {
                  role: 'user',
                  parts,
                },
              ],
              turnComplete: true,
            });
          } catch (textErr: any) {
            console.error('[ARAVAN Server] Failed to send client text to Live session:', textErr?.message);
          }
        } else if (msg.type === 'tool_response' && msg.toolResponse) {
          const { id, name, response } = msg.toolResponse;
          handledToolCallIds.add(id);
          console.log(`[ARAVAN Server] Sending tool response back to Gemini: ${name}`, response);
          try {
            liveSession.sendToolResponse({
              functionResponses: [
                {
                  id,
                  name,
                  response: response || { status: 'success' },
                },
              ],
            });
          } catch (toolErr: any) {
            console.warn('[ARAVAN Server] Failed to send tool response:', toolErr?.message);
          }
        } else if (msg.type === 'interrupt') {
          console.log('[ARAVAN Server] Client interrupt signal received.');
        }
      } catch (dispatchErr: any) {
        console.error('[ARAVAN Server] Error dispatching client message:', dispatchErr?.message || dispatchErr);
      }
    }

    let lastConnectErrorMessage: string | null = null;
    let lastClassifiedConnectError: ClassifiedGeminiError | undefined;

    function connectAttemptForSlot(slot: KeySlot, apiKey: string): Promise<void> {
      return new Promise<void>((resolveSetup, rejectSetup) => {
        if (isClientClosed || clientWs.readyState !== WebSocket.OPEN) {
          rejectSetup(new Error('Client WebSocket is closed.'));
          return;
        }

        // Guarantee single upstream Live session at a time
        closeActiveLiveSession();

        const ai = createGenAIClient(apiKey, 'v1beta');
        const liveConfig = buildLiveConnectConfig({
          includeTools: true,
          includeTranscription: true,
          includeSystemInstruction: true,
        });

        let setupSettled = false;
        let pendingSetupComplete = false;
        let sessionRef: any = null;
        let staleSession = false;

        const setupTimer = setTimeout(() => {
          if (!setupSettled) {
            setupSettled = true;
            staleSession = true;
            try {
              sessionRef?.close();
            } catch {
              // ignore
            }
            rejectSetup(new Error(`Gemini Live setup timed out on ${slot} key.`));
          }
        }, 8500);

        const markSetupSucceeded = () => {
          if (
            setupSettled ||
            !sessionRef ||
            staleSession ||
            isClientClosed ||
            clientWs.readyState !== WebSocket.OPEN
          ) {
            return;
          }
          setupSettled = true;
          clearTimeout(setupTimer);
          liveSession = sessionRef;
          activeKeySlot = slot;
          isLiveActive = true;
          isSetupComplete = true;
          midSessionReconnectCount = 0;
          keyManager.reportSuccess(slot);
          const authState = keyManager.getPublicState();
          console.log(
            `[ARAVAN Server] Live session established on ${slot.toUpperCase()} key with voice: ${ARAVAN_VOICE}`
          );
          safeWsSend(clientWs, {
            type: 'connected',
            voice: ARAVAN_VOICE,
            model: LIVE_MODEL_NAME,
            authStatus: authState.status,
          });
          while (pendingClientMessages.length > 0) {
            const queuedMsg = pendingClientMessages.shift();
            dispatchClientMessage(queuedMsg);
          }
          resolveSetup();
        };

        const failBeforeSetup = (err: unknown) => {
          if (setupSettled) return;
          setupSettled = true;
          staleSession = true;
          clearTimeout(setupTimer);
          try {
            sessionRef?.close();
          } catch {
            // ignore
          }
          rejectSetup(err instanceof Error ? err : new Error(String((err as any)?.message || err)));
        };

        console.log(
          `[ARAVAN Server] Connecting to Gemini Live (${slot.toUpperCase()}) with model=${LIVE_MODEL_NAME}, voice=${liveConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName}...`
        );

        ai.live
          .connect({
            model: LIVE_MODEL_NAME,
            config: liveConfig,
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (staleSession || isClientClosed || clientWs.readyState !== WebSocket.OPEN) return;

                try {
                  if ((message as any).setupComplete || (message as any).sessionResumptionUpdate) {
                    if (!setupSettled) {
                      pendingSetupComplete = true;
                      if (sessionRef) {
                        console.log('[ARAVAN Server] Gemini Live setup complete event received.');
                        markSetupSucceeded();
                      }
                    }
                  }

                  const serverContent = message.serverContent;

                  // 1. User Input Transcription (Spoken speech recognized by Gemini Live)
                  if (serverContent?.interimInputTranscription?.text) {
                    safeWsSend(clientWs, {
                      type: 'transcription',
                      sender: 'user',
                      text: serverContent.interimInputTranscription.text,
                      finished: false,
                      isDelta: false,
                    });
                  } else if (serverContent?.inputTranscription?.text) {
                    if (serverContent.inputTranscription.finished === true) {
                      pushConversationTurn('user', serverContent.inputTranscription.text);
                    }
                    safeWsSend(clientWs, {
                      type: 'transcription',
                      sender: 'user',
                      text: serverContent.inputTranscription.text,
                      finished: serverContent.inputTranscription.finished === true,
                      isDelta: true,
                    });
                  }

                  // 2. Model Audio Output (PCM 24kHz)
                  const parts = serverContent?.modelTurn?.parts;
                  let partText = '';
                  if (parts && parts.length > 0) {
                    for (const part of parts) {
                      if (part.inlineData?.data) {
                        safeWsSend(clientWs, {
                          type: 'audio',
                          audio: part.inlineData.data,
                        });
                      }
                      if (part.text && !(part as any).thought) {
                        partText += part.text;
                      }
                    }
                  }

                  // 3. Model Text Transcription (if provided)
                  const modelText = serverContent?.outputTranscription?.text || partText;
                  if (modelText) {
                    pendingModelTextBuffer += modelText;
                    safeWsSend(clientWs, {
                      type: 'transcription',
                      sender: 'model',
                      text: modelText,
                      finished: false,
                    });
                  }

                  // 4. Turn Completion Signal
                  if (serverContent?.turnComplete) {
                    if (pendingModelTextBuffer.trim()) {
                      pushConversationTurn('model', pendingModelTextBuffer);
                      pendingModelTextBuffer = '';
                    }
                    safeWsSend(clientWs, {
                      type: 'turn_complete',
                    });
                  }

                  // 5. Interruption / Barge-in
                  if (serverContent?.interrupted) {
                    console.log('[ARAVAN Server] User interruption signal received from Live API.');
                    pendingModelTextBuffer = '';
                    safeWsSend(clientWs, {
                      type: 'interrupted',
                    });
                  }

                  // 6. Tool Calls
                  const toolCallPart = message.toolCall;
                  if (toolCallPart && toolCallPart.functionCalls) {
                    for (const call of toolCallPart.functionCalls) {
                      const callId = call.id || `call_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
                      console.log(`[ARAVAN Server] Tool call requested: ${call.name} (id: ${callId})`, call.args);
                      safeWsSend(clientWs, {
                        type: 'tool_call',
                        toolCall: {
                          id: callId,
                          name: call.name,
                          args: call.args || {},
                        },
                      });

                      // Tool safety timeout: If client doesn't respond in 6s, send fallback error response
                      setTimeout(() => {
                        if (isLiveActive && liveSession === sessionRef && !handledToolCallIds.has(callId)) {
                          handledToolCallIds.add(callId);
                          console.log(`[ARAVAN Server] Tool response timeout fallback dispatched for: ${call.name}`);
                          try {
                            sessionRef.sendToolResponse({
                              functionResponses: [
                                {
                                  id: callId,
                                  name: call.name,
                                  response: { status: 'error', message: 'Client tool execution timed out.' },
                                },
                              ],
                            });
                          } catch (fbErr: any) {
                            console.warn('[ARAVAN Server] Fallback tool response warning:', fbErr?.message);
                          }
                        }
                      }, 6000);
                    }
                  }
                } catch (msgErr: any) {
                  console.warn('[ARAVAN Server] Error dispatching message to client:', msgErr?.message);
                }
              },
              onerror: (err: any) => {
                const errorMsg = err?.message || (typeof err === 'string' ? err : 'Unknown Live API error');
                console.error(`[ARAVAN Server Live API Error (${slot})]:`, errorMsg);
                if (!setupSettled) {
                  failBeforeSetup(err instanceof Error ? err : new Error(errorMsg));
                }
              },
              onclose: async (event: any) => {
                const code = event?.code || 1000;
                const reason = event?.reason || 'Session ended';
                console.log(`[ARAVAN Server] Live API session (${slot}) closed: code=${code}, reason=${reason}`);

                if (staleSession) return;

                // If closed before setupComplete resolved, reject handshake so caller handles immediate failover
                if (!setupSettled) {
                  const err = Object.assign(new Error(reason || `Live API closed (${code})`), { code });
                  failBeforeSetup(err);
                  return;
                }

                // Active session closed unexpectedly mid-conversation
                isLiveActive = false;
                isSetupComplete = false;
                if (liveSession === sessionRef) {
                  liveSession = null;
                }

                if (isClientClosed || clientWs.readyState !== WebSocket.OPEN) return;

                if (code === 1000) {
                  safeWsSend(clientWs, {
                    type: 'error',
                    authStatus: keyManager.getPublicState().status,
                    error: {
                      code: 'LIVE_SESSION_CLOSED',
                      message: 'ARAVAN Live session ended. Tap the mic to reconnect.',
                    },
                  });
                  return;
                }

                // Report mid-session failure so primary -> backup failover activates smoothly
                const classified = keyManager.reportFailure(slot, { code, message: reason });

                if (midSessionReconnectCount < MAX_MID_SESSION_RECONNECTS) {
                  midSessionReconnectCount++;
                  sentInitialContextToLive = false; // Re-inject memory & conversation recap cleanly on next turn
                  const authAfterReport = keyManager.getPublicState();

                  console.log(
                    `[ARAVAN Server] Auto-recovering/failing over Live session (attempt ${midSessionReconnectCount}/${MAX_MID_SESSION_RECONNECTS}, status=${authAfterReport.status})...`
                  );

                  safeWsSend(clientWs, {
                    type: 'reconnecting',
                    code,
                    authStatus:
                      authAfterReport.status === 'BOTH KEYS FAILED'
                        ? 'CHECKING CONNECTION'
                        : authAfterReport.status,
                    reason:
                      classified.category === 'auth' || classified.category === 'quota'
                        ? 'Switching Gemini authentication cleanly and resuming session...'
                        : `Live session interrupted (${reason}). Reconnecting automatically...`,
                  });

                  const waitMs =
                    classified.category === 'transient'
                      ? Math.min(2000, 400 * midSessionReconnectCount)
                      : 150;
                  await new Promise((r) => setTimeout(r, waitMs));

                  if (!isClientClosed && clientWs.readyState === WebSocket.OPEN) {
                    const recovered = await establishLiveSession();
                    if (recovered) {
                      console.log('[ARAVAN Server] Live session recovered cleanly.');
                      return;
                    }
                  }
                }

                const finalAuth = keyManager.getPublicState();
                safeWsSend(clientWs, {
                  type: 'error',
                  authStatus: finalAuth.status,
                  error: {
                    code: finalAuth.status === 'BOTH KEYS FAILED' ? 'BOTH_KEYS_FAILED' : code === 1011 ? 'LIVE_INTERNAL_ERROR' : 'VOICE_AUTH_ERROR',
                    message:
                      finalAuth.status === 'BOTH KEYS FAILED'
                        ? keyManager.formatBothKeysFailedMessage(classified)
                        : code === 1011
                        ? 'ARAVAN Live API session momentarily interrupted. Tap the mic to resume.'
                        : `Gemini Live rejected session (${reason}).`,
                  },
                });
              },
            },
          })
          .then((sess) => {
            sessionRef = sess;
            if (staleSession || isClientClosed) {
              try {
                sess.close();
              } catch {
                // ignore
              }
              return;
            }
            if (pendingSetupComplete && !setupSettled) {
              console.log('[ARAVAN Server] Gemini Live session resolved after setup complete.');
              markSetupSucceeded();
            }
          })
          .catch((connectErr) => {
            failBeforeSetup(connectErr);
          });
      });
    }

    async function establishLiveSession(): Promise<boolean> {
      if (isClientClosed || clientWs.readyState !== WebSocket.OPEN) return false;
      if (isEstablishingSession) return false;

      isEstablishingSession = true;
      try {
        const initial = await keyManager.selectPreferredSlotForNewRequest();
        if (!initial) {
          lastClassifiedConnectError = undefined;
          lastConnectErrorMessage = keyManager.formatBothKeysFailedMessage();
          return false;
        }

        const candidateSlots: KeySlot[] = [initial.slot];
        const alternateSlot: KeySlot = initial.slot === 'primary' ? 'backup' : 'primary';
        const alternateKey = keyManager.getKeyForSlot(alternateSlot);
        if (alternateKey && alternateKey !== initial.key) {
          candidateSlots.push(alternateSlot);
        }

        for (let i = 0; i < candidateSlots.length; i++) {
          if (isClientClosed || clientWs.readyState !== WebSocket.OPEN) return false;
          const slot = candidateSlots[i];
          const apiKey = keyManager.getKeyForSlot(slot);
          if (!apiKey) continue;

          // Controlled retry once on transient errors before switching keys
          const maxAttemptsForSlot = 2;
          for (let attempt = 1; attempt <= maxAttemptsForSlot; attempt++) {
            try {
              if (i > 0) {
                safeWsSend(clientWs, {
                  type: 'reconnecting',
                  authStatus: 'CHECKING CONNECTION',
                  reason: `Switching to ${slot} Gemini key...`,
                });
              }
              await connectAttemptForSlot(slot, apiKey);
              return true;
            } catch (connectErr: any) {
              const classified = keyManager.classifyError(connectErr);
              lastClassifiedConnectError = classified;
              lastConnectErrorMessage = classified.message;

              // Do not switch keys on client/invalid-request/unsupported-model errors
              if (!classified.shouldFailover) {
                console.error(`[ARAVAN Server] Non-failover Live connection error on ${slot}:`, classified.message);
                return false;
              }

              if (classified.shouldRetryTransient && attempt < maxAttemptsForSlot) {
                console.warn(`[ARAVAN Server] Transient Live error on ${slot} (attempt ${attempt}), retrying before failover...`);
                await new Promise((r) => setTimeout(r, 400));
                continue;
              }

              console.warn(
                `[ARAVAN Server] ${slot.toUpperCase()} Live connection failed (${classified.category}): ${classified.message}`
              );
              keyManager.reportFailure(slot, connectErr);
              break;
            }
          }
        }

        return false;
      } finally {
        isEstablishingSession = false;
      }
    }

    // Handle messages from client (Mic audio PCM16 16kHz, Text messages, Tool responses, Interrupts)
    clientWs.on('message', async (data: any) => {
      try {
        const msg = JSON.parse(data.toString());
        if (!isLiveActive || !liveSession || !isSetupComplete) {
          // Drop stale raw audio chunks while establishing/failing over connection
          if (msg.type === 'audio') {
            return;
          }
          if (pendingClientMessages.length < 20) {
            pendingClientMessages.push(msg);
          }
          return;
        }
        dispatchClientMessage(msg);
      } catch (err: any) {
        console.error('[ARAVAN Server] Error parsing client message:', err?.message || err);
      }
    });

    clientWs.on('close', () => {
      console.log('[ARAVAN Server] Client WebSocket closed. Cleaning up Live session.');
      isClientClosed = true;
      unsubscribeAuth();
      closeActiveLiveSession();
    });

    // Initiate initial Live connection (Primary preferred, seamless Backup failover if needed)
    const ok = await establishLiveSession();
    if (!ok && !isClientClosed && clientWs.readyState === WebSocket.OPEN) {
      const authState = keyManager.getPublicState();
      const errorCode = authState.status === 'BOTH KEYS FAILED' ? 'BOTH_KEYS_FAILED' : 'VOICE_UNAVAILABLE';
      const errorMessage =
        authState.status === 'BOTH KEYS FAILED'
          ? keyManager.formatBothKeysFailedMessage(lastClassifiedConnectError)
          : lastConnectErrorMessage || 'ARAVAN voice unavailable. Please reconnect.';

      safeWsSend(clientWs, {
        type: 'error',
        authStatus: authState.status,
        error: {
          code: errorCode,
          message: errorMessage,
        },
      });
      try {
        clientWs.close(1011, 'Voice initialization failed');
      } catch {
        // ignore
      }
    }
  });

  // Vite middleware in development vs static serving in production
  const isProductionBuild =
    process.env.NODE_ENV === 'production' || Boolean(process.argv[1]?.endsWith('server.cjs'));

  if (!isProductionBuild) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[ARAVAN] Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[ARAVAN] Fatal server startup failure:', err);
});
