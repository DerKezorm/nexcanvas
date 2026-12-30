# Anbindung der Kontenmodule an nexcanvas

Stand 30.11.2026, Zweig `module` (Phase A „Konten“ des Plans „nexcanvas auf die Module“, Auftrag in
`nexcanvas-umbau/AUFTRAG.md`). Vorbild ist nexnotes (`docs/konten-anbindung.md` dort, Abschnitt 0). Fragen und
Entscheidungen stehen in `nexcanvas-umbau/FRAGEN.md`, Abschnitt „Phase A (Konten)“.

## 0. Was gebaut ist / was fehlt

### Zweiter Anbieter ohne Passwort (0.16.3)

Module oidc 1.4.0, konten 1.5.0, ui 1.8.1. `routers/oidc.py` nimmt `linking.start`, `linking.finish` und
`linking.overview`: Ob ein Passwort nötig ist, entscheidet das Konto (`_has_password`), nie die Anfrage; beide Schritte der
Rückkehr verlangen eine volle Sitzung (`_full_session`). Der Kasten unter „Sicherheit“ ist `MyProviders` des Moduls; die
Rückkehr landet auf `/settings?linked=` oder `?error=` und geht von dort nach „Sicherheit“ (`areas.ts`). Der Knopf zur
frischen Anmeldung (`lib/providers.ts` `signInAgain`) steht im Profil, in den Fenstern unter „Sicherheit“ und unter
Betreiber-Handlungen (`Outcome.tsx`); `start?fresh=1` bittet den Anbieter mit `prompt=login`, ohne `max_age=0`.

### Durchgang „Module“, Phase A (29./30.11.2026)

Aus `bauplaene` `8f51e0e`, je `tools/sync.py copy`, `check` grün (konten und post melden „module is at 1.2.0“: `bauplaene`
ist nach `8f51e0e` weitergegangen, nicht nachgezogen). ruff nimmt die Module samt Vertragstests aus (`pyproject.toml`).
Kein Umweg, kein `TODO <modul> <fassung>`, kein Modulfehler.

| Modul | Fassung | was nexcanvas dafür gebaut hat | alte Wege (bleiben) | Umwege |
|---|---|---|---|---|
| konten | 1.1.5 | `services/konten_store.py` (Store über `accounts`, `auth_sessions`, `invites`, `memberships`; Einladung in einen Bereich löst ihr Recht ein), `services/konten_wanderung.py`, `models_accounts.py` (`former_names`, `setup_claims`, `email_changes`, `passkeys`, `failed_unknown`, `mail_outbox`), `PasswordReset`; Router `auth` (Einrichtung, Anmeldung mit Name oder eindeutiger Adresse, Bremse, „Passwort vergessen“, Profil, Adresse, Sitzungen, Zugriff), `accounts` (Liste, Verwalten, Löschen mit 30 Tagen, Zurückholen, Sperren, Rolle, Link für ein neues Passwort, Name, Anzeigename, Adresse entfernen), `resets`, `totp`, `passkeys`, `server_signin`, `emergency`; Oberfläche `pages/AuthPages.tsx`, `pages/settings/AccountTab.tsx`, `SecurityBoxes.tsx`, `AccountsTab.tsx`, `SignInArea.tsx` | `POST /api/setup` ohne `display_name`, `POST /api/auth/login` mit `name`, `PUT /api/me/profile` mit den Prüfungen von 0.10.0, `POST /api/invite/{token}` mit `name`+`password`, `PUT /api/accounts/{id}/password` antwortet 410 `use_reset_link`, Sitzungs-Cookie, API-Token `nxa_…` | – |
| post | 1.1.0 | `services/post_store.py`, `services/kontenpost.py` (Briefe der Kontenwege, Seite Sicherheit `/account?tab=security`), `services/mailer.py`, `routers/server_mail.py`; Karte „Mail“ des Moduls (`ServerCards.MailCard`), Logo `app/mail-logo.png` | Einstellungen `smtp_*` an ihrem Ort, Testmail mit Sprache | – |
| oidc | 1.3.0 (vorher 1.0.14) | `services/oidc_store.py` ohne Kopplung (`by_hand`), Konto aus dem Anbieter mit Anzeigename und Bild, Rückweg zu 0.3 ohne gelöschte Konten; Karten `SignInProviders` des Moduls in `SignInArea.tsx`; Vorlagen `nexoidc.wording.test.ts` und `e2e/nexoidc.spec.ts` von Hand auf 1.2.0 | Einträge mit `managed = "nexsuite"` gelten als von Hand | – |
| ui | 1.3.2 | Farben `--nexui-*` in `styles/index.css` (hell und dunkel), Kit in den Kontoseiten | – | – |

