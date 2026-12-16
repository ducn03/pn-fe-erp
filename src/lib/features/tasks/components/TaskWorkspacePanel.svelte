<script lang="ts">
  import {
    Badge,
    Button,
    Input,
    Modal,
    toast,
    BADGE_VARIANTS,
    BUTTON_SIZES,
    BUTTON_VARIANTS
  } from '$ui';
  import { PermissionCode, UI_CONSTANTS } from '$core/constants';
  import { authStore } from '$core/stores';
  import { DateHelper, getErrorMessage, StringHelper } from '$core/utils';
  import {
    addTaskComment,
    downloadTaskFile,
    submitTaskResult,
    updateTaskStatus
  } from '../task.api';
  import { TaskStatus, type ExternalLink, type TaskDetail } from '../task.types';
  import {
    formatFileSize,
    getDueCountdown,
    getPersonInitials,
    getTaskPriorityMeta,
    getTaskStatusMeta
  } from '../task.utils';

  interface Props {
    detail: TaskDetail;
    layout?: 'drawer' | 'page';
    onChanged?: () => void;
  }

  let { detail, layout = 'drawer', onChanged }: Props = $props();

  let task = $derived(detail.task);
  let currentUserId = $derived(Number(authStore.user?.id || 0));

  let isAssignee = $derived(task.assigneeId === currentUserId);
  let isCreatorOrManager = $derived(
    task.creatorId === currentUserId ||
      authStore.isAdmin ||
      authStore.hasPermission(PermissionCode.TASK_MANAGE)
  );

  let statusMeta = $derived(getTaskStatusMeta(task.taskStatus));
  let priorityMeta = $derived(getTaskPriorityMeta(task.priority));
  let dueInfo = $derived(getDueCountdown(task.dueDate, task.overdue, task.taskStatus));

  let latestSubmission = $derived.by(() => {
    if (detail.submissions.length === 0) {
      return null;
    }
    return detail.submissions[0];
  });

  // Workflow stepper active index (0=TODO, 1=IN_PROGRESS/CHANGES, 2=IN_REVIEW, 3=DONE)
  let currentStepIdx = $derived.by(() => {
    switch (task.taskStatus) {
      case TaskStatus.TODO:
        return 0;
      case TaskStatus.IN_PROGRESS:
      case TaskStatus.CHANGES_REQUESTED:
        return 1;
      case TaskStatus.IN_REVIEW:
        return 2;
      case TaskStatus.DONE:
        return 3;
      default:
        return 0;
    }
  });

  const workflowSteps = [
    { idx: 0, label: 'Mới giao' },
    { idx: 1, label: 'Đang làm' },
    { idx: 2, label: 'Chờ duyệt' },
    { idx: 3, label: 'Hoàn thành' }
  ];

  let progressDraft = $state(0);
  let updatingStatus = $state(false);

  // Submission uploader state
  let showUploadForm = $state(false);
  let isDragging = $state(false);
  let submitNote = $state('');
  let submitFiles = $state<File[]>([]);
  let submitLinks = $state<ExternalLink[]>([]);
  let newLinkLabel = $state('');
  let newLinkUrl = $state('');
  let submitting = $state(false);

  // Request changes modal
  let changesModalOpen = $state(false);
  let reviewNoteInput = $state('');

  // Cancel task modal
  let cancelModalOpen = $state(false);
  let cancelReasonInput = $state('');

  // Comments
  let commentInput = $state('');
  let postingComment = $state(false);

  $effect(() => {
    progressDraft = task.progressPercent;
    if (
      task.taskStatus === TaskStatus.IN_PROGRESS ||
      task.taskStatus === TaskStatus.CHANGES_REQUESTED
    ) {
      showUploadForm = true;
    } else {
      showUploadForm = false;
    }
  });

  async function notifyChange() {
    if (onChanged) {
      await onChanged();
    }
  }

  async function handleStartWork() {
    updatingStatus = true;
    try {
      await updateTaskStatus(task.id, {
        taskStatus: TaskStatus.IN_PROGRESS,
        progressPercent: Math.max(task.progressPercent, 20)
      });
      toast.success('Đã bắt đầu thực hiện công việc.');
      await notifyChange();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể cập nhật trạng thái'));
    } finally {
      updatingStatus = false;
    }
  }

  async function handleSaveProgress() {
    updatingStatus = true;
    try {
      await updateTaskStatus(task.id, { progressPercent: progressDraft });
      toast.success(`Đã cập nhật tiến độ: ${progressDraft}%.`);
      await notifyChange();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể cập nhật tiến độ'));
    } finally {
      updatingStatus = false;
    }
  }

  async function handleApproveTask() {
    updatingStatus = true;
    try {
      await updateTaskStatus(task.id, {
        taskStatus: TaskStatus.DONE,
        progressPercent: 100
      });
      toast.success('Đã duyệt hoàn thành & thông báo cho người thực hiện.');
      await notifyChange();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể duyệt công việc'));
    } finally {
      updatingStatus = false;
    }
  }

  async function handleRequestChanges() {
    if (StringHelper.isBlank(reviewNoteInput)) {
      toast.error('Vui lòng nhập nội dung cần chỉnh sửa.');
      return;
    }
    updatingStatus = true;
    try {
      await updateTaskStatus(task.id, {
        taskStatus: TaskStatus.CHANGES_REQUESTED,
        reviewNote: StringHelper.trim(reviewNoteInput)
      });
      toast.success('Đã gửi yêu cầu chỉnh sửa.');
      changesModalOpen = false;
      reviewNoteInput = '';
      await notifyChange();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể gửi yêu cầu sửa'));
    } finally {
      updatingStatus = false;
    }
  }

  async function handleCancelTask() {
    updatingStatus = true;
    try {
      await updateTaskStatus(task.id, {
        taskStatus: TaskStatus.CANCELLED
      });
      const reason = StringHelper.trim(cancelReasonInput);
      if (StringHelper.isNotBlank(reason)) {
        await addTaskComment(task.id, `Đã hủy công việc — Lý do: ${reason}`);
      } else {
        await addTaskComment(task.id, 'Đã hủy công việc.');
      }
      toast.info(`Đã hủy công việc ${task.code}.`);
      cancelModalOpen = false;
      cancelReasonInput = '';
      await notifyChange();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể hủy công việc'));
    } finally {
      updatingStatus = false;
    }
  }

  async function handleReopenTask() {
    updatingStatus = true;
    try {
      await updateTaskStatus(task.id, {
        taskStatus: TaskStatus.TODO,
        progressPercent: 0
      });
      await addTaskComment(task.id, 'Đã khôi phục công việc về trạng thái Mới giao.');
      toast.success(`Đã mở lại công việc ${task.code}.`);
      await notifyChange();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể mở lại công việc'));
    } finally {
      updatingStatus = false;
    }
  }

  function appendFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) {
      return;
    }
    const incoming = Array.from(fileList);
    submitFiles = [...submitFiles, ...incoming];
  }

  function handleFileInputChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    appendFiles(input.files);
    input.value = '';
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    isDragging = true;
  }

  function handleDragLeave() {
    isDragging = false;
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    isDragging = false;
    if (event.dataTransfer) {
      appendFiles(event.dataTransfer.files);
    }
  }

  function removePendingFile(index: number) {
    submitFiles = submitFiles.filter((_, idx) => idx !== index);
  }

  function addExternalLink() {
    if (StringHelper.isBlank(newLinkUrl)) {
      toast.error('Vui lòng dán đường dẫn (Google Drive, Canva, Figma...).');
      return;
    }
    const label = StringHelper.trim(newLinkLabel) || 'Liên kết kết quả';
    submitLinks = [...submitLinks, { label, url: StringHelper.trim(newLinkUrl) }];
    newLinkLabel = '';
    newLinkUrl = '';
  }

  function removeExternalLink(index: number) {
    submitLinks = submitLinks.filter((_, idx) => idx !== index);
  }

  async function handleSubmitResult() {
    if (
      StringHelper.isBlank(submitNote) &&
      submitFiles.length === 0 &&
      submitLinks.length === 0
    ) {
      toast.error('Vui lòng đính kèm tệp, gắn link hoặc nhập ghi chú kết quả.');
      return;
    }
    submitting = true;
    try {
      await submitTaskResult(task.id, StringHelper.trim(submitNote), submitLinks, submitFiles);
      toast.success('Đã nộp kết quả & gửi thông báo cho người giao việc!');
      submitNote = '';
      submitFiles = [];
      submitLinks = [];
      showUploadForm = false;
      await notifyChange();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể nộp kết quả'));
    } finally {
      submitting = false;
    }
  }

  async function handleDownloadFile(fileId: number, filename: string) {
    try {
      await downloadTaskFile(fileId, filename);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể tải tệp xuống'));
    }
  }

  async function handlePostComment() {
    if (StringHelper.isBlank(commentInput)) {
      return;
    }
    postingComment = true;
    try {
      await addTaskComment(task.id, StringHelper.trim(commentInput));
      commentInput = '';
      await notifyChange();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể gửi bình luận'));
    } finally {
      postingComment = false;
    }
  }
