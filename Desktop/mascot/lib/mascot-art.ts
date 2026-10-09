/**
 * MiniMascot art engine v2 — detailed chibi character rendering.
 *
 * Each sprite cell is drawn from layered vector primitives with:
 *   - species-specific anatomy (silhouette, ears, tail, paws, markings)
 *   - dimensional shading: base colour + underside shade + rim highlight
 *   - large solid eyes with two highlights; eyelids for sleepy/blink/wink
 *   - muzzle, nose or beak, cheeks, whiskers per species
 *   - `gaze`: the whole head tilts + shifts toward the look direction while the
 *     body stays fixed, so the 9 direction cells align perfectly (sheet-ready)
 *   - `reaction`: blink/heart/sparkle/wink/dizzy/etc. drawn over the same face
 *   - six art styles via post-processing filters and stroke treatment
 *
 * Every cell uses the same 100×110 viewBox drawn at identical framing, so the
 * 3×3 composer gets pixel-perfect alignment by construction.
 */

import type { ArtStyle } from "./mascot-svg";

export type SpeciesV2 =
  | "fox" | "cat" | "frog" | "bunny" | "bear"
  | "bird" | "owl" | "robot" | "panda" | "ghost";

export type Gaze =
  | "up-left" | "up" | "up-right"
  | "left" | "center" | "right"
  | "down-left" | "down" | "down-right";

export type Reaction =
  | "blink" | "heart" | "sparkle" | "surprised" | "wink"
  | "bashful" | "sleepy" | "dizzy" | "delighted";

export const GAZES: Gaze[] = [
  "up-left", "up", "up-right",
  "left", "center", "right",
  "down-left", "down", "down-right",
];

export const REACTIONS: Reaction[] = [
  "blink", "heart", "sparkle", "surprised", "wink",
  "bashful", "sleepy", "dizzy", "delighted",
];

export interface DrawParams {
  species: SpeciesV2;
  primary: string;
  secondary: string;
  accent?: string;
  gaze: Gaze;
  reaction: Reaction | null;
  artStyle?: ArtStyle;
  accessory?: "none" | "hat" | "star" | "bow" | "glasses" | "scarf" | "crown";
}

/* ---------------------------- geometry ----------------------------- */

const GAZE_OFF: Record<Gaze, [number, number]> = {
  "up-left": [-3, -3], up: [0, -4], "up-right": [3, -3],
  left: [-4, 0], center: [0, 0], right: [4, 0],
  "down-left": [-3, 3], down: [0, 4], "down-right": [3, 3],
};

function gazeOff(g: Gaze): [number, number] {
  return GAZE_OFF[g] ?? [0, 0];
}

const EYE_X = 20;   // |dx| from face centre
const EYE_Y = 47;

const OUTLINE = "#2a2321";

/* ---------------------------- colour utils ------------------------- */

function clamp255(v: number): number {
  return Math.round(Math.min(255, Math.max(0, v)));
}

