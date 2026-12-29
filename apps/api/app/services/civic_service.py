"""Business rules; every mutation participates in the request's PostgreSQL transaction."""

import math

from fastapi import HTTPException
from sqlalchemy import and_, case, func, or_, select, update
from sqlalchemy.orm import Session, aliased

from app.models.civic import (
    Assignment,
    Category,
    Complaint,
    ComplaintImage,
    ComplaintPrediction,
    ComplaintVote,
    FalseReport,
    ModerationCase,
    Notification,
    OutboxEvent,
    PointEntry,
    Resolution,
    ResolutionVote,
    Road,
    WorkerApplication,
    WorkerLocation,
    now,
)
from app.models.user import AuthSession, User
from app.services.media_service import claim_media_uploads
from app.services.urgency import RECENT_MINUTES, UrgencyFeatures, rank_candidates

OPEN = ("open", "assigned", "awaiting_confirmation", "disputed")
INCIDENT_RADIUS_KM = 0.08
INCIDENT_WINDOW_SECONDS = 86400
# A report earns points only after others confirm it: 5 verified citizens or 3 approved workers.
VERIFY_CITIZEN_LIKES = 5
VERIFY_WORKER_CONFIRMATIONS = 3
REPORT_POINTS = 1
# This many citizen dislikes send the report to an administrator, who may block the reporter.
DISLIKES_FOR_REVIEW = 5


def event(db, event_type, aggregate_id, **payload):
    db.add(OutboxEvent(event_type=event_type, aggregate_id=aggregate_id, payload=payload))


def notify(db, user_id, complaint_id, event_kind, source_key):
    """Persist an idempotent in-transaction notification keyed by transition, event kind, and recipient."""
    if db.scalar(select(Notification.id).where(Notification.source_key == source_key)):
        return None
    row = Notification(
        user_id=user_id,
        complaint_id=complaint_id,
        event_kind=event_kind,
        source_key=source_key,
    )
    db.add(row)
    return row


def get_complaint(db, complaint_id, lock=False):
    if lock:
        # Always lock the incident before work/votes, even when opened through a
        # corroborating report. Group membership is immutable after submission.
        parent = db.scalar(select(Complaint.incident_id).where(Complaint.id == complaint_id))
        complaint_id = parent or complaint_id
    query = select(Complaint).where(Complaint.id == complaint_id)
    row = db.scalar(
        query.with_for_update().execution_options(populate_existing=True) if lock else query
    )
    if not row:
        raise HTTPException(404, "Complaint not found")
    return row


def incident_members(incident_id):
    return or_(Complaint.id == incident_id, Complaint.incident_id == incident_id)


def incident_root():
    """The incident a report belongs to (its own id for an original report or road update)."""
    return func.coalesce(Complaint.incident_id, Complaint.id)


def under_dislike_review():
    """Unverified reports that 5 citizens disliked wait for the mayor before they count again."""
    root = aliased(Complaint)
    return (
        select(ModerationCase.id)
        .join(root, root.id == ModerationCase.complaint_id)
        .where(
            ModerationCase.complaint_id == incident_root(),
            ModerationCase.kind == "disliked_report",
            ModerationCase.status == "open",
            root.verified_at.is_(None),
        )
        .exists()
    )


def report_counts_on_map():
    """A report shapes live road conditions only while its author is not blocked and it is
    not under dislike review. False reports are excluded separately by status."""
    author = aliased(User)
    active_author = (
        select(author.id)
        .where(author.id == Complaint.author_id, author.is_active.is_(True))
        .exists()
    )
    return and_(active_author, ~under_dislike_review())


def incident_counts_on_map():
    """Like report_counts_on_map, for an incident row: it counts while any reporter is active."""
    member, author = aliased(Complaint), aliased(User)
    active_reporter = (
        select(member.id)
        .join(author, author.id == member.author_id)
        .where(
            or_(member.id == Complaint.id, member.incident_id == Complaint.id),
            author.is_active.is_(True),
        )
        .exists()
    )
    return and_(active_reporter, ~under_dislike_review())


def active_complaint_reports():
    """Reports that count toward an open job, attributed to its canonical road."""
    root = aliased(Complaint)
    return (
        select(
            root.id.label("incident_id"),
            root.road_id.label("road_id"),
            Complaint.author_id,
            Complaint.created_at,
        )
        .join(root, root.id == incident_root())
        .where(
            root.kind == "complaint",
            root.status.in_(OPEN),
            Complaint.kind == "complaint",
            Complaint.status.in_(OPEN),
            report_counts_on_map(),
        )
    )


def road_complaint_counts(reports, cutoff=None):
    query = (
        select(
            reports.c.road_id,
            func.count().label("report_count"),
            func.count(reports.c.incident_id.distinct()).label("incident_count"),
        )
        .where(reports.c.road_id.is_not(None))
        .group_by(reports.c.road_id)
    )
    if cutoff is None:
        return query
    recent_author = case((reports.c.created_at >= cutoff, reports.c.author_id))
    return query.add_columns(
        func.count(reports.c.author_id.distinct()).label("reporters"),
        func.count(recent_author.distinct()).label("recent_reporters"),
    )


