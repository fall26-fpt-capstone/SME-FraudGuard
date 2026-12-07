package com.fraudguard.integration.email.template;

import static java.util.Map.entry;

import org.springframework.core.io.ClassPathResource;
import org.springframework.web.util.HtmlUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import java.util.regex.*;

/** Shared HTML layout for every FraudGuard email; message data is escaped in one pass. */
public final class FraudGuardMailTemplate {
    private FraudGuardMailTemplate() {}

    public static String setup(String loginName, String link) throws IOException {
        return render(
                Map.ofEntries(
                        entry("title", "Thiết lập tài khoản FraudGuard"),
                        entry(
                                "preheader",
                                "Tài khoản FraudGuard của bạn đã sẵn sàng để thiết lập mật khẩu."
                                        + " Liên kết có hiệu lực trong 24 giờ."),
                        entry("category", "THIẾT LẬP TÀI KHOẢN"),
                        entry("eyebrow", "CHÀO MỪNG BẠN ĐẾN VỚI FRAUDGUARD"),
                        entry("heading", "Thiết lập mật khẩu\nđể bắt đầu."),
                        entry(
                                "message",
                                "Xin chào,\n"
                                    + "Quản trị viên đã tạo tài khoản FraudGuard cho bạn. Hãy thiết"
                                    + " lập mật khẩu riêng để đăng nhập và sử dụng tài khoản."),
                        entry("detailLabel", "Tên đăng nhập của bạn"),
                        entry("detailValue", loginName),
                        entry("actionLabel", "Thiết lập mật khẩu"),
                        entry("actionUrl", link),
                        entry("actionNote", "Có hiệu lực trong 24 giờ · Chỉ sử dụng một lần"),
                        entry(
                                "securityNote",
                                "Không chia sẻ liên kết này với người khác. Yêu cầu gửi lại sẽ vô"
                                    + " hiệu liên kết cũ. Nếu bạn không mong đợi tài khoản này, vui"
                                    + " lòng liên hệ quản trị viên doanh nghiệp."),
                        entry(
                                "footer",
                                "Email thiết lập tài khoản được gửi từ hệ thống FraudGuard.")));
    }

    public static String passwordRecovery(String loginName, String link, boolean reset)
            throws IOException {
        return render(
                Map.ofEntries(
                        entry(
                                "title",
                                reset
                                        ? "FraudGuard - Đặt lại mật khẩu"
                                        : "FraudGuard - Mật khẩu đã được thay đổi"),
                        entry(
                                "preheader",
                                reset
                                        ? "Liên kết đặt lại mật khẩu có hiệu lực trong 30 phút."
                                        : "Các phiên đăng nhập cũ đã được thu hồi."),
                        entry("category", "BẢO MẬT TÀI KHOẢN"),
                        entry("eyebrow", "THÔNG TIN TỪ FRAUDGUARD"),
                        entry(
                                "heading",
                                reset ? "Đặt lại mật khẩu của bạn." : "Mật khẩu đã được thay đổi."),
                        entry(
                                "message",
                                reset
                                        ? "Xin chào,\n"
                                              + "Chúng tôi đã nhận được yêu cầu đặt lại mật khẩu"
                                              + " tài khoản FraudGuard của bạn. Hãy mở liên kết bên"
                                              + " dưới để chọn mật khẩu mới."
                                        : "Xin chào,\n"
                                              + "Mật khẩu tài khoản FraudGuard của bạn đã được thay"
                                              + " đổi. Các phiên đăng nhập cũ đã được thu hồi. Bạn"
                                              + " cần đăng nhập lại bằng mật khẩu mới."),
                        entry("detailLabel", "Tên đăng nhập của bạn"),
                        entry("detailValue", loginName),
                        entry("actionLabel", reset ? "Đặt lại mật khẩu" : "Mở FraudGuard"),
                        entry("actionUrl", link),
                        entry(
                                "actionNote",
                                reset
                                        ? "Có hiệu lực trong 30 phút · Chỉ sử dụng một lần"
                                        : "Không chia sẻ mật khẩu của bạn với người khác."),
                        entry(
                                "securityNote",
                                reset
                                        ? "Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email"
                                              + " này. Mật khẩu hiện tại của bạn vẫn được giữ"
                                              + " nguyên. Không chia sẻ liên kết này."
                                        : "Nếu bạn không thực hiện thay đổi này, hãy liên hệ quản"
                                              + " trị viên ngay để bảo vệ tài khoản."),
                        entry(
                                "footer",
                                "Email bảo mật tài khoản được gửi từ hệ thống FraudGuard.")));
    }

