---
title: "Hollow Crown – Game Design Document (Staffel 1)"
game_type: turn-based-tactics (sekundär: rpg)
platforms: Handy-Browser im Hochformat (PWA), PC-Browser, später Capacitor
status: final
created: 2026-10-23
updated: 2026-10-31
source: concept/20-game-brief/brief.md
decisions: concept/21-gdd/decision-log.md
supersedes: Spielmechanik in concept/01-decisions.md (G*, U*, O1, O2, D3/D11/D18) sowie concept/02-core-loop.md, 04 §4, 07
---

# Hollow Crown – Game Design Document (Staffel 1)

> Das GDD ist die Quelle der Wahrheit für die Spielmechanik von Staffel 1. Herleitungen stehen in `decision-log.md`, übernommene Proof-of-Concept-Regeln mit Herkunft in `extract-01-decisions.md`, die Epic-Aufteilung in `epics.md`. Alle Zahlen sind Startwerte für das Balancing per Simulation. Kürzel wie G4 oder U14 verweisen auf `concept/01-decisions.md`.

## Executive Summary

### Kernkonzept

Hollow Crown ist ein rundenbasiertes Taktik-RPG fürs Handy im Hochformat. Der Spieler führt die Söldnertruppe **Aschenbanner** durch Staffel 1: drei Akte, 25 Story-Missionen, 10 Nebenquests und täglich wechselnde **Heimsuchungen**, in denen benannte Leutnants auf bekannte Karten zurückkehren. Zwischen den Missionen ist die **Heimat-Burg** das Zuhause der Truppe. Jede Figur kann dauerhaft fallen.

- **Kernfantasie:** *Führe eine Truppe liebenswerter Außenseiter durch einen Krieg, der nicht ihrer ist, und bring so viele wie möglich heim.*
- **Gefühl danach:** Stolz auf die eigene Familie, Wehmut über die Gefallenen, Neugier, was hinter der hohlen Krone steckt.
- **Ton:** warm-ernst, ähnlich wie bei Ghibli. Freundliche Bilder, ernste Themen (Opfer, Macht, Schuld), viel Herz und Humor in der Truppe.
- **Welt:** Valmora, der gebrochene Drachenpakt, die hohle Krone und die Frage, wer König Aldric IV. getötet hat. Die Ausarbeitung liefert die Narrative-Etappe.

### Zielgruppe

Primär Fans von Fire Emblem, Advance Wars und Triangle Strategy (20–45 Jahre), die auf dem Handy 10–30 Minuten am Stück spielen und Gacha-Mechaniken leid sind. Sekundär Spieler von Battle Brothers, Wartales und Darkest Dungeon, denen der grimmige Stil zu schwer ist. Taktikspiele im Hochformat sind kaum besetzt.

### Alleinstellungsmerkmale

1. Story-Taktik mit echter Ausrüstungstiefe, gebaut fürs Hochformat.
2. **Rollenklassen:** Die Klasse bestimmt, wie sich eine Figur auf der Karte verhält; Waffe, Element und die meisten Skills bestimmt die Ausrüstung.
3. **Leutnants, die nie sterben:** Sie fliehen bei 0 TP, tragen Groll gegen ihren Vertreiber und suchen täglich bekannte Karten heim.
4. Eine Heimat-Burg, die mit der Truppe wächst, und eine Gedächtnishalle für die Gefallenen.

## Goals and Context

### Projektziele

- Eine runde erste Staffel (30–35 Stunden auf Normal), Akt für Akt veröffentlicht; Akt 1 ist der MVP.
- MVP-Kernhypothese: *Found Family, Permadeath und wiederkehrende Feinde erzeugen Bindung, und die freundliche Optik trägt den ernsten Ton.*
- Leidenschaftsprojekt eines Solo-Entwicklers mit KI-Unterstützung; keine Monetarisierung in V1.

### Hintergrund

Der Proof of Concept (Prolog, Kap. 1–2) hat Kampfgefühl und Bedienung bestätigt. Seine Regeln bleiben die Basis (`extract-01-decisions.md`). Neu sind Kampagnenstruktur, Leutnants, Weltkarte, Burg, Rollenklassen und Entscheidungen. Siegel (→ Glutfunke) und Scharmützel (→ Heimsuchungen) sind abgelöst.

## Core Gameplay

### Säulen

| Säule | Was sie im Design entscheidet |
|---|---|
| **Jeder zählt** | Jeder Story-Gefährte hat Stimme, feste Support-Partner, Narben und eine Epilog-Kachel. Ein Tod hinterlässt sichtbare Spuren: Gedenkstein, leerer Platz in der Burg, Trauer beim Partner. Wiederbelebung gibt es nicht. Auch Söldner aus der Taverne bekommen einen Gedenkstein. |
| **Ausrüstung ist der Charakter** | Waffe, Element, Statuschance und die meisten Skills kommen aus der Ausrüstung. Die Klasse legt die Rolle fest: Bewegung, erlaubte Waffengruppen, eine Klassen-Aktion und das Wachstum. |
| **Lesbare Taktik** | Volle Information: exakte Kampfvorschau, Gefahrenzonen, fester Schaden, geglätteter Zufall. Flucht, Groll, Verbluten und Verstärkungen werden vorher angezeigt; einzige Ausnahme sind Hinterhalte auf Schwer. Eine Niederlage soll sich wie ein eigener Fehler anfühlen. |

**Randbedingung:** daumenfreundlich. Ein Zug ist mit einer Hand in höchstens 3 Taps je Einheit spielbar (wählen, Ziel, bestätigen); nach jeder Aktion wird gespeichert.

### Kernloop

1. **Mission** (10–45 Min.): Truppe aufstellen, auf der Diorama-Karte bewegen und angreifen, Ziele erfüllen, Leutnants vertreiben.
2. **Ergebnis:** EP, Beute, Kopfgeld; Gefallene und Narben werden sichtbar.
3. **Heimat** (Lager zu Beginn von Akt 1, Burg ab Mission 1-6): ausrüsten, aufwerten, Räume ausbauen, Gespräche führen, Gefallene ehren.
4. **Weltkarte:** nächste Story-Mission, Nebenquest oder Heimsuchung wählen.

### Rückverfolgung: Mechanik → Säule → Epic

| Mechanik | Dient | Epic |
|---|---|---|
| Rollenklassen, Klassen-Aktionen | Ausrüstung ist der Charakter, Lesbare Taktik | E1 |
| Leutnants (Flucht, Groll) | Lesbare Taktik (sichtbare Regel); Kernhypothese „wiederkehrende Feinde“; Jeder zählt (Groll trifft eine bestimmte Figur) | E2 |
| Weltkarte, Heimsuchungen | Kernloop (Rückkehr, Material und Beute für die Ausrüstung) | E3 |
| Entscheidungen, Epilog-Mosaik, Supports | Jeder zählt | E4 |
| Stufen, Glutfunke, Wirtschaft | Ausrüstung ist der Charakter; Jeder zählt (Wahl, wer aufsteigt) | E5 |
| Burg, Gedächtnishalle, Übungsplatz | Jeder zählt | E6 |
| Chibi-Stil, Audio, Teilvertonung | Ton der Kernfantasie | E7 |
| Story-, Nebenquest- und Leutnant-Inhalte | alle | E8–E10 |

### Sieg und Niederlage

- **Mission gewonnen:** Hauptziel erfüllt (siehe Missionsziele). Leutnants und Bosse mit Fluchtregel gelten als besiegt, sobald sie geflohen sind.
- **Mission verloren:** Avatar oder Lucan fällt auf 0 TP (auf Leicht und Normal erst beim zweiten tödlichen Treffer, siehe „Letztes Aufbäumen“); ein Schutzziel fällt (`defend`, `escort`, `protect_npc` als Pflicht); bei `defend` erreicht ein Gegner das Verteidigungsfeld; bei `treasure` läuft das Rundenlimit ab. `survive` gewinnt man durch Erreichen des Rundenlimits. **`defend` und `survive` enden vorzeitig mit dem Sieg**, sobald kein Gegner mehr auf dem Feld steht und keine Verstärkungswelle oder kein Spawn-Trigger mehr aussteht (leere Runden müssen nicht übersprungen werden); ein gefallenes Schutzziel verliert weiterhin zuerst.
- **Letztes Aufbäumen des Fürsten (Produktinhaber 2026-12-04):** Auf **Leicht und Normal** bleibt Avatar oder Lucan beim ersten tödlichen Treffer eines Kampfes mit 1 TP stehen, einmal je Kampf und Figur, gleich welche Quelle (Angriff, Gegenschlag, Zauber, Falle, Gelände, Brand). Der Schlagabtausch, in dem das geschieht, endet für ihn an dieser Stelle (kein zweiter Schlag, kein Rückstoß, keine Statuswirkung derselben Begegnung). Ein Banner „Rhen bäumt sich auf!“ mit der Zeile, dass der nächste Treffer die Niederlage bedeutet, die Einheitenkarte zeigt „Aufbäumen bereit/verbraucht“. Auf Leicht und Normal lassen die Gegner den Fürsten für den Rest der Gegnerphase in Ruhe, in der sein Aufbäumen ausgelöst wurde, damit die Warnung immer eine Spielerphase erreicht. Kampfvorschau, Gefahrenanzeige und Gegner-KI rechnen mit derselben Regel (kein Kill, der nicht möglich ist). **Schwer:** 0 TP = sofort Niederlage. Nur Figuren mit `mustSurvive` (die Fürsten); Schutzziele (`escort`, `defend`, `protect_npc`) und Heimsuchungen sind ausgenommen. Schalter `difficulty.<stufe>.lordLastStand` in `balance.yaml`.
- **Neustart:** setzt alles auf den Missionsbeginn bzw. Rundenbeginn zurück, auch Tode.

