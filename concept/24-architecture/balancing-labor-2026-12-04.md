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
| Oberfläche | `src/devtools/lab/` | Preact-App, Seite `lab.html` im Projektstamm (nicht im Build-Input, nichts in `dist` oder im PWA-Precache). Ordner `shell/` (Layout, Router), `ui/` (gemeinsame Bausteine), `model/` (reine, getestete Funktionen: Zustandsregel, Antwortsatz, Befunde, Routen), `views/<lage\|ursache\|versuch\|kampf\|laeufe>/` mit CSS je Komponente, `strings/<ansicht>.ts` für alle Texte (kein Locale-File) |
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

**Versuche je Mission der Kampagnen-Armee (`attempts`, `--attempts n`).** Die Kampagnen-Sim wiederholt eine verlorene Mission bis zu 4-mal mit frischem Würfelglück und bricht den Lauf ab, wenn alle Versuche scheitern. Bei Schwer (etwa 50 % Siege je Mission) kommen so nur 20 von 40 Läufen bei m1_8 an, und es sind die stärkeren Armeen: späte Zellen wirken zu leicht (m1_8: 90 %). Mit `army: { kind: campaign, profile: $player, attempts: 12 }` im Spec oder `pnpm balance run <spec> --attempts 12` (setzt es für alle Kampagnen-Armeen) wiederholt die Sim bis zu 12-mal (0,5¹² unter 1 zu 1000), sodass praktisch jeder Seed an jedem Knoten mit der Armee eines Spielers ankommt, der bis zum Sieg weiterspielt. Der Standard 4 wird nie gespeichert: Zellschlüssel, Schnappschuss-Cache und Beschriftung bestehender Läufe bleiben gültig; nur ein anderer Wert ändert Zellschlüssel und Schnappschuss-Datei, die Beschriftung bekommt `(t12)`, die Oberfläche sagt „Kampagnen-Armee, bis zu 12 Versuche je Mission“, `pnpm balance list` hängt „[campaign: up to 12 tries per mission]“ an. **Was die Zahlen messen:** `winRate` einer Zelle ist immer der **erste Versuch am Knoten** mit der ankommenden Armee (jeder Lauf spielt den Knoten genau einmal ab dem Schnappschuss vor ihm; die Wiederholungen der Kampagne entscheiden nur, mit welcher Armee ein Seed ankommt). Das Ziel „45 bis 70 % Siege“ meint diesen ersten Versuch. `arrived`/`n` zeigt, wie viele Seeds ankamen.

**Heimsuchungen der Kampagnen-Armee (`haunts`, `--haunts`).** Das Profil `average` legt `home.haunts: 0.6` fest (es spielt etwa 60 % der Heimsuchungen auf der Heimkarte), aber die Kampagnen-Armee des Labors spielte sie bisher nie (`takeSnapshots` gab `haunts` nicht an `simulateCampaign` weiter), jede Lab-Armee ist also schwächer als der Spieler des Profils. Mit `army: { kind: campaign, profile: $player, haunts: true }` im Spec oder `pnpm balance run <spec> --haunts` (alle Kampagnen-Armeen) spielt die Sim nach jeder gewonnenen Mission die offenen Heimsuchungen, wie das Profil es sagt. **Standard aus**, damit sich nichts verschiebt, was bisher gemessen wurde; ob es Standard wird, entscheidet der Produktinhaber. Aus ist nie Teil von Zellschlüssel, Schnappschuss-Schlüssel oder Beschriftung (`haunts: false` wird verworfen); an ändert beide Schlüssel, die Beschriftung bekommt `(h)` (zusammen mit Versuchen `(t12,h)`), die Oberfläche sagt „Kampagnen-Armee, spielt die Heimsuchungen“, `pnpm balance list` hängt „[campaign: plays haunts]“ an.

**Overrides** (`--set`, im Spec `overrides:`) ändern Inhalte nur für den Lauf: `datei#pfad=wert` mit `=` (setzen) oder `+=` (addieren). Ohne `datei#` gilt `core/balance`.
Beispiele: `core/balance#experience.killBase=38`, `acts/act1/maps/m1_1#units[id=h9].level=2`, `core/classes#soldier.base.hp+=3`. Mit `--set` bekommt das Experiment die Id `<id>.s<hash>`. Die A/B-Ansicht erzeugt solche Zeilen aus Reglern („Stellschrauben“) und zeigt sie zum Kopieren; sie schreibt nichts nach `balance.yaml`.