    public static String business(String kind, UUID id, String portal) throws IOException {
        return render(
                Map.ofEntries(
                        entry("title", businessSubject(kind)),
                        entry(
                                "preheader",
                                businessLabel(kind) + ". Đăng nhập FraudGuard để xem chi tiết."),
                        entry(
                                "category",
                                isInvestigation(kind) ? "CẬP NHẬT ĐIỀU TRA" : "THÔNG BÁO HỆ THỐNG"),
                        entry("eyebrow", "CẬP NHẬT TỪ FRAUDGUARD"),
                        entry(
                                "heading",
                                isInvestigation(kind)
                                        ? businessLabel(kind)
                                        : "Bạn có thông báo mới."),
                        entry("message", businessMessage(kind)),
                        entry("detailLabel", businessLabel(kind)),
                        entry("detailValue", id.toString()),
                        entry("detailColor", businessColor(kind)),
                        entry("actionLabel", "Mở FraudGuard"),
                        entry("actionUrl", portal),
                        entry("actionNote", "Bạn cần đăng nhập để xem nội dung thông báo."),
                        entry(
                                "securityNote",
                                "Email này không chứa dữ liệu giao dịch hoặc nội dung điều tra."
                                    + " Không chia sẻ thông tin đăng nhập của bạn với người khác."),
                        entry("footer", "Email thông báo được gửi từ hệ thống FraudGuard.")));
    }

    private static String businessColor(String kind) {
        return switch (kind) {
            case "ALERT_CREATED", "ADDITIONAL_WORK_REQUESTED" -> "#b42318";
            case "INVESTIGATOR_ASSIGNED", "SELF_INVESTIGATION_STARTED" -> "#175cd3";
            case "REPORT_SUBMITTED" -> "#93370d";
            case "FINDINGS_SAVED", "CASE_CLOSED" -> "#067647";
            default -> "#626d7d";
        };
    }

    public static String businessLabel(String kind) {
        return switch (kind) {
            case "ALERT_CREATED" -> "Phát hiện giao dịch bất thường";
            case "INVESTIGATOR_ASSIGNED" -> "Bạn được phân công điều tra";
            case "SELF_INVESTIGATION_STARTED" -> "Đã bắt đầu điều tra";
            case "FINDINGS_SAVED" -> "Đã lưu ghi nhận điều tra";
            case "REPORT_SUBMITTED" -> "Báo cáo điều tra đang chờ duyệt";
            case "ADDITIONAL_WORK_REQUESTED" -> "Cần bổ sung thông tin điều tra";
            case "CASE_CLOSED" -> "Đã hoàn tất hồ sơ điều tra";
            default -> "Có cập nhật mới dành cho bạn";
        };
    }

    public static String businessSubject(String kind) {
        return "FraudGuard - " + (isInvestigation(kind) ? businessLabel(kind) : "Thông báo mới");
    }

