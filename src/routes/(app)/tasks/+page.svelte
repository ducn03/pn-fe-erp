<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import {
    Badge,
    Button,
    Card,
    Drawer,
    Input,
    Modal,
    Select,
    Table,
    toast,
    BADGE_VARIANTS,
    BUTTON_SIZES,
    BUTTON_VARIANTS,
    type SelectOption
  } from '$ui';
  import { PermissionCode } from '$core/constants';
  import { authStore } from '$core/stores';
  import { DateHelper, getErrorMessage, StringHelper } from '$core/utils';
  import { AccessDenied } from '$features/auth';
  import { AppPageHeader } from '$features/navigation';
  import {
    createTask,
    formatFileSize,
    getDueCountdown,
    getPersonInitials,
    getTaskAssignees,
    getTaskDetail,
    getTaskPriorityMeta,
    getTasks,
    getTaskStatusMeta,
    getTaskSummary,
    TaskPriority,
    TaskScope,
    TaskStatus,
    TaskWorkspacePanel,
    updateTaskStatus,
    uploadTaskAttachments,
    type AssigneeOption,
    type TaskDetail,
    type TaskItem,
    type TaskSummary
  } from '$features/tasks';

  const VIEW_TABLE = 'TABLE';
  const VIEW_KANBAN = 'KANBAN';

  let canView = $derived(
    authStore.isAdmin || authStore.hasPermission(PermissionCode.TASK_VIEW)
  );

  let canCreate = $derived(
    authStore.isAdmin ||
      authStore.hasPermission(PermissionCode.TASK_CREATE) ||
      authStore.hasPermission(PermissionCode.TASK_MANAGE)
  );

  let canManageAll = $derived(
    authStore.isAdmin || authStore.hasPermission(PermissionCode.TASK_MANAGE)
  );

  let loading = $state(false);
  let tasks = $state<TaskItem[]>([]);
  let summary = $state<TaskSummary | null>(null);
  let assignees = $state<AssigneeOption[]>([]);

  let activeScope = $state<string>(TaskScope.ASSIGNED_TO_ME);
  let filterStatus = $state<string>('ALL');
  let filterOverdueOnly = $state(false);
  let filterPriority = $state<string>('ALL');
  let filterKeyword = $state('');
  let viewMode = $state<string>(VIEW_TABLE);

  // Slide-over Task Drawer
  let drawerOpen = $state(false);
  let drawerLoading = $state(false);
  let selectedTaskDetail = $state<TaskDetail | null>(null);

  // Kanban Drag & Drop state
  let draggingTaskId = $state<number | null>(null);
  let dragOverCol = $state<string | null>(null);
  let movingTaskId = $state<number | null>(null);

  // Create Task Modal
  let createModalOpen = $state(false);
  let creating = $state(false);
  let formTitle = $state('');
  let formDescription = $state('');
  let formAssigneeId = $state<string>('');
  let formPriority = $state<string>(TaskPriority.MEDIUM);
  let formDueDate = $state('');
  let formFiles = $state<File[]>([]);

  const priorityFilterOptions: SelectOption[] = [
    { value: 'ALL', label: 'Mọi ưu tiên' },
    { value: TaskPriority.URGENT, label: 'Khẩn cấp' },
    { value: TaskPriority.HIGH, label: 'Cao' },
    { value: TaskPriority.MEDIUM, label: 'Trung bình' },
    { value: TaskPriority.LOW, label: 'Thấp' }
  ];

  const priorityCreateOptions: SelectOption[] = [
    { value: TaskPriority.LOW, label: 'Thấp' },
    { value: TaskPriority.MEDIUM, label: 'Trung bình' },
    { value: TaskPriority.HIGH, label: 'Cao' },
    { value: TaskPriority.URGENT, label: 'Khẩn cấp' }
  ];

  let assigneeOptions = $derived<SelectOption[]>(
    assignees.map((item) => {
      let rolePart = '';
      if (item.jobTitle) {
        rolePart = ` — ${item.jobTitle}`;
      }
      let deptPart = '';
      if (item.departmentName) {
        deptPart = ` (${item.departmentName})`;
      }
      return {
        value: String(item.id),
        label: `${item.fullName}${rolePart}${deptPart}`
      };
    })
  );

  let todoTasks = $derived(tasks.filter((t) => t.taskStatus === TaskStatus.TODO));
  let inProgressTasks = $derived(
    tasks.filter(
      (t) => t.taskStatus === TaskStatus.IN_PROGRESS || t.taskStatus === TaskStatus.CHANGES_REQUESTED
    )
  );
  let inReviewTasks = $derived(tasks.filter((t) => t.taskStatus === TaskStatus.IN_REVIEW));
  let doneTasks = $derived(tasks.filter((t) => t.taskStatus === TaskStatus.DONE));

  let drawerTitle = $derived.by(() => {
    if (!selectedTaskDetail) {
      return 'Chi tiết công việc';
    }
    return `${selectedTaskDetail.task.code}: ${selectedTaskDetail.task.title}`;
  });

  let drawerSubtitle = $derived.by(() => {
    if (!selectedTaskDetail) {
      return undefined;
    }
    return `${selectedTaskDetail.task.creatorName} → ${selectedTaskDetail.task.assigneeName}`;
  });

  let activeKpiKey = $derived.by(() => {
    if (filterOverdueOnly) {
      return 'OVERDUE';
    }
    return filterStatus;
  });

  function getPriorityStripeClass(priority?: string): string {
    switch (priority) {
      case TaskPriority.URGENT:
        return 'prio-urgent';
      case TaskPriority.HIGH:
        return 'prio-high';
      case TaskPriority.MEDIUM:
        return 'prio-medium';
      default:
        return 'prio-low';
    }
  }

  function handleKanbanDragStart(event: DragEvent, task: TaskItem) {
    draggingTaskId = task.id;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(task.id));
    }
  }

  function handleKanbanDragEnd() {
    draggingTaskId = null;
    dragOverCol = null;
  }

  function handleKanbanDragOver(event: DragEvent, targetColStatus: string) {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    dragOverCol = targetColStatus;
  }

  function handleKanbanDragLeave(event: DragEvent, colStatus: string) {
    const current = event.currentTarget as HTMLElement;
    const related = event.relatedTarget as Node | null;
    if (related && current.contains(related)) {
      return;
    }
    if (dragOverCol === colStatus) {
      dragOverCol = null;
    }
  }

  async function handleKanbanDrop(event: DragEvent, targetStatus: string) {
    event.preventDefault();
    dragOverCol = null;

    let droppedId = draggingTaskId;
    if (droppedId === null && event.dataTransfer) {
      const raw = event.dataTransfer.getData('text/plain');
      const parsed = Number(raw);
      if (!Number.isNaN(parsed) && parsed > 0) {
        droppedId = parsed;
      }
    }
    draggingTaskId = null;
    if (droppedId === null) {
      return;
    }

    const draggedTask = tasks.find((t) => t.id === droppedId);
    if (!draggedTask) {
      return;
    }

    // Ignore drop onto same column
    const isSameCol =
      draggedTask.taskStatus === targetStatus ||
      (targetStatus === TaskStatus.IN_PROGRESS &&
        draggedTask.taskStatus === TaskStatus.CHANGES_REQUESTED);
    if (isSameCol) {
      return;
    }

    let nextProgress = draggedTask.progressPercent;
    if (targetStatus === TaskStatus.TODO) {
      nextProgress = 0;
    } else if (targetStatus === TaskStatus.IN_PROGRESS && nextProgress < 25) {
      nextProgress = 25;
    } else if (targetStatus === TaskStatus.IN_REVIEW && nextProgress < 90) {
      nextProgress = 90;
    } else if (targetStatus === TaskStatus.DONE) {
      nextProgress = 100;
    }

    // Optimistic UI update
    const previousTasks = tasks;
    movingTaskId = draggedTask.id;
    tasks = tasks.map((t) => {
      if (t.id === draggedTask.id) {
        return { ...t, taskStatus: targetStatus, progressPercent: nextProgress };
      }
      return t;
    });

    try {
      await updateTaskStatus(draggedTask.id, {
        taskStatus: targetStatus,
        progressPercent: nextProgress
      });
      const targetMeta = getTaskStatusMeta(targetStatus);
      toast.success(`Đã chuyển ${draggedTask.code} sang "${targetMeta.label}".`);
      await loadTasksData();
    } catch (err) {
      tasks = previousTasks;
      toast.error(getErrorMessage(err, 'Không thể đổi trạng thái công việc'));
    } finally {
      movingTaskId = null;
    }
  }

  async function loadTasksData() {
    if (!canView) {
      return;
    }
    loading = true;
    try {
      const [taskList, summaryData] = await Promise.all([
        getTasks({
          scope: activeScope,
          taskStatus: filterStatus,
          priority: filterPriority,
          overdueOnly: filterOverdueOnly,
          keyword: StringHelper.trim(filterKeyword)
        }),
        getTaskSummary(activeScope)
      ]);
      tasks = taskList;
      summary = summaryData;
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể tải danh sách công việc'));
    } finally {
      loading = false;
    }
  }

  async function loadAssignees() {
    try {
      assignees = await getTaskAssignees();
    } catch {
      assignees = [];
    }
  }

  function switchScope(scope: string) {
    activeScope = scope;
    filterStatus = 'ALL';
    filterOverdueOnly = false;
    loadTasksData();
  }

  function applyKpiFilter(status: string, overdueOnly: boolean) {
    filterStatus = status;
    filterOverdueOnly = overdueOnly;
    loadTasksData();
  }

  async function openTaskDrawer(taskId: number) {
    drawerOpen = true;
    drawerLoading = true;
    try {
      selectedTaskDetail = await getTaskDetail(taskId);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể tải chi tiết công việc'));
      drawerOpen = false;
    } finally {
      drawerLoading = false;
    }
  }

  async function handleDrawerChanged() {
    await loadTasksData();
    if (selectedTaskDetail) {
      try {
        selectedTaskDetail = await getTaskDetail(selectedTaskDetail.task.id);
      } catch {
        // ignore
      }
    }
  }

  function openCreateModal() {
    formTitle = '';
    formDescription = '';
    formAssigneeId = '';
    formPriority = TaskPriority.MEDIUM;
    formDueDate = '';
    formFiles = [];
    createModalOpen = true;
    if (assignees.length === 0) {
      loadAssignees();
    }
  }

  function setQuickDueOffset(daysAhead: number) {
    const dt = new Date();
    dt.setDate(dt.getDate() + daysAhead);
    dt.setHours(17, 30, 0, 0);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    formDueDate = `${y}-${m}-${d}T17:30`;
  }

  function handleAttachmentChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      formFiles = [...formFiles, ...Array.from(input.files)];
      input.value = '';
    }
  }

  function removeCreateFile(index: number) {
    formFiles = formFiles.filter((_, idx) => idx !== index);
  }

  async function handleCreateTask() {
    if (StringHelper.isBlank(formTitle)) {
      toast.error('Vui lòng nhập tiêu đề công việc.');
      return;
    }
    const parsedAssigneeId = Number(formAssigneeId);
    if (!parsedAssigneeId || Number.isNaN(parsedAssigneeId)) {
      toast.error('Vui lòng chọn nhân sự thực hiện.');
      return;
    }

    creating = true;
    try {
      const selectedAssignee = assignees.find((a) => a.id === parsedAssigneeId);
      let isoDueDate: string | null = null;
      if (StringHelper.isNotBlank(formDueDate)) {
        const dt = new Date(formDueDate);
        if (!Number.isNaN(dt.getTime())) {
          isoDueDate = dt.toISOString();
        }
      }

      const created = await createTask({
        title: StringHelper.trim(formTitle),
        description: StringHelper.trim(formDescription),
        priority: formPriority,
        assigneeId: parsedAssigneeId,
        departmentId: selectedAssignee?.departmentId,
        dueDate: isoDueDate
      });

      if (formFiles.length > 0) {
        await uploadTaskAttachments(created.id, formFiles);
      }

      toast.success(`Đã giao việc ${created.code} cho ${created.assigneeName}.`);
      createModalOpen = false;
      await loadTasksData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể tạo công việc mới'));
    } finally {
      creating = false;
    }
  }

  onMount(() => {
    if (canManageAll) {
      activeScope = TaskScope.ALL;
    }
    loadTasksData();
    if (canCreate) {
      loadAssignees();
    }
  });
