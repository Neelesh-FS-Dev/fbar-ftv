import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, apiError } from '@/lib/api';
import { useAuth } from '@/store/auth';
import { Spinner } from './ui';
import { FtvLogo } from './FtvLogo';

export function LoginModal() {
  const { loginOpen, closeLogin, setUser } = useAuth();
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('+91');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function reset() {
    setStep('phone');
    setCode('');
    setError('');
    setDevOtp(null);
  }

  async function sendOtp() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/send-otp', { phone });
      setDevOtp(data.devOtp ?? null);
      setStep('otp');
    } catch (e) {
      setError(apiError(e, 'Could not send OTP'));
    } finally {
      setLoading(false);
    }
  }

  async function verify() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/verify-otp', { phone, code, name: name || undefined });
      setUser(data.user, data.accessToken);
      reset();
    } catch (e) {
      setError(apiError(e, 'Invalid code'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AnimatePresence>
      {loginOpen && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            closeLogin();
            reset();
          }}
        >
          <motion.div
            className="card w-full max-w-md p-7 sm:rounded-2xl"
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex flex-col items-center gap-2 text-center">
              <FtvLogo />
              <h2 className="font-display text-2xl text-white">
                {step === 'phone' ? 'Welcome' : 'Verify your number'}
              </h2>
              <p className="text-sm text-white/40">
                {step === 'phone'
                  ? 'Login or sign up with your phone number'
                  : `We sent a 6-digit code to ${phone}`}
              </p>
            </div>

            {step === 'phone' ? (
              <div className="space-y-3">
                <input
                  className="input"
                  placeholder="Phone (+91…)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                />
                <input
                  className="input"
                  placeholder="Name (optional)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                {error && <p className="text-sm text-red-400">{error}</p>}
                <button className="btn-gold w-full" onClick={sendOtp} disabled={loading || phone.length < 8}>
                  {loading ? <Spinner /> : 'Send OTP'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  className="input text-center text-2xl tracking-[0.5em]"
                  placeholder="······"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  inputMode="numeric"
                />
                {devOtp && (
                  <p className="rounded-lg bg-[#c8a96e]/10 px-3 py-2 text-center text-xs text-[#e3c98f]">
                    Dev mode — your OTP is <b>{devOtp}</b>
                  </p>
                )}
                {error && <p className="text-sm text-red-400">{error}</p>}
                <button className="btn-gold w-full" onClick={verify} disabled={loading || code.length !== 6}>
                  {loading ? <Spinner /> : 'Verify & Continue'}
                </button>
                <button className="w-full text-sm text-white/40 hover:text-white/70" onClick={reset}>
                  ← Change number
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
