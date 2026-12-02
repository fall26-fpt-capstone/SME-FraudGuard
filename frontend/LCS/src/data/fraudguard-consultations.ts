import {
  ConsultationServiceError,
  type ConsultationRequestItem,
  type ConsultationRequestListQuery,
  type ConsultationRequestPageResponse,
} from "@/types/consultation";

export const DEMO_CONSULTATION_REQUESTS: readonly ConsultationRequestItem[] = [
  {
    id: "d1000000-0000-4000-8000-000000000001",
    enterpriseName: "Công ty TNHH Điện Minh Hòa",
    contactName: "Nguyễn Văn Hòa",
    contactEmail: "hoa@dienminhhoa.vn",
    contactPhone: "0909123456",
    website: "dienminhhoa.vn",
    message:
      "Doanh nghiệp đang tiếp nhận thanh toán hóa đơn qua cổng trực tuyến và chuyển khoản QR.\nCần tư vấn phương án kiểm soát các giao dịch lặp lại bất thường ngoài giờ hành chính và quy trình hai bước giữa nhân viên xác minh với quản lý duyệt quyết định.",
    status: "PENDING",
    version: 0,
    createdAt: "2026-12-02T02:15:00Z",
    updatedAt: "2026-12-02T02:15:00Z",
    consultedAt: null,
    consultedBy: null,
  },
  {
    id: "d1000000-0000-4000-8000-000000000002",
    enterpriseName: "Chuỗi Cửa hàng Gia dụng An Phát",
    contactName: "Trần Thị Mai",
    contactEmail: null,
    contactPhone: "0912345678",
    website: null,
    message:
      "Cần trao đổi về gói Cơ bản dùng bộ quy tắc tự động để kiểm tra đơn COD giá trị lớn tại 4 chi nhánh.",
    status: "PENDING",
    version: 0,
    createdAt: "2026-12-01T14:40:00Z",
    updatedAt: "2026-12-01T14:40:00Z",
    consultedAt: null,
    consultedBy: null,
  },
  {
    id: "d1000000-0000-4000-8000-000000000003",
    enterpriseName: "Công ty Cổ phần Vận tải Nam Việt",
    contactName: "Lê Quốc Tuấn",
    contactEmail: "tuan.le@namvietlogistics.vn",
    contactPhone: "0988776655",
    website: "https://namvietlogistics.vn",
    message:
      "Đã nghe giới thiệu về gói Nâng cao có AI kèm quy tắc dự phòng. Muốn hẹn lịch trao đổi kỹ thuật về chuẩn tệp CSV đối soát hằng ngày.",
    status: "CONSULTED",
    version: 1,
    createdAt: "2026-11-30T09:10:00Z",
    updatedAt: "2026-12-01T08:30:00Z",
    consultedAt: "2026-12-01T08:30:00Z",
    consultedBy: "u-super-01",
  },
];

export function queryConsultationItems(
  sourceItems: readonly ConsultationRequestItem[],
  query: ConsultationRequestListQuery,
): ConsultationRequestPageResponse {
  if (
    !Number.isSafeInteger(query.page) ||
    !Number.isSafeInteger(query.size) ||
    query.page < 0 ||
    query.size < 1 ||
    query.size > 100
  ) {
    throw new ConsultationServiceError("VALIDATION_ERROR", 400);
  }

  const filtered = [...sourceItems]
    .filter((item) =>
      query.status === "ALL" ? true : item.status === query.status,
    )
    .sort((a, b) => {
      const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      if (diff !== 0) return diff;
      return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
    });

  const totalElements = filtered.length;
  const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / query.size);
  const start = query.page * query.size;
  const items = filtered.slice(start, start + query.size);

  return {
    items,
    page: query.page,
    size: query.size,
    totalElements,
    totalPages,
  };
}
