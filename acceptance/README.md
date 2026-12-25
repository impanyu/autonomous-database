# Acceptance trials

Four small businesses' data with known facts planted in it, each with the request a person would send. A trial asks
whether the platform's own agents — with a model, and no outside help — build a working database from the file, and
whether what they say matches what is in the data.

| Trial | File | Request | What is planted |
|---|---|---|---|
| `timesheets/` | 948 blocks of time of a consulting firm of six | `goal45.json` | a billable share of 67.9%; one person's share falling from 2 November; billable work not yet invoiced, most of it on one project |
| `adverts/` | 555 days of advertising on three platforms | `goal46.json` | three campaigns that bring back less than they cost; one platform's conversion rate halving from 15 November |
| `ledger/` | 116 lines of a studio's books | `goal47.json` | a month that spends more than it earns; a cost that doubled; one payment made twice |
| `workorders/` | 431 repair requests of a manager of five apartment buildings (`make.mjs` writes the file) | `goal48.json` | one building with 41% of the requests; a contractor who went from 3 to 7 days from 16 November; nine requests open over 30 days, six of them heating; two jobs billed twice. The request also asks for pages to put things in: a request logged by hand, notes as pages under pages, a signature on the screen |
| `rentals/` | 393 hires of an equipment hire depot, and the same file a week on (`make.mjs` writes both) | `goal50.json` | one customer written three ways who is the biggest only when taken as one; a customer late on 57% of returns; a machine that comes back damaged 5 times in 14; lifts going out less from 1 November; four hires out more than 30 days past due; two hires billed twice; one machine out to two customers at once; in the second file the two repeats are gone, two hires are back and three are new |

`expected.txt` holds the figures the answers are checked against.

The same facts are found without any model by `platform/tests/trades.test.mjs`, which builds like data and runs the
jobs the library offers for it: that test says the tools are right; a trial says the agents use them rightly.

## Running one

Each run costs model calls (about 80 to 120 with a strong model), billed to whoever's key the instance uses.

1. Start an instance of its own, with agents on (`PLATFORM_AGENTS=on`) and an empty database.
2. Give it a model: `resource.create` with `kind: "model"`, the address, the name of the key, and a ceiling of calls a day.
3. Send the file: `POST /files?name=<file name>` with the file as the body.
4. Send the request: `POST /call` with the trial's `goal*.json` as the body.
5. Wait until no task is queued or running (`task.list`), then read what each agent reported, the pages (`page.show`),
   the jobs (`job.list`) and the calls used (`model.usage`), and compare the figures with `expected.txt`.

## Runs of `workorders/`

| Run | Model calls | Planted facts found | Pages to put things in | What it showed |
|---|---|---|---|---|
| 48 | 103 | all four, to the figure | built, but each person's own | the platform had no way to make what is entered the team's; one round was lost because the class did not say it takes entries |
| 49 | 91 | all four, to the figure | built as the team's (share: "team"): a call log, a wiki of pages under pages, a signature pad | after the fix; the agents still said rows that leave the file are not deleted (import's {gone: "remove"} came after this run) |

## Runs of `rentals/`

| Run | Model calls | Planted facts found | Pages to put things in | What it showed |
|---|---|---|---|---|
| 50 | 121 (the day's ceiling, reached on the last summary) | nine of ten to the figure; the lifts were seen to fall but no day was named for it | four, each from a page of the library: a discount to say yes or no to, machines' condition as lights, labels to scan, an hour meter keyed in | the second file was taken with no model at all: 394 rows, 253,570 billed, the two repeats gone from the class and from the findings. The 32 machines the data layer read out of the file were no one's, so no member could set their status: a layer may now hand rows it made to everyone (writers: "everyone") |
