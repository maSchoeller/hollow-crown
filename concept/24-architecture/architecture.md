---
title: 'Game Architecture – Staffel 1 (Delta)'
project: 'Hollow Crown'
date: '2026-10-23'
author: 'Marvin'
version: '1.0'
stepsCompleted: [1, 2, 3, 4, 5, 6, 7, 8, 9]
status: 'complete'
source: 'BMAD-Workflow gds-game-architecture'
gdd: 'concept/21-gdd/gdd.md'
epics: 'concept/26-epics/epics/index.md'
brief: 'concept/20-game-brief/brief.md'
narrative: 'concept/22-narrative/narrative.md'
art: 'concept/23-art-direction/art-direction.md'
decisions: 'concept/24-architecture/decision-log.md'
base: 'concept/10-tech-architecture.md'
supersedes: 'concept/10-tech-architecture.md §2 (Modulstruktur), §6 (Speichern), §9 KI-Budget-Hinweis; T9 aus 01-decisions.md'
---

# Game Architecture – Hollow Crown, Staffel 1 (Delta)

> **Delta-Dokument.** `concept/10-tech-architecture.md` bleibt gültig, wo dieses Dokument schweigt (Stack, Command/Event-Prinzip, Determinismus, Rendering-Grundlagen, i18n, Tools). Hier steht, was Staffel 1 neu braucht oder anders macht. Wo beide widersprechen, gilt dieses Dokument. Herleitungen stehen in `decision-log.md`. **[A]** = vom Produktinhaber gewählt, **[C]** = vom Assistenten gesetzter Default. IDs `AR1` ff. sind die Architekturentscheidungen dieser Etappe.

## 1. Executive Summary

Hollow Crown bleibt ein **Browser-Spiel auf eigenem Stack** (TypeScript, Vite, Babylon.js, Preact) mit reinem, deterministischem Regelkern. Staffel 1 verzehnfacht den Inhalt des Proof of Concept und fügt eine Kampagnenebene hinzu, die über Wochen und mehrere Releases läuft. Daraus folgen die Kernentscheidungen:

- **Zwei Command-Ebenen** (AR2): Neben dem Kampf läuft auch die Kampagne (Weltkarte, Heimat, Händler, Entscheidungen, Tageswechsel) über Commands mit Log. Die ganze Kampagne ist abspielbar und simulierbar.
- **Bedingungen und Wirkungen als Daten** (AR3): Eine kleine, gemeinsame Sprache für `requires` und `effects` trägt Kampagnen-Graph, Szenen, Entscheidungen, Nebenquests und Epilog-Mosaik.
- **Akt-Pakete** (AR15): Shell + Prolog (mit den Dateien der ersten Mission im Precache) bleiben unter 30 MB; der Rest jedes Akts lädt im Hintergrund nach und ist danach offline verfügbar.
- **Speicherformat 2** (AR16–AR18): bis zu 3 Kampagnen je Gerät, Auto-Save nach jeder Aktion, in Standard/Casual 3 Snapshots je Kampagne, Klassik streng nach Ehrensystem; PoC-Spielstände werden nicht migriert.
- **Tageswechsel um 04:00 Ortszeit** (AR6) als Command mit Tagesnummer; der Kern sieht nie eine Uhr. Heimsuchungen entstehen rein aus Seed, Tag und handgesetzten Ankern je Karte (AR7).
- **Gegner-KI im Web Worker** von Anfang an (AR14); der Worker führt dieselben reinen Kernfunktionen aus.
- **Eine Engine, 3D-Szenen für Brett (und später ggf. Heimat)** (AR12): teilen Gelände-, Figuren- und Modellcode; die Weltkarte ist ein flaches Bild mit HTML-Steinen (AR13).

**Bereit für:** `gds-create-epics-and-stories` mit einem neuen technischen Fundament-Epic **E0** vor E1 (siehe §9).

## 2. Projektkontext

### 2.1 Systeme, die Architektur brauchen

| System | Quelle | Neu oder PoC | Komplexität |
|---|---|---|---|
| Kampfkern (Phasen, Formeln, Dreieck, Elemente, Status, Supports, Tod-Modi) | GDD Game Mechanics | PoC, erweitert | mittel |
| Rollenklassen, Klassen-Aktionen, Profi-Wege | GDD Rollenklassen | neu (ersetzt Waffenklassen) | hoch |
| Leutnants (Flucht, Groll, Skalierung, Kopfgeld) | GDD Leutnants | neu | hoch |
| Kampagnen-Graph mit freier Reihenfolge, gestaffelte Regeln | GDD Kampagnenstruktur, Narrative Missionsfolge | neu | mittel |
| Weltkarte, Tageswechsel, Heimsuchungen | GDD Welt und Erkundung | neu | hoch |
| Szenen mit Sprecherketten, Entscheidungen, Haltung, Epilog-Mosaik | Narrative Branching Dialogue | neu | hoch |
| Heimat (Lager zu Beginn von Akt 1, Burg ab Mission 1-6, 11 Räume und Ausbau ab Akt 2) | GDD Heimat | PoC-Lager, stark erweitert | mittel |
| Fortschritt (Deckel, Glutfunke, Verbluten, Übungsplatz, Lektionen) | GDD RPG | teils PoC | mittel |
| Speichern, Klassik-Regeln, Übertrag über Akt-Releases und in Staffel 2 | GDD Reproduzierbarkeit | PoC, neu gefasst | hoch |
| Auslieferung in Akt-Paketen, offline | GDD Leistungsanforderungen | neu | hoch |
| 3D-Szene Burg (Heimat), Chibi-Figuren; Weltkarte als flaches Bild | Art Direction §4, §6, §7 | neu | mittel |

### 2.2 Plattform und Rahmen

- **Plattform:** 1. Handy-Browser im Hochformat (PWA), 2. Tablet/PC-Browser mit Maus, 3. später Capacitor. Kein Server, kein Konto, kein Netzwerkspiel; Netz nur für Auslieferung und Updates.
- **Leistung:** NFR1 (Vorschlag Story 15.11) – 60 FPS auf Pixel 6a / iPhone 12 über eine komplette Gegnerphase auf Karten bis 30 × 40 mit 50 und mehr Figuren und in der 3D-Burg, Wiedergabe der Gegnerphase ≤ 15 s bei 1× und „Gegnerzüge: Gemeinsam“; Kaltstart < 5 s; Shell + Prolog < 30 MB (gzip, erwartet ~11 MB); KI < 300 ms je Gegnereinheit.
- **Team:** ein Entwickler mit KI-Agenten. Die Architektur muss vor allem verhindern, dass verschiedene Agenten dieselbe Sache unterschiedlich lösen.

### 2.3 Komplexitätstreiber und neuartige Konzepte

1. **Lange Kampagne über mehrere Releases:** Ein Spielstand lebt von Akt 1 bis zum Staffelende; Staffel 2 liest nur die Staffel-Zusammenfassung. IDs, Flags und Speicherformat müssen über die Akt-Releases stabil bleiben (AR19, AR20).
2. **Zeit im deterministischen Kern:** Heimsuchungen hängen am Kalendertag, der Kern darf keine Uhr lesen (AR6).
3. **Permadeath trifft verzweigte Story:** Jede Zeile eines Gefährten braucht eine Ersatzkette; Bedingungen über Leben, Flags, Haltung und Supports (AR3, AR9).
4. **Wiederkehrende Feinde ohne Nemesis-Patent:** feste Leutnant-Liste, nur Zahlen skalieren, nichts wird prozedural erzeugt (AR5).
5. **Content-Menge eines Solo-Projekts:** 36 Karten, ~4 650 Dialogboxen je Sprache, ~50 3D-Figuren; alles als Daten mit Schema und Prüfwerkzeug.

## 3. Engine und Stack

**Entscheidung AR1 [C]: Stack bleibt.** Eine Engine-Neuwahl (Godot, Unity, Phaser) steht nicht zur Debatte: Der PoC hat Kampfgefühl, 3D-Brett und Bedienung im Browser bestätigt, und der reine TS-Kern ist das wertvollste Teil des Projekts. Versionen laut Lockfile (Stand 2026-10-23), keine neuen Laufzeitabhängigkeiten:

| Bereich | Paket | Version | Rolle in Staffel 1 |
|---|---|---|---|
| Sprache | TypeScript (strict, `noUncheckedIndexedAccess`) | 6.0.3 | unverändert (T11) |
| Build | Vite | 8.3.5 | + Paket-Plugin (AR15), + Worker-Bundle (AR14) |
| 3D | `@babylonjs/core`, `loaders`, `materials` | 9.32.0 | Brett, Heimat |
| UI | Preact + `@preact/signals` | 10.29.8 / 2.11.3 | alle Screens, Visual Novel |
| Daten | `yaml`, Zod | 2.9.1 / 4.6.7 | Content-Schemas, Save-Import |
| Persistenz | `idb` | 8.0.4 | Speicherformat 2 |
| PWA | `vite-plugin-pwa` (Workbox 7.4) | 2.0.0 | Precache Kern + Laufzeit-Caches je Paket |
| Tests | Vitest / Playwright | 5.0.5 / 1.64.1 | + Golden-Replays, Kampagnen-Sim, KI-Benchmark |

Was der Stack nicht mitbringt und hier selbst gebaut wird: Szenen-Host für drei 3D-Szenen, Paket-Manager, Kampagnen-Command-Ebene, Bedingungssprache, Worker-Protokoll.

## 4. Entscheidungsübersicht

> Die Spalte „Epics“ nutzt die Nummern aus `concept/26-epics/epics/` (Epic 1–12, nachgetragen 2026-10-23). „E1–E12“ bezeichnet in GDD und Narrative die Story-Entscheidungen, nicht Epics.

| ID | Kategorie | Entscheidung | Epics | Status |
|---|---|---|---|---|
| AR1 | Stack | Stack und Versionen bleiben, keine neuen Laufzeitabhängigkeiten | alle | C |
| AR2 | Zustand | Zwei Command-Ebenen: Kampf (`Command`) und Kampagne (`CampaignCommand`), beide mit validate → apply → Events | Epic 1, 4–6 | **A** |
| AR3 | Daten | Gemeinsame Bedingungs- und Wirkungssprache (`requires`, `effects`) im Kern | Epic 3–6 | C |
| AR4 | Kampagne | Verfügbarkeit von Knoten wird aus Bedingungen abgeleitet, nicht gespeichert; Akt-Fortschritt = Zahl abgeschlossener Story-Missionen | Epic 4 | C |
| AR5 | Leutnants | Feste Leutnant-Liste im Content, Zustand in `CampaignState.lieutenants`, Flucht als Kernregel | Epic 3 | C |
| AR6 | Zeit | Tageswechsel **04:00 Ortszeit**; die App liefert die Tagesnummer per `advanceDay`; Uhr zählt nur vorwärts | Epic 5 | **A** / C |
| AR7 | Heimsuchungen | **Handgesetzte Anker** je Karte, Generator rein aus Seed + Tag + Zustand | Epic 5 | **A** |
| AR8 | Klassen | Rollen-Datenmodell; Klassen-Aktionen als Aktionen bzw. passive Regeln im Kern, jede mit Vorschau | Epic 2 | C |
| AR9 | Dialog | Szenen-Schema 2: **deutscher Text in der Szene**, Sprecherketten, Bedingungen je Zeile, Auflösung im Kern | Epic 4, 9, 11, 12 | **A** / C |
| AR10 | Story-Zustand | Flag-Register je Akt; Entscheidungen, Haltung, Chronik und Epilog datengetrieben | Epic 4 | C |
| AR11 | Heimat | Räume als Daten (`rooms.yaml`), Ausbau und Nutzung als Kampagnen-Commands | Epic 6, 10 | C |
| AR12 | Rendering | Eine Babylon-Engine, ein Canvas, Szenen-Module für Brett (und später ggf. Heimat); immer nur eine Szene aktiv, geteilter Asset-Cache | Epic 5, 6, 8, 10 | C |
| AR13 | Weltkarte | Weltkarte als flaches gemaltes Bild (seit Story 15.7 quadratisch, seit 15.12 als ein Bild in Auflösungsstufen) mit Orten als Prozentpositionen in YAML; Stadtbilder und Nebel (Canvas-Maske) in der Bildebene, Steine und Wege als HTML darüber; Zustandsvarianten der Stadtbilder über Bedingungen, gebaut für die Paktwacht (geändert 2026-10-24, ersetzt Kachelraster und 3D-Szene; 2026-11-05 Karte v5; 2026-11-06 Auflösungsstufen und Paktwacht-Ruine, Story 15.12) | Epic 5, 8 | C |
| AR14 | KI | **Gegnerphase im Web Worker von Anfang an**; der Worker führt `applyCommand` des reinen Kerns aus | Epic 2 | **A** |
| AR15 | Auslieferung | Pakete `core` (Shell + Regeln + Prolog), `act1`, `act2`, `act3`, Stimmen je Sprache getrennt; **Hintergrund-Download**, offline gecacht | Epic 7, 9, 11, 12 | **A** |
| AR16 | Speichern | Format 2: **bis zu 3 Kampagnen**, je Auto-Save; Standard/Casual + 3 Snapshots je Kampagne; Klassik nur Auto-Save; Journal getrennt | Epic 1 | **A** |
| AR17 | Migration | PoC-Spielstände: **sauberer Schnitt**, erkannt und exportierbar, nicht ladbar | Epic 1 | **A** |
| AR18 | Klassik | **Ehrensystem:** Export außerhalb des Kampfs, Import nur vom Titelbildschirm, überschreibt | Epic 1 | **A** |
| AR19 | Stabilität | Content-IDs sind nach einem Release gesperrt (`content/released-ids.json`), Umbenennen nur mit Migration | Epic 7, alle Content-Epics | C |
| AR20 | Staffel 2 | Staffel 2 startet neu und liest nur die Staffel-Zusammenfassung (Ende, Haltung, Überlebende, Entscheidungen) aus dem Spielstand oder dem eigenen Export | Epic 4, 12 | C |
| AR21 | Speicherschutz | `navigator.storage.persist()`, Installationshinweis, Backup-Erinnerung | Epic 1 | C |
| AR22 | Fehler | Kern meldet Spielerfehler per `validate`, Invarianten per Ausnahme; App fängt, bietet Fehlerbericht, lädt den letzten Auto-Save | Epic 1 | C |
| AR23 | Release | Veröffentlichte Akte stehen in `content/packs.yaml` (`released`); unveröffentlichte Pakete kommen nicht in den Build | Epic 7, 9, 11, 12 | C |
| AR24 | Aktionsprotokoll | Jede Spielaktion mit Ergebnis und Prüfsumme in eigener IndexedDB (2000 Einträge); Fehlerbericht v2 jederzeit aus den Optionen, Auswertung mit `pnpm report` (§6.2a) | – | A |

## 5. Architektur im Detail

### 5.1 Schichten

Die Abhängigkeitsregel aus `10` §2 bleibt und wird um zwei Schichten ergänzt:

```
core      ← nichts (rein, deterministisch)
content   ← core (Typen)
render    ← core, content
ui        ← core, content, i18n
worker    ← core, content            (NEU, AR14)
packs     ← content                  (NEU, AR15: Laden, Cache, Fortschritt)
persistence ← core (Typen), content (nur `ids`: Umbenennungen für Migrationen)
lab       ← core, content            (Testlabor, `pnpm lab`; nur Dev-Hooks und Werkzeuge nutzen es)
app       ← alles (Controller, Screens, Store)
tools     ← core, content (Node)
```

ESLint-Schichtregeln (`eslint.config.js`) haben Einträge für `worker`, `packs`, `persistence` und `lab` (seit 2026-11-08). `src/core` bleibt frei von DOM, Babylon, Preact, `Math.random` und `Date.now`.

### 5.2 Zwei Command-Ebenen (AR2) [A]

```
                 ┌──────────── Kampagne ────────────┐
UI ─CampaignCommand─▶ validateCampaign(c, cmd) ─ok─▶ applyCampaign(c, cmd) ─▶ c' + CampaignEvent[]
                 │                                                     │
                 │  startMission ─▶ createBattle(c, node, deploy) ─▶ BattleState
                 │                       ┌──────── Kampf ────────┐
                 │  UI/Worker ─Command─▶ validate(s, cmd) ─▶ apply(s, cmd) ─▶ s' + GameEvent[]
                 │                       └───────────────────────┘
                 │  finishMission{node} ─▶ finishBattle(c, s) ─▶ c' + Ergebnis
                 └───────────────────────────────────────────────┘
```

- **`CampaignCommand`** (plain JSON, Beispiele): `advanceDay{day}`, `startMission{node, deploy[]}`, `finishMission{}`, `abandonMission{}`, `choose{scene, line, option}`, `seeScene{scene}`, `buy{item}`, `sell{uid}`, `equip{unit, uid, slot}`, `upgrade{uid}`, `reroll{uid, index}`, `rune{op, …}`, `healScar{unit, index}`, `hire{offer}`, `buildRoom{room}`, `promote{unit, classId}`, `setLoadout{unit, skills}`, `craft{recipe}`, `inheritHeritage{from, to, skill}`, `unlockSupport{pair, rank}`, `rename{…}`.
- `validateCampaign` liefert strukturierte Fehler wie `validate` im Kampf (`not_enough_gold`, `room_locked`, `unknown_room`, `not_allowed_in_mode` …). Ein fehlender Raum-Gefährte ist `room_locked` (offene `requires` der Stufe), kein eigener Code.
- **`CampaignEvent`**: `goldChanged`, `itemGained`, `companionJoined`, `companionLeft`, `grudgeChanged`, `questOpened`, `hauntSpawned`, `hauntExpired`, `roomBuilt`, `promoted`, `lessonInherited`, `flagSet`, `stanceChanged`, `actReached`, `seasonEnded`. Die UI zeigt Folgen daraus an („Folgen werden immer sichtbar gemacht“, Narrative).
- `src/core/campaign/camp.ts` wird in Command-Handler zerlegt; die heutigen Funktionen (`buy`, `upgrade`, `promoteUnit` …) werden zu Handlern von `applyCampaign`. Rechenhilfen wie `upgradeCost` bleiben exportiert (Vorschau = gleicher Code, Konvention aus AGENTS.md).
- **Journal:** Jedes angewendete Kampagnen-Command wird mit laufender Nummer in den IndexedDB-Store `journal` geschrieben; `finishMission` enthält das vollständige Kampf-Command-Log. Startzustand + Journal ergibt die Kampagne exakt neu, solange die Content-Version gleich ist. Bei einem App-Update schreibt die App einen **Checkpoint** (voller `CampaignState`) ins Journal; Replays beginnen am letzten Checkpoint. **Aufbewahrung (2026-11-08):** Das Journal dient dem Fehlerbericht und Replays ab einem Checkpoint; jeder Checkpoint löscht alles vor den letzten `balance.journal.keepCheckpoints` Checkpoints, und nach `compactAfter` Commands schreibt die App einen Checkpoint `compact`.

