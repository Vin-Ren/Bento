<script lang="ts">
  import { onMount } from 'svelte';
  import { feedback } from '$lib/feedback';
  import type { FeedbackItem, ListFilter } from '$lib/feedback/types';
  import { targetLabel } from '$lib/catalog';
  import TargetSelect from '$lib/components/TargetSelect.svelte';

  const STATUS_LABEL: Record<string, string> = {
    open: 'Open',
    planned: 'Planned',
    progress: 'In Progress',
    shipped: 'Shipped',
    dropped: 'Dropped'
  };
  const FILTERS: Array<[ListFilter, string]> = [
    ['all', 'All'],
    ['bug', 'Bugs'],
    ['feature', 'Requests'],
    ['open', 'Open'],
    ['shipped', 'Shipped']
  ];

  let items = $state<FeedbackItem[]>([]);
  let loading = $state(true);
  let loadError = $state<string | null>(null);
  let filter = $state<ListFilter>('all');
  let voted = $state<Record<number, boolean>>({});
  let form = $state({ type: 'bug', target: 'general', title: '', desc: '' });
  let submitting = $state(false);
  let justAdded = $state<number | null>(null);
  let toast = $state<string | null>(null);

  async function refresh() {
    loading = true;
    loadError = null;
    try {
      const res = await feedback.listGlobal('all');
      items = res.items;
    } catch (e) {
      loadError = e instanceof Error ? e.message : 'Could not reach the feedback service.';
    } finally {
      loading = false;
    }
  }

  onMount(refresh);

  // Dropped items live in their own collapsible section; exclude from main list.
  const shown = $derived.by(() =>
    items
      .filter((it) => it.status !== 'dropped')
      .filter((it) => {
        if (filter === 'all') return true;
        if (filter === 'bug' || filter === 'feature') return it.type === filter;
        if (filter === 'open') return it.status !== 'shipped';
        if (filter === 'shipped') return it.status === 'shipped';
        return true;
      })
  );

  const dropped = $derived(items.filter((it) => it.status === 'dropped'));

  const counts = $derived({
    bug: items.filter((i) => i.type === 'bug' && i.status !== 'dropped').length,
    feature: items.filter((i) => i.type === 'feature' && i.status !== 'dropped').length
  });

  async function vote(it: FeedbackItem) {
    const was = voted[it.id];
    const delta = was ? -1 : 1;
    it.score += delta;
    voted[it.id] = !was;
    try {
      const res = await feedback.vote(it.id, was ? 0 : 1);
      it.score = res.score;
    } catch {
      it.score -= delta;
      voted[it.id] = was;
      flash('Vote failed - try again.');
    }
  }

  function flash(msg: string) {
    toast = msg;
    setTimeout(() => (toast = null), 2400);
  }

  async function submit() {
    if (!form.title.trim() || submitting) return;
    submitting = true;
    try {
      const created = await feedback.submit({
        type: form.type as 'bug' | 'feature',
        target: form.target,
        title: form.title.trim(),
        description: form.desc.trim()
      });
      items = [created, ...items];
      voted[created.id] = true;
      justAdded = created.id;
      setTimeout(() => (justAdded = null), 1600);
      form = { type: 'bug', target: form.target, title: '', desc: '' };
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Submit failed.');
    } finally {
      submitting = false;
    }
  }

  function fmtDate(ts: number): string {
    return new Date(ts).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  function parseDesc(raw: string): { body: string; ctx: string } {
    const sep = ' — context — ';
    const idx = raw.indexOf(sep);
    if (idx === -1) return { body: raw, ctx: '' };
    return { body: raw.slice(0, idx).trim(), ctx: raw.slice(idx + sep.length).trim() };
  }
</script>

<svelte:head>
  <title>Feedback - Bento</title>
</svelte:head>

<div class="panel">
  <div class="panel-head">
    <div class="panel-kicker">Feedback</div>
    <h1 class="panel-title" data-focus-target tabindex="-1" style="outline:none">
      Bugs &amp; Requests
    </h1>
    <p class="panel-sub">What is broken, and what to build next. Vote to push items up the list.</p>
  </div>
  <div class="panel-body">
    {#if toast}<p class="tool-warn" role="status">{toast}</p>{/if}

    <p class="fb-summary mono">
      {counts.bug} bug{counts.bug === 1 ? '' : 's'} · {counts.feature} request{counts.feature === 1
        ? ''
        : 's'} · ranked by votes
    </p>

    <div class="fb-filters">
      {#each FILTERS as [key, label] (key)}
        <button class="fb-filter" class:on={filter === key} onclick={() => (filter = key)}
          >{label}</button
        >
      {/each}
    </div>

    {#if loading}
      <p class="mono" style="color:var(--muted);margin-top:22px">Loading…</p>
    {:else if loadError}
      <div class="tool-error" role="alert" style="margin-top:22px">
        <div class="tool-error-head">Offline</div>
        <div class="tool-error-msg">{loadError}</div>
        <div class="tool-error-retry"><button class="btn" onclick={refresh}>Retry</button></div>
      </div>
    {:else}
      <div class="fb-list">
        {#each shown as it (it.id)}
          <div class="fb-item" style={justAdded === it.id ? 'outline:2px solid var(--ink)' : ''}>
            <button
              class="fb-votes"
              class:voted={voted[it.id]}
              onclick={() => vote(it)}
              title="Vote"
            >
              <span class="v-caret">▲</span>
              <span class="v-num">{it.score}</span>
            </button>
            <div class="fb-main">
              <div class="fb-titletop">
                <span class="fb-type {it.type}">{it.type === 'bug' ? 'Bug' : 'Request'}</span>
                <span class="fb-target mono">{targetLabel(it.target)}</span>
              </div>
              <div class="fb-ttl">{it.title}</div>
              {#if it.description}
                {@const { body, ctx } = parseDesc(it.description)}
                {#if body}<div class="fb-desc">{body}</div>{/if}
                {#if ctx}<div class="fb-ctx mono">{ctx}</div>{/if}
              {/if}
              <div class="fb-meta mono">
                <span class="fb-meta-author">{it.author}</span>
                <span class="fb-meta-sep">·</span>
                <time
                  datetime={new Date(it.createdAt).toISOString()}
                  title={new Date(it.createdAt).toLocaleString()}>{fmtDate(it.createdAt)}</time
                >
              </div>
            </div>
            <div class="fb-status {it.status}">
              <span class="dot"></span>{STATUS_LABEL[it.status]}
            </div>
          </div>
        {/each}
      </div>

      {#if dropped.length > 0}
        <details class="fb-dropped">
          <summary class="fb-dropped-summary mono">
            Dropped <span class="fb-dropped-count">({dropped.length})</span>
          </summary>
          <div class="fb-list">
            {#each dropped as it (it.id)}
              <div class="fb-item fb-item-dropped">
                <div class="fb-votes fb-votes-inert" aria-hidden="true">
                  <span class="v-caret">▲</span>
                  <span class="v-num">{it.score}</span>
                </div>
                <div class="fb-main">
                  <div class="fb-titletop">
                    <span class="fb-type {it.type}">{it.type === 'bug' ? 'Bug' : 'Request'}</span>
                    <span class="fb-target mono">{targetLabel(it.target)}</span>
                  </div>
                  <div class="fb-ttl">{it.title}</div>
                  {#if it.description}
                    {@const { body, ctx } = parseDesc(it.description)}
                    {#if body}<div class="fb-desc">{body}</div>{/if}
                    {#if ctx}<div class="fb-ctx mono">{ctx}</div>{/if}
                  {/if}
                  <div class="fb-meta mono">
                    <span class="fb-meta-author">{it.author}</span>
                    <span class="fb-meta-sep">·</span>
                    <time
                      datetime={new Date(it.createdAt).toISOString()}
                      title={new Date(it.createdAt).toLocaleString()}>{fmtDate(it.createdAt)}</time
                    >
                  </div>
                </div>
                <div class="fb-status dropped">
                  <span class="dot"></span>{STATUS_LABEL.dropped}
                </div>
              </div>
            {/each}
          </div>
        </details>
      {/if}
    {/if}

    <div class="fb-form">
      <div class="fb-form-head">
        <button class="fb-seg" class:on={form.type === 'bug'} onclick={() => (form.type = 'bug')}>
          Report a bug
        </button>
        <button
          class="fb-seg"
          class:on={form.type === 'feature'}
          onclick={() => (form.type = 'feature')}
        >
          Request a feature
        </button>
      </div>
      <div class="fb-form-body">
        <div class="fb-field">
          <div class="fb-label">Which tool is this about?</div>
          <TargetSelect value={form.target} onChange={(v) => (form.target = v)} />
        </div>
        <div class="fb-field">
          <div class="fb-label">{form.type === 'bug' ? 'What broke?' : 'What would you like?'}</div>
          <input
            class="fb-input"
            bind:value={form.title}
            placeholder={form.type === 'bug'
              ? 'e.g. Compress PDF fails on landscape pages'
              : 'e.g. Merge directly from a URL'}
            onkeydown={(e) => {
              if (e.key === 'Enter') submit();
            }}
          />
        </div>
        <div class="fb-field">
          <div class="fb-label">Detail (optional)</div>
          <textarea
            class="fb-textarea"
            rows="3"
            bind:value={form.desc}
            placeholder="Steps to reproduce, or why it matters."
          ></textarea>
        </div>
        <div class="btn-row" style="margin-top:2px">
          <button
            class="btn btn-primary"
            disabled={!form.title.trim() || submitting}
            onclick={submit}
          >
            {submitting ? 'Submitting…' : 'Submit'}
          </button>
          <span class="btn-note mono">filed under {targetLabel(form.target)}</span>
        </div>
      </div>
    </div>
  </div>
</div>
