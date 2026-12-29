"""Track media upload ownership and publication state for draft privacy and cleanup."""

from alembic import op

revision = "20261228_12"
down_revision = "20261228_11"
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        """
        CREATE TABLE media_uploads (
            filename VARCHAR(64) PRIMARY KEY,
            owner_id VARCHAR(36) NOT NULL REFERENCES users (id),
            kind VARCHAR(20) NOT NULL,
            created_at BIGINT NOT NULL,
            published_at BIGINT,
            complaint_id VARCHAR(36) REFERENCES complaints (id),
            CONSTRAINT ck_media_upload_kind CHECK (kind IN ('image','voice_note'))
        )
        """
    )
    op.execute("CREATE INDEX ix_media_uploads_owner_id ON media_uploads (owner_id)")
    op.execute("CREATE INDEX ix_media_uploads_complaint_id ON media_uploads (complaint_id)")
    op.execute("CREATE INDEX ix_media_uploads_owner ON media_uploads (owner_id, created_at)")
    op.execute(
        "CREATE INDEX ix_media_uploads_unpublished ON media_uploads (published_at, created_at)"
    )

    # Backfill existing published `/media/...` files so legacy evidence stays tracked and public.
    op.execute(
        """
        INSERT INTO media_uploads (filename, owner_id, kind, created_at, published_at, complaint_id)
        SELECT DISTINCT ON (SUBSTRING(ci.url FROM 8))
            SUBSTRING(ci.url FROM 8),
            c.author_id,
            'image',
            c.created_at,
            c.created_at,
            c.id
        FROM complaint_images ci
        JOIN complaints c ON c.id = ci.complaint_id
        WHERE LEFT(ci.url, 7) = '/media/'
        ON CONFLICT (filename) DO NOTHING
        """
    )
    op.execute(
        """
        INSERT INTO media_uploads (filename, owner_id, kind, created_at, published_at, complaint_id)
        SELECT DISTINCT ON (SUBSTRING(c.voice_note FROM 8))
            SUBSTRING(c.voice_note FROM 8),
            c.author_id,
            'voice_note',
            c.created_at,
            c.created_at,
            c.id
        FROM complaints c
        WHERE LEFT(c.voice_note, 7) = '/media/'
        ON CONFLICT (filename) DO NOTHING
        """
    )
    op.execute(
        """
        INSERT INTO media_uploads (filename, owner_id, kind, created_at, published_at, complaint_id)
        SELECT DISTINCT ON (SUBSTRING(fr.image_url FROM 8))
            SUBSTRING(fr.image_url FROM 8),
            fr.worker_id,
            'image',
            fr.created_at,
            fr.created_at,
            fr.complaint_id
        FROM complaint_false_reports fr
        WHERE LEFT(fr.image_url, 7) = '/media/'
        ON CONFLICT (filename) DO NOTHING
        """
    )
    op.execute(
        """
        INSERT INTO media_uploads (filename, owner_id, kind, created_at, published_at, complaint_id)
        SELECT DISTINCT ON (SUBSTRING(r.image_url FROM 8))
            SUBSTRING(r.image_url FROM 8),
            r.worker_id,
            'image',
            r.created_at,
            r.created_at,
            r.complaint_id
        FROM resolutions r
        WHERE LEFT(r.image_url, 7) = '/media/'
        ON CONFLICT (filename) DO NOTHING
        """
    )
    op.execute(
        """
        INSERT INTO media_uploads (filename, owner_id, kind, created_at, published_at, complaint_id)
        SELECT DISTINCT ON (SUBSTRING(rv.image_url FROM 8))
            SUBSTRING(rv.image_url FROM 8),
            rv.user_id,
            'image',
            rv.created_at,
            rv.created_at,
            r.complaint_id
        FROM resolution_votes rv
        JOIN resolutions r ON r.id = rv.resolution_id
        WHERE LEFT(rv.image_url, 7) = '/media/'
        ON CONFLICT (filename) DO NOTHING
        """
    )


def downgrade():
    op.execute("DROP TABLE media_uploads")