    public static String businessMessage(String kind) {
        String message =
                switch (kind) {
                    case "INVESTIGATOR_ASSIGNED" ->
                            "Bạn vừa được phân công phụ trách một hồ sơ điều tra. Hãy đăng nhập"
                                    + " FraudGuard để kiểm tra phân công hiện tại và xem hồ sơ được"
                                    + " phép truy cập.";
                    case "SELF_INVESTIGATION_STARTED" ->
                            "Bạn đã bắt đầu tự điều tra một hồ sơ trên FraudGuard. Hãy tiếp tục ghi"
                                    + " nhận kết quả và chuẩn bị báo cáo trong ứng dụng.";
                    case "FINDINGS_SAVED" ->
                            "Ghi nhận điều tra của bạn đã được lưu trong hồ sơ trên FraudGuard."
                                + " Việc lưu ghi nhận chưa phải là nộp báo cáo; bạn có thể tiếp tục"
                                + " làm việc trong ứng dụng.";
                    case "REPORT_SUBMITTED" ->
                            "Có báo cáo điều tra đã được nộp trên FraudGuard và đang chờ bạn xem"
                                + " xét. Hãy đăng nhập để đọc báo cáo, duyệt hoặc yêu cầu bổ sung."
                                + " Email này không chứa hoặc đính kèm báo cáo.";
                    case "ADDITIONAL_WORK_REQUESTED" ->
                            "Hồ sơ bạn phụ trách đã được yêu cầu điều tra bổ sung. Hãy đăng nhập"
                                + " FraudGuard để đọc yêu cầu, cập nhật kết quả và nộp lại báo cáo"
                                + " trong ứng dụng.";
                    case "CASE_CLOSED" ->
                            "Một hồ sơ điều tra bạn phụ trách đã được duyệt và đóng trên"
                                + " FraudGuard. Hãy đăng nhập để xem kết luận chính thức và lịch sử"
                                + " xử lý trong phạm vi được phân quyền.";
                    default ->
                            "Có cập nhật dành cho bạn trên FraudGuard. Hãy đăng nhập để xem chi"
                                    + " tiết và thực hiện các thao tác được phân quyền.";
                };
        return "Xin chào,\n" + message;
    }

    private static boolean isInvestigation(String kind) {
        return switch (kind) {
            case "INVESTIGATOR_ASSIGNED",
                            "SELF_INVESTIGATION_STARTED",
                            "FINDINGS_SAVED",
                            "REPORT_SUBMITTED",
                            "ADDITIONAL_WORK_REQUESTED",
                            "CASE_CLOSED" ->
                    true;
            default -> false;
        };
    }

    public static String smtpCheck(String portal) throws IOException {
        return render(
                Map.ofEntries(
                        entry("title", "FraudGuard - Kiểm tra kết nối SMTP"),
                        entry("preheader", "Email kiểm tra kết nối SMTP từ backend FraudGuard."),
                        entry("category", "KIỂM TRA KẾT NỐI"),
                        entry("eyebrow", "EMAIL KIỂM TRA FRAUDGUARD"),
                        entry("heading", "Kiểm tra gửi email."),
                        entry(
                                "message",
                                "Đây là email kiểm tra kết nối SMTP. Nhà cung cấp đã tiếp nhận yêu"
                                    + " cầu gửi nếu bài kiểm tra thành công; điều đó không xác nhận"
                                    + " thư đã đến hộp thư."),
                        entry("detailLabel", "Mục đích"),
                        entry("detailValue", "Kiểm tra SMTP tới chính địa chỉ gửi"),
                        entry("actionLabel", "Mở FraudGuard"),
                        entry("actionUrl", portal),
                        entry(
                                "actionNote",
                                "Không cần thực hiện thao tác nào để hoàn tất bài kiểm tra."),
                        entry(
                                "securityNote",
                                "Email này không chứa mật khẩu, token hoặc liên kết kích hoạt tài"
                                        + " khoản."),
                        entry("footer", "Email kiểm tra được gửi từ hệ thống FraudGuard.")));
    }

    private static String render(Map<String, String> values) throws IOException {
        String template =
                new ClassPathResource("templates/email/fraudguard.html")
                        .getContentAsString(StandardCharsets.UTF_8);
        Matcher matcher = Pattern.compile("\\{\\{([A-Za-z]+)\\}\\}").matcher(template);
        StringBuilder result = new StringBuilder();
        while (matcher.find()) {
            String value =
                    matcher.group(1).equals("detailColor")
                            ? values.getOrDefault("detailColor", "#626d7d")
                            : values.get(matcher.group(1));
            if (value == null) throw new IllegalStateException("Missing email template field");
            // A single pass prevents placeholder-like user text from becoming template syntax.
            matcher.appendReplacement(
                    result,
                    Matcher.quoteReplacement(
                            HtmlUtils.htmlEscape(value, "UTF-8").replace("\n", "<br>")));
        }
        matcher.appendTail(result);
        return result.toString();
    }
}