### 5.3 Bedingungen und Wirkungen (AR3)

Eine Sprache für alles, was „wenn“ oder „dann“ in Content braucht: Knoten, Szenen, Zeilen, Antworten, Nebenquests, Leutnant-Zeilen, Epilog-Kacheln, Raumausbau.

**Bedingung** = Objekt mit genau einem Schlüssel; eine Liste bedeutet UND.

| Schlüssel | Wahr, wenn | Beispiel |
|---|---|---|
| `flag` | Flag hat den Wert (oder ist gesetzt bei `true`) | `{ flag: { e02: protect } }` |
| `alive` / `dead` / `left` | Gefährte lebt und ist in der Truppe / ist gefallen / ist gegangen | `{ alive: liora }` |
| `completed` | Knoten abgeschlossen | `{ completed: m1_3 }` |
| `storyCount` | Zahl abgeschlossener Story-Missionen im Bereich | `{ storyCount: { min: 3 } }` |
| `act` | aktueller Akt ≥ Wert | `{ act: 2 }` |
| `castleTier` | Burgstufe ≥ Wert (`castleTier`, 0 Ruine … 3 Festung; Story 15.12) | `{ castleTier: 1 }` |
| `roomLevel` | Stufe eines Raums der aktuellen Heimat in den Grenzen (0 = nicht in dieser Heimat oder vor `fromAct`; Story 11.16) | `{ roomLevel: { id: academy, max: 2 } }` |
| `support` | Paar hat mindestens den Rang | `{ support: { pair: [brenna, lucan], rank: B } }` |
| `stance` | vorherrschende Haltung des Avatars | `{ stance: warm }` |
| `met` | Leutnant schon begegnet | `{ met: hask }` |
| `chronicle` | Chronik-Seiten gesammelt (Anzahl oder Liste) | `{ chronicle: { min: 12 } }` |
| `any` / `not` | Oder-Verknüpfung / Negation | `{ any: [ { alive: liora }, { alive: ysolde } ] }` |

**Wirkung** = Objekt mit genau einem Schlüssel; nur in `effects` von Antworten, Knoten-Belohnungen und Nebenquests.

| Schlüssel | Bedeutung |
|---|---|
| `setFlag` | `{ setFlag: { e03: spare } }` |
| `recruit` / `leave` | Gefährte tritt bei / geht (Avatar und Lucan nie, Schema verbietet es) |
| `grudge` | `{ grudge: { lt: hask, delta: -1 } }`, begrenzt auf 0–3 |
| `meet` | `{ meet: { lt: grosk } }` (Story 9.6): der Leutnant gilt als begegnet (`met`, `encounters` mindestens 1), ohne Kampf; einmalig, ändert den Groll nicht, keine Zeile auf der Folgen-Karte |
| `gold`, `material`, `item` | Belohnungen |
| `priceMod` | `{ priceMod: { pct: -10, act: 2 } }` |
| `villageAid` | `{ villageAid: { act: 1 } }`: Heiltrank +1 Ladung (Wert `balance.economy.villageAid.healCharges`) für den Akt `act` |
| `openQuest` | Nebenquest-Knoten wird verfügbar |
| `stance` | `{ stance: warm }` zählt für das Haltungsprofil |
| `chronicle` | Chronik-Seite erhalten |
| `setHome` | `{ setHome: castle }` wechselt `c.home.kind`; die Räume behalten ihre Stufe (Course Correction 2026-10-23: Burg ab 1-6) |

- Auswertung: `evalCondition(ctx, cond): boolean` und `applyEffects(c, effects, events)` in `src/core/campaign/conditions.ts` bzw. `effects.ts`. `ctx` ist eine schmale Sicht (`flags`, `roster`, `fallen`, `left`, `completed`, `supports`, `stance`, `lieutenants`, `chronicle`), damit dieselbe Funktion in Kampf und Kampagne läuft.
- Zod-Schema `conditionSchema`/`effectSchema` in `src/content/schemas.ts`; `content:check` prüft alle Referenzen (Gefährte, Knoten, Flag, Leutnant, Paar) gegen das Register.
- **Stand (Story 4.2):** umgesetzt sind alle Bedingungen außer `met` und die Wirkungen `setFlag`, `recruit` (Gefährte), `leave`, `gold`, `material`, `item`, `stance`, `chronicle`. Schema und Tabellen gelten vollständig; `grudge`, `priceMod`, `recruit: { lt }` und `met` lehnt `content:check` mit „not yet supported“ ab, bis der Zustand dazu existiert (Epic 3, 5, 6, Story 4.3). Wirkungen laufen im Command `effects { effects }`; `leave` legt die Ausrüstung des Gefährten in den Tross. **Story 9.3:** `villageAid: { act }` ist umgesetzt (`c.villageAid`, Heiltränke mit `use.heal` fassen im Akt `act` eine Ladung mehr, Auffüllen nach jeder Mission inklusive); die Klasse `civilian` (ohne Waffe) ist der Nichtkämpfer für `defend`-Ziele. **Story 4.3:** `openQuest` ist umgesetzt (`c.quests`, Event `questOpened`, nur Nebenquest-Knoten). **Story 6.9:** `setHome` ist umgesetzt (`c.home.kind`, Räume behalten ihre Stufe, Event `homeChanged`; ein unbekannter Wert ist `effect_invalid`, derselbe Wert wie bisher kein Fehler). Knoten tragen ein optionales Feld `effects` (Knoten-Belohnung): `finishMission` wendet es nach den im Kampf aufgelaufenen Dialog-Wirkungen an, nur beim Sieg, mit derselben Funktion `applyEffects`; was die Regeln danach ablehnen, entfällt, die Mission endet trotzdem. Die angewendete Liste steht in `BattleResult.effects`, die Events davor in der Ereignisliste.

- **Stand (Story 9.5, Karteneinheit mit `requires`):** Eine Einheit der Startaufstellung (`units`) einer Karte trägt optional `requires: [Bedingungen]` (dieselbe Sprache, Schema `mapUnitSchema.requires`). `createBattle`/`beginBattle` werten sie gegen die Kampagne aus (`conditionContext(data, c)`, Hilfsfunktion `onConditions` in `src/core/campaign/conditions.ts`, in `placeMapUnits` nach der Schwierigkeitsfilterung); fehlt die Bedingung, wird die Einheit gar nicht erst erzeugt. Der Startzustand eines Kampfes enthält damit die gefilterte Liste: Replays (Startzustand + Command-Log), Neustart und Simulation sind unverändert deterministisch. Verstärkungen, Trigger-Spawns, Leutnants und Heimsuchungs-Einheiten tragen kein `requires` (der Kampf kennt die Kampagne zur Laufzeit nicht); `content:check` lehnt es dort ab, ebenso am Boss des Siegziels, an einer Einheit eines Nebenziels oder als `ai.target`, prüft die Bedingungen gegen das Flag-Register und das Knoten-/Gefährten-Register. Erster Einsatz: E2 in Mission 1-4 (`e02: hand_over` lässt `wr3`, `wr4`, `g3`, `g4` entfallen). Die Simulation (`tools/simulate.ts`) setzt Flags mit `--flag name=wert` und nimmt Begleiter mit `--leave id[,id]` aus der Truppe, damit beide Zweige einer Entscheidung simuliert werden können.
- **Stand (Story 9.6, `untargetable` und `meet`):** Eine Karteneinheit kann `untargetable: true` tragen (Schema `mapUnitSchema`, `BattleUnit.untargetable`): kein Gegner wählt sie je als Ziel (`attackTargets`, schädigende Gegenstände, `hostileUnits` der KI); Spieler greifen Team `other` ohnehin nicht an. Gebraucht für die Kinder des Hungerlagers (Klasse `civilian`, Team `other`, `hold`); sie blockieren ihr Feld und zählen für kein Ziel. Schaden ohne Angriff trifft sie ebenfalls nicht: `damageUnit` (Brennen, brennende Felder, Bomben) und der Rückstoß-Zusatzschaden überspringen `untargetable`-Einheiten; kein Kind stirbt in 1-5 (Produktinhaber 2026-10-27). Die Wirkung `meet: { lt }` setzt `met` und `encounters`; `content:check` prüft den Leutnant, `validateEffects` liefert `unknown_unit`. `mechanics` des Kerns kennt `triangle`, `magic`, `elements`, `status`, `runes`, `supports` (Akt 1: Status und Runen ab der 3. Story-Mission). `status` sperrt `applyStatus` (Brennen, Nass, Verlangsamt) und die Status-Chancen der Kampfvorschau samt Rückstoß; `runes` lässt gesetzte Runen im Kampf wirken wie nicht vorhanden (`weaponProfile`/`itemElement`/`itemWeight`/`armorAffinity` nehmen den Kampfzustand als letzten Parameter; ohne ihn, also in Lager und Laden, zählen Runen weiter). Brennendes Gelände ist Terrain und bleibt an `elements` gebunden. Tests `tests/unit/untargetable.test.ts`, `lieutenants-grudge.test.ts`, `hunger-camp.test.ts`.
- **Stand (Story 11.9, Relikt-Stufen):** Ein Item trägt optional `stages: [{ when, image, statMods?, skills? }]` (Schema in `schemaUnits.ts`, Typ `ItemStage`). Stufe 1 ist das Item selbst; die Stufe ist 1 plus die Zahl der Stufen in Folge, deren `when` (dieselbe Bedingungssprache) gilt (`relicStage`/`relicStages`/`relicCtx` in `src/core/campaign/relics.ts`). Nichts davon wird gespeichert: Ein Relikt, das nach dem Story-Punkt erhalten wird, zeigt sofort die erreichte Stufe; Spielstände bleiben Format 3. Weil `completed` sich im Kampf nie ändert, schreibt `battleSkeleton` die Stufen als `BattleState.relicStages` (nur Stufen ≥ 2, sonst fehlt das Feld) in den Startzustand; Replay, KI-Worker und Simulation brauchen keine Kampagne, ein älterer laufender Kampf ohne das Feld zeigt Stufe 1. Die Regeln lesen nur über `stagedItemDef`/`stageSkills` (`src/core/rules/relics.ts`): Die Stufe ersetzt Bild und `statMods` und fügt passive `skills` zu `grantsSkill` hinzu. `itemStatMods`, `activeSkillIds` und alles darüber (`computeStats`, Auren, `forecast`, Auflösung, KI) nehmen den Kontext `RelicCtx` als **Pflichtparameter** (im Kampf der `BattleState`, sonst `relicCtx(data, c)`, `null` = schlafend), damit keine Aufrufstelle die Stufe vergisst. Die UI zeigt Bild, Werte, Stufen-Skill und `item.<id>.stage<n>.desc` über das Anzeige-Signal `shownRelics` (`src/ui/relicView.ts`, gesetzt in `src/app/state/battle.ts`). `content:check` (`validateRelics.ts`) prüft Bedingungen, Bilder und dass Stufen-Skills passiv sind.

### 5.3a Höhenstufen und Karten-Ereignisse

Höhe ist seit 2026-11-04 Regel (GDD; löst G21/D3 ab). `TerrainDef.level` (0–2) gilt je Gelände, `levels` in der Karte hebt einzelne Felder an, zur Laufzeit liegt das in `BattleState.levels` (fehlt in alten Spielständen, also kein neues Speicherformat). Die Stufe liest nur `levelAt` in `src/core/rules/movement.ts`.

- **Bewegung:** `stepCost(von, nach)` ersetzt `moveCost` überall, wo ein Schritt zählt (Dijkstra, Pfad, KI-Felder, Stoß). Stufenwechsel nur mit `TerrainDef.connector` auf dem tieferen Feld; wer ihn nutzen darf, sagt dessen `cost`. `balance.elevation.freeMoveTypes` braucht keinen.
- **Angriff:** `canStrike` und `strikeTiles` sind die eine Regel für Vorschau, Auflösung, Konter, Tandem, Gefahrenzone und KI. Niemand prüft `dist` gegen eine Waffenreichweite selbst. Steht einer der beiden Kämpfenden in `elevation.freeMoveTypes`, gilt die Nahkampf-Stufenregel nicht. Darum kennt die Regel auch das Ziel (`target`, sonst wer auf dem Feld steht); `threatTiles` nimmt es für Felder, auf die eine Figur erst treten könnte.
- **Geschlossene Durchgänge:** `TerrainDef.opensTo` macht ein Gelände zum Durchgang (`door`, `gate_closed`), Objekt vom Typ `door`. Objekte `lever` und Durchgänge öffnen über `links` mit.
- **Ereignisse:** Trigger-Aktion `set_terrain` (`eventTerrain` in `rules/effects.ts`) ist der einzige Weg, wie Mauern fallen. Das Brett baut das Gelände über das Ereignis `terrain` neu auf.
- **Stand (Story 11.10, Format-Reste der Akt-2-Entwürfe):** `set_terrain` trägt optional `warn: true | <Locale-Schlüssel>`. Die reine Funktion `terrainWarnings(data, s)` (`core/battle/terrainWarn.ts`) liefert jede noch ausstehende gewarnte Änderung eines `turn_start`-Triggers ab Beginn der Runde davor; das Brett schraffiert die Felder (Overlay `terrainWarn`), der HUD zeigt je Warnung eine Zeile unter den Zielpillen (`ui.terrainWarn.line` oder der eigene Schlüssel mit `{n}` und `{terrain}`). Nichts davon steht im `BattleState`. `content:check`: `warn` nur an `turn_start` ab Runde 2, ein eigener Schlüssel muss in beiden Sprachen existieren. Karteneinheit `guest` (nur Team `other`, `BattleUnit.guest` optional): KI-geführt, Schutzziel über `defend`/`unit_dies`, tritt nach der Mission nicht bei (`finishBattle`), außer sie wurde angesprochen (dann Team `player`); Chip „Gast“ auf der Einheitenkarte. `deploy.forced` gilt nur für Anwesende (`presentForced`, gemeinsame Regel von Vorbereitung, Standardaufstellung und `createBattle`); jede Pflicht-Id ist Avatar, Gefährte oder eigene Figur der Karte. Ein Leutnant der Startaufstellung darf `requires` tragen (bleibt er weg, hat sein Plan keine Wirkung). `content:check` prüft die Entwürfe `concept/27-ueberarbeitung/levels/s<akt>_*.yaml` jedes unveröffentlichten Akt-Pakets wie Inhalt (`src/content/drafts.ts`); Verweise auf noch nicht geschriebene Inhalte zählen als offen.
- **Darstellung:** `TerrainGrid.at` rechnet Kartenstufen in Höhe um (`render.board.levelHeight`), `figureAt` in `picking.ts` trifft Figuren auf oder hinter erhöhten Feldern zuerst. Auf Rampe, Treppe und Leiter stehen die Füße auf der Modellfläche (`floorOf`/`surfaceAt` in `terrain3d.ts`, Form in `render.board.connectors`, Story 15.13); diese Modelle verblassen nie (`render.board.fade.solid`), Gebäude und Mauerteile weiter. Inhaltsprüfung: Eine Verbindung braucht genau einen Nachbarn eine Stufe höher, daraus folgt ihre Richtung.

### 5.3b Zielvorgaben je Schwierigkeit (`objectiveTuning`, 2026-12-05)

Eine Karte darf den Druck ihres Ziels je Schwierigkeit setzen, ohne Easy und Normal zu ändern. Im Kartenkopf:

```yaml
objectiveTuning:
  hard: { victoryTurns: 10, deadline: 14, targetHpPercent: 80 }
```

- `victoryTurns`: ersetzt `turns` eines Ziels `defend`, `survive` oder `treasure`.
- `deadline`: Rundenlimit; ersetzt eine vorhandene `turn_limit`-Niederlage oder fügt sie hinzu (Niederlage, wenn die Runde ohne Sieg endet).
- `targetHpPercent`: Maximal-LP der geschützten Einheit (`defend`/`escort`-Einheit, `unit_dies`) in Prozent, nur Einheiten der Spielerseite oder Dritter.
- `sideTurns` (2026-12-06): Abbildung Nebenziel-ID auf Rundenzahl; ersetzt `turns` der benannten `turn_limit`-Nebenziele auf dieser Schwierigkeit. Gedacht für Nebenziele „in N Runden“, die unter einer harten Frist sonst geschenkt wären (`deadline` 11 macht „in 13 Runden“ immer wahr), ohne Easy und Normal zu ändern. Der Inhaltscheck verlangt, dass die ID ein `turn_limit`-Nebenziel der Karte ist, dass Schwer nicht mehr Runden hat als Normal und Normal nicht mehr als Easy (aufgelöste Werte), und prüft „Nebenziel liegt nicht unter der Frist“ je Schwierigkeit auf den aufgelösten Werten. Aufgelöst wird in `objectivesOf` (`objectives.side`); Kern, Simulations-KI, HUD, Briefing, Ergebnis und Werkzeuge lesen über `mapOf`/`resolvedMap`/`mapForDifficulty`, nie `data.maps[..].objectives.side` direkt.
- `reinforcements[]` und `triggers[]` nehmen ein optionales `difficulty: [hard]`; eine Welle für andere Schwierigkeiten wird leer gelegt (nicht entfernt, die Indizes von `reinforcementsDone` bleiben gültig), ein Auslöser für andere Schwierigkeiten wird entfernt (so feuert ein gleichnamiger Auslöser der eigenen Schwierigkeit).