## 4. Die Oberfläche (`/lab.html`, neu gestaltet 2026-12-05)

Richtung „Lagebild plus Befunde“: Das Labor antwortet zuerst und zeigt Einzelheiten nur auf Wunsch. Aufbau: Seitenleiste mit fünf Ansichten (Lage, Ursache, Versuch, Kampf, Läufe) und Statusanzeige unten (aktuell, veraltet, läuft mit Fortschritt; öffnet Läufe), Werkzeugleiste (Regler der Ansicht, Hilfe mit Glossar, „Lauf starten“), Inhalt und einklappbarer Inspektor rechts. Jede Auswahl steht im URL-Hash (Ansicht, Lauf, Mission, Schwierigkeit, Spielertyp, Seed); alte Hash-Routen leiten um. Das Erscheinungsbild folgt dem System (hell/dunkel), es gibt keinen Schalter.

**Drei Ebenen.** (1) Überblick: ein Zeichen und eine Zahl je Zelle, ein Antwortsatz je Bildschirm. (2) Prüfen: Inspektor oder Kopf mit höchstens vier Kennzahlen und dem Grund in einem Satz. (3) Untersuchen: Verteilungen, Tabellen, Protokolle, Intervalle, immer hinter einem Klick.

**Zustandswörter und Zeichen** (Farbe stets mit Form): passt (grüner Kreis mit Haken), zu leicht (gelbe Raute), zu schwer (rotes Dreieck), unsicher (Umriss der Form, zu der die Zelle neigt; nur wenn der Wert außerhalb des Korridors liegt, sein Intervall aber hineinreicht), kaum erreicht und keine Daten (graues Strich-Zeichen). Ein kleiner neutraler Punkt markiert hohen Verschleiß (viele Niedergestreckte oder Tote trotz passender Siegquote). Das Wort steht in Tooltip, Inspektor und Befunden.

| Ansicht | Inhalt | Wohin die alten Fähigkeiten gezogen sind |
|---|---|---|
| Lage | Antwortzeile, bis zu vier Befunde nach Schwere, Matrix Mission × Schwierigkeit; Umschalter Matrix/Kampagne und Spielertyp | Ampel-Übersicht, Strategien-Vergleich (Leiste und Inspektor „Spielertypen“, „Nachbarn“), Kampagnen-Trend (Modus Kampagne) |
| Ursache | Kopf mit Satz und vier Kennzahlen, verlorene Kämpfe, geschlossene Zeilen „Wer fällt und wann“, Runden, Nebenziele, Stufen-Kurve, Armee und Gegner, Alle Läufe, Alle Zahlen | Missionsdetails, „Warum verloren?“, Stufen-Kurve, Nebenziele, Intervalle |
| Versuch | Liste der Änderungen (Gegnerstärke, Regeln, Armee, Einheiten), Messen auf denselben Seeds, Vorher/Nachher-Matrix, „Änderung kopieren“, „Als Lauf speichern“ | Stellschrauben A/B |
| Kampf | 2D-Raster, Rundenleiste mit Abspielen, Protokoll, Einheit und KI-Grund im Inspektor; Auswahl für Mission, Schwierigkeit, Spielertyp, Lauf | Protokolle |
| Läufe | Liste der Messungen (aktuell, veraltet mit „Neu rechnen“, läuft mit „Abbrechen“), Blatt „Lauf starten“ mit Vorlagen und eigenem Umfang | Start, Abbruch, Fortschritt, Wechsel zwischen Läufen, Veraltet-Hinweis |

Bedienung per Tastatur: Pfeile in der Matrix, Enter öffnet Ursache, Esc löscht die Auswahl bzw. kehrt aus Kampf zurück. Bedienelemente haben mindestens 44 px Trefferfläche und sichtbaren Fokus; Bewegung entfällt bei „reduzierte Bewegung“. Gedacht für breite Bildschirme, kein Mobil-Layout. Schwellen des Werkzeugs (Zahl der Befunde, ab wann Verschleiß „hoch“ ist) sind benannte Konstanten in `model/constants.ts`; die Korridore kommen aus den Urteilsdaten des Experiments.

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