**nexsuite ist ganz ausgebaut**: `services/suite.py`, `routers/suite.py`, `components/Suite.tsx`, ihre Tests, der Teil
„nexsuite“ der Einstellungen, Hinweise in Seitenleiste, Bereichen, Teams, Sicherungen, Mitgliedern, Papierkorb und die
Seite `/notzugang` (leitet nach `/login`). Was eine Kopplung in der Datenbank ließ (`suite_*` in `settings`,
`accounts.suite_person`, `accounts.suite_signed_out`, `spaces.external_id`, `spaces.suite_dropped_at`), bleibt
liegen und wird nicht gelesen. `tests/test_without_suite.py`: die zehn Wege unter `/api/suite` antworten 404, ein Start
über solch eine Datenbank läuft, nichts bleibt gesperrt.

**Namen an die Konto-ID gebunden** (nur ergänzende Spalten):

| was | Spalte | gefüllt von | gelesen über |
|---|---|---|---|
| wer ein Board zuletzt geändert hat | `boards.updated_by_id` | `boards.store_update(..., by_id=)`, Bestand: `konten_wanderung.bind_names` | `boards.updated_by_now` |
| wer zwischen zwei Fassungen geändert hat | `board_versions.authors_by_id` (`[{"id","name"}]`) | `boards.fold(..., authors={id: name})`, `live.Room.authors` | `boards.authors_now` |
| um wen eine Mitteilung des Betreibers geht | `space_notices.subject_id` (dazu `actor_id`) | `notices.tell(subject_id=)`, Bestand: `bind_names` | `notices.open_for`, Oberfläche `lib/notices.aboutMe` |
| Farbe der Person (Buchstabe, Zeiger) | keine; Feld `color_key` = erster Benutzername (ältester `former_names`, sonst der heutige) | `accounts.color_keys` | `/api/auth/me`, `/api/directory`, `/api/spaces`, Kontoliste |

Ein Name ohne Konto (ein gelöschtes, ein Eintrag von vor der Bindung ohne Treffer) bleibt als Text stehen.

**Für Phase C (MCP)**: `services/mcp_tools.py` (Zweig `mcp-werkzeuge`) ruft
`live.push(board.id, doc.get_update(before), account.name)`. Damit der Verlauf am Konto hängt, dort
`live.push(board.id, doc.get_update(before), account.name, account.id)` (Parameter `by_id` von
`services/live.push`, reicht ihn an `boards.store_update` und `Room.authors` weiter). Ohne ihn bleibt der Name von
heute als Text, nichts bricht.

**Bewusste Änderungen gegenüber 0.10.0** (alle in FRAGEN.md, Bestand-Test Block `AFTER_THE_CHANGE`):
Anmeldung auch mit eindeutiger Adresse (geteilte Adresse meldet keinen an), „Passwort vergessen“ per Mail, der
Betreiber setzt keine Passwörter mehr (Link), Löschen 30 Tage zurückholbar, Bremse des Moduls (5 frei, dann warten,
10 in Folge sperren 15 Minuten), Einladung an eine Adresse mit Konto nur noch in einen Bereich (`409 email_taken`
sonst), Adresse vom Anbieter übernehmen nur mit Passwort, Einrichtungscode unter 16 Zeichen wird übergangen.

### Läufe (30.11.2026)

