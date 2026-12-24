# AW-DIR-001 Agentic Software Directory: acceptance criteria (journey-first, tests-first).
# Requested by Gaurav (OWNER), 18 Dec 2026; kind CFR. Journey J-DIR-01. Each scenario is a check in
# capabilities/content/agentic-directory/tests/directory.test.mjs, tagged with its criterion id, written before the pages.

Feature: A public directory of the open-source agentic projects being watched

  Background:
    Given the watchlist snapshot src/data/agentic-directory.json, synced from FRACTEDGE-platform experiments/WATCHLIST.yaml

  @AW-DIR-001-AC1
  Scenario: the directory is one click from every page
    When any page is built
    Then its header links "Agentic Software Directory" to /agentic-software-directory/
    And its footer links to the same page

  @AW-DIR-001-AC2
  Scenario: the directory lists exactly the public entries
    Given a watchlist with public and private entries
    When the site is built
    Then the directory has one card per public entry, sorted by name, with what it is, its status and its page link
    And an empty snapshot builds a directory that says no projects are listed yet

  @AW-DIR-001-AC3
  Scenario: a project page carries the comparison material
    When a public entry's page is built
    Then it shows what it is, why it is watched, its status, its verdict when there is one, its alternatives and its experiment posts
    And an alternative that is in the directory links to its page, and one that is not links out
    And the page has a canonical, a description, SoftwareApplication JSON-LD and a sitemap entry

  @AW-DIR-001-AC4
  Scenario: private entries and fields never publish
    Given an entry with public false, and a public entry with private_notes
    When the watchlist is synced and the site is built
    Then neither the private entry nor any private field is in the snapshot or the build

  @AW-DIR-001-AC5
  Scenario: client and employer names are refused
    Given private terms set outside the repo
    When a public entry's text contains one
    Then the sync fails and names the entry, not the term's context

  @AW-DIR-001-AC6
  Scenario: experiment posts and project pages link both ways
    Given a post whose frontmatter lists tools: [a project id]
    Then the project page lists the post and the post links to the project page
    And the experiment template has What we tried, Tests, Conclusion and Alternatives sections
    And new-experiment-post.mjs writes a draft filled only from the watchlist

  @AW-DIR-001-AC7
  Scenario: the design holds
    When the directory and a project page render at 390 and 1280 px
    Then neither scrolls sideways or throws
