# CI/CD go-live (superseded)

Superseded on 22 Dec 2026 by tag-triggered deploys. The old `deliver.yml` deployed on push to `main` behind
`AUTO_DEPLOY`. CI is now `ci.yml`, and deploys come from `deploy/<staging|prod>/<YYYY-MM-DD>.<n>` tags (`deploy.yml`).

The steps, Gaurav's one-time settings and the rollback drill are in [context/runbooks/DEPLOY.md](../../context/runbooks/DEPLOY.md).
