from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import uvicorn

from services.code_analyzer import analyze, explain, convert, mentor

app = FastAPI(title="CodeSage API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CodeRequest(BaseModel):
    code: str
    language: str


class ConvertRequest(BaseModel):
    code: str
    from_language: str
    to_language: str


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
@app.post("/analyze")
def analyze_endpoint(req: CodeRequest):
    return analyze(req.code, req.language)


@app.post("/explain")
def explain_endpoint(req: CodeRequest):
    return explain(req.code, req.language)


@app.post("/convert")
def convert_endpoint(req: ConvertRequest):
    return convert(req.code, req.from_language, req.to_language)


@app.post("/mentor")
def mentor_endpoint(req: MentorRequest):
    return mentor(req.language, req.task, req.code, req.problem)


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8001, reload=True)
