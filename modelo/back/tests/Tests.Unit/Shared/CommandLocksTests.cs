using Shared.Http.Endpoints;
using Shared.Kernel.Results;
using Shouldly;

namespace Tests.Unit.Shared;

public sealed class CommandLocksTests
{
    [Fact]
    public void Module_key_matches_the_lock_of_a_command_without_explicit_key()
    {
        // O bootstrap de identidade trava fora de caso de uso; precisa ser a mesma trava de RegisterUser e UpdateUserAccess.
        var key = ConsistencyKey.For(typeof(ProbeUseCase), typeof(ProbeRequest), new CommandAttribute(), "Identity");

        CommandLocks.IdOf("Identity").ShouldBe(ConsistencyKey.LockIdOf(key.Resolve(new ProbeRequest(Guid.NewGuid()))));
    }

    [Fact]
    public void Key_is_case_sensitive()
    {
        // A trava antiga do bootstrap usava "identity" e por isso não se serializava com os comandos do módulo.
        CommandLocks.IdOf("identity").ShouldNotBe(CommandLocks.IdOf("Identity"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Empty_key_is_refused(string key) =>
        Should.Throw<ArgumentException>(() => CommandLocks.IdOf(key));

    private sealed record ProbeRequest(Guid ResourceId);

    private sealed class ProbeUseCase : IUseCase<ProbeRequest, string>
    {
        public Task<Result<string>> HandleAsync(ProbeRequest request, CancellationToken cancellationToken) =>
            Task.FromResult<Result<string>>("ok");
    }
}
