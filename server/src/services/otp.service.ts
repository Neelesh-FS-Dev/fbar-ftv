import { env } from '../config/env.js';
import { redis, setEx } from '../config/redis.js';

const OTP_TTL = 5 * 60; // 5 minutes
const MAX_ATTEMPTS = 5;

let twilioClient: import('twilio').Twilio | null = null;
async function getTwilio() {
  if (!env.twilio.enabled) return null;
  if (!twilioClient) {
    const { default: twilio } = await import('twilio');
    twilioClient = twilio(env.twilio.sid, env.twilio.token);
  }
  return twilioClient;
}

function genOtp(): string {
  // 6-digit. In dev (no Twilio) use the fixed DEV_OTP so logins are frictionless.
  if (!env.twilio.enabled) return env.devOtp;
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function sendOtp(phone: string): Promise<{ devOtp?: string }> {
  const otp = genOtp();
  await setEx(`otp:${phone}`, otp, OTP_TTL);
  await setEx(`otp:attempts:${phone}`, '0', OTP_TTL);

  const body = `Your F Bar by FTV verification code is ${otp}. Valid for 5 minutes.`;
  const client = await getTwilio();
  if (client) {
    if (env.twilio.smsFrom) {
      await client.messages.create({ to: phone, from: env.twilio.smsFrom, body });
    }
    if (env.twilio.whatsappFrom) {
      await client.messages
        .create({ to: `whatsapp:${phone}`, from: env.twilio.whatsappFrom, body })
        .catch(() => undefined);
    }
    return {};
  }

  // Dev mode — surface the OTP so testing is easy.
  console.log(`📲 [DEV OTP] ${phone} → ${otp}`);
  return { devOtp: otp };
}

export async function verifyOtp(phone: string, code: string): Promise<boolean> {
  const attemptsKey = `otp:attempts:${phone}`;
  const attempts = Number((await redis.get(attemptsKey)) ?? 0);
  if (attempts >= MAX_ATTEMPTS) return false;

  const stored = await redis.get(`otp:${phone}`);
  if (!stored) return false;

  if (stored !== code) {
    await redis.incr(attemptsKey);
    return false;
  }
  await redis.del(`otp:${phone}`);
  await redis.del(attemptsKey);
  return true;
}