</script>

<svelte:head>
  <title>Giao Việc &amp; Tiến Độ | Premier Nuts ERP</title>
</svelte:head>

{#if !canView}
  <AccessDenied requiredPermission={PermissionCode.TASK_VIEW} />
{:else}
  <div class="tasks-workspace">
    <AppPageHeader>
      {#snippet actions()}
        <Button
          variant={BUTTON_VARIANTS.OUTLINE}
          size={BUTTON_SIZES.SM}
          onclick={loadTasksData}
          loading={loading}
        >
          Làm mới
        </Button>
        {#if canCreate}
          <Button
            variant={BUTTON_VARIANTS.PRIMARY}
            size={BUTTON_SIZES.SM}
            onclick={openCreateModal}
          >
            + Giao việc mới
          </Button>
        {/if}
      {/snippet}
    </AppPageHeader>

    <!-- Compact Clickable Status Metric Strip (Acts as instant 1-click filter!) -->
    {#if summary}
      <div class="metric-strip">
        <button
          type="button"
          class="metric-btn"
          class:is-active={activeKpiKey === 'ALL'}
          onclick={() => applyKpiFilter('ALL', false)}
        >
          <span class="metric-btn__label">Tất cả</span>
          <strong class="metric-btn__num">{summary.total}</strong>
        </button>

        <button
          type="button"
          class="metric-btn"
          class:is-active={activeKpiKey === TaskStatus.TODO}
          onclick={() => applyKpiFilter(TaskStatus.TODO, false)}
        >
          <span class="metric-btn__label">Mới giao</span>
          <strong class="metric-btn__num">{summary.todo}</strong>
        </button>

        <button
          type="button"
          class="metric-btn"
          class:is-active={activeKpiKey === TaskStatus.IN_PROGRESS}
          onclick={() => applyKpiFilter(TaskStatus.IN_PROGRESS, false)}
        >
          <span class="metric-btn__label">Đang thực hiện</span>
          <strong class="metric-btn__num metric-btn__num--orange">{summary.inProgress}</strong>
        </button>

        <button
          type="button"
          class="metric-btn"
          class:is-active={activeKpiKey === TaskStatus.IN_REVIEW}
          onclick={() => applyKpiFilter(TaskStatus.IN_REVIEW, false)}
        >
          <span class="metric-btn__label">Chờ duyệt kết quả</span>
          <strong class="metric-btn__num metric-btn__num--amber">{summary.inReview}</strong>
        </button>

        <button
          type="button"
          class="metric-btn"
          class:is-active={activeKpiKey === TaskStatus.DONE}
          onclick={() => applyKpiFilter(TaskStatus.DONE, false)}
        >
          <span class="metric-btn__label">Hoàn thành</span>
          <strong class="metric-btn__num metric-btn__num--green">{summary.done}</strong>
        </button>

        <button
          type="button"
          class="metric-btn"
          class:is-active={activeKpiKey === 'OVERDUE'}
          onclick={() => applyKpiFilter('ALL', true)}
        >
          <span class="metric-btn__label">Quá hạn</span>
          <strong class="metric-btn__num metric-btn__num--red">{summary.overdue}</strong>
        </button>

        <button
          type="button"
          class="metric-btn"
          class:is-active={activeKpiKey === TaskStatus.CANCELLED}
          onclick={() => applyKpiFilter(TaskStatus.CANCELLED, false)}
        >
          <span class="metric-btn__label">Đã hủy</span>
          <strong class="metric-btn__num metric-btn__num--muted">✕</strong>
        </button>
      </div>
    {/if}

    <!-- Unified Single-Row Toolbar -->
    <div class="task-toolbar">
      <div class="toolbar-left">
        <div class="segmented" role="group" aria-label="Phạm vi công việc">
          <button
            type="button"
            class="seg-btn"
            class:is-active={activeScope === TaskScope.ASSIGNED_TO_ME}
            onclick={() => switchScope(TaskScope.ASSIGNED_TO_ME)}
          >
            Việc của tôi
          </button>
          <button
            type="button"
            class="seg-btn"
            class:is-active={activeScope === TaskScope.CREATED_BY_ME}
            onclick={() => switchScope(TaskScope.CREATED_BY_ME)}
          >
            Tôi đã giao
          </button>
          {#if canManageAll}
            <button
              type="button"
              class="seg-btn"
              class:is-active={activeScope === TaskScope.ALL}
              onclick={() => switchScope(TaskScope.ALL)}
            >
              Toàn công ty
            </button>
          {/if}
        </div>

        <input
          type="text"
          class="search-box"
          placeholder="Tìm mã PN-0001, tiêu đề, người làm..."
          bind:value={filterKeyword}
          onkeydown={(e) => {
            if (e.key === 'Enter') loadTasksData();
          }}
        />

        <select class="prio-select" bind:value={filterPriority} onchange={loadTasksData}>
          {#each priorityFilterOptions as opt (opt.value)}
            <option value={opt.value}>{opt.label}</option>
          {/each}
        </select>
      </div>

      <div class="segmented" role="group" aria-label="Chế độ hiển thị">
        <button
          type="button"
          class="seg-btn"
          class:is-active={viewMode === VIEW_TABLE}
          onclick={() => (viewMode = VIEW_TABLE)}
        >
          ☰ Danh sách
        </button>
        <button
          type="button"
          class="seg-btn"
          class:is-active={viewMode === VIEW_KANBAN}
          onclick={() => (viewMode = VIEW_KANBAN)}
        >
          ▦ Kanban
        </button>
      </div>
    </div>

    {#if tasks.length === 0 && !loading}
      <Card>
        <div class="empty-state">
          <div class="empty-state__title">Chưa có công việc nào khớp bộ lọc</div>
          <p class="empty-state__desc">
            Nhấn <strong>+ Giao việc mới</strong> để giao việc cho nhân sự. Người nhận sẽ thấy thông báo ngay trên chuông tiêu đề và có thể kéo-thả tệp kết quả trực tiếp.
          </p>
        </div>
      </Card>
    {:else if viewMode === VIEW_TABLE}
      <div class="table-hint">Bấm vào bất kỳ công việc nào để mở nhanh bảng xử lý, nộp kết quả hoặc duyệt ngay bên phải.</div>
      <Table compact={true}>
        <thead>
          <tr>
            <th>Công việc</th>
            <th>Người thực hiện</th>
            <th>Trạng thái</th>
            <th>Tiến độ</th>
            <th>Thời hạn</th>
            <th class="col-center">Kết quả</th>
          </tr>
        </thead>
        <tbody>
          {#each tasks as task (task.id)}
            {@const statusMeta = getTaskStatusMeta(task.taskStatus)}
            {@const priorityMeta = getTaskPriorityMeta(task.priority)}
            {@const dueInfo = getDueCountdown(task.dueDate, task.overdue, task.taskStatus)}
            <tr
              class="clickable-row"
              class:row-selected={selectedTaskDetail?.task.id === task.id && drawerOpen}
              onclick={() => openTaskDrawer(task.id)}
            >
              <td>
                <div class="task-title-cell">
                  <span class="prio-dot {getPriorityStripeClass(task.priority)}" title={`Ưu tiên: ${priorityMeta.label}`}></span>
                  <div>
                    <div class="task-row-title">
                      <span class="task-code">{task.code}</span>
                      <span>{task.title}</span>
                    </div>
                    <div class="task-row-sub">
                      Giao bởi <strong>{task.creatorName}</strong>
                      {#if task.departmentName}
                        · {task.departmentName}
                      {/if}
                    </div>
                  </div>
                </div>
              </td>
              <td>
                <div class="assignee-cell">
                  <span class="avatar-xs">{getPersonInitials(task.assigneeName)}</span>
                  <div>
                    <div class="cell-primary">{task.assigneeName}</div>
                    {#if task.assigneeJobTitle}
                      <div class="task-row-sub">{task.assigneeJobTitle}</div>
                    {/if}
                  </div>
                </div>
              </td>
              <td>
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              </td>
              <td>
                <div class="prog-cell">
                  <div class="prog-track">
                    <div class="prog-fill" style={`width: ${task.progressPercent}%;`}></div>
                  </div>
                  <span class="prog-num">{task.progressPercent}%</span>
                </div>
              </td>
              <td>
                <div class="due-pill due-pill--{dueInfo.tone}">{dueInfo.label}</div>
                {#if task.dueDate}
                  <div class="task-row-sub">{DateHelper.formatDate(task.dueDate)}</div>
                {/if}
              </td>
              <td class="col-center">
                {#if task.submissionCount > 0}
                  <span class="sub-count-pill">📎 {task.submissionCount} lần nộp</span>
                {:else}
                  <span class="task-row-sub">Chưa nộp</span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </Table>
    {:else}
      <!-- KANBAN BOARD (DRAG & DROP) -->
      <div class="table-hint">Kéo thả thẻ công việc giữa các cột để chuyển trạng thái nhanh, hoặc bấm vào thẻ để xem chi tiết &amp; nộp kết quả.</div>
      <div class="kanban-grid">
        <div
          class="kb-col"
          class:kb-col--drop-active={dragOverCol === TaskStatus.TODO}
          role="region"
          aria-label="Cột Mới giao"
          ondragover={(e) => handleKanbanDragOver(e, TaskStatus.TODO)}
          ondragleave={(e) => handleKanbanDragLeave(e, TaskStatus.TODO)}
          ondrop={(e) => handleKanbanDrop(e, TaskStatus.TODO)}
        >
          <div class="kb-col__head">
            <span>Mới giao</span>
            <span class="kb-count">{todoTasks.length}</span>
          </div>
          <div class="kb-list">
            {#each todoTasks as task (task.id)}
              {@const dueInfo = getDueCountdown(task.dueDate, task.overdue, task.taskStatus)}
              <button
                type="button"
                draggable="true"
                class="kb-card {getPriorityStripeClass(task.priority)}"
                class:kb-card--dragging={draggingTaskId === task.id || movingTaskId === task.id}
                ondragstart={(e) => handleKanbanDragStart(e, task)}
                ondragend={handleKanbanDragEnd}
                onclick={() => openTaskDrawer(task.id)}
              >
                <div class="kb-card__top">
                  <span class="task-code">{task.code}</span>
                  <span class="due-pill due-pill--{dueInfo.tone}">{dueInfo.label}</span>
                </div>
                <div class="kb-card__title">{task.title}</div>
                <div class="kb-card__foot">
                  <span class="kb-person">
                    <span class="avatar-xxs">{getPersonInitials(task.assigneeName)}</span>
                    {task.assigneeName}
                  </span>
                </div>
              </button>
            {/each}
            {#if todoTasks.length === 0}
              <div class="kb-empty-drop">Thả thẻ vào đây</div>
            {/if}
          </div>
        </div>

        <div
          class="kb-col"
          class:kb-col--drop-active={dragOverCol === TaskStatus.IN_PROGRESS}
          role="region"
          aria-label="Cột Đang làm"
          ondragover={(e) => handleKanbanDragOver(e, TaskStatus.IN_PROGRESS)}
          ondragleave={(e) => handleKanbanDragLeave(e, TaskStatus.IN_PROGRESS)}
          ondrop={(e) => handleKanbanDrop(e, TaskStatus.IN_PROGRESS)}
        >
          <div class="kb-col__head">
            <span>Đang làm / Cần sửa</span>
            <span class="kb-count">{inProgressTasks.length}</span>
          </div>
          <div class="kb-list">
            {#each inProgressTasks as task (task.id)}
              {@const dueInfo = getDueCountdown(task.dueDate, task.overdue, task.taskStatus)}
              <button
                type="button"
                draggable="true"
                class="kb-card {getPriorityStripeClass(task.priority)}"
                class:kb-card--dragging={draggingTaskId === task.id || movingTaskId === task.id}
                ondragstart={(e) => handleKanbanDragStart(e, task)}
                ondragend={handleKanbanDragEnd}
                onclick={() => openTaskDrawer(task.id)}
              >
                <div class="kb-card__top">
                  <span class="task-code">{task.code}</span>
                  {#if task.taskStatus === TaskStatus.CHANGES_REQUESTED}
                    <Badge variant={BADGE_VARIANTS.ERROR}>Cần sửa</Badge>
                  {:else}
                    <span class="due-pill due-pill--{dueInfo.tone}">{dueInfo.label}</span>
                  {/if}
                </div>
                <div class="kb-card__title">{task.title}</div>
                <div class="prog-cell">
                  <div class="prog-track">
                    <div class="prog-fill" style={`width: ${task.progressPercent}%;`}></div>
                  </div>
                  <span class="prog-num">{task.progressPercent}%</span>
                </div>
                <div class="kb-card__foot">
                  <span class="kb-person">
                    <span class="avatar-xxs">{getPersonInitials(task.assigneeName)}</span>
                    {task.assigneeName}
                  </span>
                  {#if task.submissionCount > 0}
                    <span class="sub-count-pill">📎 {task.submissionCount}</span>
                  {/if}
                </div>
              </button>
            {/each}
            {#if inProgressTasks.length === 0}
              <div class="kb-empty-drop">Thả thẻ vào đây</div>
            {/if}
          </div>
        </div>

        <div
          class="kb-col"
          class:kb-col--drop-active={dragOverCol === TaskStatus.IN_REVIEW}
          role="region"
          aria-label="Cột Chờ duyệt kết quả"
          ondragover={(e) => handleKanbanDragOver(e, TaskStatus.IN_REVIEW)}
          ondragleave={(e) => handleKanbanDragLeave(e, TaskStatus.IN_REVIEW)}
          ondrop={(e) => handleKanbanDrop(e, TaskStatus.IN_REVIEW)}
        >
          <div class="kb-col__head">
            <span>Chờ duyệt kết quả</span>
            <span class="kb-count kb-count--amber">{inReviewTasks.length}</span>
          </div>
          <div class="kb-list">
            {#each inReviewTasks as task (task.id)}
              <button
                type="button"
                draggable="true"
                class="kb-card {getPriorityStripeClass(task.priority)}"
                class:kb-card--dragging={draggingTaskId === task.id || movingTaskId === task.id}
                ondragstart={(e) => handleKanbanDragStart(e, task)}
                ondragend={handleKanbanDragEnd}
                onclick={() => openTaskDrawer(task.id)}
              >
                <div class="kb-card__top">
                  <span class="task-code">{task.code}</span>
                  <span class="sub-count-pill">📤 {task.submissionCount} lần nộp</span>
                </div>
                <div class="kb-card__title">{task.title}</div>
                <div class="kb-card__foot">
                  <span class="kb-person">
                    <span class="avatar-xxs">{getPersonInitials(task.assigneeName)}</span>
                    {task.assigneeName}
                  </span>
                </div>
              </button>
            {/each}
            {#if inReviewTasks.length === 0}
              <div class="kb-empty-drop">Thả thẻ vào đây</div>
            {/if}
          </div>
        </div>

        <div
          class="kb-col"
          class:kb-col--drop-active={dragOverCol === TaskStatus.DONE}
          role="region"
          aria-label="Cột Hoàn thành"
          ondragover={(e) => handleKanbanDragOver(e, TaskStatus.DONE)}
          ondragleave={(e) => handleKanbanDragLeave(e, TaskStatus.DONE)}
          ondrop={(e) => handleKanbanDrop(e, TaskStatus.DONE)}
        >
          <div class="kb-col__head">
            <span>Hoàn thành</span>
            <span class="kb-count kb-count--green">{doneTasks.length}</span>
          </div>
          <div class="kb-list">
            {#each doneTasks as task (task.id)}
              <button
                type="button"
                draggable="true"
                class="kb-card kb-card--done"
                class:kb-card--dragging={draggingTaskId === task.id || movingTaskId === task.id}
                ondragstart={(e) => handleKanbanDragStart(e, task)}
                ondragend={handleKanbanDragEnd}
                onclick={() => openTaskDrawer(task.id)}
              >
                <div class="kb-card__top">
                  <span class="task-code">{task.code}</span>
                  <Badge variant={BADGE_VARIANTS.SUCCESS}>✓ 100%</Badge>
                </div>
                <div class="kb-card__title">{task.title}</div>
                <div class="kb-card__foot">
                  <span class="kb-person">
                    <span class="avatar-xxs">{getPersonInitials(task.assigneeName)}</span>
                    {task.assigneeName}
                  </span>
                  <span class="task-row-sub">{DateHelper.formatDate(task.completedAt)}</span>
                </div>
              </button>
            {/each}
            {#if doneTasks.length === 0}
              <div class="kb-empty-drop">Thả thẻ vào đây</div>
            {/if}
          </div>
        </div>
      </div>
    {/if}
  </div>

  <!-- SLIDE-OVER TASK WORKSPACE DRAWER -->
  <Drawer bind:open={drawerOpen} title={drawerTitle} subtitle={drawerSubtitle} size="xl">
    {#snippet headerExtra()}
      {#if selectedTaskDetail}
        <Button
          variant={BUTTON_VARIANTS.OUTLINE}
          size={BUTTON_SIZES.SM}
          onclick={() => {
            const targetId = selectedTaskDetail?.task.id;
            drawerOpen = false;
            if (targetId) {
              goto(`/tasks/${targetId}`);
            }
          }}
        >
          Mở toàn trang ↗
        </Button>
      {/if}
    {/snippet}

    {#if drawerLoading}
      <div class="drawer-loading">Đang tải chi tiết công việc...</div>
    {:else if selectedTaskDetail}
      <TaskWorkspacePanel
        detail={selectedTaskDetail}
        layout="drawer"
        onChanged={handleDrawerChanged}
      />
    {/if}
  </Drawer>

  <!-- MODAL: CREATE TASK -->
  <Modal bind:open={createModalOpen} title="Giao công việc mới" size="md">
    <div class="modal-form">
      <Input
        label="Tiêu đề công việc"
        required={true}
        placeholder="VD: Đối chiếu doanh thu TikTok tuần 3 & gửi bảng kê hóa đơn"
        bind:value={formTitle}
      />

      <div class="field-group">
        <label class="field-label" for="task-desc">Mô tả yêu cầu &amp; tiêu chuẩn đầu ra</label>
        <textarea
          id="task-desc"
          rows="4"
          class="pn-textarea"
          placeholder="Ghi rõ mục tiêu, định dạng file cần nộp..."
          bind:value={formDescription}
        ></textarea>
      </div>

      <Select
        label="Giao cho nhân sự"
        required={true}
        placeholder="-- Chọn nhân sự phụ trách --"
        options={assigneeOptions}
        bind:value={formAssigneeId}
      />

      <div class="form-grid-2">
        <Select label="Độ ưu tiên" options={priorityCreateOptions} bind:value={formPriority} />
        <div>
          <Input label="Hạn hoàn thành" type="datetime-local" bind:value={formDueDate} />
          <div class="quick-date-chips">
            <button type="button" class="mini-chip" onclick={() => setQuickDueOffset(0)}>Hôm nay</button>
            <button type="button" class="mini-chip" onclick={() => setQuickDueOffset(1)}>Ngày mai</button>
            <button type="button" class="mini-chip" onclick={() => setQuickDueOffset(3)}>+3 ngày</button>
            <button type="button" class="mini-chip" onclick={() => setQuickDueOffset(7)}>+1 tuần</button>
          </div>
        </div>
      </div>

      <label class="create-dropzone" for="task-init-files">
        <span class="create-dropzone__title">📎 Đính kèm tài liệu giao việc (tùy chọn)</span>
        <span class="create-dropzone__sub">Bấm để chọn file PDF, Excel, Word, Ảnh, ZIP</span>
        <input
          id="task-init-files"
          type="file"
          multiple
          class="hidden-input"
          onchange={handleAttachmentChange}
        />
      </label>

      {#if formFiles.length > 0}
        <div class="picked-files">
          {#each formFiles as file, idx}
            <span class="picked-pill">
              {file.name} ({formatFileSize(file.size)})
              <button type="button" class="picked-rm" onclick={() => removeCreateFile(idx)}>&times;</button>
            </span>
          {/each}
        </div>
      {/if}
    </div>

    {#snippet footer()}
      <Button variant={BUTTON_VARIANTS.OUTLINE} onclick={() => (createModalOpen = false)}>
        Hủy
      </Button>
      <Button variant={BUTTON_VARIANTS.PRIMARY} onclick={handleCreateTask} loading={creating}>
        Giao việc &amp; Gửi thông báo
      </Button>
    {/snippet}
  </Modal>
{/if}

<style>
  .tasks-workspace {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  /* Compact Clickable Metric Strip */
  .metric-strip {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
    gap: 10px;
  }

  .metric-btn {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 11px 14px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    cursor: pointer;
    font-family: var(--pn-font-family);
    transition: all var(--pn-transition);
    box-shadow: var(--pn-shadow-sm);
  }

  .metric-btn:hover {
    border-color: var(--pn-orange);
    transform: translateY(-1px);
  }

  .metric-btn.is-active {
    border-color: var(--pn-orange);
    background: var(--pn-orange-mist);
    box-shadow: 0 0 0 2px rgba(240, 130, 30, 0.14);
  }

  .metric-btn__label {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--pn-ink-soft);
  }

  .metric-btn__num {
    font-size: 20px;
    font-weight: 800;
    color: var(--pn-ink);
    font-feature-settings: 'tnum';
  }

  .metric-btn__num--orange {
    color: var(--pn-orange-hover);
  }

  .metric-btn__num--amber {
    color: var(--pn-warning);
  }

  .metric-btn__num--green {
    color: var(--pn-green-dark);
  }

  .metric-btn__num--red {
    color: var(--pn-error);
  }

  .metric-btn__num--muted {
    color: var(--pn-ink-light);
    font-size: 16px;
  }

  /* Single-row toolbar */
  .task-toolbar {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 10px 14px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }

  .toolbar-left {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    flex: 1;
  }

  .segmented {
    display: inline-flex;
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius);
    padding: 2px;
  }

  .seg-btn {
    border: none;
    background: transparent;
    padding: 6px 12px;
    border-radius: 5px;
    font-family: var(--pn-font-family);
    font-size: 12.5px;
    font-weight: 600;
    color: var(--pn-ink-soft);
    cursor: pointer;
    transition: all var(--pn-transition);
    white-space: nowrap;
  }

  .seg-btn.is-active {
    background: var(--pn-paper);
    color: var(--pn-orange-hover);
    box-shadow: var(--pn-shadow-sm);
  }

  .search-box {
    font-family: var(--pn-font-family);
    font-size: 13px;
    padding: 7px 12px;
    border: 1px solid var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-paper);
    color: var(--pn-ink);
    min-width: 220px;
    flex: 1 1 220px;
    max-width: 340px;
    outline: none;
  }

  .prio-select {
    font-family: var(--pn-font-family);
    font-size: 13px;
    padding: 7px 10px;
    border: 1px solid var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-paper);
    color: var(--pn-ink);
    outline: none;
  }

  .search-box:focus,
  .prio-select:focus {
    border-color: var(--pn-orange);
    box-shadow: 0 0 0 2px rgba(240, 130, 30, 0.16);
  }

  .table-hint {
    font-size: 12px;
    color: var(--pn-ink-soft);
    margin-bottom: -4px;
  }

  /* Table List */
  .clickable-row {
    cursor: pointer;
  }

  .row-selected td {
    background: var(--pn-orange-mist) !important;
  }

  .task-title-cell {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  .prio-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    margin-top: 5px;
    flex-shrink: 0;
  }

  .prio-dot.prio-urgent {
    background: var(--pn-error);
  }

  .prio-dot.prio-high {
    background: var(--pn-orange);
  }

  .prio-dot.prio-medium {
    background: var(--pn-info);
  }

  .prio-dot.prio-low {
    background: var(--pn-ink-light);
  }

  .task-row-title {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--pn-ink);
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .task-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 11.5px;
    font-weight: 700;
    color: var(--pn-ink-soft);
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    padding: 1px 6px;
    border-radius: 4px;
  }

  .task-row-sub {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
    margin-top: 2px;
  }

  .assignee-cell {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .avatar-xs,
  .avatar-xxs {
    border-radius: 50%;
    background: var(--pn-orange);
    color: #ffffff;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .avatar-xs {
    width: 28px;
    height: 28px;
    font-size: 11px;
  }

  .avatar-xxs {
    width: 20px;
    height: 20px;
    font-size: 9.5px;
  }

  .cell-primary {
    font-weight: 700;
    color: var(--pn-ink);
  }

  .prog-cell {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 105px;
  }

  .prog-track {
    flex: 1;
    height: 6px;
    border-radius: var(--pn-radius-pill);
    background: var(--pn-line);
    overflow: hidden;
  }

  .prog-fill {
    height: 100%;
    background: var(--pn-orange);
    border-radius: var(--pn-radius-pill);
  }

  .prog-num {
    font-size: 11.5px;
    font-weight: 700;
    color: var(--pn-ink-soft);
    min-width: 30px;
  }

  .due-pill {
    display: inline-block;
    font-size: 11.5px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: var(--pn-radius-pill);
  }

  .due-pill--normal {
    background: var(--pn-sidebar-bg);
    color: var(--pn-ink-soft);
  }

  .due-pill--soon {
    background: var(--pn-warning-bg);
    color: var(--pn-warning);
  }

  .due-pill--overdue {
    background: var(--pn-error-bg);
    color: var(--pn-error);
  }

  .due-pill--done {
    background: var(--pn-success-bg);
    color: var(--pn-success);
  }

  .sub-count-pill {
    display: inline-block;
    font-size: 11.5px;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: var(--pn-radius-pill);
    background: var(--pn-green-mist);
    color: var(--pn-green-dark);
  }

  .col-center {
    text-align: center;
  }

  /* Kanban */
  .kanban-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(265px, 1fr));
    gap: 14px;
    align-items: start;
  }

  .kb-col {
    background: var(--pn-sidebar-bg);
    border: 1.5px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 220px;
    transition: border-color 0.15s ease, background 0.15s ease;
  }

  .kb-col--drop-active {
    border-color: var(--pn-orange);
    border-style: dashed;
    background: var(--pn-orange-mist);
  }

  .kb-card--dragging {
    opacity: 0.45;
    transform: scale(0.98);
  }

  .kb-empty-drop {
    padding: 20px 10px;
    text-align: center;
    font-size: 12px;
    color: var(--pn-ink-light);
    border: 1px dashed var(--pn-line-dark);
    border-radius: var(--pn-radius);
  }

  .kb-col__head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 13px;
    font-weight: 800;
    color: var(--pn-ink);
    padding-bottom: 8px;
    border-bottom: 1px solid var(--pn-line);
  }

  .kb-count {
    font-size: 11.5px;
    font-weight: 800;
    padding: 1px 8px;
    border-radius: var(--pn-radius-pill);
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    color: var(--pn-ink-soft);
  }

  .kb-count--amber {
    background: var(--pn-warning-bg);
    color: var(--pn-warning);
    border-color: var(--pn-warning-border);
  }

  .kb-count--green {
    background: var(--pn-success-bg);
    color: var(--pn-success);
    border-color: var(--pn-success-border);
  }

  .kb-list {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .kb-card {
    text-align: left;
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-left: 4px solid var(--pn-line-dark);
    border-radius: var(--pn-radius);
    padding: 11px 13px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    cursor: pointer;
    font-family: var(--pn-font-family);
    transition: all var(--pn-transition);
  }

  .kb-card.prio-urgent {
    border-left-color: var(--pn-error);
  }

  .kb-card.prio-high {
    border-left-color: var(--pn-orange);
  }

  .kb-card.prio-medium {
    border-left-color: var(--pn-info);
  }

  .kb-card--done {
    border-left-color: var(--pn-green);
    opacity: 0.92;
  }

  .kb-card:hover {
    border-color: var(--pn-orange);
    box-shadow: var(--pn-shadow-sm);
    transform: translateY(-1px);
  }

  .kb-card__top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
  }

  .kb-card__title {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--pn-ink);
    line-height: 1.4;
  }

  .kb-card__foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .kb-person {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
  }

  .drawer-loading {
    padding: 40px 20px;
    text-align: center;
    color: var(--pn-ink-soft);
    font-size: 13.5px;
  }

  .empty-state {
    text-align: center;
    padding: 36px 20px;
  }

  .empty-state__title {
    font-size: 16px;
    font-weight: 700;
    color: var(--pn-ink);
    margin-bottom: 6px;
  }

  .empty-state__desc {
    margin: 0;
    font-size: 13.5px;
    color: var(--pn-ink-soft);
  }

  /* Create Modal */
  .modal-form {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .field-group {
    display: flex;
    flex-direction: column;
    gap: 5px;
    margin-bottom: 6px;
  }

  .field-label {
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-ink);
  }

  .pn-textarea {
    font-family: var(--pn-font-family);
    font-size: 14px;
    padding: 10px 14px;
    border: 1px solid var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-paper);
    color: var(--pn-ink);
    resize: vertical;
    outline: none;
  }

  .pn-textarea:focus {
    border-color: var(--pn-orange);
    box-shadow: 0 0 0 3px rgba(240, 130, 30, 0.16);
  }

  .form-grid-2 {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 12px;
  }

  .quick-date-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: -6px;
  }

  .mini-chip {
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line-dark);
    border-radius: var(--pn-radius-pill);
    padding: 2px 9px;
    font-family: var(--pn-font-family);
    font-size: 11.5px;
    font-weight: 600;
    color: var(--pn-ink-soft);
    cursor: pointer;
  }

  .mini-chip:hover {
    border-color: var(--pn-orange);
    color: var(--pn-orange-hover);
  }

  .create-dropzone {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 14px;
    border: 1.5px dashed var(--pn-line-dark);
    border-radius: var(--pn-radius-lg);
    background: var(--pn-sidebar-bg);
    cursor: pointer;
  }

  .create-dropzone:hover {
    border-color: var(--pn-orange);
    background: var(--pn-orange-mist);
  }

  .create-dropzone__title {
    font-size: 13px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .create-dropzone__sub {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  .hidden-input {
    display: none;
  }

  .picked-files {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .picked-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: var(--pn-radius-pill);
    background: var(--pn-green-mist);
    color: var(--pn-green-dark);
    font-size: 12px;
    font-weight: 600;
  }

  .picked-rm {
    background: transparent;
    border: none;
    color: var(--pn-error);
    font-weight: 800;
    cursor: pointer;
    padding: 0;
  }
</style>
