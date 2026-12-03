# The nexcanvas API

Programs such as n8n or your own scripts read nexcanvas over `/api/v1`: the boards,
numbers for a dashboard and a small picture of a board. The API only reads; nothing under `/api/v1` changes a board.

## Switching it on

API keys (called tokens below) are off until the operator switches them on, under **Server › Connections ›
Interfaces**. Then every account makes its own under **My account › Connections › API keys**:

- A token reads what its account may read, never more. It can be limited to some spaces.
- It runs out after 30, 90 or 365 days, or never. The list marks a token a week before it runs out.
- It is shown once, right after it was made. nexcanvas keeps only a checksum.
- The operator sees every token (never the token itself) under **Server › Accounts › API keys of all accounts** and
  can block one, and unblock it again.
- An account locked for a while after wrong passwords keeps its tokens: a stranger guessing cannot switch off your
  programs. Blocking the account or deleting it ends them.

## Asking

Every request carries the token in a header:

```
Authorization: Bearer nxa_…
```

A request that carries an `Origin` header is refused (403): the API is for programs, not web pages. The answers are
JSON, the picture of a board is SVG.

| Answer | Code | Meaning |
|---|---|---|
| 401 | `api_off` | The operator has not switched API tokens on. |
| 401 | `token_invalid` | No such token, or it ran out, was deleted or blocked by the operator, its account is blocked or deleted, or the operator requires a second factor its account has not set up yet. |
| 403 | `origin_refused` | The request came from a web page. |
| 404 | `not_found` | No such board or space, or the token may not read it. Both answer the same. |
| 429 | `slow_down` | More than 600 requests in a minute with this token; `Retry-After` says when to go on. |

Errors look like `{"detail": {"code": "token_invalid", "message": "No valid API token."}}`.

## Routes

### `GET /api/v1/me`

Who the token speaks for: `name`, `display_name`, `level` (always `read`), `spaces` (the names of the spaces it may
read) and the nexcanvas `version`.

### `GET /api/v1/spaces`

The spaces the token may read: `id`, `name`, `color`, `boards` (how many), `role` (`read`, `write` or `manage`, the
account's right there, as 0.10.0 named it) and, since 0.11.0, `level` (the same right by the names shared by every nex
app: `read`, `edit` or `manage`).

### `GET /api/v1/boards`

Boards the token may read, the ones changed last first.

| Parameter | Default | |
|---|---|---|
| `space` | all | Only the boards of this space (its `id`). |
| `order` | `updated` | `updated` or `title`. |
| `limit` | 50 | 1 to 200. |

Each board: `id`, `title`, `space_id`, `space`, `created_at`, `updated_at` (ISO 8601, UTC), `updated_by` (the account
name of whoever changed it last), `items` (how many things are on it), `url` (where it opens in the browser) and
`picture` (the path of its picture, see below).

### `GET /api/v1/boards/{id}`

One board, as in the list.

### `GET /api/v1/boards/{id}/picture.svg`

The board as a small picture, as the overview in the app shows it: shapes, notes, frames and drawings as they are;
words, photos, files and links as plain boxes. 16 to 10, on the board's own background colour.
What lies in a hidden frame is left out when the token's account may only read the space.

| Parameter | Default | |
|---|---|---|
| `look` | `dark` | `dark` or `light`, the looks of the app. |
| `width` | 480 | 120 to 1600 pixels. |

The answer is `image/svg+xml` with a policy that lets nothing in it run or load. It may be kept for 30 seconds.

### `GET /api/v1/dashboard`

Numbers for a dashboard card:

```json
{
  "spaces": 2,
  "boards": 14,
  "changed_today": 3,
  "changed_week": 6,
  "recent": [ … the five boards changed last, as in the list … ]
}
```

"Today" is the server's day.

## For other nex apps

nexnotes (and only nexnotes) reads boards over a connection made with a click under My account › Connections (the
purpose "Boards sehen"), never with an API token. These two routes take only the token of such a connection, and only
see the spaces the account gave it.

### `GET /api/v1/board-cards`

| Parameter | Default | |
|---|---|---|
| `q` | | Words in the board's name or on it. Without words: the boards changed last. |
| `id` | | One or more board ids (repeated, at most 50): these boards in that order, any gone left out. |
| `limit` | 20 | 1 to 50. |

```json
{
  "boards": [
    {"id": "…", "title": "Garden plan", "space": {"name": "Home", "symbol": "house", "color": "#ff8a70"},
     "updated": "2026-12-03T10:00:00+00:00", "picture": "/api/v1/board-cards/…/picture", "open": "/b/…"}
  ],
  "more": false
}
```

A board names nothing else: never what lies on it.

### `GET /api/v1/board-cards/{id}/picture`

The picture of a board as JSON, `{"type": "image/svg+xml", "svg": "<svg …>", "updated": "…"}`, with `look` and
`width` as for `picture.svg`. What lies in a hidden frame is always left out, whatever right the account has.

## A dashboard card

A card that shows the boards changed last asks `/api/v1/dashboard` now and then (a minute is plenty) and shows the
`recent` boards with their pictures: the picture of each is `picture` after the server's address, fetched with the
same header. A click opens `url`.

## AI tools (MCP)

AI programs (any MCP client) talk to nexcanvas at `POST /api/mcp`: JSON-RPC 2.0 over HTTP
without streams, protocol versions `2025-06-18`, `2025-03-26` and `2024-11-05`. "MCP access" is off until the
operator switches it on under **Server › Connections › Interfaces**; while it is off, `/api/mcp` answers 404.

A program signs in one of two ways, both under **My account › Connections › AI tools (MCP)**:

- **Connect**: the program registers itself and sends you to nexcanvas (OAuth with PKCE, metadata at
  `/.well-known/oauth-authorization-server`, the routes under `/api/oauth/`). You choose "read only" or "read and
  write" and the spaces it may see. The operator can turn connecting off.
- **An MCP key** (`nxm_…`) you make by hand, with the same choice, running out after 30, 90 or 365 days or never.
  An API key (`nxa_…`) never opens `/api/mcp`.

A client with a key asks the address `https://canvas.example.com/api/mcp` with the header
`Authorization: Bearer nxm_…`; the card shows both to copy right after the key was made.

A key acts as its account and never sees more: only the spaces it was given, never the operator's view of other
people's spaces. Content under a hidden frame is left out unless the account may look inside in the browser.

| Tool | Level | What |
|---|---|---|
| `list_spaces` | read | the spaces with your right (`read`, `edit` or `manage`), how many boards, the templates of each |
| `list_boards` | read | boards, changed last first; in one space or with words in the name |
| `read_board` | read | a board with the things on it: kind, text, colour, place, size, the frame each lies in |
| `search_boards` | read | words in board names and in the texts on boards |
| `add_note` | write | a sticky note or a text, into a frame or at a free place; open boards show it at once |
| `create_board` | write | a new board in a space, empty or from an own template of the space or the server |
| `rename_board` | write | a new name for a board |
| `trash_board` | write | the board into the trash of its space; always waits for your yes |
| `request_status` | read | what came of a request that waited for a yes |

Each tool can be set to allow, ask or deny per key ("Rights per tool"). A call that asks waits up to 24 hours under
"Waiting requests" and on its own page `/mcp/requests/<id>`; where your account has a confirmed mail address and the
server a mail server, a mail tells you. Putting a board into the trash takes a second yes.

## The promise

What is under `/api/v1` stays as it is: new fields may come, nothing is renamed or taken away. A change that would
break a program goes to `/api/v2` beside it.
