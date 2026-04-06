from fastapi import FastAPI, HTTPException, Depends, status, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr
from typing import Optional
import json
import os
import base64
import re
import time
import asyncio
import httpx
from dotenv import load_dotenv

# Per-product lock to prevent race conditions in concurrent regenerate-clip requests
_product_locks: dict[int, asyncio.Lock] = {}

def _get_product_lock(product_id: int) -> asyncio.Lock:
    if product_id not in _product_locks:
        _product_locks[product_id] = asyncio.Lock()
    return _product_locks[product_id]

# ── Auth / DB imports ──────────────────────────────────────────────
import mysql.connector
from mysql.connector import Error as MySQLError
from passlib.context import CryptContext
from jose import JWTError, jwt
from datetime import datetime, timedelta
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

load_dotenv()

# ─────────────────────────────────────────────────────────────
# AUTH CONFIG — add these to your .env file:
#   DB_HOST=localhost
#   DB_PORT=3306
#   DB_NAME=adaura
#   DB_USER=root
#   DB_PASSWORD=yourpassword
#   JWT_SECRET=change_this_to_a_random_long_string
#   JWT_EXPIRE_MINUTES=1440   (1 day)
#   GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
# ─────────────────────────────────────────────────────────────
DB_HOST          = os.getenv("DB_HOST", "localhost")
DB_PORT          = int(os.getenv("DB_PORT", "3306"))
DB_NAME          = os.getenv("DB_NAME", "adaura")
DB_USER          = os.getenv("DB_USER", "root")
DB_PASSWORD      = os.getenv("DB_PASSWORD", "")
JWT_SECRET       = os.getenv("JWT_SECRET", "adaura_secret_change_me")
JWT_ALGO         = "HS256"
JWT_EXPIRE       = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "")

pwd_ctx     = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer      = HTTPBearer()


def get_db():
    """Return a fresh MySQL connection. Caller must close it."""
    return mysql.connector.connect(
        host=DB_HOST,
        port=DB_PORT,
        database=DB_NAME,
        user=DB_USER,
        password=DB_PASSWORD,
        autocommit=True,
    )


def init_db():
    """Create the users table and add any missing columns."""
    try:
        conn = get_db()
        cur  = conn.cursor()
        cur.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id            INT AUTO_INCREMENT PRIMARY KEY,
                first_name    VARCHAR(100) NOT NULL DEFAULT '',
                last_name     VARCHAR(100) NOT NULL DEFAULT '',
                email         VARCHAR(255) NOT NULL UNIQUE,
                password_hash VARCHAR(255) DEFAULT NULL,
                contact       VARCHAR(30)  DEFAULT NULL,
                google_id     VARCHAR(255) UNIQUE DEFAULT NULL,
                picture_url   TEXT         DEFAULT NULL,
                created_at    DATETIME     DEFAULT CURRENT_TIMESTAMP
            )
        """)
        # Migrate existing tables: add new columns if they don't exist yet
        for migration in [
            "ALTER TABLE users ADD COLUMN google_id   VARCHAR(255) UNIQUE DEFAULT NULL",
            "ALTER TABLE users ADD COLUMN picture_url TEXT DEFAULT NULL",
            "ALTER TABLE users MODIFY COLUMN password_hash VARCHAR(255) DEFAULT NULL",
            "ALTER TABLE ai_products ADD COLUMN user_id INT DEFAULT NULL",
            "ALTER TABLE ai_products ADD COLUMN avatar_source_url VARCHAR(500) DEFAULT NULL",
            # Fix records that were incorrectly marked 'completed' after image generation
            "UPDATE ai_products SET status = 'image_generated' WHERE status = 'completed' AND video_scripts IS NULL",
        ]:
            try:
                cur.execute(migration)
            except MySQLError:
                pass  # Column already exists

        # ── projects ──────────────────────────────────────────────────
        cur.execute("""
            CREATE TABLE IF NOT EXISTS projects (
                id           INT AUTO_INCREMENT PRIMARY KEY,
                user_id      INT          NOT NULL,
                title        VARCHAR(255) NOT NULL DEFAULT 'Untitled Project',
                thumbnail_url TEXT        DEFAULT NULL,
                status       ENUM('draft','in_progress','completed') DEFAULT 'draft',
                current_step INT          DEFAULT 1,
                created_at   DATETIME     DEFAULT CURRENT_TIMESTAMP,
                updated_at   DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        # ── products ──────────────────────────────────────────────────
        cur.execute("""
            CREATE TABLE IF NOT EXISTS workflow_products (
                id              INT AUTO_INCREMENT PRIMARY KEY,
                project_id      INT          NOT NULL,
                name            VARCHAR(255) NOT NULL DEFAULT '',
                description     TEXT         DEFAULT NULL,
                platform        ENUM('instagram','youtube') DEFAULT 'instagram',
                target_audiences JSON        DEFAULT NULL,
                created_at      DATETIME     DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            )
        """)

        # ── product_images ────────────────────────────────────────────
        cur.execute("""
            CREATE TABLE IF NOT EXISTS product_images (
                id         INT AUTO_INCREMENT PRIMARY KEY,
                product_id INT  NOT NULL,
                image_url  TEXT NOT NULL,
                position   INT  DEFAULT 0,
                FOREIGN KEY (product_id) REFERENCES workflow_products(id) ON DELETE CASCADE
            )
        """)

        # ── avatars catalogue ─────────────────────────────────────────
        cur.execute("""
            CREATE TABLE IF NOT EXISTS avatars (
                id        INT AUTO_INCREMENT PRIMARY KEY,
                name      VARCHAR(255) NOT NULL,
                gender    ENUM('male','female') NOT NULL,
                image_url TEXT         NOT NULL,
                style     VARCHAR(100) DEFAULT NULL
            )
        """)

        # ── compositions ──────────────────────────────────────────────
        cur.execute("""
            CREATE TABLE IF NOT EXISTS compositions (
                id                    INT AUTO_INCREMENT PRIMARY KEY,
                project_id            INT  NOT NULL,
                avatar_id             INT  DEFAULT NULL,
                avatar_gender         ENUM('male','female') DEFAULT NULL,
                composed_image_url    TEXT DEFAULT NULL,
                regeneration_count    INT  DEFAULT 0,
                created_at            DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
                FOREIGN KEY (avatar_id)  REFERENCES avatars(id) ON DELETE SET NULL
            )
        """)

        # ── scripts ───────────────────────────────────────────────────
        cur.execute("""
            CREATE TABLE IF NOT EXISTS scripts (
                id             INT AUTO_INCREMENT PRIMARY KEY,
                project_id     INT          NOT NULL,
                tone           VARCHAR(100) DEFAULT NULL,
                hook_text      TEXT         DEFAULT NULL,
                hook_duration  VARCHAR(20)  DEFAULT NULL,
                hook_words     VARCHAR(50)  DEFAULT NULL,
                body_text      TEXT         DEFAULT NULL,
                body_duration  VARCHAR(20)  DEFAULT NULL,
                body_words     VARCHAR(50)  DEFAULT NULL,
                cta_text       TEXT         DEFAULT NULL,
                cta_duration   VARCHAR(20)  DEFAULT NULL,
                cta_words      VARCHAR(50)  DEFAULT NULL,
                created_at     DATETIME     DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
            )
        """)

        # ── videos ────────────────────────────────────────────────────
        cur.execute("""
            CREATE TABLE IF NOT EXISTS videos (
                id                  INT AUTO_INCREMENT PRIMARY KEY,
                project_id          INT          NOT NULL,
                script_id           INT          DEFAULT NULL,
                job_id              VARCHAR(255) DEFAULT NULL,
                status              ENUM('queued','rendering','done','failed') DEFAULT 'queued',
                render_progress     INT          DEFAULT 0,
                hook_video_url      TEXT         DEFAULT NULL,
                body_video_url      TEXT         DEFAULT NULL,
                cta_video_url       TEXT         DEFAULT NULL,
                hook_regenerated    TINYINT(1)   DEFAULT 0,
                body_regenerated    TINYINT(1)   DEFAULT 0,
                cta_regenerated     TINYINT(1)   DEFAULT 0,
                thumbnail_url       TEXT         DEFAULT NULL,
                created_at          DATETIME     DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
                FOREIGN KEY (script_id)  REFERENCES scripts(id) ON DELETE SET NULL
            )
        """)

        # ── exports ───────────────────────────────────────────────────
        cur.execute("""
            CREATE TABLE IF NOT EXISTS exports (
                id               INT AUTO_INCREMENT PRIMARY KEY,
                project_id       INT          NOT NULL,
                video_id         INT          DEFAULT NULL,
                final_video_url  TEXT         DEFAULT NULL,
                resolution       VARCHAR(50)  DEFAULT '4K Vertical',
                format           VARCHAR(50)  DEFAULT 'H.264 High',
                bitrate          VARCHAR(50)  DEFAULT '24 Mbps',
                platforms        JSON         DEFAULT NULL,
                download_count   INT          DEFAULT 0,
                exported_at      DATETIME     DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
                FOREIGN KEY (video_id)   REFERENCES videos(id) ON DELETE SET NULL
            )
        """)

        # ── ai_products (AI pipeline — replaces products.json) ────────────
        cur.execute("""
            CREATE TABLE IF NOT EXISTS ai_products (
                id                  INT AUTO_INCREMENT PRIMARY KEY,
                product_type        VARCHAR(255)  NOT NULL DEFAULT '',
                product_image       LONGTEXT      DEFAULT NULL,
                product_description TEXT          DEFAULT NULL,
                target_audience     VARCHAR(255)  DEFAULT NULL,
                platform            VARCHAR(50)   DEFAULT 'Instagram',
                avatar_gender       VARCHAR(20)   DEFAULT NULL,
                avatar_image        LONGTEXT      DEFAULT NULL,
                status              VARCHAR(50)   DEFAULT 'pending',
                generated_prompt    TEXT          DEFAULT NULL,
                image_prompt        TEXT          DEFAULT NULL,
                generated_image     LONGTEXT      DEFAULT NULL,
                video_scripts       JSON          DEFAULT NULL,
                veo3_prompts        JSON          DEFAULT NULL,
                veo_operations      JSON          DEFAULT NULL,
                veo_videos          JSON          DEFAULT NULL,
                merged_video        LONGTEXT      DEFAULT NULL,
                used_regeneration   JSON          DEFAULT NULL,
                created_at          DATETIME      DEFAULT CURRENT_TIMESTAMP,
                updated_at          DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )
        """)

        # Safe migration: add extra_product_images column if it doesn't exist yet
        cur.execute("""
            ALTER TABLE ai_products
            ADD COLUMN IF NOT EXISTS extra_product_images JSON DEFAULT NULL
        """)

        cur.close()
        conn.close()
        print("✅ MySQL connected — all workflow tables ready")
    except MySQLError as e:
        print(f"⚠️  MySQL unavailable: {e}  (auth endpoints disabled)")


def make_jwt(user_id: int, email: str) -> str:
    expiry  = datetime.utcnow() + timedelta(minutes=JWT_EXPIRE)
    payload = {"sub": str(user_id), "email": email, "exp": expiry}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def decode_jwt(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="Invalid or expired token")


def current_user_id(creds: HTTPAuthorizationCredentials = Depends(bearer)) -> int:
    payload = decode_jwt(creds.credentials)
    return int(payload["sub"])


# ── Pydantic request/response models ──────────────────────────
class RegisterRequest(BaseModel):
    first_name: str
    last_name:  str
    email:      str
    password:   str
    contact:    Optional[str] = None


class LoginRequest(BaseModel):
    email:    str
    password: str


class UpdateProfileRequest(BaseModel):
    first_name: Optional[str] = None
    last_name:  Optional[str] = None
    contact:    Optional[str] = None


class GoogleAuthRequest(BaseModel):
    credential: str   # Google ID token from the browser


app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialise DB on startup
init_db()

# ─────────────────────────────────────────────────────────────
# AUTH ENDPOINTS
# ─────────────────────────────────────────────────────────────

@app.post("/auth/register", status_code=201)
def register(req: RegisterRequest):
    if not req.email or not req.password:
        raise HTTPException(status_code=400, detail="Email and password are required")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute("SELECT id FROM users WHERE email = %s", (req.email.lower(),))
        if cur.fetchone():
            raise HTTPException(status_code=409, detail="Email already registered")
        hashed = pwd_ctx.hash(req.password)
        cur.execute(
            "INSERT INTO users (first_name, last_name, email, password_hash, contact) "
            "VALUES (%s, %s, %s, %s, %s)",
            (req.first_name, req.last_name, req.email.lower(), hashed, req.contact),
        )
        user_id = cur.lastrowid
        cur.close()
        conn.close()
        return {
            "message": "Account created successfully",
            "token": make_jwt(user_id, req.email.lower()),
            "user": {
                "id":         user_id,
                "first_name": req.first_name,
                "last_name":  req.last_name,
                "email":      req.email.lower(),
                "contact":    req.contact,
                "picture_url": None,
            },
        }
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.post("/auth/login")
def login(req: LoginRequest):
    if not req.email or not req.password:
        raise HTTPException(status_code=400, detail="Email and password are required")
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute("SELECT * FROM users WHERE email = %s", (req.email.lower(),))
        user = cur.fetchone()
        cur.close()
        conn.close()
        if not user or not pwd_ctx.verify(req.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid email or password")
        return {
            "token": make_jwt(user["id"], user["email"]),
            "user": {
                "id":          user["id"],
                "first_name":  user["first_name"],
                "last_name":   user["last_name"],
                "email":       user["email"],
                "contact":     user["contact"],
                "picture_url": user.get("picture_url"),
                "created_at":  str(user["created_at"]),
            },
        }
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.get("/auth/profile")
def get_profile(user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT id, first_name, last_name, email, contact, picture_url, created_at FROM users WHERE id = %s",
            (user_id,),
        )
        user = cur.fetchone()
        cur.close()
        conn.close()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        user["created_at"] = str(user["created_at"])
        return user
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.put("/auth/profile")
def update_profile(req: UpdateProfileRequest, user_id: int = Depends(current_user_id)):
    fields, values = [], []
    if req.first_name is not None:
        fields.append("first_name = %s"); values.append(req.first_name)
    if req.last_name is not None:
        fields.append("last_name = %s");  values.append(req.last_name)
    if req.contact is not None:
        fields.append("contact = %s");    values.append(req.contact)
    if not fields:
        raise HTTPException(status_code=400, detail="No fields to update")
    values.append(user_id)
    try:
        conn = get_db()
        cur  = conn.cursor()
        cur.execute(f"UPDATE users SET {', '.join(fields)} WHERE id = %s", values)
        cur.close()
        conn.close()
        return {"message": "Profile updated"}
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.post("/auth/google")
def google_auth(req: GoogleAuthRequest):
    """Verify a Google ID token, upsert the user, return a JWT."""
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=503, detail="Google login not configured on server")
    try:
        info = id_token.verify_oauth2_token(
            req.credential,
            google_requests.Request(),
            GOOGLE_CLIENT_ID,
        )
    except ValueError as e:
        raise HTTPException(status_code=401, detail=f"Invalid Google token: {e}")

    google_id   = info["sub"]
    email       = info.get("email", "")
    first_name  = info.get("given_name", "")
    last_name   = info.get("family_name", "")
    picture_url = info.get("picture", "")

    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)

        # Check existing user by google_id or email
        cur.execute("SELECT * FROM users WHERE google_id = %s OR email = %s", (google_id, email))
        user = cur.fetchone()

        if user:
            # Update google_id and picture in case they're missing
            cur.execute(
                "UPDATE users SET google_id = %s, picture_url = %s WHERE id = %s",
                (google_id, picture_url, user["id"]),
            )
            user_id = user["id"]
        else:
            # Create new user (no password — Google-only account)
            cur.execute(
                "INSERT INTO users (first_name, last_name, email, google_id, picture_url) "
                "VALUES (%s, %s, %s, %s, %s)",
                (first_name, last_name, email, google_id, picture_url),
            )
            user_id = cur.lastrowid

        cur.close()
        conn.close()

        return {
            "token": make_jwt(user_id, email),
            "user": {
                "id":          user_id,
                "first_name":  first_name  if not user else user["first_name"],
                "last_name":   last_name   if not user else user["last_name"],
                "email":       email,
                "picture_url": picture_url,
                "contact":     None        if not user else user.get("contact"),
            },
        }
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


