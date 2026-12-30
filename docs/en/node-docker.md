---
title: Node.js Docker CI/CD
description: Reusable workflow for test, build, release, multi-arch Docker image in GHCR, deployment via Dockhand and notification to Home Assistant.
order: 10
slug: node-docker
section: Workflows
---

[`node-docker.yml`](https://github.com/DasRed/github-workflows/blob/main/.github/workflows/node-docker.yml) is the
complete pipeline for a Node.js project that runs as a Docker container. It consists of three jobs.

## Flow

1. **publish**
    - Checks out the repository with full history and sets up Node.js with npm cache.
    - Runs `npm ci`, `npm run test --if-present` and `npm run build --if-present`.
    - With `standalone: true`: completes the standalone output of Next.js, see
      [Next.js standalone](#nextjs-standalone).
    - On `main` or `master`: release via [Semantic Release](semantic-release.md). If the project has its own npm
      script `semantic-release`, that one runs instead.
    - If the current commit carries the tag `v<version>` from `package.json`, i.e. this run created a release, it
      builds an image for `linux/amd64` and `linux/arm64` from the `Dockerfile` and pushes it to
      `ghcr.io/<owner>/<repo>` with the tags `<major>`, `<major>.<minor>`, `<version>` and `latest`.
2. **deploy** – only when an image was published and `deploy` is `true`: updates the container in the given Dockhand
   environment to the new `latest` image, see [Dockhand Update](dockhand-update.md).
3. **notify** – always runs, except with `notify: false`, and reports the result to Home Assistant, see
   [Home Assistant Notification](homeassistant-notify.md). A skipped deployment counts as success.

## Requirements in the project

- `package.json` with `version` and a `package-lock.json`
- a `Dockerfile` in the root folder
- optionally the npm scripts `test` and `build`

## Call

```yaml
name: CI/CD

on:
  push:
    branches: [ main ]

  workflow_dispatch:

permissions:
  contents:      write
  packages:      write
  issues:        write
  pull-requests: write

jobs:
  pipeline:
    uses: DasRed/github-workflows/.github/workflows/node-docker.yml@v2
    secrets:
      dockhand-host:             ${{ secrets.DOCKHAND_HOST }}
      dockhand-token:            ${{ secrets.DOCKHAND_TOKEN }}
      homeassistant-webhook-url: ${{ secrets.HOMEASSISTANT_WEBHOOK_URL }}
    with:
      environment:    production
      container-name: my-container
```

> [!IMPORTANT]
> The `permissions` in the calling workflow are required. They limit what the `GITHUB_TOKEN` may do inside the
> reusable workflow: write access for tags and releases, packages for the image, issues and pull requests for the
> comments of semantic-release.

## Inputs

| Name                   | Type    | Required | Default                  | Description                                                                              |
|------------------------|---------|----------|--------------------------|------------------------------------------------------------------------------------------|
| `environment`          | string  | yes      |                          | Name of the Dockhand environment to deploy to                                            |
| `container-name`       | string  | no       | repository name          | Name of the container to update                                                          |
| `node-version`         | string  | no       | `26`                     | Node.js version for install, test and build                                              |
| `deploy`               | boolean | no       | `true`                   | `false` only publishes the image                                                         |
| `docker-cache`         | boolean | no       | `true`                   | `false` builds the image without the Docker cache                                        |
| `notify`               | boolean | no       | `true`                   | `false` turns off the Home Assistant notification when a calling workflow reports itself |
| `changelog`            | boolean | no       | `true`                   | Maintain `CHANGELOG.md` in the repository                                                |
| `release-docs`         | boolean | no       | `false`                  | `docs:` commits trigger a patch release                                                  |
| `backmerge-branch`     | string  | no       | `develop`                | Branch for the backmerge, empty disables it                                              |
| `standalone`           | boolean | no       | `false`                  | `true` completes the standalone output of Next.js after the build                        |
| `standalone-directory` | string  | no       | `.next/standalone`       | Folder of the standalone output, target of every path in `standalone-paths`              |
| `standalone-paths`     | string  | no       | `.next/static`, `public` | Paths relative to the repository, one per line or separated by comma                     |

`changelog`, `release-docs` and `backmerge-branch` only apply to the built-in semantic-release, see
[Semantic Release](semantic-release.md).

## Secrets

| Name                        | Required | Description                                                          |
|-----------------------------|----------|----------------------------------------------------------------------|
| `dockhand-host`             | yes      | Base URL of the Dockhand server, e.g. `https://dockhand.example.com` |
| `dockhand-token`            | yes      | Dockhand API token                                                   |
| `homeassistant-webhook-url` | yes      | Full URL of the Home Assistant webhook                               |

## Outputs

| Name       | Description                                                                    |
|------------|--------------------------------------------------------------------------------|
| `released` | `true` if the run created a release and published the image, otherwise `false` |
| `version`  | Version of the release from `package.json`, empty without a release            |
| `image`    | Image name without tag, e.g. `ghcr.io/owner/repo`                              |

Further jobs can react to a release with them. [MCP Server CI/CD](mcp-publish.md) uses that to add the release to
the MCP Registry.

## Own semantic-release

If `package.json` has a script `semantic-release`, the workflow calls `npm run semantic-release` as before and the
project's configuration applies. Existing projects keep running unchanged. To switch, remove the dependencies
`semantic-release`, `@semantic-release/*` and `conventional-changelog-conventionalcommits`, the `release` key and the
scripts `semantic-release`, `publish:check` and `prepublishOnly` from `package.json`. Whatever your previous setup did
on top, you set via the inputs:

| Previously in the project                  | With the built-in semantic-release |
|--------------------------------------------|------------------------------------|
| `releaseRules` with `docs` → `patch`       | `release-docs: true`               |
| `@semantic-release/exec` for `server.json` | nothing, happens automatically     |
| no `@semantic-release/changelog`           | `changelog: false`                 |
| backmerge into `develop`                   | nothing, happens automatically     |

## Next.js standalone

With `output: 'standalone'`, `next build` puts a server with the `node_modules` it needs into `.next/standalone`, but
without `.next/static` and `public`. With `standalone: true` the workflow copies them in right after the build with
the action [Prepare Standalone](prepare-standalone.md). The folder then runs on its own with `node server.js`, and the
`Dockerfile` only has to copy it. An existing `postbuild` script doing the same job can go.

```yaml
    with:
      environment:      production
      standalone:       true
      standalone-paths: |
                        .next/static
                        public
                        content
                        assets
```

Setting `standalone-paths` replaces the default list. Include `.next/static` and `public` then.

## Packages from GitHub Packages

The install takes the packages of the owner scope (e.g. `@dasred/…`) from GitHub Packages and every other package from
npmjs.com. `actions/setup-node` writes the scope and the `GITHUB_TOKEN` into its own `.npmrc`, the project needs no
`.npmrc` and no secret for it.

- The `GITHUB_TOKEN` of another repository may only read a package that grants it access: in the package settings
  under **Manage Actions access** add the using repository with the role **Read**.
- A package of the scope that exists only on npmjs.com cannot be installed this way. Publish it to GitHub Packages as
  well (`publish-github: true` in [Node.js npm CI/CD](node-npm.md)) or reference it with `github:owner/repo`.
- The token is in `NODE_AUTH_TOKEN` for every step of the job, tests and build included.

## Good to know

- **No release, no image.** Commits without `feat:`, `fix:` or `perf:` create no release, hence no image and no
  deployment. The run is still green.
- **`environment` and all secrets are required**, even with `deploy: false`. The Home Assistant notification cannot
  be switched off.
- **Runner:** all jobs run on `ubuntu-26.04`.
- **Cache:** the Docker build uses the GitHub Actions cache (`type=gha`), which speeds up later builds considerably.
  With `docker-cache: false` it neither reads nor writes it and builds from scratch every time. An existing cache stays
  and is used again once you turn it back on. The npm cache is not affected.
