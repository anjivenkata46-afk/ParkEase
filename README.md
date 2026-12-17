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

## Public Deployment

### GitHub Pages frontend with Render API

The GitHub Actions workflow builds and publishes the frontend at [https://anjivenkata46-afk.github.io/ParkEase/](https://anjivenkata46-afk.github.io/ParkEase/) on pushes to `main`. In repository **Settings → Pages**, set the source to **GitHub Actions**. The frontend calls the Render API at `https://parkease-me1s.onrender.com`; the API must be live and allow the GitHub Pages origin. Merge the deployment PR into `main` to publish the frontend.

The backend CI workflow runs smoke tests on pushes to `main` and `deploy-web-runtime`, and on pull requests into `main`. Render handles backend deployment through its GitHub auto-deploy connection.

### Full-stack deployment on Render

The root `render.yaml` defines a single Render web service that builds the React app and serves it with the API. Create a MongoDB Atlas database, then create a new Blueprint in Render from this repository. When prompted, provide `MONGO_URI`, `INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_PASSWORD`; Render generates the JWT secrets.

On the first production startup, ParkEase creates the configured administrator and the six sample parking lots with their slots. It does not create the shared demo accounts or sample bookings in production. Keep the Atlas database restricted to trusted network sources where possible.

## Demo Accounts (Development Only)

- **Driver:** `driver@parkease.com` / `Driver@123`
- **Administrator:** `admin@parkease.com` / `Admin@123`

One-click demo sign-in buttons are also available on the Login page.
