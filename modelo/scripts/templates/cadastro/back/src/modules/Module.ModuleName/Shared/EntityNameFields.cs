using FluentValidation;
using Module.ModuleName.Domain;
using Shared.Http.Validation;
using Shared.Kernel.Text;

namespace Module.ModuleName.Shared;

/// <summary>Os campos que a pessoa preenche, os mesmos em criar e em editar. Campo novo entra aqui e nos dois pedidos.</summary>
public interface IEntityNameFields
{
    string Name { get; }
    bool IsActive { get; }
}

/// <summary>Formato, tamanho e obrigatório dos campos, num lugar só, com a mensagem de cada um (NET-03).</summary>
internal static class EntityNameFieldRules
{
    public static void CheckEntityNameFields<T>(this AbstractValidator<T> validator) where T : IEntityNameFields =>
        validator.RuleFor(x => x.Name)
            .NotEmpty().WithMessage("Informe o nome.")
            .MaximumCharacters(EntityName.NameMaxLength).WithMessage(ValidationMessages.MaximumLength)
            .Must(Storable).WithMessage(ValidationMessages.InvalidCharacters);

    // Nulo fica com o NotEmpty, que já recusa.
    private static bool Storable(string? text) => text is null || TextCleaning.IsStorable(text);
}
