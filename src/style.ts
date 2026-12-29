// How each node and link of a view looks, from the layers' kinds. Kept
// apart from the drawing so that it runs in Node.
import { cmp, type PGraph } from "./graph";
import { PALETTE, type Kinds } from "./kinds";
import type { View } from "./views";

export interface NodeStyle {
  label: string;
  colour: string;
  icon: string;
  size: number;
  /** What the legend calls it. */
  kind: string;
}

export interface LinkStyle {
  label: string;
  colour: string;
  size: number;
}

const GREY = "#868e96";
const LINK = "#c9ced6";

/** The colour for each value of a `colour_by` field, in value order, so it stays put. */
function palette(g: PGraph, kinds: Kinds) {
  const values = new Map<string, Set<string>>();
  g.forEachNode((_, a) => {
    const by = kinds.kind(a.layer, a.kind).colour_by;
    const v = by && Object.hasOwn(a.fields, by) ? a.fields[by] : undefined;
    if (by && typeof v === "string") values.set(by, (values.get(by) ?? new Set()).add(v));
  });
  const colours = new Map<string, string>();
  for (const [by, set] of values)
    [...set].sort(cmp).forEach((v, i) => colours.set(`${by}=${v}`, PALETTE[i % PALETTE.length]));
  return colours;
}

export function styles(g: PGraph, kinds: Kinds, v: View) {
  const colours = palette(g, kinds);
  const nodes = new Map<string, NodeStyle>();
  for (const n of v.nodes) {
    const a = n.attrs;
    const k = kinds.kind(a.layer, a.kind);
    let icon = a.stub ? "circle-dashed" : k.icon;
    for (const t of a.tags) icon = kinds.tag(a.layer, t)?.icon ?? icon;
    const by = k.colour_by && Object.hasOwn(a.fields, k.colour_by) ? a.fields[k.colour_by] : undefined;
    const colour = a.stub
      ? GREY
      : ((typeof by === "string" ? colours.get(`${k.colour_by}=${by}`) : undefined) ?? k.colour ?? GREY);
    const base = k.size ?? 4;
    const size = n.key === v.centre ? base * 1.5 : n.outside ? base * 0.75 : base;
    nodes.set(n.key, { label: a.label, colour, icon, size, kind: a.stub ? "not loaded" : k.label });
  }
  const links = new Map<string, LinkStyle>();
  const layerOf = new Map(v.nodes.map((n) => [n.key, n.attrs.layer]));
  for (const l of v.links) {
    const lk = kinds.link(layerOf.get(l.source) ?? "", l.kind);
    links.set(l.key, { label: lk.label, colour: lk.colour ?? LINK, size: Math.min(0.6 + Math.log2(l.weight), 5) });
  }
  return { nodes, links };
}

/** One entry per kind shown, in the order first seen. */
export function legend(styled: Map<string, NodeStyle>) {
  const seen = new Map<string, string>();
  for (const s of styled.values()) if (!seen.has(s.kind)) seen.set(s.kind, s.icon);
  return [...seen].map(([kind, icon]) => ({ kind, icon }));
}
