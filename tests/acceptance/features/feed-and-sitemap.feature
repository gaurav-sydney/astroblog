# AC-M2 from docs/specs/automation-worker/blog-hardening/L1.md, the part a running site can show.
@cap:seo @readonly
Feature: Search engines and feed readers find the posts

  @kind:content @tier:lean @ac:AC-M2
  Scenario: The sitemap and the feed are published
    Then "/sitemap-0.xml" answers 200
    And "/rss.xml" is a feed with at least 1 item
