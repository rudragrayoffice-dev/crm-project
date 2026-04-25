"""
Backend tests for the Concern & Bonus CRM
"""
import os
import uuid
import pytest
import requests
from datetime import datetime, timezone

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://team-management-plus.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_USER = "admin"
ADMIN_PASS = "admin123"

# ----------- Fixtures -----------
@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"userId": ADMIN_USER, "password": ADMIN_PASS}, timeout=20)
    assert r.status_code == 200, f"Admin login failed: {r.text}"
    data = r.json()
    assert "access_token" in data and "refresh_token" in data and "user" in data
    return data

@pytest.fixture(scope="session")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token['access_token']}"}

@pytest.fixture(scope="session")
def admin_refresh(admin_token):
    return admin_token["refresh_token"]

@pytest.fixture(scope="session")
def test_team(admin_headers):
    name = f"TEST_team_{uuid.uuid4().hex[:6]}"
    r = requests.post(f"{API}/teams", json={"name": name, "description": "tdesc"}, headers=admin_headers, timeout=20)
    assert r.status_code == 200, r.text
    team = r.json()
    yield team
    requests.delete(f"{API}/teams/{team['id']}", headers=admin_headers, timeout=20)

@pytest.fixture(scope="session")
def test_staff(admin_headers, test_team):
    uid = f"TEST_staff_{uuid.uuid4().hex[:6]}"
    r = requests.post(f"{API}/staff", json={
        "userId": uid, "password": "Pass123!", "name": "Test Staff",
        "team_ids": [test_team["id"]],
        "permissions": {"addConcern": True, "updateStatus": True, "resolve": True, "addBonus": True, "viewReports": True, "export": True},
    }, headers=admin_headers, timeout=20)
    assert r.status_code == 200, r.text
    staff = r.json()
    staff["password"] = "Pass123!"
    yield staff
    requests.delete(f"{API}/staff/{staff['id']}", headers=admin_headers, timeout=20)


