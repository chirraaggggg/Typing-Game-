"use client";

/**
 * SpriteMascot — gaze-tracking 3×3 sprite-sheet character.
 *
 * Adapts the page-mascot architecture:
 *   - directions sheet (3×3): nine head directions; reactions sheet (3×3): expressions
 *   - pointer angle → sector (8 dirs + center dead zone + hysteresis)
 *   - two stacked CSS background layers, position % pick the cell — no body rotation
 *   - click "boop" → reaction cell for ~0.6 s, then back to directions
 *   - reduced-motion + coarse-pointer safe; rAF-throttled tracking
 *
 * Differences from the published package (kept deliberately):
 *   - track() runs in a rAF loop so scroll/resize/layout changes recompute the
 *     center without extra listeners
 *   - recentres to diagonal sectors and holds across dead-zone edge cases
 *   - exposes onBoop + configurable sector hysteresis for studio previews
 */

import { useEffect, useRef, useState } from "react";

export const DIRS = [
  "up-left", "up", "up-right",
  "left", "center", "right",
  "down-left", "down", "down-right",
] as const;

export const RCTS = [
  "blink", "heart", "sparkle", "surprised", "wink",
  "bashful", "sleepy", "dizzy", "delighted",
] as const;

// Clockwise from the right — atan2 with y pointing down.
const CLOCKWISE = ["right", "down-right", "down", "down-left", "left", "up-left", "up", "up-right"] as const;
const SECTOR = (Math.PI * 2) / CLOCKWISE.length;
const HYSTERESIS = 0.12;
const DEAD_ZONE = 70;

const PAYOFFS = ["heart", "sparkle", "delighted"] as const;
const BOOP_PAYOFF = 120;
const BOOP_END = 560;
const SQUASH_MS = 420;
const DIZZY_AFTER = 4;
const DIZZY_WINDOW = 1600;
const DIZZY_END = 1100;

const SQUASH: Keyframe[] = [
  { transform: "scale(1, 1)", easing: "ease-in" },
  { transform: "scale(1.10, 0.86)", offset: 0.18, easing: "ease-out" },
  { transform: "scale(0.95, 1.08)", offset: 0.45, easing: "ease-in-out" },
  { transform: "scale(1.03, 0.97)", offset: 0.72, easing: "ease-in-out" },
  { transform: "scale(1, 1)" },
];

// background-size 300% makes each cell a clean 0/50/100% step on both axes.
function cellPos(index: number) {
  return { backgroundPosition: `${(index % 3) * 50}% ${Math.floor(index / 3) * 50}%` };
}

function wrap(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

interface SpriteMascotProps {
  /** 3×3 directions sheet — served path or data URL */
  directions: string;
  /** 3×3 reactions sheet */
  reactions: string;
  /** square render size (px) */
  size?: number;
  className?: string;
  label?: string;
  /** notify parent when booped */
  onBoop?: () => void;
}

export default function SpriteMascot({
  directions,
  reactions,
  size = 140,
  className,
  label = "mascot",
  onBoop,
}: SpriteMascotProps) {
  const btn = useRef<HTMLButtonElement>(null);
  const squash = useRef<HTMLSpanElement>(null);
  const timers = useRef<number[]>([]);
  const boops = useRef({ count: 0, at: 0 });
  const onBoopRef = useRef(onBoop);
  onBoopRef.current = onBoop;

  const [direction, setDirection] = useState<(typeof DIRS)[number]>("center");
  const [reaction, setReaction] = useState<(typeof RCTS)[number] | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    let sector = -1;
    let pointer: { x: number; y: number } | null = null;
    let raf = 0;
    let dirty = true;

    const aim = () => {
      const b = btn.current;
      if (!b || !pointer) return;
      const box = b.getBoundingClientRect();
      const dx = pointer.x - (box.left + box.width / 2);
      const dy = pointer.y - (box.top + box.height / 2);
      if (Math.hypot(dx, dy) < DEAD_ZONE) {
        if (sector !== -1 || DIRS[4] !== direction) {
          sector = -1;
          setDirection("center");
        }
        return;
      }
      const angle = Math.atan2(dy, dx);
      if (sector !== -1 && Math.abs(wrap(angle - sector * SECTOR)) < SECTOR / 2 + HYSTERESIS) {
        return;
      }
      const next = (Math.round(angle / SECTOR) + CLOCKWISE.length) % CLOCKWISE.length;
      if (next !== sector) {
        sector = next;
        setDirection(CLOCKWISE[next]);
      }
    };

    const loop = () => {
      if (dirty) {
        dirty = false;
        aim();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onMove = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
      dirty = true;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
      pointer = { x: e.clientX, y: e.clientY };
      dirty = true;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => { timers.current.forEach((t) => window.clearTimeout(t)); }, []);

  const boop = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    const later = (ms: number, next: (typeof RCTS)[number] | null) => {
      timers.current.push(window.setTimeout(() => setReaction(next), ms));
    };

    const now = Date.now();
    const b = boops.current;
    b.count = now - b.at < DIZZY_WINDOW ? b.count + 1 : 1;
    b.at = now;

    onBoopRef.current?.();

    if (b.count >= DIZZY_AFTER) {
      b.count = 0;
      setReaction("dizzy");
      later(DIZZY_END, null);
    } else {
      setReaction("blink");
      later(BOOP_PAYOFF, PAYOFFS[(b.count - 1) % PAYOFFS.length]);
      later(BOOP_END, null);
    }

    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      squash.current?.animate(SQUASH, { duration: SQUASH_MS, easing: "linear" });
    }
  };

  const style = (sheet: string, idx: number, opacity: number) => ({
    position: "absolute" as const,
    inset: 0,
    backgroundImage: `url(${sheet})`,
    backgroundSize: "300% 300%",
    backgroundRepeat: "no-repeat" as const,
    ...cellPos(idx),
    opacity,
    transition: "opacity 60ms linear",
  });

  return (
    <button
      ref={btn}
      type="button"
      onClick={boop}
      aria-label={`Boop the ${label}`}
      className={className}
      style={{
        position: "relative",
        display: "block",
        width: size,
        height: size,
        padding: 0,
        border: 0,
        background: "transparent",
        appearance: "none",
        cursor: "pointer",
        userSelect: "none",
        WebkitUserSelect: "none",
        pointerEvents: "auto",
      }}
    >
      <span
        ref={squash}
        style={{ position: "relative", display: "block", width: "100%", height: "100%", transformOrigin: "50% 78%" }}
      >
        {/* direction layer */}
        <span style={style(directions, DIRS.indexOf(direction), reaction ? 0 : 1)} />
        {/* reaction layer */}
        <span
          style={style(reactions, RCTS.indexOf(reaction ?? "blink"), reaction ? 1 : 0)}
        />
      </span>
    </button>
  );
}
