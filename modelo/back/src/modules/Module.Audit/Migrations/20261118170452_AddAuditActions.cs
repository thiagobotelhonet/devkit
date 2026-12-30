using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Module.Audit.Migrations
{
    /// <inheritdoc />
    public partial class AddAuditActions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ActionCode",
                schema: "Audit",
                table: "TenantAuditRecords",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ActionDetail",
                schema: "Audit",
                table: "TenantAuditRecords",
                type: "text",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "AffectedScopeId",
                schema: "Audit",
                table: "TenantAuditRecords",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ActionCode",
                schema: "Audit",
                table: "AuditRecords",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ActionDetail",
                schema: "Audit",
                table: "AuditRecords",
                type: "text",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "AffectedScopeId",
                schema: "Audit",
                table: "AuditRecords",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_AuditRecords_ActionCode_OccurredOn",
                schema: "Audit",
                table: "AuditRecords",
                columns: new[] { "ActionCode", "OccurredOn" });

            migrationBuilder.CreateIndex(
                name: "IX_AuditRecords_AffectedScopeId_OccurredOn",
                schema: "Audit",
                table: "AuditRecords",
                columns: new[] { "AffectedScopeId", "OccurredOn" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_AuditRecords_ActionCode_OccurredOn",
                schema: "Audit",
                table: "AuditRecords");

            migrationBuilder.DropIndex(
                name: "IX_AuditRecords_AffectedScopeId_OccurredOn",
                schema: "Audit",
                table: "AuditRecords");

            migrationBuilder.DropColumn(
                name: "ActionCode",
                schema: "Audit",
                table: "TenantAuditRecords");

            migrationBuilder.DropColumn(
                name: "ActionDetail",
                schema: "Audit",
                table: "TenantAuditRecords");

            migrationBuilder.DropColumn(
                name: "AffectedScopeId",
                schema: "Audit",
                table: "TenantAuditRecords");

            migrationBuilder.DropColumn(
                name: "ActionCode",
                schema: "Audit",
                table: "AuditRecords");

            migrationBuilder.DropColumn(
                name: "ActionDetail",
                schema: "Audit",
                table: "AuditRecords");

            migrationBuilder.DropColumn(
                name: "AffectedScopeId",
                schema: "Audit",
                table: "AuditRecords");
        }
    }
}
