using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Shared.Data.Migrations;

#nullable disable

namespace Module.Audit.Migrations
{
    /// <inheritdoc />
    public partial class AddTenancy : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                schema: "Audit",
                table: "OutboxMessages",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "TenantAuditRecords",
                schema: "Audit",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    Module = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    EntityName = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    EntityId = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Operation = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    PreviousData = table.Column<string>(type: "jsonb", maxLength: 200, nullable: true),
                    NewData = table.Column<string>(type: "jsonb", maxLength: 200, nullable: true),
                    UserId = table.Column<Guid>(type: "uuid", nullable: true),
                    UserName = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    TraceId = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    OccurredOn = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    RecordedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TenantAuditRecords", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_TenantAuditRecords_TenantId",
                schema: "Audit",
                table: "TenantAuditRecords",
                column: "TenantId");

            migrationBuilder.CreateIndex(
                name: "IX_TenantAuditRecords_TenantId_Module_OccurredOn",
                schema: "Audit",
                table: "TenantAuditRecords",
                columns: new[] { "TenantId", "Module", "OccurredOn" });

            // Dado de tenant: só o tenant de origem lê e grava o registro (ADR-016, item 8).
            migrationBuilder.EnableTenantRowLevelSecurity("Audit", "TenantAuditRecords");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DisableTenantRowLevelSecurity("Audit", "TenantAuditRecords");

            migrationBuilder.DropTable(
                name: "TenantAuditRecords",
                schema: "Audit");

            migrationBuilder.DropColumn(
                name: "TenantId",
                schema: "Audit",
                table: "OutboxMessages");
        }
    }
}
