using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Shared.Data;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// Opções da connection string que a API recusa na composição, antes de abrir qualquer conexão. Com
/// <c>Include Error Detail</c>, a mensagem de erro do PostgreSQL traz os valores da linha recusada (nome, e-mail) para a
/// exceção e o log; com <c>Log Parameters</c>, o Npgsql registra os parâmetros dos comandos. As duas levariam dado
/// pessoal à telemetria, e é tentador ligá-las para depurar. <c>No Reset On Close</c> faria uma conexão
/// devolvida ao pool manter o <c>app.tenant_id</c> da requisição anterior, e <c>Multiplexing</c> mandaria o comando por
/// outra conexão física que não a que recebeu o <c>app.tenant_id</c> (ADR-016, item 4).
/// </summary>
public sealed class ConnectionStringGuardTests
{
    private const string Base = "Host=localhost;Database=devkit_produto;Username=runtime";

    [Theory]
    [InlineData("Include Error Detail=true")]
    [InlineData("Log Parameters=true")]
    [InlineData("include error detail=True")]
    public void Unsafe_connection_option_stops_the_composition(string option) =>
        Should.Throw<InvalidOperationException>(() => Compose($"{Base};{option}"))
            .Message.ShouldContain("Include Error Detail");

    [Theory]
    [InlineData("No Reset On Close=true", "No Reset On Close")]
    [InlineData("Multiplexing=true", "Multiplexing")]
    public void Option_that_breaks_the_tenant_context_stops_the_composition(string option, string named) =>
        Should.Throw<InvalidOperationException>(() => Compose($"{Base};{option}"))
            .Message.ShouldContain(named);

    [Theory]
    [InlineData("")]
    [InlineData(";Include Error Detail=false;Log Parameters=false")]
    [InlineData(";No Reset On Close=false;Multiplexing=false")]
    public void Safe_connection_options_are_accepted(string options) =>
        Should.NotThrow(() => Compose(Base + options));

    private static void Compose(string connectionString)
    {
        var builder = Host.CreateEmptyApplicationBuilder(new HostApplicationBuilderSettings());
        builder.Configuration["ConnectionStrings:Database"] = connectionString;
        builder.AddSharedData();
        builder.AddModuleDbContext<GuardProbeDbContext>("guard_probe");
    }

    private sealed class GuardProbeDbContext(DbContextOptions<GuardProbeDbContext> options) : ModuleDbContext(options)
    {
        public override string Schema => "guard_probe";
    }
}
