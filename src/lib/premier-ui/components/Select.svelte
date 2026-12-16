<script lang="ts">
  import type { SelectOption } from '../types';

  interface Props {
    label?: string;
    error?: string;
    hint?: string;
    value?: string | number;
    options: SelectOption[];
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    id?: string;
    class?: string;
    onchange?: (e: Event) => void;
  }

  const generatedId = $props.id();

  let {
    label,
    error,
    hint,
    value = $bindable(''),
    options = [],
    placeholder,
    required = false,
    disabled = false,
    id,
    class: className = '',
    onchange
  }: Props = $props();

  let selectId = $derived(id || `pn-select-${generatedId}`);
</script>

<div class="pn-select-group {className}">
  {#if label}
    <label class="pn-label" for={selectId}>
      {label}
      {#if required}<span class="required">*</span>{/if}
    </label>
  {/if}

  <select
    id={selectId}
    {disabled}
    {required}
    bind:value
    {onchange}
    class="pn-select"
    class:has-error={!!error}
  >
    {#if placeholder}
      <option value="" disabled>{placeholder}</option>
    {/if}
    {#each options as opt (opt.value)}
      <option value={opt.value}>{opt.label}</option>
    {/each}
  </select>

  {#if error}
    <span class="pn-error-msg">{error}</span>
  {:else if hint}
    <span class="pn-hint">{hint}</span>
  {/if}
</div>

<style>
  .pn-select-group {
    display: flex;
    flex-direction: column;
    gap: 5px;
    margin-bottom: 14px;
    text-align: left;
  }

  .pn-label {
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-ink);
  }

  .required {
    color: var(--pn-error);
    margin-left: 2px;
  }

  .pn-select {
    font-family: var(--pn-font-family);
    font-size: 14px;
    padding: 10px 14px;
    border: 1px solid var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-paper);
    color: var(--pn-ink);
    outline: none;
    cursor: pointer;
    transition: all var(--pn-transition);
  }

  .pn-select:focus {
    border-color: var(--pn-orange);
    box-shadow: 0 0 0 3px rgba(240, 130, 30, 0.16);
  }

  .pn-select.has-error {
    border-color: var(--pn-error);
  }

  .pn-error-msg {
    font-size: 12px;
    color: var(--pn-error);
  }

  .pn-hint {
    font-size: 12px;
    color: var(--pn-ink-soft);
  }
</style>
