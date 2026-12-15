import { apiClient, ENDPOINTS, type ApiEnvelope } from '$core/api';
import type {
  Company,
  UpdateCompanyInput,
  Department,
  Role,
  Permission,
  CompanyResource,
  OrgMember
} from './company.types';

export async function getCompany(): Promise<Company> {
  const res = await apiClient.get<ApiEnvelope<Company> | Company>(ENDPOINTS.IDENTITY.COMPANY);
  return (res as any)?.data || res;
}

export async function updateCompany(input: UpdateCompanyInput): Promise<Company> {
  const res = await apiClient.put<ApiEnvelope<Company> | Company>(ENDPOINTS.IDENTITY.COMPANY, input);
  return (res as any)?.data || res;
}

export async function getDepartments(): Promise<Department[]> {
  const res = await apiClient.get<ApiEnvelope<Department[]> | Department[]>(ENDPOINTS.IDENTITY.DEPARTMENTS);
  return (res as any)?.data || res || [];
}

export async function getRoles(): Promise<Role[]> {
  const res = await apiClient.get<ApiEnvelope<Role[]> | Role[]>(ENDPOINTS.IDENTITY.ROLES);
  return (res as any)?.data || res || [];
}

export async function updateRolePermissions(roleId: number, permissionIds: number[]): Promise<Role> {
  const res = await apiClient.put<ApiEnvelope<Role> | Role>(
    ENDPOINTS.IDENTITY.ROLES_PERMISSIONS(roleId),
    { permissionIds }
  );
  return (res as any)?.data || res;
}

export async function getPermissions(): Promise<Permission[]> {
  const res = await apiClient.get<ApiEnvelope<Permission[]> | Permission[]>(ENDPOINTS.IDENTITY.PERMISSIONS);
  return (res as any)?.data || res || [];
}

export async function getCompanyResources(): Promise<CompanyResource[]> {
  const res = await apiClient.get<ApiEnvelope<CompanyResource[]> | CompanyResource[]>(
    ENDPOINTS.IDENTITY.COMPANY_RESOURCES
  );
  return (res as any)?.data || res || [];
}

export async function getOrgChart(): Promise<OrgMember[]> {
  const res = await apiClient.get<ApiEnvelope<OrgMember[]> | OrgMember[]>(
    ENDPOINTS.IDENTITY.COMPANY_ORG_CHART
  );
  return (res as any)?.data || res || [];
}
