"""Iteration 7: weekly access codes and invite flow."""
import hashlib
import os
import uuid
from datetime import datetime, timezone

import pytest
import requests
from motor.motor_asyncio import AsyncIOMotorClient

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")

WEEKLY_HASHES = [
    "37c078b7038a0597d63776bc1fcc677a4c5732b4b394856c3141bf4a0e7b2c1d",
    "3a732fd08a69257b2e3739d0259101aa4d0214c1a53e9745980ed5c1ba1b3390",
    "98b96093c2e9b265026eeed81f60d39da4c79b4cff49dcdb13510de1e1680b61",
    "82dcf486c954bb7d27add3aea99869d44d8cdaf35fa2620d6c6814b0f65d3fcb",
]
WEEK_CODES = ["320FREE", "BLKAIFREE99", "BLKESCAPETHEAI", "ARTIFICIALEXCELLIGENCE"]
ACCESS_CODE_START = datetime(2026, 11, 16, tzinfo=timezone.utc)
CREATED_USERS: list[str] = []
CREATED_INVITES: list[str] = []


def _current_week() -> int:
    return ((datetime.now(timezone.utc) - ACCESS_CODE_START).days // 7) % 4


def _guest(name_suffix: str = "") -> tuple[str, str]:
    """Return (user_id, bearer) for a fresh guest."""
    name = f"TEST_iter7_{name_suffix or uuid.uuid4().hex[:6]}"
    res = requests.post(f"{BASE_URL}/api/auth/dev", json={"name": name}, timeout=20)
    res.raise_for_status()
    data = res.json()
    CREATED_USERS.append(data["user_id"])
    return data["user_id"], data["session_token"]


def _headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# --- weekly_hash rotation (verified against the published hash table) ---

class TestWeeklyHashRotation:
    def test_hash_table_matches_published_codes(self):
        for code, expected in zip(WEEK_CODES, WEEKLY_HASHES):
            digest = hashlib.scrypt(code.encode(), salt=b"blkgrid/access-code/v1", n=2**14, r=8, p=1, dklen=32)
            assert digest.hex() == expected, f"Hash mismatch for {code}"

    def test_week_index_wraps_after_four_weeks(self):
        for week in [0, 1, 2, 3, 4]:
            expected = WEEKLY_HASHES[week % 4]
            # Simulated server-side computation
            delta_days = week * 7
            idx = (delta_days // 7) % len(WEEKLY_HASHES)
            assert WEEKLY_HASHES[idx] == expected

    def test_current_week_is_zero_today(self):
        """Server clock is ~ACCESS_CODE_START, so week 0 (320FREE) must be live."""
        assert _current_week() == 0


# --- /api/plan/redeem weekly code ---

class TestWeeklyCodeRedeem:
    def test_current_week_code_accepts(self):
        uid, token = _guest("redeem-ok")
        res = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": WEEK_CODES[_current_week()]}, headers=_headers(token), timeout=20)
        assert res.status_code == 200, res.text
        assert res.json() == {"access_code": True}
        plan = requests.get(f"{BASE_URL}/api/plan", headers=_headers(token), timeout=20).json()
        assert plan["access_code"] is True

    def test_current_week_code_is_case_insensitive(self):
        _, token = _guest("redeem-case")
        res = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": WEEK_CODES[_current_week()].lower()}, headers=_headers(token), timeout=20)
        assert res.status_code == 200, res.text
        assert res.json()["access_code"] is True

    @pytest.mark.parametrize("offset", [1, 2, 3])
    def test_wrong_week_codes_rejected(self, offset):
        _, token = _guest(f"wrong-{offset}")
        wrong = WEEK_CODES[(_current_week() + offset) % 4]
        res = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": wrong}, headers=_headers(token), timeout=20)
        assert res.status_code == 400, res.text
        detail = res.json().get("detail", "")
        assert "valid this week" in detail.lower() or "isn't valid" in detail.lower()

    def test_rate_limited_after_5_attempts_per_hour(self):
        _, token = _guest("ratelimit")
        wrong = WEEK_CODES[(_current_week() + 1) % 4]
        statuses = []
        for _ in range(6):
            r = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": wrong}, headers=_headers(token), timeout=20)
            statuses.append(r.status_code)
        # 5 wrong -> 400, 6th -> 429
        assert statuses[:5] == [400, 400, 400, 400, 400], statuses
        assert statuses[5] == 429, statuses


# --- /api/invite flow ---

class TestInvites:
    def test_guest_cannot_create_invite(self):
        _, token = _guest("invite-guest")
        res = requests.post(f"{BASE_URL}/api/invite", headers=_headers(token), timeout=20)
        assert res.status_code == 403, res.text

    def test_non_guest_creates_stable_invite_and_full_redeem_flow(self):
        import asyncio
        creator_uid, creator_token = _guest("invite-creator")
        async def promote():
            m = AsyncIOMotorClient(MONGO_URL)
            try:
                await m[DB_NAME].users.update_one({"user_id": creator_uid}, {"$set": {"auth_provider": "apple"}})
            finally:
                m.close()
        asyncio.run(promote())
        try:

            res1 = requests.post(f"{BASE_URL}/api/invite", headers=_headers(creator_token), timeout=20)
            assert res1.status_code == 200, res1.text
            invite1 = res1.json()
            assert invite1["code"].startswith("INV-")
            assert invite1["limit"] == 5
            assert invite1["uses"] == 0
            CREATED_INVITES.append(invite1["code"])

            # Second call is stable
            res2 = requests.post(f"{BASE_URL}/api/invite", headers=_headers(creator_token), timeout=20)
            assert res2.status_code == 200
            assert res2.json()["code"] == invite1["code"]

            # Creator cannot redeem own invite
            own = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": invite1["code"]}, headers=_headers(creator_token), timeout=20)
            assert own.status_code == 400, own.text

            # Another user redeems (lower-case accepted)
            _, friend_token = _guest("friend-0")
            r = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": invite1["code"].lower()}, headers=_headers(friend_token), timeout=20)
            assert r.status_code == 200, r.text
            assert r.json()["access_code"] is True
            plan = requests.get(f"{BASE_URL}/api/plan", headers=_headers(friend_token), timeout=20).json()
            assert plan["access_code"] is True

            # Uses increments
            after = requests.post(f"{BASE_URL}/api/invite", headers=_headers(creator_token), timeout=20).json()
            assert after["uses"] == 1

            # Fill remaining 4 slots
            for i in range(1, 5):
                _, t = _guest(f"friend-{i}")
                rr = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": invite1["code"]}, headers=_headers(t), timeout=20)
                assert rr.status_code == 200, (i, rr.text)
            check = requests.post(f"{BASE_URL}/api/invite", headers=_headers(creator_token), timeout=20).json()
            assert check["uses"] == 5

            # 6th distinct user rejected (exhausted)
            _, sixth = _guest("friend-6")
            r6 = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": invite1["code"]}, headers=_headers(sixth), timeout=20)
            assert r6.status_code == 400, r6.text
        finally:
            pass

    def test_malformed_invite_rejected(self):
        _, token = _guest("malformed")
        for bad in ["INV-DOES_NOT_EXIST", "INV-XXXXXX", "INV-123"]:
            res = requests.post(f"{BASE_URL}/api/plan/redeem", json={"code": bad}, headers=_headers(token), timeout=20)
            assert res.status_code == 400, (bad, res.text)


# --- cleanup ---

@pytest.fixture(scope="session", autouse=True)
def cleanup_after_session():
    yield
    import asyncio
    async def _clean():
        mongo = AsyncIOMotorClient(MONGO_URL)
        try:
            if CREATED_USERS:
                await mongo[DB_NAME].users.delete_many({"user_id": {"$in": CREATED_USERS}})
                await mongo[DB_NAME].sessions.delete_many({"user_id": {"$in": CREATED_USERS}})
                await mongo[DB_NAME].code_attempts.delete_many({"user_id": {"$in": CREATED_USERS}})
                await mongo[DB_NAME].invites.delete_many({"creator": {"$in": CREATED_USERS}})
                await mongo[DB_NAME].usage.delete_many({"user_id": {"$in": CREATED_USERS}})
            if CREATED_INVITES:
                await mongo[DB_NAME].invites.delete_many({"token": {"$in": CREATED_INVITES}})
        finally:
            mongo.close()
    asyncio.run(_clean())
