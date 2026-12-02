// Where an outing is in the flow and what the agent should do next (spec 4.2 / 4.4).
// Used by the server prompt (to keep the LLM on the current step) and by the tool gates.
import type { InfoKey, OutingStatus } from './types';

export const INFO_ORDER: InfoKey[] = ['destination', 'members', 'budget', 'dates'];
export const INFO_LABEL: Record<InfoKey, string> = {
  destination: 'đi đâu / chơi gì',
  members: 'mấy người',
  budget: 'ngân sách mỗi người',
  dates: 'ngày đi (hoặc khoảng ngày)',
};

export function missingInfo(confirmed: Partial<Record<InfoKey, boolean>> | undefined): InfoKey[] {
  return INFO_ORDER.filter((k) => !confirmed?.[k]);
}

/** One instruction for the current step, in the agent's language. */
export function stepGuide(status: OutingStatus, missing: InfoKey[], hasPollPlaces: boolean, nextPlanSlot?: 'transport' | 'hotel'): string {
  switch (status) {
    case 'draft':
    case 'inviting':
      if (missing.length) {
        return `BƯỚC 1 – HỎI THÔNG TIN. Còn thiếu: ${missing.map((k) => INFO_LABEL[k]).join(', ')}. ` +
          'Ghi lại những gì người dùng vừa nói bằng update_outing, rồi hỏi gọn phần còn thiếu trong 1 câu. ' +
          'CHƯA được tìm chỗ, chưa mở bình chọn, chưa nói tới đặt vé.';
      }
      if (nextPlanSlot === 'transport') {
        return 'BƯỚC 2 – CHỌN PHƯƠNG TIỆN. App đang hiện thẻ các lựa chọn đi lại đặt được trên MoMo (máy bay / xe khách / tàu hoả). Trả lời ngắn, có thể so sánh giá/thời gian giúp người dùng. Khi họ nói rõ chọn cái nào thì gọi choose_option (slot transport) với id trong outing.planOptions ("rẻ nhất" = pricePerPerson nhỏ nhất). Không dùng make_cheaper ở bước này. CHƯA nói tới khách sạn hay chỗ chơi.';
      }
      if (nextPlanSlot === 'hotel') {
        return 'BƯỚC 3 – CHỌN CHỖ Ở. Đã chọn phương tiện. App đang hiện thẻ khách sạn/homestay đặt được trên MoMo. Tư vấn ngắn theo ngân sách; khi người dùng chọn thì gọi choose_option (slot hotel) với id trong outing.planOptions. CHƯA tới chỗ đi chơi.';
      }
      return hasPollPlaces
        ? 'BƯỚC 4 – CHỌN CHỖ ĐI CHƠI. Đã xong phương tiện và chỗ ở. Đã đủ thông tin và đã có lựa chọn chỗ đi. Nhắc mời bạn bè (show_invite) và mở bình chọn giờ + chỗ (open_poll) khi người dùng muốn.'
        : 'BƯỚC 4 – CHỌN CHỖ ĐI CHƠI. Đã xong phương tiện và chỗ ở. Tự gợi ý chỗ, đừng hỏi người dùng muốn đi đâu cụ thể: nếu điểm đến không phải TP.HCM/Đà Lạt, gọi suggest_places (hoặc web_search) rồi set_poll_places ngay. Sau đó mời bạn bè (show_invite) và open_poll.';
    case 'voting':
      return 'BƯỚC 3 – BÌNH CHỌN. Cả nhóm đang vote giờ rảnh và chỗ đi. Dùng tally_votes; đủ 60% thì suggest_lock (người tạo kèo tự bấm chốt). Chưa lên lịch trình, chưa đặt vé.';
    case 'planned':
      return 'BƯỚC 5 – CHỌN SUẤT. Đã chốt và có lịch trình. Người tạo kèo chọn suất cho các mục "Đặt được trên MoMo" ở màn Đặt chỗ: chỉ chọn, CHƯA trả tiền (show_card book). Sau đó tạo Quỹ Nhóm để cả hội góp (show_card fund). Có thể make_cheaper nếu được nhờ.';
    case 'funding':
      return 'BƯỚC 6 – GÓP QUỸ. Cả nhóm góp Quỹ Nhóm; mục tiêu gồm tiền đặt chỗ đã chọn + chi tiêu trong chuyến. Khi quỹ đủ, người tạo kèo tự xác nhận thanh toán đặt chỗ bằng quỹ ở màn Đặt chỗ (bạn không thanh toán). Nhắc góp bằng send_reminders fund nếu cần.';
    case 'booked':
      return 'BƯỚC 7 – ĐÃ ĐẶT. Đặt chỗ đã thanh toán bằng quỹ. Chúc đi vui; tới ngày đi người tạo kèo bấm "Bắt đầu chuyến đi".';
    case 'ongoing':
      return 'BƯỚC 6 – ĐANG ĐI CHƠI. Ghi khoản chi phát sinh bằng add_expense.';
    case 'settling':
      return 'BƯỚC 6 – CHIA TIỀN. Dùng compute_split để trả lời ai trả ai; show_card split.';
    case 'done':
      return 'BƯỚC 7 – TỔNG KẾT. show_card recap. Có thể gợi ý lên kèo tiếp.';
    default:
      return 'Kèo đã huỷ.';
  }
}
