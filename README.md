# ParkEase – Intelligent Parking & Reservation Platform

Full-stack MERN + Socket.IO intelligent parking discovery, reservation, QR entry/exit verification, and administrator analytics platform.

## Project Structure

- `server/` — Node.js, Express.js, Mongoose (MongoDB), Socket.IO, JWT Access + Refresh Token Auth, QR Code generation, MongoDB Aggregation analytics, and automatic initial data seeding.
- `client/` — React 18, Vite, Tailwind CSS, Leaflet + OpenStreetMap interactive maps, Socket.IO client, and jsQR gate pass decoding.

## Setup & Run

### 1. Database Configuration
Edit `server/.env` and point `MONGO_URI` to your local MongoDB instance (`mongodb://localhost:27017/parkease`) or a MongoDB Atlas connection string.

> Note: `server/config/db.js` automatically falls back to `mongodb-memory-server` if local MongoDB is unreachable (on systems where Application Control permits running the downloaded `mongod` binary). On startup, `seedDatabaseIfEmpty()` automatically seeds demo users, vehicles, 6 parking lots, 90 parking slots, and sample bookings.

### 2. Start Backend (`server/`)
```bash
cd server
npm install
npm run dev
```

### 3. Start Frontend (`client/`)
```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Demo Accounts (Seeded Automatically)

- **Driver:** `driver@parkease.com` / `Driver@123`
- **Administrator:** `admin@parkease.com` / `Admin@123`

One-click demo sign-in buttons are also available on the Login page.