def rank_incidents(db, candidates, limit, offset, *, keep_unscored=False):
    timestamp = now()
    ids = candidates.with_only_columns(Complaint.id).order_by(None).cte("queue_candidates")
    reports = active_complaint_reports().cte("active_complaint_reports")
    witnesses = (
        select(reports.c.incident_id, func.count(reports.c.author_id.distinct()).label("reporters"))
        .where(reports.c.incident_id.in_(select(ids.c.id)))
        .group_by(reports.c.incident_id)
        .subquery()
    )
    roads = road_complaint_counts(reports, timestamp - RECENT_MINUTES * 60).subquery()
    query = (
        select(
            Complaint,
            Category.base_priority,
            witnesses.c.reporters,
            roads.c.recent_reporters,
            roads.c.incident_count,
            roads.c.reporters,
        )
        .join(ids, ids.c.id == Complaint.id)
        .join(witnesses, witnesses.c.incident_id == Complaint.id, isouter=keep_unscored)
        .join(Category, Category.code == Complaint.category_code)
        .outerjoin(roads, roads.c.road_id == Complaint.road_id)
        .where(
            Complaint.incident_id.is_(None),
            Complaint.kind == "complaint",
            Complaint.status.in_(OPEN),
        )
    )
    features = []
    for row, severity, reporters, recent, road_incidents, road_reporters in db.execute(query):
        if reporters is None:
            features.append((row, None))
            continue
        # Splitting reports into separate incidents cannot create independent road evidence.
        independent_reporters = max(0, (road_reporters or 0) - reporters)
        other_incidents = min((road_incidents or 1) - 1, independent_reporters)
        features.append(
            (
                row,
                UrgencyFeatures(
                    severity=severity,
                    reporters=reporters,
                    recent_road_reporters=recent or 0,
                    other_open_incidents=other_incidents,
                    verified=bool(row.verified_at),
                    waiting_hours=max(0, (timestamp - row.created_at) // 3600),
                ),
            )
        )
    return rank_candidates(features, limit, offset)


def set_incident_status(db, row, status):
    row.status = status
    db.execute(update(Complaint).where(Complaint.incident_id == row.id).values(status=status))


def incident_candidates(
    db, latitude, longitude, category_code, road_id=None, *, lock=False, incident_id=None
):
    query = select(Complaint).where(
        Complaint.kind == "complaint",
        Complaint.incident_id.is_(None),
        Complaint.status.in_(OPEN),
        Complaint.category_code == category_code,
        Complaint.updated_at >= now() - INCIDENT_WINDOW_SECONDS,
    )
    if road_id:
        query = query.where(or_(Complaint.road_id == road_id, Complaint.road_id.is_(None)))
    if incident_id:
        query = query.where(Complaint.id == incident_id)
    query = nearby(query, db, latitude, longitude, INCIDENT_RADIUS_KM)
    query = query.order_by(Complaint.created_at, Complaint.id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return db.scalars(query.limit(2 if lock and not incident_id else 30)).all()


def balance(db, user_id):
    return db.scalar(
        select(func.coalesce(func.sum(PointEntry.delta), 0)).where(PointEntry.user_id == user_id)
    )


def points(db, user_id, delta, reason, source_key, complaint_id=None, resolution_id=None):
    # Serializes account credits, deductions and reversals; the ledger is authoritative.
    db.scalar(select(User).where(User.id == user_id).with_for_update())
    if db.scalar(select(PointEntry.id).where(PointEntry.source_key == source_key)):
        return
    db.add(
        PointEntry(
            user_id=user_id,
            delta=delta,
            reason=reason,
            source_key=source_key,
            complaint_id=complaint_id,
            resolution_id=resolution_id,
        )
    )
    db.flush()


def create_complaint(db: Session, user: User, data):
    if not db.get(Category, data.category_code):
        raise HTTPException(422, "Unknown category")
    if data.road_id and not db.get(Road, data.road_id):
        raise HTTPException(422, "Unknown road")
    parent = None
    if data.kind == "complaint":
        if db.get_bind().dialect.name == "postgresql":
            # Serialize matching and insertion, including the first two reports
            # of an incident. A per-category transaction lock also covers nearby
            # points on opposite sides of a geographic grid boundary.
            db.execute(
                select(
                    func.pg_advisory_xact_lock(
                        func.hashtext("incident-group:" + data.category_code)
                    )
                )
            )
        if not data.separate_incident:
            candidates = incident_candidates(
                db,
                data.latitude,
                data.longitude,
                data.category_code,
                data.road_id,
                lock=True,
                incident_id=data.incident_id,
            )
            if data.incident_id:
                parent = next((row for row in candidates if row.id == data.incident_id), None)
                if not parent:
                    raise HTTPException(
                        409,
                        "That incident is no longer an eligible match. Refresh the nearby incidents.",
                    )
            elif len(candidates) > 1:
                raise HTTPException(
                    409,
                    "Several nearby incidents match. Choose one or mark this as a separate incident.",
                )
            elif candidates:
                parent = candidates[0]
    row = Complaint(
        author_id=user.id,
        **data.model_dump(exclude={"images", "incident_id", "separate_incident"}),
        incident_id=parent.id if parent else None,
        status=parent.status if parent else "open",
    )
    db.add(row)
    if parent and not row.road_id:
        row.road_id = parent.road_id
    db.flush()
    if data.images:
        claim_media_uploads(db, user.id, data.images, kind="image", complaint_id=row.id)
    if data.voice_note:
        claim_media_uploads(db, user.id, [data.voice_note], kind="voice_note", complaint_id=row.id)
    if row.kind == "complaint" and not parent:
        db.add(ComplaintPrediction(complaint_id=row.id))
    if parent:
        parent.updated_at = now()
        # A precise unlinked report can be associated with a known road by a
        # later corroborating report; two known, different roads never match.
        if not parent.road_id and data.road_id:
            parent.road_id = data.road_id
    db.add_all(ComplaintImage(complaint_id=row.id, url=url) for url in data.images)
    canonical_id = parent.id if parent else row.id
    points_awarded = 0
    if parent and parent.verified_at and parent.status != "false":
        points_awarded = award_verified(db, parent, [user.id])
    # Not a column: only a newly created report carries it (serializers check with hasattr).
    row.points_awarded = points_awarded  # type: ignore[attr-defined]
    event(
        db,
        "complaint.created",
        row.id,
        kind=row.kind,
        incident_id=canonical_id if row.kind == "complaint" else None,
        road_id=row.road_id,
        category_code=row.category_code,
        location={"type": "Point", "coordinates": [row.longitude, row.latitude]},
    )
    return row


def vote_counts(db, model, target_field, target_id):
    query = (
        select(model.value, func.count())
        .join(User, User.id == model.user_id)
        .where(
            target_field == target_id,
            User.role == "citizen",
            User.is_active.is_(True),
            User.email_verified.is_(True),
        )
        .group_by(model.value)
    )
    if model is ComplaintVote:
        # A voter can later become a witness. Preserve their vote record, but it
        # must no longer count as an independent vote on their own incident.
        query = query.where(
            ~select(Complaint.id)
            .where(incident_members(target_id), Complaint.author_id == User.id)
            .exists()
        )
    rows = db.execute(query).all()
    counts = dict(rows)
    return {"likes": counts.get(1, 0), "dislikes": counts.get(-1, 0)}


def worker_confirmations(db, incident_id):
    """Confirmations (likes) from active approved workers who did not report the incident."""
    return db.scalar(
        select(func.count())
        .select_from(ComplaintVote)
        .join(User, User.id == ComplaintVote.user_id)
        .join(WorkerApplication, WorkerApplication.user_id == User.id)
        .where(
            ComplaintVote.complaint_id == incident_id,
            ComplaintVote.value == 1,
            User.is_active.is_(True),
            User.role == "worker",
            WorkerApplication.status == "approved",
            ~select(Complaint.id)
            .where(incident_members(incident_id), Complaint.author_id == User.id)
            .exists(),
        )
    )


def report_votes(db, incident_id):
    return {
        **vote_counts(db, ComplaintVote, ComplaintVote.complaint_id, incident_id),
        "worker_confirmations": worker_confirmations(db, incident_id),
    }


def award_verified(db, row, user_ids):
    """1 point per reporter per verified incident; returns the points given to the last user."""
    given = 0
    for user_id in user_ids:
        source = f"verified:{row.id}:{user_id}"
        given = (
            0
            if db.scalar(select(PointEntry.id).where(PointEntry.source_key == source))
            else REPORT_POINTS
        )
        points(db, user_id, REPORT_POINTS, "report_verified", source, row.id)
    return given


def check_verified(db, row):
    """5 verified citizens or 3 approved workers confirming the report verify it; every
    reporter of the incident then receives points once."""
    if row.verified_at or row.status == "false":
        return
    votes = report_votes(db, row.id)
    if (
        votes["likes"] < VERIFY_CITIZEN_LIKES
        and votes["worker_confirmations"] < VERIFY_WORKER_CONFIRMATIONS
    ):
        return
    row.verified_at = now()
    reporters = db.scalars(
        select(Complaint.author_id)
        .where(incident_members(row.id))
        .distinct()
        .order_by(Complaint.author_id)
    ).all()
    award_verified(db, row, reporters)
    event(db, "complaint.verified", row.id, reporters=len(reporters))


def false_ruling(db, row):
    """Mark a report false: its author forfeits their points and unfinished work is cancelled."""
    # Serialize against concurrent credits before reading the balance for forfeiture.
    db.scalar(select(User).where(User.id == row.author_id).with_for_update())
    points(
        db,
        row.author_id,
        -balance(db, row.author_id),
        "false_report_forfeiture",
        f"false:{row.id}",
        row.id,
    )
    set_incident_status(db, row, "false")
    for assignment in db.scalars(
        select(Assignment).where(Assignment.complaint_id == row.id, Assignment.status == "active")
    ):
        assignment.status = "cancelled"
    event(db, "complaint.false", row.id, subject_user_id=row.author_id)


def check_false(db, row):
    if row.status == "false":
        return
    if db.scalar(select(ModerationCase.id).where(ModerationCase.source_key == f"false:{row.id}")):
        return  # An administrator's adjudication is final for this report.
    disliked = db.scalar(
        select(ModerationCase)
        .where(ModerationCase.source_key == f"disliked:{row.id}")
        .with_for_update()
    )
    if disliked and disliked.status != "open":
        return  # An administrator already reviewed this report.
    votes = vote_counts(db, ComplaintVote, ComplaintVote.complaint_id, row.id)
    workers = db.scalar(
        select(func.count())
        .select_from(FalseReport)
        .join(User, User.id == FalseReport.worker_id)
        .join(WorkerApplication, WorkerApplication.user_id == User.id)
        .where(
            FalseReport.complaint_id == row.id,
            User.is_active.is_(True),
            User.role == "worker",
            WorkerApplication.status == "approved",
            ~select(Complaint.id)
            .where(incident_members(row.id), Complaint.author_id == User.id)
            .exists(),
        )
    )
    if votes["dislikes"] < DISLIKES_FOR_REVIEW:
        return
    if workers < 2:
        # Dislikes alone do not mark a report false; an administrator reviews it
        # and may rule it false and block the reporter.
        if not disliked:
            db.add(
                ModerationCase(
                    subject_user_id=row.author_id,
                    complaint_id=row.id,
                    source_key=f"disliked:{row.id}",
                    kind="disliked_report",
                )
            )
            event(db, "complaint.disliked", row.id, subject_user_id=row.author_id)
        return
    false_ruling(db, row)
    if disliked:
        # Keep one case per report: the open review becomes the false-report case.
        disliked.kind, disliked.source_key = "false_complaint", f"false:{row.id}"
    else:
        db.add(
            ModerationCase(
                subject_user_id=row.author_id,
                complaint_id=row.id,
                source_key=f"false:{row.id}",
                kind="false_complaint",
            )
        )


def vote_complaint(db, user, complaint_id, value):
    row = get_complaint(db, complaint_id, lock=True)
    if db.scalar(
        select(Complaint.id)
        .where(incident_members(row.id), Complaint.author_id == user.id)
        .limit(1)
    ):
        raise HTTPException(403, "You cannot vote on your own report")
    if row.status == "false":
        raise HTTPException(409, "This report has been marked false")
    if user.role == "worker":
        if value != 1:
            raise HTTPException(
                422, "Workers dispute a report with false-information evidence instead"
            )
        approved_worker(db, user.id)
    vote = db.get(ComplaintVote, (row.id, user.id))
    if vote:
        vote.value = value
    else:
        db.add(ComplaintVote(complaint_id=row.id, user_id=user.id, value=value))
    db.flush()
    check_false(db, row)
    check_verified(db, row)
    return {**report_votes(db, row.id), "verified": bool(row.verified_at)}


def false_report(db, worker, complaint_id, data):
    row = get_complaint(db, complaint_id, lock=True)
    if db.scalar(
        select(Complaint.id)
        .where(incident_members(row.id), Complaint.author_id == worker.id)
        .limit(1)
    ):
        raise HTTPException(403, "You cannot tag your own report")
    if row.status == "false":
        raise HTTPException(409, "This report has already been marked false")
    if db.get(FalseReport, (row.id, worker.id)):
        raise HTTPException(409, "You have already submitted evidence")
    if data.image_url.startswith("/media/"):
        claim_media_uploads(db, worker.id, [data.image_url], kind="image", complaint_id=row.id)
    db.add(FalseReport(complaint_id=row.id, worker_id=worker.id, **data.model_dump()))
    db.flush()
    check_false(db, row)
    event(db, "complaint.false_evidence", row.id, worker_id=worker.id)
    return {"status": row.status}


def distance_km(lat1, lon1, lat2, lon2):
    lat1, lat2, dlon = math.radians(lat1), math.radians(lat2), math.radians(lon2 - lon1)
    a = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 6371.0088 * 2 * math.asin(min(1, math.sqrt(a)))


def nearby(query, db, latitude, longitude, radius_km):
    if db.bind.dialect.name == "postgresql":
        origin = func.ll_to_earth(latitude, longitude)
        location = func.ll_to_earth(Complaint.latitude, Complaint.longitude)
        distance = func.earth_distance(origin, location)
        return query.where(
            func.earth_box(origin, radius_km * 1000).op("@>")(location),
            distance <= radius_km * 1000,
        ).order_by(distance)
    # SQLite test fallback; production uses the indexed spherical query above.
    ids = [
        r.id
        for r in db.scalars(select(Complaint))
        if distance_km(latitude, longitude, r.latitude, r.longitude) <= radius_km
    ]
    return query.where(Complaint.id.in_(ids))


def list_complaints(
    db,
    *,
    status=None,
    category=None,
    q=None,
    mine=None,
    latitude=None,
    longitude=None,
    radius_km=3,
    limit=30,
    offset=0,
    ranked=False,
    all_reports=False,
):
    query = select(Complaint)
    if not all_reports and mine is None:
        query = query.where(Complaint.incident_id.is_(None))
    if status == "unsolved":
        query = query.where(Complaint.status.in_(OPEN), Complaint.kind == "complaint")
    elif status:
        query = query.where(Complaint.status == status)
    if category:
        query = query.where(Complaint.category_code == category)
    if q:
        # Literal search: escape user wildcard characters.
        value = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.where(
            (Complaint.title + " " + Complaint.description + " " + Complaint.address).ilike(
                f"%{value}%", escape="\\"
            )
        )
    if mine:
        query = query.where(Complaint.author_id == mine)
    if latitude is not None and longitude is not None:
        query = nearby(query, db, latitude, longitude, radius_km)
    if ranked:
        if status is None or status == "unsolved" or status in OPEN:
            return rank_incidents(db, query, limit, offset)
        # Explicit historical filters still support the original category ordering.
        predicted = aliased(Category)
        priority = case(
            (ComplaintPrediction.confidence >= 0.6, predicted.base_priority),
            else_=Category.base_priority,
        )
        history = (
            query.join(Category, Category.code == Complaint.category_code)
            .outerjoin(ComplaintPrediction, ComplaintPrediction.complaint_id == Complaint.id)
            .outerjoin(predicted, predicted.code == ComplaintPrediction.predicted_category)
            .order_by(priority.desc(), Complaint.created_at, Complaint.id)
        )
        return [(row, None) for row in db.scalars(history.limit(limit).offset(offset))]
    if mine is None and not all_reports:
        query = query.order_by(Complaint.updated_at.desc())
    query = query.order_by(Complaint.created_at.desc(), Complaint.id)
    return db.scalars(query.limit(limit).offset(offset)).all()


def public_complaints(db, rows):
    """Serialize a page of complaints with batched incident-level and report-level lookups."""
    if not rows:
        return []

    rows_by_id = {row.id: row for row in rows}
    missing_root_ids = {
        row.incident_id for row in rows if row.incident_id and row.incident_id not in rows_by_id
    }
    roots_by_id = dict(rows_by_id)
    if missing_root_ids:
        for root in db.scalars(select(Complaint).where(Complaint.id.in_(missing_root_ids))).all():
            roots_by_id[root.id] = root

    row_roots = [roots_by_id[row.incident_id] if row.incident_id else row for row in rows]
    root_ids = list({root.id: None for root in row_roots})
    report_ids = [row.id for row in rows]
    author_ids = {row.author_id for row in rows}

    authors = dict(db.execute(select(User.id, User.name).where(User.id.in_(author_ids))).all())

    root_expr = incident_root()
    counts_by_root = {
        rid: (report_count, reporter_count)
        for rid, report_count, reporter_count in db.execute(
            select(
                root_expr.label("root_id"),
                func.count(Complaint.id),
                func.count(Complaint.author_id.distinct()),
            )
            .where(or_(Complaint.id.in_(root_ids), Complaint.incident_id.in_(root_ids)))
            .group_by(root_expr)
        ).all()
    }

    images_by_report: dict[str, list[str]] = {rid: [] for rid in report_ids}
    for cid, url in db.execute(
        select(ComplaintImage.complaint_id, ComplaintImage.url).where(
            ComplaintImage.complaint_id.in_(report_ids)
        )
    ).all():
        images_by_report[cid].append(url)

    member = aliased(Complaint)
    is_incident_reporter = (
        select(member.id)
        .where(
            or_(
                member.id == ComplaintVote.complaint_id,
                member.incident_id == ComplaintVote.complaint_id,
            ),
            member.author_id == User.id,
        )
        .exists()
    )

    votes_by_root: dict[str, dict[str, int]] = {
        rid: {"likes": 0, "dislikes": 0, "worker_confirmations": 0} for rid in root_ids
    }
    for rid, value, count in db.execute(
        select(ComplaintVote.complaint_id, ComplaintVote.value, func.count())
        .join(User, User.id == ComplaintVote.user_id)
        .where(
            ComplaintVote.complaint_id.in_(root_ids),
            User.role == "citizen",
            User.is_active.is_(True),
            User.email_verified.is_(True),
            ~is_incident_reporter,
        )
        .group_by(ComplaintVote.complaint_id, ComplaintVote.value)
    ).all():
        if value == 1:
            votes_by_root[rid]["likes"] = count
        elif value == -1:
            votes_by_root[rid]["dislikes"] = count

    for rid, count in db.execute(
        select(ComplaintVote.complaint_id, func.count())
        .select_from(ComplaintVote)
        .join(User, User.id == ComplaintVote.user_id)
        .join(WorkerApplication, WorkerApplication.user_id == User.id)
        .where(
            ComplaintVote.complaint_id.in_(root_ids),
            ComplaintVote.value == 1,
            User.is_active.is_(True),
            User.role == "worker",
            WorkerApplication.status == "approved",
            ~is_incident_reporter,
        )
        .group_by(ComplaintVote.complaint_id)
    ).all():
        votes_by_root[rid]["worker_confirmations"] = count

    unverified_root_ids = [rid for rid in root_ids if not roots_by_id[rid].verified_at]
    under_review_roots: set[str] = set()
    if unverified_root_ids:
        under_review_roots = set(
            db.scalars(
                select(ModerationCase.complaint_id)
                .where(
                    ModerationCase.complaint_id.in_(unverified_root_ids),
                    ModerationCase.kind == "disliked_report",
                    ModerationCase.status == "open",
                )
                .distinct()
            ).all()
        )

    predictions_by_root = {
        pred.complaint_id: pred
        for pred in db.scalars(
            select(ComplaintPrediction).where(ComplaintPrediction.complaint_id.in_(root_ids))
        ).all()
    }

    category_codes = {row.category_code for row in rows}
    for pred in predictions_by_root.values():
        if pred.status == "ready" and pred.confidence >= 0.6 and pred.predicted_category:
            category_codes.add(pred.predicted_category)
    category_priorities = dict(
        db.execute(
            select(Category.code, Category.base_priority).where(Category.code.in_(category_codes))
        ).all()
    )

    results = []
    for row, root in zip(rows, row_roots, strict=True):
        result = {
            key: getattr(row, key)
            for key in (
                "id",
                "road_id",
                "category_code",
                "kind",
                "title",
                "description",
                "address",
                "latitude",
                "longitude",
                "condition",
                "status",
                "created_at",
                "updated_at",
                "voice_note",
            )
        }
        result["author_name"] = authors.get(row.author_id) or "Resident"
        result["status"] = root.status
        result["incident_id"] = root.id if row.kind == "complaint" else None
        result["incident_report_count"], result["incident_reporter_count"] = counts_by_root.get(
            root.id, (0, 0)
        )
        if hasattr(row, "points_awarded"):
            result["points_awarded"] = row.points_awarded
        result["images"] = images_by_report[row.id]
        result.update(votes_by_root[root.id])
        result["verified"] = bool(root.verified_at)
        result["under_review"] = not root.verified_at and root.id in under_review_roots
        result["priority"] = category_priorities[row.category_code]
        result["priority_source"] = "category_rules"
        prediction = predictions_by_root.get(root.id)
        result["classification"] = None
        if prediction and prediction.status == "ready":
            result["classification"] = {
                "category": prediction.predicted_category,
                "confidence": prediction.confidence,
                "model_version": prediction.model_version,
            }
            if prediction.confidence >= 0.6:
                result["priority"] = category_priorities[prediction.predicted_category]
                result["priority_source"] = "ml_category_rules"
        results.append(result)
    return results


def public_complaint(db, row, detail=False):
    result = public_complaints(db, [row])[0]
    if detail:
        root_id = row.incident_id or row.id
        assignment = db.scalar(
            select(Assignment).where(
                Assignment.complaint_id == root_id, Assignment.status == "active"
            )
        )
        result["active_assignment"] = {"worker_id": assignment.worker_id} if assignment else None
        resolutions = db.scalars(
            select(Resolution)
            .where(Resolution.complaint_id == root_id)
            .order_by(Resolution.created_at.desc())
        ).all()
        result["resolutions"] = [resolution_output(db, r) for r in resolutions]
    return result


def incident_reports(db, report_id, limit=10, offset=0):
    report = get_complaint(db, report_id)
    root_id = report.incident_id or report.id
    rows = db.execute(
        select(Complaint, User.name)
        .join(User, User.id == Complaint.author_id)
        .where(incident_members(root_id))
        .order_by(Complaint.created_at, Complaint.id)
        .offset(offset)
        .limit(limit)
    ).all()
    return [
        {
            "id": row.id,
            "title": row.title,
            "description": row.description,
            "address": row.address,
            "latitude": row.latitude,
            "longitude": row.longitude,
            "author_name": name,
            "created_at": row.created_at,
            "voice_note": row.voice_note,
            "images": list(
                db.scalars(select(ComplaintImage.url).where(ComplaintImage.complaint_id == row.id))
            ),
        }
        for row, name in rows
    ]


def resolution_output(db, row):
    worker = db.get(User, row.worker_id)
    return {
        "id": row.id,
        "worker_name": worker.name,
        "worker_id": row.worker_id,
        "comment": row.comment,
        "image_url": row.image_url,
        "status": row.status,
        "superseded": row.superseded_at is not None,
        "created_at": row.created_at,
        **vote_counts(db, ResolutionVote, ResolutionVote.resolution_id, row.id),
    }


def approved_worker(db, worker_id):
    worker = db.scalar(
        select(User)
        .where(User.id == worker_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    application = db.get(WorkerApplication, worker_id)
    if (
        not worker
        or not worker.is_active
        or worker.role != "worker"
        or not application
        or application.status != "approved"
    ):
        raise HTTPException(422, "Select an active approved worker")
    return worker


def assign(db, actor, complaint_id, worker_id=None, *, reassign=False):
    row = get_complaint(db, complaint_id, lock=True)
    allowed = {"assigned"} if reassign else {"open", "disputed"}
    if row.kind != "complaint" or row.status not in allowed:
        if reassign:
            raise HTTPException(409, "Only assigned complaints can be reassigned")
        raise HTTPException(409, "Only open or disputed complaints can be assigned")
    previous = db.scalar(
        select(Assignment)
        .where(Assignment.complaint_id == row.id, Assignment.status == "active")
        .with_for_update()
    )
    if reassign and not previous:
        raise HTTPException(409, "This complaint no longer has an active assignment")
    source = "admin" if worker_id else "system"
    reporters = set(db.scalars(select(Complaint.author_id).where(incident_members(row.id))))
    if not worker_id:
        locations = db.scalars(
            select(WorkerLocation)
            .join(User, User.id == WorkerLocation.user_id)
            .join(WorkerApplication, WorkerApplication.user_id == User.id)
            .where(
                WorkerLocation.available.is_(True),
                WorkerLocation.updated_at >= now() - 900,
                User.is_active.is_(True),
                User.role == "worker",
                WorkerApplication.status == "approved",
            )
        ).all()
        excluded = reporters | {previous.worker_id if previous else None}
        locations = [loc for loc in locations if loc.user_id not in excluded]
        if not locations:
            raise HTTPException(
                409, "No available workers with a location updated in the last 15 minutes"
            )
        loads = dict(
            db.execute(
                select(Assignment.worker_id, func.count())
                .where(Assignment.status == "active")
                .group_by(Assignment.worker_id)
            ).all()
        )
        worker_id = min(
            locations,
            key=lambda loc: (
                loads.get(loc.user_id, 0),
                distance_km(row.latitude, row.longitude, loc.latitude, loc.longitude),
                loc.user_id,
            ),
        ).user_id
    approved_worker(db, worker_id)
    if worker_id in reporters:
        raise HTTPException(409, "A worker cannot resolve their own report")
    if previous:
        if previous.worker_id == worker_id:
            raise HTTPException(409, "This worker is already assigned to the complaint")
        previous.status = "cancelled"
        # Release the partial unique index before inserting the replacement.
        db.flush()
    assignment = Assignment(
        complaint_id=row.id, worker_id=worker_id, assigned_by=actor.id, source=source
    )
    supersede_resolutions(db, row.id)
    db.add(assignment)
    set_incident_status(db, row, "assigned")
    db.flush()
    event(
        db,
        "complaint.reassigned" if previous else "complaint.assigned",
        row.id,
        worker_id=worker_id,
        source=source,
        previous_worker_id=previous.worker_id if previous else None,
    )
    if previous:
        notify(
            db,
            worker_id,
            row.id,
            "reassigned_to",
            f"assignment:{assignment.id}:reassigned_to:{worker_id}",
        )
        notify(
            db,
            previous.worker_id,
            row.id,
            "reassigned_away",
            f"assignment:{assignment.id}:reassigned_away:{previous.worker_id}",
        )
    else:
        notify(
            db,
            worker_id,
            row.id,
            "assigned",
            f"assignment:{assignment.id}:assigned:{worker_id}",
        )
    return {"id": assignment.id, "worker_id": worker_id, "source": source}


def resolve(db, worker, complaint_id, data):
    row = get_complaint(db, complaint_id, lock=True)
    assignment = db.scalar(
        select(Assignment)
        .where(Assignment.complaint_id == row.id, Assignment.status == "active")
        .with_for_update()
    )
    if not assignment or assignment.worker_id != worker.id:
        raise HTTPException(403, "Only the assigned worker can submit completion")
    if db.scalar(
        select(Complaint.id)
        .where(incident_members(row.id), Complaint.author_id == worker.id)
        .limit(1)
    ):
        raise HTTPException(409, "A worker cannot resolve their own incident; request reassignment")
    if row.status != "assigned":
        raise HTTPException(409, "Complaint is not ready for completion")
    if data.image_url and data.image_url.startswith("/media/"):
        claim_media_uploads(db, worker.id, [data.image_url], kind="image", complaint_id=row.id)
    supersede_resolutions(db, row.id)
    resolution = Resolution(
        assignment_id=assignment.id, complaint_id=row.id, worker_id=worker.id, **data.model_dump()
    )
    db.add(resolution)
    assignment.status, assignment.completed_at = "completed", now()
    set_incident_status(db, row, "awaiting_confirmation")
    db.flush()
    event(db, "resolution.submitted", resolution.id, complaint_id=row.id, worker_id=worker.id)
    reporters = db.scalars(
        select(Complaint.author_id)
        .where(incident_members(row.id))
        .distinct()
        .order_by(Complaint.author_id)
    ).all()
    for reporter_id in reporters:
        notify(
            db,
            reporter_id,
            row.id,
            "completion_submitted",
            f"resolution:{resolution.id}:completion_submitted:{reporter_id}",
        )
    return resolution_output(db, resolution)


def supersede_resolutions(db, complaint_id):
    # Explicit ownership survives same-second submissions and later moderation.
    # Keep the original completion, evidence, votes and award history intact.
    db.execute(
        update(Resolution)
        .where(Resolution.complaint_id == complaint_id, Resolution.superseded_at.is_(None))
        .values(superseded_at=now())
    )


def current_resolution(db, complaint_id):
    return db.scalar(
        select(Resolution)
        .join(Assignment, Assignment.id == Resolution.assignment_id)
        .where(
            Resolution.complaint_id == complaint_id,
            Resolution.superseded_at.is_(None),
            Assignment.status == "completed",
        )
    )


def has_active_assignment(db, complaint_id):
    return (
        db.scalar(
            select(Assignment.id)
            .where(Assignment.complaint_id == complaint_id, Assignment.status == "active")
            .limit(1)
        )
        is not None
    )


def vote_resolution(db, user, resolution_id, data):
    candidate = db.get(Resolution, resolution_id)
    if not candidate:
        raise HTTPException(404, "Resolution not found")
    row = get_complaint(db, candidate.complaint_id, lock=True)
    resolution = db.scalar(
        select(Resolution)
        .where(Resolution.id == resolution_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if resolution.worker_id == user.id:
        raise HTTPException(403, "You cannot verify your own work")
    current = current_resolution(db, row.id)
    expected_status = {"pending": "awaiting_confirmation", "confirmed": "resolved"}.get(
        resolution.status
    )
    if (
        not current
        or current.id != resolution.id
        or row.status != expected_status
        or has_active_assignment(db, row.id)
    ):
        raise HTTPException(409, "This completion is no longer current or is under review")
    if data.value == -1 and db.scalar(
        select(ModerationCase.id).where(
            ModerationCase.source_key == f"dispute:{resolution.id}", ModerationCase.status != "open"
        )
    ):
        raise HTTPException(409, "This completion has already been reviewed by an administrator")
    if data.image_url and data.image_url.startswith("/media/"):
        claim_media_uploads(db, user.id, [data.image_url], kind="image", complaint_id=row.id)
    previous = db.get(ResolutionVote, (resolution.id, user.id))
    if previous:
        previous.value, previous.image_url, previous.comment = (
            data.value,
            data.image_url,
            data.comment,
        )
    else:
        db.add(ResolutionVote(resolution_id=resolution.id, user_id=user.id, **data.model_dump()))
    db.flush()
    counts = vote_counts(db, ResolutionVote, ResolutionVote.resolution_id, resolution.id)
    if data.value == -1:
        # A single evidenced dispute is escalated; it does not automatically block a worker.
        if resolution.status == "confirmed":
            db.scalar(select(User).where(User.id == resolution.worker_id).with_for_update())
            points(
                db,
                resolution.worker_id,
                -min(5, balance(db, resolution.worker_id)),
                "resolution_disputed",
                f"dispute:{resolution.id}",
                row.id,
                resolution.id,
            )
        resolution.status = "disputed"
        set_incident_status(db, row, "disputed")
        db.add(
            ModerationCase(
                subject_user_id=resolution.worker_id,
                complaint_id=row.id,
                resolution_id=resolution.id,
                source_key=f"dispute:{resolution.id}",
                kind="worker_dispute",
            )
        )
        event(db, "resolution.disputed", resolution.id, complaint_id=row.id)
    elif counts["likes"] >= 5 and resolution.status == "pending":
        resolution.status, resolution.confirmed_at = "confirmed", now()
        set_incident_status(db, row, "resolved")
        points(
            db,
            resolution.worker_id,
            5,
            "resolution_confirmed",
            f"resolve:{resolution.id}",
            row.id,
            resolution.id,
        )
        event(db, "resolution.confirmed", resolution.id, complaint_id=row.id)
    return resolution_output(db, resolution)


def review_case(db, case_id, admin, data):
    candidate = db.get(ModerationCase, case_id)
    if not candidate:
        raise HTTPException(404, "Case not found")
    # Use the same complaint-first lock order as voting and assignment.
    complaint = get_complaint(db, candidate.complaint_id, lock=True)
    row = db.scalar(
        select(ModerationCase)
        .where(ModerationCase.id == case_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if row.status != "open":
        raise HTTPException(409, "Case has already been reviewed")
    if data.block_user and data.status != "actioned":
        raise HTTPException(422, "Block the reporter only when the case is actioned")
    if row.kind == "disliked_report":
        if data.status == "actioned" and complaint.status != "false":
            false_ruling(db, complaint)
    elif data.status == "dismissed":
        source = (
            f"false:{complaint.id}"
            if row.kind == "false_complaint"
            else f"dispute:{row.resolution_id}"
        )
        if row.kind == "false_complaint":
            if complaint.status != "false":
                raise HTTPException(
                    409, "This complaint has moved on; record the review as actioned"
                )
            resolution = current_resolution(db, complaint.id)
            if has_active_assignment(db, complaint.id):
                restored = "assigned"
            elif resolution:
                restored = {
                    "pending": "awaiting_confirmation",
                    "confirmed": "resolved",
                    "disputed": "disputed",
                }[resolution.status]
            else:
                # A false ruling cancelled unfinished work; do not reactivate it.
                restored = "open"
            set_incident_status(db, complaint, restored)
        else:
            resolution = current_resolution(db, complaint.id)
            if (
                complaint.status != "disputed"
                or not resolution
                or resolution.id != row.resolution_id
                or has_active_assignment(db, complaint.id)
            ):
                raise HTTPException(
                    409, "This complaint has moved on; record the review as actioned"
                )
            resolution.status = "confirmed" if resolution.confirmed_at else "pending"
            set_incident_status(
                db, complaint, "resolved" if resolution.confirmed_at else "awaiting_confirmation"
            )
        deduction = db.scalar(select(PointEntry).where(PointEntry.source_key == source))
        if deduction and deduction.delta < 0:
            points(
                db,
                row.subject_user_id,
                -deduction.delta,
                "moderation_restoration",
                f"restore:{row.id}",
                complaint.id,
                row.resolution_id,
            )
    row.status, row.note, row.reviewed_by, row.reviewed_at = data.status, data.note, admin.id, now()
    event(db, "moderation.reviewed", row.id, admin_id=admin.id, status=row.status, note=data.note)
    if data.block_user:
        set_blocked(db, admin, row.subject_user_id, True, data.note)
    return {"status": row.status, "subject_blocked": bool(data.block_user)}


def set_blocked(db, admin, user_id, blocked, reason):
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if not user:
        raise HTTPException(404, "User not found")
    if user.role == "admin":
        raise HTTPException(403, "Administrator accounts cannot be blocked here")
    user.is_active = not blocked
    if blocked:
        db.execute(update(AuthSession).where(AuthSession.user_id == user.id).values(revoked=True))
    event(db, "user.block_changed", user.id, admin_id=admin.id, blocked=blocked, reason=reason)
    return user
