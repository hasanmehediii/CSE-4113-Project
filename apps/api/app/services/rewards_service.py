"""Server-side citizen rewards, badges, and monthly/all-time leaderboard built on point_entries."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.civic import PointEntry, now
from app.models.user import User

DHAKA_TZ = ZoneInfo("Asia/Dhaka")

BADGE_RULES: tuple[dict[str, Any], ...] = (
    {
        "code": "first_verified",
        "metric": "verified_reports",
        "target": 1,
        "title_en": "First Verified Report",
        "title_bn": "প্রথম যাচাইকৃত অভিযোগ",
        "description_en": "Earn your first point from a community-verified report or witness submission.",
        "description_bn": "সম্প্রদায়-যাচাইকৃত অভিযোগ বা সাক্ষ্য থেকে প্রথম পয়েন্ট অর্জন করুন।",
    },
    {
        "code": "community_verifier",
        "metric": "confirmations",
        "target": 5,
        "title_en": "Community Verifier",
        "title_bn": "কমিউনিটি যাচাইকারী",
        "description_en": "Earn 5 points by confirming real reports and completed repairs.",
        "description_bn": "সঠিক অভিযোগ ও সম্পন্ন কাজ যাচাই করে ৫ পয়েন্ট অর্জন করুন।",
    },
    {
        "code": "neighborhood_guardian",
        "metric": "total_points",
        "target": 10,
        "title_en": "Neighbourhood Guardian",
        "title_bn": "এলাকার প্রহরী",
        "description_en": "Reach 10 total verified community points.",
        "description_bn": "মোট ১০টি যাচাইকৃত কমিউনিটি পয়েন্ট অর্জন করুন।",
    },
    {
        "code": "civic_champion",
        "metric": "total_points",
        "target": 25,
        "title_en": "Civic Champion",
        "title_bn": "নাগরিক চ্যাম্পিয়ন",
        "description_en": "Reach 25 total verified community points.",
        "description_bn": "মোট ২৫টি যাচাইকৃত কমিউনিটি পয়েন্ট অর্জন করুন।",
    },
    {
        "code": "dhaka_steward",
        "metric": "total_points",
        "target": 50,
        "title_en": "Dhaka Steward",
        "title_bn": "ঢাকার অভিভাবক",
        "description_en": "Reach 50 total verified community points.",
        "description_bn": "মোট ৫০টি যাচাইকৃত কমিউনিটি পয়েন্ট অর্জন করুন।",
    },
)

LEADERBOARD_RULES = {
    "blocked_accounts": "Blocked accounts are excluded from public leaderboards.",
    "blocked_accounts_bn": "ব্লক করা অ্যাকাউন্ট পাবলিক লিডারবোর্ডে দেখানো হয় না।",
    "unverified_and_disputed": (
        "Only verified reports, confirmed resolutions, and responsible confirmations earn points. "
        "Unverified, disputed, or false reports never inflate leaderboard totals."
    ),
    "unverified_and_disputed_bn": (
        "শুধু যাচাইকৃত অভিযোগ, নিশ্চিত সমাধান এবং দায়িত্বশীল যাচাইয়ে পয়েন্ট যোগ হয়। "
        "অযাচাইকৃত, বিতর্কিত বা অসত্য অভিযোগ লিডারবোর্ডের পয়েন্ট বাড়ায় না।"
    ),
}


def dhaka_month_window(ts: int | None = None) -> tuple[int, str]:
    current = datetime.fromtimestamp(ts if ts is not None else now(), tz=UTC).astimezone(
        DHAKA_TZ
    )
    month_start = current.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return int(month_start.astimezone(UTC).timestamp()), current.strftime("%Y-%m")


def _breakdown_from_reasons(reason_totals: dict[str, int]) -> dict[str, int]:
    verified_reports = (
        reason_totals.get("report_verified", 0)
        + reason_totals.get("complaint", 0)
        + reason_totals.get("road_update", 0)
    )
    report_confirmations = reason_totals.get("report_confirmation", 0)
    resolution_verifications = reason_totals.get("resolution_verification", 0)
    resolutions_completed = reason_totals.get("resolution_confirmed", 0)
    forfeitures = (
        reason_totals.get("false_report_forfeiture", 0)
        + reason_totals.get("resolution_disputed", 0)
    )
    restorations = reason_totals.get("moderation_restoration", 0)
    known_keys = {
        "report_verified",
        "complaint",
        "road_update",
        "report_confirmation",
        "resolution_verification",
        "resolution_confirmed",
        "false_report_forfeiture",
        "resolution_disputed",
        "moderation_restoration",
    }
    other = sum(val for key, val in reason_totals.items() if key not in known_keys)
    return {
        "verified_reports": verified_reports,
        "report_confirmations": report_confirmations,
        "resolution_verifications": resolution_verifications,
        "resolutions_completed": resolutions_completed,
        "forfeitures": forfeitures,
        "restorations": restorations,
        "other": other,
    }


def compute_badges(balance: int, breakdown: dict[str, int]) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
    metrics = {
        "verified_reports": max(0, breakdown["verified_reports"]),
        "confirmations": max(
            0, breakdown["report_confirmations"] + breakdown["resolution_verifications"]
        ),
        "total_points": max(0, balance),
    }
    badges: list[dict[str, Any]] = []
    next_badge: dict[str, Any] | None = None
    for rule in BADGE_RULES:
        current = metrics[rule["metric"]]
        target = rule["target"]
        earned = current >= target
        progress_percent = min(100, int((current / target) * 100)) if target > 0 else 100
        item = {
            "code": rule["code"],
            "title_en": rule["title_en"],
            "title_bn": rule["title_bn"],
            "description_en": rule["description_en"],
            "description_bn": rule["description_bn"],
            "earned": earned,
            "current": min(current, target),
            "target": target,
            "remaining": max(0, target - current),
            "progress_percent": progress_percent,
        }
        badges.append(item)
        if not earned and next_badge is None:
            next_badge = item
    return badges, next_badge


def _ranked_citizens(db: Session, since: int | None = None) -> list[tuple[str, str, int]]:
    query = (
        select(
            User.id,
            User.name,
            func.coalesce(func.sum(PointEntry.delta), 0).label("points"),
            func.min(PointEntry.created_at).label("first_at"),
        )
        .join(PointEntry, PointEntry.user_id == User.id)
        .where(
            User.role == "citizen",
            User.is_active.is_(True),
            User.email_verified.is_(True),
        )
    )
    if since is not None:
        query = query.where(PointEntry.created_at >= since)
    rows = db.execute(
        query.group_by(User.id, User.name)
        .having(func.coalesce(func.sum(PointEntry.delta), 0) > 0)
        .order_by(
            func.coalesce(func.sum(PointEntry.delta), 0).desc(),
            func.min(PointEntry.created_at).asc(),
            User.id.asc(),
        )
    ).all()
    return [(uid, name, int(pts)) for uid, name, pts, _ in rows]


def _reason_totals_for_users(
    db: Session, user_ids: list[str], since: int | None = None
) -> dict[str, dict[str, int]]:
    if not user_ids:
        return {}
    query = (
        select(
            PointEntry.user_id,
            PointEntry.reason,
            func.coalesce(func.sum(PointEntry.delta), 0),
        )
        .where(PointEntry.user_id.in_(user_ids))
    )
    if since is not None:
        query = query.where(PointEntry.created_at >= since)
    rows = db.execute(query.group_by(PointEntry.user_id, PointEntry.reason)).all()
    result: dict[str, dict[str, int]] = {uid: {} for uid in user_ids}
    for uid, reason, total in rows:
        result.setdefault(uid, {})[reason] = int(total)
    return result


def user_rewards_summary(db: Session, user_id: str) -> dict[str, Any]:
    month_start, month_label = dhaka_month_window()
    all_reasons = _reason_totals_for_users(db, [user_id]).get(user_id, {})
    monthly_reasons = _reason_totals_for_users(db, [user_id], since=month_start).get(user_id, {})
    balance = sum(all_reasons.values())
    monthly_points = sum(monthly_reasons.values())
    breakdown = _breakdown_from_reasons(all_reasons)
    monthly_breakdown = _breakdown_from_reasons(monthly_reasons)
    badges, next_badge = compute_badges(balance, breakdown)

    all_ranked = _ranked_citizens(db)
    monthly_ranked = _ranked_citizens(db, since=month_start)
    all_time_rank = next((idx + 1 for idx, (uid, _, _) in enumerate(all_ranked) if uid == user_id), None)
    monthly_rank = next(
        (idx + 1 for idx, (uid, _, _) in enumerate(monthly_ranked) if uid == user_id), None
    )

    return {
        "user_id": user_id,
        "balance": balance,
        "monthly_points": monthly_points,
        "month_label": month_label,
        "all_time_rank": all_time_rank,
        "monthly_rank": monthly_rank,
        "breakdown": breakdown,
        "monthly_breakdown": monthly_breakdown,
        "badges": badges,
        "earned_badge_count": sum(1 for b in badges if b["earned"]),
        "next_badge": next_badge,
    }


def leaderboard(
    db: Session,
    *,
    period: str = "all_time",
    limit: int = 20,
    offset: int = 0,
    viewer_id: str | None = None,
) -> dict[str, Any]:
    month_start, month_label = dhaka_month_window()
    since = month_start if period == "monthly" else None
    ranked = _ranked_citizens(db, since=since)
    total = len(ranked)
    page_rows = ranked[offset : offset + limit]
    page_ids = [uid for uid, _, _ in page_rows]
    # Badges are always computed from all-time ledger so badges never disappear on a new month.
    all_reasons = _reason_totals_for_users(db, page_ids)
    period_reasons = _reason_totals_for_users(db, page_ids, since=since) if since else all_reasons

    items: list[dict[str, Any]] = []
    for index, (uid, name, pts) in enumerate(page_rows):
        all_bd = _breakdown_from_reasons(all_reasons.get(uid, {}))
        period_bd = _breakdown_from_reasons(period_reasons.get(uid, {}))
        all_balance = sum(all_reasons.get(uid, {}).values())
        badges, _ = compute_badges(all_balance, all_bd)
        items.append(
            {
                "rank": offset + index + 1,
                "user_id": uid,
                "name": name,
                "points": pts,
                "breakdown": period_bd,
                "badges": [
                    {"code": b["code"], "title_en": b["title_en"], "title_bn": b["title_bn"]}
                    for b in badges
                    if b["earned"]
                ],
            }
        )

    return {
        "period": period,
        "month_label": month_label,
        "total": total,
        "limit": limit,
        "offset": offset,
        "rules": LEADERBOARD_RULES,
        "items": items,
        "me": user_rewards_summary(db, viewer_id) if viewer_id else None,
    }


def mayor_rewards_analytics(db: Session) -> dict[str, Any]:
    month_start, month_label = dhaka_month_window()
    all_ranked = _ranked_citizens(db)
    monthly_ranked = _ranked_citizens(db, since=month_start)

    reason_rows = db.execute(
        select(PointEntry.reason, func.coalesce(func.sum(PointEntry.delta), 0))
        .group_by(PointEntry.reason)
    ).all()
    by_reason = {reason: int(total) for reason, total in reason_rows}

    blocked_accounts = int(
        db.scalar(select(func.count()).select_from(User).where(User.is_active.is_(False))) or 0
    )

    # Badge distribution across active ranked citizens.
    all_ids = [uid for uid, _, _ in all_ranked]
    all_reasons = _reason_totals_for_users(db, all_ids)
    badge_counts = {rule["code"]: 0 for rule in BADGE_RULES}
    for uid, _, pts in all_ranked:
        bd = _breakdown_from_reasons(all_reasons.get(uid, {}))
        badges, _ = compute_badges(pts, bd)
        for b in badges:
            if b["earned"]:
                badge_counts[b["code"]] += 1

    return {
        "month_label": month_label,
        "active_ranked_citizens": len(all_ranked),
        "monthly_active_citizens": len(monthly_ranked),
        "blocked_accounts_excluded": blocked_accounts,
        "by_reason": by_reason,
        "forfeited_points": abs(
            min(0, by_reason.get("false_report_forfeiture", 0))
            + min(0, by_reason.get("resolution_disputed", 0))
        ),
        "monthly_leaders": [
            {"rank": i + 1, "id": uid, "name": name, "points": pts}
            for i, (uid, name, pts) in enumerate(monthly_ranked[:10])
        ],
        "all_time_leaders": [
            {"rank": i + 1, "id": uid, "name": name, "points": pts}
            for i, (uid, name, pts) in enumerate(all_ranked[:10])
        ],
        "badge_counts": badge_counts,
        "rules": LEADERBOARD_RULES,
    }