| Tod-Modus | Runde neu starten | Mission neu starten | Spielstände |
|---|---|---|---|
| Klassik | nein | nur nach Niederlage | 1 pro Kampagne; Export nur als Backup, Import überschreibt |
| Standard | ja | jederzeit | Auto-Save + 3 Plätze, Export/Import |
| Casual | ja | jederzeit | Auto-Save + 3 Plätze, Export/Import |

- **Mission verlassen** (Rückkehr zur Weltkarte, Kampf verworfen, Kampagne unverändert): in Standard und Casual jederzeit, in Klassik nur vor der ersten Aktion (Story 1.9).

- **Staffel:** endet mit dem Finale von Akt 3 und dem Epilog-Mosaik.

## Game Mechanics

### Primäre Mechaniken (übernommen)

Die Kampfregeln des Proof of Concept gelten unverändert; Formeln und alle Werte in `extract-01-decisions.md`:

- **Zug:** Phasen Spieler → Gegner → Dritte Partei; je Einheit Bewegung + 1 Aktion; Bewegung bis zur Aktion zurücknehmbar.
- **Treffer/Schaden/Krit:** Treffer = Hit + 2×SKL + ⌊LCK/2⌋ ± 20; Ausweichen = 2×AS + LCK + Gelände; die Trefferchance ist der Mittelwert aus 2 Würfen. Schaden = ⌊(Angriff × Eff + Dreieck ± 2 − DEF/RES) × Element⌋. Krit = Crit + ⌊SKL/2⌋ − LCK, ×3. Doppelangriff ab 4 AS Vorsprung.
- **Waffendreieck** Schwert > Axt > Lanze > Schwert (±20 Treffer, ±2 Schaden; Produktinhaber 2026-12-04, vorher ±15 und ±1: das Dreieck soll die Aufstellung spürbar lenken); **Effektivität** ×3 Mt.
- **Elemente** Feuer > Wind > Erde > Wasser > Feuer, Licht ↔ Dunkel (×1,2 / ×0,8), Element + Dreieck max. +40 %.
- **Status** (2 Runden): Brennen 10 % max. TP, Nass −3 SPD, Verlangsamt −1 MOV, Rückstoß 1 Feld.
- **Supports** C/B/A/S mit Nachbarbonus, Tandem ab B (50 %), Schutz ab A (20 %/30 %), Trauer −10 Treffer für 3 Missionen.
- **Tod-Modi:** Klassik sofort tot; Standard niedergestreckt → Bergen (Narbe) → sonst Tod; Casual Rückzug ohne Narbe. Avatar oder Lucan bei 0 TP = Niederlage (Leicht/Normal: erst nach dem Letzten Aufbäumen, s. „Sieg und Niederlage“).
- **Verbluten (Standard):** Niedergestreckte sterben nach **3 eigenen Phasen** ohne Bergen; jeder weitere Treffer tötet sofort; der Zähler ist sichtbar. Nach 2 Narben ist der nächste 0-TP-Fall tödlich.
- **Befehl** (Avatar) und **Sammelruf** (Lucan), je 1×/Karte.

### Leutnants

12 benannte, handgeschriebene Unterführer (4 pro Akt), jeder mit Porträt, Signaturwaffe, 3 Groll-Fähigkeiten und Groll-Zeilen.

| Regel | Wert |
|---|---|
| Kampf | wie normale Gegner |
| Bei 0 TP | **Flucht** statt Tod; verlässt die Karte; zählt für Ziele als besiegt; die Vorschau zeigt „flieht“ |
| Tod | nie; Leutnants kehren unbegrenzt wieder |
| Stufe | Durchschnitt der 6 stärksten Einheiten der Armee + Groll. Ausnahme Akt-2-Finale 2-8: fest P + 1 (Missionsstufe) auf allen Schwierigkeiten, ohne Groll-Aufschlag; Groll-Tier und Groll-Fähigkeiten gelten dort weiter (Karte `lieutenantLevel: position`, 2026-11-10) |
| Groll | 0–3; +1 je Vertreibung. Jede Groll-Stufe gibt +1 Ausrüstungs-Tier und schaltet eine der 3 Groll-Fähigkeiten frei. Entscheidungen können Groll um 1 senken |
| Groll-Ziel | die Einheit, die ihn zuletzt vertrieben hat; die KI gewichtet sie mit +20; beim Wiedersehen spricht er eine Groll-Zeile. Stirbt das Ziel, bleibt der Groll und richtet sich nach der nächsten Vertreibung neu aus; bis dahin eine Gedenk-Spottzeile |
| Kopfgeld | 200 × (Groll + 1) Gold + 1–2 Material des Akts `[ASSUMPTION]` |
| Signatur-Item | 10 % je Vertreibung, garantiert bei der 4. Vertreibung desselben Leutnants `[ASSUMPTION]` |
| Erste Begegnung | Akt 1, Story-Mission 2 |

Bosse der Story können dieselbe Fluchtregel haben; Wendungen wie ein Seitenwechsel sind Sache der Narrative.

### Rollenklassen

Die **Klasse ist eine Rolle**: Bewegungstyp, erlaubte Waffengruppen, eine Klassen-Aktion, Wachstumsprofil. Waffe, Element und Item-Skills kommen aus der Ausrüstung. Jede Klassen-Aktion ersetzt die Aktion des Zugs, außer Nachsetzen.

| Rolle | Bewegung (MOV) | Waffengruppen | Klassen-Aktion | Profi A / Profi B |
|---|---|---|---|---|
| **Vorkämpfer** | Gepanzert (4) | Lanze, Axt, Schild | **Halten** (passiv): Gegner, die ein Nachbarfeld betreten, beenden dort ihre Bewegung | Bollwerk (eigener Schutz 10 % für jeden Nachbarn, auch ohne Support; mit Support-Schutz zusammen höchstens 30 %) / Sturmbrecher (jeder Treffer mit Rückstoß 1 Feld) |
| **Plänkler** | Fuß (6) | Schwert, Dolch | **Nachsetzen** (passiv): nach dem Angriff Restbewegung nutzen | Klingentänzer (+15 Ausweichen, +10 Krit) / Duellant (Konter schlagen zuerst) |
| **Schütze** | Fuß (5) | Bogen | **Zielen:** ohne Bewegung angreifen → +1 Reichweite, +15 Treffer | Scharfschütze (Reichweite bis 4) / Waldläufer (Bogen + Schwert, Wald kostet 1) |
| **Elementarist** | Fuß (5) | Zauber | **Wirken:** Elementfeld der eigenen Zauberwaffe auf ein Feld in Reichweite, 2 Runden (Feuer → Brand, Wasser → löscht und macht Nass, Erde → Felswall, Wind → lichtet Nebel Radius 2) | Weiser (Wirken im Radius 1) / Hexer (Dunkel, Statuschance +20 %) |
| **Heiler** | Fuß (5) | Stab, Licht | **Fernbergen:** Niedergestreckte auf bis zu 2 Feldern Distanz bergen | Bischof (Heilen im Radius 1) / Kampfpriester (Stab, Licht, Axt; der Hammer ist eine Axt) |
| **Späher** | Fuß (6), Kletterer | Dolch, leichter Bogen | **Öffnen/Stehlen:** Türen und Truhen ohne Schlüssel; ein nicht ausgerüstetes Item eines Nachbarn stehlen; +2 Sicht im Nebel | Schatten (für Gegner unsichtbar, solange kein Gegner näher als 3 Felder steht, im Nebel immer; nach einem eigenen Angriff sichtbar bis zum Ende der nächsten Gegnerphase, Konter enthüllen nicht; die Gegner-KI plant Wege, als wäre sein Feld frei, ihre Bewegung endet davor) / Fallensteller (legt Fallen auf Nachbarfelder, max. 2 gleichzeitig, eine dritte ersetzt die älteste; für Gegner unsichtbar, bis Missionsende; nur Gegner lösen aus: Bewegung endet, 8 Schaden + Verlangsamt; nimmt eigene Fallen zurück) |
| **Spielmann** | Fuß (5) | Dolch, Laute | **Anfeuern:** ein Nachbar erhält bis Zugende +1 MOV und +10 Treffer | Barde (Radius 2, max. 2 Ziele) / Bannerträger (Aura Radius 1: Nachbarn ignorieren Trauer und erhalten +5 Ausweichen) |
| **Taktiker** (nur Avatar) | Fuß (5) | Schwert, Zauber | **Befehl** 1×/Karte | Großstratege (Befehl 2×/Karte) |
| **Hauptmann** (nur Lucan) | Fuß (5) | Schwert, Lanze | **Sammelruf** 1×/Karte | Bannerherr (Sammelruf Radius 3) |

- 20 Story-Gefährten, 2–3 je Rolle; sie unterscheiden sich über Wachstum, persönlichen Skill und Startausrüstung.
- PoC-Klassen werden umgemappt: Söldner/Held → Plänkler, Soldat/Ritter → Vorkämpfer, Kämpfer → Vorkämpfer oder Plänkler, Schütze → Schütze, Magier → Elementarist, Kleriker → Heiler. `[ASSUMPTION: Basiswerte und Wachstum je Rolle aus den PoC-Klassen abgeleitet]`
- **Profi-Wege:** Der Profi behält den Skill seiner Rolle; die Profi-Wirkung kommt als zweiter Skill dazu. Die Skills der Profiklassen aus dem Proof of Concept entfallen. Profis behalten den Bewegungstyp der Rolle, MOV = Rolle + 1, höchstens 6; die Vorkämpfer-Profis bleiben gepanzert mit MOV 5 `[ASSUMPTION]`. Auf dem Brett trägt jeder Profi-Weg ein eigenes Anhängeteil an der Figur der Rolle (16 Teile), es gilt für alle Figuren der Klasse.
- **Fallen-Set** (Werkstatt): Jede Figur legt damit eine Falle mit denselben Werten wie der Fallensteller, zusätzlich zu dessen 2 Fallen.
- Gegnerklassen (Bandit, Wolfsreiter zu Fuß, Ritter, Glut-Fanatiker, Drache, Monster) dürfen eigene Regeln haben.
- **Keine Flieger und keine Reiter in Staffel 1 (Log 2026-11-05):** Niemand fliegt oder reitet auf dem Brett, auch kein Gegner; Pferde gibt es nur als Kulisse. Rowena kämpft als Lanzenritterin zu Fuß, Brakka ist Ballistenmeisterin. Die Flieger-Regel und der Bewegungstyp `mounted` bleiben ungenutzt und getestet im Code für Staffel 2.
- Eine Kontrollzone hat nur der Vorkämpfer.

