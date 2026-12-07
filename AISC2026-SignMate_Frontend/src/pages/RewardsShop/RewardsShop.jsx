import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Coins,
  Eye,
  Flame,
  Gift,
  Hand,
  HeartHandshake,
  History,
  MessageCircle,
  Play,
  ScanFace,
  Snowflake,
  Sparkles,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import Avatar from "../../components/ui/Avatar";
import Modal from "../../components/ui/Modal";
import AiFeedbackCard from "../../components/AiPractice/AiFeedbackCard";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { PRACTICE_REWARD, useRewardsStore } from "../../hooks/useRewardsStore";
import { handSign } from "../../services/handSign";
import { uuid } from "../../utils/uuid";
import { ai as aiArt, items, rareSticker } from "./catalog";
import "./RewardsShop.css";

const filters = [
  ["all", "Tất cả"],
  ["tools", "Công cụ học tập"],
  ["profile", "Cá nhân hóa"],
  ["friends", "Luyện cùng bạn"],
  ["community", "Đóng góp xã hội"],
  ["owned", "Đã sở hữu"],
];
const aiFeedback = [
  { region: "right_hand", score: 84, message: "Giữ bàn tay ngang vai khi bắt đầu động tác." },
];
const challenge = "Mỗi người chọn 3 ký hiệu đã học để bạn kia đoán.";

function savingsHint(reward, points) {
  const days = Math.ceil((reward.price - points) / PRACTICE_REWARD);
  if (days <= 1 || reward.price < 400) return null;
  if (reward.id === "donate") return `Gom điểm góp Plus trong khoảng ${days} ngày luyện AI.`;
  if (reward.group === "friends") return `Thêm ${days} ngày luyện AI để đổi bộ thẻ luyện đôi.`;
  return `Tích thêm ${days} ngày luyện AI để mở khung này.`;
}

function ItemPreview({ item, user, thumbnail = false }) {
  if (item.attempts) {
    if (thumbnail)
      return (
        <div className="shop-art shop-art--ai-thumbnail">
          <span className="shop-ai-mark">
            <ScanFace size={37} />
            <Sparkles size={19} />
          </span>
          <strong>+{item.attempts} lượt</strong>
        </div>
      );
    return (
      <div className="shop-art shop-art--ai">
        <span className="shop-ai-example">Ví dụ phản hồi AI</span>
        <AiFeedbackCard feedback={aiFeedback} />
      </div>
    );
  }
  if (item.art === "frame") {
    return (
      <div className="shop-art shop-art--frame">
        <div className="shop-avatar-frame" data-level={item.level}>
          <Avatar user={user} size={70} />
          <span className="shop-wave">{item.level || <Hand size={17} aria-hidden="true" />}</span>
        </div>
      </div>
    );
  }
  if (["stickers", "expressions"].includes(item.art)) {
    return (
      <div className="shop-art shop-art--stickers" aria-label="Mẫu sticker: Chào bạn">
        <div className="shop-sticker">
          <Hand size={31} aria-hidden="true" />
          <strong>
            {item.id === "rare-sticker"
              ? "Cảm ơn!"
              : item.art === "expressions"
                ? "Thật sao?"
                : "Chào bạn!"}
          </strong>
        </div>
      </div>
    );
  }
  if (item.art === "cards")
    return (
      <div className="shop-art shop-art--cards">
        <div className="shop-challenge">
          <MessageCircle size={18} aria-hidden="true" />
          <span>
            {item.id === "situations" ? "Quán cà phê · Hỏi đường · Phỏng vấn" : challenge}
          </span>
        </div>
      </div>
    );
  const Icon = {
    freeze: Snowflake,
    slow: Play,
    trail: Hand,
    title: Sparkles,
    priority: UserRound,
    donate: HeartHandshake,
    box: Gift,
  }[item.art];
  return (
    <div className={`shop-art shop-art--${item.art}`}>
      <Icon size={36} aria-hidden="true" />
      {item.art === "title" && <strong>{item.name.replace("Danh hiệu ", "")}</strong>}
      {item.art === "slow" && <strong>0,5×</strong>}
      {item.art === "donate" && <strong>1 ngày Plus</strong>}
      {item.art === "trail" && (
        <Sparkles className="shop-trail-spark" size={23} aria-hidden="true" />
      )}
    </div>
  );
}

