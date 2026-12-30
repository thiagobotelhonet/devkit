using Shared.Contracts.Audit;
using Shared.Data.Interceptors;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// Quem a trilha grava como autor (ADR-020): a conta declarada na ação, a conta da requisição, ou nenhuma, que a trilha
/// guarda como <c>system</c>. <see cref="AuditAction.AuthoredBySystem"/> grava sem conta mesmo dentro da requisição de
/// alguém, para a ação que o sistema faz por conta própria no meio de um comando.
/// </summary>
public sealed class AuditActorTests
{
    private static readonly Guid Requester = Guid.Parse("0b6f3c2e-6a1d-4d0e-9a51-2f5e8c1d7a01");
    private static readonly Guid Declared = Guid.Parse("7c1e9a0d-3b2f-4c5e-8d6a-1f0e2d3c4b5a");

    [Fact]
    public void Without_a_declared_action_the_author_is_the_requester() =>
        AuditActor.Resolve(null, Requester).ShouldBe(Requester);

    [Fact]
    public void Outside_a_request_and_without_a_declared_account_there_is_no_author() =>
        AuditActor.Resolve(new AuditAction("x"), null).ShouldBeNull();

    [Fact]
    public void The_declared_account_wins_over_the_requester() =>
        AuditActor.Resolve(new AuditAction("x", ActorId: Declared), Requester).ShouldBe(Declared);

    [Fact]
    public void An_action_authored_by_the_system_has_no_author_even_inside_a_request() =>
        AuditActor.Resolve(new AuditAction("x", AuthoredBySystem: true), Requester).ShouldBeNull();

    [Fact]
    public void An_action_authored_by_the_system_also_ignores_a_declared_account() =>
        AuditActor.Resolve(new AuditAction("x", ActorId: Declared, AuthoredBySystem: true), Requester).ShouldBeNull();
}
