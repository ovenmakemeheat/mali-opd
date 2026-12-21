# Backstage backend

The backend serves the bundled portal, guest authentication, the software
catalog, and catalog diagnostics. The production database is the existing
PostgreSQL database in the `mali-opd` namespace. Local development uses the
in-memory SQLite configuration in the root `app-config.yaml`.

The catalog is populated from the root `catalog-info.yaml` file. The backend
does not install the scaffolder or outbound integrations.
