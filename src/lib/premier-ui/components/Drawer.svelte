<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    open?: boolean;
    title?: string;
    subtitle?: string;
    size?: 'md' | 'lg' | 'xl';
    class?: string;
    onclose?: () => void;
    headerExtra?: Snippet;
    footer?: Snippet;
    children?: Snippet;
  }

  let {
    open = $bindable(false),
    title,
    subtitle,
    size = 'lg',
    class: className = '',
    onclose,
    headerExtra,
    footer,
    children
  }: Props = $props();

  function handleClose() {
    open = false;
    if (onclose) {
      onclose();
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && open) {
      handleClose();
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="pn-drawer-backdrop"
    onclick={(e) => {
      if (e.target === e.currentTarget) {
        handleClose();
      }
    }}
    role="presentation"
  >
    <div
      class="pn-drawer pn-drawer--{size} {className}"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
    >
      <div class="pn-drawer__header">
        <div class="pn-drawer__title-group">
          {#if title}
            <h3 class="pn-drawer__title">{title}</h3>
          {/if}
          {#if subtitle}
            <p class="pn-drawer__subtitle">{subtitle}</p>
          {/if}
        </div>
        <div class="pn-drawer__header-actions">
          {#if headerExtra}
            {@render headerExtra()}
          {/if}
          <button
            type="button"
            class="pn-drawer__close"
            onclick={handleClose}
            aria-label="Đóng bảng chi tiết"
          >
            &times;
          </button>
        </div>
      </div>

      <div class="pn-drawer__body">
        {#if children}
          {@render children()}
        {/if}
      </div>

      {#if footer}
        <div class="pn-drawer__footer">
          {@render footer()}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .pn-drawer-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(43, 33, 22, 0.38);
    backdrop-filter: blur(2px);
    display: flex;
    justify-content: flex-end;
    z-index: 980;
    animation: pn-drawer-fade 0.16s ease-out;
  }

  .pn-drawer {
    background: var(--pn-paper);
    border-left: 1px solid var(--pn-line);
    box-shadow: -12px 0 36px rgba(43, 33, 22, 0.16);
    height: 100vh;
    width: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    animation: pn-drawer-slide 0.22s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .pn-drawer--md {
    max-width: 520px;
  }

  .pn-drawer--lg {
    max-width: 680px;
  }

  .pn-drawer--xl {
    max-width: 820px;
  }

  .pn-drawer__header {
    padding: 16px 24px;
    border-bottom: 1px solid var(--pn-line);
    background: var(--pn-sidebar-bg);
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 14px;
    flex-shrink: 0;
  }

  .pn-drawer__title-group {
    min-width: 0;
  }

  .pn-drawer__title {
    margin: 0;
    font-size: 16.5px;
    font-weight: 800;
    color: var(--pn-ink);
    line-height: 1.3;
  }

  .pn-drawer__subtitle {
    margin: 4px 0 0;
    font-size: 12.5px;
    color: var(--pn-ink-soft);
  }

  .pn-drawer__header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .pn-drawer__close {
    background: transparent;
    border: 1px solid transparent;
    font-size: 22px;
    line-height: 1;
    color: var(--pn-ink-soft);
    cursor: pointer;
    border-radius: 6px;
    padding: 3px 9px;
    transition: all var(--pn-transition);
  }

  .pn-drawer__close:hover {
    background: rgba(43, 33, 22, 0.08);
    color: var(--pn-ink);
  }

  .pn-drawer__body {
    flex: 1;
    overflow-y: auto;
    padding: 20px 24px;
    background: var(--pn-cream);
  }

  .pn-drawer__footer {
    padding: 14px 24px;
    border-top: 1px solid var(--pn-line);
    background: var(--pn-paper);
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }

  @keyframes pn-drawer-fade {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @keyframes pn-drawer-slide {
    from {
      transform: translateX(28px);
      opacity: 0.7;
    }
    to {
      transform: translateX(0);
      opacity: 1;
    }
  }
</style>
