import { useRef, useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PosterCard } from "@/components/poster-card";
import type { TitleListItem } from "@/lib/titles";
import { cn } from "@/lib/utils";

export function TitleCarousel({ label, titles }: { label: string; titles: TitleListItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      setCanPrev(el.scrollLeft > 4);
      setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", update); ro.disconnect(); };
  }, [titles.length]);

  function scrollBy(dir: 1 | -1) {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir * (el.clientWidth * 0.85), behavior: "smooth" });
  }

  if (titles.length === 0) return null;

  return (
    <section className="group/row relative">
      <div className="flex items-baseline justify-between mb-2 px-1">
        <h2 className="text-sm font-semibold tracking-tight">{label}</h2>
        <span className="text-[10px] mono text-muted-foreground">{titles.length}</span>
      </div>
      <div className="relative">
        <NavBtn dir="left" show={canPrev} onClick={() => scrollBy(-1)} />
        <div
          ref={ref}
          className="flex gap-2 sm:gap-3 overflow-x-auto scroll-smooth snap-x snap-mandatory pb-2 px-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {titles.map((t) => (
            <div key={t.id} className="snap-start">
              <PosterCard title={t} />
            </div>
          ))}
        </div>
        <NavBtn dir="right" show={canNext} onClick={() => scrollBy(1)} />
      </div>
    </section>
  );
}

function NavBtn({ dir, show, onClick }: { dir: "left" | "right"; show: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={dir === "left" ? "Scroll left" : "Scroll right"}
      className={cn(
        "absolute top-0 bottom-6 z-10 w-10 grid place-items-center bg-background/80 backdrop-blur-sm border border-border text-foreground/80 hover:text-foreground hover:bg-background opacity-0 group-hover/row:opacity-100 transition-opacity",
        dir === "left" ? "left-0 rounded-r-md" : "right-0 rounded-l-md",
        !show && "!opacity-0 pointer-events-none",
      )}
    >
      {dir === "left" ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
    </button>
  );
}
