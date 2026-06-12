import type { ToolModule } from '../types';
import { spec } from './spec';
import { process } from './process';

const mod: ToolModule = {
  spec,
  process,
  load: () => import('$lib/components/ToolScaffold.svelte').then((m) => m.default)
};

export default mod;
