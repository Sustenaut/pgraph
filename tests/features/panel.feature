Feature: The side panel
  The panel for a node shows what it is, links to open it, the sections its
  kind names, and what it links to. It is built from text and checked links
  only, so nothing in a file becomes markup.

  Rule: The panel shows what the kinds name

    Scenario: A rule's panel links its file and each scenario to its line
      Given the files "code.graph.json, code.kinds.json"
      When the panel of "code:rule/pubdep/change.base" is built
      Then the result is:
        """
        [
          "change.base",
          "rule",
          "The comparison is with the commit HEAD left the reference at.",
          "tests/features/classify.feature",
          "Scenarios (2)",
          "A moved reference line 14",
          "A deleted reference line 22",
          "Uses (1)",
          "Change.kind",
          "Used by (0)"
        ]
        """
      And the panel has a link "tests/features/classify.feature" to "https://github.com/Sustenaut/pubdep/blob/0123abc/tests/features/classify.feature#L12"
      And the panel has a link "A deleted reference" to "https://github.com/Sustenaut/pubdep/blob/0123abc/tests/features/classify.feature#L22"
      And the panel holds only pgraph's own elements

    Scenario: A publication's panel, from a layer pgraph knows nothing of
      Given the files "publet.graph.json, publet.kinds.json"
      When the panel of "publet:key/steward" is built
      Then the result is:
        """
        ["steward key", "signing key", "Algorithm", "ML-DSA-87", "Uses (2)", "Charter", "Method", "Used by (0)"]
        """
      And the panel has no link

  Rule: Nothing in a file becomes markup or a link elsewhere

    Scenario: Markup in a label and a summary is shown as text
      Given the graph file:
        """
        {"format": 1, "layer": "code", "nodes": [
          {"id": "code:x", "kind": "cublet", "label": "<img src=x onerror=alert(1)>",
           "summary": "<script>alert(1)</script>",
           "fields": {"repo": "x\"><script>", "commit": "c", "path": "javascript:alert(1)"}}
        ], "links": []}
        """
      And the files "code.kinds.json"
      When the panel of "code:x" is built
      Then the result includes "<img src=x onerror=alert(1)>"
      And the result includes "<script>alert(1)</script>"
      And the panel has a link "Open the code: javascript:alert(1)" to "https://github.com/x%22%3E%3Cscript%3E/blob/c/javascript%3Aalert(1)"
      And the panel holds only pgraph's own elements

    Scenario: A broken character in a field gives no link, and the rest of the panel stands
      Given the graph file:
        """
        {"format": 1, "layer": "code", "nodes": [
          {"id": "code:x", "kind": "cublet", "label": "x", "fields": {"repo": "a/b", "commit": "c", "path": "\ud800", "__proto__": "p"}}
        ], "links": []}
        """
      And the files "code.kinds.json"
      When the panel of "code:x" is built
      Then the result is:
        """
        ["x", "cublet", "Uses (0)", "Used by (0)"]
        """
      And the panel has no link
