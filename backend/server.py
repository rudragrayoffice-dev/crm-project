from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import io
import uuid
import jwt
import bcrypt
import logging
import asyncio
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict, Any

from fastapi import FastAPI, APIRouter, Request, Response, HTTPException, Depends, Query
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, ConfigDict
import openpyxl
import csv

# ----------------------------- DB SETUP -----------------------------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_ALGORITHM = "HS256"
ACCESS_TTL_MIN = 60 * 24 * 7  # 7 days = "no auto logout" feel
REFRESH_TTL_DAYS = 30

# ----------------------------- MODELS -----------------------------
class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    user: Dict[str, Any]

class LoginRequest(BaseModel):
    userId: str
    password: str

class RefreshRequest(BaseModel):
    refresh_token: str

class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None

class TeamCreate(BaseModel):
    name: str
    description: Optional[str] = ""

class TeamUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None

class StaffPermissions(BaseModel):
    addConcern: bool = True
    updateStatus: bool = True
    resolve: bool = False
    addBonus: bool = True
    viewReports: bool = True
    export: bool = False

class StaffCreate(BaseModel):
    userId: str
    password: str
    name: str
    team_ids: List[str] = []
    permissions: StaffPermissions = Field(default_factory=StaffPermissions)

class StaffUpdate(BaseModel):
    name: Optional[str] = None
    password: Optional[str] = None
    team_ids: Optional[List[str]] = None
    permissions: Optional[StaffPermissions] = None

class ConcernCreate(BaseModel):
    userId: str
    withdrawTime: datetime
    remark: Optional[str] = ""
    team_id: str

class ConcernStatusUpdate(BaseModel):
    status: str  # CHECKING|PENDING|SUCCESS|REFUNDED|SOLVED|RESOLVED
    remark: str

class BonusCreate(BaseModel):
    userId: str
    depositAmount: float
    bonusType: str  # WELCOME|DAY_DEPOSIT
    team_id: str

class BonusStatusUpdate(BaseModel):
    status: str  # DONE | CANCEL

# ----------------------------- AUTH HELPERS -----------------------------
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False

def get_jwt_secret() -> str:
    return os.environ["JWT_SECRET"]

def create_access_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TTL_MIN),
        "type": "access",
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

def create_refresh_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=REFRESH_TTL_DAYS),
        "type": "refresh",
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

def sanitize_user(u: dict) -> dict:
    if not u:
        return u
    u.pop("_id", None)
    u.pop("password_hash", None)
    return u

async def get_current_user(request: Request) -> dict:
    auth_header = request.headers.get("Authorization", "")
    token = None
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
    if not token:
        token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "super_admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

def has_perm(user: dict, perm: str) -> bool:
    if user.get("role") == "super_admin":
        return True
    return bool(user.get("permissions", {}).get(perm, False))

def can_access_team(user: dict, team_id: str) -> bool:
    if user.get("role") == "super_admin":
        return True
    return team_id in (user.get("team_ids") or [])

def user_team_filter(user: dict) -> dict:
    if user.get("role") == "super_admin":
        return {}
    return {"team_id": {"$in": user.get("team_ids") or []}}

def now_utc() -> datetime:
    return datetime.now(timezone.utc)

def iso(dt: datetime) -> str:
    if isinstance(dt, str):
        return dt
    return dt.isoformat()

def parse_dt(v):
    if v is None:
        return None
    if isinstance(v, datetime):
        return v
    if isinstance(v, str):
        try:
            return datetime.fromisoformat(v.replace("Z", "+00:00"))
        except Exception:
            return None
    return None

def serialize_doc(doc: dict) -> dict:
    if not doc:
        return doc
    doc.pop("_id", None)
    return doc

# ----------------------------- APP -----------------------------
app = FastAPI(title="Concern & Bonus CRM")
api = APIRouter(prefix="/api")

