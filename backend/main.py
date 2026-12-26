from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import uvicorn

from services.code_analyzer import analyze, explain, convert, mentor
from services.guard import protect

app = FastAPI(title="CodeSage API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After"],
)

MOST_CODE = 12_000
# For everything that costs AI time.
GUARDED = [Depends(protect)]


class CodeRequest(BaseModel):
    code: str = Field(max_length=MOST_CODE)
    language: str = Field(max_length=40)


class ConvertRequest(BaseModel):
    code: str = Field(max_length=MOST_CODE)
    from_language: str = Field(max_length=40)
    to_language: str = Field(max_length=40)


class MentorRequest(BaseModel):
    language: str = Field(max_length=40)
    task: str = Field(max_length=2000)
    code: str = Field(default="", max_length=6000)
    problem: str = Field(default="", max_length=1000)


@app.get("/")
def root():
    return {"status": "CodeSage API is running"}


# Plain `def`, not `async def`: the Groq client blocks, so FastAPI must run these
# in its thread pool or one slow request would stall all the others.
@app.post("/analyze", dependencies=GUARDED)
def analyze_endpoint(req: CodeRequest):
    return analyze(req.code, req.language)


@app.post("/explain", dependencies=GUARDED)
def explain_endpoint(req: CodeRequest):
    return explain(req.code, req.language)


@app.post("/convert", dependencies=GUARDED)
def convert_endpoint(req: ConvertRequest):
    return convert(req.code, req.from_language, req.to_language)


@app.post("/mentor", dependencies=GUARDED)
def mentor_endpoint(req: MentorRequest):
    return mentor(req.language, req.task, req.code, req.problem)


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8001, reload=True)
