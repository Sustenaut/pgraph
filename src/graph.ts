// Several layers' files brought together into one graph. Each layer keeps
// its own ids (its prefix); a link may end in another layer's file, and when
// that file is not loaded the link ends at a stub named by the link's label.
// Links between layers go one way: the layers' links_to may not form a cycle.
import Graph from "graphology";
import { FormatError, layerOf, readGraph, type GraphFile, type Value } from "./format";

export interface NodeData {
  kind: string;
  label: string;
  layer: string;
  parent: string | null;
  summary: string;
  tags: string[];
  fields: Record<string, Value>;
  /** A node named by a link whose own file is not loaded. */
  stub: boolean;
  /** How many parents are above it. */
  depth: number;
}

export interface LinkData {
  kind: string;
  weight: number;
}

export type PGraph = Graph<NodeData, LinkData>;

function noCycle(files: GraphFile[]) {
  const next = new Map(files.map((f) => [f.layer, f.links_to ?? []]));
  const state = new Map<string, "open" | "done">();
  const visit = (layer: string, path: string[]) => {
    if (state.get(layer) === "done") return;
    if (state.get(layer) === "open")
      throw new FormatError(`layers link back to each other: ${[...path, layer].join(" → ")}`);
    state.set(layer, "open");
    for (const to of next.get(layer) ?? []) visit(to, [...path, layer]);
    state.set(layer, "done");
  };
  for (const layer of [...next.keys()].sort()) visit(layer, []);
}

/** Reads the files and joins them into one graph, or refuses. */
export function load(inputs: unknown[]): PGraph {
  const files = inputs.map(readGraph);
  const layers = new Set<string>();
  for (const f of files) {
    if (layers.has(f.layer)) throw new FormatError(`two files are of the layer "${f.layer}"`);
    layers.add(f.layer);
  }
  noCycle(files);

  const graph: PGraph = new Graph({ type: "directed", multi: true, allowSelfLoops: false });
  const sorted = files.flatMap((f) => f.nodes.map((n) => ({ n, layer: f.layer }))).sort((a, b) => cmp(a.n.id, b.n.id));
  for (const { n, layer } of sorted) {
    graph.addNode(n.id, {
      kind: n.kind,
      label: n.label,
      layer,
      parent: n.parent ?? null,
      summary: n.summary ?? "",
      tags: n.tags ?? [],
      fields: n.fields ?? {},
      stub: false,
      depth: 0,
    });
  }
  graph.forEachNode((id) => {
    let d = 0;
    for (let p = graph.getNodeAttribute(id, "parent"); p; p = graph.getNodeAttribute(p, "parent")) d++;
    graph.setNodeAttribute(id, "depth", d);
  });
  // In full order, label too, so a stub takes the same name whatever order the files come in.
  const links = files
    .flatMap((f) => f.links)
    .sort(
      (a, b) =>
        cmp(a.source, b.source) || cmp(a.target, b.target) || cmp(a.kind, b.kind) || cmp(a.label ?? "", b.label ?? ""),
    );
  for (const l of links) {
    if (l.source === l.target) continue;
    if (!graph.hasNode(l.target)) {
      graph.addNode(l.target, {
        kind: "stub",
        label: l.label ?? l.target.slice(layerOf(l.target).length + 1),
        layer: layerOf(l.target),
        parent: null,
        summary: "",
        tags: [],
        fields: {},
        stub: true,
        depth: 0,
      });
    }
    graph.addEdge(l.source, l.target, { kind: l.kind, weight: l.weight ?? 1 });
  }
  return graph;
}

/** Text order that does not depend on the reader's locale. */
export const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
