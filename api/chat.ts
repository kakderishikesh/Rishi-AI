import type { IncomingMessage, ServerResponse } from 'node:http';
import OpenAI from 'openai';
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { STARTER_PROMPTS } from '../src/lib/starterPrompts';

// Free models in priority order — OpenRouter falls through the array within a
// single request. Its `models` array is capped at 3 entries, so the paid model
// lives in a separate second request made only when the free-tier request
// fails outright (all free models rate-limited, quota hit, delisted, or down).
export const FREE_MODELS = [
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
];
export const PAID_FALLBACK_MODEL = 'google/gemini-3.1-flash-lite';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MAX_HISTORY = 20; // newest messages kept when relaying history upstream
const MAX_NEW_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_MESSAGE_LENGTH = 6000;
const MAX_COMPLETION_TOKENS = 1024;
const STREAM_TIMEOUT_MS = 45_000;

// Optional attribution headers OpenRouter shows on its dashboards/leaderboards.
const SITE_URL = process.env.SITE_URL || '';
const SITE_NAME = process.env.SITE_NAME || 'AI Chat';
// Supabase table the chat logs are written to (see README for the schema).
const CHAT_LOG_TABLE = process.env.CHAT_LOG_TABLE || 'chat_logs';

// Moderation is optional: without OPENAI_API_KEY the check is skipped.
const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

// System message is read once per cold start from the version-controlled
// content in data/ (shipped with the function via vercel.json includeFiles).
let cachedSystemMessage: string | null = null;

function getSystemMessage(): string {
  if (cachedSystemMessage === null) {
    const dataDir = join(process.cwd(), 'data');
    const persona = readFileSync(join(dataDir, 'persona.md'), 'utf-8');
    const knowledge = readFileSync(join(dataDir, 'knowledge-base.md'), 'utf-8');
    cachedSystemMessage =
      `${persona}\n\n---\n\n# Knowledge Base\n` +
      `Use the following knowledge base as your only source of truth about the person you represent:\n\n${knowledge}`;
  }
  return cachedSystemMessage;
}

// --- Rate limiting (in-memory, resets on cold start) ---
const RATE_LIMIT = 30;
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  for (const [key, entry] of rateLimitMap) {
    if (entry.resetAt <= now) rateLimitMap.delete(key);
  }

  const entry = rateLimitMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  entry.count++;
  return entry.count <= RATE_LIMIT;
}

// The Vercel Node runtime adds these helpers to req/res; typed locally because
// every published @vercel/node release ships vulnerable transitive deps.
type VercelRequest = IncomingMessage & { body: unknown };
type VercelResponse = ServerResponse & {
  status(code: number): VercelResponse;
  json(body: unknown): VercelResponse;
};

// --- Request validation ---
interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

function validateMessages(raw: unknown): { messages: ChatMessage[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { error: 'Messages are required.' };
  }
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) {
      return { error: 'Invalid message format.' };
    }
    const { role, content } = item as { role?: unknown; content?: unknown };
    if (role !== 'user' && role !== 'assistant') {
      return { error: 'Invalid message role.' };
    }
    if (typeof content !== 'string' || !content.trim()) {
      return { error: 'Invalid message content.' };
    }
    if (content.length > MAX_HISTORY_MESSAGE_LENGTH) {
      return { error: 'Message is too long.' };
    }
  }
  const newest = raw[raw.length - 1] as ChatMessage;
  if (newest.role !== 'user') {
    return { error: 'The newest message must be from the user.' };
  }
  if (newest.content.length > MAX_NEW_MESSAGE_LENGTH) {
    return { error: 'Message is too long.' };
  }
  return { messages: raw as ChatMessage[] };
}

