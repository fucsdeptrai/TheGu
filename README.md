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

Chạy migration ảnh đại diện trên Supabase trước khi triển khai tính năng đổi ảnh ở trang Tài khoản. Bucket `account-avatars` lưu riêng một ảnh WebP cho mỗi tài khoản. [Migration ảnh đại diện](supabase/migrations/20261208000100_account_avatars.sql) · [Quyền truy cập Supabase Storage](https://supabase.com/docs/guides/storage/security/access-control)

## Thử guốc AI trên Mac

1. Dùng Node.js 22.18 trở lên. Đặt `CLOUDFLARE_ACCOUNT_ID` và `CLOUDFLARE_API_TOKEN` trong `.env.local` của worker. Tạo token bằng mẫu Workers AI trong Cloudflare Dashboard. Nếu đã đặt `TRY_ON_PROVIDER=codex`, đổi thành `TRY_ON_PROVIDER=cloudflare`. [Cấu hình Workers AI REST API](https://developers.cloudflare.com/workers-ai/get-started/rest-api/)
2. Cấu hình đăng nhập Google như trên và dùng `openssl rand -hex 32` để tạo giá trị cho `TRY_ON_WORKER_TOKEN` trong `.env.local`. Chỉ tiến trình web và worker cần token này.
3. Chạy `npm run try-on:worker` ở cửa sổ riêng và khởi động web trên cùng máy. Bật `TRY_ON_ENABLED=true` cho môi trường kiểm thử, khởi động lại web và thử đủ năm mẫu bằng ảnh mẫu. Kiểm tra đúng mẫu guốc và độ giống ảnh nguồn trước khi bật trên bản triển khai.
4. Mở `/thu-guoc` sau khi đăng nhập bằng tài khoản quản trị Google. Worker chỉ lắng nghe ở `127.0.0.1`. Nếu dùng điện thoại để thử camera, truy cập web qua HTTPS và cập nhật `APP_URL` cùng URL callback OAuth cho origin đó.

Worker gửi ảnh người và ảnh tham chiếu đến FLUX.2 Klein 4B trên Cloudflare Workers AI. Mỗi lượt xử lý tối đa hai mẫu cùng lúc, kể cả ảnh guốc người dùng tải lên. Có thể chọn Google Antigravity bằng `TRY_ON_PROVIDER=antigravity` và cấu hình `TRY_ON_AGY_BIN`, `TRY_ON_AGY_HOME` nếu cần.

Worker lưu lượt thử và ảnh riêng tư ở `~/.the-gu/try-on` theo mặc định. Ảnh đầu vào được xóa sau lượt thử. Kết quả riêng tư hết hạn sau 1 giờ kể từ lúc hoàn tất. Khi cùng tài khoản gửi lại cùng ảnh và lựa chọn mẫu, worker trả các ảnh đã sẵn sàng trong cache và giữ nguyên hạn xem. Khi người dùng đăng ảnh lên Khám phá, web sao chép ảnh kết quả sang Supabase Storage để bài vẫn hiển thị sau khi lượt thử hết hạn. `TRY_ON_DATA_DIR` đổi nơi lưu. Khi đóng worker, lượt đang xử lý kết thúc với các ảnh đã hoàn thành và lượt đang chờ tiếp tục khi khởi động lại.

Trong **Phối gu**, nút **Thử bản phối** gửi ảnh cá nhân cùng bản phối và cảnh đã chọn. Cả hai tính năng tạo ảnh dành cho quản trị viên và cho phép tạo bao nhiêu lượt tùy ý trong ngày, mỗi tài khoản xử lý một lượt tại một thời điểm. Cập nhật và khởi động lại worker khi triển khai bản web có thay đổi về tạo ảnh.

Khám phá lưu bài viết, bình luận, lượt thích và thông báo ở Supabase. Chạy [migration Khám phá](supabase/migrations/20261210000100_hosted_community.sql) và cấu hình `SUPABASE_SECRET_KEY` cho web trước khi triển khai. Migration tạo bucket riêng tư `community-posts` cho ảnh thành viên đã đăng. Trước khi chuyển từ bản SQLite cũ, giữ bản sao `jobs.sqlite` và chuyển dữ liệu cộng đồng còn dùng, gồm cả danh sách bài đã ẩn. Bài đã đăng và tương tác vẫn truy cập được khi worker ngừng chạy.

### Dùng Thử guốc AI trên Vercel

Áp dụng [migration hàng đợi Thử guốc](supabase/migrations/20261210000200_hosted_try_on.sql) và [migration cấu hình Cloudflare](supabase/migrations/20261213000100_try_on_cloudflare.sql). Vercel cần `SUPABASE_SECRET_KEY`, `APP_URL` và cấu hình Google. Trong **Quản trị → Thử guốc AI**, nhập Account ID và API token có quyền Workers AI, rồi chọn FLUX.2 Klein 4B hoặc 9B. Supabase Vault lưu token. Vercel gọi Cloudflare trực tiếp khi cấu hình đã được lưu.

Vercel ghi tiến độ và kết quả vào Supabase. Ảnh đầu vào trên Supabase được xoá khi lượt thử hoàn tất. Ảnh kết quả chỉ mở được cho chủ lượt trong một giờ và được dọn mỗi phút.

Vercel Functions giới hạn request mặc định ở 4,5 MB, tính cả ảnh người và ảnh guốc nếu gửi chung. [Giới hạn tải lên của Vercel](https://vercel.com/docs/functions/limitations#request-body-size)

### Quản trị The Gu

Đăng nhập bằng tài khoản quản trị Google rồi mở **Tài khoản → Quản trị** (`/quan-tri`). Quản trị viên có thể bật hoặc tắt lượt tạo ảnh mới, đặt giới hạn từ 1 đến 25 MB mỗi ảnh và chọn định dạng JPG, PNG và WebP. Quản trị viên có thể xoá bài khỏi Khám phá.

Thêm tài khoản quản trị qua biến môi trường phía máy chủ `ADDITIONAL_ADMIN_EMAILS`. Phân cách nhiều email bằng dấu phẩy và triển khai lại web sau khi đổi cấu hình.

Cấu hình tạo ảnh trên Vercel lưu trong Supabase. `TRY_ON_ENABLED` đặt trạng thái mặc định trước lần lưu đầu tiên. Trình duyệt giảm dung lượng ảnh lớn trước khi gửi để phù hợp với giới hạn request của Vercel.

Khi chạy `npm run dev` ở chế độ độc lập với Supabase (`TRY_ON_LOCAL_MODE=true`), mở **Quản trị** trên thanh đầu trang để chỉnh cấu hình Thử guốc AI và kiểm tra kết nối worker trên `127.0.0.1`. URL và token lưu qua mục **Kết nối worker** chỉ dùng trong chế độ dev này. Trước lần lưu đầu tiên, web đọc kết nối từ biến môi trường.

Nếu worker dùng Cloudflare, chọn FLUX.2 Klein 4B hoặc 9B trong **Quản trị → Cloudflare Workers AI**. Model đã lưu được dùng cho lượt thử mới. Trước lần lưu đầu tiên, model lấy từ `TRY_ON_CLOUDFLARE_MODEL` của worker.

Để dùng đầy đủ Quản trị trong dev, chạy Supabase local với các migration của dự án, đặt `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_SECRET_KEY` theo stack local rồi khởi động lại Next.js. Giữ `TRY_ON_LOCAL_MODE=true`. Quản trị qua dev local có thể chỉnh Cloudflare, cấu hình tạo ảnh và quản lý bài viết trong cơ sở dữ liệu local.

### Ảnh Khám phá qua Cloudflare R2

Khi thay ảnh Khám phá trong repo, chạy `npm run discover:colors` để cập nhật màu chờ. Áp dụng [migration màu ảnh](supabase/migrations/20261210000300_community_image_colors.sql) trước khi triển khai và chạy `npm run discover:colors -- --backfill` với cấu hình Supabase của môi trường tương ứng để bổ sung màu cho bài thành viên đã đăng.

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
