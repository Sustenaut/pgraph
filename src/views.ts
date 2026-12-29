// Which nodes and links a view holds: the top of the graph, the inside of a
// centre, or what is around it. Nothing here draws, so it all runs in Node.
// Every fact comes from the files; nothing is inferred.
import { cmp, type NodeData, type PGraph } from "./graph";

export type Mode = "inside" | "around";

export interface ViewNode {
  key: string;
  attrs: NodeData;
  /** Outside the view's own nodes, shown because a link ends there. */
  outside: boolean;
  /** Links from the centre: positive for what it uses, negative for what uses it. */
  distance: number | null;
}

export interface ViewLink {
  key: string;
  source: string;
  target: string;
  kind: string;
  /** How many links of the files this one stands for. */
  weight: number;
}

export interface View {
  id: string;
  centre: string | null;
  mode: Mode;
  nodes: ViewNode[];
  links: ViewLink[];
}

const parentOf = (g: PGraph, n: string) => g.getNodeAttribute(n, "parent");

/** The node's ancestor at `depth`, or the node itself when it is not that deep. */
function at(g: PGraph, n: string, depth: number): string {
  let key = n;
  while (g.getNodeAttribute(key, "depth") > depth) key = parentOf(g, key) as string;
  return key;
}

/** Whether `n` is `top` or sits inside it. */
function within(g: PGraph, n: string, top: string): boolean {
  for (let k: string | null = n; k; k = parentOf(g, k)) if (k === top) return true;
  return false;
}

export const children = (g: PGraph, key: string) => g.filterNodes((_, a) => a.parent === key);

export const hasInside = (g: PGraph, key: string) => g.someNode((_, a) => a.parent === key);

function item(g: PGraph, key: string, outside = false): ViewNode {
  return { key, attrs: g.getNodeAttributes(key), outside, distance: null };
}

/** Parallel links of one kind become one, which counts them. */
function bundle(list: { source: string; target: string; kind: string; weight: number }[]): ViewLink[] {
  const links = new Map<string, ViewLink>();
  for (const { source, target, kind, weight } of list) {
    if (source === target) continue;
    const key = `${kind}:${source}>${target}`;
    const l = links.get(key) ?? { key, source, target, kind, weight: 0 };
    l.weight += weight;
    links.set(key, l);
  }
  return [...links.values()].sort((a, b) => cmp(a.key, b.key));
}

function folded(g: PGraph, fold: (n: string) => string | null) {
  const list: { source: string; target: string; kind: string; weight: number }[] = [];
  g.forEachEdge((_, a, s, t) => {
    const fs = fold(s),
      ft = fold(t);
    if (fs && ft) list.push({ source: fs, target: ft, kind: a.kind, weight: a.weight });
  });
  return bundle(list);
}

function distances(view: View) {
  if (!view.centre) return;
  const byKey = new Map(view.nodes.map((n) => [n.key, n]));
  const out = new Map<string, string[]>(),
    inn = new Map<string, string[]>();
  for (const l of view.links) {
    out.set(l.source, [...(out.get(l.source) ?? []), l.target]);
    inn.set(l.target, [...(inn.get(l.target) ?? []), l.source]);
  }
  const centre = byKey.get(view.centre);
  if (centre) centre.distance = 0;
  for (const [next, sign] of [
    [out, 1],
    [inn, -1],
  ] as const) {
    let frontier = [view.centre];
    const seen = new Set(frontier);
    for (let d = 1; frontier.length; d++) {
      const more: string[] = [];
      for (const n of frontier)
        for (const m of next.get(n) ?? []) {
          if (seen.has(m)) continue;
          seen.add(m);
          more.push(m);
          const it = byKey.get(m);
          if (it && it.distance === null) it.distance = sign * d;
        }
      frontier = more;
    }
  }
}

/** The nodes no other node holds, links folded up to them. */
export function top(g: PGraph): View {
  const nodes = g.filterNodes((_, a) => a.parent === null).map((k) => item(g, k));
  return { id: "top", centre: null, mode: "inside", nodes, links: folded(g, (n) => at(g, n, 0)) };
}

/**
 * What a node holds: its children, links folded up to them, and, as outside
 * nodes, what they link to elsewhere, folded to the top.
 */
