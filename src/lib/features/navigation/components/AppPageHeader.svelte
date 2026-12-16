<script lang="ts">
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';
  import { PageHeader, type BreadcrumbItem } from '$ui';
  import { getRouteMeta } from '../nav.config';

  interface Props {
    title?: string;
    subtitle?: string;
    breadcrumbs?: BreadcrumbItem[];
    leafLabel?: string;
    actions?: Snippet;
  }

  let {
    title,
    subtitle,
    breadcrumbs,
    leafLabel,
    actions
  }: Props = $props();

  let autoMeta = $derived(getRouteMeta(page.url.pathname, leafLabel));

  let resolvedTitle = $derived.by(() => {
    if (title !== undefined) {
      return title;
    }
    return autoMeta.title;
  });

  let resolvedSubtitle = $derived.by(() => {
    if (subtitle !== undefined) {
      return subtitle;
    }
    return autoMeta.subtitle;
  });

  let resolvedBreadcrumbs = $derived.by(() => {
    if (breadcrumbs !== undefined) {
      return breadcrumbs;
    }
    return autoMeta.breadcrumbs;
  });
</script>

<PageHeader
  title={resolvedTitle}
  subtitle={resolvedSubtitle}
  breadcrumbs={resolvedBreadcrumbs}
  {actions}
/>