- **Spielermodell:** Heilstäbe, Zauber, Klassenaktionen, Fokusfeuer, Gefahr nach Schaden, Gelände und Nebenziele sind als Regler da (§9). Was weiter fehlt, steht in §9.3.
- Keine **Gegner-Entscheidungsspur** und keine **Trefferchance** in den Protokollzeilen.
- **Power-Systeme nicht patchbar** per Override: offene Heimsuchungen, Gedenksteine, Chronikseiten, Relikt-Stufen.
- `enemyAffixes` ist tote Daten (wirkt in der Sim nicht).
- **Hard erbt Gegner-KI-Flags** (`aiDangerAware`, `aiFinishDowned`) auch für die Spieler-KI, sofern ein Profil sie nicht festlegt: `average` und `optimizer` legen sie fest (§9.2); `standard`, `cautious`, `aggressive`, `collector`, `novice` erben weiter.
- **Kampagnen-Ansicht:** Der Vertrag hat kein Goldfeld in `CellResult`/`CellArmy`; die Ansicht weist per Fußnote darauf hin. Die Kampagnen-Stufe ist der Mittelwert der stärksten Einheiten, nicht je Einheit. Der Modus „alle Missionen gepoolt“ in Strategien hat kein Urteil, nur je Mission.
- **Paarung bei A/B:** Hat eine Variante eine andere Armee als die Basis, paaren nur die ausdrücklich gesetzten Zellenlabels. Liegt auf einem Pfad ein Basis-Override und ein Stellschrauben-Override, gewinnt die Variante (ihre Zeilen stehen zuletzt).
- **Nicht im Browser durchgespielt:** der Armee-Bereich mit Patch-Feld und die Regler `levelCurve`/`armySize` (nur die Armee-Transformation ist unit-getestet, kein ArmyPatch-Lauf), Play/Pause, Geschwindigkeit und die Leertaste im Protokoll-Betrachter, Klick auf Verlust-Marken, „Warum verloren?“ nur für Novice. `record`/`why`/`enemy` sind über die Dev-API nicht Ende-zu-Ende geprüft; der Dialog „Neuer Lauf“ wurde nicht aus dem Browser abgeschickt (POST nur mit `curl`).
- **Bestandsdaten veraltet:** `early`, `revA/B/C`, `b2-smoke`, `mini` und frühe Stufen-Läufe haben einen anderen Inhalts-Hash und wurden nicht neu gerechnet; Übersicht-Läufe mit nur 12 Läufen je Zelle zeigen viele „unsicher“. Für m1_3 gibt es keinen Stufen-Lauf.
- Keine Bildschirmfotos der Stufen im Ablageordner (nur Inline-Ansicht).
- Last-Flake: `tests/unit/sim-tools.test.ts` (Worker-Determinismus, allein ~8 s) schlug einmal unter Volllast fehl, allein und beim Wiederholen grün.

## 9. Der simulierte Spieler (KI-Realismus, 2026-12-04)

Entwurf und Regler-Vertrag: Arbeitsnotiz zum Entwurf (Scratchpad der Sitzung); Code in `src/core/ai/autoplay.ts` (Verteiler `autoCommand`) und den Modulen `autoSupport.ts`, `autoTactics.ts`, `autoSide.ts`, gemeinsame Typen in `autoCtx.ts`. Alle Regler stehen aus = die bisherige KI (bitgleich, bewacht vom Golden-Test, `pnpm ai:golden`; der Teil `frozen` läuft in `pnpm test`).

### 9.1 Regler (`SimBattleStyle`, Zahlen in `simulation.player` der `balance.yaml`)

| Regler | Wirkung | Standard |
|---|---|---|
| `finishDowned`, `dangerAware` | Umgang mit Niedergestreckten und Zusatzabzug für bedrohte Felder, ohne Wahl gilt die Schwierigkeit | erben |
| `staves`, `staffHealBelow` | Stab heilt Gefährten unter der Schwelle (%) | aus, 70 |
| `spells` | Elementaristen wirken Feuer auf Gruppen | aus |
| `aim` | Schützen zielen aus dem Stand | aus |
| `support` | Sammeln, Befehl, Anfeuern | aus |
| `hitAndRun` | Nachsetzen auf ein sichereres Feld | aus |
| `items` | Bomben bei sicherem Kill, Heilsalbe | aus |
| `allyHeal` | Heiltrank per Tausch an verletzten Nachbarn | aus |
| `focusFire` | 0..1, Phasenplan (Reihenfolge, gemeinsames Ziel) | 0 |
| `dangerModel` | `count` (Zahl der Gegner) oder `damage` (erwarteter Schaden, tödliche Summe für Lord) | count |
| `terrain` | 0..1, Gelände und enge Stellen beim Ziehen | 0 |
| `sideObjectives` | steuert Nebenziele je Art an, gibt verlorene auf | aus |
| `guardWard` | 0..2, bewacht Figuren, deren Tod den Kampf verliert; Stufen 0,5 erschlagen/schwächen, 1 plus Posten, 1,5 plus Besetzen, 2 weitere Reichweite (siehe unten) | 0 |

