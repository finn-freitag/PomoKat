# PomoKat

Open-Source-Software, mit der Pomologinnen und Pomologen, Streuobstvereine und Kommunen ihre Streuobstbäume dokumentieren: Flächen, Bäume, Sorten, Bestimmung, Pflege, Erträge und Fotos. Die App funktioniert offline und ist für den Einsatz draußen auf der Wiese gebaut; die Cloud bringt Web-Oberfläche, Synchronisation, öffentliche Profil- und Baumseiten und gemeinsames Arbeiten.

| Teil | Ordner | Stand |
| --- | --- | --- |
| Mobile-App (React Native / Expo) | [`mobile/`](mobile/) | 1.1 |
| PomoKat-Cloud (Next.js, selbst hostbar) | [`web/`](web/) | 1.1 |
| Gemeinsamer Code (Typen, Konstanten, Geo, Sync-Protokoll) | [`packages/shared/`](packages/shared/) | |

App und Cloud sind kostenlos und Open Source. Jede und jeder kann eine eigene Cloud-Instanz betreiben – Anleitung in [`web/README.md`](web/README.md).

## Entwicklung

Das Repository ist ein npm-Workspace. Abhängigkeiten im Root installieren:

```bash
npm install
npm test          # Tests aller Pakete
npm run typecheck
npm run lint
```

Details zu App und Cloud stehen in [`mobile/README.md`](mobile/README.md) und [`web/README.md`](web/README.md).

## Releases

Jeder Push auf den Branch `release` baut über GitHub Actions eine signierte Android-APK, veröffentlicht sie unter [Releases](../../releases) und baut mit demselben Tag das Docker-Image `ghcr.io/finn-freitag/pomokat-web`. Auch manuell erstellte Releases bekommen ein Image.

## Lizenz

[MIT](LICENSE)
