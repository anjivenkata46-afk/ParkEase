import http from 'http';
import dotenv from 'dotenv';
import app from './app.js';
import connectDB, { disconnectDB } from './config/db.js';
import { initSocket } from './socket/socketManager.js';
import { seedDatabaseIfEmpty } from './seed/seedData.js';

dotenv.config();

const PORT = process.env.PORT || 5000;

const httpServer = http.createServer(app);
initSocket(httpServer);

connectDB()
  .then(async () => {
    await seedDatabaseIfEmpty();
    httpServer.listen(PORT, () => {
      console.log(`Parkease server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error(`Server startup failed: ${err.message}`);
    process.exit(1);
  });

const shutdown = async () => {
  console.log('Shutting down Parkase server...');
  httpServer.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
