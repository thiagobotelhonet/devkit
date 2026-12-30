using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Module.TenancyProbe.Migrations
{
    /// <inheritdoc />
    public partial class AuditIsActiveValue : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Sem mudança de esquema: só a anotação de auditoria de IsActive, que ConfigureBaseEntity passou a liberar
            // para a trilha (AuditValue, ADR-020), entra no modelo.
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
        }
    }
}
