# AW-CFG-001: the assistant's two partner sites, on their live target.
@cap:site-assistant @readonly @targets:live
Feature: The partner sites' agents can be reached from AutomationWorker

  @kind:integration @tier:lean @ac:AW-CFG-001
  Scenario: Both partner manifests are published and readable from another site
    Then "https://wentworthpointcommunitygroup.com.au/wp-content/plugins/agentify/agent/wpcg_community_agent/agent-manifest.json" returns JSON with "networks"
    And "https://wentworthpointcommunitygroup.com.au/wp-content/plugins/agentify/agent/wpcg_community_agent/agent-manifest.json" can be read by other sites
    And "https://wentworthpointsportsclub.com.au/wp-content/plugins/agentify/agent/wpsc_club_agent/agent-manifest.json" returns JSON with "networks"
    And "https://wentworthpointsportsclub.com.au/wp-content/plugins/agentify/agent/wpsc_club_agent/agent-manifest.json" can be read by other sites
