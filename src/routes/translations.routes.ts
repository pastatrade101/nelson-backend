import { Router } from 'express';
import {
  createRun,
  estimateRun,
  getCoverage,
  getOverview,
  getRecord,
  getRun,
  listPublicLanguages,
  listRecords,
  listRuns,
  saveRecord,
  stopRun,
  translateRecord,
  updateLanguage
} from '../controllers/translations.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireAnyPermission, requirePermission } from '../middleware/permission.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  languageParams,
  languageUpdateSchema,
  recordLanguageParams,
  recordParams,
  recordSaveSchema,
  recordTranslateSchema,
  runParams,
  translationRunSchema,
  typeParams
} from '../schemas/translations.schema';

const router = Router();

// What the site's language picker shows.
router.get('/languages', listPublicLanguages);

// Reading and hand-editing a record: signed in; the controller then checks the
// right for that kind of content (tours.view, lodges.update, …).
const signedIn = [authenticate];
// The overview, spend and runs: anyone who can see settings or content.
const canRead = [authenticate, requireAnyPermission('settings.view', 'tours.view')];
// Anything that costs money, or changes what visitors see site-wide: admins.
const canSpend = [authenticate, requirePermission('settings.update')];

router.get('/overview', ...canRead, getOverview);
router.get('/coverage', ...canRead, getCoverage);
router.patch('/languages/:code', ...canSpend, validate({ params: languageParams, body: languageUpdateSchema }), updateLanguage);

router.post('/estimate', ...canSpend, validate({ body: translationRunSchema }), estimateRun);
router.get('/runs', ...canRead, listRuns);
router.post('/runs', ...canSpend, validate({ body: translationRunSchema }), createRun);
router.get('/runs/:id', ...canRead, validate({ params: runParams }), getRun);
router.post('/runs/:id/cancel', ...canSpend, validate({ params: runParams }), stopRun);

router.get('/records/:type', ...signedIn, validate({ params: typeParams }), listRecords);
router.get('/records/:type/:id', ...signedIn, validate({ params: recordParams }), getRecord);
router.put('/records/:type/:id/:language', ...signedIn, validate({ params: recordLanguageParams, body: recordSaveSchema }), saveRecord);
router.post(
  '/records/:type/:id/:language/ai',
  ...canSpend,
  validate({ params: recordLanguageParams, body: recordTranslateSchema }),
  translateRecord
);

export default router;
