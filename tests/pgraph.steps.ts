import Ajv2020 from "ajv/dist/2020";
import fs from "node:fs";
import path from "node:path";
import { Given, Then, When } from "quickpickle";
import { expect } from "vitest";
import graphSchema from "../schema/graph-1.json";
import kindsSchema from "../schema/kinds-1.json";
import {
  around,
  href,
  ICONS,
  inside,
  Kinds,
  layout,
  load,
  neighbours,
  panel,
  path as breadcrumb,
  readState,
  search,
  styles,
  top,
  view,
  writeState,
  type LayoutName,
  type Mode,
  type PGraph,
  type View,
} from "../src";

// pgraph's own steps: files are read from tests/fixtures or written in the
// scenario, and each When leaves its result for pubtest's "the result" steps.

type World = {
  graphs: Record<string, unknown>[];
  kinds: Record<string, unknown>[];
  graph?: PGraph;
  view?: View;
  panel?: HTMLElement;
  attempt: (action: () => unknown) => Promise<unknown>;
};

const FIXTURES = path.resolve("tests/fixtures");
const read = (name: string) => JSON.parse(fs.readFileSync(path.join(FIXTURES, name), "utf8"));
const ajv = new Ajv2020({ allErrors: true });
const checkGraph = ajv.compile(graphSchema);
const checkKinds = ajv.compile(kindsSchema);

function begin(world: World) {
  world.graphs ??= [];
  world.kinds ??= [];
  return world;
}

function set(data: Record<string, unknown>, key: string, value: unknown) {
  const parts = key.split(".");
  let at: Record<string, unknown> = data;
  for (const p of parts.slice(0, -1)) at = at[p] as Record<string, unknown>;
  const last = parts[parts.length - 1];
  if (value === undefined) delete at[last];
  else at[last] = value;
}

const value = (text: string) => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

function graph(world: World): PGraph {
  world.graph ??= load(begin(world).graphs);
  return world.graph;
}

const kinds = (world: World) => new Kinds(begin(world).kinds);

// --- the files -------------------------------------------------------------

Given("the files {string}", (world: World, names: string) => {
  begin(world);
  for (const name of names.split(",").map((n) => n.trim())) {
    (name.endsWith(".kinds.json") ? world.kinds : world.graphs).push(read(name));
  }
});

Given("the graph file:", (world: World, doc: string) => {
  begin(world).graphs.push(JSON.parse(doc));
});

Given("the kinds file:", (world: World, doc: string) => {
  begin(world).kinds.push(JSON.parse(doc));
});

Given("the graph file's {string} is {string}", (world: World, key: string, text: string) => {
  set(begin(world).graphs.at(-1)!, key, value(text));
});

Given("the graph file has no {string}", (world: World, key: string) => {
  set(begin(world).graphs.at(-1)!, key, undefined);
});

Given("the kinds file's {string} is {string}", (world: World, key: string, text: string) => {
  set(begin(world).kinds.at(-1)!, key, value(text));
});

When("the files are read", async (world: World) => {
  await world.attempt(() => {
    const g = load(begin(world).graphs);
    return g.order;
  });
});

When("the kinds are read", async (world: World) => {
  await world.attempt(() => {
    kinds(world);
    return "read";
  });
});

Then("the schema refuses the graph file too", (world: World) => {
  expect(checkGraph(world.graphs.at(-1)), "the schema took what the reader refused").toBe(false);
});

Then("the schema refuses the kinds file too", (world: World) => {
  expect(checkKinds(world.kinds.at(-1)), "the schema took what the reader refused").toBe(false);
});

Then("the schema takes every file", (world: World) => {
  for (const g of world.graphs) expect(checkGraph(g), JSON.stringify(checkGraph.errors)).toBe(true);
  for (const k of world.kinds) expect(checkKinds(k), JSON.stringify(checkKinds.errors)).toBe(true);
});

Then("the schema's icons are pgraph's icons", () => {
  const named = (kindsSchema.$defs.icon as { enum: string[] }).enum;
  expect([...named].sort()).toEqual(Object.keys(ICONS).sort());
});

// --- views -----------------------------------------------------------------

const links = (v: View) => v.links.map((l) => `${l.source} ${l.kind} ${l.target} ×${l.weight}`);

When("I look at the top", async (world: World) => {
  await world.attempt(() => {
    world.view = top(graph(world));
    return { nodes: world.view.nodes.map((n) => n.key).sort(), links: links(world.view) };
  });
});

When("I look inside {string}", async (world: World, key: string) => {
  await world.attempt(() => {
    world.view = inside(graph(world), key);
    const v = world.view;
    return {
      nodes: v.nodes.filter((n) => !n.outside).map((n) => n.key),
      outside: v.nodes.filter((n) => n.outside).map((n) => n.key),
      links: links(v),
    };
  });
});

