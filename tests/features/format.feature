Feature: Reading a layer's graph file
  A layer writes one file that passes schema/graph-1.json, and pgraph reads
  it. Every id starts with the layer's prefix, a parent is in the same file,
  and a link may end in another layer only when links_to names that layer.
  What the schema can say, the schema and the reader both refuse.

  Rule: The files the layers write are read as they are

    Scenario: The test files of three layers pass the schema and are read
      Given the files "code.graph.json, infra.graph.json, publet.graph.json"
      When the files are read
      Then the result is "18"
      And the schema takes every file

  Rule: A file that does not fit is refused, by the reader and the schema alike

    Scenario Outline: A file with a wrong part is refused
      Given the files "code.graph.json"
      And the graph file's "<key>" is <value>
      When the files are read
      Then it is refused, saying "<message>"
      And the schema refuses the graph file too

      Examples:
        | key            | value      | message                                       |
        | format         | "2"        | graph format 2 is not one this pgraph reads   |
        | layer          | "Code"     | layer must be a lower-case name               |
        | nodes.0.id     | "package"  | must start with the layer's prefix            |
        | nodes.0.kind   | "Package!" | nodes.0.kind must be a lower-case name        |
        | nodes.0.label  | ""         | nodes.0.label must be non-empty text          |
        | nodes.0.shape  | "round"    | nodes.0 has an unknown key                    |
        | links.0.weight | "0"        | links.0.weight must be a whole number above 0 |

    Scenario: A file with no format number is refused
      Given the files "code.graph.json"
      And the graph file has no "format"
      When the files are read
      Then it is refused, saying "the file has no format number"
      And the schema refuses the graph file too

    Scenario: A file whose links_to names its own layer is refused
      Given the files "code.graph.json"
      And the graph file's "links_to" is '["code"]'
      When the files are read
      Then it is refused, saying "links_to names the file's own layer"

    Scenario: A link into a layer links_to does not name is refused
      Given the files "infra.graph.json"
      And the graph file has no "links_to"
      When the files are read
      Then it is refused, saying "links.0 ends in the layer \"code\", which links_to does not name"

    Scenario: A node whose parent is not in the file is refused
      Given the files "code.graph.json"
      And the graph file's "nodes.3.parent" is "code:package/gone"
      When the files are read
      Then it is refused, saying "the parent \"code:package/gone\" of \"code:cublet/pubbase/errors\" is not in the file"

    Scenario: A node inside itself is refused
      Given the files "code.graph.json"
      And the graph file's "nodes.0.parent" is "code:cublet/pubbase/errors"
      When the files are read
      Then it is refused, saying "is inside itself"

    Scenario: An id that is there twice is refused
      Given the files "code.graph.json"
      And the graph file's "nodes.1.id" is "code:package/pubbase"
      When the files are read
      Then it is refused, saying "\"code:package/pubbase\" is there twice"

    Scenario: A link from a node that is not in the file is refused
      Given the files "code.graph.json"
      And the graph file's "links.0.source" is "code:cublet/gone"
      When the files are read
      Then it is refused, saying "links.0 starts at \"code:cublet/gone\", which is not in the file"
