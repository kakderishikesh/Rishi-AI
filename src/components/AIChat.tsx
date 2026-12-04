import { useRef, useEffect, useState } from "react";
import ChatMessage from "./chat/ChatMessage";
import ChatInput from "./chat/ChatInput";
import StarterPrompts from "./chat/StarterPrompts";
import type { Message } from "./chat/ChatMessage";
import { checkInputGuardrails } from "@/lib/checkInputGuardrails";
import { SITE } from "@/config/site";

const AVATAR_URL = SITE.avatarUrl;
const SESSION_KEY = "ai-chat-session-id";

function nowStamp(): string {
  const d = new Date();
  return (
    d.getHours().toString().padStart(2, "0") +
    ":" +
    d.getMinutes().toString().padStart(2, "0")
  );
}

export default function AIChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [typingText, setTypingText] = useState<string>("");
  const conversationIdRef = useRef<string | null>(null);
  const nextIdRef = useRef(1);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sessionStorage.getItem(SESSION_KEY)) {
      sessionStorage.setItem(SESSION_KEY, crypto.randomUUID());
    }
  }, []);

  // keep pinned to bottom as content grows
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typingText, loading]);

  const handleSend = async (text: string) => {
    const userMsg: Message = {
      id: nextIdRef.current++,
      sender: "user",
      text,
      time: nowStamp(),
    };
    setMessages((msgs) => [...msgs, userMsg]);
    setLoading(true);

    // Client-side guardrails (instant, no API call)
    const topicalReply = checkInputGuardrails(text);
    if (topicalReply) {
      setMessages((msgs) => [
        ...msgs,
        { id: nextIdRef.current++, sender: "ai", text: topicalReply, time: nowStamp() },
      ]);
      setLoading(false);
      return;
    }

    if (!conversationIdRef.current) {
      conversationIdRef.current = crypto.randomUUID();
    }

    // Stateless backend: send the visible history (user + AI turns) each request
    const history = [
      ...messages
        .filter((m) => m.sender !== "error")
        .map((m) => ({
          role: m.sender === "user" ? ("user" as const) : ("assistant" as const),
          content: m.text,
        })),
      { role: "user" as const, content: text },
    ];

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history,
          conversation_id: conversationIdRef.current,
          session_id: sessionStorage.getItem(SESSION_KEY),
          message_index: messages.length + 1,
        }),
      });

      const contentType = response.headers.get("content-type") || "";

      // Non-OK response that isn't JSON (e.g., 404 HTML page) = network/server error
      if (!response.ok && !contentType.includes("application/json")) {
        throw new Error(`Server returned ${response.status}`);
      }

      // JSON response = moderation flag, rate limit, validation, or pre-stream error
      if (contentType.includes("application/json")) {
        const data = await response.json();
        const sender = data.error === "flagged" ? "ai" : "error";
        setMessages((msgs) => [
          ...msgs,
          {
            id: nextIdRef.current++,
            sender,
            text: data.message || "Error getting response from AI.",
          },
        ]);
        setLoading(false);
        return;
      }

      // SSE stream response — tokens render live through typingText
      if (!response.body) throw new Error("No response body");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;

          try {
            const payload = JSON.parse(line.slice(6));

            if (payload.error) {
              setTypingText("");
              setMessages((msgs) => [
                ...msgs,
                {
                  id: nextIdRef.current++,
                  sender: "error",
                  text: payload.message || payload.error,
                },
              ]);
              setLoading(false);
              return;
            }

            if (payload.done) {
              break;
            }

            if (payload.text) {
              accumulated += payload.text;
              setTypingText(accumulated);
            }
          } catch {
            // Skip malformed JSON lines
          }
        }
      }

      const finalText = accumulated.trim();
      if (finalText) {
        setMessages((msgs) => [
          ...msgs,
          { id: nextIdRef.current++, sender: "ai", text: finalText, time: nowStamp() },
        ]);
      }
      setTypingText("");

      // Chat logging is handled server-side in api/chat.ts
    } catch {
      setTypingText("");
      setMessages((msgs) => [
        ...msgs,
        {
          id: nextIdRef.current++,
          sender: "error",
          text: "Error getting response from AI. Please try again!",
        },
      ]);
    }

    setLoading(false);
  };

  const empty = messages.length === 0;
  const busy = loading || !!typingText;

  return (
    <>
      {empty ? (
        /* Empty state: hero with warm glow painted BEHIND the content */
        <div className="relative flex-1 min-h-0 flex flex-col items-center justify-center gap-3.5 px-4 md:px-16 overflow-hidden animate-fade-in">
          <div className="hero-glow" aria-hidden="true" />
          <img
            src={AVATAR_URL}
            alt=""
            style={{
              boxShadow:
                "0 0 0 6px color-mix(in oklab, var(--tour-accent) 14%, transparent), var(--shadow-pop)",
            }}
            className="relative z-1 w-16 h-16 rounded-full border-2 border-tour-accent mb-1"
          />
          <span className="relative z-1 font-extrabold tracking-tight text-[30px] md:text-[40px]">
            Hi 👋 I'm {SITE.assistantName}.
          </span>
          <span className="relative z-1 text-tour-mut text-[16px] md:text-[17px] -mt-1.5 text-center">
            {SITE.tagline}
          </span>
          <span className="relative z-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-tour-accent mt-0.5">
            {`// ${SITE.assistantName.toLowerCase()} ${SITE.versionLabel}`}
          </span>
          <div className="relative z-1">
            <StarterPrompts onPromptClick={handleSend} loading={busy} />
          </div>
        </div>
      ) : (
        /* Messages sit directly on the page background — no card */
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div className="top-scrim" aria-hidden="true" />
          <div
            ref={scrollRef}
            className="flex-1 min-h-0 overflow-y-auto scrollbar-thin"
            role="log"
            aria-live="polite"
            aria-label="Chat messages"
          >
          <div className="flex flex-col gap-[18px] px-4 md:px-16 pt-7 pb-3 min-h-full justify-end">
            {messages.map((message) => (
              <ChatMessage key={message.id} message={message} />
            ))}

            {/* Streaming reply — live tokens with blinking caret */}
            {typingText && (
              <ChatMessage
                key="typing"
                message={{ id: -1, sender: "ai", text: typingText, time: nowStamp() }}
                streaming
              />
            )}

            {/* Thinking — three bouncing accent dots before the first token */}
            {loading && !typingText && (
              <div className="flex items-end gap-3 justify-start animate-fade-in">
                <img
                  src={AVATAR_URL}
                  alt=""
                  className="w-8 h-8 rounded-full border border-tour-line flex-none"
                />
                <div className="flex flex-col min-w-0">
                  <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] lowercase text-tour-dim mb-[5px]">
                    <span className="text-tour-accent">{`// ${SITE.assistantHandle}`}</span>
                  </div>
                  <span className="typing-dots"><i /><i /><i /></span>
                </div>
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      <ChatInput onSend={handleSend} loading={busy} />
    </>
  );
}