class GoogleTokenRequest(BaseModel):
    """Used when frontend exchanges access_token for user info directly."""
    google_id:   str
    email:       str
    first_name:  str
    last_name:   str
    picture_url: str


@app.post("/auth/google/token")
def google_token_auth(req: GoogleTokenRequest):
    """
    Accept pre-fetched Google user info (from access_token flow on frontend).
    Upserts the user in MySQL and returns a JWT.
    """
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)

        cur.execute("SELECT * FROM users WHERE google_id = %s OR email = %s",
                    (req.google_id, req.email))
        user = cur.fetchone()

        if user:
            cur.execute(
                "UPDATE users SET google_id = %s, picture_url = %s WHERE id = %s",
                (req.google_id, req.picture_url, user["id"]),
            )
            user_id    = user["id"]
            first_name = user["first_name"]
            last_name  = user["last_name"]
        else:
            cur.execute(
                "INSERT INTO users (first_name, last_name, email, google_id, picture_url) "
                "VALUES (%s, %s, %s, %s, %s)",
                (req.first_name, req.last_name, req.email, req.google_id, req.picture_url),
            )
            user_id    = cur.lastrowid
            first_name = req.first_name
            last_name  = req.last_name

        cur.close()
        conn.close()

        return {
            "token": make_jwt(user_id, req.email),
            "user": {
                "id":          user_id,
                "first_name":  first_name,
                "last_name":   last_name,
                "email":       req.email,
                "picture_url": req.picture_url,
                "contact":     None if not user else user.get("contact"),
            },
        }
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


# products.json is no longer used — all data stored in ai_products MySQL table

# ─────────────────────────────────────────────────────────────
# DUAL API KEY SETUP — configure in your .env file only
#
#   TEXT_API_KEY  = free AI Studio key  → prompt/text generation
#   IMAGE_API_KEY = Google Cloud key    → image generation (needs billing)
#
# Why two keys?
#   Free AI Studio keys work great for text (gemini-2.5-flash).
#   Image generation via gemini-2.5-flash-preview-05-20 requires
#   a Google Cloud project with billing enabled — your $300 trial qualifies.
#
# .env file should look like:
#   TEXT_API_KEY=AIza...your_free_aistudio_key...
#   IMAGE_API_KEY=AIza...your_google_cloud_trial_key...
#
# Legacy: GEMINI_API_KEY is still accepted as a fallback for both.
# ─────────────────────────────────────────────────────────────
TEXT_API_KEY  = os.getenv("TEXT_API_KEY")  or os.getenv("GEMINI_API_KEY")
IMAGE_API_KEY = os.getenv("IMAGE_API_KEY") or os.getenv("GEMINI_API_KEY")

if not TEXT_API_KEY:
    raise ValueError(
        "\n\n❌  No API key found!\n"
        "Add these to your .env file:\n"
        "  TEXT_API_KEY=AIza...  ← free AI Studio key (https://aistudio.google.com/apikey)\n"
        "  IMAGE_API_KEY=AIza... ← Google Cloud key with billing enabled\n"
        "Legacy key also accepted: GEMINI_API_KEY=AIza...\n"
    )

if not IMAGE_API_KEY:
    raise ValueError(
        "\n\n❌  IMAGE_API_KEY not found in .env!\n"
        "Set IMAGE_API_KEY to your Google Cloud trial key (billing must be enabled).\n"
    )

print(f"✅ Text  API key loaded: ...{TEXT_API_KEY[-6:]}")
print(f"✅ Image API key loaded: ...{IMAGE_API_KEY[-6:]}")
if TEXT_API_KEY == IMAGE_API_KEY:
    print("⚠️  Both keys are the same — image generation may fail if billing isn't enabled on this key.")

# ─────────────────────────────────────────────────────────────
# Model config
#
# TEXT_MODEL  : gemini-2.5-flash              — free on AI Studio
# IMAGE_MODEL : gemini-2.5-flash-preview-05-20 — requires billing, generates images
# ─────────────────────────────────────────────────────────────
TEXT_MODEL       = "gemini-2.5-flash"
IMAGE_MODEL      = "gemini-2.5-flash-image"
GEMINI_REST_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

MAX_RETRIES  = 4
RETRY_DELAYS = [10, 20, 40, 60]


# ─────────────────────────────────────────────────────────────
# Pydantic Models
# ─────────────────────────────────────────────────────────────
class Product(BaseModel):
    id: Optional[int] = None
    product_type: str
    product_image: str
    product_description: str
    target_audience: str
    platform: str
    avatar_gender: Optional[str] = None
    avatar_image: Optional[str] = None
    status: Optional[str] = "pending"
    generated_prompt: Optional[str] = None
    image_prompt: Optional[str] = None
    generated_image: Optional[str] = None
    extra_product_images: Optional[list] = None


# ─────────────────────────────────────────────────────────────
# DB helpers — replace products.json file operations
# ─────────────────────────────────────────────────────────────
_AI_PRODUCT_JSON_COLS = {
    "video_scripts", "veo3_prompts", "veo_operations",
    "veo_videos", "used_regeneration", "extra_product_images"
}
_AI_PRODUCT_UPDATABLE = [
    "product_type", "product_image", "product_description", "target_audience",
    "platform", "avatar_gender", "avatar_image", "avatar_source_url", "status",
    "generated_prompt", "image_prompt", "generated_image",
    "video_scripts", "veo3_prompts", "veo_operations", "veo_videos",
    "merged_video", "used_regeneration", "extra_product_images",
]


def _deserialize_product(row: dict) -> dict:
    """Convert a MySQL ai_products row into a plain Python dict."""
    if not row:
        return row
    out = {}
    for k, v in row.items():
        if hasattr(v, "isoformat"):
            out[k] = v.isoformat()
        elif k in _AI_PRODUCT_JSON_COLS:
            if isinstance(v, (bytes, bytearray)):
                try:
                    out[k] = json.loads(v) if v else None
                except Exception:
                    out[k] = None
            elif isinstance(v, str):
                try:
                    out[k] = json.loads(v) if v else None
                except Exception:
                    out[k] = None
            else:
                out[k] = v
        elif isinstance(v, (bytes, bytearray)):
            out[k] = v.decode("utf-8", errors="replace")
        else:
            out[k] = v
    return out


def _get_product_by_id(product_id: int) -> Optional[dict]:
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute("SELECT * FROM ai_products WHERE id = %s", (product_id,))
        row = cur.fetchone()
        cur.close(); conn.close()
        return _deserialize_product(row) if row else None
    except MySQLError:
        return None


def _get_all_products() -> list:
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute("SELECT * FROM ai_products ORDER BY id")
        rows = cur.fetchall()
        cur.close(); conn.close()
        return [_deserialize_product(r) for r in rows]
    except MySQLError:
        return []


def _update_product_in_db(product_id: int, data: dict):
    """Persist a modified product dict back to MySQL."""
    sets, vals = [], []
    for col in _AI_PRODUCT_UPDATABLE:
        if col not in data:
            continue
        v = data[col]
        if col in _AI_PRODUCT_JSON_COLS and v is not None and not isinstance(v, str):
            v = json.dumps(v)
        sets.append(f"{col} = %s")
        vals.append(v)
    if not sets:
        return
    vals.append(product_id)
    try:
        conn = get_db()
        cur  = conn.cursor()
        cur.execute(f"UPDATE ai_products SET {', '.join(sets)} WHERE id = %s", vals)
        cur.close(); conn.close()
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


def data_url_to_parts(data_url: str):
    match = re.match(r'data:([^;]+);base64,(.+)', data_url, re.DOTALL)
    if not match:
        raise ValueError("Invalid data URL")
    return match.group(1), base64.b64decode(match.group(2))


# ─────────────────────────────────────────────────────────────
# Prompt generation — Gemini SEES both images and writes the prompt
# Uses TEXT_API_KEY (free AI Studio key, supports vision)
# ─────────────────────────────────────────────────────────────
def build_prompt_from_images(
    product: dict,
    avatar_gender: str,
    product_image_data_url: str,
    avatar_image_data_url: str
) -> str:
    """
    Sends avatar image + product image to Gemini vision.
    Gemini analyses both images and writes a smart image-generation
    prompt with correct gender-product interaction logic:

      CATEGORY A — Wearable on FEET  → seated, shoes ON, feet facing camera
      CATEGORY B — Wearable on BODY  → wearing if gender-appropriate, else holding on hanger
      CATEGORY C — Wearable ACCESSORY → wearing if appropriate, else presenting open-palm
      CATEGORY D — Non-wearable       → using/holding naturally
      Opposite gender + wearable      → HOLD / PRESENT like a brand ambassador
    """
    product_mime, product_bytes = data_url_to_parts(product_image_data_url)
    avatar_mime,  avatar_bytes  = data_url_to_parts(avatar_image_data_url)

    product_type = product.get("product_type", "product")
    product_desc = product.get("product_description", "")
    target_aud   = product.get("target_audience", "general audience")
    platform     = product.get("platform", "Instagram")

    if platform == "Instagram":
        ratio_note = "vertical 9:16 (1080x1920px)"
        ratio_px   = "1080x1920"
    else:
        ratio_note = "vertical 9:16 (1080x1920px)"
        ratio_px   = "1080x1920"

    gender_word = "female" if avatar_gender == "female" else "male"

    instruction = f"""You are a senior advertising art director creating a premium social media ad.

You have TWO reference images:
• Image 1 = PRODUCT  ({product_type})
• Image 2 = AVATAR   (a {gender_word} person — this is the model for the ad)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
STEP 1 — Classify the product from Image 1
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Decide the product category:

CATEGORY A — Wearable on FEET (shoes, sneakers, heels, sandals, boots)
CATEGORY B — Wearable on BODY (clothes, jacket, saree, suit, dress, t-shirt)
CATEGORY C — Wearable as ACCESSORY (watch, sunglasses, jewellery, hat, bag)
CATEGORY D — Non-wearable (gadget, headphones, skincare, food, drink, book, phone, etc.)

Also decide: Is this product gender-appropriate for a {gender_word}?
  Female-specific: saree, lehenga, women's dress, heels, handbag, women's jewellery
  Male-specific:   suit, sherwani, men's formal shoes, men's watch
  Unisex:          sneakers, t-shirt, sunglasses, headphones, backpack, phone

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
STEP 2 — Pick the EXACT interaction
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CAT A + gender-appropriate:
  → Avatar is SEATED on a bench, chair, or low wall.
  → Both feet clearly visible with the shoes ON and facing the camera.
  → Torso upright, arms relaxed on knees or beside body.
  → Full shoe in sharp focus — sole, upper, logo all visible.

CAT A + opposite gender:
  → Avatar stands confidently holding the shoe in ONE hand at chest/waist level.
  → Shoe faces camera so all details are clearly visible.
  → Other hand relaxed at side.

CAT B + gender-appropriate:
  → Avatar is WEARING the clothing item.
  → Standing in a relaxed model stance — weight on one leg, slight lean.
  → Full outfit visible from head to toe if possible.

CAT B + opposite gender:
  → Avatar holds the clothing item on a hanger.
  → Item faces camera, fully visible.
  → Avatar smiles naturally at camera.

CAT C + gender-appropriate:
  → Avatar is wearing the accessory naturally.
  → Pose highlights the accessory — wrist raised for watch, sunglasses on face, etc.

CAT C + opposite gender:
  → Avatar holds the accessory open-palm toward camera, like presenting a gift.

CAT D (any gender):
  → Avatar interacts naturally with the product.
  → Headphones → sitting relaxed, headphones on, eyes closed.
  → Phone/gadget → holding it naturally, screen facing camera.
  → Skincare → holding bottle near face, fresh glowing expression.
  → Food/drink → holding the product and smiling at camera.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
STEP 3 — Write the image generation prompt
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Product     : {product_type} — {product_desc}
Avatar      : {gender_word} (use the person from the reference image)
Canvas      : {ratio_note}
Audience    : {target_aud}
Brand feel  : {platform} premium lifestyle campaign

MANDATORY POSE RULES — READ CAREFULLY:
✅ The pose MUST be CALM, STILL, and CONFIDENT — like a professional model in a magazine.
✅ NO running, jogging, jumping, leaning forward, or any motion blur.
✅ NO action poses. NO dynamic movement. NO sports action shots.
✅ Think: model standing still in a studio, or seated elegantly on a bench.
✅ The avatar looks directly at the camera with a natural, relaxed expression.
✅ Full body OR half body shot depending on product — always show the product fully.

PRODUCT VISIBILITY RULES:
✅ The product in the reference image must be CRYSTAL SHARP and FULLY VISIBLE.
✅ Correct proportions — not distorted, not shrunk, not cropped.
✅ Product details, logo, texture, and colors must all be recognisable.
✅ Product is the HERO — it must draw the eye immediately.

TECHNICAL SPECS:
- Canvas: {ratio_px}px, {ratio_note}
- Lens: 85mm portrait lens
- Depth of field: shallow — face and product sharp, background softly blurred
- Lighting: soft natural daylight OR clean studio lighting — flattering, no harsh shadows
- Setting: modern minimalist background (neutral studio, clean urban street, or luxury interior)
- Quality: photorealistic, 8K, premium brand campaign

WRITING RULES:
1. Refer to the person ONLY as "the person in the reference image" — never describe their looks.
2. Refer to the product ONLY as "the product in the reference image" — never describe its colors.
3. Describe the EXACT pose and product placement clearly and specifically.
4. Keep the prompt between 180-250 words.
5. End with exactly this line:
   NEGATIVE: extra limbs, deformed hands, blurry product, floating product, motion blur, running pose, action pose, text overlays, watermarks, AI artefacts, low quality.

Output the prompt text ONLY — zero explanations, zero markdown, zero step labels."""

    url = f"{GEMINI_REST_BASE}/{TEXT_MODEL}:generateContent?key={TEXT_API_KEY}"
    payload = {
        "contents": [{
            "role": "user",
            "parts": [
                {"text": "Image 1 — PRODUCT:"},
                {"inline_data": {"mime_type": product_mime, "data": base64.b64encode(product_bytes).decode("utf-8")}},
                {"text": "Image 2 — AVATAR:"},
                {"inline_data": {"mime_type": avatar_mime,  "data": base64.b64encode(avatar_bytes).decode("utf-8")}},
                {"text": instruction}
            ]
        }]
    }

    try:
        with httpx.Client(timeout=45.0) as client:
            resp = client.post(url, json=payload)
        if resp.status_code == 200:
            for candidate in resp.json().get("candidates", []):
                for part in candidate.get("content", {}).get("parts", []):
                    if part.get("text"):
                        result = part["text"].strip()
                        print(f"✅ Vision prompt ready ({len(result)} chars)")
                        return result
        else:
            print(f"⚠️  Vision prompt HTTP {resp.status_code}: {resp.text[:300]}")
    except Exception as e:
        print(f"⚠️  Vision prompt error: {e}")

    # Fallback
    print("⚠️  Using fallback prompt")
    return (
        f"Photorealistic premium advertisement, {ratio_note}. "
        f"The person in the reference image is standing calmly and confidently, "
        f"presenting the product in the reference image directly toward the camera. "
        f"Modern minimalist studio, soft flattering lighting, no harsh shadows. "
        f"Product is crystal sharp, fully visible, correct proportions, zero distortion. "
        f"85mm lens, shallow depth of field, face and product both sharp, background softly blurred. "
        f"Premium {platform} brand campaign, 8K photorealistic. Targeted at {target_aud}. "
        f"NEGATIVE: extra limbs, deformed hands, blurry product, floating product, "
        f"motion blur, running pose, action pose, text overlays, watermarks, AI artefacts, low quality."
    )


