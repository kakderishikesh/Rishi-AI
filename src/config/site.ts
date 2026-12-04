// Everything that identifies whose AI this is lives here.
// Fill these in with your own details. Starter prompts live in src/lib/starterPrompts.ts.
// Leave a link as an empty string to hide it from the sidebar.

export const SITE = {
  /** Your name, shown in the sidebar under the avatar. */
  ownerName: "Your Name",
  /** What visitors see the assistant called, e.g. "Alex-AI". */
  assistantName: "Your AI",
  /** Short label used in the mono micro-labels ("// your-ai"). */
  assistantHandle: "your-ai",
  /** One-line subtitle under the greeting on the empty state. */
  tagline: "Ask me about my experience, skills, or interests.",
  /** Placeholder text inside the chat input. */
  inputPlaceholder: "Ask me anything about me…",
  /** Version tag shown under the greeting and in the sidebar. */
  versionLabel: "v2.0",
  /** Avatar image in /public. Replace public/avatar.svg with your own. */
  avatarUrl: "/avatar.svg",
  /** Footer note in the sidebar. */
  dataNotice: "Conversations may be logged to improve the AI's answers.",

  navLinks: [
    { label: "Blog ↗", href: "https://example.com/blog", icon: "blog" },
    { label: "Projects", href: "https://example.com/projects", icon: "projects" },
    { label: "Contact", href: "https://example.com/contact", icon: "contact" },
  ],
  websiteUrl: "https://example.com",
  socials: {
    github: "https://github.com/your-username",
    linkedin: "https://www.linkedin.com/in/your-profile",
    email: "you@example.com",
  },
} as const;
