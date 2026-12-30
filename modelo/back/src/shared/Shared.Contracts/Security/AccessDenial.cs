namespace Shared.Contracts.Security;

/// <summary>
/// Uma recusa de acesso por falta do perfil exigido, para quem a registra. Não leva rota, método, query, corpo nem dado
/// da pessoa: só a conta, o código e o nome da ação tentada e o código da operação.
/// </summary>
/// <param name="UserId">A conta da requisição recusada.</param>
/// <param name="AttemptedAction">O código estável da ação tentada (o nome do endpoint), nunca vazio.</param>
/// <param name="AttemptedActionName">O nome em português da ação tentada, quando o endpoint o declara.</param>
/// <param name="TraceId">O código da operação, que liga o registro aos logs da requisição.</param>
/// <param name="OccurredOn">O instante da recusa.</param>
public sealed record AccessDenial(Guid UserId, string AttemptedAction, string? AttemptedActionName, string? TraceId,
    DateTimeOffset OccurredOn);

/// <summary>
/// Registra a recusa de acesso fora da requisição recusada. Quem implementa decide o que guarda e com que limite; quem
/// chama não depende do resultado: a resposta da recusa é a mesma com ou sem registro.
/// </summary>
public interface IAccessDenialRecorder
{
    /// <exception cref="Exception">Falha ao registrar; quem chama a captura e mantém a resposta.</exception>
    Task RecordAsync(AccessDenial denial, CancellationToken cancellationToken);
}