# ─────────────────────────────────────────────────────────────
# Image generation — uses IMAGE_API_KEY (Google Cloud, billing required)
# ─────────────────────────────────────────────────────────────
def generate_advertisement_image(
    image_prompt: str,
    product_image_data_url: str,
    avatar_image_data_url: str
) -> str:

    product_mime, product_bytes = data_url_to_parts(product_image_data_url)
    avatar_mime,  avatar_bytes  = data_url_to_parts(avatar_image_data_url)

    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": (
                            "Reference Image 1 — PRODUCT\n"
                            "Preserve every visual detail exactly as shown — "
                            "textures, colours, materials, branding, proportions:"
                        )
                    },
                    {
                        "inline_data": {
                            "mime_type": product_mime,
                            "data": base64.b64encode(product_bytes).decode("utf-8")
                        }
                    },
                    {
                        "text": (
                            "\nReference Image 2 — AVATAR / MODEL\n"
                            "Use this EXACT person — face, skin tone, features must match precisely:"
                        )
                    },
                    {
                        "inline_data": {
                            "mime_type": avatar_mime,
                            "data": base64.b64encode(avatar_bytes).decode("utf-8")
                        }
                    },
                    {
                        "text": (
                            "\nUsing BOTH reference images as strict visual guides, "
                            "generate a professional advertisement image:\n\n"
                            + image_prompt
                        )
                    }
                ]
            }
        ],
        "generationConfig": {
            "responseModalities": ["IMAGE", "TEXT"]
        }
    }

    url = f"{GEMINI_REST_BASE}/{IMAGE_MODEL}:generateContent?key={IMAGE_API_KEY}"
    last_error = None

    for attempt in range(MAX_RETRIES):
        print(f"🎨 Attempt {attempt + 1}/{MAX_RETRIES} — model: {IMAGE_MODEL}")

        try:
            with httpx.Client(timeout=180.0) as client:
                resp = client.post(url, json=payload)

            status = resp.status_code
            print(f"   → HTTP {status}")

            if status == 429:
                wait = RETRY_DELAYS[attempt] if attempt < len(RETRY_DELAYS) else 60
                last_error = f"Rate limited (429) on attempt {attempt + 1}"
                print(f"⏳ Rate limited. Waiting {wait}s before retry {attempt + 2}...")
                time.sleep(wait)
                continue

            if status == 503:
                last_error = f"Server busy (503) on attempt {attempt + 1}"
                print(f"⏳ Server busy. Waiting 15s...")
                time.sleep(15)
                continue

            if status == 404:
                raise RuntimeError(
                    f"Model '{IMAGE_MODEL}' not found (HTTP 404).\n"
                    f"Response: {resp.text[:300]}"
                )

            if status == 400:
                try:
                    err_msg = resp.json().get("error", {}).get("message", resp.text[:300])
                except Exception:
                    err_msg = resp.text[:300]
                raise RuntimeError(
                    f"Bad request (HTTP 400): {err_msg}\n\n"
                    "Fix: Set IMAGE_API_KEY in .env to your Google Cloud trial key.\n"
                    "Free AI Studio keys cannot generate images."
                )

            if status == 403:
                raise RuntimeError(
                    "Permission denied (HTTP 403).\n"
                    "Fix: Set IMAGE_API_KEY in .env to your Google Cloud trial key.\n"
                    "Billing must be enabled on the Google Cloud project."
                )

            if status != 200:
                last_error = f"HTTP {status}: {resp.text[:300]}"
                print(f"⚠️  Unexpected error: {last_error}")
                time.sleep(5)
                continue

            # 200 — parse image out of response
            data = resp.json()
            for candidate in data.get("candidates", []):
                for part in candidate.get("content", {}).get("parts", []):
                    inline = part.get("inlineData") or part.get("inline_data")
                    if inline:
                        img_b64  = inline.get("data", "")
                        img_mime = inline.get("mimeType") or inline.get("mime_type") or "image/png"
                        if img_b64:
                            print(f"✅ Image generated on attempt {attempt + 1}!")
                            return f"data:{img_mime};base64,{img_b64}"

            last_error = f"HTTP 200 but no image part found. Keys: {list(data.keys())}"
            print(f"⚠️  {last_error}")
            break

        except RuntimeError:
            raise
        except httpx.TimeoutException:
            last_error = f"Request timed out (180s) on attempt {attempt + 1}"
            print(f"⚠️  {last_error}, retrying...")
            time.sleep(10)
            continue
        except Exception as e:
            last_error = str(e)
            print(f"⚠️  Exception on attempt {attempt + 1}: {last_error[:200]}")
            time.sleep(5)
            continue

    raise RuntimeError(
        f"Image generation failed after {MAX_RETRIES} attempts.\n"
        f"Last error: {last_error}\n\n"
        "Checklist:\n"
        "• IMAGE_API_KEY in .env must be your Google Cloud key with billing enabled.\n"
        "• Free AI Studio keys cannot generate images (HTTP 400/403).\n"
        "• Rate limit: 10 req/min — wait a minute if hitting 429 repeatedly.\n"
        "• Daily limit: 500 images — check https://aistudio.google.com/usage."
    )


# ─────────────────────────────────────────────────────────────
# REST Endpoints
# ─────────────────────────────────────────────────────────────
@app.get("/")
def read_root():
    return {
        "message":        "Product Management API v13",
        "text_model":     TEXT_MODEL,
        "image_model":    IMAGE_MODEL,
        "text_key_hint":  f"...{TEXT_API_KEY[-6:]}",
        "image_key_hint": f"...{IMAGE_API_KEY[-6:]}",
        "keys_are_same":  TEXT_API_KEY == IMAGE_API_KEY,
        "retry_policy":   f"{MAX_RETRIES} attempts with backoff {RETRY_DELAYS}s on 429"
    }


@app.get("/api/products")
def get_products():
    return _get_all_products()


@app.get("/api/user-products")
def get_user_products(user_id: int = Depends(current_user_id)):
    """Return all ai_products belonging to the authenticated user, newest first."""
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT * FROM ai_products WHERE user_id = %s ORDER BY updated_at DESC",
            (user_id,)
        )
        rows = [_deserialize_product(r) for r in cur.fetchall()]
        cur.close(); conn.close()
        return rows
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.get("/api/products/{product_id}")
def get_product(product_id: int):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    return p


@app.post("/api/products")
def create_product(product: Product, request: Request):
    # Extract user_id from JWT if present (optional auth — does not reject unauthenticated requests)
    uid = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        try:
            uid = int(decode_jwt(auth_header[7:])["sub"])
        except Exception:
            pass
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "INSERT INTO ai_products "
            "(user_id, product_type, product_image, product_description, target_audience, platform, status) "
            "VALUES (%s, %s, %s, %s, %s, %s, 'pending')",
            (uid, product.product_type, product.product_image,
             product.product_description, product.target_audience, product.platform)
        )
        new_id = cur.lastrowid
        # Save extra product images (images[1], images[2]) if provided
        if product.extra_product_images:
            cur.execute(
                "UPDATE ai_products SET extra_product_images = %s WHERE id = %s",
                (json.dumps(product.extra_product_images), new_id)
            )
        cur.execute("SELECT * FROM ai_products WHERE id = %s", (new_id,))
        row = _deserialize_product(cur.fetchone())
        cur.close(); conn.close()
        return {"message": "Product created successfully", "product": row}
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.put("/api/products/{product_id}")
def update_product(product_id: int, product: Product):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    _update_product_in_db(product_id, product.dict())
    return {"message": "Product updated successfully", "product": _get_product_by_id(product_id)}


@app.put("/api/products/{product_id}/avatar")
def save_avatar(product_id: int, avatar_data: dict):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    p["avatar_gender"]     = avatar_data.get("avatar_gender")
    p["avatar_image"]      = avatar_data.get("avatar_image_url") or avatar_data.get("avatar_image")
    p["avatar_source_url"] = avatar_data.get("avatar_source_url")
    p["status"]            = "avatar_selected"
    _update_product_in_db(product_id, p)
    return {"message": "Avatar saved", "product": _get_product_by_id(product_id)}


@app.post("/api/products/{product_id}/generate-image")
async def generate_merged_image(product_id: int):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")

    # ── Regeneration limit: compose image can only be regenerated once ──
    used_regen = p.get("used_regeneration") or {}
    is_first_generation = not bool(p.get("generated_image"))
    if not is_first_generation and used_regen.get("compose"):
        raise HTTPException(
            status_code=403,
            detail="Regeneration limit reached. You can only regenerate the composed image once per project."
        )

    if True:
        if not p.get("avatar_gender"):
            raise HTTPException(status_code=400, detail="Avatar not selected yet.")
        if not p.get("product_image"):
            raise HTTPException(status_code=400, detail="Product image missing.")
        if not p.get("avatar_image"):
            raise HTTPException(
                status_code=400,
                detail="Avatar image missing. Go back to Page 2 and re-select your avatar."
            )

        print(f"📝 Building prompt for product #{product_id} (vision — seeing both images)...")
        image_prompt = build_prompt_from_images(
            product                = p,
            avatar_gender          = p["avatar_gender"],
            product_image_data_url = p["product_image"],
            avatar_image_data_url  = p["avatar_image"]
        )

        print(f"🎨 Generating image for product #{product_id} (IMAGE_API_KEY, with retry)...")
        try:
            result_data_url = generate_advertisement_image(
                image_prompt           = image_prompt,
                product_image_data_url = p["product_image"],
                avatar_image_data_url  = p["avatar_image"]
            )
        except RuntimeError as exc:
            raise HTTPException(status_code=503, detail=str(exc))
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Unexpected error: {exc}")

        if not result_data_url:
            raise HTTPException(status_code=500, detail="Empty result. Please retry.")

        p["generated_prompt"] = image_prompt
        p["image_prompt"]     = image_prompt
        p["generated_image"]  = result_data_url
        p["status"]           = "image_generated"
        # Mark regeneration as used if this was a re-generation (not first time)
        if not is_first_generation:
            used_regen["compose"] = True
            p["used_regeneration"] = used_regen
        _update_product_in_db(product_id, p)

        print(f"🎉 Done — product #{product_id}")
        return {
            "message":    "Advertisement image generated successfully!",
            "product":    p,
            "prompt":     image_prompt,
            "image_url":  result_data_url,
            "model_used": IMAGE_MODEL
        }


@app.delete("/api/products/{product_id}")
def delete_product(product_id: int):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    try:
        conn = get_db()
        cur  = conn.cursor()
        cur.execute("DELETE FROM ai_products WHERE id = %s", (product_id,))
        cur.close(); conn.close()
        return {"message": "Product deleted", "product": p}
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


# ─────────────────────────────────────────────────────────────
# Script Generation — sends generated image to Gemini, returns
# 3 scene-wise video script variations in JSON format.
#
# CLIP DESIGN (3 clips × ~8s = ~24s raw Veo-3 footage):
#   Hook  : ~8s clip | 0.5s lead + 5s dialogue (~12-15w @ 3wps) + 2.5s hold
#   Body  : ~8s clip | 0.5s lead + 7s dialogue (~17w @ 2.5wps) + 0.5s smile
#   CTA   : ~8s clip | 0.5s lead + 6s dialogue (~15w @ 2.5wps) + 1.5s shot
#
#   Total intentional content : 18s  |  Trim ~5-6s tails in editing
#
# Uses TEXT_API_KEY (vision-capable, free AI Studio key)
# ─────────────────────────────────────────────────────────────
@app.post("/api/products/{product_id}/generate-scripts")
async def generate_video_scripts(product_id: int, request_data: dict = None):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")

    # Prevent script regeneration once videos have started or been generated
    _SCRIPT_LOCKED_STATUSES = {'video_generating', 'videos_generated', 'video_merged', 'exported'}
    if p.get('status') in _SCRIPT_LOCKED_STATUSES:
        raise HTTPException(
            status_code=409,
            detail="Script regeneration is not allowed after videos have been generated."
        )

    user_tone = (request_data or {}).get("tone", "relatable")

    if True:
        if not p.get("generated_image"):
            raise HTTPException(
                status_code=400,
                detail="Generated image not found. Please generate the ad image first."
            )

        product_type  = p.get("product_type", "product")
        product_desc  = p.get("product_description", "")
        target_aud    = p.get("target_audience", "general audience")
        platform      = p.get("platform", "Instagram")
        avatar_gender = p.get("avatar_gender", "person")

        # Parse the generated image data URL
        try:
            gen_mime, gen_bytes = data_url_to_parts(p["generated_image"])
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid generated image data: {e}")

        instruction = f"""You are an expert social media video script writer specialising in short-form ads for {platform}.

You are given an advertisement image showing a {avatar_gender} model with the product: {product_type}.
Product description: {product_desc}
Target audience: {target_aud}
Platform: {platform}
Requested Tone: {user_tone}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CLIP STRUCTURE — 3 clips, ~8s each (~24s raw footage)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Every clip has 0.5s silence at start + 0.5s silence at end (breathing room).
This means the EFFECTIVE DIALOGUE WINDOW = clip duration - 1s.

  HOOK  : ~8s clip → 5s effective dialogue → ~12-15 words  (punchy 3 wps pace)
  BODY  : ~8s clip → 7s effective dialogue → ~17 words     (natural 2.5 wps pace)
  CTA   : ~8s clip → 6s effective dialogue → ~15 words     (natural 2.5 wps pace)

  Total intentional content : 5 + 7 + 6 = 18s
  Raw Veo-3 footage         : ~24s (3 clips × ~8s)
  Trim in editing           : ~5-6s of tail silence trimmed post-production

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
WORD COUNT RULES (strictly enforce these)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  HOOK  : ~12-15 words  — punchy, scroll-stopping, spoken at ~3 words/second
  BODY  : ~17 words     — conversational benefits, spoken at ~2.5 words/second
  CTA   : ~15 words     — urgent action directive, spoken at ~2.5 words/second

Count the words in each section BEFORE outputting. If over, trim. If under, adjust.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
YOUR TASK
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Write 1 master script variation matching the "{user_tone}" tone style perfectly.

Rules:
- All scripts must sound natural when spoken aloud
- No hashtags, no emojis in the scripts
- Strictly respect the word count targets above — the dialogue must fit the time window
- HOOK must stop the scroll — curiosity, pain point, or bold statement
- BODY explains top 2-3 product benefits, conversationally, no fluff
- CTA tells the viewer exactly what to do (link in bio, shop now, order now, etc.)

Respond ONLY with a valid JSON array containing exactly ONE object. No markdown, no code fences, no explanation. Example format:
[
  {{
    "variation": 1,
    "tone": "{user_tone}",
    "hook": "...",
    "hook_word_count": 14,
    "body": "...",
    "body_word_count": 17,
    "cta": "...",
    "cta_word_count": 15
  }}
]"""

        url = f"{GEMINI_REST_BASE}/{TEXT_MODEL}:generateContent?key={TEXT_API_KEY}"
        payload = {
            "contents": [{
                "role": "user",
                "parts": [
                    {"text": "This is the advertisement image you generated:"},
                    {"inline_data": {
                        "mime_type": gen_mime,
                        "data": base64.b64encode(gen_bytes).decode("utf-8")
                    }},
                    {"text": instruction}
                ]
            }]
        }

        print(f"📝 Generating video scripts for product #{product_id}...")

        try:
            with httpx.Client(timeout=60.0) as client:
                resp = client.post(url, json=payload)

            if resp.status_code != 200:
                raise HTTPException(
                    status_code=502,
                    detail=f"Gemini API error HTTP {resp.status_code}: {resp.text[:300]}"
                )

            raw_text = ""
            for candidate in resp.json().get("candidates", []):
                for part in candidate.get("content", {}).get("parts", []):
                    if part.get("text"):
                        raw_text += part["text"]

            # Strip markdown fences if present
            raw_text = raw_text.strip()
            if raw_text.startswith("```"):
                raw_text = re.sub(r"^```[a-zA-Z]*\n?", "", raw_text)
                raw_text = re.sub(r"\n?```$", "", raw_text)
            raw_text = raw_text.strip()

            scripts = json.loads(raw_text)

            # Save scripts to product record
            p["video_scripts"] = scripts
            p["status"] = "scripts_generated"
            _update_product_in_db(product_id, p)

            print(f"✅ Scripts generated for product #{product_id}")
            return {
                "message": "Video scripts generated successfully!",
                "scripts": scripts,
                "product_id": product_id
            }

        except json.JSONDecodeError as e:
            print(f"⚠️  JSON parse error: {e}\nRaw: {raw_text[:300]}")
            raise HTTPException(
                status_code=500,
                detail=f"Failed to parse script response as JSON. Raw output: {raw_text[:200]}"
            )
        except HTTPException:
            raise
        except Exception as e:
            print(f"⚠️  Script generation error: {e}")
            raise HTTPException(status_code=500, detail=f"Script generation failed: {str(e)}")


