// Where the nodes of a view sit. The viewer works this out; a graph file
// holds no positions. The same view always gets the same picture: nodes are
// taken in id order and nothing is left to chance, so a view looks the same
// from night to night. A layout places nodes only; it never adds or removes one.
import Graph from "graphology";
import forceAtlas2 from "graphology-layout-forceatlas2";
import noverlap from "graphology-layout-noverlap";
import { cmp } from "./graph";
import type { View } from "./views";

export type Positions = Record<string, { x: number; y: number }>;

export interface Placed {
  positions: Positions;
  /** Links a layered layout drew against the flow to break a cycle. */
  broken: string[];
}

export const LAYOUTS = ["layered", "radial", "force", "circular"] as const;
export type LayoutName = (typeof LAYOUTS)[number];

const label = (v: View) => {
  const by = new Map(v.nodes.map((n) => [n.key, n.attrs.label.toLowerCase()]));
  return (a: string, b: string) => cmp(by.get(a) ?? "", by.get(b) ?? "") || cmp(a, b);
};

/** Rows from the top, each centred, a wide row wrapped. */
function rows(groups: string[][], wrap = 14): Positions {
  const pos: Positions = {};
  const widest = Math.min(Math.max(1, ...groups.map((g) => g.length)), wrap);
  let y = 0;
  for (const group of groups) {
    const lines = Math.max(1, Math.ceil(group.length / wrap));
    const per = Math.ceil(group.length / lines);
    group.forEach((key, i) => {
      const line = Math.floor(i / per),
        j = i % per,
        n = Math.min(per, group.length - line * per);
      pos[key] = { x: (((j + 0.5 + (line % 2) * 0.5) * widest) / n) * 10, y: -(y + line * 8 + (j % 2) * 3) };
    });
    y += 18 + (lines - 1) * 8;
  }
  return pos;
}

/**
 * The links that close a cycle, found by a walk in id order: each is a link
 * back to a node the walk is still inside. Turning them round leaves no cycle.
 */
export function cycleBreaks(v: View): string[] {
  const out = new Map<string, { to: string; key: string }[]>();
  for (const l of v.links) out.set(l.source, [...(out.get(l.source) ?? []), { to: l.target, key: l.key }]);
  const state = new Map<string, 1 | 2>();
  const broken: string[] = [];
  const keys = v.nodes.map((n) => n.key).sort(cmp);
  for (const start of keys) {
    if (state.has(start)) continue;
    // An explicit stack, so a long chain cannot overflow the call stack.
    const stack: { key: string; next: number }[] = [{ key: start, next: 0 }];
    state.set(start, 1);
    while (stack.length) {
      const top = stack[stack.length - 1];
      const edges = out.get(top.key) ?? [];
      if (top.next >= edges.length) {
        state.set(top.key, 2);
        stack.pop();
        continue;
      }
      const { to, key } = edges[top.next++];
      const s = state.get(to);
      if (s === 1) broken.push(key);
      else if (s === undefined) {
        state.set(to, 1);
        stack.push({ key: to, next: 0 });
      }
    }
  }
  return broken.sort(cmp);
}

/**
 * Layered: what uses sits above what it uses. Around a centre, rows are the
 * distance from it; otherwise each node's row is its longest chain from the
 * top, with cycles broken by `cycleBreaks` and those links marked.
 */
export function layered(v: View): Placed {
  const order = label(v);
  if (v.centre && v.nodes.some((n) => n.distance !== null)) {
    const groups = new Map<number, string[]>();
    for (const n of v.nodes) groups.set(n.distance ?? 0, [...(groups.get(n.distance ?? 0) ?? []), n.key]);
    const ordered = [...groups.keys()].sort((a, b) => a - b).map((d) => groups.get(d)!.sort(order));
    return { positions: rows(ordered), broken: [] };
  }
  const broken = new Set(cycleBreaks(v));
  const into = new Map<string, string[]>();
  for (const l of v.links) {
    const [s, t] = broken.has(l.key) ? [l.target, l.source] : [l.source, l.target];
    into.set(t, [...(into.get(t) ?? []), s]);
  }
  const rank = new Map<string, number>();
  const rankOf = (k: string): number => {
    const known = rank.get(k);
    if (known !== undefined) return known;
    rank.set(k, 0);
    let r = 0;
    for (const s of into.get(k) ?? []) r = Math.max(r, rankOf(s) + 1);
    rank.set(k, r);
    return r;
  };
  const keys = v.nodes.map((n) => n.key).sort(cmp);
  keys.forEach(rankOf);
  const groups: string[][] = [];
  for (const k of keys) (groups[rank.get(k)!] ??= []).push(k);
  // Each row in the order of its users' places above, then by label.
  const place = new Map<string, number>();
  const ordered = groups
    .filter((g) => g)
    .map((g) => {
      const mean = (k: string) => {
        const above = (into.get(k) ?? []).map((s) => place.get(s)).filter((x): x is number => x !== undefined);
        return above.length ? above.reduce((a, b) => a + b, 0) / above.length : Infinity;
      };
      const row = [...g].sort((a, b) => mean(a) - mean(b) || order(a, b));
      row.forEach((k, i) => place.set(k, i / Math.max(1, row.length - 1)));
      return row;
    });
  return { positions: rows(ordered), broken: [...broken] };
}

