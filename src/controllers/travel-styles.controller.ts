import { asyncHandler } from '../utils/async-handler';
import { getQueryString } from '../utils/query';
import {
  createRecord,
  getRecordBySlug,
  listRecords,
  softDeleteRecord,
  updateRecord
} from '../utils/supabase-helpers';

export const listTravelStyles = asyncHandler(async (req, res) => {
  return listRecords(req, res, {
    table: 'travel_styles',
    searchColumns: ['name', 'description', 'emotional_promise'],
    statusColumn: 'status',
    defaultStatus: 'published',
    filters: ['persona', 'is_featured'],
    // The CMS order (Great Migration first, Day Safaris last), not newest first.
    orderBy: 'sort_order',
    ascending: true,
    tieBreaker: 'name',
    // `fields=nav`: names and links only, for the site footer, which loads on
    // every page. Full rows carry every page section (about 200 KB for eight).
    select: getQueryString(req.query, 'fields') === 'nav' ? 'id,name,slug,sort_order' : undefined
  });
});

export const getTravelStyle = asyncHandler(async (req, res) => {
  return getRecordBySlug(res, 'travel_styles', req.params.slug);
});

export const createTravelStyle = asyncHandler(async (req, res) => {
  return createRecord(req, res, 'travel_styles', req.body, { slugSource: 'name', userFields: true });
});

export const updateTravelStyle = asyncHandler(async (req, res) => {
  return updateRecord(req, res, 'travel_styles', req.params.id, req.body, { slugSource: 'name', userFields: true });
});

export const deleteTravelStyle = asyncHandler(async (req, res) => {
  return softDeleteRecord(res, 'travel_styles', req.params.id, req);
});