Aufgelöst wird rein aus Karte und `state.settings.difficulty` in `src/core/battle/difficultyMap.ts` (`mapForDifficulty`, `objectivesOf`); `mapOf` und `resolvedMap` liefern die aufgelöste Karte, Briefing (`Prep`: Zielzeile mit „nach Runde N“), Weltkarten-Karte (Etikett mit der Frist), Kampf-HUD (Rundenpille „Runde x von N“), Ergebnis und `pnpm balance enemy` zeigen den aufgelösten Wert. Der Schwierigkeitsgrad steht im Spielstand des Kampfes, daher löst Wiederherstellen und Replay identisch auf. Ohne Eintrag kommt dieselbe Karte unverändert zurück. `content:check` verlangt, dass Hard nicht lockerer als Normal und Normal nicht lockerer als Easy ist (späterer Termin, kürzeres Survive/Defend, längere Schatzsuche, mehr LP des Ziels), und dass das Feld zum Ziel passt.

### 5.4 Kampagnen-Graph und Akte (AR4)

Je Akt eine `campaign.yaml` im Akt-Paket. Knoten haben eine Art und Bedingungen; was verfügbar ist, rechnet `availableNodes(data, c)` jedes Mal neu aus. Das ersetzt `CampaignState.available` und `next`-Listen.

```yaml
# content/acts/act1/campaign.yaml
act: 1
season: late_summer
levelCap: 10
mechanics: { triangle: 1, magic: 2, elements: 3, status: 3, runes: 3, supports: 3 }   # storyCount, ab dem die Regel gilt
nodes:
  - { id: prologue, kind: story, map: m1_0_paktnacht, fixed: first, pre: scn.a1.prologue.pre, post: scn.a1.prologue.post }
  - { id: m1_1, kind: story, map: m1_1_steckbriefe, requires: [{ completed: prologue }] }
  - { id: m1_2, kind: story, map: m1_2_erlbach, requires: [{ completed: m1_1 }] }
  - { id: m1_6, kind: story, map: m1_6_paktwacht, requires: [{ completed: m1_2 }, { completed: m1_3 }, { completed: m1_4 }, { completed: m1_5 }], effects: [{ setHome: castle }] }
  - { id: m1_7, kind: story, map: m1_7_gewoelbe, requires: [{ completed: m1_6 }] }
  - { id: m1_8, kind: story, map: m1_8_paktwacht_halten, fixed: finale }   # öffnet sich, wenn alle anderen Story-Knoten des Akts erledigt sind
  - { id: n1, kind: side, map: n1_ring, requires: [{ flag: { e02: protect } }], memorialIf: { dead: fenn } }
home: camp          # Startwert des Akts; m1_6 wechselt per setHome auf castle
worldRegion: borderland
```

- `fixed: first` ist nur ohne erledigte Story-Knoten des Akts verfügbar, `fixed: finale` erst nach allen anderen; Akt 1 bildet die feste Folge ab der Eroberung (1-6 → 1-7 → 1-8) und Akt 3 die ab der Krönung über `requires` ab.
- Story-Knoten sind nach dem Abschluss nicht wiederholbar; Nebenquests bleiben über Akte offen; ein gefallener Auslöser schaltet die Gedenk-Variante (`memorialIf`) statt die Quest zu sperren.
- **Nachspiel (Story 11.17):** `epilogues: [{ scene, requires? }]` am Knoten spielt nach `post` weitere Szenen vor der Ergebnis-Karte, jede unter ihren Bedingungen zum Zeitpunkt nach der Szene davor (`nodeEpilogues`); nie nach einer Heimsuchung. Erster Einsatz: das verbrannte Dorf auf dem Rückweg von 2-6 nur nach `e07: warn`.
- **Gestaffelte Regeln:** `lockedMechanics(data, c)` zählt `storyCount` (nur `kind: story`) statt Knotenpositionen; `mechanics` nennt je Regel die Zahl. Klassen-Aktionen einer Rolle gelten, sobald der erste Gefährte dieser Rolle beigetreten ist (`c.rolesSeen`, `BattleState.lockedRoles`).
- **Stand (Story 4.3):** umgesetzt in `src/core/campaign/graph.ts` (`availableNodes`, `isAvailable`, `nodeScenes`, `lockedMechanics`, `lockedRoles`, `nodeLinks`). Knoten: `kind` (Standard `story`), `fixed`, `requires`, `memorialIf` mit `memorial: { pre?, post? }` (Gedenk-Szenen). Eine Nebenquest öffnet sich über `openQuest` oder eigene, nicht leere `requires`; ohne beides lehnt `content:check` sie ab. Der Akt-Übergang (`act + 1`, `actReached`) folgt mit Akt 2. Knotenwirkungen (`effects` am Knoten, z. B. `recruit: fenn` an `m1_1`) sind seit Story 9.2 umgesetzt: `finishMission` wendet sie nach einem Sieg als letzte Liste mit `applyEffects` an (nach den in der Schlacht eingereihten Szenenwirkungen), `BattleResult.effects` nennt sie, Beitritte stehen auch in `recruited`, `content:check` prüft sie wie Szenenwirkungen. Die Simulationen (`tools/simulate.ts`, `tools/simCampaign.ts`) rufen `finishBattle` direkt und wenden die Knotenwirkungen selbst an. **Story 9.4:** Die Händlerstufe (`currentTier`) ist das Maximum aus dem `merchantTier` der erledigten Knoten und jeder Stufe im Eintrag `merchant` der `campaign.yaml`, deren optionales `storyCount` (Zahl abgeschlossener Story-Missionen) erreicht ist; Stufe 2 öffnet so mit der 4. Story-Mission, egal welche.
- **Akt 2, Freischaltung und Positionsstufe (Produktinhaber 2026-10-31, Folge nach der Überarbeitung 2026-11-06):** Die Folge steht als `requires` in der `campaign.yaml` von Akt 2: `m2_1` → (`m2_2` ∥ `m2_3`) → `m2_4` → (`m2_5` ∥ `m2_6`) → `m2_7` → `m2_8` (`fixed: finale`); die Paare sind in beliebiger Reihenfolge spielbar (Story 11.11). Die drei freien Stränge der Fassung vom 2026-10-31 sind abgelöst. Die erwartete Stufe einer Akt-2-Story-Mission hängt nicht am Knoten, sondern an ihrer Position: eine reine Funktion des Kampagnenstands (Zahl erledigter Story-Knoten des Akts) liefert sie beim Missionsstart; Karteneinheiten stehen relativ dazu (`levelOffset` −3…+2 je Einheit in der Karten-YAML: Start P−3, Wellen P−2, Elite P−1, Leutnants P+1, Boss P+2; GDD-Log 2026-11-05), ebenso die Beitrittsstufe der Akt-2-Gefährten. Die errechnete Stufe steht im Startzustand des Kampfes, Replays (Startzustand + Command-Log), Neustart und Simulation bleiben deterministisch; Heimsuchungen behalten ihre Regel (§5.6). Schlüssel und Stufen-Tabelle in `campaign.yaml` bzw. `balance.yaml`, nicht im Code. **Vertrag `nodeLevel(data, c, node)`** (Story 11.2): liefert für Akte ohne `positionLevel` das Knotenfeld `expectedLevel`, für Akte mit `positionLevel` die Positionsstufe; `expectedLevel` ist dort optional, die Monotonie-Prüfung gilt nur für Akte ohne `positionLevel`; alle Leser (`refreshTavern`, `hauntLevel`, Weltkarte und Vorbereitung mit `ui.map.level`, Dev-Start, Simulation) lesen `nodeLevel`.
- **Stand (Story 11.2):** umgesetzt in `src/core/campaign/position.ts`. `campaign.yaml` von Akt 2 trägt `positionLevel: { base: 11 }` (vorläufig, 11.4 misst); `nodeLevel(data, c, node)` nimmt den Akt der `campaign.yaml`, in der der Knoten steht (eine Akt-1-Nebenquest behält in Akt 2 ihr `expectedLevel`), und rechnet dort `base` + erledigte Story-Knoten des Akts (ohne den Knoten selbst) + `levelBonus`. Leser: `refreshTavern`, `hauntLevel`, Weltkarte (`ui.map.level`), `devNode`, Lab, `simCampaign`; die Vorbereitung zeigt keine Stufe. `createBattle` setzt `BattleState.positionLevel` nur in Akten mit Positionsstufe (Akt-1-Startzustände bleiben gleich); `atPosition` löst `levelOffset` beim Aufbau, in Wellen und `spawn`-Triggern auf. Gefährten eines Akts mit Positionsstufe treten mit max(Stufe, P − 1) bei (`joinLevel`, `raiseToLevel` teilt die Rechnung mit `joinLieutenant`): auf dem Brett mit P des Kampfes, über die Wirkung `recruit` mit P des Akts im Moment des Beitritts (nach dem Sieg also P des gespielten Knotens). Leutnants behalten ihre Stufenregel (§5.5). `hauntLevel` nimmt nur Knoten mit gebauter Karte und fällt sonst auf den letzten erledigten Story-Knoten mit Karte zurück. `content:check` (`validateLevels.ts`): `level` oder `levelOffset`, nie beide; `levelOffset` nur auf Karten eines Akts mit Positionsstufe, dort −3…+2 und Pflicht für Gegner ohne `char`; Entwürfe zählen ein fehlendes `levelOffset` als offen. Probekarte `tests/fixtures/maps/dev_eisenmark.yaml` (`__hc.devMap('dev_eisenmark', 2)`), Tests in `tests/unit/position-level.test.ts`.
- **Akt-Übergang:** Nach dem Akt-Finale setzt `finishMission` `act + 1` und meldet `actReached`. Fehlt das Paket des nächsten Akts im Build (AR23), zeigt die Weltkarte „Akt 2 erscheint bald“. Heimsuchungen, Nebenquests, Supports und Heimat laufen weiter.
- **Akt 2 stückweise live (F1 2026-11-06, Antworten 2026-11-07):** Erster Live-Schritt sind 11.1 und 11.3; danach geht jede Mission mit ihrem Merge live. Ist Akt 2 erreicht und noch kein offener Knoten mit Karte da, zeigt die Weltkarte nach der einmaligen Titeltafel (`c.actTitleSeen`) Nebel über den unfertigen Orten und das Band „Weitere Missionen folgen“; Knoten ohne Karte bietet sie nicht an. Alles Gemergte (Heimsuchungen, Akademie, Ausbau) wirkt sofort. `content:lock` sperrt nach jedem Live-Schritt die neuen IDs dazu (`mergeLock`). Die alten Core-IDs (`promotion_seal`, `sol`, `impale`, `longshot`) räumt 9.14 vor der ersten Sperre auf; neue persistierte Felder bekommen Defaults in `normalizeCampaign`, ein Formatwechsel ist für Epic 10 und 11 nicht geplant (§8.7).
- **Stand (Story 7.3):** Akt-Ende ist `actFinished(data, c)` (Finale-Knoten erledigt). Ohne Paket des nächsten Akts im Build (`virtual:hc-packs`, `hasPackForAct`) bleibt der Akt bei n: kein `act + 1`, kein `actReached` (das baut Akt 2); die Weltkarte zeigt den Stein „erscheint bald“ im Nebel der Region n + 1. Backup-Erinnerung: `c.backupReminded: number[]` (Akte), gesetzt durch das Command `markBackupReminded`, einmal je Akt als Blatt auf der Weltkarte; Format 2 bleibt.

- **Stand (Story 11.1):** `GameData.acts: Record<number, CampaignDef>` hält die `campaign.yaml` jedes geladenen Akt-Ordners (`data.campaign` gibt es nicht mehr); `CampaignState.act` (Standard 1, `normalizeCampaign` füllt es) nennt den laufenden Akt. Lesen über `src/core/campaign/acts.ts`: `actCampaign(data, c)` (fehlt das Paket des Akts noch, steht der letzte geladene Akt ohne Knoten ein), `findNode`/`nodeAct` über alle Akte, `nodesUpTo(data, act)`, `scarDef`. Freigeschaltet ist ein Akt, wenn `GameData.releasedActs` ihn nennt (Node: veröffentlichte Pakete aus `content/packs.yaml`, Browser: Paketliste des Builds, `packActs`). `enterNextAct` (Graph) setzt nach dem erledigten Finale `act + 1` und meldet `actReached`; es läuft am Ende von `finishMission` (nur bei Sieg), in `applyNodeRewards` der Simulation und in `normalizeCampaign` (Spielstände, die auf „erscheint bald“ standen). `availableNodes` liefert die Story-Knoten des laufenden Akts und die Nebenquests aller Akte bis dahin; `storyCount`, `lockedMechanics`, `currentTier`, `merchantStock(data, tier, act)` und `levelCap(data, act)` gelten je Akt; Heimsuchungen nehmen die Karten und Leutnants aller Akte bis `c.act`. Der Kampf trägt `BattleState.act` ab Akt 2 (Akt 1 lässt das Feld weg, Startzustände bleiben gleich) für Stufendeckel und Dorfhilfe. Räume: Schmied, Heiler, Taverne und Lagerfeuer öffnen über `any: [{ act: 2 }, { storyCount: … }]`, damit beim Übergang kein Raum schließt. `content:check` meldet doppelte Gefährten-, Flag- und Knoten-IDs über die Akte, erlaubt ab Akt 2 Knoten ohne gebaute Karte (die Weltkarte bietet sie nicht an, `mapInBuild`), verlangt eine `fixed: first` nur in Akten mit Knoten und prüft die Weltkarte über die Knoten aller Akte. Akt 2 hat `campaign.yaml` (`levelCap: 20`, `mechanics: {}`, `home: castle`, `defaultPlace: grauwacht`, `nodes: []`, Händler Stufe 0), `units.yaml` (Jory, Ilka, Odile, Amos, Nell, Brann, Sable; Werte vorläufig) und `flags.yaml`; Kopfdateien von Akt n ≥ 2 dürfen nicht im Paket `core` liegen (`checkPacks`). Kein Formatwechsel, Fixture `tests/fixtures/saves/format3-act1-finale-done.json`, Tests in `tests/unit/act-transition.test.ts`.

### 5.5 Leutnants (AR5)

- **Content:** `content/acts/actN/lieutenants.yaml` mit `id`, `nameKey`, `portrait`, `model`, `class`, `faction`, `signatureItem`, `grudgeSkills[3]`, `lines` (Szenen-IDs für erste Begegnung, Groll 1–3, Flucht ×3, Gedenk-Spott, Seitenwechsel). Genau 12 Einträge in Staffel 1, `content:check` prüft das. Nichts davon wird erzeugt (Nemesis-Patent, GDD Risiken).
- **Kampagnenzustand:** `c.lieutenants[id] = { met, grudge, target?, routs, signatureDropped, joined? }`.
- **Auf der Karte:** Map-Einheiten tragen `lieutenant: hask`. `createBattle` setzt Stufe = effektiver Durchschnitt der 6 stärksten Einheiten + `grudge`, Ausrüstungs-Tier + `grudge`, schaltet `grudgeSkills[0..grudge-1]` frei und gibt der KI das Groll-Ziel (+20).
- **Flucht:** Fällt ein Leutnant auf 0 TP, setzt `apply` `gone: 'fled'` statt niedergestreckt/tot und meldet `fled{unit, by}`. Ziele `boss` und `rout` zählen `fled` als besiegt. `previewAttack` liefert `outcome: 'flees'`, die UI zeigt „flieht“.
- **Nach der Mission:** `finishBattle` erhöht `routs`, setzt `grudge = min(3, grudge + 1)` und `target` auf den Vertreiber; Kopfgeld und Signatur-Drop laut `balance.yaml` (`lieutenant.bounty`, `lieutenant.signature`) aus dem Kampf-RNG. Stirbt das Ziel, bleibt `target` bis zur nächsten Vertreibung; die Szene wählt die Gedenk-Spottzeile über `{ dead: <target> }`.
- **Stand (Story 11.1):** Leutnant-Heimsuchungen nutzen weiter `data.hauntPools[lt.act]`; ein Leutnant ist für Heimsuchungen dabei, sobald `lt.act ≤ c.act` ist. Sable hat ihre Gefährten-Definition in `acts/act2/units.yaml` (`joins: lieutenant`, Klasse `duelist`); Leutnant-Eintrag und Seitenwechsel kommen mit Story 11.5.
- **Seitenwechsel** (Grosk, Sable, Mael; Story 3.7): Wirkung `recruit: { lt }` macht den Leutnant zum Gefährten seiner `units.yaml`-Definition (Stufe aus der mitwachsenden Stärke ohne Groll), setzt das Flag `joined_<lt>` und meldet `companionJoined`; der Groll gegen ihn und von ihm verfällt. Heimsuchungen und Finale-Aufstellungen lesen `activeLieutenants(data, c)` (ohne Beigetretene). Ins volle Armee-Limit tritt er trotzdem ein; `armyOverLimit` sperrt den Missionsstart, bis Söldner entlassen sind.

### 5.6 Tageswechsel und Heimsuchungen (AR6, AR7)

**Tagesnummer (App):**

```ts
// src/app/day.ts – einzige Stelle mit Wanduhr für die Kampagne
export function dayNumber(now = Date.now(), resetHour = 4): number {
  const d = new Date(now);
  const date = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  return d.getHours() < resetHour ? date - 1 : date;           // vor 04:00 zählt zum Vortag
}
```

Die App schickt beim Öffnen der Weltkarte und beim Fortsetzen `advanceDay{ day: dayNumber() }`. Sommerzeit ändert nichts, weil nur lokales Datum und lokale Stunde zählen (nicht „Zeitstempel − 4 h“, das verschiebt den Wechsel in den Umstellungsnächten um eine Stunde).

**Kern (`src/core/campaign/haunts.ts`):**

