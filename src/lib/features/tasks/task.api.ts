import { apiClient, ENDPOINTS, type QueryParams } from '$core/api';
import type {
  AssigneeOption,
  CreateTaskInput,
  ExternalLink,
  FileObjectItem,
  TaskComment,
  TaskDetail,
  TaskItem,
  TaskSearchParams,
  TaskSubmission,
  TaskSummary,
  UpdateTaskStatusInput
} from './task.types';

export async function getTasks(search?: TaskSearchParams): Promise<TaskItem[]> {
  const params: QueryParams = {};
  if (search) {
    if (search.scope) params.scope = search.scope;
    if (search.taskStatus && search.taskStatus !== 'ALL') params.taskStatus = search.taskStatus;
    if (search.priority && search.priority !== 'ALL') params.priority = search.priority;
    if (search.assigneeId) params.assigneeId = search.assigneeId;
    if (search.departmentId) params.departmentId = search.departmentId;
    if (search.overdueOnly) params.overdueOnly = true;
    if (search.keyword) params.keyword = search.keyword;
  }
  const data = await apiClient.getData<TaskItem[]>(ENDPOINTS.TICKET.TASKS, params);
  return data || [];
}

export async function getTaskSummary(scope?: string): Promise<TaskSummary> {
  return await apiClient.getData<TaskSummary>(ENDPOINTS.TICKET.TASK_SUMMARY, { scope });
}

export async function getTaskAssignees(): Promise<AssigneeOption[]> {
  const data = await apiClient.getData<AssigneeOption[]>(ENDPOINTS.TICKET.TASK_ASSIGNEES);
  return data || [];
}

export async function getTaskDetail(id: number | string): Promise<TaskDetail> {
  return await apiClient.getData<TaskDetail>(ENDPOINTS.TICKET.TASK_BY_ID(id));
}

export async function createTask(input: CreateTaskInput): Promise<TaskItem> {
  return await apiClient.postData<TaskItem>(ENDPOINTS.TICKET.TASKS, input);
}

export async function uploadTaskAttachments(taskId: number | string, files: File[]): Promise<FileObjectItem[]> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  return await apiClient.postFormData<FileObjectItem[]>(
    ENDPOINTS.TICKET.TASK_ATTACHMENTS(taskId),
    formData
  );
}

export async function updateTaskStatus(
  id: number | string,
  input: UpdateTaskStatusInput
): Promise<TaskItem> {
  return await apiClient.patchData<TaskItem>(ENDPOINTS.TICKET.TASK_STATUS(id), input);
}

export async function submitTaskResult(
  id: number | string,
  note: string,
  externalLinks: ExternalLink[],
  files: File[]
): Promise<TaskSubmission> {
  const formData = new FormData();
  if (note) {
    formData.append('note', note);
  }
  if (externalLinks.length > 0) {
    formData.append('externalLinks', JSON.stringify(externalLinks));
  }
  for (const file of files) {
    formData.append('files', file);
  }
  return await apiClient.postFormData<TaskSubmission>(ENDPOINTS.TICKET.TASK_SUBMISSIONS(id), formData);
}

export async function addTaskComment(id: number | string, content: string): Promise<TaskComment> {
  return await apiClient.postData<TaskComment>(ENDPOINTS.TICKET.TASK_COMMENTS(id), { content });
}

export async function downloadTaskFile(fileId: number, fallbackFilename: string): Promise<void> {
  const { blob, filename } = await apiClient.downloadBlob(ENDPOINTS.TICKET.FILE_DOWNLOAD(fileId));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || fallbackFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
