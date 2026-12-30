#if (business)
using Microsoft.Extensions.DependencyInjection;
using Module.ModuleName.Shared;
#endif
using Module.ModuleName.UseCases.UseCaseName;
#if (business)
using Shared.Contracts.Authorization;
using Shared.Http.Endpoints;
#endif
using Shared.Http.Validation;
#if (business)
using Shared.Kernel.Tenancy;
#endif
using Shouldly;

namespace Tests.Unit.ModuleName;

public sealed class UseCaseNameTests
{
#if (write)
    private static readonly UseCaseNameRequest Valid = new("Nome de exemplo");
#else
    private static readonly UseCaseNameRequest Valid = new(Guid.NewGuid());
#endif
#if (business)
    private static readonly Guid Tenant = Guid.NewGuid();
    private static readonly Guid Member = Guid.NewGuid();

    /// <summary>
    /// A matriz permitido e negado da tela (TAP-06): a concessão no modo que o caso de uso exige libera, e o resto nega.
    /// A declaração vem da varredura do próprio módulo, a mesma da subida, então o teste também prova a tela e o modo.
    /// </summary>
    [Theory]
#if (write)
    [InlineData(ScreenAccess.Write, true)]
    [InlineData(ScreenAccess.Read, false)]
#else
    [InlineData(ScreenAccess.Read, true)]
    [InlineData(ScreenAccess.Write, true)]
#endif
    public async Task Access_follows_the_screen_grant_of_the_member(ScreenAccess granted, bool allowed)
    {
        var screens = new GrantedScreens(granted);

        using (TenantContext.Use(Tenant, TenantOrigin.Request, Member))
        {
            (await PolicyWith(screens).CanExecuteAsync(Valid, CancellationToken.None)).ShouldBe(allowed);
        }

        screens.Asked.ShouldBe([(Tenant, Member, ModuleNameScreens.ScreenConstant)]);
    }

    [Fact]
    public async Task Access_is_denied_without_the_screen()
    {
        using (TenantContext.Use(Tenant, TenantOrigin.Request, Member))
        {
            (await PolicyWith(new GrantedScreens(null)).CanExecuteAsync(Valid, CancellationToken.None)).ShouldBeFalse();
        }
    }

    [Fact]
    public async Task Access_is_denied_without_a_selected_tenant() =>
        (await PolicyWith(new GrantedScreens(ScreenAccess.Write)).CanExecuteAsync(Valid, CancellationToken.None)).ShouldBeFalse();
#else
    // A policy nasce negando (EXT-03). Ao escrever a regra, troque este teste pela matriz permitido e negado (TAP-06),
    // com os perfis de Tests.Unit/Support/TestUsers.
    [Fact]
    public async Task Access_is_denied_until_the_policy_is_written() =>
        (await new UseCaseNameAccessPolicy().CanExecuteAsync(Valid, CancellationToken.None)).ShouldBeFalse();
#endif

    [Fact]
    public void Validator_accepts_a_valid_request() =>
        new UseCaseNameValidator().Validate(Valid).IsValid.ShouldBeTrue();

#if (write)
    [Theory]
    [InlineData("", ValidationMessages.Required)]
    [InlineData("com\0nulo", ValidationMessages.InvalidCharacters)]
    public void Validator_refuses_with_the_message_of_the_rule(string name, string message) =>
        new UseCaseNameValidator().Validate(new UseCaseNameRequest(name)).Errors
            .ShouldContain(error => error.PropertyName == nameof(UseCaseNameRequest.Name) && error.ErrorMessage == message);

    [Fact]
    public void Validator_refuses_a_name_over_the_limit() =>
        new UseCaseNameValidator().Validate(new UseCaseNameRequest(new string('a', UseCaseNameValidator.NameMaxLength + 1)))
            .Errors.ShouldContain(error => error.PropertyName == nameof(UseCaseNameRequest.Name));
#else
    [Fact]
    public void Validator_refuses_an_empty_identifier_with_its_message() =>
        new UseCaseNameValidator().Validate(new UseCaseNameRequest(Guid.Empty)).Errors
            .ShouldContain(error => error.PropertyName == nameof(UseCaseNameRequest.Id)
                && error.ErrorMessage == ValidationMessages.GuidRequired);
#endif
#if (business)

    /// <summary>A policy com a peça real, sobre as telas que a varredura do módulo registrou.</summary>
    private static UseCaseNameAccessPolicy PolicyWith(IScreenAccessResolver resolver)
    {
        var declarations = new ServiceCollection()
            .AddUseCasesFromAssembly(typeof(ModuleNameModule).Assembly, ModuleNameTelemetry.Instance)
            .BuildServiceProvider()
            .GetRequiredService<IScreenDeclarations>();
        return new UseCaseNameAccessPolicy(new ScreenAccessRule<UseCaseNameRequest>(resolver, declarations, new TenantContext()));
    }

    /// <summary>O módulo dono das concessões, com um modo fixo para qualquer tela.</summary>
    private sealed class GrantedScreens(ScreenAccess? granted) : IScreenAccessResolver
    {
        public List<(Guid Tenant, Guid Member, string Screen)> Asked { get; } = [];

        public Task<ScreenAccess?> ResolveAsync(Guid tenantId, Guid memberId, string screenCode, CancellationToken ct)
        {
            Asked.Add((tenantId, memberId, screenCode));
            return Task.FromResult(granted);
        }
    }
#endif
}
