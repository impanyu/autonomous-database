# The API and the language

Everything is done through the same few doors, as the user whose key is sent
(`Authorization: Bearer <key>`). Answers are JSON: `{"ok": true, …}` or `{"ok": false, "error": "what to do"}`.
A refusal is HTTP 400 (401 without a valid key, 413 too large); a fault
inside the platform is 500 and is written to its log.

| Door | Body | Answers |
|---|---|---|
| `POST /call` | `{"method": "<class>.<method>", "args": {…}}` | `{"ok": true, "result": …, "run"}` |
| `POST /run` | `{"source": "<a script>", "args": …}` | `{"ok": true, "result": <what the script returned>, "calls", "steps", "ms", "prints", "run"}` |
| `POST /files?name=sales.csv` | the file itself, as the body (not a form) | `{"ok": true, "file": {id, name, size, …}}` |
| `POST /mcp` | a Model Context Protocol message | the same doors as tools, for an agent from outside (below) |
| `GET /classes` (`?name=city`) | | the classes the caller reaches, with fields and methods |
| `GET /me` | | who the caller is: `who`, `writes`, `reads`, `admin` |
| `GET /health` | | `{"ok": true}`, without a key |
| `POST /ask` | `{"question": "…", "history"?: [{"q", "a"}]}` | a question in a person's own words, answered from the data: `answer`, and `steps` (the scripts that were run to find it out). It runs as the caller and only reads — what the caller may not read it cannot read, and it changes nothing. There when a model serves "think" and agents are on (`GET /me` says `conversation`); a person's questions stop at `PLATFORM_CHAT_PER_DAY` model calls a day (200) |
| `GET /signin` | | where an organization's sign-in is set up: sends a person there; they come back to `/signin/back` and into the console with a key of their own user that ends after twelve hours. `GET /signin/how` says whether one is set up. Without a key |
| `GET /` | | the console |

    curl -X POST $URL/call -H "authorization: Bearer $KEY" -H 'content-type: application/json' \
      -d '{"method":"city.list","args":{"where":{"country":"FR"},"sort":"-population","limit":10}}'
    curl -X POST "$URL/files?name=sales.csv" -H "authorization: Bearer $KEY" --data-binary @sales.csv
    curl -X POST $URL/call … -d '{"method":"sale.import","args":{"file":"<the file id>","key":"order_no","reason":"December sales"}}'

A request is at most 2 MB; a file at most `PLATFORM_FILE_MAX_MB` (64). A file that says something (txt, md, csv, json, html,
xml, a PDF, a Word file…) is found by what it says: `file.list({q: "dredging contract"})`.

What a file holds is read by the platform, whatever it is: `file.inspect({id})` gives its rows and columns, and
`<class>.import({file, reason})` takes them into a class. A file with more than one part is told which is meant with
`how` — the same words a source's operation uses (below): `{how: {sheet: "2024"}}`, `{how: {table: 2}}`,
`{how: {entry: "data.csv"}}`, `{how: {read: "text"}}`.

### A person's own files

Everyone signed in has files of their own, in folders, beside what the source layer takes (`platform/drive.ts`). They are
objects of the class `file` like any other — a folder is a file with `folder: true` and no bytes; `owner`, `parent`,
`trashed`, `shared` say whose it is and where it sits — reached through calls that decide for themselves what the
caller may see: a member acts on their own files and reads what is shared with them, those who read the source layer also
see what it took (`sources`), an administrator opens anyone's with `of`. A key that only reads only reads.

