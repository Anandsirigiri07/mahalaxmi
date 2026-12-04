const { initDatabase } = require('./db');

async function run() {
  console.log('🔄 Initializing Mahalaxmi Novelties Database Schema and Core Seeds...');
  const success = await initDatabase({ forceMigrations: true });
  if (success) {
    console.log('✅ Database initialization completed successfully.');
    process.exit(0);
  } else {
    console.error('❌ Database initialization failed. Check DATABASE_URL (.env.local) or MySQL config.');
    process.exit(1);
  }
}

run();
