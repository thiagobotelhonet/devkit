#if (write)
using Module.ModuleName.Domain;
#endif
#if (business)
using Module.ModuleName.Shared;
#endif
#if (write)
using Shared.Contracts.Audit;
#endif
using Shared.Http.Endpoints;
using Shared.Kernel.Results;

namespace Module.ModuleName.UseCases.UseCaseName;

#if (write)
/// <summary>
/// Escrita: <c>[Command]</c> abre a transação e adquire a trava da chave de consistência antes de qualquer leitura
/// (DB-API-04, NET-23). Nasce sem implementação: escreva a regra e a gravação antes de liberar o acesso.
/// </summary>
/// <remarks>
/// <para>
#if (business)
/// A chave <c>module-route:{TenantId}</c> faz fila só entre as escritas do mesmo tenant (DB-API-16, item 7). Escolha a
/// chave pelo conjunto de invariantes (ARQ-14): <c>[Command("recurso:{Id}")]</c> trava só o recurso.
#else
/// Sem argumento, a chave é o nome do módulo: todas as escritas dele fazem fila numa só (DB-API-09). Escolha a chave pelo
/// conjunto de invariantes (ARQ-14): <c>[Command("recurso:{Id}")]</c> trava só o recurso.
#endif
/// </para>
/// <para>
/// Corpo da base, depois da ação da trilha, que fica como a primeira instrução (DB-API-20): leitura já sob a trava com a
/// tag constante (NET-41), falha de negócio como <c>Result</c>, sem exceção (NET-30), e a gravação pelo
/// <c>ModuleNameDbContext</c>, injetado no construtor:
/// </para>
/// <code>
/// if (await db.Items.TagWith("ModuleName.UseCaseName.NameTaken").AnyAsync(x => x.Name == request.Name, ct))
///     return ModuleNameErrors.NameTaken;
/// var item = Item.Create(request.Name);
/// db.Items.Add(item);
/// // grava com o SaveChangesAsync do contexto e devolve new UseCaseNameResponse(item.Id)
/// </code>
/// </remarks>
#if (business)
[Screen(ModuleNameScreens.ScreenConstant)]
[Command("module-route:{TenantId}")]
#else
[Command]
#endif
internal sealed class UseCaseNameUseCase(IAuditActionScope auditActions) : IUseCase<UseCaseNameRequest, UseCaseNameResponse>
{
    public Task<Result<UseCaseNameResponse>> HandleAsync(UseCaseNameRequest request, CancellationToken ct)
    {
        using var auditAction = auditActions.Declare(new AuditAction(ModuleNameAuditActions.UseCaseName));
        throw new NotImplementedException("Caso de uso UseCaseName sem implementação: escreva a regra e a gravação.");
    }
}
#else
/// <summary>
/// Consulta: sem <c>[Command]</c>, roda no escopo da requisição, sem transação nem trava, e passa pela policy (NET-22).
/// Nasce sem implementação: escreva a consulta antes de liberar o acesso.
/// </summary>
/// <remarks>
/// Consulta da base: filtrada e projetada antes de materializar (NET-40), com a tag constante <c>Módulo.CasoDeUso</c>
/// (NET-41), sem rastreamento (NET-42), e o "não encontrado" como erro do módulo (NET-21):
/// <code>
/// var response = await db.Items
///     .TagWith("ModuleName.UseCaseName")
///     .AsNoTracking()
///     .Where(x => x.Id == request.Id)
///     .Select(x => new UseCaseNameResponse(x.Id))
///     .FirstOrDefaultAsync(ct);
/// return response is null ? ModuleNameErrors.NotFound : response;
/// </code>
/// </remarks>
#if (business)
[Screen(ModuleNameScreens.ScreenConstant)]
#endif
internal sealed class UseCaseNameUseCase : IUseCase<UseCaseNameRequest, UseCaseNameResponse>
{
    public Task<Result<UseCaseNameResponse>> HandleAsync(UseCaseNameRequest request, CancellationToken ct) =>
        throw new NotImplementedException("Caso de uso UseCaseName sem implementação: escreva a consulta.");
}
#endif