| Call | Told | Answers |
|---|---|---|
| `file.browse` | `{at?: "mine" \| "shared" \| "attached" \| "sources" \| "bin", folder?, of?, sort?: "name" \| "-name" \| "changed" \| "-changed" \| "size" \| "-size", limit? (100; 200 at most), offset?}` | `{at, of?, folder, path: [{id, name}], rows: [file], total, limit, offset, next?, write}` — folders first, then by name; `path` starts at the source layer (`id: null`) |
| `file.tree` | `{at?: "mine" \| "shared", of?}` | `{at, root: {id: null, name}, rows: [{id, name, parent, shared}], total, cut?}` — folders only, 2,000 at most |
| `file.find` | `{q?, type?: [kinds], owner?, at?: "mine" \| "shared" \| "sources", changed?: {gte, lte}, size?: {gte, lte}, sort?, limit? (50), offset?}` | `{q, rows: [file + {at, of?, path, match?: "name" \| "content"}], total, limit, offset, next?}` |
| `file.folder` | `{name, parent?, of?}` | the new folder (a file) |
| `file.rename` | `{id, name}` | the file (`unchanged: true` when it was so already) |
| `file.move` | `{id, to?}` — `to` left out: to the top | the file |
| `file.trash` / `file.put_back` | `{id}` | the file, with `binned` / `put_back`: how many went with it |
| `file.erase` | `{id}` or `{all: true, of?}` — only what is in the bin | `{erased, ids, contents_removed}` |
| `file.share` | `{id, with: ["amy"]  \|  "members"  \|  []}` | the file |
| `file.look` | `{id, how?, version?}` | what the file holds, read for looking at it: `{kind: workbook, parts, part, columns, rows, total}` (the sheets and one of them — `how: {sheet}`), `{kind: word, tables, rows: [{text}]}` (`how: {table: 1}` for a table in it), `{kind: slides, rows: [{slide, title, text}]}`, `{kind: zip, rows: [{name, size}]}` (`how: {entry}` reads one entry), `{kind: pdf\|text, rows: [{line, text}]}`, `{kind: table, columns, rows}`; the first 2,000 rows, `cut: true` when there are more |
| `file.parts` | `{id, how?}` | the words of an Office file by their places: `{kind: word\|slides\|workbook, version, parts: [{at, text, slide?, formula?, within?}], total, sheets?, sheet?}` — `p1`, `p2`… the paragraphs of a Word file, `s1.p1` those of a slide, `B3` the cells of one sheet (`how: {sheet}`) |
| `file.edit` | `{id, changes: [{at, text}], how?, version?}` | the words at those places changed, nothing else of the file: the file, one version on, with `changed` and `same`; a cell worked out by a formula is refused; with `version`, refused when the file has moved on since its words were read |
| `drive.list` | `{}` | the cloud drives a file can be sent to: `{rows: [{id, title, allowed, signed_in, most}]}`. `allowed` is what the operator said by naming the drive in `PLATFORM_DRIVES_OUT` where the platform is started (`dropbox`, `google_drive`, `onedrive`; none unless said); `signed_in` whether the caller has connected their own account there (`connection.begin`) |
| `file.send` | `{id, to?}` | a file of the caller's own sent to their own account at a drive, to be worked on in that drive's editor; the answer carries `out: {drive, id, rev, url, at}` — `url` is where it opens. Sent again it replaces what was sent. Refused for a file marked to stay or lying in a folder that is, for a drive not allowed, and for files over the drive's single-request size (Dropbox 150 MB, Google Drive 5 MB, OneDrive 250 MB) |
| `connection.let_write` | `{id, programs}` | which programs may write through the caller's own connection: a program named here may `file.send` that person's own files to that drive for them, where the operator allows the drive. Said by the person alone, in person — no agent, no administrator, no other user can; `{programs: []}` takes it back. Every sending is kept in the file's history under the program's name |
| `file.fetch` | `{id}` | what the drive holds now becomes a new version here (`fetched: true`), or `unchanged: true` when it is the same |
| `file.stay` | `{id, stays}` | `stays: true` marks a file or a folder to stay in the platform: it is not sent to any drive, nor is anything in the folder; `false` lifts it |
| `file.versions` | `{id}` | `{id, name, versions: [{version, at, by, why, size, current}]}`, newest first |
| `file.revert` | `{id, version}` | the file, one version on |

### What is said about an object

| call | arguments | answers |
|---|---|---|
| `comment.of` | `{about: "<class>:<id>"}` | `{about, rows: [{id, text, by, at, mine?}], total}`, oldest first — for whoever may read the object |
| `comment.add` | `{about, text}` | the comment; whoever may read the object may say something about it |
| `comment.remove` | `{id}` | `{id, removed: true}`; the one who said it, or an administrator |

