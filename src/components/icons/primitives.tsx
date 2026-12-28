import type { SVGProps } from "react";
import { createIcon } from "./createIcon";

type MarkProps = SVGProps<SVGSVGElement> & { strokeWidth?: number | string };

// Shapes named after Lucide here are covered by ./LICENSE-lucide.txt.

// Glyphs drawn to the same 24px grid as the Lucide set in ./lucide (2px stroke,
// round caps).
const glyph = (children: SVGProps<SVGSVGElement>["children"]) =>
  function Glyph({ strokeWidth = 2, ...props }: MarkProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={24}
        height={24}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...props}
      >
        {children}
      </svg>
    );
  };

// Text-style marks for the note editor's formatting toolbar (highlight,
// sub/superscript, colour, font, alignment, ruby), on the same 24px grid.
const CircleMark = glyph(<circle cx="12" cy="12" r="10" />);
const SquareMark = glyph(<rect x="3" y="3" width="18" height="18" rx="2" />);

const HighlighterMark = glyph(
  <>
    <path d="M14.5 4.5l5 5-8 8H6.5v-5z" />
    <path d="M4 20.5h16" />
  </>
);

const SubscriptMark = glyph(
  <>
    <path d="M4 5l8 10" />
    <path d="M12 5l-8 10" />
    <path d="M15.5 15.5c0-1.4 3.5-1.7 3.5.3 0 1.4-3.5 2.6-3.5 4.7h3.8" />
  </>
);

const SuperscriptMark = glyph(
  <>
    <path d="M4 9l8 10" />
    <path d="M12 9l-8 10" />
    <path d="M15.5 4.5c0-1.4 3.5-1.7 3.5.3 0 1.4-3.5 2.6-3.5 4.7h3.8" />
  </>
);

const TextColorMark = glyph(
  <>
    <path d="M6.5 16L12 3.5 17.5 16" />
    <path d="M8.3 12h7.4" />
    <path d="M4 20.5h16" />
  </>
);

const FontFamilyMark = glyph(
  <>
    <path d="M4 19V7.5C4 5.6 5.1 4.5 7 4.5h1.5" />
    <path d="M3 10.5h5" />
    <path d="M12 19v-6.5c0-1.4 1-2.5 2.5-2.5h1" />
    <path d="M11 14.5h5" />
    <path d="M19.5 10v9" />
  </>
);

const alignRows = (indents: [number, number][]) => (
  <>
    {indents.map(([from, to], i) => (
      <path key={i} d={`M${from} ${5 + i * 4.67}H${to}`} />
    ))}
  </>
);
const AlignLeftMark = glyph(
  alignRows([
    [4, 20],
    [4, 14],
    [4, 20],
    [4, 14],
  ])
);
const AlignCenterMark = glyph(
  alignRows([
    [4, 20],
    [7, 17],
    [4, 20],
    [7, 17],
  ])
);
const AlignRightMark = glyph(
  alignRows([
    [4, 20],
    [10, 20],
    [4, 20],
    [10, 20],
  ])
);
const AlignJustifyMark = glyph(
  alignRows([
    [4, 20],
    [4, 20],
    [4, 20],
    [4, 20],
  ])
);

const RubyTextMark = glyph(
  <>
    <path d="M8 4h8" />
    <path d="M5 20v-8h14v8" />
    <path d="M5 16h14" />
    <path d="M12 9v11" />
  </>
);

const listRows = (x: number) => (
  <>
    <path d={`M${x} 6h11`} />
    <path d={`M${x} 12h11`} />
    <path d={`M${x} 18h11`} />
  </>
);

const BoldMark = glyph(
  <>
    <path d="M7 5h5.5a3.5 3.5 0 0 1 0 7H7z" />
    <path d="M7 12h6.5a3.5 3.5 0 0 1 0 7H7z" />
  </>
);

const ItalicMark = glyph(
  <>
    <path d="M10 5h8" />
    <path d="M6 19h8" />
    <path d="M14.5 5l-5 14" />
  </>
);

