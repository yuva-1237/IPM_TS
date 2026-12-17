import uuid
from pydantic import BaseModel, Field


class AssignPetitionRequest(BaseModel):
    official_id: uuid.UUID
    reason: str = Field(min_length=3, max_length=1000)


class ReassignPetitionRequest(BaseModel):
    new_official_id: uuid.UUID
    reason: str = Field(min_length=3, max_length=1000)