**`guardWard` (Runde 4, 2026-12-06; Produktinhaber-Entscheidung „Simulation verbessern“).** Bewacht die Figuren, deren Tod den Kampf verliert: den Schützling eines Verteidigungsziels, jede Nicht-Spieler-Figur in einer `unit_dies`-Niederlage, den Geleiteten und einen offenen `protect_npc`-Auftrag. Lord und Avatar (`mustSurvive`) und Spielerfiguren in `unit_dies` zählen nicht dazu (eigene Vorsicht; m1_5 bleibt unberührt). Drei Reaktionen, nur als Planpunkte oder als Einschränkung der Zielfelder, nie als neuer Befehl (Modul `src/core/ai/autoGuard.ts`, Zahlen `simulation.player.guard`): (1) **Erschlagen** (ab 0,5): reichen die Figuren, die einen Gegner am Schützling erreichen, zusammen für seinen Tod (höchstens `reach.average.attackers` = 2, Optimierer 4), bekommt jeder Beteiligte `killBonus` auf diesen Angriff, die Wartelinie des Verteidigungsziels gilt für ihn nicht, Besorgungen entfallen; sonst gibt es `weakenBonus` für Treffer auf ihn. (2) **Besetzen** (ab 1,5): die freien Felder, von denen der Gegner den Schützling treffen kann (höchstens `reach.*.block` = 3, Optimierer 6), werden alle besetzt oder keines. (3) **Posten** (ab 1): wer das Feld hält, von dem aus ein Gegner den Schützling träfe, der ihn jetzt nicht erreicht, bleibt darauf (Trank, Besorgung, Kundschafter, Nachsetzen: alles von dort; ein Angriff, der das Feld verlässt, kostet `leaveCost`, außer er gilt genau dem Gegner, den das Feld fernhielt; ein Ring aus mehr Haltern als `reach.*.block` wird nicht gehalten). Ein Posten wird gegenprobiert: ohne die Figur vom Brett stünde ein Gegner auf dem Feld (ein besetztes Feld steht nie in den Bedrohungsfeldern, ein Test auf dem Brett, wie es ist, fände nichts). Die Gegenprobe läuft auf Kopien des Zustands. Information wie ein Spieler: Stellungen, TP, Waffen, Gelände, Reichweite der Gegner, die er sieht (keine Schatten, kein Nebel); `ai.target` eines Gegners liest die Wache nie, `ai.profile` nur für das sichtbare Stillstehen (`hold`/`guard`). Stufen: `average` 1,5, `optimizer` 2, `novice` 0 (offen für den Produktinhaber: 0,5 wäre „erschlagen und schwächen, aber nicht besetzen“), die Anker 0. Die Stufen 1 und 1,5 liegen getrennt, weil Posten allein auf 1-2 Schwer die Siegquote drückten (Probe 2026-12-06), solange ein Posten nicht für Angriffe auf den Gegner frei war, den sein Feld fernhält. Protokoll: Marken `guard:kill`, `guard:weaken`, `guard:block`, `guard:post`.

Jede Entscheidung steht im Protokoll mit Grund (Spurarten `staff`, `cast`, `aim`, `rally`, `command`, `cheer`, `pursue`, `give`, `item`, `phase`, `side` und Marken für Fokus, Gelände, Schadensgefahr, Nebenziel).

### 9.2 Profile

