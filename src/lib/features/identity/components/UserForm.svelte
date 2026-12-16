<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    Card,
    Badge,
    Button,
    toast,
    CARD_ACCENTS,
    BADGE_VARIANTS,
    BUTTON_VARIANTS,
    BUTTON_SIZES
  } from '$ui';
  import { APP_CONFIG } from '$core/constants';
  import { StringHelper } from '$core/utils';
  import type { Department, OrgMember, Permission, Role } from '$features/company';
  import { generateUsername } from '../identity.api';
  import {
    EmploymentType,
    type CreateUserInput,
    type UpdateUserInput,
    type User
  } from '../identity.types';
  import {
    EMPLOYMENT_TYPE_OPTIONS,
    getAllowedRoles,
    getUserInitials
  } from '../identity.utils';
  import PermissionMatrix from './PermissionMatrix.svelte';

  interface Props {
    mode: 'create' | 'edit';
    initialUser?: User | null;
    departments: Department[];
    roles: Role[];
    permissions: Permission[];
    managerOptions: OrgMember[];
    isSubmitting?: boolean;
    onsubmit: (payload: CreateUserInput | UpdateUserInput) => Promise<void> | void;
    oncancel: () => void;
  }

  let {
    mode,
    initialUser = null,
    departments = [],
    roles = [],
    permissions = [],
    managerOptions = [],
    isSubmitting = false,
    onsubmit,
    oncancel
  }: Props = $props();

  let fullName = $state('');
  let username = $state('');
  let email = $state('');
  let phone = $state('');
  let password = $state('');
  let showPassword = $state(false);
  let selectedDepartmentId = $state<number | undefined>(undefined);
  let selectedManagerId = $state<number | undefined>(undefined);
  let jobTitle = $state('');
  let teamName = $state('');
  let employmentType = $state<string>(EmploymentType.FULL_TIME);
  let responsibilities = $state('');
  let coordination = $state('');
  let selectedRoleId = $state<number | undefined>(undefined);
  let selectedPermissionIds = $state<number[]>([]);
  let showCustomPermissions = $state(false);

  let formErrors = $state<Record<string, string>>({});
  let isGeneratingUsername = $state(false);
  let initialized = $state(false);
  let usernameDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  let availableRoles = $derived(getAllowedRoles(roles));
  let userInitials = $derived(getUserInitials(fullName));

  let selectedRole = $derived.by(() => {
    return roles.find((r) => r.id === selectedRoleId);
  });

  let selectedDepartment = $derived.by(() => {
    return departments.find((d) => d.id === selectedDepartmentId);
  });

  let passwordInputType = $derived.by(() => {
    if (showPassword) {
      return 'text';
    }
    return 'password';
  });

  let statusIndicatorText = $derived.by(() => {
    if (mode === 'create') {
      return 'Sẵn sàng khởi tạo';
    }
    return 'Đang cập nhật hồ sơ';
  });

  let submitButtonLabel = $derived.by(() => {
    if (isSubmitting) {
      if (mode === 'create') {
        return 'Đang khởi tạo tài khoản...';
      }
      return 'Đang lưu thay đổi...';
    }
    if (mode === 'create') {
      return 'Tạo tài khoản nhân sự';
    }
    return 'Lưu thay đổi hồ sơ';
  });

  // Sync initial form state once data arrives
  $effect(() => {
    if (initialized) {
      return;
    }

    if (mode === 'edit' && initialUser) {
      fullName = initialUser.fullName || '';
      username = initialUser.username || '';
      email = initialUser.email || '';
      phone = initialUser.phone || '';
      selectedDepartmentId = initialUser.departmentId;
      selectedManagerId = initialUser.managerId;
      jobTitle = initialUser.jobTitle || '';
      teamName = initialUser.teamName || '';
      employmentType = initialUser.employmentType || EmploymentType.FULL_TIME;
      responsibilities = initialUser.responsibilities || '';
      coordination = initialUser.coordination || '';
      selectedRoleId = initialUser.roleId;

      if (Array.isArray(initialUser.permissionIds) && initialUser.permissionIds.length > 0) {
        selectedPermissionIds = [...initialUser.permissionIds];
      } else if (initialUser.roleId) {
        const matchingRole = roles.find((r) => r.id === initialUser.roleId);
        if (matchingRole && Array.isArray(matchingRole.permissionIds)) {
          selectedPermissionIds = [...matchingRole.permissionIds];
        } else {
          selectedPermissionIds = [];
        }
      } else {
        selectedPermissionIds = [];
      }
      initialized = true;
    } else if (mode === 'create' && (availableRoles.length > 0 || departments.length > 0)) {
      if (availableRoles.length > 0) {
        const defaultRole = availableRoles[availableRoles.length - 1];
        handleSelectRole(defaultRole.id);
      }
      if (departments.length > 0) {
        selectedDepartmentId = departments[0].id;
      }
      initialized = true;
    }
  });

  onDestroy(() => {
    if (usernameDebounceTimer) {
      clearTimeout(usernameDebounceTimer);
      usernameDebounceTimer = null;
    }
  });

  function clearFieldError(field: string) {
    if (formErrors[field]) {
      const next = { ...formErrors };
      delete next[field];
      formErrors = next;
    }
  }

  function handleFullNameInput(e: Event) {
    const input = e.target as HTMLInputElement;
    fullName = input.value;
    clearFieldError('fullName');

    if (mode !== 'create') {
      return;
    }

    if (usernameDebounceTimer) {
      clearTimeout(usernameDebounceTimer);
      usernameDebounceTimer = null;
    }

    const trimmed = StringHelper.trim(fullName);
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      isGeneratingUsername = true;
      const emailSuffix = `@${APP_CONFIG.EMAIL_DOMAIN}`;
      usernameDebounceTimer = setTimeout(async () => {
        try {
          const generated = await generateUsername(trimmed);
          if (generated) {
            username = generated;
            if (!email || email.endsWith(emailSuffix)) {
              email = `${generated}${emailSuffix}`;
            }
          }
        } catch (err) {
          console.warn('[UserForm] Could not auto-generate username:', err);
        } finally {
          isGeneratingUsername = false;
        }
      }, 300);
    } else {
      username = '';
      isGeneratingUsername = false;
    }
  }

  function handlePasswordInput() {
    clearFieldError('password');
  }

  function handleSelectRole(roleId: number) {
    selectedRoleId = roleId;
    clearFieldError('roleId');

    const found = roles.find((item) => item.id === roleId);
    if (found && Array.isArray(found.permissionIds)) {
      selectedPermissionIds = [...found.permissionIds];
    } else {
      selectedPermissionIds = [];
    }
  }

  async function handleFormSubmit() {
    const nextErrors: Record<string, string> = {};

    const trimmedFullName = StringHelper.trim(fullName);
    if (StringHelper.isBlank(trimmedFullName)) {
      nextErrors.fullName = 'Họ và tên không được để trống';
    } else {
      const words = trimmedFullName.split(/\s+/).filter(Boolean);
      if (words.length < 2) {
        nextErrors.fullName = 'Họ và tên phải có ít nhất 2 từ (Ví dụ: Nguyễn Văn A)';
      }
    }

    if (mode === 'create') {
      const trimmedPass = StringHelper.trim(password);
      if (trimmedPass.length < 6) {
        nextErrors.password = 'Mật khẩu phải có từ 6 ký tự trở lên';
      }
    }

    if (!selectedRoleId) {
      nextErrors.roleId = 'Vui lòng chọn vai trò cho nhân sự';
    }

    formErrors = nextErrors;
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Vui lòng kiểm tra lại các trường thông tin có lỗi màu đỏ.');
      return;
    }

    if (mode === 'create') {
      const payload: CreateUserInput = {
        fullName: trimmedFullName,
        username: StringHelper.trimToNull(username) || undefined,
        password: StringHelper.trim(password),
        email: StringHelper.trimToNull(email) || undefined,
        phone: StringHelper.trimToNull(phone) || undefined,
        departmentId: selectedDepartmentId,
        managerId: selectedManagerId,
        jobTitle: StringHelper.trimToNull(jobTitle) || undefined,
        teamName: StringHelper.trimToNull(teamName) || undefined,
        employmentType,
        responsibilities: StringHelper.trimToNull(responsibilities) || undefined,
        coordination: StringHelper.trimToNull(coordination) || undefined,
        roleId: selectedRoleId,
        permissionIds: selectedPermissionIds
      };
      await onsubmit(payload);
    } else {
      const payload: UpdateUserInput = {
        fullName: trimmedFullName,
        email: StringHelper.trimToNull(email) || undefined,
        phone: StringHelper.trimToNull(phone) || undefined,
        departmentId: selectedDepartmentId,
        managerId: selectedManagerId ?? null,
        jobTitle: StringHelper.trim(jobTitle),
        teamName: StringHelper.trim(teamName),
        employmentType,
        responsibilities: StringHelper.trim(responsibilities),
        coordination: StringHelper.trim(coordination),
        roleId: selectedRoleId,
        permissionIds: selectedPermissionIds
      };
      await onsubmit(payload);
    }
  }
