// A layer's kinds: how each kind of node looks and what its panel shows.
// Kinds are data and can never become code, since they are drawn inside a
// signed-in page: an icon is a name from pgraph's own set, never SVG; a link
// is https to a host the file names, each value encoded; a panel section
// names a field and a way to show it, never HTML. This module refuses any
// other shape, and `href` checks every link again when it is filled in.
import icons from "./icons.json";
import { FormatError, NAME, type Value } from "./format";

export const KINDS_FORMAT = 1;
export const KINDS_FORMATS: readonly number[] = [1];

export const SHOWS = ["text", "list", "code", "tags"] as const;
export type Show = (typeof SHOWS)[number];

export interface Template {
  /** Text with `{field}` places; `{field*}` keeps the slashes of a path. */
  label: string;
  href: string;
}

export interface Section {
  title: string;
  field: string;
  show: Show;
  /** For a list of objects: what each item reads, and where it leads. */
  item?: { text: string; note?: string; href?: string };
}

export interface Kind {
  label: string;
  icon: string;
  colour?: string;
  /** A field whose value picks the colour from pgraph's palette. */
  colour_by?: string;
  size?: number;
  open?: Template[];
  sections?: Section[];
}

export interface LinkKind {
  label: string;
  colour?: string;
}

export interface KindsFile {
  format: 1;
  layer: string;
  /** The only hosts a link may lead to. */
  hosts: string[];
  kinds: Record<string, Kind>;
  links?: Record<string, LinkKind>;
  /** A tag that changes a node's icon, such as "uncovered". */
  tags?: Record<string, { label: string; icon?: string }>;
}

export const ICONS: Record<string, string> = icons.icons;
export const PALETTE = ["#3b82c4", "#2f9e6e", "#c2255c", "#e8590c", "#7048e8", "#0c8599", "#a61e4d", "#5c940d"];
export const PLAIN: Kind = { label: "node", icon: "circle", colour: "#868e96" };

const COLOUR = /^#[0-9a-f]{6}$/;
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const PLACE = /\{([a-z_][a-z0-9_]*)(\*?)\}/g;

function fail(message: string): never {
  throw new FormatError(message);
}
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function only(where: string, data: Record<string, unknown>, keys: string[]) {
  for (const key of Object.keys(data)) if (!keys.includes(key)) fail(`${where} has an unknown key "${key}"`);
}

function text(where: string, v: unknown): string {
  if (typeof v !== "string" || v === "") fail(`${where} must be non-empty text`);
  return v as string;
}

/** Plain text with places in it: no markup at all. */
function words(where: string, v: unknown): string {
  const t = text(where, v);
  if (/[<>]/.test(t)) fail(`${where} may not hold < or >`);
  return t;
}

