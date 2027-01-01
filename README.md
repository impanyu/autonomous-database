# Autonomous Database

An agent-native data platform. Three parts, each in its own folder:

- `platform/` — the platform itself: layers, classes and objects, the language and its shell, sources and feeds,
  files, search and relations, jobs and messages, users and keys, connections to a user's own accounts, the console,
  and the agent that comes with it. It runs alone, with no library and no agent.
- `sources/` — the source library: sources studied one by one and written in code. It reaches only the platform.
- `classes/` — the class library: classes that come ready-made, with the feeds that fill them from the source library.

`serve.ts` starts them together.

    npm install
    npm run build
    PLATFORM_DB_URL=postgres://…  PLATFORM_PORT=8080  npm start

Without `PLATFORM_DB_URL` it runs on a database in memory, to try it out. The first start prints the first
administrator's key once; open `http://localhost:8080/` and enter it.

Set where it is started, as needed: `PLATFORM_FILES_DIR` or `PLATFORM_FILES_BUCKET` (where files are kept),
`PLATFORM_SECRET_KEY` (to keep users' own keys, sealed), `PLATFORM_URL` (its public address, for signing in at
sources), `PLATFORM_AGENTS=on` (agents take work; needs a model resource that serves "think").

## First steps

In the console, or from any program — every call is one method of one class, with the key as a bearer token:

    curl -X POST localhost:8080/call -H "authorization: Bearer $KEY" -H 'content-type: application/json' \
      -d '{"method":"class.install","args":{"ids":["volcano"]}}'      # a ready-made class, its source and its feed
    … -d '{"method":"feed.run","args":{"id":"volcano-list"}}'          # fill it now (it also runs by itself)
    … -d '{"method":"volcano.list","args":{"q":"fuji"}}'               # find by words

- **The API and the language** — [docs/api.md](docs/api.md): the doors, every argument of `list`, the language, roles.
- **Agents from outside** — `POST /mcp` is a Model Context Protocol server: an agent with a key uses the platform as tools.
- **Classes and objects** — `class.library` lists the ready-made classes; `class.define` makes your own.
- **Sources** — `source.library({q})` finds among the studied sources; `source.install` brings one in.
- **Your own accounts** — the console's *My accounts* connects a shop or payment account; what comes through it is
  readable by its owner only.
- **Agents** — start with `PLATFORM_AGENTS=on`, add a model in *Agents and models* (an OpenAI-compatible address,
  the model's name, the *name* of its key), and send a layer a request in plain words. With agents off, everything
  above works the same: the platform is a complete data system on its own.

## What comes ready

The standard library, listed in full in [docs/reference.md](docs/reference.md#the-standard-library):

- **Models on your own GPUs** — a model whose address is the word `pool` is served by workers that pull its requests
  from the platform over outbound HTTPS (`platform/bin/pool-worker.mjs`, beside vLLM, Ollama or llama.cpp on a lab
  machine or a cluster job): no port to open. Workers show `PLATFORM_POOL_TOKEN`; with none checking in the model is passed over.
- **Sources** — about 1,000 studied sources (open data portals, statistics offices, science, markets), 104 of them a
  user's own business accounts connected with their own key — shops, payments, accounting, CRM, help desks, trackers,
  forms, scheduling, HR, time tracking, mailing, adverts, analytics: `source.library({q})`.
- **Classes made ready** — 232 classes (`class.library`), 20 of them a business's own with their feeds — orders,
  customers, products, payments, invoices, deals, companies, subscriptions, tickets, work items, form responses,
  bookings, employees, time off, tracked time, campaigns, adverts, traffic — each filled from whichever accounts its user connected;
  and 13 that people keep themselves through pages (`@entries members`: what one adds is theirs) — notes, a reading record that reads each
  address kept, things to do, feedback, journal, expense claims, requests, ideas, questions, meeting notes, enquiries, files handed in, decisions.
- **Refinery tools** — 248 tools the language calls: statistics, forecasts, tests, text, dates, places, matching,
  business measures (customers, aging, cohorts, variance, margin, break-even, worth), learning from rows, and models as tools.
- **Jobs made ready** — 56 pipelines (`job.library`): one call makes an ordinary job of a class — summaries, trends,
  anomalies, seasons, duplicates, customer kinds, funnels, what goes together, orders matched to payments, reorder points, checks of completeness, ranges and references.
- **Pages made ready** — 94 patterns (`page.library({class})` says which fit a class): list, detail, overview, map,
  world, timeline, board, cards, gallery, trend, steady, spread, top, cross, reader, network, tree, findings, or `site` for a whole set;
  and pages that take input — a form, a line to jot into, a checklist, a mark out of five, addresses kept to read, a shared board, files handed in, a desk to write at, a desk with tabs.
  and pages that decide, hand over or hang up — approvals, two dates set together, a week by the hour, a number pad, a scale of marks, status lights, a price list, tickets, labels to scan, seats, standings, ticks and crosses, a notice board.
  and pages worked by hand or read as a picture — a pin on a map, tags put on, dates put off, a stopwatch, an order made by hand, rows pasted at once, lines that add up to a bill, a conversation, shares of a hundred, stars, before and after, who reports to whom.
  and pages read as shares, places and courses, or as a document — a mosaic of two shares, cohorts that stay, who overtook whom, a pictogram, one small chart for each, letters, certificates, methods step by step, contact cards, a changelog, a glossary, plans to choose between.
- **Components** — 146 ways to show a block — tables, charts, maps, 3D, media, files, records — and to take input: form, quick entry, rating, checklist, file upload, writing desk;
  a block that shows rows may let their owner change or delete them (`edit`, `remove`). Everything entered goes through `page.enter`, as the person looking.

From nothing to pages, without an agent:

    … -d '{"method":"class.define","args":{"reason":"our orders","source":"class order {\n  @layer data\n  customer: text, indexed\n  day: date\n  amount: number\n  status: text, indexed\n}"}}'
    … -d '{"method":"order.create","args":{"reason":"first rows","items":[{"id":"o1","data":{"customer":"Acme","day":"2026-11-03","amount":120,"status":"paid"}}]}}'
    … -d '{"method":"job.install","args":{"id":"refine.summary","params":{"class":"order","field":"amount","by":["status"]},"reason":"a first look"}}'
    … -d '{"method":"job.run","args":{"id":"refine.summary_order"}}'      # what it finds is kept as findings
    … -d '{"method":"page.install","args":{"id":"site","params":{"class":"order"},"audience":"members","reason":"pages for orders"}}'

The pages are then in the console (`#/page/order_overview`), and each is an ordinary page that can be changed.

    npm test          # the three suites
    PLATFORM_TEST_DB_URL=postgres://… npm test   # the same, on a real PostgreSQL (a database per suite, dropped after)
    npm run typecheck

## Licence

Apache License 2.0 — see `LICENSE`. Each source in the library keeps its own terms, written in its description: the licence here covers the code, not the data a source gives.
