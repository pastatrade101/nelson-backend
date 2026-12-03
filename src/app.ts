import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';

import { cacheStats, publicCache, publicCacheHeaders } from './middleware/cache.middleware';
import { localizeResponses } from './middleware/locale.middleware';
import { allowedOrigins, env } from './config/env';
import authRoutes from './routes/auth.routes';
import aiTravelAdvisorRoutes from './routes/ai-travel-advisor.routes';
import brandingRoutes from './routes/branding.routes';
import currenciesRoutes from './routes/currencies.routes';
import exchangeRatesRoutes from './routes/exchange-rates.routes';
import auditLogsRoutes from './routes/audit-logs.routes';
import analyticsRoutes from './routes/analytics.routes';
import availableDatesRoutes from './routes/available-dates.routes';
import blogRoutes from './routes/blog.routes';
import safariEssentialsRoutes from './routes/safari-essentials.routes';
import flightsRoutes from './routes/flights.routes';
import blogCategoriesRoutes from './routes/blog-categories.routes';
import bookingsRoutes from './routes/bookings.routes';
import whatsappRoutes from './routes/whatsapp.routes';
import quotationsRoutes from './routes/quotations.routes';
import tripPortalRoutes from './routes/trip-portal.routes';
import categoriesRoutes from './routes/categories.routes';
import contactRoutes from './routes/contact.routes';
import lodgesRoutes from './routes/lodges.routes';
import guestDetailsRoutes from './routes/guest-details.routes';
import lodgeImagesRoutes from './routes/lodge-images.routes';
import activitiesRoutes from './routes/activities.routes';
import tripPointsRoutes from './routes/trip-points.routes';
import safetyTopicsRoutes from './routes/safety-topics.routes';
import travelStylesRoutes from './routes/travel-styles.routes';
import comparisonsRoutes from './routes/comparisons.routes';
import dashboardRoutes from './routes/dashboard.routes';
import departuresRoutes from './routes/departures.routes';
import destinationsRoutes from './routes/destinations.routes';
import faqsRoutes from './routes/faqs.routes';
import galleryRoutes from './routes/gallery.routes';
import homepageRoutes from './routes/homepage.routes';
import hubspotRoutes from './routes/hubspot.routes';
import itinerariesRoutes from './routes/itineraries.routes';
import marketPagesRoutes from './routes/market-pages.routes';
import mediaRoutes from './routes/media.routes';
import paymentsRoutes from './routes/payments.routes';
import permissionsRoutes from './routes/permissions.routes';
import pricingOptionsRoutes from './routes/pricing-options.routes';
import publicRoutes from './routes/public.routes';
import rolesRoutes from './routes/roles.routes';
import settingsRoutes from './routes/settings.routes';
import pageSeoRoutes from './routes/page-seo.routes';
import internalLinksRoutes from './routes/internal-links.routes';
import testimonialsRoutes from './routes/testimonials.routes';
import specialistsRoutes from './routes/specialists.routes';
import tourInclusionsRoutes from './routes/tour-inclusions.routes';
import tourExclusionsRoutes from './routes/tour-exclusions.routes';
import tourImagesRoutes from './routes/tour-images.routes';
import toursRoutes from './routes/tours.routes';
import translationsRoutes from './routes/translations.routes';
import itineraryImportRoutes from './routes/itinerary-import.routes';
import csvImportRoutes from './routes/csv-import.routes';
import uploadRoutes from './routes/upload.routes';
import usersRoutes from './routes/users.routes';
import { errorMiddleware } from './middleware/error.middleware';
import { notFoundMiddleware } from './middleware/not-found.middleware';
import { sendSuccess } from './utils/api-response';

const app = express();

app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error('Not allowed by CORS.'));
    },
    credentials: true
  })
);
app.use(
  rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.method === 'OPTIONS' || req.path === '/api/health'
  })
);
app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
// Meta signs its webhook over the EXACT bytes it sent, so the raw buffer is kept for
// that path only — parsing and re-serialising JSON changes key order and whitespace
// and would invalidate every signature.
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      if (typeof req.url === 'string' && req.url.includes('/whatsapp/webhook')) {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      }
    }
  })
);
app.use(express.urlencoded({ extended: true }));

// Public catalogue reads are cached in-process for a short window. This sits in
// front of the controllers on purpose: the metered resource is Supabase egress,
// spent when a controller queries PostgREST, so a hit here is the only kind that
// actually avoids it. Authenticated requests bypass entirely — see the module.
app.use(publicCacheHeaders);
app.use(publicCache);
// ?locale=sw on a read swaps in the saved translation. After the cache, so a
// translated response is cached under its own URL and a hit skips the lookup.
app.use(localizeResponses);

app.get('/api/health', (_req, res) => {
  return sendSuccess(res, 'API is healthy.', {
    uptime: process.uptime(),
    environment: env.NODE_ENV,
    cache: cacheStats
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/ai', aiTravelAdvisorRoutes);
app.use('/api/tours', toursRoutes);
app.use('/api/itinerary-import', itineraryImportRoutes);
app.use('/api/import', csvImportRoutes);
app.use('/api/tour-inclusions', tourInclusionsRoutes);
app.use('/api/tour-exclusions', tourExclusionsRoutes);
app.use('/api/tour-images', tourImagesRoutes);
app.use('/api/itineraries', itinerariesRoutes);
app.use('/api/available-dates', availableDatesRoutes);
app.use('/api/pricing-options', pricingOptionsRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/destinations', destinationsRoutes);
app.use('/api/lodges', lodgesRoutes);
app.use('/api/guest-details', guestDetailsRoutes);
app.use('/api/lodge-images', lodgeImagesRoutes);
app.use('/api/activities', activitiesRoutes);
app.use('/api/trip-points', tripPointsRoutes);
app.use('/api/safety-topics', safetyTopicsRoutes);
app.use('/api/travel-styles', travelStylesRoutes);
app.use('/api/comparisons', comparisonsRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/quotations', quotationsRoutes);
app.use('/api/trip', tripPortalRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/safari-essentials', safariEssentialsRoutes);
app.use('/api/flights', flightsRoutes);
app.use('/api/blog-categories', blogCategoriesRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/testimonials', testimonialsRoutes);
app.use('/api/specialists', specialistsRoutes);
app.use('/api/faqs', faqsRoutes);
app.use('/api/homepage', homepageRoutes);
app.use('/api/market-pages', marketPagesRoutes);
app.use('/api/hubspot', hubspotRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/page-seo', pageSeoRoutes);
// Link picker, link checks and slug-change repair for admin rich text.
app.use('/api/internal-links', internalLinksRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/departures', departuresRoutes);
app.use('/api/branding', brandingRoutes);
app.use('/api/currencies', currenciesRoutes);
app.use('/api/internal/exchange-rates', exchangeRatesRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/roles', rolesRoutes);
app.use('/api/permissions', permissionsRoutes);
app.use('/api/audit-logs', auditLogsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/translations', translationsRoutes);

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