function shift(hex: string, amt: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h;
  const n = parseInt(full, 16);
  const r = clamp255(((n >> 16) & 255) + amt * 255);
  const g = clamp255(((n >> 8) & 255) + amt * 255);
  const b = clamp255((n & 255) + amt * 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** [base, darkShade, lightHighlight] */
function trio(hex: string): [string, string, string] {
  return [hex, shift(hex, -0.14), shift(hex, 0.2)];
}

/* ---------------------------- style filters ------------------------ */

function styleFilterDefs(style: ArtStyle): { defs: string; groupAttrs: string } {
  switch (style) {
    case "ink":
      return {
        defs: `<filter id="st-ink"><feColorMatrix type="saturate" values="0"/></filter>`,
        groupAttrs: `filter="url(#st-ink)"`,
      };
    case "sketch":
      return {
        defs: `<filter id="st-sketch">
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="7" result="n"/>
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.4"/>
          <feColorMatrix type="saturate" values="0.15"/>
          <feComponentTransfer><feFuncR type="linear" slope="0.6" intercept="0.18"/><feFuncG type="linear" slope="0.6" intercept="0.18"/><feFuncB type="linear" slope="0.6" intercept="0.18"/></feComponentTransfer>
        </filter>`,
        groupAttrs: `filter="url(#st-sketch)"`,
      };
    case "riso":
      return {
        defs: `<filter id="st-riso"><feColorMatrix type="saturate" values="1.6"/></filter>`,
        groupAttrs: `filter="url(#st-riso)" opacity="0.93"`,
      };
    case "paper":
      return {
        defs: `<filter id="st-paper">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 0.05" seed="4" numOctaves="1" result="w"/>
          <feDisplacementMap in="SourceGraphic" in2="w" scale="1.3"/>
        </filter>`,
        groupAttrs: `filter="url(#st-paper)"`,
      };
    case "pixel":
      return { defs: "", groupAttrs: `shape-rendering="crispEdges"` };
    default:
      // colour: soft 3-D lighting — ambient + one key shade + rim highlight
      // premultiplied so flat vector art reads as a polished object, not a sticker.
      return {
        defs: `<filter id="st-3d" x="0" y="0" width="100" height="100">
          <feGaussianBlur in="SourceAlpha" stdDeviation="1.6" result="sa"/>
          <feOffset in="sa" dx="0" dy="2.4" result="off"/>
          <feComponentTransfer in="off" result="ds">
            <feFuncA type="linear" slope="0.35"/>
          </feComponentTransfer>
          <feFlood flood-color="#000000" result="c"/>
          <feComposite in="c" in2="ds" operator="in" result="ds2"/>
          <feOffset in="sa" dx="0" dy="-3.4" result="oh"/>
          <feComposite in="oh" in2="sa" operator="out" result="rim"/>
          <feFlood flood-color="#ffffff" flood-opacity="0.5" result="rc"/>
          <feComposite in="rc" in2="rim" operator="in" result="rf"/>
          <feMerge>
            <feMergeNode in="SourceGraphic"/>
            <feMergeNode in="ds2"/>
            <feMergeNode in="rf"/>
          </feMerge>
        </filter>`,
        groupAttrs: `filter="url(#st-3d)"`,
      };
  }
}

/* ---------------------------- bodies ------------------------------- */
/* All bodies occupy roughly y=78..110 and are identical for every gaze. */

function foxBody(primary: string, dark: string, light: string): string {
  return `
    <path d="M14 110 q1 -21 11 -28 l17 -6 q8 -3 16 0 l17 6 q10 7 11 28 z" fill="${primary}"/>
    <path d="M27 110 q2 -17 12 -22 l22 0 q10 5 12 22 z" fill="${light}"/>
    <path d="M14 110 q3 -24 14 -32 q-2 7 2 11 q-9 3 -9 21 z" fill="${dark}" opacity=".5"/>
    <path d="M86 110 q-3 -24 -14 -32 q2 7 -2 11 q9 3 9 21 z" fill="${dark}" opacity=".5"/>
    <path d="M8 84 q-8 0 -7 8 q7 2 12 -4 q1 -3 -5 -4 z" fill="${primary}"/>
    <path d="M92 84 q8 0 7 8 q-7 2 -12 -4 q-1 -3 5 -4 z" fill="${primary}"/>
    <path d="M4 90 q1 5 8 4 M96 90 q-1 5 -8 4" stroke="${dark}" stroke-width="1.3" fill="none" opacity=".6"/>`;
}

function catBody(primary: string, dark: string, light: string): string {
  return `
    <path d="M16 110 q0 -20 11 -27 l46 0 q11 7 11 27 z" fill="${primary}"/>
    <path d="M28 110 q2 -15 12 -20 l20 0 q10 5 12 20 z" fill="${light}"/>
    <path d="M16 88 q-12 -3 -15 5 q-2 8 9 9 q9 1 12 -7 z" fill="${primary}"/>
    <path d="M84 88 q12 -3 15 5 q2 8 -9 9 q-9 1 -12 -7 z" fill="${primary}"/>
    <path d="M5 84 q-5 -6 1 -10 q4 0 6 5 l10 3 q-9 3 -17 2 z" fill="${dark}" opacity=".7"/>
    <path d="M95 84 q5 -6 -1 -10 q-4 0 -6 5 l-10 3 q9 3 17 2 z" fill="${dark}" opacity=".7"/>
    <circle cx="50" cy="102" r="2.2" fill="${dark}"/>`;
}

function frogBody(primary: string, dark: string, light: string): string {
  return `
    <path d="M20 110 q-4 -22 8 -28 q10 -4 22 -4 q12 0 22 4 q12 6 8 28 z" fill="${primary}"/>
    <path d="M28 110 q2 -17 13 -20 l18 0 q11 3 13 20 z" fill="${light}"/>
    <path d="M10 100 q-7 0 -7 5 q0 5 8 4 q3 0 3 -4 z" fill="${dark}"/>
    <path d="M90 100 q7 0 7 5 q0 5 -8 4 q-3 0 -3 -4 z" fill="${dark}"/>
    <path d="M24 96 q-3 6 2 9 M76 96 q3 6 -2 9" stroke="${dark}" stroke-width="1.4" fill="none" opacity=".5" stroke-linecap="round"/>`;
}

function bunnyBody(primary: string, dark: string, light: string): string {
  return `
    <path d="M22 110 q-1 -22 10 -28 q9 -4 18 -4 q9 0 18 4 q11 6 10 28 z" fill="${primary}"/>
    <path d="M30 110 q2 -16 12 -20 l16 0 q10 4 12 20 z" fill="${light}"/>
    <circle cx="12" cy="103" r="5" fill="${dark}"/>
    <circle cx="88" cy="103" r="5" fill="${dark}"/>
    <circle cx="12" cy="103" r="5" fill="${light}" opacity=".35"/>`;
}

function bearBody(primary: string, dark: string, light: string): string {
  return `
    <path d="M17 110 q0 -24 12 -31 q10 -4 21 -4 q11 0 21 4 q12 7 12 31 z" fill="${primary}"/>
    <path d="M28 110 q2 -18 13 -22 l18 0 q11 4 13 22 z" fill="${light}"/>
    <circle cx="10" cy="97" r="8" fill="${primary}"/>
    <circle cx="10" cy="97" r="4.4" fill="${light}"/>
    <circle cx="90" cy="97" r="8" fill="${primary}"/>
    <circle cx="90" cy="97" r="4.4" fill="${light}"/>
    <path d="M30 92 q6 4 12 3 M70 92 q-6 4 -12 3" stroke="${dark}" stroke-width="1.4" fill="none" opacity=".45" stroke-linecap="round"/>`;
}

function birdBody(primary: string, dark: string, light: string): string {
  return `
    <path d="M25 110 q-3 -24 9 -30 q8 -4 16 -4 q8 0 16 4 q12 6 9 30 z" fill="${primary}"/>
    <path d="M33 110 q3 -19 10 -22 l14 0 q7 3 10 22 z" fill="${light}"/>
    <path d="M70 88 q10 2 9 9 q-8 2 -13 -5 z" fill="${primary}"/>
    <path d="M70 88 q10 2 9 9 l1 3 q2 2 -1 3 q-3 1 -4 -2 z" fill="${dark}"/>
    <path d="M62 66 q14 -3 17 4 q2 6 -7 8 q-10 1 -14 -5 z" fill="${primary}"/>`;
}

function owlBody(primary: string, dark: string, light: string): string {
  return `
    <path d="M18 110 q-3 -27 12 -34 q9 -4 20 -4 q11 0 20 4 q15 7 12 34 z" fill="${primary}"/>
    <path d="M27 110 q3 -21 14 -25 l18 0 q11 4 14 25 z" fill="${light}"/>
    <g stroke="${dark}" stroke-width="1.5" fill="none" opacity=".45" stroke-linecap="round">
      <path d="M38 92 q4 3 8 0 M56 92 q-4 3 -8 0 M47 90 q3 2 6 0"/>
    </g>
    <path d="M12 98 q-6 2 -5 7 q7 0 9 -6 z" fill="${dark}"/>
    <path d="M88 98 q6 2 5 7 q-7 0 -9 -6 z" fill="${dark}"/>`;
}

function robotBody(primary: string, dark: string, light: string): string {
  return `
    <rect x="17" y="82" width="66" height="28" rx="9" fill="${primary}"/>
    <rect x="25" y="91" width="50" height="12" rx="5" fill="${light}"/>
    <rect x="7" y="86" width="12" height="20" rx="5" fill="${dark}"/>
    <rect x="81" y="86" width="12" height="20" rx="5" fill="${dark}"/>
    <circle cx="13" cy="96" r="2" fill="${light}" opacity=".7"/>
    <circle cx="87" cy="96" r="2" fill="${light}" opacity=".7"/>
    <rect x="42" y="77" width="16" height="7" rx="3" fill="${dark}"/>`;
}

function pandaBody(_p: string, dark: string, light: string): string {
  return `
    <path d="M17 110 q0 -24 12 -31 q10 -4 21 -4 q11 0 21 4 q12 7 12 31 z" fill="${light}"/>
    <path d="M17 110 q0 -24 12 -31 q-3 15 4 21 q-4 4 -4 10 q-5 1 -8 4 z" fill="${OUTLINE}" opacity=".92"/>
    <path d="M83 110 q0 -24 -12 -31 q3 15 -4 21 q4 4 4 10 q5 1 8 4 z" fill="${OUTLINE}" opacity=".92"/>
    <circle cx="10" cy="97" r="8" fill="${OUTLINE}"/>
    <circle cx="10" cy="97" r="4" fill="${light}"/>
    <circle cx="90" cy="97" r="8" fill="${OUTLINE}"/>
    <circle cx="90" cy="97" r="4" fill="${light}"/>
    <path d="M33 98 q6 4 12 3 M67 98 q-6 4 -12 3" stroke="${dark}" stroke-width="1.4" fill="none" opacity=".4" stroke-linecap="round"/>`;
}

function ghostBody(primary: string, dark: string, light: string): string {
  return `
    <path d="M22 108 q-2 -27 28 -27 q30 0 28 27 l0 4 q-5 4 -10 0 q-5 -5 -10 0 q-5 5 -10 0 q-5 -5 -10 0 q-5 4 -10 0 q-4 -3 -6 -4 z" fill="${primary}" opacity=".97"/>
    <path d="M30 104 q4 -19 20 -19 q16 0 20 19 q-7 3 -12 -1 q-5 -4 -9 0 q-7 5 -19 1 z" fill="${light}" opacity=".5"/>
    <path d="M14 100 q-4 3 -2 7 q5 -1 6 -6 z" fill="${primary}" opacity=".75"/>
    <path d="M86 100 q4 3 2 7 q-5 -1 -6 -6 z" fill="${primary}" opacity=".75"/>`;
}

function bodyFor(species: SpeciesV2, primary: string, dark: string, light: string): string {
  switch (species) {
    case "fox": return foxBody(primary, dark, light);
    case "cat": return catBody(primary, dark, light);
    case "frog": return frogBody(primary, dark, light);
    case "bunny": return bunnyBody(primary, dark, light);
    case "bear": return bearBody(primary, dark, light);
    case "bird": return birdBody(primary, dark, light);
    case "owl": return owlBody(primary, dark, light);
    case "robot": return robotBody(primary, dark, light);
    case "panda": return pandaBody(primary, dark, light);
    case "ghost": return ghostBody(primary, dark, light);
  }
}

function dropShadow(): string {
  return `
    <ellipse cx="50" cy="118" rx="42" ry="5.5" fill="#000" opacity="0.18"/>`;
}

/* ---------------------------- heads -------------------------------- */
/* Head base occupies approx x=12..88, y=4..76. tilt rotates toward gaze,
   skeleton shift moves head centre slightly in gaze direction.         */

function foxHead(gaze: Gaze, primary: string, dark: string, light: string): string {
  const [gx, gy] = gazeOff(gaze);
  const tilt = gx * 2.4 + (gy > 0 ? gx : 0);
  const sk = gx * 1.6;
  const sy = gy * 1.2;
  return `
  <g transform="translate(${sk.toFixed(2)} ${sy.toFixed(2)}) rotate(${tilt.toFixed(2)} 50 40)">
    <path d="M${27 + gx * 0.2} ${18 + gy * 0.2} L${23 - 2} 4 q-1 -5 5 -3 L${40} ${20} z" fill="${primary}" transform="rotate(-14 ${28} 16)"/>
    <path d="M${31} ${15 + gy * 0.2} L${28} 7 q${-1} -3 3 -2 L${37} ${17} z" fill="${dark}" transform="rotate(-14 28 16)"/>
    <path d="M${73 - gx * 0.2} ${18 + gy * 0.2} L${75 + 2} 4 q1 -5 -5 -3 L${60} ${20} z" fill="${primary}" transform="rotate(14 72 16)"/>
    <path d="M${69} ${15 + gy * 0.2} L${72} 7 q1 -3 -3 -2 L${63} ${17} z" fill="${dark}" transform="rotate(14 72 16)"/>
    <path d="M50 16 q-20 -3 -29 11 q-9 13 -9 26 q0 24 38 28 q38 -4 38 -28 q0 -13 -9 -26 q-9 -14 -29 -11 z" fill="${primary}"/>
    <path d="M23 47 q-1 16 9 17 q-4 -10 0 -18 z" fill="${dark}" opacity=".45"/>
    <path d="M77 47 q1 16 -9 17 q4 -10 0 -18 z" fill="${dark}" opacity=".45"/>
    <path d="M38 64 q-7 1 -6 6 q7 2 10 -3 z" fill="${light}"/>
    <path d="M62 64 q7 1 6 6 q-7 2 -10 -3 z" fill="${light}"/>
    <ellipse cx="${50 + gx * 0.45}" cy="${60 + gy * 0.5}" rx="10.5" ry="7" fill="${light}"/>
    <path transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${56 + gy * 0.5})" d="M${(46.4 + gx * 0.45).toFixed(1)} ${(54.5 + gy * 0.5).toFixed(1)} q3.6 2.4 7.2 0 q-3.6 3.4 -7.2 0 z" fill="${OUTLINE}"/>
    <path transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${56 + gy * 0.5})" d="M${(50 + gx * 0.45).toFixed(1)} ${(57 + gy * 0.5).toFixed(1)} q0 ${4.2} ${gx * 0.55} ${4.8}" stroke="${OUTLINE}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M29 46 l8 2.5 M71 46 l-8 2.5" stroke="${OUTLINE}" stroke-width="1.1" opacity=".5" stroke-linecap="round"/>
  </g>`;
}

function catHead(gaze: Gaze, primary: string, dark: string, light: string): string {
  const [gx, gy] = gazeOff(gaze);
  const tilt = gx * 2.2;
  const sk = gx * 1.6;
  const sy = gy * 1.2;
  return `
  <g transform="translate(${sk.toFixed(2)} ${sy.toFixed(2)}) rotate(${tilt.toFixed(2)} 50 40)">
    <path d="M20 27 L${24} 6 q1 -5 6 -2 L${42} ${20 + gy * 0.2} z" fill="${primary}" transform="rotate(-9 28 18)"/>
    <path d="M27 21 L${29} 10 q0 -3 3 -1 L${38} ${19} z" fill="${dark}" transform="rotate(-9 28 18)"/>
    <path d="M80 27 L${76} 6 q-1 -5 -6 -2 L${58} ${20 + gy * 0.2} z" fill="${primary}" transform="rotate(9 72 18)"/>
    <path d="M73 21 L${71} 10 q0 -3 -3 -1 L${62} ${19} z" fill="${dark}" transform="rotate(9 72 18)"/>
    <path d="M50 15 q-19 -3 -28 10 q-8 12 -8 25 q0 23 36 27 q36 -4 36 -27 q0 -13 -8 -25 q-9 -13 -28 -10 z" fill="${primary}"/>
    <path d="M25 46 q-1 15 9 16 q-4 -10 0 -18 z" fill="${dark}" opacity=".45"/>
    <path d="M75 46 q1 15 -9 16 q4 -10 0 -18 z" fill="${dark}" opacity=".45"/>
    <g stroke="${OUTLINE}" stroke-width="1" opacity=".4" stroke-linecap="round">
      <path d="M24 50 l-10 -2 M25 54 l-10 2 M76 50 l10 -2 M75 54 l10 2"/>
    </g>
    <ellipse cx="${50 + gx * 0.45}" cy="${57 + gy * 0.5}" rx="9.5" ry="6.5" fill="${light}"/>
    <path transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${54 + gy * 0.5})" d="M${(46.6 + gx * 0.45).toFixed(1)} ${(52.6 + gy * 0.5).toFixed(1)} q${(3.4 + 0).toFixed(1)} 2.2 6.8 0 q-3.4 3.2 -6.8 0 z" fill="${OUTLINE}"/>
    <path transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${54 + gy * 0.5})" d="M${(50 + gx * 0.45).toFixed(1)} ${(54.8 + gy * 0.5).toFixed(1)} q0 ${3.8 + gx * 0.3} ${gx * 0.55} ${4.2}" stroke="${OUTLINE}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
  </g>`;
}

function frogHead(gaze: Gaze, primary: string, dark: string, light: string, accent: string): string {
  const [gx, gy] = gazeOff(gaze);
  const tilt = gx * 2.2;
  return `
  <g transform="translate(${(gx * 1.6).toFixed(2)} ${(gy * 1.2).toFixed(2)}) rotate(${tilt.toFixed(2)} 50 44)">
    <path d="M26 34 q-9 -11 -3 -19 q6 -7 13 1 q5 6 5 14 z" fill="${primary}"/>
    <path d="M29 32 q-6 -8 -2 -13 q4 -4 8 2 q3 5 3 10 z" fill="${dark}" opacity=".7"/>
    <path d="M74 34 q9 -11 3 -19 q-6 -7 -13 1 q-5 6 -5 14 z" fill="${primary}"/>
    <path d="M71 32 q6 -8 2 -13 q-4 -4 -8 2 q-3 5 -3 10 z" fill="${dark}" opacity=".7"/>
    <path d="M50 18 q-25 0 -33 20 q-7 20 7 32 q10 8 26 8 q16 0 26 -8 q14 -12 7 -32 q-8 -20 -33 -20 z" fill="${primary}"/>
    <path d="M24 58 q-1 13 9 14 q-4 -9 0 -16 z" fill="${dark}" opacity=".45"/>
    <path d="M76 58 q1 13 -9 14 q4 -9 0 -16 z" fill="${dark}" opacity=".45"/>
    <path d="M34 58 q6 10 16 10 q10 0 16 -10 q-8 4 -16 4 q-8 0 -16 -4 z" fill="${light}"/>
    <path transform="rotate(${(-tilt * 0.4).toFixed(2)} 50 62)" d="M${(42 + gx * 0.4).toFixed(1)} 62 q${(8 + gx * 0.7).toFixed(1)} ${(5 + Math.abs(gx) * 0.5).toFixed(1)} 16 0" stroke="${OUTLINE}" stroke-width="1.7" fill="none" stroke-linecap="round"/>
    <ellipse cx="${27 + gx * 0.7}" cy="${(52 + gy * 0.6).toFixed(1)}" rx="5.5" ry="3.4" fill="${accent}" opacity=".6"/>
    <ellipse cx="${73 + gx * 0.7}" cy="${(52 + gy * 0.6).toFixed(1)}" rx="5.5" ry="3.4" fill="${accent}" opacity=".6"/>
  </g>`;
}

function bunnyHead(gaze: Gaze, primary: string, dark: string, light: string): string {
  const [gx, gy] = gazeOff(gaze);
  const tilt = gx * 2.2;
  return `
  <g transform="translate(${(gx * 1.6).toFixed(2)} ${(gy * 1.2).toFixed(2)}) rotate(${tilt.toFixed(2)} 50 42)">
    <path d="M41 32 q-4 -18 -8 -25 q-3 -6 3 -6 q6 0 8 6 q4 10 5 23 z" fill="${primary}" transform="rotate(-10 40 18)"/>
    <path d="M40 28 q-3 -14 -5 -19 q-1 -4 2 -3 q4 1 4 6 q3 9 3 15 z" fill="${dark}" opacity=".75" transform="rotate(-10 40 18)"/>
    <path d="M59 32 q4 -18 8 -25 q3 -6 -3 -6 q-6 0 -8 6 q-4 10 -5 23 z" fill="${primary}" transform="rotate(10 60 18)"/>
    <path d="M60 28 q3 -14 5 -19 q1 -4 -2 -3 q-4 1 -4 6 q-3 9 -3 15 z" fill="${dark}" opacity=".75" transform="rotate(10 60 18)"/>
    <path d="M50 21 q-19 -2 -27 12 q-7 14 -3 28 q4 12 30 14 q26 -2 30 -14 q4 -14 -3 -28 q-8 -14 -27 -12 z" fill="${primary}"/>
    <path d="M25 52 q-1 14 9 15 q-4 -10 0 -18 z" fill="${dark}" opacity=".45"/>
    <path d="M75 52 q1 14 -9 15 q4 -10 0 -18 z" fill="${dark}" opacity=".45"/>
    <ellipse cx="${50 + gx * 0.45}" cy="${58 + gy * 0.5}" rx="10" ry="7.5" fill="${light}"/>
    <path transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${55 + gy * 0.5})" d="M${(48 + gx * 0.45).toFixed(1)} ${(54 + gy * 0.5).toFixed(1)} q2 2 4 0 q-2 2.6 -4 0 z" fill="${OUTLINE}"/>
    <path transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${55 + gy * 0.5})" d="M${(50 + gx * 0.45).toFixed(1)} ${(56 + gy * 0.5).toFixed(1)} v3.6 M${(50 + gx * 0.45).toFixed(1)} ${(59.6 + gy * 0.5).toFixed(1)} q-3 2 -5 .2 M${(50 + gx * 0.45).toFixed(1)} ${(59.6 + gy * 0.5).toFixed(1)} q3 2 5 -.2" stroke="${OUTLINE}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    <ellipse cx="${28 + gx * 0.6}" cy="${(51 + gy * 0.5).toFixed(1)}" rx="5.2" ry="3.2" fill="${shift(primary, -0.42)}" opacity=".55"/>
    <ellipse cx="${72 + gx * 0.6}" cy="${(51 + gy * 0.5).toFixed(1)}" rx="5.2" ry="3.2" fill="${shift(primary, -0.42)}" opacity=".55"/>
  </g>`;
}

function bearHead(gaze: Gaze, primary: string, dark: string, light: string): string {
  const [gx, gy] = gazeOff(gaze);
  const tilt = gx * 2.2;
  return `
  <g transform="translate(${(gx * 1.6).toFixed(2)} ${(gy * 1.2).toFixed(2)}) rotate(${tilt.toFixed(2)} 50 42)">
    <circle cx="27" cy="24" r="12" fill="${primary}"/>
    <circle cx="27" cy="24" r="7" fill="${dark}" opacity=".5"/>
    <circle cx="73" cy="24" r="12" fill="${primary}"/>
    <circle cx="73" cy="24" r="7" fill="${dark}" opacity=".5"/>
    <circle cx="50" cy="46" r="32" fill="${primary}"/>
    <path d="M20 56 q-2 15 13 16 q-5 -11 -1 -19 z" fill="${dark}" opacity=".4"/>
    <path d="M80 56 q2 15 -13 16 q5 -11 1 -19 z" fill="${dark}" opacity=".4"/>
    <ellipse cx="${50 + gx * 0.45}" cy="${54 + gy * 0.5}" rx="11.5" ry="8.5" fill="${light}"/>
    <ellipse transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${51.5 + gy * 0.5})" cx="${50 + gx * 0.45}" cy="${51.5 + gy * 0.5}" rx="3.1" ry="2.5" fill="${OUTLINE}"/>
    <path transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${53 + gy * 0.5})" d="M${(50 + gx * 0.45).toFixed(1)} ${(53.5 + gy * 0.5).toFixed(1)} q0 ${3.6} ${gx * 0.55} ${4.2}" stroke="${OUTLINE}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M62 19 q7 2 8 7 q-8 0 -9 -5 z" fill="${light}" opacity=".9"/>
    <path d="M18 33 q-5 5 -4 10" stroke="${light}" stroke-width="1.5" fill="none" opacity=".65" stroke-linecap="round"/>
    <path d="M32 45 l7 2 M68 45 l-7 2" stroke="${OUTLINE}" stroke-width="1.1" opacity=".45" stroke-linecap="round"/>
  </g>`;
}

function birdHead(gaze: Gaze, primary: string, dark: string, light: string): string {
  const [gx, gy] = gazeOff(gaze);
  const tilt = gx * 2.2;
  return `
  <g transform="translate(${(gx * 1.6).toFixed(2)} ${(gy * 1.2).toFixed(2)}) rotate(${tilt.toFixed(2)} 50 40)">
    <path d="M22 18 q-2 -6 4 -5 q5 1 3 7 l-2 4 q-4 -2 -5 -6 z" fill="${primary}"/>
    <path d="M78 18 q2 -6 -4 -5 q-5 1 -3 7 l2 4 q4 -2 5 -6 z" fill="${primary}"/>
    <path d="M50 16 q-19 -4 -28 8 q-8 12 -8 23 q0 22 36 26 q36 -4 36 -26 q0 -11 -8 -23 q-9 -12 -28 -8 z" fill="${primary}"/>
    <path d="M26 46 q-2 13 10 14 q-4 -10 0 -18 z" fill="${dark}" opacity=".45"/>
    <path d="M74 46 q2 13 -10 14 q4 -10 0 -18 z" fill="${dark}" opacity=".45"/>
    <path d="M${(44 + gx * 0.5).toFixed(1)} ${(46 + gy * 0.5).toFixed(1)} L${(57 + gx * 0.4).toFixed(1)} ${(51 + gy * 0.45).toFixed(1)} L${(45 + gx * 0.4).toFixed(1)} ${(57 + gy * 0.45).toFixed(1)} q2.4 -5.6 -2.2 -10.8 z" fill="#f6a938" stroke="${OUTLINE}" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M${(44.6 + gx * 0.45).toFixed(1)} ${(48 + gy * 0.45).toFixed(1)} l1.6 5.4" stroke="${OUTLINE}" stroke-width="0.8" opacity=".55"/>
    <path d="M24 30 q-2 5 2 9 M76 30 q2 5 -2 9" stroke="${light}" stroke-width="1.2" fill="none" opacity=".55" stroke-linecap="round"/>
  </g>`;
}

function owlHead(gaze: Gaze, primary: string, dark: string, light: string): string {
  const [gx, gy] = gazeOff(gaze);
  const tilt = gx * 2.2;
  return `
  <g transform="translate(${(gx * 1.6).toFixed(2)} ${(gy * 1.2).toFixed(2)}) rotate(${tilt.toFixed(2)} 50 42)">
    <path d="M20 28 q-5 -9 1 -13 q6 -3 10 3 q3 5 3 12 z" fill="${primary}"/>
    <path d="M80 28 q5 -9 -1 -13 q-6 -3 -10 3 q-3 5 -3 12 z" fill="${primary}"/>
    <path d="M50 16 q-24 -2 -32 15 q-7 15 -3 28 q5 12 35 13 q30 -1 35 -13 q4 -13 -3 -28 q-8 -17 -32 -15 z" fill="${primary}"/>
    <path d="M26 50 q-2 13 9 14 q-4 -10 0 -18 z" fill="${dark}" opacity=".45"/>
    <path d="M74 50 q2 13 -9 14 q4 -10 0 -18 z" fill="${dark}" opacity=".45"/>
    <path d="M${(41 + gx * 0.5).toFixed(1)} ${(46 + gy * 0.5).toFixed(1)} L${(54 + gx * 0.4).toFixed(1)} ${(51 + gy * 0.45).toFixed(1)} L${(42 + gx * 0.4).toFixed(1)} ${(56 + gy * 0.45).toFixed(1)} q2 -5 -2 -9.6 z" fill="#f6a938" stroke="${OUTLINE}" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M27 32 q-2 5 1 9 M73 32 q2 5 -1 9" stroke="${light}" stroke-width="1.2" fill="none" opacity=".55" stroke-linecap="round"/>
    <path d="M31 56 q4 3 8 1 M69 56 q-4 3 -8 1" stroke="${light}" stroke-width="1.2" fill="none" opacity=".6" stroke-linecap="round"/>
  </g>`;
}

function robotHead(gaze: Gaze, primary: string, dark: string, light: string): string {
  const [gx, gy] = gazeOff(gaze);
  const tilt = gx * 2;
  return `
  <g transform="translate(${(gx * 1.6).toFixed(2)} ${(gy * 1.2).toFixed(2)}) rotate(${tilt.toFixed(2)} 50 40)">
    <rect x="16" y="12" width="68" height="58" rx="15" fill="${primary}"/>
    <rect x="16" y="12" width="68" height="60" rx="15" fill="${light}" opacity=".28"/>
    <rect x="10" y="28" width="9" height="17" rx="4" fill="${dark}"/>
    <rect x="81" y="28" width="9" height="17" rx="4" fill="${dark}"/>
    <g stroke="${dark}" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".75">
      <path d="M${(28 + gx * 0.3).toFixed(1)} 23 h6 M${(66 + gx * 0.3).toFixed(1)} 23 h6"/>
      <path d="M${(24 + gx * 0.2).toFixed(1)} 62 h5 M${(71 + gx * 0.2).toFixed(1)} 62 h5"/>
    </g>
    <rect x="20" y="16" width="18" height="3.6" rx="1.8" fill="${OUTLINE}" opacity=".28"/>
    <ellipse cx="${50 + gx * 0.45}" cy="${58 + gy * 0.5}" rx="9.5" ry="6" fill="${light}"/>
    <rect transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${55 + gy * 0.5})" x="${(48.9 + gx * 0.45).toFixed(1)}" y="${(53.8 + gy * 0.5).toFixed(1)}" width="2.2" height="2.2" rx="0.7" fill="${OUTLINE}"/>
    <path transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${56 + gy * 0.5})" d="M${(44.5 + gx * 0.45).toFixed(1)} ${(60 + gy * 0.5).toFixed(1)} h11" stroke="${OUTLINE}" stroke-width="1.5" stroke-linecap="round"/>
  </g>`;
}

function pandaHead(gaze: Gaze, primary: string, dark: string, light: string): string {
  const [gx, gy] = gazeOff(gaze);
  const tilt = gx * 2.2;
  const patch = (side: -1 | 1) => {
    const cx = 50 + side * 15 + gx;
    const cy = EYE_Y + gy * 0.55;
    return `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="9.6" ry="11" fill="${OUTLINE}" transform="rotate(${side * -9} ${cx.toFixed(1)} ${cy.toFixed(1)})"/>`;
  };
  return `
  <g transform="translate(${(gx * 1.6).toFixed(2)} ${(gy * 1.2).toFixed(2)}) rotate(${tilt.toFixed(2)} 50 42)">
    <circle cx="27" cy="25" r="10.5" fill="${OUTLINE}"/>
    <circle cx="27" cy="25" r="6" fill="${dark}" opacity=".35"/>
    <circle cx="73" cy="25" r="10.5" fill="${OUTLINE}"/>
    <circle cx="73" cy="25" r="6" fill="${dark}" opacity=".35"/>
    <circle cx="50" cy="46" r="31" fill="${light}"/>
    <path d="M21 55 q-2 14 12 15 q-5 -10 0 -18 z" fill="${dark}" opacity=".3"/>
    <path d="M79 55 q2 14 -12 15 q5 -10 0 -18 z" fill="${dark}" opacity=".3"/>
    ${patch(-1)}
    ${patch(1)}
    <ellipse cx="${50 + gx * 0.45}" cy="${55 + gy * 0.5}" rx="10" ry="7" fill="${light}"/>
    <ellipse transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${51.5 + gy * 0.5})" cx="${50 + gx * 0.45}" cy="${51.5 + gy * 0.5}" rx="2.8" ry="2.4" fill="${OUTLINE}"/>
    <path transform="rotate(${(-tilt * 0.4).toFixed(2)} ${50 + gx * 0.45} ${53 + gy * 0.5})" d="M${(50 + gx * 0.45).toFixed(1)} ${(53.5 + gy * 0.5).toFixed(1)} q0 3.4 ${gx * 0.55} ${3.8}" stroke="${OUTLINE}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    <path d="M33 45 l7 2.2 M67 45 l-7 2.2" stroke="${OUTLINE}" stroke-width="1.1" opacity=".45" stroke-linecap="round"/>
  </g>`;
}

function ghostHead(gaze: Gaze, primary: string, dark: string, light: string): string {
  const [gx, gy] = gazeOff(gaze);
  const tilt = gx * 2;
  return `
  <g transform="translate(${(gx * 1.6).toFixed(2)} ${(gy * 1.2).toFixed(2)}) rotate(${tilt.toFixed(2)} 50 40)">
    <path d="M50 14 q-25 0 -30 22 q-4 19 5 28 q8 9 25 9 q17 0 25 -9 q9 -9 5 -28 q-5 -22 -30 -22 z" fill="${primary}" opacity=".97"/>
    <path d="M50 14 q-25 0 -30 22 q-1 6 1 12 q6 -27 29 -27 q23 0 29 27 q2 -6 1 -12 q-5 -22 -30 -22 z" fill="${light}" opacity=".35"/>
    <path d="M31 56 q-2 8 5 9 q-3 -5 0 -10 z" fill="${dark}" opacity=".35"/>
    <path d="M69 56 q2 8 -5 9 q3 -5 0 -10 z" fill="${dark}" opacity=".35"/>
  </g>`;
}

function headFor(species: SpeciesV2, gaze: Gaze, primary: string, dark: string, light: string, accent: string): string {
  switch (species) {
    case "fox": return foxHead(gaze, primary, dark, light);
    case "cat": return catHead(gaze, primary, dark, light);
    case "frog": return frogHead(gaze, primary, dark, light, accent);
    case "bunny": return bunnyHead(gaze, primary, dark, light);
    case "bear": return bearHead(gaze, primary, dark, light);
    case "bird": return birdHead(gaze, primary, dark, light);
    case "owl": return owlHead(gaze, primary, dark, light);
    case "robot": return robotHead(gaze, primary, dark, light);
    case "panda": return pandaHead(gaze, primary, dark, light);
    case "ghost": return ghostHead(gaze, primary, dark, light);
  }
}

/* ---------------------------- face ---------------------------------- */
/* Eyes + brows + mouth (mouth mostly per-species, drawn here), drawn ON TOP
   of the head muzzle areas. Positions track gaze so pupils read correctly. */

function faceArt(species: SpeciesV2, gaze: Gaze, r: Reaction | null, primary: string, accent: string, headCx: number, headCy: number): string {
  const [gx, gy0] = gazeOff(gaze);
  const gy = gy0;
  const eyeY = EYE_Y + gy * 0.85 + headCy * 0;
  const headTilt = gx * 2.2;
  const eyeSpread = EYE_X;

  const rot = (inner: string) =>
    `<g transform="rotate(${(-headTilt * 0.4).toFixed(2)} ${(50 + gx * 0.45).toFixed(1)} ${(eyeY + 8).toFixed(1)})">${inner}</g>`;

  const leftX = headCx - eyeSpread + gx * 1.15;
  const rightX = headCx + eyeSpread + gx * 1.15;
  const cy = eyeY + gy * 0.55;

  const wide = r === "surprised";
  const bothClosed = r === "blink" || r === "delighted" || r === "sleepy";
  const winkSide = r === "wink"; // right eye closed
  const dizzy = r === "dizzy";
  const heart = r === "heart";
  const sparkle = r === "sparkle";
  const shy = r === "bashful";

  const eyeball = (cx: number, closed: boolean): string => {
    if (closed) {
      return `<path d="M${(cx - 7.4).toFixed(1)} ${cy.toFixed(1)} q7.4 6.2 14.8 0" stroke="${OUTLINE}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`;
    }
    if (heart) {
      return `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(0.5)">
        <path d="M0 -2 Q-14 -14 -10 -3 Q-8 2 0 9 Q8 2 10 -3 Q14 -14 0 -2 Z" fill="#ef6a8e" stroke="${OUTLINE}" stroke-width="2.2"/>
      </g>`;
    }
    if (dizzy) {
      return `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})">
        <circle r="7.2" fill="#fdfdfc" stroke="${OUTLINE}" stroke-width="1.5"/>
        <path d="M-4.4 0 A4.4 4.4 0 0 1 4.4 0 M-4.4 0 A4.4 4.4 0 0 0 4.4 0" stroke="${OUTLINE}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
      </g>`;
    }
    if (sparkle) {
      return `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})">
        <circle r="7.4" fill="${OUTLINE}"/>
        <path d="M0 -7 L1.6 -1.6 L7 0 L1.6 1.6 L0 7 L-1.6 1.6 L-7 0 L-1.6 -1.6 Z" fill="#fff" opacity=".95" transform="translate(1.4 0.6) scale(.62)"/>
        <circle cx="-2.2" cy="-2.4" r="2" fill="#fff"/>
      </g>`;
    }
    const rEye = wide ? 9 : 8;
    const px = cx + gx * 0.9;
    const py = cy + gy * 0.8;
    return `<g>
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rEye}" fill="${OUTLINE}"/>
      <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(wide ? 3.4 : 2.6).toFixed(1)}" fill="${OUTLINE}" opacity="0"/>
      <circle cx="${(cx - 2.3).toFixed(1)}" cy="${(cy - 2.8).toFixed(1)}" r="${(wide ? 2.9 : 2.5).toFixed(1)}" fill="#fbfbfa"/>
      <circle cx="${(cx + 2.9).toFixed(1)}" cy="${(cy + 3).toFixed(1)}" r="1.4" fill="#fbfbfa" opacity=".9"/>
    </g>`;
  };

  const eyes = rot(
    eyeball(leftX, bothClosed) +
    eyeball(rightX, bothClosed || winkSide)
  );

  const lids = r === "sleepy"
    ? rot(`<path d="M${(leftX - 8.4).toFixed(1)} ${(cy - 1.6).toFixed(1)} q8.4 -4.6 16.8 0 l0 2.4 q-8.4 3 -16.8 0 z" fill="${primary}" opacity=".95"/>
           <path d="M${(rightX - 8.4).toFixed(1)} ${(cy - 1.6).toFixed(1)} q8.4 -4.6 16.8 0 l0 2.4 q-8.4 3 -16.8 0 z" fill="${primary}" opacity=".95"/>`)
    : "";
  const lidStroke = r === "sleepy" || bothClosed
    ? rot(`<path d="M${(leftX - 7.6).toFixed(1)} ${(cy - 1).toFixed(1)} q7.6 6 15.2 0" stroke="${OUTLINE}" stroke-width="2" fill="none" stroke-linecap="round"/>
           <path d="M${(rightX - 7.6).toFixed(1)} ${(cy - 1).toFixed(1)} q7.6 6 15.2 0" stroke="${OUTLINE}" stroke-width="2" fill="none" stroke-linecap="round"/>`)
    : "";

  const brows = wide || shy
    ? rot(`<path d="M${(leftX - 7).toFixed(1)} ${(cy - 13).toFixed(1)} q7 -4 14 0 M${(rightX - 7).toFixed(1)} ${(cy - 13).toFixed(1)} q7 -4 14 0" stroke="${OUTLINE}" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".85"/>`)
    : "";

  const mouthCx = 50 + gx * 0.5;
  const mouthY = 63 + gy * 0.7;
  let mouth = "";
  if (r === "delighted") {
    mouth = rot(`<path d="M${(mouthCx - 7).toFixed(1)} ${(mouthY - 2).toFixed(1)} q7 8.4 14 0 q-7 1.8 -14 0 z" fill="${OUTLINE}"/>
      <path d="M${(mouthCx - 4.4).toFixed(1)} ${(mouthY - 1).toFixed(1)} q4.4 2.2 8.8 0 l-.9 1.4 q-3.5 1.4 -7 0 z" fill="#f6a938" opacity=".9"/>`);
  } else if (r === "surprised") {
    mouth = rot(`<ellipse cx="${mouthCx.toFixed(1)}" cy="${(mouthY + 2).toFixed(1)}" rx="4.4" ry="5.4" fill="${OUTLINE}"/>`);
  } else if (r === "sleepy") {
    mouth = rot(`<path d="M${(mouthCx - 4).toFixed(1)} ${(mouthY + 1).toFixed(1)} q4 2.6 8 0" stroke="${OUTLINE}" stroke-width="1.7" fill="none" stroke-linecap="round"/>`);
  } else if (!["center", "down", "up"].includes(gaze) && r == null) {
    mouth = rot(`<path d="M${(mouthCx - 3.2).toFixed(1)} ${(mouthY + 1).toFixed(1)} q3.2 2.2 6.4 0" stroke="${OUTLINE}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`);
  }

  const blushAmt = r === "bashful" ? 0.8 : r === "heart" || r === "sparkle" || r === "delighted" ? 0.6 : 0.4;
  const blush = dizzy
    ? ""
    : `<g opacity="${blushAmt}">
        <ellipse cx="${(headCx - 25 + gx * 0.4).toFixed(1)}" cy="${(cy + 8.5).toFixed(1)}" rx="5.4" ry="3.1" fill="${accent}"/>
        <ellipse cx="${(headCx + 25 + gx * 0.4).toFixed(1)}" cy="${(cy + 8.5).toFixed(1)}" rx="5.4" ry="3.1" fill="${accent}"/>
      </g>
      ${headTilt !== 0 ? `<g opacity="${blushAmt}"><ellipse cx="${(headCx - 25 + gx * 0.4).toFixed(1)}" cy="${(cy + 8.5).toFixed(1)}" rx="5.4" ry="3.1" fill="${accent}" opacity="0"/></g>` : ""}`;

  const whiskers = species === "cat" || species === "fox"
    ? `<g stroke="${OUTLINE}" stroke-width=".9" opacity=".32" stroke-linecap="round">
        <path d="M${(headCx - 29 + gx * 0.3).toFixed(1)} ${(cy + 4).toFixed(1)} l-8 -1.6"/>
        <path d="M${(headCx - 28 + gx * 0.3).toFixed(1)} ${(cy + 8).toFixed(1)} l-8 2"/>
        <path d="M${(headCx + 29 + gx * 0.3).toFixed(1)} ${(cy + 4).toFixed(1)} l8 -1.6"/>
        <path d="M${(headCx + 28 + gx * 0.3).toFixed(1)} ${(cy + 8).toFixed(1)} l8 2"/>
      </g>`
    : "";

  const sweat = r === "surprised"
    ? `<path d="M${(headCx + 26).toFixed(1)} ${(cy - 15).toFixed(1)} q3 4.6 0 7 q-3 -2.4 0 -7 z" fill="#8ecff2" stroke="#59aada" stroke-width=".6"/>`
    : "";
  const spark = r === "sparkle" || r === "delighted"
    ? `<path transform="translate(${(headCx + 27).toFixed(1)} ${(cy - 16).toFixed(1)})" d="M0 -4.4 L1.3 -1.3 L4.4 0 L1.3 1.3 L0 4.4 L-1.3 1.3 L-4.4 0 L-1.3 -1.3 Z" fill="#ffd166" opacity=".95"/>`
    : "";
  const heartFx = r === "heart"
    ? `<path transform="translate(${(headCx + 28).toFixed(1)} ${(cy - 15).toFixed(1)}) scale(.8)" d="M0 -1 Q-6 -8 -10 -3 Q-13 0 -8 5 L0 11 L8 5 Q13 0 10 -3 Q6 -8 0 -1 Z" fill="#ef6a8e" stroke="${OUTLINE}" stroke-width="1.6"/>`
    : "";

  return `${eyes}${lids}${lidStroke}${brows}${mouth}${blush}${whiskers}${sweat}${spark}${heartFx}`;
}

/* ---------------------------- accessories --------------------------- */

function accessoryArt(a: DrawParams["accessory"], gaze: Gaze): string {
  const [gx, gy] = gazeOff(gaze);
  switch (a) {
    case "star":
      return `<path transform="translate(${(79 + gx * 0.4).toFixed(1)} ${(20 + gy * 0.4).toFixed(1)})" d="M0 -5.6 L1.7 -1.7 L6 -1.1 L2.8 1.7 L3.6 5.9 L0 3.7 L-3.6 5.9 L-2.8 1.7 L-6 -1.1 L-1.7 -1.7 Z" fill="#facc15" stroke="#c8890a" stroke-width=".9"/>`;
    case "bow":
      return `<g transform="translate(${(21 + gx * 0.4).toFixed(1)} ${(33 + gy * 0.4).toFixed(1)})">
        <path d="M0 0 Q-8 -5 -10.6 1 Q-12.4 6 -5 6.4 Q1 5.6 0 0 Z" fill="#ef6a8e"/>
        <path d="M6.4 0 Q14.4 -5 17 1 Q18.8 6 11.4 6.4 Q5.4 5.6 6.4 0 Z" fill="#ef6a8e"/>
        <circle cx="3.2" cy="2.4" r="2.4" fill="#c94f74"/>
      </g>`;
    case "hat":
      return `<g transform="translate(${(gx * 0.5).toFixed(1)} ${(gy * 0.5).toFixed(1)})">
        <path d="M33 27 q4 -17 17 -17 q13 0 17 17 l3 5 q-20 -6 -40 0 z" fill="#f2b135"/>
        <path d="M28 31 q22 -8 44 0 q3.6 5.4 -2.2 7.6 q-19.8 -7 -39.6 0 q-5.8 -2.2 -2.2 -7.6 z" fill="#f7cf5e"/>
      </g>`;
    case "glasses":
      return `<g transform="rotate(${(gx * 2.2 * 0.4).toFixed(2)} 50 ${EYE_Y})" stroke="${OUTLINE}" stroke-width="1.7" fill="rgba(140,200,255,0.16)">
        <rect x="${(25 + gx).toFixed(1)}" y="${(EYE_Y - 10 + gy * 0.7).toFixed(1)}" width="21" height="16" rx="7"/>
        <rect x="${(54 + gx).toFixed(1)}" y="${(EYE_Y - 10 + gy * 0.7).toFixed(1)}" width="21" height="16" rx="7"/>
        <path d="M${(46 + gx).toFixed(1)} ${(EYE_Y - 2.5 + gy * 0.7).toFixed(1)} h8"/>
        <path d="M${(25 + gx).toFixed(1)} ${(EYE_Y - 6 + gy * 0.7).toFixed(1)} l-7 -2 M${(75 + gx).toFixed(1)} ${(EYE_Y - 6 + gy * 0.7).toFixed(1)} l7 -2" fill="none"/>
      </g>`;
    case "scarf":
      return `<g><path d="M26 97 q24 9 48 0 l3 7 q-27 11 -54 0 z" fill="#ef6a8e"/><path d="M64 104 l3.6 4.6 q3.4 1 5 -1.4 l-3.2 -5 z" fill="#c94f74"/></g>`;
    case "crown":
      return `<g transform="translate(${(gx * 0.5).toFixed(1)} ${(gy * 0.5).toFixed(1)})"><path transform="translate(50 11)" d="M-13 4 L-10 -4 L-5.4 .4 L0 -6.4 L5.4 .4 L10 -4 L13 4 z" fill="#facc15" stroke="#b98a04" stroke-width="1"/></g>`;
    default:
      return "";
  }
}

/* ---------------------------- cell ---------------------------------- */

export function drawMascotCell(p: DrawParams, size = 240): string {
  const [primary, dark, light] = trio(p.primary);
  const accent = p.accent ?? shift(p.primary, -0.3);
  const style = p.artStyle ?? "colour";
  const { defs, groupAttrs } = styleFilterDefs(style);

  const body = bodyFor(p.species, primary, dark, light);
  const head = headFor(p.species, p.gaze, primary, dark, light, accent);
  const face = faceArt(p.species, p.gaze, p.reaction, primary, accent, 50, 0);
  const acc = accessoryArt(p.accessory ?? "none", p.gaze);

  // whole-character scale to fit the cell with margins for direction extremes
  const scale = 0.94;

  const shadow = style === "colour" ? dropShadow() : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 110" preserveAspectRatio="xMidYMid meet">
  ${defs ? `<defs>${defs}</defs>` : ""}
  ${shadow ? `<g transform="translate(${(50 - 50 * scale).toFixed(2)} ${(55 - 55 * scale).toFixed(2)}) scale(${scale})">${shadow}</g>` : ""}
  <g transform="translate(${(50 - 50 * scale).toFixed(2)} ${(55 - 55 * scale).toFixed(2)}) scale(${scale})">
    <g ${groupAttrs} stroke-linejoin="round" stroke-linecap="round">
      ${body}
      ${head}
      ${face}
      ${acc}
    </g>
  </g>
</svg>`;
}
