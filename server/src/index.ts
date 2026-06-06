import { createServer } from 'http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDb } from './config/prisma.js';
import { initSockets } from './sockets/index.js';

async function main() {
  await connectDb();

  const app = createApp();
  const server = createServer(app);
  initSockets(server);

  server.listen(env.port, () => {
    console.log(`\n🍸 F Bar by FTV API running on http://localhost:${env.port}`);
    console.log(`   Health: http://localhost:${env.port}/api/health`);
    console.log(`   Env: ${env.nodeEnv}`);
    if (!env.twilio.enabled) console.log('   ⚠️  Twilio off — OTPs printed to console (DEV_OTP works).');
    if (!env.razorpay.enabled) console.log('   ⚠️  Razorpay off — using mock payment gateway.');
  });
}

main().catch((e) => {
  console.error('Fatal startup error:', e);
  process.exit(1);
});