- `c.day = { last, pending }`. Ist `day ≤ last`, passiert nichts (zurückgestellte Uhr erzeugt nichts). Sonst entstehen Tagespakete für höchstens die letzten 3 Tage bis `day`, dann `last = day`. `pending` wird seit Story 5.5 nicht mehr gefüllt (die Pakete werden direkt zu Heimsuchungen).
- Kein Paket vor der ersten Leutnant-Begegnung (`met` irgendeines Leutnants): bis dahin ändert `advanceDay` nichts, auch nicht `last` (bleibt `null`), und meldet kein Ereignis. So bringt die **erste Begegnung sofort** ein Paket für den laufenden Tag (die App schickt `advanceDay` beim Öffnen der Weltkarte nach der Mission; Produktinhaber 2026-10-26).
- Je Tagespaket `d`: `rng = seedRng(hash32(c.seed, d))`, `n` = 1–3 (`balance.haunt.perDay`), begrenzt durch die Kandidaten: **abgeschlossene Story-Karten mit Ankern**, die gerade nicht heimgesucht sind (je Karte höchstens eine offene Heimsuchung); Variante aus den Ankern der Karte (nicht `c.hauntLast[map]`, außer es gibt nur einen Anker); Leutnant aus `activeLieutenants` (nicht gewechselt), bereits getroffen (`met`), aus erreichten Akten (`def.act ≤ data.campaign.act`); derselbe Leutnant darf mehrere offene Heimsuchungen führen (Produktinhaber 2026-10-26). Mehr als `maxOpen` (6) offen → die älteste verfällt (`hauntExpired`). Ereignisse: `hauntSpawned { id, map, variant, lt }` je Heimsuchung, `dayAdvanced.haunts` = ihre Zahl.
- Gegner entstehen mit der Heimsuchung und stehen im State (`c.haunts[].enemies`: Klasse, Sprite, Name, Stufe, Items, Feld; der Leutnant-Eintrag besteht nur aus `lieutenant` und `at`, Story 5.6 baut ihn zur Spielzeit wie `createBattle`): Plätze (`hauntPlaces`: `max` des Ankers, sonst `deploy.max`, mindestens `balance.haunt.minPlaces` = 5; GDD-Log 2026-11-08) + `extraEnemies` (2) inkl. Leutnant, leicht −1, schwer +1; Klassen nach `share` aus dem Pool des Leutnants (`hauntPool`: Eintrag unter seiner Id, sonst der seiner Fraktion; `content/acts/actN/haunts.yaml`, Ausrüstungs-Tier des Akts = die Items der Pool-Einträge); Stufe = erwartete Armee-Stufe (`nodeLevel` des nächsten verfügbaren Story-Knotens, sonst des zuletzt abgeschlossenen; §5.4), Felder per RNG aus den begehbaren Feldern von `enemySpawn`. Der Leutnant steht bei boss/rout/treasure auf `target`, bei defend/escort in `enemySpawn`. defend/escort verwenden den generischen Zivilisten des Pools (`civilian`), treasure den Inhalt `chestLoot`.
- Belohnung und Deckel aus `balance.yaml` (`haunt.goldPct 40`, `expPct 60`, `catchUpExpPct 50`, `halveFromNth 4`, `material 1–2` Akt-Material); keine Glutfunken. Spielen und Belohnen: Story 5.6 (unten).

**Heimsuchung spielen (Story 5.6):**

- **Karte des Kampfes:** `buildHauntMap`/`hauntMap` (`core/battle/hauntMap.ts`) leitet aus Story-Karte, Variante und Leutnant eine `MapDef` ab (Gelände, Licht, Effekte der Story-Karte; Einsatzfelder und Plätze des Ankers, keine Pflichtfiguren (`forced: []`); die Einsatzfelder sind die Felder des Ankerbereichs, die **jede Bewegungsart der Truppe** betreten darf (`standableTiles` mit `companyMoveTypes`, Kern `src/core/moveTypes.ts`), da die Felder eine Liste für die ganze Truppe sind – vorher nur `foot`, dann standen Reiter und Panzer auf Flachwasser oder Dach (QA Akt 2 2026-11-13); `content:check` zählt die Felder mit derselben Regel; Siegziel je Variante; Niederlage, wenn keine Figur der Truppe mehr steht (`checkObjectives` bei `hauntId`, Grund `company`), bei defend/escort auch beim Tod des Zivilisten; Avatar und Lucan sind dort `deathless` (nur kampfunfähig, trotz `mustSurvive`; GDD-Log 2026-11-08); keine Nebenziele, keine Häuser-Belohnungen, Truhen nur die des Ankers) und legt sie unter `haunt~<map>~<variante>~<leutnant>` in `data.maps` ab. `BattleState.mapId` trägt diese Id, so finden Regeln, KI und Brett Ziele und Gelände wie auf jeder Karte; `applyCommand` ruft `ensureHauntMap`, damit auch der Kern-Worker und ein wiederhergestellter Spielstand die Karte aus der Id neu bauen. `content:check` ignoriert diese Karten.
- **Kampf:** `createHauntBattle(data, c, hauntId, deployIds)` (`core/battle/hauntBattle.ts`) baut über dasselbe Gerüst wie `createBattle` (`battleSkeleton`, `deployPlayers`, `placeMapUnits`, `finishSetup` in `setup.ts`); die gespeicherten Gegner kommen als Kartenfiguren (Profil `trigger`, Radius `balance.haunt.triggerRadius.enemy`; der Zivilist auf der Stufe der Heimsuchung), der Leutnant aus der Vorlage seiner ersten Story-Karte (Waffen, Drops) über `planLieutenants` (Stufe, Groll, Waffenstufe, Groll-Fähigkeiten, Begegnungszeile wie dort), er wartet am Ort (`trigger`, `triggerRadius.lieutenant`). `BattleState.hauntId`/`hauntLevel`; `nodeId` ist der Story-Knoten der Karte (Name, Ort, Händlerstufe). Seed aus Kampagnen-Seed und Heimsuchungs-Id. Truhenjagd ohne Späher: je Truhe ein `door_key` im Beutel der Einheiten.
- **Belohnung** (`finishBattle`): Gold = `hauntGold` (`goldPct` % des Mittelwerts von `goldReward` der Story-Karten des Akts, gerundet) plus Truhenfunde; ab der `halveFromNth`-ten Heimsuchung seit der letzten Story-Mission (`hauntsSinceStory >= halveFromNth − 1` vor dem Zählen) Gold und Kopfgeld-Gold halbiert; Material `haunt.material` des Akt-Materials des Leutnants zusätzlich zum Kopfgeld; EP über `expPercent` (`expPct`, für Einheiten über `hauntLevel` davon `catchUpExpPct`; Stufe zu Beginn des Kampfes) in `grantExp`. Folgen: Heimsuchung verschwindet, `hauntLast`, `hauntsSinceStory + 1`, nicht in `c.completed`, kein Händler-/Tavernen-Wechsel; Story-Sieg setzt `hauntsSinceStory = 0`; Niederlage oder Abbruch lässt sie offen. `restartTurn`/`restartMission` tragen `haunt`, `finishMission` prüft `start.hauntId`.
- **App:** roter Stein am Ort des Story-Knotens (`valmora.yaml`), Porträt des Leutnants, „NEU“ bis zum Öffnen der Karte (`seeHaunt`); `playHaunt`/`beginHaunt` in `state/flow.ts`; keine Szenen davor und danach. Test-Haken: `__hc.devHaunt(map, variante)` (DEV) und `__hcTest` (`navigator.webdriver`) für die E2E-Tests.

**Anker je Karte [A]:**

Optionaler Abschnitt `haunts:` der Karten-YAML (`mapSchema`, Typ `HauntAnchor`), höchstens ein Anker je Variante und Karte:

```yaml
haunts:
  - variant: defend              # boss | rout | defend | escort | treasure
    target: { at: [8, 6] }       # boss, rout, treasure: Feld des Leutnants · defend: Zivilist · escort: Startfeld des Zivilisten
    enemySpawn: { rect: [0, 0, 15, 2] }   # area ({ rect } | { tiles }); darin stehen die Gegner (bei defend/escort auch der Leutnant)
    deploy: { rect: [6, 13, 9, 15] }      # area, Einsatzfelder
    max: 5                       # optional, Plätze; Standard deploy.max der Karte
    turns: 8                     # Pflicht bei defend und treasure, optional bei escort, sonst nicht erlaubt
    exit: { rect: [6, 15, 8, 15] }        # nur und Pflicht bei escort
    chests: [[2, 3], [13, 4]]    # nur und Pflicht bei treasure (≥ 1), Felder statt Kartenobjekte
```

`target` und `chests` müssen begehbare Felder ohne Kartenobjekt sein und dürfen nicht in `deploy`/`enemySpawn` liegen (ein Brunnen oder eine Säule als Ziel ist ein Fehler). Gegner-Pools, Zivilist und Truhen-Inhalt je Akt in `content/acts/actN/haunts.yaml` (Paket des Akts, Schema `hauntPoolsSchema`, `GameData.hauntPools[act]`).

Jede Story-Karte bekommt 2–3 Anker, außer sie trägt `noHaunts: true` (Prolog: die Truppe kehrt nie zurück; 1-6: wird Heimat; 1-7: stürzt ein; GDD-Log 2026-11-06): dort lehnt `content:check` Anker ab, der Generator überspringt sie, und `normalizeCampaign` lässt eine offene Heimsuchung ohne Anker aus einem alten Spielstand verfallen (ein laufender Kampf darin endet beim Laden auf der Weltkarte, `staleHauntMap`). `content:check` prüft Felder, Plätze und Erreichbarkeit (Pfad von jedem Einsatzfeld zu `target`, jeder Truhe bzw. einem `exit`-Feld; Zivilist → `exit` bei escort), `pnpm sim --haunt <mapId>:<variant>` prüft die Korridore.

**Kartenfeld `noDeath: true` (Prolog, Produktinhaber 2026-10-25):** Niedergestreckte Spielereinheiten verbluten und sterben auf dieser Karte nie (jeder Todesmodus), bleiben liegen und kehren nach der Mission ohne Narbe zurück; ausgenommen sind Einheiten, deren Tod verliert (`unit_dies`-Niederlage, `mustSurvive`; im Prolog Rhen und Lucan). Regel `deathless` in `core/rules/effects.ts`, Verbluten-Zähler in HUD und Brett nur bei `bleedsOut`.

### 5.7 Rollenklassen (AR8)

- **Schema** (`classes.yaml`): `role` (Kernrolle, `tactician`, `captain` oder Gegnertyp), `tier: base|pro|unique`, `moveType`, `mov`, `weaponGroups[]`, `classAction`, `proPaths: [a, b]`, `growth`, `base`, `caps`. Items bekommen `group` (Waffengruppe); `canEquip` prüft `group ∈ weaponGroups`. Bestehendes `weapons: WeaponType[]` entfällt.
- **Aktive Klassen-Aktionen** als neue `Action`-Arten: `aim` (Zielen, nur ohne Bewegung), `cast{at}` (Wirken), `farRescue{target}`, `open{object}`, `steal{target, item}`, `inspire{target}`, `trap{at}`, `disarm{at}`, `command`, `rally` (bestehend).
- **Passive** im Regelcode: Halten in `movement.ts` (Gegner stoppen auf Nachbarfeldern; die KI-Pfadsuche kennt Haltezonen und umgeht sie bei ≤ 2 Feldern Umweg). Nachsetzen als eigenes Command `pursue{unit, to}`, nur direkt nach einem Angriff mit Restbewegung erlaubt; jedes andere Command beendet die Möglichkeit.
- **Vorschau:** `previewAction(state, unit, action)` für jede Aktion, auf demselben Code wie `apply`.
- **Nebel:** `visibleTiles(state, team)` rein im Kern; Render und UI zeigen nur Sichtbares, Events auf unsichtbaren Feldern werden vor dem Abspielen gefiltert (`event.at`/`unit` gegen Sicht).
- **Gegner-Sicht für Schatten und Fallen (Epic 10, Produktinhaber 2026-10-31):** Die Gegner-KI sieht weiter durch den Nebel; nur Schatten und Fallen blendet ein eigener reiner Filter aus (Gegner-Wissen), bevor die KI Ziele wertet und Wege sucht. Ein Schatten ist für Gegner unsichtbar, solange kein Gegner näher als 3 Felder steht, im Nebel immer; nach seinem Angriff ist er sichtbar bis zum Ende der nächsten Gegnerphase (Zähler im `BattleState`). Fallen stehen im `BattleState` (Feld, Besitzer, Reihenfolge des Legens), für Gegner immer unsichtbar; nur Gegner lösen aus (Bewegung endet, 8 Schaden + Verlangsamt, Werte in `balance.yaml`). Der Filter ist deterministisch, ohne Zufall, und läuft im Worker wie im synchronen Rückfall (§5.13, §8.5); die Vorschau nutzt denselben Code. **Stand (Story 10.5):** Fallen in `BattleState.traps?: Array<{ id, at, owner, source: 'class' | 'item', seq }>` (fehlt = keine, kein Formatwechsel); Regeln in `core/rules/traps.ts` (`trapTiles`, `disarmTiles`, `layTrap`, `disarmTrap`, `trapStop`, `springTrap`; Story 10.6 legt Fallen-Set-Fallen mit `source: 'item'` über dieselben Funktionen). Aktionen `trap{at}` und `disarm{at}` als Kampf-`Action` im Command `act` (das Feld steht in `ActionOption.tiles`, wie bei `cast`); verfügbar, wenn ein aktiver Skill `grantAction: trap` trägt (`pro_traps`), Werte in `balance.classActions.trap`. Ausgelöst wird in `doMove` (`act.ts`): betritt eine Figur, die dem Team des Besitzers feindlich ist, ein Fallenfeld, endet der Weg dort, Event `trapTriggered`, dann `damage` (Ursache `trap`) und der Zustand. Schatten: Skill-Wirkung `hidden` (`pro_shadow`), Prüfung `shadowHidden` in `core/rules/stealth.ts` (Nebelkarte immer, sonst kein Gegner näher als `balance.shadow.revealDistance`; `BattleUnit.revealedUntil` = Runde des eigenen Angriffs, fehlt = null; Konter setzen nichts). Gegner-Sicht: `enemyView(data, s, uid)` in `core/ai/enemyView.ts` liefert eine flache Kopie ohne verborgene Schatten und ohne Fallen der Gegner (ohne beides den State selbst). `aiAct` entscheidet auf der Sicht und handelt auf dem echten State: `enemyGo` plant den Weg auf der Sicht und geht ihn mit `walkPath` auf dem echten Brett (vor einem verborgenen Schatten bleibt die Figur auf dem letzten freien Feld stehen, ohne Hinterhalt-Event); hält Falle oder Schatten sie auf, schlägt sie vom Halt aus zu, wenn ein Ziel in Reichweite ist, sonst wartet sie (`strikeFromHere`). Reihenfolge der KI-Phase, Gefahrenzone (`threatMap`, `tileThreats`) und die Gefahrenkarte des Autoplays lesen je Gegner `enemyView`. Ohne Schatten und Fallen bleiben Weg und Ergebnis wie zuvor (Replays alter Protokolle unverändert).
- **Ziel-Phasen (Epic 11):** Ein Kartenziel kann eine zweite Phase haben (Kronfeld: `survive` n Runden, danach `escape` mit Fluchtzone und Mindestzahl Fliehender, Pflichtfiguren Avatar und Lucan). Der Phasenwechsel ist ein Ereignis des Kerns, die aktive Phase steht im `BattleState`; Schema in `mapSchema`, `content:check` prüft Zone und Erreichbarkeit. **Stand (Story 11.8):** Schema `victory: { type: survive, turns, then: { type: escape, area, min?, must? } }` (`then` nur an `survive`, nur `escape`; `must` auch an einem einfachen `escape`). Die aktive Phase ist `BattleState.objectivePhase` (fehlt = 0, gesetzt nur beim Wechsel; kein neues Speicherformat). `activeVictory(map, s)` (`core/battle/activeVictory.ts`, auch aus `objectives.ts` exportiert) ist der eine Lesezugriff für Kern (`checkObjectives`, `availableActions`, `cast.ts`), KI (`goalTiles`), Autoplay und UI (Rundenpille, Zielblatt, Fluchtzone im Brett-Overlay); `wakesByTime` bleibt am Grundziel. `advanceObjective` wechselt, wenn `survive` erfüllt wäre (Runde n vorbei oder vorzeitig ohne Gegner) oder ein Trigger `{ action: advance_objective }` feuert, schreibt das Event `objectiveChanged` und lässt danach die Trigger `when: { type: objective_changed }` laufen. Sieg der Flucht wie bisher (keine handlungsfähige eigene Figur mehr auf dem Brett), mindestens `min` hinaus (`escaped` oder `rescued`, `escapeProgress`; ohne `min` eine je `must`-Figur), dazu jede `must`-Figur hinaus (`mustUnits`, aufgelöst wie `findUnit`); kann eine `must`-Figur nicht mehr hinaus (tot, zurückgezogen, geflohen, oder niedergestreckt ohne handlungsfähige eigene Figur), ist die Mission verloren. Der Felswall (`cast.ts`) lässt die Fluchtzone der späteren Phase schon während `survive` frei (`escapeOf`), Spawn-Trigger auf `objective_changed` halten den frühen Wechsel nicht auf, der Wechsel zeigt einen Toast; `mustStayForRest` hält den Lord auch, solange eine andere `must`-Figur (niedergestreckt eingeschlossen) auf dem Brett liegt. `content:check` (`src/content/validatePhases.ts` und die Erreichbarkeitsprüfung in `validate.ts`): Fluchtzone der zweiten Phase zu Fuß erreichbar, `min ≥ 1`, `must` ohne Doppel, nur `deploy.forced` oder Spielerfiguren der Karte ohne `requires`/`difficulty` und nicht größer als ein angegebenes `min`, `advance_objective`/`objective_changed` nur mit `then`. Probekarte `tests/fixtures/maps/dev_phases.yaml`, Tests `tests/unit/objective-phases.test.ts`.
- **Eskorte mit Folgen-Profil (Epic 11):** neues KI-Profil `follow_ally` für die Begleitfigur bei `escort`: Sie zieht zur nächsten eigenen Figur statt allein zum Ausgang wie das vorhandene `follow` (feste Reihenfolge bei Gleichstand, kein Zufall).
- **Balliste (Epic 11):** Kartenobjekt; seine Werte stehen im Item `ballista_bolt` in `items.yaml` (Mt 12 + STR des Bedieners, Treffer 70, Reichweite 3–10, kein Gegenangriff), der Schuss nutzt eine synthetische Waffen-Instanz; bedient von einer Fuß- oder gepanzerten Figur auf einem Nachbarfeld; Vorschau und Auflösung über denselben Formelcode.

