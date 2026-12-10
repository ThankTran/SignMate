create table ai_practice_exams (
    id uuid primary key,
    user_id uuid not null references app_users(id) on delete cascade,
    goal varchar(20) not null,
    current_question integer not null default 0,
    created_at timestamp with time zone not null default current_timestamp
);

create index ai_practice_exams_user on ai_practice_exams(user_id, created_at);

create table ai_practice_questions (
    id uuid primary key,
    exam_id uuid not null references ai_practice_exams(id) on delete cascade,
    position integer not null,
    label varchar(150) not null,
    situation varchar(240) not null,
    result_json text,
    score double precision,
    unique (exam_id, position),
    unique (exam_id, label)
);

create table ai_practice_receipts (
    question_id uuid not null references ai_practice_questions(id) on delete cascade,
    request_id uuid not null,
    result_json text not null,
    primary key (question_id, request_id)
);