// --- Chat log persistence (fire-and-forget) ---
async function saveChatLog(params: {
  conversation_id: string;
  user_message: string;
  ai_response: string;
  message_index: number;
  session_id: string | null;
  model_used: string | null;
}) {
  // Logging is optional: skip quietly when Supabase isn't configured.
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const usedStarterPrompt =
      params.message_index === 1 &&
      STARTER_PROMPTS.some((p) => p === params.user_message.trim());

    const { error } = await supabase.from(CHAT_LOG_TABLE).insert([{
      thread_id: params.conversation_id,
      user_message: params.user_message,
      ai_response: params.ai_response,
      message_index: params.message_index,
      session_id: params.session_id,
      model_used: params.model_used,
      used_starter_prompt: usedStarterPrompt,
      timestamp: new Date().toISOString(),
    }]);
    if (error) console.error('Failed to save chat log:', error.message);
  } catch (err) {
    console.error('Failed to save chat log:', err instanceof Error ? err.message : err);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // body is undefined or a string when the client skips the JSON content type.
  const body = (typeof req.body === 'object' && req.body !== null ? req.body : {}) as Record<string, unknown>;
  const { messages: rawMessages, conversation_id, session_id, message_index } = body;

  // --- Input validation ---
  const validated = validateMessages(rawMessages);
  if ('error' in validated) {
    return res.status(400).json({ error: 'validation_error', message: validated.error });
  }
  const history = validated.messages.slice(-MAX_HISTORY);
  const userMessage = history[history.length - 1].content;

  if (!process.env.OPENROUTER_API_KEY) {
    return res.status(500).json({ error: 'api_error', message: 'OpenRouter API key not set' });
  }

  // --- Rate limiting ---
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim()
    || req.socket?.remoteAddress
    || 'unknown';
  if (!checkRateLimit(ip)) {
    return res.status(429).json({
      error: 'rate_limited',
      message: "You're sending messages too quickly. Please wait a moment and try again.",
    });
  }

  // --- Server-side moderation of the newest user message (fail-open) ---
  try {
    const moderation = openai ? await openai.moderations.create({ input: userMessage }) : null;
    if (moderation?.results[0]?.flagged) {
      return res.status(200).json({
        error: 'flagged',
        message: "Sorry, I can't help with that request.",
      });
    }
  } catch (moderationErr) {
    console.error(
      'Moderation check failed, proceeding anyway:',
      moderationErr instanceof Error ? moderationErr.message : moderationErr
    );
  }

  let systemMessage: string;
  try {
    systemMessage = getSystemMessage();
  } catch (err) {
    console.error('Failed to load system message:', err instanceof Error ? err.message : err);
    return res.status(500).json({ error: 'api_error', message: 'Knowledge base unavailable' });
  }

  const conversationId =
    typeof conversation_id === 'string' && conversation_id.length > 0 && conversation_id.length <= 64
      ? conversation_id
      : randomUUID();
  // Both are client-supplied and go straight into the chat log row.
  const sessionId =
    typeof session_id === 'string' && session_id.length > 0 && session_id.length <= 64
      ? session_id
      : null;
  const messageIndex =
    Number.isInteger(message_index) && (message_index as number) >= 0 && (message_index as number) <= 1000
      ? (message_index as number)
      : 0;

  // --- 45s timeout covering fetch + stream, including one paid retry ---
  const abortController = new AbortController();
  const timeout = setTimeout(() => abortController.abort(), STREAM_TIMEOUT_MS);

  const completionRequest = (models: string[]) =>
    fetch(OPENROUTER_URL, {
      method: 'POST',
      signal: abortController.signal,
      headers: {
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        ...(SITE_URL ? { 'HTTP-Referer': SITE_URL } : {}),
        'X-Title': SITE_NAME,
      },
      body: JSON.stringify({
        models,
        messages: [{ role: 'system', content: systemMessage }, ...history],
        stream: true,
        max_tokens: MAX_COMPLETION_TOKENS,
        temperature: 0.4,
      }),
    });

  const upstreamError = async (response: Response): Promise<string> => {
    try {
      const errBody = await response.json();
      return errBody?.error?.message ?? '';
    } catch {
      return '';
    }
  };

  try {
    let orRes = await completionRequest(FREE_MODELS);
    let usedPaidFallback = false;

    if (!orRes.ok) {
      console.error(`Free models failed (${orRes.status}): ${await upstreamError(orRes)} — falling back to ${PAID_FALLBACK_MODEL}`);
      orRes = await completionRequest([PAID_FALLBACK_MODEL]);
      usedPaidFallback = true;
    }

    if (!orRes.ok) {
      clearTimeout(timeout);
      const upstreamMessage = await upstreamError(orRes);
      console.error(`OpenRouter error ${orRes.status}:`, upstreamMessage);
      if (orRes.status === 429) {
        return res.status(429).json({
          error: 'rate_limited',
          message: 'The AI is handling a lot of chats right now. Please try again in a moment.',
        });
      }
      return res.status(502).json({
        error: 'api_error',
        message: 'The AI service is temporarily unavailable. Please try again later.',
      });
    }
    if (!orRes.body) {
      clearTimeout(timeout);
      return res.status(502).json({ error: 'api_error', message: 'No response from AI service.' });
    }

    // Set SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    let fullResponse = '';
    let modelUsed: string | null = null;
    let streamErrored = false;

    let reader = orRes.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      streamLoop: while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          // Skip blank lines and SSE comments (": OPENROUTER PROCESSING" keep-alives)
          if (!line.startsWith('data: ')) continue;

          const payload = line.slice(6).trim();
          if (payload === '[DONE]') break streamLoop;

          let chunk: {
            model?: string;
            error?: { message?: string };
            choices?: Array<{ delta?: { content?: string } }>;
          };
          try {
            chunk = JSON.parse(payload);
          } catch {
            continue;
          }

          if (chunk.error) {
            console.error(`OpenRouter mid-stream error from ${modelUsed ?? 'unknown model'}:`, chunk.error.message);
            // Nothing reached the visitor yet, so a free-model failure can still be retried on the paid model
            if (!fullResponse && !usedPaidFallback) {
              usedPaidFallback = true;
              reader.cancel().catch(() => {});
              const retry = await completionRequest([PAID_FALLBACK_MODEL]);
              if (retry.ok && retry.body) {
                reader = retry.body.getReader();
                buffer = '';
                modelUsed = null;
                continue streamLoop;
              }
              console.error(`Paid fallback after mid-stream error failed (${retry.status}): ${await upstreamError(retry)}`);
            }
            res.write(`data: ${JSON.stringify({ error: 'api_error', message: 'The AI service hit an error mid-response. Please try again.' })}\n\n`);
            streamErrored = true;
            break streamLoop;
          }

          if (chunk.model) modelUsed = chunk.model;

          // Forward content deltas only; reasoning deltas are never sent to the client
          const text = chunk.choices?.[0]?.delta?.content;
          if (text) {
            fullResponse += text;
            res.write(`data: ${JSON.stringify({ text })}\n\n`);
          }
        }
      }
    } finally {
      reader.cancel().catch(() => {});
    }

    clearTimeout(timeout);

    if (!streamErrored) {
      res.write(`data: ${JSON.stringify({ done: true, conversationId })}\n\n`);
    }
    res.end();

    if (!streamErrored && fullResponse.trim()) {
      // Fire-and-forget: save chat log server-side
      saveChatLog({
        conversation_id: conversationId,
        user_message: userMessage,
        ai_response: fullResponse.trim(),
        message_index: messageIndex,
        session_id: sessionId,
        model_used: modelUsed,
      });
    }
  } catch (err) {
    clearTimeout(timeout);
    const aborted = abortController.signal.aborted;
    const message = aborted
      ? 'The response took too long. Please try a simpler question.'
      : err instanceof Error ? err.message : 'Unknown error';
    if (!aborted) console.error('Error in chat handler:', message);
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ error: aborted ? 'timeout' : 'api_error', message })}\n\n`);
      res.end();
    } else {
      res.status(aborted ? 504 : 500).json({ error: aborted ? 'timeout' : 'api_error', message });
    }
  }
}
