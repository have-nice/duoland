"use client";

import { memo } from "react";

import type { FurnitureKind, FurnitureVariant } from "@/lib/types";

/**
 * Small, hand-drawn vector furniture. Flat shapes with one gradient each, so a
 * whole room costs a few kilobytes and never loads an image.
 * Every art is drawn in its own viewBox; the wrapper sets the width.
 */

type Palette = { fabric: string; fabricDeep: string; fabricSoft: string };

const PALETTES: Record<FurnitureVariant, Palette> = {
  default: { fabric: "#8b5cf6", fabricDeep: "#6d28d9", fabricSoft: "#c4b5fd" },
  light: { fabric: "#c4b5fd", fabricDeep: "#a78bfa", fabricSoft: "#ede9fe" },
  dark: { fabric: "#4c1d95", fabricDeep: "#3b1580", fabricSoft: "#7c3aed" },
  blush: { fabric: "#f472b6", fabricDeep: "#db2777", fabricSoft: "#fbcfe8" },
  sage: { fabric: "#34d399", fabricDeep: "#059669", fabricSoft: "#a7f3d0" },
};

const WOOD = "#9c6f4a";
const WOOD_DARK = "#4a3122";
const WOOD_LIGHT = "#b98a5f";

function shadow(visible: boolean) {
  return visible ? (
    <ellipse cx="50" cy="98" rx="40" ry="4" fill="rgba(0,0,0,0.35)" />
  ) : null;
}

type ArtProps = {
  variant: FurnitureVariant;
  on?: boolean;
  preview?: boolean;
};

const Bed = ({ variant, preview }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 100 66" role="img" aria-label="Bed">
      {shadow(!preview)}
      <rect x="8" y="14" width="9" height="50" rx="3" fill={WOOD_DARK} />
      <rect x="12" y="30" width="80" height="26" rx="5" fill={WOOD} stroke="#2c1d13" strokeWidth="0.8" />
      <rect x="14" y="24" width="76" height="20" rx="7" fill="#f5f1ff" />
      <rect x="14" y="36" width="76" height="16" rx="6" fill={p.fabric} />
      <path d="M14 41h76" stroke={p.fabricDeep} strokeWidth="1.4" opacity="0.7" />
      <rect x="20" y="27" width="24" height="11" rx="5" fill="#ffffff" opacity="0.95" />
      <rect x="46" y="28" width="18" height="9" rx="4" fill="#efe9ff" opacity="0.85" />
      <rect x="84" y="18" width="8" height="40" rx="3" fill={WOOD_DARK} />
      <rect x="16" y="54" width="6" height="10" rx="2" fill={WOOD_DARK} />
      <rect x="80" y="54" width="6" height="10" rx="2" fill={WOOD_DARK} />
    </svg>
  );
};

const Sofa = ({ variant, preview }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 100 66" role="img" aria-label="Sofa">
      {shadow(!preview)}
      <rect x="10" y="22" width="80" height="28" rx="10" fill={p.fabricDeep} />
      <rect x="14" y="34" width="72" height="16" rx="7" fill={p.fabric} />
      <rect x="18" y="30" width="30" height="14" rx="6" fill={p.fabricSoft} opacity="0.5" />
      <rect x="52" y="30" width="30" height="14" rx="6" fill={p.fabricSoft} opacity="0.4" />
      <rect x="6" y="30" width="12" height="24" rx="6" fill={p.fabricDeep} />
      <rect x="82" y="30" width="12" height="24" rx="6" fill={p.fabricDeep} />
      <rect x="14" y="52" width="6" height="8" rx="2" fill={WOOD_DARK} />
      <rect x="80" y="52" width="6" height="8" rx="2" fill={WOOD_DARK} />
    </svg>
  );
};

const Chair = ({ variant, preview }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 54 84" role="img" aria-label="Chair">
      {shadow(!preview)}
      <rect x="12" y="20" width="30" height="30" rx="7" fill={p.fabricDeep} />
      <rect x="15" y="23" width="24" height="24" rx="5" fill={p.fabric} />
      <rect x="8" y="46" width="38" height="12" rx="5" fill={p.fabricSoft} />
      <rect x="12" y="58" width="5" height="26" rx="2" fill={WOOD} />
      <rect x="37" y="58" width="5" height="26" rx="2" fill={WOOD} />
    </svg>
  );
};

const Table = ({ variant, preview }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 120 62" role="img" aria-label="Table">
      {shadow(!preview)}
      <rect x="8" y="18" width="104" height="12" rx="6" fill={WOOD_LIGHT} />
      <rect x="8" y="26" width="104" height="5" rx="2" fill={WOOD_DARK} />
      <rect x="16" y="31" width="6" height="28" rx="3" fill={WOOD} />
      <rect x="98" y="31" width="6" height="28" rx="3" fill={WOOD} />
      <ellipse cx="46" cy="17" rx="8" ry="3" fill={p.fabricSoft} />
      <ellipse cx="46" cy="16" rx="6" ry="2.2" fill="#fff" opacity="0.5" />
      <rect x="66" y="11" width="9" height="8" rx="2" fill={p.fabric} />
    </svg>
  );
};

