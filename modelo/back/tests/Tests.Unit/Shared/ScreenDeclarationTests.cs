using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Shared.Contracts.Authorization;
using Shared.Http.Endpoints;
using Shared.Kernel.Results;
using Shared.Observability.Telemetry;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// A varredura registra a tela declarada por tipo de request e deriva o modo exigido do <c>[Command]</c>, sem segunda
/// declaração a manter em sincronia (ADR-021).
/// </summary>
public sealed class ScreenDeclarationTests
{
    private static readonly ModuleTelemetry Telemetry = new("Probe");

    private static IScreenDeclarations DeclarationsOf(params Type[] useCases)
    {
        var types = new[] { typeof(ProbeDbContext), typeof(AllowPolicy), typeof(ReadPolicy) }.Concat(useCases).ToArray();
        return new ServiceCollection().AddUseCasesFromTypes(types, Telemetry)
            .BuildServiceProvider().GetRequiredService<IScreenDeclarations>();
    }

    [Fact]
    public void Command_use_case_requires_write()
    {
        var declaration = DeclarationsOf(typeof(WriteUseCase)).For(typeof(WriteRequest));

        declaration.ShouldNotBeNull();
        declaration.Required.ShouldBe(ScreenAccess.Write);
    }

    [Fact]
    public void Query_use_case_requires_read()
    {
        var declaration = DeclarationsOf(typeof(ReadUseCase)).For(typeof(ReadRequest));

        declaration.ShouldNotBeNull();
        declaration.Required.ShouldBe(ScreenAccess.Read);
    }

    [Fact]
    public void Declared_code_is_recorded_with_the_use_case()
    {
        var declaration = DeclarationsOf(typeof(ReadUseCase)).For(typeof(ReadRequest));

        declaration.ShouldNotBeNull();
        declaration.Code.ShouldBe("sales.orders.list");
        declaration.UseCase.ShouldBe(typeof(ReadUseCase));
        declaration.Request.ShouldBe(typeof(ReadRequest));
    }

    [Fact]
    public void Use_case_without_the_attribute_is_not_declared()
    {
        DeclarationsOf(typeof(UndeclaredUseCase)).For(typeof(UndeclaredRequest)).ShouldBeNull();
    }

    [Fact]
    public void All_lists_every_declaration_of_the_scan()
    {
        var all = DeclarationsOf(typeof(ReadUseCase), typeof(WriteUseCase), typeof(UndeclaredUseCase)).All;

        all.Select(d => d.Request).ShouldBe([typeof(ReadRequest), typeof(WriteRequest)], ignoreOrder: true);
    }

    private sealed class ProbeDbContext(DbContextOptions<ProbeDbContext> options) : DbContext(options);

    private sealed record ReadRequest;

    private sealed record WriteRequest;

    private sealed record UndeclaredRequest;

    [Screen("sales.orders.list")]
    private sealed class ReadUseCase : IUseCase<ReadRequest, string>
    {
        public Task<Result<string>> HandleAsync(ReadRequest request, CancellationToken ct) =>
            Task.FromResult<Result<string>>("ok");
    }

    [Screen("sales.orders.list")]
    [Command("screen-declaration-tests")]
    private sealed class WriteUseCase : IUseCase<WriteRequest, string>
    {
        public Task<Result<string>> HandleAsync(WriteRequest request, CancellationToken ct) =>
            Task.FromResult<Result<string>>("ok");
    }

    private sealed class UndeclaredUseCase : IUseCase<UndeclaredRequest, string>
    {
        public Task<Result<string>> HandleAsync(UndeclaredRequest request, CancellationToken ct) =>
            Task.FromResult<Result<string>>("ok");
    }

    private sealed class AllowPolicy : IAccessPolicy<WriteRequest>
    {
        public Task<bool> CanExecuteAsync(WriteRequest request, CancellationToken ct) => Task.FromResult(true);
    }

    private sealed class ReadPolicy : IAccessPolicy<ReadRequest>, IAccessPolicy<UndeclaredRequest>
    {
        public Task<bool> CanExecuteAsync(ReadRequest request, CancellationToken ct) => Task.FromResult(true);

        public Task<bool> CanExecuteAsync(UndeclaredRequest request, CancellationToken ct) => Task.FromResult(true);
    }
}