export default function RewardsShop() {
  const user = useCurrentUser();
  const {
    store,
    wallet,
    redeem,
    equip,
    consumeTicket,
    refresh,
    error: loadError,
  } = useRewardsStore();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState("all");
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [pending, setPending] = useState(false);
  const attempts = wallet.free + wallet.paid;
  const practiceQuery = new URLSearchParams({ rewards: "1" });
  const sign = params.get("sign");
  if (sign) practiceQuery.set("sign", sign);
  const practice = `/practice-ai?${practiceQuery}`;
  if (!store)
    return (
      <section className="rewards-shop">
        <h1>Cửa hàng đổi điểm</h1>
        {loadError || pageError ? (
          <>
            <p role="alert">{pageError || loadError.message}</p>
            <button
              className="shop-button shop-button--outline"
              onClick={() => {
                setPageError("");
                refresh().catch((cause) => setPageError(cause.message));
              }}
            >
              Tải lại
            </button>
          </>
        ) : (
          <p role="status">Đang tải cửa hàng…</p>
        )}
      </section>
    );
  const quotes = new Map(store.catalog.map((quote) => [quote.sku, quote]));
  const catalog = items.map((reward) => ({ ...reward, ...quotes.get(reward.id) }));
  const ai = { ...aiArt, ...quotes.get(aiArt.id) };
  const offer = catalog.find((reward) => reward.id === store.dailyOfferSku);
  const frame = catalog.find((reward) => reward.id === "frame");
  const equipped =
    wallet.equipped && typeof wallet.equipped === "object"
      ? wallet.equipped
      : { frame: wallet.equipped };
  const hasItem = (reward) =>
    wallet.owned.includes(reward.id) || (wallet.inventory?.[reward.id] || 0) > 0;
  const shortfall = Math.max(0, frame.price - wallet.points);
  const frameOwned = wallet.owned.includes(frame.id);
  const ownedItems = [...catalog, rareSticker].filter(
    (reward) => !reward.isConsumable && wallet.owned.includes(reward.id),
  );
  const filtered =
    filter === "owned"
      ? ownedItems
      : catalog.filter((reward) => filter === "all" || reward.group === filter);
  const popularCount = Math.max(5, ...catalog.map((reward) => reward.redeemedCount || 0));
  const tabCount = (id) =>
    id === "owned"
      ? ownedItems.length
      : id === "all"
        ? catalog.length
        : catalog.filter((reward) => reward.group === id).length;
  const cheapest = catalog
    .filter(
      (reward) =>
        !hasItem(reward) && !reward.repeatable && !reward.attempts && reward.price <= wallet.points,
    )
    .sort((a, b) => a.price - b.price)[0];
  const spent = wallet.pointsSpent;
  const favorite = Object.values(equipped)
    .map((id) => items.find((reward) => reward.id === id)?.name)
    .find(Boolean);
  const item = dialog?.item;
  const close = () => {
    setDialog(null);
    setError("");
  };
  const buy = (reward) => {
    setError("");
    setDialog({ kind: "confirm", item: reward, requestId: uuid() });
  };
  const preview = (reward) => setDialog({ kind: "preview", item: reward });
  const confirm = async () => {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const { prize } = await redeem(item, dialog.requestId);
      setDialog({ kind: "success", item, prize });
    } catch (cause) {
      setError(cause.message);
      if (cause.status === 409) void refresh().catch(() => {});
    } finally {
      setPending(false);
    }
  };

  const equipItem = async (reward) => {
    setPageError("");
    setError("");
    try {
      await equip(reward);
      close();
    } catch (cause) {
      if (dialog) setError(cause.message);
      else setPageError(cause.message);
    }
  };

  function itemAction(reward) {
    const owned = hasItem(reward);
    const missing = reward.price - wallet.points;
    if (equipped[reward.slot] === reward.id)
      return (
        <span className="shop-state">
          Đang dùng <Check size={17} aria-hidden="true" />
        </span>
      );
    if (owned && reward.slot)
      return (
        <button className="shop-button shop-button--outline" onClick={() => equipItem(reward)}>
          Trang bị ngay
        </button>
      );
    if (owned)
      return (
        <button
          className="shop-button shop-button--owned"
          onClick={() => preview(reward)}
          aria-label={`Đã sở hữu, xem ${reward.name}`}
        >
          Đã sở hữu <Eye size={16} aria-hidden="true" />
        </button>
      );
    if (missing > 0) return <span className="shop-state">Còn thiếu {missing} điểm</span>;
    return (
      <button
        className="shop-button shop-button--primary"
        onClick={() => buy(reward)}
        aria-label={`Đổi ngay ${reward.name}`}
      >
        Đổi ngay <ArrowRight size={16} />
      </button>
    );
  }

  return (
    <div className="rewards-shop">
      {pageError && <p role="alert">{pageError}</p>}
      <header className="shop-header">
        <div>
          <h1>Cửa hàng đổi điểm</h1>
          <p>Dấu ấn của bạn, từ mỗi lần luyện tập.</p>
        </div>
        <button
          className="shop-button shop-button--outline"
          onClick={() => setDialog({ kind: "history" })}
        >
          <History size={18} /> Lịch sử đổi
        </button>
      </header>

      <div className="shop-balance" aria-label="Số dư cửa hàng">
        <div className="shop-balance-points">
          <span className="shop-coin">
            <Hand size={13} aria-hidden="true" />
          </span>
          <span aria-live="polite" aria-atomic="true">
            <strong>{wallet.points}</strong> điểm thưởng
          </span>
        </div>
        <div className="shop-balance-attempts">
          <ScanFace size={20} />
          <span>
            Còn <strong>{attempts}</strong> lượt luyện AI
          </span>
        </div>
        <button className="shop-text-button" onClick={() => setDialog({ kind: "earn" })}>
          Cách kiếm điểm <ArrowRight size={16} />
        </button>
      </div>

      <div className="shop-featured">
        <section className="shop-ai" aria-labelledby="shop-ai-title">
          <div className="shop-ai-copy">
            <p className="shop-feature-label">
              <ScanFace size={18} /> Lượt luyện AI
            </p>
            <h2 id="shop-ai-title">{ai.name}</h2>
            <p>Quay lại ký hiệu bạn đang tập và nhận góp ý cho mỗi clip.</p>
            <button
              className="shop-button shop-button--primary"
              disabled={wallet.points < ai.price}
              onClick={() => buy(ai)}
            >
              {wallet.points < ai.price
                ? `Còn thiếu ${ai.price - wallet.points} điểm`
                : "Đổi 150 điểm"}{" "}
              <ArrowRight size={17} />
            </button>
          </div>
          <ItemPreview item={ai} user={user} />
        </section>

        <section className="shop-goal" aria-labelledby="shop-goal-title">
          <div>
            <h2 id="shop-goal-title">{frame.name}</h2>
            <p>
              {frameOwned
                ? "Đã sở hữu"
                : shortfall
                  ? `Còn ${shortfall} điểm để đổi`
                  : "Bạn đã đủ 350 điểm để đổi."}
            </p>
          </div>
          <ItemPreview item={frame} user={user} />
          {!frameOwned && shortfall > 0 ? (
            <div className="shop-goal-action">
              <strong className="shop-progress-value">
                {wallet.points} / {frame.price} điểm
              </strong>
              <progress value={wallet.points} max={frame.price} aria-label="Tiến độ đổi khung" />
              {!wallet.earned && attempts > 0 && (
                <p>Luyện AI lần đầu hôm nay: +{PRACTICE_REWARD} điểm khi được chấm</p>
              )}
              <Link className="shop-button shop-button--outline" to={practice}>
                Đi luyện tập <ArrowRight size={16} />
              </Link>
            </div>
          ) : (
            itemAction(frame)
          )}
        </section>
      </div>

      {offer && (
        <section className="shop-deal shop-deal--featured" aria-label="Ưu đãi hôm nay">
          <span className="shop-deal-mark">
            <Flame size={24} aria-hidden="true" />
          </span>
          <div>
            <h2>
              Ưu đãi hôm nay <span>−20%</span>
            </h2>
            <p>
              {offer.name} <del>{offer.originalPrice} điểm</del> <strong>{offer.price} điểm</strong>
            </p>
          </div>
          {itemAction(offer)}
        </section>
      )}

      <section className="shop-catalog" aria-labelledby="shop-catalog-title">
        <h2 id="shop-catalog-title">Vật phẩm đổi điểm</h2>
        <div className="shop-filters" role="group" aria-label="Lọc vật phẩm">
          {filters.map(([id, name]) => (
            <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {name} <span className="shop-tab-count">{tabCount(id)}</span>
            </button>
          ))}
        </div>
        {filter === "owned" && wallet.paid > 0 && (
          <div className="shop-deal">
            <strong>Còn {wallet.paid} lượt AI đã đổi</strong>
            <Link className="shop-button shop-button--outline" to={practice}>
              Dùng ngay <ArrowRight size={16} />
            </Link>
          </div>
        )}
        {filtered.length === 0 ? (
          <div className="shop-empty">
            <p>Bạn chưa có vật phẩm nào.</p>
            {cheapest ? (
              <button className="shop-button shop-button--outline" onClick={() => buy(cheapest)}>
                Đổi {cheapest.name} · {cheapest.price} điểm
              </button>
            ) : (
              <Link className="shop-button shop-button--outline" to={practice}>
                Đi luyện tập để kiếm điểm
              </Link>
            )}
          </div>
        ) : (
          <div className="shop-grid">
            {filtered.map((reward) => (
              <article className="shop-item" key={reward.id}>
                <button
                  className="shop-preview-trigger"
                  onClick={() => preview(reward)}
                  aria-label={`Xem trước ${reward.name}`}
                >
                  <ItemPreview item={reward} user={user} thumbnail />
                  {reward.featuredLabel && (
                    <span className={`shop-feature-tag shop-feature-tag--${reward.art}`}>
                      {reward.featuredLabel}
                    </span>
                  )}
                  <span className="shop-preview-caption">Xem trước</span>
                </button>
                <div className="shop-item-copy">
                  <h3>
                    {reward.name}
                    {reward.redeemedCount >= popularCount ? (
                      <span className="shop-badge">Phổ biến</span>
                    ) : (
                      reward.badge && <span className="shop-badge">{reward.badge}</span>
                    )}
                  </h3>
                  <p>{reward.description}</p>
                  {reward.redeemedCount > 0 && (
                    <p className="shop-redemption-count">
                      <UsersRound size={15} aria-hidden="true" />{" "}
                      {reward.redeemedCount.toLocaleString("vi-VN")} lượt đổi
                    </p>
                  )}
                  {reward.price > wallet.points && !hasItem(reward) && (
                    <div className="shop-goal-action">
                      <progress
                        value={wallet.points}
                        max={reward.price}
                        aria-label={`Tiến độ đổi ${reward.name}`}
                      />
                      {reward.earnHint && attempts > 0 && (
                        <Link className="shop-earn-link" to={practice}>
                          {savingsHint(reward, wallet.points) || reward.earnHint}
                        </Link>
                      )}
                      {(!reward.earnHint || attempts === 0) &&
                        savingsHint(reward, wallet.points) && (
                          <p>{savingsHint(reward, wallet.points)}</p>
                        )}
                    </div>
                  )}
                  <div className="shop-item-bottom">
                    <strong>
                      <Coins size={16} />{" "}
                      {filter === "owned" && reward.stock
                        ? `${wallet.inventory[reward.id]} vé`
                        : reward.price
                          ? `${reward.price} điểm`
                          : "Quà bí ẩn"}
                    </strong>
                    {itemAction(reward)}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <p className="shop-preview-note">
        Điểm cửa hàng tách riêng với XP. Ghép cặp, bảo vệ chuỗi và tặng Plus đang là tính năng mô
        phỏng.
      </p>

      <Modal
        open={Boolean(dialog)}
        onClose={pending ? undefined : close}
        labelledBy="shop-dialog-title"
        className="shop-dialog"
      >
        <button className="shop-dialog-close" disabled={pending} onClick={close} aria-label="Đóng">
          <X size={22} />
        </button>
        {dialog?.kind === "history" && (
          <>
            <h2 id="shop-dialog-title">Lịch sử đổi</h2>
            <dl className="shop-receipt">
              <div>
                <dt>Điểm đã kiếm</dt>
                <dd>{wallet.pointsEarned ?? (wallet.earned ? PRACTICE_REWARD : 0)}</dd>
              </div>
              <div>
                <dt>Điểm đã tiêu</dt>
                <dd>{spent}</dd>
              </div>
              <div>
                <dt>Vật phẩm đang trang bị</dt>
                <dd>{favorite || "Chưa có"}</dd>
              </div>
            </dl>
            {wallet.history.length ? (
              <ul className="shop-history">
                {wallet.history.map((entry, index) => (
                  <li key={`${entry.at}-${index}`}>
                    <span>
                      {entry.name}
                      <small>{new Date(entry.at).toLocaleDateString("vi-VN")}</small>
                      {entry.prize && <small>{entry.prize}</small>}
                    </span>
                    <strong>−{entry.price} điểm</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Bạn chưa đổi phần thưởng nào.</p>
            )}
          </>
        )}
        {dialog?.kind === "earn" && (
          <>
            <h2 id="shop-dialog-title">Cách kiếm điểm</h2>
            <p>
              Nhận {PRACTICE_REWARD} điểm khi AI chấm thành công clip đầu tiên trong ngày theo giờ
              Việt Nam.
            </p>
            <Link className="shop-button shop-button--primary" to={practice}>
              Đi luyện tập <ArrowRight size={17} />
            </Link>
          </>
        )}
        {dialog?.kind === "confirm" && (
          <>
            <h2 id="shop-dialog-title">Xác nhận đổi điểm</h2>
            <ItemPreview item={item} user={user} />
            <h3>{item.name}</h3>
            {item.id === "box" && (
              <p>
                70% nhận từ 1–5 lượt AI, 20% nhận sticker hiếm, 10% hoàn 100 điểm. Nếu đã có sticker
                hiếm, nhánh sticker hoàn 100 điểm.
              </p>
            )}
            {item.id === "donate" && (
              <p>Giao dịch mô phỏng, không phát hành hoặc chuyển gói Plus thật.</p>
            )}
            <dl className="shop-receipt">
              <div>
                <dt>Điểm sử dụng</dt>
                <dd>{item.price} điểm</dd>
              </div>
              <div>
                <dt>Số dư điểm</dt>
                <dd>
                  {wallet.points} → {wallet.points - item.price}
                </dd>
              </div>
              {item.attempts && (
                <div>
                  <dt>Lượt luyện AI</dt>
                  <dd>
                    {attempts} → {attempts + item.attempts}
                  </dd>
                </div>
              )}
            </dl>
            {error && <p role="alert">{error}</p>}
            <div className="shop-dialog-actions">
              <button
                className="shop-button shop-button--outline"
                disabled={pending}
                onClick={close}
              >
                Quay lại
              </button>
              <button
                className="shop-button shop-button--primary"
                disabled={pending}
                onClick={confirm}
              >
                {pending ? "Đang đổi…" : `Đổi ${item.price} điểm`}
              </button>
            </div>
          </>
        )}
        {dialog?.kind === "success" && (
          <>
            <h2 id="shop-dialog-title">
              {item.attempts
                ? `Đã thêm ${item.attempts} lượt luyện AI`
                : item.id === "box"
                  ? "Đã mở hộp quà"
                  : "Đổi điểm thành công"}
            </h2>
            <ItemPreview item={item} user={user} />
            {dialog.prize && (
              <p role="status">
                <strong>{dialog.prize}</strong>
              </p>
            )}
            {error && <p role="alert">{error}</p>}
            <p>
              Còn {wallet.points} điểm thưởng{item.attempts ? ` và ${attempts} lượt luyện AI` : ""}.
            </p>
            {item.attempts ? (
              <Link className="shop-button shop-button--primary" to={practice}>
                Luyện tiếp <ArrowRight size={17} />
              </Link>
            ) : item.slot ? (
              <button className="shop-button shop-button--primary" onClick={() => equipItem(item)}>
                Trang bị ngay
              </button>
            ) : !item.repeatable ? (
              <button className="shop-button shop-button--primary" onClick={() => preview(item)}>
                Dùng ngay
              </button>
            ) : (
              <button className="shop-button shop-button--outline" onClick={close}>
                Về cửa hàng
              </button>
            )}
          </>
        )}
        {dialog?.kind === "preview" && (
          <>
            <h2 id="shop-dialog-title">{item.name}</h2>
            <ItemPreview item={item} user={user} />
            <p>{item.description}</p>
            {item.id === "slow" && hasItem(item) && (
              <video
                className="shop-sample-video"
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={(event) => {
                  event.currentTarget.playbackRate = 0.5;
                }}
              >
                <source src={handSign.sample("Ban ngày")} type="video/webm" />
              </video>
            )}
            {item.art === "cards" && hasItem(item) && (
              <Link className="shop-button shop-button--outline" to="/video">
                Mở phòng luyện cùng bạn
              </Link>
            )}
            {item.stock && hasItem(item) && (
              <button
                className="shop-button shop-button--outline"
                onClick={async () => {
                  try {
                    await consumeTicket(item.id);
                    setDialog({ kind: "ticket", item });
                  } catch (cause) {
                    setError(cause.message);
                  }
                }}
              >
                Dùng thử 1 vé
              </button>
            )}
            {error && <p role="alert">{error}</p>}
            {!hasItem(item) && item.price <= wallet.points && (
              <button className="shop-button shop-button--primary" onClick={() => buy(item)}>
                Đổi {item.price} điểm
              </button>
            )}
          </>
        )}
        {dialog?.kind === "ticket" && (
          <>
            <h2 id="shop-dialog-title">{item.name}</h2>
            <p>
              {item.id === "freeze"
                ? "Đã dùng một vé bảo vệ chuỗi trong bản mô phỏng."
                : "Đã dùng một vé ghép cặp trong bản mô phỏng."}
            </p>
            <button className="shop-button shop-button--outline" onClick={close}>
              Đóng
            </button>
          </>
        )}
      </Modal>
    </div>
  );
}
