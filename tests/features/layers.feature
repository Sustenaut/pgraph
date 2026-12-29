Feature: Joining the layers' files
  The Console loads several layers at once. Links between layers go one way,
  from infrastructure to code; a link whose other end is in a file that is
  not loaded ends at a stub that carries the name the link holds.

  Rule: A link into another layer ends at that layer's node, or a stub

    Scenario: An image links to the package the code file holds
      Given the files "code.graph.json, infra.graph.json"
      When I ask what "infra:image/engine" links to
      Then the result is:
        """
        {"uses": ["code:package/pubbase", "code:package/pubtest"], "usedBy": []}
        """

    Scenario: A link into a file that is not loaded ends at a stub with the link's name
      Given the files "infra.graph.json"
      When I look at the top
      Then the result is:
        """
        {
          "nodes": ["code:package/pubbase", "code:package/pubtest", "infra:image/engine"],
          "links": ["infra:image/engine contains code:package/pubbase ×1", "infra:image/engine contains code:package/pubtest ×1"]
        }
        """

    Scenario Outline: A stub takes the same name whatever order its links come in
      Given the graph file:
        """
        {"format": 1, "layer": "infra", "links_to": ["code"], "nodes": [{"id": "infra:a", "kind": "image", "label": "a"}],
         "links": [{"source": "infra:a", "target": "code:p", "kind": "contains", "label": "zeta"},
                   {"source": "infra:a", "target": "code:p", "kind": "contains", "label": "alpha"}]}
        """
      And the links come <order>
      When I read the label of "code:p"
      Then the result is "alpha"

      Examples:
        | order          |
        | as written     |
        | in reverse     |

  Rule: Layers never link back to each other

    Scenario: Two layers that link to each other are refused
      Given the files "infra.graph.json"
      And the graph file:
        """
        {"format": 1, "layer": "code", "links_to": ["infra"], "nodes": [{"id": "code:a", "kind": "cublet", "label": "a"}], "links": []}
        """
      When the files are read
      Then it is refused, saying "layers link back to each other: code → infra → code"

    Scenario: Two files of one layer are refused
      Given the files "code.graph.json, code.graph.json"
      When the files are read
      Then it is refused, saying "two files are of the layer \"code\""
