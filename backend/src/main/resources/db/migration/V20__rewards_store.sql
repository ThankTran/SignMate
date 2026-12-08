create table store_wallets (
    user_id uuid primary key references app_users(id) on delete cascade,
    points integer not null default 320 check (points >= 0),
    paid integer not null default 0 check (paid >= 0),
    free_used integer not null default 0 check (free_used between 0 and 2),
    practice_day date,
    points_earned integer not null default 0 check (points_earned >= 0)
);

create table store_inventory (
    user_id uuid not null references store_wallets(user_id) on delete cascade,
    sku varchar(40) not null,
    quantity integer not null check (quantity >= 0),
    primary key (user_id, sku)
);

create table store_equipped (
    user_id uuid not null references store_wallets(user_id) on delete cascade,
    slot varchar(24) not null,
    sku varchar(40) not null,
    primary key (user_id, slot)
);

create table store_redemptions (
    user_id uuid not null references store_wallets(user_id) on delete cascade,
    request_id uuid not null,
    sku varchar(40) not null,
    item_name varchar(128) not null,
    price integer not null check (price >= 0),
    prize varchar(128),
    redeemed_at timestamp with time zone not null default current_timestamp,
    primary key (user_id, request_id)
);
create index ix_store_redemptions_recent on store_redemptions(user_id, redeemed_at desc);