# ----------- Auth tests -----------
class TestAuth:
    def test_root(self):
        r = requests.get(f"{API}/", timeout=20)
        assert r.status_code == 200
        assert r.json().get("ok") is True

    def test_login_success(self, admin_token):
        u = admin_token["user"]
        assert u["userId"] == ADMIN_USER
        assert u["role"] == "super_admin"
        assert "password_hash" not in u

    def test_login_invalid(self):
        r = requests.post(f"{API}/auth/login", json={"userId": "admin", "password": "wrong"}, timeout=20)
        assert r.status_code == 401

    def test_me(self, admin_headers):
        r = requests.get(f"{API}/auth/me", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        assert r.json()["userId"] == ADMIN_USER

    def test_me_unauth(self):
        r = requests.get(f"{API}/auth/me", timeout=20)
        assert r.status_code == 401

    def test_refresh(self, admin_refresh):
        r = requests.post(f"{API}/auth/refresh", json={"refresh_token": admin_refresh}, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert "access_token" in d and "refresh_token" in d


# ----------- Teams tests -----------
class TestTeams:
    def test_create_list(self, admin_headers, test_team):
        r = requests.get(f"{API}/teams", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        ids = [t["id"] for t in r.json()]
        assert test_team["id"] in ids

    def test_update_team(self, admin_headers, test_team):
        r = requests.put(f"{API}/teams/{test_team['id']}",
                         json={"description": "updated"}, headers=admin_headers, timeout=20)
        assert r.status_code == 200
        assert r.json()["description"] == "updated"


# ----------- Staff tests -----------
class TestStaff:
    def test_staff_login(self, test_staff):
        r = requests.post(f"{API}/auth/login",
                          json={"userId": test_staff["userId"], "password": test_staff["password"]}, timeout=20)
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "staff"

    def test_staff_no_team_blocked(self, admin_headers):
        # Create staff with empty team_ids
        uid = f"TEST_noteam_{uuid.uuid4().hex[:6]}"
        rc = requests.post(f"{API}/staff", json={
            "userId": uid, "password": "Pass123!", "name": "NoTeam",
            "team_ids": [], "permissions": {"addConcern": True}
        }, headers=admin_headers, timeout=20)
        assert rc.status_code == 200
        sid = rc.json()["id"]
        try:
            r = requests.post(f"{API}/auth/login",
                              json={"userId": uid, "password": "Pass123!"}, timeout=20)
            assert r.status_code == 403
        finally:
            requests.delete(f"{API}/staff/{sid}", headers=admin_headers, timeout=20)


# ----------- Concerns -----------
class TestConcerns:
    @pytest.fixture(scope="class")
    def concern_id(self, admin_headers, test_team):
        body = {
            "userId": f"TEST_user_{uuid.uuid4().hex[:6]}",
            "withdrawTime": datetime.now(timezone.utc).isoformat(),
            "remark": "test create",
            "team_id": test_team["id"],
        }
        r = requests.post(f"{API}/concerns", json=body, headers=admin_headers, timeout=20)
        assert r.status_code == 200, r.text
        c = r.json()
        assert c["status"] == "CHECKING"
        # store body for dup check
        c["_body"] = body
        return c

    def test_duplicate_concern(self, admin_headers, concern_id):
        r = requests.post(f"{API}/concerns", json=concern_id["_body"], headers=admin_headers, timeout=20)
        assert r.status_code == 400

    def test_status_update_requires_remark(self, admin_headers, concern_id):
        r = requests.put(f"{API}/concerns/{concern_id['id']}/status",
                         json={"status": "PENDING", "remark": ""}, headers=admin_headers, timeout=20)
        assert r.status_code == 400

    def test_status_update(self, admin_headers, concern_id):
        r = requests.put(f"{API}/concerns/{concern_id['id']}/status",
                         json={"status": "PENDING", "remark": "moving"}, headers=admin_headers, timeout=20)
        assert r.status_code == 200
        assert r.json()["status"] == "PENDING"

    def test_resolve_requires_perm(self, test_staff, concern_id):
        # Staff has resolve in our test_staff
        rl = requests.post(f"{API}/auth/login",
                           json={"userId": test_staff["userId"], "password": test_staff["password"]}, timeout=20)
        token = rl.json()["access_token"]
        r = requests.put(f"{API}/concerns/{concern_id['id']}/status",
                         json={"status": "RESOLVED", "remark": "done"},
                         headers={"Authorization": f"Bearer {token}"}, timeout=20)
        assert r.status_code == 200
        assert r.json()["status"] == "RESOLVED"

    def test_concern_stats(self, admin_headers):
        r = requests.get(f"{API}/concerns/stats", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        keys = set(r.json().keys())
        for s in ["CHECKING", "PENDING", "SUCCESS", "REFUNDED", "SOLVED", "RESOLVED", "TOTAL"]:
            assert s in keys


# ----------- Bonuses -----------
class TestBonuses:
    def test_create_welcome_bonus_and_dup(self, admin_headers, test_team):
        uid = f"TEST_bonus_{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{API}/bonuses", json={
            "userId": uid, "depositAmount": 1000, "bonusType": "WELCOME", "team_id": test_team["id"]
        }, headers=admin_headers, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["bonusAmount"] == 100.0
        assert d["status"] == "PENDING"
        # daily duplicate
        r2 = requests.post(f"{API}/bonuses", json={
            "userId": uid, "depositAmount": 500, "bonusType": "DAY_DEPOSIT", "team_id": test_team["id"]
        }, headers=admin_headers, timeout=20)
        assert r2.status_code == 400

        # Mark DONE
        rd = requests.put(f"{API}/bonuses/{d['id']}/status", json={"status": "DONE"},
                          headers=admin_headers, timeout=20)
        assert rd.status_code == 200
        assert rd.json()["status"] == "DONE"

    def test_create_day_deposit_bonus(self, admin_headers, test_team):
        uid = f"TEST_dd_{uuid.uuid4().hex[:6]}"
        r = requests.post(f"{API}/bonuses", json={
            "userId": uid, "depositAmount": 2000, "bonusType": "DAY_DEPOSIT", "team_id": test_team["id"]
        }, headers=admin_headers, timeout=20)
        assert r.status_code == 200
        assert r.json()["bonusAmount"] == 100.0  # 5%

    def test_bonus_stats(self, admin_headers):
        r = requests.get(f"{API}/bonuses/stats", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ("PENDING", "DONE", "CANCEL", "TOTAL", "amounts"):
            assert k in d


# ----------- Analytics, Notifications, Audit, Search, Export -----------
class TestMisc:
    def test_analytics_overview(self, admin_headers):
        r = requests.get(f"{API}/analytics/overview", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert "concerns" in d and "bonus" in d and "trend" in d

    def test_analytics_today(self, admin_headers):
        r = requests.get(f"{API}/analytics/today", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ("concerns_today", "resolved_today", "bonuses_today", "bonus_users_today", "bonus_amount_today", "bonus_list"):
            assert k in d

    def test_notifications_list(self, admin_headers):
        r = requests.get(f"{API}/notifications", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        if items:
            assert "is_read" in items[0]

    def test_unread_count(self, admin_headers):
        r = requests.get(f"{API}/notifications/unread_count", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        assert "count" in r.json()

    def test_read_all(self, admin_headers):
        r = requests.post(f"{API}/notifications/read_all", headers=admin_headers, timeout=20)
        assert r.status_code == 200

    def test_audit_admin(self, admin_headers):
        r = requests.get(f"{API}/audit", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_search(self, admin_headers):
        r = requests.get(f"{API}/search?q=TEST", headers=admin_headers, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert "concerns" in d and "bonuses" in d

    def test_export_csv(self, admin_headers):
        r = requests.get(f"{API}/export/concerns?fmt=csv", headers=admin_headers, timeout=30)
        assert r.status_code == 200
        assert "text/csv" in r.headers.get("content-type", "")
        assert b"id,userId" in r.content[:200]

    def test_export_xlsx(self, admin_headers):
        r = requests.get(f"{API}/export/bonuses?fmt=xlsx", headers=admin_headers, timeout=30)
        assert r.status_code == 200
        ct = r.headers.get("content-type", "")
        assert "spreadsheetml" in ct or "officedocument" in ct
        assert r.content[:2] == b"PK"  # zip header for xlsx


# ----------- Team-scoped access -----------
class TestTeamScope:
    def test_staff_only_sees_own_team(self, admin_headers, test_staff, test_team):
        # Create another team and concern in it
        r = requests.post(f"{API}/teams", json={"name": f"TEST_t2_{uuid.uuid4().hex[:6]}"},
                          headers=admin_headers, timeout=20)
        team2 = r.json()
        try:
            uid = f"TEST_otheruser_{uuid.uuid4().hex[:6]}"
            requests.post(f"{API}/concerns", json={
                "userId": uid,
                "withdrawTime": datetime.now(timezone.utc).isoformat(),
                "remark": "other",
                "team_id": team2["id"],
            }, headers=admin_headers, timeout=20)
            # Staff login
            tok = requests.post(f"{API}/auth/login",
                                json={"userId": test_staff["userId"], "password": test_staff["password"]},
                                timeout=20).json()["access_token"]
            r2 = requests.get(f"{API}/concerns?search={uid}",
                              headers={"Authorization": f"Bearer {tok}"}, timeout=20)
            assert r2.status_code == 200
            assert all(c["team_id"] != team2["id"] for c in r2.json())
            # Direct request on team2 should be 403
            r3 = requests.get(f"{API}/concerns?team_id={team2['id']}",
                              headers={"Authorization": f"Bearer {tok}"}, timeout=20)
            assert r3.status_code == 403
        finally:
            requests.delete(f"{API}/teams/{team2['id']}", headers=admin_headers, timeout=20)
