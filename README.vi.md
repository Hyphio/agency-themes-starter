# Repo mẫu giao diện agency cho Hyphio

Một repo GitHub chứa mọi giao diện [Hyphio](https://hyphio.com/vi/) của agency: mỗi giao diện một thư mục trong `themes/`, phần code dùng chung nằm một chỗ trong `shared/`.

[English](README.md) · Hướng dẫn: [Nhiều giao diện trong một repo](https://hyphio.com/docs/vi/theme-monorepo/) · Quy tắc: [Giao diện riêng từ GitHub](https://hyphio.com/docs/vi/agency-themes/)

## Trong repo có gì

```
themes/
  cafe/      giao diện blog (mẫu gốc "blog")
  studio/    giao diện portfolio (mẫu gốc "portfolio")
shared/      header, footer và CSS nền, chép vào mọi giao diện
scripts/
  sync-shared.mjs   chép shared/ vào từng giao diện
  check-themes.mjs  kiểm tra từng giao diện theo quy tắc của Hyphio trước khi push
.github/workflows/check.yml  chạy cả hai script mỗi lần push
```

Mỗi thư mục trong `themes/` là một giao diện đầy đủ: `hyphio-theme.json`, `src/pages`, `src/layouts`, `src/components`, `src/styles` và `public`. Hyphio dựng từng thư mục một và không đọc phần còn lại của repo.

## Tạo repo của bạn

1. Bấm **Use this template** trên GitHub để tạo bản của bạn, công khai hay riêng tư đều được.
2. Đổi tên hoặc xoá `themes/cafe` và `themes/studio`, đổi màu trong `src/styles/theme.css` của từng giao diện.
3. Trong Hyphio, mở **Cài đặt** → **Giao diện riêng**, nhập repo dạng `chủ/tên` và thư mục `themes/cafe`. Nối lại chính repo đó với `themes/studio` cho giao diện thứ hai.

Repo riêng tư cần thêm GitHub App của Hyphio: xem [Giao diện riêng từ GitHub](https://hyphio.com/docs/vi/agency-themes/).

## Dùng chung code giữa các giao diện

Giao diện chỉ được import file trong `src/` của chính nó, nên không import thẳng `shared/` được. Bạn sửa file trong `shared/`, rồi chạy:

```sh
node scripts/sync-shared.mjs
```

Script chép `shared/components` vào `src/components/shared` và `shared/styles` vào `src/styles/shared` của từng giao diện. Commit cả các bản chép cùng thay đổi của bạn, vì Hyphio dựng từ bản chép. Đừng sửa tay bản chép, lần chạy sau sẽ ghi đè.

## Kiểm tra trước khi push

```sh
node scripts/check-themes.mjs
```

Script kiểm tra thư mục, loại file và dung lượng, import, 3 thành phần EmDash mà mọi layout phải gọi, và bản chép của `shared/` còn mới. Hyphio chạy bước kiểm tra riêng, chặt hơn, khi dựng, nên giao diện qua được ở đây vẫn có thể bị từ chối ở đó.

## Thêm một giao diện

1. Chép một thư mục giao diện có mẫu gốc bạn muốn, ví dụ `themes/cafe` thành `themes/bakery`.
2. Đặt `base` trong `themes/bakery/hyphio-theme.json`: `blog`, `marketing`, `portfolio` hoặc `multilang`.
3. Chạy `node scripts/sync-shared.mjs`, commit, push, rồi nối `themes/bakery` trong Hyphio.

Mỗi thư mục đã nối tính là 1 trong 10 giao diện một tài khoản nối được.

## Giấy phép

MIT. Dùng cho site của bạn và của khách hàng.
