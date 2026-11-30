import { Router } from 'express';
import {
  adminCreateAirstrip,
  adminCreateRoute,
  adminDeleteAirstrip,
  adminDeleteRoute,
  adminGetHub,
  adminGetRoute,
  adminListAirstrips,
  adminListRoutes,
  adminUpdateAirstrip,
  adminUpdateHub,
  adminUpdateRoute,
  getFlightAccess,
  getFlightRoute,
  getFlightsHub,
  listFlightRoutes
} from '../controllers/flights.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/permission.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  airstripCreateSchema,
  airstripUpdateSchema,
  flightHubUpdateSchema,
  flightRouteCreateSchema,
  flightRouteUpdateSchema
} from '../schemas/flights.schema';

// Mounted at /api/flights. Public reads first; everything under /admin needs
// a signed-in user, because the admin rows carry net fares.
const router = Router();

router.get('/', getFlightsHub);
router.get('/routes', listFlightRoutes);
router.get('/routes/:slug', getFlightRoute);
router.get('/access', getFlightAccess);

router.get('/admin/airstrips', authenticate, requirePermission('airstrips.view'), adminListAirstrips);
router.post('/admin/airstrips', authenticate, requirePermission('airstrips.create'), validate({ body: airstripCreateSchema }), adminCreateAirstrip);
router.put('/admin/airstrips/:id', authenticate, requirePermission('airstrips.update'), validate({ body: airstripUpdateSchema }), adminUpdateAirstrip);
router.delete('/admin/airstrips/:id', authenticate, requirePermission('airstrips.delete'), adminDeleteAirstrip);

router.get('/admin/routes', authenticate, requirePermission('flight_routes.view'), adminListRoutes);
router.get('/admin/routes/:id', authenticate, requirePermission('flight_routes.view'), adminGetRoute);
router.post('/admin/routes', authenticate, requirePermission('flight_routes.create'), validate({ body: flightRouteCreateSchema }), adminCreateRoute);
router.put('/admin/routes/:id', authenticate, requirePermission('flight_routes.update'), validate({ body: flightRouteUpdateSchema }), adminUpdateRoute);
router.delete('/admin/routes/:id', authenticate, requirePermission('flight_routes.delete'), adminDeleteRoute);

router.get('/admin/hub', authenticate, requirePermission('flight_routes.view'), adminGetHub);
router.put('/admin/hub', authenticate, requirePermission('flight_routes.update'), validate({ body: flightHubUpdateSchema }), adminUpdateHub);

export default router;
