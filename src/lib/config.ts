// App configuration. Public values are inlined at build time via $env/static/public
// (PUBLIC_* vars); we fall back to dev-friendly defaults so the app runs with no .env.
import { env } from '$env/dynamic/public';

/** Feedback service base (the standalone BentoFeedback /v1 API). */
export const FEEDBACK_BASE_URL = env.PUBLIC_FEEDBACK_URL || 'http://localhost:8787/v1';

/** This app's namespace in the shared feedback service. */
export const FEEDBACK_APP = 'bento';

/** SPLICE (external video app) URL for the Video Editor launcher tile. */
export const SPLICE_URL = env.PUBLIC_SPLICE_URL || 'https://splice.vinren.id';

/** Splice PWA deep-link tried first when the PWA is detected as installed. */
export const SPLICE_PWA_URL = env.PUBLIC_SPLICE_PWA_URL || 'https://splice.vinren.id';

/** Public repo link (AGPL §13 source offer when img-removebg ships). */
export const REPO_URL = env.PUBLIC_REPO_URL || 'https://github.com/Vin-Ren/Bento';

/** Ren's portfolio - linked in the footer. */
export const PORTFOLIO_URL = env.PUBLIC_PORTFOLIO_URL || 'https://github.com/Vin-Ren';
