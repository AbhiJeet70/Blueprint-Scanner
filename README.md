# PartsScribe

**Try it:** https://partsscribe.vercel.app

Give it a page from an equipment manual. AI copies the parts list into rows, then an agent zooms in on the rows that look wrong. It fixes them, confirms them or leaves them for you.

You can drop, paste or choose an image. The page and its tables sit side by side, and each table has its own tab.

It is built for parts lists, and it can read other tables too. You can correct any cell and download each table for Excel. **Find**, next to a part number, lists the pages in four public truck manuals that have the same number. On the two sample pages, **Show** circles a part's number in the drawing. A script found those numbers, and each mark was checked by eye. No AI does this yet, so it does not work on uploaded pages.

> **Early version.** Two real scans so far, both on clean pages, using the free model Particle 1 (December 2026):
>
> | Page | Checked against | Result |
> |---|---|---|
> | Made-up drawing, 3 tables | Every cell | 87 of 87 right |
> | Public manual page, 44 rows | Item, part number and quantity | 132 of 132 right |
>
> Two pages are too few to give an accuracy figure. A test on 60 public tables comes next.

## How it works

```mermaid
flowchart LR
  A[Page image] --> B[Read the whole page]
  B -->|small tables| C[Read again, enlarged]
  B --> D[Check with plain rules]
  C --> D
  D -->|nothing flagged| G[Person reviews]
  D -->|rows flagged| E[Agent decides what to do]
  E -->|zoom, fix, confirm or ask| D
  E -->|out of turns| G
```

1. **Read.** The AI copies every table on the page in one request and keeps the column headings.
   If you say what you need, such as "the total and due date", the same request also looks for that. Single values show where they are on the page, and tables show only the columns you asked for.
2. **Enlarge.** Small tables are cut from the full-size image and read again, so small print is sharp. If that loses any rows or columns, the first reading is kept.
3. **Check.** Ordinary code looks for blank quantities, missing item numbers, repeated rows, a letter in a column of numbers and similar signs of trouble.
4. **Look again.** If rows are flagged, the agent chooses its next step: zoom in, fix a cell, confirm the row or ask a person.
5. **Review.** Anything still in doubt, and anything the agent changed, is highlighted for you.