const StrikethroughMark = glyph(
  <>
    <path d="M4 12h16" />
    <path d="M16.5 8C16.5 6.2 14.5 5 12 5S7.5 6.2 7.5 8c0 1.5 1.3 2.5 3.5 3.2" />
    <path d="M7.5 16c0 1.8 2 3 4.5 3s4.5-1.2 4.5-3c0-.7-.2-1.3-.7-1.8" />
  </>
);

const HeadingMark = glyph(
  <>
    <path d="M6 5v14" />
    <path d="M18 5v14" />
    <path d="M6 12h12" />
  </>
);

const ListMark = glyph(
  <>
    {listRows(9)}
    <circle cx="4.5" cy="6" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="12" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="18" r="1.1" fill="currentColor" stroke="none" />
  </>
);

const ListOrderedMark = glyph(
  <>
    {listRows(9)}
    <path d="M3 4.5l1.5-1V8" />
    <path d="M3 14h2.5L3 18h2.5" />
  </>
);

const ListChecksMark = glyph(
  <>
    <path d="M9 7h11" />
    <path d="M9 17h11" />
    <path d="M3 7l1.5 1.5L7 6" />
    <path d="M3 17l1.5 1.5L7 15" />
  </>
);

const QuoteMark = glyph(
  <>
    <path d="M5 5v14" />
    <path d="M11 7h9" />
    <path d="M11 12h9" />
    <path d="M11 17h6" />
  </>
);

const SquareSlashMark = glyph(
  <>
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <path d="M14.5 7.5l-5 9" />
  </>
);

// Copy, in the same soft-cornered squares as SquareSlash.
const CopyRoundedMark = glyph(
  <>
    <rect x="8.5" y="8.5" width="12.5" height="12.5" rx="3.5" />
    <path d="M15.5 8.5V6.5A3.5 3.5 0 0 0 12 3H6.5A3.5 3.5 0 0 0 3 6.5V12a3.5 3.5 0 0 0 3.5 3.5h2" />
  </>
);

// The docked note chat's pills, drawn from the design's own icons (Lucide's shapes).
const FolderRoundedMark = glyph(
  <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
);

// The settings sidebar's Teamspaces entry (Lucide's building).
const OfficeMark = glyph(
  <>
    <path d="M12 10h.01" />
    <path d="M12 14h.01" />
    <path d="M12 6h.01" />
    <path d="M16 10h.01" />
    <path d="M16 14h.01" />
    <path d="M16 6h.01" />
    <path d="M8 10h.01" />
    <path d="M8 14h.01" />
    <path d="M8 6h.01" />
    <path d="M9 22v-3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
    <rect x="4" y="2" width="16" height="20" rx="2" />
  </>
);

// The selection bar's Remove (Lucide's user-minus).
const UserMinusMark = glyph(
  <>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <line x1="22" x2="16" y1="11" y2="11" />
  </>
);

// Lucide's door-open.
const DoorOpenMark = glyph(
  <>
    <path d="M10 21H2" />
    <path d="M10 3H7a2 2 0 0 0-2 2v16" />
    <path d="M14 12h.01" />
    <path d="M19 21V5a2 2 0 0 0-1.675-1.974l-6.163-1.013A1 1 0 0 0 10 3v18a1 1 0 0 0 1.124.992z" />
    <path d="M22 21h-3" />
  </>
);

// Lucide's user-x.
const UserXmarkMark = glyph(
  <>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <line x1="17" x2="22" y1="8" y2="13" />
    <line x1="22" x2="17" y1="8" y2="13" />
  </>
);

// Lucide's user-cog.
const UserSettingsMark = glyph(
  <>
    <path d="M10 15H6a4 4 0 0 0-4 4v2" />
    <path d="m14.305 16.53.923-.382" />
    <path d="m15.228 13.852-.923-.383" />
    <path d="m16.852 12.228-.383-.923" />
    <path d="m16.852 17.772-.383.924" />
    <path d="m19.148 12.228.383-.923" />
    <path d="m19.53 18.696-.382-.924" />
    <path d="m20.772 13.852.924-.383" />
    <path d="m20.772 16.148.924.383" />
    <circle cx="18" cy="15" r="3" />
    <circle cx="9" cy="7" r="4" />
  </>
);

