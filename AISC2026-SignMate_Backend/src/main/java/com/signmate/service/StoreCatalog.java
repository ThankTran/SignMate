package com.signmate.service;

import java.time.LocalDate;
import java.util.List;

final class StoreCatalog {
    enum Action { AI_ATTEMPTS, EQUIP, UNLOCK, TICKET, DONATE, BOX }

    record Item(String sku, String name, int price, Action actionType, String slot, int attempts) {
        boolean isConsumable() {
            return actionType != Action.EQUIP && actionType != Action.UNLOCK;
        }
    }

    static final List<Item> ITEMS = List.of(
        new Item("ai", "Thêm 3 lượt luyện AI", 150, Action.AI_ATTEMPTS, null, 3),
        new Item("ai-single", "1 lượt luyện AI", 60, Action.AI_ATTEMPTS, null, 1),
        new Item("ai-week", "Gói tuần · 10 lượt AI", 450, Action.AI_ATTEMPTS, null, 10),
        new Item("stickers", "Bộ sticker Chào bạn", 120, Action.UNLOCK, null, 0),
        new Item("frame", "Khung hồ sơ Bàn tay vẫy", 350, Action.EQUIP, "frame", 0),
        new Item("freeze", "Vé đóng băng chuỗi", 140, Action.TICKET, null, 0),
        new Item("slow", "Xem mẫu chậm 0,5×", 180, Action.UNLOCK, null, 0),
        new Item("trail", "Hiệu ứng bàn tay", 210, Action.EQUIP, "trail", 0),
        new Item("frame-a1", "Khung cấp A1", 200, Action.EQUIP, "frame", 0),
        new Item("frame-a2", "Khung cấp A2", 300, Action.EQUIP, "frame", 0),
        new Item("frame-b1", "Khung cấp B1", 400, Action.EQUIP, "frame", 0),
        new Item("frame-b2", "Khung cấp B2", 500, Action.EQUIP, "frame", 0),
        new Item("title", "Danh hiệu Người truyền cảm hứng", 260, Action.EQUIP, "title", 0),
        new Item("expression-title", "Danh hiệu Chuyên gia biểu cảm", 310, Action.EQUIP, "title", 0),
        new Item("expressions", "Sticker biểu cảm khuôn mặt", 160, Action.UNLOCK, null, 0),
        new Item("cards", "Bộ thẻ Hẹn bạn luyện ký hiệu", 500, Action.UNLOCK, null, 0),
        new Item("situations", "Thẻ chủ đề giao tiếp nhanh", 190, Action.UNLOCK, null, 0),
        new Item("priority", "Vé ưu tiên ghép cặp", 240, Action.TICKET, null, 0),
        new Item("donate", "Góp điểm tặng một ngày Plus", 1000, Action.DONATE, null, 0),
        new Item("box", "Hộp quà bí ẩn", 200, Action.BOX, null, 0)
    );

    private static final List<String> OFFERS = List.of("stickers", "slow", "trail", "expressions", "situations");

    static String offer(LocalDate day) {
        return OFFERS.get(Math.floorMod(day.toEpochDay(), OFFERS.size()));
    }

    static int price(Item item, LocalDate day) {
        return offer(day).equals(item.sku()) ? item.price() * 4 / 5 : item.price();
    }

    private StoreCatalog() {}
}
