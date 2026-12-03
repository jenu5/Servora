# PKS Service CRM

Interner Arbeitsbereich für PKS Kaffeemaschinen AG. Der Site-Zugang ist bei der Einrichtung privat. Der Arbeitsbereich speichert Kunden, Maschinen, Personal, E-Mails, Serviceaufträge, Offerten und Rechnungen in D1.

## Serviceablauf

1. Kunden und Maschinen erfassen. Die E-Mail-Adresse dient der eindeutigen Kundenzuordnung. Bei mehreren Maschinen kann der Absender die Seriennummer in der Nachricht angeben.
2. Eine Störungsmail erscheint im Eingang und legt einen offenen Serviceauftrag an. Nachrichten ohne eindeutige Zuordnung bleiben offen. Manuell erfasste und sonstige Nachrichten können aus dem Eingang in einen Auftrag übernommen werden.
3. Techniker, Termin und Dauer im Auftrag speichern. Techniker mit Site-Zugang und einem passenden Personaleintrag sehen ihre Aufträge und können Rapporte erfassen.
4. Aus einem erledigten Auftrag oder einer angenommenen Offerte eine Rechnung erstellen. Im Druckdialog kann ein PDF gespeichert werden. Vor produktiver Rechnungsstellung sind Firmenanschrift, Zahlungsangaben, MWST und Nummerierung anhand der PKS-Vorgaben zu ergänzen.

## E-Mail-Workflow

Der Anbieter des Servicepostfachs oder ein Workflow (z. B. Power Automate oder n8n) sendet jede eingehende Nachricht als JSON an `POST /api/webhook/mail`. Für eine private Site braucht der Workflow den unterstützten Sites-Servicezugang im Header `OAI-Sites-Authorization` und zusätzlich `x-pks-inbox-key` mit dem Wert des Laufzeit-Secrets `PKS_INBOX_SECRET`. Beide Werte serverseitig im Workflow hinterlegen. Falls die Site keinen Servicezugang anbietet, muss diese Verbindung vor der Inbetriebnahme geklärt werden.

```json
{
  "message_id": "<eindeutige Message-ID des Postfachs>",
  "sender": "service@kunde.example",
  "subject": "Kaffeemaschine verliert Wasser",
  "body": "Unsere Kaffeemaschine verliert Wasser. Telefon 044 555 01 20.",
  "received": "2026-11-13T08:00:00Z"
}
```

Als Nachrichtentext Klartext übermitteln. Fehlgeschlagene Anfragen mit derselben Nachrichten-ID wiederholen. Wiederholte IDs werden übersprungen. Einrichten und testen mit dem tatsächlichen Postfach, bevor produktive E-Mails übernommen werden.

## Outlook und Teamzugriff

Eine Entra-Anwendung mit dem erforderlichen Graph-Anwendungszugriff auf die Kalender der vorgesehenen Mitarbeitenden einrichten. Laufzeit-Secrets: `M365_TENANT_ID`, `M365_CLIENT_ID`, `M365_CLIENT_SECRET`. Als Kalenderadresse die Exchange-Online-Anmeldeadresse im Personaleintrag verwenden. Neue Termine, Terminänderungen und Absagen werden beim Speichern synchronisiert. Der Status steht im Auftrag.

Die öffentliche Startseite zeigt die Anmeldung über ChatGPT. CRM-Daten sind über die Anmeldeseite und die API auf berechtigte Konten beschränkt. `PKS_DISPATCH_EMAILS` enthält die E-Mail-Adressen der Disposition, durch Kommas getrennt. Für den Technikzugang muss die E-Mail im Personaleintrag mit der E-Mail des ChatGPT-Kontos übereinstimmen.

## Entwicklung

Die Anwendung liegt in `worker/index.js`; das Schema in `drizzle/`. Build mit `bash scripts/build.sh` und Prüfung mit `node scripts/validate-artifact.mjs`.

## Ersatzteillager, Tablet und Rapporte

Ersatzteile mit Artikelnummer, Preisen und Anfangsbestand anlegen. Techniker wählen am Auftrag Artikel und Menge und laden Fotos über die Tabletkamera hoch. Ein Rapport mit Servicebericht kann an die Disposition eingereicht werden. Die Freigabe verbucht die Teile im Lager und gibt die Rechnungserstellung aus diesem Auftrag frei. Bei zu niedrigem Bestand bleibt die Freigabe ausstehend. Die Buchhaltung arbeitet in der CRM-Ansicht; Dokumente können als PDF gedruckt werden. Eine Buchungsübergabe an Bexio ist derzeit nicht eingerichtet.

Auf dem Tablet nach der Anmeldung die Website über Safari zum Home-Bildschirm hinzufügen oder im Browser als Web-App installieren, sofern der Browser das anbietet. Die App benötigt Internetzugang.

