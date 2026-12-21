# Phase 2 release platform

The platform endpoints use the CachyOS host's Tailscale HTTPS certificate. The files here are templates; TLS and application credentials are provisioned as Kubernetes Secrets and are not stored in Git.

| Service | Endpoint | Storage |
| --- | --- | --- |
| Forgejo | `https://piang-cachyos.tailead846.ts.net:30444` | 5 GiB PVC |
| Forgejo SSH | `ssh://git@piang-cachyos.tailead846.ts.net:30222` | Same Forgejo PVC |
| Harbor | `https://piang-cachyos.tailead846.ts.net:30443` | 8 GiB registry PVC, 1 GiB each for jobs, database, and Redis |
| Argo CD | ClusterIP in `argocd`; use a local port-forward | No PVC in the single-node install |

The registry chart is pinned to Harbor chart 1.20.0 (Harbor 2.16.0), and Forgejo is pinned to 17.0.4. Argo CD is installed from the upstream v3.6.7 manifest. Keep these pins explicit and update them through a reviewed change.

## First installation

1. Create `forgejo`, `harbor`, and `argocd` namespaces. Copy the existing `mali-opd/mali-opd-tls` TLS secret into `forgejo/forgejo-tls` and `harbor/harbor-tls`, preserving only its `tls.crt` and `tls.key` data.
2. Create `harbor/harbor-admin` with key `HARBOR_ADMIN_PASSWORD`. Set a fresh password. Harbor's internal PostgreSQL password must also be replaced from the chart default before installation; pass it as a private, mode-0600 Helm values file outside this repository.
3. Install Forgejo from `forgejo.yaml`, install Argo CD from the pinned upstream manifest, and install Harbor with `helm upgrade --install harbor harbor/harbor --version 1.20.0 -n harbor -f deploy/platform/harbor-values.yaml` plus the private Helm values file. Then run `bash scripts/configure-argocd-repo-server-dns.sh`; Argo CD pods do not inherit the host's Tailscale DNS resolver, so this adds the current host Tailscale address to the repo-server pod's host aliases. Re-run it after a Tailscale address change.
4. Wait for each platform Deployment and Harbor PVC to become ready. Keep Argo CD's server as ClusterIP; inspect it with `kubectl -n argocd port-forward svc/argocd-server 8080:443`.
5. Create the Forgejo administrator with the Forgejo CLI inside the pod. Turn on 2FA for the administrator before creating release credentials.
6. Create a private `ovenmakemeheat/mali-opd` repository in Forgejo and push the reviewed `main` branch there. Do not point it at the GitHub remote. Set the Forgejo repository variable `HARBOR_REGISTRY=piang-cachyos.tailead846.ts.net:30443` and repository secrets `HARBOR_USERNAME`, `HARBOR_PASSWORD`, and `GITOPS_TOKEN`. Use a Harbor robot account scoped to project `mali-opd`: read/write for CI, read-only for Kubernetes.
7. Create `mali-opd/harbor-pull` as a Docker config Secret from the Harbor read-only robot credentials. Create an Argo CD repository credential for the private Forgejo repository with a read-only Forgejo token.
8. Register one Forgejo runner at repository scope for `ovenmakemeheat/mali-opd`. Use the pinned Forgejo Runner binary, verify its release signature with the published Forgejo key, set its label to `mali-opd:host`, and use the config in `forgejo-runner-config.yml`. The runner uses the host executor because the current CI scripts invoke Docker. Its service account must be able to access `/var/run/docker.sock`, which grants host-level control; keep the Forgejo repository private, limit write access to trusted maintainers, and never enable pull-request workflows on this runner.
9. Apply `deploy/argocd/mali-opd-application.yaml` after the repository has the `deploy/production` overlay and Argo CD has its read-only repo credential.

The `GITOPS_TOKEN` secret should be a narrowly scoped token that can push only to this repository. The promotion workflow is restricted to manual runs on `main`. It validates a full SHA-256 digest, changes only the production Kustomize image pin, and pushes that GitOps commit. The CI workflow ignores commits under `deploy/production/**` so a promotion does not rebuild the same image.

Protect `main` in Forgejo so routine changes use reviewed pull requests. The host runner still receives only trusted `main` workflows; the repository workflow deliberately has no pull-request trigger. Use repository-scoped runner registration rather than an organization-wide or global runner.

## Release flow

1. Push a change to Forgejo `main`. The runner executes lint, types, tests, builds, source scans, and the image scan.
2. On success, CI publishes `mali-opd:sha-<12 commit characters>` to Harbor and attaches both source and image SPDX SBOMs to the pushed image digest as OCI artifacts. The complete digest is recorded in the workflow output and `.ci-artifacts/mali-opd-image-ref.txt`.
3. Run **promote production image** manually on `main` with that `sha256:...` digest. The workflow pushes a GitOps commit. Argo CD applies the image digest and reports sync/health status.
4. Confirm the app's `/` and `/v1/health` endpoints and complete the synthetic consultation flow before treating the release as accepted.

## Rollback and operating limits

Rollback by reverting the promotion commit on Forgejo `main`; Argo CD will restore the previous digest. Keep the previous Harbor digest until the new release passes the synthetic consultation check. Argo CD self-heals live drift and prunes removed objects, so inspect any manual Kubernetes change in Argo CD before changing it back.

This is a single-node deployment using K3s `local-path` volumes. A host loss can remove Forgejo, Harbor, and application data together; the local-path reclaim policy is not an off-host backup. Keep independent backups of the Forgejo PVC, Harbor registry/database PVCs, and Mali OPD PostgreSQL before relying on releases for recovery.
