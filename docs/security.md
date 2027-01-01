# Security

## Who is trusted with what

- **Administrators** (role `admin`, the `work` layer) are the root of trust: they add users, describe where keys go,
  turn agents on, and can read and write every layer.
- **Staff of a layer** (a role that is a layer's name) and **agents** write their own layer and read what that layer
  reaches. `io_in`, `refine` and `io_out` reach themselves, `data`, `audit` and `work`, not each other; `data`, `audit` and
  `work` reach every layer.
- The work of a layer — its queue and the messages behind it — is read by that layer, `data`, `audit` and
  administrators, and by whoever asked for it: `io_in`, `refine` and `io_out` do not read each other through the work
  layer, and a job listens only to classes its layer reaches.
- **Members** come in from outside. They read what `io_out` offers, and of the objects that name their readers, only
  those that name them — the object, its past and its relations alike. They do not run scripts.

Objects that name their readers are private **among the platform's users**. Those who run the platform — its
administrators, the staff of the layers that reach the class, and the agents — can read what is kept in it, as with
any hosted database. What an agent or a script writes after reading a private object is readable by no more people
than the object was; only an object's owner widens who may read it.

## Keys of users

A key is 256 random bits, shown once. Only its SHA-256 is kept; a key is replaced, never recovered. Each key has a
name (`k_…`), a note of what it is for and the time it was last used; it can be given an end, can be one that only
reads, and is taken back alone or with all the keys of its user. A suspended user's keys stop working.

## Secrets

- The platform stores no secret of its own in the database. A model or a source names its key (`key_name`), and the
  value is set where the platform is started.
- What the platform itself runs on — `PLATFORM_*`, the database address, the machine's settings — can never be named
  as a source's or a model's key.
- A source that is sent a key (the platform's or a user's) is turned on by an administrator only, who reads its
  address, where the key goes and how a user signs in. The source layer (its staff, its agent) may describe one turned off;
  it cannot turn it on, and a change to where the key goes turns it off again. Nobody connects an account to a source
  that is off.
- A user's own key for an account is sealed (AES-256-GCM under `PLATFORM_SECRET_KEY`), never returned, never written
  to a change record, and sent only to the address it was given for. If the source's address changes, the user
  connects again. Only the user or an administrator asks through a connection; a feed takes what comes through it
  into objects that are the user's alone.
- Signing in at a source (OAuth 2 with PKCE) is completed only by the signed-in person who began it.

## Reaching out

Sources are fetched through one door: https only; private, loopback, link-local and metadata addresses are refused,
and the address that was checked is the address connected to; every redirect is checked again and keys are dropped
when it leaves the origin; answers are capped in size; robots.txt is honoured for sources that are not a studied,
documented interface; requests to one source are paced.

## Coming in

Every door but `/health` and the console page needs a key; `/mcp` gives an agent from outside what the user of its key
has, and no more. Requests are capped (2 MB; files by
`PLATFORM_FILE_MAX_MB`). A script has a budget of steps, calls, time and of what it may hold, lets other requests through while it runs, and can do nothing but call methods the
caller may call. Names of classes and fields are checked when they are defined and values are always parameters.
A refusal says why; a fault inside the platform is written to its log and not told to the caller.

The console is one page that builds its content as text, never as markup, under a content security policy that
allows only itself; it keeps the key in the tab only.

Where an organization's sign-in is set up (`PLATFORM_SIGNIN_…`, see the deployment guide), people come in through it:
the provider's signed answer is checked against its published keys (that it is from the provider, for this platform,
still good, and the answer to this very visit), and the person gets an ordinary key of their own user that ends after
twelve hours — the doors still know keys only. Who is an administrator is said where the platform is started, never
by the provider. The key is handed to the console inside a page, never in an address. The address a person signs in with is
kept beside their user as a key is, not in it: every layer reads users, and no layer learns where a person signs in.

The conversation (`POST /ask`, the box on the console's front) is the one agent that speaks with people, and the one
that has no layer: it runs as the person who asks, read-only. What is written inside the data it reads can therefore
make it do nothing that person could not do by looking themselves. The agents of the layers never speak with a user.

## Running it safely

- Serve it behind https. The compose file publishes the port to the machine only.
- Keep `PLATFORM_SECRET_KEY` and the database password out of the repository, and back the key up with the data.
- Give each person their own user and the narrowest role that does their work; give agents a daily ceiling on the
  model they think with.
- Every write is a version with who and why: `history`, `restore` and `task.undo` are the audit trail and the undo.

## Reporting a problem

Please report a vulnerability privately through the repository's *Security → Report a vulnerability* page on GitHub,
not in a public issue.
