<script lang="ts">
  import Button from './Button.svelte';
  import Card from './Card.svelte';
  import { BUTTON_VARIANTS, CARD_ACCENTS } from '../types';

  interface Props {
    title?: string;
    description?: string;
    userName?: string;
    roleSummary?: string;
    note?: string;
    primaryLabel?: string;
    secondaryLabel?: string;
    onPrimaryAction?: () => void;
    onSecondaryAction?: () => void;
  }

  let {
    title = 'Quyền Truy Cập Bị Từ Chối (403 Forbidden)',
    description = 'Tài khoản của bạn không có đủ quyền hạn được cấp để truy cập chức năng này.',
    userName,
    roleSummary,
    note,
    primaryLabel = 'Về Trang Chính',
    secondaryLabel = 'Quay lại Trang Trước',
    onPrimaryAction,
    onSecondaryAction
  }: Props = $props();
</script>

<div class="forbidden-page-container">
  <Card accent={CARD_ACCENTS.ORANGE}>
    <div class="forbidden-content">
      <div class="forbidden-code">403</div>
      <h2 class="forbidden-title">{title}</h2>
      <p class="forbidden-desc">{description}</p>

      {#if userName || roleSummary}
        <div class="account-summary-pill">
          {#if userName}
            <span>Tài khoản: <strong>{userName}</strong></span>
          {/if}
          {#if roleSummary}
            <span class="role-chip">Vai trò: {roleSummary}</span>
          {/if}
        </div>
      {/if}

      {#if note}
        <div class="permission-note">{note}</div>
      {/if}

      <div class="action-row">
        {#if onPrimaryAction}
          <Button variant={BUTTON_VARIANTS.PRIMARY} onclick={onPrimaryAction}>
            {primaryLabel}
          </Button>
        {/if}
        {#if onSecondaryAction}
          <Button variant={BUTTON_VARIANTS.SECONDARY} onclick={onSecondaryAction}>
            {secondaryLabel}
          </Button>
        {/if}
      </div>
    </div>
  </Card>
</div>

<style>
  .forbidden-page-container {
    max-width: 680px;
    margin: 40px auto;
    padding: 0 16px;
  }

  .forbidden-content {
    padding: 32px 16px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }

  .forbidden-code {
    font-size: 54px;
    font-weight: 800;
    letter-spacing: 2px;
    color: var(--pn-error);
    line-height: 1;
    font-family: monospace;
    background: var(--pn-error-bg);
    border: 1px solid #FCA5A5;
    padding: 8px 24px;
    border-radius: 12px;
  }

  .forbidden-title {
    font-size: 20px;
    font-weight: 700;
    color: var(--pn-ink);
    margin: 4px 0 0;
  }

  .forbidden-desc {
    font-size: 14.5px;
    color: var(--pn-ink-soft);
    max-width: 500px;
    margin: 0;
    line-height: 1.55;
  }

  .account-summary-pill {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    background: #FAF6F0;
    border: 1px solid var(--pn-line);
    padding: 6px 16px;
    border-radius: 20px;
    font-size: 13px;
    color: var(--pn-ink);
  }

  .role-chip {
    color: var(--pn-orange);
    font-weight: 600;
  }

  .permission-note {
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .action-row {
    display: flex;
    gap: 12px;
    margin-top: 14px;
    flex-wrap: wrap;
    justify-content: center;
  }
</style>