When("I look around {string} up to {int} link(s) away", async (world: World, key: string, reach: number) => {
  await world.attempt(() => {
    world.view = around(graph(world), key, reach);
    return Object.fromEntries(world.view.nodes.map((n) => [n.key, n.distance]));
  });
});

When(
  "I see {string} {word} up to {int} link(s) away",
  async (world: World, key: string, mode: string, reach: number) => {
    await world.attempt(() => {
      world.view = view(graph(world), key || null, mode as Mode, reach);
      return world.view.id;
    });
  },
);

When("I search for {string}", async (world: World, text: string) => {
  await world.attempt(() => search(graph(world), text));
});

When("I ask what {string} links to", async (world: World, key: string) => {
  await world.attempt(() => neighbours(graph(world), key));
});

Given("the links come as written", () => {});

Given("the links come in reverse", (world: World) => {
  for (const g of begin(world).graphs) (g.links as unknown[]).reverse();
});

When("I read the label of {string}", async (world: World, key: string) => {
  await world.attempt(() => graph(world).getNodeAttribute(key, "label"));
});

When("I ask where {string} sits", async (world: World, key: string) => {
  await world.attempt(() => breadcrumb(graph(world), key));
});

// --- layouts ---------------------------------------------------------------

When("I lay it out {word}", async (world: World, name: string) => {
  await world.attempt(() => layout(name as LayoutName, world.view!).broken);
});

Then("every node of the view has a place", (world: World) => {
  for (const name of ["layered", "radial", "force", "circular"] as LayoutName[]) {
    const { positions } = layout(name, world.view!);
    for (const n of world.view!.nodes) {
      expect(positions[n.key], `${name} left out ${n.key}`).toBeDefined();
      expect(Number.isFinite(positions[n.key].x) && Number.isFinite(positions[n.key].y)).toBe(true);
    }
  }
});

When(
  "I lay out {string} {word} twice, then from the files turned round",
  async (world: World, centre: string, name: string) => {
    await world.attempt(() => {
      const place = (files: Record<string, unknown>[]) => {
        const g = load(files);
        const v = centre === "top" ? top(g) : inside(g, centre);
        return JSON.stringify(layout(name as LayoutName, v).positions);
      };
      const turned = structuredClone(begin(world).graphs).reverse();
      for (const f of turned) {
        (f.nodes as unknown[]).reverse();
        (f.links as unknown[]).reverse();
      }
      const pictures = new Set([
        place(structuredClone(world.graphs)),
        place(structuredClone(world.graphs)),
        place(turned),
      ]);
      return `${pictures.size} picture${pictures.size === 1 ? "" : "s"}`;
    });
  },
);

// --- kinds and the panel ---------------------------------------------------

When("the link {string} is filled with:", async (world: World, template: string, doc: string) => {
  const values = JSON.parse(doc);
  await world.attempt(() => href(template, (n) => values[n], ["github.com"]) ?? null);
});

When("the panel of {string} is built", async (world: World, key: string) => {
  await world.attempt(() => {
    world.panel = panel(document, graph(world), kinds(world), key);
    return [...world.panel.querySelectorAll("h2, h3, p, li, pre")].map((e) => e.textContent?.trim()).filter(Boolean);
  });
});

Then("the panel has a link {string} to {string}", (world: World, text: string, url: string) => {
  const found = [...world.panel!.querySelectorAll("a")].find((a) => a.textContent === text);
  expect(found, `no link reads ${text}`).toBeDefined();
  expect(found!.getAttribute("href")).toBe(url);
  expect(found!.getAttribute("rel")).toBe("noopener noreferrer");
});

Then("the panel has no link", (world: World) => {
  expect(world.panel!.querySelectorAll("a").length).toBe(0);
});

Then("the panel holds only pgraph's own elements", (world: World) => {
  const allowed = new Set(["SECTION", "H2", "H3", "P", "SPAN", "UL", "LI", "A", "BUTTON", "PRE", "CODE", "DIV"]);
  for (const e of world.panel!.querySelectorAll("*")) expect(allowed.has(e.tagName), e.tagName).toBe(true);
  for (const e of world.panel!.querySelectorAll("*"))
    for (const a of e.getAttributeNames()) expect(["class", "href", "target", "rel", "type", "data-key"]).toContain(a);
});

When("the styles of the view are worked out", async (world: World) => {
  await world.attempt(() => {
    const { nodes } = styles(graph(world), kinds(world), world.view!);
    return Object.fromEntries([...nodes].map(([k, s]) => [k, `${s.kind}, ${s.icon}, ${s.colour}`]));
  });
});

// --- state -----------------------------------------------------------------

When("the state {string} is read", async (world: World, text: string) => {
  await world.attempt(() => readState(text));
});

When("the state is written:", async (world: World, doc: string) => {
  await world.attempt(() => writeState(JSON.parse(doc)));
});
