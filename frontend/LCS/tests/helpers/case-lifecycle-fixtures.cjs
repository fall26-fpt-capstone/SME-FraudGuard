"use strict";
// Test-only fixtures preserved for enterprise-lifecycle and investigation-case regression suites.
module.exports = {
  demoEnterprises: [
  {
    "id": "tenant-abc",
    "code": "ABC-2026",
    "name": "ABC Fashion",
    "projectIds": [
      "proj-abc-cod"
    ],
    "deploymentStaffId": "usr-deployment",
    "plan": "Subscription",
    "specification": {
      "stage": "confirmed",
      "businessModel": "Thương mại điện tử Thời trang & Giao hàng thu hộ (COD)",
      "deploymentScopeNote": "1 workspace = 1 phạm vi triển khai chính (Giám sát đơn hàng COD) + 1 bộ cấu hình phát hiện.",
      "representativeName": "Trần Quốc Bảo",
      "representativeRole": "Quản trị Doanh nghiệp (SME Admin)",
      "representativeEmail": "admin@abcfashion.vn",
      "smeAdminName": "Trần Quốc Bảo",
      "smeAdminEmail": "admin@abcfashion.vn",
      "intakeReviewNote": "Hồ sơ tiếp nhận đầy đủ mô tả quy trình đặt hàng COD và tệp mẫu giao dịch từ cổng bán hàng trực tuyến.",
      "intakeDocuments": [
        {
          "id": "doc-abc-1",
          "name": "Mo_ta_nghiep_vu_don_hang_COD_ABCFashion.txt",
          "format": "TXT",
          "receivedAt": "10/10/2026 09:15",
          "summary": "Mô tả luồng thanh toán thu hộ COD và các dấu hiệu đơn hàng bất thường cần cảnh báo.",
          "content": "DOANH NGHIỆP: ABC Fashion (ABC-2026)\nPHẠM VI: Giám sát đơn hàng COD trên kênh Website và Mobile App.\nYÊU CẦU NGHIỆP VỤ:\n1. Phát hiện đơn hàng COD có giá trị cao bất thường vượt quá 15.000.000 VND.\n2. Phát hiện tài khoản đặt lặp nhiều đơn hàng trong thời gian ngắn từ cùng một mã định danh thiết bị hoặc trình duyệt."
        },
        {
          "id": "doc-abc-2",
          "name": "Mau_giao_dich_COD_ABCFashion.json",
          "format": "JSON",
          "receivedAt": "10/10/2026 09:20",
          "summary": "Tệp mẫu 2 bản ghi giao dịch COD phục vụ đối chiếu trường dữ liệu.",
          "content": "[\n  {\n    \"id\": \"abc-sample-1\",\n    \"ref\": \"ORD-ABC-101\",\n    \"projectId\": \"proj-abc-cod\",\n    \"transactionType\": \"payment\",\n    \"fields\": {\n      \"amount\": 18500000,\n      \"channel\": \"COD\",\n      \"user_hash\": \"usr_abc_01\",\n      \"device_id\": \"web_chrome_991\"\n    },\n    \"expected\": \"Abnormal\"\n  },\n  {\n    \"id\": \"abc-sample-2\",\n    \"ref\": \"ORD-ABC-102\",\n    \"projectId\": \"proj-abc-cod\",\n    \"transactionType\": \"payment\",\n    \"fields\": {\n      \"amount\": 450000,\n      \"channel\": \"COD\",\n      \"user_hash\": \"usr_abc_02\",\n      \"device_id\": \"app_ios_220\"\n    },\n    \"expected\": \"Normal\"\n  }\n]"
        }
      ],
      "suggestedSupplementItems": [
        "Làm rõ ngưỡng giá trị đơn hàng COD tối đa theo từng nhóm sản phẩm",
        "Bổ sung mô tả ý nghĩa các giá trị của trường channel trong dữ liệu đầu vào"
      ],
      "supplementRequests": [],
      "conditionsList": [
        {
          "id": "cond-abc-1",
          "name": "Đơn hàng COD giá trị cao vượt ngưỡng",
          "criteria": "amount > 15000000 và channel == 'COD'",
          "scope": "Giao dịch thanh toán đơn hàng (payment) thuộc dự án proj-abc-cod"
        },
        {
          "id": "cond-abc-2",
          "name": "Đặt hàng lặp tần suất cao trong 1 giờ",
          "criteria": "Số lượng giao dịch của cùng user_hash > 5 lần / 1 giờ",
          "scope": "Giao dịch đặt hàng trực tuyến trên Website và Mobile App"
        }
      ],
      "schema": [
        {
          "name": "amount",
          "type": "number",
          "required": true,
          "description": "Tổng giá trị đơn hàng (VND)"
        },
        {
          "name": "channel",
          "type": "string",
          "required": true,
          "description": "Kênh thanh toán hoặc phương thức giao nhận (ví dụ: COD, Online)"
        },
        {
          "name": "user_hash",
          "type": "string",
          "required": true,
          "description": "Mã băm ẩn danh định danh tài khoản khách hàng"
        },
        {
          "name": "device_id",
          "type": "string",
          "required": false,
          "description": "Mã định danh thiết bị hoặc trình duyệt thực hiện đặt hàng"
        }
      ],
      "savedDraft": {
        "version": "v1.0",
        "requirements": "Giám sát đơn hàng COD giá trị cao và hành vi đặt hàng lặp bất thường trên kênh thương mại điện tử ABC Fashion.",
        "conditionsList": [
          {
            "id": "cond-abc-1",
            "name": "Đơn hàng COD giá trị cao vượt ngưỡng",
            "criteria": "amount > 15000000 và channel == 'COD'",
            "scope": "Giao dịch thanh toán đơn hàng (payment) thuộc dự án proj-abc-cod"
          },
          {
            "id": "cond-abc-2",
            "name": "Đặt hàng lặp tần suất cao trong 1 giờ",
            "criteria": "Số lượng giao dịch của cùng user_hash > 5 lần / 1 giờ",
            "scope": "Giao dịch đặt hàng trực tuyến trên Website và Mobile App"
          }
        ],
        "schema": [
          {
            "name": "amount",
            "type": "number",
            "required": true,
            "description": "Tổng giá trị đơn hàng (VND)"
          },
          {
            "name": "channel",
            "type": "string",
            "required": true,
            "description": "Kênh thanh toán hoặc phương thức giao nhận (ví dụ: COD, Online)"
          },
          {
            "name": "user_hash",
            "type": "string",
            "required": true,
            "description": "Mã băm ẩn danh định danh tài khoản khách hàng"
          },
          {
            "name": "device_id",
            "type": "string",
            "required": false,
            "description": "Mã định danh thiết bị hoặc trình duyệt thực hiện đặt hàng"
          }
        ],
        "sampleJson": "[\n  {\n    \"id\": \"abc-sample-1\",\n    \"ref\": \"ORD-ABC-101\",\n    \"projectId\": \"proj-abc-cod\",\n    \"transactionType\": \"payment\",\n    \"fields\": {\n      \"amount\": 18500000,\n      \"channel\": \"COD\",\n      \"user_hash\": \"usr_abc_01\",\n      \"device_id\": \"web_chrome_991\"\n    },\n    \"expected\": \"Abnormal\"\n  }\n]",
        "updatedAt": "2026-10-12T10:00:00Z",
        "sentAt": "2026-10-12T10:30:00Z",
        "sentBy": "Nguyễn Minh Hà"
      },
      "sentSnapshot": {
        "version": "v1.0",
        "requirements": "Giám sát đơn hàng COD giá trị cao và hành vi đặt hàng lặp bất thường trên kênh thương mại điện tử ABC Fashion.",
        "conditionsList": [
          {
            "id": "cond-abc-1",
            "name": "Đơn hàng COD giá trị cao vượt ngưỡng",
            "criteria": "amount > 15000000 và channel == 'COD'",
            "scope": "Giao dịch thanh toán đơn hàng (payment) thuộc dự án proj-abc-cod"
          },
          {
            "id": "cond-abc-2",
            "name": "Đặt hàng lặp tần suất cao trong 1 giờ",
            "criteria": "Số lượng giao dịch của cùng user_hash > 5 lần / 1 giờ",
            "scope": "Giao dịch đặt hàng trực tuyến trên Website và Mobile App"
          }
        ],
        "schema": [
          {
            "name": "amount",
            "type": "number",
            "required": true,
            "description": "Tổng giá trị đơn hàng (VND)"
          },
          {
            "name": "channel",
            "type": "string",
            "required": true,
            "description": "Kênh thanh toán hoặc phương thức giao nhận (ví dụ: COD, Online)"
          },
          {
            "name": "user_hash",
            "type": "string",
            "required": true,
            "description": "Mã băm ẩn danh định danh tài khoản khách hàng"
          },
          {
            "name": "device_id",
            "type": "string",
            "required": false,
            "description": "Mã định danh thiết bị hoặc trình duyệt thực hiện đặt hàng"
          }
        ],
        "sampleJson": "[\n  {\n    \"id\": \"abc-sample-1\",\n    \"ref\": \"ORD-ABC-101\",\n    \"projectId\": \"proj-abc-cod\",\n    \"transactionType\": \"payment\",\n    \"fields\": {\n      \"amount\": 18500000,\n      \"channel\": \"COD\",\n      \"user_hash\": \"usr_abc_01\",\n      \"device_id\": \"web_chrome_991\"\n    },\n    \"expected\": \"Abnormal\"\n  }\n]",
        "updatedAt": "2026-10-12T10:00:00Z",
        "sentAt": "2026-10-12T10:30:00Z",
        "sentBy": "Nguyễn Minh Hà"
      },
      "confirmedSnapshot": {
        "version": "v1.0",
        "requirements": "Giám sát đơn hàng COD giá trị cao và hành vi đặt hàng lặp bất thường trên kênh thương mại điện tử ABC Fashion.",
        "conditionsList": [
          {
            "id": "cond-abc-1",
            "name": "Đơn hàng COD giá trị cao vượt ngưỡng",
            "criteria": "amount > 15000000 và channel == 'COD'",
            "scope": "Giao dịch thanh toán đơn hàng (payment) thuộc dự án proj-abc-cod"
          },
          {
            "id": "cond-abc-2",
            "name": "Đặt hàng lặp tần suất cao trong 1 giờ",
            "criteria": "Số lượng giao dịch của cùng user_hash > 5 lần / 1 giờ",
            "scope": "Giao dịch đặt hàng trực tuyến trên Website và Mobile App"
          }
        ],
        "schema": [
          {
            "name": "amount",
            "type": "number",
            "required": true,
            "description": "Tổng giá trị đơn hàng (VND)"
          },
          {
            "name": "channel",
            "type": "string",
            "required": true,
            "description": "Kênh thanh toán hoặc phương thức giao nhận (ví dụ: COD, Online)"
          },
          {
            "name": "user_hash",
            "type": "string",
            "required": true,
            "description": "Mã băm ẩn danh định danh tài khoản khách hàng"
          },
          {
            "name": "device_id",
            "type": "string",
            "required": false,
            "description": "Mã định danh thiết bị hoặc trình duyệt thực hiện đặt hàng"
          }
        ],
        "sampleJson": "[\n  {\n    \"id\": \"abc-sample-1\",\n    \"ref\": \"ORD-ABC-101\",\n    \"projectId\": \"proj-abc-cod\",\n    \"transactionType\": \"payment\",\n    \"fields\": {\n      \"amount\": 18500000,\n      \"channel\": \"COD\",\n      \"user_hash\": \"usr_abc_01\",\n      \"device_id\": \"web_chrome_991\"\n    },\n    \"expected\": \"Abnormal\"\n  }\n]",
        "updatedAt": "2026-10-12T10:00:00Z",
        "sentAt": "2026-10-12T10:30:00Z",
        "sentBy": "Nguyễn Minh Hà"
      },
      "enterpriseConfirmation": {
        "confirmedAt": "2026-10-13T14:20:00Z",
        "confirmedBy": "Trần Quốc Bảo (Quản trị Doanh nghiệp - ABC Fashion)",
        "channel": "Email xác nhận",
        "note": "Đồng ý danh mục điều kiện phát hiện đơn COD giá trị cao và schema 4 trường dữ liệu.",
        "version": "v1.0"
      },
      "dataAndEvaluationClarified": true,
      "dataClarifiedAt": "2026-10-13T15:00:00Z",
      "dataClarifiedBy": "Nguyễn Minh Hà",
      "requirements": "Giám sát đơn hàng COD giá trị cao và hành vi đặt hàng lặp bất thường trên kênh thương mại điện tử ABC Fashion.",
      "fields": "amount (number, bắt buộc), channel (string, bắt buộc), user_hash (string, bắt buộc), device_id (string, tùy chọn)",
      "conditions": "1. Đơn hàng COD giá trị cao vượt ngưỡng: amount > 15000000 và channel == 'COD'\n2. Đặt hàng lặp tần suất cao trong 1 giờ: Số lượng giao dịch của cùng user_hash > 5 lần / 1 giờ",
      "sampleJson": "[\n  {\n    \"id\": \"abc-sample-1\",\n    \"ref\": \"ORD-ABC-101\",\n    \"projectId\": \"proj-abc-cod\",\n    \"transactionType\": \"payment\",\n    \"fields\": {\n      \"amount\": 18500000,\n      \"channel\": \"COD\",\n      \"user_hash\": \"usr_abc_01\",\n      \"device_id\": \"web_chrome_991\"\n    },\n    \"expected\": \"Abnormal\"\n  }\n]",
      "updatedAt": "2026-10-13T14:20:00Z",
      "confirmedAt": "2026-10-13T14:20:00Z",
      "confirmedBy": "Trần Quốc Bảo (Quản trị Doanh nghiệp - ABC Fashion)"
    }
  },
  {
    "id": "tenant-fastretail",
    "code": "FR-2026",
    "name": "FastRetail Mart",
    "projectIds": [
      "proj-market"
    ],
    "deploymentStaffId": "usr-deployment",
    "plan": "Subscription",
    "specification": {
      "stage": "intake",
      "businessModel": "Chuỗi bán lẻ hàng tiêu dùng nhanh & Thanh toán đa kênh",
      "deploymentScopeNote": "1 workspace = 1 phạm vi triển khai chính (Giám sát giao dịch bán lẻ) + 1 bộ cấu hình phát hiện.",
      "representativeName": "Phạm Thị Minh Châu",
      "representativeRole": "Trưởng phòng Kiểm soát Nội bộ",
      "representativeEmail": "chau.pham@fastretail.vn",
      "smeAdminName": "Đỗ Hoàng Hải",
      "smeAdminEmail": "hai.do@fastretail.vn",
      "intakeReviewNote": "Doanh nghiệp đã gửi bản mô tả yêu cầu ban đầu và trích xuất CSV giao dịch. Cần đối chiếu thêm ngưỡng giá trị giao dịch cần cảnh báo theo ca làm việc.",
      "intakeDocuments": [
        {
          "id": "doc-fr-1",
          "name": "Phieu_yeu_cau_giam_sat_giao_dich_FastRetail.txt",
          "format": "TXT",
          "receivedAt": "20/10/2026 14:10",
          "summary": "Tài liệu mô tả bài toán phát hiện giao dịch thanh toán và điều chỉnh hóa đơn bất thường tại quầy.",
          "content": "DOANH NGHIỆP: FastRetail Mart (FR-2026)\nNGƯỜI LIÊN HỆ: Phạm Thị Minh Châu - Trưởng phòng Kiểm soát Nội bộ\nNỘI DUNG YÊU CẦU:\n- Theo dõi các giao dịch có giá trị thanh toán lớn bất thường so với mặt bằng hóa đơn bán lẻ.\n- Theo dõi các giao dịch phát sinh ngoài khung giờ hoạt động tiêu chuẩn của điểm bán."
        },
        {
          "id": "doc-fr-2",
          "name": "Trich_xuat_giao_dich_mau_FastRetail.csv",
          "format": "CSV",
          "receivedAt": "20/10/2026 14:15",
          "summary": "Dữ liệu giao dịch mẫu định dạng CSV gồm 3 dòng bản ghi đối soát.",
          "content": "transaction_reference,transaction_type,amount,currency,user_hash,payment_method\nFR-TX-001,payment,12500000,VND,cashier_01,QR_TRANSFER\nFR-TX-002,payment,320000,VND,cashier_02,CARD\nFR-TX-003,payment,9800000,VND,cashier_01,QR_TRANSFER"
        }
      ],
      "suggestedSupplementItems": [
        "Xác nhận ngưỡng số tiền hóa đơn cần cảnh báo tại chuỗi cửa hàng FastRetail",
        "Làm rõ danh sách giá trị của trường payment_method trong tệp CSV xuất từ hệ thống bán hàng"
      ],
      "supplementRequests": [],
      "conditionsList": [
        {
          "id": "cond-fr-1",
          "name": "Hóa đơn thanh toán vượt ngưỡng kiểm soát bán lẻ",
          "criteria": "amount >= 10000000",
          "scope": "Giao dịch thanh toán (payment) thuộc dự án proj-market"
        }
      ],
      "schema": [
        {
          "name": "amount",
          "type": "number",
          "required": true,
          "description": "Số tiền thanh toán trên hóa đơn (VND)"
        },
        {
          "name": "user_hash",
          "type": "string",
          "required": true,
          "description": "Mã định danh ẩn danh của tài khoản thực hiện giao dịch"
        },
        {
          "name": "payment_method",
          "type": "string",
          "required": false,
          "description": "Phương thức thanh toán ghi nhận trên hóa đơn"
        }
      ],
      "savedDraft": {
        "version": "v1.0",
        "requirements": "Phát hiện giao dịch thanh toán hóa đơn giá trị lớn bất thường tại hệ thống bán lẻ FastRetail Mart.",
        "conditionsList": [
          {
            "id": "cond-fr-1",
            "name": "Hóa đơn thanh toán vượt ngưỡng kiểm soát bán lẻ",
            "criteria": "amount >= 10000000",
            "scope": "Giao dịch thanh toán (payment) thuộc dự án proj-market"
          }
        ],
        "schema": [
          {
            "name": "amount",
            "type": "number",
            "required": true,
            "description": "Số tiền thanh toán trên hóa đơn (VND)"
          },
          {
            "name": "user_hash",
            "type": "string",
            "required": true,
            "description": "Mã định danh ẩn danh của tài khoản thực hiện giao dịch"
          },
          {
            "name": "payment_method",
            "type": "string",
            "required": false,
            "description": "Phương thức thanh toán ghi nhận trên hóa đơn"
          }
        ],
        "sampleJson": "[\n  {\n    \"id\": \"fr-sample-1\",\n    \"ref\": \"FR-TX-001\",\n    \"projectId\": \"proj-market\",\n    \"transactionType\": \"payment\",\n    \"fields\": {\n      \"amount\": 12500000,\n      \"user_hash\": \"cashier_01\",\n      \"payment_method\": \"QR_TRANSFER\"\n    },\n    \"expected\": \"Abnormal\"\n  }\n]",
        "updatedAt": "2026-10-20T15:00:00Z"
      },
      "feedbackHistory": [],
      "dataAndEvaluationClarified": false,
      "requirements": "Phát hiện giao dịch thanh toán hóa đơn giá trị lớn bất thường tại hệ thống bán lẻ FastRetail Mart.",
      "fields": "amount (number, bắt buộc), user_hash (string, bắt buộc), payment_method (string, tùy chọn)",
      "conditions": "Hóa đơn thanh toán vượt ngưỡng kiểm soát bán lẻ: amount >= 10000000",
      "sampleJson": "[\n  {\n    \"id\": \"fr-sample-1\",\n    \"ref\": \"FR-TX-001\",\n    \"projectId\": \"proj-market\",\n    \"transactionType\": \"payment\",\n    \"fields\": {\n      \"amount\": 12500000,\n      \"user_hash\": \"cashier_01\",\n      \"payment_method\": \"QR_TRANSFER\"\n    },\n    \"expected\": \"Abnormal\"\n  }\n]",
      "updatedAt": "2026-10-20T15:00:00Z"
    }
  },
  {
    "id": "tenant-greenmart",
    "code": "GM-2026",
    "name": "GreenMart",
    "projectIds": [],
    "deploymentStaffId": "usr-deployment",
    "plan": "Free",
    "specification": {
      "stage": "waiting_confirmation",
      "businessModel": "Sàn phân phối thực phẩm sạch & Đặt hàng định kỳ",
      "deploymentScopeNote": "1 workspace = 1 phạm vi triển khai chính (Đơn đặt hàng trực tuyến GreenMart) + 1 bộ cấu hình phát hiện.",
      "representativeName": "Vũ Đình Khôi",
      "representativeRole": "Giám đốc Điều hành",
      "representativeEmail": "khoi.vu@greenmart.vn",
      "smeAdminName": "Vũ Đình Khôi",
      "smeAdminEmail": "khoi.vu@greenmart.vn",
      "intakeReviewNote": "Đã làm rõ 2 điều kiện phát hiện và gửi bản dự thảo đặc tả v1.0 cho đại diện GreenMart xem xét.",
      "intakeDocuments": [
        {
          "id": "doc-gm-1",
          "name": "Thong_tin_dat_hang_GreenMart.txt",
          "format": "TXT",
          "receivedAt": "18/10/2026 11:00",
          "summary": "Mô tả đặc thù đơn hàng thực phẩm tươi sống và giới hạn giá trị đơn hàng khách lẻ.",
          "content": "DOANH NGHIỆP: GreenMart (GM-2026)\nGÓI DỊCH VỤ: Free (Kiểm tra bằng bộ quy tắc)\nYÊU CẦU:\n- Cảnh báo đơn đặt hàng khách lẻ vượt quá 8.000.000 VND để nhân viên gọi xác nhận trước khi xuất kho.\n- Cảnh báo đơn hàng sử dụng mã giảm giá có tỷ lệ chiết khấu vượt ngưỡng 50%."
        }
      ],
      "suggestedSupplementItems": [
        "Cung cấp danh mục mã chương trình khuyến mãi áp dụng trong quý hiện tại"
      ],
      "supplementRequests": [],
      "conditionsList": [
        {
          "id": "cond-gm-1",
          "name": "Đơn hàng thực phẩm tươi sống vượt hạn mức khách lẻ",
          "criteria": "amount > 8000000",
          "scope": "Giao dịch thanh toán đơn hàng trực tuyến (payment) của GreenMart"
        },
        {
          "id": "cond-gm-2",
          "name": "Tỷ lệ chiết khấu trên đơn hàng cao bất thường",
          "criteria": "discount_percent > 50",
          "scope": "Giao dịch thanh toán có áp dụng mã khuyến mãi"
        }
      ],
      "schema": [
        {
          "name": "amount",
          "type": "number",
          "required": true,
          "description": "Giá trị thanh toán của đơn hàng (VND)"
        },
        {
          "name": "user_hash",
          "type": "string",
          "required": true,
          "description": "Mã định danh ẩn danh người đặt hàng"
        },
        {
          "name": "discount_percent",
          "type": "number",
          "required": false,
          "description": "Phần trăm chiết khấu áp dụng trên đơn hàng (0 - 100)"
        }
      ],
      "savedDraft": {
        "version": "v1.0",
        "requirements": "Kiểm tra đơn đặt hàng thực phẩm vượt hạn mức khách lẻ và chiết khấu bất thường cho GreenMart.",
        "conditionsList": [
          {
            "id": "cond-gm-1",
            "name": "Đơn hàng thực phẩm tươi sống vượt hạn mức khách lẻ",
            "criteria": "amount > 8000000",
            "scope": "Giao dịch thanh toán đơn hàng trực tuyến (payment) của GreenMart"
          },
          {
            "id": "cond-gm-2",
            "name": "Tỷ lệ chiết khấu trên đơn hàng cao bất thường",
            "criteria": "discount_percent > 50",
            "scope": "Giao dịch thanh toán có áp dụng mã khuyến mãi"
          }
        ],
        "schema": [
          {
            "name": "amount",
            "type": "number",
            "required": true,
            "description": "Giá trị thanh toán của đơn hàng (VND)"
          },
          {
            "name": "user_hash",
            "type": "string",
            "required": true,
            "description": "Mã định danh ẩn danh người đặt hàng"
          },
          {
            "name": "discount_percent",
            "type": "number",
            "required": false,
            "description": "Phần trăm chiết khấu áp dụng trên đơn hàng (0 - 100)"
          }
        ],
        "sampleJson": "[]",
        "updatedAt": "2026-10-19T09:30:00Z",
        "sentAt": "2026-10-19T10:00:00Z",
        "sentBy": "Nguyễn Minh Hà"
      },
      "sentSnapshot": {
        "version": "v1.0",
        "requirements": "Kiểm tra đơn đặt hàng thực phẩm vượt hạn mức khách lẻ và chiết khấu bất thường cho GreenMart.",
        "conditionsList": [
          {
            "id": "cond-gm-1",
            "name": "Đơn hàng thực phẩm tươi sống vượt hạn mức khách lẻ",
            "criteria": "amount > 8000000",
            "scope": "Giao dịch thanh toán đơn hàng trực tuyến (payment) của GreenMart"
          },
          {
            "id": "cond-gm-2",
            "name": "Tỷ lệ chiết khấu trên đơn hàng cao bất thường",
            "criteria": "discount_percent > 50",
            "scope": "Giao dịch thanh toán có áp dụng mã khuyến mãi"
          }
        ],
        "schema": [
          {
            "name": "amount",
            "type": "number",
            "required": true,
            "description": "Giá trị thanh toán của đơn hàng (VND)"
          },
          {
            "name": "user_hash",
            "type": "string",
            "required": true,
            "description": "Mã định danh ẩn danh người đặt hàng"
          },
          {
            "name": "discount_percent",
            "type": "number",
            "required": false,
            "description": "Phần trăm chiết khấu áp dụng trên đơn hàng (0 - 100)"
          }
        ],
        "sampleJson": "[]",
        "updatedAt": "2026-10-19T09:30:00Z",
        "sentAt": "2026-10-19T10:00:00Z",
        "sentBy": "Nguyễn Minh Hà"
      },
      "sentHistory": [
        {
          "version": "v1.0",
          "requirements": "Kiểm tra đơn đặt hàng thực phẩm vượt hạn mức khách lẻ và chiết khấu bất thường cho GreenMart.",
          "conditionsList": [
            {
              "id": "cond-gm-1",
              "name": "Đơn hàng thực phẩm tươi sống vượt hạn mức khách lẻ",
              "criteria": "amount > 8000000",
              "scope": "Giao dịch thanh toán đơn hàng trực tuyến (payment) của GreenMart"
            },
            {
              "id": "cond-gm-2",
              "name": "Tỷ lệ chiết khấu trên đơn hàng cao bất thường",
              "criteria": "discount_percent > 50",
              "scope": "Giao dịch thanh toán có áp dụng mã khuyến mãi"
            }
          ],
          "schema": [
            {
              "name": "amount",
              "type": "number",
              "required": true,
              "description": "Giá trị thanh toán của đơn hàng (VND)"
            },
            {
              "name": "user_hash",
              "type": "string",
              "required": true,
              "description": "Mã định danh ẩn danh người đặt hàng"
            },
            {
              "name": "discount_percent",
              "type": "number",
              "required": false,
              "description": "Phần trăm chiết khấu áp dụng trên đơn hàng (0 - 100)"
            }
          ],
          "sampleJson": "[]",
          "updatedAt": "2026-10-19T09:30:00Z",
          "sentAt": "2026-10-19T10:00:00Z",
          "sentBy": "Nguyễn Minh Hà"
        }
      ],
      "feedbackHistory": [],
      "dataAndEvaluationClarified": true,
      "dataClarifiedAt": "2026-10-19T09:45:00Z",
      "dataClarifiedBy": "Nguyễn Minh Hà",
      "requirements": "Kiểm tra đơn đặt hàng thực phẩm vượt hạn mức khách lẻ và chiết khấu bất thường cho GreenMart.",
      "fields": "amount (number, bắt buộc), user_hash (string, bắt buộc), discount_percent (number, tùy chọn)",
      "conditions": "1. Đơn hàng thực phẩm tươi sống vượt hạn mức khách lẻ: amount > 8000000\n2. Tỷ lệ chiết khấu trên đơn hàng cao bất thường: discount_percent > 50",
      "sampleJson": "[]",
      "updatedAt": "2026-10-19T10:00:00Z"
    }
  },
  {
    "id": "tenant-techpay",
    "code": "TP-2026",
    "name": "TechPay FinTech",
    "projectIds": [
      "proj-wallet",
      "proj-checkout"
    ],
    "deploymentStaffId": "usr-deployment-2",
    "plan": "Subscription",
    "specification": {
      "stage": "clarifying",
      "businessModel": "Ví điện tử & Cổng thanh toán trực tuyến",
      "deploymentScopeNote": "1 workspace = 1 phạm vi triển khai chính (Ví điện tử & Cổng thanh toán TechPay) + 1 bộ cấu hình phát hiện.",
      "representativeName": "Lê Minh Quân",
      "representativeRole": "Trưởng bộ phận Quản trị Rủi ro Thanh toán",
      "representativeEmail": "quan.le@techpay.vn",
      "smeAdminName": "Lê Minh Quân",
      "smeAdminEmail": "quan.le@techpay.vn",
      "intakeReviewNote": "Đang làm rõ danh mục trường dữ liệu cho giao dịch nạp/rút ví và thanh toán qua cổng.",
      "intakeDocuments": [
        {
          "id": "doc-tp-1",
          "name": "Dac_ta_luong_giao_dich_TechPay.txt",
          "format": "TXT",
          "receivedAt": "15/10/2026 08:45",
          "summary": "Tài liệu mô tả các loại giao dịch ví điện tử và cổng thanh toán.",
          "content": "DOANH NGHIỆP: TechPay FinTech (TP-2026)\nPHẠM VI: Dự án Ví điện tử (proj-wallet) và Cổng thanh toán (proj-checkout).\nYÊU CẦU: Phát hiện giao dịch rút tiền hoặc chuyển khoản vượt ngưỡng 50.000.000 VND/lần."
        }
      ],
      "suggestedSupplementItems": [
        "Xác nhận danh sách mã quốc gia kết nối hợp lệ đối với cổng thanh toán"
      ],
      "supplementRequests": [],
      "conditionsList": [
        {
          "id": "cond-tp-1",
          "name": "Giao dịch ví vượt hạn mức đơn lẻ",
          "criteria": "amount > 50000000",
          "scope": "Giao dịch thanh toán và rút ví trên proj-wallet, proj-checkout"
        }
      ],
      "schema": [
        {
          "name": "amount",
          "type": "number",
          "required": true,
          "description": "Số tiền giao dịch (VND)"
        },
        {
          "name": "user_hash",
          "type": "string",
          "required": true,
          "description": "Mã định danh ẩn danh chủ ví"
        }
      ],
      "savedDraft": {
        "version": "v1.0",
        "requirements": "Giám sát giao dịch ví điện tử và cổng thanh toán giá trị lớn cho TechPay FinTech.",
        "conditionsList": [
          {
            "id": "cond-tp-1",
            "name": "Giao dịch ví vượt hạn mức đơn lẻ",
            "criteria": "amount > 50000000",
            "scope": "Giao dịch thanh toán và rút ví trên proj-wallet, proj-checkout"
          }
        ],
        "schema": [
          {
            "name": "amount",
            "type": "number",
            "required": true,
            "description": "Số tiền giao dịch (VND)"
          },
          {
            "name": "user_hash",
            "type": "string",
            "required": true,
            "description": "Mã định danh ẩn danh chủ ví"
          }
        ],
        "sampleJson": "[]",
        "updatedAt": "2026-10-16T11:00:00Z"
      },
      "feedbackHistory": [],
      "dataAndEvaluationClarified": false,
      "requirements": "Giám sát giao dịch ví điện tử và cổng thanh toán giá trị lớn cho TechPay FinTech.",
      "fields": "amount (number, bắt buộc), user_hash (string, bắt buộc)",
      "conditions": "Giao dịch ví vượt hạn mức đơn lẻ: amount > 50000000",
      "sampleJson": "[]",
      "updatedAt": "2026-10-16T11:00:00Z"
    }
  },
  {
    "id": "tenant-edulearn",
    "code": "EL-2026",
    "name": "EduLearn VN",
    "projectIds": [
      "proj-edtech"
    ],
    "deploymentStaffId": "usr-deployment-2",
    "plan": "Subscription",
    "specification": {
      "stage": "waiting_reconfirmation",
      "businessModel": "Nền tảng khóa học trực tuyến & Thanh toán học phí",
      "deploymentScopeNote": "1 workspace = 1 phạm vi triển khai chính (Cổng học phí EduLearn) + 1 bộ cấu hình phát hiện.",
      "representativeName": "Hoàng Thu Trang",
      "representativeRole": "Quản lý Vận hành Học vụ",
      "representativeEmail": "trang.hoang@edulearn.vn",
      "smeAdminName": "Hoàng Thu Trang",
      "smeAdminEmail": "trang.hoang@edulearn.vn",
      "intakeReviewNote": "Đã cập nhật bản đặc tả v1.2 theo phản hồi của EduLearn về ngưỡng hoàn học phí và đang chờ doanh nghiệp xác nhận lại.",
      "intakeDocuments": [
        {
          "id": "doc-el-1",
          "name": "Quy_dinh_thanh_toan_hoc_phi_EduLearn.txt",
          "format": "TXT",
          "receivedAt": "11/10/2026 10:00",
          "summary": "Quy định thanh toán và hoàn học phí khóa học trực tuyến.",
          "content": "DOANH NGHIỆP: EduLearn VN (EL-2026)\nYÊU CẦU: Kiểm soát giao dịch hoàn học phí vượt 10.000.000 VND và giao dịch mua khóa học lặp bất thường."
        }
      ],
      "suggestedSupplementItems": [],
      "supplementRequests": [],
      "conditionsList": [
        {
          "id": "cond-el-1",
          "name": "Yêu cầu hoàn học phí giá trị cao",
          "criteria": "amount > 10000000",
          "scope": "Giao dịch hoàn học phí (refund) thuộc dự án proj-edtech"
        }
      ],
      "schema": [
        {
          "name": "amount",
          "type": "number",
          "required": true,
          "description": "Số tiền học phí / hoàn phí (VND)"
        },
        {
          "name": "user_hash",
          "type": "string",
          "required": true,
          "description": "Mã định danh ẩn danh học viên"
        },
        {
          "name": "course_pack",
          "type": "string",
          "required": false,
          "description": "Mã gói khóa học đăng ký"
        }
      ],
      "savedDraft": {
        "version": "v1.2",
        "requirements": "Giám sát giao dịch mua khóa học và hoàn học phí bất thường trên nền tảng EduLearn VN.",
        "conditionsList": [
          {
            "id": "cond-el-1",
            "name": "Yêu cầu hoàn học phí giá trị cao",
            "criteria": "amount > 10000000",
            "scope": "Giao dịch hoàn học phí (refund) thuộc dự án proj-edtech"
          }
        ],
        "schema": [
          {
            "name": "amount",
            "type": "number",
            "required": true,
            "description": "Số tiền học phí / hoàn phí (VND)"
          },
          {
            "name": "user_hash",
            "type": "string",
            "required": true,
            "description": "Mã định danh ẩn danh học viên"
          },
          {
            "name": "course_pack",
            "type": "string",
            "required": false,
            "description": "Mã gói khóa học đăng ký"
          }
        ],
        "sampleJson": "[]",
        "updatedAt": "2026-10-21T16:00:00Z",
        "sentAt": "2026-10-21T16:10:00Z",
        "sentBy": "Phạm Quốc Anh",
        "revisionSummary": "Điều chỉnh ngưỡng hoàn học phí từ 8.000.000 VND lên 10.000.000 VND và bổ sung trường course_pack theo phản hồi của EduLearn VN."
      },
      "sentSnapshot": {
        "version": "v1.2",
        "requirements": "Giám sát giao dịch mua khóa học và hoàn học phí bất thường trên nền tảng EduLearn VN.",
        "conditionsList": [
          {
            "id": "cond-el-1",
            "name": "Yêu cầu hoàn học phí giá trị cao",
            "criteria": "amount > 10000000",
            "scope": "Giao dịch hoàn học phí (refund) thuộc dự án proj-edtech"
          }
        ],
        "schema": [
          {
            "name": "amount",
            "type": "number",
            "required": true,
            "description": "Số tiền học phí / hoàn phí (VND)"
          },
          {
            "name": "user_hash",
            "type": "string",
            "required": true,
            "description": "Mã định danh ẩn danh học viên"
          },
          {
            "name": "course_pack",
            "type": "string",
            "required": false,
            "description": "Mã gói khóa học đăng ký"
          }
        ],
        "sampleJson": "[]",
        "updatedAt": "2026-10-21T16:00:00Z",
        "sentAt": "2026-10-21T16:10:00Z",
        "sentBy": "Phạm Quốc Anh",
        "revisionSummary": "Điều chỉnh ngưỡng hoàn học phí từ 8.000.000 VND lên 10.000.000 VND và bổ sung trường course_pack theo phản hồi của EduLearn VN."
      },
      "feedbackHistory": [
        {
          "id": "fb-el-1",
          "versionTarget": "v1.1",
          "receivedAt": "21/10/2026 14:30",
          "channel": "Email",
          "contactPerson": "Hoàng Thu Trang",
          "content": "Đề nghị nâng ngưỡng cảnh báo hoàn học phí lên 10.000.000 VND vì gói khóa học combo năm hiện có mức học phí 9.500.000 VND."
        }
      ],
      "dataAndEvaluationClarified": true,
      "dataClarifiedAt": "2026-10-21T16:05:00Z",
      "dataClarifiedBy": "Phạm Quốc Anh",
      "requirements": "Giám sát giao dịch mua khóa học và hoàn học phí bất thường trên nền tảng EduLearn VN.",
      "fields": "amount (number, bắt buộc), user_hash (string, bắt buộc), course_pack (string, tùy chọn)",
      "conditions": "Yêu cầu hoàn học phí giá trị cao: amount > 10000000",
      "sampleJson": "[]",
      "updatedAt": "2026-10-21T16:10:00Z"
    }
  }
],
  fraudGuardRules: [
  {
    "id": "rule-cod-001",
    "name": "High Transaction Amount",
    "description": "Cảnh báo khi giá trị đơn hàng COD vượt ngưỡng rủi ro cho phép (trên 10,000,000 VND).",
    "category": "amount",
    "version": "v1.0",
    "status": "Published",
    "conditionGroup": {
      "type": "group",
      "id": "g-cod-1",
      "logic": "AND",
      "children": [
        {
          "type": "condition",
          "id": "c-cod-1a",
          "field": "amount",
          "operator": ">",
          "value": 10000000
        },
        {
          "type": "condition",
          "id": "c-cod-1b",
          "field": "channel",
          "operator": "==",
          "value": "COD"
        }
      ]
    },
    "enabled": true,
    "appliesTo": {
      "transactionTypes": [
        "payment"
      ],
      "projects": [
        "*"
      ]
    },
    "createdAt": "2026-09-01T08:00:00Z",
    "updatedAt": "2026-10-01T10:00:00Z",
    "publishedAt": "2026-10-01T10:00:00Z"
  },
  {
    "id": "rule-cod-002",
    "name": "New Device",
    "description": "Phát hiện đơn hàng được thực hiện từ thiết bị phần cứng chưa từng ghi nhận trong lịch sử tài khoản.",
    "category": "device",
    "version": "v1.2",
    "status": "Published",
    "conditionGroup": {
      "type": "group",
      "id": "g-cod-2",
      "logic": "AND",
      "children": [
        {
          "type": "condition",
          "id": "c-cod-2a",
          "field": "device.is_new",
          "operator": "==",
          "value": true
        }
      ]
    },
    "enabled": true,
    "appliesTo": {
      "transactionTypes": [
        "*"
      ],
      "projects": [
        "*"
      ]
    },
    "createdAt": "2026-09-05T08:00:00Z",
    "updatedAt": "2026-10-01T11:00:00Z",
    "publishedAt": "2026-10-01T11:00:00Z"
  },
  {
    "id": "rule-cod-003",
    "name": "4 Failed Transactions in 24 Hours",
    "description": "Phát hiện tài khoản hoặc IP phát sinh trên 3 lần thanh toán/đặt hàng thất bại trong vòng 24 giờ qua.",
    "category": "velocity",
    "version": "v2.0",
    "status": "Published",
    "conditionGroup": {
      "type": "group",
      "id": "g-cod-3",
      "logic": "OR",
      "children": [
        {
          "type": "condition",
          "id": "c-cod-3a",
          "field": "velocity.failed_tx.24h",
          "operator": ">=",
          "value": 4
        }
      ]
    },
    "enabled": true,
    "appliesTo": {
      "transactionTypes": [
        "*"
      ],
      "projects": [
        "*"
      ]
    },
    "createdAt": "2026-09-10T08:00:00Z",
    "updatedAt": "2026-10-01T11:30:00Z",
    "publishedAt": "2026-10-01T11:30:00Z"
  },
  {
    "id": "rule-cod-004",
    "name": "Address Reuse",
    "description": "Địa chỉ giao hàng COD đã được sử dụng bởi nhiều tài khoản hoặc số điện thoại khác nhau trong 48 giờ.",
    "category": "identity",
    "version": "v1.1",
    "status": "Published",
    "conditionGroup": {
      "type": "group",
      "id": "g-cod-4",
      "logic": "AND",
      "children": [
        {
          "type": "condition",
          "id": "c-cod-4a",
          "field": "identity.address_reuse_count",
          "operator": ">",
          "value": 2
        }
      ]
    },
    "enabled": true,
    "appliesTo": {
      "transactionTypes": [
        "payment"
      ],
      "projects": [
        "*"
      ]
    },
    "createdAt": "2026-09-12T08:00:00Z",
    "updatedAt": "2026-10-01T12:00:00Z",
    "publishedAt": "2026-10-01T12:00:00Z"
  },
  {
    "id": "rule-001",
    "name": "Velocity Check",
    "description": "Phát hiện số lượng giao dịch bất thường trong khoảng thời gian ngắn từ cùng một entity.",
    "category": "velocity",
    "version": "v1.0",
    "status": "Published",
    "conditionGroup": {
      "type": "group",
      "id": "g1",
      "logic": "OR",
      "children": [
        {
          "type": "condition",
          "id": "c1a",
          "field": "velocity.tx_count.1h",
          "operator": ">",
          "value": 10
        },
        {
          "type": "condition",
          "id": "c1b",
          "field": "velocity.tx_count.24h",
          "operator": ">",
          "value": 50
        }
      ]
    },
    "enabled": true,
    "appliesTo": {
      "transactionTypes": [
        "*"
      ],
      "projects": [
        "*"
      ]
    },
    "createdAt": "2026-06-01T08:00:00Z",
    "updatedAt": "2026-09-10T14:30:00Z",
    "publishedAt": "2026-09-10T14:30:00Z"
  },
  {
    "id": "rule-002",
    "name": "Amount Threshold",
    "description": "Cảnh báo khi giá trị giao dịch vượt ngưỡng cho phép theo loại giao dịch và project.",
    "category": "amount",
    "version": "v2.1",
    "status": "Published",
    "conditionGroup": {
      "type": "group",
      "id": "g2",
      "logic": "AND",
      "children": [
        {
          "type": "condition",
          "id": "c2a",
          "field": "amount",
          "operator": ">",
          "value": 20000000
        },
        {
          "type": "condition",
          "id": "c2b",
          "field": "currency",
          "operator": "==",
          "value": "VND"
        }
      ]
    },
    "enabled": true,
    "appliesTo": {
      "transactionTypes": [
        "payment",
        "transfer"
      ],
      "projects": [
        "*"
      ]
    },
    "createdAt": "2026-06-01T08:00:00Z",
    "updatedAt": "2026-09-05T10:00:00Z",
    "publishedAt": "2026-09-05T10:00:00Z"
  },
  {
    "id": "rule-003",
    "name": "Geo Anomaly",
    "description": "Phát hiện giao dịch từ vị trí địa lý bất thường so with lịch sử hoạt động của entity.",
    "category": "geo",
    "version": "v1.3",
    "status": "Published",
    "conditionGroup": {
      "type": "group",
      "id": "g3",
      "logic": "AND",
      "children": [
        {
          "type": "condition",
          "id": "c3a",
          "field": "geo.distance_km",
          "operator": ">",
          "value": 500
        },
        {
          "type": "condition",
          "id": "c3b",
          "field": "time_since_last_tx_min",
          "operator": "<",
          "value": 120
        }
      ]
    },
    "enabled": true,
    "appliesTo": {
      "transactionTypes": [
        "*"
      ],
      "projects": [
        "*"
      ]
    },
    "createdAt": "2026-06-15T09:00:00Z",
    "updatedAt": "2026-08-20T16:45:00Z",
    "publishedAt": "2026-08-20T16:45:00Z"
  },
  {
    "id": "rule-004",
    "name": "Device Fingerprint",
    "description": "Kiểm tra thiết bị chưa từng được sử dụng hoặc nằm trong danh sách đen.",
    "category": "device",
    "version": "v1.0",
    "status": "Published",
    "conditionGroup": {
      "type": "group",
      "id": "g4",
      "logic": "OR",
      "children": [
        {
          "type": "condition",
          "id": "c4a",
          "field": "device.is_new",
          "operator": "==",
          "value": true
        },
        {
          "type": "condition",
          "id": "c4b",
          "field": "device.is_blacklisted",
          "operator": "==",
          "value": true
        }
      ]
    },
    "enabled": true,
    "appliesTo": {
      "transactionTypes": [
        "*"
      ],
      "projects": [
        "*"
      ]
    },
    "createdAt": "2026-07-01T10:00:00Z",
    "updatedAt": "2026-09-12T08:00:00Z",
    "publishedAt": "2026-09-12T08:00:00Z"
  },
  {
    "id": "rule-test-draft",
    "name": "Cross-border Rapid Withdrawal (Draft)",
    "description": "Rule thử nghiệm trong Sandbox: Rút tiền xuyên biên giới dưới 10 phút sau khi nạp tiền.",
    "category": "behavior",
    "version": "v0.1",
    "status": "Testing",
    "conditionGroup": {
      "type": "group",
      "id": "g-draft",
      "logic": "AND",
      "children": [
        {
          "type": "condition",
          "id": "c-d1",
          "field": "time_since_deposit_min",
          "operator": "<",
          "value": 10
        },
        {
          "type": "condition",
          "id": "c-d2",
          "field": "geo.is_cross_border",
          "operator": "==",
          "value": true
        }
      ]
    },
    "enabled": false,
    "appliesTo": {
      "transactionTypes": [
        "withdrawal"
      ],
      "projects": [
        "*"
      ]
    },
    "createdAt": "2026-10-02T10:00:00Z",
    "updatedAt": "2026-10-02T10:00:00Z"
  },
  {
    "id": "rule-custom-001",
    "name": "EdTech Excessive Refund Attempt",
    "description": "Quy tắc tùy biến riêng cho EdTech Platform: Cảnh báo khi tài khoản gửi yêu cầu hoàn tiền khóa học trên 2 lần trong 48 giờ.",
    "category": "custom",
    "version": "v1.0",
    "status": "Published",
    "conditionGroup": {
      "type": "group",
      "id": "g-custom-1",
      "logic": "AND",
      "children": [
        {
          "type": "condition",
          "id": "c-c1a",
          "field": "velocity.tx_count.24h",
          "operator": ">",
          "value": 2
        },
        {
          "type": "condition",
          "id": "c-c1b",
          "field": "currency",
          "operator": "==",
          "value": "VND"
        }
      ]
    },
    "enabled": true,
    "appliesTo": {
      "transactionTypes": [
        "refund"
      ],
      "projects": [
        "proj-edtech"
      ]
    },
    "createdAt": "2026-09-15T08:00:00Z",
    "updatedAt": "2026-10-01T09:00:00Z",
    "publishedAt": "2026-10-01T09:00:00Z"
  },
  {
    "id": "rule-custom-002",
    "name": "High-Value COD New Account",
    "description": "Quy tắc tùy biến riêng cho ABC Fashion: Đơn hàng COD thời trang cao cấp trên 15,000,000 VND từ tài khoản mới tạo dưới 7 ngày.",
    "category": "custom",
    "version": "v1.2",
    "status": "Published",
    "conditionGroup": {
      "type": "group",
      "id": "g-custom-2",
      "logic": "AND",
      "children": [
        {
          "type": "condition",
          "id": "c-c2a",
          "field": "amount",
          "operator": ">",
          "value": 15000000
        },
        {
          "type": "condition",
          "id": "c-c2b",
          "field": "entity.age_days",
          "operator": "<",
          "value": 7
        }
      ]
    },
    "enabled": true,
    "appliesTo": {
      "transactionTypes": [
        "payment"
      ],
      "projects": [
        "proj-abc-cod"
      ]
    },
    "createdAt": "2026-09-18T10:00:00Z",
    "updatedAt": "2026-10-02T14:30:00Z",
    "publishedAt": "2026-10-02T14:30:00Z"
  }
],
  fraudGuardTransactions: [
  {
    "id": "tx-fg-1023",
    "transactionReference": "TX-83912",
    "projectId": "proj-abc-cod",
    "projectName": "ABC Fashion - COD",
    "transactionType": "payment",
    "channel": "COD",
    "deviceId": "DEV_A291",
    "entityReference": "USER_39AA",
    "amount": 12500000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "confidence": 0.91,
    "scoringSource": "AI",
    "triggeredRules": [
      "High Transaction Amount",
      "New Device",
      "4 Failed Transactions in 24 Hours",
      "Address Reuse"
    ],
    "explanation": "Đơn COD giá trị cao (12.5 triệu) từ thiết bị mới DEV_A291. Phát hiện 4 lần giao dịch thất bại trong 24h và địa chỉ giao hàng trùng lặp với 3 tài khoản khác.",
    "alertId": "ALT-20261001-1023",
    "caseId": "CASE-FG-1023",
    "caseStatus": "Assigned",
    "assignedInvestigator": "Nguyễn Văn An",
    "assignedAt": "2026-10-01T15:00:00Z",
    "processedAt": "2026-10-01T14:32:00Z"
  },
  {
    "id": "tx-001",
    "transactionReference": "TXN-20260917-001",
    "projectId": "proj-checkout",
    "projectName": "Checkout Gateway",
    "transactionType": "payment",
    "entityReference": "ent-a1b2c3",
    "amount": 45000000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "confidence": 0.96,
    "scoringSource": "AI",
    "triggeredRules": [
      "velocity_check",
      "amount_threshold",
      "device_fingerprint"
    ],
    "explanation": "Abnormal surge in payment frequency with an unregistered device fingerprint and amount 5x above merchant baseline.",
    "alertId": "ALT-20260917-001",
    "processedAt": "2026-09-17T15:30:12Z"
  },
  {
    "id": "tx-002",
    "transactionReference": "TXN-20260917-002",
    "projectId": "proj-wallet",
    "projectName": "Mobile Wallet",
    "transactionType": "withdrawal",
    "entityReference": "ent-9f8a1c",
    "amount": 28000000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "scoringSource": "RULE_FALLBACK",
    "triggeredRules": [
      "velocity_check",
      "geo_anomaly",
      "unusual_hour"
    ],
    "explanation": "AI service timeout fallback. Triggered critical velocity and overseas geo anomaly rules during off-peak hours.",
    "alertId": "ALT-20260917-002",
    "processedAt": "2026-09-17T02:45:00Z"
  },
  {
    "id": "tx-003",
    "transactionReference": "TXN-20260917-003",
    "projectId": "proj-market",
    "projectName": "Marketplace",
    "transactionType": "refund",
    "entityReference": "ent-3b7c2d",
    "amount": 15400000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "confidence": 0.89,
    "scoringSource": "AI",
    "triggeredRules": [
      "amount_threshold",
      "dormant_account_reactivated"
    ],
    "explanation": "High-value refund requested immediately after dormant account reactivation from unfamiliar IP subnet.",
    "alertId": "ALT-20260917-003",
    "caseId": "CASE-2026-0893",
    "caseStatus": "Reported",
    "assignedInvestigator": "Nguyễn Văn An",
    "assignedAt": "2026-09-17T14:00:00Z",
    "investigationReport": {
      "finding": "Suspicious",
      "notes": "Tài khoản nhận hoàn tiền vừa đổi thông tin ngân hàng sang tài khoản ảo tại ngân hàng số.",
      "evidenceNotes": "IP truy cập từ VPN, yêu cầu hoàn tiền 15.4M VND trước khi hàng gửi lại kho.",
      "submittedAt": "2026-09-17T16:15:00Z",
      "submittedBy": "Nguyễn Văn An"
    },
    "processedAt": "2026-09-17T13:20:45Z"
  },
  {
    "id": "tx-004",
    "transactionReference": "TXN-20260917-004",
    "projectId": "proj-edtech",
    "projectName": "EdTech Platform",
    "transactionType": "subscription",
    "entityReference": "ent-7e4d8f",
    "amount": 2490000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "scoringSource": "RULE",
    "triggeredRules": [
      "amount_threshold",
      "suspicious_user_agent",
      "first_time_high_value"
    ],
    "explanation": "Đăng ký gói hội viên năm lần đầu với thiết bị lạ và thông tin thẻ quốc tế bất thường.",
    "alertId": "ALT-20260917-004",
    "processedAt": "2026-09-17T11:15:30Z"
  },
  {
    "id": "tx-005",
    "transactionReference": "TXN-20260917-005",
    "projectId": "proj-checkout",
    "projectName": "Checkout Gateway",
    "transactionType": "payment",
    "entityReference": "ent-2c9b4e",
    "amount": 3200000,
    "currency": "VND",
    "riskLevel": "Normal",
    "confidence": 0.74,
    "scoringSource": "AI",
    "triggeredRules": [
      "geo_anomaly"
    ],
    "explanation": "Transaction originated from foreign IP conflicting with customer profile historical location.",
    "alertId": "ALT-20260917-005",
    "caseId": "CASE-2026-0895",
    "caseStatus": "False Alarm",
    "assignedInvestigator": "Nguyễn Văn An",
    "assignedAt": "2026-09-17T09:30:00Z",
    "investigationReport": {
      "finding": "Legitimate",
      "notes": "Giao dịch thanh toán hợp lệ. Khách hàng đang công tác tại Singapore, đã xác minh thông tin chủ thẻ qua hotline ngân hàng.",
      "evidenceNotes": "Thẻ mang tên chính chủ, OTP SMS xác thực thành công.",
      "submittedAt": "2026-09-17T10:45:00Z",
      "submittedBy": "Nguyễn Văn An"
    },
    "processedAt": "2026-09-17T10:02:18Z"
  },
  {
    "id": "tx-006",
    "transactionReference": "TXN-20260917-006",
    "projectId": "proj-wallet",
    "projectName": "Mobile Wallet",
    "transactionType": "transfer",
    "entityReference": "ent-8d1a5b",
    "amount": 5000000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "scoringSource": "RULE",
    "triggeredRules": [
      "unusual_hour",
      "velocity_check"
    ],
    "explanation": "P2P transfer executed at 3:15 AM following consecutive failed PIN attempts.",
    "processedAt": "2026-09-17T03:15:10Z",
    "alertId": "ALT-DEMO-tx-006"
  },
  {
    "id": "tx-007",
    "transactionReference": "TXN-20260917-007",
    "projectId": "proj-market",
    "projectName": "Marketplace",
    "transactionType": "payment",
    "entityReference": "ent-5f6e3a",
    "amount": 850000,
    "currency": "VND",
    "riskLevel": "Normal",
    "confidence": 0.94,
    "scoringSource": "AI",
    "triggeredRules": [],
    "explanation": "Routine e-commerce purchase conforming to regular user behavioral pattern and recognized device.",
    "processedAt": "2026-09-17T07:12:00Z"
  },
  {
    "id": "tx-008",
    "transactionReference": "TXN-20260916-008",
    "projectId": "proj-edtech",
    "projectName": "EdTech Platform",
    "transactionType": "subscription",
    "entityReference": "ent-4a8c9e",
    "amount": 4990000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "confidence": 0.98,
    "scoringSource": "AI",
    "triggeredRules": [
      "amount_threshold",
      "geo_anomaly",
      "device_fingerprint"
    ],
    "explanation": "Phát hiện hành vi chia sẻ tài khoản gói học đồng thời trên nhiều địa chỉ IP và thiết bị lạ bất thường.",
    "alertId": "ALT-20260916-008",
    "caseId": "CASE-2026-0885",
    "caseStatus": "Confirmed Fraud",
    "assignedInvestigator": "Nguyễn Văn An",
    "assignedAt": "2026-09-16T18:00:00Z",
    "investigationReport": {
      "finding": "Suspicious",
      "notes": "Phát hiện đăng nhập tài khoản học viên từ 5 địa chỉ IP khác nhau trong cùng 1 giờ. Đã liên hệ học viên xác nhận bị lộ thông tin thẻ.",
      "evidenceNotes": "Đăng nhập IP nước ngoài, đổi email bảo mật ngay sau khi mua gói học.",
      "submittedAt": "2026-09-16T22:30:00Z",
      "submittedBy": "Nguyễn Văn An"
    },
    "processedAt": "2026-09-16T21:40:11Z"
  },
  {
    "id": "tx-009",
    "transactionReference": "TXN-20260916-009",
    "projectId": "proj-checkout",
    "projectName": "Checkout Gateway",
    "transactionType": "payment",
    "entityReference": "ent-6d2f1b",
    "amount": 24500000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "scoringSource": "RULE_FALLBACK",
    "triggeredRules": [
      "amount_threshold",
      "device_fingerprint"
    ],
    "explanation": "Primary AI pipeline latency exceeded 250ms threshold. Fallback rule matched blacklisted device fingerprint.",
    "alertId": "ALT-20260916-009",
    "processedAt": "2026-09-16T18:22:40Z"
  },
  {
    "id": "tx-010",
    "transactionReference": "TXN-20260916-010",
    "projectId": "proj-wallet",
    "projectName": "Mobile Wallet",
    "transactionType": "withdrawal",
    "entityReference": "ent-1e3c5d",
    "amount": 1200000,
    "currency": "VND",
    "riskLevel": "Normal",
    "scoringSource": "RULE",
    "triggeredRules": [],
    "explanation": "ATM cashout transaction within standard daily limit and verified biometric 2FA.",
    "processedAt": "2026-09-16T16:05:14Z"
  },
  {
    "id": "tx-011",
    "transactionReference": "TXN-20260916-011",
    "projectId": "proj-market",
    "projectName": "Marketplace",
    "transactionType": "refund",
    "entityReference": "ent-9c4a7e",
    "amount": 6200000,
    "currency": "VND",
    "riskLevel": "Normal",
    "confidence": 0.81,
    "scoringSource": "AI",
    "triggeredRules": [
      "velocity_check"
    ],
    "explanation": "Repeated refund requests within 10 minutes following disputed seller order delivery.",
    "alertId": "ALT-20260916-011",
    "caseId": "CASE-2026-0887",
    "caseStatus": "Resolved",
    "assignedInvestigator": "Nguyễn Văn An",
    "assignedAt": "2026-09-16T13:00:00Z",
    "investigationReport": {
      "finding": "Need More Info",
      "notes": "Người bán và người mua đã thỏa thuận nhận lại hàng và hủy khiếu nại hoàn tiền.",
      "evidenceNotes": "Biên bản hoàn trả hàng số RET-4491 kèm xác nhận hai bên.",
      "submittedAt": "2026-09-16T15:20:00Z",
      "submittedBy": "Nguyễn Văn An"
    },
    "processedAt": "2026-09-16T14:10:55Z"
  },
  {
    "id": "tx-012",
    "transactionReference": "TXN-20260915-012",
    "projectId": "proj-checkout",
    "projectName": "Checkout Gateway",
    "transactionType": "payment",
    "entityReference": "ent-7b1f3c",
    "amount": 450000,
    "currency": "VND",
    "riskLevel": "Normal",
    "confidence": 0.97,
    "scoringSource": "AI",
    "triggeredRules": [],
    "explanation": "Low value recurring subscription charge matching regular consumer billing history.",
    "processedAt": "2026-09-15T19:50:20Z"
  },
  {
    "id": "tx-013",
    "transactionReference": "TXN-20260915-013",
    "projectId": "proj-wallet",
    "projectName": "Mobile Wallet",
    "transactionType": "transfer",
    "entityReference": "ent-3a5d8b",
    "amount": 35000000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "confidence": 0.93,
    "scoringSource": "AI",
    "triggeredRules": [
      "velocity_check",
      "amount_threshold",
      "rapid_ip_change"
    ],
    "explanation": "Account takeover indicators: password reset followed immediately by multiple rapid maximum transfers to new beneficiaries.",
    "alertId": "ALT-20260915-013",
    "caseId": "CASE-2026-0870",
    "caseStatus": "Investigating",
    "assignedInvestigator": "Nguyễn Văn An",
    "assignedAt": "2026-09-15T18:00:00Z",
    "processedAt": "2026-09-15T17:35:08Z"
  },
  {
    "id": "tx-014",
    "transactionReference": "TXN-20260915-014",
    "projectId": "proj-edtech",
    "projectName": "EdTech Platform",
    "transactionType": "subscription",
    "entityReference": "ent-8f2c6a",
    "amount": 499000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "scoringSource": "RULE",
    "triggeredRules": [
      "device_fingerprint",
      "unusual_hour"
    ],
    "explanation": "Thanh toán gia hạn định kỳ gói học trực tuyến trong khung giờ bảo trì hệ thống.",
    "alertId": "ALT-20260915-014",
    "caseId": "CASE-2026-0871",
    "caseStatus": "Resolved",
    "assignedInvestigator": "Nguyễn Văn An",
    "assignedAt": "2026-09-15T08:00:00Z",
    "investigationReport": {
      "finding": "Legitimate",
      "notes": "Gia hạn tự động gói học định kỳ trong khung giờ bảo trì hệ thống. Xác minh nhật ký giao dịch không phát hiện bất thường.",
      "evidenceNotes": "Khách hàng xác nhận thanh toán gói học trực tuyến qua thẻ ghi nợ cá nhân.",
      "submittedAt": "2026-09-15T09:15:00Z",
      "submittedBy": "Nguyễn Văn An"
    },
    "processedAt": "2026-09-15T02:20:00Z"
  },
  {
    "id": "tx-015",
    "transactionReference": "TXN-20260914-015",
    "projectId": "proj-checkout",
    "projectName": "Checkout Gateway",
    "transactionType": "payment",
    "entityReference": "ent-2a8e4f",
    "amount": 72000000,
    "currency": "VND",
    "riskLevel": "Normal",
    "confidence": 0.85,
    "scoringSource": "AI",
    "triggeredRules": [
      "amount_threshold",
      "geo_anomaly"
    ],
    "explanation": "Cross-border payment on newly created merchant account exhibiting card-testing patterns.",
    "alertId": "ALT-20260914-015",
    "caseId": "CASE-2026-0865",
    "caseStatus": "Open",
    "processedAt": "2026-09-14T22:15:33Z"
  },
  {
    "id": "tx-016",
    "transactionReference": "TXN-20260914-016",
    "projectId": "proj-market",
    "projectName": "Marketplace",
    "transactionType": "payment",
    "entityReference": "ent-6c9d1e",
    "amount": 2100000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "scoringSource": "RULE_FALLBACK",
    "triggeredRules": [
      "unusual_hour"
    ],
    "explanation": "AI timeout triggered fallback evaluation. Off-peak hour rule matched; classified as abnormal.",
    "processedAt": "2026-09-14T03:40:12Z",
    "alertId": "ALT-DEMO-tx-016"
  },
  {
    "id": "tx-017",
    "transactionReference": "TXN-20260913-017",
    "projectId": "proj-wallet",
    "projectName": "Mobile Wallet",
    "transactionType": "withdrawal",
    "entityReference": "ent-5d7a2c",
    "amount": 9500000,
    "currency": "VND",
    "riskLevel": "Normal",
    "confidence": 0.76,
    "scoringSource": "AI",
    "triggeredRules": [
      "geo_anomaly",
      "velocity_check"
    ],
    "explanation": "Cash withdrawal attempt from ATM in unexpected province within 2 hours of home city transaction.",
    "alertId": "ALT-20260913-017",
    "caseId": "CASE-2026-0850",
    "caseStatus": "False Alarm",
    "processedAt": "2026-09-13T16:04:40Z"
  },
  {
    "id": "tx-018",
    "transactionReference": "TXN-20260912-018",
    "projectId": "proj-edtech",
    "projectName": "EdTech Platform",
    "transactionType": "subscription",
    "entityReference": "ent-1b4e9f",
    "amount": 299000,
    "currency": "VND",
    "riskLevel": "Normal",
    "confidence": 0.92,
    "scoringSource": "AI",
    "triggeredRules": [],
    "explanation": "Gia hạn gói hội viên định kỳ hàng tháng từ thiết bị và vị trí quen thuộc của học viên.",
    "processedAt": "2026-09-12T09:18:25Z"
  },
  {
    "id": "tx-019",
    "transactionReference": "TXN-20260905-019",
    "projectId": "proj-checkout",
    "projectName": "Checkout Gateway",
    "transactionType": "payment",
    "entityReference": "ent-4c7e2a",
    "amount": 31000000,
    "currency": "VND",
    "riskLevel": "Normal",
    "confidence": 0.82,
    "scoringSource": "AI",
    "triggeredRules": [
      "amount_threshold",
      "velocity_check"
    ],
    "explanation": "Multiple high-value payments within short window from new device.",
    "alertId": "ALT-20260905-019",
    "processedAt": "2026-09-05T14:20:00Z"
  },
  {
    "id": "tx-020",
    "transactionReference": "TXN-20260901-020",
    "projectId": "proj-wallet",
    "projectName": "Mobile Wallet",
    "transactionType": "transfer",
    "entityReference": "ent-9a3b1d",
    "amount": 7500000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "scoringSource": "RULE",
    "triggeredRules": [
      "unusual_hour"
    ],
    "processedAt": "2026-09-01T02:45:30Z",
    "alertId": "ALT-DEMO-tx-020"
  },
  {
    "id": "tx-021",
    "transactionReference": "TXN-20260828-021",
    "projectId": "proj-market",
    "projectName": "Marketplace",
    "transactionType": "refund",
    "entityReference": "ent-6d8f3c",
    "amount": 14200000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "scoringSource": "RULE_FALLBACK",
    "triggeredRules": [
      "velocity_check",
      "amount_threshold"
    ],
    "alertId": "ALT-20260828-021",
    "caseId": "CASE-2026-0720",
    "caseStatus": "Resolved",
    "processedAt": "2026-08-28T11:30:00Z"
  },
  {
    "id": "tx-022",
    "transactionReference": "TXN-20260822-022",
    "projectId": "proj-edtech",
    "projectName": "EdTech Platform",
    "transactionType": "subscription",
    "entityReference": "ent-2e5a8c",
    "amount": 3500000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "confidence": 0.91,
    "scoringSource": "AI",
    "triggeredRules": [
      "amount_threshold",
      "suspicious_user_agent"
    ],
    "explanation": "Trùng lặp thông tin thanh toán định kỳ với nhiều tài khoản học viên khác nhau trên cùng dải IP.",
    "alertId": "ALT-20260822-022",
    "caseId": "CASE-2026-0700",
    "caseStatus": "Confirmed Fraud",
    "processedAt": "2026-08-22T16:10:00Z"
  },
  {
    "id": "tx-023",
    "transactionReference": "TXN-20260815-023",
    "projectId": "proj-checkout",
    "projectName": "Checkout Gateway",
    "transactionType": "payment",
    "entityReference": "ent-7f1c4b",
    "amount": 1500000,
    "currency": "VND",
    "riskLevel": "Normal",
    "confidence": 0.95,
    "scoringSource": "AI",
    "triggeredRules": [],
    "explanation": "Regular subscription renewal from verified account.",
    "processedAt": "2026-08-15T09:00:00Z"
  },
  {
    "id": "tx-024",
    "transactionReference": "TXN-20260730-024",
    "projectId": "proj-wallet",
    "projectName": "Mobile Wallet",
    "transactionType": "withdrawal",
    "entityReference": "ent-3b9e7d",
    "amount": 42000000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "confidence": 0.87,
    "scoringSource": "AI",
    "triggeredRules": [
      "amount_threshold",
      "geo_anomaly",
      "rapid_ip_change"
    ],
    "explanation": "Large withdrawal from foreign ATM shortly after overseas login attempt.",
    "alertId": "ALT-20260730-024",
    "caseId": "CASE-2026-0650",
    "caseStatus": "False Alarm",
    "processedAt": "2026-07-30T20:15:00Z"
  },
  {
    "id": "tx-025",
    "transactionReference": "TXN-20260720-025",
    "projectId": "proj-market",
    "projectName": "Marketplace",
    "transactionType": "payment",
    "entityReference": "ent-8a2d6f",
    "amount": 950000,
    "currency": "VND",
    "riskLevel": "Normal",
    "scoringSource": "RULE",
    "triggeredRules": [],
    "explanation": "Đơn hàng thông thường có giá trị nhỏ, thỏa mãn mọi điều kiện an toàn của Rule Engine.",
    "processedAt": "2026-07-20T13:25:00Z"
  },
  {
    "id": "tx-026",
    "transactionReference": "TXN-20260705-026",
    "projectId": "proj-edtech",
    "projectName": "EdTech Platform",
    "transactionType": "subscription",
    "entityReference": "ent-5c1b9a",
    "amount": 2800000,
    "currency": "VND",
    "riskLevel": "Abnormal",
    "scoringSource": "RULE_FALLBACK",
    "triggeredRules": [
      "amount_threshold",
      "device_fingerprint",
      "first_time_high_value"
    ],
    "alertId": "ALT-20260705-026",
    "caseId": "CASE-2026-0580",
    "caseStatus": "Confirmed Fraud",
    "explanation": "Nhiều lần quẹt thẻ thất bại liên tiếp trước khi thanh toán gia hạn thành công từ fingerprint khả nghi.",
    "processedAt": "2026-07-05T08:40:00Z"
  }
],
};
