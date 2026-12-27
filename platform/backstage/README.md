# Mali OPD Backstage portal

This standalone Backstage app is the infrastructure catalog for the Mali OPD
self-hosted deployment. Its catalog entities live in `catalog-info.yaml`.
Update lifecycle values and descriptions when infrastructure status changes.

The production image is built from this directory with the project-root CI
pipeline. It serves the UI and API on port 7007. In Kubernetes, Traefik removes
the `/backstage` prefix and the app is configured with the public
Tailscale HTTPS URL.

The deployment uses the existing PostgreSQL service in the `mali-opd`
namespace. The backend signing key is stored in the `backstage-auth`
Kubernetes Secret. Guest sign-in is allowed because the ingress is restricted
to the tailnet; do not expose this portal through a public ingress.

For local development, install with the bundled Yarn release and run
`node .yarn/releases/yarn-4.13.0.cjs start`. Local config uses an in-memory SQLite database. Use
`app-config.local.yaml` for any local-only overrides and never commit
credentials.
