import type { Metadata } from "next";
import { Panel, StatusBadge } from "@kiemtoan/ui";
import type { ReactNode } from "react";
import { UNVERIFIED_NOTE } from "../../lib/deflection";
import { coreVersion } from "../../lib/project-file";

export const metadata: Metadata = { title: "Hướng dẫn sử dụng · Kiểm toán áo đường" };

/*
 * Hướng dẫn cho kỹ sư dùng app, phát hành cùng app nên luôn khớp phiên bản đang chạy.
 * Tên nút, tên ô trong ngoặc kép phải trùng chữ trên màn hình: test/guide.test.ts kiểm tra.
 * Ảnh chụp từ dự án mẫu bằng scripts/guide-shots.mjs.
 */

const SECTIONS = [
  ["truoc-khi-dung", "Trước khi dùng"],
  ["lam-thu", "Làm thử với dự án mẫu"],
  ["du-an", "Lập dự án và đoạn tuyến"],
  ["truc-xe", "Quy đổi trục xe ra N_e"],
  ["phuong-an", "Nhập phương án kết cấu"],
  ["ket-qua", "Đọc kết quả"],
  ["chi-phi", "Tính chi phí cho 1 m²"],
  ["toi-uu", "Tối ưu và so sánh"],
  ["cai-tao", "Cải tạo mặt đường nhựa cũ"],
  ["ho-so", "Xuất hồ sơ"],
  ["luu", "Lưu, chuyển máy, đổi phiên bản"],
  ["su-co", "Khi gặp vướng mắc"]
] as const;
type SectionId = (typeof SECTIONS)[number][0];