### 5.8 Szenen und Dialoge (AR9) [A]

Eine Szene je Datei unter `content/acts/actN/scenes/`. Deutscher Text steht in der Szene, Englisch in der Locale-Datei des Akts.

```yaml
# content/acts/act1/scenes/scn.a1.m1_4.post.yaml
id: scn.a1.m1_4.post
background: lager_unterwegs
music: bgm_campfire
lines:
  - id: l01
    speaker: [liora, ysolde, vesna, avatar]      # Ersatzsprecher-Kette, erster Lebende spricht
    mood: sad
    text: "Diese Zeichen … das ist die alte Paktschrift."
    memorial:                                     # zusätzlich, wenn die erste Figur der Kette tot ist
      speaker: avatar
      text: "Liora hätte das lesen können."
  - id: l02
    requires: [{ flag: { e01: keep } }]
    speaker: mira
    mood: happy
    text: "Erlbach schickt Brot. Und Ärger."
  - id: c01
    choice:
      - { id: spare,  stance: warm,  text: "Wir lassen sie gehen.",   effects: [{ setFlag: { e03: spare } }, { recruit: grosk }, { grudge: { lt: hask, delta: -1 } }] }
      - { id: bounty, stance: sober, text: "Das Kopfgeld gehört uns.", effects: [{ setFlag: { e03: bounty } }, { gold: 600 }] }
```

- **Schlüssel** entstehen automatisch: `dlg.<sceneId>.<lineId>`, `….memorial`, `….<optionId>`. EN steht in `content/locales/en/act1.dialogue.yaml` unter diesen Schlüsseln. UI-Texte bleiben in `content/locales/{de,en}.yaml` (AGENTS.md: kein sichtbarer Text im Code).
- **Illustrationstafel (`panel`):** optionales Feld einer Textzeile (Bild-ID aus `backgrounds/` oder `none`); ab dieser Zeile zeigt die Szene das Bild bildfüllend statt des Szenenhintergrunds, bis `panel: none`, die nächste Tafel oder das Szenenende kommt. Eine Tafel steht für 1–4 Textboxen (`content:check` lehnt mehr ab, `MAX_PANEL_LINES`); fehlt das Bild im Manifest, bleibt der Szenenhintergrund und die Halbfiguren bleiben (`panelAt` im Kern, Anzeige in `Dialogue.tsx`). Solange eine Tafel gezeigt wird, sind die Halbfiguren ausgeblendet (Textbox und Namensschild bleiben).
- **Auflösung im Kern:** `resolveScene(data, ctx, sceneId, lang?) → ResolvedLine[]` wählt Sprecher, filtert `requires`, fügt Gedenkzeilen ein. Rein und getestet; die UI zeigt nur an. Gilt auch für Sprechblasen im Kampf (Kontext aus `BattleState`).
- **Antworten** gibt es nur außerhalb des Kampfs (Schema: Szenen mit `choice` dürfen nicht von Karten-Triggern ausgelöst werden). Die Wahl ist das Kampagnen-Command `choose`. **Stand (Story 4.6):** Eine Antwort-Zeile mit `title` ist eine Entscheidung (Marke, zwei Tipps, Folgen-Karte, Eintrag in `c.decisions`); jede ihrer Antworten trägt `summary`. `choose` zählt die Haltung jeder Antwort und merkt sie in `c.choices`, eine Wahl wird nie zweimal gefragt.
- **`content:check`:** Box ≤ 110 Zeichen in DE und EN; jede Sprecherkette endet mit `avatar` oder `lucan` oder hat `fallback: skip`; EN-Abdeckung 100 % je veröffentlichtem Akt; Stimmungen ∈ {neutral, happy, angry, sad}; Bedingungen referenzieren nur Bekanntes.
- Die PoC-Dialoge sind seit Story 4.4 ins neue Format überführt (`content/acts/act1/scenes/`, IDs `scn.<…>`); das alte Schema entfällt.

### 5.9 Story-Zustand: Flags, Haltung, Chronik, Epilog (AR10)

- **Flag-Register** `content/acts/actN/flags.yaml`: `id`, erlaubte Werte, `kind: decision|story|quest|battle`, `season2: true|false`. Undeklarierte Flags lehnt `content:check` ab.
- `CampaignState.flags` wird `Record<string, string | number | true>` (heute `string[]`). Kampf-Trigger `set_flag` setzen weiter boolesche Flags, nur aus dem Register.
- **Haltung:** `c.stance = { warm, sober, defiant }` (Zähler für warm, nüchtern, trotzig); `dominantStance(c)` entscheidet einen Gleichstand in der festen Reihenfolge warm > sober > defiant.
- **Chronik:** `c.chronicle: string[]` (12 Seiten). **Stand (Story 4.7):** Seiten-Register `content/acts/actN/chronicle.yaml`, `balance.chronicle.seasonPages`; die Ansicht `chronicleView` zeigt je Akt die Entscheidungen (`c.decisions`, Story 4.6) und die gefundenen Seiten.
- **Epilog-Mosaik:** `content/acts/act3/epilogue.yaml` mit Kacheln je Gefährte und Region; jede Kachel hat Varianten mit `requires` (lebt/gefallen/gegangen + Wendung). Die erste passende Variante gewinnt; `content:check` prüft, dass jede Kachel eine Variante ohne Bedingung als letzte hat.

### 5.10 Heimat: Lager und Burg (AR11)

- `content/core/rooms.yaml`: `id`, `function`, `fromAct`, `levels` (Stufe 2 und 3) mit `cost` und `requires` (Stufe 2 nur Akt, Stufe 3 Akt und Raum-Gefährten über AR3, je Raum zwei, einer reicht: `any: [{ alive: a }, { alive: b }]`; Produktinhaber 2026-10-31, Readiness-Runde R2), `unlocks` für freigeschaltete Funktionen. **Kosten und Bedingungen stehen in `rooms.yaml`, die Wirkungen je Stufe als Arrays nach Stufe in `balance.yaml`** (Muster `economy.smithMaxUpgrade [3, 4, 5]`, `supports.campfireMaxRank [B, A, S]`); der Code liest den Wert an `roomLevel(c, id) − 1`. Die Bedingung prüft nur `buildRoom`: Fällt oder geht ein Raum-Gefährte, bleibt die gebaute Stufe (Produktinhaber 2026-10-31).
- `c.home = { kind: 'camp' | 'castle', rooms: Record<roomId, level> }`. Raumfunktionen prüfen `roomLevel(c, id)`; es gibt keine verstreuten `if (act >= 2)`.
- Der Wechsel vom Lager zur Burg geschieht mitten in Akt 1 über die Wirkung `setHome` an Knoten `m1_6`. Ausbau ab Akt 2 steht in den Daten: Stufe 2 und 3 tragen `requires: [{ act: 2 }]`, Verzauberer, Akademie, Werkstatt und Übungsplatz `fromAct: 2`; die Gedächtnishalle hat `fromAct: 1` (Gedenksteine), ihre Lektionen schaltet `unlocks` erst ab Akt 2 frei.
- Jede Interaktion ist genau ein Kampagnen-Command (≤ 2 Taps, GDD).
- **Supports (Story 4.9):** feste Paare je Akt in `content/acts/actN/supports.yaml` (`core` = S-Kernpaar); das Lagerfeuer schaltet Ränge bis `balance.supports.campfireMaxRank[Stufe − 1]` frei (Lager: B).
- Darstellung: Raum-Anker im Burg-Modell (`home.yaml`: Anker → Raum, Ausbauteile je Stufe, Platz für Gefährten-Gegenstände).
- **Stand (Story 6.9):** `content/home/home.yaml` nennt je Heimat-Art (`camp`, `castle`) das Ortsbild (`image` unter `art/mockups/locations-s1`) und die Raum-Anker `{ room, at: [x%, y%] }` (Prozent des sichtbaren Bildausschnitts); die Burg ist vorerst ein gemaltes Bild (`paktwacht_ruine`) mit Steinen darüber, `render/home/` und das 3D-Diorama bleiben offen. `rooms.yaml` kennt je Raum `levels` (Bedingungen für Stufe 2 und 3) und `unlocks` (`{ id, requires }`, Name `room.<id>.unlock.<id>`); `roomBuild` (seit Story 10.1, ersetzt `nextRoomLevel`) und `roomUnlocks` in `core/campaign/camp.ts` liefern die erste offene Bedingung. Die Gedächtnishalle ist der Raum `memorial` (`function: memorial`, nur Burg, `fromAct: 1`). Feste Gedenksteine stehen in `content/acts/actN/memorials.yaml` (Muster `chronicle.yaml`, DE im YAML, EN in `locales/en/actN.memorials.yaml`, beide im Paket `core`), `memorialStones(data, c)` in `core/campaign/memorial.ts` liefert erst diese (Bedingung `requires`), dann `c.fallen` in der Reihenfolge des Fallens; es gibt keinen neuen Spielstand. **Story 10.7:** Ein fester Stein trägt optional `heritage` (Lektion aus `heritage.yaml`, Gerrit: `heritage_shield_wall`); ab Akt 2 (Freischaltung `lessons`) vererbt die Halle je Akt eine Lektion (§5.11).

### 5.11 Fortschritt und Wirtschaft

- Stufendeckel aus `campaign.yaml` des Akts (`levelCap`), EP darüber verfallen (`exp`-Event meldet `capped`).
- **Verbluten:** `BattleUnit.bleed` zählt eigene Phasen seit dem Niederstrecken; bei `balance.death.bleedOutTurns` (3) stirbt die Einheit; Zähler in State und Event, damit die UI ihn zeigt.
- **Glutfunke** ist ein Item (`kind: seal`, `use: { promote: true, minLevel: 10 }`); `promote` verbraucht ihn, prüft Stufe ≥ 10 und Akademie (Story 10.2). Er ersetzt das Siegel des Proof of Concept, auch für Avatar und Lucan (Produktinhaber 2026-10-31).
- Übungsplatz, Lektionen der Gedächtnishalle, Händler-Sortiment je Tier, Kopfgeld: alles in `balance.yaml` bzw. `rooms.yaml`, Code liest nur.
- **Stand (Story 10.7, Lektionen):** je Kernrolle zwei Lektionen in `content/core/heritage.yaml` (erste = feste), jede ein passiver Skill `heritage_*` mit `source: heritage` in `skills.yaml`; Werte `balance.memorial` (`heritagePerAct`, `heritageChoiceByLevel` je Hallen-Stufe). Command `inheritHeritage{from, to, skill}` prüft über `heritageError` (`core/campaign/heritage.ts`, auch das Panel): `unknown_unit` → `not_available` → `unknown_choice`. Persistiert: `UnitRecord.heritage = { skill, from }` (Standard `null`) und `c.heritageGiven: { act, from, to, skill }[]` (Standard `[]`), kein Formatwechsel; `activeSkillIds` nimmt die Lektion ohne Loadout-Platz auf.
- **Stand (Story 10.8, Übungsplatz):** `balance.training.reservePctByLevel` (20/35/50). `finishBattle` ruft nach den eingesetzten Figuren `trainReserve` (`core/campaign/training.ts`): Reserve = Mitglieder der Truppe, die nicht im Kampf waren (Söldner eingeschlossen), je `round(avg × pct / 100)` EP über den EP-Kern `addExp` aus `rules/progression.ts`, den auch `grantExp` nutzt (Stufendeckel des Akts, Level-ups mit dem Kampf-RNG). `BattleResult.reserve` und `CampaignState.reserveLast` (Default `[]` in `normalizeCampaign`) tragen `{ unit, exp, levelBefore, levelAfter }`. Das Lagerfeuer nennt gesperrte Ränge über `campfireLock(data, c, key)` in `camp.ts`.
- **Stand (Story 10.9, Händler):** Händler-Stufe = Stufe des Raums mit `function: merchant` (`merchantLevel` in `core/campaign/aid.ts`, Lager = 1). `merchant[].roomLevel` (optional, Default 1) gibt eine Liste erst ab dieser Stufe frei (`merchantStock(data, tier, act, level)`, `shopStock(data, c)`). `priceChangePct` = Summe der `priceMod` des Akts minus `economy.merchantDiscountByLevel`, höchstens `−maxDiscountPct`; `shopPrice` und `offerPrice` rechnen damit. „Angebot des Tages“ (`c.offers`, `buyOffer`) erst ab `dailyOfferFromMerchantLevel` (`dailyOffersOpen`, sonst `not_for_sale`). Command `buyEmberSpark` (`not_available` → `not_enough_gold` → `convoy_full`) über `emberSparkOffered` (`economy.emberShop`, Uhr `storiesDone` = Story-Missionen aller Akte), fester Preis `items.<emberShop.item>.price`; persistiert `c.emberShop = { sold, lastSoldAtStory }` (Default in `normalizeCampaign`), kein Formatwechsel.
- **Stand (Story 10.10, Konvoi):** Konvoi-Stufe = Stufe des Raums mit `function: convoy` (`convoyLevel` in `core/campaign/gear.ts`, Lager = 1). Ab `economy.gearTemplateFromConvoyLevel` (2) speichert `saveGearTemplate` die Uids der sechs Plätze und des Beutels in `UnitRecord.gearTemplate` (Default `null` in `normalizeCampaign`, kein Formatwechsel; Schlüssel bleiben am Schlüsselring); `applyGearTemplate` legt sie über `runGearTemplate` wieder an und meldet `skipped` (Items anderer Figuren oder nicht mehr führbar) und `gone` (verkauft). Ab `economy.equipBestFromConvoyLevel` (3) wählt `equipBest` über `pickBestGear` (neben `autoEquip` in `core/battle/create.ts`, gemeinsamer Kern `slotsOf`) die Waffe mit der höchsten Mt (Gleichstand: Treffer, dann Uid) und je Rüstungsplatz das Teil mit der höchsten Summe VER + WID (Gleichstand: VER, dann Uid); Zubehör und Beutel bleiben unberührt. Anlegen läuft bei allen drei Wegen durch denselben Kern `equipInto` (aus `case 'equip'` herausgezogen). Fehler: `unknown_unit` → `not_available` → `convoy_full` (Trockenlauf auf einer Kopie). Kein Zufall, Replays gleich.
- **Stand (Story 10.11, Taverne, Heiler, Schmied):** Raumstufen über `roomLevelOf(data, c, fn)` in `core/campaign/camp.ts` (ein Helfer für alle Funktionen, Lager = 1). Taverne ab `economy.tavern.wishRoleFromLevel` (3): `setTavernWish{role}` setzt die Wunschrolle (`tavernWishError`: `not_available` → `unknown_choice`, Rollen aus `tavernWishRoles`, `role: null` hebt auf), persistiert `c.tavernWish` (Default `null` in `normalizeCampaign`, kein Formatwechsel). `refreshTavern` zieht wie bisher `tavernOfferCount` Angebote über `makeOffer` und `c.rng`; fehlt die Wunschrolle, ersetzt ein Angebot dieser Rolle das erste (das ersetzte ist vorher heraus, damit die Namensregel gilt), der Wunsch ist danach verbraucht. Heiler: `griefMissions(data, c)` liest `supports.griefMissionsByHealerLevel` ([3, 3, 2], ersetzt `griefMissions`), `finishBattle` setzt damit neue Trauer; laufende Trauer zählt weiter von ihrer eigenen Zahl. Schmied: `upgradePotion{item}` verstärkt Heiltränke (`isHealingPotion` = `use.heal`) ab `economy.potionUpgradeFromAct` (2) über `potionUpgradeError` (`unknown_item` → `not_available` → `not_enough_gold`) und `economy.potionUpgrade` (● 400, ● 900, je +5); die Stufe steht in `ItemInstance.upgrade`, das `battle/act.ts` schon in die Heilung rechnet. Kein Zufall außerhalb von `refreshTavern`, Replays gleich.
- **Stand (Story 10.12, Söldner-Traits):** Eigenheiten stehen in `content/core/traits.yaml` (`traitSchema`: `{ id, kind: good | bad, effect?, hireCostPct? }`) und liegen als `GameData.traits` in Dateireihenfolge; `effect` nutzt denselben Zod-Block wie `skills.yaml` (`skillEffect`, aus `skillSchema` herausgezogen). `UnitRecord.traits` (Default `[]`, `normalizeCampaign` und `recordFromChar` füllen es, `toRecord` trägt es über die Mission) hält die Eigenheiten einer Figur; Gefährten bleiben ohne. Die Wirkung läuft über `skillTotals`: der Baustein-Block ist der Helfer `addEffect(t, effect, id)`, den Skills und Traits füttern (Traits ohne Bedingung und Auslöser, nicht in `used`), damit rechnen Kampf, Vorschau, Truppe und `pnpm sim` ohne weitere Stelle. `rollTraits` in `core/campaign/campaign.ts` zieht je Angebot `economy.tavern.traitCount` Eigenheiten aus `c.rng` (Zahl, dann je Platz Art über `roll1(goodTraitChance)` und Trait über `pick`), nie dieselbe zweimal; `goodTraitChance` und `traitsOfKind` stehen in `camp.ts`. `hireCost(data, unit)` (vorher `(data, level)`) rechnet `hireCostPct` auf (`Gierig` 25 %, aufgerundet) und ist die einzige Quelle für Zeile, Taste und das Command `hire`. Kein neues Event, kein Formatwechsel; `content:check` prüft Ids, beide Arten, Wirkung oder Aufschlag und `trait.<id>.name|desc` in DE/EN.
- **Werkstatt-Rezepte** in `content/core/recipes.yaml` (Item, ab welcher Werkstatt-Stufe, Material, Gold) mit Zod-Schema und Referenzprüfung in `content:check`; das Command `craft{recipe}` liest nur diese Datei.
- **Simulation:** `pnpm sim --campaign act1` spielt den Akt verkettet (KI auf beiden Seiten, Heimat-Heuristik kauft und wertet auf) und prüft die Korridore je Story-Mission aus dem GDD.

