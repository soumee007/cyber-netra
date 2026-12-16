"""Add account-scoped VAJRA RecoveryOS records.

Revision ID: recoveryos001
Revises: dde3147cd7c1
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "recoveryos001"
down_revision: Union[str, None] = "dde3147cd7c1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "recovery_plans",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("incident_category", sa.String(length=40), nullable=False),
        sa.Column("incident_reference", sa.String(length=80), nullable=True),
        sa.Column("business_impact", sa.Text(), nullable=False),
        sa.Column("affected_systems", sa.JSON(), nullable=False),
        sa.Column("priority", sa.String(length=20), nullable=False),
        sa.Column("rto_minutes", sa.Integer(), nullable=False),
        sa.Column("rpo_minutes", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_recovery_plans_user_id", "recovery_plans", ["user_id"], unique=False)

    op.create_table(
        "recovery_tasks",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("plan_id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("title", sa.String(length=240), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("requires_approval", sa.Boolean(), nullable=False),
        sa.Column("dependencies", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["plan_id"], ["recovery_plans.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_recovery_tasks_plan_id", "recovery_tasks", ["plan_id"], unique=False)
    op.create_index("ix_recovery_tasks_user_id", "recovery_tasks", ["user_id"], unique=False)

    op.create_table(
        "recovery_approvals",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("plan_id", sa.String(length=36), nullable=False),
        sa.Column("task_id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("decision", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["plan_id"], ["recovery_plans.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["task_id"], ["recovery_tasks.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_recovery_approvals_plan_id", "recovery_approvals", ["plan_id"], unique=False)
    op.create_index("ix_recovery_approvals_task_id", "recovery_approvals", ["task_id"], unique=False)
    op.create_index("ix_recovery_approvals_user_id", "recovery_approvals", ["user_id"], unique=False)

    op.create_table(
        "recovery_backups",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("location_label", sa.String(length=200), nullable=False),
        sa.Column("backup_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("owner_team", sa.String(length=120), nullable=False),
        sa.Column("encrypted", sa.Boolean(), nullable=False),
        sa.Column("retention_days", sa.Integer(), nullable=False),
        sa.Column("verification_status", sa.String(length=20), nullable=False),
        sa.Column("last_verification_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_recovery_backups_user_id", "recovery_backups", ["user_id"], unique=False)

    op.create_table(
        "recovery_backup_verifications",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("backup_id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("result", sa.String(length=10), nullable=False),
        sa.Column("method", sa.String(length=120), nullable=False),
        sa.Column("expected_sha256", sa.String(length=64), nullable=False),
        sa.Column("observed_sha256", sa.String(length=64), nullable=False),
        sa.Column("note", sa.String(length=500), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["backup_id"], ["recovery_backups.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_recovery_backup_verifications_backup_id", "recovery_backup_verifications", ["backup_id"], unique=False)
    op.create_index("ix_recovery_backup_verifications_user_id", "recovery_backup_verifications", ["user_id"], unique=False)

    op.create_table(
        "recovery_critical_services",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("priority", sa.String(length=20), nullable=False),
        sa.Column("owner_team", sa.String(length=120), nullable=False),
        sa.Column("rto_minutes", sa.Integer(), nullable=False),
        sa.Column("rpo_minutes", sa.Integer(), nullable=False),
        sa.Column("dependencies", sa.JSON(), nullable=False),
        sa.Column("alternative_procedure", sa.Text(), nullable=False),
        sa.Column("review_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_recovery_critical_services_user_id", "recovery_critical_services", ["user_id"], unique=False)

    op.create_table(
        "recovery_simulations",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("scenario_key", sa.String(length=40), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("progress", sa.Integer(), nullable=False),
        sa.Column("steps", sa.JSON(), nullable=False),
        sa.Column("timeline", sa.JSON(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_recovery_simulations_user_id", "recovery_simulations", ["user_id"], unique=False)

    op.create_table(
        "recovery_evidence",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("sha256_hash", sa.String(length=64), nullable=False),
        sa.Column("report_payload", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_recovery_evidence_sha256_hash", "recovery_evidence", ["sha256_hash"], unique=False)
    op.create_index("ix_recovery_evidence_user_id", "recovery_evidence", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_recovery_evidence_user_id", table_name="recovery_evidence")
    op.drop_index("ix_recovery_evidence_sha256_hash", table_name="recovery_evidence")
    op.drop_table("recovery_evidence")
    op.drop_index("ix_recovery_simulations_user_id", table_name="recovery_simulations")
    op.drop_table("recovery_simulations")
    op.drop_index("ix_recovery_critical_services_user_id", table_name="recovery_critical_services")
    op.drop_table("recovery_critical_services")
    op.drop_index("ix_recovery_backup_verifications_user_id", table_name="recovery_backup_verifications")
    op.drop_index("ix_recovery_backup_verifications_backup_id", table_name="recovery_backup_verifications")
    op.drop_table("recovery_backup_verifications")
    op.drop_index("ix_recovery_backups_user_id", table_name="recovery_backups")
    op.drop_table("recovery_backups")
    op.drop_index("ix_recovery_approvals_user_id", table_name="recovery_approvals")
    op.drop_index("ix_recovery_approvals_task_id", table_name="recovery_approvals")
    op.drop_index("ix_recovery_approvals_plan_id", table_name="recovery_approvals")
    op.drop_table("recovery_approvals")
    op.drop_index("ix_recovery_tasks_user_id", table_name="recovery_tasks")
    op.drop_index("ix_recovery_tasks_plan_id", table_name="recovery_tasks")
    op.drop_table("recovery_tasks")
    op.drop_index("ix_recovery_plans_user_id", table_name="recovery_plans")
    op.drop_table("recovery_plans")