# ─────────────────────────────────────────────────────────────
# VEO-3 PROMPT GENERATION
# ─────────────────────────────────────────────────────────────
#
# FLOW:
#   1. User selects one of the 3 script variations from /generate-scripts
#   2. Frontend POSTs to /api/products/{id}/generate-veo3-prompts
#      with body: { "variation": 1 }  (1, 2, or 3)
#   3. Backend runs 3 sequential Gemini calls — one per scene (hook/body/cta)
#      Each call sends: generated ad image + full directorial instruction + dialogue
#   4. Returns 3 separate Veo-3 JSON prompts + saves them to the product record
#
# CLIP TIMING (same as test_prompt_video.py):
#   Hook : ~8s clip | 0.5s lead + 5s dialogue + 2.5s hold
#   Body : ~8s clip | 0.5s lead + 7s dialogue + 0.5s smile
#   CTA  : ~8s clip | 0.5s lead + 6s dialogue + 1.5s beauty shot
#   Total intentional content: 18s | Raw Veo-3 footage: ~24s
# ─────────────────────────────────────────────────────────────

# Global visual DNA — shared across all 3 clips
VEO3_GLOBAL_DNA = {
    "model":      "same model, same outfit across all 3 clips — consistent appearance throughout",
    "palette":    "warm neutral — cream, beige, ivory, soft warm grey, off-white",
    "lighting":   "soft diffused natural light or soft studio key light — flattering, no harsh shadows",
    "aesthetic":  "calm, premium, editorial — luxury lifestyle brand feel",
    "prohibited": "NO running, jumping, fast movement, dramatic camera moves, shaky cam, hard rim lights, action poses",
}

# Per-scene directorial config
VEO3_SCENE_CONFIG = {
    "hook": {
        "scene_number":     1,
        "scene_type":       "HOOK",
        "clip_total":       "~8 seconds",
        "dialogue_seconds": 5,
        "silence_seconds":  3,
        "silence_action": (
            "Clip opens with 0.5 seconds of pure silence — model is completely still, "
            "eyes slightly downcast, composing herself. This breathing room lets the viewer "
            "settle before the dialogue begins. "
            "After the 5 seconds of dialogue ends, the model holds direct, confident eye contact "
            "with the camera for 2 full seconds — completely still, no expression change, "
            "just a calm knowing look that lets the words land. "
            "Final 0.5 seconds: a very subtle exhale, lips softly close — a natural, "
            "unhurried ending that does not feel cut off."
        ),
        "environment": (
            "Minimal clean studio. Pure white or very light neutral seamless background, "
            "no props, large empty negative space around the model. "
            "Feels controlled, stark, and premium — like a high-fashion editorial."
        ),
        "lighting": (
            "Soft cool-neutral studio key light from front-left at 45 degrees. "
            "Very slight natural shadow falls on the right side of the face for subtle depth. "
            "Clean and crisp but not harsh. No coloured gels. No dramatic rim lights."
        ),
        "framing": (
            "Static tight medium shot, 50mm lens, shallow depth of field. "
            "Model fills approximately 60 percent of the frame. "
            "Camera does not move at all — the complete stillness creates tension and intimacy."
        ),
        "model_state": (
            "Model begins with gaze dropped slightly downward. As the hook line starts, "
            "they slowly raise their eyes until looking directly into the lens — "
            "one eyebrow very slightly raised, a composed half-smile. "
            "Posture is upright, shoulders relaxed. Looks like someone who knows "
            "something the viewer does not."
        ),
        "product_role": (
            "Product is present and visible but not the hero yet — establishing elegance "
            "and premium quality. It appears naturally as part of the model's appearance or setting."
        ),
    },

    "body": {
        "scene_number":     2,
        "scene_type":       "BODY",
        "clip_total":       "~8 seconds",
        "dialogue_seconds": 7,
        "silence_seconds":  1,
        "silence_action": (
            "Clip opens with 0.5 seconds of silence — model is seated, relaxed, "
            "a soft natural smile already forming before they begin speaking. "
            "After the 7 seconds of dialogue ends, they complete their final gesture "
            "and settle their hands gently. "
            "Final 0.5 seconds: they hold a warm open smile — unhurried, like they "
            "have just shared something they genuinely love."
        ),
        "environment": (
            "Soft lifestyle interior — a bright airy room with a large window on the left side. "
            "Warm natural light floods in. Neutral furnishings: a cream-coloured sofa or chair, "
            "light warm wood floor, minimal decor. Background is softly blurred. "
            "Feels like a real aspirational home — warm, lived-in, elegant."
        ),
        "lighting": (
            "Warm natural window light from the left — noticeably warmer and softer than Scene 1. "
            "Soft fill light from the right prevents deep shadows. Golden and flattering. "
            "This warmth signals a shift from intrigue to openness."
        ),
        "framing": (
            "Wider medium shot, 35mm lens, model and warm environment both visible. "
            "Camera starts completely static then makes one extremely slow, gentle push-in "
            "over the full 8 seconds — arriving at a medium close-up by the end. "
            "This subtle movement creates the feeling of leaning in to listen to a friend."
        ),
        "model_state": (
            "Model is seated, relaxed posture. They speak naturally and conversationally — "
            "this feels like talking to a close friend, not presenting to a camera. "
            "They use gentle open-palm hand gestures to emphasise key points. "
            "Expressions are warm, genuine, and enthusiastic without being exaggerated."
        ),
        "product_role": (
            "Product is fully visible and clearly present. At one natural moment, "
            "the model gently touches or interacts with the product, drawing attention "
            "to its texture and craftsmanship."
        ),
    },

    "cta": {
        "scene_number":     3,
        "scene_type":       "CTA",
        "clip_total":       "~8 seconds",
        "dialogue_seconds": 6,
        "silence_seconds":  2,
        "silence_action": (
            "Clip opens with 0.5 seconds of silence — model faces camera directly, "
            "warm and composed, a gentle breath before they speak. "
            "After the 6 seconds of CTA dialogue ends, they hold a genuine warm smile "
            "at camera for 0.5 seconds. Then camera gently tilts down to a tight "
            "close-up of the product — the final beauty money shot. "
            "Product sits sharp and lustrous in soft warm light for 1 second "
            "before a very gentle fade to end the clip."
        ),
        "environment": (
            "Same warm lifestyle room as Scene 2 but the background is now much more "
            "blurred — the world has narrowed to just the model and their face. "
            "The intimacy level has increased significantly. Feels private and personal."
        ),
        "lighting": (
            "Warmest and most golden of all three scenes — almost a soft golden hour feel. "
            "Very flattering and intimate. Slightly lower key than Scene 2. "
            "The warmth signals trust, closeness, and a genuine personal recommendation."
        ),
        "framing": (
            "Medium close-up, 85mm lens, very shallow depth of field — face and upper body "
            "fill the frame warmly. Camera is completely static. "
            "The closeness and stillness feel like a direct personal conversation. "
            "This is the most intimate framing of the three scenes."
        ),
        "model_state": (
            "Model faces camera directly, completely relaxed, shoulders soft. "
            "They deliver the CTA with a warm, genuine smile — like personally recommending "
            "this to someone they care about. Not pushy. Not performative. Real and trustworthy. "
            "After finishing they hold the smile naturally."
        ),
        "product_role": (
            "Product is worn or held throughout but focus is entirely on the model's face "
            "and direct connection with the viewer during the dialogue. "
            "After dialogue ends, the camera reveals a tight close-up of the product — "
            "the closing beauty money shot."
        ),
    },
}


