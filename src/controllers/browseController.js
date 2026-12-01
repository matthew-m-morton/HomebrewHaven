import { ENABLED_TYPES, TYPE_LABELS } from '../models/entryTypes.js';
import { browsePublicEntries, BROWSE_SORTS } from '../models/entryModel.js';

const PAGE_SIZE = 12;

// Bad or missing values fall back to defaults instead of erroring
function readFilters(query) {
  return {
    type: ENABLED_TYPES.includes(query.type) ? query.type : 'all',
    q: typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '',
    sort: Object.hasOwn(BROWSE_SORTS, query.sort) ? query.sort : 'newest',
    page: /^[1-9]\d{0,3}$/.test(query.page ?? '') ? Number(query.page) : 1,
  };
}

// Builds a link that keeps the current filters; defaults are left out for clean URLs
function browseUrl(filters, page) {
  const params = new URLSearchParams();
  if (filters.type !== 'all') params.set('type', filters.type);
  if (filters.q) params.set('q', filters.q);
  if (filters.sort !== 'newest') params.set('sort', filters.sort);
  if (page > 1) params.set('page', page);
  const qs = params.toString();
  return qs ? `/browse?${qs}` : '/browse';
}

export async function browse(req, res) {
  const filters = readFilters(req.query);
  const { entries, total } = await browsePublicEntries({
    types: filters.type === 'all' ? ENABLED_TYPES : [filters.type],
    q: filters.q,
    sort: filters.sort,
    limit: PAGE_SIZE,
    offset: (filters.page - 1) * PAGE_SIZE,
  });

  // past the last page (old link, edited URL): go back to page 1
  if (!entries.length && filters.page > 1) return res.redirect(browseUrl(filters, 1));

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  res.render('browse/index', {
    title: 'Browse',
    filters,
    entries,
    total,
    page: filters.page,
    totalPages,
    typeLabels: TYPE_LABELS,
    sorts: BROWSE_SORTS,
    prevUrl: filters.page > 1 ? browseUrl(filters, filters.page - 1) : null,
    nextUrl: filters.page < totalPages ? browseUrl(filters, filters.page + 1) : null,
  });
}