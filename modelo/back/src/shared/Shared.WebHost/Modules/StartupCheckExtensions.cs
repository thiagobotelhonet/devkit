using Microsoft.Extensions.DependencyInjection;

namespace Shared.WebHost.Modules;

/// <summary>
/// Conferência que um módulo exige antes de a aplicação atender requisição: ela roda na montagem do pipeline, com o
/// container pronto e antes de o Kestrel abrir a porta.
/// </summary>
/// <remarks>
/// Diferente de <c>IHostedService</c>, que começa depois de o servidor já estar aceitando conexão, e de
/// <c>IValidateOptions</c>, que só alcança configuração. Serve para conferência em memória: o que depende de banco ou
/// de serviço externo não pertence aqui, porque atrasa e pode derrubar a subida por indisponibilidade de terceiro.
/// </remarks>
/// <param name="Name">Nome da conferência, para a falha dizer o que recusou a subida.</param>
/// <param name="Verify">Lança quando a condição não se cumpre; a exceção sobe e a aplicação não atende nada.</param>
public sealed record StartupCheck(string Name, Action<IServiceProvider> Verify);

public static class StartupCheckExtensions
{
    /// <summary>Registra uma conferência de subida. Chamável mais de uma vez: todas rodam, na ordem de registro.</summary>
    public static IServiceCollection AddStartupCheck(this IServiceCollection services, string name,
        Action<IServiceProvider> verify) =>
        services.AddSingleton(new StartupCheck(name, verify));

    /// <summary>
    /// Roda todas as conferências registradas. A primeira que lançar interrompe a subida: a exceção vai embrulhada com
    /// o nome da conferência, porque a mensagem de dentro nem sempre diz de onde veio.
    /// </summary>
    public static void RunStartupChecks(this IServiceProvider services)
    {
        foreach (var check in services.GetServices<StartupCheck>())
        {
            try
            {
                check.Verify(services);
            }
            catch (Exception exception)
            {
                throw new InvalidOperationException(
                    $"A conferência de subida \"{check.Name}\" recusou a aplicação: {exception.Message}", exception);
            }
        }
    }
}