export default function GuidePage() {
  return (
    <div className="mx-auto grid max-w-[76rem] grid-cols-1 gap-4 p-4 lg:p-6">
      <header className="glass-shell rounded-card grid gap-1 px-5 py-4">
        <p className="text-caption font-semibold text-std-rigid">TCCS 39:2022/TCĐBVN · áo đường cứng BTXM</p>
        <h1 className="text-title font-semibold">Hướng dẫn sử dụng</h1>
        <p className="text-dense text-ink-2">
          Phiên bản {coreVersion()} · Đọc xong thì đóng thẻ này để quay lại ứng dụng.
        </p>
      </header>

      <Panel title="Mục lục">
        <ol className="grid list-decimal gap-1 pl-5 text-dense sm:grid-cols-2 lg:grid-cols-3">
          {SECTIONS.map(([id, title]) => (
            <li key={id}>
              <a href={`#${id}`} className="text-primary-text underline-offset-4 hover:underline">
                {title}
              </a>
            </li>
          ))}
        </ol>
      </Panel>

      <Section id="truoc-khi-dung">
        <List>
          <li>
            Ứng dụng kiểm toán mặt đường bê tông xi măng thông thường có khe nối theo TCCS 39:2022: đường làm mới và tấm BTXM đặt trên mặt đường nhựa cũ. Áo đường mềm
            (TCCS 38:2022) chưa có.
          </li>
          <li>Đây là công cụ hỗ trợ tính toán. Kỹ sư thiết kế chịu trách nhiệm về số liệu đầu vào, việc áp dụng tiêu chuẩn và kết luận của hồ sơ.</li>
          <li>
            Dự án lưu trên trình duyệt của chính máy đang dùng, không gửi lên máy chủ. Xóa dữ liệu trình duyệt là mất dự án, nên bấm “Lưu file JSON” sau mỗi buổi làm việc.
          </li>
          <li>Dùng Chrome hoặc Edge trên máy tính. Mỗi lúc chỉ dùng được một thẻ: mở ứng dụng ở thẻ mới thì thẻ cũ tạm khóa, bấm “Dùng ở thẻ này” để quay lại thẻ cũ với dữ liệu mới nhất.</li>
        </List>
      </Section>

      <Section id="lam-thu">
        <Steps>
          <li>Ở màn “Danh sách dự án”, bấm “Mở dự án mẫu”.</li>
          <li>Mở Đoạn 1, rồi mở phương án PA1. Kết quả đúng là ĐK1 97,9% và ĐK2 90,7%, đều đạt.</li>
          <li>Đổi chiều dày tấm h_c từ 0,24 thành 0,22 và xem kết luận thay đổi ngay khi gõ. Với 0,22 thì cả hai điều kiện không đạt. Đổi lại 0,24 khi xem xong.</li>
          <li>Bấm “Xuất hồ sơ” để xem trước thuyết minh.</li>
        </Steps>
        <P>Số liệu của dự án mẫu chỉ để làm quen, không dùng làm giá trị mặc định cho công trình khác.</P>
      </Section>

      <Section id="du-an">
        <Steps>
          <li>Bấm “Dự án mới”, nhập tên dự án, chủ đầu tư, địa điểm, người lập, người kiểm.</li>
          <li>Bấm “Thêm đoạn”. Mỗi đoạn là một đoạn tuyến có cùng số liệu giao thông.</li>
          <li>Trong đoạn, lập bảng quy đổi trục xe trước, rồi bấm “Thêm phương án”. Mỗi đoạn có thể có nhiều phương án để so sánh.</li>
        </Steps>
        <Figure name="doan-tuyen" alt="Màn đoạn tuyến: bảng quy đổi trục xe, danh sách phương án với ĐK1, ĐK2, ĐK3, cấu tạo, kết luận và chi phí">
          Màn đoạn tuyến: mỗi hàng là một phương án, kết luận và chi phí cập nhật ngay.
        </Figure>
      </Section>

      <Section id="truc-xe">
        <P>Bấm “Lập bảng quy đổi” ở màn đoạn tuyến. Các phương án thêm sau đó tự lấy N_e, thời hạn phục vụ, hệ số η và trục đơn nặng nhất từ bảng này.</P>
        <Steps>
          <li>Nhập lưu lượng xe nặng năm đầu tính cho cả hai chiều, suất tăng trưởng, hệ số phân chiều, hệ số phân phối làn, thời hạn phục vụ và η.</li>
          <li>
            Chọn cách lấy phổ trục. Có số liệu cân trục thì dùng phổ trục. Chỉ có số đếm xe theo loại thì dùng thành phần xe; khi đó tải từng trục là giả định và phải ghi nguồn.
          </li>
          <li>Kiểm tra tổng tỷ lệ bằng 100% và xem thẻ “Đóng góp” để biết loại xe nào quyết định N_e.</li>
        </Steps>
        <P>
          Loại xe không có trên tuyến thì xóa dòng, không để tỷ lệ 0%: tải trục của dòng đó vẫn được xét khi tìm trục đơn nặng nhất. Hai cách lấy phổ trục có thể cho N_e chênh nhau
          nhiều lần nếu số liệu không cùng nguồn, nên cần đối chiếu trước khi chọn.
        </P>
        <Figure name="quy-doi-truc-xe" alt="Màn quy đổi trục xe: bên trái là lưu lượng, hệ số và thành phần xe, bên phải là N_e và phần đóng góp của từng loại xe">
          Màn quy đổi trục xe của dự án mẫu.
        </Figure>
      </Section>

      <Section id="phuong-an">
        <P>
          Phương án mới để trống mọi ô, ứng dụng không tự điền hệ số. Dưới nhiều ô có dòng gợi ý lấy từ bảng của tiêu chuẩn, có nút điền nhanh. Biểu tượng chữ i cạnh tên ô cho biết
          điều khoản liên quan.
        </P>
        <Table
          head={["Đại lượng", "Cách nhập", "Lưu ý"]}
          rows={[
            ["Chiều dày tấm, móng", "mét, ví dụ 0,24", "h_c là chiều dày kiểm toán, chưa gồm phần dự phòng mài mòn"],
            ["Gradient nhiệt độ T_g", "°C/cm, ví dụ 0,92", "Cùng đơn vị với bảng tính"],
            ["Cường độ, mô đun", "MPa", "E_c để trống thì tra Bảng 11 theo f_r"],
            ["Tải trọng trục nặng nhất P_m", "kN", "Nhập riêng ở từng phương án, không lấy từ bảng quy đổi trục xe"],
            ["Số thập phân", "dấu phẩy hoặc dấu chấm", "Một dấu duy nhất là dấu thập phân; ô lưu lượng xe, đơn giá và diện tích thì 170.000 là một trăm bảy mươi nghìn"]
          ]}
        />
        <P>
          Ô viền đỏ là ô bắt buộc còn trống hoặc giá trị sai; kết quả tạm ẩn đến khi nhập đúng. Ô viền vàng là giá trị ngoài khoảng của tiêu chuẩn, vẫn tính được. Hệ số phân chiều ngoài khoảng thì phải có số liệu riêng của tuyến; γ_r ngoài Bảng 9 thì phần cấu tạo không đạt. Nên khai báo vật liệu móng dưới và
          chiều rộng vệt rải, nếu không ứng dụng chưa kiểm tra được chiều dày móng dưới và khe dọc.
        </P>
        <Figure name="phuong-an" alt="Màn phương án: bên trái là các nhóm ô nhập liệu, bên phải là kết luận ĐK1, ĐK2, ĐK3">
          Màn phương án: nhập liệu bên trái, kết luận bên phải.
        </Figure>
      </Section>

      <Section id="ket-qua">
        <Table
          head={["Điều kiện", "Xét gì"]}
          rows={[
            ["ĐK1", "Mỏi do tải trọng và nhiệt trong suốt thời hạn phục vụ, so với f_r"],
            ["ĐK2", "Trục nặng nhất cùng ứng suất nhiệt lớn nhất, so với f_r"],
            ["ĐK3", "Mỏi của móng, chỉ xét khi móng trên là bê tông nghèo"],
            ["Cấu tạo", "Hệ số tin cậy, thời hạn phục vụ, cường độ tối thiểu, loại móng, kích thước tấm, lề, tải trọng trục nặng nhất. Chiều dày móng ngoài khoảng của tiêu chuẩn chỉ cảnh báo"]
          ]}
        />
        <div className="grid gap-2 text-body text-ink-2">
          <p className="flex flex-wrap items-center gap-2"><StatusBadge status="pass" /> Đạt, tỷ lệ sử dụng của điều kiện đó dưới 95%.</p>
          <p className="flex flex-wrap items-center gap-2"><StatusBadge status="near" /> Vẫn đạt nhưng từ 95% trở lên. Mức 95% là quy ước hiển thị, không phải quy định của tiêu chuẩn. Dòng kết luận chung vẫn ghi ĐẠT, nên xem cả từng điều kiện.</p>
          <p className="flex flex-wrap items-center gap-2"><StatusBadge status="fail" /> Không đạt. Phương án chỉ đạt khi cả cường độ và cấu tạo đều đạt.</p>
          <p className="flex flex-wrap items-center gap-2"><StatusBadge status="na" label="Chưa đủ dữ liệu" /> Còn thiếu ô bắt buộc, danh sách nằm ngay bên dưới.</p>
        </div>
        <P>
          Thẻ “Cảnh báo” liệt kê những chỗ cần kỹ sư xem lại. Thẻ “Truy vết” ghi từng đại lượng, công thức và điều khoản để đối chiếu. Nhãn “Nhận định kỹ thuật” đánh dấu quy tắc
          nằm ngoài tiêu chuẩn.
        </P>
        <P>
          Khi ĐK1 hoặc ĐK2 không đạt, thử tăng h_c hoặc f_r trước rồi xem lại tỷ lệ. Móng cứng hơn không phải lúc nào cũng tốt hơn, vì ứng suất nhiệt trong tấm cũng tăng theo. Màn Tối ưu tìm
          giúp tổ hợp chiều dày rẻ nhất.
        </P>
      </Section>

      <Section id="chi-phi">
        <Steps>
          <li>Ở cuối màn phương án, bấm “Tạo đơn giá cho công tác chưa gán” để có sẵn danh sách công tác.</li>
          <li>Nhập đơn giá tổng hợp của từng công tác (gồm vật liệu, nhân công, máy) từ dự toán G8, kèm nguồn, kỳ giá và ngày hiệu lực.</li>
          <li>Thống nhất tất cả đơn giá cùng gồm hoặc cùng chưa gồm VAT.</li>
        </Steps>
        <P>
          Nút “Dùng đơn giá mẫu (tạm tính)” nạp bộ giá để so sánh sơ bộ, trong đó vật tư theo mặt bằng giá năm 2023. Bộ giá chỉ áp dụng cho BTXM f_r = 5 MPa, móng trên cấp phối đá dăm gia cố xi măng E_b = 1300 MPa và móng dưới vật liệu hạt E = 260 MPa đã khai báo vật liệu; công tác khác vật liệu hoặc mô đun thì để trống, phải nhập giá riêng mới có tổng. Kết quả dùng giá giả định hoặc hết hiệu lực luôn có nhãn SƠ BỘ
          và không dùng để lập dự toán. Chi phí chưa gồm thanh liên kết khe dọc, khe dãn, khe với lề gia cố, mở rộng móng và phần nền; cần thì thêm ở “Thêm hạng mục”.
        </P>
        <Figure name="chi-phi" alt="Bảng chi phí trực tiếp cho 1 m²: công tác, khối lượng, đơn giá áp dụng, thành tiền">
          Chi phí trực tiếp cho 1 m², tính bằng đơn giá mẫu.
        </Figure>
      </Section>

      <Section id="toi-uu">
        <P>
          Bấm “Tối ưu” ở màn đoạn tuyến và chọn phương án gốc. Ứng dụng chỉ đổi f_r, chiều dày tấm, chiều dày móng trên và chiều dày lớp móng dưới thứ nhất (mô đun, vật liệu của lớp này đặt ở khoảng tìm), các số khác giữ như phương án gốc. Phương án cải tạo chỉ đổi f_r và chiều dày tấm.
        </P>
        <Steps>
          <li>Xem lại khoảng tìm. Muốn có dự phòng thì đặt “Tỷ lệ sử dụng tối đa cho phép” dưới 100%, ví dụ 95%.</li>
          <li>Bấm “Chạy tối ưu”. Phương án thiếu đơn giá không được xếp hạng.</li>
          <li>Xem cột “Bền vững”: ứng dụng tính lại với N_e bằng cận trên của quy mô giao thông và với P_m tăng một bậc (bậc này phải nhập ở khoảng tìm, để trống thì chưa xét). Phương án rẻ nhất mà “Nhạy cảm” thì nên cân nhắc phương án kế tiếp.</li>
          <li>Bấm “Lưu thành phương án” để đưa vào đoạn tuyến.</li>
        </Steps>
        <P>Màn “So sánh” đặt 2 đến 6 phương án cạnh nhau và tính độ nhạy khi từng tham số thay đổi. Khoảng tìm không lưu lại khi rời màn Tối ưu.</P>
        <Figure name="toi-uu" alt="Kết quả tối ưu: biểu đồ chi phí theo tỷ lệ sử dụng và bảng phương án rẻ nhất">
          Kết quả tối ưu quanh phương án của dự án mẫu.
        </Figure>
        <Figure name="so-sanh" alt="Bảng so sánh phương án: kết luận, chi phí, tỷ lệ sử dụng, chênh lệch so với phương án gốc">
          Màn so sánh, chênh lệch tính so với phương án gốc.
        </Figure>
      </Section>

      <Section id="cai-tao">
        <div className="grid gap-2 rounded-control border border-near p-3 text-dense text-ink">
          <div><StatusBadge status="near" label="CHƯA DÙNG CHO HỒ SƠ NỘP" /></div>
          <p>{UNVERIFIED_NOTE}</p>
        </div>
        <Steps>
          <li>Ở màn đoạn tuyến, bấm “Nhập số liệu đo võng”. Chọn phương pháp đo FWD hoặc cần Benkelman, mỗi bảng chỉ một phương pháp và một làn. FWD phải có thêm lực đo và bán kính bản ép.</li>
          <li>Chọn loại lớp mặt nhựa cũ, nhập mô tả hư hỏng và trả lời “Có cào bóc, sửa chữa sau khi đo?”. Thiếu một trong các ô này thì ứng dụng chưa tính độ võng.</li>
          <li>Chọn cách hiệu chỉnh nhiệt độ và hiệu chỉnh về mùa bất lợi. Cả hai ban đầu để là không hiệu chỉnh, kỹ sư phải tự chọn cho đúng điều kiện lúc đo. Đo cần Benkelman, chọn “Theo toán đồ, lớp nhựa cũ dày đến 30 cm” thì nhập thêm tổng chiều dày lớp nhựa cũ (cộng cả lớp móng xử lý nhựa nếu có) và móng trên của mặt đường cũ, hệ số K_t tự tính theo nhiệt độ từng điểm.</li>
          <li>Dán số liệu từ Excel theo thứ tự lý trình, độ võng (đơn vị 0,01 mm), nhiệt độ (với FWD có thể thêm cột lực đo) rồi bấm “Nhận số liệu”.</li>
          <li>Xem các điểm có ghi “Nên xem lại”. Chỉ loại điểm khi chắc là sai số đo; điểm võng lớn có thể là chỗ mặt đường yếu thật.</li>
          <li>Xem ranh giới đoạn đồng nhất được gợi ý, bấm “Dùng ranh giới gợi ý” hoặc tự nhập. Để trống thì cả tuyến tính là một đoạn.</li>
          <li>Trong phương án, chọn loại móng trên là mặt đường nhựa cũ. E_t tự lấy từ bảng đo võng, không nhập tay.</li>
        </Steps>
        <P>Ứng dụng kiểm toán mọi đoạn đồng nhất và kết luận theo đoạn bất lợi nhất. Cào bóc mặt đường sau khi đo thì phải đo lại. Ứng dụng không đánh giá mức độ hư hỏng của mặt đường cũ.</P>
        <Figure name="do-vong" alt="Màn đo võng: cách đo và số liệu bên trái, mô đun E_t từng đoạn đồng nhất bên phải">
          Màn đo võng, số liệu giả định của dự án mẫu.
        </Figure>
      </Section>

      <Section id="ho-so">
        <P>Mở phương án rồi bấm “Xuất hồ sơ”. Mục “Còn thiếu trong hồ sơ” nhắc những thông tin chưa nhập; hồ sơ vẫn xuất được cả khi phương án không đạt và kết luận ghi đúng như vậy.</P>
        <Table
          head={["Sản phẩm", "Dùng để", "Lưu ý"]}
          rows={[
            ["Tải Word", "Thuyết minh 8 mục, sửa tiếp được", "Rà lại danh mục căn cứ còn hiệu lực tại ngày lập"],
            ["In / lưu PDF", "Bản nộp", "Trong hộp thoại in chọn “Lưu dưới dạng PDF” và bỏ đầu trang, chân trang của trình duyệt"],
            ["Tải Excel thẩm tra", "Người thẩm tra tính lại bằng công thức", "Sửa ô nhập thì tự tính lại; cột đối chiếu nằm ngoài vùng in"],
            ["Tải file nhập G8", "Đưa khối lượng vào dự toán", "Làm theo các bước ghi ngay dưới nút; file không mang đơn giá"]
          ]}
        />
        <Figure name="xuat-ho-so" alt="Màn xuất hồ sơ: thông tin hồ sơ, nút tải Word, Excel, in PDF và bản xem trước">
          Màn xuất hồ sơ.
        </Figure>
      </Section>

      <Section id="luu">
        <List>
          <li>“Lưu file JSON” ở màn dự án tải về một file .kcad.json chứa toàn bộ dự án. Lưu file này cùng hồ sơ của công trình.</li>
          <li>Mở trên máy khác bằng “Mở file dự án”. File trùng dự án đang có thì ứng dụng hỏi ghi đè hay mở thành bản sao.</li>
          <li>
            File ghi kèm phiên bản lúc lưu. Mở bằng phiên bản khác thì ứng dụng tính lại theo phiên bản hiện hành và báo phiên bản, bảng tra nào khác; ứng dụng không liệt kê kết quả nào đã đổi. Với hồ sơ đã nộp, đối chiếu lại số trước khi
            phát hành bản sửa.
          </li>
        </List>
      </Section>

      <Section id="su-co">
        <Table
          head={["Hiện tượng", "Cách xử lý"]}
          rows={[
            ["Kết luận ghi chưa đủ dữ liệu", "Nhập các ô trong danh sách “Còn thiếu” ở khung Kết luận"],
            ["Cấu tạo ghi “Chưa đánh giá”", "Mở thẻ “Cấu tạo” để xem ô thiếu, thường là thời hạn phục vụ, η hoặc trục đơn nặng nhất"],
            ["Không thấy chi phí", "Còn công tác chưa gán đơn giá hoặc đơn giá sai đơn vị"],
            ["Tối ưu không ra phương án nào", "Thường do thiếu đơn giá: bấm “Tạo đơn giá cho công tác chưa gán” rồi nhập giá. Sau đó kiểm tra vật liệu móng dưới, ngưỡng tỷ lệ sử dụng, khoảng chiều dày và f_br của móng bê tông nghèo"],
            ["Mất dự án sau khi đổi máy hoặc đổi trình duyệt", "Dự án nằm ở trình duyệt cũ; mở lại từ file .kcad.json"],
            ["Nghi ngờ kết quả sai", "Lưu file dự án, ghi phiên bản ở cuối màn hình và số tính tay, gửi cho người phụ trách ứng dụng"]
          ]}
        />
      </Section>
    </div>
  );
}

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  const index = SECTIONS.findIndex(([x]) => x === id);
  return (
    <Panel id={id} title={`${index + 1}. ${SECTIONS[index]?.[1] ?? ""}`} className="scroll-mt-4">
      <div className="grid grid-cols-1 gap-4">{children}</div>
    </Panel>
  );
}

