// The example page: pgraph on its own, over the test files of three layers,
// with a centre, Inside and Connections, a layout picker and the panel. The
// Console's area does the same inside its frame.
import { draw, type Drawing } from "../src/draw";
import {
  hasInside,
  Kinds,
  layout,
  LAYOUTS,
  legend,
  load,
  panel,
  path,
  readState,
  reach,
  styles,
  view,
  writeState,
  type LayoutName,
  type State,
} from "../src";
import code from "../tests/fixtures/code.graph.json";
import codeKinds from "../tests/fixtures/code.kinds.json";
import infra from "../tests/fixtures/infra.graph.json";
import infraKinds from "../tests/fixtures/infra.kinds.json";
import publet from "../tests/fixtures/publet.graph.json";
import publetKinds from "../tests/fixtures/publet.kinds.json";
import { iconElement } from "../src/draw";

const $ = (id: string) => document.getElementById(id)!;
const g = load([code, infra, publet]);
const kinds = new Kinds([codeKinds, infraKinds, publetKinds]);
let state: State = readState(location.hash);
let layoutName: LayoutName = "layered";
let drawing: Drawing | null = null;

const colour = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function show() {
  const v = view(g, state.centre, state.mode, 2);
  const placed = layout(layoutName, v);
  const look = styles(g, kinds, v);
  drawing?.kill();
  drawing = draw($("graph"), $("icons"), v, placed, look, {
    ink: colour("--ink"),
    line: colour("--line"),
    accent: colour("--accent"),
  });
  drawing.on("pick", (key) => {
    state = { ...state, selected: key };
    side(v);
  });
  drawing.on("open", (key) => key && go({ centre: key, mode: "inside", selected: null }));
  const crumbs = $("crumbs");
  const top = document.createElement("button");
  top.textContent = "Top";
  top.addEventListener("click", () => go({ centre: null, mode: "inside", selected: null }));
  crumbs.replaceChildren(top);
  for (const k of state.centre ? path(g, state.centre) : []) {
    const b = document.createElement("button");
    b.textContent = g.getNodeAttribute(k, "label");
    b.addEventListener("click", () => go({ centre: k, mode: "inside", selected: null }));
    crumbs.append(" › ", b);
  }
  ($("inside") as HTMLButtonElement).disabled = !state.centre || !hasInside(g, state.centre);
  ($("around") as HTMLButtonElement).disabled = !state.centre;
  $("inside").setAttribute("aria-pressed", String(v.mode === "inside" && !!state.centre));
  $("around").setAttribute("aria-pressed", String(v.mode === "around"));
  $("legend").replaceChildren(
    ...legend(look.nodes).map(({ kind, icon }) => {
      const span = document.createElement("span");
      span.append(iconElement(document, icon, colour("--ink")), ` ${kind}`);
      return span;
    }),
  );
  side(v);
}

function side(v: ReturnType<typeof view>) {
  const key = state.selected ?? state.centre;
  drawing?.select(state.selected);
  drawing?.focus(state.selected ? reach(v, state.selected, "uses", 9) : null);
  $("panel").replaceChildren(key ? panel(document, g, kinds, key) : document.createTextNode("Pick a node."));
  history.replaceState(null, "", `#${writeState(state)}`);
}

function go(next: State) {
  state = next;
  history.pushState(null, "", `#${writeState(state)}`);
  show();
}

$("panel").addEventListener("click", (e) => {
  const key = (e.target as HTMLElement).closest("button")?.dataset.key;
  if (key) go({ centre: key, mode: "around", selected: null });
});
$("inside").addEventListener("click", () => go({ ...state, mode: "inside", selected: null }));
$("around").addEventListener("click", () => go({ ...state, mode: "around", selected: null }));
const pick = $("layout") as HTMLSelectElement;
for (const name of LAYOUTS) pick.add(new Option(name, name));
pick.addEventListener("change", () => {
  layoutName = pick.value as LayoutName;
  show();
});
window.addEventListener("popstate", () => {
  state = readState(location.hash);
  show();
});
show();