const Desk = ({ variant, preview }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 120 74" role="img" aria-label="Desk">
      {shadow(!preview)}
      <rect x="6" y="22" width="108" height="11" rx="4" fill={WOOD_LIGHT} />
      <rect x="6" y="31" width="108" height="5" fill={WOOD_DARK} />
      <rect x="10" y="36" width="34" height="30" rx="3" fill={WOOD} />
      <rect x="14" y="40" width="26" height="8" rx="2" fill={WOOD_DARK} />
      <rect x="14" y="52" width="26" height="8" rx="2" fill={WOOD_DARK} />
      <circle cx="27" cy="44" r="1.6" fill={p.fabricSoft} />
      <circle cx="27" cy="56" r="1.6" fill={p.fabricSoft} />
      <rect x="86" y="36" width="6" height="34" rx="2" fill={WOOD} />
      <rect x="56" y="15" width="22" height="8" rx="1.5" fill="#efe9ff" transform="rotate(-4 67 19)" />
    </svg>
  );
};

const Bookshelf = ({ variant, preview }: ArtProps) => {
  const p = PALETTES[variant];
  const books = [
    { x: 12, w: 7, h: 20, c: "#f59e0b" },
    { x: 21, w: 5, h: 17, c: p.fabricSoft },
    { x: 28, w: 8, h: 21, c: "#22d3ee" },
    { x: 38, w: 6, h: 18, c: "#fb7185" },
    { x: 12, w: 6, h: 16, c: "#a3e635" },
    { x: 20, w: 8, h: 20, c: "#818cf8" },
    { x: 30, w: 5, h: 15, c: "#f472b6" },
    { x: 12, w: 8, h: 19, c: "#fcd34d" },
    { x: 22, w: 5, h: 16, c: "#7dd3fc" },
  ];
  return (
    <svg viewBox="0 0 62 108" role="img" aria-label="Bookshelf">
      {shadow(!preview)}
      <rect x="4" y="4" width="54" height="100" rx="4" fill={WOOD} />
      <rect x="8" y="8" width="46" height="26" fill="#160f26" />
      <rect x="8" y="40" width="46" height="26" fill="#160f26" />
      <rect x="8" y="72" width="46" height="26" fill="#160f26" />
      <rect x="4" y="34" width="54" height="4" fill={WOOD_LIGHT} />
      <rect x="4" y="66" width="54" height="4" fill={WOOD_LIGHT} />
      <rect x="4" y="98" width="54" height="4" fill={WOOD_LIGHT} />
      {books.slice(0, 4).map((book, index) => (
        <rect key={index} x={book.x} y={34 - book.h + 0.5} width={book.w} height={book.h} rx="1" fill={book.c} opacity="0.9" />
      ))}
      {books.slice(4, 7).map((book, index) => (
        <rect key={`b${index}`} x={book.x} y={66 - book.h + 0.5} width={book.w} height={book.h} rx="1" fill={book.c} opacity="0.85" />
      ))}
      {books.slice(7).map((book, index) => (
        <rect key={`c${index}`} x={book.x} y={98 - book.h + 0.5} width={book.w} height={book.h} rx="1" fill={book.c} opacity="0.8" />
      ))}
      <rect x="34" y="80" width="14" height="14" rx="2" fill={p.fabric} opacity="0.7" />
    </svg>
  );
};

const Lamp = ({ variant, on, preview }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 44 96" role="img" aria-label="Lamp">
      {shadow(!preview)}
      {on ? <circle cx="22" cy="30" r="26" fill="rgba(253,224,150,0.18)" /> : null}
      <rect x="19" y="26" width="6" height="58" rx="2" fill="#3f3350" />
      <ellipse cx="22" cy="88" rx="14" ry="5" fill="#2a2138" />
      <path d="M10 26h24l-5-16a4 4 0 0 0-4-3h-6a4 4 0 0 0-4 3Z" fill={p.fabricDeep} />
      <path d="M10 26h24l-5-16a4 4 0 0 0-4-3h-6a4 4 0 0 0-4 3Z" fill="url(#lampGlow)" opacity={on ? 0.9 : 0.35} />
      <rect x="9" y="24" width="26" height="4" rx="2" fill={p.fabric} />
      <ellipse cx="22" cy="31" rx="11" ry="3" fill={on ? "#fde68a" : "#4b3f60"} opacity={on ? 0.95 : 0.7} />
      <defs>
        <linearGradient id="lampGlow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff7d6" stopOpacity="0.85" />
          <stop offset="1" stopColor={p.fabric} stopOpacity="0.1" />
        </linearGradient>
      </defs>
    </svg>
  );
};

