<script lang="ts">
  import {
    PageHeader,
    Card,
    Badge,
    Button,
    Modal,
    toast,
    CARD_ACCENTS,
    BADGE_VARIANTS
  } from '$ui';
  import { authStore } from '$core/stores';
  import {
    getCompany,
    updateCompany,
    getDepartments,
    getRoles,
    getCompanyResources,
    getOrgChart,
    COMPANY_RESOURCE_CATEGORY,
    type Company,
    type Department,
    type Role,
    type CompanyResource,
    type OrgMember
  } from '$features/company';
  import { UI_CONSTANTS } from '$core/constants';

  const COMPANY_TABS = {
    OVERVIEW: 'OVERVIEW',
    ORG_CHART: 'ORG_CHART',
    STRUCTURE: 'STRUCTURE',
    RESOURCES: 'RESOURCES'
  } as const;

  type CompanyTab = (typeof COMPANY_TABS)[keyof typeof COMPANY_TABS];

  let activeTab = $state<CompanyTab>(COMPANY_TABS.OVERVIEW);
  let company = $state<Company | null>(null);
  let departments = $state<Department[]>([]);
  let roles = $state<Role[]>([]);
  let resources = $state<CompanyResource[]>([]);
  let orgMembers = $state<OrgMember[]>([]);
  let loading = $state(true);

  // Edit Company State
  let isEditModalOpen = $state(false);
  let isSubmitting = $state(false);
  let editForm = $state({
    name: '',
    slogan: '',
    branchName: '',
    taxCode: '',
    phone: '',
    email: '',
    address: '',
    website: '',
    description: '',
    vision: '',
    mission: '',
    coreValues: ''
  });
  let formErrors = $state<Record<string, string>>({});

  function getDeptSortRank(code?: string): number {
    switch (code) {
      case 'BGD':
        return 1;
      case 'KETOAN':
        return 2;
      case 'MARKETING':
        return 3;
      case 'OPERATIONS':
        return 4;
      case 'TECHNOLOGY':
        return 5;
      default:
        return 99;
    }
  }

  function getTeamSortRank(teamName?: string): number {
    if (!teamName) {
      return 50;
    }
    const lower = teamName.toLowerCase();
    if (lower.includes('bod')) {
      return 1;
    }
    if (lower.includes('social')) {
      return 2;
    }
    if (lower.includes('e-commerce') || lower.includes('ecom')) {
      return 3;
    }
    return 10;
  }

  function compareOrgMembers(a: OrgMember, b: OrgMember): number {
    const deptDiff = getDeptSortRank(a.departmentCode) - getDeptSortRank(b.departmentCode);
    if (deptDiff !== 0) {
      return deptDiff;
    }
    const teamDiff = getTeamSortRank(a.teamName) - getTeamSortRank(b.teamName);
    if (teamDiff !== 0) {
      return teamDiff;
    }
    const levelA = a.roleLevel ?? 99;
    const levelB = b.roleLevel ?? 99;
    if (levelA !== levelB) {
      return levelA - levelB;
    }
    let hasMgrA = 0;
    if (a.managerId) {
      hasMgrA = 1;
    }
    let hasMgrB = 0;
    if (b.managerId) {
      hasMgrB = 1;
    }
    if (hasMgrA !== hasMgrB) {
      return hasMgrA - hasMgrB;
    }
    return a.id - b.id;
  }

  let sortedOrgMembers = $derived.by(() => {
    return [...orgMembers].sort(compareOrgMembers);
  });

  // Derived slices for Org Chart & Resources
  let branchLeaders = $derived.by(() => {
    return sortedOrgMembers.filter((m) => m.departmentCode === 'BGD');
  });

  let adminAccountants = $derived.by(() => {
    return sortedOrgMembers.filter((m) => m.departmentCode === 'KETOAN');
  });

  let socialMediaMembers = $derived.by(() => {
    return sortedOrgMembers.filter(
      (m) => m.departmentCode === 'MARKETING' && m.teamName && m.teamName.toLowerCase().includes('social')
    );
  });

  let ecomMembers = $derived.by(() => {
    return sortedOrgMembers.filter(
      (m) => m.departmentCode === 'MARKETING' && (!m.teamName || !m.teamName.toLowerCase().includes('social'))
    );
  });

  let operationsMembers = $derived.by(() => {
    return sortedOrgMembers.filter((m) => m.departmentCode === 'OPERATIONS');
  });

  let technologyMembers = $derived.by(() => {
    return sortedOrgMembers.filter((m) => m.departmentCode === 'TECHNOLOGY');
  });

  let workspaceLinks = $derived.by(() => {
    return resources.filter((r) => r.category === COMPANY_RESOURCE_CATEGORY.WORKSPACE);
  });

  let brandChannels = $derived.by(() => {
    return resources.filter((r) => r.category === COMPANY_RESOURCE_CATEGORY.CHANNEL);
  });

  let coreValueLines = $derived.by(() => {
    if (!company || !company.coreValues) {
      return [];
    }
    return company.coreValues
      .split('\n')
      .map((line) => line.replace(/^[•\-–]\s*/, '').trim())
      .filter((line) => line.length > 0);
  });

  function formatField(value: string | null | undefined): string {
    if (value && value.trim().length > 0) {
      return value;
    }
    return UI_CONSTANTS.EMPTY_PLACEHOLDER;
  }

  function formatEmploymentType(type?: string): string {
    if (type === 'FULL_TIME') {
      return 'Full-time';
    }
    if (type === 'PART_TIME') {
      return 'Part-time';
    }
    if (type === 'INTERN') {
      return 'Intern';
    }
    if (type === 'PROBATION') {
      return 'Thử việc';
    }
    return 'Full-time';
  }

  function openEditCompanyModal() {
    if (!company) {
      return;
    }
    editForm = {
      name: company.name || '',
      slogan: company.slogan || '',
      branchName: company.branchName || '',
      taxCode: company.taxCode || '',
      phone: company.phone || '',
      email: company.email || '',
      address: company.address || '',
      website: company.website || '',
      description: company.description || '',
      vision: company.vision || '',
      mission: company.mission || '',
      coreValues: company.coreValues || ''
    };
    formErrors = {};
    isEditModalOpen = true;
  }

  async function handleSaveCompany() {
    formErrors = {};
    if (!editForm.name.trim()) {
      formErrors.name = 'Tên công ty không được để trống';
    }

    if (Object.keys(formErrors).length > 0) {
      return;
    }

    isSubmitting = true;
    try {
      const updated = await updateCompany({
        name: editForm.name.trim(),
        slogan: editForm.slogan.trim(),
        branchName: editForm.branchName.trim(),
        taxCode: editForm.taxCode.trim(),
        phone: editForm.phone.trim(),
        email: editForm.email.trim(),
        address: editForm.address.trim(),
        website: editForm.website.trim(),
        description: editForm.description.trim(),
        vision: editForm.vision.trim(),
        mission: editForm.mission.trim(),
        coreValues: editForm.coreValues.trim()
      });
      company = updated;
      isEditModalOpen = false;
      toast.success('Cập nhật thông tin doanh nghiệp thành công!');
    } catch (err: any) {
      let errMsg = 'Lỗi kết nối';
      if (err && err.message) {
        errMsg = err.message;
      }
      toast.error('Lỗi khi cập nhật thông tin: ' + errMsg);
    } finally {
      isSubmitting = false;
    }
  }

  async function loadData(isManual = false) {
    loading = true;
    try {
      const [compData, deptData, roleData, resData, orgData] = await Promise.all([
        getCompany(),
        getDepartments(),
        getRoles(),
        getCompanyResources(),
        getOrgChart()
      ]);
      company = compData;
      departments = deptData;
      roles = roleData;
      resources = resData;
      orgMembers = orgData;
      if (isManual) {
        toast.success('Đã cập nhật dữ liệu doanh nghiệp mới nhất!');
      }
    } catch (err: any) {
      let errDetail = 'Lỗi kết nối';
      if (err && err.message) {
        errDetail = err.message;
      }
      toast.error('Không thể tải dữ liệu doanh nghiệp: ' + errDetail);
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    loadData(false);
  });
