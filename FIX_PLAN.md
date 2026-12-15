# Kế hoạch Sửa lỗi & Cải thiện TaskLog (`FIX_PLAN.md`)

> Tài liệu tổng hợp từ kiểm thử thực tế toàn bộ giao diện trên bản deploy `https://website-quan-ly-cong-viec-mu.vercel.app` (ngày `16/12/2026`, ở các viewport `1440×900`, `1132×909`, `390×844`) và đối chiếu trực tiếp với mã nguồn trong `src/`.

---

## P0 — Lỗi logic nghiêm trọng & Vỡ bố cục (Ưu tiên xử lý ngay)

- [x] **1. Ẩn/thu gọn `TaskDetailPanel` khi chưa chọn task để giải phóng không gian làm việc**
  - **Vấn đề:** Ở [TaskDetailPanel.tsx](file:///d:/Dự%20án%20ma/src/components/TaskDetailPanel.tsx#L78-L86), khi `task === null` vẫn render `<aside className="w-88 shrink-0 ...">` (352px cố định). Cộng thêm [Sidebar.tsx](file:///d:/Dự%20án%20ma/src/components/Sidebar.tsx#L53) (`w-64`, 256px) và `max-w-4xl` ở [App.tsx](file:///d:/Dự%20án%20ma/src/App.tsx#L396-L398), tổng 608px bị chiếm cứng mọi lúc:
    - Ở `1132×909`, `Lịch tuần` bị bóp còn ~57px/cột, nút `+` tràn viền, tên task cắt còn 2–3 ký tự, mỗi ngày mọc thanh cuộn ngang.
    - Ở `1440×900`, tiêu đề và badge trong `Lịch tuần` vẫn bị ngắt dòng gượng (`Trung / bình`), deadline bị cắt cụt.
    - Ở `Thống kê` và `Cài đặt`, cột phải vẫn chiếm 1/3 màn hình và hiện thông báo sai ngữ cảnh `"Chọn một task ở danh sách bên trái..."`.
    - Ở `ProjectView`, thanh tìm kiếm + 2 bộ lọc rớt xuống 2 hàng.
  - **Hướng sửa:**
    - Chỉ render `TaskDetailPanel` khi `selectedTask !== null` (hoặc hiển thị dạng slide-over drawer trên màn hình nhỏ/trung bình).
    - Nới rộng container cho `WeekView` (ví dụ bỏ `max-w-4xl` khi `activeView.kind === 'week'` hoặc cho phép `max-w-6xl` / full width).
    - Trong [WeekView.tsx](file:///d:/Dự%20án%20ma/src/components/WeekView.tsx#L164-L190), thêm `min-w-0` cho khối tiêu đề ngày và `shrink-0` cho nút `+` để không tràn khỏi viền cột.

- [x] **2. Hỗ trợ responsive cho giao diện Mobile (`390×844`)**
  - **Vấn đề:** Ở [App.tsx](file:///d:/Dự%20án%20ma/src/App.tsx#L376) và [Sidebar.tsx](file:///d:/Dự%20án%20ma/src/components/Sidebar.tsx#L53), layout dùng `h-screen w-screen overflow-hidden flex` với `w-64 shrink-0` + `w-88 shrink-0` không có breakpoint responsive. Trên màn hình `390×844`, sidebar trái và panel phải ép `<main>` thành một dải hẹp, mất chữ và tràn ngang toàn trang.
  - **Hướng sửa:**
    - Dưới breakpoint `lg` (hoặc `md`), ẩn `Sidebar` vào drawer đóng/mở bằng nút menu trên header mobile.
    - Hiển thị `TaskDetailPanel` dạng overlay full-screen hoặc bottom sheet khi chọn task trên mobile/tablet.
    - Đảm bảo mọi bảng/form/thanh lọc co giãn theo 1 cột (`w-full`, không overflow ngang).

- [x] **3. Loại bỏ task & kế hoạch của dự án đã `Lưu trữ` khỏi mọi màn hình đang hoạt động**
  - **Vấn đề:** Trong [App.tsx](file:///d:/Dự%20án%20ma/src/App.tsx#L266-L359) và [#L456-L476](file:///d:/Dự%20án%20ma/src/App.tsx#L456-L476), chỉ `Sidebar` và `ProjectView` dùng `activeProjects`, còn `TodayView`, `WeekView`, `StatsView`, `TimeLogModal` và `TimePlanModal` lại nhận toàn bộ `allProjects` và `tasks`. Do đó khi bấm `Lưu trữ` dự án, dự án biến mất khỏi sidebar nhưng task và kế hoạch giờ của nó vẫn hiển thị và tính tổng giờ ở `Hôm nay` (cũng như `Lịch tuần`, dropdown chọn task).
  - **Hướng sửa:**
    - Tạo danh sách `activeProjectIds = new Set(activeProjects.map((p) => p.id))` và `activeTasks = tasks.filter((t) => activeProjectIds.has(t.projectId))` (và lọc `timePlans` tương ứng theo `activeTasks` ở `TodayView`, `WeekView`, `TimeLogModal`, `TimePlanModal`).
    - Xác định rõ chính sách cho `StatsView`: mặc định lọc hoặc giữ lịch sử theo dự án đã lưu trữ kèm nhãn `(Đã lưu trữ)` nếu muốn xem lại công sức quá khứ.

- [x] **4. Sửa lệch số tổng `Kế hoạch: Xh` trên header `TodayView` khi task đã `DONE`**
  - **Vấn đề:** Ở [TodayView.tsx](file:///d:/Dự%20án%20ma/src/components/TodayView.tsx#L86-L99), danh sách `todayPlannedByTask` bỏ qua task có `status === 'DONE'`, nhưng dòng [TodayView.tsx#L113](file:///d:/Dự%20án%20ma/src/components/TodayView.tsx#L113) (`plannedHoursToday`) lại cộng tất cả `todayPlans` kể cả task đã `DONE`. Kết quả: header báo `Kế hoạch: 3h` trong khi danh sách `Kế hoạch hôm nay` chỉ hiện 1 thẻ `2h`.
  - **Hướng sửa:** Thống nhất một nguồn dữ liệu:
    - Hoặc giữ các thẻ kế hoạch của task `DONE` trong `Kế hoạch hôm nay` với trạng thái hoàn thành (gạch ngang/mờ nhẹ, ẩn nút sửa) để tổng giờ khớp `100%` với tổng ngày.
    - Hoặc nếu ẩn task `DONE` khỏi danh sách thì tính `plannedHoursToday` theo đúng danh sách task đang hiển thị (hoặc hiển thị tách `Còn lại / Tổng kế hoạch`).

- [x] **5. Sửa bộ lọc khoảng thời gian ở bảng `Ước lượng so với Thực tế theo task` và auto-scroll biểu đồ tháng trong `StatsView`**
  - **Vấn đề:**
    - Ở [StatsView.tsx](file:///d:/Dự%20án%20ma/src/components/StatsView.tsx#L105-L118), phần `Ước lượng so với Thực tế theo task` tính `all time` và không lọc theo `rangeMode` (`Hôm nay` / `Tuần này` / `Tháng này`). Khi chọn `Hôm nay`, task có hạn tháng sau (`2027-01-15`, `0h / 2h`) vẫn hiển thị.
    - Ở chế độ `Tháng này`, biểu đồ ngày `01`–`31` mặc định cuộn ở đầu tháng (`01`–`14`), đẩy ngày hiện tại ra ngoài khung nhìn.
  - **Hướng sửa:**
    - Lọc `trackedTasks` theo kỳ đang chọn (chỉ gồm các task có `TimeLog`, `TimePlan` hoặc `dueDate` nằm trong `[startStr, endStr]`, đồng thời phân biệt rõ giờ thực tế trong kỳ và tổng lũy kế).
    - Tự động cuộn vùng biểu đồ ngày ở chế độ `Tháng này` đến quanh ngày hiện tại (`scrollIntoView`).

---

## P1 — Lỗi UX & Bất hợp lý trong nghiệp vụ lập kế hoạch

- [x] **6. Xử lý khi 1 task có nhiều `TimePlan` trong cùng một ngày ở `TodayView`**
  - **Vấn đề:** Ở [TodayView.tsx](file:///d:/Dự%20án%20ma/src/components/TodayView.tsx#L82-L99), nhiều kế hoạch trong ngày của cùng 1 task được gộp lại thành 1 thẻ và chỉ giữ tham chiếu `firstPlan`. Khi bấm nút `Sửa kế hoạch giờ`, modal chỉ mở được kế hoạch đầu tiên — kế hoạch thứ 2 hoàn toàn không sửa được từ màn hình `Hôm nay`.
  - **Hướng sửa:** Hiển thị từng block kế hoạch riêng (nhất quán với `WeekView`), hoặc mở danh sách các block trong ngày khi bấm chỉnh sửa/mở rộng thẻ gộp.

- [x] **7. Xử lý trùng task khi bỏ đánh dấu hoàn thành (`DONE` → `TODO`) task lặp lại & phân biệt tên trùng trong dropdown**
  - **Vấn đề:**
    - Ở [App.tsx](file:///d:/Dự%20án%20ma/src/App.tsx#L203-L205) và [recurrence.ts](file:///d:/Dự%20án%20ma/src/utils/recurrence.ts#L97-L143), khi tick `DONE` một task lặp, hệ thống sinh ngay task kỳ sau và chuyển các `TimePlan` tương lai sang task mới. Nếu người dùng lỡ bấm nhầm rồi bỏ tick (`DONE` → `TODO`), task kỳ sau không được dọn lại hoặc cảnh báo, tạo ra 2 task `TODO` trùng hệt tên nhau.
    - Trong dropdown `Task *` ở [TimeLogModal.tsx](file:///d:/Dự%20án%20ma/src/components/TimeLogModal.tsx) và [TimePlanModal.tsx](file:///d:/Dự%20án%20ma/src/components/TimePlanModal.tsx), các task chỉ hiển thị `[Tên dự án] Tên task`, không có `dueDate` nên khi trùng tên không thể phân biệt.
  - **Hướng sửa:**
    - Khi chuyển ngược `DONE` → `TODO/DOING` trên task thuộc `recurrenceGroupId`: kiểm tra xem đã có task kỳ sau ở trạng thái `TODO` chưa phát sinh `timeLogs` hay chưa để hỏi/tự động gộp lại (chuyển lại `timePlans` về task cũ).
    - Thêm `Hạn: DD/MM/YYYY` vào label `<option>` của select `Task *` trong `TimeLogModal` và `TimePlanModal`.

- [x] **8. Giới hạn phạm vi `Deadline gần nhất` trong `TodayView`**
  - **Vấn đề:** Ở [TodayView.tsx](file:///d:/Dự%20án%20ma/src/components/TodayView.tsx#L123-L130), điều kiện lọc `Boolean(t.dueDate) || t.priority === 'URGENT' || t.priority === 'HIGH'` đưa cả các task còn hạn trên 30 ngày vào mục `Deadline gần nhất`.
  - **Hướng sửa:** Giới hạn mặc định chỉ hiện task có `dueDate` trong vòng `7 ngày` tới (hoặc cho người dùng chọn ngưỡng `3 / 7 / 14 ngày`), cộng thêm tách nhóm ưu tiên cao chưa có deadline nếu cần.

- [x] **9. Hỗ trợ sửa / xóa hàng loạt cho chuỗi `TimePlan` lặp lại**
  - **Vấn đề:** Hiện đã có [RecurringScopeModal.tsx](file:///d:/Dự%20án%20ma/src/components/RecurringScopeModal.tsx) cho `Task` lặp lại, nhưng [TimePlanModal.tsx](file:///d:/Dự%20án%20ma/src/components/TimePlanModal.tsx#L228-L236) khi tạo kế hoạch lặp (`Lặp trong ngày / tuần / tháng`) chỉ tạo các bản ghi `TimePlan` rời rạc không có `seriesId` / `recurrenceGroupId`. Muốn sửa giờ hoặc hủy 17 ngày đã lên kế hoạch phải bấm từng dòng một.
  - **Hướng sửa:** Bổ sung `seriesId?: string` vào `TimePlan` trong [models.ts](file:///d:/Dự%20án%20ma/src/types/models.ts) và tái sử dụng `RecurringScopeModal` khi sửa/xóa `TimePlan` thuộc cùng chuỗi (*Chỉ lần này* / *Từ ngày này trở đi* / *Toàn bộ chuỗi*).

- [x] **10. Thống nhất xác nhận hành động phá hủy & thêm `Hoàn tác` (Undo)**
  - **Vấn đề:**
    - [ProjectView.tsx](file:///d:/Dự%20án%20ma/src/components/ProjectView.tsx#L84), [TaskDetailPanel.tsx](file:///d:/Dự%20án%20ma/src/components/TaskDetailPanel.tsx#L126), [TaskModal.tsx](file:///d:/Dự%20án%20ma/src/components/TaskModal.tsx#L199), [SettingsView.tsx](file:///d:/Dự%20án%20ma/src/components/SettingsView.tsx#L67) dùng `window.confirm()` mặc định của trình duyệt.
    - Ngược lại, `Lưu trữ` dự án ([ProjectView.tsx#L78-L81](file:///d:/Dự%20án%20ma/src/components/ProjectView.tsx#L78-L81)), xóa nhật ký giờ / kế hoạch giờ ([TaskDetailPanel.tsx#L179-L185](file:///d:/Dự%20án%20ma/src/components/TaskDetailPanel.tsx#L179-L185)) và xóa link ([LinkManager.tsx#L49-L51](file:///d:/Dự%20án%20ma/src/components/LinkManager.tsx#L49-L51)) xóa thẳng không xác nhận và không có nút hoàn tác.
  - **Hướng sửa:**
    - Tạo `ConfirmModal` thống nhất giao diện với `Modal.tsx` cho các thao tác nặng (xóa dự án, xóa task, ghi đè backup).
    - Thêm toast notification kèm nút `Hoàn tác` (5 giây) khi xóa nhật ký giờ, kế hoạch giờ, link hoặc lưu trữ dự án.

- [x] **11. Sửa triệt để lỗi phím tắt `/` chèn ký tự `/` vào ô tìm kiếm & lỗi validation bị đơ/ẩn**
  - **Vấn đề:**
    - Trên bản deploy thực tế, nhấn phím `/` ở trang Dự án focus vào ô `Tìm task... (phím /)` nhưng vẫn chèn ký tự `/` vào đầu chuỗi tìm kiếm (thành `"/lặp lại"`). Cần kiểm tra lại [App.tsx](file:///d:/Dự%20án%20ma/src/App.tsx#L185-L190) (thử lắng nghe ở pha `capture` và/hoặc bọc `requestAnimationFrame(() => searchInputRef.current?.focus())` sau `e.preventDefault()`, đồng thời đảm bảo bản build Vercel khớp mã nguồn mới nhất).
    - Ở [TaskModal.tsx](file:///d:/Dự%20án%20ma/src/components/TaskModal.tsx), [TimeLogModal.tsx](file:///d:/Dự%20án%20ma/src/components/TimeLogModal.tsx), [TimePlanModal.tsx](file:///d:/Dự%20án%20ma/src/components/TimePlanModal.tsx), [ProjectModal.tsx](file:///d:/Dự%20án%20ma/src/components/ProjectModal.tsx) và [LinkManager.tsx](file:///d:/Dự%20án%20ma/src/components/LinkManager.tsx#L72-L90): các field chưa xóa `error` trong `onChange`, đồng thời `min`/`max`/`type="url"` của HTML5 chặn submit trước khi React `onSubmit` chạy nên vừa hiện tooltip tiếng Anh của trình duyệt vừa giữ nguyên banner lỗi cũ (ví dụ `"Tên task không được để trống."` hoặc `"Vui lòng nhập tên hiển thị cho link."` vẫn còn dù đã sửa input).
  - **Hướng sửa:**
    - Thêm `noValidate` lên các `<form>` đang tự quản lý thông báo lỗi tiếng Việt và kiểm tra đầy đủ trong hàm validate (số âm, ngày quá khứ/tương lai, URL sai định dạng).
    - Xóa `error` ngay khi người dùng thay đổi giá trị của bất kỳ input nào trong form.

---

## P2 — Tinh chỉnh UI, Copywriting, Định dạng & Accessibility

- [x] **12. Chống tràn ngang tiêu đề/link dài trong `TaskDetailPanel`**
  - **Vấn đề:** Ở [TaskDetailPanel.tsx](file:///d:/Dự%20án%20ma/src/components/TaskDetailPanel.tsx#L200), `<h2 className="font-semibold ... leading-snug">{task.title}</h2>` thiếu `break-words` (`overflow-wrap: anywhere`), nên chuỗi dài không khoảng trắng làm tràn ngang panel chi tiết và sinh thanh cuộn ngang.
  - **Hướng sửa:** Thêm `break-words [overflow-wrap:anywhere]` cho tiêu đề task, mô tả và danh sách link trong `TaskDetailPanel.tsx` và `LinkManager.tsx`.

- [x] **13. Sửa các lỗi ngắt dòng, badge và căn chỉnh nhỏ**
  - [ProjectView.tsx](file:///d:/Dự%20án%20ma/src/components/ProjectView.tsx#L126): thêm `shrink-0 whitespace-nowrap` cho badge `Môn học` / `Dự án` (tránh ngắt thành `"Dự / án"`).
  - [TodayView.tsx](file:///d:/Dự%20án%20ma/src/components/TodayView.tsx#L136): giữ tiêu đề `Hôm nay — DD/MM/YYYY` không bị bẻ dòng gượng ép; sửa bố cục thẻ trong `Kế hoạch hôm nay` để tên dự án dài không bị ép thành 3 dòng hẹp.
  - [ProjectModal.tsx](file:///d:/Dự%20án%20ma/src/components/ProjectModal.tsx#L124): đổi danh sách 8 chấm màu từ `flex-wrap` (7 chấm hàng 1 + 1 chấm lẻ hàng 2) sang `grid grid-cols-4 gap-2` hoặc `grid-cols-8` cân đối.
  - [TaskDetailPanel.tsx](file:///d:/Dự%20án%20ma/src/components/TaskDetailPanel.tsx#L252-L258): bỏ badge `Quá hạn` tĩnh vì ngay cạnh đó `<CountdownBadge />` đã hiển thị `Quá hạn HH:MM:SS` (tránh lặp 2 badge đỏ cạnh nhau).
  - [Sidebar.tsx](file:///d:/Dự%20án%20ma/src/components/Sidebar.tsx#L131-L145): thêm `title={project.name}` vào nút dự án để xem tên đầy đủ khi bị `truncate`.

- [x] **14. Gỡ toàn bộ mã nội bộ / kỹ thuật khỏi giao diện người dùng**
  - [SettingsView.tsx#L94](file:///d:/Dự%20án%20ma/src/components/SettingsView.tsx#L94): `"Đồng bộ đám mây Supabase (F12)"` → `"Đồng bộ đám mây Supabase"`.
  - [SettingsView.tsx#L152](file:///d:/Dự%20án%20ma/src/components/SettingsView.tsx#L152): `"Sao lưu & Khôi phục dữ liệu (F9)"` → `"Sao lưu & Khôi phục dữ liệu"`.
  - [TaskModal.tsx#L141](file:///d:/Dự%20án%20ma/src/components/TaskModal.tsx#L141): bỏ `" (BR-02)"`.
  - [TimePlanModal.tsx#L192](file:///d:/Dự%20án%20ma/src/components/TimePlanModal.tsx#L192), [TimeLogModal.tsx#L105](file:///d:/Dự%20án%20ma/src/components/TimeLogModal.tsx#L105), [TaskDetailPanel.tsx#L297](file:///d:/Dự%20án%20ma/src/components/TaskDetailPanel.tsx#L297): bỏ `" (BR-03)"`.

- [x] **15. Thống nhất định dạng ngày giờ & bổ sung Accessibility (a11y)**
  - Tạo helper format ngày chung (ví dụ `DD/MM/YYYY` hoặc `DD/MM/YYYY HH:mm` 24h) để đồng bộ giữa `TodayView` (`16/12/2026`), `TaskCard` / `TaskDetailPanel` (`2026-12-16`) và `WeekView` (`16/12`).
  - Trong [Modal.tsx](file:///d:/Dự%20án%20ma/src/components/Modal.tsx#L36-L51): thêm `role="dialog"`, `aria-modal="true"`, `aria-labelledby` trỏ tới `<h2>` tiêu đề modal, và `aria-label="Đóng"` cho nút `<X />`.
  - Kiểm tra `ProjectModal.tsx` / các form modal khác để gắn `htmlFor` + `id` nối `<label>` với `<input>/<select>/<textarea>` đúng chuẩn.

---

## P3 — Nâng cấp tính năng lập kế hoạch (Roadmap cho người dùng chăm chỉ)

- [ ] **16. Mục `Backlog / Chưa xếp lịch` cho task không có deadline**
  - Task không có `dueDate` và không có `TimePlan` hiện bị ẩn khỏi `Hôm nay` và `Lịch tuần`, dễ bị quên. Thêm mục thu gọn hoặc tab `Chưa xếp lịch` ở `Hôm nay` / cạnh `Lịch tuần`.
- [ ] **17. Sắp xếp (Sort) & thu gọn task `Hoàn thành` trong `ProjectView`**
  - Bổ sung dropdown sắp xếp (*Hạn chót gần nhất*, *Ưu tiên cao nhất*, *Ít giờ còn lại nhất*, *Mới tạo*) và tách nhóm `Đã hoàn thành` có thể thu gọn.
- [ ] **18. Kéo-thả dời kế hoạch trên `WeekView` & Time-blocking theo khung giờ**
  - Cho phép kéo thẻ `TimePlan` giữa các cột ngày trong `Lịch tuần` để dời ngày nhanh thay vì phải mở modal.
  - Bổ sung tùy chọn khung giờ bắt đầu/kết thúc (`19:00 – 20:30`) bên cạnh số giờ ước tính.
- [ ] **19. Subtask / Checklist con trong từng task**
  - Cho phép chia đầu việc lớn thành các bước nhỏ có checkbox tiến độ ngay trong `TaskDetailPanel`.
- [ ] **20. Timer / Pomodoro tích hợp**
  - Nút bấm bắt đầu/dừng đếm giờ trên thẻ `Kế hoạch hôm nay` và trong `TaskDetailPanel`, khi dừng tự động tạo bản ghi `TimeLog`.
- [ ] **21. Cảnh báo mềm quá tải ngày (Soft Overbooking Warning)**
  - Cho phép cấu hình giới hạn giờ làm việc/học tập thực tế mỗi ngày (mặc định ví dụ `8h` hoặc `10h`) trong `Cài đặt` để hiện cảnh báo vàng khi lập kế hoạch vượt ngưỡng khả thi (bên cạnh giới hạn cứng `24h`).

---

## Checklist kiểm thử lại sau khi hoàn tất P0–P2

- [x] Kiểm tra desktop `1440×900` và `1132×909`: `Hôm nay`, `Lịch tuần` (7 cột đủ rộng, không tràn `+`, không cuộn ngang từng cột), `Thống kê` (cả 3 tab lọc khớp danh sách task), `Dự án`, `Cài đặt`.
- [x] Kiểm tra mobile `390×844`: sidebar thu gọn thành drawer, không tràn ngang, mở/đóng chi tiết task mượt.
- [x] Kiểm tra luồng nghiệp vụ: lưu trữ dự án → kiểm tra `Hôm nay`/`Lịch tuần`; hoàn thành task có kế hoạch → kiểm tra tổng giờ header `Hôm nay`; bỏ tick task lặp → kiểm tra không nhân đôi vô lý; nhấn `/` trong trang Dự án → không dính ký tự `/` trong ô tìm kiếm; sửa form sai rồi sửa lại → thông báo lỗi cũ tự biến mất.
