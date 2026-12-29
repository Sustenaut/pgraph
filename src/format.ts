// The graph file: what a layer writes and pgraph reads. A layer never
// imports pgraph's code; it writes a file that passes schema/graph-1.json,
// and this module reads it, refusing what does not fit, so the schema and the
// reader hold the same rules (a test runs both over the same files).

export type Value = string | number | boolean | null | Value[] | { [key: string]: Value };

export interface GraphNode {
  id: string;
  kind: string;
  label: string;
  parent?: string | null;
  summary?: string;
  tags?: string[];
  fields?: Record<string, Value>;
}

export interface GraphLink {
  source: string;
  target: string;
  kind: string;
  weight?: number;
  /** What to call the target when its file is not loaded. */
  label?: string;
}

export interface GraphFile {
  format: 1;
  /** The prefix of every id in the file: `code`, `infra`, `publet`. */
  layer: string;
  /** The layers whose nodes a link in this file may end at. */
  links_to?: string[];
  made?: { by: string; at?: string; from?: { repo: string; commit: string }[] };
  nodes: GraphNode[];
  links: GraphLink[];
}

/** The graph file format this pgraph writes about, and every one it reads. */
export const GRAPH_FORMAT = 1;
export const GRAPH_FORMATS: readonly number[] = [1];

/**
 * Each step brings a file up one format: UPGRADES[n] takes format n to n + 1.
 * A file of an older format is brought up step by step, as config blocks are.
 */
export const UPGRADES: Record<number, (file: Record<string, unknown>) => Record<string, unknown>> = {};

export const NAME = /^[a-z][a-z0-9-]*$/;

export class FormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FormatError";
  }
}

function fail(message: string): never {
  throw new FormatError(message);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function only(where: string, data: Record<string, unknown>, keys: string[]) {
  for (const key of Object.keys(data)) if (!keys.includes(key)) fail(`${where} has an unknown key "${key}"`);
}

function text(where: string, v: unknown, empty = false): string {
  if (typeof v !== "string" || (!empty && v === "")) fail(`${where} must be ${empty ? "text" : "non-empty text"}`);
  return v as string;
}

function name(where: string, v: unknown): string {
  if (typeof v !== "string" || !NAME.test(v)) fail(`${where} must be a lower-case name such as "code" or "cublet"`);
  return v as string;
}

function value(where: string, v: unknown, depth = 0): void {
  if (depth > 8) fail(`${where} is nested too deep`);
  if (v === null || typeof v === "string" || typeof v === "boolean") return;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) fail(`${where} must be a finite number`);
    return;
  }
  if (Array.isArray(v)) return v.forEach((x, i) => value(`${where}.${i}`, x, depth + 1));
  if (isObject(v)) return Object.entries(v).forEach(([k, x]) => value(`${where}.${k}`, x, depth + 1));
  fail(`${where} must be JSON`);
}

/** The layer an id belongs to: the part before its first colon. */
export const layerOf = (id: string) => id.slice(0, Math.max(0, id.indexOf(":")));

function upgrade(data: Record<string, unknown>): Record<string, unknown> {
  const format = data.format;
  if (typeof format !== "number" || !Number.isInteger(format)) fail("the file has no format number");
  if (!GRAPH_FORMATS.includes(format as number))
    fail(`graph format ${format} is not one this pgraph reads (it reads ${GRAPH_FORMATS.join(", ")})`);
  let file = data;
  for (let n = format as number; n < GRAPH_FORMAT; n++) file = UPGRADES[n]({ ...file });
  return file;
}