### Steuerung und Eingabe

Tippen zum Wählen mit Geistervorschau, Aktionsleiste unten; Bewegung bis zur Aktion zurücknehmbar; Pinch bzw. Mausrad wechseln 3 Zoomstufen; Langdruck zeigt Infos; Tippen auf einen Gegner bei gewählter Einheit öffnet die Vorschau. Maus am PC ist Pflicht. Details in der UX-Spezifikation (U5, U6, U20, D9, D10).

## Turn-Based Tactics Specific Design

### Raster und Bewegung

- Quadratisches Raster, 4 Richtungen, keine Diagonalen. Reichweiten werden in Feldschritten gezählt (Manhattan).
- **Höhe (Entscheidung 2026-11-04):** 3 Stufen (Feld; Wehrgang, Dach, Terrasse; Turm, Felsnase). Stufenwechsel nur über Rampe (alle), Treppe (ohne Reiter), Leiter (nur zu Fuß). Die Leiter lehnt an der Wand zwischen zwei Feldern (Entscheidung 2026-11-08): Das Feld davor bleibt gewöhnlicher Boden für alle, nur das Klettern über diese Kante ist auf Fuß beschränkt und kostet 1 Bewegung extra. Fernkampf von oben +1 Reichweite; Nahkampf nur auf gleicher Stufe oder bei 1 Stufe Unterschied an Rampe und Treppe. Flieger wechseln die Stufe frei; die Nahkampfregel gilt für keinen Kampf, an dem ein Flieger beteiligt ist, als Angreifer, Ziel oder beim Konter.
- **Straßen und Brücken (Produktinhaber 2026-11-21, Thema 7; Straße geändert 2026-12-04):** Straße, Brücken, Stege und Hängebrücken kosten seit 2026-12-04 für alle Bewegungsarten und beide Seiten **13/16 je Feld** (vorher kosteten Brücken und Stege ½; Produktinhaber 2026-12-04: Brücken zählen wie Straßen, einen Schritt Vorteil statt halber Kosten; die Einträge `bridge`, `boardwalk`, `footbridge`, `rope_bridge`, wer sie betreten darf, bleibt unverändert) (`content/core/terrain.yaml`, Eintrag `road`; 1 = kein Vorteil): Wer nur auf Straße zieht, kommt bei Bewegung 5 bis 8 genau ein Feld weiter als auf ebenem Boden, bei Bewegung 4 gleich weit, bis Bewegung 8 nie mehr als ein Feld (ab Bewegung 9 bis zu zwei, etwa mit Eilrolle, Flügelknappe oder Pegasusritter mit Bonus); eine Straße, die man nur streift, bringt nichts. Sechzehntel rechnen im Pfadcode exakt. Tor, Rampe und Treppe bleiben bei 1. Auf dem Brett stehen Straße und Brücken ohne Zahl als schnelles Feld (Streifen der Gelände-Linse; die Feldkarte schreibt ⅘), die Restanzeige „noch n“ rundet auf ganze oder halbe Punkte ab; ein Feld mit Kosten 1 braucht dann eine ganze Bewegung. Gegner nutzen die Straßen genauso; Karten, die dadurch aus dem Siegkorridor fallen (Sim 2026-11-21: Prolog, 1-2, 2-1, 2-8), werden über Weckrunden und Startpositionen nachgezogen.
- Durch Verbündete darf man hindurchziehen, aber nicht auf ihnen stehen bleiben. Gegner blockieren, auch niedergestreckte.
- Angriffe brauchen keine Sichtlinie. Im Nebel blockieren Mauern und geschlossene Türen die Sicht `[ASSUMPTION]`.

| Gelände | Fuß | Gepanzert | Beritten | Flieger | Monster |
|---|---|---|---|---|---|
| Brücke, Steg, Hängebrücke | 13/16 | 13/16 | 13/16 | 13/16 | 13/16 |
| Straße | 13/16 | 13/16 | 13/16 | 13/16 | 13/16 |
| Ebene, Asche, Gras | 1 | 1 | 1 | 1 | 1 |
| Wald, Sand | 2 | 3 | 3 | 1 | 2 |
| Seichtes Wasser | 3 | – | 4 | 1 | 2 |
| Berg | – (Kletterer 3) | – | – | 1 | 3 |
| Fluss, tiefes Wasser | – | – | – | 1 | – |
| Festung, Thron, Dorf, Tor | 1 | 1 | 1 | 1 | 1 |
| Mauer, geschlossene Tür, Felswall | – | – | – | – | – |
| Brennendes Feld | 2 | 2 | 2 | 1 | 2 |

### Einheitentypen und Klassen

Siehe **Rollenklassen**. Gegner pro Akt `[ASSUMPTION]`: Akt 1 Banditen, Wolfsreiter (zu Fuß mit Wolfsfell; Reittiere und Vierbeiner erst nach dem MVP), Söldner; Akt 2 Grenzheer der Eisenmark, Ritter der Lanze, Kaperfahrer, Ballisten (keine Flieger, keine Reiter); Akt 3 Glut-Orden, Untote in Ruinen, Drachen. Rund 10 Gegnertypen.

### Aktionsökonomie

- Je Einheit pro Spielerphase: Bewegung + 1 Aktion (Angriff, aktive Klassen-Aktion, Item, Ansprechen, Bergen, Interagieren, Warten).
- Freie Aktionen ohne Zugende: Tauschen 1×, Konvoi 1× (neben Lucan), Waffenwechsel unbegrenzt.
- Keine Gelegenheitsangriffe; einzige Bewegungssperre ist Halten des Vorkämpfers.
- Feste Phasenreihenfolge; kein Zeitlimit pro Zug. Haben alle Einheiten gehandelt, endet die Spielerphase automatisch.

### Gegner-KI

- Profile: aggressive, hold, guard, trigger, hunt, raider, flee, support, follow (zieht selbst zum Ausgang), follow_ally (Begleitfigur bei `escort`: folgt der nächsten eigenen Figur). Ziel-Wertung: Schaden + 50 × Kill-Chance − 0,5 × Konter, Heiler +10, niedrigste TP +5, Missionsziel +30, Groll-Ziel +20; auf Schwer −5 je Spieler-Einheit, die das Zielfeld bedroht (Vorsicht, `ai.dangerPerAttacker`); keine Verteilung.
- Zugreihenfolge zu Phasenbeginn: erst Kill-Chance, dann Distanz.
- Wartende Gegner (Profil `trigger`) wachen bei `defend` und `survive` nach der Hälfte der Missionsrunden (aufgerundet, `ai.sleeperWakePercent`) von selbst auf und nehmen ihr `then`-Profil an, auch wenn niemand in ihre Nähe kam; eine Einheit kann per `ai.wakeTurn` früher oder später aufwachen. Wer nur abwartet, gewinnt so nicht.
- Halten: Die Pfadsuche der KI kennt die Haltezonen und umgeht sie, wenn der Umweg höchstens 2 Felder länger ist; sonst läuft sie hinein.
- Gegnerische Elementaristen nutzen Wirken, wenn mindestens 2 Spieler-Einheiten im Brand-Ausbreitungsbereich stehen oder ein Felswall einen Spieler-Pfad zum Ziel sperrt.
- **Angriffe verteilen (Produktinhaber 2026-12-04, D5):** Auf Leicht und Normal (`difficulty.<stufe>.aiSpreadTargets`) bekommt ein Ziel, das in der laufenden Gegnerphase schon angegriffen wurde, in der Zielwertung der Gegner einen Abzug von `ai.spreadPenalty` je früherem Angriff (`[ASSUMPTION]`, kalibrieren; Stand 6). Kein Abzug bei sicherem Kill (Kill-Chance ≥ `ai.spreadSureKillPercent`, 100 %), bei Zielen mit ausdrücklichem Auftrag (Verteidigungs-/Geleitziel, Groll-Ziel eines Leutnants, Profil `hunt`, `ai.prefer`) und nie für den Spielerautomaten. Der Abzug ordnet Ziele nur neu, eine Gegnerfigur mit Angriffsmöglichkeit greift weiter an. Schwer bleibt beim Fokusfeuer. Der Abzug gilt nur für das Team `enemy`, nicht für dritte Parteien. Die Zahl der Angriffe führt `runAiPhase` je Phase selbst (Phase wird in einem Zug aufgelöst, nichts im Spielstand, Replay-sicher).
- Niedergestreckte angreifen: Leicht und Normal nie (Normal seit Produktinhaber 2026-12-04, vorher „nur wenn kein anderes Ziel“), Schwer bevorzugt.
- Verstärkungen werden eine Runde vorher angekündigt; Hinterhalte nur auf Schwer.

### Positionierung und Taktik

- Supports belohnen Paare in Formation (Nachbarbonus, Tandem, Schutz).
- Gelände: Wald +1 DEF/+20 Ausweichen, Berg +2/+30, Festung +2–3/+20–30 und 20 % Heilung pro Runde; Flieger ohne Geländebonus.
- Engstellen: Halten, Felswall, Türen, Hebel.
- Nebel des Krieges auf einzelnen Karten: Sicht 3, Schütze/Späher +2, Flieger +1.

