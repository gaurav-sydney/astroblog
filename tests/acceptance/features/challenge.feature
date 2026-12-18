# The Agentic Web Challenge's own Stage 1 checks (cognizant-ai-labs/agentic-web, conformance/check_site.mjs), run
# as the challenge ships them from AGENTIC_WEB_DIR. The checker only reads, and it blocks the subscribe action.
@cap:agentic-web @readonly @targets:live
Feature: The submitted site passes the challenge's conformance checks

  @kind:api @tier:lean @ac:AWC-S1-FILES
  Scenario: The challenge's file check passes
    Then the challenge's file check passes

  @kind:agentic @tier:lean @ac:AWC-S1-PAGE @ac:FE-122
  Scenario: The challenge's page check passes, with the site assistant answering in the page
    Then the challenge's page check passes