### 5.12 Rendering: eine Engine, Szenen für Brett und Heimat; Weltkarte flach (AR12, AR13)

```
src/render/
  host.ts          Engine, Canvas, Qualitätsstufe, FPS-Deckel, aktive Szene wechseln
  shared/          terrain3d.ts, models.ts, figures.ts, assets.ts, camera.ts, season.ts (Jahreszeit/Tageszeit/Wetter aus render.yaml)
  board/           Kampfkarte (heute board.ts, aufgeteilt in scene, overlays, playback, picking)
  home/            Lager/Burg: Diorama-Modell, Raum-Anker, Ausbauteile, Gefährten-Gegenstände
```

- **Eine Szene aktiv:** Beim Wechsel wird die alte Szene entsorgt (`dispose`), Modelle bleiben im **geteilten Asset-Cache** (glTF als `AssetContainer`, Referenzzählung), damit der Wechsel Brett ↔ Heimat nicht neu lädt. Während einer Visual-Novel-Szene läuft der Canvas mit `board.fpsIdle` oder pausiert.
- **Jede Szene hat dieselbe kleine Schnittstelle** wie heute das Brett: `load`, `play(events)`, `setOverlays`, `centerOn`, `relayout`, `quality`, `dispose`. Der Kern kennt keine Szene.
- **Weltkarte** (`content/world/valmora.yaml`, seit 2026-10-24 **keine 3D-Szene mehr**, v5 seit Story 15.7): ein flaches gemaltes, quadratisches Bild (`art/world/map_v5.png`, 3276 × 3276) in einem verschiebbaren Bereich (CSS-Transform, 2 Zoomstufen aus `render.yaml worldMap`). Ausgeliefert seit Story 15.12 als **ein Bild in Auflösungsstufen** (`levels`, Breiten in px): zuerst das Übersichtsbild `valmora.webp` (1024 px, Rückfall und Hintergrund der Aufstellung), darüber die kleinste Stufe `valmora_<Breite>.webp`, die bei der nächsten Zoomstufe und der Pixeldichte nicht hochskaliert (`pickLevel`); sobald sie dekodiert ist, verschwindet die Übersicht. Alles im Paket `act1` auf Abruf. Beim Ziehen ändern sich nur zwei Transforms (Bild und HTML-Ebene), Steine und Wege werden nur bei einem Maßstabswechsel neu gesetzt; der Nebel ist eine kleine weichgezeichnete Maske (`fogMask`, `render.yaml worldMap.fog`) in einem gestreckten Canvas statt eines SVG-Filters (Messung in Story 15.12). Die Datei nennt `image`, `size`, `levels`, `regions` (Akt, Ort des Namens, Flächen als Polygone in Prozent; über den Flächen späterer Akte liegt Nebel), `home` (Spitze des Heimat-Steins je Art: Lager, Burg), `roads` (Wegenetz zwischen Orten nach der Geografie, nicht nach der Missionsfolge; erzeugt mit `tools/art/world_roads.py`, Story 15.12; gezeichnet ohne Wege in den Nebel, gedämpft zu Orten ohne offenen oder erledigten Stein, `roadsOf`; ein drittes Feld nennt die Weg-Art, `escape` ist die Flucht des Prologs und zeigt sich auch im Nebel) und `places` (Orte aus `art/world/map_places_v5.json`: Akt, Spitze des Steins, optional das **Stadtbild** `site` mit Fuß, Breite und `variants` – Bild plus Bedingungen, erste zutreffende gewinnt; die Paktwacht ist Ruine und ab `castleTier: 1` ausgebaut –, und die `slots` der Missionsliste mit optionalem Knoten). Teilen sich Knoten einen Ort, steht dort **ein** Stein: offene vor dem zuletzt erledigten, mehrere offene nebeneinander; ein Knoten ohne Ort steht auf dem Heimat-Stein. Fehlt ein Stadtbild, zeigt das Plateau ein Ortszeichen. Steine, Wege und Regionsnamen sind HTML über dem Bild, Stadtbilder und Nebel (Canvas) liegen im Bild; die reine Sicht-Rechnung steht in `src/app/screens/worldMapView.ts`. Die Weltkarte braucht damit keinen Szenen-Host.
- **Figuren:** Tripo-Modelle nach Art Direction §4.6; Teamtuch über Vertex-Alpha-Maske (wie heute), Leutnant-Markierungen und Verblutungs-Zähler als Overlays. 2D-Sprites bleiben als Option, werden nicht weiterentwickelt.
- **Lesbarkeit (Epic 13, Entscheidung 2026-10-30):** Raster-Eckpunkte, Bereichskacheln mit Außenkante, Weg-Pfeil und Gefahrenzone mit Stufen bleiben in `board/overlays.ts`; Lebensleisten, Kill-/Warn-Marker und Fertig-Häkchen liegen wie die Verblutungs-Zähler in der DOM-Ebene über dem Canvas. Die Zahlen dahinter (Bedrohung je Feld, Kill-Prognose, Warnung) rechnen reine Funktionen in `src/core/rules` über `dangerZone` und `forecast` (`rules/combat.ts`); Stufen und Schwellen in `render.yaml`, Schalter in `src/app/state/settings.ts`.

### 5.13 KI im Web Worker (AR14) [A]

- `src/worker/protocol.ts` definiert Anfrage und Antwort; `src/worker/core.worker.ts` lädt dieselben Content-Pakete wie die App und beantwortet Anfragen mit dem reinen Kern:

```ts
export interface WorkerRequest {
  id: number;
  kind: 'apply';
  packs: string[];
  state: BattleState;
  command: Command;
}

export type WorkerResponse =
  | { id: number; ok: true; state: BattleState; events: GameEvent[] }
  | { id: number; ok: false; error: string; code?: string; details?: Record<string, unknown> };
```

- Der Worker holt die Pakete einer Anfrage über `loaders` aus `virtual:hc-packs`, nicht über `src/packs`; Anfragen laufen nacheinander.
- `handleRequest(data, req)` in `src/worker/handle.ts` ist die eine Rechenfunktion für Worker und Rückfall; sie läuft über `applyCommand`.
- Die App schickt `endPhase` (und damit Gegner- und Dritte-Partei-Phase) an den Worker, Spielerzüge rechnet der Hauptthread direkt. Das Log enthält weiter nur Spieler-Commands; Replays laufen mit oder ohne Worker identisch (Test).
- `ok: false` mit `code` ist eine Regelverletzung (`CoreInvariantError`) und führt zum Fehlerbildschirm. Ohne `code` ist es ein Fehler des Workers; die App rechnet dieselbe Anfrage auf dem Hauptthread.
- Rückfall auf den Hauptthread bei Absturz, `messageerror`, Start-Fehler oder Zeitüberschreitung (30 s, `WORKER_TIMEOUT_MS`). Der Worker wird dann beendet, und die Sitzung bleibt auf dem Hauptthread.
- Die Antwort wird verworfen, wenn der Schlacht-Zustand inzwischen ersetzt wurde (Neustart, Weltkarte, Laden).
- Ein Worker für die ganze Sitzung (`src/app/coreWorker.ts`), eine Anfrage gleichzeitig; Fallback auf synchrone Ausführung, wenn `Worker` fehlt (Tests, alte Browser).
- Benchmark in CI: `pnpm bench:ai` (`tools/bench-ai.ts`) misst die Gegnerphase in Node auf der Referenzschlacht `tests/perf/benchMap.ts` und meldet zusätzlich `ch02_silverbrook`. Budget 300 ms je Gegnereinheit (`TARGETS.aiMsPerUnit`); nur die Referenzschlacht lässt den CI-Schritt scheitern.

### 5.14 Content- und Asset-Pakete (AR15, AR23) [A]

| Paket | Inhalt | Laden | Budget (Transfer, Startwert) |
|---|---|---|---|
| `core` | App-Shell, Regeln (`content/core/`), UI-Texte, Prolog-Karte und -Szenen, Prolog-Figuren, Grundtexturen Spätsommer | Precache beim Installieren, einschließlich der Dateien der ersten Mission (Prolog-Modelle, Waffen-/Requisitenmodelle, Kampfmusik; `tools/build/first-mission.mjs`) | **< 30 MB** (Build bricht ab; Richtwert ~11 MB) |
| `act1` | übrige Akt-1-Karten, Szenen, EN-Dialoge, Figuren, Porträts, Hintergründe, Musik | Hintergrund direkt nach dem ersten Start | ≤ 40 MB |
| `act2`, `act3` | wie `act1`, dazu Herbst- bzw. Wintertexturen, Burg (act2), Drachen (act3) | Hintergrund, sobald der Vorakt erreicht ist | ≤ 40 MB je Akt |
| `voice.<act>.<lang>` | vertonte Zeilen eines Akts in einer Sprache | nur die gewählte Sprache, nach dem Akt-Paket | ≤ 15 MB |

- **Ablage:** `content/core/**`, `content/acts/act1/**` …; `content/packs.yaml` ordnet Dateien per Glob den Paketen zu (z. B. Prolog-Karte und -Szenen aus `acts/act1/` nach `core`), Assets in `public/assets/<pack>/…` mit Manifest je Paket (`public/assets/<pack>/manifest.json`, erzeugt von `pnpm art:build`).
- **Bau:** Ein Vite-Plugin erzeugt je Paket ein virtuelles Modul `virtual:hc-pack/<id>` (alle YAML des Pakets als ein JSON-Chunk) und eine `packs.json` mit Dateiliste, Hash und Größe je Paket. Nur Pakete mit `released: true` in `content/packs.yaml` kommen in den Build.
- **Laden:** `src/packs/` lädt ein Paket, indem es alle Dateien aus `packs.json` in einen Cache `hc-pack-<id>-<hash>` legt; der Service Worker liefert diese Pfade cache-first. `loadPack(id)` importiert danach das Content-Modul und registriert Daten und Locales. Fortschritt als Signal für Weltkarte und Optionen; bei Fehler Wiederholung mit Backoff.
- **Sperre:** Ein Knoten ist startbar, wenn sein Paket vollständig geladen ist; sonst zeigt die Weltkarte den Ladezustand.
- **Updates:** Neuer Hash → nur geänderte Dateien werden neu geholt, alte Caches werden nach Erfolg gelöscht. Die bestehende Update-Abfrage (`src/app/update.ts`) bleibt.
- **Capacitor (später):** Pakete liegen der App bei; der Paket-Manager hat dafür die Quelle `bundled`.
- **Stand (Story 11.1):** Die Kopfdateien eines späteren Akts (`acts/actN/campaign.yaml`, `units.yaml`, `flags.yaml`) gehören zu dessen Paket; `checkPacks` lehnt sie in `core` ab. `buildContent` liest Kampagne, Gefährten und Flags aller vorhandenen Akt-Ordner, `mergePackContent` fügt sie hinzu, wenn das Akt-Paket im Browser ankommt. Bis das Paket da ist, steht in `actCampaign` der Vorakt ohne Knoten ein; `startPacks` liest beim Start `c.act`, das Nachladen direkt nach dem Übergang und den Entwickler-Schalter bringt Story 11.3.
- **Stand (Story 11.3):** `act2` steht in `packs.yaml` vor `act1` (das erste passende Paket gewinnt, so greift `act1`s `world/**` die Bilder von Akt 2 nicht) und nennt seine Bilder einzeln (Ortsbilder aus `ACT2_LOCATIONS` in `tools/art/build.py`, `world/sites/burnt_slope_burnt.webp`); `act1` nennt seine Ortsbilder einzeln statt `locations/**`. `duePacks` ordnet nach Akt, `startPacks` reiht die fälligen Pakete bei jedem neuen `c.act` ein (Nachladen direkt nach dem Übergang). Entwickler-Schalter: `VITE_HC_PACKS=<ids>` (`.env.act2`, `pnpm dev:act2`) zählt die Pakete im Dev-Server als veröffentlicht (`withDevPacks`), `vite build` liest ihn nie. Weltkarte: `CampaignState.actTitleSeen` (Standard 1, Command `markActTitleSeen`) steuert die einmalige Titeltafel `act.<n>.title` (liegt im Akt-Paket, die Tafel wartet darauf); danach blendet der Nebel des Vorakts aus (`render.yaml worldMap.fogLiftMs`), ab Akt 2 liegen Orte ohne offenen oder erledigten Stein unter einem Nebelfleck (`worldMap.veil`, `veilAreas`). Stadtbilder mit `site.base: false` haben kein eigenes Grundbild (Brandhang: verbrannt als Variante). Akt 2 hat Platzhalter-Knoten `m2_1`…`m2_8`, `n4`…`n6` an ihren Orten; Fixture `tests/fixtures/saves/format3-act2-no-missions.json`.
- `tools/check-bundle-size.mjs` misst `core` gegen 30 MB (Abbruch; Warnung über dem Richtwert 11 MB) und meldet die anderen Pakete gegen ihr Budget (Warnung).

### 5.15 Speichern, Format 2 (AR16–AR18, AR20, AR21) [A]

**IndexedDB `hollow-crown`, Version 2:**

| Store | Schlüssel | Inhalt |
|---|---|---|
| `campaigns` | `id` | Meta: Name, Avatar, Tod-Modus, Schwierigkeit, Akt, Story-Fortschritt, Spielzeit, `contentVersion`, `createdAt`, `updatedAt` |
| `saves` | `[campaignId, slot]`, `slot ∈ auto, 1, 2, 3` | `SaveRecord` (Format 2) |
| `journal` | `[campaignId, seq]` | Kampagnen-Command oder Checkpoint (§5.2) |
| `legacy` | `slot` | unverändert übernommene PoC-Stände (nur Export) |

- **Höchstens 3 Kampagnen** je Gerät. Jede hat einen Auto-Save nach jeder Aktion. **Standard/Casual:** zusätzlich 3 manuelle Plätze je Kampagne, speicherbar nur außerhalb des Kampfs. **Klassik:** nur der Auto-Save.
- `SaveRecord = { format: 2, campaignId, slot, createdAt, appVersion, contentVersion, payload }`, `payload = { campaign: CampaignState, battle?: { start, commands, turnStartIndex }, screen }`.
- **Neustart:** Runde neu = Replay von `start` bis `turnStartIndex`; Mission neu = `start`. Beides sind Kampagnen-Commands (`restartTurn`, `restartMission`), die `validateCampaign` in Klassik ablehnt, außer `restartMission` nach einer Niederlage. Damit setzt ein Neustart auch Tode zurück (GDD).
- **Klassik, Ehrensystem [A]:** Export jederzeit außerhalb des Kampfs; Import nur vom Titelbildschirm, er überschreibt die Kampagne gleicher ID. Keine weitere technische Sperre.
- **Export:** JSON mit Prüfsumme, mit `CompressionStream('gzip')` komprimiert, wo verfügbar. Import: Größenlimit 5 MB, Zod-Validierung, Migrationen, dann Prüfung, ob die nötigen Pakete im Build sind.
- **PoC-Stände (Format 1) [A]:** werden beim ersten Start mit Format 2 in `legacy` verschoben, im Laden-Dialog als „Proof of Concept, nicht mehr kompatibel“ gezeigt und lassen sich exportieren. Keine Migration.
- **Migrationen ab Format 2:** `migrations[n]` nur für Spielstände aus veröffentlichten Akt-Releases, jede mit Fixture-Spielstand in `tests/fixtures/saves/` und Test. Ausnahme vor dem ersten Release: **Format 3** (2026-11-07) = Format 2 mit den IDs aus `content/renames.yaml`; die Migration 2 → 3 ersetzt umbenannte IDs im ganzen Datensatz (Werte, Schlüssel, `<szene>#<zeile>`, Gefährten-IDs auch in abgeleiteten Schlüsseln wie `unit.<id>.name` oder `a|b`; eigene Namen `name` bleiben), weil der Produktinhaber mit echten Spielständen spielt. Eine spätere Umbenennung erreicht Spielstände im aktuellen Format nicht von selbst: Sie braucht ein neues Format mit einer Migration, die `renames.yaml` erneut anwendet. Die App reicht `renames` beim Start an `setMigrationRenames` (Node-Werkzeuge wie `pnpm report` brauchen so kein Vite); ein Spielstand eines neueren Formats wird abgelehnt (`format`). Das Kampagnen-Journal wird nicht migriert; nach dem Laden schreibt die App ohnehin einen `update`-Checkpoint.
- **Staffel 2 (AR20, geändert 2026-10-24):** Staffel 2 startet neu und übernimmt nur die Entscheidungen samt Zusammenfassung; Truppe, Ausrüstung und Burg tragen nicht weiter. Bei der Wahl E12 schreibt `choose` zusätzlich `c.archive.s1 = { ending, stance, survivors, fallen, departed, flags (nur `season2: true`) }`; die Abschlussszene bietet den Export dieser Zusammenfassung als eigene Datei an.
- **Speicherschutz (AR21):** Beim ersten Speichern `navigator.storage.persist()`; ist die App nicht installiert, Hinweis auf „Zum Home-Bildschirm“ (Safari löscht Daten nicht installierter Seiten nach 7 Tagen ohne Besuch); nach jedem Akt-Finale Backup-Erinnerung.
- **Schreiben:** Auto-Save asynchron nach jedem Commit, ohne die Eingabe zu blockieren; bei `visibilitychange → hidden` wird der letzte Stand sofort geschrieben.

### 5.16 Stabile IDs (AR19)

- Nach jedem Release erzeugt `pnpm content:lock` die Liste aller veröffentlichten IDs (Gefährten, Klassen, Items, Skills, Knoten, Karten, Flags, Leutnants, Räume, Szenen) in `content/released-ids.json`.
- `content:check` schlägt fehl, wenn eine gesperrte ID fehlt, außer sie steht mit Ziel in `content/renames.yaml`; die nächste Save-Migration liest dieselbe Datei (im Build über `renames` aus `virtual:hc-packs`). Die Ziele in `renames.yaml` prüft `content:check` auch vor der ersten Sperre.
- Fehlt der Text eines Namensschlüssels `unit.<id>.name`, liefert `t` „Unbekannt“ statt des Schlüssels und schreibt eine Warnung ins Protokoll des Fehlerberichts.

