namespace Shared.Data.Migrations;

/// <summary>
/// Dados de referência de um módulo, aplicados pelo migrador depois de todas as migrações e sob a mesma trava.
/// A implementação precisa ser idempotente: roda em toda execução do <c>migrate</c> e na subida em Development.
/// </summary>
/// <remarks>
/// Obrigações de quem implementa: incluir só o que falta e não alterar o que existe, salvo regra explícita do módulo;
/// validar e lançar exceção antes de gravar qualquer coisa; gravar pelo próprio <c>DbContext</c>, numa transação (a
/// auditoria registra com autor <c>system</c>); nenhum efeito externo; sem <c>[Command]</c>, porque a trava das
/// migrações já serializa execuções concorrentes. Registre no <c>IModule</c> com
/// <c>AddScoped&lt;IReferenceDataSeeder, ...&gt;()</c>.
/// </remarks>
public interface IReferenceDataSeeder
{
    /// <summary>Aplica os dados de referência. Dados inválidos lançam exceção sem gravar; o <c>migrate</c> termina com erro.</summary>
    Task SeedAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Só leitura, com a credencial de runtime: diz se todos os dados que <see cref="SeedAsync"/> incluiria já estão no
    /// banco. Usado na subida sem migração automática, para recusar a API quando o <c>migrate</c> não rodou.
    /// </summary>
    Task<bool> IsUpToDateAsync(CancellationToken cancellationToken);
}
