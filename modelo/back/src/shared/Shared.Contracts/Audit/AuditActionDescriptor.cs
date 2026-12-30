namespace Shared.Contracts.Audit;

/// <summary>
/// Ação de negócio como o módulo dono a descreve: o código estável que a trilha guarda, o nome que a pessoa lê e a
/// categoria pela qual o consumidor a agrupa. Declarada na composição, com
/// <see cref="AuditActionServiceCollectionExtensions.AddAuditActions"/>, e recolhida por quem monta a leitura da trilha
/// (ADR-020).
/// </summary>
/// <remarks>
/// <para>
/// <b>O nome não é gravado na trilha.</b> O registro guarda só o código (<see cref="AuditAction.Code"/>), e o nome é
/// resolvido na leitura, a partir dos descritores declarados: corrigir um nome corrige também os registros antigos, o
/// que gravá-lo não permitiria — o papel de runtime tem apenas <c>SELECT</c> e <c>INSERT</c> na trilha.
/// </para>
/// <para>
/// <b>A categoria é uma chave opaca para esta infraestrutura.</b> Ela é texto, e não um conjunto declarado aqui, porque
/// as categorias são agrupamento de negócio de um projeto: nomeá-las neste contrato genérico faria a infraestrutura
/// compartilhada conhecer o negócio. Quem consome os descritores é quem
/// interpreta a chave, e é dele a recusa de chave desconhecida.
/// </para>
/// </remarks>
/// <param name="Code">
/// Código estável da ação, o mesmo que o caso de uso declara em <see cref="AuditAction.Code"/>. É contrato: registro já
/// gravado conserva o valor que tinha.
/// </param>
/// <param name="Name">Nome da ação em pt-BR, como a pessoa o lê na tela e no detalhe do registro.</param>
/// <param name="Category">
/// Chave do agrupamento a que a ação pertence, no vocabulário de quem consome os descritores. Opaca aqui.
/// </param>
public sealed record AuditActionDescriptor(string Code, string Name, string Category);
