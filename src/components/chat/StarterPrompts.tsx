import { STARTER_PROMPTS } from "@/lib/starterPrompts";

interface StarterPromptsProps {
  onPromptClick: (prompt: string) => void;
  loading: boolean;
}

// Starter chips for the empty state — pill buttons that wrap and center.
const StarterPrompts = ({ onPromptClick, loading }: StarterPromptsProps) => {
  return (
    <div className="flex flex-wrap gap-2.5 justify-center mt-[18px] max-w-[720px]">
      {STARTER_PROMPTS.map((prompt, idx) => (
        <button
          key={idx}
          type="button"
          tabIndex={0}
          aria-label={`Starter prompt: ${prompt}`}
          disabled={loading}
          onClick={() => onPromptClick(prompt)}
          className="inline-flex items-center px-3.5 py-2 border border-tour-line rounded-full bg-tour-card text-tour-ink text-[13px] font-medium cursor-pointer transition-all hover:border-tour-accent hover:-translate-y-0.5 hover:shadow-[0_4px_12px_rgba(31,27,22,0.08)]"
        >
          {prompt}
        </button>
      ))}
    </div>
  );
};

export default StarterPrompts;
