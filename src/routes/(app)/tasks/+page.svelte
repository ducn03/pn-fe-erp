<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import {
    Badge,
    Button,
    Card,
    Input,
    Modal,
    Select,
    StatCard,
    Table,
    toast,
    BADGE_VARIANTS,
    BUTTON_SIZES,
    BUTTON_VARIANTS,
    CARD_ACCENTS,
    STAT_TRENDS,
    type SelectOption
  } from '$ui';
  import { PermissionCode, UI_CONSTANTS } from '$core/constants';
  import { authStore } from '$core/stores';
  import { DateHelper, getErrorMessage, StringHelper } from '$core/utils';
  import { AccessDenied } from '$features/auth';
  import { AppPageHeader } from '$features/navigation';
  import {
    createTask,
    getTaskAssignees,
    getTaskPriorityMeta,
    getTasks,
    getTaskStatusMeta,
    getTaskSummary,
    TaskPriority,
    TaskScope,
    TaskStatus,
    uploadTaskAttachments,
    type AssigneeOption,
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
  let filterPriority = $state<string>('ALL');
  let filterKeyword = $state('');
  let viewMode = $state<string>(VIEW_TABLE);

  // Create task modal
  let createModalOpen = $state(false);
  let creating = $state(false);
  let formTitle = $state('');
  let formDescription = $state('');
  let formAssigneeId = $state<string>('');
  let formPriority = $state<string>(TaskPriority.MEDIUM);
  let formDueDate = $state('');
  let formFiles = $state<File[]>([]);

  const statusOptions: SelectOption[] = [
    { value: 'ALL', label: 'Tất cả trạng thái' },
    { value: TaskStatus.TODO, label: 'Mới giao' },
    { value: TaskStatus.IN_PROGRESS, label: 'Đang làm' },
    { value: TaskStatus.IN_REVIEW, label: 'Chờ duyệt' },
    { value: TaskStatus.CHANGES_REQUESTED, label: 'Cần sửa lại' },
    { value: TaskStatus.DONE, label: 'Hoàn thành' },
    { value: TaskStatus.CANCELLED, label: 'Đã hủy' }
  ];

  const priorityFilterOptions: SelectOption[] = [
    { value: 'ALL', label: 'Tất cả độ ưu tiên' },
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

  let kpiTodoValue = $derived.by(() => {
    if (!summary) {
      return 0;
    }
    return summary.todo;
  });

  let kpiTodoChange = $derived.by(() => {
    if (!summary) {
      return undefined;
    }
    return `Tổng số việc: ${summary.total}`;
  });

  let kpiInProgressValue = $derived.by(() => {
    if (!summary) {
      return 0;
    }
    return summary.inProgress + summary.changesRequested;
  });

  let kpiInProgressChange = $derived.by(() => {
    if (summary && summary.changesRequested > 0) {
      return `Cần sửa lại: ${summary.changesRequested}`;
    }
    return 'Đang triển khai';
  });

  let kpiInReviewValue = $derived.by(() => {
    if (!summary) {
      return 0;
    }
    return summary.inReview;
  });

  let kpiInReviewChange = $derived.by(() => {
    if (!summary) {
      return undefined;
    }
    return `Đã hoàn thành: ${summary.done}`;
  });

  let kpiOverdueValue = $derived.by(() => {
    if (!summary) {
      return 0;
    }
    return summary.overdue;
  });

  let kpiOverdueChange = $derived.by(() => {
    if (summary && summary.overdue > 0) {
      return 'Cần đôn đốc ngay';
    }
    return 'Không có việc trễ hạn';
  });

  let todoTasks = $derived(tasks.filter((t) => t.taskStatus === TaskStatus.TODO));
  let inProgressTasks = $derived(
    tasks.filter(
      (t) => t.taskStatus === TaskStatus.IN_PROGRESS || t.taskStatus === TaskStatus.CHANGES_REQUESTED
    )
  );
  let inReviewTasks = $derived(tasks.filter((t) => t.taskStatus === TaskStatus.IN_REVIEW));
  let doneTasks = $derived(tasks.filter((t) => t.taskStatus === TaskStatus.DONE));

  function getOverdueTrend() {
    if (summary && summary.overdue > 0) {
      return STAT_TRENDS.DOWN;
    }
    return STAT_TRENDS.UP;
  }

  function getScopeButtonVariant(scope: string) {
    if (activeScope === scope) {
      return BUTTON_VARIANTS.PRIMARY;
    }
    return BUTTON_VARIANTS.OUTLINE;
  }

  function getViewButtonVariant(mode: string) {
    if (viewMode === mode) {
      return BUTTON_VARIANTS.SECONDARY;
    }
    return BUTTON_VARIANTS.OUTLINE;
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
    loadTasksData();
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

  function handleAttachmentChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      formFiles = Array.from(input.files);
    } else {
      formFiles = [];
    }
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

      toast.success(`Đã giao việc ${created.code} cho ${created.assigneeName}. Hệ thống đã gửi thông báo.`);
      createModalOpen = false;
      await loadTasksData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể tạo công việc mới'));
    } finally {
      creating = false;
    }
  }

  function openTaskDetail(taskId: number) {
    goto(`/tasks/${taskId}`);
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
  <div class="tasks-page">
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

    <!-- KPI Row -->
    <div class="task-kpi-grid">
      <StatCard
        title="Mới giao (Cần làm)"
        value={kpiTodoValue}
        change={kpiTodoChange}
        trend={STAT_TRENDS.NEUTRAL}
        icon="📋"
      />
      <StatCard
        title="Đang thực hiện"
        value={kpiInProgressValue}
        change={kpiInProgressChange}
        trend={STAT_TRENDS.NEUTRAL}
        icon="⚙️"
      />
      <StatCard
        title="Chờ duyệt kết quả"
        value={kpiInReviewValue}
        change={kpiInReviewChange}
        trend={STAT_TRENDS.UP}
        icon="📤"
      />
      <StatCard
        title="Quá hạn xử lý"
        value={kpiOverdueValue}
        change={kpiOverdueChange}
        trend={getOverdueTrend()}
        icon="⏰"
      />
    </div>

    <!-- Scope & Filter Bar -->
    <Card accent={CARD_ACCENTS.ORANGE}>
      <div class="scope-row">
        <div class="scope-group">
          <Button
            variant={getScopeButtonVariant(TaskScope.ASSIGNED_TO_ME)}
            size={BUTTON_SIZES.SM}
            onclick={() => switchScope(TaskScope.ASSIGNED_TO_ME)}
          >
            Việc giao cho tôi
          </Button>
          <Button
            variant={getScopeButtonVariant(TaskScope.CREATED_BY_ME)}
            size={BUTTON_SIZES.SM}
            onclick={() => switchScope(TaskScope.CREATED_BY_ME)}
          >
            Việc tôi đã giao
          </Button>
          {#if canManageAll}
            <Button
              variant={getScopeButtonVariant(TaskScope.ALL)}
              size={BUTTON_SIZES.SM}
              onclick={() => switchScope(TaskScope.ALL)}
            >
              Toàn công ty
            </Button>
          {/if}
        </div>

        <div class="view-toggle">
          <Button
            variant={getViewButtonVariant(VIEW_TABLE)}
            size={BUTTON_SIZES.SM}
            onclick={() => (viewMode = VIEW_TABLE)}
          >
            Danh sách
          </Button>
          <Button
            variant={getViewButtonVariant(VIEW_KANBAN)}
            size={BUTTON_SIZES.SM}
            onclick={() => (viewMode = VIEW_KANBAN)}
          >
            Bảng Kanban
          </Button>
        </div>
      </div>

      <div class="filter-row">
        <div class="filter-col filter-col--search">
          <Input
            label="Tìm công việc"
            placeholder="Mã PN-0001, tiêu đề, mô tả..."
            bind:value={filterKeyword}
          />
        </div>
        <div class="filter-col">
          <Select label="Trạng thái" options={statusOptions} bind:value={filterStatus} />
        </div>
        <div class="filter-col">
          <Select label="Độ ưu tiên" options={priorityFilterOptions} bind:value={filterPriority} />
        </div>
        <div class="filter-action">
          <Button variant={BUTTON_VARIANTS.PRIMARY} size={BUTTON_SIZES.SM} onclick={loadTasksData}>
            Lọc
          </Button>
        </div>
      </div>
    </Card>

    {#if tasks.length === 0 && !loading}
      <Card>
        <div class="empty-box">
          <p class="empty-title">Chưa có công việc nào trong mục này</p>
          <p class="empty-desc">
            Khi quản lý giao công việc mới, nhân sự sẽ nhận ngay thông báo ở biểu tượng chuông trên thanh tiêu đề và có thể tải kết quả công việc trực tiếp lên đây.
          </p>
        </div>
      </Card>
    {:else if viewMode === VIEW_TABLE}
      <Table>
        <thead>
          <tr>
            <th>Mã việc</th>
            <th>Tiêu đề công việc</th>
            <th>Người thực hiện</th>
            <th>Người giao</th>
            <th>Ưu tiên</th>
            <th>Trạng thái</th>
            <th>Tiến độ</th>
            <th>Hạn chót</th>
            <th class="col-center">Kết quả</th>
            <th class="col-center">Chi tiết</th>
          </tr>
        </thead>
        <tbody>
          {#each tasks as task (task.id)}
            {@const statusMeta = getTaskStatusMeta(task.taskStatus)}
            {@const priorityMeta = getTaskPriorityMeta(task.priority)}
            <tr>
              <td class="mono-cell strong-cell">{task.code}</td>
              <td>
                <button type="button" class="task-link-btn" onclick={() => openTaskDetail(task.id)}>
                  {task.title}
                </button>
                {#if task.departmentName}
                  <div class="sub-text">{task.departmentName}</div>
                {/if}
              </td>
              <td>
                <div class="strong-cell">{task.assigneeName}</div>
                {#if task.assigneeJobTitle}
                  <div class="sub-text">{task.assigneeJobTitle}</div>
                {/if}
              </td>
              <td>{task.creatorName}</td>
              <td><Badge variant={priorityMeta.variant}>{priorityMeta.label}</Badge></td>
              <td><Badge variant={statusMeta.variant}>{statusMeta.label}</Badge></td>
              <td>
                <div class="progress-wrap">
                  <div class="progress-track">
                    <div class="progress-fill" style={`width: ${task.progressPercent}%;`}></div>
                  </div>
                  <span class="progress-text">{task.progressPercent}%</span>
                </div>
              </td>
              <td class:overdue-text={task.overdue}>
                {DateHelper.formatDateTime(task.dueDate)}
                {#if task.overdue}
                  <div class="overdue-pill">Quá hạn</div>
                {/if}
              </td>
              <td class="col-center">
                {#if task.submissionCount > 0}
                  <Badge variant={BADGE_VARIANTS.SUCCESS}>{task.submissionCount} lần nộp</Badge>
                {:else}
                  <span class="sub-text">{UI_CONSTANTS.EMPTY_PLACEHOLDER}</span>
                {/if}
              </td>
              <td class="col-center">
                <Button
                  variant={BUTTON_VARIANTS.OUTLINE}
                  size={BUTTON_SIZES.SM}
                  onclick={() => openTaskDetail(task.id)}
                >
                  Mở việc
                </Button>
              </td>
            </tr>
          {/each}
        </tbody>
      </Table>
    {:else}
      <!-- KANBAN VIEW -->
      <div class="kanban-board">
        <div class="kanban-col">
          <div class="kanban-col__head">
            <span>Mới giao</span>
            <Badge variant={BADGE_VARIANTS.NEUTRAL}>{todoTasks.length}</Badge>
          </div>
          <div class="kanban-col__list">
            {#each todoTasks as task (task.id)}
              {@const priorityMeta = getTaskPriorityMeta(task.priority)}
              <button type="button" class="kanban-card" onclick={() => openTaskDetail(task.id)}>
                <div class="kanban-card__top">
                  <span class="mono-cell">{task.code}</span>
                  <Badge variant={priorityMeta.variant}>{priorityMeta.label}</Badge>
                </div>
                <div class="kanban-card__title">{task.title}</div>
                <div class="kanban-card__meta">
                  <span>{task.assigneeName}</span>
                  <span class:overdue-text={task.overdue}>{DateHelper.formatDate(task.dueDate)}</span>
                </div>
              </button>
            {/each}
          </div>
        </div>

        <div class="kanban-col">
          <div class="kanban-col__head">
            <span>Đang thực hiện / Cần sửa</span>
            <Badge variant={BADGE_VARIANTS.PRIMARY}>{inProgressTasks.length}</Badge>
          </div>
          <div class="kanban-col__list">
            {#each inProgressTasks as task (task.id)}
              {@const priorityMeta = getTaskPriorityMeta(task.priority)}
              <button type="button" class="kanban-card" onclick={() => openTaskDetail(task.id)}>
                <div class="kanban-card__top">
                  <span class="mono-cell">{task.code}</span>
                  <Badge variant={priorityMeta.variant}>{priorityMeta.label}</Badge>
                </div>
                <div class="kanban-card__title">{task.title}</div>
                <div class="progress-wrap">
                  <div class="progress-track">
                    <div class="progress-fill" style={`width: ${task.progressPercent}%;`}></div>
                  </div>
                  <span class="progress-text">{task.progressPercent}%</span>
                </div>
                <div class="kanban-card__meta">
                  <span>{task.assigneeName}</span>
                  <span class:overdue-text={task.overdue}>{DateHelper.formatDate(task.dueDate)}</span>
                </div>
              </button>
            {/each}
          </div>
        </div>

        <div class="kanban-col">
          <div class="kanban-col__head">
            <span>Chờ duyệt kết quả</span>
            <Badge variant={BADGE_VARIANTS.WARNING}>{inReviewTasks.length}</Badge>
          </div>
          <div class="kanban-col__list">
            {#each inReviewTasks as task (task.id)}
              {@const priorityMeta = getTaskPriorityMeta(task.priority)}
              <button type="button" class="kanban-card" onclick={() => openTaskDetail(task.id)}>
                <div class="kanban-card__top">
                  <span class="mono-cell">{task.code}</span>
                  <Badge variant={priorityMeta.variant}>{priorityMeta.label}</Badge>
                </div>
                <div class="kanban-card__title">{task.title}</div>
                <div class="kanban-card__meta">
                  <span>{task.assigneeName}</span>
                  <span>{task.submissionCount} lần nộp</span>
                </div>
              </button>
            {/each}
          </div>
        </div>

        <div class="kanban-col">
          <div class="kanban-col__head">
            <span>Hoàn thành</span>
            <Badge variant={BADGE_VARIANTS.SUCCESS}>{doneTasks.length}</Badge>
          </div>
          <div class="kanban-col__list">
            {#each doneTasks as task (task.id)}
              <button type="button" class="kanban-card kanban-card--done" onclick={() => openTaskDetail(task.id)}>
                <div class="kanban-card__top">
                  <span class="mono-cell">{task.code}</span>
                  <Badge variant={BADGE_VARIANTS.SUCCESS}>100%</Badge>
                </div>
                <div class="kanban-card__title">{task.title}</div>
                <div class="kanban-card__meta">
                  <span>{task.assigneeName}</span>
                  <span>{DateHelper.formatDate(task.completedAt)}</span>
                </div>
              </button>
            {/each}
          </div>
        </div>
      </div>
    {/if}
  </div>

  <!-- MODAL: CREATE TASK -->
  <Modal bind:open={createModalOpen} title="Giao công việc mới" size="md">
    <div class="modal-form">
      <Input
        label="Tiêu đề công việc"
        required={true}
        placeholder="VD: Thiết kế banner chiến dịch TikTok tuần 3"
        bind:value={formTitle}
      />

      <div class="field-group">
        <label class="field-label" for="task-desc">Mô tả chi tiết &amp; yêu cầu đầu ra</label>
        <textarea
          id="task-desc"
          rows="4"
          class="pn-textarea"
          placeholder="Nhập mô tả chi tiết công việc, tiêu chuẩn hoàn thành..."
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
        <Input label="Hạn hoàn thành" type="datetime-local" bind:value={formDueDate} />
      </div>

      <div class="file-field">
        <label class="field-label" for="task-init-files">
          Tài liệu đính kèm giao việc (tùy chọn — PDF, Excel, Word, Ảnh, ZIP)
        </label>
        <input
          id="task-init-files"
          type="file"
          multiple
          class="file-input"
          onchange={handleAttachmentChange}
        />
        {#if formFiles.length > 0}
          <span class="file-count">Đã chọn {formFiles.length} tệp đính kèm</span>
        {/if}
      </div>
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
  .tasks-page {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .task-kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 16px;
  }

  .scope-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--pn-line);
  }

  .scope-group,
  .view-toggle {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .filter-row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: flex-end;
  }

  .filter-col {
    flex: 1 1 180px;
  }

  .filter-col--search {
    flex: 2 1 260px;
  }

  .filter-action {
    margin-bottom: 14px;
  }

  .mono-cell {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12.5px;
    white-space: nowrap;
  }

  .strong-cell {
    font-weight: 700;
  }

  .sub-text {
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .col-center {
    text-align: center;
  }

  .task-link-btn {
    background: transparent;
    border: none;
    padding: 0;
    margin: 0;
    text-align: left;
    font-family: var(--pn-font-family);
    font-size: 14px;
    font-weight: 700;
    color: var(--pn-ink);
    cursor: pointer;
  }

  .task-link-btn:hover {
    color: var(--pn-orange);
    text-decoration: underline;
  }

  .progress-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 110px;
  }

  .progress-track {
    flex: 1;
    height: 7px;
    border-radius: var(--pn-radius-pill);
    background: var(--pn-line);
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    background: var(--pn-orange);
    border-radius: var(--pn-radius-pill);
    transition: width 0.2s ease;
  }

  .progress-text {
    font-size: 12px;
    font-weight: 700;
    color: var(--pn-ink-soft);
    min-width: 34px;
  }

  .overdue-text {
    color: var(--pn-error);
    font-weight: 700;
  }

  .overdue-pill {
    font-size: 11px;
    color: var(--pn-error);
    font-weight: 700;
  }

  .kanban-board {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 16px;
    align-items: start;
  }

  .kanban-col {
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .kanban-col__head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-weight: 700;
    font-size: 14px;
    color: var(--pn-ink);
    padding-bottom: 8px;
    border-bottom: 1px solid var(--pn-line);
  }

  .kanban-col__list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .kanban-card {
    text-align: left;
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    cursor: pointer;
    font-family: var(--pn-font-family);
    transition: all var(--pn-transition);
  }

  .kanban-card:hover {
    border-color: var(--pn-orange);
    box-shadow: var(--pn-shadow-sm);
    transform: translateY(-1px);
  }

  .kanban-card--done {
    opacity: 0.9;
  }

  .kanban-card__top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .kanban-card__title {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--pn-ink);
    line-height: 1.4;
  }

  .kanban-card__meta {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .empty-box {
    text-align: center;
    padding: 36px 20px;
  }

  .empty-title {
    margin: 0 0 8px;
    font-size: 16px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .empty-desc {
    margin: 0;
    font-size: 13.5px;
    color: var(--pn-ink-soft);
  }

  .modal-form {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .field-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 8px;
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
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
  }

  .file-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px;
    border: 1px dashed var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-sidebar-bg);
  }

  .file-input {
    font-size: 13px;
  }

  .file-count {
    font-size: 12px;
    font-weight: 600;
    color: var(--pn-green);
  }
</style>