## 6. Querschnittsthemen

### 6.1 Fehlerbehandlung (AR22)

| Art | Beispiel | Umgang |
|---|---|---|
| Spieler-Eingabe ungültig | Ziel außer Reichweite, zu wenig Gold | `validate`/`validateCampaign` liefern Fehlercode; die UI zeigt einen Hinweis, nichts wird geworfen |
| Kern-Invariante verletzt | Einheit ohne Position greift an | `throw new CoreInvariantError(code, details)`; die App fängt im Controller, zeigt „Etwas ist schiefgelaufen“, bietet Fehlerbericht und lädt den letzten Auto-Save |
| Content-Fehler | fehlende Referenz, zu lange Box | im Build durch `content:check`; zur Laufzeit im Dev-Build als Overlay, im Release als Warnung im Log, Anzeige mit Fallback |
| Asset fehlt | Modell, Porträt | Platzhalter wie heute (`assets.ts`), Warnung im Log |
| Paket-Download scheitert | offline, Server weg | Wiederholung mit Backoff; Knoten im Paket bleiben gesperrt mit Hinweis |
| Speichern scheitert | Speicher voll | Banner „Speichern fehlgeschlagen“, nächster Versuch beim nächsten Commit, Export anbieten |

**Fehlerbericht:** JSON mit App- und Content-Version, Gerät (User-Agent, Qualitätsstufe), letztem Checkpoint, Journal danach, laufendem Kampf und den letzten 500 Log-Zeilen. Wird nur lokal erzeugt und vom Spieler geteilt.

### 6.2 Logging

- `src/app/log.ts`: Ringpuffer mit 500 Einträgen, Stufen `error`, `warn`, `info`, `debug`; `debug` nur im Dev-Build oder mit `?debug`.
- Format `{ t, level, area, msg, data? }`, `area` aus festem Satz (`core`, `content`, `packs`, `save`, `render`, `audio`, `worker`, `ui`).
- `src/core` loggt nicht; es liefert Events und Fehler. Keine Telemetrie, kein Netzwerk-Logging.

### 6.2a Aktionsprotokoll und Fehler melden (AR24)

**Ziel:** Jeder Fehlerfall lässt sich nachvollziehen und nachmelden, auch wenn das Spiel nicht anhält (falscher Schaden, verschwundene Figur, fehlende Szene). Der Spieler exportiert dafür jederzeit aus dem Menü einen Fehlerbericht, der zeigt, was gespielt wurde, welche Aktionen passiert sind und was daraus folgte.

**Vier Quellen, ein Bericht:**

| Quelle | Inhalt | Lebt | Zweck |
|---|---|---|---|
| Journal (§5.2) | gültige Kampagnen-Commands, Checkpoints | `hollow-crown/journal`, ganze Kampagne | exaktes Replay der Kampagne |
| Kampf-Log | Start und Commands des laufenden Kampfs | Auto-Save | exaktes Replay des Kampfs |
| **Aktionsprotokoll** (neu) | jede Spielaktion mit Ergebnis, auch abgelehnte; Bildschirme, Laden, Einstellungen, Fehler | eigene IndexedDB `hollow-crown-trail`, letzte **2000 Einträge** über App-Starts hinweg (Startwert) | lesbarer Verlauf; Prüfsummen finden die erste Abweichung beim Replay |
| Log (§6.2) | technische Meldungen | Speicher, 500 Zeilen | Diagnose |

**Eintrag** `{ n, run, t, kind, … }`: `n` zählt je App-Start (`run`), `t` ist die Uhrzeit. Arten:

| `kind` | Felder | geschrieben von |
|---|---|---|
| `app` | App- und Content-Version, Gerät | App-Start |
| `screen` | Name und einfache Parameter des Bildschirms (ohne Funktionen) | Wechsel von `screen` |
| `load` | `campaignId`, Grund (`new`, `load`, `import`), Kampf läuft? | `session` |
| `battleStart` | Knoten, Heimsuchung, Aufstellung, `hash` des Startzustands | `battle.startBattle` |
| `battle` | `i` (Index im Kampf-Log), Runde, Phase, Command, `ok`/`error`, Events (höchstens 50, dazu `eventCount`), `hash` danach | `battle.command`, `commandOffThread` (verworfene Worker-Antworten als `dropped`) |
| `campaign` | Command kompakt (Kampf-Logs als Prüfsumme und Länge), `ok`/`error`, Events, `hash` danach | `session.campaignCommand`, auch abgelehnte |
| `effects` | im Kampf vorgemerkte oder abgelehnte Dialog-Wirkungen | `flow.runEffects` |
| `settings` | geänderte Einstellungen | `settings.updateSettings` |
| `fault` | Fehlername, Code, Meldung | `fault.reportFault` |

- **Prüfsumme** `stateHash` (FNV-1a über das JSON des Zustands) liegt rein in `src/core/util.ts`, damit Browser und Werkzeug gleich rechnen.
- **Schreiben:** sofort in den Speicher, gebündelt in IndexedDB (spätestens nach 1 s und bei `visibilitychange → hidden`/`pagehide`). Scheitert das Schreiben, gibt es eine Warnung im Log; das Spiel blockiert nie. Eigene Datenbank, damit das Speicherformat unberührt bleibt (keine Migration, kein Fixture).
- `src/core` protokolliert nicht; das Protokoll schreibt der Controller in `src/app` wie das Log. Modul `src/app/trail.ts` (Blatt wie `log.ts`), Speicher `src/persistence/trail.ts`.

**Fehlerbericht, Version 2** (erweitert §6.1): zusätzlich `version: 2`, `reason` (`fault` oder `manual`), `note` (Text des Spielers), `screen`, `history` (das ganze Journal der Kampagne kompakt: Checkpoints ohne Zustand, Commands ohne Kampf-Logs) und `trail` (Aktionsprotokoll). `error` ist `null`, wenn der Spieler ohne Fehler meldet.

**Bedienung:** Optionen → Stein „Fehler melden“ → Sheet mit Textfeld „Was ist passiert?“, Hinweis auf den Inhalt und zwei Knöpfen: „Bericht exportieren“ (auf Touch-Geräten der Teilen-Dialog, sonst Download) und „Protokoll leeren“. Der Fehler-Screen exportiert denselben Bericht mit `reason: fault`. Erreichbar überall, wo die Optionen erreichbar sind (Titel, Weltkarte, Heimat, Kampf).

**Auswerten:** `pnpm report <datei>` zeigt Kopf, Notiz und Fehler, dann das Aktionsprotokoll als Zeilen und prüft das Replay: Kampf (Start + Commands) gegen die Prüfsummen im Protokoll bis zur ersten Abweichung, Kampagne (Checkpoint + Journal) gegen den Zustand im Bericht. Weicht die Content-Version ab, warnt es.

**Datenschutz:** wie §11. Alles bleibt auf dem Gerät, bis der Spieler den Bericht selbst teilt; keine Telemetrie.

### 6.2b Spielverlauf im Spielstand (Format 4)

**Ziel:** Was der Spieler getan hat, liegt im Spielstand und lässt sich nachträglich auswerten (Balancing, Fehlerberichte), ohne Telemetrie.

- **Ort:** `CampaignState.history` (`src/core/campaign/history.ts`), Plain-JSON. `applyCampaign` schreibt nach jedem Command aus Zustand vorher/nachher (`recordHistory`); die Handler sehen das Feld nie. Rein und deterministisch, Journal-Replays bauen denselben Verlauf. Alte Einträge werden geteilt, nicht kopiert.
- **Kampfeintrag** (`BattleRecord`) je Versuch, den die Kampagne sieht: `finishMission` (Sieg, Niederlage), `restartMission` (Standard ohne Log: `restarted`; Klassik mit `lost`: `defeat` mit Log), `abandonMission` (`abandoned`, nur Zahl der Aktionen). Felder: `n`, `node`, `haunt?`, `map`, `act`, `attempt` (seit dem letzten Sieg an diesem Knoten), `outcome`, `rounds`, Schwierigkeit und Tod-Modus, `army` (Mittel der effektiven Stufen der `simulation.armySize` Stärksten vorher) gegen `expected` (`nodeLevel` bzw. `hauntLevel`), `goldBefore`/`goldAfter`, `ep`, `downs`, `fallen`, `side` (erfüllte Nebenziele), `units` (Klasse, Stufe und effektive Stufe vorher, Stufe nachher, EP, gefallen), `turnRestarts`, `actions`, `startHash` (`stateHash`) und `start` + `commands` (Replay).
- **Lageraktionen** (`CampRecord { cmd, arg?, gold }`): Kauf, Verkauf, Ausrüsten, Aufwerten, Runen, Werkstatt, Lektion, Narben, Unterstützung, Loadout, Beförderung, Ausbau, Taverne, Entlassen; `effects` nur mit Goldänderung. Sie sammeln sich in `history.camp` und wandern mit dem nächsten Kampfeintrag in dessen `camp` (= Aktionen vor diesem Kampf). Story-Antworten stehen schon in `decisions`.
- **Format 4:** Migration 3 → 4 gibt alten Ständen einen leeren Verlauf mit `since: 'migrated'` (neue Kampagnen `since: 'start'`); `normalizeCampaign` setzt denselben Default für ältere Checkpoints.
- **Größe:** ein Eintrag rund 28 KB (Startzustand ~21 KB, Log ~6 KB); Akt 1+2 mit Heimsuchungen und Neustarts (~45 Einträge) ≈ 1,3 MB Verlauf, Export ≈ 1,6 MB (Grenze `MAX_IMPORT_BYTES` 5 MB). Wird es eng, fallen zuerst `start`/`commands` alter Einträge weg.
- **Auswerten:** `pnpm journey <export|bericht>` zeigt je Kampf eine Zeile und eine Übersicht (Stufen je Karte, Kampf je erreichter Armeestufe, Lagerausgaben), `--json <datei>` maschinenlesbar, `--replay` spielt jedes gespeicherte Log mit `checkBattle` (§6.2a) nach und vergleicht Ausgang, Runden und Niederschläge.

### 6.3 Konfiguration

| Art | Ort | Liest |
|---|---|---|
| Regelkonstanten, Balancing | `content/core/balance.yaml` | core |
| Darstellung (Kamera, Qualität, Jahreszeit, Tageszeit, Wetter) | `content/core/render.yaml` | render |
| Auslieferung | `content/packs.yaml` | Build, packs |
| Akt-Werte (Stufendeckel, gestaffelte Regeln) | `content/acts/actN/campaign.yaml` | core |
| Spieler-Einstellungen | `localStorage` (wie heute), Schlüssel `hc.settings` | app |

### 6.4 Zeit und Zufall

- Einzige Wanduhr der Kampagne: `src/app/day.ts`. Zeitstempel für Metadaten (`createdAt`) setzt nur `persistence`.
- Zufall nur aus Seed-RNGs im State: `battle.rng`, `campaign.rng`, Tagespakete aus `hash32(seed, day)`.

### 6.5 Ereignisse zwischen Systemen

- Kern → Render/UI nur über Events und neuen State. Render spielt `GameEvent[]` ab, UI liest Signals.
- Kampagnen-Events treiben Hinweise, Banner und Szenen-Auslöser. Es gibt keinen globalen Event-Bus; der Controller in `src/app` reicht Events gezielt weiter.

## 7. Projektstruktur

```
hollow-crown/
  concept/24-architecture/        ← dieses Dokument + decision-log.md
  content/
    packs.yaml                    Pakete, released-Flag, Budgets
    released-ids.json             gesperrte IDs (AR19)
    renames.yaml                  ID-Umbenennungen mit Migration
    core/                         Paket core
      balance.yaml render.yaml terrain.yaml classes.yaml items.yaml skills.yaml
      affixes.yaml runes.yaml sets.yaml rooms.yaml traits.yaml recipes.yaml
      locales/de.yaml en.yaml de.names.yaml en.names.yaml
    acts/
      act1/                       Paket act1; Prolog-Karte und -Szenen weist packs.yaml dem Paket core zu
        campaign.yaml flags.yaml lieutenants.yaml haunts.yaml units.yaml supports.yaml
        maps/<mapId>.yaml
        scenes/<sceneId>.yaml
        locales/en.dialogue.yaml
      act2/ act3/                 wie act1; act3 zusätzlich epilogue.yaml
    world/valmora.yaml            Weltkarte (Paket core)
    home/camp.yaml castle.yaml    Anker und Ausbauteile
  src/
    core/
      battle/                     wie heute + flee, pursue, visibility
      campaign/
        commands.ts               CampaignCommand, CampaignError
        apply.ts                  validateCampaign, applyCampaign
        conditions.ts effects.ts  AR3
        graph.ts                  availableNodes, storyCount, lockedMechanics
        haunts.ts lieutenants.ts home.ts scenes.ts epilogue.ts
        campaign.ts camp.ts       Bestand, wird in Handler zerlegt
      rules/ ai/                  wie heute
    content/                      Schemas, Laden, Referenzprüfung, Paket-Registry
    packs/                        Download, Cache, Fortschritt, loadPack
    worker/core.worker.ts         AR14
    render/host.ts shared/ board/ world/ home/
    ui/                           Komponenten; base.css tokens.css pieces.css + eine CSS-Datei je Screen (styles.css = Altbestand, schrumpft nur)
    app/
      screens/                    Title, NewGame, World, Home, Scene, Prep, Battle, Result, Memorial, Epilogue, Options
      controllers/                campaign.ts battle.ts saves.ts packs.ts
      state/                      App-Zustand, ein Modul je Verantwortung: settings.ts screen.ts session.ts battle.ts flow.ts
      day.ts log.ts coreWorker.ts audio.ts update.ts
    persistence/                  Format 2, Migrationen, Legacy, Export/Import
    i18n/
  tests/
    unit/                         Kern, Content, Bedingungen, Szenen
    golden/                       Replays je Story-Mission (Start + Log + erwartetes Ergebnis)
    fixtures/saves/               Spielstände je Format
    e2e/
  tools/
    content-check.ts simulate.ts bench-ai.ts content-lock.ts check-bundle-size.mjs
    art/ audio/
```

**Namenskonventionen (Code und Daten Englisch):**

| Was | Regel | Beispiel |
|---|---|---|
| Dateien TS | camelCase, Screens/Komponenten PascalCase `.tsx` | `haunts.ts`, `WorldMap.tsx` |
| Typen, Interfaces | PascalCase | `CampaignCommand`, `HauntAnchor` |
| Funktionen, Variablen | camelCase | `availableNodes`, `dayNumber` |
| Konstanten | UPPER_SNAKE nur für echte Konstanten | `SAVE_FORMAT` |
| Command-/Event-Typen | camelCase-Verb bzw. Partizip | `buildRoom` / `roomBuilt` |
| Content-IDs | snake_case, ASCII | `iron_sword`, `hask` |
| Story-Knoten | `prologue`, `m<akt>_<nr>`, Nebenquests `n<nr>` | `m1_3`, `n4` |
| Karten | `<knoten>_<ort>` | `m1_2_erlbach` |
| Szenen | `scn.a<akt>.<knoten>.<anlass>` | `scn.a1.m1_4.post` |
| Flags | Entscheidungen `e01`–`e12`, sonst `<bereich>_<name>` | `e03`, `quest_n2_tower` |
| Locale-Schlüssel | Punkt-Pfad, Dialog automatisch | `ui.world.title`, `dlg.scn.a1.m1_4.post.l01` |

## 8. Implementierungsmuster

Diese Muster sind verbindlich, damit verschiedene Agenten gleich bauen.

### 8.1 Neues Kampagnen-Command

1. Typ in `src/core/campaign/commands.ts` ergänzen (plain JSON, keine Funktionen, keine Klassen).
2. Prüfung in `validateCampaign` (nur lesen, Fehlercode zurück), Wirkung in `applyCampaign` (auf Kopie, Events anhängen).
3. Kosten- oder Vorschaufunktion exportieren, wenn die UI vorher etwas anzeigt; UI und `apply` rufen dieselbe Funktion.
4. Unit-Test: gültig, jeder Fehlercode, Events, Determinismus (zweimal anwenden → gleiches Ergebnis).
5. Feste Prüfreihenfolge, der erste Fehler gewinnt: Id unbekannt → Verfügbarkeit (Stufe, Bedingungen, Raum offen) → Ressourcen (Material, Gold, Platz); so ist „genau ein Fehlercode“ eindeutig testbar.

```ts
// camp.ts: eine reine Funktion für Ausbau-Band, Raumsteine und Command (Story 10.1)
export function roomBuild(data, c, roomId): RoomBuild {   // { level, gold, unmet?, error }
  const st = homeRooms(data, c).find((r) => r.room.id === roomId);
  if (!st?.open) return none('unknown_room');            // Id unbekannt, nicht in dieser Heimat, noch nicht offen
  const level = roomLevel(c, roomId);                    // ohne Eintrag 1, nie `?? 0`
  const step = st.room.levels[level - 1];
  if (!step) return none('max_level');
  const unmet = step.requires.find((x) => !evalCondition(ctx, x)); // Akt, ab Stufe 3 Raum-Gefährte
  if (unmet || c.home.kind !== 'castle') return { level: level + 1, gold: step.cost.gold, unmet, error: 'room_locked' };
  return { level: level + 1, gold: step.cost.gold, error: c.gold < step.cost.gold ? 'not_enough_gold' : null };
}
// apply.ts
case 'buildRoom': return roomBuild(data, c, cmd.room).error;      // validateCampaign
case 'buildRoom': {                                               // applyCampaign (auf der Kopie)
  const b = roomBuild(data, c, cmd.room);
  c.gold -= b.gold;                                               // goldChanged leitet resourceEvents ab
  c.home.rooms[cmd.room] = b.level;                               // = roomLevel(c, room) + 1
  events.push({ t: 'roomBuilt', room: cmd.room, level: b.level });
}
```

### 8.2 Neue Bedingung oder Wirkung

Schlüssel im Zod-Schema, Auswertung in `conditions.ts`/`effects.ts`, Referenzprüfung in `content/validate.ts`, Tabelle in §5.3 dieses Dokuments ergänzen. Bedingungen dürfen nichts verändern; Wirkungen laufen nur innerhalb eines Kampagnen-Commands.