### Gelände und Umwelteffekte

- Interaktive Objekte: Tür, Tor, Truhe, Hebel, Balliste, Dorf (Gegner können es zerstören). Ein geschlossenes Tor sperrt und öffnet über Hebel, Schlüssel oder Auslöser. Mauern stürzen nur per Ereignis ein.
- **Balliste:** Mt 12 + STR des Bedieners, Treffer 70, Reichweite 3–6 (Story 11.27, Runde 2; vorher 3–10), kein Gegenangriff, Schüsse unbegrenzt. Bedienen kann jede Fuß- oder gepanzerte Figur auf einem Nachbarfeld, kein Flieger. Keine Effektivität gegen Flieger. Die Gegner-KI bedient sie nur mit dem Profil `hold` oder wenn ein Gegner schon daneben steht.
- Elementeffekte: Brand 2 Runden, 5 Schaden beim Betreten, Ausbreitung 25 % pro Runde auf brennbare Nachbarfelder; Löschen; Felswall 2 Runden; Wind lichtet Nebel (Radius 2). Die Ausbreitung ist reproduzierbar.
- Jahreszeit pro Akt verändert nur die Optik.

### Kampagnenstruktur

| | Akt 1 „Asche“ | Akt 2 „Glut“ | Akt 3 „Krone“ |
|---|---|---|---|
| Story-Missionen | Prolog + 8 | 8 | 8 (inkl. Finale) |
| Große Schlachten (~15 Einheiten) | – | 1 (Akt-Finale) | 2 (Vorbereitung aufs Finale, Finale) |
| Nebenquests | 3 | 3 | 4 |
| Leutnants | 4 | 4 | 4 |
| Entscheidungen | 4 | 4 | 4 |
| Heimat | Lager; ab 1-6 Burg auf Stufe 1 mit Gedächtnishalle | Burg mit Ausbau | Burg mit Ausbau |
| Einsatzplätze | 5–7 | 7–9 | 9–12 (große Schlachten 15) |
| Stufendeckel | 10 | 20 | 20 |
| Release | MVP | 2. Release | 3. Release |

- **Reihenfolge:** Die erste Mission jedes Akts ist fest. Danach sind 2–3 Story-Missionen gleichzeitig wählbar; das Akt-Finale öffnet sich, wenn alle anderen Story-Missionen des Akts gespielt sind. Ausnahmen: In Akt 1 folgen nach der freien Mitte (1-2 bis 1-5) Eroberung der Paktwacht, das Gewölbe und das Finale fest aufeinander (1-6 → 1-7 → 1-8); in Akt 2 gilt die Folge 2-1 → (2-2 ∥ 2-3) → 2-4 → (2-5 ∥ 2-6) → 2-7 → 2-8, die Paare sind in beliebiger Reihenfolge spielbar (Missionsliste, Epic 11); in Akt 3 folgen nach den drei frei wählbaren Missionen Krönung, Drachenangriff, der Weg ins Gebirge und das Finale (3-5 bis 3-8, siehe `concept/22-narrative/narrative.md`).
- **Missionsgrößen (Log 2026-11-01):** etwa ⅓ kleine Karten (bis etwa 16×20, 6–8 eigene Einheiten), etwa ½ mittlere bis groß-mittlere (um 20×25, 8–12), der Rest große Schlachten (30×40 bis 40×30, 10–15 eigene Einheiten, 30–45 Min.); Gegner zwei- bis dreimal so viele wie eigene Einheiten, dafür schwächer.
- **Missionsziele:** rout, boss (Leutnant oder Boss vertreiben), reach, seize (nur Lucan), defend, survive, escape, **escort** (NPC zum Ausgang bringen; mit dem Profil `follow_ally` bleibt er bei der nächsten eigenen Figur), **treasure** (Truhen vor Rundenlimit bergen). Ein Ziel kann in eine zweite Phase wechseln: Im Akt-2-Finale gilt erst `survive`, danach öffnet sich eine Fluchtzone (`escape`). Eine Flucht verlangt bis zu `min` Figuren, aber nie mehr, als noch hinauskönnen (draußen, handlungsfähig auf dem Brett, Niedergestreckte, solange jemand sie tragen kann): Eine volle Truppe bringt im Finale 6 Figuren hinaus, eine kleinere gewinnt mit allen, die noch entkommen können (Produktinhaber 2026-11-21). 1–3 Nebenziele (visit_villages, no_downs, turn_limit, kill_with, recruit, open_chests, protect_npc).

### Missionszustände

| Knoten | Gesperrt | Verfügbar | Abgeschlossen | Verfällt |
|---|---|---|---|---|
| Story-Mission | bis Akt erreicht bzw. Vorgänger gespielt | wählbar auf der Weltkarte | nicht wiederholbar; Karte kehrt als Heimsuchung zurück, außer die Karte trägt `noHaunts` (Prolog verlassen, 1-6 Heimat, 1-7 eingestürzt; Log 2026-11-06) | nie |
| Nebenquest | bis Auslöser (Entscheidung, Gefährte, Story-Fortschritt) | offen über alle Akte | nicht wiederholbar | nie; stirbt der Auslöser, Gedenk-Variante der Szene; wurde der Gefährte nie angeworben, öffnet die Quest trotzdem (Ersatzzeilen ohne ihn); nur „gegangen“ schließt sie |
| Heimsuchung | bis zur ersten Leutnant-Begegnung | bis zu 6 offen | verschwindet | älteste wird verdrängt, wenn eine 7. entsteht |

## RPG Specific Design

### Figurensystem

- **Werte:** TP, STR, MAG, SKL, SPD, LCK, DEF, RES, MOV, Tragkraft.
- **Stufen:** 1–20 je Klassenstufe. Der EP-Bedarf je Stufe wächst mit der **effektiven Stufe** (`levelCurve` in `balance.yaml`): 70 / 80 / 90 / 100 EP für die ersten vier Stufen (Produktinhaber 2026-12-04: die ersten Aufstiege kommen schneller, vorher 100 je Stufe), 110 EP ab Stufe 5, dann steigend bis 220 bei Stufe 14, 470 bei Stufe 20 und 760 ab effektiver Stufe 25; Beförderte zahlen also nach ihrer effektiven Stufe weiter, die Beförderung ist kein billiger Neustart (Produktinhaber 2026-11-21, vorher 100 EP je Stufe). In Akt 1 Deckel bei Stufe 10; EP darüber verfallen. Nach Akt 1 offen bis 20.
- **EP:** Kampf 11 + Δ (1–30), Besiegen/Vertreiben 34 ohne Stufenabschlag, dafür +6 je Stufe, die der Gegner über der Figur steht (10–100; bis 2026-11-07 30 + 3Δ, Story 15.10; Zuschlag seit 2026-11-21: EP werden nie gekürzt, stärkere Gegner lohnen mehr), Boss oder Leutnant +20, Heilen 12 + 3 je Zusatzziel, Bergen/Ansprechen 10; Profiklasse zählt 15 Stufen höher (effektive Stufe).
- **Erwartete effektive Armee-Stufe** (Durchschnitt der 6 stärksten) `[ASSUMPTION, per Simulation]`:

| Akt | Story-Mission 1 → letzte |
|---|---|
| Akt 1 | 1 → 9 (Finale 10) |
| Akt 2 | 11 → 20 (erste Aufstiege ab Mission 2) |
| Akt 3 | 21 → 28 |

Die Kurve verteilt sich auf 9 / 8 / 8 Story-Missionen; die Feinkalibrierung übernimmt die verkettete Simulation (Story 6.8).

- **Wachstum:** Wachstumsraten mit Glättung (Ist ≤ Erwartung − 1,0 → garantiert +1; Ist ≥ Erwartung + 1,5 → 0; mindestens 1 Wert pro Level-up).
- **Aufstieg:** ab Stufe 10 mit einem **Glutfunken** in der Akademie (ab Akt 2); Wahl Profi A oder B; Stufe wird 1, Loadout 4 → 5. Avatar und Lucan steigen genauso mit einem Glutfunken auf. Der Glutfunke ersetzt das Siegel des Proof of Concept.
- **Skills:** persönlicher Skill + Klassen-Skills + Item-Skills. Item-Skills werden durch Tragen gemeistert: FP +1 je Kampfsequenz, +5 bei Missionsende; Meisterung nach Seltenheit 20/30/40/60 FP (Gewöhnlich/Selten/Episch/Legendär) `[ASSUMPTION]`.
- **Narben:** sechs Narben mit dauerhaftem Malus (`extract-01-decisions.md`); der Heiler entfernt sie.

### Inventar und Ausrüstung

