Feature: Kinds are data, never code
  A layer's kinds say how its nodes look and what their panels show. They
  are drawn inside a signed-in page, so an icon is a name from pgraph's own
  set, a link is https to a host the kinds file names with each value
  encoded, and no text holds markup. A kind nobody describes is drawn
  plainly.

  Rule: The kinds files the layers write are read

    Scenario: The test kinds pass the schema and are read
      Given the files "code.kinds.json, infra.kinds.json, publet.kinds.json"
      When the kinds are read
      Then the result is "read"
      And the schema takes every file
      And the schema's icons are pgraph's icons

  Rule: Anything that could become code is refused, by the reader and the schema alike

    Scenario Outline: A kinds file with an unsafe part is refused
      Given the files "code.kinds.json"
      And the kinds file's "<key>" is <value>
      When the kinds are read
      Then it is refused, saying "<message>"
      And the schema refuses the kinds file too

      Examples:
        | key                        | value                       | message                                         |
        | kinds.cublet.icon          | "<svg onload=alert(1)>"     | kinds.cublet.icon must be one of pgraph's icons |
        | kinds.cublet.icon          | "rocket"                    | kinds.cublet.icon must be one of pgraph's icons |
        | kinds.cublet.label         | "<b>cublet</b>"             | kinds.cublet.label may not hold < or >          |
        | kinds.cublet.open.0.href   | "javascript:alert(1)"       | must start with https:// and a host, then /     |
        | kinds.cublet.open.0.href   | "http://github.com/{repo}"  | must start with https:// and a host, then /     |
        | kinds.cublet.open.0.href   | "https://{host}/x"          | must start with https:// and a host, then /     |
        | kinds.rule.sections.0.show | "html"                      | must be one of text, list, code, tags           |
        | kinds.cublet.colour        | "red; background: url(x)"   | kinds.cublet.colour must be #rrggbb             |
        | hosts                      | '["github.com/x"]'          | hosts.0 must be a host name                     |
        | format                     | "2"                         | kinds format 2 is not one this pgraph reads     |

    Scenario: A link to a host the kinds file does not name is refused
      Given the files "code.kinds.json"
      And the kinds file's "kinds.cublet.open.0.href" is "https://evil.example/{repo}"
      When the kinds are read
      Then it is refused, saying "leads to evil.example, which hosts does not name"

  Rule: A link is filled with encoded values, and checked again

    Scenario Outline: A filled link leads only to an allowed host over https
      When the link "<template>" is filled with:
        """
        <values>
        """
      Then the result is "<url>"

      Examples:
        | template                                     | values                                                  | url                                                         |
        | https://github.com/{repo}/blob/{commit}/{path*} | {"repo": "Sustenaut/pubdep", "commit": "abc", "path": "src/a b.py"} | https://github.com/Sustenaut%2Fpubdep/blob/abc/src/a%20b.py |
        | https://github.com/{repo*}/blob/{commit}/{path*}#L{line} | {"repo": "Sustenaut/pubdep", "commit": "abc", "path": "src/a.py", "line": 4} | https://github.com/Sustenaut/pubdep/blob/abc/src/a.py#L4 |
        | https://github.com/{repo*}                   | {"repo": "x/../../evil"}                                | null                                                        |
        | https://github.com/{repo}                    | {}                                                      | null                                                        |
        | https://github.com{path}                     | {"path": "@evil.example"}                              | null                                                        |
        | https://github.com/x?q={q}                   | {"q": "\"><script>"}                                    | https://github.com/x?q=%22%3E%3Cscript%3E                   |
        | https://github.com/{owner}/{repo}/blob/x     | {"owner": "..", "repo": ".."}                          | null                                                        |
        | https://github.com/a/{name}                  | {"name": "."}                                           | null                                                        |
        | https://github.com/{name}                    | {"name": "\ud800"}                                      | null                                                        |

  Rule: A kind or a tag nobody describes is drawn plainly

    Scenario: A kind, link or tag named like a property every object has is not described
      Given the files "code.kinds.json"
      And the graph file:
        """
        {"format": 1, "layer": "code", "nodes": [
          {"id": "code:a", "kind": "constructor", "label": "a", "tags": ["constructor"]},
          {"id": "code:b", "kind": "cublet", "label": "b", "fields": {"package": "pubdep"}}
        ], "links": [{"source": "code:a", "target": "code:b", "kind": "constructor"}]}
        """
      When I look at the top
      And the styles of the view are worked out
      Then the result is:
        """
        {"code:a": "constructor, circle, #868e96", "code:b": "cublet, puzzle, #3b82c4"}
        """

    Scenario: An icon named like a property every object has is refused
      Given the files "code.kinds.json"
      And the kinds file's "kinds.cublet.icon" is "constructor"
      When the kinds are read
      Then it is refused, saying "kinds.cublet.icon must be one of pgraph's icons"
      And the schema refuses the kinds file too

    Scenario: Styles come from the kinds, a stub and an unknown kind drawn plainly
      Given the files "code.graph.json, infra.graph.json, code.kinds.json"
      When I look at the top
      And the styles of the view are worked out
      Then the result is:
        """
        {
          "code:package/pubbase": "package, package, #3b82c4",
          "code:package/pubdep": "package, package, #2f9e6e",
          "code:package/pubint": "no record, package-open, #868e96",
          "code:package/pubtest": "not loaded, circle-dashed, #868e96",
          "infra:image/engine": "image, circle, #868e96"
        }
        """

    Scenario: A tag can change a node's icon
      Given the files "code.graph.json, code.kinds.json"
      When I look inside "code:cublet/pubdep/change"
      And the styles of the view are worked out
      Then the result's "code:function/pubdep/change#_rust" is "function, circle-dashed, #2f9e6e"
