"""Add persistent citizen complaint status notifications."""

from alembic import op

revision = "20261210_08"
down_revision = "20261122_07"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        """
        CREATE TABLE notifications (
            id VARCHAR(36) NOT NULL,
            user_id VARCHAR(36) NOT NULL,
            complaint_id VARCHAR(36) NOT NULL,
            notification_type VARCHAR(30) NOT NULL,
            title_en VARCHAR(180) NOT NULL,
            title_bn VARCHAR(180) NOT NULL,
            body_en VARCHAR(500) NOT NULL,
            body_bn VARCHAR(500) NOT NULL,
            read_at BIGINT,
            created_at BIGINT NOT NULL,
            PRIMARY KEY (id),
            CONSTRAINT ck_notification_type CHECK (
                notification_type IN (
                    'submitted','assigned','in_progress','completed','resolved','rejected','reopened'
                )
            ),
            FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
            FOREIGN KEY(complaint_id) REFERENCES complaints (id) ON DELETE CASCADE
        )
        """
    )
    op.execute("CREATE INDEX ix_notifications_user_time ON notifications (user_id, created_at)")
    op.execute("CREATE INDEX ix_notifications_user_unread ON notifications (user_id, read_at)")


def downgrade():
    op.execute("DROP INDEX IF EXISTS ix_notifications_user_unread")
    op.execute("DROP INDEX IF EXISTS ix_notifications_user_time")
    op.execute("DROP TABLE IF EXISTS notifications")
