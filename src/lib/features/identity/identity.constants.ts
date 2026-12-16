/**
 * Shared constants for Identity & System Modules
 */

export interface SystemModuleMeta {
  code: string;
  title: string;
  label: string;
  color: string;
  description?: string;
}

export const ERP_MODULE_METAS: Record<string, SystemModuleMeta> = {
  IDENTITY: {
    code: 'IDENTITY',
    title: 'Tài Khoản & Nhân Sự',
    label: 'Tài Khoản & Nhân Sự',
    color: '#3B82F6',
    description: 'Quản trị nhân sự, tài khoản và phân quyền hệ thống'
  },
  INVENTORY: {
    code: 'INVENTORY',
    title: 'Kho Vận & Vật Tư',
    label: 'Kho Vận & Vật Tư',
    color: '#F0821E',
    description: 'Quản lý tồn kho hạt nông sản, nhập xuất vật tư'
  },
  BRANCH: {
    code: 'BRANCH',
    title: 'Quản Lý Chi Nhánh',
    label: 'Quản Lý Chi Nhánh',
    color: '#10B981',
    description: 'Điều hành hoạt động và phân bổ nguồn lực chi nhánh'
  },
  FINANCE: {
    code: 'FINANCE',
    title: 'Tài Chính & Kế Toán',
    label: 'Tài Chính & Kế Toán',
    color: '#8B5CF6',
    description: 'Theo dõi sổ sách, thu chi, công nợ và dòng tiền'
  },
  MANUFACTURING: {
    code: 'MANUFACTURING',
    title: 'Xưởng Sản Xuất Chế Biến',
    label: 'Xưởng Sản Xuất Chế Biến',
    color: '#EC4899',
    description: 'Kế hoạch sản xuất, rang sấy và đóng gói thành phẩm'
  },
  QC: {
    code: 'QC',
    title: 'Kiểm Định Chất Lượng',
    label: 'Kiểm Định Chất Lượng',
    color: '#06B6D4',
    description: 'Kiểm tra độ ẩm, chất lượng và phân hạng hạt'
  },
  MANAGEMENT: {
    code: 'MANAGEMENT',
    title: 'Ban Giám Đốc & Điều Hành',
    label: 'Ban Giám Đốc & Điều Hành',
    color: '#F59E0B',
    description: 'Báo cáo tổng hợp toàn công ty và phê duyệt trọng điểm'
  },
  SYSTEM: {
    code: 'SYSTEM',
    title: 'Quản Trị Hệ Thống',
    label: 'Quản Trị Hệ Thống',
    color: '#6366F1',
    description: 'Giám sát hạ tầng, kiểm toán an toàn và cấu hình hệ thống'
  },
  COMPANY: {
    code: 'COMPANY',
    title: 'Hồ Sơ Doanh Nghiệp',
    label: 'Hồ Sơ Doanh Nghiệp',
    color: '#0EA5E9',
    description: 'Hồ sơ pháp lý, thông tin công ty và chi nhánh'
  },
  HRM: {
    code: 'HRM',
    title: 'Quản Trị Nhân Sự (HRM)',
    label: 'Quản Trị Nhân Sự (HRM)',
    color: '#14B8A6',
    description: 'Hồ sơ nhân viên, hợp đồng lao động, tài chính và tuyển dụng'
  },
  MARKETING: {
    code: 'MARKETING',
    title: 'Marketing & Thiết Kế',
    label: 'Marketing & Thiết Kế',
    color: '#D97706',
    description: 'Kênh nội dung Social Media, thiết kế thương hiệu và chiến dịch'
  },
  ECOMMERCE: {
    code: 'ECOMMERCE',
    title: 'Thương Mại Điện Tử',
    label: 'Thương Mại Điện Tử',
    color: '#EA580C',
    description: 'Vận hành sàn Shopee, TikTok Shop, khuyến mãi và đơn hàng'
  },
  PROCUREMENT: {
    code: 'PROCUREMENT',
    title: 'Thu Mua & Nhà Cung Cấp',
    label: 'Thu Mua & Nhà Cung Cấp',
    color: '#0D9488',
    description: 'Đề xuất mua hàng, đặt PO, làm việc nhà cung cấp nguyên liệu và bao bì'
  },
  TICKET: {
    code: 'TICKET',
    title: 'Quản Lý Công Việc & Ticket',
    label: 'Quản Lý Công Việc & Ticket',
    color: '#2563EB',
    description: 'Giao việc, theo dõi tiến độ, nộp kết quả và nhận thông báo 2 chiều'
  }
};

export function getModuleMeta(moduleCode?: string): SystemModuleMeta {
  if (!moduleCode) {
    return {
      code: 'UNKNOWN',
      title: 'Khác',
      label: 'Khác',
      color: '#6B5D4F'
    };
  }
  return (
    ERP_MODULE_METAS[moduleCode] || {
      code: moduleCode,
      title: moduleCode,
      label: moduleCode,
      color: '#6B5D4F'
    }
  );
}
