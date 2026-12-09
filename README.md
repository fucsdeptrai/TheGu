# The Gu

```sh
npm ci
npm run dev
```

Mở `http://127.0.0.1:3000`. Phối gu ghép trang phục chính diện bằng bộ ảnh The Gu. Ảnh dùng trên web nằm trong `data/wardrobe/studio`, mặt nạ tách nền nằm trong `public/wardrobe/studio-masks`.

## Đăng nhập Google

1. Tạo hoặc dùng dự án Supabase dành cho The Gu. Sao chép `.env.example` thành `.env.local` và điền URL dự án, publishable key và URL thực tế của web (`APP_URL`).
2. Trong Google Auth Platform, tạo OAuth client loại Web application. Đặt origin của web vào **Authorized JavaScript origins** và URL callback từ trang Google provider của Supabase vào **Authorized redirect URIs**.
3. Bật Google trong Supabase Auth và điền Google Client ID và Client Secret tại đó. Thêm `<APP_URL>/auth/callback` vào **Redirect URLs** của Supabase.
4. Khởi động lại web và mở `/dang-nhap`. Tài khoản The Gu được tạo khi người dùng tiếp tục với Google lần đầu. Những lần sau dùng lại tài khoản đó.

Xem [cấu hình Google OAuth cho Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).

## Thử guốc AI trên Mac

1. Dùng Node.js 22.18 trở lên và Codex CLI. Đăng nhập trước trong CLI bằng tài khoản có quyền tạo ảnh và đặt `TRY_ON_CODEX_HOME` thành đường dẫn tuyệt đối tới hồ sơ Codex đã đăng nhập, ví dụ `/Users/tên-tài-khoản/.codex`.
2. Cấu hình đăng nhập Google như trên và dùng `openssl rand -hex 32` để tạo giá trị cho `TRY_ON_WORKER_TOKEN` trong `.env.local`. Chỉ tiến trình web và worker cần token này.
3. Chạy `npm run try-on:worker` ở cửa sổ riêng và khởi động web trên cùng máy. Bật `TRY_ON_ENABLED=true` cho môi trường kiểm thử, khởi động lại web và thử đủ năm mẫu bằng ảnh mẫu. Chỉ bật cờ cho môi trường phục vụ thành viên sau khi kiểm tra đúng mẫu guốc và độ giống ảnh nguồn.
4. Mở `/thu-guoc` khi đã đăng nhập. Worker chỉ lắng nghe ở `127.0.0.1`. Nếu dùng điện thoại để thử camera, truy cập web qua HTTPS và cập nhật `APP_URL` cùng URL callback OAuth cho origin đó.

Để thử ngay trên Mac khi chưa cấu hình Google, đặt `TRY_ON_ENABLED=true` và `TRY_ON_LOCAL_MODE=true` trong `.env.local`. Chạy `npm run dev` và worker rồi mở `http://127.0.0.1:3000/thu-guoc`. Chế độ này chỉ áp dụng cho web chạy ở chế độ phát triển và được truy cập trực tiếp từ máy đang chạy web.

Codex xử lý song song các mẫu được chọn, kể cả ảnh guốc người dùng tải lên. `TRY_ON_CODEX_BIN` chọn đường dẫn tới CLI. Khi phục vụ thành viên, dùng một tài khoản hệ điều hành riêng cho worker và chạy Codex từ hồ sơ của tài khoản đó. Có thể chọn Google Antigravity bằng `TRY_ON_PROVIDER=antigravity` và cấu hình `TRY_ON_AGY_BIN`, `TRY_ON_AGY_HOME` nếu cần.

Worker lưu lượt thử và ảnh riêng tư ở `~/.the-gu/try-on` theo mặc định. Ảnh đầu vào được xóa sau lượt thử. Kết quả riêng tư hết hạn sau 1 giờ kể từ lúc hoàn tất. Khi cùng tài khoản gửi lại cùng ảnh và lựa chọn mẫu, worker trả các ảnh đã sẵn sàng trong cache và giữ nguyên hạn xem. Lượt dùng cache không tính thêm hạn mức. Khi người dùng đăng ảnh lên Khám phá, web sao chép ảnh kết quả sang Supabase Storage để bài vẫn hiển thị sau khi lượt thử hết hạn. `TRY_ON_DATA_DIR` đổi nơi lưu. Hai biến hạn mức trong `.env.example` tính theo ngày Việt Nam. Khi đóng worker, lượt đang xử lý kết thúc với các ảnh đã hoàn thành và lượt đang chờ tiếp tục khi khởi động lại.

Trong **Phối gu**, nút **Thử bản phối** gửi ảnh cá nhân cùng bản phối và cảnh đã chọn. Lượt thử dùng chung hạn mức với Thử guốc và xóa cả hai ảnh đầu vào khi hoàn tất. Cập nhật và khởi động lại worker khi triển khai bản web có tính năng này.

Khám phá lưu bài viết, bình luận, lượt thích và thông báo ở Supabase. Chạy [migration Khám phá](supabase/migrations/20261210000100_hosted_community.sql) và cấu hình `SUPABASE_SECRET_KEY` cho web trước khi triển khai. Migration tạo bucket riêng tư `community-posts` cho ảnh thành viên đã đăng. Trước khi chuyển từ bản SQLite cũ, giữ bản sao `jobs.sqlite` và chuyển dữ liệu cộng đồng còn dùng, gồm cả danh sách bài đã ẩn. Bài đã đăng và tương tác vẫn truy cập được khi worker ngừng chạy.

### Dùng Thử guốc AI trên Vercel

