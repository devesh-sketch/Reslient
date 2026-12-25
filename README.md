# Resilient — Rural Partner Web App

A full-stack rural last-mile e-delivery web application built with **React + Vite** and **Node.js + Express + SQLite** (`node:sqlite`).

## Core Workflow

1. **Delivery Partner Account Creation**:
   - Partners register with full name, 10-digit mobile number, password, vehicle type (`Two-Wheeler / Bike`, `Bicycle`, `E-Rickshaw / Auto`, `Mini Van / Pickup`), vehicle number, and optional Govt ID last-4 digits.
   - Generates a unique Partner ID (`RDP-XXXX`).
   - Includes a 1-click **Demo Partner** sign-in (`9876543210` / `demo1234`).

2. **Operating Area Selection (`State -> District -> Block`)**:
   - Cascading selector for **(a) State → (b) District → (c) Block** with pre-loaded rural Indian blocks, pincodes, terrain types, and Gram Panchayats/villages (plus custom Block entry).
   - Partners can save and switch between multiple operating Blocks.

3. **All Rural Delivery Options & Live Block Orders**:
   - Displays all 6 rural delivery options tailored to the selected Block:
     - **Village Doorstep Parcel** (Standard e-commerce + COD)
     - **Block Same-Day Express** (2–4 hour urgent dispatch)
     - **Agri-Inputs & Farm Supply** (Seeds, fertilizers, irrigation up to 50kg)
     - **Rural Health & Pharmacy** (Priority CHC/medical counter drops)
     - **Gram Panchayat / CSC Hub Drop** (Batch drops at village CSC / Kirana points)
     - **Mandi Dispatch & Reverse Pickup** (SHG goods, farm produce, returns)
   - Partners can filter available Block orders, accept deliveries, progress status (`ACCEPTED` → `PICKED_UP` → `OUT_FOR_DELIVERY` → `DELIVERED` with 4-digit OTP verification), and simulate new test orders in any Block.

## Running Locally

### 1. Start the Backend API (port `5001`)
```bash
cd backend
npm install
npm start
```

### 2. Start the Frontend Web App (port `5173`)
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 in your browser.
