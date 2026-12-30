using System.Text.RegularExpressions;
using FluentValidation;
using FluentValidation.Internal;
using FluentValidation.Validators;
using Shouldly;
using Tests.Integration.Infra;
using Xunit;

namespace Tests.Integration.Contracts;

/// <summary>
/// A mensagem de validação não cita o campo pela propriedade (NET-03). A mensagem padrão do FluentValidation, mesmo em
/// pt-BR, é <c>'{PropertyName}' deve ser informado.</c>, e o nome sai da propriedade em inglês (<c>User Name</c>). Por
/// isso toda regra de um validator que a API expõe precisa de mensagem própria.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class ValidatorMessageTests(ApiFactory factory)
{
    [Fact]
    public async Task Every_exposed_validator_rule_has_its_own_message()
    {
        var validators = await factory.WithServiceAsync(services => Task.FromResult(ExposedValidators(services).ToList()));
        var withoutMessage = validators.SelectMany(RulesWithoutMessage).ToList();

        // Sem nenhum validator achado, o teste passaria sem conferir nada.
        validators.ShouldNotBeEmpty();
        withoutMessage.ShouldBeEmpty(
            "Regras que caem na mensagem padrão ou citam a propriedade:\n" + string.Join("\n", withoutMessage));
    }

    [Fact]
    public void Rule_without_message_or_citing_a_property_is_reported()
    {
        RulesWithoutMessage(new ProbeValidator()).ShouldBe(
        [
            $"{nameof(ProbeValidator)}.{nameof(ProbeRequest.Name)}: NotEmptyValidator",
            $"{nameof(ProbeValidator)}.{nameof(ProbeRequest.Name)}: MaximumLengthValidator",
            $"{nameof(ProbeValidator)}.{nameof(ProbeRequest.EndsOn)}: GreaterThanOrEqualValidator cita StartsOn",
        ]);
    }

    /// <summary>
    /// Validators cujo chamador não é uma pessoa (comando de operação, chamada de outro sistema), com o motivo. A mensagem
    /// vai para quem opera, e o nome da propriedade é o que ele precisa para achar o campo. Hoje nenhum.
    /// </summary>
    private static readonly HashSet<string> MachineCallers = [];

    /// <summary>
    /// Os validators registrados no container: são os que o filtro de validação usa nas rotas. Os módulos de prova
    /// dos testes (<c>*Probe</c>) não vão para produção.
    /// </summary>
    private static IEnumerable<IValidator> ExposedValidators(IServiceProvider services) =>
        AppDomain.CurrentDomain.GetAssemblies()
            .Where(assembly => assembly.GetName().Name is { } name
                && name.StartsWith("Module.", StringComparison.Ordinal)
                && !name.EndsWith("Probe", StringComparison.Ordinal))
            .SelectMany(assembly => assembly.GetTypes())
            .Where(type => type is { IsAbstract: false, IsGenericTypeDefinition: false })
            .Select(ValidatedType)
            .OfType<Type>()
            .Distinct()
            .Select(validated => services.GetService(typeof(IValidator<>).MakeGenericType(validated)))
            .OfType<IValidator>()
            .Where(validator => !MachineCallers.Contains(validator.GetType().Name));

    private static Type? ValidatedType(Type type)
    {
        for (var current = type.BaseType; current is not null; current = current.BaseType)
        {
            if (current.IsGenericType && current.GetGenericTypeDefinition() == typeof(AbstractValidator<>))
                return current.GetGenericArguments()[0];
        }
        return null;
    }

    /// <summary>
    /// A regra que cai na mensagem padrão (com <c>{PropertyName}</c>) e a que escreve à mão o nome de uma propriedade
    /// da requisição, como <c>OccurredFrom</c>.
    /// </summary>
    private static IEnumerable<string> RulesWithoutMessage(IValidator validator)
    {
        var properties = RequestPropertyNames(validator);
        return from rule in validator.CreateDescriptor().Rules
            from component in rule.Components
            // O validator filho é percorrido pelas próprias regras.
            where component.Validator is not IChildValidatorAdaptor
            let message = component.GetUnformattedErrorMessage() ?? ""
            let cited = properties.FirstOrDefault(name => CitesWord(message, name))
            where message.Contains("{PropertyName}", StringComparison.Ordinal) || cited is not null
            select $"{validator.GetType().Name}.{rule.PropertyName}: {component.Validator.Name}"
                + (cited is null ? "" : $" cita {cited}");
    }

    private static string[] RequestPropertyNames(IValidator validator)
    {
        var request = ValidatedType(validator.GetType());
        return request is null
            ? []
            : request.GetProperties()
                .SelectMany(property => new[] { property.Name, char.ToLowerInvariant(property.Name[0]) + property.Name[1..] })
                .ToArray();
    }

    private static bool CitesWord(string message, string word) =>
        Regex.IsMatch(message, $@"(?<![\p{{L}}-]){Regex.Escape(word)}(?![\p{{L}}-])");

    private sealed record ProbeRequest(string Name, DateOnly StartsOn, DateOnly EndsOn);

    /// <summary>Uma regra de cada tipo: a que cai na mensagem padrão, a que cita a propriedade e a que está certa.</summary>
    private sealed class ProbeValidator : AbstractValidator<ProbeRequest>
    {
        public ProbeValidator()
        {
            RuleFor(r => r.Name).NotEmpty().MaximumLength(10);
            RuleFor(r => r.EndsOn).GreaterThanOrEqualTo(r => r.StartsOn).WithMessage("Deve ser depois de StartsOn.");
            RuleFor(r => r.StartsOn).NotEmpty().WithMessage("Informe a data de início.");
        }
    }
}