# ----------------------------- STARTUP -----------------------------
@app.on_event("startup")
async def startup_event():
    # Indexes
    await db.users.create_index("userId", unique=True)
    await db.users.create_index("id", unique=True)
    await db.teams.create_index("id", unique=True)
    await db.concerns.create_index("id", unique=True)
    await db.concerns.create_index([("userId", 1), ("withdrawTime", 1)], unique=True)
    await db.bonuses.create_index("id", unique=True)
    await db.bonuses.create_index([("userId", 1), ("date_key", 1)], unique=True)
    await db.notifications.create_index("id", unique=True)
    await db.audit_logs.create_index("id", unique=True)

    # Seed admin
    admin_user_id = os.environ.get("ADMIN_USER_ID", "admin")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    admin_name = os.environ.get("ADMIN_NAME", "Super Admin")
    existing = await db.users.find_one({"userId": admin_user_id})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "userId": admin_user_id,
            "password_hash": hash_password(admin_password),
            "name": admin_name,
            "role": "super_admin",
            "team_ids": [],
            "permissions": {
                "addConcern": True, "updateStatus": True, "resolve": True,
                "addBonus": True, "viewReports": True, "export": True,
            },
            "active": True,
            "created_at": iso(now_utc()),
        })
        logging.info("Seeded super admin")
    elif not verify_password(admin_password, existing.get("password_hash", "")):
        await db.users.update_one(
            {"userId": admin_user_id},
            {"$set": {"password_hash": hash_password(admin_password)}}
        )

@app.on_event("shutdown")
async def shutdown_event():
    client.close()

# ----------------------------- AUDIT -----------------------------
async def audit(entity_type: str, entity_id: str, action: str, by: dict, details: dict = None):
    await db.audit_logs.insert_one({
        "id": str(uuid.uuid4()),
        "entity_type": entity_type,
        "entity_id": entity_id,
        "action": action,
        "by_user_id": by.get("id"),
        "by_user_name": by.get("name"),
        "by_userId": by.get("userId"),
        "details": details or {},
        "at": iso(now_utc()),
    })

# ----------------------------- NOTIFICATIONS -----------------------------
async def push_notification(team_id: Optional[str], title: str, message: str, kind: str, ref_id: str = ""):
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()),
        "team_id": team_id,
        "title": title,
        "message": message,
        "kind": kind,
        "ref_id": ref_id,
        "read_by": [],
        "created_at": iso(now_utc()),
    })

# ----------------------------- AUTH ENDPOINTS -----------------------------
@api.post("/auth/login")
async def login(body: LoginRequest):
    user = await db.users.find_one({"userId": body.userId})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid userId or password")
    if not user.get("active", True):
        raise HTTPException(status_code=403, detail="Account disabled")
    if user.get("role") == "staff" and not (user.get("team_ids") or []):
        raise HTTPException(status_code=403, detail="No teams assigned. Contact admin.")
    access = create_access_token(user["id"], user["role"])
    refresh = create_refresh_token(user["id"])
    return {
        "access_token": access,
        "refresh_token": refresh,
        "user": sanitize_user(dict(user)),
    }

@api.post("/auth/refresh")
async def refresh_token(body: RefreshRequest):
    try:
        payload = jwt.decode(body.refresh_token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid token")
        # Blacklist check
        if await db.token_blacklist.find_one({"token": body.refresh_token}):
            raise HTTPException(status_code=401, detail="Refresh token revoked")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        access = create_access_token(user["id"], user["role"])
        refresh = create_refresh_token(user["id"])
        return {"access_token": access, "refresh_token": refresh, "user": user}
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Refresh token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user

@api.post("/auth/logout")
async def logout(body: LogoutRequest):
    if body.refresh_token:
        try:
            payload = jwt.decode(body.refresh_token, get_jwt_secret(), algorithms=[JWT_ALGORITHM], options={"verify_exp": False})
            exp_ts = payload.get("exp")
            expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc) if exp_ts else (now_utc() + timedelta(days=REFRESH_TTL_DAYS))
            await db.token_blacklist.update_one(
                {"token": body.refresh_token},
                {"$set": {"token": body.refresh_token, "expires_at": expires_at, "revoked_at": iso(now_utc())}},
                upsert=True,
            )
        except jwt.InvalidTokenError:
            pass
    return {"ok": True}