/** Radial: the centre in the middle, a ring per link away; what uses it above, what it uses below. */
export function radial(v: View): Placed {
  const order = label(v);
  const pos: Positions = {};
  if (!v.centre || !v.nodes.some((n) => n.key === v.centre)) {
    // No centre in the view: rings by layer, the top inside.
    const { positions, broken } = layered(v);
    const ys = [...new Set(Object.values(positions).map((p) => Math.round(p.y)))].sort((a, b) => b - a);
    const rings = new Map<number, [string, number][]>();
    for (const [k, p] of Object.entries(positions)) {
      const r = ys.indexOf(Math.round(p.y));
      rings.set(r, [...(rings.get(r) ?? []), [k, p.x]]);
    }
    for (const [r, list] of rings) {
      list.sort((a, b) => a[1] - b[1] || cmp(a[0], b[0]));
      list.forEach(([k], i) => {
        const angle = (2 * Math.PI * i) / list.length;
        pos[k] = { x: (r + 1) * 30 * Math.cos(angle), y: (r + 1) * 30 * Math.sin(angle) };
      });
    }
    return { positions: pos, broken };
  }
  const rings = new Map<number, string[]>();
  for (const n of v.nodes) rings.set(n.distance ?? 99, [...(rings.get(n.distance ?? 99) ?? []), n.key]);
  for (const [d, list] of rings) {
    list.sort(order);
    if (d === 0) {
      pos[list[0]] = { x: 0, y: 0 };
      continue;
    }
    const r = Math.abs(d) * 40;
    const [from, to] = d < 0 ? [Math.PI * 0.05, Math.PI * 0.95] : [Math.PI * 1.05, Math.PI * 1.95];
    list.forEach((k, i) => {
      const t = list.length === 1 ? 0.5 : i / (list.length - 1);
      const angle = from + (to - from) * t;
      pos[k] = { x: r * Math.cos(angle), y: r * Math.sin(angle) };
    });
  }
  return { positions: pos, broken: [] };
}

/** Circular: every node on one circle, in label order. */
export function circular(v: View): Placed {
  const keys = v.nodes.map((n) => n.key).sort(label(v));
  const positions = Object.fromEntries(
    keys.map((k, i) => {
      const angle = (2 * Math.PI * i) / keys.length;
      return [k, { x: 100 * Math.cos(angle), y: 100 * Math.sin(angle) }];
    }),
  );
  return { positions, broken: [] };
}

/** Force: ForceAtlas2 from the circle, a fixed number of steps, then nodes pushed apart. */
export function force(v: View): Placed {
  const g = new Graph({ multi: true });
  const start = circular(v).positions;
  for (const k of v.nodes.map((n) => n.key).sort(cmp)) g.addNode(k, { ...start[k], size: 4 });
  for (const l of v.links) g.addEdge(l.source, l.target, { weight: Math.log2(1 + l.weight) });
  const settings = forceAtlas2.inferSettings(g);
  forceAtlas2.assign(g, {
    iterations: 300,
    settings: { ...settings, strongGravityMode: true, gravity: 0.6, barnesHutOptimize: g.order > 200 },
  });
  noverlap.assign(g, { maxIterations: 100, settings: { margin: 2, ratio: 1 } });
  const positions: Positions = {};
  g.forEachNode((k, a) => {
    positions[k] = { x: a.x, y: a.y };
  });
  return { positions, broken: [] };
}

export function layout(name: LayoutName, v: View): Placed {
  return { layered, radial, force, circular }[name](v);
}
