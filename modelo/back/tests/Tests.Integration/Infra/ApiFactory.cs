using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Module.Audit.Domain;
using Module.Audit.Shared;
using Module.Identity.Domain;
using Module.Identity.Shared;
using Npgsql;
using Shared.Data.Migrations;
using Shared.Data.Outbox;
using Shared.Data.Transactions;
using Shared.Messaging.Email;
using Testcontainers.PostgreSql;
using Xunit;
namespace Tests.Integration.Infra;

/// <summary>
/// Host da API sobre um PostgreSQL próprio em contêiner, com o provedor de identidade de teste. Uma coleção que precisa
/// de configuração própria deriva desta classe: sobrescreve <see cref="ConfigureWebHost"/> chamando a base primeiro, e
/// <see cref="CreatesDefaultAccount"/> quando quer um banco sem a conta padrão.
/// </summary>
public class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    /// <summary>
    /// Prazo das esperas pela Outbox (<see cref="WaitForOutboxAsync"/> e <see cref="WaitForAuditAsync"/>). Generoso de
    /// propósito: o processador reclama uma mensagem por vez, até <c>Outbox:BatchSize</c> por ciclo, e as suítes de teste
    /// rodam em paralelo disputando CPU e Docker, então a entrega atrasa sem defeito nenhum. A espera retorna assim que a
    /// condição é satisfeita, e o prazo só define quando desistir. A condição depende da fila inteira do módulo, não só das
    /// mensagens do teste: uma mensagem que outro teste deixou reclamada por um host já descartado (claim órfão) só volta
    /// a ser entregue depois de <c>LockedUntil</c> e atrasa a espera em até <c>Outbox:LockSeconds</c>, fixado em 9 s em
    /// <see cref="ConfigureWebHost"/>.
    /// </summary>
    public static readonly TimeSpan OutboxDeadline = TimeSpan.FromSeconds(60);

    private readonly PostgreSqlContainer postgres = new PostgreSqlBuilder("postgres:17-alpine")
        .WithDatabase("devkit_produto_tests").WithUsername("test_user").WithPassword(Guid.NewGuid().ToString("N")).Build();
    public string ConnectionString => postgres.GetConnectionString();
    public Guid DefaultAccountId { get; private set; }
    public FaultObserver Faults { get; } = new();
    public TestIdentityProvider IdentityProvider { get; } = new();
    public bool OutboxEnabled { get; init; } = true;

    /// <summary>Falso numa fábrica derivada que precisa de um banco sem nenhuma conta local; <see cref="DefaultAccountId"/> fica vazio.</summary>
    protected virtual bool CreatesDefaultAccount => true;

    /// <summary>Envio de e-mail no lugar do SMTP; os testes do envio real usam <see cref="FakeSmtpServer"/>.</summary>
    public FakeEmailSender Email { get; } = new();

    /// <summary>
    /// Categoria de e-mail só dos testes, declarada pelo host de teste: o Devkit Produto ainda não tem categoria de negócio, e o
    /// envio, o registro e os avisos precisam de uma para serem exercitados (ADR-018).
    /// </summary>
    public const string EmailCategory = "probe.invitation";

    /// <summary>Templates neutros copiados para a saída do build; um teste pode trocar por outro diretório.</summary>
    /// <summary>O título do OpenAPI vem da configuração (DB-API-22); o teste do Scalar confere que ele chega à página.</summary>
    public const string OpenApiTitle = "API de Teste";

    public static readonly string NeutralEmailTemplatesPath = Path.Combine(AppContext.BaseDirectory, "Infra", "EmailTemplates");

    /// <summary>Diretório de templates de e-mail desta factory.</summary>
    protected virtual string EmailTemplatesPath => NeutralEmailTemplatesPath;

    public Task StartDatabaseAsync() => postgres.StartAsync();

    /// <summary>Sobe o PostgreSQL e o host (com as migrações) e cria a conta padrão. Quem sobrescreve chama a base primeiro.</summary>
    public virtual async Task InitializeAsync()
    {
        await StartDatabaseAsync();
        _ = CreateClient();
        if (CreatesDefaultAccount) DefaultAccountId = await CreateIdentityAsync(TestIdentityProvider.DefaultSubject);
    }

    /// <summary>
    /// Para o host e descarta o contêiner; é o que o xUnit chama e o que <c>await using</c> chama sobre esta classe ou uma
    /// derivada. Quem sobrescreve chama a base por último. Limite: descartar por uma referência a
    /// <c>WebApplicationFactory&lt;Program&gt;</c> para só o host, e o contêiner fica vivo até o fim da execução.
    /// </summary>
    public new virtual async Task DisposeAsync()
    {
        await base.DisposeAsync();
        await postgres.DisposeAsync();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("ConnectionStrings:Database", ConnectionString);
        builder.UseSetting("Database:MigrateOnStartup", "true");
        builder.UseSetting("Oidc:Authority", TestIdentityProvider.Issuer);
        builder.UseSetting("Oidc:Audience", TestIdentityProvider.Audience);
        builder.UseSetting("Oidc:RequireHttpsMetadata", "true");
        // Os módulos de prova testam o acesso por tenant e por tela com contas sem o perfil Administrator, o caso das
        // telas de clientes de depois. A recusa da RN-AUT-01 é testada ligada em Security/PlatformAccessTests.
        builder.UseSetting("Oidc:RequireAdministratorRole", "false");
        builder.UseSetting("OpenApi:Enabled", "true");
        builder.UseSetting("OpenApi:Title", OpenApiTitle);
        builder.UseSetting("Outbox:PollingIntervalMs", "200");
        builder.UseSetting("Outbox:Enabled", OutboxEnabled.ToString());
        // Um host derivado (WithWebHostBuilder) descartado no meio de uma entrega não marca a falha: a mensagem fica
        // reclamada até LockedUntil, e nenhum processador a pega antes disso. Com o padrão de 60 s, igual a OutboxDeadline,
        // a espera pela fila do módulo ficaria presa até lá ou estouraria. 9 s é o mínimo que a validação aceita.
        builder.UseSetting("Outbox:LockSeconds", "9");
        builder.UseSetting("RateLimiting:PermitLimit", "100000");
        // O limite de entrada é por IP, e no TestServer toda requisição de um host cai no mesmo balde: com o padrão de 600
        // por minuto, uma coleção ou a suíte funcional inteira passaria a receber 429 conforme crescesse.
        // RateLimitingTests sobe host próprio com o valor que quer provar.
        builder.UseSetting("RateLimiting:IngressPermitLimit", "100000");
        builder.UseSetting("Serilog:MinimumLevel:Default", "Warning");
        // O envio real é trocado pelo falso abaixo, mas a configuração Email continua validada no startup, com templates
        // neutros de teste, nunca os do ambiente.
        builder.UseSetting("Email:From", "no-reply@example.test");
        builder.UseSetting("Email:FromName", "Devkit Produto de Teste");
        builder.UseSetting("Email:Smtp:Host", "smtp.example.test");
        builder.UseSetting("Email:Smtp:Port", "587");
        builder.UseSetting("Email:Smtp:Security", "StartTls");
        builder.UseSetting("Email:Templates:Path", EmailTemplatesPath);
        builder.ConfigureServices(services =>
        {
            services.Configure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, o => o.BackchannelHttpHandler = IdentityProvider);
            services.RemoveAll<ICommandTransactionObserver>();
            services.AddSingleton<ICommandTransactionObserver>(Faults);
            services.ConfigureDbContext<IdentityDbContext>(options => options.AddInterceptors(Faults));
            services.AddEmailCategory(EmailCategory, "companyName", "acceptUrl", "expiresAt");
            services.RemoveAll<IEmailSender>();
            services.AddSingleton<IEmailSender>(Email);
        });
    }
    public async Task<Guid> CreateIdentityAsync(string subject) => await WithServiceAsync(async sp =>
    {
        var db = sp.GetRequiredService<IdentityDbContext>();
        var user = User.Create(TestIdentityProvider.Issuer, subject, "Test account", "account@example.test");
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user.Id;
    });
    public async Task<T> WithServiceAsync<T>(Func<IServiceProvider, Task<T>> action)
    {
        await using var scope = Services.CreateAsyncScope();
        return await action(scope.ServiceProvider);
    }

    /// <summary>Papel de runtime dos hosts de produção dos testes: sem superusuário, sem <c>BYPASSRLS</c>, sem tabela própria.</summary>
    private const string ProductionRuntimeRole = "api_runtime_test";

    /// <summary>
    /// Host em Production sobre o banco já migrado, sem Outbox, conectado como o runtime de produção: com a concessão do
    /// comando <c>migrate</c> e nada mais. Fora de desenvolvimento a API recusa subir com um papel que ignore a RLS
    /// (ADR-016, item 5), então o host de produção não usa a conexão de dono do contêiner. A concessão é idempotente.
    /// </summary>
    public async Task<WebApplicationFactory<Program>> ProductionAsync()
    {
        await using (var connection = new NpgsqlConnection(ConnectionString))
        {
            await connection.OpenAsync();
            await using var command = new NpgsqlCommand($"""
                DO $$ BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{ProductionRuntimeRole}') THEN
                        CREATE ROLE {ProductionRuntimeRole} NOLOGIN;
                    END IF;
                END $$
                """, connection);
            await command.ExecuteNonQueryAsync();
        }
        await WithServiceAsync(async sp =>
        {
            await RuntimeDatabasePrivileges.GrantAsync(sp, sp.GetRequiredService<ModuleDbContextRegistry>(), ProductionRuntimeRole, default);
            return true;
        });
        var runtime = new NpgsqlConnectionStringBuilder(ConnectionString) { Options = $"-c role={ProductionRuntimeRole}" }.ConnectionString;
        return WithWebHostBuilder(builder => builder
            .UseEnvironment("Production")
            .UseSetting("ConnectionStrings:Database", runtime)
            // O banco já foi migrado pelo host principal; fora de Development a migração automática é proibida.
            .UseSetting("Database:MigrateOnStartup", "false")
            .UseSetting("Outbox:Enabled", "false"));
    }

    /// <summary>
    /// Espera a Outbox do <paramref name="module"/> esvaziar e devolve os registros de auditoria da entidade que passam em
    /// <paramref name="match"/>, quando houver pelo menos <paramref name="count"/>. Esperar a Outbox, e não só o primeiro
    /// registro, deixa afirmar a quantidade exata: nada do que já foi gravado chega depois. Falha com
    /// <see cref="TimeoutException"/> depois de <see cref="OutboxDeadline"/>.
    /// </summary>
    public async Task<List<AuditRecord>> WaitForAuditAsync(string module, string entityName, Func<AuditRecord, bool> match, int count = 1)
    {
        var (_, found) = await PollUntilOutboxDeadlineAsync($"Outbox de {module} vazia e {count} registro(s) de {entityName} na trilha",
            async cancellationToken =>
            {
                // A Outbox é lida antes da trilha: o processador grava o registro antes de marcar a mensagem como processada.
                var pending = await PendingOutboxAsync(module, cancellationToken);
                var records = await WithServiceAsync(sp => sp.GetRequiredService<AuditDbContext>().AuditRecords.AsNoTracking()
                    .Where(r => r.Module == module && r.EntityName == entityName).ToListAsync(cancellationToken));
                return (Pending: pending, Found: records.Where(match).ToList());
            },
            state => state.Pending == 0 && state.Found.Count >= count);
        return found;
    }

    /// <summary>
    /// Espera a Outbox do <paramref name="module"/> não ter mensagem pendente (todas processadas ou na dead letter). Falha
    /// com <see cref="TimeoutException"/> depois de <see cref="OutboxDeadline"/>.
    /// </summary>
    public Task WaitForOutboxAsync(string module) =>
        PollUntilOutboxDeadlineAsync($"Outbox de {module} vazia", cancellationToken => PendingOutboxAsync(module, cancellationToken), pending => pending == 0);

    private async Task<int> PendingOutboxAsync(string module, CancellationToken cancellationToken)
    {
        var stores = Services.GetServices<IOutboxStore>().ToList();
        var store = stores.SingleOrDefault(s => s.Module == module) ?? throw new ArgumentException(
            $"Módulo sem Outbox: {module}. Conhecidos: {string.Join(", ", stores.Select(s => s.Module))}.", nameof(module));
        return (await store.SnapshotAsync(cancellationToken)).Pending;
    }

    private static async Task<T> PollUntilOutboxDeadlineAsync<T>(string condition, Func<CancellationToken, Task<T>> read, Func<T, bool> satisfied)
    {
        using var deadline = new CancellationTokenSource(OutboxDeadline);
        try
        {
            while (true)
            {
                var state = await read(deadline.Token);
                if (satisfied(state)) return state;
                await Task.Delay(100, deadline.Token);
            }
        }
        catch (OperationCanceledException) when (deadline.IsCancellationRequested)
        {
            throw new TimeoutException($"Condição não atingida em {OutboxDeadline.TotalSeconds:0} s: {condition}.");
        }
    }
}
public sealed class FaultObserver : SaveChangesInterceptor, ICommandTransactionObserver
{
    private int saving;
    private int before;
    private int after;
    public int BeforeCalls { get; private set; }
    public void ArmBeforeSave() { BeforeCalls = 0; Interlocked.Exchange(ref saving, 1); }
    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        if (Interlocked.Exchange(ref saving, 0) == 1) throw new TimeoutException("InjectedBeforePersistence");
        return ValueTask.FromResult(result);
    }
    public void ArmBefore() { BeforeCalls = 0; Interlocked.Exchange(ref before, 1); }
    public void ArmAfter() { BeforeCalls = 0; Interlocked.Exchange(ref after, 1); }
    public Task BeforeCommitAsync(Guid operationId, int attempt, CancellationToken cancellationToken)
    {
        BeforeCalls++;
        if (Interlocked.Exchange(ref before, 0) == 1) throw new TimeoutException("InjectedBeforeCommit");
        return Task.CompletedTask;
    }
    public Task AfterCommitAsync(Guid operationId, int attempt, CancellationToken cancellationToken)
    {
        if (Interlocked.Exchange(ref after, 0) == 1) throw new TimeoutException("InjectedAfterCommit");
        return Task.CompletedTask;
    }
}
[CollectionDefinition(Name)]
public sealed class ApiCollection : ICollectionFixture<ApiFactory> { public const string Name = "Api"; }
