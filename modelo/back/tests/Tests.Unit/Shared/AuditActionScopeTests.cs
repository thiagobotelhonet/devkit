using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using NSubstitute;
using Shared.Contracts.Audit;
using Shared.Contracts.Common;
using Shared.Data;
using Shared.Data.Interceptors;
using Shared.Data.Outbox;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// O escopo pelo qual o caso de uso declara a ação de negócio antes de salvar, lido pelo interceptor ao montar o evento
/// da trilha (ADR-020). O escopo acompanha o fluxo assíncrono, não a requisição HTTP: é o que permite declarar a ação
/// também no consumidor de evento do processador da Outbox, fora de requisição.
/// </summary>
public sealed class AuditActionScopeTests
{
    private const string FirstCode = "probe.first";
    private const string SecondCode = "probe.second";

    [Fact]
    public void Declared_action_reaches_the_event()
    {
        var scope = new AuditActionScope();
        var affected = Guid.CreateVersion7();

        using var declaration = scope.Declare(new AuditAction(FirstCode, affected));
        var change = AuditOf(scope).ShouldHaveSingleItem();

        change.ActionCode.ShouldBe(FirstCode);
        change.AffectedScopeId.ShouldBe(affected);
    }

    [Fact]
    public void Event_has_no_action_without_a_declaration()
    {
        var change = AuditOf(new AuditActionScope()).ShouldHaveSingleItem();

        change.ActionCode.ShouldBeNull();
        change.AffectedScopeId.ShouldBeNull();
    }

    [Fact]
    public void Second_declaration_replaces_the_first_and_the_first_returns_when_it_closes()
    {
        var scope = new AuditActionScope();

        using var outer = scope.Declare(new AuditAction(FirstCode));
        using (scope.Declare(new AuditAction(SecondCode)))
        {
            AuditOf(scope).ShouldHaveSingleItem().ActionCode.ShouldBe(SecondCode);
        }

        AuditOf(scope).ShouldHaveSingleItem().ActionCode.ShouldBe(FirstCode);
    }

    [Fact]
    public void Declaration_ends_when_it_is_closed()
    {
        var scope = new AuditActionScope();

        scope.Declare(new AuditAction(FirstCode)).Dispose();

        scope.Current.ShouldBeNull();
    }

    /// <summary>Isolamento por fluxo assíncrono: duas declarações simultâneas não se veem, e nenhuma escapa para o fluxo que as criou.</summary>
    [Fact]
    public async Task Concurrent_flows_only_see_their_own_declaration()
    {
        var scope = new AuditActionScope();
        var firstDeclared = new TaskCompletionSource();
        var secondDeclared = new TaskCompletionSource();

        var first = Task.Run(async () =>
        {
            using var declaration = scope.Declare(new AuditAction(FirstCode));
            firstDeclared.SetResult();
            await secondDeclared.Task;
            return AuditOf(scope).ShouldHaveSingleItem().ActionCode;
        });
        var second = Task.Run(async () =>
        {
            await firstDeclared.Task;
            using var declaration = scope.Declare(new AuditAction(SecondCode));
            var code = AuditOf(scope).ShouldHaveSingleItem().ActionCode;
            secondDeclared.SetResult();
            return code;
        });

        (await first).ShouldBe(FirstCode);
        (await second).ShouldBe(SecondCode);
        scope.Current.ShouldBeNull();
    }

    /// <summary>
    /// O consumidor de evento roda no processador da Outbox, sem requisição HTTP. O escopo é ambiental, então o
    /// consumidor declara a ação como qualquer caso de uso.
    /// </summary>
    [Fact]
    public async Task Declaration_outside_a_request_reaches_the_event() =>
        (await Task.Run(() =>
        {
            var scope = new AuditActionScope();
            using var declaration = scope.Declare(new AuditAction(FirstCode));
            return AuditOf(scope).ShouldHaveSingleItem().ActionCode;
        })).ShouldBe(FirstCode);

    /// <summary>
    /// Roda o interceptor sobre uma gravação pendente, sem banco: <c>SavingChanges</c> só precisa do contexto, e as
    /// mensagens que ele acumula ficam no rastreador de alterações.
    /// </summary>
    private static List<EntityChanged> AuditOf(IAuditActionScope scope)
    {
        var options = new DbContextOptionsBuilder<AuditActionProbeContext>()
            .UseNpgsql("Host=unused;Database=unused;Username=unused;Password=unused").Options;
        using var db = new AuditActionProbeContext(options);
        db.Rows.Add(new ProbeRow { Id = Guid.CreateVersion7(), Label = "probe" });

        var interceptor = new AuditSaveChangesInterceptor(Substitute.For<ICurrentUser>(), scope, TimeProvider.System);
        interceptor.SavingChanges(new DbContextEventData(null!, null!, db), default);

        return db.ChangeTracker.Entries<OutboxMessage>()
            .Where(entry => entry.Entity.Type == "audit.entity-changed.v1")
            .Select(entry => JsonSerializer.Deserialize<EntityChanged>(entry.Entity.Payload, JsonOptions)!)
            .ToList();
    }

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private sealed class ProbeRow
    {
        public Guid Id { get; set; }
        public string Label { get; set; } = "";
    }

    private sealed class AuditActionProbeContext(DbContextOptions<AuditActionProbeContext> options) : ModuleDbContext(options)
    {
        public override string Schema => "AuditActionProbe";
        public DbSet<ProbeRow> Rows => Set<ProbeRow>();
    }
}