- Paperdoll: Haupthand, Nebenhand, Kopf, Körper, 2 Accessoires, Beutel 3 (ohne Gewicht); kein Verschleiß. Die Waffengruppen der Rolle begrenzen, was eine Figur führen darf.
- Gewicht: Tragkraft = STR + Bewegungstyp-Bonus (Fuß 4, Gepanzert 8, Beritten 6, Flieger 2, Monster 10); Überlast senkt AS 1:1, ab 5 −1 MOV, ab 10 −2 MOV.
- Seltenheit Gewöhnlich/Selten/Episch/Legendär/Relikt mit 0/1/2/fest/fest Affixen und 1/2/2/2/1 Rune-Slots; Sets mit Bonus ab 2 bzw. 4 Teilen. Signaturen sind legendäre Unikate mit Besitzer-Effekt; drei Relikte (eins je Akt) erwachen mit der Story. Katalog, Waffengruppen und Unikate in `items.md`.
- Runen I–III (Element, Status 30 %/50 %, Geländeeffekt); höchstens 1 Element-Rune je Item, sonst nimmt jeder Runenplatz jede Rune (auch die einzige Fassung einer gewöhnlichen Waffe darf eine Hilfs-Rune tragen); Körperrüstung nimmt nur Element-Runen und setzt damit die Affinität (Produktinhaber 2026-11-21).
- **Schild-Runen (Produktinhaber 2026-11-21, Thema 7):** Jeder Schild hat 1 Runenplatz, nur für Element-Runen (Feuer, Wasser, Erde, Wind). Die Rune schützt gegen ihr Element und bringt keine Schwäche (anders als die Affinität der Körperrüstung). Stufe I: Schaden dieses Elements ×0,8. Stufe II: dazu immun gegen dessen Zustand (Brennen, Nass, Verlangsamt, Rückstoß). Stufe III: dazu immun gegen dessen Geländewirkung (Feuer: Brandfeld kostet keinen Schaden; bei den übrigen Elementen heute wie II). Tragen Schild und Körper dasselbe Element, gilt der bessere Faktor, nicht beide.
- **Waffen-Chronik (Produktinhaber 2026-11-21, Thema 7):** Jede Waffe zählt ihre Kills, der letzte Schlag zählt (auch beim Konter); ein vertriebener Leutnant zählt als Kill. Die Chronik hängt an der einzelnen Waffe und wandert mit ihr. Beim 10. Kill bekommt die Waffe einen Beinamen aus dem Namen der führenden Figur und einem Wort je Waffengruppe („Brennas Kerbe“, Wortliste in den Locales). Vertreibt oder fällt sie einen Leutnant, bekommt sie sofort einen Beinamen nach ihm („Haskbrecher“), wenn sie noch keinen hat. Ein Beiname bleibt, auch wenn die Waffe weitergegeben wird. Keine Spielwerte. Sim 2026-11-21: rund 6 Beinamen je Durchgang in Akt 1, der erste meist in 1-4 bis 1-6.
- Aufwerten +1…+5 (Waffe je +1 Mt/+3 Treffer, Rüstung je +1 DEF oder RES).
- Ausrüstungs-Tier pro Akt: Akt 1 Eisen, Akt 2 Stahl, Akt 3 Silber und Mondstahl.
- Verbrauchsgüter: Heiltrank (3 Ladungen) und Gegengift (2) füllen sich nach jeder Mission auf; Schlüssel, Feuerbombe, Hast und Glutfunke werden verbraucht.
- Konvoi 200 Plätze; die Ausrüstung Gefallener geht in den Konvoi.

### Quest-System

- **Story-Missionen** (25): tragen die Handlung und den Akt-Fortschritt.
- **Nebenquests** (10): optional, dauerhaft offen; 7 geben einen Glutfunken plus besondere Ausrüstung, einen besonderen Gefährten oder einen Vorteil für die Hauptstory, die 3 persönlichen Quests von Tobin, Jory sowie Kit und Pell eine Signaturwaffe statt des Glutfunkens.
- **Heimsuchungen:** wiederholbar, ohne Story (siehe Welt und Erkundung).
- **Gestaffelte Regeln** nach Zahl abgeschlossener Story-Missionen: Bewegung und Angriff (Prolog) → Waffendreieck (nach 1) → Magie (nach 2) → Elemente, Status, Runen, Supports (nach 3); Klassen-Aktionen einer Rolle, sobald der erste Gefährte dieser Rolle beitritt. Höchstens eine Lektion pro Runde, maximal 3 Zeilen.
- **Entscheidungen:** 12 Wahlpunkte (4 pro Akt), je 2–3 Antworten, nur außerhalb des Kampfs. Wirkungen: Ein Gefährte kommt oder geht, eine Nebenquest öffnet sich, Groll eines Leutnants −1, Händlerpreise ±10 % oder Dorfhilfe (Heiltrank +1 Ladung für einen Akt). Avatar und Lucan verlassen die Truppe nie. Jede Wahl wird im Spielstand vermerkt und trägt in Staffel 2.
- **Epilog-Mosaik:** eine Kachel je Story-Gefährte (lebt, gefallen, gegangen, und eine Wendung aus seinen Entscheidungen und Supports) und je Region (3).

### Welt und Erkundung

- **3D-Weltkarte von Valmora** ab Akt 1: Region 1 sichtbar, Regionen 2 und 3 im Nebel und pro Akt aufgedeckt; gespielte Karten als Miniatur-Dioramen; die Heimat ist ein eigener Ort.
- **Knoten:** Story-Mission, Nebenquest, Heimsuchung, Heimat. Jede Aktion ist ein Tap auf einen Knoten.
- **Heimsuchungen:**
  - Takt: einmal pro Kalendertag 1–3 bereits gespielte Karten, reproduzierbar aus dem Datum. Verpasste Tage stauen sich bis maximal 3 Tagespakete; höchstens 6 offen. Der Tageswechsel zählt nur vorwärts; eine zurückgestellte Uhr erzeugt nichts Neues, eine vorgestellte höchstens den Stau von 3 Paketen.
  - Inhalt: eine Ziel-Variante (boss, defend, rout als Banditennest, escort, treasure), mindestens ein Leutnant aus einem bereits erreichten Akt mit seiner eigenen Bande (Figuren und Namen wie auf seinen Story-Karten), Gegner auf Armee-Stufe.
  - Truppe: keine Pflichtfiguren, der Spieler wählt frei (mindestens eine Figur). Mindestens 5 Plätze (`haunt.minPlaces`), Gegner = Plätze + 2 (leicht −1, schwer +1). Avatar und Lucan können mit, fallen dort aber nur kampfunfähig aus; verloren ist die Heimsuchung, wenn die ganze Truppe liegt (bei defend/escort auch, wenn der Zivilist fällt). Für alle anderen gilt der Todesmodus wie in der Story.
  - Belohnung: Gold 40 % des Mittelwerts der Story-Missionen des aktuellen Akts, Kopfgeld, Material, volle EP (100 %) für jede Figur. Ab der 4. Heimsuchung seit der letzten Story-Mission halbieren sich Gold und Kopfgeld. Keine Glutfunken.
  - Kein EP-Deckel mehr: Der frühere Deckel „aufholen, nicht überholen“ (50 % über der erwarteten Stufe) ist aufgehoben, damit sich Hochziehen lohnt (Log 2026-11-08). Der Mechanismus bleibt in `balance.yaml` (`catchUpExpPct`) einstellbar.

### NPC und Dialog

- Visual-Novel-Dialoge vor und nach Missionen, Sprechblasen auf der Karte (Leutnants, Bosse, Ansprechen).
- Auswahlantworten nur außerhalb des Kampfs, damit Kämpfe reproduzierbar bleiben.
- **Supports:** 25 feste Paare (jeder Gefährte 2–3 Partner), Gespräche C/B/A am Lagerfeuer (75 Gespräche), S-Rang nur für 6 Kernpaare. Punkte: +1 bei benachbartem Zugende, +2 bei Tandem, Heilen oder Bergen; Schwellen C 10, B 25, A 45, S 70.
- **Rekrutierung:** Story-Gefährten über Handlung, Ansprechen im Kampf, Entscheidungen und Nebenquests; Taverne für Söldner (Ersatzbank, vor allem im Modus Klassik). Armee-Limit 20 Story-Gefährten + 6 Söldner `[ASSUMPTION]`. Ist das Limit voll, findet ein Beitritt über Handlung, Entscheidung oder Ansprechen trotzdem statt; vor der nächsten Mission muss ein Söldner gehen.

### Kampfsystem

Rundenbasiert-taktisch auf dem Raster, Kampfauflösung direkt auf der Karte mit Kurzanimation (Tempo 1×/2×/Überspringen). Die Gegnerphase läuft standardmäßig mit 2× (Produktinhaber 2026-11-21, Thema 7); Gegner, die nur laufen, ziehen gleichzeitig. Klassen-Aktionen und Item-Skills sind das Fähigkeitensystem; Magie läuft über Zauberwaffen mit Element.

## Progression and Balance

### Fortschritt des Spielers

- **Stufen:** siehe Figurensystem; Deckel 20/20 lässt Luft für Staffel 2.
- **Glutfunke:** kostbares Aufstiegs-Item, 12 Stück in Staffel 1: 2 aus dem Finale von Akt 1, je 1 aus 7 der 10 Nebenquests, 3 rotierend beim Händler (ab Händler-Stufe 3, 3 000 Gold ohne Rabatt, höchstens einer gleichzeitig im Angebot; nach einem Kauf erscheint der nächste erst nach der nächsten Story-Mission, bis 3 verkauft sind). Nicht alle Gefährten können aufsteigen; die Wahl, wer und wohin, ist Absicht. Der Erhalt wird als Moment inszeniert.
- **Ausrüstung:** Tier pro Akt; Legendäre und Signatur-Items über Nebenquests und Leutnants.
- **Burg:** Raumausbau als zweite Fortschrittsachse.

### Heimat: Lager und Burg

Zu Beginn von Akt 1 hat das wandernde Lager Konvoi, Händler, Schmied, Heiler, Taverne und Lagerfeuer auf Stufe 1. Ab Mission 1-6 übernimmt die Burg diese Funktionen auf Stufe 1, dazu die Gedächtnishalle mit Gedenksteinen. Ab Akt 2 kommen Ausbau und die übrigen Räume dazu. Jeder Raum steht für genau eine Funktion und hat drei Stufen. Stufe 2 kostet nur Gold (1 500 `[ASSUMPTION]`, ab Akt 2). Stufe 3 braucht zusätzlich einen der zwei Raum-Gefährten des Raums in der Truppe (einer reicht) und 4 000 Gold `[ASSUMPTION]`. Gebaute Stufen bleiben: Fällt oder geht ein Raum-Gefährte, bleibt die Stufe; fallen oder gehen beide, bleibt der Raum auf seiner Stufe, nur Stufe 3 ist dann nicht mehr erreichbar.

