# Reference

Written by the platform from what it says about itself (`node platform/tests/_reference.mjs`); do not edit by hand.

## On every class

On every class: get, list, history; on classes you write: create, update, delete, restore; plus each class's own actions. The past: get and list take at ("-1d" or a date) and give the class as it was then; restore({id, version}) or restore({id, at}) puts one object back, restore({at}) without id the whole class, task.undo({id}) everything one task changed. In a job script: <class>.<action>({…}), for example city.list({where: {…}}) or source.check({}). class.get({id: "<class>"}) gives a class's fields and actions.

## Messages

| Message | Sent | Listen | Carries |
|---|---|---|---|
| changed | by the platform, on every write of an object that someone listens to | triggers [{"on": "<class>.changed", "action": "create\|update\|delete" (optional), "field": "<a field that changed>" (optional)}]; in the language: on changed where class = city and action = create and field = population | target (the object), action, fields (the ones that changed), from |
| failed | by the platform, when a job run or an agent's work fails (work that ends well sends nothing: what follows it is written where it was asked — send, wait, the next step) | triggers [{"on": "job.failed"}], "task.failed" | job or task, and its result |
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
| `fields` | json | required | [{key, type: text\|number\|date\|flag\|list\|json\|ref, means, label (the words shown for it), required, unique, ref: "<class>" for type ref}]. A yes/no field another layer fills in (an approval, say): {key: "approved", type: "flag", by: "<the layer that writes it>", means, needed_for: ["<action>", …]} — only that layer sets it (<class>.update), it is cleared when the object changes, and the platform refuses an action in needed_for on an object where it is not true. A layer may add such a field of its own to any class it reads; only that layer changes or removes it. |
| `history` | text |  | full (every change is kept; default) or none. |
| `entries` | text |  | members: the people who use the platform may add objects of their own to it (a note, a request, an answer to a form) — each is theirs to read and change. Left out: only its layer adds to it. |
| `extends` | text |  | The class it extends, if any: it has that class's fields and methods too, and adds its own (a method of the same name replaces the inherited one). Set when the class is made. |
| `methods` | json |  | Its methods: [{name: "scale", means: "…", script: "<script>", static: false}]. Called as <class>.scale({id, …}): the script runs at once and its return value is the result. It gets args.id, args.this (the object's fields; null when there is no such object) and the other arguments; static: true is a method of the whole class (no id). A method runs with the rights of its class's layer, and every layer that can read the class may call it — it is how a class lets others act on its objects. |

| Action | Does | On |
|---|---|---|
| `class.define` | Define classes and jobs in the platform's language: class <name> [extends <class>] { fields, methods } and job <layer>.<name> [on <message>] [every <period>] { script }; each is made, or brought up to what the text says | the whole class |
| `class.mark` | Change how one field of a class is kept and found ({id: "<class>", field: "<field>"}, each mark true or false): indexed — filtered and sorted by fast; searchable — found by its words, best match first; semantic — found by meaning (near), when a model serves embed; required; unique. What the class already holds is brought up to it | one object ({id}) |
| `class.method` | Write, change or take away one method of a class ({id: "<class>", name: "<method>"}): script is what it does in the platform's language, means says it in a sentence, params names what it takes, static: true makes it act on the whole class; {remove: true} takes it away. The rest of the class stays as it is | one object ({id}) |
| `class.library` | The classes the installed library offers ready-made ({q} finds by words), and which of them are here | the whole class |
| `class.install` | Bring classes of the library here ({ids: ["…"]}): the sources they need, the class, and the feeds that fill it ({feeds: "off"} leaves them off). A class already here is left as it is and only what is missing is added; {renew: true} brings it back to what the library says; {pages: "members"} also makes its ordinary pages for that audience (the page of one, the list, the class at a glance, the map and the timeline where it has them) | the whole class |
| `class.find` | Find objects by words in every class you may read at once ({q: "harbour cafe"}): the hits gathered by class — a few of each (limit, 5 unless said, 20 at most) with how many there are in all — from the fields each class marks searchable, or from its text fields where it marks none. Classes of the data layer unless {layers: [ … ]} or {classes: [ … ]} say otherwise; <class>.list({q}) reads on in one class | the whole class |
| `class.embed` | Bring up to date the vectors of the fields marked semantic (one class, or all): only what changed is read again; nothing is done when no model serves embed | the whole class |

### `job` — Program

Layer: each object names its layer (layer). An asynchronous program of a layer (its class is named job): a stored script started by a timer, a message or by hand; each run leaves a report. (What a class's objects can do is a method, written in the class.)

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
| `job.library` | The jobs the library offers ready-made, each a pipeline for work a layer does again and again ({q} finds by words; {id} shows one with what it is told and its script; {class} says which could work on a class and with which of its fields), and which are here | one object ({id}) or the whole class |
| `job.install` | Make a job of a pattern of the library ({id, params: {…}}): an ordinary job of its layer, with what it is told written at its top; {name} names it, {every: "1d" \| "off"} says when it runs | one object ({id}) |
| `job.run` | Run a job of your layer now ({id, args?}) and return its report | one object ({id}) |

### `comment` — Comment

Layer: data. What someone said about an object: which object (about: "<class>:<id>"), the words, and who said them. Whoever may read the object reads and adds its comments (comment.of({about}), comment.add({about, text})); a comment is taken back by the one who said it or an administrator (comment.remove({id})).

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `about` | text | required | The object it is about, "<class>:<id>". |
| `text` | text | required | What is said. |
| `by` | text |  | Who said it (a user id). |

| Action | Does | On |
|---|---|---|
| `comment.of` | What has been said about an object ({about: "<class>:<id>"}), oldest first: {rows: [{id, text, by, at, mine?}], total}. Whoever may read the object reads its comments | the whole class |
| `comment.add` | Say something about an object ({about: "<class>:<id>", text}): whoever may read the object may. The comment, with who said it and when | the whole class |
| `comment.remove` | Take a comment back ({id}): the one who said it, or an administrator | one object ({id}) |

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
| `writers` | list |  | The programs that may write through it (send its user's files to that drive): program ids. Said by its user alone (connection.let_write). |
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
| `connection.let_write` | Say which programs may write through your connection ({id, programs: ["data.nightly_report"]}): a program named here may send your own files to that drive for you (file.send), where the operator allows the drive; {programs: []}: none again. Only its user says this, in person; every sending is kept in the file's history with the program's name | one object ({id}) |
| `connection.share` | Say who else reads what comes through your connection ({id, with: ["<user>", …]} or {with: "everyone"} for a shop or database that is the business's own; {with: []}: you alone again). Only its user says this | one object ({id}) |
| `connection.disconnect` | End a connection ({id}): its key is thrown away; what was taken in stays its user's | one object ({id}) |
| `connection.mine` | Your own connections (an administrator sees everyone's); never the keys | the whole class |

### `file` — File

Layer: io_in. A file that came in: its name, the key of its bytes in the file store, its size, and what kind of table it holds if any. The source layer keeps it; the data layer decides what it becomes (file.inspect, then <class>.import). A person's own files have an owner and sit in folders (file.browse, file.find): a folder is a file with no bytes, and where a file sits is said by its parent.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `name` | text | required, searchable | The file's name as it was sent. |
| `key` | text |  | The key of its bytes in the file store (the hash of its content): every file has one, a folder none. |
| `size` | number |  | Its size in bytes. |
| `format` | text |  | csv, json or jsonl when it holds a table. |
| `rows` | number |  | How many rows it holds, when it holds a table. |
| `note` | text | searchable | What it is, in a few words. |
| `words` | text | searchable | The different words of its content, when it is a text (txt, md, csv, json, html, xml…; the first 20,000): what file.list({q: "…"}) finds it by. Left out of list unless named in fields. |
| `owner` | text |  | Whose it is (a user id), when it is a person's own; left out for what the source layer took in. |
| `parent` | text |  | The folder it sits in (the id of a file that is a folder); left out at the top. |
| `folder` | flag |  | Yes: it is a folder — it holds files and has no bytes. |
| `trashed` | date |  | When it was put in the bin; left out while it is in use. |
| `shared` | list |  | Who else reads it: user ids, or ["members"] for everyone signed in. A shared folder shares what is in it. |
| `from` | text |  | How it came: upload, page, source or made. |
| `out` | json |  | Where it was sent to be worked on, when it was: {drive, id, rev, url, at, version} — the drive, the file there, and which version went (file.send, file.fetch). |
| `stays` | flag |  | Yes: it is not sent out of the platform, nor is anything in it when it is a folder (file.stay). |

| Action | Does | On |
|---|---|---|
| `file.inspect` | What a file holds ({id}; {how: {sheet\|table\|entry\|rows\|read}} names a part of a workbook, a page, a Word file, a zip): its columns with their types, the column that names each row, and a class definition written from them to read and change; then <class>.import({file, reason}) takes the rows in. A file is named by its id (that one, as it was sent) or by its name (the newest sent under it — what a job that keeps a class in step with a file names) | one object ({id}) |
| `file.browse` | What one folder of your files holds ({at: "mine" \| "shared" \| "attached" \| "sources" \| "bin", folder: <a folder's id>}; with nothing, the top of your own): the path that leads there, then folders first and files by name, each with its size, kind, when it changed, whose it is and with whom it is shared. sort: name, changed or size ("-changed": newest first); limit (200 at most) and offset page through. "shared" is what others share with you; "attached" the files that records you may read name, by class and record; "sources" what the source layer took, for those who read the source layer; an administrator opens another person's with {of: <user>} | the whole class |
| `file.tree` | The folders alone ({at: "mine" \| "shared"}), each with the folder it is in, for a tree beside the list: 2,000 at most | the whole class |
| `file.find` | Find files and folders among those you may see — your own, what is shared with you, and the sources for those who read the source layer ({q: words of the name or of what a file says}); narrowed by {type: ["image", "pdf", …]} (table, text, image, pdf, doc, sheet, slides, audio, video, geo, model, archive, code, other, folder), {owner}, {at}, {changed: {gte, lte}} and {size: {gte, lte}} in bytes. Each says where it sits (at, path), so it can be gone to | the whole class |
| `file.folder` | Make a folder ({name}; {parent: <a folder's id>} puts it in that folder, else it is at the top of your files). A name already taken there gets " (2)" | the whole class |
| `file.rename` | Give a file or folder of yours another name ({id, name}). A name already taken in its folder gets " (2)" | one object ({id}) |
| `file.move` | Move a file or folder of yours into another of your folders ({id, to: <a folder's id>}), or to the top ({id} alone). A folder is not moved into itself or into what is inside it | one object ({id}) |
| `file.trash` | Put a file or folder of yours in the bin ({id}): a folder goes with all that is in it. file.put_back brings it back; file.erase deletes it for good | one object ({id}) |
| `file.put_back` | Bring a file or folder back from the bin ({id}) to where it was, with what went into the bin with it | one object ({id}) |
| `file.erase` | Delete for good what is in the bin ({id}, or {all: true} for the whole bin): it cannot be brought back. The content is removed too, unless another file holds the same | one object ({id}) or the whole class |
| `file.share` | Say who else reads a file or folder of yours ({id, with: ["amy", "bo"]}; {with: "members"}: everyone signed in; {with: []}: no one). A shared folder shares what is in it | one object ({id}) |
| `file.versions` | The versions of a file's content ({id}): when each was sent, by whom, its size. New content is sent with POST /files?replace=<id>; GET /files/<id>?version=<n> reads an earlier one | one object ({id}) |
| `file.look` | What a file holds, read for looking at it ({id}): the sheets of a workbook and the rows of one ({how: {sheet: "2024"}}), the words of a Word file or a PDF line by line, the words of each slide of a presentation, the entries of a zip and one of them read ({how: {entry: "data.csv"}}), the rows of a table file. {version} reads an earlier content. The first 2,000 rows are given, and it is said when there are more | one object ({id}) |
| `file.parts` | The words of an Office file by their places ({id}): the paragraphs of a Word file ("p1", "p2", …), the paragraphs of each slide of a presentation ("s1.p1"), the cells of one sheet of a workbook ("B3"; {how: {sheet}} names the sheet). What file.edit changes | one object ({id}) |
| `file.edit` | Change the words of an Office file in place ({id, changes: [{at: "p3", text: "the new words"}]}; the places are those file.parts gives). Only the words change — the fonts, the pictures, the layout and the formulas stay — and the file is one version on. A cell worked out by a formula is not changed. {version} is the version the places were read from: the change is refused when the file has moved on | one object ({id}) |
| `file.send` | Send a file of your own to your cloud drive ({id, to: "dropbox" \| "google_drive" \| "onedrive"}) to work on it there in that drive's own editor; the answer has out.url, where it is opened. Sent again, it replaces what was sent before. Not a file marked to stay, nor one in a folder that is | one object ({id}) |
| `file.fetch` | Fetch a file back from the drive it was sent to ({id}): what is there now becomes a new version here; unchanged: true when it is the same | one object ({id}) |
| `file.stay` | Mark a file or a folder to stay in the platform ({id, stays: true}): it is not sent to any drive, nor is anything in the folder; {stays: false} lifts it | one object ({id}) |
| `file.revert` | Bring back the content a file had at an earlier version ({id, version}): the file goes one version on and holds what it held then | one object ({id}) |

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
| `sign_in` | json |  | For a source asked per user that is connected by signing in there (OAuth 2): {"authorize": "https://…", "token": "https://…", "scopes": ["…"], "write_scopes": ["…"] (leave to write there, asked for with the rest), "client_id": "NAME_OF_THE_KEY", "client_secret": "NAME_OF_THE_KEY"} — the names of keys kept where the platform is started. Also "secret_in": "header" where the source wants the id and secret as HTTP Basic ("json" where it wants the request as a JSON object), and "takes": {"realm": "realmId"} for settings of the account the source itself gives when it sends the user back. |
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

Layer: io_out. A way of drawing one block of a page — a table, a chart, cards, a timeline, a map, a form…: each says what it suits (fits) and what it must be told (needs); a block names one with show and tells it with "with". A component holds no content and no other component: what is shown, and how several are laid out together, is the page's. They are the platform's own: listed and searched here, not made or changed.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `title` | text | required | Its name, a few words. |
| `means` | text |  | What it shows, one sentence. |
| `fits` | text |  | What it suits: the kind of data and the question it answers. |
| `also` | text |  | What it is also called, in other words and languages: what a search for it may say. |
| `kind` | text |  | drawn: every component is a way of drawing (kept so that a list narrowed by it answers as before). |
| `needs` | json |  | What "with" must say — [{"key": "x", "what": "column", "required": true, "means": "…"}]. |
| `example` | json |  | One block that works. |

### `page` — Page

Layer: io_out. What people are shown: a title and blocks, each block one read of a class (a list, or counts by group) drawn as a table, which the reader may search and narrow where the block allows. The presentation layer keeps it; the platform draws it (the console's Pages) and reads for whoever opens it. audience says who may open it: administrators, staff (everyone who works in a layer) or members (everyone signed in); a page for staff or members shows classes of the data layer and of the presentation layer, never what is administrative.

| Field | Type | Marks | Means |
|---|---|---|---|
| `id` | text |  | The object id (given at create, or assigned). |
| `title` | text | required | The page's name, a few words. |
| `means` | text |  | What a reader learns here, one sentence shown under the title. |
| `audience` | text |  | Who may open it: administrators (when left out), staff, or members. |
| `order` | number |  | Where it sits among the pages (smaller first). |
| `params` | list |  | Names a visit fills in (from the address, or from the link that led here): "$name" stands wherever the value goes — in where, in a title, even as the class. One page then serves every object of a kind. |
| `example` | json |  | For a page with params: one visit that works, {"id": "d1"} — the page is checked with it. |
| `layout` | text |  | How its blocks are laid out: scroll (one under the other; the default), tabs (one at a time, by title), slides (one at a time, in order — a presentation) or grid (side by side on 12 columns, each block as wide as its span, wrapping). |
| `blocks` | json | required | The page's parts, 1 to 12 (more inside containers): [{"title":"Find a drug","class":"drug","fields":["name","ingredient","maker"],"search":true,"filters":["form"],"sort":"name","limit":50}] or with counts: {"title":"Drugs by form","class":"drug","group":["form"],"agg":{"n":"count"}}. In where, "$today" is the day the page is opened ({"due":{"gte":"$today"}}). where, fields, sort, limit, group and agg are those of list; a date may be given as "-1d", "-6h", "-30m" (that long ago). A block is drawn as a table unless show names another component — numbers, bar, column, stacked, line, area, pie, scatter, heatmap, ranking, progress, list, cards, record, compare, tags, timeline, calendar, board, gallery, image, video, audio, document, files, map, density, clusters, track, shapes, scatter3d, model, text — told which columns to draw with "with": {"show": "bar", "with": {"x": "<field>", "y": "<field>"}}; component.list({}) says what each suits and needs. A page is a tree: a block may be a container, which holds other blocks and shows nothing of its own — {"show": "grid", "title": …, "span": …, "blocks": [ …blocks… ]}, with show one of grid (its blocks side by side on 12 columns, wrapping), tabs (one at a time, by title), slides (one at a time, in order), card (a titled frame, its blocks on a grid), side (the first block to one side, the rest beside it) or fold (closed until opened). A container holds 1 to 12 blocks — reads, words, or containers again, up to 4 deep; a page shows up to 40 blocks in all. Any block may say its width, "span": 1 to 12 (twelfths of what holds it; drawn inside a container, or when the layout of the page is grid); left out, it takes what suits its component — a figure alone 3, a gauge or a pie 4, a chart 6, a table, a map or a form 12. Blocks are numbered in the order they are read, through the containers: that number is what page.show({block}), page.enter and the "block" of a link name. A page is a template: with params (names a visit fills in) and "$name" where a value goes, one page serves every object of a kind — a link leads to it with {"page": …, "param": "id"}, and open: {"page": …, "param": "id"} makes each whole row lead there. Its title may hold {name}: that field of the first row of its first block. A block may be words alone, written into the page: {"title": "Summary", "text": "…"} — paragraphs, "# headings", "- lists", "\| tables \|", and links [words](page:<page id>) or [words](https://…). "links": {"<field>": {"page": "<page id>", "filter": "<field that page is narrowed by>"}} makes a value lead on to another page. search: true lets the reader type words (the class has a text field; one marked searchable is found by whole words, best match first); filters are fields the reader may narrow by. Each block is tried when the page is saved. |

| Action | Does | On |
|---|---|---|
| `page.library` | The pages the library offers ready-made — browse, detail, map, overview, cards, gallery, timeline, board, trend, reader, network, tree, folders (files in folders), wiki (pages under pages), clip (addresses kept and read), forms, sheets, checklists and more, and site (a whole set for a class). Each is told a class and lays itself out from the class's own fields ({q} finds by words; {id} shows one; {class} says which fit that class) | one object ({id}) or the whole class |
| `page.install` | Make pages of a pattern of the library ({id: "site", params: {class: "volcano"}, audience: "members"}): ordinary pages, named after the class (or {name}), that lead to one another; {share: "team"} makes what people enter on them everyone's to read and change (true: to read only; left out: each person's own); {renew: true} lays out again the ones already here | one object ({id}) |
| `page.enter` | Put something in through a page, as yourself ({id, block, data: {<field>: <value>}}): a block that takes input (form, quick, rate) adds an object of yours; {object: <a key the block gave>, data} changes a row the block lets you edit, {object, remove: true} deletes one. The page says which fields; you give only the values | one object ({id}) |
| `page.show` | Open a page ({id}): its blocks, read for you. A page that takes params is opened with them ({id: "drug", params: {id: "d1"}}). {block: 0, q: "words", filters: {field: value}, offset} searches and narrows one block where it allows it; {block, sort: "-<column>"} puts its rows in another order; {block, options: "<a filter>"} gives the values that filter may take. With nothing, the pages you may open | one object ({id}) or the whole class |

### `agent` — Agent

Layer: work. An agent of the platform: the layers it works in, what it is there for, and the messages it listens to. A message it listens to is put in its queue when it is sent; a burst of changes of one class is one piece of work, its objects listed in payload.objects (200 at most, then another begins). An agent has no timer: a program with one sends it a request. Kept by the work (manager) layer.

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

Layer: work. A layer of the platform: what it is for, what it writes, the agent that works in it. The source layer, the analysis and the presentation layer (io_in, refine, io_out) read themselves, the data layer, and the audit and work layers — never each other; data, audit and work read every layer. Kept by the platform.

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
| `message.send` | Send a message ({topic, to?, target, body, priority}): published to every subscriber of the topic, or — when {to} names one — to a layer, an agent, or a program (its id, "layer.name": the message starts one run of it, told the body; what that run returns is the reply) | the whole class |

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

### `task` — Reply

Layer: work. The reply to one message, for one recipient. A message is a request; delivered, it makes one reply per recipient — open at first (queued, running, waiting), then filled with the result, or failed, or cancelled (a promise kept or not). Whoever sent the message waits for the reply or cancels it by its id. In a queue: what it is, about which object, who asked, how it ended. Every recipient has one queue: an agent, a job (pool is the job's id; each of its runs is one piece of work, its result the run's report) or the administrators ("admin"). Only a message makes one: a request, a message listened to, and also a timer that came due (the platform's clock sends it, topic "timer") and a run by hand (whoever ran it sends it, topic "manual") — each is written as a message, named in messages. Written by the platform.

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
| `task.waiting` | What waits for an administrator: each request the manager sent to people, with what was tried, why no agent can do the rest and the one thing needed, oldest first | the whole class |
| `task.answer` | An administrator answers a request that waits for people ({id} from task.waiting; {says}: what was done or decided): the request ends and whoever asked goes on with the answer | one object ({id}) |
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

## The standard library

What is at hand before anything is written. Each is asked about in full where it is used: `describe`, `component.list`, `page.library`, `job.library`, `source.library`.

### Refinery tools (248)

| Tool | Told | Does |
|---|---|---|
| `biz.abc` | `{rows, item, value, a?, b?}` | Which few carry the trade |
| `biz.absence` | `{rows, start, end, who?, kind?, months?, top?, today?}` | How much people are away, from the rows of time off, leave or absences |
| `biz.ads` | `{rows, by?, spend, impressions?, clicks?, conversions?, revenue?, customers?}` | What adverts bring back |
| `biz.aging` | `{rows, due, amount, today, by?, edges?}` | How old what is owed is |
| `biz.attribution` | `{rows, customer, channel, date, value, model?}` | Which channel gets the credit for a sale |
| `biz.backlog` | `{rows, opened, closed?, every?, periods?, today?}` | Whether work is keeping up, from the rows of tasks, tickets or orders |
| `biz.breakeven` | `{fixed, price, cost, target?}` | How much must be sold to cover the costs |
| `biz.cohorts` | `{rows, customer, date, every?, amount?}` | Whether the customers won in one period still buy in the next ones |
| `biz.customers` | `{rows, customer, date, amount?, today?}` | Each customer from the rows of what they bought (orders, payments, visits) |
| `biz.cycle` | `{revenue, cost, receivables, inventory?, payables?, days?}` | How long money is tied up in the trade (the cash conversion cycle) |
| `biz.depreciation` | `{cost, years, salvage?, method?, start?}` | What a thing bought is worth year by year |
| `biz.funnel` | `{rows, who, step, steps, date?}` | Where people drop out on the way through steps in order ({steps |
| `biz.headcount` | `{rows, hired, left?, by?, months?, today?}` | How a staff grows and turns over, from the rows of people |
| `biz.lifetime` | `{rows, start, end?, by?, today?, at?}` | How long they stay |
| `biz.loan` | `{amount, rate, periods, every?, payment?}` | A loan paid off in equal payments |
| `biz.margin` | `{rows, revenue, cost, by?}` | What is left of what was sold |
| `biz.pace` | `{budget, spent, start, end, today?, rows?, by?}` | Whether a budget will last |
| `biz.pipeline` | `{rows, stage, amount, won?, lost?, probability?}` | The sales pipeline from the rows of deals |
| `biz.price` | `{rows, price, quantity, cost?}` | How much the quantity sold moves with the price (price elasticity) |
| `biz.rate` | `{rows, field, is, among?, by?, date?}` | How often something happens — a no-show rate, a win rate, a return rate, a share of defects |
| `biz.reconcile` | `{left, right, amount, date?, ref?, days?, tolerance?}` | Which payment belongs to which order |
| `biz.recurring` | `{rows, customer, amount, start, end?, today?}` | Recurring revenue month by month, from the rows of subscriptions |
| `biz.reorder` | `{rows, item, date, quantity, lead_days, stock?, service?, today?, days?}` | When to order again |
| `biz.runway` | `{rows, date, amount, balance, months?}` | How long the money lasts |
| `biz.sample` | `{rate, change, sure?, power?}` | How many are needed in a trial of two versions (an A/B test) before its answer can be trusted |
| `biz.satisfaction` | `{rows, score, scale?, by?, date?}` | How satisfied people are, from the rows of ratings or survey answers |
| `biz.service` | `{rows, opened, closed?, by?, target_hours?, today?}` | How fast requests are dealt with, from the rows of tickets, cases or orders |
| `biz.statement` | `{rows, date, amount, kind?, months?, top?}` | Income and expense, month by month and by kind |
| `biz.stock` | `{rows, stock, cost?, price?, name?, by?, low?, top?}` | What is kept in stock and what it is worth |
| `biz.tiers` | `{amount?, rows?, field?, tiers, as?}` | An amount put through tiers, each slice at its own rate |
| `biz.utilization` | `{rows, hours, billable, by?, date?, amount?, billed?, capacity?, top?, today?}` | How much of the time worked can be invoiced, from the rows of tracked time |
| `biz.variance` | `{rows, actual, plan, by?, price_actual?, price_plan?}` | What came out against what was planned |
| `biz.worth` | `{flows?, rows?, amount?, rate?}` | What a run of payments is worth |
| `calc.accuracy` | `{rows, actual, forecast, by?}` | How far forecasts were off |
| `calc.agenda` | `{rows, start, end?, title?, from?, to?, hours?, least?}` | What each day holds and where it is free |
| `calc.allocate` | `{rows, total, weight, as?, step?}` | A total shared out in proportion, so that the parts add up to it exactly |
| `calc.anomalies` | `{rows, date, value, window?, k?, by?}` | The moments a number counted over time stepped out of line |
| `calc.assign` | `{rows, hours, people, days?, who?}` | Tasks fitted to the people there are |
| `calc.attendance` | `{rows, who, mark, date?, every?, present?, late?, absent?, excused?}` | A register counted, from rows that each say {who} and how they were marked ({mark}) |
| `calc.bins` | `{values?, rows?, field?, bins?, width?, edges?}` | How numbers are spread |
| `calc.bom` | `{rows, parent, part, quantity, of, count?}` | What is needed in all to build something from its parts (a bill of materials worked through) |
| `calc.capability` | `{values?, rows?, field?, lower?, upper?}` | Whether what is made or measured fits inside the limits it is held to (process capability) |
| `calc.capacity` | `{rows, slot, capacity, amount?, resource?}` | What is booked against what there is room for |
| `calc.cashflow` | `{rows, date, amount, balance, from, months?, every?, until?, floor?}` | The cash ahead, from what is expected to come in and go out |
| `calc.change` | `{rows, field, order, by?, lag?}` | How a number moved from one row to the next, the rows taken in {order}: change (the difference from the row before) and change_percent — month on month; with {lag |
| `calc.check` | `{rows, rules}` | Rows checked against rules, before they are trusted |
| `calc.checklist` | `{rows, done, list?, who?, item?, top?}` | How much of what had to be checked was checked |
| `calc.cluster` | `{rows, fields, k, as?}` | Rows sorted into {k} groups of rows that are alike in the numbers named ({fields}), each field first put on a common scale (k-means) |
| `calc.compare` | `{before, after, key, fields?}` | What changed between two versions of a list |
| `calc.compound` | `{rate, start?, add?, periods?, goal?}` | What money grows to, and what reaching a sum takes |
| `calc.concentration` | `{rows, value, by?}` | How unevenly a total is spread |
| `calc.confidence` | `{values?, rows?, field?, hits?, of?, level?}` | How far a figure found in a sample may be off |
| `calc.consumption` | `{rows, date, reading, meter?, jump?}` | What was used between meter readings |
| `calc.control` | `{values?, rows?, field?, order?, base?, run?}` | Whether a process is steady or something changed (a control chart of single values) |
| `calc.convert` | `{value?, values?, from, to}` | An amount in another unit |
| `calc.correlate` | `{rows, x, y}` | How two numbers of the rows go together, -1 to 1 (r) |
| `calc.crosstab` | `{rows, row, column, value?, agg?, share?}` | A table of how two things go together |
| `calc.currency` | `{rows, amount, currency, to, rates, as?}` | Amounts in many currencies brought to one |
| `calc.dedupe` | `{rows, by, keep?, order?}` | One row kept of each thing |
| `calc.derive` | `{rows, set, digits?}` | Fields of the {rows} worked out from the others, row by row |
| `calc.dose` | `{from, to, every, rows?, time?, within?, now?}` | What was due and whether it was given |
| `calc.due` | `{rows, due, today, done?}` | What is due when |
| `calc.duplicates` | `{rows, by, least?}` | Rows that look like the same thing written twice |
| `calc.encode` | `{rows, field, most?}` | A field of kinds made into numbers |
| `calc.eoq` | `{demand, order_cost, holding, days?, lead_days?, pack?}` | How much to order at a time so that ordering and keeping stock cost the least together (the economic order quantity) |
| `calc.estimate` | `{rows, low, likely, high}` | Estimates given as three figures added up with their doubt (three-point, PERT) |
| `calc.fill` | `{rows, field, with, order?, by?}` | Gaps in a field filled in |
| `calc.filter` | `{rows, where}` | The rows that meet conditions — for rows that are not stored (a source's answer, another tool's result) |
| `calc.flatten` | `{rows, field}` | A row for each item of a list field |
| `calc.forecast` | `{rows, date, value, ahead?, season?}` | What a number that has been counted period by period may do next |
| `calc.fuel` | `{rows, odometer, fuel, vehicle?, cost?, full?}` | How far a vehicle goes on its fuel, from the rows of fill-ups |
| `calc.goalseek` | `{inputs, formulas, output, target, change, low?, high?}` | The value of one input that makes the result come out at a target |
| `calc.grades` | `{rows, parts, out_of?, bands?, missing?, as?}` | A final mark from its parts |
| `calc.group` | `{rows, by, agg}` | Rows gathered by fields, with what is counted for each group — for rows that are not stored (a source's answer, another tool's result) |
| `calc.growth` | `{rows, field, order, by?}` | How fast a number grew from the first row to the last (taken in {order}) |
| `calc.headroom` | `{rows, limit, used, rate?, today?, soon?}` | How close things are to their limits and when each will be reached |
| `calc.index` | `{rows, field, order, by?, base?, as?}` | A number shown against where it started |
| `calc.interpolate` | `{rows, x, y, at?}` | A figure between two known ones, on the straight line between them |
| `calc.intervals` | `{rows, start, end, by?}` | Spans joined |
| `calc.join` | `{left, right, on, keep?}` | Two lists of rows put side by side where a field agrees |
| `calc.key` | `{rows, from, as?}` | A key for each row, made from what tells it apart |
| `calc.lag` | `{rows, field, order, by?, steps?, as?}` | Each row with the value the row before it had — the rows taken in {order} (a date, say), within each group with {by}: yesterday's price beside today's, the last order before this one, the reading before |
| `calc.learn` | `{rows, target, features, method?, as?}` | A rule learned from the rows whose {target} is known, and used on the rows where it is empty |
| `calc.loads` | `{rows, vehicle, capacity, weight?, volume?}` | Whether what each vehicle is given fits on it |
| `calc.ltv` | `{revenue, churn, margin?, acquisition?, rate?}` | What a customer is worth over the time they stay (lifetime value) |
| `calc.markup` | `{cost?, price?, margin?, markup?, discount?, keep?}` | Margin and markup told apart, and what a discount does to them |
| `calc.match` | `{rows, with, on, to?, least?, take?}` | Two lists that name the same things differently, put together |
| `calc.moving` | `{rows, field, order, window, agg?, by?, as?}` | A number smoothed over time |
| `calc.mtbf` | `{rows, start, from, to, end?, asset?}` | How reliable things are, from the rows of their breakdowns or outages |
| `calc.newsvendor` | `{price, cost, mean, sd, salvage?, shortage?}` | How many to stock of something sold for one season or one day only — papers, bread, a festival's shirts — when what is left over is lost (the newsvendor rule) |
| `calc.oee` | `{rows, planned, run, made, good, ideal, by?}` | How much a machine or a line gives of what it could (overall equipment effectiveness) |
| `calc.outliers` | `{rows, field, method?, k?}` | The rows whose number in a field stands far from the rest |
| `calc.pack` | `{rows, size, capacity, name?}` | Things fitted into as few containers as will hold them — parcels into vans, files onto disks, jobs into shifts, cuts out of bars |
| `calc.paths` | `{rows, by, order, step, longest?}` | The ways people go from one step to the next |
| `calc.payoff` | `{rows, option, chances}` | Options set against what may happen (a payoff table) |
| `calc.periods` | `{rows, date, value, every?, agg?, by?}` | A number over time, gathered into periods ({every}: "week" (named by its Monday), "month", "quarter" or "year" — year unless said; {agg}: sum, avg, count, min, max, last — sum unless said — or ratio (percent |
| `calc.phasing` | `{rows, date, value, target, year?, step?}` | A target for the year laid over its twelve months by the shape of the past |
| `calc.pick` | `{rows, value, cost, budget, must?}` | What to take when not everything fits the budget |
| `calc.pivot` | `{rows, row, column, value, agg?}` | Long rows made wide |
| `calc.profile` | `{rows, top?}` | What a table is like, field by field |
| `calc.project` | `{rows, id, days, after?, name?}` | Which tasks decide when a project ends (the critical path) |
| `calc.prorate` | `{amount, from, to, every?, step?}` | An amount spread over the time it covers, by days |
| `calc.quantiles` | `{values?, rows?, field?, at?, by?}` | The values below which a given share of the numbers fall |
| `calc.queue` | `{arrivals, service, servers?, target?}` | How long a line gets |
| `calc.rank` | `{rows, field, by?, as?, lowest?}` | Each row's place when the rows are put in order of a number, largest first ("-field" in {field} is not needed; {field |
| `calc.ratio` | `{rows, top, bottom, as, per?}` | One number of each row divided by another, as a new field |
| `calc.recode` | `{rows, field, map, otherwise?, as?}` | Values written many ways brought to one |
| `calc.reduce` | `{rows, fields, to?, as?}` | Many numbers of each row brought down to {to} (2, or 3) that keep as much of the difference between rows as that many can (principal components) |
| `calc.regress` | `{rows, y, x}` | How one number depends on several others at once |
| `calc.resample` | `{rows, date, every, agg, by?, fill?}` | Every period present, from the first to the last, also those in which nothing happened |
| `calc.rhythm` | `{rows, time, value?, offset?}` | When in the week things happen |
| `calc.round` | `{rows, fields, to?, way?}` | Numbers rounded to a step |
| `calc.rules` | `{rows, group, item, least?, top?}` | What goes together |
| `calc.running` | `{rows, field, order, by?, as?}` | A running total |
| `calc.sample` | `{rows, n, seed?}` | A few rows taken by chance, evenly ({n} of them) — the same ones each time for the same {seed}, so that a check can be repeated |
| `calc.scale` | `{rows, field, method?, by?, as?}` | Numbers put on a common scale so that different measures can be compared or added |
| `calc.scenario` | `{inputs, formulas, scenarios?}` | A small model worked out under several cases |
| `calc.schema` | `{rows}` | What each column of some {rows} holds, so that a class can be defined for them |
| `calc.seasons` | `{rows, date, value, period?}` | A number counted over time taken apart into three |
| `calc.select` | `{rows, keep?, drop?, rename?}` | The same rows with only the fields kept ({keep}), without the fields dropped ({drop}), and fields renamed ({rename |
| `calc.sensitivity` | `{inputs, formulas, output, by?}` | Which input moves the result most (one at a time — the tornado) |
| `calc.sessions` | `{rows, time, by?, gap?, as?}` | Visits told apart |
| `calc.settle` | `{rows, paid_by, amount, among?, people?}` | Who owes whom after costs were shared |
| `calc.share` | `{rows, field, by?, as?}` | What part of the whole each row's number is, 0 to 1 (share), and the same in per cent — of all the rows, or with {by} of its own group |
| `calc.shifts` | `{rows, date, value, by?, least?, most?}` | When a number counted over time moved to a new level and stayed there |
| `calc.simulate` | `{parts, combine?, draws?, above?, seed?}` | A figure that is not known exactly, tried many times |
| `calc.sla` | `{rows, opened, hours, closed?, priority?, now?}` | Whether requests were dealt with in the time promised (a service level) |
| `calc.sort` | `{rows, by, top?}` | Rows put in order by fields ("-amount" for largest first; what has no value comes last), and with {top} only the first few |
| `calc.spaced` | `{grade, reps?, interval?, ease?, today?, rows?}` | When to look at a thing again so that it is remembered (spaced repetition, the SM-2 rule) |
| `calc.split` | `{rows, share?, by?, seed?}` | Rows parted in two by chance |
| `calc.staffing` | `{rows, demand, staff, ratio, least?}` | Whether enough staff are on for those they look after |
| `calc.standouts` | `{rows, field, by, pairs?, least?, top?}` | Which groups stand out |
| `calc.stats` | `{values?, rows?, field?, by?}` | What a list of numbers is like |
| `calc.stocktake` | `{rows, expected, counted, cost?, tolerance?}` | A stock count set against the books |
| `calc.streak` | `{rows, date, by?, every?, today?}` | How many days in a row |
| `calc.survival` | `{rows, start, end, unit?, as_of?}` | How long things last, when some have not ended yet |
| `calc.tags` | `{rows, field, together?, top?}` | The tags of rows counted |
| `calc.tax` | `{rows, amount, rate, prices?, rounding?, step?}` | Tax on the lines of a bill (VAT, GST, sales tax) |
| `calc.test` | `{rows?, field?, by?, a?, b?}` | Whether two groups really differ in a number, or only by chance |
| `calc.timesheet` | `{rows, who, start, end, break?, weekly?, daily?}` | The hours people worked, from the rows of their shifts |
| `calc.top` | `{rows, by, sort, n?, lowest?}` | The first few of each group |
| `calc.trend` | `{rows, x, y}` | The straight line through points |
| `calc.union` | `{lists, tag?}` | Several lists of rows made one ({lists |
| `calc.unpivot` | `{rows, keep, name, value, columns?}` | Wide rows made long |
| `calc.upkeep` | `{rows, today, last?, every_days?, usage?, last_usage?, every_usage?, per_day?, soon?}` | What is due for service, by the calendar or by use, whichever comes first |
| `calc.weighted` | `{rows, value, weight, by?}` | An average in which each row counts by its weight |
| `calc.xyz` | `{rows, item, quantity, period?, x?, y?}` | Which goods sell steadily and which by fits and starts (XYZ classes) |
| `calc.yield` | `{rows, input, output, by?, reason?, step?}` | How much of what goes in comes out good |
| `clean.address` | `{values?, rows?, field?, country?, abbreviations?}` | Addresses written one way, so that the same place is found again |
| `clean.blanks` | `{rows, fields?, also?, trim?}` | The many ways of writing "nothing" made truly empty, so that counts, averages and required fields are right |
| `clean.chars` | `{values?, rows?, field?, keep?, as?}` | Characters that look the same made the same, so that two texts a person reads as equal compare as equal |
| `clean.codes` | `{values?, rows?, field?, kind}` | Whether codes are written right, by their check digits — a slip of the hand or a swapped pair is caught before the code is used |
| `clean.flags` | `{values?, rows?, field?, yes?, no?, as?}` | Yes and no as people and systems write them, read as true and false |
| `clean.names` | `{values?, rows?, field?}` | People's names written one way and taken apart |
| `clean.units` | `{values?, rows?, field?, to?, decimal?}` | Quantities as people write them — "12 kg", "500g", "2.5 lbs", "1,200 grams", "3 ft" — read as an amount and a unit |
| `clean.urls` | `{values?, rows?, field?, drop?}` | Web addresses written one way, so that the same page is counted once |
| `date.diff` | `{from?, to?, rows?, unit?, as?, off?}` | How long between two dates, in days (or {unit}: weeks, months, years; "workdays" counts Monday to Friday only, the first day not counted, and leaves out the days of {off |
| `date.fiscal` | `{date?, rows?, field?, starts?, as?}` | A date in the year a business keeps |
| `date.parse` | `{values?, rows?, field?, first?, as?}` | Dates as people write them, read as YYYY-MM-DD: "March 5, 2024", "5 Mar 2024", "05/03/2024" (the month first unless {first |
| `date.parts` | `{rows, field, parts?}` | What a date is made of, as fields beside it, for counting by them |
| `date.range` | `{from, to, every?}` | Every date from one to another, a step apart ({every}: "day", "week", "month", "quarter", "year", or "2 weeks"; days when left out) — the full run of periods to lay counts against, so that a period with nothing shows as nothing instead of going missing |
| `date.repeat` | `{from, every, on?, times?, until?, after?}` | The dates of something that comes round |
| `date.rota` | `{from, pattern, days?, to?, first?, teams?}` | A rotating shift pattern laid over the dates |
| `date.shift` | `{date?, values?, rows?, field?, by, as?}` | A date moved by a length of time |
| `date.workday` | `{from?, days, rows?, off?, as?}` | The date so many working days on |
| `date.zone` | `{moment?, values?, rows?, field?, to, as?}` | A moment told in another time zone |
| `geo.area` | `{shape?, rows?, field?, as?}` | How large an area is, in square kilometres, and where its middle is |
| `geo.bearing` | `{from, to}` | Which way one place lies from another |
| `geo.bounds` | `{rows, place?, lat?, lon?}` | Where a set of places lies |
| `geo.centre` | `{rows, place?, weight?}` | The centre of gravity of a set of places — where a warehouse, a meeting or a service point would stand to be near what counts most |
| `geo.cluster` | `{rows, place?, lat?, lon?, km, least?, as?}` | Places gathered into groups that stand together |
| `geo.distance` | `{from?, to, rows?, lat?, lon?}` | How far apart two places are over the earth's surface, in km |
| `geo.grid` | `{rows, place?, lat?, lon?, cell_km?, value?, agg?}` | Places counted square by square |
| `geo.hull` | `{rows, place?}` | The outline round a set of places |
| `geo.inside` | `{rows, place?, areas, shape?, name?, as?}` | Which area each place lies in |
| `geo.matrix` | `{rows, place?, name?, to?}` | How far every place is from every other, as a table |
| `geo.nearest` | `{left, right, lat, lon, within?, top?}` | For each row of one list, the rows of another nearest to it over the earth's surface ({lat, lon}: the fields that hold the place in both, or {lat |
| `geo.parse` | `{values?, rows?, field?, as?}` | Places as they are written, read as {lat, lon}: "40.44, -79.99", "40°26′46″N 79°58′56″W", "N 40 26.767 W 079 58.933", "POINT(-79.99 40.44)". With rows, put beside the field as "place" (or {as}); what cannot be read is left empty and counted |
| `geo.path` | `{rows, place?, lat?, lon?, order?, by?}` | How long a path is |
| `geo.project` | `{from, bearing, km}` | The place one reaches by setting out from {from |
| `geo.round` | `{rows, place?, start?, back?}` | The order to visit stops in |
| `geo.route` | `{rows, place?, name?, loop?}` | The order to visit places in so that the way is short — deliveries, calls, a round of sites |
| `geo.simplify` | `{rows, place?, km, order?}` | A path drawn with fewer points and nearly the same shape (the Douglas–Peucker rule) |
| `geo.speed` | `{rows, time, place?, stop?, most?}` | How fast something moved along its track |
| `geo.within` | `{rows, place?, lat?, lon?, center?, km?, box?, shape?}` | The rows that lie inside an area |
| `graph.degree` | `{rows, from, to, value?}` | How tied-in each thing is, when rows are ties between things (who cites whom, who sells to whom) |
| `graph.groups` | `{rows, from, to, value?}` | Which things hang together in a web of ties |
| `graph.order` | `{rows, id, after, length?, done?}` | The order things can be done in, when some must wait for others |
| `graph.path` | `{rows, from, to, value?, start, end, either_way?}` | The shortest way from one thing to another along the ties |
| `graph.rank` | `{rows, from, to, value?, top?}` | Which things matter most in a web of ties, counting not only how many point to a thing but how much those that point to it matter themselves (PageRank) — the papers most built upon, the accounts most followed by the followed |
| `graph.tree` | `{rows, id, parent, value?}` | What sits under what, worked out from rows that each name their parent |
| `match.merge` | `{rows, by, prefer?, order?}` | The copies of one thing made into one row — a "golden record": rows that say the same in the fields named ({by |
| `match.records` | `{left, right, on, weights?, least?, gap?, take?, top?}` | Two lists that hold the same things under different spellings, matched on several fields at once |
| `rows.facets` | `{rows, fields, where?, top?}` | The counts a filter panel shows beside a list |
| `rows.rank` | `{rows, by, top?}` | Rows ranked on several measures at once — suppliers by price, delivery and rating; candidates, sites, offers |
| `series.cross` | `{rows, date, value, level?, against?}` | When a number counted over time passed a line |
| `series.cycle` | `{rows, date, value, most?}` | Whether a number counted over time ({value}) keeps a beat, and how long it is |
| `series.drawdown` | `{rows, date, value}` | How far a number ({value}) fell from its high, and whether it came back |
| `series.gaps` | `{rows, date, every?}` | Which periods are missing from {rows} that should come one every {every} — "day" (the default), "week" (Monday to Sunday) or "month": between the first {date} (YYYY-MM-DD) and the last, each stretch of periods with no row at all, with its first and last period (a day, a week named by its Monday, a month as YYYY-MM) and how many periods long it is, in order — the first 1,000 stretches; how many there are is in n |
| `series.peaks` | `{rows, date, value, least?, apart?}` | The peaks and troughs of a number counted over time ({value}) |
| `series.runs` | `{rows, date, value, above?, below?}` | The unbroken stretches of a number counted over time ({value}) |
| `series.smooth` | `{rows, date, value, method?, alpha?, window?, as?}` | A number counted over time with its jitter taken out, so that its course shows |
| `series.thin` | `{rows, date, value, to}` | A long series brought down to the few points that still draw it, for a chart |
| `series.yoy` | `{rows, date, value, every?}` | Each period set against the same period a year before, matched by the calendar and not by counting rows back — so a month with nothing does not shift the rest |
| `text.autocomplete` | `{prefix, known?, rows?, field?, weight?, top?}` | What someone is probably typing |
| `text.backlinks` | `{rows, from?, to?, pages?}` | Who points to each page |
| `text.case` | `{text?, values?, rows?, field?, to, as?}` | A text in another case |
| `text.clean` | `{values?, rows?, field?, drop?}` | Text made plain |
| `text.contact` | `{rows, email?, phone?, country?}` | Emails and phone numbers written one way, so that the same person is found again |
| `text.copies` | `{values?, rows?, field?, id?, size?, least?, top?}` | The texts of one list — {values |
| `text.count` | `{values?, rows?, field?}` | How long texts are |
| `text.diff` | `{before, after, by?}` | What changed between two versions of a text |
| `text.distinctive` | `{texts?, rows?, field?, id?, top?, as?}` | The words that mark each text out against the others |
| `text.encode` | `{text?, values?, rows?, field?, how, as?}` | A text written in another code, or read back from one |
| `text.extract` | `{values?, rows?, field?, what}` | What is written inside texts, picked out |
| `text.fill` | `{rows, template, as}` | A text made for each row from its fields |
| `text.frontmatter` | `{text?, texts?, rows?, field?, id?}` | The head of a note read as fields |
| `text.highlights` | `{text?, texts?, rows?, field?, id?, bold?}` | What a reader marked in texts |
| `text.html` | `{text?, values?, rows?, field?, links?, as?}` | The words of a web page, or of any {text} written in HTML, without its marks |
| `text.keywords` | `{values?, rows?, field?, top?, words?, by?}` | The words a set of texts is about |
| `text.label` | `{values?, rows?, field?, kinds, otherwise?, as?, all?}` | Texts sorted into kinds by the words they contain, by rule — no model asked, the same answer every time |
| `text.language` | `{texts?, rows?, field?, as?}` | The language each text is written in, as a code (en, zh, es, fr, de, ja, ko, ru, ar, pt, it, nl, sv, pl, tr, id, vi, hi, el, he, th), with how sure — told from its writing and its commonest words, by rule; null where a text is too short or in none of these |
| `text.links` | `{texts?, rows?, field?, id?, known?}` | The links written in texts, as rows of {from, to, kind}: wiki links ([[Page]], [[Page\|shown]], [[Page#part]] — kind "wiki"), pages named by id (page:abc, or [shown](page:abc) — "page"), web addresses bare or as [shown](https://…) ("url"), pictures (![…](…) — "image"), files ("path") and places on the same page ("section") |
| `text.mask` | `{texts?, rows?, field?, what?, as?}` | What tells who someone is, taken out of a text before it is shown, embedded or sent to a model |
| `text.ngrams` | `{values?, rows?, field?, n?, by?, top?}` | The runs of letters or of words that texts are made of, counted |
| `text.normalize` | `{values?, rows?, field?, as?}` | Names as they are compared |
| `text.outline` | `{text, depth?}` | The contents of a markdown text |
| `text.parse` | `{values?, rows?, field?, as}` | What texts say, read as |
| `text.phonetic` | `{values?, rows?, field?, method?, as?}` | A key for how a name sounds, so that different spellings of one name meet ("Smith" and "Smyth", "Catherine" and "Katherine") |
| `text.query` | `{query, rows?, fields?}` | What was typed in a search box, read by its signs |
| `text.quotes` | `{text?, texts?, rows?, field?, id?, least?}` | What texts quote |
| `text.readability` | `{text?, values?, rows?, field?, as?}` | How hard an English text is to read, by rule |
| `text.related` | `{texts?, rows?, field?, id?, top?, least?}` | For each text, the other texts of the same list nearest to it in what they say — "related notes": a score from 0 to 1 by the words they share (the cosine between them, a rarer word weighing more |
| `text.search` | `{rows, query, fields?, top?, weights?, match?, exact?, k1?, b?, as?}` | Rows ranked against what was typed in a search box ({query}: "late invoice acme") by the words they hold in {fields} (every field that holds text when left out) |
| `text.sections` | `{text, level?, least?}` | A markdown text cut at its headings |
| `text.sentiment` | `{texts?, rows?, field?, as?}` | Whether a text is pleased or not, by the words it uses |
| `text.shorten` | `{text?, values?, rows?, field?, to, end?, as?}` | A text cut to fit |
| `text.similar` | `{left, right, least?, top?}` | For each text of one list, the texts of another most like it (score 0 to 1, by the letters that differ and the words they share) |
| `text.snippet` | `{query, text?, rows?, field?, size?, mark?, as?}` | The passage of a text that shows why it was found |
| `text.spell` | `{number?, values?, rows?, field?, hundredths?, as?}` | A number written out in English words, as on a cheque, a contract or a receipt |
| `text.split` | `{text?, values?, rows?, field?, into, size?, overlap?}` | A text cut into pieces |
| `text.suggest` | `{query, known?, rows?, field?, most?, top?}` | A misspelt word put right — "did you mean": each word of {query} is looked up among the words that exist — {known |
| `text.summary` | `{text, sentences?}` | A long text brought down to its few sentences that say most |
| `text.synonyms` | `{query, synonyms, both_ways?}` | A query widened by the words that mean the same, so that a search for "bill" also finds "invoice": {synonyms} is the caller's own map from a word or phrase to its alternatives ({"invoice": ["bill", "receipt"], "new york": "NYC"} — up to 5,000 entries; none is built in, for what means the same differs from trade to trade) |
| `text.table` | `{text, header?, numbers?, which?}` | A table written in a text, read as rows |
| `text.tasks` | `{text?, texts?, rows?, field?, id?, today?}` | The tasks written in notes, as rows |
| `text.terms` | `{texts?, rows?, field?, least?, top?}` | The terms texts keep using, for a glossary |
| `text.unlinked` | `{rows, field, title, id?, aliases?}` | Where a page names another page without linking to it |

### Components (146)

| Component | Shows | Fits |
|---|---|---|
| `table` | Rows and columns, as they are read. | Looking things up; many fields at once; anything, when nothing else fits. |
| `list` | One line a row: a name, a line under it, a value at the end. | A short list to scan: names with one detail each. |
| `cards` | Each row a card: a name, a line under it, and a few fields. | Things with several details each, to browse rather than compare. |
| `record` | One object, field by field. | Everything about one thing (the block reads one object: where {id: …} or limit 1). |
| `compare` | A few objects as columns, their fields as lines. | Comparing two to five things field by field. |
| `numbers` | A few figures that stand alone, large. | One headline number, or a handful (totals, counts, averages). |
| `progress` | How far each value is toward a target. | Shares of a whole or of a goal: done of planned, used of allowed. |
| `bar` | Horizontal bars, one a name; up to 4 measures side by side. | Amounts by name, many or long names; ranking by size. |
| `column` | Upright bars along an axis. | Amounts by period or by a few short names (months, years, sizes). |
| `stacked` | Each bar split into its parts. | A total by name and what it is made of (2 to 4 parts). |
| `line` | Lines over an ordered axis; up to 4. | Change over time; a trend. |
| `area` | A line with what is under it filled. | How much over time, where the amount itself matters (one measure). |
| `pie` | A ring cut into shares; the smallest are folded into "Other". | Parts of one whole, 2 to 6 of them. For more, or to compare sizes closely, use bars. |
| `scatter` | A dot a row, placed by two numbers. | How two measures go together; outliers. |
| `heatmap` | A grid of two kinds, each cell shaded by a number. | A measure across two categories at once (region by month). |
| `ranking` | Numbered from the top, each with its value. | The top few of something (sort the block, largest first). |
| `tags` | Names as small labels, with a count where there is one. | The kinds there are, at a glance (counts by a field). |
| `timeline` | Rows down a line of time. | What happened when; what is coming (sort the block by the date). |
| `calendar` | Months as grids of days, each day shaded by how much falls on it. | When things cluster: deadlines, events, activity by day. |
| `board` | Columns by a kind, each row a card in its column. | Things by stage or status. |
| `gallery` | Pictures in a grid, each with a caption. | Objects that have a picture. |
| `image` | Pictures at full width, one under the other, each with a caption. | One picture or a few to look at closely: a scan, a figure, a photograph. |
| `video` | Videos to play, each with its name. | Recordings kept as files or at an address (mp4, webm, mov). |
| `audio` | Sound to play, a line a recording. | Recordings, calls, podcasts (mp3, wav, m4a, ogg). |
| `document` | A document shown in the page: a PDF in its own frame, a text file as text, a picture as a picture; anything else is offered to download. | Reading a file where it is kept: a report, a contract, a paper. |
| `files` | Files as a list: name, a note, and a way to open or download each. | The files that belong to something: attachments, sources, exports. |
| `map` | Places as dots on a map; a value, where one is named, sets the size of each dot, and a kind (by) its colour, with a key. | Where things are: sites, stations, events, customers. The place is a field of type place, or two number fields (lat and lon). |
| `density` | A map shaded by how much there is in each spot. | Where things cluster when there are too many to show one by one (hundreds or thousands of places). |
| `clusters` | Places gathered into circles that say how many are there; they come apart as the map is brought closer, down to single places. | Thousands of places where each still matters: every shop, every sensor, every record with an address. |
| `countries` | A map of the world with each country shaded by a number, light to dark. A row names its country in English or by its ISO code (two letters, three letters or the number); the outlines are the map's own, nothing else is needed. | A measure by country: population, income, cases, how many of something each has (a choropleth). The smallest countries are not on this map. |
| `gridmap` | The area the places cover cut into equal squares, each shaded by how many places fall in it (or by the sum of a value); every square says its exact figure. | Counts by area when exact figures matter and the places are too many to read one by one: incidents, sightings, sales by square. |
| `track` | Places joined in the order they are read into a line, with its stops marked; a field to group by draws one line a group. | A path: a trip, a route, a vehicle or an animal followed over time (sort the block by the time). |
| `shapes` | Areas, lines and points kept as GeoJSON drawn on a map; a value, where one is named, shades each area (light to dark). | GIS data: boundaries, parcels, routes, regions compared by a number (a choropleth). |
| `scatter3d` | A dot a row placed by three numbers, in a box to turn with the mouse; takes many thousands of points (a point cloud). | How three measures go together; measured points in space. |
| `bars3d` | Columns standing on a floor, one for each pair of two kinds, as tall as its number; turned with the mouse. | One number across two kinds at once (region by product, weekday by hour) when the shape of the whole matters more than exact reading. For exact reading the heat map or the cross table is better. |
| `surface` | A surface over a floor whose height at each spot is a number; rows give the two positions and the height and are laid on a grid. Turned with the mouse. | A measure over two continuous ones: terrain, a temperature or yield field, a response over two settings. |
| `globe` | Places as dots on a globe to turn, with the outlines of the countries; a value, where one is named, sets the size of each. | Things spread over the whole world, where a flat map distorts or splits them: earthquakes, flights, stations, launches. |
| `world` | A scene in three dimensions to look around in with the mouse: a place as a world model made it from photographs, or as it was scanned (Gaussian splats). | Places and things kept as a scene: a room, a shop, a field, a building site, a product seen from all sides. model.world makes one from photographs. |
| `model` | A three-dimensional model to turn with the mouse. | Objects that have a model kept as a .glb, .stl, .obj or .ply file: parts, buildings, scans. |
| `tree` | Rows nested under the row each names as its parent, to open and close. | What sits under what: an organisation, a classification, parts of parts, folders, a family of things. |
| `network` | Things as dots and what ties them as lines, laid out so that what is tied sits together; the more ties, the larger the dot. | Who or what is linked to what: citations, co-authors, suppliers, interactions, dependencies (a row a tie). |
| `flow` | Amounts passing from the things on the left to the things on the right, each band as wide as its amount. | Where something goes: money from sources to uses, people between stages, trade between regions (a row a flow; group and sum first). |
| `flows` | A curved line from one place to another for each row, thicker for a larger value. | Movement between places: routes flown, shipments, migration, calls between sites. |
| `histogram` | How the values of one number are spread: the range cut into equal steps, a bar for how many fall in each. | The shape of a measure across many rows: where most lie, how wide, one hump or two. |
| `boxplot` | For each kind a box: the middle value, the half of the rows around it, the reach of the rest, and the ones far out as dots. | Comparing how a measure is spread across a few kinds (price by form, wait by clinic). |
| `gauge` | A half ring filled as far as a value has come toward its top, with the figure in the middle; one a row, up to 8. | One figure against a limit or a goal: used of allowed, raised of wanted. |
| `funnel` | Steps one under the other, each as wide as how many are left, with its share of the first and of the step before. | How many get through each stage of something (applied, interviewed, hired); sort the block in the order of the steps. |
| `treemap` | A rectangle cut into tiles, each as large as its value; larger values are darker. | Parts of a whole when there are many (10 to 100) and their sizes differ widely: spending by item, size by country. |
| `band` | A line over an ordered axis with a shaded band around it, from a low value to a high one. | A figure with how far it may be off: a forecast with its interval, a mean with its spread, a target with its tolerance. Where a row has no low or high the line goes on without the band. |
| `parallel` | One upright scale a measure, each with its own range; a row is a line crossing them all at its values. | Comparing up to 40 things on 2 to 8 measures of different units at once (price, weight, rating), and seeing which go together. |
| `overlap` | How many rows carry each combination of marks: a bar for each combination, and under it dots showing which marks it is made of. | What goes together: which tags, symptoms, features or channels come alone and which in pairs or threes. The marks are the values of a list field, or several yes/no fields. |
| `radar` | Spokes around a centre, one a row; each measure is a shape drawn across them. Up to 4 measures, 3 to 12 rows. | A profile across several aspects, or two or three profiles laid over each other (the measures share one scale). |
| `pareto` | Bars from the largest down, each as its share of the whole, with a line of the running share and a mark at 80%. | Which few make most of it: defects by kind, sales by product, complaints by cause. |
| `control` | A number over time with the line of what is usual and limits three typical swings above and below it; what falls outside is marked. | Whether a process is steady: a defect rate by day, a temperature by hour, waiting time by week. With {base: 30} the usual range comes from the first 30 rows, so a later change shows. |
| `waterfall` | Steps up and down from zero: each bar starts where the one before ended, and the last is the total. | How a total comes about from what was added and taken away (income, costs, what is left). |
| `gantt` | A bar a row along one line of time, from its start to its end; today is marked. | What runs when and what overlaps: projects, grants, trials, bookings. |
| `wordcloud` | Words set larger the more they weigh. | Which words or kinds stand out among many (keywords, tags, topics) — an impression; to compare sizes use bars. |
| `change` | Figures that stand alone, each with how much it rose or fell from what it was. | A handful of headline numbers against the last period or the plan. |
| `candlestick` | For each day a thin line from the lowest to the highest and a body from the opening to the closing value. | Prices over time: shares, currencies, goods (sort the block by the date). |
| `sparklines` | A line a kind, one under the other: its name, a small line of its course, its last value and how far it moved. | The course of the same measure for many things at once (20 countries, 40 products), where one chart would be a tangle. Sort the block by the order. |
| `bubble` | A circle a row, placed by two numbers and sized by a third; coloured by a kind where one is named. | Three measures at once (income, life expectancy, population), up to 5 kinds told apart. |
| `range` | For each row a bar that runs from its low value to its high one, all on one scale, with a mark at a third value when there is one. | Ranges set side by side: price bands, a forecast with its low and high, the least and most of a measure, opening hours. |
| `pyramid` | For each row a bar to the left and a bar to the right, back to back on one scale. | Two groups compared band by band: ages by sex, this year against last by month, bought against returned by product. |
| `slope` | Two upright lines, a row joined across from its first value to its second. | How a few things (up to 14) moved between two moments, and which changed places. |
| `code` | The first field as it is, in fixed-width letters; what is JSON is laid out. | Something to copy or read exactly: a JSON value, a query, a log, a script. |
| `crosstab` | A table of two kinds: one down the side, one across the top, a number where they meet, and totals. | Exact figures across two categories (the heat map shows the pattern; this shows the numbers). |
| `layers` | Areas over an ordered axis laid one on another, the top edge their total. | A total over time and what it is made of (2 to 4 parts). |
| `links` | Tiles that open another site: a name, a line under it, where it leads. | Sources, references, further reading — addresses kept in a field. |
| `text` | The first field shown as words: paragraphs, headings, lists, tables, links. | A report or a summary kept as an object (what the refinery wrote). |
| `form` | A form: an input for each field named, by its type (words, a number, a date, yes or no, a choice), and a button that adds the object. | Entering a new thing with several details: a request, a contact, an expense, an answer to a questionnaire. |
| `quick` | One line to type or paste into, and Enter: the first field takes it. The other fields, if any, open underneath. | Jotting something down fast: a note, a task, a link to read later, an idea. |
| `rate` | A row of marks to click (1 to 5 unless told) for the first field, a number; the other fields, if any, as a short form beside it. | Asking how good something was: a score with a line of comment. |
| `upload` | A place to drop a file or choose one; it is kept as the reader's own and an object is added that names it in the first field (a text field). The other fields, if any, are filled in beside it. | Handing something in: a receipt, a contract, a photo, a report, a scan. |
| `sketch` | A surface to draw on with a finger, a pen or the mouse: a few colours, two widths, undo and clear. What was drawn is kept as a picture (PNG), the reader's own, and an object is added that names it in the first field (a text field); the other fields are filled in beside it. | A signature on delivery, a quick diagram, a mark on a plan, a sketch of what was seen on site. |
| `voice` | Records from the microphone when the reader presses the button, plays it back before it is sent, and keeps it as a sound file, the reader's own; an object is added that names it in the first field (a text field), the other fields filled in beside it. The microphone is asked for only on that press. | A note said rather than typed: on a round, in a car, after a call, at a bedside. |
| `write` | The rows as a list of titles; one opened is a large page to write on, with the text as it will read beside it, and Save. For those who may change the row (edit names the text field). | Text that is worked on: notes, drafts, minutes, descriptions, a wiki of one's own. |
| `check` | Each row a line with a box to tick: ticking changes its yes/no field, for those who may change the row. | Things to do, to pack, to check: a list worked through item by item (edit names the yes/no field). |
| `poll` | The choices of the first field as large buttons: one click is the reader's answer. | One question with a few answers: a vote, a preference, a quick check of opinion (choices says the answers; a block beside it counts them). |
| `slider` | A handle to drag along a scale for the first field, a number, with the value shown as it moves; the other fields, if any, beside it. | A number given by feel: how sure, how much, a mood, a share out of 100. |
| `survey` | The fields asked one at a time — a question, its input, Next — with how far along the reader is, and Send at the end. | Several questions that deserve attention one by one: a survey, an intake, an application. |
| `grid` | The rows as a table whose cells of the fields named in edit are typed into in place: Enter or leaving the cell saves it, for those who may change the row. | Many small corrections across rows: prices, quantities, names, dates — a sheet kept in step with the database. |
| `pick` | Each row a line with a few buttons: one click sets its field to that value, for those who may change the row. | Sorting things by hand: a status moved on, a priority given, yes / no / later (edit names the field). |
| `counter` | Each row a line with its number between a minus and a plus: a click changes it by one step, for those who may change the row. | Counting by hand: stock on a shelf, people present, points in a game (edit names the number). |
| `faq` | Each row a line that opens: the question shown, its answer underneath when clicked. | Things asked again and again: help, policies, how-tos, definitions. |
| `steps` | The rows in order as steps along a line, each marked done, now or to come. | Where something stands: an order on its way, an application through its stages, a plan's milestones. |
| `bullet` | Each row a bar for its value with a mark where its target stands, and how far above or below it is. | Actual against plan, row by row: sales against quota, spend against budget, progress against a goal. |
| `quote` | Each row a passage set large, with who said it underneath. | Words worth reading as they were said: testimonials, feedback, findings in a sentence, excerpts. |
| `diff` | Two texts of each row set one above the other, with the words taken out struck through and the words put in marked. | What changed in a wording: a clause, a description, a translation, an edit. |
| `people` | Each row a person: a round picture, or their initials when there is none, the name, a line under it and a few details. | A directory: staff, members, contacts, authors, customers. |
| `countdown` | Each row with the days left until its date, large — or how long ago it was — soonest first as read. | What is coming up: deadlines, renewals, launches, birthdays, expiry dates. |
| `month` | A month as a grid of days (weeks start on Monday), each day with the names of what falls on it; a day opened lists its entries underneath, and arrows go to the months before and after that have any. | What is on which day, read by name: appointments, deliveries, shifts, content to publish, leave. (The calendar shades days by how much; this says what.) |
| `week` | A week as columns of days (Monday first) with the hours down the side; each row a block from its start to its end (an hour when no end is given). What has no time of day, or lasts a day or more, stands in a strip above. Arrows go to the weeks before and after that have any. Times are shown as kept (UTC). | Who or what is when within a week: meetings, classes, shifts, bookings of a room, appointments. |
| `orgchart` | Rows as boxes joined by lines, each under the row its parent field names; the first three levels are open, a box's button opens or closes what is under it. More than three rows under one box that have none under themselves stand one under the other. | Who reports to whom; which unit belongs to which; a structure to see at once, up to a few hundred boxes. (The tree shows the same as an outline, and takes more.) |
| `swipe` | Two pictures of each row laid one over the other with a handle to slide between them: left of it the one before, right of it the one after. | The same view at two times: a site before and after the work, a field in spring and in autumn, a design and its revision, damage and repair. The two should be of one size. |
| `qr` | A field of each row as a QR code to scan with a phone, made in the page itself (nothing is sent anywhere), with the text under it. Up to about 2,300 bytes of text. | Handing a link or an identifier to a phone or a scanner: a page to open, a ticket, an asset tag, a payment reference, a Wi-Fi string. |
| `barcode` | A field of each row as a bar code (Code 128) with the text under it. Takes plain Latin letters, digits and signs, up to 60 of them; digits alone are packed two to a sign. | Labels to print and scan with a hand scanner: stock numbers, order numbers, parcels, shelves, badges. |
| `invoice` | The rows as the lines of a bill: what, how many, at what price, the amount — and the total of the amounts underneath. | Anything read as lines that add up: an invoice, an order, a quote, an expense claim, a budget. (Narrow the block to the lines of one document.) |
| `thread` | Each row what someone said, as speech bubbles in the order read, with who and when; the one named in "me" stands on the right. A line marks each new day. | Reading an exchange as it went: a support ticket, a chat, the turns of a call, comments on a record (sort the block by the time). |
| `waffle` | A square of a hundred small squares, each one percent of the whole; every part takes as many as its share, the largest first. Past five parts the rest are folded into "Other". | Shares of one whole said in percent, where "37 in a hundred" should be seen and counted: a budget by purpose, answers to a question, a market by maker. |
| `stars` | Each row a name with its score as stars, filled as far as the score goes (4.3 of 5 fills four and a third), the figure beside it and, where named, how many gave it. | Scores on a short scale read at a glance: reviews of products, ratings of suppliers, satisfaction by team. (The rating component asks for a score; this shows them.) |
| `path` | The way down to one row from the top: the row above it, the one above that, each a step to click, the row itself last. | Showing where one thing sits in a tree: the folders above a folder, the departments above a team, the categories above a product (at says which row; the block reads the rows that can be above it). |
| `folder` | What one folder holds: the folders in it first, each a step into it, then its files, each to view or download. | Files kept in folders like on a disk: a row with no file is a folder, a row with one is a file (where says which folder is open; open leads into the ones under it). |
| `paste` | A large box to paste rows copied from a spreadsheet (tabs or commas between the cells; the first line may name the fields, else the cells are the block's fields in order). What was understood is shown as a table with what is wrong marked, and one button adds the good rows, one object each (up to 500 at a time). | Bringing in a list that already exists somewhere: contacts, items, prices, attendees — many rows at once without a form each. |
| `sorter` | The rows as lines the reader drags into an order, or moves a step with the up and down buttons; the place of each (1, 2, 3 …) is kept in a number field, saved for the rows whose place changed, for those who may change them. | A short list put in order by judgement: priorities, an agenda, a running order, a ranking of options (edit names the number field; sort the block by it). |
| `tagger` | Each row with its tags as small labels: a click on one takes it off, a small input puts one on, for those who may change the row. | Labelling things by hand: topics on notes, skills on people, kinds on tickets (edit names the list field). |
| `timer` | Start, Stop and Reset; when stopped, the time it ran is put in a number field as minutes (one decimal), the other fields are filled in beside it, and a button adds the object. | Time measured as it is spent: work on a task, a call, a lap, a treatment. |
| `pin` | A map to click: the point clicked — or the reader's own position, when they ask for it, or a latitude and longitude typed — is put in a place field; the other fields are filled in beside it, and a button adds the object. | Saying where something is: a sighting, a fault to repair, a delivery, a visit, a site. |
| `snooze` | Each row with its date and buttons that move it on by a day, a week or a month, and a date to set it outright, for those who may change the row. | Putting things off or bringing them forward: follow-ups, due dates, reminders, renewals (edit names the date field). |
| `ticket` | Each row a ticket or a pass: a name set large, a line over it, when, a few details — and on its stub a code, drawn as a bar code (Code 128) where its letters allow, with the text under it. | Something a person shows at a door or a desk: an event ticket, a boarding pass, a visitor badge, a voucher, a pick-up slip, a membership card. |
| `ladder` | The rows numbered from the top as they are read, each with how many places it moved from where it stood before — up, down, the same, or new — and its value at the end. | A league table that says who is rising and who is falling: sales people this month against last, products by revenue, teams, search terms (sort the block, best first; a field keeps the place before). The ranking shows the order with bars; this shows the movement. |
| `seats` | Places as small squares, one line a row of them, each taken or free — with how many of each above. A seat is taken when its field says yes or names something (a person, a booking); it is free when that is empty, no, or says free. Pointing at a seat says whose it is. | What is taken and what is left, seen as it is laid out: seats in a hall, desks, parking bays, lockers, beds on a ward, slots on a rack. |
| `spec` | The rows as a sheet of properties in two columns — what, and its value with its unit — under a heading for each group. | A data sheet whose lines are rows: the specification of a product, the terms of a contract, the settings of a machine, the measurements of a sample. (The record shows the fields of one object; this shows many rows as one sheet.) |
| `ticks` | A table of the rows against a few yes/no fields: a tick where it is yes, a cross where it is no, a dash where nothing is said — and under each column how many are yes. A number counts as yes when it is more than zero. | Who or what has which: features by plan, training completed by person, documents handed in by applicant, checks passed by site, allergens by dish. |
| `lights` | Each row a name with a light — green, amber, red, or grey when its state is not one known — and the state in words beside it; above, how many are fine, to watch and wrong. Common words are understood (ok, up, done; warning, late, pending; down, failed, overdue — also in Chinese); a block may say its own. | Whether things are all right, at a glance: services and machines, sites, suppliers, projects, controls, vehicles. |
| `prices` | The rows as a price list: a name, a dotted line, its price at the right, a description under it — under a heading for each section. Nothing is added up. | What things cost, to read or to hang up: a menu, a list of services, rates by room or by hour, fees, a tariff. (Lines and a total adds up the lines of one bill; this lists what is on offer.) |
| `notices` | Each row a notice across the page: a heading, the words under it, when — with a coloured edge by how serious it is (red, amber, green, else plain). | What everyone opening the page should read first: an outage, a change of plan, a deadline, a recall, a closure, news of the week (narrow the block to what is current). |
| `likert` | Every number field named is a statement with a row of marks to choose from (1 to 5 unless told), the words for the two ends beside them; the statement is what the field means. The other fields, if any, are filled in underneath, and one button sends them all as one object. | Several things judged on one scale in one go: a satisfaction survey, a review of a supplier, a self-assessment, feedback after a course. (The rating asks one mark; the questionnaire asks one question at a time.) |
| `keypad` | Large keys for the digits, a point and a step back, and the figure shown above them; it goes in a number field (a figure that is not negative), the other fields are filled in beside it, and a button adds the object. A keyboard types into it as well. | A figure entered standing up, with a thumb: a meter reading, a count, a weight, takings, an amount paid at the door. |
| `approve` | Each row a line with two buttons: Approve sets its field to "approved", Reject to "rejected" (or the words the block gives) — and where a field for the reason is named, Reject first asks why and keeps the answer there. For those who may change the row. | Requests that wait for a yes or a no: leave, expenses, purchase orders, discounts, sign-ups, changes (edit names the field and the reason). The choice setter sets any of several values; this decides, and keeps the reason for a no. |
| `period` | Each row with its two dates, from and to, to set together: how many days that makes is said as they are changed, an end before the start is not taken, and Save sends both at once, for those who may change the row. | Things that run from a day to a day: a booking, leave, a rental, a campaign, a sprint, a stay (edit names the two date fields). Moving a date moves one date; this sets the pair. |
| `marimekko` | Columns side by side, each as wide as its share of the whole and cut into its own parts, so two shares are read at once. Up to 12 columns and 6 parts; what is past them is folded into "Other". | How a whole divides two ways at once: sales by region and, within each region, by product; staff by department and grade (a marimekko). Group by both and sum first. |
| `sunburst` | A ring cut into parts, and around it a second ring that cuts each part into its own parts; each arc is as long as its amount. Up to 10 parts and 8 within each; what is past them is folded into "Other". | A whole divided twice, where the second division belongs to the first: spending by department and then by item, visits by country and then by city (a sunburst). Group by both and sum first; the mosaic compares the inner shares across columns, this shows the whole. |
| `yearmap` | Every day of a year as a small square, in columns of weeks, shaded by its amount; the last two years that have any are shown, each with its total. | What happened day by day over a year: orders a day, visits, commits, readings — when the busy and the quiet stretches were (a calendar heat map). Group by the day and sum or count first. |
| `cohort` | A line for each group that started together and a column for each period after: every cell says what is left as a share of where its line started, shaded light to dark, with the starting figure beside the name. | How much stays over time, by when it began: customers still buying by the month they signed up, students still enrolled by intake, loans still open by year (retention). Group by both first; the heat map shades the figures themselves, this their share of the start. |
| `bump` | At each step of time the things are put in order by their value (the largest first), and a line follows each from place to place; the name and the last place stand at the end of the line. Up to 12 things and 24 steps; the six that stand highest at the end have a colour each. | Who overtook whom: products by sales each month, teams by points each week, countries by output each year — where the place matters more than the amount. |
| `pictogram` | For each row a line of small pictures, each standing for so many of what is counted (1, 2, 5, 10 … chosen so the longest line has at most 20); the last may be part of one. The figure stands at the end. | Counts to be seen as things rather than read as bars: people by team, vehicles by depot, units sold by shop (an isotype chart). Up to 40 rows. |
| `multiples` | One small chart for each kind, side by side in a grid, all on the same scale: its name, its line over the order, its last value. Up to 24. | The same measure for several things where their sizes are to be compared as well as their courses: sales by region over the months, load by server over the day. (Small lines gives each line its own scale and reads down a list.) |
| `letter` | A row as a letter or a memo on a sheet: who it is from and the date at the top, whom it is to, what it is about, the words (paragraphs, headings, lists), and who signs with their role underneath. | Text that is addressed to someone: a letter, a memo, an offer, a notice to a tenant, a reference — one row, or a few one under the other. |
| `certificate` | Each row a certificate in a frame: a heading, the name set large, what it is for, who gives it and when, and its number. | Something awarded or attested to a person or a thing: a course completed, an award, a licence, an inspection passed, a warranty. |
| `recipe` | Each row a card: a name, a line about it, a few details, what is needed as a list to tick off (the ticks are the reader's own and are not kept), and the steps numbered. A list field gives an item each; a text gives one a line. | A way of doing something with what it takes: a recipe, a work instruction, a set-up guide, a method, a packing list with its steps. |
| `vcard` | Each row a business card: the name, the role and the organisation, telephone, email, site and address — and a QR code that a phone reads as a contact to save (a vCard, made in the page itself; nothing is sent anywhere). | A contact to hand over: a sales contact, a supplier, an account manager, the person on duty. For a directory to browse, People. |
| `changelog` | A heading for each version with its date, and under it what changed, line by line, each with its kind (added, changed, fixed, removed) where one is given. Rows that name the same version stand under one heading; a text of several lines gives several. | What changed from version to version: release notes, the revisions of a document, amendments to a contract or a policy (sort the block newest first). |
| `glossary` | Terms in the order of the alphabet under their first letter, each with what it means; a row of letters to jump to one, and a box that narrows the terms as the reader types. | Words and what they mean: a glossary, abbreviations, codes and their meanings, a data dictionary. For questions with long answers to open, Questions and answers. |
| `plans` | Up to six plans as cards side by side: the name, the price large with its unit, a line about it, and what it has — a line for each item of a list field, and a tick or a cross for each yes/no field named. The one its field marks stands out, with a label. | A few offers to choose between where one is recommended: price plans, service tiers, insurance options, membership levels. To compare field by field, Side by side; for a matrix of yes and no, Ticks and crosses. |
| `between` | Two handles on one scale, for the low end and the high end of a range: neither passes the other, and the two figures are shown as they move and may be typed instead. They go in two number fields, the other fields are filled in beside them, and a button adds the object. | A pair of limits given by feel: a budget from and to, a price band, an age range, the hours someone can work, a tolerance. (The slider gives one number; Set a period sets the two dates of a row.) |
| `duration` | Hours and minutes typed in two small boxes, with buttons that add the usual amounts (+15 min, +30 min, +1 h); what it comes to is said beside them. It goes in a number field as minutes (or as hours), the other fields are filled in beside it, and a button adds the object. | Time already spent or planned, entered after the fact: a timesheet line, how long a job took, a call, a treatment, travel. (The stopwatch measures time as it passes; this takes it typed.) |
| `swatch` | A row of colours to choose one from — or any colour, typed as a hex code or picked with the browser's own picker. It goes in a text field as #rrggbb, the other fields are filled in beside it, and a button adds the object. | Something that is given a colour: a label, a category, a team, a calendar, a brand colour, the paint for an order. |
| `address` | An address in its parts — street, a second line, town, region, postcode, country — each into the field named for it, laid out as an address is written and shown underneath as it will read. The browser may fill it from the addresses it keeps; nothing is looked up anywhere. The other fields are filled in beside it, and a button adds the object. | A postal address taken down part by part: a delivery, a customer, a site, a supplier, a place to invoice. (For a point on a map, Pin on a map.) |
| `scan` | A code — a bar code or a QR code — read with the camera where the browser can do that itself, and typed or sent by a hand scanner where it cannot; the camera is asked for only when the reader presses the button. The code goes in a text field, the other fields are filled in beside it, and a button adds the object (or each code read is added at once). | Things booked in or out by their code: stock counted, parcels received, tickets checked at a door, assets audited, samples logged. |
| `dates` | A month of days to press in and out, with earlier and later months to turn to; the days chosen are listed underneath. With a date field an object is added for each day; with a list field one object holds them all. The other fields are filled in beside it. | Several separate days given at once: the days someone is available, days off asked for, the dates of a course, delivery days, days a room is wanted. (For a stretch from a day to a day, Set a period.) |
| `choose` | The choices of a list field as buttons to press in and out; those pressed in are kept as the list. How many may be chosen can be told. The other fields are filled in beside it, and a button adds the object. | A question with several answers at once: interests, skills, dietary needs, symptoms, the equipment wanted, which days of the week (choices says the set). The poll takes one answer; Tags to put on changes a row there is. |
| `allot` | Every number field named is a part with a minus and a plus beside its figure; what is left of the total is said as it goes, and nothing is taken until all of it is shared out — no more and no less. The other fields are filled in underneath, and one button sends them all as one object. | A fixed amount divided by judgement: a budget across headings, 100 points across options, a week's hours across projects, weights in a score. |
| `repeater` | A few lines of the same small form, one under the other, with a button to add a line and one on each to take it away; what all the lines share (an order number, a date) is filled in once above them. Save all adds one object a line; a line that is refused stays, with why. | Rows that come in a batch and are typed, not pasted: the lines of an order, the items of an expense claim, the people on a booking, readings from several meters. (Paste rows takes what is copied from a spreadsheet.) |
| `buckets` | A column for each value of a field, each row a card in its column: a card is dragged into another column, or sent there with the list on the card, and the field is saved for that row, for those who may change it. The columns are the values told, in order, then any others the rows hold. | Sorting things into groups by hand: tickets by stage, candidates by decision, ideas by theme, tasks by person (edit names the field). The board only shows; the choice setter is a line a row. |
| `marks` | A picture with numbered marks on it, a row a mark, each placed by how far across and how far down it is (0 to 100, in hundredths of the picture's width and height), and a list under it saying what each is. One's own marks are dragged — or moved with the arrow keys — and kept where they are left, when edit names the two fields. | Things pointed at on a plan, a photograph or a drawing: snags on a floor plan, damage on a vehicle, parts of a diagram, findings on a scan. Rows that name the same picture stand on it together. |
| `annotate` | A picture to click where a mark goes — or the arrow keys move the mark, or the two figures are typed; where it is goes in two number fields as how far across and how far down (0 to 100), the other fields say what it is, and a button adds the object. Marks on a picture, beside it, shows them all. | Pointing at a spot and saying something about it: a snag on a plan, damage on a photograph, where it hurts on a body chart, a comment on a design. |

### Pages made ready (105)

| Page | Told | Makes |
|---|---|---|
| `browse` | class | Every object of a class in a table: searched by words where the class is searchable, narrowed by the fields it is indexed by, sorted by a click on a column, and counted by each of those fields. A row opens the page of its object when the class has one (the pattern "detail"). |
| `detail` | class | One page that serves every object of a class: opened with the id of one (from a list, a map, an address), it is named after that object and shows everything kept about it — its fields, its long text as words, its picture, where it is on a map. |
| `map` | class | Every object of a class on a map, gathered into numbered circles that come apart as the reader zooms in, then where they are densest, then the list. A dot opens the page of its object when the class has one. |
| `world` | class, country? | The world with each country shaded by how many objects of a class name it (and by the sum of its first number, when it has one), then the countries with the most as bars. A bar leads to the list narrowed to that country when the class is indexed by it. |
| `overview` | class | The class at a glance: how many objects it holds, their counts by each field it is indexed by (the largest groups, as bars and as shares), the top few by its first number, and what changed last. |
| `cards` | class | The objects of a class as cards — its name, a line under it, a few facts — for things people recognise by name: people, organisations, products, places. Narrowed by the fields the class is indexed by. |
| `gallery` | class, image? | The pictures of a class in a grid, each with its name; a picture opens the page of its object when the class has one. |
| `bookmarks` | class, url? | For a class whose objects each hold an address on the web — sources, suppliers, references, further reading: a tile for each that opens it, with a line under its name, narrowed by kind. |
| `squares` | class | For a class of places: the area they cover cut into equal squares, each shaded by how many fall in it and by the sum of its first number, with the exact figure in every square; then the places themselves. |
| `timeline` | class, date? | The objects of a class down a line of time, newest first, by one of its dates; and how many there are day by day, as a calendar. |
| `board` | class, by? | The objects of a class as cards in columns, a column for each value of one field — a status, a stage, a kind — to see what stands where. |
| `trend` | class, date?, value? | One number of a class followed along one of its dates: as a line, as columns, the largest values, and the days it was highest — for measurements, prices, counts taken again and again. |
| `steady` | class, date?, value?, kind?, base? | A number of a class watched along one of its dates: as a control chart — what is usual, limits three typical swings off, what falls outside marked — its figures, the rows furthest out, and, when the class tells kinds apart, which kinds make most of the whole (a Pareto chart). For a defect rate, a temperature, a waiting time: is the process steady, and what is behind it when not. |
| `reader` | class, text? | For a class whose objects are writings — reports, articles, notes: a list to search, and the page of one, named after it, with its text laid out as words (headings, lists, tables, links). |
| `network` | class, from?, to?, value? | For a class whose objects are ties between two things — who cites, supplies, follows or pays whom: the web drawn as dots and lines, the amounts passing from one side to the other, and the list. |
| `findings` | class, text?, part? | For a class whose objects are sentences — findings, conclusions, things to do: each shown as a line to read, in the order the class gives them (a field named position, order or rank), with the part it belongs to under it and a count of each part. What the refinery found reaches a page this way once the data layer keeps it (the class insight). |
| `tree` | class, parent? | For a class whose objects each name the one above them — an organisation, a classification, parts of parts: the whole as a tree to open and close, and the list. |
| `spread` | class, value?, by? | One number of a class across all its objects: where most lie and how wide (a histogram), how it differs from kind to kind (a box for each), the figures, and the objects at the two ends — for prices, waits, sizes, scores. |
| `top` | class, value?, by? | The objects of a class ranked by one number, largest first; then which kinds make most of the whole (bars from the largest down with the running share, a mark at 80%) — for sales by product, spend by supplier, defects by cause. |
| `stages` | class, by?, value? | For a class whose objects move through stages — deals in a pipeline, tickets by status, orders being filled, applicants: how many and how much stand at each stage as bars (the largest first: the order of the stages is not known to the page), the figures of each stage, and the objects themselves as cards in a column a stage. |
| `monthly` | class, date?, value?, kind? | One number of a class added up by the month of one of its dates: as columns, the figures of every month and year, and — when the class tells kinds apart — what each month is made of. For sales, costs, cases, visits: anything booked day by day and read by the month. |
| `ratings` | class, score?, by?, date? | For a class whose objects carry a score someone gave — survey answers, rated tickets, reviews: how many gave each score, the average, the average by product, agent or channel with the lowest first, how it moved month by month, and the lowest-scored ones to read. |
| `workload` | class, opened?, closed?, by? | For a class whose objects are pieces of work with a day they came and a day they were done — tasks, tickets, orders, cases: how many are open now and since when, how many came and how many were done month by month, the open ones by who has them or what kind they are, and the ones open longest. |
| `schedule` | class, start?, end?, kind? | For a class whose objects each last from one day to another — time off, bookings, stays, shifts, projects, campaigns, rentals, contracts: each as a bar along one line of time with today marked, how many there are and the span they cover, the days on which they begin as a calendar, how many of each kind, and the list from the latest. |
| `stock` | class, stock?, low?, kind? | For a class whose objects are things kept in stock — products, parts, materials, supplies: how many kinds there are and how many units, how many have run out, the ones with least left first, the units by kind, and how the stock is spread. |
| `results` | class, top?, bottom?, by?, date? | For a class whose objects each hold counts that follow from one another — ads shown, clicked and paid for; mails sent, opened and clicked; visits and what they brought: the totals, the rates between them taken of the totals (click rate, cost per click, what came back on what was spent), the same by kind, and each rate month by month. |
| `money` | class, date?, amount?, kind? | For a class whose objects are movements of money, in above zero and out below — bank lines, a ledger, payment account movements: what was left of each month, what came in and what went out month by month, the totals, what the money went on by kind, and the largest sums out. |
| `cross` | class, across?, down?, value? | A class counted, or one of its numbers summed, by two of its fields at once: the pattern as a grid of shaded cells, the exact figures as a table with totals — for sales by region and month, cases by clinic and cause. |
| `entry` | class, fields? | For a class that takes entries from the people who use it — a request, an expense, a contact, an answer: a form with an input for each field, and under it what the reader has entered so far, where a row of theirs is changed or deleted by a click. |
| `capture` | class, fields? | One line to type or paste into and Enter — a note, an idea, a thing to remember — with the rest of the fields a click away, and what the reader has kept so far as cards underneath, newest first, each changed or deleted by its owner. |
| `checklist` | class, done? | A line to add a thing to do, the ones still open as a list with a box to tick, and the ones done under it. For a class with a yes/no field that says a thing is done. |
| `rate` | class, score?, most? | A row of marks to click and a line to say why — feedback on a visit, a delivery, a lesson, a meal — and what the reader gave before. For a class with a number that is the mark. |
| `clip` | class, url? | A line to paste the address of a page into — an article, a paper, a post — and what the reader has kept so far as cards: its title, where it is from and what it says in short, with the address to go back to; searched by words where the class is searchable. With the job "data.read_links" on the class, each address kept is read, summed up and given its further reading by the platform. |
| `wall` | class, fields? | A line to write on and what everyone wrote, newest first: questions for a meeting, ideas, a guest book, notices. What is written here is read by everyone who may open the page; each line is changed or deleted by the one who wrote it. |
| `attach` | class, file?, fields? | A place to drop a file — a receipt, a contract, a photo, a report — with a line or two about it, and the files the reader has handed in so far, each opened or downloaded from the page. For a class with a text field that names a file. |
| `draw` | class, file?, fields? | A surface to draw on with a finger, a pen or the mouse — a signature, a diagram, a mark on a plan — with a line or two about it, and what the reader has drawn so far as pictures to open. For a class with a text field that names a file. |
| `dictate` | class, file?, fields? | A voice note: press, speak, listen, send — with a line or two about it — and what the reader has recorded so far, each played from the page. For a class with a text field that names a file. |
| `folders` | class, file?, parent? | Files kept in folders, as on a disk: every folder as a tree to open and close, and one page that serves each folder — the way down to it, the folders and files in it, a place to drop a file into it and a line to make a folder under it. A folder is an object with no file; each object names the folder it is in. For a class with a field that names a file and one that points to its own class. |
| `wiki` | class, body?, parent? | A wiki: texts that sit under one another — every page as a tree to open and close, a search over all of them, and one page that serves each: the way down to it, its text to read, the pages under it, a desk to rewrite it and a line to start a page under it. For a class with a long text and a field that points to its own class. |
| `write` | class, body? | The reader's own texts as a list of titles; one opened is a large page to write on with how it reads beside it, saved with a click — and a line to start a new one. For a class with a long text: notes, drafts, minutes. |
| `desk` | class, fields? | One page with tabs for a class people keep themselves: a tab to add one (the form), a tab of theirs to change, and — where the class has them — a tab to tick things off and a tab of counts by kind. |
| `dashboard` | class, date?, value? | A class on one screen: a row of figures (how many, and the totals of its numbers), how it moved over time, what kinds it is made of, the largest few, and what changed last — laid out on a grid, charts next to each other. |
| `master_detail` | class | One page for going through a class: the list in a side column, to search and click, and beside it everything kept about the one clicked — its fields, its long text, its picture, where it is. The address names the one shown, so it can be sent to someone. |
| `full_view` | class | One class under tabs, each the same objects seen another way: as a table to search and sort, as cards, and — where the class has what each needs — as a board of columns by a kind, along a line of time, in pictures and on a map. |
| `versus` | class | One page that sets any two objects of a class side by side — two products, two suppliers, two candidates, two months: what is kept about each in two columns, their long text under each, and under them a list for each side: a click puts that one in its column. The address names the two. |
| `mine` | class, fields? | For a class people enter things into: the reader's own on one screen — how many they have and what they add up to, theirs by kind, theirs to change in place, and a form to add one. |
| `history` | class | A class by when its objects were last touched: how many were added day by day (months as grids of days), the ones changed last with who changed them, and the ones added last. |
| `sheet` | class, fields? | The rows as a grid whose cells are typed into where they stand — a price, a quantity, a date put right without opening anything — with a line to add a row. Each reader changes the rows that are theirs. |
| `tally` | class, count? | Each thing with its number between a minus and a plus — stock on a shelf, people present, points scored — and the total above. For a class with a number that is counted. |
| `questionnaire` | class, fields? | The fields put to the reader one by one, with how far along they are, and what they answered before underneath. For a class that takes entries: a survey, an intake, an application. |
| `directory` | class | Each one a card with a round picture — or initials where there is none — a line under the name and a few details, to search and narrow. For a class of people: staff, members, contacts, customers, authors. |
| `upcoming` | class, date? | Each thing with the days left until its date, large, the soonest first — deadlines, renewals, launches, expiry dates — and the same on a calendar. For a class with a date. |
| `moved` | class, before?, after? | For a class whose objects each hold a number at two moments — before and after a change, last year and this, the old price and the new: the two totals, the few that stand highest joined across from the one to the other so that it shows which rose, which fell and which changed places, and the list. |
| `funnel` | class, step? | For a class whose objects each stand at a step of a way through — leads, applications, orders on their way: the steps as a funnel by how many stand at each, the same by the sum of its first number, and the list narrowed by step. |
| `candles` | class, date?, open?, high?, low?, close? | For a class whose objects are the prices of a day — where it opened, the highest, the lowest and where it closed: the days as candlesticks, the close as a line, what was traded as columns where the class has a volume, and the figures. |
| `days` | class, date? | A year laid out as its days, each shaded by how many objects of a class fall on it — orders, visits, entries, incidents — and by the sum of its first number where it has one: which days and weeks are busy, which are empty. |
| `ranges` | class, low?, high? | For a class whose objects each hold a low and a high — a price band, a salary range, the least and the most of a measure: a bar for each from its low to its high, with what lies between marked where the class has it, and the list. |
| `breakdown` | class, by?, then? | For a class indexed by two kinds where the second divides the first — spending by department and then by item, orders by region and then by product: the whole as rings, the inner ring the first kind and the outer its parts, by how many and by the sum of its first number; then the parts as tiles sized by their share. |
| `completion` | class, done?, of? | For a class whose objects each hold how far they are — a percentage done, or what is done beside the whole: a bar for each filled as far as it has come, the average as a gauge, and the same by kind. |
| `two_sides` | class, left?, right?, band? | For a class whose objects each hold two numbers that stand against each other — women and men by age, imports and exports by month, bought and returned by product: a bar to the left and a bar to the right for each, the two totals, and the list. |
| `route` | class, date?, by? | For a class whose objects are places in time — the stops of a trip, the fixes of a vehicle, the visits of a day: the path on the map in the order of its dates, a line for each of up to four kinds, and the stops as a list from the first to the last. |
| `targets` | class, value?, target? | A bar for what each reached with a mark where its target stands, and how far above or below — sales against quota, spend against budget, progress against a goal. For a class with a number and the number it is held against. |
| `answers` | class | Each a line that opens to its text — help, policies, how-tos, definitions — to search. For a class with a name and a long text. |
| `voices` | class | Each text as a quotation with who said it — testimonials, feedback, comments, excerpts. For a class with a text to read and a name. |
| `approvals` | class, decision?, reason? | Requests that wait for a decision — leave, purchases, changes, quotes, claims: each a line with Approve and Reject, set in the class's own words for them (agreed, refused); where a field takes the reason, a no asks why and keeps it. Then how many stand where, and what was decided, to change one's mind on. For a class with a text field that takes the decision. |
| `periods` | class, start?, end? | Things that run from one day to another — leave, bookings, rentals, loans, projects, stays: each with its two dates to set at once (how many days that makes is said, an end before the start is not taken), a month to see what falls on which day, and a line to add one. For a class with a date it begins and a date it ends. |
| `timetable` | class, start?, end? | What is when: a week as columns of days with the hours down the side, each thing a block from its start to its end — appointments, shifts, bookings of a room, lessons — and the month with the names of what falls on each day. For a class with a date that carries a time of day. |
| `keyed` | class, amount?, fields? | A number pad for a figure entered standing up, with a thumb — a meter reading, a count, a weight, the takings, an amount paid at the door — with the few other fields beside it, and what the reader has entered so far, newest first, to put right. For a class whose number is a reading, a count or an amount. |
| `survey_scale` | class, scores?, most? | Every mark of a class as a statement with a row of marks to choose from, low to high, sent together as one answer — a satisfaction survey, a review of a supplier, a risk scored by how likely and how bad, feedback after a course — then the average of each and what the reader gave before. For a class with two or more numbers that are marks. |
| `status_board` | class, state? | Each thing with a light — green, amber, red, grey where its state is not one known — and its state in words, with how many are fine, to watch and wrong above; then how many of each state. For machines, vehicles, equipment, sites, checks: a class with a condition, or a status whose meaning says what works and what does not, or a yes/no that says it is in order. (A status that is a stage of work — new, in progress, done — is for the pages "board" and "stages"; said with state, any field is shown as lights.) |
| `price_list` | class, price?, by? | What is on offer with its price at the end of a dotted line and a description under it, a heading for each section — a menu, a list of services, a tariff, rates, listings — with the cheapest and the dearest above. Nothing is added up. For a class of things offered, with a number that is the price. |
| `tickets` | class, code?, date? | Each thing as a ticket to show at a door or a desk — its name large, when, a few details, and on its stub the code as bars to scan — then the list to find one. For vouchers, gift cards, visitor badges, membership cards, bookings: a class with a code and a date. |
| `labels` | class, code? | The code of each thing as a bar code (Code 128) with its name under it, to print and stick on, and the same as QR codes for a phone — stock numbers, serial numbers, asset tags, copies, samples, parcels. For a class with a text field that holds a code. |
| `seating` | class, seat?, row?, taken? | Places as small squares, a line for each row, each taken or free, with how many of each above — seats in a hall, desks, parking bays, lockers, beds on a ward — then the list. For a class with a seat, the row it is in, and a field that says it is taken or names who has it. |
| `standings` | class, was?, rank?, value? | A league table numbered from the top, each with how many places it moved from where it stood before — up, down, the same, new — and its value at the end: sales people this month against last, teams, products, search terms. For a class with the place each holds and the place it held before. |
| `matrix` | class, flags? | The rows against the yes/no fields of the class: a tick where it is yes, a cross where it is no, a dash where nothing is said, and under each column how many are yes — checks passed by vehicle, training done by person, documents handed in by applicant, features by plan. For a class with three or more yes/no fields. |
| `notice_board` | class, body?, level?, date? | Each a notice across the page — a heading, the words under it, when — with an edge coloured by how serious it is, the newest first: announcements, outages, incidents, changes of plan, recalls. Then how many of each level. For a class with a heading, a text, and a level or a day it was put up. |
| `spot` | class, place?, fields? | A map to click — or the reader's own position, or a latitude and longitude typed — that says where a thing is, with the few other fields beside it; then every one put down so far as dots on a map, coloured by kind, and the list to put right. For sightings, faults, visits, deliveries, sites: a class with a field of type place. |
| `tagging` | class, tags? | Each thing with its tags as small labels: a click takes one off, a small input puts one on — topics on notes, skills on people, allergens on dishes — then the ones that have none yet, and a line to add one. For a class with a list of words called tags, labels, topics, keywords or skills. |
| `postpone` | class, date? | Each open thing with its date and buttons that move it on by a day, a week or a month, or set it outright — follow-ups, due dates, the next service, the day to ring again — the most overdue first; then the days left to each, and the ones with no day yet. What the class says is done is left out. For a class with a date called due, follow_up, next_… or the like. |
| `timed` | class, minutes?, fields? | Start, Stop, and the minutes it ran go in with the few other fields — a call, a visit, a session, a round, work on a job — then the minutes week by week, the totals, and what was timed so far, to put right. For a class with a number of minutes that were spent. |
| `ordering` | class, order? | The rows as lines to drag into an order, or move a step up or down; the place of each (1, 2, 3 …) is kept in a number — priorities, an agenda, a running order, options ranked — with a line to add one at the end. For a class with a number called position, order, rank or priority. |
| `bulk` | class, fields? | A large box to paste rows copied from a spreadsheet — the first line may name the fields — shown as a table with what is wrong marked before one button adds the good rows; then how many there are, and the reader's rows to put right or delete. For bringing in a list that exists already: contacts, items, prices, attendees. For any class people enter into. |
| `bill` | class, amount?, of? | For a class whose objects are the lines of bills — invoice lines, order lines, the items of a quote or a claim: every document with how many lines it has and what they come to, the largest first; a click opens that document as a bill — what, how many, at what price, the amount, and the total underneath — with a line to add a line where the class takes entries. For a class with an amount and a field that names the document each line belongs to. |
| `conversation` | class, text?, by?, date? | Each row what someone said, as speech bubbles in the order it was said, with who and when and a line at each new day — the replies on a ticket, a chat, the turns of a call, comments on a record — narrowed by the fields the class is indexed by; then who said most, and, where the class takes entries, a line to say something. For a class with a message, its sender and the time it was sent. |
| `shares` | class, by?, value? | A square of a hundred small squares, each one percent of the whole, divided by one field — leads by source, calls by outcome, returns by reason, gifts by channel, and, where the class holds sums of money, what it went on by category — with the exact figures of each under it. For a class indexed by a field named for what was chosen or why (answer, outcome, reason, source, channel), or holding money with a category. |
| `starred` | class, score?, most? | Each thing with its score as stars, filled as far as the score goes, the best first — suppliers, candidates, books, dishes, reviews — then the average of each kind as stars with how many gave it, and the figures. For a class with a number called rating or stars, or a score whose meaning says it runs to 10 or less. |
| `before_after` | class, before?, after? | Two pictures of each thing laid one over the other with a handle to slide between them — a site before and after the work, damage and repair, a field in spring and in autumn — then the ones that still lack the picture after. For a class with two text fields that name the picture before and the picture after. |
| `reporting` | class, parent? | The objects of a class as boxes joined by lines, each under the one it names as above it — people under their manager, teams under their department — the first three levels open; then the ones at the top. (The page "tree" shows any class that points to itself as an outline, and takes more.) For a class with a field that points to the class itself, named for the one above: reports_to, manager. |
| `mosaic` | class, x?, by?, value? | Columns side by side, each as wide as its share of the whole and cut into its own parts — a market by segment and, within each segment, by brand; sales by region and by product — with the exact figures as a table with totals, and each column's size. For a class with a field named for what the whole divides into (market, segment, region), one for the parts of each (brand, company, product) and a number that is its size. |
| `retention` | class, cohort?, period?, value? | A line for each group that began together — customers by the month they signed up, students by intake, loans by year — and a column for each period after: every cell what is left as a share of where its line started; then where each began, and what is left of all, period by period. For a class with a field named for the group (cohort, intake, signup_month), a number for how long after (period, months_after) and a number for how many are there then (active, retained, customers). |
| `overtaking` | class, x?, by?, value? | At each step of time the things put in order, and a line that follows each from place to place — sellers by sales each month, teams by points each round, products by units each quarter — with the name and the last place at the end of each line; then each one's figures in all. For a class that holds the same things at one step after another: a field named for the step (period, month, round, season) and a number they are ranked by (points, sales, score) or their place itself. |
| `relation` | class, x?, y? | Each object as a dot placed by two of its numbers — price and rating, spend and sales, size and weight — to see whether they go together and which ones stand apart; then the figures of both, and the objects from the highest of the second down. For a class with two numbers. |
| `profiles` | class, values?, by? | One upright scale for each number of a class, each with its own range, and every object a line across them — products by price, weight and rating; sites by staff, output and cost — so that which are alike and which trade one thing for another shows at once; then the same as exact figures. For a class with two or more numbers; up to 40 objects, or the averages of each kind. |
| `together` | class, marks? | For a class whose objects each carry several marks in a list — tags on tickets, symptoms on cases, skills on people, channels on orders — how many carry each combination: a bar for each, with dots under it saying which marks it is made of, so that what comes alone and what comes in pairs shows; then how many there are, and the objects with their marks. For a class with a list field. |
| `pictogram` | class, value?, by? | For each thing a line of small pictures, each standing for so many of what is counted, with the figure at the end — people by site, staff by team, vehicles by depot, beds by ward — the largest first; then the figure in all, and the same by kind. For a class with a number named for the people or things each has (headcount, staff, members, students, vehicles, beds). |
| `small_charts` | class, by?, value?, x? | The same measure for several things, a small chart each, side by side on one scale — readings meter by meter, a figure indicator by indicator, load sensor by sensor — so their sizes are compared as well as their courses; then each one's lowest, highest and average, and the latest readings. For a class with a field named for what is followed (series, metric, indicator, meter, sensor), a number that is the figure (value, reading, level) and a date. |
| `letters` | class, body?, to? | Each row a letter on a sheet — who it is from and the date at the top, whom it is to, what it is about, the words, who signs — the newest first, with the list of all under them: letters sent, memos, offers, notices to tenants, references, templates. For a class with a text and a field that names whom it is to (to, recipient, addressee). |
| `certificates` | class, for?, date?, holder? | Each row a certificate in a frame — the name set large, what it is for, who gives it and when, its number — to print or show: courses completed, awards, licences, inspections passed; then how many of each, and the list to find one. What the class says was not passed is left out. For a class with a field named for what is awarded (course, award, qualification, licence) and the day it was (awarded, issued, completed). |
| `methods` | class, steps?, needs? | Each row a card: its name, a line about it, a few details, what is needed as a list to tick off while working, and the steps numbered — recipes, work instructions, set-up guides, methods, a packing list with its steps; then the list to find one. For a class with a field named for the steps (steps, method, instructions) — or a list of ingredients beside its text. |
| `contact_cards` | class, phone?, email? | Each one a business card — the name, the role and the organisation, telephone, email, site and address — with a QR code a phone reads as a contact to save (made in the page; nothing is sent anywhere): key contacts, suppliers, account managers, the people on duty; then the list to find one. For a class of people or firms with a telephone number or an email address. |
| `changelog` | class, version?, text? | A heading for each version with its date and, under it, what changed, line by line, each with its kind (added, changed, fixed, removed) where the class says it, the newest first — release notes, the revisions of a document, amendments to a contract or a policy; then how many of each kind, and, where the class takes entries, a line to add a change. For a class with a field called release, revision or version_no and the words for what changed. |
| `glossary` | class, term?, body? | Terms in the order of the alphabet under their first letter, each with what it means, a row of letters to jump to one and a box that narrows them as the reader types — a glossary, abbreviations, codes and their meanings, a data dictionary; then how many in each section, and, where the class takes entries, a line to add one. For a class named by a term (term, word, abbreviation) with its meaning. |
| `plans` | class, price? | Up to six plans as cards side by side, the cheapest first: the name, the price large, a line about it, what it has — a line for each thing it lists, a tick or a cross for each yes/no — and the one the class marks standing out; then all of them as a list. Price plans, service tiers, membership levels, packages. For a class of things on offer with a price, named for plans (…_plan, …_tier, …_package) or with a yes/no called recommended or popular, or a list of features. |
| `site` | class | Everything a reader needs of one class, in one call: the page of one object (detail), the list to search, sort and narrow whose rows open it (browse), the class at a glance (overview) — and, when its objects have a place, the map; when they name a country, the world by country; when they have a date, the timeline. The pages lead to one another. |

### Jobs made ready (57)

| Job | Layer | Told | Does |
|---|---|---|---|
| `refine.duplicates` | refine | class, by, least?, most? | Objects that look like the same thing written twice |
| `refine.outliers` | refine | class, field, k?, most? | Numbers that stand far from the rest |
| `refine.summary` | refine | class, field, by, most? | A number summed up, for each group |
| `refine.trend` | refine | class, x, y, by, most? | How a number moves over time, for each group |
| `refine.match` | refine | class, field, other, other_field, least?, most? | The same things found in two classes that name them differently |
| `io_in.source_watch` | io_in | source, operation, params?, least?, columns? | Whether a source still answers as it did |
| `data.retention` | data |  | How many stay, period by period, kept as a table |
| `data.insights` | data |  | What the refinery found, kept in the data layer |
| `data.read_links` | data | class, url, most? | Each address kept is read and summed up |
| `data.refresh` | data | class | A class brought up to date from all its feeds |
| `data.from_file` | data | class, file, key?, how?, gone? | A class kept in step with a file that is sent again |
| `io_out.send_rows` | io_out | class, fields, outlet, title?, sort?, where?, rows?, date?, days?, on? | A class's rows sent out, by chat or mail |
| `io_out.page_check` | io_out | page | Whether a page still shows something in every block |
| `audit.completeness` | audit | class, fields, least?, most? | How much of a class is filled in |
| `audit.freshness` | audit | class, days? | Whether a class is still being kept up |
| `refine.anomalies` | refine | class, date, value, window?, k?, most? | The moments a number counted over time stepped out of line |
| `refine.shifts` | refine | class, date, value, by?, most? | When a number counted over time moved to a new level and stayed |
| `refine.forecast` | refine | class, date, value, ahead?, most? | What a number counted over time comes to next |
| `refine.growth` | refine | class, field, order, by, most? | How fast a number grew, for each group |
| `refine.customers` | refine | class, customer, date, amount, most? | Which customers are worth what, and who is slipping away |
| `refine.aging` | refine | class, due, amount, by, most? | What is owed, by how long it is overdue and by whom |
| `refine.variance` | refine | class, actual, plan, by, most? | What came out against what was planned, and where the difference is |
| `refine.lifetime` | refine | class, start, end, by?, most? | How long members or customers stay, and which kind leaves soonest |
| `refine.cohorts` | refine | class, customer, date, every?, most? | Whether customers won in one month still buy in the next |
| `refine.funnel` | refine | class, who, step, steps, date?, most? | Where people drop out on the way through steps |
| `refine.seasons` | refine | class, date, value, period?, most? | What each month, quarter or weekday adds or takes |
| `refine.pairs` | refine | class, group, item, top?, most? | What goes together |
| `refine.reconcile` | refine | class, amount, other, other_amount, date?, other_date?, ref?, other_ref?, days?, most? | Which payment belongs to which order, and what is left over |
| `refine.margin` | refine | class, revenue, cost, by, top?, most? | What is left of what was sold, and what loses money |
| `refine.pipeline` | refine | class, stage, amount, probability?, won?, lost?, most? | The sales pipeline: what is open stage by stage, and how much is won |
| `refine.service` | refine | class, opened, closed?, by?, target_hours?, top?, most? | How fast requests are dealt with, and what is still waiting |
| `refine.rate` | refine | class, field, is, among?, by?, date?, months?, top?, most? | How often something happens: a no-show rate, a win rate, a return rate |
| `refine.satisfaction` | refine | class, score, scale?, by?, date?, months?, top?, most? | How satisfied people are: the net promoter score or the share satisfied |
| `refine.backlog` | refine | class, opened, closed?, every?, periods?, most? | Whether work is keeping up: what came, what was done, what is still open |
| `refine.headcount` | refine | class, hired, left?, by?, months?, top?, most? | How a staff grows and turns over: headcount, joiners, leavers, turnover |
| `refine.absence` | refine | class, start, end, who?, kind?, months?, top?, most? | How much people are away: days off month by month, by kind, who is away now |
| `refine.utilization` | refine | class, hours, billable, by?, date?, amount?, billed?, capacity?, top?, most? | How much of the time worked can be invoiced: utilization by person, project or client |
| `refine.recurring` | refine | class, customer, amount, start, end?, months?, most? | Recurring revenue month by month, and who was lost |
| `refine.runway` | refine | class, date, amount, balance, months?, most? | How long the money lasts |
| `refine.stock` | refine | class, stock, cost?, price?, name?, by?, low?, top?, most? | What is in stock and what it is worth |
| `refine.statement` | refine | class, date, amount, kind?, months?, top?, most? | Income and expense, month by month and by kind |
| `refine.attribution` | refine | class, customer, channel, date, value, model?, most? | Which channel gets the credit for the sales |
| `refine.price` | refine | class, price, quantity, cost?, most? | How the quantity sold moves with the price |
| `refine.best_sellers` | refine | class, item, value, most? | Which few goods (or customers) carry the trade |
| `refine.reorder` | refine | class, item, date, quantity, lead_days?, days?, most? | When to order each item again |
| `refine.adverts` | refine | class, by, spend, clicks?, impressions?, conversions?, revenue?, most? | What each advertising channel brings back |
| `refine.labels` | refine | class, field, kinds, most? | Texts sorted into kinds by the words they hold |
| `refine.kinds_by_meaning` | refine | class, field, kinds, about?, where?, most? | Texts sorted into kinds by what they mean |
| `refine.keywords` | refine | class, field, by, top?, most? | The words that mark each group out |
| `refine.hotspots` | refine | class, place?, lat?, lon?, km?, least?, most? | Where the objects of a class stand close together |
| `refine.correlations` | refine | class, fields, most? | Which numbers of a class move together |
| `refine.difference` | refine | class, field, by, most? | Whether a number differs between two groups |
| `refine.standouts` | refine | class, field, by, most? | Which groups stand out in a number or a rate |
| `audit.ranges` | audit | class, field, low, high, most? | Whether a number stays within what is possible |
| `audit.references` | audit | class, field, other, most? | Whether what a class points to is there |
| `audit.unique` | audit | class, field, most? | Whether a value that should be one of a kind is |
| `io_out.pages_check` | io_out |  | Whether every page still opens and shows something |
