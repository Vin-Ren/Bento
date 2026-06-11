import { createFeedbackClient } from './client';
import { FEEDBACK_BASE_URL, FEEDBACK_APP } from '$lib/config';

export const feedback = createFeedbackClient({
  baseUrl: FEEDBACK_BASE_URL,
  app: FEEDBACK_APP
});

export * from './types';
