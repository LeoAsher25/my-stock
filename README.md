# my-stock

Lọc cổ phiếu Việt Nam giữ lâu ăn cổ tức tiền mặt. Next.js, dữ liệu tĩnh từ VNDirect.

- Cập nhật dữ liệu rồi deploy: `npm run data && vercel --prod`
- Nút "Cập nhật giá" chỉ đổi giá trên màn hình (`app/api/prices`, cache 60 giây)
- Chạy trên máy: `npm install && npm run dev`
- Bộ lọc và chỉ số: `lib/screen.js`
- Phân tích của Claude: `data/notes.json` (viết tay, không tự cập nhật)

Cách tính: yield = cổ tức tiền mặt trung bình N năm (theo ngày giao dịch không hưởng quyền, đã điều chỉnh cổ tức cổ phiếu và cổ phiếu thưởng) / giá hiện tại. Chưa điều chỉnh quyền mua.