</script>

<svelte:head>
  <title>Thông Tin Doanh Nghiệp | Premier Nuts ERP</title>
</svelte:head>

<PageHeader>
  {#snippet actions()}
    <Button variant="secondary" onclick={() => loadData(true)} disabled={loading}>
      {#if loading}Đang làm mới...{:else}Làm mới dữ liệu{/if}
    </Button>
    {#if authStore.hasPermission('COMPANY_MANAGE')}
      <Button variant="primary" onclick={openEditCompanyModal}>
        Chỉnh sửa thông tin
      </Button>
    {/if}
  {/snippet}
</PageHeader>

<!-- Navigation Tabs -->
<div class="company-tabs-bar">
  <button
    type="button"
    class="company-tab-btn"
    class:active={activeTab === COMPANY_TABS.OVERVIEW}
    onclick={() => (activeTab = COMPANY_TABS.OVERVIEW)}
  >
    Hồ Sơ & Sứ Mệnh
  </button>
  <button
    type="button"
    class="company-tab-btn"
    class:active={activeTab === COMPANY_TABS.ORG_CHART}
    onclick={() => (activeTab = COMPANY_TABS.ORG_CHART)}
  >
    Sơ Đồ Nhân Sự ({orgMembers.length})
  </button>
  <button
    type="button"
    class="company-tab-btn"
    class:active={activeTab === COMPANY_TABS.STRUCTURE}
    onclick={() => (activeTab = COMPANY_TABS.STRUCTURE)}
  >
    Phòng Ban ({departments.length}) & Vai Trò ({roles.length})
  </button>
  <button
    type="button"
    class="company-tab-btn"
    class:active={activeTab === COMPANY_TABS.RESOURCES}
    onclick={() => (activeTab = COMPANY_TABS.RESOURCES)}
  >
    Tài Nguyên & Kênh ({resources.length})
  </button>
</div>

<!-- TAB 1: HỒ SƠ PHÁP NHÂN & SỨ MỆNH -->
{#if activeTab === COMPANY_TABS.OVERVIEW}
  <div class="tables-stack">
    {#if company}
      <Card accent={CARD_ACCENTS.ORANGE}>
        <div class="company-card-header">
          <div>
            <div class="company-badges-row">
              <span class="company-code-badge">{company.code}</span>
              {#if company.branchName}
                <span class="branch-badge">{company.branchName}</span>
              {/if}
            </div>
            <h2 class="company-name">{company.name}</h2>
            {#if company.slogan}
              <p class="company-slogan">{company.slogan}</p>
            {/if}
          </div>
          <div class="header-actions-group">
            <Badge variant={BADGE_VARIANTS.SUCCESS}>Hoạt Động</Badge>
          </div>
        </div>

        <div class="company-grid">
          <div class="info-item">
            <span class="info-label">Mã số thuế</span>
            <span class="info-value font-mono">{formatField(company.taxCode)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Điện thoại liên hệ</span>
            <span class="info-value font-mono">{formatField(company.phone)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Email chính thức</span>
            <span class="info-value">{formatField(company.email)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">Trang thông tin (Website)</span>
            <span class="info-value font-mono">{formatField(company.website)}</span>
          </div>
          <div class="info-item full-width">
            <span class="info-label">Địa chỉ trụ sở / Chi nhánh</span>
            <span class="info-value">{formatField(company.address)}</span>
          </div>
        </div>
      </Card>

      <!-- Company Story, Vision & Mission -->
      <Card accent={CARD_ACCENTS.GREEN}>
        <div class="section-title-row">
          <h3 class="section-title">Tổng Quan Thương Hiệu & Định Hướng (Company Overview)</h3>
          <p class="section-subtitle">Câu chuyện thương hiệu, tầm nhìn, sứ mệnh và giá trị cốt lõi của Premier Nuts</p>
        </div>

        {#if company.description}
          <div class="brand-story-box">
            <div class="story-label">CÂU CHUYỆN THƯƠNG HIỆU</div>
            <p class="story-text">{company.description}</p>
          </div>
        {/if}

        <div class="vision-mission-grid">
          <div class="vm-card">
            <div class="vm-tag vm-tag-vision">TẦM NHÌN (VISION)</div>
            <p class="vm-text">{formatField(company.vision)}</p>
          </div>
          <div class="vm-card">
            <div class="vm-tag vm-tag-mission">SỨ MỆNH (MISSION)</div>
            <p class="vm-text">{formatField(company.mission)}</p>
          </div>
        </div>

        {#if coreValueLines.length > 0}
          <div class="values-section">
            <div class="story-label">GIÁ TRỊ CỐT LÕI & ƯU TIÊN CHÍNH (KEY PRIORITIES)</div>
            <div class="values-grid">
              {#each coreValueLines as line, idx (idx)}
                <div class="value-pill-card">
                  <span class="value-num">{idx + 1}</span>
                  <p class="value-text">{line}</p>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </Card>
    {/if}
  </div>
{/if}

<!-- TAB 2: SƠ ĐỒ NHÂN SỰ & BẢNG TRÁCH NHIỆM -->
{#if activeTab === COMPANY_TABS.ORG_CHART}
  <div class="tables-stack">
    <Card accent={CARD_ACCENTS.ORANGE}>
      <div class="section-title-row">
        <h3 class="section-title">Sơ Đồ Tổ Chức Chi Nhánh TP. Hồ Chí Minh</h3>
        <p class="section-subtitle">
          Tổng: {orgMembers.length} nhân sự full-time · BOD {branchLeaders.length} · Kế toán {adminAccountants.length} · Marketing {socialMediaMembers.length + ecomMembers.length} · Operations {operationsMembers.length} · Technology {technologyMembers.length}
        </p>
      </div>

      <!-- Visual Org Tree -->
      <div class="org-tree-canvas">
        <!-- Tier 1: Branch Manager -->
        <div class="org-tier-center">
          {#each branchLeaders as leader (leader.id)}
            <div class="org-node org-node-bod">
              <div class="org-node-name">{leader.fullName}</div>
              <div class="org-node-title">{leader.jobTitle || leader.roleName}</div>
              <div class="org-node-meta">{leader.phone || UI_CONSTANTS.EMPTY_PLACEHOLDER} · {leader.email || UI_CONSTANTS.EMPTY_PLACEHOLDER}</div>
            </div>
          {/each}
        </div>

        <div class="org-connector-v"></div>

        <!-- Tier 2: Accountant & Admin -->
        <div class="org-tier-center">
          {#each adminAccountants as acc (acc.id)}
            <div class="org-node org-node-admin">
              <div class="org-node-name">{acc.fullName}</div>
              <div class="org-node-title">{acc.jobTitle || acc.roleName}</div>
              <div class="org-node-meta">Báo cáo trực tiếp Branch Manager</div>
            </div>
          {/each}
        </div>

        <div class="org-report-banner">
          Marketing · Operations · Technology báo cáo trực tiếp Branch Manager
        </div>

        <!-- Tier 3: 3 Operational Pillars -->
        <div class="org-pillars-grid">
          <!-- Pillar 1: Marketing -->
          <div class="org-pillar org-pillar-mkt">
            <div class="pillar-header pillar-header-mkt">
              MARKETING ({socialMediaMembers.length + ecomMembers.length})
            </div>
            <div class="mkt-subteams-grid">
              <div class="subteam-col">
                <div class="subteam-title">① Social Media & Thiết kế</div>
                {#each socialMediaMembers as m, idx (m.id)}
                  {#if idx > 0}
                    <div class="subteam-arrow">↓</div>
                  {/if}
                  <div class="org-member-card org-member-mkt">
                    <div class="member-name">{m.fullName}</div>
                    <div class="member-title">{m.jobTitle || m.roleName}</div>
                    {#if m.managerName}
                      <div class="member-report">Báo cáo: {m.managerName}</div>
                    {/if}
                  </div>
                {/each}
              </div>
              <div class="subteam-col">
                <div class="subteam-title">② E-commerce (Độc lập)</div>
                {#each ecomMembers as m (m.id)}
                  <div class="org-member-card org-member-mkt">
                    <div class="member-name">{m.fullName}</div>
                    <div class="member-title">{m.jobTitle || m.roleName}</div>
                    <div class="member-report">Tự chịu trách nhiệm sàn · Phối hợp ⇄ Media</div>
                  </div>
                {/each}
              </div>
            </div>
          </div>

          <!-- Pillar 2: Operations -->
          <div class="org-pillar org-pillar-ops">
            <div class="pillar-header pillar-header-ops">
              OPERATIONS ({operationsMembers.length})
            </div>
            <div class="subteam-title">QC · Giao hàng · Kho</div>
            {#each operationsMembers as m (m.id)}
              <div class="org-member-card org-member-ops">
                <div class="member-name">{m.fullName}</div>
                <div class="member-title">{m.jobTitle || m.roleName}</div>
                <div class="member-report">Phối hợp đơn sàn & nhận hàng NCC</div>
              </div>
            {/each}
          </div>

          <!-- Pillar 3: Technology -->
          <div class="org-pillar org-pillar-tech">
            <div class="pillar-header pillar-header-tech">
              TECHNOLOGY ({technologyMembers.length})
            </div>
            <div class="subteam-title">Website · ERP · Hạ tầng số</div>
            {#each technologyMembers as m (m.id)}
              <div class="org-member-card org-member-tech">
                <div class="member-name">{m.fullName}</div>
                <div class="member-title">{m.jobTitle || m.roleName}</div>
                <div class="member-report">Hỗ trợ kỹ thuật & bảo mật toàn công ty</div>
              </div>
            {/each}
          </div>
        </div>
      </div>
    </Card>

    <!-- Full-Width Department & Responsibility Directory Table -->
    <Card accent={CARD_ACCENTS.ORANGE}>
      <div class="section-title-row">
        <h3 class="section-title">Bảng Nhân Sự & Phân Định Trách Nhiệm</h3>
        <p class="section-subtitle">Chi tiết đầu việc chính, phối hợp liên phòng ban và thông tin liên hệ từng thành viên</p>
      </div>

      <div class="table-responsive">
        <table class="data-table org-detail-table">
          <thead>
            <tr>
              <th style="width: 50px; text-align: center;">STT</th>
              <th style="min-width: 175px;">Họ & Tên / Chức Vụ</th>
              <th style="min-width: 145px;">Phòng Ban / Nhóm</th>
              <th style="min-width: 280px;">Việc Chính</th>
              <th style="min-width: 190px;">Phối Hợp</th>
              <th style="min-width: 90px; text-align: center;">Loại</th>
              <th style="min-width: 190px;">Liên Hệ</th>
            </tr>
          </thead>
          <tbody>
            {#each sortedOrgMembers as member, index (member.id)}
              <tr>
                <td style="text-align: center;" class="font-mono">{index + 1}</td>
                <td>
                  <div class="cell-stack">
                    <span class="font-bold">{member.fullName}</span>
                    <span class="cell-sub">{member.jobTitle || member.roleName}</span>
                  </div>
                </td>
                <td>
                  <div class="cell-stack">
                    <span class="code-tag">{member.departmentCode || UI_CONSTANTS.EMPTY_PLACEHOLDER}</span>
                    <span class="cell-sub">{member.teamName || member.departmentName}</span>
                  </div>
                </td>
                <td class="multiline-cell">{formatField(member.responsibilities)}</td>
                <td class="desc-cell">{formatField(member.coordination)}</td>
                <td style="text-align: center;">
                  <Badge variant={BADGE_VARIANTS.SUCCESS}>
                    {formatEmploymentType(member.employmentType)}
                  </Badge>
                </td>
                <td>
                  <div class="cell-stack">
                    <span class="font-mono">{formatField(member.phone)}</span>
                    <span class="cell-sub">{formatField(member.email)}</span>
                  </div>
                </td>
              </tr>
            {:else}
              <tr>
                <td colspan="7" class="empty-cell">Chưa có dữ liệu nhân sự hoạt động</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </Card>
  </div>
{/if}

<!-- TAB 3: PHÒNG BAN & VAI TRÒ -->
{#if activeTab === COMPANY_TABS.STRUCTURE}
  <div class="tables-stack">
    <Card accent={CARD_ACCENTS.ORANGE}>
      <div class="section-title-row">
        <h3 class="section-title">Cơ Cấu Phòng Ban Trực Thuộc</h3>
        <p class="section-subtitle">Tổng cộng {departments.length} phòng ban đang hoạt động trong hệ thống</p>
      </div>

      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 150px;">Mã Phòng Ban</th>
              <th style="width: 280px;">Tên Phòng Ban</th>
              <th>Mô Tả Nhiệm Vụ</th>
              <th style="width: 140px; text-align: center;">Trạng Thái</th>
            </tr>
          </thead>
          <tbody>
            {#each departments as dept (dept.id)}
              <tr>
                <td><span class="code-tag">{dept.code}</span></td>
                <td class="font-bold">{dept.name}</td>
                <td class="desc-cell">{dept.description}</td>
                <td style="text-align: center;">
                  <Badge variant={BADGE_VARIANTS.SUCCESS}>Hoạt động</Badge>
                </td>
              </tr>
            {:else}
              <tr>
                <td colspan="4" class="empty-cell">Không có dữ liệu phòng ban</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </Card>

    <Card accent={CARD_ACCENTS.ORANGE}>
      <div class="section-title-row">
        <h3 class="section-title">Vai Trò & Chức Vụ Phân Quyền</h3>
        <p class="section-subtitle">Tổng cộng {roles.length} khuôn mẫu vai trò phân quyền trong hệ thống</p>
      </div>

      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 210px;">Mã Vai Trò</th>
              <th style="width: 240px;">Tên Vai Trò</th>
              <th style="width: 90px; text-align: center;">Cấp Bậc</th>
              <th>Phạm Vi Quyền Hạn</th>
              <th style="width: 130px; text-align: center;">Trạng Thái</th>
            </tr>
          </thead>
          <tbody>
            {#each roles as role (role.id)}
              <tr>
                <td><span class="code-tag">{role.code}</span></td>
                <td class="font-bold">{role.name}</td>
                <td style="text-align: center;" class="font-mono">Cấp {role.level ?? 5}</td>
                <td class="desc-cell">{role.description}</td>
                <td style="text-align: center;">
                  <Badge variant={BADGE_VARIANTS.SUCCESS}>Hoạt động</Badge>
                </td>
              </tr>
            {:else}
              <tr>
                <td colspan="5" class="empty-cell">Không có dữ liệu vai trò</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </Card>
  </div>
{/if}

<!-- TAB 4: TÀI NGUYÊN & KÊNH THƯƠNG HIỆU -->
{#if activeTab === COMPANY_TABS.RESOURCES}
  <div class="tables-stack">
    <Card accent={CARD_ACCENTS.ORANGE}>
      <div class="section-title-row">
        <h3 class="section-title">Liên Kết Công Việc Các Phòng Ban</h3>
        <p class="section-subtitle">Tài liệu thiết kế, kế hoạch Marketing, layout studio và chiến dịch dùng chung</p>
      </div>

      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 210px;">Hạng Mục</th>
              <th>Nội Dung</th>
              <th style="width: 200px;">Phụ Trách</th>
              <th style="width: 160px;">Ghi Chú</th>
              <th style="width: 140px; text-align: right;">Truy Cập</th>
            </tr>
          </thead>
          <tbody>
            {#each workspaceLinks as res (res.id)}
              <tr>
                <td class="font-bold">{res.name}</td>
                <td class="desc-cell">{formatField(res.description)}</td>
                <td>{formatField(res.ownerName)}</td>
                <td class="desc-cell">{formatField(res.note)}</td>
                <td style="text-align: right;">
                  {#if res.url}
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="external-resource-link"
                    >
                      Mở liên kết ↗
                    </a>
                  {:else}
                    <span class="desc-cell">{UI_CONSTANTS.EMPTY_PLACEHOLDER}</span>
                  {/if}
                </td>
              </tr>
            {:else}
              <tr>
                <td colspan="5" class="empty-cell">Chưa có liên kết tài nguyên nào</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </Card>

    <Card accent={CARD_ACCENTS.GREEN}>
      <div class="section-title-row">
        <h3 class="section-title">Kênh Bán Hàng & Truyền Thông Chính Thức</h3>
        <p class="section-subtitle">Các nền tảng thương mại điện tử và kênh chính thức của Premier Nuts</p>
      </div>

      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width: 220px;">Nền Tảng / Kênh</th>
              <th>Mô Tả</th>
              <th style="width: 210px;">Người Phụ Trách</th>
              <th style="width: 220px;">Lưu Ý Vận Hành</th>
              <th style="width: 140px; text-align: right;">Đường Dẫn</th>
            </tr>
          </thead>
          <tbody>
            {#each brandChannels as ch (ch.id)}
              <tr>
                <td class="font-bold">{ch.name}</td>
                <td class="desc-cell">{formatField(ch.description)}</td>
                <td>{formatField(ch.ownerName)}</td>
                <td class="desc-cell">{formatField(ch.note)}</td>
                <td style="text-align: right;">
                  {#if ch.url}
                    <a
                      href={ch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="external-resource-link"
                    >
                      Mở kênh ↗
                    </a>
                  {:else}
                    <span class="desc-cell">{UI_CONSTANTS.EMPTY_PLACEHOLDER}</span>
                  {/if}
                </td>
              </tr>
            {:else}
              <tr>
                <td colspan="5" class="empty-cell">Chưa có kênh thương hiệu nào</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </Card>
  </div>
{/if}

<!-- Edit Company Modal -->
{#if isEditModalOpen}
  <Modal bind:open={isEditModalOpen} title="Chỉnh Sửa Hồ Sơ & Sứ Mệnh Doanh Nghiệp" size="lg">
    <div class="edit-company-form">
      <div class="form-group">
        <label for="companyName" class="form-label required">Tên Doanh Nghiệp</label>
        <input
          id="companyName"
          type="text"
          class="form-input"
          class:is-invalid={!!formErrors.name}
          bind:value={editForm.name}
          oninput={() => { delete formErrors.name; }}
          placeholder="Nhập tên chính thức của công ty"
        />
        {#if formErrors.name}
          <span class="field-error-text">{formErrors.name}</span>
        {/if}
      </div>

      <div class="form-row-2">
        <div class="form-group">
          <label for="companySlogan" class="form-label">Khẩu Hiệu (Slogan)</label>
          <input
            id="companySlogan"
            type="text"
            class="form-input"
            bind:value={editForm.slogan}
            placeholder="Ví dụ: Hạt cho người trẻ hiện đại"
          />
        </div>
        <div class="form-group">
          <label for="companyBranch" class="form-label">Chi Nhánh</label>
          <input
            id="companyBranch"
            type="text"
            class="form-input"
            bind:value={editForm.branchName}
            placeholder="Ví dụ: Chi nhánh TP. Hồ Chí Minh"
          />
        </div>
      </div>

      <div class="form-row-2">
        <div class="form-group">
          <label for="companyTaxCode" class="form-label">Mã Số Thuế (MST)</label>
          <input
            id="companyTaxCode"
            type="text"
            class="form-input font-mono"
            bind:value={editForm.taxCode}
            placeholder="Ví dụ: 3502320150"
          />
        </div>
        <div class="form-group">
          <label for="companyPhone" class="form-label">Số Điện Thoại Hotline</label>
          <input
            id="companyPhone"
            type="text"
            class="form-input"
            bind:value={editForm.phone}
            placeholder="Ví dụ: 0949382374"
          />
        </div>
      </div>

      <div class="form-row-2">
        <div class="form-group">
          <label for="companyEmail" class="form-label">Email Doanh Nghiệp</label>
          <input
            id="companyEmail"
            type="email"
            class="form-input"
            bind:value={editForm.email}
            placeholder="contact@premiernuts.vn"
          />
        </div>
        <div class="form-group">
          <label for="companyWebsite" class="form-label">Website Chính Thức</label>
          <input
            id="companyWebsite"
            type="text"
            class="form-input font-mono"
            bind:value={editForm.website}
            placeholder="https://premiernuts.vn"
          />
        </div>
      </div>

      <div class="form-group">
        <label for="companyAddress" class="form-label">Địa Chỉ Trụ Sở & Chi Nhánh</label>
        <textarea
          id="companyAddress"
          class="form-textarea"
          rows="2"
          bind:value={editForm.address}
          placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
        ></textarea>
      </div>

      <div class="form-group">
        <label for="companyDesc" class="form-label">Câu Chuyện Thương Hiệu</label>
        <textarea
          id="companyDesc"
          class="form-textarea"
          rows="3"
          bind:value={editForm.description}
          placeholder="Giới thiệu tổng quan về Premier Nuts..."
        ></textarea>
      </div>

      <div class="form-row-2">
        <div class="form-group">
          <label for="companyVision" class="form-label">Tầm Nhìn (Vision)</label>
          <textarea
            id="companyVision"
            class="form-textarea"
            rows="3"
            bind:value={editForm.vision}
            placeholder="Tầm nhìn dài hạn của doanh nghiệp..."
          ></textarea>
        </div>
        <div class="form-group">
          <label for="companyMission" class="form-label">Sứ Mệnh (Mission)</label>
          <textarea
            id="companyMission"
            class="form-textarea"
            rows="3"
            bind:value={editForm.mission}
            placeholder="Sứ mệnh của Premier Nuts..."
          ></textarea>
        </div>
      </div>

      <div class="form-group">
        <label for="companyCoreValues" class="form-label">Giá Trị Cốt Lõi (mỗi giá trị 1 dòng)</label>
        <textarea
          id="companyCoreValues"
          class="form-textarea"
          rows="4"
          bind:value={editForm.coreValues}
          placeholder="Nhập các giá trị cốt lõi..."
        ></textarea>
      </div>
    </div>

    {#snippet footer()}
      <Button variant="secondary" onclick={() => (isEditModalOpen = false)} disabled={isSubmitting}>
        Hủy bỏ
      </Button>
      <Button variant="primary" onclick={handleSaveCompany} disabled={isSubmitting}>
        {#if isSubmitting}Đang lưu...{:else}Lưu thay đổi{/if}
      </Button>
    {/snippet}
  </Modal>
{/if}

<style>
  .company-tabs-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 22px;
    border-bottom: 2px solid var(--pn-line, #EEE3D3);
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
  }

  .company-tab-btn {
    background: transparent;
    border: none;
    padding: 10px 16px;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--pn-ink-soft, #6B5D4F);
    cursor: pointer;
    border-radius: 8px 8px 0 0;
    border-bottom: 3px solid transparent;
    white-space: nowrap;
    transition: all 0.15s ease;
  }

  .company-tab-btn:hover {
    color: var(--pn-orange, #F0821E);
    background: rgba(240, 130, 30, 0.05);
  }

  .company-tab-btn.active {
    color: var(--pn-orange, #F0821E);
    border-bottom-color: var(--pn-orange, #F0821E);
    font-weight: 700;
    background: rgba(240, 130, 30, 0.08);
  }

  .company-card-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 20px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--pn-line, #EEE3D3);
  }

  .company-badges-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 6px;
  }

  .company-code-badge {
    display: inline-block;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.05em;
    color: var(--pn-orange, #F0821E);
    background: var(--pn-orange-mist, #FFF5EA);
    border: 1px solid var(--pn-orange-light, #FDEBD3);
    padding: 2px 8px;
    border-radius: 4px;
  }

  .branch-badge {
    display: inline-block;
    font-size: 11px;
    font-weight: 700;
    color: #2E6E52;
    background: #ECF7F1;
    border: 1px solid #C8E6D7;
    padding: 2px 8px;
    border-radius: 4px;
  }

  .header-actions-group {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .company-name {
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    color: var(--pn-ink, #2B2116);
  }

  .company-slogan {
    margin: 4px 0 0;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--pn-orange, #F0821E);
  }

  .company-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 18px;
  }

  .info-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .info-item.full-width {
    grid-column: 1 / -1;
  }

  .info-label {
    font-size: 11.5px;
    font-weight: 700;
    color: var(--pn-ink-soft, #6B5D4F);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .info-value {
    font-size: 14.5px;
    font-weight: 600;
    color: var(--pn-ink, #2B2116);
  }

  /* Brand Overview Section */
  .brand-story-box {
    background: var(--pn-cream, #FFFBF4);
    border: 1px solid var(--pn-line, #EEE3D3);
    border-radius: 10px;
    padding: 16px 18px;
    margin-bottom: 18px;
  }

  .story-label {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.06em;
    color: var(--pn-ink-soft, #6B5D4F);
    margin-bottom: 8px;
  }

  .story-text {
    margin: 0;
    font-size: 14px;
    line-height: 1.65;
    color: var(--pn-ink, #2B2116);
    white-space: pre-line;
  }

  .vision-mission-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    margin-bottom: 18px;
  }

  @media (max-width: 768px) {
    .vision-mission-grid {
      grid-template-columns: 1fr;
    }
  }

  .vm-card {
    background: var(--pn-paper, #FFFFFF);
    border: 1px solid var(--pn-line, #EEE3D3);
    border-radius: 10px;
    padding: 16px 18px;
  }

  .vm-tag {
    display: inline-block;
    font-size: 11px;
    font-weight: 800;
    padding: 3px 9px;
    border-radius: 5px;
    margin-bottom: 10px;
    letter-spacing: 0.04em;
  }

  .vm-tag-vision {
    color: #9A4D0B;
    background: #FFF3E5;
  }

  .vm-tag-mission {
    color: #1F6042;
    background: #E8F6EE;
  }

  .vm-text {
    margin: 0;
    font-size: 14px;
    line-height: 1.6;
    color: var(--pn-ink, #2B2116);
  }

  .values-section {
    margin-top: 6px;
  }

  .values-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 12px;
  }

  .value-pill-card {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    background: var(--pn-cream, #FFFBF4);
    border: 1px solid var(--pn-line, #EEE3D3);
    border-radius: 8px;
    padding: 12px 14px;
  }

  .value-num {
    width: 24px;
    height: 24px;
    min-width: 24px;
    border-radius: 50%;
    background: var(--pn-orange, #F0821E);
    color: #FFFFFF;
    font-size: 12px;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .value-text {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--pn-ink, #2B2116);
  }

  /* Visual Org Chart */
  .org-tree-canvas {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 10px 0 4px;
  }

  .org-tier-center {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 14px;
    width: 100%;
  }

  .org-node {
    min-width: 270px;
    max-width: 380px;
    text-align: center;
    padding: 14px 20px;
    border-radius: 10px;
    border: 1.5px solid var(--pn-line, #EEE3D3);
  }

  .org-node-bod {
    background: #3D5C41;
    border-color: #2F4833;
    color: #FFFFFF;
  }

  .org-node-bod .org-node-name {
    font-size: 16px;
    font-weight: 800;
    color: #FFFFFF;
  }

  .org-node-bod .org-node-title {
    font-size: 13px;
    font-weight: 600;
    color: #E3F0E5;
    margin-top: 2px;
  }

  .org-node-bod .org-node-meta {
    font-size: 11.5px;
    color: #C7DFCB;
    margin-top: 4px;
  }

  .org-node-admin {
    background: #F4E7D9;
    border-color: #DEC8B1;
    color: var(--pn-ink, #2B2116);
  }

  .org-node-name {
    font-size: 15px;
    font-weight: 800;
    color: var(--pn-ink, #2B2116);
  }

  .org-node-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-ink-soft, #6B5D4F);
    margin-top: 2px;
  }

  .org-node-meta {
    font-size: 11.5px;
    color: var(--pn-ink-soft, #6B5D4F);
    margin-top: 4px;
  }

  .org-connector-v {
    width: 2px;
    height: 16px;
    background: var(--pn-line-dark, #D6C5B3);
  }

  .org-report-banner {
    width: 100%;
    text-align: center;
    padding: 7px 12px;
    border-radius: 6px;
    background: var(--pn-cream, #FFFBF4);
    border: 1px dashed var(--pn-line-dark, #D6C5B3);
    font-size: 12.5px;
    font-weight: 700;
    color: var(--pn-ink-soft, #6B5D4F);
    margin: 4px 0;
  }

  .org-pillars-grid {
    width: 100%;
    display: grid;
    grid-template-columns: 2fr 1fr 1fr;
    gap: 14px;
  }

  @media (max-width: 1024px) {
    .org-pillars-grid {
      grid-template-columns: 1fr;
    }
  }

  .org-pillar {
    border: 1px solid var(--pn-line, #EEE3D3);
    border-radius: 10px;
    padding: 12px;
    background: var(--pn-paper, #FFFFFF);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .pillar-header {
    padding: 8px 12px;
    border-radius: 7px;
    color: #FFFFFF;
    font-size: 12.5px;
    font-weight: 800;
    text-align: center;
    letter-spacing: 0.04em;
  }

  .pillar-header-mkt {
    background: #C6701E;
  }

  .pillar-header-ops {
    background: #2E7E79;
  }

  .pillar-header-tech {
    background: #2E6EA2;
  }

  .mkt-subteams-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  @media (max-width: 640px) {
    .mkt-subteams-grid {
      grid-template-columns: 1fr;
    }
  }

  .subteam-col {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .subteam-arrow {
    text-align: center;
    font-size: 13px;
    font-weight: 700;
    line-height: 1;
    color: #C6701E;
    margin: -2px 0;
  }

  .subteam-title {
    font-size: 12px;
    font-weight: 700;
    color: var(--pn-ink, #2B2116);
    background: var(--pn-sidebar-bg, #FDF9F2);
    border: 1px solid var(--pn-line, #EEE3D3);
    padding: 5px 10px;
    border-radius: 6px;
    text-align: center;
  }

  .org-member-card {
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid transparent;
  }

  .org-member-mkt {
    background: #FFF6EB;
    border-color: #F3DEC5;
  }

  .org-member-ops {
    background: #E9F5F3;
    border-color: #C7E3DF;
  }

  .org-member-tech {
    background: #EAF2FA;
    border-color: #C9DDF1;
  }

  .member-name {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--pn-ink, #2B2116);
  }

  .member-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--pn-ink-soft, #6B5D4F);
    margin-top: 2px;
  }

  .member-report {
    font-size: 11.5px;
    color: var(--pn-ink-light, #8A7A6B);
    margin-top: 4px;
  }

  /* Tables & Form Styles */
  .tables-stack {
    display: flex;
    flex-direction: column;
    gap: 24px;
    width: 100%;
  }

  .section-title-row {
    margin-bottom: 16px;
  }

  .section-title {
    margin: 0 0 4px;
    font-size: 16.5px;
    font-weight: 700;
    color: var(--pn-ink, #2B2116);
  }

  .section-subtitle {
    margin: 0;
    font-size: 13px;
    color: var(--pn-ink-soft, #6B5D4F);
  }

  .table-responsive {
    width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    border: 1px solid var(--pn-line, #EEE3D3);
    border-radius: var(--pn-radius, 6px);
  }

  .data-table {
    width: 100%;
    min-width: 720px;
    border-collapse: collapse;
    font-size: 13.5px;
    text-align: left;
  }

  .org-detail-table {
    min-width: 960px;
  }

  .data-table th {
    background: var(--pn-sidebar-bg, #FDF9F2);
    color: var(--pn-ink, #2B2116);
    font-weight: 700;
    padding: 12px 14px;
    border-bottom: 2px solid var(--pn-line, #EEE3D3);
    white-space: nowrap;
  }

  .data-table td {
    padding: 12px 14px;
    border-bottom: 1px solid var(--pn-line, #EEE3D3);
    color: var(--pn-ink, #2B2116);
    vertical-align: top;
  }

  .data-table tbody tr:last-child td {
    border-bottom: none;
  }

  .data-table tbody tr:hover {
    background: var(--pn-orange-mist, #FFF5EA);
  }

  .cell-stack {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .cell-sub {
    font-size: 12px;
    color: var(--pn-ink-soft, #6B5D4F);
  }

  .multiline-cell {
    font-size: 12.5px;
    line-height: 1.55;
    color: var(--pn-ink, #2B2116);
    white-space: pre-line;
  }

  .code-tag {
    display: inline-block;
    width: fit-content;
    font-family: monospace;
    font-size: 12px;
    background: var(--pn-sidebar-bg, #FDF9F2);
    border: 1px solid var(--pn-line-dark, #D6C5B3);
    padding: 2px 8px;
    border-radius: 4px;
    font-weight: 600;
    color: var(--pn-ink, #2B2116);
    white-space: nowrap;
  }

  .font-bold {
    font-weight: 600;
  }

  .font-mono {
    font-family: monospace;
  }

  .desc-cell {
    color: var(--pn-ink-soft, #6B5D4F);
    font-size: 13px;
    line-height: 1.5;
  }

  .empty-cell {
    text-align: center;
    color: var(--pn-ink-light, #9B8D80);
    padding: 32px;
  }

  .external-resource-link {
    display: inline-block;
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-orange, #F0821E);
    text-decoration: none;
    white-space: nowrap;
  }

  .external-resource-link:hover {
    text-decoration: underline;
  }

  .edit-company-form {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 8px 0;
  }

  .form-row-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
  }

  @media (max-width: 640px) {
    .form-row-2 {
      grid-template-columns: 1fr;
    }
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .form-label {
    font-size: 13px;
    font-weight: 700;
    color: var(--pn-ink, #2B2116);
  }

  .form-label.required::after {
    content: ' *';
    color: #DC2626;
  }

  .form-input,
  .form-textarea {
    width: 100%;
    padding: 10px 14px;
    border: 1px solid var(--pn-line, #EEE3D3);
    border-radius: 8px;
    background: #FFFFFF;
    font-size: 14px;
    color: var(--pn-ink, #2B2116);
    transition: all 0.2s ease;
    box-sizing: border-box;
    font-family: inherit;
  }

  .form-input:focus,
  .form-textarea:focus {
    outline: none;
    border-color: var(--pn-orange, #F0821E);
    box-shadow: 0 0 0 3px rgba(240, 130, 30, 0.15);
  }

  .form-input.is-invalid {
    border-color: #DC2626 !important;
    background-color: #FEF2F2 !important;
  }

  .field-error-text {
    font-size: 12px;
    color: #DC2626;
    font-weight: 600;
  }
</style>
