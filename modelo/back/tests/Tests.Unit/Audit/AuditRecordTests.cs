using Module.Audit.Domain;
using Shared.Contracts.Audit;
using Shouldly;

namespace Tests.Unit.Audit;

public sealed class AuditRecordTests
{
    private static readonly System.Text.Json.JsonSerializerOptions WebJson = new(System.Text.Json.JsonSerializerDefaults.Web);

    [Fact]
    public void Create_should_copy_all_the_fields_of_event_and_use_the_id_of_event_as_key()
    {
        var userId = Guid.NewGuid();
        var eventEntity = new EntityChanged("Identity", "User", "Id=abc", AuditOperations.Update, "{\"IsActive\":true}", "{\"IsActive\":false}", userId, "Agente", "trace-1");
        var recordedAt = new DateTimeOffset(2026, 9, 18, 12, 0, 0, TimeSpan.Zero);

        var record = AuditRecord.Create(eventEntity, recordedAt);

        record.Id.ShouldBe(eventEntity.Id);
        record.Module.ShouldBe("Identity");
        record.EntityName.ShouldBe("User");
        record.EntityId.ShouldBe("Id=abc");
        record.Operation.ShouldBe(AuditOperations.Update);
        record.PreviousData.ShouldBe("{\"IsActive\":true}");
        record.NewData.ShouldBe("{\"IsActive\":false}");
        record.UserId.ShouldBe(userId);
        record.UserName.ShouldBe("Agente");
        record.TraceId.ShouldBe("trace-1");
        record.OccurredOn.ShouldBe(eventEntity.OccurredOn);
        record.RecordedAt.ShouldBe(recordedAt);
    }

    [Fact]
    public void Create_to_insertion_should_preserve_data_previous_null()
    {
        var eventEntity = new EntityChanged("Identity", "User", "Id=1", AuditOperations.Insert, null, "{}", null, "system", null);

        var record = AuditRecord.Create(eventEntity, DateTimeOffset.UtcNow);

        record.PreviousData.ShouldBeNull();
        record.UserId.ShouldBeNull();
        record.TraceId.ShouldBeNull();
    }

    [Fact]
    public void Create_should_copy_the_declared_action()
    {
        var scope = Guid.NewGuid();
        var eventEntity = new EntityChanged("Identity", "User", "Id=1", AuditOperations.Update, "{}", "{}", null, "system", null,
            ActionCode: "identity.user-access-updated", AffectedScopeId: scope, ActionDetail: "Desativado");

        var record = AuditRecord.Create(eventEntity, DateTimeOffset.UtcNow);

        record.ActionCode.ShouldBe("identity.user-access-updated");
        record.AffectedScopeId.ShouldBe(scope);
        record.ActionDetail.ShouldBe("Desativado");
    }

    /// <summary>Evento gravado na Outbox antes dos campos de ação existirem continua virando registro, sem ação.</summary>
    [Fact]
    public void An_event_serialized_without_the_action_fields_still_deserializes()
    {
        const string payload = """
            {"module":"Identity","entityName":"User","entityId":"Id=1","operation":"Insert","previousData":null,
             "newData":"{}","userId":null,"userName":"system","traceId":null,
             "id":"0193a0b4-0000-7000-8000-000000000001","occurredOn":"2026-09-18T12:00:00+00:00"}
            """;

        var eventEntity = System.Text.Json.JsonSerializer.Deserialize<EntityChanged>(payload, WebJson)!;

        var record = AuditRecord.Create(eventEntity, DateTimeOffset.UtcNow);
        record.ActionCode.ShouldBeNull();
        record.AffectedScopeId.ShouldBeNull();
        record.ActionDetail.ShouldBeNull();
        record.EntityName.ShouldBe("User");
    }

    /// <summary><see cref="AuditRecord.ModuleName"/> repete o schema, que o <c>Domain/</c> não pode referenciar.</summary>
    [Fact]
    public void ModuleName_matches_the_schema_of_the_module() =>
        AuditRecord.ModuleName.ShouldBe(global::Module.Audit.Shared.AuditDbContext.SchemaName);

    [Fact]
    public void An_access_denial_keeps_the_account_the_action_and_its_name_but_no_data()
    {
        var userId = Guid.NewGuid();
        var occurredOn = new DateTimeOffset(2026, 9, 18, 12, 0, 0, TimeSpan.Zero);

        var record = AuditRecord.ForAccessDenial(userId, "ListAuditRecords", "Listar registros de auditoria", "trace-1", occurredOn);

        record.Module.ShouldBe(AuditRecord.ModuleName);
        record.EntityName.ShouldBe(AuditRecord.AccessDenialEntityName);
        record.EntityId.ShouldBe("Action=ListAuditRecords");
        record.Operation.ShouldBe(AuditOperations.Insert);
        record.ActionCode.ShouldBe(AccessDenialAuditActions.AccessDenied);
        record.ActionDetail.ShouldBe("Listar registros de auditoria");
        record.UserId.ShouldBe(userId);
        record.UserName.ShouldBe(userId.ToString());
        record.PreviousData.ShouldBeNull();
        record.NewData.ShouldBeNull();
        record.RecordedAt.ShouldBe(occurredOn);
    }
}