| Lauf | Ergebnis |
|---|---|
| Backend `pytest -q` | 955 bestanden, 2 übersprungen (Vertragsfall „Einladung mit festem Benutzernamen“, kennt nexcanvas nicht); Basis 782 |
| `ruff check .` | sauber |
| `npx tsc -b` | sauber |
| `npm run lint` | sauber |
| `vitest run --maxWorkers=3` | 46 Dateien, 414 Tests grün; Basis 37 / 305 |
| `npm run build` | gebaut; Warnung „chunks larger than 500 kB“ gab es schon in 0.10.0 (`index` 633 → 717 kB, gzip 195 → 223 kB) |
| `sync.py check` ui, konten, post, oidc | ok |
| Playwright | nicht gelaufen (Bauphase); Einrichtungscode der E2E auf 16+ Zeichen, `e2e/nexoidc.spec.ts` auf die Modulkarten |

Test „Bestand“ (`tests/test_bestand.py`, 45 Fälle): Datenbank aus 0.10.0 (`tests/bestand/bauen.py` gegen den Code von
`1e77f1e`), jeder Weg hinein von damals geht noch (Name in jeder Schreibweise, zweiter Faktor und Wiederherstellungscode,
Anbieter, offene Sitzung, API-Token samt `/api/v1/dashboard`, offene Einladungen in nexcanvas und in einen Bereich,
öffentliche Seite, das gesperrte Konto bleibt draußen), Namen im Verlauf hängen danach am Konto. Die Wanderung fügt nur
hinzu: Spalten, Tabellen, Indizes, `OWED` in `settings`, und sie füllt die neuen Spalten (E23 `email_proven`, Kennungen
der Sitzungen, die Namensbindung oben).

### Durchgang „Module“, Phase B (30.11.2026)

Aus `bauplaene` `8f51e0e`, je `tools/sync.py copy`, `check` aller zehn Module grün (ui 1.3.2, konten 1.1.5, post 1.1.0,
oidc 1.3.0, log 1.0.0, sicherung 1.0.5, sprachen 1.0.2, schluessel 1.2.0, updates 0.1.4, wasneu 0.1.1). ruff lässt die
Module samt Vertragstests aus. Kein Modulfehler, kein Umweg mit `TODO`. Fragen B1 bis B12 in `nexcanvas-umbau/FRAGEN.md`.

