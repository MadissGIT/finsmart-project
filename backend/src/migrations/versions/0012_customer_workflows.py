import sqlalchemy as sa
from alembic import op

revision = "0012_customer_workflows"
down_revision = "0011_admin_panel"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("categories", sa.Column("owner_id", sa.Uuid()))
    op.create_foreign_key(
        "fk_categories_owner_id_users",
        "categories",
        "users",
        ["owner_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.drop_constraint("uq_categories_name", "categories", type_="unique")
    op.create_unique_constraint(
        "uq_categories_owner_id",
        "categories",
        ["owner_id", "name"],
        postgresql_nulls_not_distinct=True,
    )
    op.create_table(
        "hidden_categories",
        sa.Column(
            "user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column(
            "category_id",
            sa.Integer(),
            sa.ForeignKey("categories.id", ondelete="CASCADE"),
            primary_key=True,
        ),
    )
    op.add_column("users", sa.Column("avatar", sa.String(16)))
    op.add_column(
        "users",
        sa.Column("notifications_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
    )
    op.add_column("goals", sa.Column("closed_at", sa.DateTime(timezone=True)))
    op.create_table(
        "article_reads",
        sa.Column(
            "user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column(
            "article_id",
            sa.String(40),
            sa.ForeignKey("knowledge_articles.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("points", sa.Integer(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("hidden_categories")
    op.execute(
        "UPDATE transactions SET category_id = 11, requires_review = true, confidence = 0 "
        "WHERE category_id IN (SELECT id FROM categories WHERE owner_id IS NOT NULL)"
    )
    op.execute(
        "DELETE FROM user_rules WHERE category_id IN "
        "(SELECT id FROM categories WHERE owner_id IS NOT NULL)"
    )
    op.execute("DELETE FROM categories WHERE owner_id IS NOT NULL")
    op.drop_constraint("uq_categories_owner_id", "categories", type_="unique")
    op.create_unique_constraint("uq_categories_name", "categories", ["name"])
    op.drop_column("categories", "owner_id")
    op.drop_table("article_reads")
    op.drop_column("goals", "closed_at")
    op.drop_column("users", "notifications_enabled")
    op.drop_column("users", "avatar")
