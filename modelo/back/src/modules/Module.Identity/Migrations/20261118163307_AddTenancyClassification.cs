using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Module.Identity.Migrations
{
    /// <inheritdoc />
    public partial class AddTenancyClassification : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "TenantId",
                schema: "Identity",
                table: "OutboxMessages",
                type: "uuid",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "TenantId",
                schema: "Identity",
                table: "OutboxMessages");
        }
    }
}
