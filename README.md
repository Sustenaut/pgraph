# pgraph

A network explorer any layer can feed. A layer writes a graph file and a
kinds file; pgraph reads them, works out what a view holds and where its
nodes sit, builds the side panel, and draws it with sigma.js. pgraph knows
nothing of cublets, publets or hosts: those are layers on top of it, each
in its own repository.

| Part | Where |
| --- | --- |
| Graph file, format 1 | `schema/graph-1.json`, read by `src/format.ts` |
| Kinds file, format 1 | `schema/kinds-1.json`, read by `src/kinds.ts` |
| Joining layers' files | `src/graph.ts` |
| Views: the top, inside a centre, around it; search; links | `src/views.ts` |
| Layouts: layered, radial, force, circular | `src/layouts.ts` |
| Colours, icons and sizes from the kinds | `src/style.ts` |
| The side panel, as DOM built from text | `src/panel.ts` |
| Where a person is, as a short text for the address | `src/state.ts` |
| The drawing (sigma.js, WebGL), imported apart | `src/draw.ts` (`@sustenaut/pgraph/draw`) |

There is no React here: a page, such as the Console's area, holds the glue.

## The graph file

A layer writes one file per night with every node and link it knows of:

```json
{
  "format": 1,
  "layer": "code",
  "links_to": [],
  "made": {"by": "cubletgraph 0.1.0", "from": [{"repo": "Sustenaut/pubdep", "commit": "0123abc"}]},
  "nodes": [
    {"id": "code:package/pubdep", "kind": "package", "label": "pubdep"},
    {"id": "code:cublet/pubdep/change", "kind": "cublet", "label": "change", "parent": "code:package/pubdep",
     "summary": "What changed in each cublet since a commit.", "tags": [], "fields": {"path": "src/pubdep/change.py"}}
  ],
  "links": [{"source": "code:cublet/pubdep/change", "target": "code:cublet/pubdep/ids", "kind": "uses", "weight": 1}]
}
```

- **Ids** start with the layer's prefix (`code:`, `infra:`, `publet:`), so
  two layers' ids never collide. A parent is in the same file, and no node
  is inside itself.
- **Links between layers.** A link may end in another layer only when
  `links_to` names it, and the layers' `links_to` may not form a cycle: links
  between files go one way (an image in the infrastructure file `contains` a
  package in the code file). When the other file is not loaded, the link ends
  at a stub named by the link's `label`. A file that others may read must not
  name what they may not see: the code file names no instance or host.
- **No positions.** The viewer works out every layout. The same files give
  the same picture, in whatever order their nodes come: nodes are taken in id
  order and nothing is left to chance. A layered layout breaks a cycle by the
  link a walk in id order finds closing it, and marks that link.
- **`fields`** hold whatever a layer's panel shows. pgraph reads them only
  through the kinds file.

## The kinds file

How each kind of node looks, and what its panel shows:

```json
{
  "format": 1,
  "layer": "code",
  "hosts": ["github.com"],
  "kinds": {
    "cublet": {"label": "cublet", "icon": "puzzle", "colour_by": "package",
               "open": [{"label": "Open the code: {path}", "href": "https://github.com/{repo*}/blob/{commit}/{path*}"}],
               "sections": [{"title": "Scenarios", "field": "scenarios", "show": "list",
                             "item": {"text": "{name}", "note": "line {line}", "href": "https://github.com/{repo*}/blob/{commit}/{file*}#L{line}"}}]}
  },
  "links": {"uses": {"label": "uses"}},
  "tags": {"uncovered": {"label": "no test ran it", "icon": "circle-dashed"}}
}
```

Kinds are drawn inside a signed-in page, so they are data and can never
become code:

- an icon is a name from pgraph's own set (`src/icons.json`, from Lucide,
  ISC: `src/icons.LICENSE`), never SVG from a file;
- a link is `https://` to a host in `hosts`. Each `{field}` is encoded, and
  `{field*}` keeps the slashes of a path but refuses `..`. pgraph checks the
  link again once it is filled, and a value that leads anywhere else gives no
  link;
- a panel section names a field and shows it as `text`, `list`, `code` or
  `tags`, never as HTML. No label, title or template holds `<` or `>`;
- a kind no file describes is drawn plainly, as a grey circle with its name.

## Formats

pgraph names the formats it reads (`GRAPH_FORMATS`, `KINDS_FORMATS`): the
present one and every one before it, each brought up one step at a time
(`UPGRADES`), as config blocks are. A format it does not know is refused. A
new format goes out in this order: pgraph, then the Console, then the layers.

A layer in Python or Rust does not import pgraph. It takes a copy of
`schema/graph-1.json` and `schema/kinds-1.json` from a pgraph release, pinned
by its hash, and its own tests check what it writes against that copy.
pgraph's tests run the schema and its own reader over the same files, so the
two refuse the same shapes (the schema cannot check a parent is in the file,
or a link's host against `hosts`; the reader does).

## Seeing it

`npm run example` builds `examples/dist/index.html`: pgraph alone over the
test files of three layers, a code one, an infrastructure one and a
hand-written publet one, with a centre, Inside and Connections, and a layout
picker. The publet file needs no change to pgraph, which is how the split
between pgraph and its layers is checked.

## Tests

`npm test`: types, format, and the scenarios in `tests/features/`, Gherkin
run by quickpickle on vitest with pubtest's steps. The drawing needs WebGL,
which jsdom has not, so `src/draw.ts` is left out of coverage and seen in
the example page.
