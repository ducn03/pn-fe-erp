import { apiClient, ENDPOINTS, type ApiEnvelope, type QueryParams } from '$core/api';
import { UI_CONSTANTS } from '$core/constants';
import type {
  CreateUserInput,
  LoginLogItem,
  LoginLogListResult,
  LogSearchParams,
  UpdateUserInput,
  User,
  UserListParams
} from './identity.types';

interface RawUserRecord {
  id: number | string;
  username: string;
  fullName?: string;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  departmentId?: number;
  departmentName?: string;
  department?: string;
  managerId?: number;
  managerName?: string;
  jobTitle?: string;
  teamName?: string;
  employmentType?: string;
  responsibilities?: string;
  coordination?: string;
  companyId?: number;
  status: string;
  roleId?: number;
  roleCode?: string;
  roleName?: string;
  roleLevel?: number;
  canManage?: boolean;
  roles?: string[];
  role?: string;
  roleIds?: number[];
  permissionIds?: number[];
  permissions?: string[];
  lastLoginAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface SpringPageData<T> {
  content?: T[];
  totalElements?: number;
}

interface PagedEnvelope<T> extends ApiEnvelope<T> {
  paging?: {
    totalElements?: number;
  };
}

function normalizeUser(raw: RawUserRecord, fallbackRole?: string, fallbackDept?: string): User {
  let primaryRole = 'Nhân Viên';
  if (raw.roleName) {
    primaryRole = raw.roleName;
  } else if (raw.roleCode) {
    primaryRole = raw.roleCode;
  } else if (Array.isArray(raw.roles) && raw.roles.length > 0) {
    primaryRole = raw.roles[0];
  } else if (raw.role) {
    primaryRole = raw.role;
  } else if (fallbackRole) {
    primaryRole = fallbackRole;
  }

  let deptName = '';
  if (raw.departmentName) {
    deptName = raw.departmentName;
  } else if (raw.department) {
    deptName = raw.department;
  } else if (fallbackDept) {
    deptName = fallbackDept;
  }

  return {
    id: raw.id,
    username: raw.username,
    fullName: raw.fullName || raw.username,
    email: raw.email || '',
    phone: raw.phone,
    avatarUrl: raw.avatarUrl,
    departmentId: raw.departmentId,
    departmentName: deptName,
    department: deptName,
    managerId: raw.managerId,
    managerName: raw.managerName,
    jobTitle: raw.jobTitle,
    teamName: raw.teamName,
    employmentType: raw.employmentType,
    responsibilities: raw.responsibilities,
    coordination: raw.coordination,
    companyId: raw.companyId,
    status: raw.status,
    roleId: raw.roleId,
    roleCode: raw.roleCode,
    roleName: raw.roleName,
    roleLevel: raw.roleLevel,
    canManage: raw.canManage,
    roles: raw.roles || [],
    role: primaryRole,
    roleIds: raw.roleIds || [],
    permissionIds: raw.permissionIds || [],
    permissions: raw.permissions || [],
    lastLoginAt: raw.lastLoginAt,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt
  };
}

export async function getUsers(params?: UserListParams): Promise<User[]> {
  const queryParams: QueryParams = {
    page: params?.page ?? 0,
    size: params?.size ?? 50
  };

  if (params?.keyword) {
    queryParams.keyword = params.keyword;
  }
  if (params?.status) {
    queryParams.status = params.status;
  }
  if (params?.departmentId) {
    queryParams.departmentId = params.departmentId;
  }
  if (params?.companyId) {
    queryParams.companyId = params.companyId;
  }

  const data = await apiClient.getData<RawUserRecord[] | SpringPageData<RawUserRecord>>(
    ENDPOINTS.IDENTITY.USERS,
    queryParams
  );

  let rawList: RawUserRecord[] = [];
  if (Array.isArray(data)) {
    rawList = data;
  } else if (data && Array.isArray(data.content)) {
    rawList = data.content;
  }

  return rawList.map((u) => normalizeUser(u));
}

export async function createUser(input: CreateUserInput): Promise<User> {
  const payload: Record<string, unknown> = {
    username: input.username,
    fullName: input.fullName,
    password: input.password
  };

  if (input.email) payload.email = input.email;
  if (input.phone) payload.phone = input.phone;
  if (input.departmentId) payload.departmentId = input.departmentId;
  if (input.roleId) payload.roleId = input.roleId;
  if (input.roleIds && input.roleIds.length > 0) payload.roleIds = input.roleIds;
  if (input.permissionIds && input.permissionIds.length > 0) payload.permissionIds = input.permissionIds;
  if (input.companyId) payload.companyId = input.companyId;
  if (input.managerId) payload.managerId = input.managerId;
  if (input.jobTitle) payload.jobTitle = input.jobTitle;
  if (input.teamName) payload.teamName = input.teamName;
  if (input.employmentType) payload.employmentType = input.employmentType;
  if (input.responsibilities) payload.responsibilities = input.responsibilities;
  if (input.coordination) payload.coordination = input.coordination;

  const created = await apiClient.postData<RawUserRecord>(ENDPOINTS.IDENTITY.USERS, payload);
  return normalizeUser(created, input.role, input.department);
}

export async function generateUsername(fullName: string): Promise<string> {
  const result = await apiClient.getData<string>(ENDPOINTS.IDENTITY.GENERATE_USERNAME, { fullName });
  return result || '';
}

export async function getUserById(id: number | string): Promise<User> {
  const raw = await apiClient.getData<RawUserRecord>(ENDPOINTS.IDENTITY.USER_BY_ID(id));
  return normalizeUser(raw);
}

export async function updateUser(id: number | string, input: UpdateUserInput): Promise<User> {
  const updated = await apiClient.putData<RawUserRecord>(ENDPOINTS.IDENTITY.USER_BY_ID(id), input);
  return normalizeUser(updated);
}

export async function getLoginLogs(params?: LogSearchParams): Promise<LoginLogListResult> {
  const queryParams: QueryParams = {
    page: params?.page ?? 1,
    size: params?.size ?? UI_CONSTANTS.DEFAULT_PAGE_SIZE
  };
  if (params?.username) queryParams.username = params.username;
  if (params?.status) queryParams.status = params.status;
  if (params?.keyword) queryParams.keyword = params.keyword;

  const res = await apiClient.get<
    PagedEnvelope<LoginLogItem[] | SpringPageData<LoginLogItem>> | LoginLogItem[]
  >(ENDPOINTS.IDENTITY.LOGS_LOGIN, queryParams);

  let items: LoginLogItem[] = [];
  let total = 0;

  if (Array.isArray(res)) {
    items = res;
    total = items.length;
  } else if (res && res.data) {
    if (Array.isArray(res.data)) {
      items = res.data;
      total = res.paging?.totalElements ?? res.meta?.totalElements ?? items.length;
    } else if (Array.isArray(res.data.content)) {
      items = res.data.content;
      total = res.data.totalElements ?? items.length;
    }
  }

  return { items, total };
}
