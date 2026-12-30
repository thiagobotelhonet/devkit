using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Shared.Data.Migrations;

#nullable disable

namespace Module.TenancyProbe.Migrations
{
    /// <inheritdoc />
    public partial class Initial : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "TenancyProbe");

            migrationBuilder.CreateTable(
                name: "CommandReceipts",
                schema: "TenancyProbe",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CommittedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CommandReceipts", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "InboxMessages",
                schema: "TenancyProbe",
                columns: table => new
                {
                    EventId = table.Column<Guid>(type: "uuid", nullable: false),
                    Consumer = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    ProcessedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_InboxMessages", x => new { x.EventId, x.Consumer });
                });

            migrationBuilder.CreateTable(
                name: "OutboxMessages",
                schema: "TenancyProbe",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Type = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    Payload = table.Column<string>(type: "jsonb", maxLength: 200, nullable: false),
                    OccurredOn = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ProcessedOn = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    Attempts = table.Column<int>(type: "integer", nullable: false),
                    Error = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true),
                    ClaimToken = table.Column<Guid>(type: "uuid", nullable: true),
                    LockedUntil = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    NextAttemptAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeadLetteredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    TraceParent = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutboxMessages", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "OutboxReplayAudit",
                schema: "TenancyProbe",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    MessageId = table.Column<Guid>(type: "uuid", nullable: false),
                    ActorId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReplayedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ReasonCode = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutboxReplayAudit", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ProbeRecordEchoes",
                schema: "TenancyProbe",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProbeRecordId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    UpdatedBy = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    DeletedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeletedBy = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProbeRecordEchoes", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ProbeRecords",
                schema: "TenancyProbe",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    UpdatedBy = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    DeletedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    DeletedBy = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProbeRecords", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CommandReceipts_CommittedAt",
                schema: "TenancyProbe",
                table: "CommandReceipts",
                column: "CommittedAt");

            migrationBuilder.CreateIndex(
                name: "IX_InboxMessages_ProcessedAt",
                schema: "TenancyProbe",
                table: "InboxMessages",
                column: "ProcessedAt");

            migrationBuilder.CreateIndex(
                name: "IX_OutboxMessages_ClaimToken",
                schema: "TenancyProbe",
                table: "OutboxMessages",
                column: "ClaimToken");

            migrationBuilder.CreateIndex(
                name: "IX_OutboxMessages_Pending",
                schema: "TenancyProbe",
                table: "OutboxMessages",
                columns: new[] { "ProcessedOn", "DeadLetteredAt", "NextAttemptAt", "LockedUntil", "OccurredOn" });

            migrationBuilder.CreateIndex(
                name: "IX_ProbeRecordEchoes_DeletedAt",
                schema: "TenancyProbe",
                table: "ProbeRecordEchoes",
                column: "DeletedAt");

            migrationBuilder.CreateIndex(
                name: "IX_ProbeRecordEchoes_TenantId",
                schema: "TenancyProbe",
                table: "ProbeRecordEchoes",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_ProbeRecords_DeletedAt",
                schema: "TenancyProbe",
                table: "ProbeRecords",
                column: "DeletedAt");

            migrationBuilder.CreateIndex(
                name: "IX_ProbeRecords_TenantId",
                schema: "TenancyProbe",
                table: "ProbeRecords",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_ProbeRecords_TenantId_Name",
                schema: "TenancyProbe",
                table: "ProbeRecords",
                columns: new[] { "TenantId", "Name" },
                unique: true);

            // Dado de tenant: a RLS é a segunda barreira, ao lado do filtro do EF (ADR-016, item 5).
            migrationBuilder.EnableTenantRowLevelSecurity("TenancyProbe", "ProbeRecords");
            migrationBuilder.EnableTenantRowLevelSecurity("TenancyProbe", "ProbeRecordEchoes");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DisableTenantRowLevelSecurity("TenancyProbe", "ProbeRecordEchoes");
            migrationBuilder.DisableTenantRowLevelSecurity("TenancyProbe", "ProbeRecords");

            migrationBuilder.DropTable(
                name: "CommandReceipts",
                schema: "TenancyProbe");

            migrationBuilder.DropTable(
                name: "InboxMessages",
                schema: "TenancyProbe");

            migrationBuilder.DropTable(
                name: "OutboxMessages",
                schema: "TenancyProbe");

            migrationBuilder.DropTable(
                name: "OutboxReplayAudit",
                schema: "TenancyProbe");

            migrationBuilder.DropTable(
                name: "ProbeRecordEchoes",
                schema: "TenancyProbe");

            migrationBuilder.DropTable(
                name: "ProbeRecords",
                schema: "TenancyProbe");
        }
    }
}
