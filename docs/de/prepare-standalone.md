---
title:       Prepare Standalone
description: Action, die die Standalone-Ausgabe von Next.js um .next/static, public und weitere Ordner ergänzt, damit sie allein mit node server.js läuft.
order:       110
slug:        prepare-standalone
section:     Actions
---

[`prepare-standalone`](https://github.com/DasRed/github-workflows/tree/main/.github/actions/prepare-standalone)
vervollständigt die Standalone-Ausgabe von Next.js. Mit `output: 'standalone'` legt `next build` einen Server samt der
nötigen `node_modules` in `.next/standalone` ab, kopiert aber die Client-Assets aus `.next/static` und den Ordner
`public` nicht mit. Die Action holt das nach, danach läuft der Ordner allein mit `node server.js`, und das
`Dockerfile` muss nur noch ihn kopieren. [Node.js Docker CI/CD](node-docker.md) ruft sie mit `standalone: true` auf.

## Aufruf

Nach dem Build:

```yaml
- run: npm run build

- uses: DasRed/github-workflows/.github/actions/prepare-standalone@v2
  with:
    paths: |
           .next/static
           public
           content
```

Das passende `Dockerfile`:

```dockerfile
COPY ./.next/standalone /var/www
# package.json getrennt, weil das Release die Version erst nach dem Build hochzählt
COPY ./package.json /var/www/package.json
```

## Inputs

| Name        | Pflicht | Standard                 | Beschreibung                                                          |
|-------------|---------|--------------------------|-----------------------------------------------------------------------|
| `directory` | nein    | `.next/standalone`       | Ordner der Standalone-Ausgabe, Ziel aller Pfade aus `paths`           |
| `paths`     | nein    | `.next/static`, `public` | Pfade relativ zum Repository, je Zeile oder durch Komma getrennt      |

Jeder Pfad aus `paths` landet unter demselben Pfad in `directory`, aus `public` wird also
`.next/standalone/public`. Ordner und einzelne Dateien gehen beide, ein vorhandenes Ziel wird überschrieben. Gibst du
`paths` an, ersetzt das die Standardliste. Nimm `.next/static` und `public` dann mit auf.

## Prüfungen

- Fehlt `directory`, bricht die Action ab. Meist fehlt dann `output: 'standalone'` in der `next.config`.
- Ein Pfad aus `paths`, den es nicht gibt, wird mit einer Warnung übersprungen.
- Alle Pfade müssen im Repository liegen. Absolute Pfade, `..` und ein Pfad, der `directory` selbst enthält, brechen
  ab.

## Umstieg vom eigenen Script

Hatte das Projekt ein `postbuild`-Script wie `scripts/prepare-standalone.ts`, schreibst du dessen Ordnerliste in
`paths` und löschst Script und `postbuild`. Bleibt es, kopiert die Action dieselben Dateien nur ein zweites Mal. Das
Script brauchst du nur noch, wenn du lokal mit `npm run build && npm start` die Standalone-Ausgabe startest.
