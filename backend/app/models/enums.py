from enum import Enum


class UserRole(str, Enum):
    ADMINISTRATOR = "administrator"
    OFFICE_STAFF = "office_staff"
    CONCERNED_OFFICIAL = "concerned_official"


class PetitionStatus(str, Enum):
    REGISTERED = "Registered"
    UNDER_REVIEW = "Under Review"
    ASSIGNED = "Assigned"
    UNDER_ENQUIRY = "Under Enquiry"
    AWAITING_DOCUMENTS = "Awaiting Documents"
    READY_FOR_CLOSURE = "Ready for Closure"
    RESOLVED = "Resolved"
    REJECTED = "Rejected"


TERMINAL_STATUSES = {PetitionStatus.RESOLVED.value, PetitionStatus.REJECTED.value}


class PetitionPriority(str, Enum):
    LOW = "Low"
    NORMAL = "Normal"
    HIGH = "High"
    URGENT = "Urgent"


class OCRStatus(str, Enum):
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"
    NOT_APPLICABLE = "not_applicable"
