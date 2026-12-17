import io
from datetime import datetime, timedelta, timezone

from PIL import Image

from tests.conftest import auth_headers, login_as


def _make_png_bytes() -> bytes:
    img = Image.new("RGB", (240, 80), color=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_full_petition_assignment_reassignment_and_pending_preservation(client):
    admin_tok = login_as(client, "admin@janaseva.demo")["access_token"]
    staff_tok = login_as(client, "staff@janaseva.demo")["access_token"]
    off_a_login = login_as(client, "official.a@janaseva.demo")
    off_a_tok = off_a_login["access_token"]
    off_a_id = off_a_login["user"]["id"]
    off_b_login = login_as(client, "official.b@janaseva.demo")
    off_b_tok = off_b_login["access_token"]
    off_b_id = off_b_login["user"]["id"]

    cats = client.get("/api/v1/categories", headers=auth_headers(staff_tok)).json()
    land_cat = next(c for c in cats if c["name"] == "Land Records")

    # 1. Upload valid PNG document
    upload_resp = client.post(
        "/api/v1/documents/upload",
        headers=auth_headers(staff_tok),
        files={"file": ("scan.png", _make_png_bytes(), "image/png")},
    )
    assert upload_resp.status_code == 201, upload_resp.text
    doc_id = upload_resp.json()["id"]

    # Reject spoofed PNG (invalid magic bytes)
    bad_upload = client.post(
        "/api/v1/documents/upload",
        headers=auth_headers(staff_tok),
        files={"file": ("malicious.png", b"#!/bin/sh\nrm -rf /", "image/png")},
    )
    assert bad_upload.status_code == 422

    # 2. Register petition backdated 12 days ago (> 10 day Land Records threshold)
    reg_date = (datetime.now(timezone.utc) - timedelta(days=12)).isoformat()
    reg_resp = client.post(
        "/api/v1/petitions",
        headers=auth_headers(staff_tok),
        json={
            "petitioner_name": "Ramanathan K",
            "contact_information": "+91 98400 11223",
            "address": "45 Temple Road",
            "district": "Tiruchirappalli",
            "taluk": "Lalgudi",
            "village": "Poovalur",
            "subject": "Land Record Correction",
            "description": "Patta extent mismatch in Survey 142/3A needs correction.",
            "category_id": land_cat["id"],
            "priority": "High",
            "submission_date": reg_date,
            "document_ids": [doc_id],
            "ocr_reviewed": True,
        },
    )
    assert reg_resp.status_code == 201, reg_resp.text
    petition = reg_resp.json()
    petition_id = petition["id"]
    assert petition["reference_number"].startswith("JS-")
    assert petition["status"] == "Registered"
    assert petition["pending_days"] == 12
    assert petition["is_overdue"] is True

    # Staff cannot assign
    assert (
        client.post(
            f"/api/v1/petitions/{petition_id}/assign",
            headers=auth_headers(staff_tok),
            json={"official_id": off_a_id, "reason": "Unauthorized attempt"},
        ).status_code
        == 403
    )

    # 3. Admin assigns Officer A
    assign_resp = client.post(
        f"/api/v1/petitions/{petition_id}/assign",
        headers=auth_headers(admin_tok),
        json={"official_id": off_a_id, "reason": "Initial revenue allocation"},
    )
    assert assign_resp.status_code == 200
    assert assign_resp.json()["status"] == "Assigned"
    assert assign_resp.json()["assigned_official_id"] == off_a_id

    # Officer B cannot access petition assigned to Officer A
    assert (
        client.get(
            f"/api/v1/petitions/{petition_id}", headers=auth_headers(off_b_tok)
        ).status_code
        == 403
    )

    # 4. Admin reassigns to Officer B — pending days and registration date must remain preserved!
    reassign_resp = client.post(
        f"/api/v1/petitions/{petition_id}/reassign",
        headers=auth_headers(admin_tok),
        json={"new_official_id": off_b_id, "reason": "Transferred for field survey"},
    )
    assert reassign_resp.status_code == 200
    reassigned = reassign_resp.json()
    assert reassigned["assigned_official_id"] == off_b_id
    assert reassigned["pending_days"] == 12
    assert reassigned["registered_at"] == petition["registered_at"]

    # Assignment history preserves both records
    assign_history = client.get(
        f"/api/v1/petitions/{petition_id}/assignments", headers=auth_headers(admin_tok)
    ).json()
    assert len(assign_history) == 2
    assert any(a["official_id"] == off_a_id and a["ended_at"] is not None for a in assign_history)
    assert any(a["official_id"] == off_b_id and a["ended_at"] is None for a in assign_history)

    # Officer A can no longer access after reassignment
    assert (
        client.get(
            f"/api/v1/petitions/{petition_id}", headers=auth_headers(off_a_tok)
        ).status_code
        == 403
    )

    # 5. Officer B moves to Under Enquiry; invalid jump directly to Resolved is blocked
    bad_jump = client.patch(
        f"/api/v1/petitions/{petition_id}/status",
        headers=auth_headers(off_b_tok),
        json={"new_status": "Resolved", "remarks": "Skipping enquiry"},
    )
    assert bad_jump.status_code == 422

    enquiry = client.patch(
        f"/api/v1/petitions/{petition_id}/status",
        headers=auth_headers(off_b_tok),
        json={"new_status": "Under Enquiry", "remarks": "Requested field survey report"},
    )
    assert enquiry.status_code == 200
    assert enquiry.json()["status"] == "Under Enquiry"

    # Dashboard & reports reflect real DB state
    dash = client.get("/api/v1/dashboard/summary", headers=auth_headers(admin_tok)).json()
    assert dash["total_petitions"] == 1
    assert dash["under_enquiry_petitions"] == 1
    assert dash["overdue_petitions"] == 1

    # Search by reference retrieves petition
    search_res = client.get(
        f"/api/v1/petitions?search={petition['reference_number']}",
        headers=auth_headers(staff_tok),
    ).json()
    assert search_res["total"] == 1

    # CSV export works
    csv_resp = client.get("/api/v1/reports/export", headers=auth_headers(admin_tok))
    assert csv_resp.status_code == 200
    assert petition["reference_number"] in csv_resp.text
