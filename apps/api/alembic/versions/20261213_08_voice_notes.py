"""Complaints can carry a recorded voice note, transcribed into the description."""
from alembic import op

revision = "20261213_08"
down_revision = "20261122_07"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("ALTER TABLE complaints ADD COLUMN voice_note varchar(64)")


def downgrade():
    op.execute("ALTER TABLE complaints DROP COLUMN voice_note")
