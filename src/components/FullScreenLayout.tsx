import { ReactNode, useState } from "react";
import Sidebar from "@/components/Sidebar";
import { Menu } from "lucide-react";

interface LayoutProps {
  children: ReactNode;
}

// V3 "everything-sidebar, zero header" layout: one sidebar, no navbar, no
// footer. On desktop the sidebar is always visible; below md it collapses
// and a floating button opens it as an overlay.
export default function FullScreenLayout({ children }: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="h-screen w-full flex bg-tour-bg font-sans text-tour-ink text-[15px] leading-normal overflow-hidden transition-colors duration-300">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Mobile: floating sidebar opener */}
      {!sidebarOpen && (
        <button
          type="button"
          aria-label="Open sidebar"
          onClick={() => setSidebarOpen(true)}
          className="fixed top-3 left-3 z-20 md:hidden w-[38px] h-[38px] rounded-full flex items-center justify-center border border-tour-line bg-tour-card text-tour-mut shadow-xs"
        >
          <Menu size={18} />
        </button>
      )}

      {/* Mobile backdrop: sidebar overlays content instead of pushing it */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Chat column — zero chrome */}
      <div className="flex flex-col flex-1 min-w-0">{children}</div>
    </div>
  );
}
