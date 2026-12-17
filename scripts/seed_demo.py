"""Repeatable demonstration database seeder for JANASEVA AI.

Uses strictly fictional names, addresses, and generated sample documents.
Reproduces the Day 9 evaluation scenario for JS-2026-000042 deterministically.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter
from sqlalchemy import delete, select

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import Base, SessionLocal, engine  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.models import (  # noqa: E402
    Assignment,
    AuditEvent,
    Category,
    Document,
    Notification,
    OCRStatus,
    Petition,
    PetitionPriority,
    PetitionSequence,
    PetitionStatus,
    StatusHistory,
    SystemSetting,
    User,
    UserRole,
)
from app.services.storage import get_storage_backend  # noqa: E402
from app.services.workflow_service import ensure_default_transitions  # noqa: E402

DEMO_PASSWORD = "Janaseva@2026!"
DEMO_REF_ISO = "2026-01-10T12:00:00+00:00"
DAY_1_DT = datetime(2026, 1, 2, 9, 15, 0, tzinfo=timezone.utc)
DAY_2_DT = datetime(2026, 1, 3, 10, 30, 0, tzinfo=timezone.utc)
DAY_6_DT = datetime(2026, 1, 7, 11, 45, 0, tzinfo=timezone.utc)
DAY_9_DT = datetime(2026, 1, 10, 10, 0, 0, tzinfo=timezone.utc)


def _generate_demo_scan_png(lines: list[str], blur: bool = False) -> bytes:
    img = Image.new("RGB", (900, 520), color=(248, 249, 251))
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, 880, 500], outline=(30, 58, 95), width=2)
    y = 45
    for line in lines:
        draw.text((45, y), line, fill=(23, 32, 51))
        y += 32
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(radius=0.8))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def seed_database(reset: bool = False) -> None:
    Base.metadata.create_all(bind=engine)
    storage = get_storage_backend()

    with SessionLocal() as db:
        if reset:
            for model in [
                Notification,
                AuditEvent,
                StatusHistory,
                Assignment,
                Document,
                Petition,
                PetitionSequence,
                SystemSetting,
                Category,
                User,
            ]:
                db.execute(delete(model))
            db.commit()

        existing_demo = db.execute(
            select(Petition).where(Petition.reference_number == "JS-2026-000042")
        ).scalar_one_or_none()
        if existing_demo is not None:
            print("Demo data already exists (JS-2026-000042 present). Use --reset to re-seed.")
            return

        ensure_default_transitions(db)

        # 1. Seed Users (1 Admin, 2 Office Staff, 4 Concerned Officials)
        pw_hash = hash_password(DEMO_PASSWORD)
        admin = User(
            name="Karthik Sundaram",
            email="admin@janaseva.demo",
            password_hash=pw_hash,
            role=UserRole.ADMINISTRATOR.value,
            department="District Collectorate",
            designation="Administrative Officer",
            active=True,
        )
        staff1 = User(
            name="Meenakshi Raman",
            email="staff1@janaseva.demo",
            password_hash=pw_hash,
            role=UserRole.OFFICE_STAFF.value,
            department="Petition Intake Cell",
            designation="Senior Intake Clerk",
            active=True,
        )
        staff2 = User(
            name="Aravind Natarajan",
            email="staff2@janaseva.demo",
            password_hash=pw_hash,
            role=UserRole.OFFICE_STAFF.value,
            department="Petition Intake Cell",
            designation="Document Verification Assistant",
            active=True,
        )
        official_a = User(
            name="Officer A (R. Velmurugan)",
            email="official.a@janaseva.demo",
            password_hash=pw_hash,
            role=UserRole.CONCERNED_OFFICIAL.value,
            department="Revenue & Land Survey",
            designation="Tahsildar",
            active=True,
        )
        official_b = User(
            name="Officer B (S. Kavitha)",
            email="official.b@janaseva.demo",
            password_hash=pw_hash,
            role=UserRole.CONCERNED_OFFICIAL.value,
            department="Revenue & Land Survey",
            designation="Senior Revenue Inspector",
            active=True,
        )
        official_c = User(
            name="Officer C (M. Prakash)",
            email="official.c@janaseva.demo",
            password_hash=pw_hash,
            role=UserRole.CONCERNED_OFFICIAL.value,
            department="Social Welfare & Pensions",
            designation="Block Development Officer",
            active=True,
        )
        official_d = User(
            name="Officer D (P. Anitha)",
            email="official.d@janaseva.demo",
            password_hash=pw_hash,
            role=UserRole.CONCERNED_OFFICIAL.value,
            department="Public Works & Water Supply",
            designation="Assistant Executive Engineer",
            active=True,
        )
        db.add_all([admin, staff1, staff2, official_a, official_b, official_c, official_d])
        db.flush()

        # 2. Seed Categories
        category_specs = [
            ("Land Records", "Patta transfer, survey demarcation, FMB & chitta corrections", 10),
            ("Revenue Administration", "Land tax, encroachment, crop relief & revenue enquiries", 14),
            ("Public Services", "Drinking water, roads, street lighting & sanitation", 7),
            ("Welfare Schemes", "Pensions, ration cards, scholarships & housing subsidies", 15),
            ("Certificates", "Income, community, legal heir, birth & nativity certificates", 7),
            ("Property and Ownership", "Building permits, property tax, NOC & title disputes", 15),
            ("General Grievance", "Follow-up representations, counter delays & civic requests", 12),
            ("Other", "Miscellaneous inter-departmental administrative inquiries", 20),
        ]
        cat_map: dict[str, Category] = {}
        for name, desc, threshold in category_specs:
            cat = Category(
                name=name,
                description=desc,
                pending_threshold_days=threshold,
                active=True,
            )
            db.add(cat)
            cat_map[name] = cat
        db.flush()

        # 3. Configure deterministic Day 9 evaluation reference date & office settings
        db.add_all(
            [
                SystemSetting(
                    key="demo_reference_date",
                    value_json={"iso_date": DEMO_REF_ISO, "enabled": True},
                    description="Controlled evaluation timestamp reproducing Day 9 for JS-2026-000042.",
                    updated_by=admin.id,
                ),
                SystemSetting(
                    key="office_profile",
                    value_json={
                        "office_name": "Tiruchirappalli District Petition Facilitation Office (Demo)",
                        "default_threshold_days": 15,
                        "ai_assistance_enabled": True,
                    },
                    description="Office metadata and default SLA threshold configuration.",
                    updated_by=admin.id,
                ),
            ]
        )

        # 4. Seed 41 additional fictional petitions (JS-2026-000001 .. JS-2026-000041)
        officials_cycle = [official_a, official_b, official_c, official_d]
        staff_cycle = [staff1, staff2]

        sample_templates = [
            ("Land Records", "Subdivision FMB Sketch Mismatch", "Survey No. 214/2B shows incorrect east boundary dimension in digitized FMB sketch.", "Thiruvallur", "Avadi", "Pattabiram"),
            ("Public Services", "Drinking Water Pipeline Leakage in Ward 4", "Main distribution pipe near Gandhi Nagar junction has been leaking for five days.", "Coimbatore", "Pollachi", "Kinathukadavu"),
            ("Welfare Schemes", "Old Age Pension Disbursement Pending", "Monthly old-age pension credit stopped since November despite Aadhaar verification.", "Madurai", "Melur", "Keelavalavu"),
            ("Certificates", "Legal Heir Certificate Verification Delay", "Submitted death certificate and family tree affidavit; awaiting village officer report.", "Salem", "Mettur", "Mecheri"),
            ("Revenue Administration", "Crop Damage Relief Assessment Request", "Unseasonal rain damaged 2.5 acres of paddy crop; requesting revenue inspection.", "Thanjavur", "Kumbakonam", "Swamimalai"),
            ("Property and Ownership", "Property Tax Assessment Mutation", "Transfer municipal property assessment after registered partition deed.", "Erode", "Gobichettipalayam", "Lakkampatti"),
            ("General Grievance", "Taluk Office Public Counter Follow-up", "Representation submitted last month for bus shelter roof repair remains unattended.", "Vellore", "Katpadi", "Thiruvalam"),
            ("Public Services", "Non-functioning Streetlights on School Road", "Twelve LED streetlights along Government High School road are non-functional.", "Tirunelveli", "Ambasamudram", "Kallidaikurichi"),
            ("Land Records", "Joint Patta to Individual Patta Transfer", "Requesting individual patta split for Survey 78/4A per registered deed 1492/2025.", "Chengalpattu", "Tambaram", "Selaiyur"),
            ("Welfare Schemes", "Ration Card Child Member Inclusion", "Application for adding newborn child to priority household ration card.", "Cuddalore", "Chidambaram", "Bhuvanagiri"),
            ("Certificates", "Income Certificate for College Scholarship", "Urgent income certificate needed for engineering scholarship renewal deadline.", "Dindigul", "Palani", "Ayakudi"),
            ("Revenue Administration", "Poramboke Cart Track Encroachment Removal", "Fencing erected across public cart track blocking tractor access to fields.", "Karur", "Kulithalai", "Thogamalai"),
            ("Property and Ownership", "Residential Building Plan Approval Query", "Clarification on setback requirement for 950 sq ft residential house plan.", "Namakkal", "Rasipuram", "Vennandur"),
            ("Other", "Archival Gazette Copy Request", "Requesting certified extract of 1998 land classification notification.", "Nagapattinam", "Sirkazhi", "Vaitheeswarankoil"),
        ]

        fictional_names = [
            "Lakshmi Narayanan", "Senthil Kumar", "Divya Bharathi", "Muruganandam S",
            "Kalaiselvi R", "Balamurugan P", "Nithya Devi", "Raghavan T",
            "Suganya M", "Venkatesan K", "Revathi S", "Gopalakrishnan V",
            "Tamilselvi N", "Prabhakaran D", "Hemalatha B", "Saravanan G",
            "Anandhi K", "Manikandan R", "Padmavathi S", "Karthikeyan P",
            "Bhuvaneswari M", "Thirumalai V", "Jayanthi C", "Sivakumar L",
            "Vasantha R", "Nandakumar J", "Deepika S", "Elangovan M",
            "Karpagam V", "Rajeshwari K", "Suresh Babu", "Malathi P",
            "Dhanasekaran R", "Valliappan S", "Meena Kumari", "Arunachalam T",
            "Kalyani N", "Parthiban M", "Geetha Rani", "Selvakumar K",
            "Indira Devi",
        ]

        status_schedule = [
            PetitionStatus.REGISTERED.value,
            PetitionStatus.UNDER_REVIEW.value,
            PetitionStatus.ASSIGNED.value,
            PetitionStatus.UNDER_ENQUIRY.value,
            PetitionStatus.AWAITING_DOCUMENTS.value,
            PetitionStatus.READY_FOR_CLOSURE.value,
            PetitionStatus.RESOLVED.value,
            PetitionStatus.REJECTED.value,
        ]
        priorities = [
            PetitionPriority.NORMAL.value,
            PetitionPriority.HIGH.value,
            PetitionPriority.URGENT.value,
            PetitionPriority.LOW.value,
        ]

        for idx in range(1, 42):
            cat_name, base_subj, base_desc, dist, taluk, village = sample_templates[
                (idx - 1) % len(sample_templates)
            ]
            cat = cat_map[cat_name]
            status_val = status_schedule[(idx - 1) % len(status_schedule)]
            priority_val = priorities[(idx - 1) % len(priorities)]
            creator = staff_cycle[idx % 2]

            # Spread registration dates across Nov 2025 - Jan 9, 2026 so overdue cases & monthly trends exist
            if idx <= 12:
                # Overdue / older cases from Dec 2025 (20 to 35 days old as of Jan 10, 2026)
                reg_dt = datetime(2025, 12, 10, 9, 30, tzinfo=timezone.utc) + timedelta(days=idx)
            elif idx <= 24:
                # Nov 2025 cases (mostly resolved or long-pending)
                reg_dt = datetime(2025, 11, 5, 10, 0, tzinfo=timezone.utc) + timedelta(days=idx - 10)
            else:
                # Early Jan 2026 cases
                reg_dt = datetime(2026, 1, 1, 9, 0, tzinfo=timezone.utc) + timedelta(
                    days=(idx - 25) % 8, hours=(idx % 6)
                )

            resolved_dt = None
            if status_val in {PetitionStatus.RESOLVED.value, PetitionStatus.REJECTED.value}:
                resolved_dt = min(DAY_9_DT, reg_dt + timedelta(days=5 + (idx % 6)))

            ref_num = f"JS-2026-{idx:06d}"
            petition = Petition(
                reference_number=ref_num,
                petitioner_name=fictional_names[idx - 1],
                contact_information=f"+91 98400 {10000 + idx:05d}",
                address=f"No. {10 + idx}, Anna Salai Street, {village}",
                district=dist,
                taluk=taluk,
                village=village,
                subject=f"{base_subj} (Case #{idx:02d})",
                description=f"{base_desc} Petition filed for administrative verification at {taluk} Taluk.",
                category_id=cat.id,
                status=status_val,
                priority=priority_val,
                registration_remarks="Verified during intake counter review.",
                ai_suggested_category=cat_name,
                ai_confidence=0.82,
                ai_prediction_source="trained_model",
                ocr_reviewed=True,
                registered_at=reg_dt,
                resolved_at=resolved_dt,
                created_by=creator.id,
                updated_at=resolved_dt or (reg_dt + timedelta(days=1)),
            )
            db.add(petition)
            db.flush()

            # Initial registration status history
            db.add(
                StatusHistory(
                    petition_id=petition.id,
                    previous_status=None,
                    new_status=PetitionStatus.REGISTERED.value,
                    remarks="Petition registered with verified citizen particulars.",
                    changed_by=creator.id,
                    changed_at=reg_dt,
                )
            )

            # Attach sample document for every 3rd petition
            if idx % 3 == 0:
                png_bytes = _generate_demo_scan_png(
                    [
                        f"JANASEVA DEMO PETITION DOCUMENT - {ref_num}",
                        f"Petitioner Name: {petition.petitioner_name}",
                        f"Contact: {petition.contact_information}",
                        f"Subject: {petition.subject}",
                        f"Location: {village}, {taluk}, {dist}",
                        f"Details: {base_desc}",
                    ]
                )
                s_key = storage.save_bytes(png_bytes, "png")
                db.add(
                    Document(
                        petition_id=petition.id,
                        original_filename=f"{ref_num.lower()}_application.png",
                        storage_key=s_key,
                        file_type="png",
                        mime_type="image/png",
                        file_size=len(png_bytes),
                        checksum=hashlib.sha256(png_bytes).hexdigest(),
                        ocr_status=OCRStatus.COMPLETED.value,
                        ocr_raw_text=f"Petitioner Name: {petition.petitioner_name}\nSubject: {petition.subject}\n{base_desc}",
                        ocr_extracted_fields={
                            "petitioner_name": petition.petitioner_name,
                            "subject": petition.subject,
                            "district": dist,
                            "taluk": taluk,
                            "village": village,
                        },
                        ocr_confidence=0.91,
                        ocr_engine="paddleocr",
                        uploaded_by=creator.id,
                        uploaded_at=reg_dt,
                    )
                )

            if status_val == PetitionStatus.UNDER_REVIEW.value:
                db.add(
                    StatusHistory(
                        petition_id=petition.id,
                        previous_status=PetitionStatus.REGISTERED.value,
                        new_status=PetitionStatus.UNDER_REVIEW.value,
                        remarks="Moved to preliminary review queue.",
                        changed_by=staff1.id,
                        changed_at=reg_dt + timedelta(hours=5),
                    )
                )
            elif status_val != PetitionStatus.REGISTERED.value:
                assigned_off = officials_cycle[(idx - 1) % len(officials_cycle)]
                assign_dt = reg_dt + timedelta(days=1)

                # Add realistic reassignment history on every 5th case
                if idx % 5 == 0:
                    prev_off = officials_cycle[idx % len(officials_cycle)]
                    re_dt = reg_dt + timedelta(days=2)
                    db.add(
                        Assignment(
                            petition_id=petition.id,
                            official_id=prev_off.id,
                            assigned_by=admin.id,
                            assignment_reason="Initial jurisdiction allocation.",
                            assigned_at=assign_dt,
                            ended_at=re_dt,
                        )
                    )
                    db.add(
                        Assignment(
                            petition_id=petition.id,
                            official_id=assigned_off.id,
                            assigned_by=admin.id,
                            assignment_reason="Reassigned for specialized field verification.",
                            assigned_at=re_dt,
                            ended_at=None,
                        )
                    )
                else:
                    db.add(
                        Assignment(
                            petition_id=petition.id,
                            official_id=assigned_off.id,
                            assigned_by=admin.id,
                            assignment_reason="Allocated to concerned jurisdiction official.",
                            assigned_at=assign_dt,
                            ended_at=None,
                        )
                    )

                db.add(
                    StatusHistory(
                        petition_id=petition.id,
                        previous_status=PetitionStatus.REGISTERED.value,
                        new_status=PetitionStatus.ASSIGNED.value,
                        remarks=f"Assigned to {assigned_off.name}.",
                        changed_by=admin.id,
                        changed_at=assign_dt,
                    )
                )
                if status_val != PetitionStatus.ASSIGNED.value:
                    db.add(
                        StatusHistory(
                            petition_id=petition.id,
                            previous_status=PetitionStatus.ASSIGNED.value,
                            new_status=status_val,
                            remarks=f"Case progressed to {status_val} during official processing.",
                            changed_by=assigned_off.id,
                            changed_at=resolved_dt or (assign_dt + timedelta(days=1)),
                        )
                    )

        # 5. Seed REQUIRED DEMONSTRATION SCENARIO: JS-2026-000042
        demo_petition = Petition(
            reference_number="JS-2026-000042",
            petitioner_name="Sundararajan Pillai",
            contact_information="+91 94431 55210",
            address="18/4 West Agraharam Street, Lalgudi",
            district="Tiruchirappalli",
            taluk="Lalgudi",
            village="Poovalur",
            subject="Land Record Correction",
            description=(
                "Requesting rectification of clerical survey extent mismatch in computerized Patta No. 412 "
                "for Survey No. 142/3A at Poovalur Village. Staff verified and corrected blurred scan "
                "entries during intake."
            ),
            category_id=cat_map["Land Records"].id,
            status=PetitionStatus.UNDER_ENQUIRY.value,
            priority=PetitionPriority.HIGH.value,
            registration_remarks=(
                "Corrected petitioner spelling and survey number 142/3A extracted from blurred scan."
            ),
            ai_suggested_category="Land Records",
            ai_confidence=0.91,
            ai_prediction_source="trained_model",
            ocr_reviewed=True,
            registered_at=DAY_1_DT,
            resolved_at=None,
            created_by=staff1.id,
            updated_at=DAY_9_DT,
        )
        db.add(demo_petition)
        db.flush()

        # Blurred scan demo document attached on Day 1
        blurred_png = _generate_demo_scan_png(
            [
                "APPLICATION FOR LAND RECORD CORRECTION",
                "Petitioner Name: Sundararajan Pillai",
                "Contact Number: +91 94431 55210",
                "Address: 18/4 West Agraharam Street, Lalgudi",
                "District: Tiruchirappalli   Taluk: Lalgudi   Village: Poovalur",
                "Subject: Land Record Correction",
                "Details: Rectification of extent mismatch in Patta 412 Survey 142/3A.",
            ],
            blur=True,
        )
        demo_storage_key = storage.save_bytes(blurred_png, "png")
        db.add(
            Document(
                petition_id=demo_petition.id,
                original_filename="js_2026_000042_blurred_scan.png",
                storage_key=demo_storage_key,
                file_type="png",
                mime_type="image/png",
                file_size=len(blurred_png),
                checksum=hashlib.sha256(blurred_png).hexdigest(),
                ocr_status=OCRStatus.COMPLETED.value,
                ocr_raw_text=(
                    "Petitioner Name: Sundararajan Pillai\n"
                    "Subject: Land Record Correction\n"
                    "Address: 18/4 West Agraharam Street, Lalgudi\n"
                    "Survey No: 142/3A, Poovalur Village"
                ),
                ocr_extracted_fields={
                    "petitioner_name": "Sundararajan Pillai",
                    "subject": "Land Record Correction",
                    "contact_number": "+91 94431 55210",
                    "district": "Tiruchirappalli",
                    "taluk": "Lalgudi",
                    "village": "Poovalur",
                    "keywords": ["land", "record", "correction", "survey", "patta"],
                },
                ocr_confidence=0.74,
                ocr_engine="paddleocr",
                uploaded_by=staff1.id,
                uploaded_at=DAY_1_DT,
            )
        )

        # Day 2 -> Assigned to Officer A, ended on Day 6; Day 6 -> Reassigned to Officer B
        db.add(
            Assignment(
                petition_id=demo_petition.id,
                official_id=official_a.id,
                assigned_by=admin.id,
                assignment_reason="Initial allocation to Lalgudi Tahsildar for patta verification.",
                assigned_at=DAY_2_DT,
                ended_at=DAY_6_DT,
            )
        )
        db.add(
            Assignment(
                petition_id=demo_petition.id,
                official_id=official_b.id,
                assigned_by=admin.id,
                assignment_reason="Transferred to Senior Revenue Inspector for field survey verification.",
                assigned_at=DAY_6_DT,
                ended_at=None,
            )
        )

        # Complete Day 1, Day 2, Day 6, Day 9 status history
        db.add_all(
            [
                StatusHistory(
                    petition_id=demo_petition.id,
                    previous_status=None,
                    new_status=PetitionStatus.REGISTERED.value,
                    remarks="Day 1: Staff registered petition after correcting OCR fields extracted from blurred scan.",
                    changed_by=staff1.id,
                    changed_at=DAY_1_DT,
                ),
                StatusHistory(
                    petition_id=demo_petition.id,
                    previous_status=PetitionStatus.REGISTERED.value,
                    new_status=PetitionStatus.ASSIGNED.value,
                    remarks="Day 2: Assigned to Officer A (R. Velmurugan) for initial revenue verification.",
                    changed_by=admin.id,
                    changed_at=DAY_2_DT,
                ),
                StatusHistory(
                    petition_id=demo_petition.id,
                    previous_status=PetitionStatus.ASSIGNED.value,
                    new_status=PetitionStatus.ASSIGNED.value,
                    remarks="Day 6: Reassigned from Officer A (R. Velmurugan) to Officer B (S. Kavitha) for field survey.",
                    changed_by=admin.id,
                    changed_at=DAY_6_DT,
                ),
                StatusHistory(
                    petition_id=demo_petition.id,
                    previous_status=PetitionStatus.ASSIGNED.value,
                    new_status=PetitionStatus.UNDER_ENQUIRY.value,
                    remarks="Day 9: Field enquiry initiated; requested taluk surveyor FMB measurement & survey report.",
                    changed_by=official_b.id,
                    changed_at=DAY_9_DT,
                ),
            ]
        )

        # Audit events for demo scenario
        db.add_all(
            [
                AuditEvent(
                    actor_id=staff1.id,
                    action="PETITION_REGISTERED",
                    entity_type="petition",
                    entity_id=str(demo_petition.id),
                    metadata_json={
                        "reference_number": "JS-2026-000042",
                        "category": "Land Records",
                        "ocr_reviewed": True,
                    },
                    occurred_at=DAY_1_DT,
                ),
                AuditEvent(
                    actor_id=admin.id,
                    action="PETITION_ASSIGNED",
                    entity_type="petition",
                    entity_id=str(demo_petition.id),
                    metadata_json={
                        "reference_number": "JS-2026-000042",
                        "official_name": official_a.name,
                    },
                    occurred_at=DAY_2_DT,
                ),
                AuditEvent(
                    actor_id=admin.id,
                    action="PETITION_REASSIGNED",
                    entity_type="petition",
                    entity_id=str(demo_petition.id),
                    metadata_json={
                        "reference_number": "JS-2026-000042",
                        "previous_official_name": official_a.name,
                        "new_official_name": official_b.name,
                    },
                    occurred_at=DAY_6_DT,
                ),
                AuditEvent(
                    actor_id=official_b.id,
                    action="PETITION_STATUS_UPDATED",
                    entity_type="petition",
                    entity_id=str(demo_petition.id),
                    metadata_json={
                        "reference_number": "JS-2026-000042",
                        "previous_status": PetitionStatus.ASSIGNED.value,
                        "new_status": PetitionStatus.UNDER_ENQUIRY.value,
                    },
                    occurred_at=DAY_9_DT,
                ),
            ]
        )

        # Notifications
        db.add_all(
            [
                Notification(
                    recipient_id=official_b.id,
                    title="Petition Reassigned to You: JS-2026-000042",
                    message="Land Record Correction transferred from Officer A for field survey.",
                    notification_type="petition_reassigned",
                    related_petition_id=demo_petition.id,
                    is_read=True,
                    read_at=DAY_9_DT,
                    created_at=DAY_6_DT,
                ),
                Notification(
                    recipient_id=admin.id,
                    title="JS-2026-000042 moved to Under Enquiry",
                    message="Officer B (S. Kavitha) requested a taluk survey report.",
                    notification_type="status_changed",
                    related_petition_id=demo_petition.id,
                    is_read=False,
                    created_at=DAY_9_DT,
                ),
            ]
        )

        # Ensure PetitionSequence for 2026 starts after 42
        db.add(PetitionSequence(year=2026, last_number=42))
        db.commit()
        print("Successfully seeded 7 demo users, 8 categories, and 42 fictional petitions (including JS-2026-000042).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed JANASEVA AI demonstration data.")
    parser.add_argument("--reset", action="store_true", help="Clear existing records before seeding.")
    args = parser.parse_args()
    seed_database(reset=args.reset)
