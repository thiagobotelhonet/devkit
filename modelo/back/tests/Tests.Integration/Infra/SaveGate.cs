using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Module.Identity.Domain;
using Module.Identity.Shared;
using Npgsql;
using Shared.Contracts.Identity;

namespace Tests.Integration.Infra;

/// <summary>
/// Segura a próxima gravação de conta local (<see cref="User"/> incluído ou alterado) até <see cref="Release"/>. Como a
/// gravação acontece dentro da transação, depois da trava, quem está parado aqui segura a trava <c>"Identity"</c>: é o
/// equivalente do <c>LockGate</c> de <c>ConsistencyKeyLockTests</c> para os comandos reais do módulo. Registre com
/// <see cref="SaveGateHost.WithSaveGate"/>.
/// </summary>
public sealed class SaveGate : SaveChangesInterceptor
{
    private static readonly TimeSpan Deadline = TimeSpan.FromSeconds(10);
    private int armed;
    private TaskCompletionSource entered = NewSignal();
    private TaskCompletionSource release = NewSignal();

    /// <summary>Concluída quando a gravação armada chegou ao portão, com a trava já obtida.</summary>
    public Task Entered => entered.Task;

    /// <summary>Arma o portão para a próxima gravação de conta local; as seguintes passam direto.</summary>
    public void Arm()
    {
        entered = NewSignal();
        release = NewSignal();
        Volatile.Write(ref armed, 1);
    }

    public void Release() => release.TrySetResult();

    /// <summary>Desarma sem deixar ninguém parado; usado no fim de cada teste.</summary>
    public void Reset()
    {
        Volatile.Write(ref armed, 0);
        release.TrySetResult();
    }

    public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        var writesAccount = eventData.Context?.ChangeTracker.Entries<User>()
            .Any(e => e.State is EntityState.Added or EntityState.Modified) == true;
        if (writesAccount && Interlocked.CompareExchange(ref armed, 0, 1) == 1)
        {
            entered.TrySetResult();
            await release.Task.WaitAsync(TimeSpan.FromSeconds(30), cancellationToken);
        }
        return result;
    }

    private static TaskCompletionSource NewSignal() => new(TaskCreationOptions.RunContinuationsAsynchronously);

    /// <summary>
    /// Espera alguém entrar na fila de um advisory lock específico, identificado por <paramref name="lockId"/> (o mesmo
    /// número de <c>CommandLocks.IdOf</c>). O PostgreSQL guarda a chave de 64 bits em dois campos de 32, então a consulta
    /// compara os dois: olhar só a contagem geral de esperas confundiria com a trava de outro teste. Também conta só as
    /// esperas no banco de <paramref name="connectionString"/>: outros bancos do mesmo contêiner, como os de
    /// <c>BootstrapCommitTests</c>, usam a mesma chave <c>"Identity"</c>.
    /// </summary>
    /// <exception cref="OperationCanceledException">Ninguém entrou na fila em 10 segundos.</exception>
    public static async Task WaitForLockWaiterAsync(string connectionString, long lockId)
    {
        using var deadline = new CancellationTokenSource(Deadline);
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(deadline.Token);
        while (true)
        {
            await using var command = new NpgsqlCommand(
                "SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND NOT granted AND objsubid = 1"
                + " AND classid::bigint = $1 AND objid::bigint = $2"
                + " AND database = (SELECT oid FROM pg_database WHERE datname = current_database())", connection);
            command.Parameters.AddWithValue((long)(uint)(lockId >> 32));
            command.Parameters.AddWithValue((long)(uint)lockId);
            if ((long)(await command.ExecuteScalarAsync(deadline.Token))! > 0) return;
            await Task.Delay(50, deadline.Token);
        }
    }
}

/// <summary>
/// Host derivado da <see cref="ApiFactory"/> (mesmo banco, mesmo provedor de identidade de teste) com o
/// <see cref="SaveGate"/> registrado no <see cref="IdentityDbContext"/>. O <see cref="ApiFactory"/> continua sem o portão.
/// O host derivado não processa a Outbox: quem entrega o que ele grava é o host da coleção, que vive até o fim dela.
/// </summary>
public static class SaveGateHost
{
    /// <param name="factory">Fábrica da coleção; o host derivado usa o banco e a configuração dela.</param>
    /// <param name="gate">Portão registrado como interceptor do contexto do Identity.</param>
    /// <param name="configure">Configuração adicional do host derivado, aplicada depois da do portão.</param>
    public static WebApplicationFactory<Program> WithSaveGate(this ApiFactory factory, SaveGate gate, Action<IWebHostBuilder>? configure = null) =>
        factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("Outbox:Enabled", "false");
            builder.ConfigureServices(services => services.ConfigureDbContext<IdentityDbContext>(options => options.AddInterceptors(gate)));
            configure?.Invoke(builder);
        });

    /// <summary>Cliente do host derivado com um token de <paramref name="subject"/>.</summary>
    public static HttpClient ClientFor(this WebApplicationFactory<Program> host, string subject, string role = DefaultRoles.Administrator)
    {
        var client = host.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestToken.Generate(role, subject: subject));
        return client;
    }
}