</script>

<div class="ws-root" class:ws-root--page={layout === 'page'}>
  <!-- MAIN COLUMN -->
  <div class="ws-main">
    <!-- 1. Visual 4-Step Workflow Stepper -->
    <div class="stepper-card">
      <div class="stepper-track">
        {#each workflowSteps as step (step.idx)}
          <div
            class="step-item"
            class:is-done={step.idx < currentStepIdx || task.taskStatus === TaskStatus.DONE}
            class:is-current={step.idx === currentStepIdx && task.taskStatus !== TaskStatus.DONE}
            class:is-warn={step.idx === 1 && task.taskStatus === TaskStatus.CHANGES_REQUESTED}
          >
            <div class="step-dot">
              {#if step.idx < currentStepIdx || task.taskStatus === TaskStatus.DONE}
                ✓
              {:else}
                {step.idx + 1}
              {/if}
            </div>
            <span class="step-label">
              {#if step.idx === 1 && task.taskStatus === TaskStatus.CHANGES_REQUESTED}
                Cần sửa lại
              {:else}
                {step.label}
              {/if}
            </span>
          </div>
          {#if step.idx < 3}
            <div class="step-line" class:is-filled={step.idx < currentStepIdx}></div>
          {/if}
        {/each}
      </div>
    </div>

    <!-- 2. Context-Aware Next Best Action Banner -->
    {#if task.taskStatus === TaskStatus.CANCELLED}
      <div class="nba-banner nba-banner--cancelled">
        <div class="nba-text">
          <strong>Công việc này đã bị hủy</strong>
          <p>Công việc đã dừng thực hiện. Quản lý hoặc người giao có thể mở lại nếu cần triển khai tiếp.</p>
        </div>
        {#if isCreatorOrManager}
          <Button
            variant={BUTTON_VARIANTS.OUTLINE}
            size={BUTTON_SIZES.SM}
            loading={updatingStatus}
            onclick={handleReopenTask}
          >
            ↺ Mở lại công việc
          </Button>
        {/if}
      </div>
    {:else if task.taskStatus === TaskStatus.CHANGES_REQUESTED && task.reviewNote}
      <div class="nba-banner nba-banner--danger">
        <div class="nba-text">
          <strong>Yêu cầu chỉnh sửa từ người duyệt</strong>
          <p>{task.reviewNote}</p>
        </div>
        {#if isAssignee || isCreatorOrManager}
          <Button
            variant={BUTTON_VARIANTS.PRIMARY}
            size={BUTTON_SIZES.SM}
            loading={updatingStatus}
            onclick={handleStartWork}
          >
            ▶ Nhận sửa lại
          </Button>
        {/if}
      </div>
    {:else if task.taskStatus === TaskStatus.TODO && (isAssignee || isCreatorOrManager)}
      <div class="nba-banner nba-banner--orange">
        <div class="nba-text">
          <strong>Công việc mới được giao</strong>
          <p>Nhấn bắt đầu để cập nhật trạng thái sang Đang làm và báo tiến độ cho người giao việc.</p>
        </div>
        <Button
          variant={BUTTON_VARIANTS.PRIMARY}
          size={BUTTON_SIZES.SM}
          loading={updatingStatus}
          onclick={handleStartWork}
        >
          ▶ Bắt đầu thực hiện
        </Button>
      </div>
    {:else if task.taskStatus === TaskStatus.IN_REVIEW && isCreatorOrManager}
      <div class="nba-banner nba-banner--review">
        <div class="nba-text">
          <strong>Đã có kết quả chờ bạn duyệt!</strong>
          {#if latestSubmission}
            <p>
              <strong>{latestSubmission.submittedByName}</strong> đã nộp lần #{latestSubmission.versionNo}
              ({latestSubmission.files.length} tệp · {latestSubmission.externalLinks.length} liên kết).
            </p>
          {/if}
        </div>
        <div class="nba-actions">
          <Button
            variant={BUTTON_VARIANTS.SUCCESS}
            size={BUTTON_SIZES.SM}
            loading={updatingStatus}
            onclick={handleApproveTask}
          >
            ✓ Duyệt hoàn thành
          </Button>
          <Button
            variant={BUTTON_VARIANTS.DANGER}
            size={BUTTON_SIZES.SM}
            loading={updatingStatus}
            onclick={() => (changesModalOpen = true)}
          >
            ↩ Yêu cầu sửa
          </Button>
        </div>
      </div>
    {/if}

    <!-- 3. Task Requirement Description & Initial Attachments -->
    <div class="panel-box">
      <div class="panel-box__head">
        <span class="panel-box__title">Yêu cầu công việc</span>
        <div class="badge-pair">
          <Badge variant={priorityMeta.variant}>Ưu tiên: {priorityMeta.label}</Badge>
          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
        </div>
      </div>
      <div class="desc-content">
        {task.description || 'Không có mô tả chi tiết bổ sung.'}
      </div>

      {#if detail.taskAttachments.length > 0}
        <div class="attach-strip">
          <span class="mini-label">Tài liệu đính kèm giao việc:</span>
          <div class="chip-wrap">
            {#each detail.taskAttachments as file (file.id)}
              <button
                type="button"
                class="file-pill"
                onclick={() => handleDownloadFile(file.id, file.originalFilename)}
              >
                <span>📎 {file.originalFilename}</span>
                <span class="file-pill__size">{formatFileSize(file.fileSize)}</span>
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </div>

    <!-- 4. Work Result Upload (Drag & Drop) -->
    {#if (isAssignee || isCreatorOrManager) && task.taskStatus !== TaskStatus.CANCELLED}
      <div class="panel-box panel-box--green">
        <div class="panel-box__head">
          <div>
            <span class="panel-box__title">Nộp kết quả công việc</span>
            <span class="panel-box__hint">Tự động gửi thông báo cho người giao việc khi tải lên</span>
          </div>
          {#if !showUploadForm}
            <Button
              variant={BUTTON_VARIANTS.SUCCESS}
              size={BUTTON_SIZES.SM}
              onclick={() => (showUploadForm = true)}
            >
              + Tải lên kết quả mới
            </Button>
          {/if}
        </div>

        {#if showUploadForm}
          <div class="upload-stack">
            <!-- Drag & Drop Zone -->
            <label
              class="dropzone"
              class:is-dragging={isDragging}
              ondragover={handleDragOver}
              ondragleave={handleDragLeave}
              ondrop={handleDrop}
            >
              <input
                type="file"
                multiple
                class="hidden-file-input"
                onchange={handleFileInputChange}
              />
              <div class="dropzone__icon">📤</div>
              <div class="dropzone__main">Kéo thả tệp kết quả vào đây, hoặc <span>chọn từ máy tính</span></div>
              <div class="dropzone__sub">Hỗ trợ PDF, Excel, Word, Ảnh, ZIP (tối đa 25MB/tệp)</div>
            </label>

            {#if submitFiles.length > 0}
              <div class="pending-files">
                {#each submitFiles as file, idx}
                  <div class="pending-file-chip">
                    <span>📄 {file.name} <em>({formatFileSize(file.size)})</em></span>
                    <button
                      type="button"
                      class="chip-remove"
                      onclick={() => removePendingFile(idx)}
                      aria-label="Xóa tệp"
                    >
                      &times;
                    </button>
                  </div>
                {/each}
              </div>
            {/if}

            <!-- External Link Row -->
            <div class="link-composer">
              <Input placeholder="Tên link (VD: Canva / Drive)" bind:value={newLinkLabel} />
              <Input placeholder="https://..." bind:value={newLinkUrl} />
              <Button variant={BUTTON_VARIANTS.OUTLINE} size={BUTTON_SIZES.SM} onclick={addExternalLink}>
                + Gắn link
              </Button>
            </div>

            {#if submitLinks.length > 0}
              <div class="pending-files">
                {#each submitLinks as link, idx}
                  <div class="pending-file-chip pending-file-chip--link">
                    <span>🔗 <strong>{link.label}</strong>: {link.url}</span>
                    <button
                      type="button"
                      class="chip-remove"
                      onclick={() => removeExternalLink(idx)}
                      aria-label="Xóa link"
                    >
                      &times;
                    </button>
                  </div>
                {/each}
              </div>
            {/if}

            <textarea
              rows="2"
              class="ws-textarea"
              placeholder="Ghi chú báo cáo nhanh về kết quả hoàn thành..."
              bind:value={submitNote}
            ></textarea>

            <div class="upload-footer">
              <Button
                variant={BUTTON_VARIANTS.OUTLINE}
                size={BUTTON_SIZES.SM}
                onclick={() => (showUploadForm = false)}
              >
                Thu gọn
              </Button>
              <Button
                variant={BUTTON_VARIANTS.SUCCESS}
                size={BUTTON_SIZES.SM}
                loading={submitting}
                onclick={handleSubmitResult}
              >
                Gửi kết quả &amp; Thông báo duyệt
              </Button>
            </div>
          </div>
        {/if}
      </div>
    {/if}

    <!-- 5. Submission Versions History -->
    <div class="panel-box">
      <div class="panel-box__head">
        <span class="panel-box__title">Kết quả đã nộp ({detail.submissions.length})</span>
      </div>

      {#if detail.submissions.length === 0}
        <p class="muted-empty">Chưa có tệp hay liên kết kết quả nào được tải lên.</p>
      {:else}
        <div class="sub-list">
          {#each detail.submissions as sub (sub.id)}
            <div class="sub-entry">
              <div class="sub-entry__top">
                <div class="person-inline">
                  <span class="avatar-xs">{getPersonInitials(sub.submittedByName)}</span>
                  <strong>{sub.submittedByName}</strong>
                  <Badge variant={BADGE_VARIANTS.PRIMARY}>Lần #{sub.versionNo}</Badge>
                </div>
                <span class="time-label">{DateHelper.formatDateTime(sub.createdAt)}</span>
              </div>

              {#if sub.note}
                <p class="sub-entry__note">{sub.note}</p>
              {/if}

              {#if sub.files.length > 0 || sub.externalLinks.length > 0}
                <div class="chip-wrap">
                  {#each sub.files as file (file.id)}
                    <button
                      type="button"
                      class="file-pill"
                      onclick={() => handleDownloadFile(file.id, file.originalFilename)}
                    >
                      <span>⬇️ {file.originalFilename}</span>
                      <span class="file-pill__size">{formatFileSize(file.fileSize)}</span>
                    </button>
                  {/each}
                  {#each sub.externalLinks as link}
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="file-pill file-pill--ext"
                    >
                      🔗 {link.label}
                    </a>
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <!-- 6. Discussion / Comments -->
    <div class="panel-box">
      <div class="panel-box__head">
        <span class="panel-box__title">Trao đổi công việc ({detail.comments.length})</span>
      </div>

      {#if detail.comments.length > 0}
        <div class="comment-feed">
          {#each detail.comments as cmt (cmt.id)}
            <div class="comment-row">
              <span class="avatar-xs avatar-xs--soft">{getPersonInitials(cmt.authorName)}</span>
              <div class="comment-bubble">
                <div class="comment-bubble__top">
                  <strong>{cmt.authorName}</strong>
                  <span class="time-label">{DateHelper.formatDateTime(cmt.createdAt)}</span>
                </div>
                <div class="comment-bubble__text">{cmt.content}</div>
              </div>
            </div>
          {/each}
        </div>
      {/if}

      <div class="comment-input-box">
        <textarea
          rows="2"
          class="ws-textarea"
          placeholder="Viết bình luận trao đổi... (Ctrl+Enter để gửi)"
          bind:value={commentInput}
          onkeydown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              handlePostComment();
            }
          }}
        ></textarea>
        <div class="comment-input-actions">
          <Button
            variant={BUTTON_VARIANTS.PRIMARY}
            size={BUTTON_SIZES.SM}
            loading={postingComment}
            onclick={handlePostComment}
          >
            Gửi trao đổi
          </Button>
        </div>
      </div>
    </div>
  </div>

  <!-- METADATA RAIL (Right column in Page mode, clean card in Drawer mode) -->
  <aside class="ws-rail">
    <div class="panel-box">
      <div class="rail-section">
        <span class="rail-label">Người thực hiện</span>
        <div class="person-card">
          <span class="avatar-sm">{getPersonInitials(task.assigneeName)}</span>
          <div>
            <div class="person-name">{task.assigneeName}</div>
            <div class="person-sub">{task.assigneeJobTitle || task.departmentName || 'Nhân sự'}</div>
          </div>
        </div>
      </div>

      <div class="rail-section">
        <span class="rail-label">Người giao việc</span>
        <div class="person-card">
          <span class="avatar-sm avatar-sm--soft">{getPersonInitials(task.creatorName)}</span>
          <div>
            <div class="person-name">{task.creatorName}</div>
            <div class="person-sub">Giao lúc {DateHelper.formatDateTime(task.createdAt)}</div>
          </div>
        </div>
      </div>

      <div class="rail-section">
        <span class="rail-label">Thời hạn xử lý</span>
        <div class="due-box due-box--{dueInfo.tone}">
          <strong>{dueInfo.label}</strong>
          <span>{DateHelper.formatDateTime(task.dueDate)}</span>
        </div>
      </div>

      <div class="rail-section">
        <div class="rail-progress-top">
          <span class="rail-label">Tiến độ</span>
          <strong class="progress-pct">{progressDraft}%</strong>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          bind:value={progressDraft}
          disabled={!isAssignee && !isCreatorOrManager}
          class="ws-slider"
        />
        {#if (isAssignee || isCreatorOrManager) && progressDraft !== task.progressPercent}
          <Button
            variant={BUTTON_VARIANTS.OUTLINE}
            size={BUTTON_SIZES.SM}
            loading={updatingStatus}
            onclick={handleSaveProgress}
          >
            Lưu tiến độ ({progressDraft}%)
          </Button>
        {/if}
      </div>

      {#if isCreatorOrManager && task.taskStatus !== TaskStatus.DONE && task.taskStatus !== TaskStatus.CANCELLED}
        <div class="rail-section rail-section--actions">
          {#if task.taskStatus !== TaskStatus.IN_REVIEW}
            <Button
              variant={BUTTON_VARIANTS.SUCCESS}
              size={BUTTON_SIZES.SM}
              loading={updatingStatus}
              onclick={handleApproveTask}
            >
              ✓ Đánh dấu hoàn thành
            </Button>
            <Button
              variant={BUTTON_VARIANTS.OUTLINE}
              size={BUTTON_SIZES.SM}
              loading={updatingStatus}
              onclick={() => (changesModalOpen = true)}
            >
              ↩ Yêu cầu chỉnh sửa
            </Button>
          {/if}
          <Button
            variant={BUTTON_VARIANTS.DANGER}
            size={BUTTON_SIZES.SM}
            loading={updatingStatus}
            onclick={() => (cancelModalOpen = true)}
          >
            ✕ Hủy công việc
          </Button>
        </div>
      {/if}

      <div class="rail-meta-footer">
        <div><span>Mã việc:</span> <strong class="mono-text">{task.code}</strong></div>
        <div><span>Phòng ban:</span> <strong>{task.departmentName || UI_CONSTANTS.EMPTY_PLACEHOLDER}</strong></div>
      </div>
    </div>
  </aside>
</div>

<!-- MODAL: REQUEST CHANGES -->
<Modal bind:open={changesModalOpen} title="Yêu cầu chỉnh sửa kết quả" size="sm">
  <div class="modal-body-stack">
    <label class="rail-label" for="ws-review-note">Nội dung cần người thực hiện sửa</label>
    <textarea
      id="ws-review-note"
      rows="4"
      class="ws-textarea"
      placeholder="Ghi rõ điểm cần chỉnh sửa hoặc bổ sung..."
      bind:value={reviewNoteInput}
    ></textarea>
  </div>
  {#snippet footer()}
    <Button variant={BUTTON_VARIANTS.OUTLINE} size={BUTTON_SIZES.SM} onclick={() => (changesModalOpen = false)}>
      Hủy
    </Button>
    <Button variant={BUTTON_VARIANTS.DANGER} size={BUTTON_SIZES.SM} loading={updatingStatus} onclick={handleRequestChanges}>
      Gửi yêu cầu sửa
    </Button>
  {/snippet}
</Modal>

<!-- MODAL: CANCEL TASK -->
<Modal bind:open={cancelModalOpen} title={`Hủy công việc ${task.code}`} size="sm">
  <div class="modal-body-stack">
    <p class="cancel-warn-text">
      Bạn chắc chắn muốn hủy công việc <strong>"{task.title}"</strong>? Công việc sẽ chuyển sang trạng thái <strong>Đã hủy</strong> (vẫn lưu lịch sử, có thể mở lại sau).
    </p>
    <label class="rail-label" for="ws-cancel-reason">Lý do hủy (tùy chọn)</label>
    <textarea
      id="ws-cancel-reason"
      rows="3"
      class="ws-textarea"
      placeholder="VD: Thay đổi kế hoạch, trùng công việc khác..."
      bind:value={cancelReasonInput}
    ></textarea>
  </div>
  {#snippet footer()}
    <Button variant={BUTTON_VARIANTS.OUTLINE} size={BUTTON_SIZES.SM} onclick={() => (cancelModalOpen = false)}>
      Giữ lại
    </Button>
    <Button variant={BUTTON_VARIANTS.DANGER} size={BUTTON_SIZES.SM} loading={updatingStatus} onclick={handleCancelTask}>
      Xác nhận hủy việc
    </Button>
  {/snippet}
</Modal>

<style>
  .ws-root {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .ws-root--page {
    display: grid;
    grid-template-columns: minmax(0, 1.85fr) minmax(290px, 1fr);
    gap: 18px;
    align-items: start;
  }

  @media (max-width: 1024px) {
    .ws-root--page {
      grid-template-columns: 1fr;
    }
  }

  .ws-main {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
  }

  .ws-rail {
    position: sticky;
    top: 12px;
  }

  /* Stepper */
  .stepper-card {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 14px 18px;
  }

  .stepper-track {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .step-item {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-shrink: 0;
  }

  .step-dot {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 2px solid var(--pn-line-dark);
    background: var(--pn-sidebar-bg);
    color: var(--pn-ink-soft);
    font-size: 11.5px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .step-label {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--pn-ink-soft);
  }

  .step-item.is-done .step-dot {
    background: var(--pn-green);
    border-color: var(--pn-green);
    color: #ffffff;
  }

  .step-item.is-done .step-label {
    color: var(--pn-green-dark);
  }

  .step-item.is-current .step-dot {
    background: var(--pn-orange);
    border-color: var(--pn-orange);
    color: #ffffff;
  }

  .step-item.is-current .step-label {
    color: var(--pn-orange-hover);
    font-weight: 800;
  }

  .step-item.is-warn .step-dot {
    background: var(--pn-error);
    border-color: var(--pn-error);
    color: #ffffff;
  }

  .step-item.is-warn .step-label {
    color: var(--pn-error);
    font-weight: 800;
  }

  .step-line {
    flex: 1;
    height: 2px;
    background: var(--pn-line);
    min-width: 12px;
  }

  .step-line.is-filled {
    background: var(--pn-green);
  }

  /* Context-aware Next Best Action Banner */
  .nba-banner {
    border-radius: var(--pn-radius-lg);
    padding: 14px 16px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .nba-banner--orange {
    background: var(--pn-orange-mist);
    border: 1px solid var(--pn-orange-light);
  }

  .nba-banner--review {
    background: var(--pn-green-mist);
    border: 1px solid var(--pn-green);
  }

  .nba-banner--danger {
    background: var(--pn-error-bg);
    border: 1px solid var(--pn-error-border);
    color: var(--pn-error);
  }

  .nba-banner--cancelled {
    background: var(--pn-sidebar-bg);
    border: 1px dashed var(--pn-line-dark);
    color: var(--pn-ink-soft);
  }

  .cancel-warn-text {
    margin: 0 0 8px;
    font-size: 13.5px;
    color: var(--pn-ink);
    line-height: 1.5;
  }

  .nba-text {
    flex: 1;
    min-width: 200px;
  }

  .nba-text strong {
    font-size: 13.5px;
    display: block;
    margin-bottom: 2px;
  }

  .nba-text p {
    margin: 0;
    font-size: 12.5px;
    color: var(--pn-ink-soft);
  }

  .nba-banner--danger .nba-text p {
    color: var(--pn-error);
  }

  .nba-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  /* Panel Boxes */
  .panel-box {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 16px 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .panel-box--green {
    border-top: 3px solid var(--pn-green);
  }

  .panel-box__head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .panel-box__title {
    font-size: 14px;
    font-weight: 800;
    color: var(--pn-ink);
  }

  .panel-box__hint {
    display: block;
    font-size: 12px;
    color: var(--pn-ink-soft);
    margin-top: 2px;
  }

  .badge-pair {
    display: flex;
    gap: 6px;
  }

  .desc-content {
    font-size: 13.5px;
    color: var(--pn-ink);
    line-height: 1.65;
    white-space: pre-wrap;
    background: var(--pn-cream);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius);
    padding: 12px 14px;
  }

  .attach-strip {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .mini-label {
    font-size: 12px;
    font-weight: 700;
    color: var(--pn-ink-soft);
  }

  .chip-wrap {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .file-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 11px;
    border-radius: var(--pn-radius);
    border: 1px solid var(--pn-line-dark);
    background: var(--pn-sidebar-bg);
    color: var(--pn-ink);
    font-family: var(--pn-font-family);
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    text-decoration: none;
    transition: all var(--pn-transition);
  }

  .file-pill:hover {
    border-color: var(--pn-orange);
    background: var(--pn-orange-mist);
  }

  .file-pill--ext {
    color: var(--pn-orange-hover);
  }

  .file-pill__size {
    font-size: 11px;
    color: var(--pn-ink-soft);
    font-weight: 500;
  }

  /* Drag & Drop Upload */
  .upload-stack {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .dropzone {
    border: 1.5px dashed var(--pn-line-dark);
    border-radius: var(--pn-radius-lg);
    background: var(--pn-sidebar-bg);
    padding: 18px 16px;
    text-align: center;
    cursor: pointer;
    transition: all var(--pn-transition);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .dropzone:hover,
  .dropzone.is-dragging {
    border-color: var(--pn-orange);
    background: var(--pn-orange-mist);
  }

  .hidden-file-input {
    display: none;
  }

  .dropzone__icon {
    font-size: 22px;
  }

  .dropzone__main {
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-ink);
  }

  .dropzone__main span {
    color: var(--pn-orange-hover);
    text-decoration: underline;
  }

  .dropzone__sub {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  .pending-files {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .pending-file-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: var(--pn-radius-pill);
    background: var(--pn-green-mist);
    border: 1px solid var(--pn-green);
    color: var(--pn-green-dark);
    font-size: 12px;
    font-weight: 600;
  }

  .pending-file-chip--link {
    background: var(--pn-orange-mist);
    border-color: var(--pn-orange-light);
    color: var(--pn-ink);
  }

  .chip-remove {
    background: transparent;
    border: none;
    color: var(--pn-error);
    font-size: 15px;
    font-weight: 800;
    cursor: pointer;
    padding: 0 2px;
    line-height: 1;
  }

  .link-composer {
    display: grid;
    grid-template-columns: 1fr 1.5fr auto;
    gap: 8px;
    align-items: start;
  }

  .link-composer :global(.pn-input-group) {
    margin-bottom: 0;
  }

  .ws-textarea {
    width: 100%;
    box-sizing: border-box;
    font-family: var(--pn-font-family);
    font-size: 13.5px;
    padding: 9px 12px;
    border: 1px solid var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-paper);
    color: var(--pn-ink);
    resize: vertical;
    outline: none;
  }

  .ws-textarea:focus {
    border-color: var(--pn-orange);
    box-shadow: 0 0 0 2px rgba(240, 130, 30, 0.16);
  }

  .upload-footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  /* Submissions & Comments */
  .sub-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .sub-entry {
    padding: 12px 14px;
    border-radius: var(--pn-radius);
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .sub-entry__top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .sub-entry__note {
    margin: 0;
    font-size: 13px;
    color: var(--pn-ink);
    white-space: pre-wrap;
  }

  .person-inline {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }

  .avatar-xs,
  .avatar-sm {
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
    width: 24px;
    height: 24px;
    font-size: 10.5px;
  }

  .avatar-xs--soft,
  .avatar-sm--soft {
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line-dark);
    color: var(--pn-ink);
  }

  .avatar-sm {
    width: 34px;
    height: 34px;
    font-size: 12.5px;
  }

  .time-label {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  .comment-feed {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .comment-row {
    display: flex;
    gap: 10px;
    align-items: flex-start;
  }

  .comment-bubble {
    flex: 1;
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius);
    padding: 9px 12px;
  }

  .comment-bubble__top {
    display: flex;
    justify-content: space-between;
    font-size: 12.5px;
    margin-bottom: 3px;
  }

  .comment-bubble__text {
    font-size: 13px;
    color: var(--pn-ink);
    white-space: pre-wrap;
  }

  .comment-input-box {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .comment-input-actions {
    display: flex;
    justify-content: flex-end;
  }

  .muted-empty {
    margin: 0;
    font-size: 13px;
    color: var(--pn-ink-soft);
  }

  /* Right Metadata Rail */
  .rail-section {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--pn-line);
  }

  .rail-section--actions {
    gap: 8px;
  }

  .rail-label {
    font-size: 11.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--pn-ink-soft);
  }

  .person-card {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .person-name {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .person-sub {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  .due-box {
    border-radius: var(--pn-radius);
    padding: 9px 12px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 12.5px;
  }

  .due-box--normal {
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    color: var(--pn-ink);
  }

  .due-box--soon {
    background: var(--pn-warning-bg);
    border: 1px solid var(--pn-warning-border);
    color: var(--pn-warning);
  }

  .due-box--overdue {
    background: var(--pn-error-bg);
    border: 1px solid var(--pn-error-border);
    color: var(--pn-error);
  }

  .due-box--done {
    background: var(--pn-success-bg);
    border: 1px solid var(--pn-success-border);
    color: var(--pn-success);
  }

  .rail-progress-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .progress-pct {
    font-size: 14px;
    color: var(--pn-orange-hover);
  }

  .ws-slider {
    width: 100%;
    accent-color: var(--pn-orange);
  }

  .rail-meta-footer {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .mono-text {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  }

  .modal-body-stack {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
</style>
