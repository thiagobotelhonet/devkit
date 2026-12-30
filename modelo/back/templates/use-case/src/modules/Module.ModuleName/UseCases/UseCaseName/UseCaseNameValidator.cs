using FluentValidation;
using Shared.Http.Validation;
#if (write)
using Shared.Kernel.Text;
#endif

namespace Module.ModuleName.UseCases.UseCaseName;

/// <summary>
/// Formato, tamanho e obrigatoriedade, com a mensagem própria de cada regra (NET-03). Regra de negócio fica no domínio
/// ou no caso de uso.
/// </summary>
internal sealed class UseCaseNameValidator : AbstractValidator<UseCaseNameRequest>
{
#if (write)
    /// <summary>Tamanho de exemplo; use a constante da entidade, a mesma da coluna.</summary>
    public const int NameMaxLength = 200;

    public UseCaseNameValidator() =>
        RuleFor(x => x.Name)
            .NotEmpty().WithMessage(ValidationMessages.Required)
            .MaximumCharacters(NameMaxLength).WithMessage(ValidationMessages.MaximumLength)
            .Must(Storable).WithMessage(ValidationMessages.InvalidCharacters);

    // Texto livre gravado passa por TextCleaning.IsStorable (NET-31); nulo fica com o NotEmpty, que já recusa.
    private static bool Storable(string? text) => text is null || TextCleaning.IsStorable(text);
#else
    public UseCaseNameValidator() =>
        RuleFor(x => x.Id).NotEmpty().WithMessage(ValidationMessages.GuidRequired);
#endif
}
