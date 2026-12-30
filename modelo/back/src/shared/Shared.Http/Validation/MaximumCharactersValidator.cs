using FluentValidation;
using FluentValidation.Validators;

namespace Shared.Http.Validation;

/// <summary>
/// Limite de caracteres como a pessoa conta, e como o PostgreSQL conta no varchar: um emoji vale 1. O <c>MaximumLength</c>
/// do FluentValidation conta unidades UTF-16, em que ele vale 2, e recusaria um texto que cabe na coluna.
/// </summary>
public sealed class MaximumCharactersValidator<T>(int maximum) : PropertyValidator<T, string?>
{
    public override string Name => "MaximumCharactersValidator";

    public override bool IsValid(ValidationContext<T> context, string? value)
    {
        // O Length nunca é menor que a conta: só percorre o texto que pode passar do limite.
        if (value is null || value.Length <= maximum || value.EnumerateRunes().Count() <= maximum) return true;
        context.MessageFormatter.AppendArgument("MaxLength", maximum);
        return false;
    }

    protected override string GetDefaultMessageTemplate(string errorCode) => ValidationMessages.MaximumLength;
}

public static class MaximumCharactersExtensions
{
    /// <summary>No máximo <paramref name="maximum"/> caracteres, com o emoji valendo 1. Use com <see cref="ValidationMessages.MaximumLength"/>.</summary>
    public static IRuleBuilderOptions<T, string?> MaximumCharacters<T>(this IRuleBuilder<T, string?> rule, int maximum) =>
        rule.SetValidator(new MaximumCharactersValidator<T>(maximum));
}
