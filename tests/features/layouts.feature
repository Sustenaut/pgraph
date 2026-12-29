Feature: Where the nodes sit
  The viewer works out every layout; a graph file holds no positions. The
  same files always give the same picture, whatever order their nodes come
  in, and a layered layout breaks a cycle the same way each time and marks
  the link it drew against the flow.

  Rule: Every layout places every node, and the same files place them the same

    Scenario Outline: The same files give the same picture, whatever order they come in
      Given the files "code.graph.json, publet.graph.json"
      When I lay out "<centre>" <layout> twice, then from the files turned round
      Then the result is "1 picture"

      Examples:
        | layout   | centre                |
        | layered  | top                   |
        | layered  | code:package/pubdep   |
        | radial   | top                   |
        | circular | code:package/pubdep   |
        | force    | top                   |
        | force    | publet:corpus/pdc     |

    Scenario Outline: Every node of a view has a place
      Given the files "code.graph.json"
      When I look around "<centre>" up to 2 links away
      Then every node of the view has a place

      Examples:
        | centre                     |
        | code:cublet/pubbase/errors |
        | code:package/pubdep        |

  Rule: A layered layout breaks cycles in a fixed way and marks the link

    Scenario: Two publications that cite each other: the link back from the walk is marked
      Given the files "publet.graph.json"
      When I look inside "publet:corpus/pdc"
      And I lay it out layered
      Then the result is:
        """
        ["cites:publet:doc/pdc/glossary>publet:doc/pdc/method"]
        """

    Scenario: The code's uses have no cycle, so nothing is marked
      Given the files "code.graph.json"
      When I look inside "code:package/pubdep"
      And I lay it out layered
      Then the result is empty
