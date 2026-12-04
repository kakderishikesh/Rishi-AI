import React, { useRef, useState } from "react";
import { Send } from "lucide-react";
import { SITE } from "@/config/site";

interface ChatInputProps {
  onSend: (text: string) => void;
  loading: boolean;
}

const MAX_CHAR_LIMIT = 500;

const ChatInput = ({ onSend, loading }: ChatInputProps) => {
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const resize = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 144) + "px";
  };

  const handleSend = () => {
    const text = input.trim();
    if (!text || loading) return;
    onSend(text);
    setInput("");
    requestAnimationFrame(resize);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex-none px-4 md:px-16 pt-3.5 pb-4">
      <div className="flex items-end gap-3 bg-tour-input border border-tour-line rounded-2xl shadow-(--shadow-float) py-2 pr-2 pl-4 transition-colors focus-within:border-tour-accent">
        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          maxLength={MAX_CHAR_LIMIT}
          placeholder={SITE.inputPlaceholder}
          aria-label="Chat input"
          spellCheck={true}
          onChange={(e) => {
            setInput(e.target.value.slice(0, MAX_CHAR_LIMIT));
            resize();
          }}
          onKeyDown={handleKeyDown}
          className="flex-1 border-none outline-hidden resize-none bg-transparent text-tour-ink placeholder:text-tour-dim text-[15px] leading-6 py-2 max-h-36"
        />
        <span className="font-mono text-[11px] text-tour-dim pb-3">
          {input.length}/{MAX_CHAR_LIMIT}
        </span>
        <button
          type="button"
          onClick={handleSend}
          disabled={loading || !input.trim()}
          aria-label="Send"
          title="Send message"
          className="w-10 h-10 rounded-full bg-tour-accent text-tour-accent-ink flex-none flex items-center justify-center shadow-(--shadow-pop) transition-all hover:-translate-y-0.5 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:translate-y-0"
        >
          <Send className="w-[17px] h-[17px]" />
        </button>
      </div>
    </div>
  );
};

export default ChatInput;