// Lucide's mail-plus.
const EnvelopePlusMark = glyph(
  <>
    <path d="M22 13V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8" />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    <path d="M19 16v6" />
    <path d="M16 19h6" />
  </>
);

const ListEndMark = glyph(
  <>
    <path d="M16 12H3" />
    <path d="M16 6H3" />
    <path d="M10 18H3" />
    <path d="M21 6v10a2 2 0 0 1-2 2h-5" />
    <path d="m16 20-2-2 2-2" />
  </>
);

const TableMark = glyph(
  <>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M3 10h18" />
    <path d="M3 15h18" />
    <path d="M10 10v10" />
  </>
);

// The Dictionary page's "Hide for me" (Lucide's eye-off).
const EyeOffMark = glyph(
  <>
    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
    <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
    <path d="m2 2 20 20" />
  </>
);

// The chat's Fork action (Lucide's git-fork shape).
const GitForkMark = glyph(
  <>
    <circle cx="12" cy="18" r="3" />
    <circle cx="6" cy="6" r="3" />
    <circle cx="18" cy="6" r="3" />
    <path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9" />
    <path d="M12 12v3" />
  </>
);

// The agent window's controls (Lucide's shapes): expand and collapse the
// modal, read an answer aloud, and the "select text" hint.
const MaximizeMark = glyph(
  <>
    <path d="M8 3H5a2 2 0 0 0-2 2v3" />
    <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
    <path d="M3 16v3a2 2 0 0 0 2 2h3" />
    <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
  </>
);

const MinimizeMark = glyph(
  <>
    <path d="M8 3v3a2 2 0 0 1-2 2H3" />
    <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
    <path d="M3 16h3a2 2 0 0 1 2 2v3" />
    <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
  </>
);

// The voice call's handset (its microphone toggle shares the note recording's MicOff).
const PhoneMark = glyph(
  <path d="M8.5 3.5H5.5a2 2 0 0 0-2 2.2C4.2 13.6 10.4 19.8 18.3 20.5a2 2 0 0 0 2.2-2v-3l-4-1.5-2 2a12 12 0 0 1-6.5-6.5l2-2z" />
);

const VolumeMark = glyph(
  <>
    <path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z" />
    <path d="M16 9a5 5 0 0 1 0 6" />
    <path d="M19.4 18.4a9 9 0 0 0 0-12.8" />
  </>
);

// The note recording's mute toggle (Lucide's mic-off, beside its mic).
const MicOffMark = glyph(
  <>
    <path d="M12 19v3" />
    <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33" />
    <path d="M16.95 16.95A7 7 0 0 1 5 12v-2" />
    <path d="M18.89 13.23A7 7 0 0 0 19 12v-2" />
    <path d="m2 2 20 20" />
    <path d="M9 9v3a3 3 0 0 0 5.12 2.12" />
  </>
);

// The question card's submit arrow (Lucide's arrow-up).
const ArrowUpMark = glyph(
  <>
    <path d="m5 12 7-7 7 7" />
    <path d="M12 19V5" />
  </>
);

// The agent's progress row: Thinking… and Checking answers…, drawn from the
// design's own icons (Lucide's lightbulb and message-circle-question).
const LightbulbMark = glyph(
  <>
    <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
    <path d="M9 18h6" />
    <path d="M10 22h4" />
  </>
);

const MessageCircleQuestionMark = glyph(
  <>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
    <path d="M12 17h.01" />
  </>
);

const TextSelectMark = glyph(
  <>
    <path d="M21 6H3" />
    <path d="M10 12H3" />
    <path d="M10 18H3" />
    <path d="M15 12v8" />
    <path d="M13 12h4" />
    <path d="M13 20h4" />
  </>
);

