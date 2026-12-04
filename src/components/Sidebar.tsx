import { useTheme } from "next-themes";
import {
  Github,
  Globe,
  LayoutGrid,
  Linkedin,
  Mail,
  Moon,
  PenTool,
  Sun,
} from "lucide-react";

import { SITE } from "@/config/site";

export const SIDEBAR_WIDTH = 200; // px — final value from design review

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const NAV_ICONS = { blog: PenTool, projects: LayoutGrid, contact: Mail } as const;

const navLinks = SITE.navLinks
  .filter((link) => link.href)
  .map((link) => ({ ...link, icon: NAV_ICONS[link.icon] }));

const SOCIAL_LINK_CLASS =
  "w-[34px] h-[34px] rounded-lg flex items-center justify-center text-tour-mut hover:bg-tour-soft hover:text-tour-ink transition-colors";

export default function Sidebar({ isOpen }: SidebarProps) {
  const { theme, setTheme } = useTheme();

  return (
    <aside
      style={{ width: SIDEBAR_WIDTH }}
      className={`fixed md:static top-0 left-0 z-40 h-full flex-none flex flex-col bg-tour-bg border-r border-tour-line px-5 pt-7 pb-[18px] transition-all duration-300 ${
        isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      }`}
    >
      {/* Identity */}
      <div className="flex flex-col items-center gap-1 text-center">
        <img
          src={SITE.avatarUrl}
          alt={`${SITE.ownerName} avatar`}
          className="w-[72px] h-[72px] rounded-full border-2 border-tour-accent mb-2.5"
        />
        <span className="font-extrabold tracking-[-0.02em] text-[16px]">{SITE.ownerName}</span>
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-tour-accent">
          {`// ${SITE.assistantName.toLowerCase()} ${SITE.versionLabel}`}
        </span>
      </div>

      {/* Nav links */}
      <nav className="flex flex-col gap-0.5 mt-7 font-mono text-[11px] font-bold uppercase tracking-[0.14em]">
        {navLinks.map(({ label, href, icon: IconComp }) => (
          <a
            key={label}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 px-3 py-[9px] rounded-lg text-tour-mut hover:bg-tour-soft hover:text-tour-ink hover:translate-x-0.5 hover:underline decoration-tour-accent decoration-[1.5px] underline-offset-4 transition-all"
          >
            <IconComp size={14} /> {label}
          </a>
        ))}
        {SITE.websiteUrl && (
          <a
            href={SITE.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 px-3 py-[9px] rounded-lg text-tour-accent hover:bg-tour-soft hover:translate-x-0.5 hover:underline decoration-tour-accent decoration-[1.5px] underline-offset-4 transition-all"
          >
            <Globe size={14} /> Portfolio Website
          </a>
        )}
      </nav>

      <div className="flex-1" />

      {/* Socials + theme toggle */}
      <div className="flex items-center justify-between px-1">
        <div className="flex gap-0.5">
          {SITE.socials.github && (
            <a href={SITE.socials.github} target="_blank" rel="noopener noreferrer" aria-label="GitHub" className={SOCIAL_LINK_CLASS}>
              <Github size={15} />
            </a>
          )}
          {SITE.socials.linkedin && (
            <a href={SITE.socials.linkedin} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" className={SOCIAL_LINK_CLASS}>
              <Linkedin size={15} />
            </a>
          )}
          {SITE.socials.email && (
            <a href={`mailto:${SITE.socials.email}`} aria-label="Email" className={SOCIAL_LINK_CLASS}>
              <Mail size={15} />
            </a>
          )}
        </div>
        <button
          type="button"
          aria-label="Toggle theme"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="w-[34px] h-[34px] rounded-full flex items-center justify-center border border-tour-line text-tour-mut hover:bg-tour-soft hover:text-tour-ink transition-colors"
        >
          <Sun size={16} className="rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon size={16} className="absolute rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
        </button>
      </div>

      <hr className="border-0 border-t border-tour-line mt-3.5 mb-3" />
      <div className="text-[10.5px] text-tour-dim">
        {SITE.dataNotice}
      </div>
    </aside>
  );
}
