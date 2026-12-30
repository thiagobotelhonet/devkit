namespace Shared.Http.Validation;

/// <summary>
/// Mensagens padrão em pt-BR reutilizadas pelos validators dos módulos. A mensagem aparece embaixo do próprio campo e não
/// o nomeia: sem <c>{PropertyName}</c>, que viraria o nome da propriedade em inglês no meio da frase (NET-03, IDI-06).
/// </summary>
public static class ValidationMessages
{
    public const string Required = "Preencha este campo.";
    public const string MaximumLength = "Use no máximo {MaxLength} caracteres.";
    public const string EmailInvalid = "Informe um e-mail válido.";
    public const string GreaterThanZero = "Informe um valor maior que zero.";
    public const string GuidRequired = "Informe um identificador válido.";

    /// <summary>
    /// Recusa de <c>TextCleaning.IsStorable</c>: texto com caractere que o banco não grava, como o NUL. Sem a recusa no
    /// validator, a gravação ou o filtro com esse texto viraria 500.
    /// </summary>
    public const string InvalidCharacters = "Há caracteres que não podem ser gravados, como a tabulação.";
}