def build_veo3_scene_prompt(
    scene_key: str,
    dialogue: str,
    product: dict,
    avatar_gender: str,
    image_b64: str = None,
    image_mime: str = None,
) -> dict:
    """
    Sends one Gemini call for a single scene (hook / body / cta).
    Returns parsed JSON dict — the Veo-3 prompt for that scene.
    """
    cfg = VEO3_SCENE_CONFIG[scene_key]

    # Gender strings
    gender_word    = "female woman" if avatar_gender == "female" else "male man"
    gender_pronoun = "she" if avatar_gender == "female" else "he"
    gender_article = "a female" if avatar_gender == "female" else "a male"

    # Silence block
    silence_block = ""
    if cfg["silence_seconds"] > 0:
        silence_block = f"""
═══════════════════════════════════════════════
 SILENT VISUAL — AFTER DIALOGUE ENDS ({cfg['silence_seconds']} seconds)
 No more speaking. Pure visual storytelling.
═══════════════════════════════════════════════
  {cfg['silence_action']}
"""

    # ── Product-category-aware safety guidance ─────────────────────────────
    product_type_lower = (product.get("product_type") or "").lower()
    _SKINCARE_KEYWORDS  = ("skin", "cream", "serum", "moisturis", "moisturiz", "lotion", "sunscreen",
                           "face", "facial", "toner", "cleanser", "mask", "glow", "acne", "spf")
    _HAIRCARE_KEYWORDS  = ("hair", "shampoo", "conditioner", "scalp", "curl", "strand")
    _FITNESS_KEYWORDS   = ("fitness", "gym", "workout", "supplement", "protein", "sports", "athletic",
                           "exercise", "muscle", "weight", "training")
    _BEAUTY_KEYWORDS    = ("makeup", "lipstick", "mascara", "foundation", "blush", "eyeshadow",
                           "nail", "perfume", "fragrance", "beauty")

    is_skincare = any(k in product_type_lower or k in (product.get("product_description") or "").lower()
                      for k in _SKINCARE_KEYWORDS)
    is_haircare = any(k in product_type_lower or k in (product.get("product_description") or "").lower()
                      for k in _HAIRCARE_KEYWORDS)
    is_fitness  = any(k in product_type_lower or k in (product.get("product_description") or "").lower()
                      for k in _FITNESS_KEYWORDS)
    is_beauty   = any(k in product_type_lower or k in (product.get("product_description") or "").lower()
                      for k in _BEAUTY_KEYWORDS)

    if is_skincare:
        product_action_guidance = (
            "SKINCARE PRODUCT — Allowed interactions: gently touching face/cheek with fingertips, "
            "demonstrating applying a small amount of cream to the back of hand or cheekbone, "
            "showing glowing healthy skin in a clinical/commercial style. "
            "Describe in neutral clinical language: 'gently applies a small amount to cheekbone', "
            "'lightly touches cheek to demonstrate texture'. "
            "FORBIDDEN: caressing, stroking, sensual skin descriptions, revealing necklines."
        )
    elif is_haircare:
        product_action_guidance = (
            "HAIRCARE PRODUCT — Allowed interactions: running fingers through hair naturally, "
            "demonstrating product application to hair strands, showing healthy hair. "
            "Describe clinically: 'lightly runs fingers through hair to show texture and shine'. "
            "FORBIDDEN: sensual hair-touching, intimate scalp massage descriptions."
        )
    elif is_fitness:
        product_action_guidance = (
            "FITNESS/SUPPLEMENT PRODUCT — Presenter is dressed in full professional athletic wear "
            "(fitted but non-revealing: leggings/shorts + top fully covering torso). "
            "Allowed: holding product, standing confidently, simple demonstration gesture. "
            "FORBIDDEN: flexing muscles, revealing sports bras alone, physique-focused descriptions, "
            "body curves, skin-tight clothing described in detail."
        )
    elif is_beauty:
        product_action_guidance = (
            "BEAUTY/COSMETICS PRODUCT — Allowed interactions: holding product near face, "
            "gesture demonstrating application (mascara wand near eye, lipstick near lips), "
            "showing finished look with confidence. Describe in commercial beauty editorial style. "
            "FORBIDDEN: suggestive expressions, intimate close-ups of body parts beyond face."
        )
    else:
        product_action_guidance = (
            "GENERAL PRODUCT — Presenter holds product naturally, gestures toward camera, "
            "smiles warmly. No physical product-body interactions needed. "
            "Keep human description minimal — focus on face, expression, and hands only."
        )

    # Image context block — only when image is attached
    image_context_note = ""
    if image_b64:
        image_context_note = f"""
═══════════════════════════════════════════════
 REFERENCE IMAGE — READ THIS FIRST
═══════════════════════════════════════════════
  You have been given the actual generated advertisement image for this product.
  This image shows the exact {gender_word} model, their appearance, the product,
  the lighting, and the setting.

  YOU MUST use this image as your primary visual reference. Do not invent or
  assume any visual details — describe only what you can see in the image:
    • The model's exact appearance (skin tone, hair, face, expression)
    • The product's exact colour, texture, and how it is presented
    • The exact background setting, its colours and textures
    • The lighting quality, direction, and colour temperature
    • The overall mood and aesthetic of the image

  Every field in your JSON output (scene_description, camera_framing,
  model_action, mood_vibe) must be grounded in what this image shows.
  This ensures the Veo-3 generated video matches the ad image perfectly.
"""

    instruction = f"""You are a professional Veo-3 video director creating SAFE, COMMERCIALLY APPROVED ad clips.
Write a single-clip video prompt for a premium social media ad.
{image_context_note}
═══════════════════════════════════════════════
 SAFETY — READ FIRST — NON-NEGOTIABLE
═══════════════════════════════════════════════
  These rules MUST be followed or the video will be blocked by AI safety filters:
  • The presenter MUST be fully clothed in professional or casual attire at ALL times.
  • NO suggestive, intimate, or sensual poses, angles, or expressions — ever.
  • NO tight, revealing, or form-fitting clothing described in a sexual way.
  • Use neutral, professional, commercial language throughout.
  • Think: a trusted spokesperson in a daytime TV commercial. Safe, professional, relatable.

  PRODUCT-SPECIFIC INTERACTION GUIDANCE:
  {product_action_guidance}

═══════════════════════════════════════════════
 GENDER — MANDATORY AND NON-NEGOTIABLE
═══════════════════════════════════════════════
The presenter MUST be {gender_article} ({gender_word}).
Write "{gender_word}" explicitly in scene_description and model_action.
Use the pronoun "{gender_pronoun}" throughout.
Generating the wrong gender makes the entire output unusable.

═══════════════════════════════════════════════
 CLIP CONTEXT
═══════════════════════════════════════════════
  Scene        : {cfg['scene_number']} of 3 — {cfg['scene_type']}
  Product      : {product['product_type']}
  Description  : {product.get('product_description', '')}
  Audience     : {product.get('target_audience', 'general audience')}
  Platform     : {product.get('platform', 'Instagram')}
  Clip total   : {cfg['clip_total']} (Veo-3 fixed length — you cannot change this)

═══════════════════════════════════════════════
 TIMING BREAKDOWN FOR THIS CLIP
═══════════════════════════════════════════════
  Dialogue portion : {cfg['dialogue_seconds']} seconds of speaking
  Silent portion   : {cfg['silence_seconds']} seconds of intentional visual
  Total            : {cfg['dialogue_seconds'] + cfg['silence_seconds']} seconds used of ~8s clip
{silence_block}
═══════════════════════════════════════════════
 DIALOGUE — {cfg['dialogue_seconds']} SECONDS
 Copy VERBATIM into the "dialogue" field. Do not change a single word.
═══════════════════════════════════════════════
  "{dialogue}"

═══════════════════════════════════════════════
 ENVIRONMENT & VISUAL DIRECTION
═══════════════════════════════════════════════
  Setting      : {cfg['environment']}
  Lighting     : {cfg['lighting']}
  Camera       : {cfg['framing']}
  Model state  : {cfg['model_state']}
  Product role : {cfg['product_role']}

═══════════════════════════════════════════════
 GLOBAL AESTHETIC (ALL 3 CLIPS SHARE THIS)
═══════════════════════════════════════════════
  Model     : {VEO3_GLOBAL_DNA['model']}
  Palette   : {VEO3_GLOBAL_DNA['palette']}
  Lighting  : {VEO3_GLOBAL_DNA['lighting']}
  Vibe      : {VEO3_GLOBAL_DNA['aesthetic']}
  FORBIDDEN : {VEO3_GLOBAL_DNA['prohibited']}

═══════════════════════════════════════════════
 STRICT RULES
═══════════════════════════════════════════════
  1. English ONLY — no other language.
  2. Gender: {gender_article} ({gender_word}). Say it explicitly multiple times.
  3. Dialogue: verbatim — not one word changed, no additions, no removals.
  4. NO duration field in JSON — Veo-3 controls clip length, not you.
  5. NO action shots — no running, jumping, fast moves, dramatic reveals.
  6. model_action covers the full ~8 seconds using SAFE, MINIMAL actions ONLY:
     — WHILE speaking: facing camera, holding product, friendly open-hand gesture, warm smile.
     — DURING silence: gentle nod, glances at product, turns product toward camera.
     — FORBIDDEN in model_action: touching own body, stroking skin, revealing clothing,
       intimate movement, fitness/athletic poses, anything sensual or physical.
  7. Consistency: all 3 clips use the same presenter and aesthetic DNA.
  8. Keep all human descriptions professional and neutral — like a friendly TV commercial host.

═══════════════════════════════════════════════
 OUTPUT — VALID JSON ONLY. NO MARKDOWN. NO EXPLANATION.
═══════════════════════════════════════════════
  {{
    "scene_description": "...",
    "camera_framing":    "...",
    "model_action":      "...",
    "dialogue":          "...",
    "mood_vibe":         "..."
  }}

FIELD GUIDES:
  scene_description : 3 sentences. (1) environment and background. (2) lighting quality.
                      (3) the {gender_word} presenter's appearance: face, hair, and professional outfit only.
                      Use "{gender_word}" explicitly.
  camera_framing    : Exact lens (e.g. 85mm), shot type, depth of field, any camera movement.
  model_action      : Natural, safe, commercially appropriate actions for the full ~8 seconds.
                      Follow the PRODUCT-SPECIFIC INTERACTION GUIDANCE above for what is
                      and is not allowed for this product category.
                      During dialogue — {gender_pronoun} faces camera confidently, holds
                      or interacts with the product in the category-appropriate way while speaking.
                      During silence — {gender_pronoun} smiles warmly, demonstrates the product
                      naturally, gives a confident nod.
                      ALWAYS describe: hands, face, expression, and product interaction only.
                      NEVER describe: body silhouette, clothing tightness, or sensual appearance.
  dialogue          : Exact verbatim copy of the dialogue above. Not one word changed.
  mood_vibe         : 3-5 words. Must be calm and premium — e.g. "serene, confident, editorial".
                      Never "explosive", "electric", or "intense".
"""

    url = f"{GEMINI_REST_BASE}/{TEXT_MODEL}:generateContent?key={TEXT_API_KEY}"

    # Build parts — always text prompt, prepend image when available
    parts = []
    if image_b64:
        parts.append({
            "inline_data": {
                "mime_type": image_mime,
                "data":      image_b64,
            }
        })
    parts.append({"text": instruction})

    payload = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": 0.65},
    }

    image_flag = "with image" if image_b64 else "text-only"
    print(f"  → Gemini: Scene {cfg['scene_number']} — {cfg['scene_type']} "
          f"({cfg['dialogue_seconds']}s dialogue + {cfg['silence_seconds']}s silence) [{image_flag}]")

    with httpx.Client(timeout=60.0) as client:
        resp = client.post(url, json=payload)

    if resp.status_code != 200:
        raise RuntimeError(
            f"Gemini HTTP {resp.status_code} on scene {cfg['scene_type']}: {resp.text[:300]}"
        )

    raw = ""
    for candidate in resp.json().get("candidates", []):
        for part in candidate.get("content", {}).get("parts", []):
            if part.get("text"):
                raw += part["text"]

    raw = raw.strip()
    raw = re.sub(r"^```[a-zA-Z]*\n?", "", raw)
    raw = re.sub(r"\n?```$",           "", raw)
    raw = raw.strip()

    try:
        scene_json = json.loads(raw)
    except json.JSONDecodeError as e:
        raise RuntimeError(
            f"JSON parse failed for scene {cfg['scene_type']}: {e}\nRaw:\n{raw[:500]}"
        )

    # Attach meta so each scene is self-describing
    scene_json["_meta"] = {
        "scene_number":     cfg["scene_number"],
        "scene_type":       cfg["scene_type"],
        "dialogue_seconds": cfg["dialogue_seconds"],
        "silence_seconds":  cfg["silence_seconds"],
        "clip_total":       cfg["clip_total"],
        "product_type":     product["product_type"],
        "platform":         product.get("platform", "Instagram"),
        "avatar_gender":    avatar_gender,
        "image_used":       image_b64 is not None,
    }

    return scene_json


# ─────────────────────────────────────────────────────────────
# ENDPOINT — POST /api/products/{id}/generate-veo3-prompts
#
# Body: { "variation": 1 }   (1, 2, or 3 — matches video_scripts index)
#
# Steps:
#   1. Load product + validate generated_image and video_scripts exist
#   2. Extract the chosen script variation (hook / body / cta dialogue)
#   3. Decode generated_image to base64 once — shared across all 3 calls
#   4. Run 3 sequential Gemini calls via build_veo3_scene_prompt()
#   5. Save all 3 JSON prompts to product["veo3_prompts"] and return them
# ─────────────────────────────────────────────────────────────
class Veo3Request(BaseModel):
    variation: int  # 1, 2, or 3


@app.post("/api/products/{product_id}/generate-veo3-prompts")
async def generate_veo3_prompts(product_id: int, body: Veo3Request):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")

    if True:
        # ── Validations ──────────────────────────────────────────────
        if not p.get("generated_image"):
            raise HTTPException(
                status_code=400,
                detail="Generated ad image not found. Please generate the ad image first."
            )

        if not p.get("video_scripts"):
            raise HTTPException(
                status_code=400,
                detail="Video scripts not found. Please generate scripts first."
            )

        # Find the selected variation (variation field is 1-indexed)
        selected_script = None
        for s in p["video_scripts"]:
            if s.get("variation") == body.variation:
                selected_script = s
                break

        if not selected_script:
            raise HTTPException(
                status_code=400,
                detail=f"Variation {body.variation} not found in saved scripts. "
                       f"Valid options: {[s.get('variation') for s in p['video_scripts']]}"
            )

        avatar_gender = p.get("avatar_gender", "female")
        product_type  = p.get("product_type", "product")
        platform      = p.get("platform", "Instagram")

        print(f"\n🎬 Veo-3 prompt generation — product #{product_id}")
        print(f"   Variation : {body.variation} ({selected_script.get('tone', '')})")
        print(f"   Gender    : {avatar_gender}")
        print(f"   Hook      ({VEO3_SCENE_CONFIG['hook']['dialogue_seconds']}s): "
              f"\"{selected_script['hook'][:60]}\"")
        print(f"   Body      ({VEO3_SCENE_CONFIG['body']['dialogue_seconds']}s): "
              f"\"{selected_script['body'][:60]}...\"")
        print(f"   CTA       ({VEO3_SCENE_CONFIG['cta']['dialogue_seconds']}s): "
              f"\"{selected_script['cta'][:60]}\"")

        # ── Decode generated ad image once — shared across all 3 calls ──
        image_b64  = None
        image_mime = None
        try:
            gen_mime, gen_bytes = data_url_to_parts(p["generated_image"])
            image_b64  = base64.b64encode(gen_bytes).decode("utf-8")
            image_mime = gen_mime
            print(f"   📸 Image attached to all 3 Gemini calls ({gen_mime})")
        except Exception as e:
            print(f"   ⚠️  Could not decode generated image: {e} — running text-only")

        # ── 3 sequential Gemini calls, one per scene ──────────────────
        queue = [
            ("hook", selected_script["hook"]),
            ("body", selected_script["body"]),
            ("cta",  selected_script["cta"]),
        ]

        scene_results = {}
        try:
            for scene_key, dialogue in queue:
                print(f"\n[{VEO3_SCENE_CONFIG[scene_key]['scene_number']}/3] "
                      f"{VEO3_SCENE_CONFIG[scene_key]['scene_type']}")
                scene_json = build_veo3_scene_prompt(
                    scene_key     = scene_key,
                    dialogue      = dialogue,
                    product       = p,
                    avatar_gender = avatar_gender,
                    image_b64     = image_b64,
                    image_mime    = image_mime,
                )
                scene_results[scene_key] = scene_json
                print(f"   ✅ {scene_key.upper()} prompt ready")

        except RuntimeError as exc:
            raise HTTPException(status_code=502, detail=str(exc))
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Veo-3 prompt generation failed: {exc}")

        # ── Persist to product record ──────────────────────────────────
        p["veo3_prompts"] = {
            "variation":       body.variation,
            "tone":            selected_script.get("tone", ""),
            "selected_script": selected_script,
            "scenes": {
                "hook": scene_results["hook"],
                "body": scene_results["body"],
                "cta":  scene_results["cta"],
            },
            "timing": {
                "hook_dialogue_seconds": VEO3_SCENE_CONFIG["hook"]["dialogue_seconds"],
                "body_dialogue_seconds": VEO3_SCENE_CONFIG["body"]["dialogue_seconds"],
                "cta_dialogue_seconds":  VEO3_SCENE_CONFIG["cta"]["dialogue_seconds"],
                "total_dialogue":        "18 seconds",
                "veo3_raw_footage":      "~24 seconds (3 clips × ~8s)",
                "trim_in_editing":       "~5-6 seconds of tail silence trimmed post-production",
            },
            "image_attached": image_b64 is not None,
            "note": (
                "Dialogue word counts are calibrated to natural speaking pace. "
                "Veo-3 clips are ~8s each — silence after dialogue is intentional visual "
                "storytelling described in model_action. Trim clip tails in editing."
            ),
        }
        p["status"] = "veo3_prompts_generated"
        _update_product_in_db(product_id, p)

        print(f"\n✅ All 3 Veo-3 prompts saved — product #{product_id}")
        print("=" * 60)

        return {
            "message":         "Veo-3 prompts generated successfully!",
            "product_id":      product_id,
            "variation":       body.variation,
            "tone":            selected_script.get("tone", ""),
            "image_attached":  image_b64 is not None,
            "veo3_scene_1_hook": scene_results["hook"],
            "veo3_scene_2_body": scene_results["body"],
            "veo3_scene_3_cta":  scene_results["cta"],
            "timing": p["veo3_prompts"]["timing"],
        }


# ─────────────────────────────────────────────────────────────
# VEO 3.1 FAST — VIDEO GENERATION
#
# Required .env additions:
#   GOOGLE_CLOUD_PROJECT=your-gcp-project-id
#   GOOGLE_CLOUD_LOCATION=us-central1          (optional, defaults to us-central1)
#
# Flow:
#   POST  /api/products/{id}/generate-videos
#     → Submits all 3 scene prompts concurrently to Veo 3.1 Fast
#     → Returns {operations: {hook, body, cta}} with LRO names immediately
#
#   GET   /api/products/{id}/video-status
#     → Polls all 3 LRO operations concurrently
#     → Returns per-clip status + base64 video when done
#     → Final status saved to product record
# ─────────────────────────────────────────────────────────────

GCP_PROJECT  = os.getenv("GOOGLE_CLOUD_PROJECT", "")
GCP_LOCATION = os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1")
VEO_MODEL_ID = "veo-3.1-fast-generate-001"


def _get_gcp_access_token() -> str:
    """Obtain a short-lived GCP access token via google-auth."""
    try:
        import google.auth
        import google.auth.transport.requests
        credentials, _ = google.auth.default(
            scopes=["https://www.googleapis.com/auth/cloud-platform"]
        )
        credentials.refresh(google.auth.transport.requests.Request())
        return credentials.token
    except Exception as e:
        raise RuntimeError(
            f"Cannot get GCP access token: {e}. "
            "Run: gcloud auth application-default login"
        )