## Zeiterfassung und Bexio

Im Stundenprotokoll startet jede Person eine eigene Zeitbuchung. Ein Tätigkeitswechsel schliesst die bisherige Buchung. Kunden, Aufträge und Pausen sind optional zuordenbar. Die Disposition kann die Zeitbuchungen filtern und als CSV ausgeben. Sollstunden, Überstundenkonten, Ferien- und Abwesenheitsfreigaben sowie Clockodo-Altdatenimport sind in dieser Version nicht enthalten.

Für den Kundenimport den API-Zugang mit Kontaktleseberechtigung als Laufzeit-Secret `BEXIO_API_TOKEN` hinterlegen und im CRM unter Integrationen auf Kontakte importieren klicken. Bestehende lokale Kontakte ohne Bexio-ID werden nicht zusammengeführt. Der Import wird manuell ausgelöst.

## Aussendienst und Pikett

Der Rapport enthält getrennte Felder für Kundenwünsche und allgemeine Bemerkungen. Fotos können nach Maschine, Standort, defektem Bauteil und defektem Ersatzteil kategorisiert werden. Artikelnummer und Bezeichnung sind direkt im Rapport durchsuchbar. Die Arbeitszeit wird mit CHF 171 pro Stunde auf Basis der Rapportminuten in Offerten und Rechnungsentwürfe übernommen. Piketteinsätze werden im Auftrag markiert. Notfall- und Pikettpauschalen werden nach Eingang der PKS-Reglemente konfiguriert.

In der Einsatzplanung können Disponenten Pikettbereitschaften mit Start und Ende hinterlegen. Die Wochenansicht zeigt Mitarbeitenden in der Technik ihre geplanten Einsätze und die Pikettbereitschaft des Teams. Die Disposition sieht die Einsatzplanung aller Techniker.

## Meldungen der Telefonzentrale

Das Secret `PKS_PHONE_DESK_SENDERS` enthält die erlaubten Absenderadressen der Telefonzentrale, kommagetrennt. Der Mail-Workflow übermittelt eingehende Nachrichten der Zentrale und des Info-Postfachs mit dem ursprünglichen Absender und der eindeutigen Nachrichten-ID an denselben geschützten CRM-Endpunkt. Der Mail-Workflow soll Absenderprüfungen des Mailanbieters berücksichtigen.

Nachrichten der Telefonzentrale erzeugen direkt eine offene Störung. Die Originalnachricht bleibt im Posteingang erhalten. Der Parser unterstützt unter anderem die Felder Kunde, Kunden-E-Mail, Telefon und Adresse. Das tatsächliche Format mit einer anonymisierten Originalmeldung prüfen. Meldungen anderer Absender werden anhand ihres Inhalts eingeordnet.

## PKS-Firmenstamm und Website-Team

Das Firmenprofil enthält die öffentlichen Kontaktdaten und Servicemodelle der PKS Kaffeemaschinen AG. Offerten und Rechnungen verwenden die PKS-Firmenanschrift und die allgemeinen Kontaktdaten. Der öffentliche Thermoplan- und Sanremo-Katalog steht als Auswahlhilfe für die Erfassung tatsächlicher Kundenmaschinen zur Verfügung.

Die Datenbankmigration übernimmt die öffentlich aufgeführten Mitarbeitenden samt Funktion. Bestehende Einträge mit übereinstimmendem Namen behalten ihre Kontaktdaten und CRM-Rolle. Persönliche Geschäfts- und Kalenderadressen sind anhand der internen PKS-Liste zu ergänzen. Der Import ändert die Freigaben der privaten Site nicht.

## Abo-Angebote, Verträge und Dokumentversand

Der Bereich „Abo-Angebote & Verträge“ erstellt für einen Kunden und eine Maschine neue Dokumente mit eigenem, unveränderlichem Preis-/Bedingungssnapshot. Eine Abo-Konfiguration kann dabei direkt gewählt werden. Preise exkl. MWST, Standardsatz 8,1 %. Die vorhandene Bexio-Anbindung importiert nur Kontakte; Rechnungen werden derzeit im CRM erstellt und nicht an Bexio übertragen.

Direkter PDF-Versand nutzt Microsoft Graph `POST /v1.0/users/{sender}/sendMail`. Erforderlich sind `M365_TENANT_ID`, `M365_CLIENT_ID`, `M365_CLIENT_SECRET` und `PKS_MAIL_SENDER` (Microsoft-365-Absenderpostfach). Die Entra-App benötigt die Anwendungsberechtigung `Mail.Send` mit administrativer Freigabe; Zugriff auf das vorgesehene Postfach begrenzen. Keine Zugangsdaten im Browser hinterlegen. Der UI-Status „konfiguriert“ prüft nur das Vorhandensein der Konfiguration; Berechtigungen müssen mit dem Firmenpostfach getestet werden.

