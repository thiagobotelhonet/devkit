namespace Shared.Contracts.Audit;

/// <summary>
/// Ação de negócio que o caso de uso está executando, declarada antes de salvar e lida pela infraestrutura de dados ao
/// montar a trilha de auditoria (ADR-020). Descreve a intenção, que a operação técnica (<see cref="AuditOperations"/>)
/// não revela: a mesma alteração de coluna pode ser duas ações diferentes.
/// </summary>
/// <param name="Code">
/// Código estável da ação, definido por uma constante do módulo dono da entidade. A infraestrutura não conhece os
/// códigos: apenas os copia para o evento.
/// </param>
/// <param name="AffectedScopeId">
/// Identificador do recorte de negócio afetado pela ação, quando houver. O significado é do módulo dono; a
/// infraestrutura só o transporta. Nulo em ação que não afeta um recorte específico.
/// </param>
/// <param name="Detail">
/// Texto curto, em uma linha e em pt-BR, dizendo <b>o que esta execução da ação atingiu</b>: o item, o motivo, o prazo
/// ou a situação. É dado do momento, e não do tipo de ação — por isso vem daqui, do caso de uso, e não do descritor
/// estático (<see cref="AuditActionDescriptor"/>). Ao contrário do nome da ação, o detalhe <b>é persistido</b>.
/// <para>
/// <b>Só dado de organização.</b> Nome de pessoa, e-mail e documento NÃO podem entrar neste texto, em nenhuma
/// circunstância: ele é gravado sem máscara e a trilha não tem caminho de alteração. Ação cujo alvo é apenas uma pessoa
/// descreve o que sobra ou fica <b>sem detalhe</b>, que é resposta válida e preferível a afrouxar a regra.
/// </para>
/// <para>
/// A infraestrutura não interpreta nem valida o texto: ela só o copia para o evento. A barreira é esta documentação,
/// mais os testes de privacidade do detalhe de cada módulo.
/// </para>
/// </param>
/// <param name="ActorId">
/// Conta que agiu, quando a gravação acontece fora da requisição dela: um consumidor de evento que executa o que essa
/// conta pediu. Com valor, vale no lugar de <c>ICurrentUser</c> como autor do registro; nulo, o autor é quem está na
/// requisição, ou "system" fora dela. Vem sempre do código (do evento gravado pelo caso de uso), nunca do request.
/// </param>
/// <param name="AuthoredBySystem">
/// Verdadeiro grava o registro sem conta, o mesmo de uma gravação fora de requisição, mesmo com uma conta autenticada na
/// requisição e com <paramref name="ActorId"/> preenchido. Serve a ação que o sistema faz por conta própria no meio do
/// comando de alguém: quem pediu o comando continua autor das outras ações dele. Vem sempre do código, nunca do request.
/// </param>
public sealed record AuditAction(string Code, Guid? AffectedScopeId = null, string? Detail = null, Guid? ActorId = null,
    bool AuthoredBySystem = false);