def _build_veo_prompt(scene_json: dict) -> str:
    """Same prompt assembly logic as test_veo31_fast.py."""
    parts = []
    if scene_json.get("scene_description"):
        parts.append(scene_json["scene_description"])
    if scene_json.get("camera_framing"):
        parts.append(f"Camera: {scene_json['camera_framing']}")
    if scene_json.get("model_action"):
        parts.append(f"Action: {scene_json['model_action']}")
    if scene_json.get("dialogue"):
        parts.append(
            f"The person delivers this dialogue naturally and directly to camera: "
            f"\"{scene_json['dialogue']}\""
        )
    if scene_json.get("mood_vibe"):
        parts.append(f"Overall mood: {scene_json['mood_vibe']}.")
    return "  ".join(parts)


async def _submit_veo_job(
    scene_key: str,
    scene_json: dict,
    image_b64: str,
    image_mime: str,
    access_token: str,
) -> dict:
    """Submit one Veo LRO and return the raw response dict."""
    url = (
        f"https://{GCP_LOCATION}-aiplatform.googleapis.com/v1/"
        f"projects/{GCP_PROJECT}/locations/{GCP_LOCATION}/"
        f"publishers/google/models/{VEO_MODEL_ID}:predictLongRunning"
    )
    prompt = _build_veo_prompt(scene_json)
    payload = {
        "instances": [{
            "prompt": prompt,
            "image": {
                "bytesBase64Encoded": image_b64,
                "mimeType":           image_mime,
            },
        }],
        "parameters": {
            "aspectRatio":      "9:16",
            "durationSeconds":  8,
            "sampleCount":      1,
            "personGeneration": "allow_adult",
        },
    }
    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type":  "application/json; charset=utf-8",
    }
    async with httpx.AsyncClient(timeout=90.0) as client:
        resp = await client.post(url, json=payload, headers=headers)
    if resp.status_code != 200:
        raise RuntimeError(
            f"Veo submit failed for scene '{scene_key}' "
            f"[HTTP {resp.status_code}]: {resp.text[:400]}"
        )
    data = resp.json()
    print(f"  ✅ Veo job submitted — {scene_key}: {data.get('name','?')}")
    return data


async def _poll_veo_job(operation_name: str, access_token: str) -> dict:
    """Single poll of one LRO. Returns the operation dict."""
    parts = operation_name.split("/")
    try:
        loc = parts[parts.index("locations") + 1]
    except (ValueError, IndexError):
        loc = GCP_LOCATION

    poll_url = f"https://{loc}-aiplatform.googleapis.com/v1/{operation_name}"
    headers  = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type":  "application/json",
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(poll_url, headers=headers)
        if resp.status_code == 404:
            # Fall back to fetchPredictOperation
            fetch_url = (
                f"https://{loc}-aiplatform.googleapis.com/v1/"
                f"projects/{GCP_PROJECT}/locations/{loc}/"
                f"publishers/google/models/{VEO_MODEL_ID}:fetchPredictOperation"
            )
            resp = await client.post(
                fetch_url,
                json={"operationName": operation_name},
                headers=headers,
            )
    if resp.status_code != 200:
        return {"_poll_error": f"HTTP {resp.status_code}"}
    return resp.json()


def _extract_video_b64(op: dict) -> Optional[str]:
    """Pull base64 video bytes from a completed LRO.
    Veo 3.1 Fast returns: response.videos[0].bytesBase64Encoded
    (NOT response.predictions[] like older Veo models)
    """
    response = op.get("response", {})

    # ── Primary path: response.videos[] (Veo 3.1 Fast) ──────────
    videos = response.get("videos", [])
    if videos and isinstance(videos, list):
        b64 = videos[0].get("bytesBase64Encoded")
        if b64:
            return b64

    # ── Legacy fallback: response.predictions[] ──────────────────
    predictions = response.get("predictions", [])
    if predictions:
        pred = predictions[0]
        b64  = pred.get("bytesBase64Encoded")
        if b64:
            return b64
        uri = pred.get("uri") or pred.get("gcsUri") or pred.get("videoGcsUri")
        if uri:
            return f"__gcs__{uri}"

    # ── GCS URI directly on response ─────────────────────────────
    uri = response.get("uri") or response.get("gcsUri")
    if uri:
        return f"__gcs__{uri}"

    return None


# ── POST /api/products/{id}/generate-videos ────────────────────────────────
@app.post("/api/products/{product_id}/generate-videos")
async def generate_videos(product_id: int):
    """
    Submit all 3 Veo 3.1 Fast jobs concurrently.
    Returns operation names immediately — frontend polls /video-status.
    """
    if not GCP_PROJECT:
        raise HTTPException(
            status_code=400,
            detail="GOOGLE_CLOUD_PROJECT not set in .env"
        )

    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")

    if True:
        if not p.get("veo3_prompts", {}).get("scenes"):
            raise HTTPException(
                status_code=400,
                detail="Veo-3 prompts not found. Generate prompts first."
            )
        if not p.get("generated_image"):
            raise HTTPException(
                status_code=400,
                detail="Generated ad image not found."
            )

        # ── IDEMPOTENCY GUARD — never re-submit if all 3 clips already exist ──
        existing_videos = p.get("veo_videos") or {}
        all_ready = all(
            existing_videos.get(k) and existing_videos[k].startswith("data:")
            for k in ("hook", "body", "cta")
        )
        if all_ready:
            print(f"⚡ Videos already generated for product #{product_id} — returning cached.")
            return {
                "message":    "Videos already generated (cached)",
                "operations": p.get("veo_operations", {}),
                "cached":     True,
            }

        # Decode the ad image once
        try:
            gen_mime, gen_bytes = data_url_to_parts(p["generated_image"])
            image_b64  = base64.b64encode(gen_bytes).decode("utf-8")
            image_mime = gen_mime
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Image decode error: {e}")

        try:
            access_token = _get_gcp_access_token()
        except RuntimeError as e:
            raise HTTPException(status_code=500, detail=str(e))

        scenes = p["veo3_prompts"]["scenes"]

        # Submit all 3 concurrently
        try:
            hook_task, body_task, cta_task = await asyncio.gather(
                _submit_veo_job("hook", scenes["hook"], image_b64, image_mime, access_token),
                _submit_veo_job("body", scenes["body"], image_b64, image_mime, access_token),
                _submit_veo_job("cta",  scenes["cta"],  image_b64, image_mime, access_token),
            )
        except RuntimeError as e:
            raise HTTPException(status_code=502, detail=str(e))

        ops = {
            "hook": hook_task.get("name", ""),
            "body": body_task.get("name", ""),
            "cta":  cta_task.get("name", ""),
        }

        # Persist operation names so polling endpoint can use them
        p["veo_operations"] = ops
        p["veo_videos"]     = {"hook": None, "body": None, "cta": None}
        p["status"]         = "video_generating"
        _update_product_in_db(product_id, p)

        print(f"✅ All 3 Veo jobs submitted for product #{product_id}")
        return {"message": "Video generation started", "operations": ops}


# ── POST /api/products/{id}/regenerate-clip ───────────────────────────────
# Re-generates ONE clip (hook | body | cta) — ONCE only per clip.
# Tracks usage in `used_regeneration` list on the product record.
# Also clears `merged_video` so the next combine uses the fresh clip.
@app.post("/api/products/{product_id}/regenerate-clip")
async def regenerate_clip(product_id: int, payload: dict):
    scene_key = payload.get("scene_key", "").lower()
    if scene_key not in ("hook", "body", "cta"):
        raise HTTPException(status_code=400, detail="scene_key must be hook, body, or cta")

    if not GCP_PROJECT:
        raise HTTPException(status_code=400, detail="GOOGLE_CLOUD_PROJECT not set in .env")

    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")

    # ── Pre-flight validation (outside lock — read-only) ──────────────────
    veo3_prompts = p.get("veo3_prompts") or {}
    scenes = veo3_prompts.get("scenes", {})
    if not scenes.get(scene_key):
        raise HTTPException(status_code=400, detail="Veo-3 prompt not found for this scene.")
    if not p.get("generated_image"):
        raise HTTPException(status_code=400, detail="Ad image not found.")

    # ── Optimistic guard (no lock) — avoids wasting Gemini + Veo API calls ─
    raw_used_opt = p.get("used_regeneration") or {}
    opt_clips = raw_used_opt if isinstance(raw_used_opt, list) else (raw_used_opt.get("clips") or [])
    if scene_key in opt_clips:
        raise HTTPException(
            status_code=409,
            detail=f"The {scene_key.upper()} clip has already been regenerated once. No further regenerations allowed."
        )

    try:
        gen_mime, gen_bytes = data_url_to_parts(p["generated_image"])
        image_b64  = base64.b64encode(gen_bytes).decode("utf-8")
        image_mime = gen_mime
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Image decode error: {e}")

    try:
        access_token = _get_gcp_access_token()
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))

    # ── Generate a FRESH Veo-3 prompt via Gemini for this scene ───────────
    # ALWAYS read from video_scripts (live source of truth), NOT from
    # veo3_prompts.selected_script which is a stale snapshot from when
    # the storyboard was first generated and won't reflect script regenerations.
    variation = veo3_prompts.get("variation", 1)
    dialogue = ""
    for s in (p.get("video_scripts") or []):
        if s.get("variation") == variation:
            dialogue = s.get(scene_key, "")
            break
    if not dialogue:
        raise HTTPException(
            status_code=400,
            detail=f"Script text for {scene_key} not found in video_scripts (variation {variation})."
        )

    try:
        print(f"🎬 Regenerating Veo-3 prompt for {scene_key.upper()} — product #{product_id}")
        new_scene_prompt = build_veo3_scene_prompt(
            scene_key     = scene_key,
            dialogue      = dialogue,
            product       = p,
            avatar_gender = p.get("avatar_gender", "female"),
            image_b64     = image_b64,
            image_mime    = image_mime,
        )
        print(f"   ✅ Fresh {scene_key.upper()} prompt ready")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Veo-3 prompt generation failed: {e}")

    # ── Submit Veo job BEFORE acquiring lock (slow network call) ──────────
    try:
        job = await _submit_veo_job(scene_key, new_scene_prompt, image_b64, image_mime, access_token)
    except RuntimeError as e:
        raise HTTPException(status_code=502, detail=str(e))

    op_name = job.get("name", "")

    # ── Acquire per-product lock for the read-refresh-write ───────────────
    # Prevents concurrent regenerations from overwriting each other's op names.
    async with _get_product_lock(product_id):
        # Re-read product inside lock so we have the latest state
        p = _get_product_by_id(product_id)
        if not p:
            raise HTTPException(status_code=404, detail="Product not found")

        # ── One-shot guard (re-checked inside lock) ────────────────────────
        raw_used = p.get("used_regeneration") or {}
        if isinstance(raw_used, list):
            used_clips = list(raw_used)
            used_meta  = {}
        else:
            used_clips = list(raw_used.get("clips") or [])
            used_meta  = {k: v for k, v in raw_used.items() if k != "clips"}

        if scene_key in used_clips:
            raise HTTPException(
                status_code=409,
                detail=f"The {scene_key.upper()} clip has already been regenerated once. No further regenerations allowed."
            )

        # ── Persist state ──────────────────────────────────────────────────
        used_clips.append(scene_key)
        p["used_regeneration"] = {**used_meta, "clips": used_clips}
        # Save the freshly generated scene prompt so future reads use the new one
        refreshed_veo3 = dict(p.get("veo3_prompts") or {})
        refreshed_scenes = dict(refreshed_veo3.get("scenes") or {})
        refreshed_scenes[scene_key] = new_scene_prompt
        refreshed_veo3["scenes"] = refreshed_scenes
        p["veo3_prompts"] = refreshed_veo3
        # Update the operation name so video-status polls the NEW job
        ops = dict(p.get("veo_operations") or {})
        ops[scene_key] = op_name
        p["veo_operations"] = ops
        # Null out the old clip so video-status knows to poll for a new one
        vids = dict(p.get("veo_videos") or {})
        vids[scene_key] = None
        p["veo_videos"] = vids
        # Invalidate merged video — must set to None (not pop) so DB column gets cleared
        p["merged_video"] = None
        p["status"] = "video_generating"
        _update_product_in_db(product_id, p)

    print(f"✅ Regen job submitted for product #{product_id} — {scene_key}: {op_name}")
    return {
        "message":   f"{scene_key.upper()} regeneration started",
        "operation": op_name,
        "scene_key": scene_key,
    }


# ── GET /api/products/{id}/video-status ───────────────────────────────────
@app.get("/api/products/{product_id}/video-status")
async def get_video_status(product_id: int):
    """
    Poll all 3 Veo LROs concurrently.
    Returns per-clip status and base64 video data when complete.
    """
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")

    if True:
        ops    = p.get("veo_operations") or {}
        videos = p.get("veo_videos") or {"hook": None, "body": None, "cta": None}

        if not ops:
            raise HTTPException(
                status_code=400,
                detail="No video operations found. Call generate-videos first."
            )

        try:
            access_token = _get_gcp_access_token()
        except RuntimeError as e:
            raise HTTPException(status_code=500, detail=str(e))

        # Only poll clips that aren't done yet
        pending_keys = [k for k in ("hook", "body", "cta") if not videos.get(k) and ops.get(k)]

        if pending_keys:
            poll_results = await asyncio.gather(
                *[_poll_veo_job(ops[k], access_token) for k in pending_keys]
            )
            for key, op in zip(pending_keys, poll_results):
                # ── Verbose logging so you can see exactly what Veo returns ──
                done      = op.get("done", False)
                has_error = bool(op.get("error"))
                meta      = op.get("metadata", {})
                progress  = meta.get("progressPercent") or meta.get("progress_percent") or "?"
                poll_err  = op.get("_poll_error")

                if poll_err:
                    print(f"  ⚠️  [{key}] poll error: {poll_err}")
                elif has_error:
                    print(f"  ❌ [{key}] Veo error: {json.dumps(op['error'])}")
                elif done:
                    resp_keys = list(op.get("response", {}).keys())
                    preds     = op.get("response", {}).get("predictions", [])
                    pred_keys = list(preds[0].keys()) if preds else []
                    print(f"  ✅ [{key}] DONE — response keys: {resp_keys} | prediction keys: {pred_keys}")
                else:
                    print(f"  ⏳ [{key}] still running — progress: {progress}% | "
                          f"metadata keys: {list(meta.keys())}")

                if done and not has_error:
                    # Check for RAI content filter (done=true but no video)
                    rai_count   = op.get("response", {}).get("raiMediaFilteredCount", 0)
                    rai_reasons = op.get("response", {}).get("raiMediaFilteredReasons", [])
                    b64 = _extract_video_b64(op)
                    if b64:
                        if b64.startswith("__gcs__"):
                            print(f"  📦 [{key}] GCS URI: {b64[7:]}")
                            videos[key] = b64
                        else:
                            size_kb = len(b64) * 3 // 4 // 1024
                            print(f"  🎥 [{key}] inline video ready — ~{size_kb} KB")
                            videos[key] = f"data:video/mp4;base64,{b64}"
                    elif rai_count and rai_count > 0:
                        reason = rai_reasons[0] if rai_reasons else "Content filtered by Vertex AI safety policy."
                        print(f"  🚫 [{key}] RAI filtered — {reason}")
                        videos[key] = f"__rai__{reason}"
                    else:
                        print(f"  ⚠️  [{key}] done=True but no video bytes found. "
                              f"Full response: {json.dumps(op.get('response', {}))[:500]}")
                elif has_error:
                    videos[key] = f"__error__{json.dumps(op['error'])}"

            p["veo_videos"] = videos
            # Check if all 3 are now done
            all_done = all(videos.get(k) for k in ("hook", "body", "cta"))
            if all_done:
                p["status"] = "videos_generated"
            _update_product_in_db(product_id, p)

        clip_status = {}
        for k in ("hook", "body", "cta"):
            v = videos.get(k)
            if not v:
                clip_status[k] = {"status": "processing", "video_url": None}
            elif v.startswith("__error__"):
                clip_status[k] = {"status": "error", "error": v[9:], "video_url": None}
            elif v.startswith("__rai__"):
                clip_status[k] = {"status": "rai_filtered", "error": v[7:], "video_url": None}
            elif v.startswith("__gcs__"):
                clip_status[k] = {"status": "ready_gcs", "gcs_uri": v[7:], "video_url": None}
            else:
                clip_status[k] = {"status": "ready", "video_url": v}

        all_ready = all(clip_status[k]["status"] in ("ready", "ready_gcs", "rai_filtered", "error") for k in ("hook", "body", "cta"))

        return {
            "product_id":  product_id,
            "overall":     "complete" if all_ready else "processing",
            "clips":       clip_status,
        }