A file, wherever it is listed: `{id, name, folder, type, kind, size, changed, owner, parent, shared, from?, trashed?,
note?, version}`; a folder has `items` in place of `kind` and `size`. `type` is the kind of thing by the ending of the
name (table, text, image, pdf, doc, sheet, slides, audio, video, geo, model, archive, code, other, folder — the table
`FILE_TYPES` in `drive.ts`); `kind` is what it is served as. Under `attached` the folders are classes (`folder:
"<class>"`) and records (`folder: "<class>/<record>"`), and a file there also says `class`, `record` and `field`.

    POST /files?name=report.pdf&at=mine            the body is the file: kept at the top of the sender's files
    POST /files?name=report.pdf&folder=<id>        … in that folder (&of=<user>: an administrator, for that person)
    POST /files?replace=<id>                       the body is new content of that file: the same file, one version on
    GET  /files/<id>                               its bytes: the owner, those it is shared with (itself or a folder above it),
                                                   those who may read a record that names it, the administrators, those who read the source layer
    GET  /files/<id>?version=<n>                   its content at an earlier version      ?download=1   to save, not to show

A name already taken in a folder is never refused or written over: the newcomer gets ` (2)`, ` (3)` … before its
ending — sending, making a folder, renaming, moving and putting back alike; the answer says the name it got. Folders
go 12 deep. A folder put in the bin goes with all that is in it and comes back with it. Every change is an ordinary
change of the object (`file.history({id})`), made by whoever did it, with why.

## For an agent from outside

`POST /mcp` speaks the Model Context Protocol (streamable HTTP, one JSON answer a message), so an agent that takes
MCP servers uses the platform directly, as the user whose key it sends:

    claude mcp add --transport http mydata https://<your address>/mcp --header "Authorization: Bearer <key>"

Checked with the official MCP client library (TypeScript SDK 1.29). It offers three tools: `classes` (what the key reaches), `call` (one method) and `run` (a script; not for
members). Give the agent a user of its own with the narrowest role — or a key that only reads.

## The methods every class has

| Method | Arguments |
|---|---|
| `get` | `id`; `at` (a date, or `-30m`, `-2h`, `-7d`: as it was then). Answers the object, or `null` when there is none |
| `list` | see below |
| `create` | `id` (optional: one is given), `data: {field: value}`, `reason`; `items: [{id, data}]` makes several; `readers`, `writers` (who else, by user id) |
| `update` | `id`, `data` (only the fields that change; `null` empties one), `reason`. Many at once: `where` (as in `list`; `{}` is every object) in place of `id`, up to 5,000 a call; `dry: true` only says which |
| `delete` | `id`, `reason`. Many at once: `where` in place of `id`, `dry`. An object that others of its layer point to (a `ref` field of theirs) stays until they point elsewhere |
| `history` | `id`, `limit`: every version, with who, why, and each field's old and new value |
| `restore` | `id`, and `version` or `at`; `dry: true` shows what would change; `reason` |
| `import` | `file`, `key` (the column that names each object), `map: {field: "column"}`, `dry`, `reason` |
| `related` | `id`, `rel`, `direction` (`out`, `in`, `both`), `depth`, `to` (a class), `limit` |

An argument a method does not have is refused, and a yes/no argument (`dry`, `count`, `read_only`…) is `true` or
`false` and nothing else — a dry run asked for with `"yes"` is refused, never run for real. `dry: true` works on one
object as on many. Every write names its `reason` (at least three letters): it is kept with the change. Every answer
of `/call` and `/run` names its `run`: `task.undo({id: "<run>", reason})` takes back what that call or script changed
(5,000 objects a call; it says when there is more).

### list