export function inside(g: PGraph, centre: string): View {
  const own = new Set(children(g, centre));
  const depth = g.getNodeAttribute(centre, "depth") + 1;
  const fold = (n: string) => (within(g, n, centre) && n !== centre ? at(g, n, depth) : at(g, n, 0));
  const links = folded(g, fold).filter((l) => own.has(l.source) || own.has(l.target));
  const nodes = new Map([...own].map((k) => [k, item(g, k)]));
  for (const l of links) for (const k of [l.source, l.target]) if (!nodes.has(k)) nodes.set(k, item(g, k, true));
  return { id: `${centre}~inside`, centre, mode: "inside", nodes: [...nodes.values()], links };
}

/**
 * Everything within `reach` links of the centre, what it uses and what uses
 * it each walked on its own, at the centre's own depth: around a package one
 * sees packages, around a cublet cublets.
 */
export function around(g: PGraph, centre: string, reach: number): View {
  const depth = g.getNodeAttribute(centre, "depth");
  const all = folded(g, (n) => at(g, n, depth));
  const keep = new Set([centre]);
  for (const [from, to] of [
    ["source", "target"],
    ["target", "source"],
  ] as const) {
    let frontier = new Set([centre]);
    for (let i = 0; i < reach && frontier.size; i++) {
      const more = new Set<string>();
      for (const l of all) if (frontier.has(l[from]) && !keep.has(l[to])) more.add(l[to]);
      more.forEach((m) => keep.add(m));
      frontier = more;
    }
  }
  const view: View = {
    id: `${centre}~around`,
    centre,
    mode: "around",
    nodes: [...keep].sort(cmp).map((k) => item(g, k)),
    links: all.filter((l) => keep.has(l.source) && keep.has(l.target)),
  };
  distances(view);
  return view;
}

/** The view for a centre and a mode; a node that holds nothing is seen around. */
export function view(g: PGraph, centre: string | null, mode: Mode, reach: number): View {
  if (!centre || !g.hasNode(centre)) return top(g);
  if (mode === "around" || !hasInside(g, centre)) return around(g, centre, reach);
  return inside(g, centre);
}

/** Nodes whose label, id or summary holds the text, best first. */
export function search(g: PGraph, text: string, limit = 12): string[] {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const hits: { key: string; score: number }[] = [];
  g.forEachNode((key, a) => {
    if (a.stub) return;
    const label = a.label.toLowerCase();
    const at = `${label} ${key.toLowerCase()} ${a.summary.toLowerCase()}`.indexOf(q);
    if (at >= 0) hits.push({ key, score: (label.startsWith(q) ? 0 : 1) + a.depth / 100 + at / 1e6 });
  });
  return hits
    .sort((x, y) => x.score - y.score || cmp(x.key, y.key))
    .slice(0, limit)
    .map((h) => h.key);
}

/** In one view, what a node uses or is used by, up to `steps` links away. */
export function reach(v: View, start: string, direction: "uses" | "used-by", steps: number) {
  const next = new Map<string, { to: string; link: string }[]>();
  for (const l of v.links) {
    const [from, to] = direction === "uses" ? [l.source, l.target] : [l.target, l.source];
    next.set(from, [...(next.get(from) ?? []), { to, link: l.key }]);
  }
  const nodes = new Set([start]);
  const links = new Set<string>();
  let frontier = [start];
  for (let i = 0; i < steps && frontier.length; i++) {
    const more: string[] = [];
    for (const n of frontier)
      for (const { to, link } of next.get(n) ?? []) {
        links.add(link);
        if (!nodes.has(to)) {
          nodes.add(to);
          more.push(to);
        }
      }
    frontier = more;
  }
  return { nodes, links };
}

/**
 * What a node and everything inside it link to, and from. A node that holds
 * others is seen at its own depth, as around it; one that holds nothing
 * names each node it links to.
 */
export function neighbours(g: PGraph, key: string) {
  const depth = hasInside(g, key) ? g.getNodeAttribute(key, "depth") : Infinity;
  const uses = new Set<string>(),
    usedBy = new Set<string>();
  g.forEachEdge((_, __, s, t) => {
    const fs = at(g, s, depth),
      ft = at(g, t, depth);
    if (fs === ft) return;
    if (fs === key) uses.add(ft);
    if (ft === key) usedBy.add(fs);
  });
  return { uses: [...uses].sort(cmp), usedBy: [...usedBy].sort(cmp) };
}

/** The node and its parents, outermost first: the breadcrumb. */
export function path(g: PGraph, key: string): string[] {
  const out: string[] = [];
  for (let k: string | null = key; k; k = parentOf(g, k)) out.unshift(k);
  return out;
}