# ── GET /api/products/{id}/get-videos ─────────────────────────────────────
# Returns the saved base64 video data URLs for all 3 clips.
# Used by Page 7 to load clips for the merge/preview player.
@app.get("/api/products/{product_id}/get-videos")
async def get_videos(product_id: int):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    videos = p.get("veo_videos") or {}
    # Only return clips that are real data URLs (not error/rai markers)
    clips = {
        k: v for k, v in videos.items()
        if v and v.startswith("data:")
    }
    return {
        "product_id":   product_id,
        "clips":        clips,
        "product_type": p.get("product_type", ""),
        "platform":     p.get("platform", "Instagram"),
    }

# ── POST /api/products/{id}/export ────────────────────────────────────────
# Called by the Export page after user downloads clips.
@app.post("/api/products/{product_id}/export")
async def export_product(product_id: int):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    p["status"] = "exported"
    _update_product_in_db(product_id, p)
    return {"message": "Exported", "product_id": product_id}

# Clears stale operation IDs and video state so you can re-submit fresh.
@app.post("/api/products/{product_id}/reset-videos")
async def reset_videos(product_id: int):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    p["veo_operations"] = None
    p["veo_videos"]     = None
    if p.get("status") in ("video_generating", "videos_generated"):
        p["status"] = "veo3_prompts_generated"
    _update_product_in_db(product_id, p)
    return {"message": f"Video state cleared for product #{product_id}. Ready to re-submit."}
# Dumps the raw LRO JSON for all 3 operations — use this to diagnose issues.
# Hit in browser: http://localhost:8000/api/products/18/video-debug
@app.get("/api/products/{product_id}/video-debug")
async def video_debug(product_id: int):
    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")

    ops = p.get("veo_operations") or {}
    if not ops:
        return {"error": "No operations found for this product"}

    try:
        access_token = _get_gcp_access_token()
    except RuntimeError as e:
        return {"error": str(e)}

    results = {}
    for key in ("hook", "body", "cta"):
        op_name = ops.get(key, "")
        if not op_name:
            results[key] = {"error": "no operation name"}
            continue
        op = await _poll_veo_job(op_name, access_token)
        safe = json.loads(json.dumps(op))
        _truncate_b64_fields(safe)
        results[key] = {
            "operation_name": op_name,
            "done":           op.get("done", False),
            "has_error":      bool(op.get("error")),
            "error":          op.get("error"),
            "metadata":       op.get("metadata", {}),
            "response_keys":  list(op.get("response", {}).keys()),
            "prediction_keys": (
                list(op["response"]["predictions"][0].keys())
                if op.get("response", {}).get("predictions") else []
            ),
            "raw_truncated":  safe,
        }

    return {"product_id": product_id, "operations": results}


