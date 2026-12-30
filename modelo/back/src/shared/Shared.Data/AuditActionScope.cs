using Shared.Contracts.Audit;

namespace Shared.Data;

/// <summary>
/// Escopo ambiental da ação de negócio, guardado em <see cref="AsyncLocal{T}"/> e isolado por fluxo assíncrono.
/// </summary>
/// <remarks>
/// Ambiental, e não de requisição, por duas razões: o <c>AuditSaveChangesInterceptor</c> que o consome é singleton e não
/// pode depender de serviço com escopo; e a declaração precisa funcionar fora de requisição HTTP, no consumidor de evento
/// executado pelo processador da Outbox e nos comandos de operação, como o <c>bootstrap-identity</c> (ADR-020).
/// </remarks>
public sealed class AuditActionScope : IAuditActionScope
{
    private readonly AsyncLocal<AuditAction?> declared = new();

    public AuditAction? Current => declared.Value;

    public IDisposable Declare(AuditAction action)
    {
        ArgumentNullException.ThrowIfNull(action);
        var previous = declared.Value;
        declared.Value = action;
        return new Declaration(this, previous);
    }

    private sealed class Declaration(AuditActionScope scope, AuditAction? previous) : IDisposable
    {
        private bool closed;

        public void Dispose()
        {
            if (closed) return;
            closed = true;
            scope.declared.Value = previous;
        }
    }
}