// The skill icon: a tile on two layers. Each layer is its own group, drawn bottom first,
// so skills/SkillIcon.tsx can drop them in one after another.
const SkillStackMark = glyph(
  <>
    <g data-layer="3">
      <path d="M2.5 16.5 12 21.5l9.5-5" />
    </g>
    <g data-layer="2">
      <path d="M2.5 12 12 17l9.5-5" />
    </g>
    <g data-layer="1">
      <path d="M12 2 2.5 7 12 12l9.5-5L12 2z" />
    </g>
  </>
);

// The sidebar's workspace switcher.
const ChevronsUpDownMark = glyph(
  <>
    <path d="m7 15 5 5 5-5" />
    <path d="m7 9 5-5 5 5" />
  </>
);

// Tone & Style icon (Lucide's palette shape, 24px grid, 2px stroke).
const PaletteMark = glyph(
  <>
    <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
    <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
    <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
    <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
  </>
);

// Voice Assistant screen-region selector: classic crop frame, clearly distinct from Maximize.
const SelectRegionMark = glyph(
  <>
    <path d="M6 2.5v13.5a2 2 0 0 0 2 2h13.5" />
    <path d="M18 21.5V8a2 2 0 0 0-2-2H2.5" />
  </>
);

export const ChevronsUpDown = createIcon("chevrons-up-down", ChevronsUpDownMark);
export const Circle = createIcon("circle", CircleMark);
export const ArrowUp = createIcon("arrow-up", ArrowUpMark);
export const Square = createIcon("square", SquareMark);
export const SquareSlash = createIcon("square-slash", SquareSlashMark);
export const Bold = createIcon("bold", BoldMark);
export const CopyRounded = createIcon("copy-rounded", CopyRoundedMark);
export const EyeOff = createIcon("eye-off", EyeOffMark);
export const FolderRounded = createIcon("folder-rounded", FolderRoundedMark);
export const GitFork = createIcon("git-fork", GitForkMark);
export const Heading = createIcon("heading", HeadingMark);
export const Maximize = createIcon("maximize", MaximizeMark);
export const MessageCircleQuestion = createIcon(
  "message-circle-question",
  MessageCircleQuestionMark
);
export const MicOff = createIcon("mic-off", MicOffMark);
export const Minimize = createIcon("minimize", MinimizeMark);
export const Office = createIcon("office", OfficeMark);
export const Palette = createIcon("palette", PaletteMark);
export const Italic = createIcon("italic", ItalicMark);
export const Lightbulb = createIcon("lightbulb", LightbulbMark);
export const List = createIcon("list", ListMark);
export const ListChecks = createIcon("list-checks", ListChecksMark);
export const ListEnd = createIcon("list-end", ListEndMark);
export const ListOrdered = createIcon("list-ordered", ListOrderedMark);
export const Quote = createIcon("quote", QuoteMark);
export const SelectRegion = createIcon("select-region", SelectRegionMark);
export const SkillStack = createIcon("skill-stack", SkillStackMark);
export const Strikethrough = createIcon("strikethrough", StrikethroughMark);
export const Table = createIcon("table", TableMark);
export const AlignCenter = createIcon("align-center", AlignCenterMark);
export const AlignJustify = createIcon("align-justify", AlignJustifyMark);
export const AlignLeft = createIcon("align-left", AlignLeftMark);
export const AlignRight = createIcon("align-right", AlignRightMark);
export const FontFamily = createIcon("font-family", FontFamilyMark);
export const Highlighter = createIcon("highlighter", HighlighterMark);
export const RubyText = createIcon("ruby-text", RubyTextMark);
export const Subscript = createIcon("subscript", SubscriptMark);
export const Superscript = createIcon("superscript", SuperscriptMark);
export const TextColor = createIcon("text-color", TextColorMark);
export const TextSelect = createIcon("text-select", TextSelectMark);
export const UserMinus = createIcon("user-minus", UserMinusMark);
export const DoorOpen = createIcon("door-open", DoorOpenMark);
export const UserXmark = createIcon("user-xmark", UserXmarkMark);
export const UserSettings = createIcon("user-settings", UserSettingsMark);
export const EnvelopePlus = createIcon("envelope-plus", EnvelopePlusMark);
export const Volume = createIcon("volume", VolumeMark);
export const Phone = createIcon("phone", PhoneMark);
