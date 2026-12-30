---
title:       Node.js Docker CI/CD
description: Wiederverwendbarer Workflow für Test, Build, Release, Multi-Arch-Docker-Image in GHCR, Deployment per Dockhand und Meldung an Home Assistant.
order:       10
slug:        node-docker
section:     Workflows
---

[`node-docker.yml`](https://github.com/DasRed/github-workflows/blob/main/.github/workflows/node-docker.yml) ist der
komplette Ablauf für ein Node.js-Projekt, das als Docker-Container läuft. Er besteht aus drei Jobs.

## Ablauf

1. **publish**
    - Checkt das Repository mit voller Historie aus und richtet Node.js mit npm-Cache ein.
    - Führt `npm ci`, `npm run test --if-present` und `npm run build --if-present` aus.
    - Mit `standalone: true`: ergänzt die Standalone-Ausgabe von Next.js, siehe
      [Next.js standalone](#nextjs-standalone).
    - Auf `main` oder `master`: Release per [Semantic Release](semantic-release.md). Hat das Projekt ein eigenes
      npm-Script `semantic-release`, läuft stattdessen dieses.
    - Zeigt der aktuelle Commit auf den Tag `v<version>` aus der `package.json`, entstand in diesem Lauf also ein
      Release, baut er ein Image für `linux/amd64` und `linux/arm64` aus dem `Dockerfile` und schiebt es nach
      `ghcr.io/<owner>/<repo>` mit den Tags `<major>`, `<major>.<minor>`, `<version>` und `latest`.
2. **deploy** – nur wenn ein Image veröffentlicht wurde und `deploy` auf `true` steht: aktualisiert den Container in
   der angegebenen Dockhand-Umgebung auf das neue `latest`-Image, siehe [Dockhand Update](dockhand-update.md).
3. **notify** – läuft immer, außer mit `notify: false`, und meldet das Ergebnis an Home Assistant, siehe
   [Home Assistant Notification](homeassistant-notify.md). Ein übersprungenes Deployment zählt als Erfolg.

## Voraussetzungen im Projekt

- `package.json` mit `version` und eine `package-lock.json`
- ein `Dockerfile` im Wurzelordner
- optional die npm-Scripts `test` und `build`

## Aufruf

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
> Die `permissions` im aufrufenden Workflow sind nötig. Sie begrenzen, was der `GITHUB_TOKEN` im wiederverwendbaren
> Workflow darf: Schreibrechte für Tags und Releases, Pakete für das Image, Issues und Pull Requests für die
> Kommentare von semantic-release.

## Inputs

| Name                   | Typ     | Pflicht | Standard                 | Beschreibung                                                                                   |
|------------------------|---------|---------|--------------------------|------------------------------------------------------------------------------------------------|
| `environment`          | string  | ja      |                          | Name der Dockhand-Umgebung für das Deployment                                                  |
| `container-name`       | string  | nein    | Name des Repos           | Name des Containers, der aktualisiert wird                                                     |
| `node-version`         | string  | nein    | `26`                     | Node.js-Version für Installation, Test und Build                                               |
| `deploy`               | boolean | nein    | `true`                   | `false` veröffentlicht nur das Image                                                           |
| `docker-cache`         | boolean | nein    | `true`                   | `false` baut das Image ohne Docker-Cache                                                       |
| `notify`               | boolean | nein    | `true`                   | `false` schaltet die Meldung an Home Assistant ab, wenn ein aufrufender Workflow selbst meldet |
| `changelog`            | boolean | nein    | `true`                   | `CHANGELOG.md` im Repository pflegen                                                           |
| `release-docs`         | boolean | nein    | `false`                  | `docs:`-Commits lösen ein Patch-Release aus                                                    |
| `backmerge-branch`     | string  | nein    | `develop`                | Branch für den Backmerge, leer schaltet ab                                                     |
| `standalone`           | boolean | nein    | `false`                  | `true` ergänzt nach dem Build die Standalone-Ausgabe von Next.js                               |
| `standalone-directory` | string  | nein    | `.next/standalone`       | Ordner der Standalone-Ausgabe, Ziel aller Pfade aus `standalone-paths`                         |
| `standalone-paths`     | string  | nein    | `.next/static`, `public` | Pfade relativ zum Repository, je Zeile oder durch Komma getrennt                               |

`changelog`, `release-docs` und `backmerge-branch` gelten nur für das eingebaute semantic-release, siehe
[Semantic Release](semantic-release.md).

## Secrets

| Name                        | Pflicht | Beschreibung                                                         |
|-----------------------------|---------|----------------------------------------------------------------------|
| `dockhand-host`             | ja      | Basis-URL des Dockhand-Servers, z. B. `https://dockhand.example.com` |
| `dockhand-token`            | ja      | API-Token für Dockhand                                               |
| `homeassistant-webhook-url` | ja      | Vollständige URL des Home-Assistant-Webhooks                         |

## Outputs

| Name       | Beschreibung                                                                              |
|------------|-------------------------------------------------------------------------------------------|
| `released` | `true`, wenn der Lauf ein Release erzeugt und das Image veröffentlicht hat, sonst `false` |
| `version`  | Version des Releases aus der `package.json`, leer ohne Release                            |
| `image`    | Name des Images ohne Tag, z. B. `ghcr.io/owner/repo`                                      |

Damit können weitere Jobs auf ein Release reagieren. [MCP Server CI/CD](mcp-publish.md) nutzt das, um nach dem
Release den Eintrag in die MCP Registry zu machen.

## Eigenes semantic-release

Hat die `package.json` ein Script `semantic-release`, ruft der Workflow wie bisher `npm run semantic-release` auf, und
die Konfiguration des Projekts gilt. So laufen bestehende Projekte unverändert weiter. Zum Umstieg entfernst du aus
der `package.json` die Abhängigkeiten `semantic-release`, `@semantic-release/*` und
`conventional-changelog-conventionalcommits`, den Schlüssel `release` und die Scripts `semantic-release`,
`publish:check` und `prepublishOnly`. Was dein bisheriges Setup zusätzlich machte, stellst du über die Inputs ein:

| Bisher im Projekt                              | Mit dem eingebauten semantic-release |
|------------------------------------------------|--------------------------------------|
| `releaseRules` mit `docs` → `patch`            | `release-docs: true`                 |
| `@semantic-release/exec` für die `server.json` | nichts, passiert automatisch         |
| kein `@semantic-release/changelog`             | `changelog: false`                   |
| Backmerge nach `develop`                       | nichts, passiert automatisch         |

## Next.js standalone

Mit `output: 'standalone'` legt `next build` einen Server samt der nötigen `node_modules` in `.next/standalone` ab,
aber ohne `.next/static` und `public`. Mit `standalone: true` kopiert der Workflow sie direkt nach dem Build mit der
Action [Prepare Standalone](prepare-standalone.md) hinein. Danach läuft der Ordner allein mit `node server.js`, und
das `Dockerfile` muss nur noch ihn kopieren. Ein bisheriges `postbuild`-Script mit derselben Aufgabe kann raus.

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

Gibst du `standalone-paths` an, ersetzt das die Standardliste. Nimm `.next/static` und `public` dann mit auf.

## Pakete aus GitHub Packages

Die Installation holt die Pakete im Scope des Owners (z. B. `@dasred/…`) aus GitHub Packages und alle anderen von
npmjs.com. `actions/setup-node` schreibt Scope und `GITHUB_TOKEN` in eine eigene `.npmrc`, das Projekt braucht dafür
weder `.npmrc` noch Secret.

- Der `GITHUB_TOKEN` eines anderen Repositorys darf ein Paket nur lesen, wenn das Paket es erlaubt: in den
  Paket-Einstellungen unter **Manage Actions access** das nutzende Repository mit der Rolle **Read** hinzufügen.
- Ein Paket des Scopes, das nur auf npmjs.com liegt, lässt sich so nicht installieren. Veröffentliche es zusätzlich in
  GitHub Packages (`publish-github: true` in [Node.js npm CI/CD](node-npm.md)) oder binde es mit `github:owner/repo` ein.
- Das Token steht in jedem Schritt des Jobs in `NODE_AUTH_TOKEN`, auch in Test und Build.

## Gut zu wissen

- **Kein Release, kein Image.** Commits ohne `feat:`, `fix:` oder `perf:` erzeugen kein Release, also auch kein Image und kein
  Deployment. Der Lauf ist trotzdem grün.
- **`environment` und alle Secrets sind Pflicht**, auch mit `deploy: false`. Die Meldung an Home Assistant lässt sich
  nicht abschalten.
- **Runner:** Alle Jobs laufen auf `ubuntu-26.04`.
- **Cache:** Der Docker-Build nutzt den GitHub-Actions-Cache (`type=gha`), das beschleunigt Folge-Builds deutlich.
  Mit `docker-cache: false` liest und schreibt er ihn nicht und baut jedes Mal komplett neu. Ein vorhandener Cache
  bleibt dabei liegen und gilt wieder, sobald du ihn einschaltest. Den npm-Cache betrifft das nicht.