Das Versandfenster zeigt Empfänger, Betreff, Nachricht und PDF vor dem Senden. Ein Versandprotokoll verhindert doppelte Anfragen. `202 Accepted` bedeutet Übergabe an Microsoft, keine Zustellbestätigung. Bei unklarem Status nicht erneut senden: zuerst die gesendeten Nachrichten prüfen; die Sperre muss erst nach Klärung durch die IT aufgelöst werden. Testumgebung übernimmt keine Versandzugangsdaten.

## Kunden- und Maschinenportfolio

Jeder Kunden- und Maschinendialog enthält getrennte Bereiche für Arbeitsrapporte, Offerten, Rechnungen, Abo-Dokumente, Fotos und Sonstiges. Generierte Dokumente und Einsatzfotos erscheinen anhand ihrer bestehenden Kunden-/Maschinenzuordnung. „Portfolio öffnen“ springt direkt zum Bereich.

Zusätzliche PDFs bis 1 MiB und Bilder können von der Disposition hochgeladen und kategorisiert werden. Bilder werden vor dem Upload verkleinert. Die Dateien werden in der vorhandenen Site-Datenbank gespeichert; bei grösseren Dateimengen ist eine Umstellung auf Dateispeicher erforderlich. Maschinenzuordnung wird serverseitig gegen den Kunden geprüft. Techniker erhalten keinen Zugriff auf die administrativen Datei-Uploads.

## SMS nach Maschinen-QR-Meldungen

Nach erfolgreicher Speicherung der Kundenmeldung sendet SERVORA eine Eingangsbestätigung
mit der Zusage einer Rückmeldung innerhalb von 24 Stunden an die angegebene Natelnummer.
Für die Aktivierung in der CRM-Produktionsumgebung hinterlegen und neu veröffentlichen:

- `TWILIO_ACCOUNT_SID` – Konto mit freigeschaltetem SMS-Versand
- `TWILIO_API_KEY_SID` und `TWILIO_API_KEY_SECRET` – serverseitiger API-Zugang zum Konto
- `TWILIO_MESSAGING_SERVICE_SID` – Messaging Service mit SMS-fähigem Absender für die Zielländer

Einrichtungsstatus unter **Einstellungen → Integrationskontrolle**. Im Auftrag zeigt
**Nächster Schritt und Garantiefall** den Übergabestatus. Die Annahme durch den Anbieter
bestätigt die Übergabe. Eine Zustellbestätigung des Mobilnetzes wird nicht ausgewertet.
Ohne Zugang oder bei einem SMS-Fehler bleibt die Kundenmeldung im CRM. Nach einer
unklaren Übergabe erfolgt kein automatischer Zweitversand.

## Vertrieb & Akquise

Die Büroansicht liegt unter `/api/vertrieb`. Mitarbeitende in der Technik können im eigenen Auftrag einen Bedarf melden. Die Wiedervorlage startet sieben Tage nach Erfassung. Aus der Phase und dem geschätzten Netto-Auftragswert entstehen die Kennzahlen. Eine gewonnene Chance ist eine Vertriebsbuchung und erzeugt weder eine Rechnung noch eine Zahlung.

Für Verzeichnistreffer kann die Administration `SERVORA_OVERPASS_URL` auf den HTTPS-Interpreter einer für PKS freigegebenen OpenStreetMap-Overpass-Instanz setzen. Die Suche erfolgt pro Schweizer Gemeinde und Branche. Treffer werden einzeln geprüft und übernommen. Eine Textvorlage und die manuelle Erfassung funktionieren auch ohne Anbieter. KI-Entwürfe und Pipelineanalysen nutzen die bestehende serverseitige Konfiguration `SERVORA_AI_KEY` und `SERVORA_AI_MODEL`. Eine Analyse übermittelt aggregierte Pipelinewerte, ein Kontaktentwurf Firmenname, Branche, Region und Angebotsart. Das Modul versendet keine Werbung.

Der KI-Neukundenfinder zeigt zusätzlich recherchierte Vorschläge für die Region Dietikon mit Quelle und Gesprächsidee. Eine neue Webrecherche wird im Büro manuell gestartet und verwendet die Responses API mit dem Werkzeug `web_search`. Das konfigurierte Modell muss Websuche und strukturierte Ausgaben unterstützen. Als Suchkriterien werden nur Gemeinde, Schweiz und Branche übergeben. Quellenlinks werden mit dem Suchergebnis des Anbieters abgeglichen. Erst die ausdrückliche Übernahme speichert eine Verkaufschance.
