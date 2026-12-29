// The drawing: one view on a sigma.js canvas, with each node's icon laid
// over its circle as SVG from pgraph's own set. This is the only module that
// needs WebGL; everything it draws was decided in views, layouts and style.
import Graph from "graphology";
import Sigma from "sigma";
import icons from "./icons.json";
import type { Placed } from "./layouts";
import type { LinkStyle, NodeStyle } from "./style";
import type { View } from "./views";

export interface Colours {
  ink: string;
  line: string;
  accent: string;
}

export interface Focus {
  nodes: Set<string>;
  links: Set<string>;
}

export interface Drawing {
  /** Marks one node as picked, or none. */
  select(key: string | null): void;
  /** Dims everything but these nodes and links, or nothing. */
  focus(f: Focus | null): void;
  on(event: "pick" | "open", handler: (key: string | null) => void): void;
  kill(): void;
}

const SVG = "http://www.w3.org/2000/svg";
/** Pixels for each unit of a kind's size: a size of 4 draws a 12 px radius. */
const PX = 3;

/** An icon from pgraph's own set, never from a file. */
export function iconElement(doc: Document, name: string, colour = "#fff"): SVGSVGElement {
  const set = icons.icons as Record<string, string>;
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${icons.width} ${icons.height}`);
  svg.setAttribute("aria-hidden", "true");
  svg.style.color = colour;
  svg.innerHTML = Object.hasOwn(set, name) ? set[name] : set.circle;
  return svg;
}

export function draw(
  container: HTMLElement,
  overlay: HTMLElement,
  v: View,
  placed: Placed,
  look: { nodes: Map<string, NodeStyle>; links: Map<string, LinkStyle> },
  colours: Colours,
): Drawing {
  const doc = container.ownerDocument;
  const g = new Graph({ type: "directed", multi: true });
  for (const n of v.nodes) {
    const s = look.nodes.get(n.key)!;
    g.addNode(n.key, { ...placed.positions[n.key], size: s.size * PX, label: s.label, color: s.colour });
  }
  const broken = new Set(placed.broken);
  for (const l of v.links) {
    const s = look.links.get(l.key)!;
    g.addDirectedEdgeWithKey(l.key, l.source, l.target, {
      size: s.size,
      color: broken.has(l.key) ? colours.accent : s.colour,
      label: broken.has(l.key) ? `${s.label} (breaks a cycle)` : s.label,
    });
  }

  let selected: string | null = null;
  let focus: Focus | null = null;
  const handlers: Record<string, ((key: string | null) => void)[]> = { pick: [], open: [] };

  const renderer = new Sigma(g, container, {
    settings: {
      renderEdgeLabels: false,
      stagePadding: 48,
      labelRenderedSizeThreshold: 4,
      itemSizesReference: "screen",
    },
    nodeReducer: (key, data) => {
      const out: Partial<typeof data> = { labelColor: colours.ink };
      if (key === selected) Object.assign(out, { highlighted: true, size: data.size * 1.25 });
      if (focus && !focus.nodes.has(key)) Object.assign(out, { color: colours.line, label: null });
      return out;
    },
    edgeReducer: (key, data) => {
      if (!focus) return {};
      return focus.links.has(key) ? { color: colours.accent, size: data.size + 0.5 } : { visibility: "hidden" };
    },
  });

  const placeIcons = () => {
    const spans: HTMLElement[] = [];
    for (const n of v.nodes) {
      const d = renderer.getNodeDisplayData(n.key);
      if (!d || d.visibility === "hidden") continue;
      const p = renderer.framedGraphToViewport(d);
      const r = renderer.scaleSize(d.size) * (n.key === selected ? 1.25 : 1);
      const size = Math.max(7, r * 1.2);
      const span = doc.createElement("span");
      span.className = focus && !focus.nodes.has(n.key) ? "pg-icon pg-faded" : "pg-icon";
      Object.assign(span.style, {
        position: "absolute",
        pointerEvents: "none",
        left: `${p.x - size / 2}px`,
        top: `${p.y - size / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
      });
      span.append(iconElement(doc, look.nodes.get(n.key)!.icon));
      spans.push(span);
    }
    overlay.replaceChildren(...spans);
  };

  const emit = (event: string, key: string | null) => handlers[event].forEach((h) => h(key));
  renderer.on("clickNode", ({ node }) => emit("pick", node));
  renderer.on("doubleClickNode", ({ node, event }) => {
    event.preventSigmaDefault();
    emit("open", node);
  });
  renderer.on("clickStage", () => emit("pick", null));
  renderer.on("afterRender", placeIcons);
  placeIcons();

  return {
    select(key) {
      selected = key;
      renderer.refresh();
    },
    focus(f) {
      focus = f;
      renderer.refresh();
    },
    on(event, handler) {
      handlers[event].push(handler);
    },
    kill() {
      renderer.kill();
      overlay.replaceChildren();
    },
  };
}
