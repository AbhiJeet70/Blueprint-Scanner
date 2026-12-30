# Blueprint Scanner

Give it a drawing, a scan or a photo. It finds the tables anywhere on the page, copies them into rows, and points out the rows a person should check.

You can drop, paste or choose an image. The page and its tables sit side by side, and each table has its own tab.

It works on parts lists (bills of materials), wire lists, revision tables and other tables. You can correct any cell and download each table for Excel.

> **Early version.** Two real scans so far, both on clean pages, using the free model Particle 1 (December 2026):
>
> | Page | Checked against | Result |
> |---|---|---|
> | Practice drawing, 3 tables | Every cell | 87 of 87 right |
> | Public manual page, 44 rows | Item, part number and quantity | 132 of 132 right |
>
> Two pages are too few to give an accuracy figure. A test on 60 public tables comes next.

## How it works

```mermaid
flowchart LR
  A[Page image] --> B[Find the tables]
  B --> C[Read each table]
  C --> D[Check with plain rules]
  D -->|nothing flagged| G[Person reviews]
  D -->|rows flagged| E[Agent decides what to do]
  E -->|zoom, fix, confirm or ask| D
  E -->|out of turns| G
```

1. **Find.** The AI looks at the whole page and marks each table.
2. **Read.** Each table is cut from the full-size image and read separately, so small print stays sharp. Its own column headings are kept.
3. **Check.** Ordinary code looks for blank quantities, missing item numbers, repeated rows, a letter in a column of numbers and similar signs of trouble.
4. **Look again.** If rows are flagged, the agent chooses its next step: zoom in, fix a cell, confirm the row or ask a person.
5. **Review.** Anything still in doubt, and anything the agent changed, is highlighted for you.

[LangGraph](https://docs.langchain.com/oss/javascript/langgraph/overview) runs these steps, and LangChain connects the AI model and its tools.

## Limits on the agent

- It must zoom in before it can change or confirm a row.
- It can only change rows that the checks flagged.
- It gets three turns, then hands over to a person.
- Every change shows the old value, the new value and the reason.

## What it can miss

The checks notice values that look odd. They cannot notice a wrong value that looks normal, such as 23105 read as 23106. **Always compare important values with the page.**

On 1,007 rows of correct answers from [Enginuity Bench](https://huggingface.co/datasets/enginuity2025/enginuity-bench), the checks flagged 65. Most of those were cells that really are blank in the answers.

## Run it

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The saved example works without a key.

To read new images, copy `.env.example` to `.env.local` and add an [OpenRouter](https://openrouter.ai/settings/keys) key. The default model is free, with a daily limit. If it is busy, OpenRouter tries two free backups from other companies, and the app waits and asks again. One page uses at least two AI requests: one to find the tables, and one for each table.

```bash
npm test
```

## Privacy

Images are sent to an outside AI service, so do not upload confidential pages. The app itself does not store images or results.

## What comes next

- Look up parts in public manuals, using Hugging Face data, a vector database and retrieval (RAG)
- Measure accuracy on 60 public tables, with and without the agent
- Read PDF files

## Sources

`public/samples/pump-parts.png` is an unchanged page from Enginuity Bench, by Kumar, Motiyani, Kasturi, Seefried, Movva and Ghosal (2026), [doi:10.57967/hf/8702](https://doi.org/10.57967/hf/8702), shared under [Apache 2.0](LICENSES/Apache-2.0.txt). Its saved reading is from Qwen3.6-27B, which I ran in July 2026. I made the practice drawing for this project.

The code is under the [MIT licence](LICENSE).
