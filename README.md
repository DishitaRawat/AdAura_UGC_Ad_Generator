# AdAura — AI-Powered Ad Generation Platform

AdAura lets you generate professional product advertisement videos using AI. Upload your product details, choose an avatar, generate scripts and visuals, and export a polished video — all in one workflow.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, Tailwind CSS, Framer Motion |
| Backend | Python, FastAPI, MySQL |
| AI | Google Gemini (text + image), Veo3 (video) |
| Auth | JWT, Google OAuth 2.0 |

---

## Project Structure

```
AdAura-Frontend/
├── src/
│   ├── components/        # Reusable UI components
│   │   ├── auth/          # Login, Register, ForgotPassword, ProtectedRoute
│   │   ├── common/        # Button, ShimmerCard, ProgressStepper, etc.
│   │   └── layout/        # AppLayout, Navbar, WorkflowLayout
│   ├── context/           # AdauraContext — global state
│   ├── pages/             # One folder per route/step
│   │   ├── LandingPage/
│   │   ├── ProductDetailsPage/   # Step 1
│   │   ├── GenderSelection/      # Step 2
│   │   ├── AvatarSelection/      # Step 3
│   │   ├── CombinedImage/        # Step 3b
│   │   ├── ScriptGeneration/     # Step 4
│   │   ├── VideoGeneration/      # Step 5
│   │   ├── Preview/              # Step 6
│   │   ├── Export/               # Step 7
│   │   ├── ProjectsPage/
│   │   └── Profile/
│   └── services/
│       └── api.js         # All API calls to the FastAPI backend
├── Backend/
│   ├── main.py            # FastAPI application (all routes)
│   └── .env.example       # Backend environment variable template
├── public/
│   └── assets/            # Static images and videos
├── .env.example           # Frontend environment variable template
└── README.md
```

---

## Prerequisites

- **Node.js** v18+ and npm
- **Python** 3.10+
- **MySQL** 8.0+
- A **Google Cloud** project with:
  - OAuth 2.0 credentials (for Google Sign-In)
  - Gemini API enabled
  - Veo3 / Vertex AI enabled (for video generation)

---

## Setup — Frontend

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in:

```env
VITE_GOOGLE_CLIENT_ID=your_google_oauth_client_id
```

### 3. Start the development server

```bash
npm run dev
```

The frontend runs at **http://localhost:5173** by default.

### Other commands

```bash
npm run build     # Production build → dist/
npm run preview   # Preview production build locally
```

---

## Setup — Backend

### 1. Create a virtual environment

```bash
cd Backend
python -m venv venv
source venv/bin/activate        # macOS / Linux
# venv\Scripts\activate         # Windows
```

### 2. Install dependencies

```bash
pip install fastapi uvicorn python-dotenv mysql-connector-python \
            passlib[bcrypt] python-jose[cryptography] httpx \
            google-auth google-generativeai google-cloud-aiplatform \
            pydantic[email]
```

### 3. Configure environment variables

```bash
cp Backend/.env.example Backend/.env
```

Open `Backend/.env` and fill in all values — see the [Environment Variables](#environment-variables) section below.

### 4. Create the MySQL database

```sql
CREATE DATABASE adaura CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

The backend auto-creates all required tables on first startup.

### 5. Start the backend server

```bash
cd Backend
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

The API runs at **http://localhost:8000**.  
Interactive docs available at **http://localhost:8000/docs**.

---

## Environment Variables

### Frontend — `.env`

| Variable | Description |
|----------|-------------|
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth 2.0 client ID |

### Backend — `Backend/.env`

| Variable | Description | Default |
|----------|-------------|---------|
| `DB_HOST` | MySQL host | `localhost` |
| `DB_PORT` | MySQL port | `3306` |
| `DB_NAME` | Database name | `adaura` |
| `DB_USER` | Database user | `root` |
| `DB_PASSWORD` | Database password | — |
| `JWT_SECRET` | Secret key for signing JWTs (use a long random string) | — |
| `JWT_EXPIRE_MINUTES` | Token expiry in minutes | `1440` (1 day) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID (same as frontend) | — |
| `GEMINI_API_KEY` | Shared Gemini API key (used if individual keys are not set) | — |
| `TEXT_API_KEY` | Gemini key for text/script generation (overrides `GEMINI_API_KEY`) | — |
| `IMAGE_API_KEY` | Gemini key for image generation (overrides `GEMINI_API_KEY`) | — |
| `GOOGLE_CLOUD_PROJECT` | GCP project ID for Veo3 video generation | — |
| `GOOGLE_CLOUD_LOCATION` | GCP region | `us-central1` |

---

## User Workflow

1. **Register / Login** — Email+password or Google Sign-In
2. **Product Details** — Enter product name, description, and upload an image
3. **Select Avatar Gender** — Choose male or female avatar
4. **Select Avatar** — Pick a specific AI avatar
5. **Combined Image** — AI merges your product with the avatar
6. **Script Generation** — Gemini generates ad scripts
7. **Video Generation** — Veo3 generates video clips per script segment
8. **Preview** — Watch the generated video
9. **Export** — Download the final merged ad video

---

## API Overview

Base URL: `http://localhost:8000`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/register` | Register new user |
| POST | `/api/login` | Login (returns JWT) |
| POST | `/api/google-login` | Google OAuth login |
| GET | `/api/user-products` | List all user projects |
| POST | `/api/products` | Create a new product/project |
| GET | `/api/products/{id}` | Get product details |
| POST | `/api/products/{id}/avatar` | Save selected avatar |
| POST | `/api/products/{id}/generate-image` | Generate combined product+avatar image |
| POST | `/api/products/{id}/generate-scripts` | Generate ad scripts via Gemini |
| POST | `/api/products/{id}/generate-veo3-prompts` | Generate Veo3 video prompts |
| POST | `/api/products/{id}/generate-videos` | Start video generation |
| GET | `/api/products/{id}/video-status` | Poll video generation status |
| POST | `/api/products/{id}/regenerate-clip` | Regenerate a specific video clip |
| POST | `/api/products/{id}/merge-videos` | Merge all clips into final video |
| POST | `/api/products/{id}/export` | Export final video |

Full interactive docs: **http://localhost:8000/docs**

---

## Security Notes

- Never commit `.env` files — they are listed in `.gitignore`
- Use a strong random string for `JWT_SECRET` in production
- Rotate API keys if accidentally exposed
- In production, restrict CORS origins in `main.py` to your actual domain