| Modul | Fassung | was nexcanvas dafür gebaut hat | alte Wege (bleiben) |
|---|---|---|---|
| log | 1.0.0 | `services/logs.py` = `configure` (Vorsilben `nxa_`, `nxc_`, `nxl_`, `nxr_`, Pfade und Abfragewerte von 0.10.0, laute Logger) + `from app.vendor.nexlog import *`; `routers/logs.py` = `nexlog.api.router`; Karte `pages/settings/LogCard.tsx` | `/api/logs`, `/level`, `/download`, `DELETE`; Datei, Format, Schlüssel `log_mode`/`log_mode_until` gleich; `GET /api/logs/level` nennt dazu `variable` |
| sprachen | 1.0.2 | `services/locales.py` = `configure` + Modul; Router des Moduls in `main.py` mit den alten operationIds und `LocaleEntry`; `tidy_at_start` beim Start; `i18n/index.ts` über `ownLanguages` (`TEMPLATE_TEXTS`, `languageOptions`, `forgetAddedLanguages`); Karte in Server › Allgemein | `/api/locales` (Liste jetzt mit den eingebauten Sprachen, `built_in`, `own`), `/{code}`, `PUT`, `DELETE`; Profilsprache prüft wie vorher |
| updates | 0.1.4 | `services/updates.py` (Schalter `update_check`, keine Glocke, keine Geräte: kein Blick im Hintergrund, U19), `routers/about.py` = Router des Moduls; Einrichtung fragt „Nach neuen Versionen sehen“ (`UpdateSetupRow`, an; der Weg nimmt `update_check`, U1); Karte über `AboutArea.tsx` | `/api/about` (Projektseite leer, U18), `/updates` (Mitglieder: leere Felder, `hidden`), `/updates/check`, `PUT /updates` |
| wasneu | 0.1.1 | Texte aller Versionen mit `sync.py adopt` unverändert nach `backend/app/whatsnew/`, eingefroren (24); `deps.whats_new_viewer`; Banner `WhatsNewAfterUpdate` im `AppShell`, Zeile auf „Über“; neue Konten starten auf `seen_for_new_account()` | `POST /api/me/whats-new/seen` über `mark_seen`, Feld `whats_new_seen` in `/api/auth/me` |
| schluessel | 1.2.0 | `services/schluessel_store.py` (`CONFIG`: Art `api`, Vorsilbe `nxa_`, nur lesen, Bereiche, 30/90/365/nie mit „nie“ vorne, 20 je Konto, Schalter `api_tokens_allowed`, alter Code `too_many_tokens`, Spalte „Bereiche“ als Anzahl), `KeyStore` über `api_tokens`; `routers/connections.py` unter `/api/connections`; `deps.SETUP_ONLY_PREFIXES` für `/api/connections/keys`; Karten in `tokens/KeysCards.tsx`. **Andockstelle mcp** (Phase C): zweite `KeyKind("mcp")`, Schalter `mcp`, `programs`, `ToolsCard`, `after={{mcp}}` (beschrieben in beiden Dateien) | `/api/api-tokens`, `/api/admin/api-tokens` mit eigenem Code über dieselbe Tabelle; die Prüfung beim Vorlegen bleibt `apitokens.authenticate` (`/api/v1`, nexdeck `/api/v1/dashboard`) |
| sicherung | 1.0.5 | `services/backup_hooks.py` (Format von 0.10.0: `nexcanvas-backup.json`, `database/nexcanvas.db` mit den ungefalteten Live-Änderungen in `board_updates`, `media/`, `secret.key`; Fakten `boards`, `files`; Befunde `would_add/change/remove`; Medienordner auch außerhalb des Datenordners), `services/backups.py` als Fassade (`NAME` der alten Namen), `routers/backups.py`; Start: `configure`, `tidy_at_start`, `warn_at_start`, `apply_pending` vor der Datenbank, `report_failed_restore`; neue Einstellung `backup_time` (03:00); Karte `StorageArea.tsx` | `/api/backups/*` über `legacy_router` mit `x-nexcanvas-password`, `name_pattern=True` (Muster vor der Passwortfrage wie 0.10.0); `PUT /api/settings` `backup_schedule`, `backup_keep` |

**Einstellungen** nach Bauplan: `pages/SettingsPage.tsx` mit `SettingsLayout`/`SettingsNav`/`SettingsPage` des Bausatzes,
Bereiche in `pages/settings/areas.ts`, Inhalt in `SettingsAreas.tsx`. Mein Konto: Profil, Sicherheit, Darstellung
(„Aussehen“ am Konto, dazu Startseite, Board, Arbeiten auf dem Board), Bereiche, Formen, Benachrichtigungen (seit
0.12.0), Verbindungen (API-Schlüssel). Teams gibt es seit 0.12.0 nicht mehr. Server: Allgemein (Grenzen, Funktionen für alle Konten, Sprachen), Verbindungen (Schnittstellen),
Anmeldung, Mail, Speicher und Sicherung, Formen für alle, Konten (Konten, Einladungen, Was du siehst, API-Schlüssel aller
Konten, Alle Bereiche), Log. Über nexcanvas. Hell/Dunkel gilt am Konto (`takeAccountTheme` beim Laden, auch der
Schalter im Kopf). Alte Adressen (`/settings?tab=…&sub=…`, `/account?tab=…`, `/account?linked=…`, `/about`) leiten um
(`formerAddress`, Test `areas.test.ts`); der Rückweg nach dem Verknüpfen und die Mail „Neue Anmeldung“ zeigen auf die
neuen Orte. Weg: `AccountPage`, `AboutPage`, `WhatsNew`, `lib/whatsNew`, `ApiTokens`, die alten Server-Karten
(Sicherung, Sprachen, Log, API-Token, Dateien, Öffentliche Seiten, Proxy-Hinweis) und 168 tote Texte.

