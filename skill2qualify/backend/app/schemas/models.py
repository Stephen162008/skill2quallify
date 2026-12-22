from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    mobile: str = Field(..., min_length=8, max_length=20)
    password: str = Field(..., min_length=6, max_length=128)
    state: str = Field(..., min_length=2, max_length=80)
    district: str = Field(..., min_length=2, max_length=80)
    education_level: str = Field(default="", max_length=100)
    preferred_sector: str = Field(default="", max_length=100)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    mobile: str = Field(..., min_length=8, max_length=20)
    state: str = Field(..., min_length=2, max_length=80)
    district: str = Field(..., min_length=2, max_length=80)
    education_level: str = Field(default="", max_length=100)
    preferred_sector: str = Field(default="", max_length=100)
    languages: str = Field(default="", max_length=160)
    bio: str = Field(default="", max_length=1000)


ExperienceType = Literal[
    "employment",
    "apprenticeship",
    "self_learning",
    "independent_practical_work",
    "other",
]


class ExperienceCreateRequest(BaseModel):
    experience_type: ExperienceType
    title: str = Field(..., min_length=2, max_length=160)
    organisation: str = Field(default="", max_length=160)
    occupation: str = Field(..., min_length=2, max_length=120)
    duration_months: int = Field(..., ge=1, le=720)
    start_date: str = Field(default="", max_length=32)
    end_date: str = Field(default="", max_length=32)
    activities: str = Field(..., min_length=10, max_length=3000)
    tools_used: str = Field(default="", max_length=1000)
    skills_applied: str = Field(default="", max_length=1000)
    responsibilities: str = Field(default="", max_length=2000)


class SkillFeedbackRequest(BaseModel):
    candidate_feedback: Literal["", "accurate", "needs_correction"]
    feedback_note: str = Field(default="", max_length=500)
