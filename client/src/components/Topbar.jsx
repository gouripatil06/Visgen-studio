import { NavLink, useLocation } from "react-router-dom";

function HexLogo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 2l8.66 5v10L12 22l-8.66-5V7L12 2z"
        stroke="currentColor"
        strokeWidth="1.2"
        className="text-[#7F77DD]"
      />
      <path
        d="M12 7.5l4.33 2.5v5L12 17.5l-4.33-2.5v-5L12 7.5z"
        fill="currentColor"
        className="text-[#5DCAA5]/90"
      />
    </svg>
  );
}

function navClass({ isActive }) {
  const base =
    "rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] border border-transparent";
  if (isActive) {
    return `${base} bg-[rgba(127,119,221,0.25)] border-[rgba(127,119,221,0.4)] text-white`;
  }
  return `${base} text-[rgba(255,255,255,0.55)] hover:text-[rgba(255,255,255,0.88)]`;
}

export function Topbar() {
  const { pathname } = useLocation();
  const brandEnlarged =
    pathname === "/" ||
    pathname === "/create" ||
    pathname === "/gallery" ||
    pathname === "/history";

  return (
    <header className="vg-panel mx-4 mt-3 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-2.5 sm:px-4 md:mx-5">
      <div
        className={`flex min-w-0 items-center ${brandEnlarged ? "gap-3" : "gap-2.5"}`}
      >
        <HexLogo size={brandEnlarged ? 34 : 28} />
        <span
          className={`truncate font-semibold tracking-tight text-[rgba(255,255,255,0.88)] ${
            brandEnlarged ? "text-lg sm:text-xl" : "text-base"
          }`}
        >
          VisGen Studio
        </span>
      </div>
      <nav className="flex items-center justify-center gap-0.5 sm:gap-1">
        <NavLink to="/create" className={navClass}>
          Create
        </NavLink>
        <NavLink to="/gallery" className={navClass}>
          Gallery
        </NavLink>
        <NavLink to="/history" className={navClass}>
          History
        </NavLink>
      </nav>
      <div className="min-w-0" aria-hidden />
    </header>
  );
}
