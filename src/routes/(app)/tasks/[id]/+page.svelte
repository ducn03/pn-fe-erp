<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import {
    Badge,
    Button,
    Card,
    Input,
    Modal,
    toast,
    BADGE_VARIANTS,
    BUTTON_SIZES,
    BUTTON_VARIANTS,
    CARD_ACCENTS
  } from '$ui';
  import { PermissionCode, UI_CONSTANTS } from '$core/constants';
  import { authStore } from '$core/stores';
  import { DateHelper, getErrorMessage, StringHelper } from '$core/utils';
  import { AccessDenied } from '$features/auth';
  import { AppPageHeader } from '$features/navigation';
  import {
    addTaskComment,
    downloadTaskFile,
    formatFileSize,
    getTaskDetail,
    getTaskPriorityMeta,
    getTaskStatusMeta,
    submitTaskResult,
    TaskStatus,
    updateTaskStatus,
    type ExternalLink,
    type TaskDetail
  } from '$features/tasks';

  interface Props {
    data: { taskId: string };
  }

  let { data }: Props = $props();

  let canView = $derived(
    authStore.isAdmin || authStore.hasPermission(PermissionCode.TASK_VIEW)
  );

  let loading = $state(false);
  let detail = $state<TaskDetail | null>(null);

  // Progress update
  let progressDraft = $state(0);
  let updatingStatus = $state(false);

  // Result submission form
  let submitNote = $state('');
  let submitFiles = $state<File[]>([]);
  let submitLinks = $state<ExternalLink[]>([]);
  let newLinkLabel = $state('');
  let newLinkUrl = $state('');
  let submitting = $state(false);

  // Request changes modal
  let changesModalOpen = $state(false);
  let reviewNoteInput = $state('');

  // Comment
  let commentInput = $state('');
  let postingComment = $state(false);

  let task = $derived(detail?.task);
  let currentUserId = $derived(Number(authStore.user?.id || 0));

  let isAssignee = $derived(
    task !== undefined && task.assigneeId === currentUserId
  );

  let isCreatorOrManager = $derived(
    task !== undefined &&
      (task.creatorId === currentUserId ||
        authStore.isAdmin ||
        authStore.hasPermission(PermissionCode.TASK_MANAGE))
  );

  let statusMeta = $derived(getTaskStatusMeta(task?.taskStatus));
  let priorityMeta = $derived(getTaskPriorityMeta(task?.priority));

  let pageHeadTitle = $derived.by(() => {
    if (task) {
      return `${task.code} - ${task.title}`;
    }
    return 'Chi Tiết Công Việc';
  });

  let headerTitle = $derived.by(() => {
    if (task) {
      return `${task.code}: ${task.title}`;
    }
    return 'Chi tiết công việc';
  });

  let headerSubtitle = $derived.by(() => {
    if (task) {
      return `Người giao: ${task.creatorName} → Người thực hiện: ${task.assigneeName}`;
    }
    return undefined;
  });

  async function loadDetail() {
    if (!canView) {
      return;
    }
    loading = true;
    try {
      const res = await getTaskDetail(data.taskId);
      detail = res;
      progressDraft = res.task.progressPercent;
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể tải chi tiết công việc'));
    } finally {
      loading = false;
    }
  }

  async function handleStartWork() {
    if (!task) return;
    updatingStatus = true;
    try {
      await updateTaskStatus(task.id, {
        taskStatus: TaskStatus.IN_PROGRESS,
        progressPercent: Math.max(task.progressPercent, 20)
      });
      toast.success('Đã chuyển công việc sang trạng thái Đang thực hiện.');
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể cập nhật trạng thái'));
    } finally {
      updatingStatus = false;
    }
  }

  async function handleSaveProgress() {
    if (!task) return;
    updatingStatus = true;
    try {
      await updateTaskStatus(task.id, {
        progressPercent: progressDraft
      });
      toast.success(`Đã cập nhật tiến độ lên ${progressDraft}%.`);
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể cập nhật tiến độ'));
    } finally {
      updatingStatus = false;
    }
  }

  async function handleApproveTask() {
    if (!task) return;
    updatingStatus = true;
    try {
      await updateTaskStatus(task.id, {
        taskStatus: TaskStatus.DONE,
        progressPercent: 100
      });
      toast.success('Đã duyệt hoàn thành công việc & gửi thông báo cho nhân sự.');
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể duyệt hoàn thành'));
    } finally {
      updatingStatus = false;
    }
  }

  async function handleRequestChanges() {
    if (!task) return;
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
      toast.success('Đã gửi yêu cầu chỉnh sửa & thông báo cho người thực hiện.');
      changesModalOpen = false;
      reviewNoteInput = '';
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể gửi yêu cầu chỉnh sửa'));
    } finally {
      updatingStatus = false;
    }
  }

  function handleSubmissionFilesChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      submitFiles = Array.from(input.files);
    } else {
      submitFiles = [];
    }
  }

  function addExternalLink() {
    if (StringHelper.isBlank(newLinkUrl)) {
      toast.error('Vui lòng nhập đường dẫn (Google Drive, Canva, Figma...).');
      return;
    }
    const label = StringHelper.trim(newLinkLabel) || 'Liên kết kết quả';
    const url = StringHelper.trim(newLinkUrl);
    submitLinks = [...submitLinks, { label, url }];
    newLinkLabel = '';
    newLinkUrl = '';
  }

  function removeExternalLink(index: number) {
    submitLinks = submitLinks.filter((_, idx) => idx !== index);
  }

  async function handleSubmitResult() {
    if (!task) return;
    if (
      StringHelper.isBlank(submitNote) &&
      submitFiles.length === 0 &&
      submitLinks.length === 0
    ) {
      toast.error('Vui lòng tải lên ít nhất 1 tệp, gắn liên kết hoặc nhập ghi chú kết quả.');
      return;
    }
    submitting = true;
    try {
      await submitTaskResult(task.id, StringHelper.trim(submitNote), submitLinks, submitFiles);
      toast.success('Đã nộp kết quả công việc & gửi thông báo cho người giao việc!');
      submitNote = '';
      submitFiles = [];
      submitLinks = [];
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể nộp kết quả công việc'));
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
    if (!task) return;
    if (StringHelper.isBlank(commentInput)) {
      return;
    }
    postingComment = true;
    try {
      await addTaskComment(task.id, StringHelper.trim(commentInput));
      commentInput = '';
      await loadDetail();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Không thể gửi bình luận'));
    } finally {
      postingComment = false;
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
  <div class="task-detail-page">
    <AppPageHeader
      title={headerTitle}
      subtitle={headerSubtitle}
      leafLabel={task?.code || data.taskId}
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

    {#if task && detail}
      <!-- SUMMARY & ACTION CARD -->
      <Card accent={CARD_ACCENTS.ORANGE}>
        <div class="summary-top">
          <div class="badges-row">
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
            <Badge variant={priorityMeta.variant}>Ưu tiên: {priorityMeta.label}</Badge>
            {#if task.overdue}
              <Badge variant={BADGE_VARIANTS.ERROR}>Quá hạn</Badge>
            {/if}
          </div>

          <div class="action-buttons">
            {#if (isAssignee || isCreatorOrManager) && (task.taskStatus === TaskStatus.TODO || task.taskStatus === TaskStatus.CHANGES_REQUESTED)}
              <Button
                variant={BUTTON_VARIANTS.PRIMARY}
                size={BUTTON_SIZES.SM}
                onclick={handleStartWork}
                loading={updatingStatus}
              >
                Bắt đầu làm
              </Button>
            {/if}

            {#if isCreatorOrManager && task.taskStatus !== TaskStatus.DONE && task.taskStatus !== TaskStatus.CANCELLED}
              <Button
                variant={BUTTON_VARIANTS.SUCCESS}
                size={BUTTON_SIZES.SM}
                onclick={handleApproveTask}
                loading={updatingStatus}
              >
                Duyệt hoàn thành
              </Button>
              <Button
                variant={BUTTON_VARIANTS.DANGER}
                size={BUTTON_SIZES.SM}
                onclick={() => (changesModalOpen = true)}
                loading={updatingStatus}
              >
                Yêu cầu sửa lại
              </Button>
            {/if}
          </div>
        </div>

        {#if task.reviewNote}
          <div class="review-note-box">
            <strong>Yêu cầu chỉnh sửa từ người duyệt:</strong> {task.reviewNote}
          </div>
        {/if}

        <div class="meta-grid">
          <div class="meta-item">
            <span class="meta-label">Người thực hiện</span>
            <span class="meta-value">{task.assigneeName}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">Người giao việc</span>
            <span class="meta-value">{task.creatorName}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">Phòng ban</span>
            <span class="meta-value">{task.departmentName || UI_CONSTANTS.EMPTY_PLACEHOLDER}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">Hạn chót</span>
            <span class="meta-value" class:overdue-text={task.overdue}>
              {DateHelper.formatDateTime(task.dueDate)}
            </span>
          </div>
        </div>

        <div class="description-block">
          <div class="section-mini-title">Mô tả yêu cầu công việc</div>
          <p class="description-text">
            {task.description || 'Không có mô tả bổ sung.'}
          </p>
        </div>

        <!-- Progress Control -->
        <div class="progress-control">
          <span class="meta-label">Tiến độ hoàn thành: <strong>{progressDraft}%</strong></span>
          <div class="progress-slider-row">
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              bind:value={progressDraft}
              disabled={!isAssignee && !isCreatorOrManager}
              class="progress-slider"
            />
            {#if isAssignee || isCreatorOrManager}
              <Button
                variant={BUTTON_VARIANTS.OUTLINE}
                size={BUTTON_SIZES.SM}
                onclick={handleSaveProgress}
                loading={updatingStatus}
              >
                Cập nhật tiến độ
              </Button>
            {/if}
          </div>
        </div>

        <!-- Reference Attachments -->
        {#if detail.taskAttachments.length > 0}
          <div class="attachments-block">
            <div class="section-mini-title">Tài liệu đính kèm khi giao việc</div>
            <div class="file-chip-list">
              {#each detail.taskAttachments as file (file.id)}
                <button
                  type="button"
                  class="file-chip"
                  onclick={() => handleDownloadFile(file.id, file.originalFilename)}
                >
                  <span>📎 {file.originalFilename}</span>
                  <span class="file-size">({formatFileSize(file.fileSize)})</span>
                </button>
              {/each}
            </div>
          </div>
        {/if}
      </Card>

      <!-- UPLOAD RESULT CARD -->
      {#if (isAssignee || isCreatorOrManager) && task.taskStatus !== TaskStatus.CANCELLED}
        <Card
          title="Tải lên kết quả công việc (Nộp bài)"
          subtitle="Khi nhấn nộp kết quả, trạng thái sẽ chuyển sang Chờ duyệt và hệ thống tự động thông báo cho người giao việc"
          accent={CARD_ACCENTS.GREEN}
        >
          <div class="submit-form">
            <div class="field-group">
              <label class="field-label" for="sub-note">Ghi chú / báo cáo kết quả</label>
              <textarea
                id="sub-note"
                rows="3"
                class="pn-textarea"
                placeholder="Mô tả những gì bạn đã hoàn thành..."
                bind:value={submitNote}
              ></textarea>
            </div>

            <div class="file-field">
              <label class="field-label" for="sub-files">
                Đính kèm tệp kết quả (PDF, Excel, Word, Ảnh, ZIP — tối đa 25MB/tệp)
              </label>
              <input
                id="sub-files"
                type="file"
                multiple
                class="file-input"
                onchange={handleSubmissionFilesChange}
              />
              {#if submitFiles.length > 0}
                <div class="selected-files-list">
                  {#each submitFiles as file}
                    <span class="selected-file-pill">{file.name} ({formatFileSize(file.size)})</span>
                  {/each}
                </div>
              {/if}
            </div>

            <div class="links-builder">
              <div class="field-label">Liên kết ngoài (Google Drive, Canva, Figma...)</div>
              <div class="links-inputs">
                <Input placeholder="Tên hiển thị (VD: File thiết kế Canva)" bind:value={newLinkLabel} />
                <Input placeholder="https://..." bind:value={newLinkUrl} />
                <Button variant={BUTTON_VARIANTS.OUTLINE} size={BUTTON_SIZES.SM} onclick={addExternalLink}>
                  + Thêm link
                </Button>
              </div>
              {#if submitLinks.length > 0}
                <div class="links-preview">
                  {#each submitLinks as link, idx}
                    <div class="link-item">
                      <span>🔗 <strong>{link.label}</strong>: {link.url}</span>
                      <button type="button" class="remove-link-btn" onclick={() => removeExternalLink(idx)}>
                        ×
                      </button>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>

            <div class="submit-actions">
              <Button variant={BUTTON_VARIANTS.SUCCESS} onclick={handleSubmitResult} loading={submitting}>
                📤 Tải lên kết quả &amp; Gửi thông báo
              </Button>
            </div>
          </div>
        </Card>
      {/if}

      <!-- SUBMISSIONS HISTORY -->
      <Card
        title={`Lịch sử kết quả đã nộp (${detail.submissions.length})`}
        subtitle="Lưu trữ đầy đủ các phiên bản nộp bài theo thứ tự mới nhất"
      >
        {#if detail.submissions.length === 0}
          <p class="empty-desc">Chưa có kết quả nào được tải lên cho công việc này.</p>
        {:else}
          <div class="submissions-list">
            {#each detail.submissions as sub (sub.id)}
              <div class="submission-card">
                <div class="submission-head">
                  <div class="submission-title">
                    <Badge variant={BADGE_VARIANTS.PRIMARY}>Lần nộp #{sub.versionNo}</Badge>
                    <strong>{sub.submittedByName}</strong>
                  </div>
                  <span class="sub-time">{DateHelper.formatDateTime(sub.createdAt)}</span>
                </div>

                {#if sub.note}
                  <p class="submission-note">{sub.note}</p>
                {/if}

                {#if sub.files.length > 0}
                  <div class="file-chip-list">
                    {#each sub.files as file (file.id)}
                      <button
                        type="button"
                        class="file-chip"
                        onclick={() => handleDownloadFile(file.id, file.originalFilename)}
                      >
                        <span>⬇️ {file.originalFilename}</span>
                        <span class="file-size">({formatFileSize(file.fileSize)})</span>
                      </button>
                    {/each}
                  </div>
                {/if}

                {#if sub.externalLinks.length > 0}
                  <div class="ext-links-list">
                    {#each sub.externalLinks as link}
                      <a href={link.url} target="_blank" rel="noopener noreferrer" class="ext-link-pill">
                        🔗 {link.label}
                      </a>
                    {/each}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        {/if}
      </Card>

      <!-- COMMENTS -->
      <Card title={`Trao đổi & Bình luận (${detail.comments.length})`}>
        <div class="comments-list">
          {#if detail.comments.length === 0}
            <p class="empty-desc">Chưa có bình luận nào.</p>
          {:else}
            {#each detail.comments as cmt (cmt.id)}
              <div class="comment-item">
                <div class="comment-head">
                  <strong>{cmt.authorName}</strong>
                  <span class="sub-time">{DateHelper.formatDateTime(cmt.createdAt)}</span>
                </div>
                <div class="comment-body">{cmt.content}</div>
              </div>
            {/each}
          {/if}
        </div>

        <div class="comment-composer">
          <textarea
            rows="2"
            class="pn-textarea comment-textarea"
            placeholder="Nhập bình luận trao đổi về công việc..."
            bind:value={commentInput}
          ></textarea>
          <Button
            variant={BUTTON_VARIANTS.PRIMARY}
            size={BUTTON_SIZES.SM}
            onclick={handlePostComment}
            loading={postingComment}
          >
            Gửi bình luận
          </Button>
        </div>
      </Card>
    {/if}
  </div>

  <!-- MODAL: REQUEST CHANGES -->
  <Modal bind:open={changesModalOpen} title="Yêu cầu chỉnh sửa kết quả" size="sm">
    <div class="field-group">
      <label class="field-label" for="review-note">Nội dung cần sửa</label>
      <textarea
        id="review-note"
        rows="4"
        class="pn-textarea"
        placeholder="Nhập lý do hoặc hạng mục cần người thực hiện bổ sung..."
        bind:value={reviewNoteInput}
      ></textarea>
    </div>

    {#snippet footer()}
      <Button variant={BUTTON_VARIANTS.OUTLINE} onclick={() => (changesModalOpen = false)}>
        Hủy
      </Button>
      <Button variant={BUTTON_VARIANTS.DANGER} onclick={handleRequestChanges} loading={updatingStatus}>
        Gửi yêu cầu chỉnh sửa
      </Button>
    {/snippet}
  </Modal>
{/if}

<style>
  .task-detail-page {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .summary-top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--pn-line);
    margin-bottom: 16px;
  }

  .badges-row,
  .action-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .review-note-box {
    padding: 12px 14px;
    border-radius: var(--pn-radius);
    background: var(--pn-error-bg);
    border: 1px solid var(--pn-error);
    color: var(--pn-error);
    font-size: 13.5px;
    margin-bottom: 16px;
  }

  .meta-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 14px;
    margin-bottom: 16px;
  }

  .meta-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .meta-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--pn-ink-soft);
    text-transform: uppercase;
  }

  .meta-value {
    font-size: 14px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .overdue-text {
    color: var(--pn-error);
  }

  .section-mini-title {
    font-size: 13px;
    font-weight: 700;
    color: var(--pn-ink);
    margin-bottom: 6px;
  }

  .description-block {
    padding: 14px 16px;
    background: var(--pn-cream);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius);
    margin-bottom: 16px;
  }

  .description-text {
    margin: 0;
    white-space: pre-wrap;
    font-size: 14px;
    color: var(--pn-ink);
    line-height: 1.6;
  }

  .progress-control {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 14px;
  }

  .progress-slider-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }

  .progress-slider {
    flex: 1;
    min-width: 200px;
    accent-color: var(--pn-orange);
  }

  .attachments-block {
    padding-top: 12px;
    border-top: 1px solid var(--pn-line);
  }

  .file-chip-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
  }

  .file-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 12px;
    border-radius: var(--pn-radius);
    border: 1px solid var(--pn-line-dark);
    background: var(--pn-paper);
    color: var(--pn-ink);
    font-family: var(--pn-font-family);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all var(--pn-transition);
  }

  .file-chip:hover {
    border-color: var(--pn-orange);
    background: var(--pn-orange-mist);
  }

  .file-size {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
    font-weight: 400;
  }

  .submit-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .field-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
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

  .file-field {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    border: 1px dashed var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-sidebar-bg);
  }

  .file-input {
    font-size: 13px;
  }

  .selected-files-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .selected-file-pill {
    font-size: 12px;
    padding: 3px 10px;
    border-radius: var(--pn-radius-pill);
    background: var(--pn-green-mist);
    color: var(--pn-green-dark);
    font-weight: 600;
  }

  .links-builder {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .links-inputs {
    display: grid;
    grid-template-columns: 1fr 1.5fr auto;
    gap: 10px;
    align-items: start;
  }

  .links-inputs :global(.pn-input-group) {
    margin-bottom: 0;
  }

  .links-preview {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .link-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 12px;
    border-radius: var(--pn-radius);
    background: var(--pn-cream);
    border: 1px solid var(--pn-line);
    font-size: 13px;
  }

  .remove-link-btn {
    background: transparent;
    border: none;
    font-size: 18px;
    color: var(--pn-error);
    cursor: pointer;
    padding: 0 6px;
  }

  .submit-actions {
    display: flex;
    justify-content: flex-end;
  }

  .submissions-list {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .submission-card {
    padding: 14px 16px;
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius);
    background: var(--pn-sidebar-bg);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .submission-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }

  .submission-title {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .sub-time {
    font-size: 12px;
    color: var(--pn-ink-soft);
  }

  .submission-note {
    margin: 0;
    font-size: 13.5px;
    color: var(--pn-ink);
    white-space: pre-wrap;
  }

  .ext-links-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .ext-link-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: var(--pn-radius);
    background: var(--pn-paper);
    border: 1px solid var(--pn-line-dark);
    color: var(--pn-orange);
    font-size: 13px;
    font-weight: 600;
    text-decoration: none;
  }

  .ext-link-pill:hover {
    text-decoration: underline;
  }

  .comments-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-bottom: 14px;
  }

  .comment-item {
    padding: 10px 14px;
    border-radius: var(--pn-radius);
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
  }

  .comment-head {
    display: flex;
    justify-content: space-between;
    margin-bottom: 4px;
    font-size: 13px;
  }

  .comment-body {
    font-size: 13.5px;
    color: var(--pn-ink);
    white-space: pre-wrap;
  }

  .comment-composer {
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: flex-end;
  }

  .comment-textarea {
    width: 100%;
    box-sizing: border-box;
  }

  .empty-desc {
    margin: 0;
    font-size: 13.5px;
    color: var(--pn-ink-soft);
  }
</style>
