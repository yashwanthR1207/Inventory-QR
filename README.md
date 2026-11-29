# StockQR — QR-Based Inventory Management

StockQR is a React + TypeScript + Vite inventory management web application backed by **Supabase** (PostgreSQL, Auth, and Realtime), featuring QR code generation, camera QR scanning, FEFO (First Expired, First Out) prioritization, and stock transaction history.

## Folder Structure

```text
├── public/
│   └── favicon.svg             # Application favicon
├── supabase/
│   └── schema.sql              # Idempotent PostgreSQL schema, RLS policies & Realtime setup
├── src/
│   ├── components/
│   │   ├── layout/
│   │   │   ├── Layout.tsx      # App shell, header, user badge, Supabase status
│   │   │   └── Sidebar.tsx     # Primary navigation & logout action
│   │   └── supabase/
│   │       └── SupabaseStatusBanner.tsx
│   ├── context/
│   │   └── AuthContext.tsx     # Supabase Auth session provider
│   ├── hooks/
│   │   └── useAuth.ts          # Auth context & useAuth hook
│   ├── lib/
│   │   ├── inventoryUtils.ts   # FEFO sorting, status calculation, error formatting
│   │   └── supabaseClient.ts   # Typed Supabase client & connection health check
│   ├── pages/
│   │   ├── Auth.tsx            # Employee ID / Email login & signup page
│   │   ├── Dashboard.tsx       # Live KPIs & recent transactions
│   │   ├── Inventory.tsx       # Searchable FEFO-sorted product table
│   │   ├── ProductCreate.tsx   # Product registration & QR code generator
│   │   ├── ProductDetail.tsx   # Stock-in, shift, sale, edit & history
│   │   └── ScanQR.tsx          # Camera-based QR scanner
│   ├── styles/
│   │   └── index.css           # Application theme & component styles
│   ├── types/
│   │   └── database.types.ts   # Supabase Database & table TypeScript types
│   ├── App.tsx                 # Route definitions & auth gate
│   └── main.tsx                # Application entry point
├── .env                        # Local Supabase credentials (gitignored)
├── .env.example                # Required Vite environment variables
├── .oxlintrc.json              # Oxlint configuration
├── index.html
├── package.json
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vercel.json                 # SPA rewrite rules for deployment
└── vite.config.ts              # Vite configuration
```

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure Supabase environment variables**
   Copy `.env.example` to `.env` in the project root (already gitignored) and set your project credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

3. **Initialize the Supabase database**
   Run `supabase/schema.sql` in the **Supabase SQL Editor** to create `products`, `inventory_transactions`, indexes, RLS policies, and Realtime publications.
   - For Employee ID logins (e.g., `EMP123`, mapped to `emp123@company.internal`), disable **Confirm email** in **Authentication -> Providers -> Email** in the Supabase Dashboard.

4. **Run locally or build**
   ```bash
   npm run dev
   npm run lint
   npm run build
   ```
