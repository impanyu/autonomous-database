# Concepts

Autonomous Database is a data platform built so that agents can run it — and so that it is complete without them.
Everything in it is a class or an object, every step anyone takes is a call of a method, and the rules are enforced
by the platform, not by anyone's good behaviour.

## Layers

| Layer | For | Writes |
|---|---|---|
| `io_in` | What comes in: sources and their operations, files, users' connections to their own accounts | itself |
| `data` | Classes and objects. **The hub**: the other layers meet only here | itself |
| `refine` | What is worked out from the data: measures, cleaning, merging | itself |
| `io_out` | What goes out: pages, answers, what members from outside read | itself |
| `audit` | Checks the other layers | itself, and the yes/no fields of other layers' objects that name it |
| `work` | Administration: users, agents, jobs, resources, the order of work | every layer |

`io_in`, `refine` and `io_out` read themselves, `data`, and the two layers that are not on the path of the data
(`audit` and `work`: checks, users, the work queue) — and never each other: what comes in must be stored in the data
layer before it can go out or be worked on. `data`, `audit` and `work` read every layer.

## Classes and objects

A class is fields and methods, and belongs to a layer. Each class has `get`, `list`, `history` and, for those who
write its layer, `create`, `update`, `delete`, `restore`, `import`. Every write names its reason and is kept as a
version: who, why, when, and what each changed field was before. `get` and `list` take `at` to read the past;
`restore` puts an object, or a whole class, back; `task.undo` takes back everything one reply changed.

A message is a request. Delivered, it makes one reply for each recipient (a program, an agent, a layer, the administrators): open at first, then filled with the result — a promise. The sender waits for a reply or cancels it by its id; cancelling is done by the platform at once, not by another message, and takes with it whatever that reply asked of others in turn.

Field types: `text`, `number`, `date`, `flag`, `list`, `json`, `ref <class>`, `place` (found by distance). Marks: `required`, `unique`,
`indexed`, `searchable` (found by words), `semantic` (found by meaning, when a model serves `embed`).

A gate is a field: a yes/no field filled by another layer (`by audit`), cleared whenever the object changes, which
named actions need to be true (`needed_for demolish`).

```
class city {
  @layer data
  @means "A city of the world"
  name: text, required, searchable "What it is called"
}
class building {
  @layer data
  @means "A building in a city"
  name:     text, required, searchable "What it is called"
  height:   number, indexed "Height in metres"
  city:     ref city "The city it stands in"
  approved: flag, by audit, needed_for demolish "Audit has looked at it"
  method raise(by_m) "Make it taller" {
    return self.update({id: args.id, data: {height: this.height + by_m}, reason: "raised"})
  }
  method demolish() "Take it down" { return self.delete({id: args.id, reason: "demolished"}) }
  static method tallest(n) "The n tallest" { return self.list({sort: "-height", limit: n}).rows }
}
class tower extends building {
  @means "A building that is a tower"
  floors: number "How many floors"
}
job data.height_watch on changed where class = building and field = height "Notes each change of height" {
  return args.message.targets
}
```

This text is given to `class.define({source, reason})`. Each class and job in it stands alone: the right ones are
kept, the wrong ones are reported with their line.

## The language and the shell

There is one way to talk to the platform — for a person, a program or an agent: a text in the platform's language,
run as the caller (`POST /run`, the console's Shell). It reaches exactly the classes and methods the caller's layers
reach; there are no files, no network and no other language in it.

```
city.create({id: "paris", data: {name: "Paris"}, reason: "first"})
let b = new building({id: "eiffel", name: "Eiffel Tower", height: 300, city: "paris"}, "first")
b.raise(30)
return building.tallest(1)
```

The usual ways of writing are read: `let`/`const`, functions and arrow functions, `for … of`, counting loops,
template strings, `try`/`catch`, `?.`. A run has a budget of steps, calls and time, and reports each call it made.

One call needs no script: `POST /call` with `{"method": "building.get", "args": {"id": "eiffel"}}`.

The doors, the arguments of `list`, and the language in full are in [api.md](api.md).

## Programs: methods and jobs

A method runs when it is called. A job runs when a message arrives, on a timer (`every 15m`), or by hand
(`job.run`); each run is kept with its result. Messages are of fixed kinds — an object changed, a job or a piece of
work ended, the clock, a request (`emit request({to, about, body})`) — and anyone may listen to any class changing.

## Sources and feeds

A source only knows how to fetch: its operations, their parameters, what they give, its licence. A **feed** belongs
to the data layer: which operation fills which class, which column is which field, which column names the object,
how often. Running a feed makes the objects that are not there, changes those that differ and leaves the rest, and
every change says where it came from. A class may be filled from several sources.

The source library (`source.library`, `source.install`) holds sources studied one by one; the class library
(`class.library`, `class.install`) holds classes that come with the feeds that fill them.

## Users, members and their own data

A user has a role: `admin` (every layer), a layer's name (works in that layer), or `member` (comes in from outside
and reads what `io_out` offers). An object may name its `readers` and `writers`; without them it is open to those
who read its class. What a run writes is readable by no more people than what it read.

A member can connect an account of their own (a shop, a payment account) to a source that is asked per user. The
key they give is sealed and never returned; what comes through the connection is readable by its owner only.

## Agents

An agent is one more user of the shell: an object of the class `agent`, working in some layers, with its own queue.
Each layer starts with one. It takes a request, thinks with a model that serves `think`, and answers with a script,
which runs under the agent's name with the agent's reach — so an agent can do exactly what a person in that layer
could, and every change it makes is recorded and can be undone. Agents are off unless the platform is started with
`PLATFORM_AGENTS=on`; without them requests wait, and everything else works the same.

Models are resources (`resource`, kind `model`): an address, the model's name, the *name* of its key, what it serves
(`think`, `extract`, `see`, `embed`), and a daily ceiling. Use is counted per model, purpose and caller.

See [reference.md](reference.md) for every class, field and action, as the platform itself describes them.
