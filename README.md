# CodeSage

Paste code into the editor and get an AI review, a plain-English explanation, or a translation into another language.

![CodeSage reviewing a Python bubble sort, with a quality score, bugs and suggestions](Screenshot%202026-06-19%20220242.png)

## What it does

- **Review:** a quality score out of 10, bugs with line numbers and suggested fixes, improvement suggestions, and time and space complexity.
- **Explain:** an overview, a section-by-section breakdown, key concepts and an example of how to use the code.
- **Convert:** the code rewritten in another language, with notes on the differences.

The menu offers 13 languages: Python, JavaScript, TypeScript, Java, C, C++, C#, Go, Rust, PHP, Ruby, Swift and Kotlin.

![CodeSage converting the same function to JavaScript](Screenshot%202026-06-19%20220718.png)

## How it works

The React frontend sends the code to a FastAPI backend. The backend asks OpenAI's open-weight gpt-oss-20b model, hosted on Groq, to answer in a fixed JSON structure, and the frontend shows each part of that answer as its own card.

Models don't always return clean JSON, so the backend tries to read the reply directly, then from inside a Markdown code block, then from the first `{...}` it finds. If all three fail, it returns an error.

Groq retires models from time to time. To switch, set `GROQ_MODEL` on the backend to another gpt-oss model listed in [Groq's docs](https://console.groq.com/docs/models).

| Part | Built with |
|---|---|
| Frontend | React 18, Vite, Monaco Editor |
| Backend | Python, FastAPI, Groq SDK |

## Run it locally

You need Python 3.12, Node.js and a [Groq API key](https://console.groq.com).

**Backend**

```bash
cd backend
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env          # then add your GROQ_API_KEY
uvicorn main:app --reload --port 8001
```

**Frontend**, in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The frontend looks for the backend on port 8001 unless you set `VITE_API_URL`.

**Backend tests** (no API key needed), from `backend/`:

```bash
python -m unittest
```

## API

| Endpoint | Request body |
|---|---|
| `POST /analyze` | `code`, `language` |
| `POST /explain` | `code`, `language` |
| `POST /convert` | `code`, `from_language`, `to_language` |

## Limits

- Reviews come from a small language model, which can miss real bugs or report ones that aren't there.
- Replies are capped at 3,000 tokens (4,000 for conversions), including the model's hidden reasoning, so long files can fail.

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md). The deployed copies live in [codesage-frontend](https://github.com/gaarvv/codesage-frontend) and [codesage-backend](https://github.com/gaarvv/codesage-backend).
