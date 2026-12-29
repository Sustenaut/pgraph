// Where a person is, as a short text a page can keep in its address: the
// centre, how it is seen, and the node picked. The page chooses where it goes.
import type { Mode } from "./views";

export interface State {
  centre: string | null;
  mode: Mode;
  selected: string | null;
}

export const START: State = { centre: null, mode: "inside", selected: null };

/** `centre--mode[--selected]`, each id encoded; the start is empty. */
export function writeState(s: State): string {
  if (!s.centre) return s.selected ? `--inside--${encodeURIComponent(s.selected)}` : "";
  const parts = [encodeURIComponent(s.centre), s.mode];
  if (s.selected) parts.push(encodeURIComponent(s.selected));
  return parts.join("--");
}

/** Reads what writeState wrote; anything else is the start. */
export function readState(text: string): State {
  const parts = text.replace(/^#/, "").split("--");
  if (parts.length < 2 || parts.length > 3 || (parts[1] !== "inside" && parts[1] !== "around")) return START;
  try {
    const centre = parts[0] ? decodeURIComponent(parts[0]) : null;
    const selected = parts[2] ? decodeURIComponent(parts[2]) : null;
    return { centre, mode: centre ? (parts[1] as Mode) : "inside", selected };
  } catch {
    return START;
  }
}
