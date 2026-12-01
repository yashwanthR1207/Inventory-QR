# StockQR — QR-Based Inventory Management System

StockQR is a React JS + Vite inventory management web application backed by **Supabase** (PostgreSQL, Auth, and Realtime), featuring QR code generation, camera QR scanning, FEFO (First Expired, First Out) prioritization, and stock transaction history.

## Features
- **Live Inventory Dashboard**: Real-time stock metrics, expiry alerts, and recent transactions.
- **FEFO Prioritization**: Automatically prioritizes batches expiring soonest.
- **QR Registration & Scanning**: Generate downloadable product QR labels and scan them with the camera.
- **Stock Lifecycle Actions**: Record stock-in, shelf shifts, edits, and sales with transaction history.
- **Uno Q AI Assistant**: Large, movable 3D clay-style floating mascot chatbot connected to an Arduino UNO Q Edge AI board (Ollama / `llama.cpp` / App Lab API) with live Supabase inventory context and smart offline fallback.

## Project Structure
- `backend/`: Node.js server entrypoint, Uno Q AI proxy (`/api/chat`, `/api/unoq/status`, `/api/unoq/config`), static serving, and health checks.
- `frontend/`: React JS + Vite web application.
- `database/`: SQL schema, indexes, RLS policies, and Realtime setup for Supabase.
- `uno-q/`: Python Edge AI bridge script (`edge_ai_server.py`) for running on the Arduino UNO Q board.

```text
├── backend/
│   ├── services/
│   │   └── unoqService.js              # Arduino UNO Q Edge AI client, health check & fallback
│   ├── .env.example                    # Backend & Uno Q AI environment variables template
│   ├── index.js                        # Node.js API, static & health check server
│   └── package.json                    # Backend package configuration
├── database/
│   └── schema.sql                      # Supabase PostgreSQL schema, RLS & Realtime setup
├── uno-q/
│   ├── README.md                       # Arduino UNO Q board setup instructions
│   └── edge_ai_server.py               # Python Edge AI server for Arduino UNO Q Linux MPU
├── frontend/
│   ├── public/
│   │   └── favicon.svg                 # Application favicon
│   ├── src/
│   │   ├── components/
│   │   │   ├── chatbot/
│   │   │   │   ├── UnoQChatbot.jsx     # Movable clay mascot chat widget & board settings
│   │   │   │   └── UnoQMascot.jsx      # Animated 3D claymorphic cloud mascot SVG
│   │   │   ├── common/
│   │   │   │   └── SupabaseStatusBanner.jsx
│   │   │   └── layout/
│   │   │       ├── Layout.jsx          # App shell, header user badge, slide control
│   │   │       └── Sidebar.jsx         # Collapsible navigation & logout action
│   │   ├── context/
│   │   │   └── AuthContext.jsx         # Supabase Auth session provider
│   │   ├── hooks/
│   │   │   └── useAuth.js              # Auth context & useAuth hook
│   │   ├── pages/
│   │   │   ├── auth/
│   │   │   │   └── Auth.jsx            # Employee ID / Email login & signup page
│   │   │   ├── dashboard/
│   │   │   │   └── Dashboard.jsx       # Live KPIs & recent transactions
│   │   │   ├── inventory/
│   │   │   │   ├── Inventory.jsx       # Searchable FEFO-sorted product table
│   │   │   │   ├── ProductCreate.jsx   # Product registration & QR code generator
│   │   │   │   └── ProductDetail.jsx   # Stock-in, shift, sale, edit & history
│   │   │   └── qr/
│   │   │       └── ScanQR.jsx          # Camera-based QR scanner
│   │   ├── routes/
│   │   │   └── AppRoutes.jsx           # Route definitions & auth gate
│   │   ├── services/
│   │   │   ├── supabaseClient.js       # Supabase client & connection health check
│   │   │   └── unoQAssistant.js        # Live inventory snapshot & Uno Q AI client
│   │   ├── styles/
│   │   │   └── index.css               # Hand-coded B&W UI & mascot styles
│   │   ├── utils/
│   │   │   └── inventoryUtils.js       # FEFO sorting, status calculation, error formatting
│   │   ├── App.jsx                     # Root providers & router shell
│   │   └── main.jsx                    # Application entry point
│   ├── .env                            # Local Supabase credentials (gitignored)
│   ├── .env.example                    # Required Vite environment variables
│   ├── .oxlintrc.json                  # Oxlint configuration
│   ├── index.html
│   ├── jsconfig.json                   # JS/JSX editor configuration
│   ├── package.json
│   └── vite.config.js                  # Vite configuration & /api dev proxy
├── .gitignore
├── package.json                        # Root workspace scripts
├── README.md
└── vercel.json                         # Root Vercel build & SPA rewrite config
```

## Setup Instructions

### 1. Database (Supabase)
- Create a project on [Supabase](https://supabase.com/).
- Open the **SQL Editor** and run `database/schema.sql`.
- Note your `SUPABASE_URL` and `SUPABASE_ANON_KEY` from **Project Settings -> API**.
- For Employee ID logins (e.g., `EMP123` mapped to `emp123@company.internal`), disable **Confirm email** in **Authentication -> Providers -> Email**.

### 2. Frontend Setup
- Navigate to `frontend/` (or run commands from the project root).
- Copy `frontend/.env.example` to `frontend/.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Run:
  ```bash
  npm run install-all
  npm run dev
  ```

### 3. Backend & Arduino UNO Q Edge AI Setup
- On your **Arduino UNO Q** board, start Ollama / `llama.cpp` and run `uno-q/edge_ai_server.py` (see `uno-q/README.md`).
- Either configure `UNOQ_AI_URL` and `UNOQ_AI_MODEL` in `backend/.env` (from `backend/.env.example`), **or** click the **Settings (⚙)** icon inside the website's **Uno Q AI** chat header to connect & test the board URL directly from the browser.
- Start the backend server alongside Vite dev (or serve `frontend/dist` in production):
  ```bash
  npm run dev:backend
  ```

### 4. Lint & Build
```bash
npm run lint
npm run build
```
