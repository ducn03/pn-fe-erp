import type { NavItem, BreadcrumbItem } from '$ui/types';
import { PermissionCode } from '$core/constants';

export interface ErpNavItem extends NavItem {
  permissions?: PermissionCode[];
}

export interface ErpNavSection {
  heading?: string;
  items: ErpNavItem[];
}

export interface RouteMeta {
  title: string;
  subtitle: string;
  breadcrumbs: BreadcrumbItem[];
}

export interface RouteDefinition {
  match: (pathname: string) => boolean;
  title: string;
  subtitle: string;
  breadcrumbs: (pathname: string, leafLabel?: string) => BreadcrumbItem[];
}

/**
 * Danh mục điều hướng Sidebar và phân quyền truy cập tính năng (Permission-based Navigation)
 * Nguồn dữ liệu duy nhất (Single Source of Truth) cho toàn bộ hệ thống Premier Nuts ERP.
 */
export const ERP_NAV_SECTIONS: ErpNavSection[] = [
  {
    heading: 'TỔNG QUAN',
    items: [
      {
        label: 'Bàn làm việc',
        href: '/',
        permissions: [PermissionCode.DASHBOARD_VIEW, PermissionCode.REPORT_VIEW]
      }
    ]
  },
  {
    heading: 'DOANH NGHIỆP',
    items: [
      {
        label: 'Thông tin Doanh nghiệp',
        href: '/company'
      }
    ]
  },
  {
    heading: 'VẬN HÀNH & CÔNG VIỆC',
    items: [
      {
        label: 'Quản lý Công việc',
        href: '/tasks',
        permissions: [PermissionCode.TASK_VIEW]
      },
      {
        label: 'Đối chiếu & Hóa đơn Sàn',
        href: '/ecommerce',
        permissions: [PermissionCode.ECOMMERCE_VIEW, PermissionCode.FINANCE_VIEW]
      }
    ]
  },
  {
    heading: 'HỆ THỐNG QUẢN TRỊ VIÊN',
    items: [
      {
        label: 'Quản lý Tài khoản',
        href: '/identity',
        permissions: [PermissionCode.USER_VIEW, PermissionCode.USER_MANAGE]
      },
      {
        label: 'Nhật ký Truy cập',
        href: '/logs',
        permissions: [PermissionCode.LOG_VIEW]
      },
      {
        label: 'Giám sát Hệ thống',
        href: '/health',
        permissions: [PermissionCode.HEALTH_VIEW]
      }
    ]
  }
];

/**
 * Cấu hình tập trung tiêu đề trang (Title), mô tả (Subtitle) và đường dẫn phân cấp (Breadcrumbs)
 */
