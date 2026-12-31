# Hyphio Starter Theme

Bắt đầu làm theme cho site [Hyphio](https://hyphio.com/vi/) của khách bằng AI lập trình. Quy tắc AI phải theo đã có
sẵn trong repo, nên bạn không cần viết code.

[English](../README.md) · Quy tắc: [Theme tùy chỉnh từ GitHub](https://hyphio.com/docs/vi/agency-themes/)

## Bắt đầu

1. Bấm **Use this template** để tạo bản của bạn (để riêng tư cũng được), rồi `git clone` về.
2. Mở thư mục bằng [Claude Code](https://claude.com/claude-code), Codex, Cursor hoặc AI lập trình khác.
3. Nói điều bạn muốn, ví dụ:
   - "Làm theme cho phòng khám nha khoa: màu xanh dịu, dùng file logo tôi vừa bỏ vào thư mục."
   - "Phối màu giống trang này: <địa chỉ>."
   - "Hyphio báo dựng lỗi thế này: <dán vào>. Sửa giúp tôi."
4. Trong Hyphio: **Cài đặt** → **Theme tùy chỉnh** → nối repo của bạn (bỏ trống ô thư mục) → **Áp lên site**.
   Nên thử trên site nháp trước. Repo riêng tư cần thêm GitHub App của Hyphio.

## Để theme ở đâu

| Repo của bạn chứa | Để `hyphio-theme.json` ở | Ô thư mục theme trong Hyphio |
|---|---|---|
| Một theme (repo mẫu này) | Gốc repo | Bỏ trống |
| Nhiều theme | `themes/<tên>`, mỗi theme một thư mục | `themes/<tên>` |

Muốn chứa nhiều theme, chuyển `hyphio-theme.json`, `src`, `public` và `seed` (nếu có) vào `themes/<tên>` rồi thêm theme tiếp theo bên
cạnh. Các file quy tắc vẫn ở gốc repo. Lệnh kiểm tra bên dưới khi đó chạy cho mọi theme.

## Quy tắc AI đang theo

Claude Code đọc [`CLAUDE.md`](../CLAUDE.md), file này nạp [`AGENTS.md`](../AGENTS.md); hướng dẫn từng bước nằm ở
[skill `hyphio-theme`](../.agents/skills/hyphio-theme/SKILL.md). Tóm lại:

- Theme gồm giao diện và cả loại nội dung. Trang cần loại nội dung riêng (công thức, ứng dụng) thì theme mang theo
  collection trong `seed/seed.json`, Hyphio tự tạo trong trang quản trị khi bạn áp theme.
  Theme cũng mang theo bài mẫu, để site có đủ trang ngay.
- AI chỉ sửa những phần Hyphio dựng, không thêm thư viện.
- Nội dung lấy từ trang quản trị của site, không viết cứng vào theme.
- Màu dễ đọc ở cả sáng và tối, dùng thoải mái trên điện thoại.
- AI hỏi trước khi push, vì push có thể cập nhật site đang chạy nếu bạn bật tự cập nhật.
- AI không ghi mật khẩu hay token vào file, không force push, không bịa đánh giá hay số liệu.

Bạn thêm quy tắc riêng của agency vào `AGENTS.md` (font, dòng chân trang, cách đặt tên).

## Có sẵn gì

Một theme blog một hoặc nhiều ngôn ngữ, viết sẵn bằng **Tailwind CSS v4**: trang chủ, bài viết, trang, chuyên mục,
thẻ, tìm kiếm, RSS, menu, sáng và tối. Đổi màu và font trong `src/styles/theme.css`.

`version` trong `hyphio-theme.json` hiện cạnh tên theme trong Hyphio: tăng số này mỗi lần push.

## Xem thử trên máy

```sh
node .agents/skills/hyphio-theme/scripts/preview-theme.mjs --theme=.
```

Cần [Node.js](https://nodejs.org) 22.23.4 trở lên. Mở địa chỉ đầu tiên lệnh in ra để có nội dung mẫu. Thay đổi vừa lưu hiện sau vài
giây và không tốn lượt dựng. Trên Hyphio, mỗi site đổi theme tối đa 3 lần một ngày, mỗi tài khoản có 300 lượt dựng một
tháng, nên chỉ áp khi đã ưng.

## Kiểm tra trước khi push

```sh
node .agents/skills/hyphio-theme/scripts/check-theme.mjs
```

Khi dựng, Hyphio kiểm tra theme thêm một lần rồi mới biên dịch.

## Giấy phép

MIT. Dùng cho site của bạn và của khách hàng.
