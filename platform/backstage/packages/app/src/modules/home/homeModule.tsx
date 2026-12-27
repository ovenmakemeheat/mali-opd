import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { HomePageWidgetBlueprint } from '@backstage/plugin-home-react/alpha';
import { MarkdownContent } from '@backstage/core-components';

const content = `
## Mali OPD platform

This portal catalogs the clinical application, CachyOS K3s host, PostgreSQL,
OpenRouter inference, Forgejo, Harbor, Argo CD, and the deployed observability
stack. Analytics and off-host recovery are still prepared but not deployed.

### Live services

- [Open the clinical application](https://piang-cachyos.tailead846.ts.net/)
- [Open Forgejo](https://piang-cachyos.tailead846.ts.net:30444/)
- [Open Harbor](https://piang-cachyos.tailead846.ts.net:30443/)
- [Observability runbook](https://piang-cachyos.tailead846.ts.net:30444/ovenmakemeheat/mali-opd/src/branch/main/docs/observability-runbook.md)
- Browse the [software catalog](https://piang-cachyos.tailead846.ts.net/backstage/catalog)

Grafana, Prometheus, and Tempo stay cluster-private. The runbook explains how
to use local port-forwarding to reach them; alert state is currently available
in Prometheus and Grafana only.

The portal is served over Tailscale HTTPS. Backstage guest sign-in is enabled
for this tailnet-only endpoint.

### Backup setup still needed

The encrypted PostgreSQL backup script and restore runbook are ready. The
off-host target still needs an S3-compatible bucket and endpoint, credentials,
an age public recipient, retention settings, a recovery host, and the actual
Forgejo and Harbor volume paths.
`;

const gettingStartedWidget = HomePageWidgetBlueprint.make({
  name: 'platform-overview',
  params: {
    name: 'PlatformOverview',
    title: 'Mali OPD platform',
    description: 'Live services and the remaining platform work',
    components: async () => ({
      Content: () => <MarkdownContent content={content} />,
    }),
  },
});

export const homeModule = createFrontendModule({
  pluginId: 'home',
  extensions: [gettingStartedWidget],
});