const Plant = ({ variant, preview }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 52 86" role="img" aria-label="Plant">
      {shadow(!preview)}
      <path d="M26 62c-2-14 2-26 10-34-2 13-3 24-1 34Z" fill={p.fabric} opacity="0.95" />
      <path d="M26 62c-3-12-9-20-17-24 4 10 7 18 8 26Z" fill={p.fabricDeep} opacity="0.9" />
      <path d="M26 60c0-12 4-22 3-32-5 9-8 20-8 32Z" fill={p.fabricSoft} opacity="0.8" />
      <path d="M26 62c1-10-2-18-8-24 2 10 3 17 4 24Z" fill="#34d399" opacity="0.55" />
      <path d="M16 62h22l-3 18a4 4 0 0 1-4 3H23a4 4 0 0 1-4-3Z" fill="#b4633f" />
      <rect x="14" y="60" width="26" height="6" rx="3" fill="#c97a55" />
    </svg>
  );
};

const Rug = ({ variant, preview }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 130 50" role="img" aria-label="Rug">
      {!preview ? <ellipse cx="65" cy="46" rx="58" ry="5" fill="rgba(0,0,0,0.25)" /> : null}
      <rect x="6" y="4" width="118" height="36" rx="16" fill={p.fabricDeep} opacity="0.85" />
      <rect x="12" y="9" width="106" height="26" rx="13" fill={p.fabric} opacity="0.8" />
      <rect x="20" y="14" width="90" height="16" rx="8" fill={p.fabricSoft} opacity="0.28" />
      <path d="M24 30h82" stroke={p.fabricSoft} strokeWidth="1.4" opacity="0.4" strokeDasharray="4 6" />
    </svg>
  );
};

const WallArt = ({ variant }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 88 68" role="img" aria-label="Wall art">
      <rect x="2" y="2" width="84" height="64" rx="4" fill={WOOD_LIGHT} />
      <rect x="7" y="7" width="74" height="54" rx="2" fill="#151027" />
      <path d="M14 54a30 30 0 0 1 60 0Z" fill={p.fabric} opacity="0.9" />
      <circle cx="58" cy="24" r="8" fill={p.fabricSoft} opacity="0.85" />
      <path d="M14 54h60" stroke={p.fabricDeep} strokeWidth="1.5" opacity="0.6" />
    </svg>
  );
};

const Picture = ({ variant }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 66 84" role="img" aria-label="Picture">
      <rect x="2" y="2" width="62" height="80" rx="3" fill={WOOD_DARK} />
      <rect x="7" y="7" width="52" height="70" fill="#10182a" />
      <circle cx="45" cy="24" r="7" fill="#fde68a" opacity="0.9" />
      <path d="M7 60l16-18 12 12 10-14 14 20v7H7Z" fill={p.fabricDeep} opacity="0.95" />
      <path d="M7 66l14-12 12 10 9-9 17 15v9H7Z" fill={p.fabric} opacity="0.8" />
    </svg>
  );
};

const Computer = ({ variant, on, preview }: ArtProps) => {
  const p = PALETTES[variant];
  return (
    <svg viewBox="0 0 96 80" role="img" aria-label="Computer">
      {shadow(!preview)}
      <rect x="40" y="58" width="16" height="12" rx="2" fill="#3a3050" />
      <ellipse cx="48" cy="72" rx="20" ry="3.5" fill="#3a3050" />
      <rect x="10" y="8" width="76" height="50" rx="6" fill="#241c38" />
      <rect x="14" y="12" width="68" height="42" rx="3" fill={on ? "#1c2a4a" : "#0d0a18"} />
      {on ? (
        <>
          <rect x="18" y="16" width="26" height="3.5" rx="1.7" fill={p.fabricSoft} opacity="0.9" />
          <rect x="18" y="23" width="46" height="3" rx="1.5" fill="#7dd3fc" opacity="0.55" />
          <rect x="18" y="29" width="38" height="3" rx="1.5" fill="#7dd3fc" opacity="0.4" />
          <rect x="18" y="35" width="52" height="3" rx="1.5" fill={p.fabric} opacity="0.55" />
          <circle cx="20" cy="46" r="2.5" fill={p.fabricSoft} />
          <rect x="26" y="44.5" width="24" height="3" rx="1.5" fill="#c7d2fe" opacity="0.45" />
        </>
      ) : (
        <path d="M18 40l12-10 9 7 8-9 12 12" stroke="#3f3358" strokeWidth="2" fill="none" strokeLinecap="round" />
      )}
      <rect x="10" y="58" width="76" height="4" rx="2" fill="#2f2747" />
    </svg>
  );
};

const ARTS: Record<FurnitureKind, (props: ArtProps) => React.JSX.Element> = {
  bed: Bed,
  sofa: Sofa,
  chair: Chair,
  table: Table,
  desk: Desk,
  bookshelf: Bookshelf,
  lamp: Lamp,
  plant: Plant,
  rug: Rug,
  wall_art: WallArt,
  picture: Picture,
  computer: Computer,
};

export const FurnitureArt = memo(function FurnitureArt({
  kind,
  variant,
  on,
  preview,
}: {
  kind: FurnitureKind;
  variant: FurnitureVariant;
  on?: boolean;
  preview?: boolean;
}) {
  const Art = ARTS[kind];
  return (
    <div className="block w-full [&>svg]:block [&>svg]:h-auto [&>svg]:w-full">
      <Art variant={variant} on={on} preview={preview} />
    </div>
  );
});
