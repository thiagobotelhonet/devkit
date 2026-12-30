using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Module.Audit.Domain;
using Module.Audit.Shared.Handlers;
using Shared.Contracts.Audit;
using Shared.Contracts.Security;
using Shared.Data;
using Shared.Http.Endpoints;
using Shared.Messaging;
using Shared.WebHost;
using Shared.WebHost.Modules;

namespace Module.Audit.Shared;

/// <summary>Ponto de entrada do módulo Audit: contexto, handler do evento <c>EntityChanged</c> e endpoints em <c>api/v1/audit</c>.</summary>
public sealed class AuditModule : IModule
{
    public string Name => AuditDbContext.SchemaName;

    public ModuleKind Kind => ModuleKind.Platform;
    public string RoutePrefix => "audit";
    public string Description => """
        Trilha de auditoria **centralizada e imutável** de todas as alterações de entidades do sistema, consultável apenas pelo perfil `Administrator`.

        **Fluxo (assíncrono, sem acoplamento entre módulos):**
        1. O `AuditSaveChangesInterceptor` (Shared.Data) gera um evento `EntityChanged` para cada Insert/Update/Delete (soft) de entidade auditável, com os valores anteriores e novos em JSON.
        2. O evento é gravado na tabela `OutboxMessages` **do schema do módulo de origem**, na mesma transação da alteração de negócio.
        3. O `OutboxProcessor` (Shared.Messaging) lê os Outboxes de todos os módulos e publica os eventos in-process.
        4. O `EntityChangedHandler` deste módulo persiste o registro na tabela `Audit.AuditRecords`, usando o Id do evento como chave (idempotente diante de reentregas).

        - Registros nunca são alterados nem excluídos; `recordedAt - occurredOn` mede a latência do Outbox.
        - Este contexto não gera auditoria de si mesmo (`AuditChangesEnabled = false`).
        - Operações: `Insert`, `Update`, `Delete`.
        - Cada registro pode trazer a **ação de negócio** declarada pelo caso de uso (`actionCode`), com nome e categoria resolvidos na leitura, e um detalhe (`actionDetail`) sem dado pessoal (ADR-020).
        - Recusa por falta do perfil exigido num endpoint administrativo vira o registro `audit.access-denied`, no máximo um por conta e ação a cada minuto.
        """;

    public void ConfigureServices(IHostApplicationBuilder builder)
    {
        builder.AddModuleDbContext<AuditDbContext>(AuditDbContext.SchemaName);
        builder.Services.AddIntegrationEventHandler<EntityChanged, EntityChangedHandler>();
        builder.Services.AddAuditActions(AccessDenialAuditActions.All);
        // O catálogo é montado com o que todos os módulos declararam, e só depois da composição: é aqui que os
        // descritores são resolvidos, para o catálogo continuar em Domain/ sem conhecer o container (ADR-020).
        builder.Services.AddSingleton(provider => new AuditActionCatalog(provider.GetServices<AuditActionDescriptor>()));
        // O acesso negado é registrado aqui, dono da trilha, e chamado pelo pipeline HTTP por um contrato genérico.
        builder.Services.AddMemoryCache();
        builder.Services.AddSingleton<IAccessDenialRecorder, AccessDenialRecorder>();
        builder.Services.AddUseCasesFromAssembly(typeof(AuditModule).Assembly, AuditTelemetry.Instance);
        builder.Services.AddModuleValidators(typeof(AuditModule).Assembly);
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints) =>
        endpoints.MapModuleGroup(RoutePrefix, Name).MapEndpointsFromAssembly(typeof(AuditModule).Assembly);
}
