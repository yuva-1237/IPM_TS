import sys
from pathlib import Path

from tests.conftest import auth_headers, login_as

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from scripts.seed_demo import DEMO_PASSWORD, seed_database  # noqa: E402


def test_demo_seed_reproduces_js_2026_000042_day_9_scenario(client):
    seed_database(reset=True)

    admin_tok = login_as(client, "admin@janaseva.demo", DEMO_PASSWORD)["access_token"]
    search_resp = client.get(
        "/api/v1/petitions?search=JS-2026-000042",
        headers=auth_headers(admin_tok),
    )
    assert search_resp.status_code == 200
    data = search_resp.json()
    assert data["total"] == 1
    item = data["items"][0]

    assert item["reference_number"] == "JS-2026-000042"
    assert item["subject"] == "Land Record Correction"
    assert item["status"] == "Under Enquiry"
    assert "Officer B" in item["assigned_official_name"]
    assert item["pending_days"] == 8

    # Check assignments & timeline history
    assignments = client.get(
        f"/api/v1/petitions/{item['id']}/assignments",
        headers=auth_headers(admin_tok),
    ).json()
    assert len(assignments) == 2
    assert any("Officer A" in a["official_name"] and a["ended_at"] is not None for a in assignments)
    assert any("Officer B" in a["official_name"] and a["ended_at"] is None for a in assignments)

    history = client.get(
        f"/api/v1/petitions/{item['id']}/history",
        headers=auth_headers(admin_tok),
    ).json()
    assert len(history) == 4
    assert "survey report" in history[-1]["remarks"].lower()

    dash = client.get("/api/v1/dashboard/summary", headers=auth_headers(admin_tok)).json()
    assert dash["total_petitions"] == 42