| Raum | Raum-Gefährten (für Stufe 3) | Funktion | Stufe 1 → 2 → 3 |
|---|---|---|---|
| Konvoi | Tobin, Nell | Items lagern (200 Plätze) | Sortieren → Ausrüstungs-Vorlagen (gespeicherte Belegung je Figur) → „Bestes anlegen“ |
| Händler | Fenn, Nell | Kaufen für eine gewählte Person direkt in ihren Platz (das Getragene geht in den Konvoi) oder in den Konvoi, Verkaufen (50 %) | Sortiment des Akts → größeres Sortiment → Angebot des Tages, Rabatt 10 %, Glutfunke rotierend (siehe Fortschritt) |
| Schmied | Brenna, Grosk | Aufwerten, Affix neu würfeln, Trank verstärken (ab Akt 2) | max. +3 → +4 → +5 und Neu würfeln |
| Verzauberer (ab Akt 2) | Ysolde, Brann | Runen ein-/ausbauen und tauschen (kostenlos), verschmelzen (nur Runen im Konvoi), Rune I kaufen | Verschmelzen bis Rune I → II → III; Einsetzen und Ausbauen jeder Rune auf jeder Stufe |
| Heiler | Liora, Amos | Narben entfernen | 2 500 → 1 800 → 1 200 Gold, Trauer 2 statt 3 Missionen |
| Taverne | Varek, Jory | Söldner anheuern | 3 Angebote → 4 Angebote + bessere Traits → Wunschrolle (die nächste Angebotsrunde enthält sicher ein Angebot dieser Rolle) |
| Lagerfeuer | Jory, Brenna | Support-Gespräche | Ränge C und B → A → S (Kernpaare) |
| Akademie (ab Akt 2) | Varek, Odile | Aufstieg per Glutfunke, Skill-Loadout | Aufstieg → Profi-Weg innerhalb der Rolle wechseln (1 500 Gold; Stufe und EP bleiben, die Wertgewinne des Aufstiegs werden getauscht; gesperrt, sobald die Figur den Zweit-Effekt gelernt hat) → ein Aufgestiegener lernt für einen weiteren Glutfunken zusätzlich die Wirkung des anderen Profi-Wegs seiner Rolle (die Klasse bleibt) |
| Werkstatt (ab Akt 2) | Fenn, Brann | Verbrauchsgüter aus Material herstellen | Feuerbombe, Schlüssel → Hast, Starkes Gegengift → Fallen-Set, Rune I |
| Gedächtnishalle (Gedenksteine ab 1-6, Lektionen ab Akt 2) | Liora, Amos | Gedenksteine; einmal pro Akt vererbt ein Gefallener eine Lektion (passiver Skill seiner Rolle, z. B. +5 Treffer, +1 MOV im Wald) an einen Gefährten | feste Lektion der Rolle des Gefallenen → Wahl aus 2 Lektionen seiner Rolle → freie Wahl aus allen Lektionen |
| Übungsplatz (ab Akt 2) | Mira, Ilka | Reserve (auch Söldner) erhält EP | 20 % → 35 % → 50 % der Durchschnitts-EP der Mission |

- **Lektionen:** Je Akt gibt es genau eine Vererbung, unabhängig von der Stufe; die Stufe bestimmt nur die Auswahl. Auch gefallene Söldner vererben; Gerrit vererbt eine feste Lektion. Empfänger sind alle Story-Gefährten einschließlich Avatar und Lucan, keine Söldner. Jede Figur trägt höchstens eine Lektion; sie belegt keinen Loadout-Platz.
- **Starkes Gegengift:** heilt alle Zustände und macht 1 Runde immun; nur in der Werkstatt herstellbar. „Trank verstärken“ bleibt beim Schmied.
- **Runen in Akt 1:** Der Verzauberer kommt erst mit Akt 2; in Akt 1 gibt es Runen nur als Beute.
- **Söldner-Traits** (Taverne Stufe 2; Liste in `extract-01-decisions.md`) werden als eigener Baustein gebaut.
- **Lebende Burg:** Jeder Gefährte bringt einen Gegenstand an einen festen Platz in der Burg; dort steht nur der Gegenstand. Wer die Truppe verlässt, nimmt ihn mit; wer fällt, lässt ihn liegen (Narrative). Die Liste der 20 Gegenstände wird aus Narrative und Art Direction abgeleitet.
- **Waffenkammer (Produktinhaber 2026-11-21):** Ab der Burg zeigt der Bergfried eine Waffenkammer mit allen **Relikten und Signaturwaffen** der Truppe, auch getragenen. Sie ist kein Raum: keine Funktion, keine Stufen, kein Ausbau, keine Spielwerte. Waffen mit Beinamen und die Ausrüstung Gefallener kommen nicht hinein. Leere Ständer zeigen verborgene Relikte und Signaturen in Reichweite (Leutnant: Vertreibungen bis zur garantierten Signatur). Darstellung in Art Direction §7, Verhalten in `concept/25-ux/EXPERIENCE.md` („Waffenkammer (Bergfried)“).
- **Darstellung:** Die Burg ist eine 3D-Szene (Art Direction §7). Jeder Raum zeigt seine Stufe als Modellteile, Mauern und Land die Burgstufe aus der Summe aller Raum-Ausbauten (Ruine, Gesichert, Wehrhaft, Festung; Schwellen 1/6/14 `[ASSUMPTION]`). Die Stufe steht zusätzlich als Punkte am Raumstein.

Jede Interaktion braucht höchstens 2 Taps; kein Raum ist Pflicht.

### Schwierigkeitskurve

- Leicht/Normal/Schwer: Gegnerwerte −15/0/+15 %; Schwer mit 1 Gegner-Affix je Elite und Hinterhalten; Aufstellung je Schwierigkeit; nur absenkbar, in den Optionen der Kampagne. Tod-Modus unabhängig wählbar.
- Zielkorridore je Story-Mission (Simulation über die verkettete Kampagne): Leicht ≥ 95 % Sieg und ≤ 0,5 Niedergestreckte; Normal 75–100 % und 0,4–1,3; Schwer 30–70 %.
- Gegnerstufe = erwartete effektive Armee-Stufe der Mission + Akt-Zuschlag (+0/+1/+2) `[ASSUMPTION]`; große Schlachten am oberen Rand des Korridors.
- **Gegnerzuschlag je Schwierigkeit** (Produktinhaber 2026-11-21, `difficulty.<stufe>.enemyLevelBonus` je Akt): Normal hebt jeden Kartengegner der Story- und Nebenquest-Karten in Akt 1 um +0 (seit 2026-12-04, vorher +1; die Begegnungsentwürfe setzen die Stufen je Karte) und ab Akt 2 um +3 Stufen; Leicht und Schwer ohne Zuschlag (Schwer hat +15 % Werte). Ausgenommen sind Leutnants (sie skalieren mit der Truppe), anwerbbare Figuren, Heimsuchungen und Karten mit `enemyLevelBonus: false` (Finale 2-8). Grund: Die Karten von Akt 2 stellen die meisten Gegner auf P − 3 / P − 2, und Normal war im Spieltest deutlich zu leicht (Armee 10 Stufen über Plan).
- **Begegnungsregel (Produktinhaber 2026-12-04):** Die Zahl der Gegner liegt auf Normal mindestens etwa beim Doppelten der eigenen Figuren im Feld, Leicht knapp darunter bis genau darauf, Schwer deutlich darüber; im Zweifel lieber ein bis zwei Gegner mehr, die schwächer sind, als wenige starke. Die einzelnen Gegner stehen eher unter der erwarteten Spielerstufe, Stahl und Elitewerte bleiben die Ausnahme. Je Karte gibt es ein bis zwei lesbare Bedrohungen (ein Anführer, ein Schütze auf der Anhöhe), keine Masse gleich gefährlicher Fernkämpfer. Die Leiter Leicht/Normal/Schwer entsteht über Zahl, Nachzügler-Wellen und Stufe/Wert-Zuschlag der Karte, nicht über Waffenklassen; je Karte und Stufe gibt es einen Eichwert (`enemyTuning`), an dem nach der Neuabstimmung des simulierten Spielers nachjustiert wird. Ziel ist ein Erfolgserlebnis auf allen drei Stufen.
- **Begegnungstabelle Akt 1 (Stand 2026-12-05, Kalibrierdurchgang mit der Kampagnen-Armee):** Gegner = Start + nachrückende (Wellen), Verhältnis = Gegner gesamt je eigene Figur im Feld (Mittel der Kampagnen-Läufe, Durchschnittsspieler, Normal; 1-2 und 1-8 schwanken mit Beitritten), `enemyTuning` = Stufenabstand / Werte-Prozent der Karte zusätzlich zu `balance.yaml` (Leicht -15 %, Normal 0, Schwer +15 %). Zählung ohne Gefangene und anwerbbare Figuren, mit Leutnants und Anführern.

