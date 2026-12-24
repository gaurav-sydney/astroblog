# AW-CFG-001: the assistant's two partner sites, on their live target. The network URLs are the live ones in
# capabilities/experience/site-assistant/partner-targets.yaml; change both together. The kit reads each partner's
# manifest the way the runtime does (the network URL's folder plus agent-manifest.json) and checks it lists the
# network the URL names.
@cap:site-assistant @readonly @targets:live
Feature: The partner sites' agents can be reached from AutomationWorker

  @kind:integration @tier:lean @ac:AW-CFG-001
  Scenario: Both partner networks are published and readable from another site
    Then the partner network "https://wentworthpointcommunitygroup.com.au/wp-content/plugins/agentify/agent/wpcg_community_agent" is published and other sites can read it
    And the partner network "https://wentworthpointsportsclub.com.au/wp-content/plugins/agentify/agent/wpsc_club_agent" is published and other sites can read it
