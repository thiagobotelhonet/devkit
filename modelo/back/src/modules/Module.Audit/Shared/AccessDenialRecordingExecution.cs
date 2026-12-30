namespace Module.Audit.Shared;

/// <summary>
/// Capacidade interna do registro de acesso negado: o caso de uso só grava dentro dela, aberta pelo
/// <see cref="AccessDenialRecorder"/>. A identidade HTTP da requisição recusada nunca vale como autorização para gravar.
/// </summary>
internal static class AccessDenialRecordingExecution
{
    private static readonly AsyncLocal<object?> Current = new();
    public static bool IsActive => Current.Value is not null;

    public static IDisposable Begin()
    {
        var previous = Current.Value;
        Current.Value = new object();
        return new Lease(previous);
    }

    private sealed class Lease(object? previous) : IDisposable
    {
        private bool disposed;
        public void Dispose()
        {
            if (disposed) return;
            Current.Value = previous;
            disposed = true;
        }
    }
}
