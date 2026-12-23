from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import AliasChoices, BaseModel, Field, field_validator

STANDARD_SKILL_CATEGORIES = [
    "Technical Skills",
    "Practical Skills",
    "Occupational Skills",
    "Operational Skills",
    "Communication and Coordination Skills",
    "Related Knowledge",
]


class ExtractedSkillItem(BaseModel):
    skill_name: str = Field(..., min_length=2, max_length=120)
    category: str = Field(..., min_length=2, max_length=80)
    description: str = Field(..., min_length=5, max_length=400)
    related_activity: str = Field(default="", max_length=300)
    source_excerpt: str = Field(default="", max_length=400)
    reason: str = Field(..., min_length=5, max_length=400)
    tools_mentioned: List[str] = Field(default_factory=list)

    @field_validator("category")
    @classmethod
    def normalize_category(cls, v: str) -> str:
        cleaned = v.strip()
        for cat in STANDARD_SKILL_CATEGORIES:
            if cat.lower() == cleaned.lower():
                return cat
        low = cleaned.lower()
        if "tech" in low:
            return "Technical Skills"
        if "prac" in low or "hand" in low:
            return "Practical Skills"
        if "occ" in low or "trade" in low:
            return "Occupational Skills"
        if "oper" in low or "safe" in low or "maint" in low:
            return "Operational Skills"
        if "comm" in low or "coord" in low or "cust" in low or "team" in low:
            return "Communication and Coordination Skills"
        return "Related Knowledge"


class OllamaSkillExtractionPayload(BaseModel):
    identified_skills: List[ExtractedSkillItem] = Field(default_factory=list)


class AssessorFeedbackPayload(BaseModel):
    summary: str = Field(..., min_length=5, max_length=1200)
    criteria_supported: List[str] = Field(default_factory=list)
    missing_evidence: List[str] = Field(default_factory=list)
    suggested_status: Literal["competent", "not_yet_competent", "more_evidence_needed"]
    reasoning: str = Field(..., min_length=5, max_length=1200)
    evidence_references: List[str] = Field(default_factory=list)


class IdentifySkillsRequest(BaseModel):
    experience_id: Optional[str] = None
    auto_match: bool = True


class MatchQualificationsRequest(BaseModel):
    framework_ids: Optional[List[str]] = None


class EnhanceActivityRequest(BaseModel):
    text: str = Field(..., min_length=3, max_length=2500)
    job_role: str = Field(default="", max_length=160)
    occupation: str = Field(default="", max_length=160)


class EnhanceActivityPayload(BaseModel):
    enhanced_text: str = Field(..., min_length=3, max_length=2500)


class AssessorFeedbackRequest(BaseModel):
    assessmentId: str = Field(..., validation_alias=AliasChoices("assessmentId", "assessment_id"))
    competencyId: str = Field(..., validation_alias=AliasChoices("competencyId", "competency_id"))
    questionResponses: Dict[str, str] = Field(
        default_factory=dict,
        validation_alias=AliasChoices("questionResponses", "question_responses"),
    )
    checklistResults: Dict[str, bool] = Field(
        default_factory=dict,
        validation_alias=AliasChoices("checklistResults", "checklist_results"),
    )
    assessorObservations: str = Field(
        default="",
        max_length=4000,
        validation_alias=AliasChoices("assessorObservations", "assessor_observations"),
    )
    evidenceNotes: str = Field(
        default="",
        max_length=3000,
        validation_alias=AliasChoices("evidenceNotes", "evidence_notes"),
    )


class OfflineExperienceSyncRequest(BaseModel):
    operation_id: str = Field(..., min_length=6, max_length=120)
    experience_id: Optional[str] = None
    expected_version: int = 0
    experience_type: Literal[
        "employment",
        "apprenticeship",
        "informal_work",
        "self_learning",
        "independent_practical_work",
        "other",
    ] = "employment"
    job_role: str = Field(..., min_length=2, max_length=160)
    occupation: str = Field(default="", max_length=160)
    organisation: str = Field(default="", max_length=200)
    location: str = Field(default="", max_length=160)
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    duration_months: int = Field(default=1, ge=0, le=600)
    activities: str = Field(default="", max_length=3000)
    tasks_performed: str = Field(default="", max_length=3000)
    tools_used: str = Field(default="", max_length=1000)
    techniques_applied: str = Field(default="", max_length=1000)
    responsibilities: str = Field(default="", max_length=2000)
    description: str = Field(default="", max_length=3000)
    status: Literal["draft", "submitted"] = "submitted"


class QualificationImportItem(BaseModel):
    slug: str = Field(..., min_length=3, max_length=120)
    title: str = Field(..., min_length=3, max_length=200)
    trade: str = Field(..., min_length=2, max_length=100)
    sector: str = Field(default="", max_length=160)
    occupation: str = Field(default="", max_length=160)
    qualification_code: Optional[str] = Field(default=None, max_length=80)
    nqr_code: Optional[str] = Field(default=None, max_length=120)
    nsqf_level: Optional[str] = Field(default=None, max_length=30)
    framework_version: str = Field(default="1.0", max_length=40)
    source_name: str = Field(default="", max_length=200)
    source_url: str = Field(default="", max_length=300)
    verification_status: Literal["public_reference_verified", "ab_verified", "illustrative_demo"] = "illustrative_demo"
    description: str = Field(default="", max_length=2000)
    matching_keywords: List[str] = Field(default_factory=list)
    learning_outcomes: List[str] = Field(default_factory=list)
    competencies: List[Dict[str, Any]] = Field(default_factory=list)


class QualificationImportRequest(BaseModel):
    items: List[QualificationImportItem] = Field(..., min_length=1, max_length=50)
