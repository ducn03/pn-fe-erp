export enum UserStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  LOCKED = 'LOCKED'
}

export enum LoginLogStatus {
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED'
}

export enum EmploymentType {
  FULL_TIME = 'FULL_TIME',
  PART_TIME = 'PART_TIME',
  INTERN = 'INTERN',
  PROBATION = 'PROBATION',
  SYSTEM = 'SYSTEM'
}

export enum UserRoleCode {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ROLE_ADMIN = 'ROLE_ADMIN',
  ROLE_DIRECTOR = 'ROLE_DIRECTOR',
  ROLE_BRANCH_MANAGER = 'ROLE_BRANCH_MANAGER',
  ROLE_MARKETING_MANAGER = 'ROLE_MARKETING_MANAGER',
  ROLE_KE_TOAN = 'ROLE_KE_TOAN',
  ROLE_MEDIA_EXECUTIVE = 'ROLE_MEDIA_EXECUTIVE',
  ROLE_ECOMMERCE_EXECUTIVE = 'ROLE_ECOMMERCE_EXECUTIVE',
  ROLE_QC_FULFILLMENT = 'ROLE_QC_FULFILLMENT',
  ROLE_IT_DEVELOPER = 'ROLE_IT_DEVELOPER'
}

export type UserRole = UserRoleCode | string;

export interface User {
  id: number | string;
  username: string;
  fullName: string;
  email: string;
  phone?: string;
  avatarUrl?: string;
  departmentId?: number;
  departmentName?: string;
  department?: string;
  managerId?: number;
  managerName?: string;
  jobTitle?: string;
  teamName?: string;
  employmentType?: EmploymentType | string;
  responsibilities?: string;
  coordination?: string;
  companyId?: number;
  status: UserStatus | string;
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

export interface CreateUserInput {
  username?: string;
  password?: string;
  fullName: string;
  email?: string;
  phone?: string;
  roleId?: number;
  role?: string;
  roleIds?: number[];
  permissionIds?: number[];
  departmentId?: number;
  department?: string;
  managerId?: number;
  jobTitle?: string;
  teamName?: string;
  employmentType?: string;
  responsibilities?: string;
  coordination?: string;
  companyId?: number;
}

export interface UserListParams {
  keyword?: string;
  status?: string;
  companyId?: number;
  departmentId?: number;
  page?: number;
  size?: number;
}

export interface UpdateUserInput {
  username?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  departmentId?: number;
  managerId?: number | null;
  jobTitle?: string;
  teamName?: string;
  employmentType?: string;
  responsibilities?: string;
  coordination?: string;
  roleId?: number;
  roleIds?: number[];
  permissionIds?: number[];
  avatarUrl?: string;
}

export interface LoginLogItem {
  id: number;
  userId?: number;
  username: string;
  ipAddress?: string;
  userAgent?: string;
  failureReason?: string;
  status: LoginLogStatus | string;
  createdAt: string;
}

export interface LogSearchParams {
  username?: string;
  status?: string;
  keyword?: string;
  page?: number;
  size?: number;
}

export interface LoginLogListResult {
  items: LoginLogItem[];
  total: number;
}
