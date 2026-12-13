"""Add persistent notifications for assignment and completion transitions."""

from alembic import op

revision = "20261213_09"
down_revision = "20261213_08"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        """
        CREATE TABLE notifications (
            id VARCHAR(36) NOT NULL,
            user_id VARCHAR(36) NOT NULL,
            complaint_id VARCHAR(36) NOT NULL,
            event_kind VARCHAR(40) NOT NULL,
            source_key VARCHAR(160) NOT NULL,
            created_at BIGINT NOT NULL,
            read_at BIGINT,
            PRIMARY KEY (id),
            CONSTRAINT ck_notification_event_kind CHECK (
                event_kind IN ('assigned','reassigned_to','reassigned_away','completion_submitted')
            ),
            UNIQUE (source_key),
            FOREIGN KEY(user_id) REFERENCES users (id),
            FOREIGN KEY(complaint_id) REFERENCES complaints (id)
        )
        """
    )
    op.execute("CREATE INDEX ix_notifications_user_time ON notifications (user_id, created_at)")
    op.execute("CREATE INDEX ix_notifications_user_unread ON notifications (user_id, read_at)")


def downgrade():
    op.execute("DROP INDEX IF EXISTS ix_notifications_user_unread")
    op.execute("DROP INDEX IF EXISTS ix_notifications_user_time")
    op.execute("DROP TABLE IF EXISTS notifications")