</script>

<div class="user-page-container">
  <!-- HÀNG 1: Thông tin nhân sự & Đăng nhập + Tóm tắt hồ sơ -->
  <div class="top-row-grid">
    <Card accent={CARD_ACCENTS.ORANGE}>
      <div class="card-header-styled">
        <h3 class="card-section-title">1. Thông Tin Nhân Sự & Đăng Nhập</h3>
        <p class="card-section-desc">Thông tin cá nhân, vị trí công tác và tài khoản truy cập {APP_CONFIG.APP_NAME}</p>
      </div>

      <div class="form-fields">
        <!-- Họ và tên -->
        <div class="form-group">
          <label for="fullNameInput" class="form-label required">Họ và Tên Nhân Sự</label>
          <input
            id="fullNameInput"
            type="text"
            class="form-input"
            class:is-invalid={Boolean(formErrors.fullName)}
            value={fullName}
            oninput={handleFullNameInput}
            placeholder="Ví dụ: Nguyễn Văn A"
          />
          {#if formErrors.fullName}
            <span class="field-error-text">{formErrors.fullName}</span>
          {:else if mode === 'create'}
            <span class="field-hint-text">Quy tắc: Nhập tối thiểu 2 từ để hệ thống tự động sinh tên đăng nhập.</span>
          {:else}
            <span class="field-hint-text">Quy tắc: Nhập tối thiểu 2 từ (Ví dụ: Nguyễn Văn A).</span>
          {/if}
        </div>

        <!-- Tên đăng nhập -->
        <div class="form-group">
          <div class="label-with-badge">
            <span class="form-label">Tên Đăng Nhập Hệ Thống</span>
            <Badge variant={BADGE_VARIANTS.PRIMARY}>
              {#if mode === 'create'}Tự động tạo{:else}Cố định{/if}
            </Badge>
          </div>
          <div class="auto-username-box">
            {#if mode === 'create' && isGeneratingUsername}
              <span class="generating-text">Đang phân tích họ tên và sinh mã định danh...</span>
            {:else if username}
              <div class="username-display">
                <span class="username-at">@</span>
                <span class="username-code">{username}</span>
                <span class="username-status">
                  {#if mode === 'create'}Khả dụng{:else}Đang hoạt động{/if}
                </span>
              </div>
            {:else}
              <span class="placeholder-text">Sẽ tự động tạo khi bạn nhập họ tên hợp lệ ở trên</span>
            {/if}
          </div>
        </div>

        <!-- Mật khẩu ban đầu (chỉ ở chế độ tạo mới) -->
        {#if mode === 'create'}
          <div class="form-group">
            <div class="label-with-badge">
              <label for="passwordInput" class="form-label required">Mật Khẩu Đăng Nhập Ban Đầu</label>
              <button
                type="button"
                class="toggle-pass-btn"
                onclick={() => (showPassword = !showPassword)}
              >
                {#if showPassword}Ẩn mật khẩu{:else}Hiện mật khẩu{/if}
              </button>
            </div>
            <input
              id="passwordInput"
              type={passwordInputType}
              class="form-input"
              class:is-invalid={Boolean(formErrors.password)}
              bind:value={password}
              oninput={handlePasswordInput}
              placeholder="Nhập mật khẩu khởi tạo (tối thiểu 6 ký tự)"
              autocomplete="new-password"
            />
            {#if formErrors.password}
              <span class="field-error-text">{formErrors.password}</span>
            {/if}
          </div>
        {/if}

        <!-- Email & Số điện thoại -->
        <div class="form-row-2">
          <div class="form-group">
            <label for="emailInput" class="form-label">Email Doanh Nghiệp</label>
            <input
              id="emailInput"
              type="email"
              class="form-input"
              bind:value={email}
              placeholder={`ten.nhanvien@${APP_CONFIG.EMAIL_DOMAIN}`}
            />
          </div>
          <div class="form-group">
            <label for="phoneInput" class="form-label">Số Điện Thoại</label>
            <input
              id="phoneInput"
              type="text"
              class="form-input"
              bind:value={phone}
              placeholder="Ví dụ: 0912345678"
            />
          </div>
        </div>

        <!-- Phòng ban & Quản lý trực tiếp -->
        <div class="form-row-2">
          <div class="form-group">
            <label for="deptSelect" class="form-label">Phòng Ban Trực Thuộc</label>
            <select id="deptSelect" class="form-select" bind:value={selectedDepartmentId}>
              {#each departments as dept (dept.id)}
                <option value={dept.id}>{dept.name}</option>
              {/each}
            </select>
          </div>
          <div class="form-group">
            <label for="managerSelect" class="form-label">Quản Lý Trực Tiếp</label>
            <select id="managerSelect" class="form-select" bind:value={selectedManagerId}>
              <option value={undefined}>— Không (Cấp lãnh đạo) —</option>
              {#each managerOptions as mgr (mgr.id)}
                <option value={mgr.id}>{mgr.fullName} ({mgr.jobTitle || mgr.roleName})</option>
              {/each}
            </select>
          </div>
        </div>

        <!-- Chức vụ & Nhóm -->
        <div class="form-row-2">
          <div class="form-group">
            <label for="jobTitleInput" class="form-label">Chức Vụ Chi Tiết</label>
            <input
              id="jobTitleInput"
              type="text"
              class="form-input"
              bind:value={jobTitle}
              placeholder="Ví dụ: Media Executive, QC & Fulfillment..."
            />
          </div>
          <div class="form-group">
            <label for="teamNameInput" class="form-label">Nhóm / Team</label>
            <input
              id="teamNameInput"
              type="text"
              class="form-input"
              bind:value={teamName}
              placeholder="Ví dụ: Social Media & Thiết kế, E-commerce..."
            />
          </div>
        </div>

        <!-- Loại hình công tác & Phối hợp -->
        <div class="form-row-2">
          <div class="form-group">
            <label for="empTypeSelect" class="form-label">Loại Hình Công Tác</label>
            <select id="empTypeSelect" class="form-select" bind:value={employmentType}>
              {#each EMPLOYMENT_TYPE_OPTIONS as opt (opt.value)}
                <option value={opt.value}>{opt.label}</option>
              {/each}
              {#if mode === 'edit'}
                <option value={EmploymentType.SYSTEM}>Hệ thống (System)</option>
              {/if}
            </select>
          </div>
          <div class="form-group">
            <label for="coordInput" class="form-label">Phối Hợp Liên Phòng Ban</label>
            <input
              id="coordInput"
              type="text"
              class="form-input"
              bind:value={coordination}
              placeholder="Ví dụ: Phối hợp E-commerce & Operations..."
            />
          </div>
        </div>

        <div class="form-group">
          <label for="respInput" class="form-label">Nhiệm Vụ Chính (Việc Chính)</label>
          <textarea
            id="respInput"
            class="form-input"
            rows="3"
            bind:value={responsibilities}
            placeholder="Mô tả các đầu việc chính của nhân sự..."
          ></textarea>
        </div>
      </div>
    </Card>

    <!-- Cột phải: Thẻ tóm tắt hồ sơ & Cấp bậc phân quyền -->
    <Card accent={CARD_ACCENTS.ORANGE}>
      <div class="card-header-styled">
        <h3 class="card-section-title">Hồ Sơ & Trạng Thái Tài Khoản</h3>
        <p class="card-section-desc">Tổng quan thông số định danh và mức độ phân quyền tài khoản</p>
      </div>

      <div class="account-overview-box">
        <div class="profile-header-flex">
          <div class="profile-avatar-circle">{userInitials}</div>
          <div class="profile-meta-info">
            <div class="profile-name-text">{fullName || 'Chưa nhập họ tên'}</div>
            <div class="profile-username-sub">@{username || 'auto_username'}</div>
            <div class="profile-status-pill">
              <span class="status-indicator-dot"></span>
              <span class="status-indicator-text">{statusIndicatorText}</span>
            </div>
          </div>
        </div>

        <div class="overview-stats-grid">
          <div class="stat-mini-card">
            <span class="stat-label">Phòng Ban</span>
            <span class="stat-value">{selectedDepartment?.name || 'Chưa phân bổ'}</span>
          </div>
          <div class="stat-mini-card">
            <span class="stat-label">Chức Danh Vai Trò</span>
            <span class="stat-value">{selectedRole?.name || 'Chưa chọn'}</span>
          </div>
          <div class="stat-mini-card">
            <span class="stat-label">Quyền Hạn Kích Hoạt</span>
            <span class="stat-value highlight-green">{selectedPermissionIds.length} quyền hạn</span>
          </div>
          <div class="stat-mini-card">
            <span class="stat-label">Cấp Bậc Quản Trị</span>
            <span class="stat-value">Cấp {selectedRole?.level ?? 99}</span>
          </div>
        </div>
      </div>

      <div class="security-notes-section">
        <div class="security-note-item">
          <span class="note-bullet-dot"></span>
          <span class="note-text"><strong>Nguyên tắc phân quyền:</strong> Phân bổ quyền hạn theo đúng phạm vi trách nhiệm nghiệp vụ.</span>
        </div>
        <div class="security-note-item">
          <span class="note-bullet-dot"></span>
          <span class="note-text"><strong>Bảo mật phiên:</strong> Quyền mới sẽ có hiệu lực ngay khi tài khoản làm mới phiên đăng nhập.</span>
        </div>
        <div class="security-note-item">
          <span class="note-bullet-dot"></span>
          <span class="note-text"><strong>Nhật ký bảo mật:</strong> Mọi thao tác quản trị tài khoản đều được lưu vết kiểm toán tự động.</span>
        </div>
      </div>
    </Card>
  </div>

  <!-- HÀNG 2: Thiết lập Vai trò & Phân quyền -->
  <Card accent={CARD_ACCENTS.ORANGE}>
    <div class="card-header-styled">
      <h3 class="card-section-title">2. Thiết Lập Vai Trò & Phân Quyền</h3>
      <p class="card-section-desc">Chọn chức danh mẫu và tùy biến các quyền hạn thực thi trực tiếp</p>
    </div>

    <div class="form-fields">
      <div class="form-group">
        <span class="form-label required">Chức Danh / Vai Trò Mẫu</span>
        <div class="role-cards-grid">
          {#each availableRoles as r (r.id)}
            <button
              type="button"
              class="role-card-item"
              class:is-selected={selectedRoleId === r.id}
              onclick={() => handleSelectRole(r.id)}
            >
              <div class="role-item-header">
                <span class="role-item-name">{r.name}</span>
                {#if selectedRoleId === r.id}
                  <span class="role-selected-check" title="Đã chọn vai trò này">✓</span>
                {/if}
              </div>
              <div class="role-item-desc">{r.description}</div>
              <div class="role-item-perm-count">
                {r.permissionIds?.length || 0} quyền hạn mặc định
              </div>
            </button>
          {/each}
        </div>
        {#if formErrors.roleId}
          <span class="field-error-text">{formErrors.roleId}</span>
        {/if}
      </div>

      <div class="custom-perm-toggle-banner">
        <div>
          <div class="toggle-title">Ma Trận Quyền Hạn Chi Tiết Cho Tài Khoản Này</div>
          <div class="toggle-subtitle">
            Đang kích hoạt <strong>{selectedPermissionIds.length}</strong> / {permissions.length} quyền hệ thống.
          </div>
        </div>
        <Button
          variant={BUTTON_VARIANTS.OUTLINE}
          size={BUTTON_SIZES.SM}
          onclick={() => (showCustomPermissions = !showCustomPermissions)}
        >
          {#if showCustomPermissions}
            Thu gọn danh sách quyền
          {:else}
            Tùy chỉnh quyền chi tiết ({selectedPermissionIds.length} quyền)
          {/if}
        </Button>
      </div>

      {#if showCustomPermissions}
        <PermissionMatrix
          {permissions}
          bind:selectedIds={selectedPermissionIds}
          showSummary={false}
        />
      {/if}
    </div>
  </Card>

  <!-- HÀNG 3: Thanh Hành Động Cuối Trang -->
  <div class="page-actions-bar">
    <Button variant={BUTTON_VARIANTS.SECONDARY} onclick={oncancel} disabled={isSubmitting}>
      Hủy bỏ & Quay lại
    </Button>
    <Button variant={BUTTON_VARIANTS.PRIMARY} onclick={handleFormSubmit} disabled={isSubmitting}>
      {submitButtonLabel}
    </Button>
  </div>
</div>

<style>
  .user-page-container {
    display: flex;
    flex-direction: column;
    gap: 24px;
    padding-bottom: 40px;
  }

  .top-row-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
    align-items: stretch;
  }

  @media (max-width: 960px) {
    .top-row-grid {
      grid-template-columns: 1fr;
    }
  }

  .card-header-styled {
    margin-bottom: 18px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--pn-line);
  }

  .card-section-title {
    margin: 0 0 4px;
    font-size: 16px;
    font-weight: 800;
    color: var(--pn-ink);
  }

  .card-section-desc {
    margin: 0;
    font-size: 12.5px;
    color: var(--pn-ink-soft);
  }

  .form-fields {
    display: flex;
    flex-direction: column;
    gap: 14px;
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

  .label-with-badge {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .form-label {
    font-size: 13px;
    font-weight: 600;
    color: var(--pn-ink);
  }

  .form-label.required::after {
    content: ' *';
    color: var(--pn-error);
  }

  .toggle-pass-btn {
    background: none;
    border: none;
    padding: 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--pn-orange);
    cursor: pointer;
  }

  .toggle-pass-btn:hover {
    text-decoration: underline;
  }

  .form-input,
  .form-select {
    width: 100%;
    box-sizing: border-box;
    padding: 9px 12px;
    font-family: var(--pn-font-family);
    font-size: 13.5px;
    color: var(--pn-ink);
    background: var(--pn-paper);
    border: 1.5px solid var(--pn-line-dark);
    border-radius: var(--pn-radius);
    outline: none;
    transition: border-color var(--pn-transition), box-shadow var(--pn-transition);
  }

  .form-input:focus,
  .form-select:focus {
    border-color: var(--pn-orange);
    box-shadow: 0 0 0 3px rgba(240, 130, 30, 0.14);
  }

  .form-input.is-invalid {
    border-color: var(--pn-error);
    background: #FFF9F9;
  }

  .field-hint-text {
    font-size: 11.5px;
    color: var(--pn-ink-soft);
  }

  .field-error-text {
    font-size: 12px;
    color: var(--pn-error);
    font-weight: 500;
  }

  .auto-username-box {
    padding: 10px 14px;
    border: 1.5px dashed var(--pn-line-dark);
    border-radius: var(--pn-radius);
    background: var(--pn-sidebar-bg);
    min-height: 40px;
    display: flex;
    align-items: center;
  }

  .username-display {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
  }

  .username-at {
    color: var(--pn-orange);
    font-weight: 800;
  }

  .username-code {
    font-family: monospace;
    font-size: 14px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .username-status {
    margin-left: auto;
    font-size: 11px;
    font-weight: 700;
    color: var(--pn-green);
    background: var(--pn-green-light);
    padding: 2px 8px;
    border-radius: var(--pn-radius-pill);
  }

  .generating-text,
  .placeholder-text {
    font-size: 12.5px;
    color: var(--pn-ink-soft);
    font-style: italic;
  }

  .account-overview-box {
    background: var(--pn-sidebar-bg);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius-lg);
    padding: 18px;
    margin-bottom: 18px;
  }

  .profile-header-flex {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 16px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--pn-line);
  }

  .profile-avatar-circle {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    background: linear-gradient(135deg, var(--pn-orange) 0%, var(--pn-orange-hover) 100%);
    color: #FFFFFF;
    font-size: 18px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .profile-meta-info {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .profile-name-text {
    font-size: 16px;
    font-weight: 800;
    color: var(--pn-ink);
  }

  .profile-username-sub {
    font-family: monospace;
    font-size: 12.5px;
    color: var(--pn-ink-soft);
  }

  .profile-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 2px;
  }

  .status-indicator-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--pn-green);
  }

  .status-indicator-text {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--pn-green);
  }

  .overview-stats-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .stat-mini-card {
    background: var(--pn-paper);
    border: 1px solid var(--pn-line);
    border-radius: var(--pn-radius);
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .stat-label {
    font-size: 11px;
    color: var(--pn-ink-soft);
    text-transform: uppercase;
    font-weight: 600;
  }

  .stat-value {
    font-size: 13px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .stat-value.highlight-green {
    color: var(--pn-green);
  }

  .security-notes-section {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .security-note-item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    font-size: 12.5px;
    color: var(--pn-ink-soft);
    line-height: 1.45;
  }

  .note-bullet-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--pn-orange);
    margin-top: 6px;
    flex-shrink: 0;
  }

  .role-cards-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 12px;
  }

  .role-card-item {
    text-align: left;
    font-family: var(--pn-font-family);
    padding: 12px 14px;
    border: 1.5px solid var(--pn-line);
    border-radius: var(--pn-radius);
    background: var(--pn-sidebar-bg);
    cursor: pointer;
    transition: all var(--pn-transition);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .role-card-item:hover {
    border-color: var(--pn-orange);
    background: var(--pn-paper);
  }

  .role-card-item.is-selected {
    border-color: var(--pn-orange);
    background: var(--pn-orange-mist);
    box-shadow: 0 0 0 1.5px var(--pn-orange);
  }

  .role-item-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .role-item-name {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .role-selected-check {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--pn-orange);
    color: #FFFFFF;
    font-size: 11px;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .role-item-desc {
    font-size: 12px;
    color: var(--pn-ink-soft);
    line-height: 1.35;
  }

  .role-item-perm-count {
    font-size: 11px;
    font-weight: 700;
    color: var(--pn-green);
    margin-top: auto;
  }

  .custom-perm-toggle-banner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 14px 16px;
    background: var(--pn-sidebar-bg);
    border: 1px dashed var(--pn-line-dark);
    border-radius: var(--pn-radius);
  }

  .toggle-title {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--pn-ink);
  }

  .toggle-subtitle {
    font-size: 12px;
    color: var(--pn-ink-soft);
    margin-top: 2px;
  }

  .page-actions-bar {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--pn-line);
  }
</style>
