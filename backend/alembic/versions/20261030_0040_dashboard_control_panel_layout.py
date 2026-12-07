"""Store the draft query control panel dimensions."""

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision = "20261030_0040"
down_revision = "20261027_0039"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "analytics_dashboard",
        sa.Column(
            "control_panel_layout",
            JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        schema="platform",
    )


def downgrade() -> None:
    op.drop_column("analytics_dashboard", "control_panel_layout", schema="platform")
