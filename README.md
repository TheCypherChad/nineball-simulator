# 9-Ball Ziel- & Physik-Simulator

Realistische 3D-Billard-Trainings-Web-App (PWA) für **MacBook & Smartphone**, um Zielbild, Schnittwinkel, Ghost Ball, Fraktionen und reale 3D-Billardphysik auf **7-ft- und 9-ft-Tischen** zu trainieren.

## Highlights

- **Maßstabsgetreue 3D-Geometrie (1:1 SI-Meter):** Umschaltbar zwischen **7-ft Barbox** (`198 × 99 cm`) und **9-ft Turniertisch** (`254 × 127 cm`), inkl. wählbarer Taschen-Enge (*Standard 4,75″* vs. *Turnier / Tight 4,25″*) und echter abgewinkelter Einlaufbacken (Jaws).
- **Körpergrößen- & Stance-Kamera:** Startet mit **185 cm Körpergröße** (Steh-Augenhöhe über dem Tisch automatisch berechnet) und konfigurierbarer **Queue-View** (Augenhöhe über dem Queue, Kopf-Abstand, FOV & seitlicher Augen-Versatz für Parallaxe-Tests).
- **4 Kameras:** Queue-View (`1`), Stehend (`2` + „Runter in den Stoß“), Top-Down (`3`), Taschen-Blick (`4`).
- **Ziel- & Trainingsmodi:**
  - **Lern-Modus:** Ghost Ball, Kontaktpunkt, 90°-Stun-Tangentenlinie, **Fraktions-Anzeige** (*Voll, 3/4, 1/2, 1/4, 1/8 Ball* + Schnittwinkel & Überlappung) sowie gelbe **Throw-/Squirt-Korrekturlinie**.
  - **Blind-Zielen → Prüfen:** Komplett ohne Hilfen zielen, dann exakte Abweichung in Grad (`°`) und Millimetern (`mm`) anzeigen lassen.
- **Eigene 480-Hz 3D-Billardphysik:** Gleiten vs. Rollen, Nachlauf (Topspin), Rücklauf (Draw), Seiteneffet (English), **Collision- & Spin-Induced Throw (CIT/SIT)**, **Squirt/Deflection** (*Standard-Holzoberteil* vs. *Low-Deflection/Carbon*) und Swerve bei Queue-Elevation.
- **9-Ball Drills, Freier Tisch-Editor & Gratis-Sync:** 8 kuratierte Problemstöße, volles 9-Ball-Rack, Kugeln frei verschieben, eigene Problemstöße speichern, **1-Klick Stoß-Link teilen** und Backup-Sync zwischen MacBook und Smartphone.

## Tastenkürzel (MacBook)

| Taste | Aktion |
|---|---|
| `1` – `4` | Kamera wechseln (Queue / Stehend / Top-Down / Tasche) |
| `←` / `→` | Feinzielen (`0,25°`, mit `Shift` `0,05°`) |
| `↑` / `↓` | Stoßstärke anpassen |
| `Leertaste` | Stoß ausführen |
| `G` | Ghost Ball ein-/ausblenden |
| `B` | Zwischen Lern-Modus & Blind-Zielen wechseln |
| `R` | Stoß sofort wiederholen (Reset) |

## Lokal starten

```bash
npm install
npm run dev
```
