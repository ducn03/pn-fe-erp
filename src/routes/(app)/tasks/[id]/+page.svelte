<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { Button, Card, toast, BUTTON_SIZES, BUTTON_VARIANTS } from '$ui';
  import { PermissionCode } from '$core/constants';
  import { authStore } from '$core/stores';
  import { getErrorMessage } from '$core/utils';
  import { AccessDenied } from '$features/auth';
  import { AppPageHeader } from '$features/navigation';
  import { getTaskDetail, TaskWorkspacePanel, type TaskDetail } from '$features/tasks';

  interface Props {
    data: { taskId: string };
  }

  let { data }: Props = $props();

  let canView = $derived(
    authStore.isAdmin || authStore.hasPermission(PermissionCode.TASK_VIEW)
  );

  let loading = $state(false);
  let detail = $state<TaskDetail | null>(null);

  let pageHeadTitle = $derived.by(() => {
    if (detail) {
      return `${detail.task.code} - ${detail.task.title}`;
    }
    return 'Chi Tiết Công Việc';
  });

  let headerTitle = $derived.by(() => {
    if (detail) {
      return `${detail.task.code}: ${detail.task.title}`;
    }
    return 'Chi tiết công việc';
  });

  let headerSubtitle = $derived.by(() => {
    if (detail) {
      return `Người giao: ${detail.task.creatorName} → Người thực hiện: ${detail.task.assigneeName}`;
    }
    return undefined;
  });

  async function loadDetail() {
    if (!canView) {
      return;
    }
    loading = true;
    try {
      detail = await getTaskDetail(data.taskId);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể tải chi tiết công việc'));
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    loadDetail();
  });
</script>

<svelte:head>
  <title>{pageHeadTitle} | Premier Nuts ERP</title>
</svelte:head>

{#if !canView}
  <AccessDenied requiredPermission={PermissionCode.TASK_VIEW} />
{:else}
  <div class="task-full-page">
    <AppPageHeader
      title={headerTitle}
      subtitle={headerSubtitle}
      leafLabel={detail?.task.code || data.taskId}
    >
      {#snippet actions()}
        <Button variant={BUTTON_VARIANTS.OUTLINE} size={BUTTON_SIZES.SM} onclick={() => goto('/tasks')}>
          ← Danh sách việc
        </Button>
        <Button variant={BUTTON_VARIANTS.OUTLINE} size={BUTTON_SIZES.SM} onclick={loadDetail} loading={loading}>
          Làm mới
        </Button>
      {/snippet}
    </AppPageHeader>

    {#if detail}
      <TaskWorkspacePanel {detail} layout="page" onChanged={loadDetail} />
    {:else if loading}
      <Card>
        <div class="loading-box">Đang tải chi tiết công việc...</div>
      </Card>
    {/if}
  </div>
{/if}

<style>
  .task-full-page {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .loading-box {
    text-align: center;
    padding: 40px 20px;
    font-size: 13.5px;
    color: var(--pn-ink-soft);
  }
</style>
