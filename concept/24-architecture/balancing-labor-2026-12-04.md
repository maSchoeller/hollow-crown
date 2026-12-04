# Balancing-Labor – Architektur, Bedienung, Stand 2026-12-04

Setzt das [Testlabor](testlabor-2026-11-07.md) fort (dort S1/S2: `pnpm sim`, `--set`, `sim:diff`). Das Balancing-Labor ist ein reines **Entwicklerwerkzeug**: es beantwortet „Ist Mission X auf Schwierigkeit Y für Spielertyp Z im Ziel?“ auf einen Blick und lässt sich ebenso kopflos von einem Agenten bedienen.

## Kurzfassung

- Ein Experiment ist eine Matrix aus **Mission × Schwierigkeit × Spielertyp × Armee**; jede Zelle wird n-mal mit aufeinanderfolgenden Seeds gespielt. Ergebnis: JSON unter `.sim/lab/`, lesbar im Browser (`/lab.html` am Dev-Server) und im Terminal (`pnpm balance`).
- Die Ampel misst den **Durchschnittsspieler** (Profil `average`: Standard-Kampf-KI, mäßige Heimat-Nutzung). Anfänger und Optimierer stehen daneben, färben die Ampel aber nicht.
- Das Labor schreibt nie Inhaltsdateien. Wo ein Ergebnis in `balance.yaml` gehört, zeigt die Oberfläche die `--set`-Zeilen zum Kopieren.
- Zustand der Abstimmung: Werkzeug fertig, **Feinabstimmung der frühen Missionen offen** (Abschnitt „Ausgangsbefund“). Reihenfolge laut Produktinhaber: erst die Sim-KI realistischer machen, dann den Anfang abstimmen.

## 1. Architektur

| Schicht | Ort | Aufgabe |
|---|---|---|
| Spur im Kern | `src/core/ai/autoplay.ts` (optionaler Trace) | Autoplay protokolliert auf Wunsch Frames mit KI-Gründen; ungetraced bleibt bit-identisch zu `pnpm sim` |
| Vertrag | `src/lab/` | Reine, browser-taugliche Typen und Rechenfunktionen: `balanceTypes.ts` (JSON-Vertrag), `balanceSpecTypes.ts`/`balanceSpec.ts` (Spec, Zellen-Expansion), `balanceStats.ts` (Wilson-Intervall), `balanceDiff.ts`, `balanceOverrides.ts`, `balancePower.ts`, `recordRead.ts` (deutsches Protokoll), `whyAggregate.ts`, `balanceApi.ts` (Drahtformat der Dev-API) |
| Engine und CLI | `tools/balance/` | Worker-Pool (Kerne − 1), Armee-Aufbau (`army.ts`), Spielschleife (`play.ts`), Lauf/Cache/Store (`run.ts`, `store.ts`), `record.ts`, `why.ts`, `enemy.ts`, Presets (`presets/`), Einstieg `cli.ts` |
| Dev-API | `tools/balance/vitePlugin.ts` | Nur `apply: 'serve'`; beantwortet `/__lab/api/*`, startet die CLI als Kindprozess **ohne Shell** (Argument-Array, Spec als Temp-Datei unter `.sim/lab/specs/`), ein Job zugleich mit Warteschlange, Fortschritt aus den `--progress`-JSON-Zeilen. Eingaben werden validiert (Ids `/^[\w.-]+$/`, Knoten/Profile/Schwierigkeiten gegen den Inhalt, Zahlen begrenzt) |
| Oberfläche | `src/devtools/lab/` | Preact-App, Seite `lab.html` im Projektstamm (nicht im Build-Input, nichts in `dist` oder im PWA-Precache). Diagramme als handgeschriebenes SVG (`charts/`), Texte in `text.ts` bzw. je Ansicht (kein Locale-File), eigenes CSS |
| Ablage | `.sim/lab/` (git-ignoriert) | `experiments/<id>.json` + `experiments/index.json`, `cache/<cellKey>.json` (+ `snap-<hash>.json` für Kampagnen-Armeen), `records/<cellKey>-<seed>.json`, `specs/` |

**Schichtregel** (ESLint): `src/devtools` darf `preact`, `src/lab` und nur Typen aus `src/core` importieren, nicht `src/app`, `src/render`, `src/persistence` oder Pakete; nichts im Spiel darf `src/devtools` importieren.