| Mission | Eigene im Feld | Leicht: Gegner / Verhältnis / `enemyTuning` | Normal | Schwer |
|---|---|---|---|---|
| Prolog | 4 | 8 (7+1) / 2,0 / 0 St, 0 % | 10 (8+2) / 2,5 / 0 St, 0 % | 11 (9+2) / 2,75 / 0 St, +5 %, Zeitlimit Runde 11 |
| 1-1 | 4 | 10 (9+1) / 2,5 / 0 St, 0 % | 14 (12+2) / 3,5 / 0 St, 0 % | 17 (15+2) / 4,3 / 0 St, 0 %, Frist Runde 14, Wachen h6/h12/h13 |
| 1-2 | 5,5 | 12 (9+3) / 2,2 / 0 St, 0 % | 18 (12+6) / 3,3 / 0 St, +13 % | 23 (16+7) / 4,2 / 0 St, +10 %, hält 10 Runden |
| 1-3 | 6,7 | 13 (11+2) / 1,9 / 0 St, -8 % | 16 (12+4) / 2,5 / 0 St, +3 % | 26 (19+7) / 3,7 / 0 St, 0 %, Frist Runde 12, Häscher von Süden erst Runde 7, Hinterhalte als Wachen |
| 1-4 | 7,8 | 19 (16+3) / 2,4 / 0 St, 0 % | 22 (17+5) / 2,8 / 0 St, +4 % | 30 (22+8) / 3,8 / 0 St, 0 %, Frist Runde 9, Ulvric mit Radius 1 |
| 1-5 | 7,9 | 19 (9+10) / 2,4 / 0 St, 0 % | 24 (10+14) / 3,0 / 0 St, +7 % | 32 (10+22) / 4,0 / 0 St, +8 %, hält 10 statt 8 Runden, acht Jäger Stufe 8 (erwartet 6 + 2) auf Rhen |
| 1-6 | 9 | 26 (23+3) / 2,9 / 0 St, -10 % | 32 (28+4) / 3,6 / 0 St, -12 % | 42 (35+7) / 4,7 / 0 St, -10 %, Frist Runde 20 |
| 1-7 | 6 | 12 (10+2) / 2,0 / 0 St, 0 % | 18 (14+4) / 3,0 / 0 St, +10 % | 27 (23+4) / 4,5 / 0 St, +10 %, Chronik in 10 statt 12 Runden |
| 1-8 | 9,8 | 26 (13+13) / 2,7 / 0 St, -8 % | 36 (16+20) / 3,7 / 0 St, -3 % | 41 (17+24) / 4,2 / 0 St, 0 %, Verwalter 50 % TP, Hask, Ulvric, Morra, ihr Stahlschwert-Häscher und Schütze (R4), Ritter und Schütze (R7) und der Plänkler (R10) jagen ihn |

- **Schwer Akt 1 (Stand 2026-12-06, nach der zweiten Runde):** Die Schwer-Spalte oben gilt nach dem Umbau über Aufbau (weniger tödliche Wellen, Wachen vor dem Ziel, gestaffelte Auslöser) und Rundenfristen; `enemyTuning.hard.statPercent` bleibt im Band −10 bis +10, Stufenversatz 0, Gegnerstufen bei erwarteter Stufe +0 bis +2. Gemessen (Kampagnen-Armee, Durchschnitt, 40 Läufe je Zelle, Seed 1): Sieg 50–58 % in Prolog, 1-1, 1-2, 1-3 und 1-6, 67–71 % in 1-7 und 1-5, 76 % in 1-4 und 90 % in 1-8 (Messung mit Standardarmee, in der dritten Runde durch die Armee ohne Ausfall abgelöst); Tote 0,00–0,27 je Kampf, Niedergestreckte 0,6–1,0. 1-4 und 1-8 liegen über 70 % und werden mit einer Messung ohne Überlebenden-Auswahl der Armee nachgestimmt; die Rundenfristen von 1-1 (14) und 1-6 (20) bleiben, bis der Produktinhaber beide gespielt hat. Details im Entscheidungslog 2026-12-06. **Dritte Runde (2026-12-06, Armee ohne Ausfall: bis zu 12 Versuche je Mission, 40 Läufe, Durchschnitt):** Sieg Prolog 53 %, 1-1 48 %, 1-2 54 %, 1-3 54 %, 1-4 73 %, 1-5 73 %, 1-6 55 %, 1-7 61 %, 1-8 77 %; Tote 0,00–0,28 je Kampf (Summe über Akt 1 1,3), Niedergestreckte 0,26–1,03, Rundenmedian höchstens Normal + 2. 1-4 und 1-5 (73 %) sind knapp über dem Korridor 45–70 % und bleiben so (Produktinhaber 2026-12-06, kein Nachstimmen; „Grosks Veteran“ für die Jäger in 1-5 bestätigt); 1-8 (77 %) wartet auf eine bessere Simulation (der simulierte Spieler soll einen Jäger am geschützten Ziel angreifen oder ihm den Weg versperren), danach wird 1-8 neu gemessen und nachgestimmt. 1-8: Der Schütze aus Morras Trupp (R4) jagt auf Schwer den Verwalter; das entlastet die Truppe (Niedergestreckte 0,58 → 0,26), ändert den Sieg aber nicht; der Verwalter hält 50 % TP (untere Grenze). Wer in 1-8 gewinnt, hängt stark an Morras Weg durch das Tor und an der Wartehaltung der simulierten Truppe; siehe Entscheidungslog 2026-12-06. **Vierte Runde (2026-12-07, Wache `guardWard` im Durchschnittsspieler, Armee ohne Ausfall, 40 Läufe, Messung `hard4-final`):** Sieg Prolog 53 %, 1-1 48 %, 1-2 59 %, 1-3 57 %, 1-4 66 %, 1-5 77 %, 1-6 66 %, 1-7 63 %, 1-8 97 %; Tote 0,00–0,31 je Kampf (Summe 1,65 über Akt 1). 1-5 liegt mit der Wache bei 77 % und bleibt ohne Nachstimmen (Produktinhaber 2026-12-06); die zwei späten Schwer-Wellen, die in dieser Runde versucht wurden, sind zurückgenommen. 1-8 ist mit 97 % **offen**: die Wache der Truppe bildet einen Ring um den Verwalter, in dem die Jäger ihn kaum noch treffen (Morras Bogen reicht nicht durch den Ring); Druck müsste aus einer anderen Richtung oder zu einer anderen Zeit kommen (Frage an den Produktinhaber). Der einzige Verlust in 1-8 entstand durch Verschleiß an der Truppe, nicht am Ziel. Aktuelle Bezugsmessung für Akt 1 Schwer: `hard4-final` (Balancing-Labor, `.sim/lab/experiments/`).
- **Zielwerte des Kalibrierdurchgangs 2026-12-05** (Labor, Kampagnen-Armee, Durchschnitts- und Anfänger-Profil, 24 Läufe): Leicht Sieg ≥ 95 % bei beiden, Niedergestreckte ≤ 0,5 je Lauf, Tote etwa 0. Normal: Durchschnitt nahe 100 % Sieg erlaubt (Produktinhaber 2026-12-05, löst „85–97 %“ ab), 0,4–1,0 Niedergestreckte (Prolog darf darunter liegen), Tote ≤ 0,15, Fürst-fällt ≤ 10 %; Anfänger ≥ 75 % Sieg und ≤ 1,5 Niedergestreckte (Produktinhaber 2026-12-05, entschieden; der Durchschnitt darf nahe 100 % liegen). Schwer (Produktinhaber 2026-12-05 abends, entschieden; Details im Decision-Log): Durchschnitt 45–70 % Sieg durch Druck aufs Missionsziel, Niedergestreckte ≤ 1,5, Tote ≤ 0,3 je Kampf (etwa 2 bis 3 Einheiten über Akt 1); der Anfänger auf Schwer wird berichtet, ist kein Ziel; klar härter als Normal. Die Schwer-Missionen werden über weniger tödliche Wellen und Druck auf das Missionsziel gebaut, nicht über große Wert-Skalare. Rundenzahl: Schwer-Median höchstens +3 über dem Normal-Median derselben Mission; eine Rundenfrist-Nebenaufgabe bleibt erreichbar.
- **Kalibrierziel Normal:** ohne Heimsuchungen Armee-Stufe im Plan (±1), mit allen Heimsuchungen höchstens etwa +2; gemessen mit `pnpm sim --campaign act2` und den Spielerprofilen (`--profiles`).
- **Gegnerstufe nach Position (Akt 2):** In den Akt-2-Story-Missionen hängt die erwartete Stufe nicht am Knoten, sondern an der Zahl der schon erledigten Akt-2-Story-Missionen; die Kartengegner stehen +0 bis +2 Stufen darüber. Die Beitrittsstufe der Akt-2-Gefährten wächst genauso mit.

### Wirtschaft und Ressourcen

- **Grundsatz:** Pro Story-Mission reicht das Gold für eine von drei großen Investitionen (Aufwertung, Raumausbau, Narbe heilen bzw. Anwerben).
- **Gold pro Story-Mission:** Prolog 300; Akt 1 800–1 500; Akt 2 2 000–3 000; Akt 3 3 000–4 500; Nebenziele +30–50 %. Nebenquest ≈ 55 % einer Story-Mission des Akts wie in Akt 1 (Akt 2: 1 300–1 600) plus ihre Sonderbeute. Heimsuchung siehe oben. Startgold 500.
- **Händler-Rabatte** aus Entscheidungen (E4, E7) und aus Händler-Stufe 3 addieren sich, höchstens −30 %.
- **Material:** Eisenerz (Akt 1), Mondstahl (Akt 2), Drachenschuppe (Akt 3), Arkanstaub; vor allem aus Heimsuchungen und Kopfgeld.
- **Kosten:** Aufwerten 300/600/1 000/1 600/2 500 + Material; Affix neu 500 + 2 Arkanstaub (Episch 800 + 3); Rune I 400, Verschmelzen 3× Stufe N + 200 × N; Trank verstärken 400/900 (ab Akt 2); Söldner 600 + 150 × Stufe; Raumausbau siehe Heimat; Verkauf 50 %.

## Level Design Framework

### Kartentypen

| Typ | Anzahl | Größe | Dauer |
|---|---|---|---|
| Story-Mission | 22 | klein (bis etwa 16×20) bis groß-mittel (um 20×25), Hochformat | 15–30 Min. |
| Große Schlacht | 3 (Teil der 25 Story-Missionen) | 30×40 bis 40×30, 10–15 eigene Einheiten | 30–45 Min. |
| Nebenquest | 10 (2 als Variante einer Story-Karte) | kompakt bis mittel | 10–25 Min. |
| Heimsuchung | Varianten auf gespielten Karten | Größe der Vorlage | 10–20 Min. |

