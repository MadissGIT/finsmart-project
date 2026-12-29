import sqlalchemy as sa
from alembic import op

revision = "0013_display_currency"
down_revision = "0012_customer_workflows"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users", sa.Column("display_currency", sa.String(3), nullable=False, server_default="RUB")
    )


def downgrade() -> None:
    op.drop_column("users", "display_currency")