# ----------------------------- TEAMS (admin only) -----------------------------
@api.get("/teams")
async def list_teams(user: dict = Depends(get_current_user)):
    teams = await db.teams.find({}, {"_id": 0}).to_list(1000)
    if user.get("role") != "super_admin":
        ids = set(user.get("team_ids") or [])
        teams = [t for t in teams if t["id"] in ids]
    return teams

@api.post("/teams")
async def create_team(body: TeamCreate, user: dict = Depends(require_admin)):
    team = {
        "id": str(uuid.uuid4()),
        "name": body.name,
        "description": body.description or "",
        "created_at": iso(now_utc()),
    }
    await db.teams.insert_one(team)
    await audit("team", team["id"], "create", user, {"name": body.name})
    return serialize_doc(team)

@api.put("/teams/{team_id}")
async def update_team(team_id: str, body: TeamUpdate, user: dict = Depends(require_admin)):
    update = {k: v for k, v in body.model_dump().items() if v is not None}
    if not update:
        raise HTTPException(status_code=400, detail="No changes provided")
    res = await db.teams.update_one({"id": team_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Team not found")
    await audit("team", team_id, "update", user, update)
    team = await db.teams.find_one({"id": team_id}, {"_id": 0})
    return team

@api.delete("/teams/{team_id}")
async def delete_team(team_id: str, user: dict = Depends(require_admin)):
    await db.teams.delete_one({"id": team_id})
    await db.users.update_many({}, {"$pull": {"team_ids": team_id}})
    await audit("team", team_id, "delete", user)
    return {"ok": True}

# ----------------------------- STAFF / USERS -----------------------------
@api.get("/staff")
async def list_staff(user: dict = Depends(require_admin)):
    staff = await db.users.find({"role": "staff"}, {"_id": 0, "password_hash": 0}).to_list(1000)
    return staff

@api.post("/staff")
async def create_staff(body: StaffCreate, user: dict = Depends(require_admin)):
    existing = await db.users.find_one({"userId": body.userId})
    if existing:
        raise HTTPException(status_code=400, detail="userId already exists")
    new = {
        "id": str(uuid.uuid4()),
        "userId": body.userId,
        "password_hash": hash_password(body.password),
        "name": body.name,
        "role": "staff",
        "team_ids": body.team_ids,
        "permissions": body.permissions.model_dump(),
        "active": True,
        "created_at": iso(now_utc()),
    }
    await db.users.insert_one(new)
    await audit("user", new["id"], "create", user, {"userId": body.userId, "name": body.name})
    return sanitize_user(dict(new))

@api.put("/staff/{staff_id}")
async def update_staff(staff_id: str, body: StaffUpdate, user: dict = Depends(require_admin)):
    update = {}
    if body.name is not None:
        update["name"] = body.name
    if body.team_ids is not None:
        update["team_ids"] = body.team_ids
    if body.permissions is not None:
        update["permissions"] = body.permissions.model_dump()
    if body.password:
        update["password_hash"] = hash_password(body.password)
    if not update:
        raise HTTPException(status_code=400, detail="No changes")
    res = await db.users.update_one({"id": staff_id, "role": "staff"}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Staff not found")
    await audit("user", staff_id, "update", user, {k: v for k, v in update.items() if k != "password_hash"})
    s = await db.users.find_one({"id": staff_id}, {"_id": 0, "password_hash": 0})
    return s

@api.delete("/staff/{staff_id}")
async def delete_staff(staff_id: str, user: dict = Depends(require_admin)):
    await db.users.delete_one({"id": staff_id, "role": "staff"})
    await audit("user", staff_id, "delete", user)
    return {"ok": True}

# ----------------------------- CONCERNS -----------------------------
VALID_CONCERN_STATUSES = {"CHECKING", "PENDING", "SUCCESS", "REFUNDED", "SOLVED", "RESOLVED"}

@api.get("/concerns")
async def list_concerns(
    user: dict = Depends(get_current_user),
    status: Optional[str] = None,
    team_id: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 500,
):
    q: dict = {}
    q.update(user_team_filter(user))
    if team_id:
        if not can_access_team(user, team_id):
            raise HTTPException(status_code=403, detail="No access to team")
        q["team_id"] = team_id
    if status:
        q["status"] = status
    if search:
        q["$or"] = [
            {"userId": {"$regex": search, "$options": "i"}},
            {"remark": {"$regex": search, "$options": "i"}},
        ]
    items = await db.concerns.find(q, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return items

@api.post("/concerns")
async def create_concern(body: ConcernCreate, user: dict = Depends(get_current_user)):
    if not has_perm(user, "addConcern"):
        raise HTTPException(status_code=403, detail="Permission denied")
    if not can_access_team(user, body.team_id):
        raise HTTPException(status_code=403, detail="No access to team")
    # Duplicate check: userId + withdrawTime
    wt_iso = iso(body.withdrawTime)
    dup = await db.concerns.find_one({"userId": body.userId, "withdrawTime": wt_iso})
    if dup:
        raise HTTPException(status_code=400, detail="Already registered (userId + withdrawTime)")
    doc = {
        "id": str(uuid.uuid4()),
        "userId": body.userId,
        "withdrawTime": wt_iso,
        "remark": body.remark or "",
        "team_id": body.team_id,
        "status": "CHECKING",
        "status_history": [{
            "status": "CHECKING",
            "remark": body.remark or "Created",
            "by_id": user["id"],
            "by_name": user.get("name"),
            "at": iso(now_utc()),
        }],
        "created_by_id": user["id"],
        "created_by_name": user.get("name"),
        "updated_by_id": user["id"],
        "resolved_by_id": None,
        "resolved_at": None,
        "created_at": iso(now_utc()),
        "updated_at": iso(now_utc()),
    }
    await db.concerns.insert_one(doc)
    await audit("concern", doc["id"], "create", user, {"userId": body.userId})
    await push_notification(body.team_id, "New Concern", f"{body.userId} added by {user.get('name')}", "concern_new", doc["id"])
    return serialize_doc(doc)

@api.put("/concerns/{concern_id}/status")
async def update_concern_status(concern_id: str, body: ConcernStatusUpdate, user: dict = Depends(get_current_user)):
    if body.status not in VALID_CONCERN_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid status")
    if not (body.remark and body.remark.strip()):
        raise HTTPException(status_code=400, detail="Remark is mandatory")
    concern = await db.concerns.find_one({"id": concern_id}, {"_id": 0})
    if not concern:
        raise HTTPException(status_code=404, detail="Concern not found")
    if not can_access_team(user, concern["team_id"]):
        raise HTTPException(status_code=403, detail="No access")
    is_resolve = body.status == "RESOLVED"
    if is_resolve and not has_perm(user, "resolve"):
        raise HTTPException(status_code=403, detail="No resolve permission")
    if not is_resolve and not has_perm(user, "updateStatus"):
        raise HTTPException(status_code=403, detail="No update permission")

    update = {
        "status": body.status,
        "remark": body.remark,
        "updated_by_id": user["id"],
        "updated_at": iso(now_utc()),
    }
    if is_resolve:
        update["resolved_by_id"] = user["id"]
        update["resolved_by_name"] = user.get("name")
        update["resolved_at"] = iso(now_utc())

    history_entry = {
        "status": body.status,
        "remark": body.remark,
        "by_id": user["id"],
        "by_name": user.get("name"),
        "at": iso(now_utc()),
    }
    await db.concerns.update_one(
        {"id": concern_id},
        {"$set": update, "$push": {"status_history": history_entry}},
    )
    await audit("concern", concern_id, f"status:{body.status}", user, {"remark": body.remark})
    await push_notification(concern["team_id"], "Concern Updated", f"{concern['userId']} → {body.status}", "concern_status", concern_id)
    out = await db.concerns.find_one({"id": concern_id}, {"_id": 0})
    return out

@api.get("/concerns/stats")
async def concern_stats(user: dict = Depends(get_current_user)):
    base = user_team_filter(user)
    statuses = ["CHECKING", "PENDING", "SUCCESS", "REFUNDED", "SOLVED", "RESOLVED"]
    counts = {}
    for s in statuses:
        counts[s] = await db.concerns.count_documents({**base, "status": s})
    counts["TOTAL"] = await db.concerns.count_documents(base)
    return counts

# ----------------------------- BONUSES -----------------------------
VALID_BONUS_TYPES = {"WELCOME", "DAY_DEPOSIT"}
VALID_BONUS_STATUSES = {"PENDING", "DONE", "CANCEL"}

def bonus_amount(deposit: float, kind: str) -> float:
    if kind == "WELCOME":
        return round(deposit * 0.10, 2)
    if kind == "DAY_DEPOSIT":
        return round(deposit * 0.05, 2)
    return 0.0

def today_key():
    return now_utc().strftime("%Y-%m-%d")

@api.get("/bonuses")
async def list_bonuses(
    user: dict = Depends(get_current_user),
    status: Optional[str] = None,
    team_id: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 500,
):
    q: dict = {}
    q.update(user_team_filter(user))
    if team_id:
        if not can_access_team(user, team_id):
            raise HTTPException(status_code=403, detail="No access")
        q["team_id"] = team_id
    if status:
        q["status"] = status
    if search:
        q["userId"] = {"$regex": search, "$options": "i"}
    items = await db.bonuses.find(q, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return items

@api.post("/bonuses")
async def create_bonus(body: BonusCreate, user: dict = Depends(get_current_user)):
    if not has_perm(user, "addBonus"):
        raise HTTPException(status_code=403, detail="Permission denied")
    if not can_access_team(user, body.team_id):
        raise HTTPException(status_code=403, detail="No access to team")
    if body.bonusType not in VALID_BONUS_TYPES:
        raise HTTPException(status_code=400, detail="Invalid bonus type")
    if body.depositAmount <= 0:
        raise HTTPException(status_code=400, detail="Deposit must be > 0")
    dk = today_key()
    dup = await db.bonuses.find_one({"userId": body.userId, "date_key": dk})
    if dup:
        raise HTTPException(status_code=400, detail="Already claimed today")
    amt = bonus_amount(body.depositAmount, body.bonusType)
    doc = {
        "id": str(uuid.uuid4()),
        "userId": body.userId,
        "depositAmount": body.depositAmount,
        "bonusType": body.bonusType,
        "bonusAmount": amt,
        "team_id": body.team_id,
        "status": "PENDING",
        "date_key": dk,
        "created_by_id": user["id"],
        "created_by_name": user.get("name"),
        "updated_by_id": user["id"],
        "completed_at": None,
        "created_at": iso(now_utc()),
        "updated_at": iso(now_utc()),
    }
    await db.bonuses.insert_one(doc)
    await audit("bonus", doc["id"], "create", user, {"userId": body.userId, "amount": amt})
    await push_notification(body.team_id, "New Bonus", f"{body.userId} +{amt} ({body.bonusType})", "bonus_new", doc["id"])
    return serialize_doc(doc)

@api.put("/bonuses/{bonus_id}/status")
async def update_bonus_status(bonus_id: str, body: BonusStatusUpdate, user: dict = Depends(get_current_user)):
    if body.status not in {"DONE", "CANCEL"}:
        raise HTTPException(status_code=400, detail="Invalid status")
    bonus = await db.bonuses.find_one({"id": bonus_id}, {"_id": 0})
    if not bonus:
        raise HTTPException(status_code=404, detail="Bonus not found")
    if not can_access_team(user, bonus["team_id"]):
        raise HTTPException(status_code=403, detail="No access")
    if not has_perm(user, "addBonus") and not has_perm(user, "updateStatus"):
        raise HTTPException(status_code=403, detail="Permission denied")
    update = {
        "status": body.status,
        "updated_by_id": user["id"],
        "updated_at": iso(now_utc()),
        "completed_at": iso(now_utc()),
    }
    await db.bonuses.update_one({"id": bonus_id}, {"$set": update})
    await audit("bonus", bonus_id, f"status:{body.status}", user)
    await push_notification(bonus["team_id"], "Bonus Updated", f"{bonus['userId']} → {body.status}", "bonus_status", bonus_id)
    out = await db.bonuses.find_one({"id": bonus_id}, {"_id": 0})
    return out

@api.get("/bonuses/stats")
async def bonus_stats(user: dict = Depends(get_current_user)):
    base = user_team_filter(user)
    statuses = ["PENDING", "DONE", "CANCEL"]
    counts = {}
    for s in statuses:
        counts[s] = await db.bonuses.count_documents({**base, "status": s})
    counts["TOTAL"] = await db.bonuses.count_documents(base)
    # Aggregate amounts
    pipeline = [
        {"$match": base},
        {"$group": {"_id": "$status", "amount": {"$sum": "$bonusAmount"}, "count": {"$sum": 1}}},
    ]
    amounts = {"PENDING": 0, "DONE": 0, "CANCEL": 0}
    async for row in db.bonuses.aggregate(pipeline):
        amounts[row["_id"]] = round(row["amount"], 2)
    counts["amounts"] = amounts
    return counts

# ----------------------------- ANALYTICS -----------------------------
@api.get("/analytics/overview")
async def analytics_overview(
    user: dict = Depends(get_current_user),
    days: int = 7,
    team_id: Optional[str] = None,
):
    if not has_perm(user, "viewReports"):
        raise HTTPException(status_code=403, detail="No permission")
    base = user_team_filter(user)
    if team_id:
        if not can_access_team(user, team_id):
            raise HTTPException(status_code=403, detail="No access")
        base["team_id"] = team_id

    # Concern counts
    statuses = ["CHECKING", "PENDING", "SUCCESS", "REFUNDED", "SOLVED", "RESOLVED"]
    concern_counts = {}
    for s in statuses:
        concern_counts[s] = await db.concerns.count_documents({**base, "status": s})
    concern_counts["TOTAL"] = await db.concerns.count_documents(base)

    # Avg delay (resolved only)
    resolved = await db.concerns.find({**base, "status": "RESOLVED"}, {"_id": 0}).to_list(2000)
    delays = []
    for c in resolved:
        wt = parse_dt(c.get("withdrawTime"))
        rt = parse_dt(c.get("resolved_at"))
        if wt and rt:
            delays.append((rt - wt).total_seconds() / 60.0)
    avg_delay_min = round(sum(delays) / len(delays), 2) if delays else 0

    # Bonus stats
    bonus_total = await db.bonuses.count_documents(base)
    bonus_done = await db.bonuses.count_documents({**base, "status": "DONE"})
    bonus_cancel = await db.bonuses.count_documents({**base, "status": "CANCEL"})
    bonus_pending = await db.bonuses.count_documents({**base, "status": "PENDING"})
    pipeline = [
        {"$match": base},
        {"$group": {"_id": None, "amount": {"$sum": "$bonusAmount"}, "deposit": {"$sum": "$depositAmount"}}},
    ]
    bonus_amount_total = 0
    deposit_total = 0
    async for row in db.bonuses.aggregate(pipeline):
        bonus_amount_total = round(row.get("amount", 0), 2)
        deposit_total = round(row.get("deposit", 0), 2)

    # Trend (concerns by day)
    trend = []
    for i in range(days - 1, -1, -1):
        day = (now_utc() - timedelta(days=i)).date()
        start = datetime.combine(day, datetime.min.time(), tzinfo=timezone.utc)
        end = start + timedelta(days=1)
        c_count = await db.concerns.count_documents({
            **base,
            "created_at": {"$gte": iso(start), "$lt": iso(end)},
        })
        b_count = await db.bonuses.count_documents({
            **base,
            "created_at": {"$gte": iso(start), "$lt": iso(end)},
        })
        trend.append({"date": day.isoformat(), "concerns": c_count, "bonuses": b_count})

    return {
        "concerns": concern_counts,
        "avg_delay_min": avg_delay_min,
        "bonus": {
            "total": bonus_total,
            "pending": bonus_pending,
            "done": bonus_done,
            "cancel": bonus_cancel,
            "amount_total": bonus_amount_total,
            "deposit_total": deposit_total,
        },
        "trend": trend,
    }

@api.get("/analytics/today")
async def analytics_today(user: dict = Depends(get_current_user)):
    base = user_team_filter(user)
    today = now_utc().date()
    start = datetime.combine(today, datetime.min.time(), tzinfo=timezone.utc)
    end = start + timedelta(days=1)
    cf = {**base, "created_at": {"$gte": iso(start), "$lt": iso(end)}}
    concerns_today = await db.concerns.count_documents(cf)
    resolved_today = await db.concerns.count_documents({**base, "resolved_at": {"$gte": iso(start), "$lt": iso(end)}})
    bonuses_today = await db.bonuses.find(cf, {"_id": 0}).to_list(2000)
    total_users = len(set(b["userId"] for b in bonuses_today))
    total_amount = round(sum(b.get("bonusAmount", 0) for b in bonuses_today), 2)
    return {
        "concerns_today": concerns_today,
        "resolved_today": resolved_today,
        "bonuses_today": len(bonuses_today),
        "bonus_users_today": total_users,
        "bonus_amount_today": total_amount,
        "bonus_list": bonuses_today,
    }

# ----------------------------- NOTIFICATIONS -----------------------------
@api.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user), limit: int = 50):
    q = {}
    if user.get("role") != "super_admin":
        q["team_id"] = {"$in": user.get("team_ids") or []}
    items = await db.notifications.find(q, {"_id": 0}).sort("created_at", -1).to_list(limit)
    for n in items:
        n["is_read"] = user["id"] in (n.get("read_by") or [])
    return items

@api.get("/notifications/unread_count")
async def unread_count(user: dict = Depends(get_current_user)):
    q = {"read_by": {"$ne": user["id"]}}
    if user.get("role") != "super_admin":
        q["team_id"] = {"$in": user.get("team_ids") or []}
    cnt = await db.notifications.count_documents(q)
    return {"count": cnt}

@api.post("/notifications/{notif_id}/read")
async def mark_read(notif_id: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one({"id": notif_id}, {"$addToSet": {"read_by": user["id"]}})
    return {"ok": True}

@api.post("/notifications/read_all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    q = {}
    if user.get("role") != "super_admin":
        q["team_id"] = {"$in": user.get("team_ids") or []}
    await db.notifications.update_many(q, {"$addToSet": {"read_by": user["id"]}})
    return {"ok": True}

# ----------------------------- AUDIT -----------------------------
@api.get("/audit")
async def list_audit(user: dict = Depends(require_admin), limit: int = 200):
    items = await db.audit_logs.find({}, {"_id": 0}).sort("at", -1).to_list(limit)
    return items

# ----------------------------- EXPORT -----------------------------
def csv_stream(rows: List[dict], headers: List[str]) -> StreamingResponse:
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=headers, extrasaction="ignore")
    w.writeheader()
    for r in rows:
        w.writerow(r)
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv")

def xlsx_stream(rows: List[dict], headers: List[str], sheet: str = "Data") -> StreamingResponse:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = sheet
    ws.append(headers)
    for r in rows:
        ws.append([r.get(h, "") for h in headers])
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )

@api.get("/export/concerns")
async def export_concerns(
    user: dict = Depends(get_current_user),
    fmt: str = Query("csv"),
    status: Optional[str] = None,
    team_id: Optional[str] = None,
    start: Optional[str] = None,
    end: Optional[str] = None,
):
    if not has_perm(user, "export"):
        raise HTTPException(status_code=403, detail="No export permission")
    q = {}
    q.update(user_team_filter(user))
    if status:
        q["status"] = status
    if team_id:
        if not can_access_team(user, team_id):
            raise HTTPException(status_code=403, detail="No access")
        q["team_id"] = team_id
    if start or end:
        rng = {}
        if start:
            rng["$gte"] = start
        if end:
            rng["$lte"] = end
        q["created_at"] = rng
    items = await db.concerns.find(q, {"_id": 0}).sort("created_at", -1).to_list(10000)
    headers = ["id", "userId", "withdrawTime", "remark", "team_id", "status",
               "created_by_name", "resolved_by_name", "created_at", "resolved_at"]
    fname = f"concerns_{datetime.now().strftime('%Y%m%d_%H%M')}"
    if fmt == "xlsx":
        resp = xlsx_stream(items, headers, "Concerns")
        resp.headers["Content-Disposition"] = f"attachment; filename={fname}.xlsx"
        return resp
    resp = csv_stream(items, headers)
    resp.headers["Content-Disposition"] = f"attachment; filename={fname}.csv"
    return resp

@api.get("/export/bonuses")
async def export_bonuses(
    user: dict = Depends(get_current_user),
    fmt: str = Query("csv"),
    status: Optional[str] = None,
    team_id: Optional[str] = None,
    start: Optional[str] = None,
    end: Optional[str] = None,
):
    if not has_perm(user, "export"):
        raise HTTPException(status_code=403, detail="No export permission")
    q = {}
    q.update(user_team_filter(user))
    if status:
        q["status"] = status
    if team_id:
        if not can_access_team(user, team_id):
            raise HTTPException(status_code=403, detail="No access")
        q["team_id"] = team_id
    if start or end:
        rng = {}
        if start:
            rng["$gte"] = start
        if end:
            rng["$lte"] = end
        q["created_at"] = rng
    items = await db.bonuses.find(q, {"_id": 0}).sort("created_at", -1).to_list(10000)
    headers = ["id", "userId", "depositAmount", "bonusType", "bonusAmount", "team_id",
               "status", "created_by_name", "created_at", "completed_at"]
    fname = f"bonuses_{datetime.now().strftime('%Y%m%d_%H%M')}"
    if fmt == "xlsx":
        resp = xlsx_stream(items, headers, "Bonuses")
        resp.headers["Content-Disposition"] = f"attachment; filename={fname}.xlsx"
        return resp
    resp = csv_stream(items, headers)
    resp.headers["Content-Disposition"] = f"attachment; filename={fname}.csv"
    return resp

# ----------------------------- GLOBAL SEARCH -----------------------------
@api.get("/search")
async def global_search(
    user: dict = Depends(get_current_user),
    q: str = "",
    limit: int = 20,
):
    if not q:
        return {"concerns": [], "bonuses": []}
    base = user_team_filter(user)
    cf = {**base, "$or": [
        {"userId": {"$regex": q, "$options": "i"}},
        {"remark": {"$regex": q, "$options": "i"}},
    ]}
    bf = {**base, "userId": {"$regex": q, "$options": "i"}}
    concerns = await db.concerns.find(cf, {"_id": 0}).sort("created_at", -1).to_list(limit)
    bonuses = await db.bonuses.find(bf, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return {"concerns": concerns, "bonuses": bonuses}

# ----------------------------- HEALTH -----------------------------
@api.get("/")
async def root():
    return {"ok": True, "service": "Concern & Bonus CRM"}

# ----------------------------- MOUNT -----------------------------
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