[LangGraph](https://docs.langchain.com/oss/javascript/langgraph/overview) runs these steps, and LangChain connects the AI model and its tools.

## Ask the manuals

The Manuals page answers questions about 21,000 parts in four public US Army truck manuals. This is retrieval-augmented generation (RAG): find the right pages first, then answer only from them.

```mermaid
flowchart LR
  Q[Question] --> N{Known part number?}
  N -->|yes| X[Exact match]
  N -->|no| S[Search by meaning and by words]
  X --> W[AI answers from 5 pages]
  S --> W
  W --> C[Check the answer]
  C -->|number not on the pages| W
  C --> A[Answer with its pages]
```

- **Search by meaning** uses [bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5), a small open model from Hugging Face that runs inside the app. Its vectors are kept in Upstash Vector, or in a local file if you have no account.
- **Part numbers** are matched exactly. A number that is only similar is a different part.
- **The check** looks for part numbers in the answer that are not on the pages. If the second try fails too, the answer is not shown. Numbers shorter than five characters are not checked.

### Does it find the right page?

I tested the search with the 60 public questions in Enginuity Bench. Ten could not be used, because the dataset has no table for their page. For the other 50:

| | Top 1 | Top 3 | Top 5 |
|---|---|---|---|
| Right truck chosen | 24 | 36 | 40 |
| All four manuals | 9 | 16 | 20 |

The trucks have many of the same assemblies, and most questions do not name a truck, so the page asks for one. I compared seven ways to search on these same questions and kept one of the best, so expect new questions to do a little worse. These counts use the local file; Upstash can return slightly different pages. They measure the search only. I have not measured the written answers, and they can leave things out, so check the pages shown with each answer.

## Use it from other AI apps

PartsScribe is also a [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server, so AI apps such as Claude can look things up in the manuals. The address is `https://partsscribe.vercel.app/api/mcp`. In Claude Code:

```bash
claude mcp add --transport http partsscribe https://partsscribe.vercel.app/api/mcp
```

| Tool | What it does |
|---|---|
| `find_part` | Finds the pages that list an exact part number |
| `search_manuals` | Finds pages by meaning, for one truck or all four |
| `check_parts_list` | Flags rows in a parts list that need a second look |

All three only read, and none can reach accounts, saved lists or the AI service. Scanning a page is left out on purpose, because outside apps could use up the shared free AI quota. Inputs have a fixed size, and one internet address gets 100 searches a day. Some AI apps send every user's requests from the same addresses, so their users share that limit.

## Limits on the agent

- It must zoom in before it can change or confirm a row.
- It can only change rows that the checks flagged.
- It gets three turns, then hands over to a person.
- Every change shows the old value, the new value and the reason.

## What it can miss

The checks notice values that look odd. They cannot notice a wrong value that looks normal, such as 23105 read as 23106. **Always compare important values with the page.**

On 1,007 rows of correct answers from [Enginuity Bench](https://huggingface.co/datasets/enginuity2025/enginuity-bench), the checks flagged 65. Most of those were cells that really are blank in the answers.

### Does the agent help?

I do not know yet. On four practice pages with 53 rows, one simple AI call on the whole page got all 53 right. The first version of this app got 47, because it cut one table off when it cropped the page. The app now reads the whole page first. I am testing the new version on 52 public tables that I did not use while building it.

### Is the answer key right?

Not always. An AI model, Claude Sonnet 4.5, wrote the answers in Enginuity Bench, and an AI that reads the page correctly can be marked wrong. I compared the part numbers of 58 different tables with the text of their manual pages. Where they differed, I looked at the page image. **78 of 944 part numbers did not match the page**, and 41 quantities were missing or in the wrong column.

The 104 corrected rows are in [`results/key-fixes.json`](results/key-fixes.json). Readings are scored both with the published answers and with the corrected ones. The page wins even where the manual itself has a typing mistake. I did not check every quantity or any description, so a few mistakes may be left.

### How it is scored

The scoring is in Python: [`evaluation/score.py`](evaluation/score.py). A row is right only if its item number, part number and quantity all match the page. Each accuracy comes with a 95% margin, found by drawing whole tables again at random 10,000 times, because rows on the same page tend to go wrong together. The simple call and the agent are compared on the same tables. Until all 52 are read, the report says that its numbers are not final.

```
python evaluation/score.py
pip install pytest
python -m pytest evaluation
```

## Run it

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The saved example works without a key.

To read new images, copy `.env.example` to `.env.local` and add an [OpenRouter](https://openrouter.ai/settings/keys) key. The default model is free, with a daily limit. If it is busy, OpenRouter tries two free backups from other companies, and the app waits and asks again. A page uses one AI request, plus one for each small table and up to three if rows are flagged.

To use the Manuals page, build its search file once. This takes about a minute:

```bash
npm run index
```

If `UPSTASH_VECTOR_REST_URL` and `UPSTASH_VECTOR_REST_TOKEN` are set, this also fills your Upstash index. Create the index with 384 dimensions and the cosine metric.

```bash
npm test
```

## Put it online

The app runs on Vercel's free plan. Import the repository and add the variables from `.env.example`, with the keys marked as secret. Each visitor gets 3 scans and 10 questions a day, not counting those that the AI service failed, because everyone shares one free AI quota. The counts are kept in Upstash Redis if it is set up. Without it, the limit is only approximate.

## Privacy

Images are sent to an outside AI service, so do not upload confidential pages. The free models may keep them. Signing in does not change this.

| | Without an account | Signed in |
|---|---|---|
| Page image | Not saved by the app | Not saved by the app |
| Parts lists | Not saved | Saved until you delete them |
| Questions and requests | Not saved | Not saved |

The same goes for questions and lists that other AI apps send through MCP. Those apps have their own privacy rules.

To count daily use, the app keeps a scrambled form of your internet address, which changes each day and is deleted a day after you last use it. The sign-in pages also keep the plain address for a short time to stop people guessing codes. An account holds your email address, your name if Google or GitHub gives it, and your lists. The site's owner runs the database, so its contents are private from other visitors but not hidden from the owner.

## Accounts

Accounts are optional, and off until their keys are set. `npm run build` makes the database tables.

- The first step is Google, GitHub or a code by email. There are no passwords.
- The second step is a code from an authenticator app, or a backup code. It is required, and nothing is saved before it is set up. [Better Auth](https://better-auth.com) asks for it only after a password by default, so `lib/auth.ts` turns it on for every first step and `tests/accounts.test.ts` checks that.
- Email codes are stored scrambled, last 10 minutes and allow 3 tries.
- Changing phones or deleting the account needs a sign-in from the last 10 minutes.
- Every database query for a list names its owner.

In Google and GitHub, set the return address to `https://your-site/api/auth/callback/google` and `https://your-site/api/auth/callback/github`.

To try accounts without any outside service, run `node scripts/local-accounts.ts` in a second terminal. It starts a temporary database and a mailbox that prints the codes. Then set `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5544/postgres?sslmode=disable`, `SMTP_URL=smtp://127.0.0.1:2525` and any `BETTER_AUTH_SECRET`, run `node scripts/setup-db.ts` once, and start the app.

## What comes next

- Finish the test on 52 public tables
- Read PDF files

## Sources

The manuals are TM 9-2320-280-24P, TM 9-2320-360-24P, TM 9-2320-272-24P-1 and TM 9-2320-283-24P, all marked "Approved for public release; distribution is unlimited". Their tables come from Enginuity Bench, where an AI read them. I corrected the rows listed in `results/key-fixes.json`, moved quantities that were one column too early, and then kept a row only if its part number is also in the PDF's own text. `results/answer-key.csv` holds the published answers for 58 tables: 52 for the accuracy test and 6 for practice.

The two images in `public/samples/` are from Enginuity Bench, by Kumar, Motiyani, Kasturi, Seefried, Movva and Ghosal (2026), [doi:10.57967/hf/8702](https://doi.org/10.57967/hf/8702), shared under [Apache 2.0](LICENSES/Apache-2.0.txt). I put each drawing next to its parts list, as in the printed manual, and did not change the contents. The saved reading of the engine mounts is from Particle 1, which read the parts list page on its own in December 2026.

The code is under the [MIT licence](LICENSE).