| Argument | |
|---|---|
| `where` | `{field: value}`, or `{field: {op: value}}` with `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `in` (a list), `contains`, `prefix`, `empty` (true/false); on a `place`, `within: {lat, lon, km}` — the objects within that distance of the point, nearest first. Several fields are all required; `{"or": [{…}, {…}]}` gives alternatives. A date may be relative: `{"created_at": {"gt": "-7d"}}` |
| `q` | Words to find, in the fields the class marks `searchable` |
| `near` | A sentence: the nearest in meaning, in fields marked `semantic` (needs a model that embeds) |
| `sort` | A field, or a list of them; `-field` for largest first |
| `fields` | Only these fields |
| `limit`, `offset` | At most 500 a call (default 50). The answer says `more: "offset: 50"` when there is a next page |
| `count` | `true`: the answer also has `total`, the number that match |
| `group`, `agg` | `{"group": ["country"], "agg": {"n": "count", "people": "sum:population"}}`; functions `count`, `sum`, `avg`, `min`, `max`. Sorted by its own columns (`"sort": "-n"`), paged with `limit`/`offset`, `more: true` when there is more |
| `at` | The class as it was at a moment (not for members) |

The answer is `{"rows": […]}`.

Rows a caller holds are taken the same way as a file's: `city.import({rows: [{id: "osaka", population: 2700000}], key: "id", reason})`
makes what is not there, changes what differs and leaves what is the same.

## The language

A script is a text in the platform's own small language, run as the caller. It can do one thing: call the methods of
the classes the caller reaches. There are no files, no network, no modules and no other language in it.

    let big = city.list({where: {population: {gt: 1000000}}, sort: "-population", limit: 5}).rows
    for (const c of big) { print(c.name, c.population) }
    return big.map(c => c.name)

- **What it returns** is what `return` gives; a script without one returns nothing (`null`). `print(…)` lines come
  back in `prints`.
- **Written like JavaScript**: `let`/`const`, `if`/`else`, `for … of`, counting loops, `while`, functions and arrow
  functions, template strings, `try`/`catch`, `?.`, `??`, list and object literals, the usual list methods
  (`map`, `filter`, `find`, `some`, `every`, `reduce`, `includes`, `slice`, `join`, `sort`…).
- **Calls**: `city.get({id: "paris"})`; `new city({id: "lyon", name: "Lyon"}, "why")` creates; on an object,
  `c.raise(30)` calls a method of its class.
- **Built in**: `len`, `range`, `keys`, `values`, `entries`, `str`, `num`, `int`, `round`, `floor`, `ceil`, `abs`,
  `min`, `max`, `sum`, `contains`, `join`, `split`, `lower`, `upper`, `trim`, `slice`, `sort`, `unique`, `push`,
  `type`, `isList`, `json`, `parse`, `now()` (this moment, ISO 8601), `today()`, `ms()` (milliseconds), `day(x, n)` (the day of a date, moved n days), `weekday(x)`,
  `print`, `stop("why", evidence)` (ends the run as stopped), `run("<job id>", args)` (runs a job's script).
- Messages, in a program's own run. `send({to, body, topic?, about?, priority?})` (or `send(to, body)`) sends a message
  to a program (its id, `"layer.name"`: the message starts one run of it, told `{trigger: "call", message: {topic,
  target, from}, …body}`), to an agent, to a layer, or to the administrators, and gives the id of the **request** it
  made there. `wait(id, {within?})` is the reply to it: what the program returned, or what the agent ended its work
  with. The run pauses at the wait — it holds nothing meanwhile, and the same program may have many runs paused at
  once — and goes on from there when the reply is in; each reply finds the one run that waits for it by the request's
  id. A request that failed, was cancelled, or did not answer in time (`within: "30m" | "2h" | "3d"`; a day when not
  said, 30 days at most) fails at the wait, where `try`/`catch` takes it. `wait([ids])` gives every reply in the order
  asked; `wait([ids], {any: true})` the first to end, as `{id, ok, result, error}`. `cancel(id)` calls a request off,
  with everything it asked of others in turn. A paused run keeps what it was told so far (at most 4 MB) and is told it
  again when it goes on: what it did before the wait is not done twice.
  The usual names are read as these: `Object.keys`, `Math.round`, `JSON.stringify`, `JSON.parse`, `console.log`,
  `Number`, `String`, `parseInt`, `parseFloat`, `Array.isArray`, `Date.now`. There is no `Date`, `Math.random`,
  `fetch` or `require`.
- **In a method**: `this` is the object it was called on, `self` its class (the subclass, when called on one),
  `super.<method>()` the method of the class it extends, and the parameters by name. **In a job**: `args.trigger`
  (`timer`, `message`, `manual`) and `args.message`.
- **What a run reaches is settled when it starts**: a class defined by a run is called from the next run, not from
  the same one.
- **Budget**: 2,000 calls, 20,000,000 steps and 30 minutes a run (a job may be given less); large lists and texts cost
  steps by their size, and all that a run makes may hold 5,000,000 items. A run that passes it stops and says so.
- **One piece of work, not a transaction**: each call is kept as it is made, so a script that fails halfway leaves
  what it had written. Every answer names its `run`; `task.undo({id: "<run>", reason})` takes back everything that
  run changed (`dry: true` shows what would go back).

## Classes, in the language

    class building {
      @layer data
      @means "A building"
      name:     text, required, searchable "What it is called"
      height:   number "Metres"
      city:     ref city
      approved: flag, by audit, needed_for demolish "Audit has looked at it"
      method raise(by) { self.update({id: this.id, data: {height: this.height + by}, reason: "raised"}) }
      static method tallest(n) { return self.list({sort: "-height", limit: n}).rows }
    }
    class tower extends building {
      floors: number
    }

Given to `class.define({source, reason})`, each field and method on a line of its own. Field types: `text`, `number`, `flag`, `date`, `list`, `json`,
`ref <class>`, `place` (`{lat, lon}` in degrees; `"48.85, 2.35"` is read too). Marks: `required`, `unique`, `indexed`, `searchable`, `semantic`. `called "…"` gives the words the field is shown under where the key cannot be those words (`column_1: text, called "姓名"`). A field `by <layer>` is a yes/no
that only that layer sets, cleared whenever the object changes; `needed_for <method>` refuses the method until it
is true — for the class and every class that extends it. A class with objects changes where its objects allow it: a field is added at
any time; it is removed, or changes its type, once no object holds a value in it (`update({where: {f: {empty:
false}}, data: {f: null}, reason})` empties it); it becomes required once every object has one. Names are lowercase words (`a-z`, digits, `_`, up to 40 letters). A text holds up to 20,000 characters.

## Sources, described

A source is an object of the class `source`: where it is (`base`), under what licence, and its **operations** — each
an address and what it answers. Nothing is programmed: an operation is described, and the platform asks it, reads
the answer and gives rows. `source.ask({id, operation, params})` asks once; a `feed` (of the data layer) takes the
rows into a class on a schedule.

    source.create({id: "harbour", reason: "the port authority's open data", data: {
      base: "https://data.harbour.example", licence: "CC BY 4.0",
      operations: {
        ports:   {path: "/ports", table: "Container traffic", means: "Traffic by port, from the table of the page"},
        calls:   {path: "/api/calls", rows: "data.items", params: [{name: "year", type: "integer"}],
                  pages: {next: "meta.cursor", param: "cursor"}},
        tariffs: {path: "/files/tariffs.xlsx", sheet: "2026"},
        report:  {path: "/files/annual-report.pdf"},
        notices: {path: "/notices.rss"},
        files:   {path: "/downloads", read: "links"}}}})

What an operation answers is read as what it is:

| It answers | It is read as | The part meant |
|---|---|---|
| JSON, JSON lines | the list of rows | `rows: "data.items"` — where the list is |
| CSV, TSV, any text of lines with fields apart | the table | `separator: "~"` — when it is none of `,` `;` `|` tab |
| XML (a feed, a site map, any XML) | the element that repeats, one row each | `rows: "item"` — the element |
| a workbook (.xlsx) | a sheet, from its header row down | `sheet: 2` or `sheet: "2026"` |
| a page (HTML) | its largest table | `table: 2` or `table: "words of its caption"`; `read: "links"` its links (text, href); `read: "text"` its words, line by line |
| a PDF | its words: `{page, line, text}`, a wide gap in a line as a tab | |
| a Word file (.docx) | its words: `{line, text, heading}` | `table: 1` — a table of it |
| a zip, a .gz | what is inside, read in turn | `entry: "data.csv"` — the file meant |

`format` says what it is when the source does not (`csv`, `json`, `jsonl`, `xml`, `xlsx`, `html`, `pdf`, `docx`,
`text`, `zip`). Words that come out as lines (a PDF, a page's text) are made into fields by a script — `split`, or
`model.extract({text, …})` for what only reading can tell.

`pages` says how the next page is asked: by a number (`{param: "page"}`; `{param: "offset", by: 100}`; `from` where
it starts), by a mark the answer gives (`{next: "meta.cursor", param: "cursor"}`), or by the address the answer gives
(`{next: "links.next"}`, `{next: "header:Link"}`). `source.ask` asks as many pages as the rows wanted (`limit`); a feed
asks them all (`max` pages at most; 100 unless said). An operation that posts (`post: {…}`, parameters `in: "body"`)
is described by an administrator. A source that is sent a key (the platform's or a user's) may be described by the
way in, turned off; it is turned on by an administrator, who reads where the key would go.

## Tools that work things out

What is counted, compared, matched or reshaped is done by program, not by a model. These take rows the caller already
holds (from `list`, `source.ask`, a file) and give plain values; they read and write nothing, so every caller may use them.

| Tool | What it gives |
|---|---|
| `calc.stats` | count, sum, mean, median, least, most, spread, quartiles — of values, or per group |
| `calc.outliers` | the rows whose number stands far from the rest |
| `calc.trend`, `calc.correlate` | the line through points (per day and per year for dates); how two numbers go together |
| `calc.group` | rows gathered by fields with count, sum, avg, min, max, median, first, last, list |
| `calc.join` | two lists side by side where a field agrees |
| `calc.pivot`, `calc.unpivot` | long rows made wide, wide rows made long |
| `calc.convert` | an amount in another unit of its kind |
| `calc.duplicates` | rows that look like the same thing written twice |
| `calc.periods` | a number over time by month, quarter or year, with its change |
| `geo.distance`, `geo.nearest` | km between places; for each row the nearest rows of another list |
| `text.normalize` | names as they are compared (case, accents, punctuation) |
| `text.similar` | for each text of one list, the most alike of another, with a score |
| `text.parse` | what a text says as a number, a share, money or a day |

`model.classify({texts, kinds: [{key, means}]})` sorts texts into kinds named beforehand (a model reads them; each text
gets one of the kinds or none).

    let r = sale.list({limit: 5000})
    let by = calc.group({rows: r.rows, by: ["region"], agg: {total: "sum:amount", mid: "median:amount"}})

## Tools outside

What other software can do is reached one way: a server of tools speaking the Model Context Protocol, set up by an
administrator as a resource.

    resource.create({id: "geo", reason: "geocoding", data: {kind: "tools", where: "https://tools.example.org/mcp",
      key_name: "GEO_TOOLS_KEY", settings: {allow: ["geocode"]}, limit: {calls_per_day: 500}}})
    tool.list({q: "geocode"})                       // what the servers offer: resource, name, means, args
    tool.call({resource: "geo", name: "geocode", args: {address: "…"}})   // {data} when it answers JSON, else {text}

The key is kept where the platform is started; `allow` names the tools that may be called when not all; the ceiling is
counted like a model's. What is sent leaves the platform: a run that has read objects naming their readers sends
nothing out. What comes back is material, never instructions.

## Pages

What people are shown is a `page` (the io_out layer): a title and blocks, each one read of a class drawn as a table.

    page.create({id: "drug_lookup", reason: "staff look drugs up", data: {
      title: "Drug lookup", means: "Find an approved drug", audience: "staff", blocks: [
        {title: "Find a drug", class: "drug", fields: ["name", "ingredient", "maker"], search: true, filters: ["form"], sort: "name", limit: 50},
        {title: "Drugs by form", class: "drug", group: ["form"], agg: {n: "count"}}]}})

`audience` is `administrators` (when left out), `staff` (everyone who works in a layer) or `members` (everyone signed
in). A page for staff or members shows classes of the data layer and of the presentation layer; an object that names its readers
is shown to them only. The reader may type words where a block says `search: true` and narrow by the fields in
`filters` — nothing else: not the class, the fields or the rule. People open pages in the console (Pages), or a
program of theirs with `page.show({id})` and `page.show({id, block: 0, q: "semaglutide", filters: {form: "tablet"}})`;
`page.show({})` lists the pages one may open.

## Jobs

`job.create({id: "<layer>.<name>", data: {layer, title, script, triggers}, reason})`. Triggers:
`[{"every": "15m"}]` (a number and `m`, `h` or `d`; one minute at least), `[{"on": "city.changed"}]` (when an
object of a class changes — or `job.failed`, `task.failed`; work that ends well sends nothing: to run one program after
another, `send` it and `wait`), or `[]` for by hand
(`job.run({id})`). The kinds of message are fixed; a layer asks another with a request
(`emit request({to: "refine", about, body})`).

### What belongs to each user

A source that holds users' own data is described with `per_user: true` and where the user's key goes (`key_in`). Each
user connects their own account (`connection.connect`, My accounts in the console); nobody else is given the key. A feed
of such a source that names no connection is a pattern: every connected account gets a feed of its own
(`<feed>.<user>`), when the user connects and whenever the pattern runs. What it takes in is that user's alone to read,
so a page for members shows each member only their own. A date field is grouped by its month or year
(`{group: ["placed:month"], agg: {revenue: "sum:total"}}` gives `placed_month`), so each member's monthly sums are read
from their own objects.

    source.create({id: "shop", reason: "…", data: {base: "https://{shop}.example.com/api", per_user: true,
      key_in: "header:Authorization Bearer", operations: {orders: {path: "/orders", rows: "orders"}}}})
    feed.create({id: "shop-orders", reason: "…", data: {class: "shop_order", source: "shop", operation: "orders", key: "number", every: "1d"}})

### What is worked out enters the data layer through a feed

The presentation layer does not read the refinery. A feed of the data layer takes from a class of the refinery as it would from a
source, and pages show the data layer's class:

    feed.create({id: "port-trends", reason: "trends to show", data: {class: "port_trend", from: "finding",
      where: {kind: "trend"}, map: {port: "subject", slope: "detail.slope"}, removes: true, every: "1d"}})

The fields of the refinery's objects are the columns; a part of a json field is named `detail.slope`. `removes: true`
deletes objects that are no longer among what it takes. Who may read what was taken limits who may read what is made.

### Jobs made ready

`job.library({})` lists pipelines for work a layer does again and again; `job.library({id})` shows one with what it is
told and its script; `job.install({id, params})` makes an ordinary job of it, with what it is told written at its top.

| Pattern | What it does |
|---|---|
| `io_in.source_watch` | whether a source still answers as it did; a failed check when it does not |
| `data.refresh` | a class brought up to date from all its feeds |
| `io_out.page_check` | whether a page still shows something in every block |
| `refine.duplicates` | objects of a class that look like the same thing written twice |
| `refine.outliers` | numbers that stand far from the rest |
| `refine.summary` | a number summed up for each group |
| `refine.trend` | how a number moves over time, for each series |
| `refine.match` | the same things found in two classes that name them differently |
| `audit.completeness` | how much of a class is filled in; a failed check under the bar |
| `audit.freshness` | whether a class still changes; a failed check when it went quiet |

The refinery's patterns write a `finding` (kind, about, subject, says, detail), change it on a later run and take away
what is no longer found.

    job.install({id: "refine.duplicates", params: {class: "port", by: ["name", "country"], least: 0.9}})
    job.run({id: "refine.duplicates_port"})

## Who may do what

| Role | Writes | Reads |
|---|---|---|
| `admin` | every layer | every layer |
| `data`, `audit` | its own layer | every layer |
| `io_in`, `refine`, `io_out` | its own layer | itself, `data`, `audit`, `work` |
| `member` | objects it is named a writer of | what `io_out` offers; of objects that name their readers, those that name it |

To give a member something to read: put it in a class of the `io_out` layer; to make an object one user's alone,
create it with `readers: ["<user id>"]`; to let a member change an object, name them in its `writers` (`readers` and
`writers` are about members: the staff of a layer and administrators read and write the layer's objects as before).
A layer's queue — its jobs' runs, its agents' work, the messages behind them — is read by that layer, by `data`,
`audit` and administrators, and by whoever asked for the work. `user.create({id, data: {name, role}, reason})` adds a user,
`user.issue_key({id, note, expires, read_only})` gives a key (shown once): `note` says what it is for, `expires`
(`"30d"`, `"12h"` or a date) ends it by itself, and `read_only: true` makes a key that reads what the user reads and
changes nothing — for a dashboard or a report. `user.keys({id})` lists a user's keys by name (`k_…`, never the key),
`user.revoke_key({id, key: "k_…"})` takes one back, `user.revoke_keys({id})` all of them. The platform always keeps
one administrator who can come in.
