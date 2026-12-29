Feature: What a view holds
  A view is the top of the graph, the inside of a centre, or what is around
  it. Links are folded up to the nodes the view shows and counted.

  Background:
    Given the files "code.graph.json"

  Rule: The top shows the nodes nothing holds

    Scenario: The top is the packages, their cublets' links folded to them
      When I look at the top
      Then the result is:
        """
        {
          "nodes": ["code:package/pubbase", "code:package/pubdep", "code:package/pubint"],
          "links": ["code:package/pubdep uses code:package/pubbase ×2", "code:package/pubdep uses code:package/pubint ×1"]
        }
        """

  Rule: Inside a node are its children, and what they link to elsewhere

    Scenario: Inside a package are its cublets, with the packages they use outside
      When I look inside "code:package/pubdep"
      Then the result is:
        """
        {
          "nodes": ["code:cublet/pubdep/change", "code:cublet/pubdep/ids"],
          "outside": ["code:package/pubbase", "code:package/pubint"],
          "links": [
            "code:cublet/pubdep/change uses code:cublet/pubdep/ids ×1",
            "code:cublet/pubdep/change uses code:package/pubbase ×1",
            "code:cublet/pubdep/change uses code:package/pubint ×1",
            "code:cublet/pubdep/ids uses code:package/pubbase ×1"
          ]
        }
        """

    Scenario: Inside a cublet are its functions and rules, joined by the tests that ran them
      When I look inside "code:cublet/pubdep/change"
      Then the result is:
        """
        {
          "nodes": ["code:function/pubdep/change#Change.kind", "code:function/pubdep/change#_rust", "code:rule/pubdep/change.base"],
          "outside": [],
          "links": ["code:rule/pubdep/change.base test code:function/pubdep/change#Change.kind ×4"]
        }
        """

  Rule: Around a centre is what it uses and what uses it, at its own depth

    Scenario: Around a cublet, cublets: what it uses below, what uses it above
      When I look around "code:cublet/pubbase/errors" up to 2 links away
      Then the result is:
        """
        {"code:cublet/pubbase/canonical": -1, "code:cublet/pubbase/errors": 0, "code:cublet/pubdep/change": -1, "code:cublet/pubdep/ids": -1}
        """

    Scenario: One link away leaves out what is two away
      When I look around "code:cublet/pubdep/change" up to 1 link away
      Then the result is:
        """
        {"code:cublet/pubbase/errors": 1, "code:cublet/pubdep/change": 0, "code:cublet/pubdep/ids": 1, "code:package/pubint": 1}
        """

    Scenario: Around a package, packages
      When I look around "code:package/pubbase" up to 3 links away
      Then the result is:
        """
        {"code:package/pubbase": 0, "code:package/pubdep": -1}
        """

    Scenario Outline: A node that holds nothing is seen around even when asked for its inside
      When I see "<centre>" <mode> up to 1 link away
      Then the result is "<view>"

      Examples:
        | centre                     | mode   | view                                |
        | code:package/pubdep        | inside | code:package/pubdep~inside          |
        | code:package/pubdep        | around | code:package/pubdep~around          |
        | code:package/pubint        | inside | code:package/pubint~around          |
        |                            | inside | top                                 |
        | code:package/gone          | around | top                                 |

  Rule: Search, links and where a node sits

    Scenario: A label that starts with the text comes first, then a match in the id
      When I search for "ch"
      Then the result is:
        """
        [
          "code:cublet/pubdep/change",
          "code:function/pubdep/change#Change.kind",
          "code:rule/pubdep/change.base",
          "code:function/pubdep/change#_rust"
        ]
        """

    Scenario: Search for nothing finds nothing
      When I search for "  "
      Then the result is empty

    Scenario: A package's links are its cublets', folded to packages
      When I ask what "code:package/pubdep" links to
      Then the result is:
        """
        {"uses": ["code:package/pubbase", "code:package/pubint"], "usedBy": []}
        """

    Scenario: The breadcrumb runs from the top to the node
      When I ask where "code:function/pubdep/change#Change.kind" sits
      Then the result is:
        """
        ["code:package/pubdep", "code:cublet/pubdep/change", "code:function/pubdep/change#Change.kind"]
        """
