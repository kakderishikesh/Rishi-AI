import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { AlertCircle } from "lucide-react";
import { SITE } from "@/config/site";

const AVATAR_URL = SITE.avatarUrl;

const BUBBLE_MAX = 78; // % — final value from design review

export interface Message {
  id: number;
  sender: "user" | "ai" | "error";
  text: string;
  /** HH:MM, captured at message creation; shown in the AI micro-label */
  time?: string;
}

interface ChatMessageProps {
  message: Message;
  /** While true, a blinking accent caret follows the text */
  streaming?: boolean;
}

const ChatMessage = ({ message, streaming }: ChatMessageProps) => {
  const isUser = message.sender === "user";
  const isError = message.sender === "error";

  return (
    <div className={`flex items-end gap-3 animate-fade-in ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <img
          src={AVATAR_URL}
          alt=""
          className="w-8 h-8 rounded-full border border-tour-line flex-none"
        />
      )}
      <div
        style={{ maxWidth: `${BUBBLE_MAX}%` }}
        className={`flex flex-col min-w-0 ${isUser ? "items-end" : ""}`}
      >
        {/* mono micro-label */}
        <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] lowercase text-tour-dim mb-[5px]">
          {isUser ? (
            <span>{"// you"}</span>
          ) : (
            <span>
              <span className="text-tour-accent">{`// ${SITE.assistantHandle}`}</span>
              {message.time ? ` · ${message.time}` : ""}
            </span>
          )}
        </div>

        {isError ? (
          <div className="px-4 py-3 rounded-2xl rounded-bl-[4px] border border-[#d64545]/40 bg-tour-card text-[#d64545] wrap-break-word">
            <div className="flex items-center">
              <AlertCircle className="w-4 h-4 mr-2 flex-none" />
              <span>{message.text}</span>
            </div>
          </div>
        ) : isUser ? (
          /* user: ink bubble */
          <div className="px-4 py-3 rounded-2xl rounded-br-[4px] bg-tour-user-bubble text-tour-user-bubble-ink shadow-(--shadow-soft) wrap-break-word">
            <p className="m-0">{message.text}</p>
          </div>
        ) : (
          /* AI: flat — words sit directly on the page */
          <div className="py-0.5 text-tour-ink wrap-break-word [&_p]:m-0 [&_p+p]:mt-2">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeHighlight]}
              components={{
                a: ({ href, children }) => (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-tour-accent font-semibold underline hover:opacity-80"
                  >
                    {children}
                  </a>
                ),
              }}
            >
              {message.text}
            </ReactMarkdown>
            {streaming && <span className="stream-caret" />}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatMessage;
