using Microsoft.Extensions.DependencyInjection;
using Shared.WebHost.Modules;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// A conferência de subida roda antes de o pipeline ser montado, então a falha dela tem de interromper a subida com o
/// nome de quem recusou (ADR-021).
/// </summary>
public sealed class StartupCheckTests
{
    [Fact]
    public void RunStartupChecks_runs_every_registered_check_in_order()
    {
        var ran = new List<string>();
        var services = new ServiceCollection()
            .AddStartupCheck("primeira", _ => ran.Add("primeira"))
            .AddStartupCheck("segunda", _ => ran.Add("segunda"))
            .BuildServiceProvider();

        services.RunStartupChecks();

        ran.ShouldBe(["primeira", "segunda"]);
    }

    [Fact]
    public void RunStartupChecks_without_check_does_nothing()
    {
        var services = new ServiceCollection().BuildServiceProvider();

        Should.NotThrow(() => services.RunStartupChecks());
    }

    /// <summary>A mensagem de dentro não diz de onde veio; o nome da conferência é o que orienta quem lê o log.</summary>
    [Fact]
    public void RunStartupChecks_names_the_check_that_refused()
    {
        var services = new ServiceCollection()
            .AddStartupCheck("telas declaradas", _ => throw new InvalidOperationException("tela inexistente"))
            .BuildServiceProvider();

        var exception = Should.Throw<InvalidOperationException>(() => services.RunStartupChecks());

        exception.Message.ShouldContain("telas declaradas");
        exception.Message.ShouldContain("tela inexistente");
        exception.InnerException.ShouldBeOfType<InvalidOperationException>();
    }

    /// <summary>A conferência resolve o que precisa do container, que nesse momento já está pronto.</summary>
    [Fact]
    public void RunStartupChecks_resolves_services_from_the_container()
    {
        string? seen = null;
        var services = new ServiceCollection()
            .AddSingleton("valor registrado")
            .AddStartupCheck("usa o container", sp => seen = sp.GetRequiredService<string>())
            .BuildServiceProvider();

        services.RunStartupChecks();

        seen.ShouldBe("valor registrado");
    }

    /// <summary>Uma conferência que falha para a subida: a seguinte não roda, porque não há subida para conferir.</summary>
    [Fact]
    public void RunStartupChecks_stops_at_the_first_failure()
    {
        var ran = false;
        var services = new ServiceCollection()
            .AddStartupCheck("recusa", _ => throw new InvalidOperationException("não"))
            .AddStartupCheck("não deveria rodar", _ => ran = true)
            .BuildServiceProvider();

        Should.Throw<InvalidOperationException>(() => services.RunStartupChecks());

        ran.ShouldBeFalse();
    }
}