**Bestand** (`tests/test_bestand.py`, nur hinter `AFTER_THE_CHANGE`, +98 Zeilen): Token von 0.10.0 stehen in der Liste
des Moduls und in der alten, ruhen beim Sperren über den neuen Weg und lesen danach wieder `/api/v1/dashboard`; eine
Sicherung in der Form von 0.10.0 mit der Datenbank von 0.10.0 wird gelistet (alt und neu), geprüft und zurückgespielt:
alle offenen Konten melden sich mit Passwort an, die Token lesen, das Foto ist da. Zusätzlich von Hand: eine mit dem Code
von `1e77f1e` gemachte Sicherung (Board, Foto) lässt sich mit dem neuen Code listen, prüfen und zurückspielen.

**Mutationen** (je Rückgabecode 1, zurückgenommen mit `git checkout`): `set_blocked` ohne Wirkung, `keys_of` leer,
Medien nicht ausgepackt, Fakt `boards` umbenannt, Datenbank nicht zurückkopiert, Sitzungen nicht beendet,
`name_pattern` aus, `formerAddress` (api → general, linked → profile), `update_check` der Einrichtung weg.

### Läufe Phase B (30.11.2026)

| Lauf | Ergebnis |
|---|---|
| Backend `pytest -q` | 1169 bestanden, 7 übersprungen (2 wie Phase A; schluessel: 3 ohne ausgedientes Extra, 1 ohne „KI erlaubt“; wasneu: 1 ohne veröffentlichte Beschreibung) |
| `ruff check .` | sauber |
| `npx tsc -b`, `npm run lint` | sauber |
| `vitest run --maxWorkers=3` | 52 Dateien, 523 Tests grün |
| `npm run build` | gebaut; `index` 786 kB (gzip 249 kB), Warnung wie bisher |
| `sync.py check` ui, konten, post, oidc, log, sicherung, sprachen, schluessel, updates, wasneu | ok |
| Playwright | nicht gelaufen (Bauphase); `e2e/nexoidc.spec.ts` auf `/settings/security`, `/settings/sign-in` |

### Für Phase C übrig

- Modul mcp an der beschriebenen Andockstelle; Karte „KI-Werkzeuge (MCP)“, MCP unter „Schnittstellen“.
- Fachkarten Teams, Formpakete und das Mitgliederfenster nutzen intern noch `pages/settings/ui.tsx` (FRAGEN B3). Erledigt: `ui.tsx` ist weg, Teams seit 0.12.0 auch.

### Durchgang „Module“, Phase C (30.11.2026)

Zweig `mcp-werkzeuge` (Phase M, `8d3590a`, `db04658`) mit `--no-ff` übernommen und an Phase A angepasst
(`live.push(…, account.name, account.id)`: der Verlauf hängt an der Konto-ID; Listen nennen `updated_by` mit dem
Namen von heute). Modul aus `bauplaene` `8f51e0e` per `tools/sync.py copy`, `check` aller elf Module grün. Kein
Modulfehler, kein Umweg mit `TODO`. Fragen C1 bis C10 in `nexcanvas-umbau/FRAGEN.md`.

