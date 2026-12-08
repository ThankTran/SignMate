package com.signmate.service;

import com.signmate.api.ApiException;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class StoreService {
    private static final int DAILY_FREE = 2;
    private static final int PRACTICE_REWARD = 30;
    private final UserService users;
    private final JdbcTemplate jdbc;

    public StoreService(UserService users, JdbcTemplate jdbc) {
        this.users = users;
        this.jdbc = jdbc;
    }

    public record Wallet(int points, int free, int paid, boolean earned, int pointsEarned,
                         long pointsSpent, List<String> owned, Map<String, Integer> inventory,
                         Map<String, String> equipped, List<Map<String, Object>> history) {}
    public record Quote(String sku, int price, int originalPrice, String actionType,
                        boolean isConsumable, String earnHint, long redeemedCount) {}
    public record Store(Wallet wallet, List<Quote> catalog, String dailyOfferSku) {}
    public record Redemption(Store store, String prize) {}

    private record Balance(int points, int paid, int usedToday, int pointsEarned) {}
    private record Prize(int points, int attempts, String sku, String text) {}

    public Store state() {
        UUID user = lockWallet();
        return view(user, today());
    }

    public Redemption redeem(String sku, UUID requestId, Integer expectedPrice) {
        UUID user = lockWallet();
        LocalDate day = today();
        var existing = jdbc.queryForList(
            "select sku, prize from store_redemptions where user_id=? and request_id=?", user, requestId);
        if (!existing.isEmpty()) {
            var receipt = existing.get(0);
            if (!sku.equals(receipt.get("sku"))) {
                throw ApiException.conflict("STORE_REQUEST_REUSED", "Mã giao dịch đã dùng cho vật phẩm khác.");
            }
            return new Redemption(view(user, day), (String) receipt.get("prize"));
        }

        var item = item(sku);
        int price = StoreCatalog.price(item, day);
        if (expectedPrice != null && expectedPrice != price) {
            throw ApiException.conflict("STORE_PRICE_CHANGED", "Giá đã thay đổi. Vui lòng xem lại trước khi đổi.");
        }
        if (balance(user, day).points < price) {
            throw ApiException.conflict("STORE_INSUFFICIENT_POINTS", "Bạn chưa đủ điểm thưởng.");
        }
        if (!item.isConsumable() && quantity(user, sku) > 0) {
            throw ApiException.conflict("STORE_ALREADY_OWNED", "Bạn đã sở hữu vật phẩm này.");
        }

        Prize prize = item.actionType() == StoreCatalog.Action.BOX ? drawPrize(user) : new Prize(0, 0, null, null);
        jdbc.update("update store_wallets set points=points-?+?, paid=paid+? where user_id=?",
            price, prize.points, item.attempts() + prize.attempts, user);
        if (!item.isConsumable() || item.actionType() == StoreCatalog.Action.TICKET) addInventory(user, sku);
        if (prize.sku != null) addInventory(user, prize.sku);
        jdbc.update("""
            insert into store_redemptions (user_id, request_id, sku, item_name, price, prize)
            values (?, ?, ?, ?, ?, ?)
            """, user, requestId, sku, item.name(), price, prize.text);
        return new Redemption(view(user, day), prize.text);
    }

    public Store equip(String sku) {
        UUID user = lockWallet();
        var item = item(sku);
        if (item.slot() == null || quantity(user, sku) == 0) {
            throw ApiException.conflict("STORE_NOT_EQUIPPABLE", "Bạn chưa thể trang bị vật phẩm này.");
        }
        if (jdbc.update("update store_equipped set sku=? where user_id=? and slot=?", sku, user, item.slot()) == 0) {
            jdbc.update("insert into store_equipped (user_id, slot, sku) values (?, ?, ?)", user, item.slot(), sku);
        }
        return view(user, today());
    }

    public Store useDemoTicket(String sku) {
        UUID user = lockWallet();
        if (item(sku).actionType() != StoreCatalog.Action.TICKET ||
            jdbc.update("update store_inventory set quantity=quantity-1 where user_id=? and sku=? and quantity>0", user, sku) == 0) {
            throw ApiException.conflict("STORE_NO_TICKET", "Bạn không còn vé này.");
        }
        return view(user, today());
    }

    public void requireAttempt() {
        UUID user = lockWallet();
        checkAttempt(balance(user, today()));
    }

    public Store recordGradedAttempt() {
        UUID user = lockWallet();
        LocalDate day = today();
        var wallet = balance(user, day);
        checkAttempt(wallet);
        boolean useFree = wallet.usedToday < DAILY_FREE;
        int earned = wallet.usedToday == 0 ? PRACTICE_REWARD : 0;
        jdbc.update("""
            update store_wallets set practice_day=?, free_used=?, paid=paid-?,
            points=points+?, points_earned=points_earned+? where user_id=?
            """, day, wallet.usedToday + (useFree ? 1 : 0), useFree ? 0 : 1, earned, earned, user);
        return view(user, day);
    }

    private void checkAttempt(Balance wallet) {
        if (wallet.usedToday >= DAILY_FREE && wallet.paid == 0) {
            throw ApiException.conflict("STORE_NO_ATTEMPTS", "Bạn đã hết lượt luyện AI.");
        }
    }

    private UUID lockWallet() {
        UUID user = users.currentForUpdate().id;
        if (jdbc.queryForObject("select count(*) from store_wallets where user_id=?", Integer.class, user) == 0) {
            jdbc.update("insert into store_wallets (user_id) values (?)", user);
        }
        return user;
    }

    private LocalDate today() { return LocalDate.now(users.zone()); }

    private StoreCatalog.Item item(String sku) {
        return StoreCatalog.ITEMS.stream().filter(item -> item.sku().equals(sku)).findFirst()
            .orElseThrow(() -> ApiException.missing("Vật phẩm"));
    }

    private Balance balance(UUID user, LocalDate day) {
        return jdbc.queryForObject("select * from store_wallets where user_id=?", (row, index) ->
            new Balance(row.getInt("points"), row.getInt("paid"),
                day.equals(row.getObject("practice_day", LocalDate.class)) ? row.getInt("free_used") : 0,
                row.getInt("points_earned")), user);
    }

    private int quantity(UUID user, String sku) {
        return jdbc.queryForObject("select coalesce(sum(quantity),0) from store_inventory where user_id=? and sku=?",
            Integer.class, user, sku);
    }

    private void addInventory(UUID user, String sku) {
        if (jdbc.update("update store_inventory set quantity=quantity+1 where user_id=? and sku=?", user, sku) == 0) {
            jdbc.update("insert into store_inventory (user_id,sku,quantity) values (?,?,1)", user, sku);
        }
    }

    private Prize drawPrize(UUID user) {
        int roll = ThreadLocalRandom.current().nextInt(100);
        if (roll < 70) {
            int count = ThreadLocalRandom.current().nextInt(1, 6);
            return new Prize(0, count, null, "+" + count + " lượt luyện AI");
        }
        if (roll < 90 && quantity(user, "rare-sticker") == 0) {
            return new Prize(0, 0, "rare-sticker", "Sticker hiếm Cảm ơn");
        }
        return new Prize(100, 0, null, "Hoàn lại 100 điểm");
    }

    private Store view(UUID user, LocalDate day) {
        var balance = balance(user, day);
        Map<String, Integer> inventory = new LinkedHashMap<>();
        jdbc.query("select sku, quantity from store_inventory where user_id=? and quantity>0",
            row -> { inventory.put(row.getString("sku"), row.getInt("quantity")); }, user);
        Map<String, String> equipped = new LinkedHashMap<>();
        jdbc.query("select slot, sku from store_equipped where user_id=?",
            row -> { equipped.put(row.getString("slot"), row.getString("sku")); }, user);
        var owned = inventory.keySet().stream().filter(sku -> sku.equals("rare-sticker") || !item(sku).isConsumable()).toList();
        var history = jdbc.queryForList("""
            select sku as id, item_name as name, price, prize, redeemed_at as at
            from store_redemptions where user_id=? order by redeemed_at desc, request_id desc limit 100
            """, user);
        long spent = jdbc.queryForObject("select coalesce(sum(price),0) from store_redemptions where user_id=?", Long.class, user);
        int free = DAILY_FREE - balance.usedToday;
        boolean earned = balance.usedToday > 0;
        Map<String, Long> redeemedCounts = new HashMap<>();
        jdbc.query("select sku, count(*) as total from store_redemptions group by sku",
            row -> { redeemedCounts.put(row.getString("sku"), row.getLong("total")); });
        var catalog = StoreCatalog.ITEMS.stream().map(item -> {
            int price = StoreCatalog.price(item, day);
            String hint = earned || price <= balance.points ? "" : "Luyện AI hôm nay để nhận +30 điểm";
            if (!earned && price > balance.points && price - balance.points <= PRACTICE_REWARD) {
                hint = "Luyện AI hôm nay (+30 điểm) để đủ đổi";
            }
            return new Quote(item.sku(), price, item.price(), item.actionType().name(),
                item.isConsumable(), hint, redeemedCounts.getOrDefault(item.sku(), 0L));
        }).toList();
        return new Store(new Wallet(balance.points, free, balance.paid, earned, balance.pointsEarned,
            spent, owned, inventory, equipped, history), catalog, StoreCatalog.offer(day));
    }
}
