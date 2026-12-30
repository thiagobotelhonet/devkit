namespace Module.ModuleName.UseCases.UseCaseName;

#if (write)
/// <summary>
/// Entrada do comando: só o que o cliente pode alterar, com nomes em inglês (NET-39). Identidade, permissão e tenant vêm
/// do token e do contexto, nunca do corpo. Troque <see cref="Name"/> pelos campos reais.
/// </summary>
/// <param name="Name">Texto livre de exemplo, gravado como o cliente digitou.</param>
public sealed record UseCaseNameRequest(string Name);
#else
/// <summary>Entrada da consulta: o identificador vem da rota (NET-39).</summary>
/// <param name="Id">Identificador do registro consultado.</param>
public sealed record UseCaseNameRequest(Guid Id);
#endif