| Modul | Fassung | was nexcanvas dafür gebaut hat | alte Wege (bleiben) |
|---|---|---|---|
| mcp | 1.1.5 | `models_mcp.py` (neue Tabellen `mcp_keys`, `mcp_clients`, `mcp_codes`, `mcp_spent`, `mcp_tool_rights`, `mcp_requests`, nur `create_all`), `services/mcp_store.py` (`McpStore` über `KeyStore`, Prüfung der Schlüssel über `nexschluessel.authenticate` mit Art `mcp`), `services/mcp.py` (`CONFIG`, acht Werkzeuge aus `mcp_tools`, Konto mit den Marken eines Tokens, Zeile der Rückfrage DE/EN, Mail „Ein Programm wartet auf dein Ja“), `routers/mcp.py` (Router des Moduls: `/api/mcp`, OAuth unter `/api/oauth`, `/.well-known/…`, `/api/connections/mcp/…`), `middleware.PROGRAM_PATHS`, Schalter `mcp_enabled` (aus) und `mcp_programs`/`mcp_max_level`/`mcp_blocked_tools`, Vorsilben `nxm_`/`nxmr_`/`nxmc_` im Log geschwärzt; Oberfläche `mcp/words.ts`, `mcp/Pages.tsx` (Zustimmung `/oauth/authorize`, Rückfrage `/mcp/requests/<id>`), `tokens/KeysCards.tsx` (`ToolsCard` mit `ToolRights` und `PendingRequests`, `McpOperatorSettings` in `after.mcp`), Wörter `mcp.*` de/en | nichts (nexcanvas hatte kein MCP); `/api/v1` und API-Token `nxa_` unverändert, ein API-Token öffnet `/api/mcp` nie |
| schluessel | 1.2.0 | zweite Art `mcp` (`nxm_`, lesen/schreiben, Bereiche, Programme zählen mit), `programs=True`, `mcp_path`, `key_id=str` (MCP-Schlüssel heißen `mcp-<n>`), Schalter `mcp`; `KeyStore` über beide Tabellen | API-Token behalten Zahl, Vorsilbe, Liste, alte Wege |

**Werkzeuge** (Bauplan „nexcanvas auf die Module“): `list_spaces`, `list_boards`, `read_board`, `search_boards` (read),
`add_note` (draft, Stufe write), `create_board`, `rename_board` (change), `trash_board` (risky, immer Rückfrage mit
`confirm`), dazu `request_status`. Jeder Aufruf lädt das Konto neu und setzt `via_key`, `key_spaces` (FRAGEN M5, Bauplan
C5): nie die Betreiberrechte der Oberfläche. `Refused` → `ToolError` (Satz der App), `LookupError` → „Not found.“.
„KI erlaubt“ gibt es in nexcanvas nicht (Entscheidung 10 nennt vier andere Apps): wie nexnotes immer ja.

**Orte** (Bauplan Einstellungen): Mein Konto › Verbindungen › „KI-Werkzeuge (MCP)“ (Platz 6, nach „API-Schlüssel“);
Server › Verbindungen › „Schnittstellen“ mit „MCP-Zugang“ und darunter den Einstellungen des Betreibers (E67).

**Konten**: Sperren/Löschen beendet verbundene Programme (E42), MCP-Schlüssel von Hand ruhen (E41); „Alle Zugänge
entfernen“ und endgültiges Löschen nehmen sie mit; „Noch Zugriff“ listet sie.

**Zusatzauftrag** (Browser-Durchlauf der Bau-Leitung): `roles.operator`/`roles.member` fehlten (Einstellungen zeigten
„roles.operator“), dazu `auth.reset.*Title/*Text` und `notices.operator_unlinked` bei Namensgleichheit (FRAGEN C10).

**Tests**: `tests/nexmcp` (Vertrag, Adapter `tests/nexmcp_adapter.py`), `tests/test_mcp_app.py` (Ende zu Ende über
HTTP: Schlüssel, `initialize`, `tools/list` = acht plus `request_status`, `read_board`, `add_note` kommt im offenen
Live-Dokument an, `trash_board` nur über Rückfrage mit `confirm`; Betreiber-Schlüssel ohne Betreiberrechte; Schlüssel
mit Bereichen; versteckte Rahmen; Mail der Rückfrage; Sperren), `test_bestand.py` (MCP auf einer Datenbank von 0.10.0
aus, ihre API-Token öffnen `/api/mcp` nie), `test_mcp_tools.py` (Verlauf an der Konto-ID); vitest `src/nexmcp.test.tsx`
(Vorlage), `src/mcp/mcp.test.tsx`, `src/pages/roleWords.test.tsx`.