Eine Karte mit dem Siegziel „Truhenjagd“ bringt so viele Schlüssel mit, wie sie Truhen hat (Träger unter den Gegnern, Dorfgabe oder eigene Einheit), oder einen eigenen Späher: ein Schlüssel wird an der Truhe verbraucht, die er öffnet, und der Sieg darf nicht daran hängen, welche Truhe der Spieler zuerst wählt (QA Akt 2 2026-11-13, `content:check` prüft es).

Jede Story-Karte hat 1–3 Nebenziele und mindestens ein Element, das eine Rolle besonders belohnt (Engstelle für Vorkämpfer, Nebel für Späher, Brennbares für Elementaristen).

### Missionsfolge

- Pro Akt steht eine neue Regel oder Rolle im Fokus. Akt 2: die Balliste (keine Flieger, Log 2026-11-05); 2-1 führt sie mit einer Lektion ein.
- Jeder Leutnant eines Akts tritt in mindestens 2 Story-Missionen auf, einer davon auch im Akt-Finale.
- Kein Missionsziel kommt im selben Akt mehr als zweimal hintereinander vor.
- Jeder Beitritt hat in seinem Akt mindestens eine weitere Story-Mission; Gefährten aus Akt 3 treten spätestens in dessen vierter Mission bei.

## Art and Audio Direction

- **Stil:** runder Chibi-Cartoon für Porträts und Figuren (Referenz `art/mockups/style-2026-11/anchor_rhen.png`); helles 3D-Diorama für Karten und Weltkarte; UI im Studio-Look (U21). Ob die Diorama-Karte (D1–D16) bleibt und wie sich Licht und Farbe anpassen, klärt die Art-Direction-Etappe.
- **Lesbarkeit:** Teamfarben Blau/Rot über Tuch und Bodenring; Leutnants mit eigenem Rahmen und Groll-Symbol; Rollen an Silhouette und Klassen-Icon erkennbar; Verblutungs-Zähler an Niedergestreckten.
- **Audio:** warm und folk-lastig, Orchester nur bei Bossen und Drama; Leitmotive pro Figur und Truppe; Musik in Burg, Lager, Weltkarte und Menüs dezent und ohne Gesang; Teilvertonung (Barks, Groll-Zeilen der Leutnants, Boss-Zitate, 2 Schlüsselszenen).

## Technical Specifications

### Leistungsanforderungen

- 60 FPS auf dem Referenzgerät Pixel 6a bzw. iPhone 12 `[ASSUMPTION]`, gemessen über eine komplette Gegnerphase einer großen Schlacht.
- Ladezeit unter 5 s; initialer Download (Shell + Prolog) unter 15 MB; jeder Akt als nachladbares, offline verfügbares Paket.
- Qualitätsstufen Hoch/Mittel/Niedrig, automatisch vorgewählt.

### Plattformen

1. Handy-Browser im Hochformat (PWA, offline spielbar); 2. Tablet und PC-Browser mit Maus; 3. später Apps über Capacitor.

### Reproduzierbarkeit und Speichern

- Jeder Kampf ist aus Startzustand und Eingaben exakt reproduzierbar, auch Affixe, Brandausbreitung und Heimsuchungen.
- Automatisches Speichern nach jeder Aktion; Spielstände je Tod-Modus laut Sieg und Niederlage. Ein Spielstand trägt über Akt-Releases hinweg; Entscheidungen tragen in Staffel 2.

### Asset-Bedarf

20 Story-Gefährten, 12 Leutnants, 10 Gegnertypen, 7 Rollen in Basis + 2 Profi-Varianten plus Unikate als 3D-Figuren mit Animationen für Idle, Laufen, Angriff je Waffenart, Treffer, Niedergestreckt, Flucht; 36 Karten (25 Story, 8 Nebenquest, 3 Reserve; 2 Nebenquests als Variante einer Story-Karte); 1 Weltkarte mit 3 Regionen; 11 Burg-Räume mit je 3 Ausbaustufen (optisch); Porträts mit Stimmungen für Kernfiguren.

## Development Epics

Die Epics und Stories stehen in `concept/26-epics/epics/` (Epic 1–12; Sprint-Status in `_bmad-output/implementation-artifacts/sprint-status.yaml`). Die frühere Zählung E1–E10 dieses Abschnitts ist abgelöst; „E1–E12“ bezeichnet in GDD und Narrative die Entscheidungen.

## Success Metrics

### Technisch

- Performance-Ziele erfüllt; ein aufgezeichneter Kampf ergibt beim Abspielen exakt dasselbe Ergebnis.

### Spielerlebnis

- Simulations-Korridore je Story-Mission erfüllt.
- Playtest MVP (Akt 1, 5–10 Tester): mindestens 70 % wollen Akt 2 spielen; mindestens die Hälfte nennt einen Gefährten beim Namen, den sie vermissen würden; der Chibi-Stil verharmlost laut Testern den Tod nicht (Gedenkszene).
- Spielzeit Staffel 1: 30–35 Stunden auf Normal.

## Risiken

| Risiko | Gegenmaßnahme |
|---|---|
| **Nemesis-Patent:** Warner Bros. hält in den USA ein Patent auf das Nemesis-System (bis ca. 2036). Unbegrenzt wiederkehrende, mitwachsende Leutnants liegen näher daran als die Brief-Fassung | feste, handgeschriebene Leutnant-Liste; keine prozedurale Erzeugung von Gegnern oder Persönlichkeiten; keine Rangordnung oder Machtkämpfe unter Gegnern; keine Beförderung durch Spielerniederlagen. Vor einer Veröffentlichung rechtlich prüfen `[ASSUMPTION: Prüfung nötig]` |
| **Täglich-Druck:** Heimsuchungen erzeugen das Gefühl, täglich spielen zu müssen | Stau bis 3 Tagespakete; Heimsuchungen sind optional; Story und Nebenquests brauchen sie nicht |
| **Fortschritt läuft davon** zwischen Akt-Releases | Stufenobergrenze je Akt, halbiertes Gold ab der 4. Heimsuchung, Leutnant-Stufe nach den 6 stärksten (EP-Deckel der Heimsuchungen seit 2026-11-08 aufgehoben) |
| **Nemesis-Frust:** Ein Feind, der immer wiederkommt, nervt | Groll gedeckelt bei 3; Kopfgeld und Signatur-Item belohnen jede Vertreibung; Entscheidungen können Groll senken |
| **Umfang:** 20 Gefährten mit Porträts, Supports und Burg-Räumen | Lieferung in Akten; 25 feste Paare; Stimmungsporträts nur für Kernfiguren; Inhalte als Daten |
| **Stil-Konsistenz:** Chibi-Figuren wirken gleichförmig, ChatGPT driftet | Model Sheets, feste Farbpalette je Figur, Silhouetten-Regeln, Prompt-Bibliothek in `art/prompts/` |
| **Tonbruch:** Chibi verharmlost Permadeath | Gedenkszene früh im neuen Stil testen |
| **Burg als Menüfriedhof** | höchstens 2 Taps je Interaktion, kein Raum Pflicht |

## Out of Scope

- Fraktionsrouten (ersetzt durch Entscheidungen).
- Rollen Reiter, Pionier, Greifenreiter; Pegasus- und Wyvernreiter als Spielerklassen.
- Räume Kartenraum, Küche, Stall & Voliere.
- Siegel (→ Glutfunke), Scharmützel (→ Heimsuchungen), Mahlzeiten.
- Status Geblendet und Verflucht.
- S-Rang außerhalb der 6 Kernpaare.
- Monetarisierung, Cloud-Save, Konto; Vollvertonung.
- Staffel 2 (nur das Übertragen der Entscheidungen ist vorbereitet).
- Barrierefreiheit (Farbenblind-Modus, Schriftgröße, Linkshänder) bleibt nach V1.

## Assumptions and Dependencies

- Die Narrative-Etappe liefert Figuren, Leutnants, Entscheidungen, Nebenquest-Inhalte und Epilog-Kacheln.
- Die Art-Direction-Etappe liefert den Chibi-Stil und klärt D1–D16 (Diorama, Licht, Farbe).
- Die Architektur-Etappe regelt Tageswechsel, Akt-Pakete, Spielstand-Übertrag und Klassik-Speicherregeln technisch.
- O5/GA26 (Lizenzen) ist geklärt (`concept/23-art-direction/licensing.md`, Produktinhaber 2026-10-24). O1 und O2 sind hier entschieden.

### Annahmen-Index

1. Kopfgeld 200 × (Groll + 1) Gold + 1–2 Material.
2. Signatur-Item 10 % je Vertreibung, garantiert bei der 4.
3. Basiswerte und Wachstum der Rollen aus den PoC-Klassen.
4. Mauern und Türen blockieren im Nebel die Sicht.
5. Gegnertypen je Akt inkl. Untote.
6. Erwartete effektive Armee-Stufe je Akt.
7. Meisterung 20/30/40/60 FP nach Seltenheit.
8. Armee-Limit 20 Gefährten + 6 Söldner.
9. Raumausbau Stufe 2 = 1 500, Stufe 3 = 4 000 Gold.
10. ~~Akademie Stufe 3: zweiter Profi-Weg.~~ Entschieden 2026-10-31 (Heimat: Wirkung des anderen Profi-Wegs für einen weiteren Glutfunken).
11. Gegner-Akt-Zuschlag +0/+1/+2 Stufen.
12. Referenzgerät Pixel 6a / iPhone 12.
13. Rechtliche Prüfung zum Nemesis-Patent vor Veröffentlichung.
14. Profi-Wege: Bewegungstyp der Rolle, MOV = Rolle + 1 (höchstens 6), Vorkämpfer-Profis gepanzert MOV 5.
