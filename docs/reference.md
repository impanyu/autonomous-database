# Reference

Written by the platform from what it says about itself (`node platform/tests/_reference.mjs`); do not edit by hand.

## On every class

On every class: get, list, history; on classes you write: create, update, delete, restore; plus each class's own actions. The past: get and list take at ("-1d" or a date) and give the class as it was then; restore({id, version}) or restore({id, at}) puts one object back, restore({at}) without id the whole class, task.undo({id}) everything one task changed. In a job script: <class>.<action>({…}), for example city.list({where: {…}}) or source.check({}). class.get({id: "<class>"}) gives a class's fields and actions.

## Messages

| Message | Sent | Listen | Carries |
|---|---|---|---|
| changed | by the platform, on every write of an object that someone listens to | triggers [{"on": "<class>.changed", "action": "create\|update\|delete" (optional), "field": "<a field that changed>" (optional)}]; in the language: on changed where class = city and action = create and field = population | target (the object), action, fields (the ones that changed), from |
| done / failed | by the platform, when a job run or an agent's piece of work ends | triggers [{"on": "job.done"}], "job.failed", "task.done", "task.failed" | job or task, and its result |
| timer | by the platform's clock | triggers [{"every": "15m"}]; in the language: every 15m | nothing |
| request | by hand, from a method or a job: emit request({to: "<layer>", kind: "<a kind of work, optional>", about: "<an object, optional>", body: {…}}) — the same as message.send | it goes into the queue of the agents of the layer it is sent to. to: "admin" is the queue of the people who administer the platform, shown on the admin page; only the manager (work layer) may write to it, and what an administrator answers comes back to the manager as a request | kind, about, body |

## The platform's own classes

### `class` — Class

Layer: each object names its layer (layer). A class of objects: its layer, its fields, how much history it keeps. Create one to add a class; its objects get the general actions at once.

