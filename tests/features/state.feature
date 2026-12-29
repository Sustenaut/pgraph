Feature: Where a person is, kept in the address
  The centre, how it is seen and the node picked, as a short text a page can
  keep in its address and read back.

  Rule: What is written is read back

    Scenario: A centre, a mode and a picked node
      When the state is written:
        """
        {"centre": "code:cublet/pubdep/change", "mode": "around", "selected": "code:function/pubdep/change#Change.kind"}
        """
      Then the result is "code%3Acublet%2Fpubdep%2Fchange--around--code%3Afunction%2Fpubdep%2Fchange%23Change.kind"

    Scenario: An id with two dashes in it comes back whole
      When the state "#code%3Aa%2D%2Db--around--code%3Ac%2D%2Dd" is read
      Then the result is:
        """
        {"centre": "code:a--b", "mode": "around", "selected": "code:c--d"}
        """

    Scenario: Dashes in an id are encoded, so they never read as the separator
      When the state is written:
        """
        {"centre": "code:a--b", "mode": "inside", "selected": null}
        """
      Then the result is "code%3Aa%2D%2Db--inside"

    Scenario: The start is empty
      When the state is written:
        """
        {"centre": null, "mode": "inside", "selected": null}
        """
      Then the result is empty

    Scenario: A picked node at the top keeps its place
      When the state "#--inside--code%3Apackage%2Fpubbase" is read
      Then the result is:
        """
        {"centre": null, "mode": "inside", "selected": "code:package/pubbase"}
        """

    Scenario Outline: Anything else is the start
      When the state "<text>" is read
      Then the result is:
        """
        {"centre": null, "mode": "inside", "selected": null}
        """

      Examples:
        | text                  |
        | #                     |
        | #a--sideways          |
        | #%E0%A4%A--inside     |
        | #a--inside--b--c      |