def _truncate_b64_fields(obj, max_len=80):
    """Recursively truncate any string values that look like base64 blobs."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, str) and len(v) > max_len and re.match(r'^[A-Za-z0-9+/=]+$', v[:40]):
                obj[k] = v[:max_len] + f"…[{len(v)} chars]"
            else:
                _truncate_b64_fields(v, max_len)
    elif isinstance(obj, list):
        for item in obj:
            _truncate_b64_fields(item, max_len)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)


# ═════════════════════════════════════════════════════════════════════════════
# WORKFLOW DATABASE API
# Tables: projects, workflow_products, product_images, avatars,
#         compositions, scripts, videos, exports
# All endpoints require a valid JWT (Bearer token).
# ═════════════════════════════════════════════════════════════════════════════

# ─────────────────────────────────────────────────────────────
# Pydantic models
# ─────────────────────────────────────────────────────────────

class ProjectCreate(BaseModel):
    title: Optional[str] = "Untitled Project"

class ProjectUpdate(BaseModel):
    title:        Optional[str] = None
    thumbnail_url: Optional[str] = None
    status:       Optional[str] = None
    current_step: Optional[int] = None

class WorkflowProductCreate(BaseModel):
    project_id:       int
    name:             str
    description:      Optional[str] = None
    platform:         Optional[str] = "instagram"
    target_audiences: Optional[list] = None

class WorkflowProductUpdate(BaseModel):
    name:             Optional[str] = None
    description:      Optional[str] = None
    platform:         Optional[str] = None
    target_audiences: Optional[list] = None

class ProductImageCreate(BaseModel):
    product_id: int
    image_url:  str
    position:   Optional[int] = 0

class CompositionCreate(BaseModel):
    project_id:        int
    avatar_id:         Optional[int] = None
    avatar_gender:     Optional[str] = None
    composed_image_url: Optional[str] = None

class CompositionUpdate(BaseModel):
    composed_image_url: Optional[str] = None
    regeneration_count: Optional[int] = None

class ScriptCreate(BaseModel):
    project_id:    int
    tone:          Optional[str] = None
    hook_text:     Optional[str] = None
    hook_duration: Optional[str] = None
    hook_words:    Optional[str] = None
    body_text:     Optional[str] = None
    body_duration: Optional[str] = None
    body_words:    Optional[str] = None
    cta_text:      Optional[str] = None
    cta_duration:  Optional[str] = None
    cta_words:     Optional[str] = None

class VideoCreate(BaseModel):
    project_id:    int
    script_id:     Optional[int] = None
    job_id:        Optional[str] = None

class VideoUpdate(BaseModel):
    status:             Optional[str] = None
    render_progress:    Optional[int] = None
    hook_video_url:     Optional[str] = None
    body_video_url:     Optional[str] = None
    cta_video_url:      Optional[str] = None
    hook_regenerated:   Optional[bool] = None
    body_regenerated:   Optional[bool] = None
    cta_regenerated:    Optional[bool] = None
    thumbnail_url:      Optional[str] = None

class ExportCreate(BaseModel):
    project_id:      int
    video_id:        Optional[int] = None
    final_video_url: Optional[str] = None
    resolution:      Optional[str] = "4K Vertical"
    format:          Optional[str] = "H.264 High"
    bitrate:         Optional[str] = "24 Mbps"
    platforms:       Optional[list] = None


# ─────────────────────────────────────────────────────────────
# Helper — serialize datetime / JSON fields from MySQL rows
# ─────────────────────────────────────────────────────────────
def _serialize_row(row: dict) -> dict:
    if not row:
        return row
    out = {}
    for k, v in row.items():
        if hasattr(v, "isoformat"):
            out[k] = v.isoformat()
        elif isinstance(v, (bytes, bytearray)):
            try:
                out[k] = json.loads(v)
            except Exception:
                out[k] = v.decode("utf-8", errors="replace")
        else:
            out[k] = v
    return out


# ─────────────────────────────────────────────────────────────
# PROJECTS
# ─────────────────────────────────────────────────────────────

@app.get("/workflow/projects")
def list_projects(user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT * FROM projects WHERE user_id = %s ORDER BY updated_at DESC",
            (user_id,)
        )
        rows = [_serialize_row(r) for r in cur.fetchall()]
        cur.close(); conn.close()
        return rows
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.post("/workflow/projects", status_code=201)
def create_project(req: ProjectCreate, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "INSERT INTO projects (user_id, title) VALUES (%s, %s)",
            (user_id, req.title)
        )
        project_id = cur.lastrowid
        cur.execute("SELECT * FROM projects WHERE id = %s", (project_id,))
        row = _serialize_row(cur.fetchone())
        cur.close(); conn.close()
        return row
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.get("/workflow/projects/{project_id}")
def get_project(project_id: int, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT * FROM projects WHERE id = %s AND user_id = %s",
            (project_id, user_id)
        )
        row = cur.fetchone()
        cur.close(); conn.close()
        if not row:
            raise HTTPException(status_code=404, detail="Project not found")
        return _serialize_row(row)
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.put("/workflow/projects/{project_id}")
def update_project(project_id: int, req: ProjectUpdate, user_id: int = Depends(current_user_id)):
    fields, values = [], []
    if req.title         is not None: fields.append("title = %s");         values.append(req.title)
    if req.thumbnail_url is not None: fields.append("thumbnail_url = %s"); values.append(req.thumbnail_url)
    if req.status        is not None: fields.append("status = %s");        values.append(req.status)
    if req.current_step  is not None: fields.append("current_step = %s");  values.append(req.current_step)
    if not fields:
        raise HTTPException(status_code=400, detail="No fields to update")
    values += [project_id, user_id]
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            f"UPDATE projects SET {', '.join(fields)} WHERE id = %s AND user_id = %s",
            values
        )
        cur.execute("SELECT * FROM projects WHERE id = %s", (project_id,))
        row = _serialize_row(cur.fetchone())
        cur.close(); conn.close()
        return row
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.delete("/workflow/projects/{project_id}", status_code=204)
def delete_project(project_id: int, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor()
        cur.execute(
            "DELETE FROM projects WHERE id = %s AND user_id = %s",
            (project_id, user_id)
        )
        cur.close(); conn.close()
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


# ─────────────────────────────────────────────────────────────
# WORKFLOW PRODUCTS  (Step 1 — Details)
# ─────────────────────────────────────────────────────────────

@app.post("/workflow/products", status_code=201)
def create_workflow_product(req: WorkflowProductCreate, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        # Validate project belongs to user
        cur.execute(
            "SELECT id FROM projects WHERE id = %s AND user_id = %s",
            (req.project_id, user_id)
        )
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Project not found")
        cur.execute(
            "INSERT INTO workflow_products (project_id, name, description, platform, target_audiences) "
            "VALUES (%s, %s, %s, %s, %s)",
            (req.project_id, req.name, req.description, req.platform,
             json.dumps(req.target_audiences) if req.target_audiences else None)
        )
        product_id = cur.lastrowid
        cur.execute("SELECT * FROM workflow_products WHERE id = %s", (product_id,))
        row = _serialize_row(cur.fetchone())
        # Advance project step
        cur.execute(
            "UPDATE projects SET current_step = GREATEST(current_step, 2), status = 'in_progress' "
            "WHERE id = %s", (req.project_id,)
        )
        cur.close(); conn.close()
        return row
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.get("/workflow/products/{product_id}")
def get_workflow_product(product_id: int, _: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute("SELECT * FROM workflow_products WHERE id = %s", (product_id,))
        row = cur.fetchone()
        cur.close(); conn.close()
        if not row:
            raise HTTPException(status_code=404, detail="Product not found")
        return _serialize_row(row)
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.get("/workflow/projects/{project_id}/product")
def get_project_product(project_id: int, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT wp.* FROM workflow_products wp "
            "JOIN projects p ON p.id = wp.project_id "
            "WHERE wp.project_id = %s AND p.user_id = %s ORDER BY wp.id DESC LIMIT 1",
            (project_id, user_id)
        )
        row = cur.fetchone()
        cur.close(); conn.close()
        if not row:
            raise HTTPException(status_code=404, detail="Product not found")
        return _serialize_row(row)
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.put("/workflow/products/{product_id}")
def update_workflow_product(product_id: int, req: WorkflowProductUpdate, _: int = Depends(current_user_id)):
    fields, values = [], []
    if req.name             is not None: fields.append("name = %s");             values.append(req.name)
    if req.description      is not None: fields.append("description = %s");      values.append(req.description)
    if req.platform         is not None: fields.append("platform = %s");         values.append(req.platform)
    if req.target_audiences is not None: fields.append("target_audiences = %s"); values.append(json.dumps(req.target_audiences))
    if not fields:
        raise HTTPException(status_code=400, detail="No fields to update")
    values.append(product_id)
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(f"UPDATE workflow_products SET {', '.join(fields)} WHERE id = %s", values)
        cur.execute("SELECT * FROM workflow_products WHERE id = %s", (product_id,))
        row = _serialize_row(cur.fetchone())
        cur.close(); conn.close()
        return row
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


# ─────────────────────────────────────────────────────────────
# PRODUCT IMAGES  (Step 1 — up to 3 images per product)
# ─────────────────────────────────────────────────────────────

@app.post("/workflow/product-images", status_code=201)
def add_product_image(req: ProductImageCreate, _: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        # Enforce 3-image limit
        cur.execute("SELECT COUNT(*) AS cnt FROM product_images WHERE product_id = %s", (req.product_id,))
        if cur.fetchone()["cnt"] >= 3:
            raise HTTPException(status_code=400, detail="Maximum 3 images per product")
        cur.execute(
            "INSERT INTO product_images (product_id, image_url, position) VALUES (%s, %s, %s)",
            (req.product_id, req.image_url, req.position)
        )
        image_id = cur.lastrowid
        cur.execute("SELECT * FROM product_images WHERE id = %s", (image_id,))
        row = _serialize_row(cur.fetchone())
        cur.close(); conn.close()
        return row
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.get("/workflow/product-images/{product_id}")
def list_product_images(product_id: int, _: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT * FROM product_images WHERE product_id = %s ORDER BY position",
            (product_id,)
        )
        rows = [_serialize_row(r) for r in cur.fetchall()]
        cur.close(); conn.close()
        return rows
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.delete("/workflow/product-images/{image_id}", status_code=204)
def delete_product_image(image_id: int, _: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor()
        cur.execute("DELETE FROM product_images WHERE id = %s", (image_id,))
        cur.close(); conn.close()
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


# ─────────────────────────────────────────────────────────────
# AVATARS  (catalogue — Step 2)
# ─────────────────────────────────────────────────────────────

@app.get("/workflow/avatars")
def list_avatars(gender: Optional[str] = None, _: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        if gender:
            cur.execute("SELECT * FROM avatars WHERE gender = %s ORDER BY id", (gender,))
        else:
            cur.execute("SELECT * FROM avatars ORDER BY gender, id")
        rows = [_serialize_row(r) for r in cur.fetchall()]
        cur.close(); conn.close()
        return rows
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


# ─────────────────────────────────────────────────────────────
# COMPOSITIONS  (Step 3 — Compose)
# ─────────────────────────────────────────────────────────────

@app.post("/workflow/compositions", status_code=201)
def create_composition(req: CompositionCreate, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT id FROM projects WHERE id = %s AND user_id = %s",
            (req.project_id, user_id)
        )
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Project not found")
        cur.execute(
            "INSERT INTO compositions (project_id, avatar_id, avatar_gender, composed_image_url) "
            "VALUES (%s, %s, %s, %s)",
            (req.project_id, req.avatar_id, req.avatar_gender, req.composed_image_url)
        )
        comp_id = cur.lastrowid
        cur.execute("SELECT * FROM compositions WHERE id = %s", (comp_id,))
        row = _serialize_row(cur.fetchone())
        cur.execute(
            "UPDATE projects SET current_step = GREATEST(current_step, 4) WHERE id = %s",
            (req.project_id,)
        )
        cur.close(); conn.close()
        return row
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.get("/workflow/projects/{project_id}/composition")
def get_composition(project_id: int, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT c.* FROM compositions c "
            "JOIN projects p ON p.id = c.project_id "
            "WHERE c.project_id = %s AND p.user_id = %s ORDER BY c.id DESC LIMIT 1",
            (project_id, user_id)
        )
        row = cur.fetchone()
        cur.close(); conn.close()
        if not row:
            raise HTTPException(status_code=404, detail="Composition not found")
        return _serialize_row(row)
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.put("/workflow/compositions/{composition_id}")
def update_composition(composition_id: int, req: CompositionUpdate, _: int = Depends(current_user_id)):
    fields, values = [], []
    if req.composed_image_url  is not None: fields.append("composed_image_url = %s");  values.append(req.composed_image_url)
    if req.regeneration_count  is not None: fields.append("regeneration_count = %s");  values.append(req.regeneration_count)
    if not fields:
        raise HTTPException(status_code=400, detail="No fields to update")
    values.append(composition_id)
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(f"UPDATE compositions SET {', '.join(fields)} WHERE id = %s", values)
        cur.execute("SELECT * FROM compositions WHERE id = %s", (composition_id,))
        row = _serialize_row(cur.fetchone())
        cur.close(); conn.close()
        return row
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


# ─────────────────────────────────────────────────────────────
# SCRIPTS  (Step 4 — Script Generation)
# ─────────────────────────────────────────────────────────────

@app.post("/workflow/scripts", status_code=201)
def create_script(req: ScriptCreate, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT id FROM projects WHERE id = %s AND user_id = %s",
            (req.project_id, user_id)
        )
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Project not found")
        cur.execute(
            "INSERT INTO scripts "
            "(project_id, tone, hook_text, hook_duration, hook_words, "
            " body_text, body_duration, body_words, cta_text, cta_duration, cta_words) "
            "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
            (req.project_id, req.tone,
             req.hook_text, req.hook_duration, req.hook_words,
             req.body_text, req.body_duration, req.body_words,
             req.cta_text,  req.cta_duration,  req.cta_words)
        )
        script_id = cur.lastrowid
        cur.execute("SELECT * FROM scripts WHERE id = %s", (script_id,))
        row = _serialize_row(cur.fetchone())
        cur.execute(
            "UPDATE projects SET current_step = GREATEST(current_step, 5) WHERE id = %s",
            (req.project_id,)
        )
        cur.close(); conn.close()
        return row
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.get("/workflow/projects/{project_id}/script")
def get_script(project_id: int, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT s.* FROM scripts s "
            "JOIN projects p ON p.id = s.project_id "
            "WHERE s.project_id = %s AND p.user_id = %s ORDER BY s.id DESC LIMIT 1",
            (project_id, user_id)
        )
        row = cur.fetchone()
        cur.close(); conn.close()
        if not row:
            raise HTTPException(status_code=404, detail="Script not found")
        return _serialize_row(row)
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


# ─────────────────────────────────────────────────────────────
# VIDEOS  (Steps 5 & 6 — Storyboard + Preview)
# ─────────────────────────────────────────────────────────────

@app.post("/workflow/videos", status_code=201)
def create_video(req: VideoCreate, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT id FROM projects WHERE id = %s AND user_id = %s",
            (req.project_id, user_id)
        )
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Project not found")
        cur.execute(
            "INSERT INTO videos (project_id, script_id, job_id) VALUES (%s, %s, %s)",
            (req.project_id, req.script_id, req.job_id)
        )
        video_id = cur.lastrowid
        cur.execute("SELECT * FROM videos WHERE id = %s", (video_id,))
        row = _serialize_row(cur.fetchone())
        cur.execute(
            "UPDATE projects SET current_step = GREATEST(current_step, 6) WHERE id = %s",
            (req.project_id,)
        )
        cur.close(); conn.close()
        return row
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.get("/workflow/projects/{project_id}/video")
def get_video(project_id: int, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT v.* FROM videos v "
            "JOIN projects p ON p.id = v.project_id "
            "WHERE v.project_id = %s AND p.user_id = %s ORDER BY v.id DESC LIMIT 1",
            (project_id, user_id)
        )
        row = cur.fetchone()
        cur.close(); conn.close()
        if not row:
            raise HTTPException(status_code=404, detail="Video not found")
        return _serialize_row(row)
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.put("/workflow/videos/{video_id}")
def update_video(video_id: int, req: VideoUpdate, _: int = Depends(current_user_id)):
    fields, values = [], []
    if req.status           is not None: fields.append("status = %s");            values.append(req.status)
    if req.render_progress  is not None: fields.append("render_progress = %s");   values.append(req.render_progress)
    if req.hook_video_url   is not None: fields.append("hook_video_url = %s");    values.append(req.hook_video_url)
    if req.body_video_url   is not None: fields.append("body_video_url = %s");    values.append(req.body_video_url)
    if req.cta_video_url    is not None: fields.append("cta_video_url = %s");     values.append(req.cta_video_url)
    if req.hook_regenerated is not None: fields.append("hook_regenerated = %s");  values.append(int(req.hook_regenerated))
    if req.body_regenerated is not None: fields.append("body_regenerated = %s");  values.append(int(req.body_regenerated))
    if req.cta_regenerated  is not None: fields.append("cta_regenerated = %s");   values.append(int(req.cta_regenerated))
    if req.thumbnail_url    is not None: fields.append("thumbnail_url = %s");     values.append(req.thumbnail_url)
    if not fields:
        raise HTTPException(status_code=400, detail="No fields to update")
    values.append(video_id)
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(f"UPDATE videos SET {', '.join(fields)} WHERE id = %s", values)
        cur.execute("SELECT * FROM videos WHERE id = %s", (video_id,))
        row = _serialize_row(cur.fetchone())
        cur.close(); conn.close()
        return row
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


# ─────────────────────────────────────────────────────────────
# EXPORTS  (Step 7 — Export & Deliver)
# ─────────────────────────────────────────────────────────────

@app.post("/workflow/exports", status_code=201)
def create_export(req: ExportCreate, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT id FROM projects WHERE id = %s AND user_id = %s",
            (req.project_id, user_id)
        )
        if not cur.fetchone():
            raise HTTPException(status_code=404, detail="Project not found")
        cur.execute(
            "INSERT INTO exports "
            "(project_id, video_id, final_video_url, resolution, format, bitrate, platforms) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s)",
            (req.project_id, req.video_id, req.final_video_url,
             req.resolution, req.format, req.bitrate,
             json.dumps(req.platforms) if req.platforms else None)
        )
        export_id = cur.lastrowid
        cur.execute("SELECT * FROM exports WHERE id = %s", (export_id,))
        row = _serialize_row(cur.fetchone())
        cur.execute(
            "UPDATE projects SET current_step = 7, status = 'completed' WHERE id = %s",
            (req.project_id,)
        )
        cur.close(); conn.close()
        return row
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.get("/workflow/projects/{project_id}/export")
def get_export(project_id: int, user_id: int = Depends(current_user_id)):
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT e.* FROM exports e "
            "JOIN projects p ON p.id = e.project_id "
            "WHERE e.project_id = %s AND p.user_id = %s ORDER BY e.id DESC LIMIT 1",
            (project_id, user_id)
        )
        row = cur.fetchone()
        cur.close(); conn.close()
        if not row:
            raise HTTPException(status_code=404, detail="Export not found")
        return _serialize_row(row)
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


@app.post("/workflow/exports/{export_id}/download")
def record_download(export_id: int, _: int = Depends(current_user_id)):
    """Increment download counter each time user downloads the final video."""
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)
        cur.execute(
            "UPDATE exports SET download_count = download_count + 1 WHERE id = %s",
            (export_id,)
        )
        cur.execute("SELECT * FROM exports WHERE id = %s", (export_id,))
        row = _serialize_row(cur.fetchone())
        cur.close(); conn.close()
        return row
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")


# ─────────────────────────────────────────────────────────────
# FULL PROJECT SUMMARY  — single call to load everything for a project
# ─────────────────────────────────────────────────────────────

@app.get("/workflow/projects/{project_id}/summary")
def get_project_summary(project_id: int, user_id: int = Depends(current_user_id)):
    """Returns the project + all related records in one response."""
    try:
        conn = get_db()
        cur  = conn.cursor(dictionary=True)

        # Verify ownership
        cur.execute(
            "SELECT * FROM projects WHERE id = %s AND user_id = %s",
            (project_id, user_id)
        )
        project = cur.fetchone()
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")

        # Product + images
        cur.execute(
            "SELECT * FROM workflow_products WHERE project_id = %s ORDER BY id DESC LIMIT 1",
            (project_id,)
        )
        product = cur.fetchone()
        images = []
        if product:
            cur.execute(
                "SELECT * FROM product_images WHERE product_id = %s ORDER BY position",
                (product["id"],)
            )
            images = [_serialize_row(r) for r in cur.fetchall()]

        # Composition
        cur.execute(
            "SELECT * FROM compositions WHERE project_id = %s ORDER BY id DESC LIMIT 1",
            (project_id,)
        )
        composition = cur.fetchone()

        # Script
        cur.execute(
            "SELECT * FROM scripts WHERE project_id = %s ORDER BY id DESC LIMIT 1",
            (project_id,)
        )
        script = cur.fetchone()

        # Video
        cur.execute(
            "SELECT * FROM videos WHERE project_id = %s ORDER BY id DESC LIMIT 1",
            (project_id,)
        )
        video = cur.fetchone()

        # Export
        cur.execute(
            "SELECT * FROM exports WHERE project_id = %s ORDER BY id DESC LIMIT 1",
            (project_id,)
        )
        export = cur.fetchone()

        cur.close(); conn.close()

        return {
            "project":     _serialize_row(project),
            "product":     _serialize_row(product),
            "images":      images,
            "composition": _serialize_row(composition),
            "script":      _serialize_row(script),
            "video":       _serialize_row(video),
            "export":      _serialize_row(export),
        }
    except HTTPException:
        raise
    except MySQLError as e:
        raise HTTPException(status_code=503, detail=f"Database error: {e}")

# ── POST /api/products/{id}/merge-videos ──────────────────────────────────
# Merges hook + body + cta clips with smooth cinematic cross-dissolve
# transitions (FFmpeg xfade/acrossfade filter complex).
@app.post("/api/products/{product_id}/merge-videos")
async def merge_videos(product_id: int, force: bool = False):
    import subprocess, tempfile, pathlib, json as _json

    p = _get_product_by_id(product_id)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")

    # Return cached merged video (skip cache when force=True)
    if not force and p.get("merged_video") and p["merged_video"].startswith("data:"):
        print(f"⚡ Returning cached merged video for product #{product_id}")
        return {"video_url": p["merged_video"]}

    videos = p.get("veo_videos") or {}
    clips  = [videos.get(k) for k in ("hook", "body", "cta")]
    clips  = [c for c in clips if c and c.startswith("data:")]

    if len(clips) < 2:
        raise HTTPException(
            status_code=400,
            detail="Need at least 2 generated video clips to merge."
        )

    def probe_clip(path: pathlib.Path):
        """Return (duration_seconds, has_audio) for a clip via ffprobe."""
        r = subprocess.run(
            [
                "ffprobe", "-v", "quiet",
                "-print_format", "json",
                "-show_streams", str(path),
            ],
            capture_output=True, text=True, timeout=30,
        )
        info = _json.loads(r.stdout or "{}")
        duration = 0.0
        has_audio = False
        for s in info.get("streams", []):
            if s.get("codec_type") == "video" and not duration:
                duration = float(s.get("duration") or 0)
            if s.get("codec_type") == "audio":
                has_audio = True
        return duration or 8.0, has_audio  # default 8 s if probe fails

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = pathlib.Path(tmpdir)

        # Decode base64 clips to temp MP4 files
        clip_paths: list[pathlib.Path] = []
        for i, data_url in enumerate(clips):
            _, b64 = data_url.split(";base64,", 1)
            cp = tmp / f"clip_{i}.mp4"
            cp.write_bytes(base64.b64decode(b64))
            clip_paths.append(cp)

        n = len(clip_paths)
        durations, audio_flags = zip(*(probe_clip(cp) for cp in clip_paths))
        has_audio = all(audio_flags)

        # Cross-dissolve duration: 0.2 s fade-to-black, capped at 40 % of shortest clip
        min_dur = min(durations)
        fade_dur = round(min(0.5, min_dur * 0.40), 3)

        # ── Build filter_complex ──────────────────────────────────────
        # Video xfade chain using fadeblack: clip fades to black, then next clip
        # emerges — the classic professional ad-studio cut between scenes.
        # Audio acrossfade chain (if all clips have audio)
        filter_parts = []
        cur_v = "[0:v]"
        cur_a = "[0:a]" if has_audio else None
        offset = 0.0

        for i in range(1, n):
            offset += durations[i - 1] - fade_dur
            out_v = "[vout]" if i == n - 1 else f"[v{i}]"
            filter_parts.append(
                f"{cur_v}[{i}:v]"
                f"xfade=transition=fadeblack:duration={fade_dur}:offset={round(offset,3)}"
                f"{out_v}"
            )
            cur_v = out_v

            if has_audio:
                out_a = "[aout]" if i == n - 1 else f"[a{i}]"
                filter_parts.append(
                    f"{cur_a}[{i}:a]acrossfade=d={fade_dur}{out_a}"
                )
                cur_a = out_a

        filter_complex = ";".join(filter_parts)
        out_path = tmp / "merged.mp4"

        cmd = ["ffmpeg", "-y"]
        for cp in clip_paths:
            cmd += ["-i", str(cp)]
        cmd += [
            "-filter_complex", filter_complex,
            "-map", "[vout]",
        ]
        if has_audio:
            cmd += ["-map", "[aout]", "-c:a", "aac", "-b:a", "192k"]
        cmd += [
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "22",
            "-pix_fmt", "yuv420p",
            str(out_path),
        ]

        print(f"🎬 Merging {n} clips with {fade_dur}s fade-to-black transitions…")
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)

        if result.returncode != 0:
            print(f"FFmpeg error: {result.stderr[-800:]}")
            raise HTTPException(
                status_code=500,
                detail=f"FFmpeg merge failed: {result.stderr[-400:]}"
            )

        merged_bytes = out_path.read_bytes()
        print(f"✅ Merged video with transitions: {len(merged_bytes)/(1024*1024):.1f} MB")

        merged_url = f"data:video/mp4;base64,{base64.b64encode(merged_bytes).decode()}"
        p["merged_video"] = merged_url
        p["status"] = "video_merged"
        _update_product_in_db(product_id, p)

        return {"video_url": merged_url}