| Field | Type | Marks | Means |
|---|---|---|---|
| `name` | text | required | The class name (lowercase, underscores). |
| `layer` | text | required | The layer that owns it: io_in, data, refine, io_out, audit, work. |
| `title` | text |  | Its name for people. |
| `means` | text |  | What its objects are and what belongs in it (its scope). |
| `fields` | json | required | [{key, type: text\|number\|date\|flag\|list\|json\|ref, means, required, unique, ref: "<class>" for type ref}]. A yes/no field another layer fills in (an approval, say): {key: "approved", type: "flag", by: "<the layer that writes it>", means, needed_for: ["<action>", …]} — only that layer sets it (<class>.update), it is cleared when the object changes, and the platform refuses an action in needed_for on an object where it is not true. A layer may add such a field of its own to any class it reads; only that layer changes or removes it. |
| `history` | text |  | full (every change is kept; default) or none. |
| `extends` | text |  | The class it extends, if any: it has that class's fields and methods too, and adds its own (a method of the same name replaces the inherited one). Set when the class is made. |
| `methods` | json |  | Its methods: [{name: "scale", means: "…", script: "<script>", static: false}]. Called as <class>.scale({id, …}): the script runs at once and its return value is the result. It gets args.id, args.this (the object's fields; null when there is no such object) and the other arguments; static: true is a method of the whole class (no id). A method runs with the rights of its class's layer, and every layer that can read the class may call it — it is how a class lets others act on its objects. |

| Action | Does | On |
|---|---|---|
| `class.define` | Define classes and jobs in the platform's language: class <name> [extends <class>] { fields, methods } and job <layer>.<name> [on <message>] [every <period>] { script }; each is made, or brought up to what the text says | the whole class |
| `class.mark` | Change how one field of a class is kept and found ({id: "<class>", field: "<field>"}, each mark true or false): indexed — filtered and sorted by fast; searchable — found by its words, best match first; semantic — found by meaning (near), when a model serves embed; required; unique. What the class already holds is brought up to it | one object ({id}) |
| `class.method` | Write, change or take away one method of a class ({id: "<class>", name: "<method>"}): script is what it does in the platform's language, means says it in a sentence, params names what it takes, static: true makes it act on the whole class; {remove: true} takes it away. The rest of the class stays as it is | one object ({id}) |
| `class.library` | The classes the installed library offers ready-made ({q} finds by words), and which of them are here | the whole class |
| `class.install` | Bring classes of the library here ({ids: ["…"]}): the sources they need, the class, and the feeds that fill it ({feeds: "off"} leaves them off). A class already here is left as it is and only what is missing is added; {renew: true} brings it back to what the library says; {pages: "members"} also makes its ordinary pages for that audience (the page of one, the list, the class at a glance, the map and the timeline where it has them) | the whole class |
| `class.embed` | Bring up to date the vectors of the fields marked semantic (one class, or all): only what changed is read again; nothing is done when no model serves embed | the whole class |

### `job` — Job

Layer: each object names its layer (layer). An asynchronous program of a layer: a stored script started by a timer, a message or by hand; each run leaves a report. (What a class's objects can do is a method, written in the class.)

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text | required | "<layer>.<name>". |
| `layer` | text |  | The layer it belongs to. |
| `title` | text |  | What it does. |
| `description` | text |  | More about it. |
| `script` | text | required | The job script. |
| `triggers` | json |  | When it runs: [{"every":"1h"}], [{"on":"topic"}], [] = by hand or as an action. |
| `status` | text |  | active or paused. |
| `owner` | text |  | platform, project, or the agent that wrote it. |
| `last_run_at` | date |  | Last run. |
| `last_status` | text |  | How the last run ended. |

| Action | Does | On |
|---|---|---|
| `job.library` | The jobs the library offers ready-made, each a pipeline for work a layer does again and again ({q} finds by words; {id} shows one with what it is told and its script), and which are here | one object ({id}) or the whole class |
| `job.install` | Make a job of a pattern of the library ({id, params: {…}}): an ordinary job of its layer, with what it is told written at its top; {name} names it, {every: "1d" \| "off"} says when it runs | one object ({id}) |
| `job.run` | Run a job of your layer now ({id, args?}) and return its report | one object ({id}) |

### `feed` — Feed

Layer: data. How a class gets data: from a source — which operation is asked, with what parameters — or from what the refinery worked out (from: a class of the refine layer); which column is which field (map: field ← column), which column names the object (key), and how often. What comes in from outside and what is worked out both enter the data layer this one way, and only from the data layer is anything shown. A class may have several feeds; running one makes the objects not there, changes those that differ and leaves the rest (feed.run), and every change says the source it came from.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `class` | text | required | The class it fills. |
| `source` | ref → source |  | The source it asks. |
| `operation` | text |  | Which of the source's operations. |
| `from` | text |  | Instead of a source: the class of the refinery whose objects it takes (their fields are the columns; a part of a json field is named "detail.slope"). |
| `where` | json |  | With from: which of its objects, as list takes it: {"kind": "trend"}. |
| `removes` | flag |  | With from: yes — objects of the class that are no longer among what it takes are deleted (for a class this feed alone fills). |
| `params` | json |  | The parameters it asks with: {"year": 2026}. |
| `map` | json |  | Field ← column, where the names differ: {"name": "title"}. |
| `key` | text |  | The column that names each object; found by itself when one column is filled and different in every row. |
| `match` | text |  | When the source names things otherwise: the field the key column is matched against (the objects must be there). |
| `create` | flag |  | No: it only adds to objects that are there (another feed makes them). |
| `connection` | ref → connection |  | For a source asked per user: whose account is asked. What it takes in is that user's alone to read, and each object is named after them. Left out, the feed is a pattern: every account connected at the source gets a feed of its own ("<feed>.<user>"), when it connects and whenever the pattern runs. |
| `refs` | json |  | A ref the source gives by a code: {"country": {"by": "iso2"}} finds the country whose iso2 is the value. |
| `every` | text |  | How often it runs: "30m", "6h", "1d"; left out, it runs by hand. |
| `status` | text |  | on, or off: it does not run by itself (feed.run still runs it by hand). |
| `note` | text |  | What to know about it. |

| Action | Does | On |
|---|---|---|
| `feed.run` | Run a feed now ({id}): ask its source and take the rows into its class — made, changed where they differ, left when the same; {dry: true} only counts | one object ({id}) |
| `feed.due` | Run the feeds whose time has come, oldest first | the whole class |
| `feed.state` | When each feed last ran and what came of it | one object ({id}) or the whole class |

### `link` — Link

Layer: data. A relation between two objects, said in so many words: from "<class>:<id>" to "<class>:<id>", and how they are related (rel). Use a ref field for a relation every object of a class has; a link for one nobody foresaw. <class>.related({id}) finds both.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `from` | text | required | The object it starts from, "<class>:<id>". |
| `to` | text | required | The object it points to, "<class>:<id>". |
| `rel` | text |  | How they are related, a lowercase word: fits, supplied_by, same_as … |
| `note` | text |  | Why, or where it is said. |

### `connection` — Connection

Layer: io_in. A user's own account at a source that is asked per user (their shop, their drive): whose it is and since when. Its key is kept sealed and never shown. Made by connection.connect({source, secret}), ended by connection.disconnect({id}); what is asked through it is that user's alone to read.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `shared_with` | list |  | Who else reads what comes through it: user ids, or ["everyone"] (a business's own shop or database). Said by its user alone (connection.share). |
| `source` | ref → source | required | The source the account is at. |
| `user` | text | required | Whose account it is. |
| `settings` | json |  | Plain names of the account the address needs: {"shop": "my-shop"}. |
| `status` | text |  | on, or off: ended. |
| `origin` | text |  | The address the key was given for: it is sent nowhere else. |
| `connected_at` | date |  | When the key was last given. |
| `note` | text |  | What to know about it. |

| Action | Does | On |
|---|---|---|
| `connection.connect` | Connect your own account at a source that is asked per user ({source, secret: the key or token it gave you, settings: {"shop": "…"} where its address needs one}); the key is kept sealed and never shown again | the whole class |
| `connection.finish` | Complete a sign-in you began ({state, code}, as the source sent you back with; {given}: what else it said in that address, where the source names the account there): the connection is made | the whole class |
| `connection.begin` | Connect your own account at a source by signing in there ({source}): gives the address to visit; you are sent back and the connection is made | the whole class |
| `connection.share` | Say who else reads what comes through your connection ({id, with: ["<user>", …]} or {with: "everyone"} for a shop or database that is the business's own; {with: []}: you alone again). Only its user says this | one object ({id}) |
| `connection.disconnect` | End a connection ({id}): its key is thrown away; what was taken in stays its user's | one object ({id}) |
| `connection.mine` | Your own connections (an administrator sees everyone's); never the keys | the whole class |

### `file` — File

Layer: io_in. A file that came in: its name, the key of its bytes in the file store, its size, and what kind of table it holds if any. The way in keeps it; the data layer decides what it becomes (file.inspect, then <class>.import).

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `name` | text | required, searchable | The file's name as it was sent. |
| `key` | text | required | The key of its bytes in the file store (the hash of its content). |
| `size` | number |  | Its size in bytes. |
| `format` | text |  | csv, json or jsonl when it holds a table. |
| `rows` | number |  | How many rows it holds, when it holds a table. |
| `note` | text | searchable | What it is, in a few words. |
| `words` | text | searchable | The different words of its content, when it is a text (txt, md, csv, json, html, xml…; the first 20,000): what file.list({q: "…"}) finds it by. Left out of list unless named in fields. |

| Action | Does | On |
|---|---|---|
| `file.inspect` | What a file holds ({id}; {how: {sheet\|table\|entry\|rows\|read}} names a part of a workbook, a page, a Word file, a zip): its columns with their types, the column that names each row, and a class definition written from them to read and change; then <class>.import({file, reason}) takes the rows in. A file is named by its id (that one, as it was sent) or by its name (the newest sent under it — what a job that keeps a class in step with a file names) | one object ({id}) |

### `source` — Source

Layer: io_in. A place outside that data is asked from: its address, the licence its data may be used under, and its operations — each a described way of asking it for a table. A source only knows how to be asked (source.ask); which class its rows become is said by a feed, in the data layer. trial: asked freely, feeds take 200 rows at a time; on: needs its licence said; off: not asked.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `title` | text | searchable | What it is, a few words. |
| `base` | text | required | The address its operations start from, https://… — an address only, no key in it. |
| `licence` | text |  | Under what terms its data may be used; needed to turn it on. |
| `terms` | text |  | What its terms allow, in a sentence. |
| `publisher` | text | searchable | Who publishes it. |
| `docs` | text |  | Where it is documented (a link). |
| `coverage` | text | searchable | What it covers. |
| `updates` | text |  | How often it changes. |
| `first_hand` | flag |  | The publisher's own data (not a copy of another source). |
| `copy_of` | text |  | The source it copies, when it is a copy. |
| `check` | json |  | A small real call and what it must give: {"operation": "…", "args": {…}, "expect": {"minRows": 1, "fields": ["…"]}}. |
| `status` | text |  | trial, on or off. |
| `per_user` | flag |  | Yes: it holds what belongs to a user and is asked with that user's own key, through a connection (connection.connect); the address may name a setting of the account, https://{shop}.example.com. |
| `account_settings` | list |  | For a source asked per user: what else a user says of their account when connecting, beside what the address names — ["database", "user", "port?"]; a "?" marks what may be left out. |
| `sign_in` | json |  | For a source asked per user that is connected by signing in there (OAuth 2): {"authorize": "https://…", "token": "https://…", "scopes": ["…"], "client_id": "NAME_OF_THE_KEY", "client_secret": "NAME_OF_THE_KEY"} — the names of keys kept where the platform is started. Also "secret_in": "header" where the source wants the id and secret as HTTP Basic, and "takes": {"realm": "realmId"} for settings of the account the source itself gives when it sends the user back. |
| `key_name` | text |  | The name of the key it needs; the value is kept where the process is started. |
| `key_in` | text |  | Where the key goes: "header:Authorization Bearer", "header:X-Api-Key", "query:api_key". |
| `pace_ms` | number |  | The least time between two requests to it, in milliseconds (default 1000). |
| `fresh_s` | number |  | How long an answer is used again before asking anew, in seconds (default 300). |
| `operations` | json |  | {"<name>": {"path": "/things/{id}", "params": [{"name": "id", "required": true, "means": "…"}], "rows": "data.items", "means": "What it gives"}} — what is answered is read as it is (JSON, CSV, XML, a page, a workbook, a PDF, a Word file, a zip); say which part with "table", "sheet", "entry", "read": "text"\|"links", and how the next page is asked with "pages" |
| `note` | text |  | What to know about it. |

| Action | Does | On |
|---|---|---|
| `source.ask` | Ask a source ({id, operation, params}; {connection} for one asked with a user's own account): the rows it gives now, their columns, where they came from and under what licence; nothing is stored by asking | one object ({id}) |
| `source.check` | Is a source still as described ({id}): each operation that needs no parameter is asked once | one object ({id}) |
| `source.library` | The sources the installed library offers ({q} finds by words), and which of them are here | the whole class |
| `source.install` | Bring sources of the library here ({ids: ["…"]} or {all: true}), or up to date when the library changed | the whole class |

### `component` — Component

Layer: io_out. What a page is put together from. The platform's own (kind: drawn) are the ways a block is drawn — a table, a chart, cards, a timeline…: each says what it suits (fits) and what it must be told (needs); a block names one with show and tells it with "with". The way out keeps its own as well (kind: made): a few blocks put together once, with "$name" where a parameter goes, used in a page as {"use": "<id>", "with": {…}}.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `title` | text | required | Its name, a few words. |
| `means` | text |  | What it shows, one sentence. |
| `fits` | text |  | What it suits: the kind of data and the question it answers. |
| `kind` | text |  | drawn (the platform's: a way of drawing) or made (the way out's: blocks put together). |
| `needs` | json |  | For a drawn component: what "with" must say — [{"key": "x", "what": "column", "required": true, "means": "…"}]. |
| `params` | list |  | For a made component: the names a use fills in. |
| `blocks` | json |  | For a made component: its blocks, as a page has them, with "$<param>" where a parameter goes. |
| `example` | json |  | One use that works: a block (drawn), or the "with" of a use (made). |

### `page` — Page

Layer: io_out. What people are shown: a title and blocks, each block one read of a class (a list, or counts by group) drawn as a table, which the reader may search and narrow where the block allows. The way out keeps it; the platform draws it (the console's Pages) and reads for whoever opens it. audience says who may open it: administrators, staff (everyone who works in a layer) or members (everyone signed in); a page for staff or members shows classes of the data layer and of the way out, never what is administrative.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `title` | text | required | The page's name, a few words. |
| `means` | text |  | What a reader learns here, one sentence shown under the title. |
| `audience` | text |  | Who may open it: administrators (when left out), staff, or members. |
| `order` | number |  | Where it sits among the pages (smaller first). |
| `params` | list |  | Names a visit fills in (from the address, or from the link that led here): "$name" stands wherever the value goes — in where, in a title, even as the class. One page then serves every object of a kind. |
| `example` | json |  | For a page with params: one visit that works, {"id": "d1"} — the page is checked with it. |
| `layout` | text |  | How its blocks are laid out: scroll (one under the other; the default), tabs (one at a time, by title) or slides (one at a time, in order — a presentation). |
| `blocks` | json | required | The page's parts, 1 to 12: [{"title":"Find a drug","class":"drug","fields":["name","ingredient","maker"],"search":true,"filters":["form"],"sort":"name","limit":50}] or with counts: {"title":"Drugs by form","class":"drug","group":["form"],"agg":{"n":"count"}}. where, fields, sort, limit, group and agg are those of list; a date may be given as "-1d", "-6h", "-30m" (that long ago). A block is drawn as a table unless show names another component — numbers, bar, column, stacked, line, area, pie, scatter, heatmap, ranking, progress, list, cards, record, compare, tags, timeline, calendar, board, gallery, image, video, audio, document, files, map, density, clusters, track, shapes, scatter3d, model, text — told which columns to draw with "with": {"show": "bar", "with": {"x": "<field>", "y": "<field>"}}; component.list({}) says what each suits and needs. {"use": "<component>", "with": {…}} puts in the blocks of a component the way out made. A page is a template: with params (names a visit fills in) and "$name" where a value goes, one page serves every object of a kind — a link leads to it with {"page": …, "param": "id"}, and open: {"page": …, "param": "id"} makes each whole row lead there. Its title may hold {name}: that field of the first row of its first block. A block may be words alone, written into the page: {"title": "Summary", "text": "…"} — paragraphs, "# headings", "- lists", "\| tables \|", and links [words](page:<page id>) or [words](https://…). "links": {"<field>": {"page": "<page id>", "filter": "<field that page is narrowed by>"}} makes a value lead on to another page. search: true lets the reader type words (the class has a text field; one marked searchable is found by whole words, best match first); filters are fields the reader may narrow by. Each block is tried when the page is saved. |

| Action | Does | On |
|---|---|---|
| `page.library` | The pages the library offers ready-made — browse, detail, map, overview, cards, gallery, timeline, board, trend, reader, network, tree, and site (a whole set for a class). Each is told a class and lays itself out from the class's own fields ({q} finds by words; {id} shows one; {class} says which fit that class) | one object ({id}) or the whole class |
| `page.install` | Make pages of a pattern of the library ({id: "site", params: {class: "volcano"}, audience: "members"}): ordinary pages, named after the class (or {name}), that lead to one another; {renew: true} lays out again the ones already here | one object ({id}) |
| `page.show` | Open a page ({id}): its blocks, read for you. A page that takes params is opened with them ({id: "drug", params: {id: "d1"}}). {block: 0, q: "words", filters: {field: value}, offset} searches and narrows one block where it allows it; {block, sort: "-<column>"} puts its rows in another order; {block, options: "<a filter>"} gives the values that filter may take. With nothing, the pages you may open | one object ({id}) or the whole class |

### `agent` — Agent

Layer: work. An agent of the platform: the layers it works in, what it is there for, and the messages it listens to. A message it listens to is put in its queue when it is sent. Kept by the work (manager) layer.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `works_in` | list | required | The layers it works in: it writes these, and reads what they reach. |
| `does` | text |  | What it is there for. |
| `listens` | list |  | The messages it listens to, for example ["city.changed", "page.reviewed"]: named messages of classes its layers can read. |
| `status` | text |  | active or paused: a paused agent takes no work and gets no messages. |
| `workers` | number |  | How many pieces of work it does at the same time (1 to 4; default 1). |

| Action | Does | On |
|---|---|---|
| `agent.work` | Have agents take work from their queues now ({id}: one agent; {limit}: pieces each, default 3); each piece is worked to its end by scripts the agent writes, run as the agent | one object ({id}) or the whole class |

### `change` — Change record

Layer: work. One change to one object: which fields, from what to what, who, why. Written by the platform only.

| Field | Type | Marks | Means |
|---|---|---|---|
| `n` | number |  | Its number. |
| `kind` | text |  | The class. |
| `object_id` | text |  | The object. |
| `version` | number |  | The version this change made. |
| `action` | text |  | create, update, delete or restore. |
| `changes` | json |  | Per field: from, to. |
| `by` | text |  | Who. |
| `reason` | text |  | Why. |
| `at` | date |  | When. |

| Action | Does | On |
|---|---|---|
| `change.back_to` | Put all the stored data back to how it was at a moment ({at: "-2h" or a date, reason}): undoes, newest first, every change recorded since, in the data tables and in the classes agents made; {dry: true} only counts what would be undone. The data tables go back up to 90 days | the whole class |

### `layer` — Layer

Layer: work. A layer of the platform: what it is for, what it writes, the agent that works in it. The way in, the analysis and the way out (io_in, refine, io_out) read themselves, the data layer, and the audit and work layers — never each other; data, audit and work read every layer. Kept by the platform.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `does` | text |  | What the layer is for. |
| `writes` | text |  | What it may write: its own layer, or every layer. |
| `agent` | text |  | The agent that works in it. |

### `message` — Message

Layer: work. What was sent, once per sending: who sent it, its topic, the object it is about, its content. The router turns it into a task in the queue of each recipient (none when nobody listens); a task names the messages that caused it. Written by the platform when something is sent (message.send, a request, a timer, a change, a result).

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | number |  | Its number. |
| `topic` | text |  | Its topic. |
| `about` | text |  | The object it is about. |
| `from` | text |  | Who sent it. |
| `body` | json |  | Its content. |
| `priority` | number |  | 0 to 100. |
| `at` | date |  | When. |

| Action | Does | On |
|---|---|---|
| `message.map` | Who listens to what: every notice jobs wait for (a class's changes, the platform's own), which jobs, and what does not connect | the whole class |
| `message.traffic` | How the messages are flowing: what was sent by topic and sender, what waits in each queue and how long, what merged, what expired unread, the limits, and what to watch | the whole class |
| `message.send` | Send a message ({topic, to?, target, body, priority}): published to every subscriber of the topic, or to one layer when {to} names it | the whole class |

### `resource` — Resource

Layer: work. Something the platform runs on: a database, a file store, a model, a connection to outside — what it is, where it is, what it can do, how full it is, and whether it is used. The platform writes down what it actually runs on and reads it again on a timer; an administrator decides status, limit and note. A resource never holds a secret: it names the key it needs. Kept by the work (manager) layer.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `kind` | text | required | database, files, model, connection, browser (a Chromium run for this machine with remote debugging on, where: its address — for pages that show nothing until their scripts have run), outlet (where word is sent out, to a fixed place: provider slack, discord or webhook with key_name naming the address to post to; or provider email with where the mail server, key_name its password, settings {"from": "…", "to": ["…"]}; limit {"per_day": 50}), or tools (a server of tools outside, spoken to in MCP: where is its https address, key_name its key if it needs one, settings {"allow": ["tool", …]} the tools that may be called, when not all). |
| `provider` | text |  | What provides it, for example PostgreSQL or a folder on a disk. |
| `where` | text |  | Where it is — the place only, never a name and password. |
| `can` | list |  | What it can do, for example relational, keyword search, vector search. |
| `status` | text |  | on or off. One that holds what is in use cannot be turned off: its content is moved first. |
| `limit` | json |  | The most it may hold or spend, for example {"bytes": 50000000000} or {"per_day_usd": 10}. |
| `sign_in` | json |  | For a source asked per user that is connected by signing in there (OAuth 2): {"authorize": "https://…", "token": "https://…", "scopes": ["…"], "client_id": "NAME_OF_THE_KEY", "client_secret": "NAME_OF_THE_KEY"} — the names of keys kept where the platform is started. |
| `key_name` | text |  | The name of the key it needs; the value is kept where the process is started. |
| `serves` | list |  | For a model: what it is used for — extract, see, embed, think. The models serving a purpose are tried in their order. |
| `settings` | json |  | For a model: {"model": "<its name at that address>", "order": 1}. |
| `reading` | json |  | The last reading: reachable, used, a problem if there was one. |
| `checked_at` | date |  | When it was last read. |
| `note` | text |  | An administrator's note. |

| Action | Does | On |
|---|---|---|
| `resource.check` | Read again what the platform runs on (one resource by {id}, or all): what it is, whether it answers, how full it is | one object ({id}) or the whole class |

### `task` — Piece of work

Layer: work. One piece of work in a queue: what it is, about which object, who asked, how it ended. Every recipient has one queue: an agent, a job (pool is the job's id; each of its runs is one piece of work, its result the run's report) or the administrators ("admin"). A request, a message listened to, a timer that came due and a run by hand each become one. Written by the platform.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The piece of work. |
| `kind` | text |  | What kind of work (message: a request or a message listened to; timer and manual: a job started by its timer or by hand). |
| `pool` | text |  | Whose queue it is in: an agent, a job (layer.name) or admin. |
| `target` | text |  | The object it is about. |
| `priority` | number |  | 0 to 100. |
| `status` | text |  | queued, running, done, failed, returned or cancelled (also: a run cut off by a restart, a message that expired). |
| `payload` | json |  | What was asked. |
| `messages` | json |  | The numbers of the messages that caused it (message.get); several when they were merged while it waited. |
| `requested_by` | text |  | Who asked. |
| `result` | json |  | What the agent returned; for a job, the run's report (ok, returned, error, stopped, log). |
| `created_at` | date |  | Asked. |
| `started_at` | date |  | Started. |
| `finished_at` | date |  | Ended. |

| Action | Does | On |
|---|---|---|
| `task.cleanup` | Drop the old runs of jobs and old messages nobody received; take messages nobody read in time out of the queues | the whole class |
| `task.undo` | Undo everything one task changed ({id, reason}): each object goes back to how it was before the task (one it made is removed); an object changed again since is left and reported; {dry: true} only says what would happen | one object ({id}) |

### `user` — User

Layer: work. A person or program that uses the platform: its name and its role. admin: works in every layer, like the manager. A layer's name (io_in, data, refine, io_out, audit): works in that layer. member: comes in from outside and gets what it may read. Kept by the work (manager) layer.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `name` | text | required | Who it is. |
| `role` | text | required | admin, member, or the layer it works in. |
| `status` | text |  | active or suspended: a suspended user is refused. |

| Action | Does | On |
|---|---|---|
| `user.issue_key` | Make a new key for a user ({id}): returned once, only its hash is kept. note says what it is for; expires ("30d", "12h", or a date) ends it by itself; read_only: true makes a key that reads what the user reads and changes nothing | one object ({id}) |
| `user.keys` | The keys of a user ({id}), by name: what each is for, when it was made and last used, when it ends, whether it only reads — never the key itself | one object ({id}) |
| `user.revoke_key` | Take back one key of a user ({id}), by its name ({key: "k_…"}) | one object ({id}) |
| `user.revoke_keys` | Take back every key of a user ({id}) | one object ({id}) |

## Jobs the platform starts with

| Job | Runs | Does |
|---|---|---|
| `data.feeds` | [{"every":"15m"}] | Every 15 minutes: run the feeds whose time has come; tell the data layer when one keeps failing |
| `data.vectors` | [{"every":"15m"}] | Every 15 minutes: bring up to date the vectors of what is found by meaning |
| `work.resources` | [{"every":"1h"}] | Hourly: read again what the platform runs on, and tell the administrators when something does not answer |