**Cache und Hashes.** Der Zellenschlüssel (`cellKey`) ist ein Hash aus Inhalt (`contentHash`, alle `content/`-Dateien vor Overrides), Engine (`engineHash`: `src/core`, `src/content`, `tools/sim*`, `tools/balance`), Overrides, Zellen-Spec ohne Label, Seed und Läufe. Unveränderte Zellen kommen aus dem Cache (`--no-cache` erzwingt Rechnen). Weicht der Hash eines gespeicherten Experiments vom heutigen ab, gilt es in der Oberfläche als **veraltet** (Hinweis, kein Fehler).

## 2. Der Datenvertrag in Kürze

Maßgeblich ist `src/lab/balanceTypes.ts`; hier nur die Einstiegspunkte.

- `ExperimentResult`: Kopf (Spec, Hashes, Zeitstempel) und `cells: CellResult[]`.
- `CellResult`: `CellStats` (Siegquote mit Wilson-Intervall, Runden-Perzentile, Niedergestreckte, Nebenziele), `CellVerdict` (`status`: `ok` / `tooHard` / `tooEasy` / `noData`, plus `reasons`), `CellArmy` (tatsächliche Stufen/Größe), `CellEnemy` (Aufstellung, Leistung) und je Lauf eine `RunRow`.
- `ExperimentIndexEntry`: Zeile für Listen (`pnpm balance list --json`, `index.json`).
- `ProgressLine`: `{type:'progress', done, total, cellsDone, cellsTotal, cell, phase}`, letzte Zeile `{type:'result', …}`.
- `BattleRecord`: `RecordMap`, `RecordUnit`, `Frame[]` (deutsches Protokoll, KI-Gründe, Einheiten-Schnappschüsse), `RecordSummary`, `RecordLoss`; `battle` darin ist replay-tauglich.

Das Ampelurteil nutzt die Korridore aus `content/core/balance.yaml` (`simulation.corridors`: Sieg-Mindestquote, Spanne der Niedergestreckten je Schwierigkeit); die Korridore stehen im Vertrag, nie im Code der Oberfläche. Bei kleiner Stichprobe überlappt das Intervall den Korridor-Rand, dann steht „unsicher“ statt „im Ziel“.

## 3. Armeemodell und Overrides

Jede Zelle legt fest, mit welcher Truppe der Spieler die Karte betritt (`ArmySource`, `src/lab/balanceSpecTypes.ts`):

| Art | Bedeutung | Wofür |
|---|---|---|
| `chain` | Armee aus den vorigen Karten in Folge (Seed-Kette), ohne Heimat-Heuristik; `chainDifficulty` wählt die Kettenstufe | schnell, aber ab Mission 2 fallen viele Läufe vorher aus (kleine Stichprobe) |
| `fresh` | frische Ausgangstruppe der Karte | feste Eingangslage ohne Ausfälle |
| `synthetic` | alle bis dahin Beigetretenen auf Stufe `level` (Zahl oder `expectedOffset` zur erwarteten Stufe, „E+1“), optional Schmiedestufen, Beförderung, `patch`-Operationen | Stufen-Kurve und A/B-Vergleiche mit kontrollierter Truppe |
| `campaign` | echte Armee eines simulierten Spielers des Profils vor dem Knoten (Kampagnen-Sim mit Heimat-Heuristik) | Realitätsnah, am teuersten |

**Overrides** (`--set`, im Spec `overrides:`) ändern Inhalte nur für den Lauf: `datei#pfad=wert` mit `=` (setzen) oder `+=` (addieren). Ohne `datei#` gilt `core/balance`.
Beispiele: `core/balance#experience.killBase=38`, `acts/act1/maps/m1_1#units[id=h9].level=2`, `core/classes#soldier.base.hp+=3`. Mit `--set` bekommt das Experiment die Id `<id>.s<hash>`. Die A/B-Ansicht erzeugt solche Zeilen aus Reglern („Stellschrauben“) und zeigt sie zum Kopieren; sie schreibt nichts nach `balance.yaml`.

## 4. Die Ansichten (`/lab.html`)

Hash-Routing, jede Ansicht und Auswahl hat eine URL (z. B. `#/protokoll/<experiment>/<cellKey>/<seed>`).

