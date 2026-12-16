<script lang="ts">
  import type { Permission } from '$features/company';
  import { getModuleMeta } from '../identity.constants';
  import { groupPermissionsByModule } from '../identity.utils';

  interface Props {
    permissions: Permission[];
    selectedIds?: number[];
    readonly?: boolean;
    showSummary?: boolean;
    summaryLabel?: string;
    emptyText?: string;
    onchange?: (nextIds: number[]) => void;
  }

  let {
    permissions = [],
    selectedIds = $bindable<number[]>([]),
    readonly = false,
    showSummary = true,
    summaryLabel = 'Đã chọn',
    emptyText = 'Không có quyền hạn nào để hiển thị.',
    onchange
  }: Props = $props();

  let groupedPermissions = $derived(groupPermissionsByModule(permissions));

  function updateIds(nextIds: number[]) {
    selectedIds = nextIds;
    if (onchange) {
      onchange(nextIds);
    }
  }

  function handleTogglePermission(permId: number) {
    if (readonly) {
      return;
    }
    if (selectedIds.includes(permId)) {
      updateIds(selectedIds.filter((id) => id !== permId));
    } else {
      updateIds([...selectedIds, permId]);
    }
  }

  function isModuleAllSelected(modPerms: Permission[]): boolean {
    if (modPerms.length === 0) {
      return false;
    }
    return modPerms.every((p) => selectedIds.includes(p.id));
  }

  function handleToggleModule(modPerms: Permission[]) {
    if (readonly) {
      return;
    }
    const ids = modPerms.map((p) => p.id);
    if (isModuleAllSelected(modPerms)) {
      updateIds(selectedIds.filter((id) => !ids.includes(id)));
    } else {
      updateIds(Array.from(new Set([...selectedIds, ...ids])));
    }
  }
</script>

{#if permissions.length === 0}
  <div class="pm-empty">{emptyText}</div>
{:else}
  {#if showSummary}
    <div class="pm-summary">
      <span>
        {summaryLabel}: <strong>{selectedIds.length}</strong> / {permissions.length} quyền hệ thống
      </span>
    </div>
  {/if}

  <div class="pm-modules-stack">
    {#each Object.entries(groupedPermissions) as [modKey, modPerms] (modKey)}
      {@const meta = getModuleMeta(modKey)}
      {@const allSelected = isModuleAllSelected(modPerms)}
      <div class="pm-module-card">
        <div class="pm-module-header">
          <div class="pm-module-title-wrap">
            <span class="pm-color-dot" style="background-color: {meta.color};"></span>
            <span class="pm-module-title">{meta.label}</span>
          </div>
          {#if !readonly}
            <button
              type="button"
              class="pm-select-all"
              onclick={() => handleToggleModule(modPerms)}
            >
              {#if allSelected}Bỏ chọn tất cả{:else}Chọn tất cả{/if}
            </button>
          {/if}
        </div>

        <div class="pm-checkbox-grid">
          {#each modPerms as p (p.id)}
            {@const checked = selectedIds.includes(p.id)}
            {#if readonly}
              <div class="pm-item pm-item--readonly" class:is-active={checked}>
                <span class="pm-dot-indicator" class:is-checked={checked}></span>
                <div class="pm-item-body">
                  <div class="pm-name">{p.name}</div>
                  {#if p.description}
                    <div class="pm-desc">{p.description}</div>
                  {/if}
                </div>
              </div>
            {:else}
              <label class="pm-item" class:is-active={checked}>
                <input
                  type="checkbox"
                  class="pm-checkbox"
                  {checked}
                  onchange={() => handleTogglePermission(p.id)}
                />
                <div class="pm-item-body">
                  <div class="pm-name">{p.name}</div>
                  {#if p.description}
                    <div class="pm-desc">{p.description}</div>
                  {/if}
                </div>
              </label>
            {/if}
          {/each}
        </div>
      </div>
    {/each}
  </div>
{/if}

<style>
  .pm-empty {
    padding: 20px;
    text-align: center;
    font-size: 13px;
    color: var(--pn-ink-soft);
    font-style: italic;
  }

  .pm-summary {
    background: #FAF7F2;
    border: 1px dashed var(--pn-line);
    border-radius: var(--pn-radius);
    padding: 8px 12px;
    font-size: 12.5px;
    color: var(--pn-ink);
    margin-bottom: 14px;
  }

  .pm-modules-stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .pm-module-card {
    border: 1px solid var(--pn-line);
    border-radius: 8px;
    padding: 12px 14px;
    background: var(--pn-paper);
  }

  .pm-module-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
    padding-bottom: 6px;
    border-bottom: 1px dashed var(--pn-line);
  }

  .pm-module-title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .pm-color-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .pm-module-title {
    font-size: 12.5px;
    font-weight: 800;
    color: var(--pn-ink);
    text-transform: uppercase;
  }

  .pm-select-all {
    background: none;
    border: none;
    font-size: 11.5px;
    color: var(--pn-orange);
    font-weight: 700;
    cursor: pointer;
    text-decoration: underline;
    padding: 0;
  }

  .pm-checkbox-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 8px;
  }

  .pm-item {
    border: 1px solid var(--pn-line);
    border-radius: 6px;
    padding: 8px 10px;
    display: flex;
    align-items: flex-start;
    gap: 8px;
    background: #FAFAFA;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .pm-item:hover {
    background: var(--pn-paper);
    border-color: var(--pn-orange);
  }

  .pm-item.is-active {
    background: #FFF8F0;
    border-color: var(--pn-orange);
  }

  .pm-item--readonly {
    cursor: default;
  }

  .pm-item--readonly:hover {
    border-color: var(--pn-line);
  }

  .pm-checkbox {
    margin-top: 3px;
    accent-color: var(--pn-orange);
    cursor: pointer;
    flex-shrink: 0;
  }

  .pm-dot-indicator {
    width: 8px;
    height: 8px;
    margin-top: 5px;
    border-radius: 50%;
    background: var(--pn-line-dark);
    flex-shrink: 0;
  }

  .pm-dot-indicator.is-checked {
    background: var(--pn-orange);
  }

  .pm-item-body {
    min-width: 0;
  }

  .pm-name {
    font-size: 12px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .pm-desc {
    font-size: 10.5px;
    color: var(--pn-ink-soft);
    margin-top: 2px;
    line-height: 1.25;
  }
</style>