function templateHref(where: string, v: unknown, hosts: string[]): string {
  const t = text(where, v);
  const m = /^https:\/\/([^/{}?#]+)\//.exec(t);
  if (!m) fail(`${where} must start with https:// and a host, then /`);
  if (!hosts.includes(m![1])) fail(`${where} leads to ${m![1]}, which hosts does not name`);
  if (/[<>"'\s\\]/.test(t)) fail(`${where} may not hold spaces, quotes, < or >`);
  return t;
}

function icon(where: string, v: unknown) {
  if (typeof v !== "string" || !Object.hasOwn(ICONS, v))
    fail(`${where} must be one of pgraph's icons (${Object.keys(ICONS).join(", ")})`);
}

/** Reads one layer's kinds, or refuses them. */
export function readKinds(input: unknown): KindsFile {
  if (!isObject(input)) return fail("a kinds file is a JSON object");
  const format = input.format;
  if (typeof format !== "number" || !KINDS_FORMATS.includes(format))
    fail(`kinds format ${String(format)} is not one this pgraph reads (it reads ${KINDS_FORMATS.join(", ")})`);
  only("the kinds file", input, ["format", "layer", "hosts", "kinds", "links", "tags"]);
  if (typeof input.layer !== "string" || !NAME.test(input.layer)) fail("layer must be a lower-case name");
  if (!Array.isArray(input.hosts)) fail("hosts must be a list");
  const hosts = input.hosts as unknown[];
  hosts.forEach((h, i) => {
    if (typeof h !== "string" || !HOST.test(h)) fail(`hosts.${i} must be a host name such as github.com`);
  });
  if (!isObject(input.kinds)) fail("kinds must be an object");
  for (const [name, k] of Object.entries(input.kinds)) {
    const where = `kinds.${name}`;
    if (!NAME.test(name)) fail(`${where}: a kind's name must be a lower-case name`);
    if (!isObject(k)) fail(`${where} must be an object`);
    only(where, k, ["label", "icon", "colour", "colour_by", "size", "open", "sections"]);
    words(`${where}.label`, k.label);
    icon(`${where}.icon`, k.icon);
    if (k.colour !== undefined && (typeof k.colour !== "string" || !COLOUR.test(k.colour)))
      fail(`${where}.colour must be #rrggbb`);
    if (k.colour_by !== undefined && (typeof k.colour_by !== "string" || !/^[a-z_][a-z0-9_]*$/.test(k.colour_by)))
      fail(`${where}.colour_by must name a field`);
    if (k.size !== undefined && (typeof k.size !== "number" || k.size < 1 || k.size > 10))
      fail(`${where}.size must be from 1 to 10`);
    if (k.open !== undefined) {
      if (!Array.isArray(k.open)) fail(`${where}.open must be a list`);
      (k.open as unknown[]).forEach((o, i) => {
        if (!isObject(o)) fail(`${where}.open.${i} must be an object`);
        only(`${where}.open.${i}`, o as Record<string, unknown>, ["label", "href"]);
        words(`${where}.open.${i}.label`, (o as Record<string, unknown>).label);
        templateHref(`${where}.open.${i}.href`, (o as Record<string, unknown>).href, hosts as string[]);
      });
    }
    if (k.sections !== undefined) {
      if (!Array.isArray(k.sections)) fail(`${where}.sections must be a list`);
      (k.sections as unknown[]).forEach((s, i) => {
        const w = `${where}.sections.${i}`;
        if (!isObject(s)) fail(`${w} must be an object`);
        only(w, s, ["title", "field", "show", "item"]);
        words(`${w}.title`, s.title);
        if (typeof s.field !== "string" || !/^[a-z_][a-z0-9_]*$/.test(s.field)) fail(`${w}.field must name a field`);
        if (!SHOWS.includes(s.show as Show)) fail(`${w}.show must be one of ${SHOWS.join(", ")}`);
        if (s.item !== undefined) {
          if (!isObject(s.item)) fail(`${w}.item must be an object`);
          only(`${w}.item`, s.item, ["text", "note", "href"]);
          words(`${w}.item.text`, s.item.text);
          if (s.item.note !== undefined) words(`${w}.item.note`, s.item.note);
          if (s.item.href !== undefined) templateHref(`${w}.item.href`, s.item.href, hosts as string[]);
        }
      });
    }
  }
  if (input.links !== undefined) {
    if (!isObject(input.links)) fail("links must be an object");
    for (const [name, l] of Object.entries(input.links)) {
      if (!NAME.test(name)) fail(`links.${name}: a link kind's name must be a lower-case name`);
      if (!isObject(l)) fail(`links.${name} must be an object`);
      only(`links.${name}`, l, ["label", "colour"]);
      words(`links.${name}.label`, l.label);
      if (l.colour !== undefined && (typeof l.colour !== "string" || !COLOUR.test(l.colour)))
        fail(`links.${name}.colour must be #rrggbb`);
    }
  }
  if (input.tags !== undefined) {
    if (!isObject(input.tags)) fail("tags must be an object");
    for (const [name, t] of Object.entries(input.tags)) {
      if (!NAME.test(name)) fail(`tags.${name}: a tag must be a lower-case name`);
      if (!isObject(t)) fail(`tags.${name} must be an object`);
      only(`tags.${name}`, t, ["label", "icon"]);
      words(`tags.${name}.label`, t.label);
      if (t.icon !== undefined) icon(`tags.${name}.icon`, t.icon);
    }
  }
  return input as unknown as KindsFile;
}

/** The kinds of every loaded layer, looked up by a node's layer and kind. */
export class Kinds {
  private readonly byLayer = new Map<string, KindsFile>();

  constructor(files: unknown[]) {
    for (const f of files.map(readKinds)) {
      if (this.byLayer.has(f.layer)) throw new FormatError(`two kinds files are of the layer "${f.layer}"`);
      this.byLayer.set(f.layer, f);
    }
  }

  /** A kind no file names is drawn plainly, not refused. */
  kind(layer: string, kind: string): Kind {
    const kinds = this.byLayer.get(layer)?.kinds;
    return kinds && Object.hasOwn(kinds, kind) ? kinds[kind] : { ...PLAIN, label: kind };
  }

  link(layer: string, kind: string): LinkKind {
    const links = this.byLayer.get(layer)?.links;
    return links && Object.hasOwn(links, kind) ? links[kind] : { label: kind };
  }

  tag(layer: string, tag: string) {
    const tags = this.byLayer.get(layer)?.tags;
    return tags && Object.hasOwn(tags, tag) ? tags[tag] : undefined;
  }

  hosts(layer: string): string[] {
    return this.byLayer.get(layer)?.hosts ?? [];
  }
}

type Lookup = (name: string) => Value | undefined;

function scalar(v: Value | undefined): string | undefined {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return undefined;
}

/** Fills a text template; a place with no value leaves the whole text out. */
export function fill(template: string, lookup: Lookup): string | undefined {
  let missing = false;
  const out = template.replace(PLACE, (_, name: string) => {
    const v = scalar(lookup(name));
    if (v === undefined) missing = true;
    return v ?? "";
  });
  return missing ? undefined : out;
}

/**
 * Fills a link template, encoding each value, and checks the result: https,
 * to a host the layer names. Anything else gives no link at all.
 */
export function href(template: string, lookup: Lookup, hosts: string[]): string | undefined {
  let missing = false;
  const encode = (v: string) => {
    try {
      return encodeURIComponent(v);
    } catch {
      // A broken character (a lone surrogate) gives no link, not an error.
      missing = true;
      return "";
    }
  };
  const out = template.replace(PLACE, (_, name: string, path: string) => {
    const v = scalar(lookup(name));
    if (v === undefined) {
      missing = true;
      return "";
    }
    return path ? v.split("/").map(encode).join("/") : encode(v);
  });
  if (missing) return undefined;
  // No value may climb or stay put in the path, whether it kept its slashes or not.
  const pathPart = out.replace(/^https:\/\/[^/]*/, "").split(/[?#]/)[0];
  if (pathPart.split("/").some((p) => p === "." || p === "..")) return undefined;
  let url: URL;
  try {
    url = new URL(out);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || !hosts.includes(url.hostname) || url.username || url.password || url.port)
    return undefined;
  return url.href;
}
