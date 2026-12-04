# Rishi AI – Intelligent Portfolio Assistant (v2)

**Rishi AI** is a conversational portfolio assistant: visitors, recruiters, and collaborators chat with an AI that answers in first person about the owner's background, projects, and skills. This repository is the complete app — React chat UI **and** the Vercel serverless backend — published as a template. The persona prompt and knowledge base ship as **placeholders**, so you can drop in your own details and deploy your own version.

### 🔗 [Live Demo](https://rishi-ai.vercel.app)

> **v2 (2026):** rebuilt on **OpenRouter chat completions** with a free-first model fallback chain, a version-controlled knowledge base sent in context with every request, and real token-by-token streaming. v1 used OpenAI's Assistants API; its build story is in the blog post [How I Built My Alter Ego in AI](https://medium.com/@rkakde/how-i-built-my-alter-ego-in-artificial-intelligence-8259121a7fc5).

---

## ⚙️ Tech Stack

| Frontend               | Backend / API              | AI                          | Analytics & Storage            |
|------------------------|----------------------------|-----------------------------|--------------------------------|
| React + Vite           | Vercel Serverless Function | OpenRouter chat completions | Supabase (Postgres), optional  |
| TailwindCSS v4         | SSE streaming              | Free-first model fallback   | Per-response model logging     |
| TypeScript             | Moderation + rate limiting | Knowledge base in context   |                                |

---

## 🧩 Repository Structure

```
/src          --> Chat UI (React + Tailwind)
/src/config   --> site.ts: your name, assistant name, links, avatar
/api          --> Vercel serverless API (chat endpoint)
/data         --> The AI's brain: persona prompt + knowledge base (markdown templates)
/public       --> Static assets (avatar, favicon, social preview page)
```

---

## How it works

```
+------------+      +----------------------+      +---------------------------+
|  Frontend  | ---> |  /api/chat (Vercel)  | ---> |  OpenRouter               |
| (React UI) | SSE  |  validation, rate    |      |  1) FREE_MODELS array     |
|  history + | <--- |  limit, moderation,  | <--- |     (falls through)       |
|  conv UUID |      |  logging             | SSE  |  2) paid retry if all     |
+------------+      +----------------------+      |     free models fail      |
                                                  +---------------------------+
```

1. **Stateless conversations**: the frontend holds the visible chat history and sends it (plus a client-generated conversation UUID) with every request. No server-side threads.
2. **Knowledge in context**: `data/persona.md` (persona + rules) and `data/knowledge-base.md` (everything the AI knows) are read at cold start and sent in full as the system message. A personal knowledge base is small, so no RAG or vector store is needed: the model sees everything, every time.
3. **Free-first model fallback**: the request carries OpenRouter's `models` priority array of free models (`google/gemma-4-31b-it:free`, `google/gemma-4-26b-a4b-it:free`). OpenRouter falls through within the request and bills only the model that answers ($0 for free models). If that whole request fails, or a free model errors mid-stream before any text is sent, a second request uses a paid safety net (`google/gemini-3.1-flash-lite`). Edit `FREE_MODELS` and `PAID_FALLBACK_MODEL` in `api/chat.ts` to change models.
4. **Streaming**: OpenRouter's SSE stream is relayed to the browser as `{ text }` events (reasoning deltas and keep-alive comments are filtered out), so replies render token by token.
5. **Guardrails**: input validation (role whitelist, history cap, length limits), in-memory IP rate limiting, OpenAI moderation of the newest message (fail-open), a client-side prompt-injection filter, and a 45-second timeout.
6. **Logging (optional)**: each exchange can be saved to Supabase server-side, including `model_used`, which makes the free-vs-paid fallback rate observable.

### Writing your persona

`data/persona.md` is a short skeleton to build on. Prompts that hold up well with real visitors
usually spell out a few things explicitly:

- **Grounding**: answer only from the knowledge base and admit when something isn't there
- **Scope**: what the AI should decline, and how to redirect
- **Voice**: stay in first person and in one consistent tone, whatever format is requested

---

## 🚀 Make it your own

1. **Identity**: edit `src/config/site.ts` (name, assistant name, tagline, links). Empty links are hidden.
2. **Avatar**: replace `public/avatar.svg` (or point `avatarUrl` at your own image).
3. **Persona**: fill in and expand the `[bracketed]` placeholders in `data/persona.md`.
4. **Knowledge**: write your own `data/knowledge-base.md`. The AI only says what's written there.
5. **Starter prompts**: edit `src/lib/starterPrompts.ts`.
6. **Social previews**: update the titles and image URLs in `index.html` and `public/og.html`, and add your preview image to `public/`.

> ⚠️ If your fork is public, your knowledge base is public too. Keep anything you wouldn't put on your website out of `data/`.

---

## Environment Variables

Copy `.env.example` and fill it in (locally in `.env.local`, in production under Vercel → Settings → Environment Variables).

| Variable | Purpose |
|----------|---------|
| `OPENROUTER_API_KEY` | Chat completions (required) |
| `OPENAI_API_KEY` | Moderation endpoint only (free; fail-open if absent) |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Server-side chat logging (skipped if unset) |
| `CHAT_LOG_TABLE` | Supabase table for logs (default `chat_logs`) |
| `SITE_URL` / `SITE_NAME` | Optional attribution headers sent to OpenRouter |

### Chat log table (optional)

```sql
create table public.chat_logs (
  id                  bigint generated always as identity primary key,
  thread_id           text not null,
  session_id          text,
  message_index       integer not null,
  user_message        text not null,
  ai_response         text not null,
  model_used          text,
  used_starter_prompt boolean not null default false,
  timestamp           timestamptz not null default now()
);

-- Only the server (service-role key) writes; no public access.
alter table public.chat_logs enable row level security;
```

---

## Getting Started

```bash
npm install

# UI only (the /api function is not served by Vite)
npm run dev

# Full stack locally: UI + /api/chat
npx vercel dev
```

Deploy by importing the repo into Vercel (framework preset: Vite) and setting the environment variables above.

---

## Data Policy

Deployments of this app may log user queries and responses for improvement. Inputs are screened with OpenAI's Moderation API and custom guardrails.
