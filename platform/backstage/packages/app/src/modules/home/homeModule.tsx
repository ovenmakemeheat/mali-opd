import { createFrontendModule } from '@backstage/frontend-plugin-api';
import { HomePageWidgetBlueprint } from '@backstage/plugin-home-react/alpha';
import { MarkdownContent } from '@backstage/core-components';

const content = `
## Mali OPD platform

This portal catalogs the clinical application, CachyOS K3s host, PostgreSQL,
OpenRouter inference, Forgejo, Harbor, and Argo CD. The catalog also marks the
observability, analytics, and off-host recovery work that is prepared but not
yet deployed.

### Live services

- [Open the clinical application](https://piang-cachyos.tailead846.ts.net/)
- [Open Forgejo](https://piang-cachyos.tailead846.ts.net:30444/)
- [Open Harbor](https://piang-cachyos.tailead846.ts.net:30443/)
- Browse the [software catalog](https://piang-cachyos.tailead846.ts.net/backstage/catalog)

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
