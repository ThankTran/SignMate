create table game_practice_sessions (
    id uuid primary key,
    user_id uuid not null references app_users(id) on delete cascade,
    game varchar(32) not null check (game in ('MATCHING', 'CONTEXT', 'GUESS_MEANING', 'FIND_SIGN')),
    status varchar(16) not null check (status in ('IN_PROGRESS', 'COMPLETED', 'ABANDONED')),
    plan_json text not null,
    total_rounds integer not null check (total_rounds in (5, 10, 15, 20)),
    completed_rounds integer not null check (completed_rounds between 0 and total_rounds),
    first_try_correct integer not null check (first_try_correct between 0 and total_rounds),
    wrong_attempts integer not null check (wrong_attempts >= 0),
    started_at timestamp with time zone not null,
    finished_at timestamp with time zone
);

create index ix_game_practice_history
    on game_practice_sessions (user_id, status, finished_at desc);

create table game_practice_answers (
    id uuid primary key,
    session_id uuid not null references game_practice_sessions(id) on delete cascade,
    request_id uuid not null,
    question_id uuid not null,
    option_id uuid not null,
    attempt_number integer not null check (attempt_number > 0),
    correct boolean not null,
    unique (session_id, request_id),
    unique (session_id, question_id, attempt_number)
);

create table practice_context_prompts (
    id bigint primary key,
    question_id bigint not null references questions(id),
    prompt varchar(250) not null,
    explanation varchar(500) not null,
    active boolean not null
);

create index ix_practice_context_question on practice_context_prompts (question_id);

insert into practice_context_prompts (id, question_id, prompt, explanation, active)
select seed.id, q.id, seed.prompt, seed.explanation, true
from (values
    (9, 'Xin chào', 'Sáng nay gặp cô giáo ở cổng trường, em nói ___.', 'Dùng “Xin chào” khi bắt đầu gặp gỡ.'),
    (10, 'Tạm biệt', 'Tan học, em vẫy tay và nói ___ với bạn trước khi về nhà.', 'Dùng “Tạm biệt” khi chào nhau lúc chia tay.'),
    (12, 'Xin lỗi', 'Em vô tình giẫm lên chân bạn. Em nói ___ với bạn.', 'Dùng “Xin lỗi” để nhận lỗi khi mình làm phiền người khác.'),
    (13, 'Thông cảm', 'Vì mưa lớn nên mình đến muộn. Mong cậu ___ cho mình.', '“Thông cảm” là hiểu và chia sẻ với hoàn cảnh của người khác.'),
    (14, 'Tán thành', 'Cả nhóm đồng ý với đề xuất trồng thêm cây. Em cũng ___ với ý kiến đó.', '“Tán thành” nghĩa là đồng ý với một ý kiến hoặc đề xuất.'),
    (15, 'Từ chối', 'Bạn rủ em đi chơi, nhưng em bận chăm em nhỏ nên đành ___.', 'Dùng “Từ chối” khi không nhận lời đề nghị hoặc lời mời.'),
    (19, 'Mẹ', 'Cô giáo hỏi ai sinh ra em. Em trả lời đó là ___ của em.', '“Mẹ” chỉ người mẹ, trong tình huống này là người sinh ra em.'),
    (20, 'Bố mẹ', 'Nhà trường mời cả bố và mẹ em tới họp. Em chuyển lời mời cho ___.', '“Bố mẹ” gọi chung bố và mẹ.'),
    (24, 'Anh trai', 'Em giới thiệu con trai của bố mẹ, lớn tuổi hơn em, là ___ của em.', '“Anh trai” chỉ người con trai trong nhà lớn tuổi hơn mình.'),
    (25, 'Đỏ', 'Đèn giao thông chuyển sang màu ___, xe phải dừng lại.', 'Tín hiệu đèn đỏ yêu cầu dừng lại.'),
    (26, 'Xanh dương', 'Em chọn bút màu ___ để tô bầu trời quang đãng trong bức tranh.', '“Xanh dương” là màu xanh thường dùng để vẽ bầu trời quang.'),
    (27, 'Xanh lá', 'Để tô lá cây non, em cần bút màu ___.', '“Xanh lá” là màu xanh thường gặp ở lá cây.'),
    (29, 'Hình tròn', 'Em nhìn một chiếc đĩa tròn từ trên xuống và thấy nó có dạng ___.', '“Hình tròn” là hình dạng nhìn thấy ở mặt đĩa tròn.'),
    (31, 'Hình tam giác', 'Em nối ba đỉnh bằng ba đoạn thẳng để vẽ một ___.', '“Hình tam giác” có ba cạnh và ba đỉnh.'),
    (35, 'Đánh răng', 'Trước khi đi ngủ, em lấy bàn chải và kem để ___.', '“Đánh răng” là hành động làm sạch răng bằng bàn chải.'),
    (36, 'Rửa mặt', 'Vừa ngủ dậy, em dùng nước sạch để ___ cho tỉnh táo.', '“Rửa mặt” là làm sạch vùng mặt bằng nước.'),
    (37, 'Rửa tay', 'Sau khi chơi ngoài sân, em dùng nước và xà phòng để ___ trước khi ăn.', '“Rửa tay” giúp làm sạch bàn tay trước khi ăn.'),
    (38, 'Mặc quần áo', 'Sau khi tắm và lau khô người, em ___ rồi mới ra khỏi phòng.', 'Dùng “Mặc quần áo” để nói về việc khoác đồ lên người.'),
    (41, 'Vui mừng', 'Biết bạn đã khỏi bệnh, em cảm thấy ___ và muốn đến thăm bạn.', '“Vui mừng” diễn tả niềm vui khi nhận được tin tốt.'),
    (46, 'Mệt', 'Chạy nhiều vòng quanh sân, em thấy ___ và cần ngồi nghỉ.', '“Mệt” diễn tả trạng thái cần nghỉ ngơi sau khi mất sức.')
) as seed(id, term, prompt, explanation)
join questions q on q.id = seed.id and q.title = seed.term;
