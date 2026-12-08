# PomoKat

Open-Source-Software, mit der Pomologinnen und Pomologen Streuobstbäume dokumentieren können: Flächen, Bäume, Sorten, Bestimmung, Pflege, Erträge und Fotos. Die App funktioniert offline und ist für den Einsatz draußen auf der Wiese gebaut.

| Teil | Ordner | Stand |
| --- | --- | --- |
| Mobile-App (React Native / Expo) | [`mobile/`](mobile/) | MVP |
| PomoKat-Cloud (Next.js, selbst hostbar) | `web/` | geplant |

App und Cloud sind kostenlos und Open Source. Jede und jeder kann eine eigene Cloud-Instanz betreiben.

Setup, Funktionen und Aufbau stehen in [`mobile/README.md`](mobile/README.md).

## Lizenz

[MIT](LICENSE)

## Releases

Jeder Push auf den Branch `release` baut über GitHub Actions eine signierte Android-APK und veröffentlicht sie unter [Releases](../../releases).
