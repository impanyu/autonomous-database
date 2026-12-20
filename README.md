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

    npm test          # the three suites
    PLATFORM_TEST_DB_URL=postgres://… npm test   # the same, on a real PostgreSQL (a database per suite, dropped after)
    npm run typecheck

## Licence

Apache License 2.0 — see `LICENSE`. Each source in the library keeps its own terms, written in its description: the licence here covers the code, not the data a source gives.
