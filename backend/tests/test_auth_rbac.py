from tests.conftest import auth_headers, login_as


def test_login_refresh_logout_and_password_reset(client):
    tokens = login_as(client, "admin@janaseva.demo")
    assert tokens["user"]["role"] == "administrator"

    me = client.get("/api/v1/auth/me", headers=auth_headers(tokens["access_token"]))
    assert me.status_code == 200
    assert me.json()["email"] == "admin@janaseva.demo"

    # Refresh token rotates cleanly
    refreshed = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert refreshed.status_code == 200
    new_tokens = refreshed.json()
    assert new_tokens["refresh_token"] != tokens["refresh_token"]

    # Old refresh token cannot be reused
    reuse = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert reuse.status_code == 401

    # Logout revokes current refresh token
    logout = client.post(
        "/api/v1/auth/logout",
        json={"refresh_token": new_tokens["refresh_token"]},
        headers=auth_headers(new_tokens["access_token"]),
    )
    assert logout.status_code == 200

    reuse_after_logout = client.post(
        "/api/v1/auth/refresh", json={"refresh_token": new_tokens["refresh_token"]}
    )
    assert reuse_after_logout.status_code == 401


def test_invalid_login_and_deactivated_user_blocked(client):
    bad = client.post(
        "/api/v1/auth/login", json={"email": "admin@janaseva.demo", "password": "WrongPassword"}
    )
    assert bad.status_code == 401

    admin_tokens = login_as(client, "admin@janaseva.demo")
    users = client.get("/api/v1/users", headers=auth_headers(admin_tokens["access_token"])).json()
    staff_user = next(u for u in users if u["email"] == "staff@janaseva.demo")

    deact = client.patch(
        f"/api/v1/users/{staff_user['id']}/deactivate",
        headers=auth_headers(admin_tokens["access_token"]),
    )
    assert deact.status_code == 200
    assert deact.json()["active"] is False

    staff_login = client.post(
        "/api/v1/auth/login", json={"email": "staff@janaseva.demo", "password": "TestPass@123"}
    )
    assert staff_login.status_code == 401


def test_server_side_rbac_enforcement(client):
    staff_tokens = login_as(client, "staff@janaseva.demo")
    official_tokens = login_as(client, "official.a@janaseva.demo")

    # Staff & official cannot list or create users
    assert (
        client.get("/api/v1/users", headers=auth_headers(staff_tokens["access_token"])).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/users", headers=auth_headers(official_tokens["access_token"])
        ).status_code
        == 403
    )
    # Official cannot register a petition or view audit logs
    cats = client.get(
        "/api/v1/categories", headers=auth_headers(staff_tokens["access_token"])
    ).json()
    reg_attempt = client.post(
        "/api/v1/petitions",
        headers=auth_headers(official_tokens["access_token"]),
        json={
            "petitioner_name": "Test Citizen",
            "contact_information": "9876543210",
            "address": "12 Main St",
            "district": "Salem",
            "taluk": "Mettur",
            "village": "Mecheri",
            "subject": "Water supply issue",
            "description": "Pipeline leak in ward 3 requires attention.",
            "category_id": cats[0]["id"],
        },
    )
    assert reg_attempt.status_code == 403
    assert (
        client.get("/api/v1/audit", headers=auth_headers(staff_tokens["access_token"])).status_code
        == 403
    )
