"""Track explicit worker availability transitions separately from GPS freshness."""

from alembic import op

revision = "20261214_10"
down_revision = "20261213_09"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        """
        CREATE TABLE worker_availability (
            user_id VARCHAR(36) NOT NULL,
            is_available BOOLEAN NOT NULL,
            unavailable_since BIGINT,
            updated_at BIGINT NOT NULL,
            PRIMARY KEY (user_id),
            CONSTRAINT ck_worker_availability_state CHECK (
                (is_available = TRUE AND unavailable_since IS NULL)
                OR (is_available = FALSE AND unavailable_since IS NOT NULL)
            ),
            FOREIGN KEY(user_id) REFERENCES users (id)
        )
        """
    )
    op.execute(
        "CREATE INDEX ix_worker_availability_state ON worker_availability (is_available, unavailable_since)"
    )


def downgrade():
    op.execute("DROP INDEX IF EXISTS ix_worker_availability_state")
    op.execute("DROP TABLE IF EXISTS worker_availability")
