namespace Module.ModuleName.UseCases.UseCaseName;

/// <summary>Saída do caso de uso: projete só o que o cliente precisa, nunca a entidade EF (NET-39).</summary>
/// <param name="Id">Identificador do registro.</param>
public sealed record UseCaseNameResponse(Guid Id);
