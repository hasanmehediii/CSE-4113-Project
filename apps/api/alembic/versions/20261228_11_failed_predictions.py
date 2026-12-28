"""Give classification jobs a terminal failed state with a short reason code."""

from alembic import op

revision = "20261228_11"
down_revision = "20261214_10"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("ALTER TABLE complaint_predictions ADD COLUMN failure_reason VARCHAR(40)")
    op.execute("ALTER TABLE complaint_predictions DROP CONSTRAINT ck_prediction_status")
    op.execute(
        "ALTER TABLE complaint_predictions ADD CONSTRAINT ck_prediction_status "
        "CHECK (status IN ('pending','ready','failed'))"
    )


def downgrade():
    # The previous schema has no terminal state, so failed jobs become retryable again.
    op.execute("UPDATE complaint_predictions SET status = 'pending' WHERE status = 'failed'")
    op.execute("ALTER TABLE complaint_predictions DROP CONSTRAINT ck_prediction_status")
    op.execute(
        "ALTER TABLE complaint_predictions ADD CONSTRAINT ck_prediction_status "
        "CHECK (status IN ('pending','ready'))"
    )
    op.execute("ALTER TABLE complaint_predictions DROP COLUMN failure_reason")