### 8.3 Neues Content-Feld

Zod-Schema → Typ in `core/defs.ts` → Referenzprüfung → Beispiel in einer Content-Datei → `pnpm content:check`. Spielwerte nie im Code (AGENTS.md). Das Handbuch (`content/core/handbook.yaml`, Epic 14) folgt demselben Muster; Zahlen in Einträgen sind Verweise auf Content-Pfade, die `content:check` auflöst, nie abgetippte Werte.

### 8.4 Szene einbinden

Szene als Datei anlegen, an Knoten (`pre`, `post`), Trigger (`dialogue`) oder Raum hängen, EN-Schlüssel ergänzen, `content:check`. Die UI ruft nur `resolveScene` und schickt bei Antworten `choose`.

### 8.5 Arbeit im Worker

Nur reine Kernfunktionen; alles, was der Worker braucht, kommt aus der Anfrage oder aus geladenen Paketen. Neue Anfragearten bekommen einen Typ in `WorkerRequest` und einen synchronen Fallback.

### 8.6 3D-Szene erweitern

Neue Darstellung bekommt Events oder Overlays, nie direkten Zugriff auf `CampaignState`-Mutationen. Assets über den geteilten Cache laden, Werte aus `render.yaml`.

### 8.7 Konsistenzregeln

- Kein Zustand außerhalb von `BattleState`/`CampaignState`, der für Regeln zählt (kein Spielzustand in Signals, Komponenten oder Render-Objekten).
- Keine Maps, Sets, Klassen oder `undefined` mit Bedeutung im persistierten State.
- Jede Zufallsentscheidung zieht aus einem RNG im State, in fester Reihenfolge.
- Die Vorschau ruft denselben Formelcode wie die Auflösung.
- Neue Felder in persistiertem State brauchen einen Default beim Laden (Migration oder `??`).
- App-Zustand liegt in `src/app/state/`, ein Modul je Verantwortung, ohne Sammel-Datei (kein Barrel, kein neues `store.ts`): `settings.ts` (Einstellungen), `screen.ts` (aktueller Screen, Blatt-Modul), `session.ts` (Inhalte, aktive Kampagne, Kampagnen-Commands, Auto-Save, Journal, Kampagnenliste; kennt weder Screens noch Kämpfe, holt sich den Live-Zustand über `bindLive`), `battle.ts` (laufender Kampf), `flow.ts` (Missionsablauf, Laden/Neu/Import, Bedingungen und Wirkungen für die UI, Dev-Helfer `window.__hc`). Abhängigkeiten laufen nur in eine Richtung: `flow` → `battle` → `session`, alle → `screen`/`settings`; keine Zyklen. Neuer Zustand bekommt ein eigenes Modul oder gehört in das, dessen Verantwortung er trägt, damit parallele Stories nicht dieselbe Datei ändern.
- Styles: Tokens in `tokens.css`, allgemeine Grundregeln in `base.css`, gemeinsame Bausteine in `pieces.css`, jeder Screen bekommt seine eigene CSS-Datei neben der Komponente (wie `hud.css`, `campaigns.css`). `styles.css` ist Proof-of-Concept-Altbestand und schrumpft nur: Wer einen Screen neu baut, löscht dessen Abschnitt dort und legt die neuen Styles in einer Datei je Screen ab. Am Ende verschwindet `styles.css`; übrig bleiben `tokens.css`, `pieces.css`, `base.css` und die Screen-Dateien.

## 9. Epic-Zuordnung

> **Achtung, alte Nummern:** Die Tabelle unten nutzt die frühere Epic-Zählung E0–E10 aus dem GDD-Entwurf; maßgeblich sind die Epics 1–12 in `concept/26-epics/epics/` (Zuordnung je Entscheidung in §4).
>
> **Nachtrag aus `gds-create-epics-and-stories` (2026-10-23):** Das Fundament-Epic E0 entfällt. Seine Bausteine entstehen im ersten Epic, das sie braucht (Speicherformat, Kampagnen-Commands, Fehlerbericht → Epic 1; Worker → Epic 2; Content-Layout, Bedingungen, Szenen-Schema → Epic 4; Pakete, ID-Sperre → Epic 7). Maßgeblich ist `concept/26-epics/epics/`; die Tabelle unten bleibt als Zuordnung der Bausteine.

Ursprünglicher Vorschlag: ein technisches Fundament-Epic vor E1, danach die Reihenfolge aus dem GDD.

| Epic | Architektur-Bausteine | Entscheidungen |
|---|---|---|
| **E0 Fundament Staffel 1** (neu) | Content-Layout `core/` + `acts/`, Paket-Plugin und Paket-Manager, Speicherformat 2 mit Legacy und Journal, Kampagnen-Commands (Umbau `camp.ts`), Bedingungen/Wirkungen, Szenen-Schema 2, Flag-Register, Core-Worker, ID-Sperrliste, Fehlerbericht und Log | AR2, AR3, AR9, AR10, AR14–AR17, AR19, AR21–AR23 |
| E1 Rollenklassen | Klassenschema, Waffengruppen, Klassen-Aktionen mit Vorschau, Halten in Pfadsuche und KI, Nachsetzen, Nebel-Sicht | AR8 |
| E2 Leutnants | Leutnant-Content, Kampagnenzustand, Flucht in `apply`, Vorschau „flieht“, Skalierung in `createBattle`, Kopfgeld, Steckbrief | AR5 |
| E3 Weltkarte & Heimsuchungen | Weltkarte (flaches Bild, HTML), `advanceDay`, Heimsuchungs-Generator, Anker je Karte, Deckel | AR6, AR7, AR12, AR13 |
| E4 Kampagne, Entscheidungen, Supports | Kampagnen-Graph je Akt, `storyCount`, `choose`, Haltung, Chronik, Epilog-Mosaik, 25 Paare, Staffel-Zusammenfassung | AR3, AR4, AR10, AR20 |
| E5 Fortschritt & Wirtschaft | Stufendeckel, Verbluten, Glutfunke, Neustart-Commands und Klassik-Regeln, Kampagnen-Sim | AR16, AR18 |
| E6 Heimat | `rooms.yaml`, Raum-Commands, Lager- und Burg-Szene | AR11, AR12 |
| E7 Chibi-Stil & Audio | Tripo-Figuren im Asset-Cache, Jahreszeit/Tageszeit-Presets, Stimmen-Pakete je Sprache | AR12, AR15 |
| E8–E10 Content je Akt | Akt-Paket mit Karten, Ankern, Szenen, Leutnants, Flags; `released`-Freigabe, ID-Sperrliste | AR15, AR19, AR23 |

Hinweis für die Story-Planung: Die E1-Story „Spielstände migrieren“ entfällt (AR17); stattdessen erkennt E0 PoC-Stände und bietet den Export an.

## 10. Leistung

- **Brett:** Maßnahmen aus D17 bleiben (GPU-Skinning, Thin Instances, FPS-Deckel 60/30, Schattenkarte je Stufe). Große Schlachten: Figuren-Budget nach Art Direction §4.6, Animationen ≤ 0,5 MB je Figur, Landschafts-Requisiten auf „Niedrig“ begrenzt.
- **Burg:** gleiche Qualitätsstufen; nur die aktive Szene lebt (AR12). Die Weltkarte ist ein Bild und braucht keine Stufen.
- **KI:** im Worker (AR14), Budget 300 ms je Gegnereinheit, `pnpm bench:ai` in CI.
- **Laden:** Kaltstart lädt nur `core`; Content als JSON-Chunk statt YAML-Parsing zur Laufzeit (wie heute).
- **Speichern:** Auto-Save asynchron; Journal append-only; keine Kopie des ganzen Journals in Spielständen.
- **Messung:** FPS-Overlay im Dev-Build (`?debug`), Playwright-Lauf über die Gegnerphase der größten Schlacht mit Zeichenaufrufen und Frame-Zeiten; echte Geräte manuell je Akt-Release.
- **Große Karten (Story 15.11):** `PERF_LARGE=1 pnpm perf` misst die Entwürfe 1-6 und 1-8 (30 × 40, Truppe des Akts voll aufgestellt, alle Gegner rücken vor), die Referenzschlacht, 1-6 in der Übersicht und die Burg (alle Räume Stufe 3), je Gegnerzüge einzeln und gemeinsam; Tabelle `test-results/perf/large-<gerät>.md`. Gegner, die nur laufen, ziehen in der Wiedergabe gleichzeitig (`render/board/march.ts`, reine Darstellung, Replays unverändert); die Kamera gleitet dabei, ohne die Zoomstufe zu wechseln (Herauszoomen verdoppelte die Zeichenaufrufe). Die Kosten einer Karte wachsen mit der sichtbaren Fläche: auf 30 × 40 und in der Übersicht reicht der Stand von 7.8 nicht für 30 FPS bei 4× (Messwerte Story 15.11).
- **Akt 2 (Story 11.26):** Der Perf-Build (`--mode perf`, `.env.perf`, nie ausgeliefert) enthält das unveröffentlichte Paket `act2`; `PERF_LARGE_MAPS=m2_4_brandschneise,m2_8_kronfeld` misst die Inhaltskarten an ihrem Knoten mit der Truppe, die bis dahin beigetreten ist, `tools/phase-state.ts m2_8 --lost` speichert die längste Phase auch für Akt 2. Ein Geländewechsel, der keinen Block ändert (Feuer fängt oder brennt aus, Asche), malt nur die Splat-Karte neu und setzt die Requisiten neu (`sameBlocks`, `TerrainView.repaint`; zeigt kein Feld etwas anderes, etwa ein Wald, der zu brennen beginnt, bleibt beides); Flammen und Lichter bleiben, solange dieselben Felder brennen. Nur Höhen, Klippen, Wasser, Verbindungen und Stege bauen das ganze Gelände neu. Messwerte in Story 11.26.

## 11. Sicherheit und Datenschutz

- Kein Server, kein Konto, keine Telemetrie. Spielstände bleiben lokal; Fehlerberichte teilt nur der Spieler selbst.
- Importe sind untrusted: Größenlimit, Zod, Prüfsumme (Integrität, kein Schutz), keine dynamische Code-Ausführung.
- Content stammt nur aus dem eigenen Build; Pakete werden nur vom selben Ursprung geladen.

## 12. Auslieferung und Betrieb

- GitHub Pages über `.github/workflows/pages.yml` wie heute; CI (`ci.yml`) zusätzlich mit `pnpm bench:ai`, Golden-Replays und Paket-Budgets.
- **Akt-Release:** Paket in `content/packs.yaml` auf `released: true`, `pnpm content:lock`, Save-Migration falls nötig, Merge per Pull Request, Spieler bekommen die Update-Abfrage.
- Capacitor nach V1: Pakete gebündelt, Speicher über dasselbe IndexedDB-Modul.

## 13. Entwicklungsumgebung

### 13.1 Voraussetzungen

Node ≥ 22, pnpm 10 (`packageManager`), Git LFS (`git lfs pull` vor Art-Arbeit), Python mit Pillow und numpy für `pnpm art:build`, Blender für `tools/art/blender_*.py`, Chromium für Playwright.

### 13.2 KI-Werkzeuge (MCP)

Babylon.js hat keinen Engine-MCP wie Godot oder Unity; die Prüfung läuft über Tests, `pnpm sim` und Playwright. Im Einsatz bleiben: Blender-MCP (Modelle, Requisiten), ElevenLabs-MCP bzw. `tools/audio/elevenlabs.py` (Musik, SFX, Stimmen), Claude in Chrome für ChatGPT-Bilder und Tripo (Bild-zu-3D, Web).

### 13.3 Befehle

```bash
pnpm install --frozen-lockfile
pnpm dev                       # Entwicklung
pnpm lint && pnpm test && pnpm content:check && pnpm build
pnpm sim m1_2 --runs 50        # Balancing einer Mission
pnpm sim --campaign act1       # verketteter Akt (neu, Story 6.8)
pnpm bench:ai                  # KI-Budget (neu, Story 2.8)
pnpm content:lock              # IDs nach Release sperren (neu, Story 7.4)
```

## 14. Architecture Decision Records

**ADR-1 Kampagne als Commands (AR2).** *Kontext:* Die Kampagne läuft 30–35 Stunden über mehrere Releases, mit Entscheidungen, Tagespaketen und Wirtschaft. *Entscheidung:* eigenes Command-Log mit validate/apply/Events. *Folgen:* Umbau von `camp.ts`; dafür verkettete Simulation, Fehlerberichte mit vollständigem Verlauf und gleiche Testmuster wie im Kampf.

**ADR-2 Tag als Eingabe (AR6).** *Kontext:* Heimsuchungen hängen am Kalender, der Kern darf keine Uhr lesen. *Entscheidung:* App rechnet die Tagesnummer (04:00 Ortszeit) und schickt `advanceDay`; der Kern zählt nur vorwärts und deckelt den Stau. *Folgen:* reproduzierbar, testbar, Uhrmanipulation bringt höchstens 3 Pakete.

**ADR-3 Akt-Pakete (AR15).** *Kontext:* 15-MB-Ziel, offline spielbar, Akt für Akt veröffentlicht. *Entscheidung:* Pakete `core`, `act1–3`, Stimmen je Sprache; Hintergrund-Download in eigene Caches. *Folgen:* eigener Paket-Manager und Vite-Plugin; Content-Ordner wird umgebaut.

**ADR-4 Speicherformat 2 (AR16–AR18).** *Kontext:* GDD-Regeln je Tod-Modus, mehrere Kampagnen, langer Übertrag. *Entscheidung:* Kampagnen-Store, Auto + 3 Snapshots (nicht Klassik), Journal getrennt, PoC-Schnitt, Klassik als Ehrensystem. *Folgen:* klare Regeln ohne Scheinsicherheit; PoC-Tester beginnen neu.

**ADR-5 KI im Worker (AR14).** *Kontext:* Große Schlachten mit ~40 Einheiten auf Mittelklasse-Handys. *Entscheidung:* Gegnerphase von Anfang an im Worker, gegen die Empfehlung „bei Bedarf“. *Folgen:* etwas Infrastruktur in E0; die UI bleibt in der Gegnerphase immer flüssig; Replays bleiben identisch, weil der Worker denselben Kern ausführt.

**ADR-6 Szenen mit deutschem Text (AR9).** *Kontext:* ~4 000 Boxen je Sprache, Schreib-Pipeline mit Haiku-Subagenten, Sprecherketten wegen Permadeath. *Entscheidung:* DE in der Szene, Schlüssel automatisch, EN je Akt. *Folgen:* Autoren sehen Kontext und Text zusammen; die Regel „Text in Locale-Dateien“ gilt weiter für UI.

## 15. Validierung

### 15.1 Abdeckung GDD und Narrative

| Anforderung | Abgedeckt durch |
|---|---|
| Rollenklassen, Klassen-Aktionen, Profi-Wege | AR8, §5.7 |
| Leutnants: Flucht, Groll, Skalierung, Kopfgeld, Signatur | AR5, §5.5 |
| Weltkarte, Regionen im Nebel (Orts-Aufsätze mit Varianten später optional) | AR12, AR13, §5.12 |
| Tageswechsel, Stau 3, max. 6 offen, Uhr nur vorwärts | AR6, §5.6 |
| Heimsuchungs-Varianten, Belohnung, Deckel | AR7, §5.6 |
| Freie Reihenfolge, feste erste Mission und Finale, Akt 3 linear | AR4, §5.4 |
| Gestaffelte Regeln nach Missionszahl | §5.4 |
| Entscheidungen mit Folgen, Haltung, Chronik, Epilog-Mosaik | AR3, AR10, §5.8, §5.9 |
| Ersatzsprecher, Gedenkzeilen, `requires { flags, alive, stance }` | AR9, §5.8 |
| Supports 25 Paare, S nur Kernpaare | §5.9 (Bedingung `support`), E4 |
| Heimat mit 11 Räumen, 3 Stufen, ≤ 2 Taps | AR11, §5.10 |
| Stufendeckel, Glutfunke, Verbluten, Übungsplatz, Lektionen | §5.11 |
| Speicherregeln je Tod-Modus, Neustart setzt Tode zurück | AR16, AR18, §5.15 |
| Spielstand über Akt-Releases und in Staffel 2 | AR19, AR20, §5.15, §5.16 |
| 60 FPS, < 5 s, < 30 MB, offline, Qualitätsstufen | AR14, AR15, §10 |
| Reproduzierbarkeit inkl. Affixe, Brand, Heimsuchungen | AR2, AR6, §6.4 |
| Nemesis-Patent: keine prozedurale Erzeugung | AR5 |

### 15.2 Prüfergebnis

- Entscheidungen widersprechen sich nicht: Worker (AR14) und Kampagnen-Journal (AR2) nutzen denselben reinen Kern; Pakete (AR15) und Spielstände (AR16) sind über `contentVersion` und die Paketprüfung beim Laden verbunden.
- Alle Systeme aus §2.1 haben einen Ort in §7 und ein Epic in §9.
- Muster mit Beispiel für: Kampagnen-Command, Bedingung/Wirkung, Szene, Anker, Worker-Protokoll, Tagesnummer.
- Keine Platzhalter; Startwerte (Paket-Budgets, Box-Länge, Logpuffer) sind als solche markiert und gehören zur Abnahme in E0.

## 16. Offene Punkte

- **O5/GA26 Lizenzen:** geklärt seit 2026-10-24 (`concept/23-art-direction/licensing.md`); KI-Assets nur nach dessen Auflagen §6.
- **O4 Name und Marke:** Namensrecherche und Markenanmeldung vor Beginn der Capacitor-Arbeit (Produktinhaber 2026-11-07, `licensing.md` A8).
- **Nemesis-Patent:** rechtliche Prüfung vor einer Veröffentlichung (GDD); die Architektur hält sich an die Leitplanken.
- **Paket-Budgets:** Startwerte; nach dem Bau von Akt 1 messen und hier nachtragen.
- **Kamerawinkel (D2):** weiter im Playtest.
- **Animationsgröße der Tripo-Figuren:** Ziel ≤ 0,5 MB (Art Direction §4.6), beeinflusst die Paket-Budgets.