`standard`, `cautious`, `aggressive`, `collector`: unverändert (Anker). `average-plain` („Durchschnitt ohne neue Fähigkeiten“): der alte Durchschnittsspieler, Vergleichsbasis. `average` (Referenz): Stäbe, Zauber, Zielen, Unterstützung, Nachsetzen, Gegenstände, Trank weitergeben, Nebenziele an; Fokus 0,5; Gelände 0,5; Gefahr nach Schaden; `finishDowned: fallback`, `dangerAware: false` fest, spielt also auf jeder Schwierigkeit gleich (Hards Zusatzvorsicht entfällt für ihn). `novice`: wie bisher plus Stäbe und Trank weitergeben. `optimizer`: alles an, Fokus 1, Gelände 1, Niedergestreckte bevorzugt. Alle neuen Zahlen sind `[ASSUMPTION] 2026-12-04, kalibrieren`. Die alte Wirkung bleibt über `{profile, style: {alle neuen Regler aus, finishDowned/dangerAware leer}}` reproduzierbar.

### 9.3 Was weiter fehlt

Sicht durch den Nebel (einzige Ausnahme zur Regel „gleiche Information“); Wahl der Einsatztruppe und der Ausrüstung (Heimat-Heuristik); Stehlen, Entschärfen, Tross (die Waffe für einen Angriff wählt sie selbst aus dem Getragenen); Wasser-, Wind-, Erdzauber; `kill_with` ohne Karte ungeprüft; bis zu 4 Versuche je Mission in der Kampagnen-Sim (macht sie leichter als für Menschen). Ob Korridore, Goldkurve und `levelTolerance` neu geeicht werden, ist offen (der stärkere `average` verschiebt Siegquoten nach oben; nichts davon wurde hier geändert).

### 9.4 Messung: was ist welche Fähigkeit wert (Preset `abilities`)

**Grenzen der Messung (Prüfung 2026-12-04, noch nicht behoben):** (1) In der Armee vom Prolog bis m1_3 trägt niemand einen Heilstab oder wirkt Zauber (Liora stößt nach m1_3 dazu); „ohne-unterstuetzung“ misst nur Befehlen, Rufen und gelegentliches Zielen, nicht Stäbe und Zauber. (2) `terrain` ist nur ein Gleichstand-Entscheider und bewegt kaum etwas; `focusFire` half auf m1_1 und schadete auf m1_2. Die Tabelle ist kein Wert je Fähigkeit. (3) Der Wechsel auf den neuen `average` kippt vor allem auf Schwer die Urteile, hauptsächlich durch die Entkopplung von den Schwierigkeits-Schaltern (`dangerAware` aus, `finishDowned` fallback), nicht durch die Fähigkeiten; das Preset hat dafür jetzt die Spalte Schwer und die Variante „ohne-entkopplung“. (4) Auf den Akt-1-Karten besucht der Standard-Spieler Dörfer ohnehin; `sideObjectives` ändert dort wenig und wirkt erst, wo die Wache am Schutzbefohlenen den Besuch sperrt (Test in `ai-side.test.ts`).

`pnpm balance run abilities --runs 16`: normal, alle Spieler mit derselben Kampagnen-Armee (die des `average`), Seeds 1..16. **16 Läufe sind Rauschen** (ein Lauf = 6 Prozentpunkte); die Tabelle zeigt, dass die Fähigkeiten laufen, kein Urteil über ihren Wert. Für Urteile `--runs 40` oder mehr.

| Mission | Spieler | Sieg % | Niedergestreckte je Lauf | Lord gefallen % |
|---|---|---|---|---|
| prologue | average-plain | 100 | 0,00 | 0 |
| prologue | average | 94 | 0,13 | 6 |
| m1_1 | average-plain | 88 | 0,25 | 13 |
| m1_1 | average | 88 | 0,75 | 13 |
| m1_2 | average-plain | 100 | 1,31 | 0 |
| m1_2 | average | 88 | 1,06 | 13 |
| m1_3 | average-plain | 100 | 0,63 | 0 |
| m1_3 | average | 100 | 0,81 | 0 |

Ablation m1_1 (Durchschnitt = 88 % / 0,75 / 13 %): ohne Unterstützung 75 / 0,75 / 25; ohne Schwerpunktfeuer 75 / 0,56 / 25; ohne Schadensgefahr 81 / 0,75 / 13; ohne Gelände 100 / 0,56 / 0; ohne Nebenziele 88 / 0,69 / 13. Befund: kein Unterschied außerhalb des Rauschens; der neue `average` gewinnt auf diesen Missionen nicht mehr als der alte, fällt aber häufiger (mehr Niedergestreckte auf m1_1, Fokusfeuer riskiert mehr). Vor jeder Wertabstimmung `focusBonus` und die Gefahrgewichte in `simulation.player` eichen.