function P({ children }: { children: ReactNode }) {
  return <p className="max-w-[72ch] text-body text-ink-2">{children}</p>;
}

function List({ children }: { children: ReactNode }) {
  return <ul className="grid max-w-[72ch] list-disc gap-2 pl-5 text-body text-ink-2">{children}</ul>;
}

function Steps({ children }: { children: ReactNode }) {
  return <ol className="grid max-w-[72ch] list-decimal gap-2 pl-5 text-body text-ink-2">{children}</ol>;
}

function Table({ head, rows }: { head: readonly string[]; rows: ReadonlyArray<readonly string[]> }) {
  return (
    <div className="plate overflow-x-auto rounded-control">
      <table className="w-full text-dense">
        <thead className="text-ink-2">
          <tr className="border-b border-line text-left">
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-b border-line align-top last:border-b-0">
              {r.map((c, i) => (
                <td key={i} className={`px-3 py-2 ${i === 0 ? "font-medium text-ink" : "text-ink-2"}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Đường dẫn tương đối (…/huong-dan/anh) để dùng được khi app đặt ở thư mục con. */
function Figure({ name, alt, children }: { name: string; alt: string; children: ReactNode }) {
  return (
    <figure className="grid gap-2">
      <a href={`anh/${name}.jpg`} target="_blank" rel="noopener" title="Mở ảnh cỡ lớn">
        <img src={`anh/${name}.jpg`} alt={alt} loading="lazy" className="w-full rounded-control border border-line" />
      </a>
      <figcaption className="text-caption text-ink-2">{children}</figcaption>
    </figure>
  );
}