Chạy worker trên máy có Codex CLI đã đăng nhập và ổ đĩa bền vững. Để worker tiếp tục lắng nghe ở `127.0.0.1`, dùng reverse proxy hoặc tunnel có HTTPS trên máy đó. Trên Vercel, đặt `TRY_ON_WORKER_URL` là origin HTTPS của worker, `TRY_ON_WORKER_TOKEN` giống worker, `TRY_ON_ENABLED=true` và `APP_URL` là origin HTTPS của web. Cấu hình Google theo mục trên rồi redeploy. Vercel gửi token từ server khi gọi worker.

Vercel Functions giới hạn request mặc định ở 4,5 MB, tính cả ảnh người và ảnh guốc nếu gửi chung. [Giới hạn tải lên của Vercel](https://vercel.com/docs/functions/limitations#request-body-size)

### Quản trị The Gu

Đăng nhập bằng tài khoản quản trị Google rồi mở **Tài khoản → Quản trị** (`/quan-tri`). Khi worker đã kết nối, quản trị viên có thể bật hoặc tắt lượt tạo ảnh mới, đặt giới hạn từ 1 đến 25 MB mỗi ảnh và chọn định dạng JPG, PNG và WebP. Quản trị viên có thể xoá bài khỏi Khám phá ngay cả khi worker dừng.

Thêm tài khoản quản trị qua biến môi trường phía máy chủ `ADDITIONAL_ADMIN_EMAILS`. Phân cách nhiều email bằng dấu phẩy và triển khai lại web sau khi đổi cấu hình.

Cấu hình tạo ảnh lưu trong SQLite của worker. `TRY_ON_ENABLED` đặt trạng thái mặc định trước lần lưu đầu tiên. Trình duyệt giảm dung lượng ảnh lớn trước khi gửi để phù hợp với giới hạn request của Vercel.

Để sửa URL và token ngay trong mục **Sửa kết nối worker**, chạy migration [tạo bảng kết nối](supabase/migrations/20261205000100_try_on_worker_connection.sql) trong Supabase SQL Editor một lần. Thêm `SUPABASE_SECRET_KEY` vào môi trường Production trên Vercel rồi redeploy. Dùng URL HTTPS từ Cloudflare Quick Tunnel, hoặc đặt `TRY_ON_WORKER_HOST` bằng tên miền HTTPS của worker do bạn quản lý. Nhập token giống `TRY_ON_WORKER_TOKEN` trên máy chạy worker. Trang kiểm tra kết nối trước khi lưu vào Supabase và áp dụng ngay sau khi lưu. Khi chưa lưu trên trang Quản trị, web dùng URL và token từ biến môi trường.

### Ảnh Khám phá qua Cloudflare R2

1. Dùng bucket `thegu` cho ảnh công khai. Đặt `DISCOVER_R2_ENDPOINT` theo dạng `https://<account-id>.r2.cloudflarestorage.com` và đặt hai khóa `DISCOVER_R2_ACCESS_KEY_ID`, `DISCOVER_R2_SECRET_ACCESS_KEY` có quyền **Object Read & Write** trên bucket.
2. Chạy `npm run discover:r2:upload`. Lệnh chỉ tải ảnh bài mẫu Khám phá lên `kham-pha/`, dùng mã nội dung trong URL để cập nhật ảnh mà vẫn giữ được cache CDN. Lệnh từ chối tải lên nếu bucket chứa ảnh Thử guốc. Có thể xem danh sách trước bằng `npm run discover:r2:upload -- --dry-run`.
3. Xác nhận bucket chỉ chứa tài nguyên công khai, gắn custom domain của bạn rồi đặt `DISCOVER_R2_PUBLIC_URL` là origin HTTPS đó và khởi động lại web. Nếu thiếu cấu hình hoặc CDN trả lỗi, trang dùng ảnh cục bộ. [Cache CDN cho Cloudflare R2](https://developers.cloudflare.com/cache/interaction-cloudflare-products/r2/)

### Cache R2 riêng tư cho Thử guốc (tùy chọn)

- Tạo bucket riêng tư `thegu-try-on` và dùng khóa **Object Read & Write** giới hạn cho bucket đó. Đặt `TRY_ON_R2_BUCKET`, `TRY_ON_R2_ACCESS_KEY_ID` và `TRY_ON_R2_SECRET_ACCESS_KEY` cho worker, đặt `TRY_ON_R2_ENDPOINT` cho web và worker, rồi bật `TRY_ON_R2_ENABLED=true` và khởi động lại hai tiến trình. [Quyền R2](https://developers.cloudflare.com/r2/api/tokens/)
- R2 chỉ nhận bản WebP kết quả. API khóa xem khi hết 1 giờ và worker dọn bản cục bộ cùng bản R2 mỗi phút. Đặt lifecycle 1 ngày cho `try-on/results/` để dọn dự phòng khi worker ngừng chạy. Khi tắt R2, giữ cấu hình bucket và khóa để worker dọn các ảnh đã đồng bộ. [Quy tắc lifecycle R2](https://developers.cloudflare.com/r2/buckets/object-lifecycles/)

## Tạo lại lớp ảnh kho đồ

Các ảnh WebP trong `public/wardrobe` được kết xuất sẵn. Để tạo ảnh vào một thư mục mới, dùng Blender 5.3 và thư mục chứa năm mô hình guốc `dist/assets/showcase` của Gót Mộc.

```sh
blender -b --python-exit-code 1 --python scripts/render-wardrobe.py -- \
  --source /path/to/got-moc/dist/assets/showcase \
  --output /path/to/wardrobe-output
```
