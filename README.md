![A page from an engine manual on the left, and the parts list read from it on the right](docs/scan.png)

# PartsScribe

> Upload a page from an equipment manual and get its parts list as a table for Excel. Ask about 21,000 parts in four public truck manuals, and see the pages behind every answer.

**[Try the live app](https://partsscribe.vercel.app)** or **[open a finished example](https://partsscribe.vercel.app/scan?example=1)**. Neither needs an account.

AI is quick at copying a parts list, but one wrong character orders the wrong part. So PartsScribe does not take the first reading on trust. Plain code looks for odd rows, the agent zooms in on them, and every change it makes shows the old value, the new value and the reason.

## Features

- **Reads the page**: every table becomes rows you can correct and download for Excel. You can also ask for one thing, such as "the figure number and title".
- **Checks itself**: plain rules find blanks, skipped item numbers, repeated rows, and letters that may be digits.
- **An agent with limits**: it must zoom in before it changes or confirms a row, can only change flagged rows, and stops after three turns.
- **Answers from the manuals**: ask about 21,000 parts in four public US Army truck manuals. Every answer shows its pages, and its part numbers are checked against them.
- **Works in other AI apps**: an MCP server lets apps such as Claude search the same manuals.
- **No account needed**: without one, the app does not save your pages, questions or parts lists. Accounts are optional and need a second sign-in step.

## Results so far

| What was tested | Result |
|---|---|
| Manual search, right page in the top 5 with the truck chosen | 40 of 50 questions |
| One simple AI call, on 4 practice pages | 53 of 53 rows right |
| First version of the agent, on the same pages | 47 of 53 rows right |
| Current version, on 52 public tables not used to build it | Not finished yet |

**I do not know yet if the agent helps.** The first version did worse than one simple call, mostly because it cut a table off when it cropped the page. The app now reads the whole page first, and the test on 52 new tables will show if that is enough.

The tables and their answers come from [Enginuity Bench](https://huggingface.co/datasets/enginuity2025/enginuity-bench), a public test set. Readings are scored with both its published answers and a [corrected version](results/key-fixes.json). [How the testing works](evaluation/README.md) has the method and its gaps.

## How it works

### Reading a page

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

1. **Read.** The AI copies every table in one request and keeps the column headings.
2. **Enlarge.** Small tables are cut from the full-size image and read again. If that loses any rows or columns, the first reading is kept.
3. **Check.** Ordinary code flags rows that look odd.
4. **Look again.** The agent zooms in, then fixes a cell, confirms the row or asks a person.
5. **Review.** Anything still in doubt, and anything the agent changed, is highlighted for you.

### Asking the manuals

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

This is retrieval-augmented generation (RAG): find the right pages first, then answer only from them. Part numbers must match exactly, because a number that is only similar is a different part. If the second try still has a part number that is not on the pages, the answer is not shown. Numbers shorter than five characters are not checked.

## Why I built it this way

- **Plain rules check the AI's work**, because rules give the same result every time and cost nothing.
- **Part numbers need an exact match**, because a similar number is a different part.
- **The agent stops after three turns**, so it cannot loop forever or use up the free limit.

## Built with

- **Next.js, React and TypeScript**: the app and its API
- **LangGraph and LangChain**: the steps, the agent's loop and its four tools
- **OpenRouter**: free vision models, with two backups from other companies
- **Hugging Face**: [bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5), a small open model that turns text into vectors inside the app
- **Upstash**: the vector database and the daily limits
- **Neon and Better Auth**: optional accounts with two-step sign-in
- **Python**: accuracy scoring with a margin of error
- **Vitest and pytest**: tests that need no AI key

It all runs on free plans.

## Use it from other AI apps

PartsScribe is a [Model Context Protocol](https://modelcontextprotocol.io) (MCP) server at `https://partsscribe.vercel.app/api/mcp`. In Claude Code:

```bash
claude mcp add --transport http partsscribe https://partsscribe.vercel.app/api/mcp
```

| Tool | What it does |
|---|---|
| `find_part` | Finds the pages that list an exact part number |
| `search_manuals` | Finds pages by meaning, for one truck or all four |
| `check_parts_list` | Flags rows in a parts list that need a second look |

All three only read. None can reach accounts, saved lists or the AI service. Scanning is left out on purpose, because outside apps could use up the shared free AI quota. One internet address gets 100 searches a day, and some AI apps send all their users through the same addresses.

## Run it

You need Node.js 22 or newer.

```bash
git clone https://github.com/AbhiJeet70/PartsScribe.git
cd PartsScribe
npm install
npm run dev
```

Open http://localhost:3000. The saved example works without a key. To read your own images, copy `.env.example` to `.env.local` and add a free [OpenRouter](https://openrouter.ai/settings/keys) key.

```bash
npm run index                 # build the search file for the manuals, once
npm test                      # test the app
python evaluation/score.py    # score the accuracy test
```

[Setup](docs/setup.md) covers the search database, accounts and putting it online.

## Project structure

```
app/          pages and API routes, including the MCP server in api/mcp
lib/          the reading and question graphs, checks, search, limits and accounts
evaluation/   accuracy scoring in Python, and how the testing works
results/      saved readings, the answer key and its corrections
data/         the parts in the four manuals
scripts/      building the data and running the tests on real pages
tests/        automated tests
```

## Limits

- **A wrong value can look normal.** The checks cannot notice 23105 read as 23106. Always compare important values with the page.
- **Do not upload confidential pages.** Images go to an outside AI service, and the free models may keep them. Signing in does not change this. See [Privacy](https://partsscribe.vercel.app/privacy).
- **Circling a part in the drawing works on the two sample pages only.** Those marks were made by a script and checked by eye.
- **Written answers have not been measured**, only the search behind them. They can leave things out. I also chose the search method with the same 50 questions, so expect new ones to do a little worse.
- **Images only for now.** PDF files come next.

## Sources and licence

The manuals are TM 9-2320-280-24P, TM 9-2320-360-24P, TM 9-2320-272-24P-1 and TM 9-2320-283-24P, all marked "Approved for public release; distribution is unlimited". Their tables come from Enginuity Bench, where an AI read them. I corrected the rows listed in `results/key-fixes.json`, moved quantities that were one column too early, and then kept a row only if its part number is also in the PDF's own text. `results/answer-key.csv` holds the published answers for 58 tables: 52 for the accuracy test and 6 for practice.

The two images in `public/samples/` are from Enginuity Bench, by Kumar, Motiyani, Kasturi, Seefried, Movva and Ghosal (2026), [doi:10.57967/hf/8702](https://doi.org/10.57967/hf/8702), shared under [Apache 2.0](LICENSES/Apache-2.0.txt). I put each drawing next to its parts list, as in the printed manual, and did not change the contents. The saved reading of the engine mounts is from Particle 1, which read the parts list page on its own in December 2026.

The parts data in this repository and the pictures that show those pages, including the link preview picture, are based on Enginuity Bench too, so the same credit and Apache 2.0 licence apply to that material.

My code is under the [PolyForm Noncommercial License 1.0.0](LICENSE). You can read it, learn from it, change it and share it for any noncommercial purpose. To use it in a business or a paid product, ask me first at abhi041096@gmail.com. This makes the code source available, not open source.