1. **Übersicht** (Startseite): Ampel-Heatmap, Siegquote je Mission und Schwierigkeit für den Durchschnittsspieler; Klick auf eine Kachel öffnet die Missionsdetails (Zelle, Gegner, Läufe, „Warum verloren?“).
2. **Stufen-Kurve**: Siegquote über Armee-Stufe relativ zur erwarteten (E−2 … E+3) mit Korridor und Wilson-Whiskern.
3. **Strategien**: Anfänger, Durchschnitt, Optimierer, vorsichtig/aggressiv nebeneinander je Mission. Nur der Durchschnitt färbt die Ampel.
4. **Stellschrauben A/B**: Regler (z. B. `levelCurve`, `armySize`, Wert-Overrides), Basis gegen Variante auf denselben Seeds, Differenz je Zelle, Override-Zeilen zum Kopieren.
5. **Protokolle**: 2D-Raster-Betrachter eines Laufs (Runde für Runde, deutsches Protokoll, KI-Gründe, Verlust-Marken), kein 3D-Brett.
6. **Kampagne**: Sieg, Niedergestreckte und Armee-Stufe über die Missionen einer Akt-Kampagne.

Zustände sind gestaltet: leer, lädt, läuft (Fortschrittsbalken mit Zellenname), veraltet, Fehler. Jede Zahl trägt Einheit und Bezeichnung; jede Farbe hat ein Wort („im Ziel“, „zu schwer“, „zu leicht“, „unsicher“, „keine Daten“). Kleine Stichproben zeigen immer das Intervall. Tooltips erklären Korridor, Niedergestreckte, Armee-Stufe, E+1. Gedacht für breite Bildschirme, nutzbar ab 1280 px; kein Mobil-Layout.

## 5. Kopflos benutzen (Agent)

Alle Verben: `pnpm balance run | list | diff | enemy | record | why`; Optionen im Kopf von `tools/balance/cli.ts`. Ein Lauf zugleich (Pool nutzt Kerne − 1).

**Beispiel A – Wirkt eine Änderung?**

```
pnpm balance run overview --runs 40                       # Baseline, schreibt .sim/lab/experiments/overview.json
pnpm balance run overview --runs 40 --set core/balance#experience.killBase=38
pnpm balance list                                         # Id der Variante: overview.s<hash>
pnpm balance diff overview overview.s<hash>               # gepaart, gleiche Seeds, Zelle für Zelle
```

Lesen: Zellen mit geändertem Urteil und Differenz der Siegquote samt Intervall; liegt die Differenz im Rauschen, mehr `--runs`. Gleichnamiger Lauf mit anderer Spec wird nur mit `--force` oder `--name`/`--out` überschrieben.

**Beispiel B – Warum scheitert m1_1 auf normal?**

```
pnpm balance enemy m1_1 --difficulty normal               # Aufstellung, Stufen, Wellen, Schwierigkeits-Tags
pnpm balance run level-sweep --node m1_1 --runs 30       # Siegquote über E-2..E+3 mit synthetischer Armee
pnpm balance why overview --cell <index|label> --limit 20
pnpm balance record overview --cell <index|label> --lost --print --turns 1-4
```

(`<index|label>` aus der Tabelle des Laufs, z. B. die Zelle m1_1/normal/Durchschnittsspieler.) `why` zeichnet die verlorenen Läufe auf und fasst zusammen, wer fiel, in welcher Runde, durch wen und welche Einheiten schwach waren; `record --print` liefert das deutsche Protokoll (`--unit id` filtert). `record` muss die gespeicherte Zeile exakt reproduzieren, sonst bricht es mit der Abweichung ab (Hinweis auf geänderten Inhalt oder Engine).

Presets (`tools/balance/presets/`): `early`, `overview`, `level-sweep`, `profiles`, `act1`. Spec-Format und `--progress`: siehe Kopf von `tools/balance/cli.ts` und `src/lab/balanceSpecTypes.ts`.

## 6. Entscheidungen des Produktinhabers (2026-12-04)

Auch im [Entscheidungslog](decision-log.md) eingetragen.

- **Maßstab:** Die Ampel misst das Referenzprofil `average` („Durchschnittsspieler“: Standard-Kampf-KI, mäßige Heimat-Nutzung). Anfänger und Optimierer werden gezeigt, färben die Ampel nicht.
- **Navigation:** Übersicht (Startseite, Klick auf Kachel öffnet Missionsdetails), Stufen-Kurve, Strategien, Stellschrauben A/B, Protokolle, Kampagne.
- **Protokoll:** 2D-Raster, vorerst kein 3D-Brett.
- **Reihenfolge:** Nach der Oberfläche zuerst die Simulations-KI realistischer machen (Heilung, Zauber, Fokusfeuer, Nebenziele als zuschaltbare Strategien), danach den frühen Spielabschnitt abstimmen.

## 7. Ausgangsbefund (Messung 2026-12-04, Befund, keine Entscheidung)

