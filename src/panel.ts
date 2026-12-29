// The side panel for one node, built as DOM with text only: every value goes
// in through textContent and every link through `href`, so nothing in a file
// can become markup or script. Buttons carry the node they lead to in
// data-key; the page around it decides what a press does.
import type { Value } from "./format";
import type { PGraph } from "./graph";
import { fill, href, type Kinds, type Section } from "./kinds";
import { neighbours } from "./views";

/** A long list shows this many items, then says how many it left out. */
export const LIST_LIMIT = 200;

const isObject = (v: Value | undefined): v is { [k: string]: Value } =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, cls?: string, text?: string) {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function link(doc: Document, url: string, text: string) {
  const a = el(doc, "a", undefined, text);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

function scalar(v: Value): string {
  return typeof v === "string" ? v : JSON.stringify(v);
}

function section(doc: Document, s: Section, value: Value, lookup: (n: string) => Value | undefined, hosts: string[]) {
  const box = el(doc, "div", "pg-section");
  const count = Array.isArray(value) ? ` (${value.length})` : "";
  box.append(el(doc, "h3", undefined, `${s.title}${count}`));
  if (s.show === "text") box.append(el(doc, "p", undefined, scalar(value)));
  else if (s.show === "code") {
    const pre = el(doc, "pre");
    pre.append(el(doc, "code", undefined, scalar(value)));
    box.append(pre);
  } else if (s.show === "tags") {
    const p = el(doc, "p", "pg-chips");
    for (const v of Array.isArray(value) ? value : [value]) p.append(el(doc, "span", "pg-chip", scalar(v)));
    box.append(p);
  } else {
    const list = Array.isArray(value) ? value : [value];
    const ul = el(doc, "ul");
    for (const v of list.slice(0, LIST_LIMIT)) {
      const li = el(doc, "li");
      const own = (n: string) => (isObject(v) && Object.hasOwn(v, n) ? v[n] : lookup(n));
      const text = s.item ? (fill(s.item.text, own) ?? scalar(v)) : scalar(v);
      const url = s.item?.href ? href(s.item.href, own, hosts) : undefined;
      li.append(url ? link(doc, url, text) : el(doc, "span", undefined, text));
      const note = s.item?.note ? fill(s.item.note, own) : undefined;
      if (note) li.append(el(doc, "span", "pg-note", ` ${note}`));
      ul.append(li);
    }
    box.append(ul);
    if (list.length > LIST_LIMIT) box.append(el(doc, "p", "pg-note", `and ${list.length - LIST_LIMIT} more`));
  }
  return box;
}

/** The panel for `key`: what it is, where to open it, its sections, and its links. */
export function panel(doc: Document, g: PGraph, kinds: Kinds, key: string): HTMLElement {
  const a = g.getNodeAttributes(key);
  const kind = kinds.kind(a.layer, a.kind);
  const hosts = kinds.hosts(a.layer);
  const lookup = (n: string): Value | undefined =>
    Object.hasOwn(a.fields, n)
      ? a.fields[n]
      : n === "label"
        ? a.label
        : n === "id"
          ? key.slice(a.layer.length + 1)
          : undefined;

  const box = el(doc, "section", "pg-panel");
  box.append(el(doc, "h2", undefined, a.label));
  const chips = el(doc, "p", "pg-chips");
  chips.append(el(doc, "span", "pg-chip", a.stub ? "not loaded" : kind.label));
  for (const t of a.tags) chips.append(el(doc, "span", "pg-chip", kinds.tag(a.layer, t)?.label ?? t));
  box.append(chips);
  if (a.summary) box.append(el(doc, "p", "pg-summary", a.summary));

  const open = (kind.open ?? [])
    .map((o) => ({ url: href(o.href, lookup, hosts), text: fill(o.label, lookup) ?? o.label }))
    .filter((o): o is { url: string; text: string } => !!o.url);
  if (open.length) {
    const p = el(doc, "p", "pg-open");
    for (const o of open) p.append(link(doc, o.url, o.text));
    box.append(p);
  }

  for (const s of kind.sections ?? []) {
    const v = Object.hasOwn(a.fields, s.field) ? a.fields[s.field] : undefined;
    if (v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0))
      box.append(section(doc, s, v, lookup, hosts));
  }

  const { uses, usedBy } = neighbours(g, key);
  for (const [title, keys] of [
    ["Uses", uses],
    ["Used by", usedBy],
  ] as const) {
    const part = el(doc, "div", "pg-section");
    part.append(el(doc, "h3", undefined, `${title} (${keys.length})`));
    const ul = el(doc, "ul", "pg-links");
    for (const k of keys) {
      const b = el(doc, "button", undefined, g.getNodeAttribute(k, "label"));
      b.type = "button";
      b.dataset.key = k;
      const li = el(doc, "li");
      li.append(b);
      ul.append(li);
    }
    part.append(ul);
    box.append(part);
  }
  return box;
}
