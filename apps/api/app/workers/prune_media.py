"""Prune abandoned unpublished media uploads. Schedule this command periodically in deployment."""

from app.db.session import session_factory
from app.services.media_service import prune_abandoned_uploads


def prune() -> int:
    with session_factory()() as db:
        removed = prune_abandoned_uploads(db)
        db.commit()
        return removed


if __name__ == "__main__":
    prune()