/** Reads one graph file, of the present format or an older one, or refuses it. */
export function readGraph(input: unknown): GraphFile {
  if (!isObject(input)) return fail("a graph file is a JSON object");
  const data = upgrade(input);
  only("the file", data, ["format", "layer", "links_to", "made", "nodes", "links"]);
  const layer = name("layer", data.layer);
  const linksTo = data.links_to === undefined ? [] : data.links_to;
  if (!Array.isArray(linksTo)) fail("links_to must be a list of layers");
  (linksTo as unknown[]).forEach((l, i) => name(`links_to.${i}`, l));
  if ((linksTo as string[]).includes(layer)) fail(`links_to names the file's own layer "${layer}"`);
  if (data.made !== undefined) {
    if (!isObject(data.made)) fail("made must be an object");
    const made = data.made as Record<string, unknown>;
    only("made", made, ["by", "at", "from"]);
    text("made.by", made.by);
    if (made.at !== undefined) text("made.at", made.at);
    if (made.from !== undefined) {
      if (!Array.isArray(made.from)) fail("made.from must be a list");
      (made.from as unknown[]).forEach((f, i) => {
        if (!isObject(f)) fail(`made.from.${i} must be an object`);
        only(`made.from.${i}`, f as Record<string, unknown>, ["repo", "commit"]);
        text(`made.from.${i}.repo`, (f as Record<string, unknown>).repo);
        text(`made.from.${i}.commit`, (f as Record<string, unknown>).commit);
      });
    }
  }
  if (!Array.isArray(data.nodes)) fail("nodes must be a list");
  if (!Array.isArray(data.links)) fail("links must be a list");

  const ids = new Set<string>();
  const nodes = data.nodes as unknown[];
  nodes.forEach((n, i) => {
    const where = `nodes.${i}`;
    if (!isObject(n)) fail(`${where} must be an object`);
    const node = n as Record<string, unknown>;
    only(where, node, ["id", "kind", "label", "parent", "summary", "tags", "fields"]);
    const id = text(`${where}.id`, node.id);
    if (!id.startsWith(`${layer}:`) || id.length === layer.length + 1)
      fail(`${where}.id "${id}" must start with the layer's prefix "${layer}:"`);
    if (ids.has(id)) fail(`${where}.id "${id}" is there twice`);
    ids.add(id);
    name(`${where}.kind`, node.kind);
    text(`${where}.label`, node.label);
    if (node.parent !== undefined && node.parent !== null) text(`${where}.parent`, node.parent);
    if (node.summary !== undefined) text(`${where}.summary`, node.summary, true);
    if (node.tags !== undefined) {
      if (!Array.isArray(node.tags)) fail(`${where}.tags must be a list`);
      (node.tags as unknown[]).forEach((t, j) => name(`${where}.tags.${j}`, t));
    }
    if (node.fields !== undefined) {
      if (!isObject(node.fields)) fail(`${where}.fields must be an object`);
      value(`${where}.fields`, node.fields);
    }
  });

  // Parents are in the same file, and no node is its own ancestor.
  const parentOf = new Map<string, string>();
  for (const n of nodes as GraphNode[]) {
    if (!n.parent) continue;
    if (!ids.has(n.parent)) fail(`the parent "${n.parent}" of "${n.id}" is not in the file`);
    parentOf.set(n.id, n.parent);
  }
  for (const id of ids) {
    const seen = new Set([id]);
    for (let p = parentOf.get(id); p; p = parentOf.get(p)) {
      if (seen.has(p)) fail(`"${id}" is inside itself`);
      seen.add(p);
    }
  }

  (data.links as unknown[]).forEach((l, i) => {
    const where = `links.${i}`;
    if (!isObject(l)) fail(`${where} must be an object`);
    const link = l as Record<string, unknown>;
    only(where, link, ["source", "target", "kind", "weight", "label"]);
    const source = text(`${where}.source`, link.source);
    const target = text(`${where}.target`, link.target);
    name(`${where}.kind`, link.kind);
    if (!ids.has(source)) fail(`${where} starts at "${source}", which is not in the file`);
    const to = layerOf(target);
    if (to === layer) {
      if (!ids.has(target)) fail(`${where} ends at "${target}", which is not in the file`);
    } else if (!(linksTo as string[]).includes(to)) {
      fail(`${where} ends in the layer "${to || target}", which links_to does not name`);
    }
    if (link.weight !== undefined) {
      const w = link.weight;
      if (typeof w !== "number" || !Number.isInteger(w) || w < 1)
        fail(`${where}.weight must be a whole number above 0`);
    }
    if (link.label !== undefined) text(`${where}.label`, link.label);
  });

  return data as unknown as GraphFile;
}
