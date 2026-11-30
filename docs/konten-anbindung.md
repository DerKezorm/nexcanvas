# Anbindung der Kontenmodule an nexcanvas

Stand 30.11.2026, Zweig `module` (Phase A „Konten“ des Plans „nexcanvas auf die Module“, Auftrag in
`nexcanvas-umbau/AUFTRAG.md`). Vorbild ist nexnotes (`docs/konten-anbindung.md` dort, Abschnitt 0). Fragen und
Entscheidungen stehen in `nexcanvas-umbau/FRAGEN.md`, Abschnitt „Phase A (Konten)“.

## 0. Was gebaut ist / was fehlt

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

### Für Phase B übrig

- Gerüst der Einstellungen (`SettingsLayout`, `/settings/<slug>`) statt der heutigen Reiter `?tab=…&sub=…`; die
  Zielorte der Kontenseiten stehen in `pages/settings/areas.ts` und ziehen dann um.
- „Aussehen“ (`AppearanceCard` des Moduls, Spalte `accounts.theme` und `PUT /api/me/theme` sind da, die Oberfläche
  nicht).
- log, sicherung, sprachen, schluessel, updates, wasneu (nicht angefasst; Sicherungen, Sprachen, Log, API-Token und
  Über bleiben die Karten von 0.10.0, nur ohne nexsuite).
- Playwright-Lauf samt der übrigen Specs.
