import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: [env.clientUrl, 'http://localhost:5173', 'http://localhost:4173'],
      credentials: true,
    })
  );
  app.use(compression());
  app.use(cookieParser());

  // Razorpay webhook needs the raw body for signature verification.
  app.use('/api/payments/webhook', express.raw({ type: 'application/json' }), (req, _res, next) => {
    (req as unknown as { rawBody: string }).rawBody = req.body.toString();
    try {
      req.body = JSON.parse(req.body.toString());
    } catch {
      req.body = {};
    }
    next();
  });

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));
  if (!env.isProd) app.use(morgan('dev'));

  app.use('/api', routes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
