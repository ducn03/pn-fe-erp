import { apiClient, ENDPOINTS } from '$core/api';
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
  return await apiClient.getData<Company>(ENDPOINTS.IDENTITY.COMPANY);
}

export async function updateCompany(input: UpdateCompanyInput): Promise<Company> {
  return await apiClient.putData<Company>(ENDPOINTS.IDENTITY.COMPANY, input);
}

export async function getDepartments(): Promise<Department[]> {
  const data = await apiClient.getData<Department[]>(ENDPOINTS.IDENTITY.DEPARTMENTS);
  return data || [];
}

export async function getRoles(): Promise<Role[]> {
  const data = await apiClient.getData<Role[]>(ENDPOINTS.IDENTITY.ROLES);
  return data || [];
}

export async function updateRolePermissions(roleId: number, permissionIds: number[]): Promise<Role> {
  return await apiClient.putData<Role>(
    ENDPOINTS.IDENTITY.ROLES_PERMISSIONS(roleId),
    { permissionIds }
  );
}

export async function getPermissions(): Promise<Permission[]> {
  const data = await apiClient.getData<Permission[]>(ENDPOINTS.IDENTITY.PERMISSIONS);
  return data || [];
}

export async function getCompanyResources(): Promise<CompanyResource[]> {
  const data = await apiClient.getData<CompanyResource[]>(ENDPOINTS.IDENTITY.COMPANY_RESOURCES);
  return data || [];
}

export async function getOrgChart(): Promise<OrgMember[]> {
  const data = await apiClient.getData<OrgMember[]>(ENDPOINTS.IDENTITY.COMPANY_ORG_CHART);
  return data || [];
}