const APP_ROUTES: RouteDefinition[] = [
  {
    match: (path) => path === '/',
    title: 'Bàn Làm Việc',
    subtitle: 'Tổng quan hệ thống điều hành nguồn lực Premier Nuts ERP',
    breadcrumbs: () => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Bàn làm việc' }
    ]
  },
  {
    match: (path) => path === '/company',
    title: 'Thông Tin Doanh Nghiệp & Cơ Cấu',
    subtitle: 'Quản lý pháp nhân công ty, sứ mệnh thương hiệu, sơ đồ tổ chức và phòng ban',
    breadcrumbs: () => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Doanh nghiệp' },
      { label: 'Thông tin Doanh nghiệp' }
    ]
  },
  {
    match: (path) => path === '/identity',
    title: 'Quản Lý Tài Khoản & Phân Quyền',
    subtitle: 'Quản trị nhân sự, vai trò nghiệp vụ và phân quyền truy cập hệ thống Premier Nuts',
    breadcrumbs: () => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Hệ thống' },
      { label: 'Quản lý Tài khoản' }
    ]
  },
  {
    match: (path) => path === '/identity/create',
    title: 'Thêm Tài Khoản Nhân Sự Mới',
    subtitle: 'Khởi tạo tài khoản nhân viên, tự động phát sinh username và cấu hình phân quyền truy cập chi tiết',
    breadcrumbs: () => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Hệ thống' },
      { label: 'Quản lý Tài khoản', href: '/identity' },
      { label: 'Thêm mới' }
    ]
  },
  {
    match: (path) => /^\/identity\/[^/]+\/edit\/?$/.test(path),
    title: 'Chỉnh Sửa Tài Khoản Nhân Sự',
    subtitle: 'Cập nhật hồ sơ nhân sự, chức danh vai trò và cấu hình ma trận phân quyền',
    breadcrumbs: () => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Hệ thống' },
      { label: 'Quản lý Tài khoản', href: '/identity' },
      { label: 'Chỉnh sửa' }
    ]
  },
  {
    match: (path) => /^\/identity\/[^/]+\/?$/.test(path),
    title: 'Hồ Sơ Chi Tiết Tài Khoản',
    subtitle: 'Thông tin định danh, chức vụ công tác và quyền hạn hệ thống của nhân sự',
    breadcrumbs: (_path, leafLabel) => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Hệ thống' },
      { label: 'Quản lý Tài khoản', href: '/identity' },
      { label: leafLabel || 'Chi tiết' }
    ]
  },
  {
    match: (path) => path === '/logs',
    title: 'Nhật Ký Truy Cập & Giám Sát Bất Thường',
    subtitle: 'Theo dõi lịch sử đăng nhập, thiết bị và các cảnh báo an ninh bảo mật hệ thống',
    breadcrumbs: () => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Hệ thống' },
      { label: 'Nhật ký Truy cập' }
    ]
  },
  {
    match: (path) => path === '/tasks',
    title: 'Quản Lý Công Việc & Giao Việc',
    subtitle: 'Giao việc, theo dõi tiến độ thực hiện, nộp kết quả và phê duyệt trong đội ngũ Premier Nuts',
    breadcrumbs: () => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Vận hành & Công việc' },
      { label: 'Quản lý Công việc' }
    ]
  },
  {
    match: (path) => /^\/tasks\/[^/]+\/?$/.test(path),
    title: 'Chi Tiết Công Việc',
    subtitle: 'Theo dõi tiến độ, tải lên tệp kết quả, nghiệm thu và trao đổi trực tiếp',
    breadcrumbs: (_path, leafLabel) => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Quản lý Công việc', href: '/tasks' },
      { label: leafLabel || 'Chi tiết' }
    ]
  },
  {
    match: (path) => path === '/ecommerce',
    title: 'Đối Chiếu & Lập Hóa Đơn Sàn TMĐT',
    subtitle: 'Nhập 2 file Excel TikTok Shop định kỳ tuần/tháng, tự động đối chiếu chênh lệch và chuẩn bị dữ liệu lập hóa đơn',
    breadcrumbs: () => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Thương mại điện tử' },
      { label: 'Đối chiếu & Hóa đơn Sàn' }
    ]
  },
  {
    match: (path) => /^\/ecommerce\/[^/]+\/?$/.test(path),
    title: 'Chi Tiết Đối Chiếu & Hóa Đơn',
    subtitle: 'Xem toàn màn hình bóc tách dòng tiền, sản phẩm và lập hóa đơn cho đơn hàng sàn TMĐT',
    breadcrumbs: (_path, leafLabel) => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Đối chiếu & Hóa đơn Sàn', href: '/ecommerce' },
      { label: leafLabel || 'Chi tiết đơn' }
    ]
  },
  {
    match: (path) => path === '/health',
    title: 'Giám Sát Hệ Thống',
    subtitle: 'Kiểm tra trạng thái hoạt động thực tế của API Gateway, Identity Service và Cơ sở dữ liệu PostgreSQL',
    breadcrumbs: () => [
      { label: 'Premier Nuts', href: '/' },
      { label: 'Hệ thống' },
      { label: 'Giám sát Hệ thống' }
    ]
  }
];

export function getRouteMeta(pathname: string, leafLabel?: string): RouteMeta {
  const cleanPath = pathname.replace(/\/$/, '') || '/';
  const found = APP_ROUTES.find((r) => r.match(cleanPath));
  if (found) {
    return {
      title: found.title,
      subtitle: found.subtitle,
      breadcrumbs: found.breadcrumbs(cleanPath, leafLabel)
    };
  }

  return {
    title: 'Premier Nuts ERP',
    subtitle: '',
    breadcrumbs: [{ label: 'Premier Nuts', href: '/' }]
  };
}

export function getBreadcrumbs(pathname: string, leafLabel?: string): BreadcrumbItem[] {
  return getRouteMeta(pathname, leafLabel).breadcrumbs;
}
