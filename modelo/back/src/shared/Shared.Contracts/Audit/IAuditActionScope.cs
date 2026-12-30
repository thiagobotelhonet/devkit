namespace Shared.Contracts.Audit;

/// <summary>
/// Escopo da <see cref="AuditAction"/> em curso. O caso de uso declara a ação antes de salvar, e a infraestrutura de
/// dados a lê ao montar a trilha. O escopo acompanha o fluxo assíncrono, não a requisição HTTP: serve igualmente a um
/// consumidor de evento de integração, que roda fora de requisição.
/// </summary>
public interface IAuditActionScope
{
    /// <summary>Ação declarada no fluxo atual, ou nulo quando nenhuma foi declarada.</summary>
    AuditAction? Current { get; }

    /// <summary>
    /// Declara a ação do fluxo atual até o descarte do retorno, quando a declaração anterior volta a valer. Declarar
    /// dentro de outra declaração substitui a de fora apenas no trecho interno.
    /// </summary>
    IDisposable Declare(AuditAction action);
}
