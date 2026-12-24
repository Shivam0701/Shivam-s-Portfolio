"""Validated shapes for portfolio content. Mirrors frontend/src/data/types.ts."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, TypeAdapter, field_validator

Short = Annotated[str, Field(max_length=200)]
Medium = Annotated[str, Field(max_length=600)]
Long = Annotated[str, Field(max_length=4000)]
Slug = Annotated[str, Field(min_length=1, max_length=60, pattern=r"^[a-z0-9][a-z0-9-]*$")]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


def _url_or_empty(v: str) -> str:
    v = (v or "").strip()
    if v:
        HttpUrl(v)  # raises if invalid
    return v


class Profile(Strict):
    name: Short = Field(min_length=1)
    headline: Short
    tagline: Medium
    location: Short
    summary: Long
    availability: Medium


class About(Strict):
    paragraphs: list[Long] = Field(max_length=12)
    focus: list[Short] = Field(max_length=12)


class Experience(Strict):
    id: Slug
    role: Short = Field(min_length=1)
    company: Short
    period: Short
    current: bool = False
    summary: Long
    highlights: list[Medium] = Field(max_length=15)
    tech: list[Annotated[str, Field(max_length=60)]] = Field(max_length=25)


class SkillGroup(Strict):
    id: Slug
    category: Short = Field(min_length=1)
    items: list[Annotated[str, Field(max_length=80)]] = Field(max_length=40)


class ProjectLinks(Strict):
    github: str = ""
    live: str = ""

    @field_validator("github", "live")
    @classmethod
    def _urls(cls, v: str) -> str:
        return _url_or_empty(v)


class Project(Strict):
    id: Slug
    title: Short = Field(min_length=1)
    tagline: Medium
    description: Long
    highlights: list[Medium] = Field(max_length=15)
    tech: list[Annotated[str, Field(max_length=60)]] = Field(max_length=25)
    status: Literal["complete", "in-progress", "details-pending"]
    period: Short = ""
    links: ProjectLinks = ProjectLinks()


class Education(Strict):
    id: Slug
    degree: Short = Field(min_length=1)
    institution: Short
    location: Short
    period: Short
    score: Short
    details: list[Medium] = Field(max_length=10)


class Certification(Strict):
    id: Slug
    title: Short = Field(min_length=1)
    issuer: Short
    period: Short = ""
    url: str = ""

    @field_validator("url")
    @classmethod
    def _urls(cls, v: str) -> str:
        return _url_or_empty(v)


class Contact(Strict):
    email: Annotated[str, Field(max_length=200)]
    phone: Annotated[str, Field(max_length=40)] = ""
    linkedin: str = ""
    github: str = ""
    location: Short
    note: Medium

    @field_validator("linkedin", "github")
    @classmethod
    def _urls(cls, v: str) -> str:
        return _url_or_empty(v)

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        if v and ("@" not in v or " " in v):
            raise ValueError("invalid email address")
        return v


class Resume(Strict):
    fileName: Short
    staticPath: Short
    updated: Short


class ShiraConfig(Strict):
    greeting: Medium
    suggestedQuestions: list[Annotated[str, Field(max_length=200)]] = Field(max_length=8)
    knowledgeNotes: list[Long] = Field(default_factory=list, max_length=50)


class PortfolioContent(Strict):
    profile: Profile
    about: About
    experience: list[Experience]
    skills: list[SkillGroup]
    projects: list[Project]
    education: list[Education]
    certifications: list[Certification]
    contact: Contact
    resume: Resume
    shira: ShiraConfig


SECTION_MODELS: dict[str, TypeAdapter] = {
    "profile": TypeAdapter(Profile),
    "about": TypeAdapter(About),
    "experience": TypeAdapter(list[Experience]),
    "skills": TypeAdapter(list[SkillGroup]),
    "projects": TypeAdapter(list[Project]),
    "education": TypeAdapter(list[Education]),
    "certifications": TypeAdapter(list[Certification]),
    "contact": TypeAdapter(Contact),
    "resume": TypeAdapter(Resume),
    "shira": TypeAdapter(ShiraConfig),
}
SECTION_KEYS = list(SECTION_MODELS)


# ── API payloads ─────────────────────────────────────────────


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: Annotated[str, Field(max_length=4000)]


class ChatRequest(BaseModel):
    message: Annotated[str, Field(min_length=1, max_length=600)]
    history: list[ChatTurn] = Field(default_factory=list, max_length=20)
    session_id: Annotated[str, Field(max_length=80)] = "anon"
    input_mode: Literal["text", "voice"] = "text"
    # auto = reply in the language the visitor wrote in (English or Hinglish)
    language: Literal["auto", "en", "hinglish"] = "auto"


class SpeakRequest(BaseModel):
    text: Annotated[str, Field(min_length=1, max_length=800)]


class LoginRequest(BaseModel):
    username: Annotated[str, Field(min_length=1, max_length=80)]
    password: Annotated[str, Field(min_length=1, max_length=200)]


class KnowledgeDocIn(Strict):
    title: Annotated[str, Field(min_length=1, max_length=200)]
    body: Annotated[str, Field(min_length=1, max_length=20000)]
