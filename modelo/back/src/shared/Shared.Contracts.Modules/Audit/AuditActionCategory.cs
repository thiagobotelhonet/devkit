namespace Shared.Contracts.Audit;

/// <summary>
/// Categorias pelas quais a leitura da trilha agrupa as ações de negócio deste projeto (ADR-020). O filtro oferece a
/// categoria, além da ação, porque é assim que o auditor procura: "o que andou em Usuários nesta semana".
/// </summary>
/// <remarks>
/// <para>
/// A categoria <b>não</b> é guardada por registro: ela é derivada do código da ação pelo catálogo do
/// <c>Module.Audit</c>. Guardá-la duplicaria um dado que o código da ação já determina, e reclassificar uma ação
/// exigiria reescrever a trilha, que o papel de runtime não pode alterar.
/// </para>
/// <para>
/// <b>Por que mora nos contratos entre módulos, e não no módulo de auditoria.</b> Quem declara a categoria de uma ação é
/// o módulo dono dela, junto do código e do nome. O enum no <c>Module.Audit</c> obrigaria os outros módulos a
/// referenciá-lo; no <c>Shared.Contracts</c> genérico, ele poria nome de agrupamento de negócio na
/// infraestrutura compartilhada. Aqui, onde moram os contratos entre os módulos <b>deste</b> projeto, a
/// declaração fica conferida pelo compilador: o descritor transporta a categoria como texto
/// (<see cref="AuditActionDescriptor.Category"/>), e o módulo dono a escreve com <c>nameof(AuditActionCategory.X)</c>,
/// não com literal solto.
/// </para>
/// <para>
/// Hoje só existem as categorias da plataforma. Módulo de negócio novo acrescenta as dele aqui, com o nome em pt-BR em
/// <c>Module.Audit/Domain/AuditActionCategoryNames.cs</c>; o teste de exaustividade reprova a categoria sem nome.
/// </para>
/// </remarks>
public enum AuditActionCategory
{
    /// <summary>Usuários: vínculo local de identidade e acesso administrativo, do <c>Module.Identity</c>.</summary>
    Users,

    /// <summary>Segurança: acessos negados por falta do perfil exigido.</summary>
    Security,
}
