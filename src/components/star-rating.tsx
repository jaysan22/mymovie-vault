import { useState, useRef } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function StarRating({
  value,
  onChange,
  size = 20,
  readOnly = false,
}: {
  value: number | null;
  onChange?: (v: number | null) => void;
  size?: number;
  readOnly?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  function calcFromEvent(e: React.MouseEvent, starIndex: number) {
    const target = e.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const half = x < rect.width / 2 ? 0.5 : 1;
    return starIndex + half;
  }

  const display = hover ?? value ?? 0;

  return (
    <div className="inline-flex items-center gap-2">
      <div
        ref={ref}
        className="inline-flex items-center"
        onMouseLeave={() => setHover(null)}
      >
        {[0, 1, 2, 3, 4].map((i) => {
          const filled = Math.min(1, Math.max(0, display - i));
          return (
            <div
              key={i}
              onMouseMove={(e) => !readOnly && setHover(calcFromEvent(e, i))}
              onClick={(e) => {
                if (readOnly) return;
                const v = calcFromEvent(e, i);
                onChange?.(value === v ? null : v);
              }}
              className={cn("relative", !readOnly && "cursor-pointer")}
              style={{ width: size, height: size }}
              aria-label={`${i + 1} stars`}
            >
              <Star
                className="absolute inset-0 text-muted-foreground/30"
                style={{ width: size, height: size }}
                strokeWidth={1.5}
              />
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ width: `${filled * 100}%` }}
              >
                <Star
                  className="text-primary fill-primary"
                  style={{ width: size, height: size }}
                  strokeWidth={1.5}
                />
              </div>
            </div>
          );
        })}
      </div>
      {!readOnly && (
        <span className="text-xs text-muted-foreground mono w-10">
          {display ? display.toFixed(1) : "—"}
        </span>
      )}
    </div>
  );
}
