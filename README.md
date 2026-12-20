# Instagram Library

Personal saved-content archive built with TanStack Start, React, TypeScript and PostgreSQL/pgvector. The app supports private owner login, duplicate-safe single and bulk URL capture, collections, search, title and notes editing, and a gallery for archived images and videos. PWA support, Instagram Saved sync and AI enrichment remain planned.

## Quick Start

Use Node 24 (`.nvmrc`). Run from the repository checkout:

```bash
npm ci
npm run local:setup
npm run auth:setup
npm run db:up
npm run db:migrate
npm run smoke:local
npm run dev
```

Open `http://127.0.0.1:3000`. Read `.local-login` locally for the owner password. See [Use the Library](docs/how-to/how-to-use-library.md). See [Development Setup](docs/how-to/how-to-setup-development.md) for environment and database details.

## Documentation

- [Technical Documentation](docs/README.md)
- [Planning and Decisions](about-this-repo/planning/README.md)
- [Roadmap](ROADMAP.md)
- [Changelog](CHANGELOG.md)
- [Cloud Context Reconciliation](about-this-repo/planning/discussions/cloud-context-reconciliation.md)
- [Documentation Maintenance](docs/how-to/how-to-maintain-documentation.md)

## Checks

```bash
npm test
npm run typecheck
npm run build
npm run format:check
npm run docs:check
npm run smoke:local
```

## Repository Status

The repository contains the implementation and planning for local development. Feature work uses separate Git worktrees. Production deployment remains deferred.

## Ownership and License

Owner: Keily. Private personal project; no redistribution license has been selected. No license grant is implied by documentation-hub scaffolding.