**Mutationen** (je Rückgabecode 1, mit `git checkout` zurückgenommen; Werkzeug
`nexcanvas-umbau/scratch/C/mutationen.py`): `via_key` weg (M5), `key_spaces` weg, `trash_board` nicht gefährlich,
`PROGRAM_PATHS` leer, keine Mail, `Refused` als „Not found.“, Programme beim Sperren nicht beendet, Bereichswahl mit
Betreiberrechten, API-Token öffnet `/api/mcp`, versteckte Rahmen offen, Verlauf ohne Konto-ID, `mcp_enabled` ab Werk an,
`roles.operator` (en) und `roles.member` (de) fehlen, `auth.reset.expiredTitle` fehlt, Werkzeugwörter fehlen.

### Läufe Phase C (30.11.2026)

| Lauf | Ergebnis |
|---|---|
| Backend `pytest -q` | 1234 bestanden, 12 übersprungen (7 wie Phase B; nexmcp 5: ältere Fassung ohne MCP und ohne OAuth, Schalter war nie an, kein „KI erlaubt“, kein Werkzeug mit Extra); davon `tests/nexmcp` 42 + 5 übersprungen |
| `ruff check .` | sauber (nexmcp samt Vertragstests ausgenommen wie die übrigen Module) |
| `npx tsc -b`, `npm run lint` | sauber |
| `vitest run --maxWorkers=2` | 55 Dateien, 555 Tests grün |
| `npm run build` | gebaut; `index` 823 kB, Warnung wie bisher |
| `sync.py check` ui, konten, post, oidc, log, sicherung, sprachen, schluessel, updates, wasneu, mcp | ok |
| Playwright | nicht gelaufen (Bauphase); kein Spec betroffen (`e2e/nexoidc.spec.ts` berührt MCP nicht) |

### Nachzug konten 1.2.0 und post 1.2.0 (30.11.2026)

Aus `bauplaene` `ef5c941` (GitHub), je `tools/sync.py copy`, `check` aller elf Module grün. Wie nexnotes `4db83b6`
und `e774118`.

| Was | Wo in nexcanvas |
|---|---|
| Browsersprache am Konto | die eigene Spalte `accounts.browser_language` (seit 0.3.0), Werte bleiben; `KontenStore` liest sie, schreibt sie mit `add_account` und `set_browser_language`; `first_operator` = ältester Betreiber, weder gesperrt noch gelöscht |
| bei jeder Anmeldung | `auth.sign_in` (Passwort, Code-Schritt, Passkey, Anbieter, nach Einrichtung und Einladung) gibt `Accept-Language` an `profiles.note_browser_language`; `mailer.note_browser_language` ist weg |
| Einrichtung, Einladung | `setup(browser=)`, `accept_invite(browser=)` |
| Mail-Sprache | `mailer.mail_language(db, account_id)` = `language_for(*mail_languages(store, account))` für Kontenmails (`kontenpost`), Briefe (`PostStore.recipient`) und MCP-Rückfragen (`mcp.py`); Einladung `mailer.invite_language` (Konto mit der Adresse, sonst eigene Sprache der Einladenden, Seite, Rest ihrer Kette); Testmail `language_for` mit `sender_languages`. Französisch zählt jetzt mit (Texte im Post-Modul) |
| Feld Sprache im Profil | `languageField` des Moduls in `AccountTab.tsx`; eigene Texte `me.looks.*` sind weg |

Tests: Vertragstest `tests/nexkonten/test_nexkonten_language.py` (Adapter `sign_in_speaking`,
`accept_invite_speaking`, `mail_language`), Vitest-Vorlage `src/nexkonten.language.test.tsx`, in
`test_mail_language.py` die Kette, Einrichtung, Einladung, „Neue Anmeldung“ in der Browsersprache und die Briefe,
`test_bestand.py` die Spalte von 0.10.0. Gegenproben: Anmeldung ohne `note_browser_language`, Store ohne die Spalte,
Briefe ohne Kette, Feld mit `i18n.language` je rot (RC 1). `browser=` an der Einladung allein fängt kein Test: die
Anmeldung gleich danach hält dieselbe Sprache fest.

Läufe: Backend `pytest -q` 1252 bestanden, 12 übersprungen (wie Phase C); `ruff check .`, `tsc -b`, `npm run lint`
sauber; `vitest run` 56 Dateien, 560 Tests grün; `npm run build` gebaut.
