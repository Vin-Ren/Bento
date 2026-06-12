import { error } from '@sveltejs/kit';
import { ROUTABLE_IDS, SPEC_BY_ID } from '$lib/tools';
import type { EntryGenerator } from './$types';

export const prerender = true;

// Prerender a real HTML doc for every non-external tool (addendum §A3).
export const entries: EntryGenerator = () => ROUTABLE_IDS.map((toolId) => ({ toolId }));

export function load({ params }: { params: { toolId: string } }) {
  const spec = SPEC_BY_ID[params.toolId];
  if (!spec || spec.external) error(404, 'No such tool');
  // Return only the id - the spec carries functions (note/derive) that aren't
  // serializable across the load boundary; the page reads it from SPEC_BY_ID.
  return { toolId: params.toolId };
}