Gemessen mit `pnpm sim` (Karten-Sim, Standard-Profil, 40 Läufe, Normalmodus; Kampagnen-Sim je 20 Läufe). Die Abstimmung selbst ist offen.

- **m1_1 ist der Engpass.** Normal, ohne Heimatphase: **57 %** Sieg (Korridor-Minimum 75 %), mit optimaler Heimat in der Kampagnen-Sim **90 %**. Rhen fällt in 17 von 40 Läufen (jede Niederlage ist Rhens Fall, `mustSurvive`).
- **Dauer:** m1_1 normal 15 Runden (Median), easy 6; Cautious bis 28 (p90), hard 22.
- **Schwierigkeit doppelt:** Normal bringt in Akt 1 **+1 Gegnerstufe** (`enemyLevelBonus [1,3]`) **und** zusätzliche Einheiten samt zweiter Welle (4 Einsatzplätze gegen 14 Gegner); Hard hat +0 Stufen, aber +15 % Werte. Normal ist damit auf der Karte effektiv schwerer als der Name nahelegt.
- **Hard m1_1: 0 %** (Karten-Sim); ab m1_2 erreicht in der Karten-Sim niemand mehr die Karte.
- **Spielertypen:** m1_1 normal Novice 50 %, Cautious 18 %; Prolog hard 63 %, Rhen fällt 15-mal.
- **Sim überschätzt den Menschen:** Ab m1_3 liegt die simulierte Armee **1,1 bis 1,8 Stufen über** der erwarteten (Optimierer +2,2 bis +2,6); die 100 %-Siegquoten ab m1_3 sind keine Erfahrung eines normalen Spielers.
- **Kumuliert** (normal, Karten-Kette ohne Heimat): nur 48 % kommen ohne Wiederholung durch Prolog bis m1_4.

## 8. Grenzen und offene Punkte

Aus den Stufenberichten und dem Fundament:

- **Spielermodell zu einfach:** Die simulierte KI nutzt keine Heilstäbe/Zauber/Klassenaktionen, kein Fokusfeuer und verfolgt keine Nebenziele (Autoplay-Verhalten laut Testlabor M2). Das ist der nächste Schritt (siehe §6).
- Keine **Gegner-Entscheidungsspur** und keine **Trefferchance** in den Protokollzeilen.
- **Power-Systeme nicht patchbar** per Override: offene Heimsuchungen, Gedenksteine, Chronikseiten, Relikt-Stufen.
- `enemyAffixes` ist tote Daten (wirkt in der Sim nicht).
- **Hard erbt Gegner-KI-Flags** (`aiDangerAware`, `aiFinishDowned`) auch für die Spieler-KI.
- **Kampagnen-Ansicht:** Der Vertrag hat kein Goldfeld in `CellResult`/`CellArmy`; die Ansicht weist per Fußnote darauf hin. Die Kampagnen-Stufe ist der Mittelwert der stärksten Einheiten, nicht je Einheit. Der Modus „alle Missionen gepoolt“ in Strategien hat kein Urteil, nur je Mission.
- **Paarung bei A/B:** Hat eine Variante eine andere Armee als die Basis, paaren nur die ausdrücklich gesetzten Zellenlabels. Liegt auf einem Pfad ein Basis-Override und ein Stellschrauben-Override, gewinnt die Variante (ihre Zeilen stehen zuletzt).
- **Nicht im Browser durchgespielt:** der Armee-Bereich mit Patch-Feld und die Regler `levelCurve`/`armySize` (nur die Armee-Transformation ist unit-getestet, kein ArmyPatch-Lauf), Play/Pause, Geschwindigkeit und die Leertaste im Protokoll-Betrachter, Klick auf Verlust-Marken, „Warum verloren?“ nur für Novice. `record`/`why`/`enemy` sind über die Dev-API nicht Ende-zu-Ende geprüft; der Dialog „Neuer Lauf“ wurde nicht aus dem Browser abgeschickt (POST nur mit `curl`).
- **Bestandsdaten veraltet:** `early`, `revA/B/C`, `b2-smoke`, `mini` und frühe Stufen-Läufe haben einen anderen Inhalts-Hash und wurden nicht neu gerechnet; Übersicht-Läufe mit nur 12 Läufen je Zelle zeigen viele „unsicher“. Für m1_3 gibt es keinen Stufen-Lauf.
- Keine Bildschirmfotos der Stufen im Ablageordner (nur Inline-Ansicht).
- Last-Flake: `tests/unit/sim-tools.test.ts` (Worker-Determinismus, allein ~8 s) schlug einmal unter Volllast fehl, allein und beim Wiederholen grün.
