export const COMPANY_RESOURCE_CATEGORY = {
  WORKSPACE: 'WORKSPACE',
  CHANNEL: 'CHANNEL'
} as const;

export type CompanyResourceCategory =
  (typeof COMPANY_RESOURCE_CATEGORY)[keyof typeof COMPANY_RESOURCE_CATEGORY];

export interface Company {
  id: number;
  code: string;
  name: string;
  slogan?: string;
  branchName?: string;
  taxCode: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  description?: string;
  vision?: string;
  mission?: string;
  coreValues?: string;
  status: string;
}

export interface UpdateCompanyInput {
  name: string;
  slogan?: string;
  branchName?: string;
  taxCode?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  description?: string;
  vision?: string;
  mission?: string;
  coreValues?: string;
}

export interface Department {
  id: number;
  companyId: number;
  code: string;
  name: string;
  description: string;
  status: string;
}

export interface Role {
  id: number;
  code: string;
  name: string;
  description: string;
  status: string;
  level?: number;
  permissionIds?: number[];
  permissionCodes?: string[];
}

export interface Permission {
  id: number;
  code: string;
  name: string;
  module: string;
  description?: string;
  status: string;
}

export interface CompanyResource {
  id: number;
  companyId: number;
  departmentId?: number;
  departmentCode?: string;
  departmentName?: string;
  category: CompanyResourceCategory | string;
  code: string;
  name: string;
  description?: string;
  ownerName?: string;
  url?: string;
  note?: string;
  displayOrder?: number;
  status: string;
}

export interface OrgMember {
  id: number;
  username: string;
  fullName: string;
  email?: string;
  phone?: string;
  departmentId?: number;
  departmentCode?: string;
  departmentName?: string;
  roleId?: number;
  roleCode?: string;
  roleName?: string;
  roleLevel?: number;
  managerId?: number;
  managerName?: string;
  jobTitle?: string;
  teamName?: string;
  employmentType?: string;
  responsibilities?: string;
  coordination?: string;
  status: string;
}
