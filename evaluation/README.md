# How the testing works

No accuracy figure for PartsScribe exists yet. The test on 52 public tables that were not used while building it is not finished.

## Is the answer key right?

Not always. An AI model, Claude Sonnet 4.5, wrote the answers in Enginuity Bench, and an AI that reads the page correctly can be marked wrong. I compared the part numbers of 58 different tables with the text of their manual pages. Where they differed, I looked at the page image. **78 of 944 part numbers did not match the page**, and 41 quantities were missing or in the wrong column.

The 104 corrected rows are in [`results/key-fixes.json`](../results/key-fixes.json). Readings are scored both with the published answers and with the corrected ones. The page wins even where the manual itself has a typing mistake. I did not check every quantity or any description, so a few mistakes may be left.

## Does the agent help?

I do not know yet. On four practice pages with 53 rows, one simple AI call on the whole page got all 53 right. The first version of this app got 47: it cut one table off when it cropped the page, which lost five rows, and it misread one letter in a part number. The app now reads the whole page first. The new version will be tested on 52 public tables that I did not use while building it.

## How it is scored

The scoring is in Python: [`score.py`](score.py). A row is right only if its item number, part number and quantity all match the page. Each accuracy comes with a 95% margin, found by drawing whole tables again at random 10,000 times, because rows on the same page tend to go wrong together. The simple call and the agent are compared on the same tables. Until all 52 are read, the report says that its numbers are not final.

Run these from the main folder:

```bash
python evaluation/score.py
pip install pytest
python -m pytest evaluation
```

## How often do the checks raise a false alarm?

On 1,007 rows of correct answers from [Enginuity Bench](https://huggingface.co/datasets/enginuity2025/enginuity-bench), the checks flagged 65. Most of those were cells that really are blank in the answers.

## Does the search find the right page?

I tested the search with the 60 public questions in Enginuity Bench. Ten could not be used, because the dataset has no table for their page. For the other 50:

| | Top 1 | Top 3 | Top 5 |
|---|---|---|---|
| Right truck chosen | 24 | 36 | 40 |
| All four manuals | 9 | 16 | 20 |

The trucks have many of the same assemblies, and most questions do not name a truck, so the page asks for one. I compared seven ways to search on these same questions and kept one of the best, so expect new questions to do a little worse. These counts use the local file; Upstash can return slightly different pages. They measure the search only. I have not measured the written answers, and they can leave things out, so check the pages shown with each answer.
