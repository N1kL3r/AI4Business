# AI4Business: Group 14 quote assistant

Turns customer inquiry emails (requests for quotation) into checked quote drafts for a made-to-drawing
bronze parts manufacturer. The tool reads the email, fills in a quote template, reports what is
**missing** instead of guessing, and drafts a reply asking the client for anything that blocks the quote.

## Structure

| Path | What it is |
|---|---|
| `quotetool/schema.py` | The quote template. Every field has a status: found, missing, inferred, needs_review |
| `quotetool/extract.py` | The LLM reads the email and fills in the template |
| `quotetool/baseline.py` | Rule-based extractor (no AI) for comparison |
| `quotetool/checks.py` | Plain-code checks: is the evidence really in the email, YC default terms, what blocks the quote |
| `quotetool/evaluate.py` | Scores an extraction against a hand-made answer key |
| `quotetool/llm.py` | One function to call the model: local Ollama, or any OpenAI-compatible API |
| `quotetool/matching.py`, `history.py` | Compare each part with past quotes (exact part number, or similar description marked for review) and show a reference price |
| `examples/past_quotes_example.csv` | Made-up past quotes so the matching can be tried. Not real prices |
| `app.py` | The web app for sales: drop in an email, get the quote card, what is missing, and a draft reply |
| `notebooks/01_extraction.ipynb` | Evaluation: emails → extraction → checkpoint → score, AI models vs. rules |
| `data/` | Sample emails, answer keys and the data lake. **Not in git** (company data, see below) |

## Setup

```bash
pip install -r requirements.txt
```

For the LLM part, install [Ollama](https://ollama.com) and pull a model (runs locally, free, no data leaves the laptop):

```bash
ollama pull qwen3.5:9b      # or qwen3.5:4b on a laptop with 8 GB RAM
```

Build the interface once (needs Node.js 20+), then start the app (opens at http://localhost:8000):

```bash
cd web && npm install && npm run build && cd ..
uvicorn api:app --port 8000
```

The interface is a React + TypeScript + Tailwind app in `web/`; `api.py` is a thin FastAPI layer over the Python
engine in `quotetool/`. To work on the interface with live reload, run `uvicorn api:app --reload` and, in `web/`, `npm run dev`
(http://localhost:5173). The earlier Streamlit version still works with `streamlit run app.py`.

For the evaluation, open `notebooks/01_extraction.ipynb`. Without Ollama the notebook still runs on the rule-based baseline.
Tests: `python -m pytest tests`.

## Data

The sample emails and answer keys are anonymized (customer and company names are masked) and are included in the repo:
`data/inbox/*.txt` (one email per file: header lines, a blank line, then the body), `data/test_cases/*.json` (same file name,
the expected values; `null` = not in the email) and `data/lake/processed/` (saved model answers, so the app and notebook open
them without Ollama). Do not add real, unmasked customer data to the repo.

## Past quotes (reference prices)

The app compares every part with an archive of past quotes. Put the real export at `data/history/past_quotes.csv`
(or `.xlsx`) with the columns `part_number`, `description`, `price`. Optional but recommended, so a match can be traced
to the original quote: `currency`, `quoted_date`, `customer`, `quote_id`, `quantity`, `unit`, `record_type`.
The owner's export format (`record_id`, `date_approx`, `customer_code`, `description_text`, `unit_convention`,
`scaled_price`, ...) is read as is; note rows starting with `#` are skipped.

**Date limit:** each inquiry is only compared with past quotes from months *before* the month it was received, as the
sales team would have seen them then. Every match shows its age and the owner's rule: same part under one year old =
price anchor; one to two years = recalculate material price and exchange rate; older = process reference only; a
similar part = process reference, never a price. A past price in another unit (per SET vs. per piece) is flagged. Without that file the app
falls back to the made-up `examples/past_quotes_example.csv` and says so in the sidebar. The app lists every past quote behind a match (newest first, with the row in the file) in the
"Past quotes for these parts" table, and adds a line per part to "What needs attention". A "similar" match is a *different*
part, so it is marked "check" and a person must check its price.

## Running the app for others

The app runs where Ollama runs, and the emails never leave that computer.

- **Demo / single user:** `uvicorn api:app --port 8000` on a laptop with Ollama.
- **Sales team in the office:** run it on one office PC or server with Ollama (enough RAM, ideally a GPU), started with
  `uvicorn api:app --host 0.0.0.0 --port 8000`. Colleagues open `http://<that-computer's-IP>:8000` on the company network.
  Do not expose it to the internet: there is no login.
- **Not suitable:** Public hosting. They cannot run Ollama, so emails would have to go to
  an outside AI service, and the data would leave the company.

## Screenshots and demo video

With the app running (`uvicorn api:app --port 8000`, Ollama started), these scripts click through all three sample
cases and save the results in `captures/` (not committed):

```bash
npm install --no-save playwright && npx playwright install chromium   # once
node tools/capture/screenshots.js    # 19 screenshots + the Word quotation
node tools/capture/demo_video.js     # captioned demo video (.webm, about 2.5 minutes)
```

Convert the video to MP4 with `ffmpeg -i captures/video/Quote_Assistant_demo.webm -c:v libx264 -pix_fmt yuv420p captures/video/Quote_Assistant_demo.mp4`
(ffmpeg: `brew install ffmpeg`), or upload the .webm as it is.
